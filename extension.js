/*
 * Block & Conquer v0.7.11
 * A planning layer for Roam Research.
 *
 *  Tasks        every open {{[[TODO]]}} in the graph, wherever it was written.
 *  Attributes   Better Tasks format, as child blocks of the task:
 *                 BT_attrDue:: [[December 15th, 2026]]   BT_attrGTD:: Someday   BT_attrProject:: [[Writing]]
 *  Pages        everything lives under one namespace (default "Block & Conquer"):
 *                 Block & Conquer/Projects             outline: categories > projects > subprojects
 *                 Block & Conquer/Schedule templates   template > weekday > time blocks
 *                 Block & Conquer/2026                 one page per year; month and week plans as sibling blocks:
 *                                                December
 *                                                  ((task)) / [[Project]]
 *                                                Week 49 · Nov 29 – Dec 5
 *                                                  ((task)) / [[Project]]
 *  Day plans    a "Day plan" heading (H2) on the daily note; children are time blocks (H3)
 *               ("9:00-11:00 Deep work"); grandchildren are ((task)) entries.
 *  Timers       child blocks of a day entry, Time Tracker format: `10:05` - `10:40` (**35'**)
 */
const VERSION = "0.7.11";
const REPO_URL = "https://github.com/ymshulman/roam-block-and-conquer";
/* Add-ons (the labs branch) plug in here instead of editing core code:
 * toolbar: [(view) => html]          buttons before Stats
 * views:   {name: {view(snap), title()}}  extra views (no period navigation)
 * sideTabs: {name: {label, views: [...], body(snap, view, stage)}}
 * weeksTop: [(snap) => html]         above the week rows in Weeks
 * click:   [(target) => bool]        handled clicks
 * settings: [Roam settings items]    appended to the settings panel */
const ADDONS = { toolbar: [], views: {}, sideTabs: {}, weeksTop: [], click: [], change: [], keydown: [], css: [], settings: [], planOwner: null, planOfOther: null, chips: [], mitem: [], detail: [], nodeMenu: [], nodeAct: [], dayTop: [], dayRail: [], dayEvents: [], schedBar: [], schedDay: [], taskFilter: [], nodeBadge: [], nodeVisible: [], strip: [], panelKey: [], mentions: [] }; // used in error messages; bump with the header line above


/* ------------------------------------------------------------------- labs
 * Optional features in the same install (src/x_<name>.js), each behind its own "Labs: …" switch, off by default.
 * A lab collects its hooks in labHooks() when the file loads, but none of them reach ADDONS, so none run, until
 * its switch is on; turning it off takes them out again. Every hook runs guarded: a lab that throws is reported
 * once and skipped, and the planner carries on. Labs talk to each other only through ADDONS (e.g. nodeBadge). */
const LABS = {};
// Calendar is out of Labs: on unless its own setting is off (it only shows events once the Google extension is in).
const labsOn = (k) => (k === "calendar" ? setting("showCalendar", true) !== false : setting(`labs_${k}`, false) === true);
function labHooks(key, name, description, order) {
  const h = { key, name, description, order, views: {}, sideTabs: {}, planOwner: null, planOfOther: null, css: [], settings: [], load: [], unload: [], on: false };
  for (const k of Object.keys(ADDONS)) if (Array.isArray(ADDONS[k]) && k !== "css") h[k] = [];
  return (LABS[key] = h);
}
function labFail(h, e) {
  console.error(`[block-and-conquer] Labs: ${h.name}`, e);
  if (h.failed) return;
  h.failed = true;
  // Out of the way until Roam reloads (or its switch is turned off and on again).
  setTimeout(() => {
    labStop(h.key);
    h.failed = false;
    notice(`Labs: ${h.name} ran into an error and was turned off until Roam reloads. Everything else works as usual.`);
    if (document.getElementById(PANEL_ID)) render();
  }, 0);
}
const labGuard = (h, f) =>
  function (...a) {
    try {
      const r = f.apply(this, a);
      return r && typeof r.then === "function" ? r.catch((e) => labFail(h, e)) : r;
    } catch (e) {
      labFail(h, e);
      return undefined;
    }
  };
function labStart(key) {
  const h = LABS[key];
  if (!h || h.on) return;
  h.on = true;
  h.added = [];
  try {
    for (const k of Object.keys(h)) {
      if (k === "css" || k === "settings" || k === "load" || k === "unload" || !Array.isArray(h[k]) || !Array.isArray(ADDONS[k])) continue;
      for (const f of h[k]) {
        const g = labGuard(h, f);
        g.rank = f.rank;
        ADDONS[k].push(g);
        h.added.push([k, g]);
      }
      // Hooks can set a rank (e.g. where a toolbar button sits); unranked ones keep their order after ranked ones.
      ADDONS[k].sort((x, y) => (x.rank ?? 50) - (y.rank ?? 50));
    }
    for (const [id, v] of Object.entries(h.views)) ADDONS.views[id] = { title: labGuard(h, v.title), view: labGuard(h, v.view) };
    for (const [id, v] of Object.entries(h.sideTabs))
      ADDONS.sideTabs[id] = {
        label: v.label,
        get views() {
          try {
            return v.views;
          } catch (e) {
            return [];
          }
        },
        body: labGuard(h, v.body),
      };
    if (h.planOwner) ADDONS.planOwner = labGuard(h, h.planOwner);
    if (h.planOfOther) ADDONS.planOfOther = labGuard(h, h.planOfOther);
    ADDONS.css.push(...h.css);
    refreshStyle();
    for (const f of h.load) f();
  } catch (e) {
    labFail(h, e);
    labStop(key);
  }
}
function labStop(key) {
  const h = LABS[key];
  if (!h || !h.on) return;
  h.on = false;
  for (const [k, g] of h.added || []) {
    const i = ADDONS[k].indexOf(g);
    if (i >= 0) ADDONS[k].splice(i, 1);
  }
  for (const id of Object.keys(h.views)) delete ADDONS.views[id];
  for (const id of Object.keys(h.sideTabs)) delete ADDONS.sideTabs[id];
  if (h.planOwner) ADDONS.planOwner = null;
  if (h.planOfOther) ADDONS.planOfOther = null;
  for (const c of h.css) ADDONS.css.splice(ADDONS.css.indexOf(c) >>> 0, 1);
  refreshStyle();
  for (const f of h.unload)
    try {
      f();
    } catch (e) {
      console.error(e);
    }
  if (h.views[ui.view]) ui.view = "day";
}

/* ================================================================ TEST BUILD
 * The onboarding branch installs beside the main extension: its own name, element ids and commands, and its own
 * pages (TEST.ns), so trying the first-run flow never touches the real setup. On merging to main, set TEST = null. */
const TEST = { name: "B&C test", ns: "Block & Conquer/New user", dayPlan: "Day plan (B&C test)", added: "Tasks added today (B&C test)" };
const APP = TEST ? TEST.name : "Block & Conquer";
const PANEL_ID = TEST ? "rpt-overlay" : "rp-overlay";
const STYLE_ID = TEST ? "rpt-style" : "rp-style";
const TOPBAR_ID = TEST ? "rpt-topbar-btn" : "rp-topbar-btn";
const DAY_PLAN = TEST ? TEST.dayPlan : "Day plan";

const TODO_RE = /^\{\{\[\[TODO\]\]\}\}\s*|^\{\{TODO\}\}\s*/;
const DONE_RE = /^\{\{\[\[DONE\]\]\}\}\s*|^\{\{DONE\}\}\s*/;
// Inline due dates: "due [[December 20th, 2026]]" (also "due: [[…]]" and the older "📅 [[…]]").
const DUE_RE = /(?:📅|\bdue:?)\s*\[\[([^\]]+)\]\]/i;
const DUE_STRIP_RE = /\s*(?:📅|\bdue:?)\s*\[\[[^\]]+\]\]/gi;
const SOMEDAY_RE = /\s*#someday\b/gi;
// Time estimates on a task line: ~15m, ~1h, ~1h30m, ~1.5h.
const EST_RE = /(^|\s)~(?!~)\s?(?:(\d+(?:[.,]\d+)?)\s?h)?\s?(?:(\d+)\s?m(?:in)?)?(?=$|[\s.,;)])/gi;
const REF_RE = /\(\(([^()\s]+)\)\)/;
const ELAPSED_RE = /\(\*\*(?:(\d+)\s*h\s*)?(\d+)\s*'\*\*\)/g;
const OPEN_SESSION_RE = /^`(\d{1,2}):(\d{2})`\s*$/;
const TIME_RE = /^\s*(\d{1,2}):(\d{2})\s*[-–—]\s*(\d{1,2}):(\d{2})\s*/;
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MON3 = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAY_MS = 86400000;

let extAPI = null;
let tickTimer = null;
const ui = {
  view: "day",
  date: today(),
  filter: "",
  showSomeday: false,
  unplannedOnly: false,
  collapsed: { stale: true },
  masterMode: "columns",
  mpath: [],
  mcol: 0,
  adding: null,
  sideTab: {},
  open: {},
  planMonth: null,
  sched: { sel: null, editing: null },
};

/* ---------------------------------------------------------------- settings */

/* Roam can still return a setting's old value right after a save, so values written here are read back from memory
 * until Roam has them. */
const settingPending = new Map();
function setting(key, fallback) {
  let v = extAPI && extAPI.settings.get(key);
  if (settingPending.has(key)) {
    const p = settingPending.get(key);
    if (v === p) settingPending.delete(key);
    v = p;
  }
  return v === undefined || v === null || v === "" ? fallback : v;
}
function setSetting(key, value) {
  settingPending.set(key, value);
  extAPI.settings.set(key, value);
}
const prefix = () => (TEST ? TEST.ns : "Block & Conquer"); // every graph uses the same page names
/* Whose plans these are. A solo graph has one plan per day, week and month. In a shared graph an add-on (collaboration)
 * names the person, and their plans carry their tag, e.g. "Day plan #[[Plans/Ana]]"; untagged plans count as yours too. */
const planTag = () => (ADDONS.planOwner && ADDONS.planOwner()) || "";
// Untagged plans are yours, not those of someone else you're looking at.
const planUntagged = () => !(ADDONS.planOfOther && ADDONS.planOfOther());
const dayPlanLabel = () => (planTag() ? `${DAY_PLAN} ${planTag()}` : DAY_PLAN);
const poolLabel = (key) => `${key.startsWith("m:") ? "Month" : "Week"} plan ${planTag()}`;
const ADDED_LABEL = TEST ? TEST.added : "Tasks added today"; // parent for tasks created in the planner, at the end of the daily note
const projectsTitle = () => `${prefix()}/Projects`;
const templatesTitle = () => `${prefix()}/Schedule templates`;
const yearTitle = (y) => `${prefix()}/${y}`;
const staleDays = () => Number(setting("staleDays", "90")) || 90;
/* --------------------------------------------------- Better Tasks bridge
 * Better Tasks (mlava/better-tasks) registers tools on window.RoamExtensionTools["better-tasks"].
 * When it's installed we change tasks through its bt_modify tool, so its pills, props and activity log stay right,
 * and we read the attribute names (and aliases) the user configured there. */
const BT_DEFAULTS = { due: "BT_attrDue", start: "BT_attrStart", gtd: "BT_attrGTD", project: "BT_attrProject" };
let btNames = null; // { due: [names...], start: [...], gtd: [...], project: [...] } from bt_get_attributes
const btTools = () => (typeof window !== "undefined" && window.RoamExtensionTools && window.RoamExtensionTools["better-tasks"]) || null;
const btTool = (name) => (btTools()?.tools || []).find((t) => t.name === name) || null;
/* "Better Tasks" setting: Automatic (on when Better Tasks is installed), Always, Never (Yes / No from before). */
function useBT() {
  const m = setting("btMode", "Automatic");
  return m === "Always" || m === "Yes" || (m !== "Never" && m !== "No" && !!btTools());
}
async function loadBTNames() {
  const tool = btTool("bt_get_attributes");
  if (!tool) return;
  try {
    const r = await tool.execute({});
    const out = {};
    for (const a of r?.attributes || []) if (BT_DEFAULTS[a.id]) out[a.id] = [a.name, ...(a.aliases || [])].filter(Boolean);
    if (Object.keys(out).length) btNames = out;
  } catch (e) {}
}
/* Every name an attribute may be stored under (configured name, aliases, default). */
const attrNamesFor = (which) => [...new Set([...(btNames?.[which] || []), BT_DEFAULTS[which]])];
const attrWriteName = (which) => (btNames?.[which] || [])[0] || BT_DEFAULTS[which];
/* Settings → Schedule hours, e.g. "7 – 22" (whole hours, 24-hour clock). */
const schedHours = () => {
  const m = String(setting("scheduleHours", "7 – 22")).match(/(\d{1,2})\D+(\d{1,2})/);
  const a = m ? Math.min(23, +m[1]) : 7;
  const b = m ? Math.min(24, +m[2]) : 22;
  return b > a ? [a, b] : [7, 22];
};
const dayStartHour = () => schedHours()[0];
const dayEndHour = () => schedHours()[1];

/* ------------------------------------------------------------------- dates */

function today() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}
const pad = (n) => String(n).padStart(2, "0");
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseYmd = (s) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};
function addDays(d, n) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  x.setHours(0, 0, 0, 0);
  return x;
}
/* Days that count for goals and pace: every day, or weekdays only. */
const isWork = (d, every) => every || (d.getDay() !== 0 && d.getDay() !== 6);
function wdCount(a, b, every) {
  let k = 0;
  for (let d = new Date(a); d <= b; d = addDays(d, 1)) if (isWork(d, every)) k++;
  return k;
}
function weekStartOf(d) {
  const ws = setting("weekStart", "Sunday") === "Monday" ? 1 : 0;
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return addDays(x, -((x.getDay() - ws + 7) % 7));
}
const monthKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
/* Month and week plans are blocks on the year page, addressed by key: "m:2026-12", "w:2026-11-29". */
const weekTitle = (d) => `w:${ymd(weekStartOf(d))}`;
const monthTitle = (d) => `m:${monthKey(d)}`;
const isMonthPool = (key) => String(key || "").startsWith("m:");
const api = () => window.roamAlphaAPI;
const dayTitle = (d) => api().util.dateToPageTitle(d);
const dayUid = (d) => api().util.dateToPageUid(d);
function titleToDate(t) {
  if (!t) return null;
  const iso = String(t).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) return new Date(+iso[1], +iso[2] - 1, +iso[3]);
  try {
    const d = api().util.pageTitleToDate(t);
    if (d && !isNaN(d)) {
      d.setHours(0, 0, 0, 0);
      return d;
    }
  } catch (e) {}
  return null;
}
const sameDay = (a, b) => !!(a && b) && ymd(a) === ymd(b);
const shortDate = (d) => d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
function weekNum(ws) {
  const s1 = weekStartOf(new Date(addDays(ws, 6).getFullYear(), 0, 1));
  return Math.round((ws - s1) / (7 * DAY_MS)) + 1;
}
function weekRange(ws) {
  const we = addDays(ws, 6);
  return ws.getMonth() === we.getMonth()
    ? `${MON3[ws.getMonth()]} ${ws.getDate()}–${we.getDate()}`
    : `${MON3[ws.getMonth()]} ${ws.getDate()} – ${MON3[we.getMonth()]} ${we.getDate()}`;
}
const hm = (mins) => `${Math.floor(mins / 60)}:${pad(mins % 60)}`; // how times are written in the graph (24-hour)
/* How times are shown: as the computer's clock shows them (12- or 24-hour). */
function use12h() {
  try {
    const hc = new Intl.DateTimeFormat(undefined, { hour: "numeric" }).resolvedOptions().hourCycle;
    return hc === "h11" || hc === "h12";
  } catch (e) {
    return false;
  }
}
const t12 = (mins, suffix = true) => {
  const h = Math.floor(mins / 60) % 24;
  const m = mins % 60;
  return `${h % 12 || 12}${m ? `:${pad(m)}` : ""}${suffix ? (h < 12 ? "am" : "pm") : ""}`;
};
const tm = (mins) => (use12h() ? t12(mins) : hm(mins));
// A range: "9–11:30am", "11am–1pm" in 12-hour; "9:00–11:30" in 24-hour.
const tmRange = (a, b) => {
  if (!use12h()) return `${hm(a)}–${hm(b)}`;
  const same = Math.floor(a / 720) === Math.floor(b / 720);
  return `${t12(a, !same)}–${t12(b)}`;
};
const hourLabel = (h) => (use12h() ? t12(h * 60) : `${h}:00`);

/* ------------------------------------------------------------------ helpers */

const q = (query, ...args) => api().data.q(query, ...args);
const gen = () => api().util.generateUID();
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function getString(uid) {
  const r = api().data.pull("[:block/string]", [":block/uid", uid]);
  return r ? r[":block/string"] : null;
}
function pageUidByTitle(title) {
  return cached(`page:${title}`, () => {
    const r = q("[:find ?u :in $ ?t :where [?p :node/title ?t] [?p :block/uid ?u]]", title);
    return r.length ? r[0][0] : null;
  });
}
/* --------------------------------------------------------------- undo
 * Every write goes through the helpers below. While an action runs (see act()), each helper records how to
 * reverse itself; one Undo replays those in reverse, so a drag, a checkbox or a whole template undoes as one step. */
let txn = null;
const undoStack = [];
const record = (label, fn) => txn && txn.push({ label, fn });
function parentOf(uid) {
  const r = q("[:find ?pu ?o :in $ ?u :where [?b :block/uid ?u] [?p :block/children ?b] [?p :block/uid ?pu] [?b :block/order ?o]]", uid);
  return r.length ? { parent: r[0][0], order: r[0][1] } : null;
}
function subtree(uid) {
  return { uid, string: getString(uid) ?? "", children: childrenOf(uid).map((c) => subtree(c.uid)) };
}
async function restoreTree(node, parent, order) {
  await api().data.block.create({ location: { "parent-uid": parent, order }, block: { uid: node.uid, string: node.string } });
  for (let i = 0; i < node.children.length; i++) await restoreTree(node.children[i], node.uid, i);
}

async function ensurePage(title, uid) {
  invalidate();
  const existing = pageUidByTitle(title);
  if (existing) return existing;
  const u = uid || gen();
  await api().data.page.create({ page: { title, uid: u } });
  record("create page", () => api().data.page.delete({ page: { uid: u } }));
  return u;
}
async function createBlock(parentUid, string, order = "last", uid, extra = {}) {
  invalidate();
  scanTags(string);
  const u = uid || gen();
  await api().data.block.create({ location: { "parent-uid": parentUid, order }, block: { string, uid: u, ...extra } });
  record("create", () => api().data.block.delete({ block: { uid: u } }));
  return u;
}
/* Task lines written in this change; act() adds their new tags to the Tags page. */
let tagScan = [];
const scanTags = (string) => txn && (TODO_RE.test(string) || DONE_RE.test(string)) && tagScan.push(string);
async function updateBlock(uid, string) {
  invalidate();
  scanTags(string);
  const old = getString(uid);
  await api().data.block.update({ block: { uid, string } });
  if (old != null && old !== string) record("edit", () => api().data.block.update({ block: { uid, string: old } }));
}
/* Renames a page the way Roam does (every [[link]] and #tag to it follows). */
async function renamePage(pageUid, oldTitle, newTitle) {
  invalidate();
  await api().data.page.update({ page: { uid: pageUid, title: newTitle } });
  record("rename", () => api().data.page.update({ page: { uid: pageUid, title: oldTitle } }));
}
async function deleteBlock(uid) {
  invalidate();
  const where = parentOf(uid);
  const tree = where ? subtree(uid) : null;
  await api().data.block.delete({ block: { uid } });
  if (tree) record("delete", () => restoreTree(tree, where.parent, where.order));
}
async function moveBlock(uid, parentUid, order = "last") {
  invalidate();
  const where = parentOf(uid);
  await api().data.block.move({ location: { "parent-uid": parentUid, order }, block: { uid } });
  if (where) record("move", () => api().data.block.move({ location: { "parent-uid": where.parent, order: where.order }, block: { uid } }));
}
function childrenOf(uid) {
  return cached(`kids:${uid}`, () =>
    q("[:find ?u ?s ?o :in $ ?pu :where [?p :block/uid ?pu] [?p :block/children ?c] [?c :block/uid ?u] [?c :block/string ?s] [?c :block/order ?o]]", uid)
      .map(([u, s, o]) => ({ uid: u, string: s, order: o }))
      .sort((a, b) => a.order - b.order)
  ).map((c) => ({ ...c }));
}

let hierTitles = [];
/* Plain text for display: drop checkbox, inline due/someday and project tags; resolve one level of block refs. */
function plain(s, tags = null) {
  if (!s) return "";
  // Hide inline due marks only when the link really is a date ("due [[Steve]]" stays as written).
  let t = s.replace(TODO_RE, "").replace(DONE_RE, "").replace(DUE_STRIP_RE, (m) => (titleToDate(m.match(/\[\[([^\]]+)\]\]/)[1]) ? "" : m)).replace(SOMEDAY_RE, "").replace(EST_RE, (m, sp, h, mm) => (h || mm ? sp : m));
  for (const h of hierTitles) {
    t = t.replace(new RegExp(`\\s*#\\[\\[${reEsc(h)}\\]\\]`, "g"), "");
    if (/^[\w\-/]+$/.test(h)) t = t.replace(new RegExp(`\\s*#${reEsc(h)}(?![\\w\\-/])`, "g"), "");
  }
  t = t.replace(/\[([^\]]*)\]\(\(\(([^()\s]+)\)\)\)/g, "$1");
  t = t.replace(/\(\(([^()\s]+)\)\)/g, (m, uid) => {
    const r = getString(uid);
    return r == null ? m : plain(r);
  });
  for (const f of ADDONS.strip) {
    const r = f(t); // a lab can take its own tags out of the text (Collaboration: people)
    if (typeof r === "string" && r.trim()) t = r;
  }
  // Tags come out of the text when the caller shows them as chips (pass an array to collect them).
  if (tags) t = t.replace(/(^|\s)#(?:\[\[([^\]]+)\]\]|([\w\-/]+))(?![\w\-/])/g, (m, sp, a, b) => {
    const n = (a || b).trim();
    if (!showTag(n)) return m;
    if (!tags.some((x) => x.toLowerCase() === n.toLowerCase())) tags.push(n);
    return sp;
  }).replace(/\s{2,}/g, " ");
  t = t.replace(/#\[\[([^\]]+)\]\]/g, "#$1").replace(/\[\[([^\]]+)\]\]/g, "$1");
  t = t.replace(/\*\*|__|\^\^|~~/g, "").replace(/\{\{[^}]*\}\}/g, "").trim();
  return t.length > 160 ? t.slice(0, 157) + "…" : t;
}

/* Tags that show as chips: not Roam's own (#.class), types, or tags a lab keeps quiet. */
const TYPE_TAGS = new Set(["project", "milestone", "category", "someday", "roadmap", "roadmap-archived"]);
const showTag = (n) => !!n && !n.startsWith(".") && !TYPE_TAGS.has(n.toLowerCase()) && !NODE_QUIET_TAGS.has(n.toLowerCase());

/* Tag colors and icons, kept on the Block & Conquer/Tags page: one block per tag, Color:: and Icon:: under it. */
const tagsTitle = () => `${prefix()}/Tags`;
const tagName = (s) => String(s || "").trim().replace(/^#/, "").replace(/^\[\[(.*)\]\]$/, "$1").trim();
let tagStyleCache = null;
function tagStyles() {
  if (tagStyleCache) return tagStyleCache.map;
  const map = {};
  const uid = pageUidByTitle(tagsTitle());
  if (uid)
    for (const c of childrenOf(uid)) {
      const n = tagName(c.string).toLowerCase();
      if (!n) continue;
      const st = { uid: c.uid, name: tagName(c.string) };
      for (const k of childrenOf(c.uid)) {
        const m = k.string.match(/^\s*(color|icon)::\s*(.*)$/i);
        if (m) st[m[1].toLowerCase()] = { uid: k.uid, value: m[2].trim() };
      }
      map[n] = st;
    }
  tagStyleCache = { map };
  return map;
}
function tagColor(n) {
  const c = tagStyles()[n.toLowerCase()]?.color?.value.toLowerCase();
  if (c && BLOCK_COLORS.includes(c)) return c;
  let h = 0;
  for (const ch of n.toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const pal = BLOCK_COLORS.filter((c) => c !== "slate");
  return pal[h % pal.length];
}
const tagIcon = (n) => tagStyles()[n.toLowerCase()]?.icon?.value || "";
/* A tag as a chip; clicking it picks its color and icon. */
const tagChip = (n, still = false) => {
  const ic = tagIcon(n);
  const inner = `${ic ? `<span class="rp-tagico">${esc(ic)}</span>` : ""}${esc(n)}`;
  return still
    ? `<span class="rp-tagchip rp-c-${tagColor(n)}">${inner}</span>`
    : `<button class="rp-tagchip rp-c-${tagColor(n)}" data-tagpick="${esc(n)}" title="#${esc(n)}: click to pick its color and icon">${inner}</button>`;
};
const tagChips = (tags) => tags.map(tagChip).join("");
/* The tags offered when you type #: the ones on the Tags page, in its order. */
const knownTags = () => Object.values(tagStyles()).map((st) => st.name);
/* New tags on task lines go on the Tags page, so they're offered next time. */
async function rememberTags(strings) {
  const known = tagStyles();
  const add = [];
  for (const s of strings) {
    const tags = [];
    plain(s, tags);
    for (const n of tags) if (!known[n.toLowerCase()] && !add.some((x) => x.toLowerCase() === n.toLowerCase())) add.push(n);
  }
  if (!add.length) return;
  const page = await ensurePage(tagsTitle());
  // Each gets its starting color written down, so the page shows it and you can change it there.
  for (const n of add) await createBlock(await createBlock(page, /^[\w\-/]+$/.test(n) ? `#${n}` : `#[[${n}]]`), `Color:: ${tagColor(n)}`);
}

function minutesIn(s) {
  let total = 0;
  for (const m of String(s || "").matchAll(ELAPSED_RE)) total += Number(m[1] || 0) * 60 + Number(m[2]);
  return total;
}
const fmtMin = (m) => (m < 60 ? `${m}m` : `${Math.floor(m / 60)}h${m % 60 ? pad(m % 60) : ""}`);
/* "32h 25m", "4h", "45m": durations in stats and totals. */
const fmtDur = (m) => {
  m = Math.round(m);
  const h = Math.floor(m / 60);
  return h ? `${h}h${m % 60 ? ` ${pad(m % 60)}m` : ""}` : `${m}m`;
};
/* Minutes estimated on a task line ("~45m", "~1h30m"), or null. */
function parseEstimate(s) {
  let total = null;
  for (const m of String(s || "").matchAll(EST_RE)) {
    if (!m[2] && !m[3]) continue;
    total = (total || 0) + Math.round(parseFloat(String(m[2] || "0").replace(",", ".")) * 60) + Number(m[3] || 0);
  }
  return total;
}
const estText = (m) => (m < 60 ? `${m}m` : `${Math.floor(m / 60)}h${m % 60 ? `${m % 60}m` : ""}`);

/* Time block labels: "9:00-11:00 Deep work" -> {start:540, end:660, name:"Deep work"} */
function parseBlock(label) {
  const m = String(label || "").match(TIME_RE);
  if (!m) return { start: null, end: null, name: plain(label) || label };
  return { start: +m[1] * 60 + +m[2], end: +m[3] * 60 + +m[4], name: plain(String(label).replace(TIME_RE, "")) };
}
/* Time-block colors, remembered by block name ("Deep work" is always the same color). */
const BLOCK_COLORS = ["blue", "teal", "green", "amber", "coral", "rose", "violet", "slate"];
function colorMap() {
  const m = setting("blockColors", null);
  if (m && typeof m === "object") return m;
  try {
    return m ? JSON.parse(m) : {};
  } catch (e) {
    return {};
  }
}
const colorKey = (name) => String(name || "").trim().toLowerCase();
const colorFor = (name) => colorMap()[colorKey(name)] || null;
function setColorFor(name, color) {
  const m = { ...colorMap() };
  if (color) m[colorKey(name)] = color;
  else delete m[colorKey(name)];
  extAPI.settings.set("blockColors", m);
}
const colorCls = (name) => (colorFor(name) ? `rp-c-${colorFor(name)}` : "");

const blockLabel = (start, end, name) => (start == null ? name : `${hm(start)}-${hm(end)} ${name}`.trim());

/* -------------------------------------------------------------------- data */

/* Attribute child blocks (Better Tasks) of open TODOs: { taskUid: { uid, value } } */
function attrRows(attrName) {
  return cached(`attr:${attrName}`, () => q(
    `[:find ?tuid ?cuid ?cs :in $ ?an :where [?todo :node/title "TODO"] [?b :block/refs ?todo] [?b :block/uid ?tuid]
      [?a :node/title ?an] [?b :block/children ?c] [?c :block/refs ?a] [?c :block/uid ?cuid] [?c :block/string ?cs]]`,
    attrName
  ));
}
function attrMap(which) {
  const out = {};
  for (const [t, c, s] of attrNamesFor(which).flatMap((n) => attrRows(n))) {
    const i = s.indexOf("::");
    if (i < 0) continue;
    out[t] = { uid: c, value: s.slice(i + 2).trim() };
  }
  return out;
}
const linkOf = (v) => {
  const m = String(v || "").match(/\[\[([^\]]+)\]\]/);
  return m ? m[1] : String(v || "").replace(/^#/, "").trim();
};

function getTasks() {
  const rows = q(`[:find ?uid ?s ?pt ?ct
    :where [?todo :node/title "TODO"] [?b :block/refs ?todo] [?b :block/string ?s]
           [?b :block/uid ?uid] [?b :block/page ?p] [?p :node/title ?pt]
           [(get-else $ ?b :create/time 0) ?ct]]`);
  const due = attrMap("due");
  const gtd = attrMap("gtd");
  const proj = attrMap("project");
  const start = attrMap("start");
  const projPage = projectsTitle();
  return rows
    .filter((r) => TODO_RE.test(r[1]) && r[2] !== projPage) // checkboxes on the projects page are projects and milestones
    .map(([uid, s, page, created]) => {
      const dm = [...s.matchAll(new RegExp(DUE_RE.source, "gi"))].find((m) => titleToDate(m[1]));
      return {
        uid,
        raw: s,
        text: plain(s),
        page,
        created,
        due: due[uid] ? titleToDate(linkOf(due[uid].value)) : dm ? titleToDate(dm[1]) : null,
        someday: /#someday\b/i.test(s) || (gtd[uid] && /someday/i.test(gtd[uid].value)),
        project: proj[uid] ? linkOf(proj[uid].value) : null,
        start: start[uid] ? titleToDate(linkOf(start[uid].value)) : null,
        estimate: parseEstimate(s),
        attrs: { due: due[uid], gtd: gtd[uid], project: proj[uid], start: start[uid] },
      };
    });
}

/* All day plans: { "2026-12-02": { date, planUid, sections:[{uid,label,order,start,end,name,entries}] } } */
function getDayPlans() {
  const plans = {};
  const labels = !planTag() ? [DAY_PLAN] : planUntagged() ? [dayPlanLabel(), DAY_PLAN] : [dayPlanLabel()];
  const planRows = q(
    `[:find ?puid ?pt ?s :in $ [?s ...] :where [?plan :block/string ?s]
      [?plan :block/uid ?puid] [?plan :block/page ?pg] [?pg :node/title ?pt]]`,
    labels
  );
  const byUid = {};
  // A tagged plan wins over an untagged one on the same day.
  planRows.sort((a, b) => labels.indexOf(b[2]) - labels.indexOf(a[2]));
  for (const [planUid, pt] of planRows) {
    const date = titleToDate(pt);
    if (!date) continue;
    if (plans[ymd(date)]) delete byUid[plans[ymd(date)].planUid];
    plans[ymd(date)] = byUid[planUid] = { date, planUid, sections: [] };
  }
  const ids = Object.keys(byUid);
  if (!ids.length) return plans;
  const secRows = q(
    `[:find ?puid ?suid ?ss ?so :in $ [?puid ...] :where [?plan :block/uid ?puid] [?plan :block/children ?sec] [?sec :block/uid ?suid]
      [?sec :block/string ?ss] [?sec :block/order ?so]]`,
    ids
  );
  const secs = {};
  for (const [puid, suid, ss, so] of secRows) {
    const p = byUid[puid];
    if (!p) continue;
    const sec = { uid: suid, label: ss, order: so, entries: [], ...parseBlock(ss) };
    p.sections.push(sec);
    secs[suid] = { sec, plan: p };
  }
  const entRows = q(
    `[:find ?suid ?ruid ?rs ?ro :in $ [?puid ...] :where [?plan :block/uid ?puid]
      [?plan :block/children ?sec] [?sec :block/uid ?suid] [?sec :block/children ?r]
      [?r :block/uid ?ruid] [?r :block/string ?rs] [?r :block/order ?ro]]`,
    ids
  );
  const entries = {};
  for (const [suid, ruid, rs, ro] of entRows) {
    const s = secs[suid];
    if (!s) continue;
    const m = rs.match(REF_RE);
    const e = { uid: ruid, raw: rs, order: ro, taskUid: m ? m[1] : null, sessions: [], date: s.plan.date, section: s.sec };
    s.sec.entries.push(e);
    entries[ruid] = e;
  }
  const sesRows = q(
    `[:find ?ruid ?cuid ?cs ?co :in $ [?puid ...] :where [?plan :block/uid ?puid]
      [?plan :block/children ?sec] [?sec :block/children ?r] [?r :block/uid ?ruid]
      [?r :block/children ?c] [?c :block/uid ?cuid] [?c :block/string ?cs] [?c :block/order ?co]]`,
    ids
  );
  for (const [ruid, cuid, cs, co] of sesRows) if (entries[ruid]) entries[ruid].sessions.push({ uid: cuid, raw: cs, order: co });
  for (const p of Object.values(plans)) {
    p.sections.sort(bySectionTime);
    for (const s of p.sections) {
      s.entries.sort((a, b) => a.order - b.order);
      for (const e of s.entries) {
        e.sessions.sort((a, b) => a.order - b.order);
        e.minutes = minutesIn(e.raw) + e.sessions.reduce((n, x) => n + minutesIn(x.raw), 0);
        e.open = e.sessions.find((x) => OPEN_SESSION_RE.test(x.raw)) || null;
      }
    }
  }
  return plans;
}
/* Untimed sections first (in outline order), then timed ones by start time. */
function bySectionTime(a, b) {
  if (a.start == null && b.start == null) return a.order - b.order;
  if (a.start == null) return -1;
  if (b.start == null) return 1;
  return a.start - b.start || a.order - b.order;
}

/* ---------------------------------------------------- year page (plans) */

const yearOfKey = (key) => Number(String(key).slice(2, 6));
function keyStart(key) {
  return key.startsWith("m:") ? new Date(yearOfKey(key), Number(key.slice(7, 9)) - 1, 1) : parseYmd(key.slice(2));
}
/* Breadcrumb-friendly labels: "December", "Week 49 · Nov 29 – Dec 5". */
function containerLabel(key) {
  if (key.startsWith("m:")) return MONTHS[keyStart(key).getMonth()];
  const ws = keyStart(key);
  return `Week ${weekNum(ws)} · ${weekRange(ws)}`;
}
function parseContainer(label, year) {
  const t = plain(label).trim();
  const mi = MONTHS.indexOf(t);
  if (mi >= 0) return `m:${year}-${pad(mi + 1)}`;
  const w = t.match(/·\s*([A-Z][a-z]{2})\s+(\d{1,2})/);
  if (w && MON3.includes(w[1])) return `w:${ymd(new Date(year, MON3.indexOf(w[1]), +w[2]))}`;
  return null;
}
/* Months sort just before the week that holds their 1st, so the page reads like the Weeks view. */
function sortValue(key) {
  const s = keyStart(key);
  return key.startsWith("m:") ? weekStartOf(s).getTime() - 1 : s.getTime();
}
function yearIndex(year) {
  const pageUid = pageUidByTitle(yearTitle(year));
  if (!pageUid) return { pageUid: null, containers: [] };
  const containers = childrenOf(pageUid)
    .map((c) => ({ ...c, key: parseContainer(c.string, year) }))
    .filter((c) => c.key);
  return { pageUid, containers };
}
function findContainer(key) {
  return yearIndex(yearOfKey(key)).containers.find((c) => c.key === key) || null;
}
/* A month/week plan's entries: tasks as ((uid)), projects as [[Project]]. */
function getPool(key) {
  const c = findContainer(key);
  if (!c) return [];
  const own = planTag() && childrenOf(c.uid).find((k) => k.string === poolLabel(key));
  return [...(own ? childrenOf(own.uid) : []), ...(planUntagged() ? childrenOf(c.uid) : [])]
    .map(({ uid, string: raw, order }) => {
      const m = raw.match(REF_RE);
      if (m) return { uid, raw, order, taskUid: m[1] };
      // A project, optionally with hours set aside for it: [[Project]] ~5h
      const p = raw.match(/^\s*#?\[\[([^\]]+)\]\]\s*(~\s?[\d.,hm ]+)?\s*$/);
      return p ? { uid, raw, order, project: p[1], hours: p[2] ? parseEstimate(p[2]) : null } : null;
    })
    .filter(Boolean);
}
async function ensurePool(key) {
  const uid = await ensureContainer(key);
  if (!planTag()) return uid;
  const own = childrenOf(uid).find((k) => k.string === poolLabel(key));
  return own ? own.uid : createBlock(uid, poolLabel(key), "last");
}
async function ensureContainer(key) {
  const found = findContainer(key);
  if (found) return found.uid;
  const year = yearOfKey(key);
  const pageUid = await ensurePage(yearTitle(year));
  const all = childrenOf(pageUid);
  const mine = sortValue(key);
  // Insert after every dated container that sorts before this one.
  let order = 0;
  all.forEach((c, i) => {
    const k = parseContainer(c.string, year);
    if (k && sortValue(k) < mine) order = i + 1;
  });
  const uid = gen();
  await createBlock(pageUid, containerLabel(key), order, uid);
  return uid;
}

/* ------------------------------------------------------- schedule templates */

/* [{uid, name, days:{sunday:[labels], ...}}] */
function getTemplates() {
  const pageUid = pageUidByTitle(templatesTitle());
  if (!pageUid) return [];
  return childrenOf(pageUid)
    .filter((t) => t.string.trim() && t.string.trim() !== BLOCK_GOALS_LABEL)
    .map((t) => {
      const days = {};
      for (const d of childrenOf(t.uid)) {
        const key = plain(d.string).toLowerCase().replace(/[^a-z]/g, "");
        days[key] = childrenOf(d.uid).map((b) => b.string).filter((s) => s.trim());
      }
      return { uid: t.uid, name: plain(t.string), days };
    });
}
/* Weekly goals for kinds of time blocks, by block name, on the templates page:
 *   Goals for time blocks
 *     Deep work: at least 15h a week
 *     Admin: at most 4h a week */
const BLOCK_GOALS_LABEL = "Goals for time blocks";
const BLOCK_GOAL_RE = /^(.+?):\s*at (least|most)\s+(\S+)\s+(?:a|per|\/)\s*week\s*$/i;
function getBlockGoals() {
  const out = {};
  const pageUid = pageUidByTitle(templatesTitle());
  const holder = pageUid && childrenOf(pageUid).find((c) => c.string.trim() === BLOCK_GOALS_LABEL);
  if (!holder) return out;
  for (const c of childrenOf(holder.uid)) {
    const m = c.string.trim().match(BLOCK_GOAL_RE);
    const mins = m && parseEstimate(`~${m[3]}`);
    if (!mins) continue;
    const g = (out[colorKey(m[1])] = out[colorKey(m[1])] || { name: m[1].trim() });
    g[m[2].toLowerCase() === "least" ? "goal" : "limit"] = { mins, per: "week", uid: c.uid };
  }
  return out;
}
const defaultTemplate = () => {
  const name = setting("defaultTemplate", "");
  return name ? getTemplates().find((t) => t.name === name) || null : null;
};
function templateDay(tpl, date) {
  if (!tpl) return null;
  const name = WEEKDAYS[date.getDay()].toLowerCase();
  const group = date.getDay() === 0 || date.getDay() === 6 ? "weekend" : "weekdays";
  return tpl.days[name] || tpl.days[name.slice(0, 3)] || tpl.days[group] || tpl.days.default || null;
}
/* Ghost sections for a day with no plan yet: the default template, else the "Default day sections" setting. */
function sectionsFor(date) {
  const fromTpl = templateDay(defaultTemplate(), date);
  if (fromTpl && fromTpl.length) return fromTpl;
  return String(setting("defaultSections", "Anytime"))
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

/* Everything in one snapshot, reused between renders until something changes:
 * any write through the helpers above, an undo, a refresh, or typing/clicking in Roam itself. */
let snapCache = null;
let snapAt = 0;
const SNAP_MAX_AGE = 60000;
/* Graph reads shared by everything until the graph changes: one render, the full and the filtered snapshot, add-ons.
 * Cleared with the snapshot (every write helper and every edit in Roam itself calls invalidate). */
let readCache = new Map();
function cached(key, fn) {
  if (!readCache.has(key)) readCache.set(key, fn());
  return readCache.get(key);
}
function invalidate() {
  snapCache = null;
  tagStyleCache = null;
  readCache = new Map();
}
function snapshot() {
  if (snapCache && Date.now() - snapAt < SNAP_MAX_AGE) return snapCache;
  snapAt = Date.now(); // before building, so anything cached during the build belongs to this snapshot
  snapCache = buildSnapshot();
  return snapCache;
}
function buildSnapshot() {
  const tasks = getTasks();
  const taskMap = Object.fromEntries(tasks.map((t) => [t.uid, t]));
  const plans = getDayPlans();
  const planned = {};
  const minutes = {};
  let running = null;
  for (const p of Object.values(plans))
    for (const s of p.sections)
      for (const e of s.entries) {
        if (!e.taskUid) continue;
        (planned[e.taskUid] = planned[e.taskUid] || []).push(p.date);
        minutes[e.taskUid] = (minutes[e.taskUid] || 0) + e.minutes;
        if (e.open) running = e;
      }
  const snap = { tasks, taskMap, plans, planned, minutes, running, pools: {}, kids: taskKids() };
  // Add-ons can narrow the task lists (whose tasks to show), judging each task against the full snapshot.
  // Every task stays findable by uid.
  if (!ADDONS.taskFilter.length) return snap;
  return { ...snap, tasks: tasks.filter((t) => ADDONS.taskFilter.every((f) => f(t, snap))), full: snap };
}
function pool(snap, title) {
  return snap.pools[title] || (snap.pools[title] = getPool(title));
}

/* --------------------------------------------------------- categories/projects
 * A task belongs to the deepest node it names directly (BT_attrProject, a #tag or [[link]] in the task).
 * Failing that, the deepest node whose page it lives on or sits under. Otherwise: Inbox.
 */

/* Entries on the projects page: "[[PhD]] 🎓" (category), "{{[[TODO]]}} [[Writing]] #project",
 * "{{[[TODO]]}} [[Chapter 2 draft]] #milestone due [[January 15th, 2027]]".
 * The type tag is the source of truth; the outline level only suggests it (1 category, 2 project, 3+ milestone)
 * and is used to tag new entries automatically. */
const TYPE_TAG_RE = /\s*#(?:\[\[)?(category|project|milestone)(?:\]\])?(?![\w\-/])/i;
const typeByDepth = (d) => (d === 0 ? "category" : d === 1 ? "project" : "milestone");
const entryCore = (s) => s.replace(TODO_RE, "").replace(DONE_RE, "").replace(new RegExp(TYPE_TAG_RE.source, "gi"), "").replace(DUE_STRIP_RE, "");
const nodeTitleOf = (s) => {
  let c = entryCore(s);
  for (const t of NODE_QUIET_TAGS) c = c.replace(new RegExp(`\\s*#(?:\\[\\[)?${reEsc(t)}(?:\\]\\])?(?![\\w\\-/])`, "gi"), "");
  const m = c.match(/#?\[\[([^\]]+)\]\]/) || c.match(/(?:^|\s)#([\w\-/]+)/);
  return (m ? m[1] : plain(c)).trim();
};

function getTree() {
  const title = projectsTitle();
  const pageUid = pageUidByTitle(title);
  if (!pageUid) return null;
  const rows = cached(`tree:${title}`, () =>
    q(
      `[:find ?puid ?uid ?s ?o :in $ ?t :where [?p :node/title ?t] [?b :block/page ?p] [?b :block/uid ?uid]
      [?b :block/string ?s] [?b :block/order ?o] [?par :block/children ?b] [?par :block/uid ?puid]]`,
      title
    )
  );
  const nodes = {};
  const attrDue = {};
  const nodeAttrs = {};
  for (const [puid, uid, s, o] of rows) {
    if (!s.trim()) continue;
    if (isAttrLine(s)) {
      // A due-date attribute under a project or milestone (Better Tasks style).
      const name = s.slice(0, s.indexOf("::")).trim();
      if (attrNamesFor("due").includes(name)) attrDue[puid] = titleToDate(linkOf(s.slice(s.indexOf("::") + 2)));
      // Color::, Icon::, Goal::, Limit:: set from the node's menu.
      const key = NODE_ATTRS[name.toLowerCase()];
      if (key) (nodeAttrs[puid] = nodeAttrs[puid] || {})[key] = { uid, value: s.slice(s.indexOf("::") + 2).trim() };
      continue;
    }
    const tag = s.match(TYPE_TAG_RE);
    const dm = [...s.matchAll(new RegExp(DUE_RE.source, "gi"))].find((m) => titleToDate(m[1]));
    nodes[uid] = {
      uid, parentUid: puid, raw: s, label: "", title: nodeTitleOf(s), order: o, children: [], tasks: [], depth: 0,
      tag: tag ? tag[1].toLowerCase() : null,
      done: DONE_RE.test(s),
      checkable: TODO_RE.test(s) || DONE_RE.test(s),
      due: dm ? titleToDate(dm[1]) : null,
    };
  }
  for (const [u, d] of Object.entries(attrDue)) if (nodes[u] && d && !nodes[u].due) nodes[u].due = d;
  for (const [u, a] of Object.entries(nodeAttrs)) {
    const n = nodes[u];
    if (!n) continue;
    n.attrs = a;
    const c = a.color && a.color.value.toLowerCase();
    if (BLOCK_COLORS.includes(c)) n.color = c;
    const ic = a.icon && a.icon.value.toLowerCase();
    if (NODE_ICONS[ic]) n.icon = ic;
    if (a.goal) n.goal = parseGoal(a.goal.value);
    if (a.limit) n.limit = parseGoal(a.limit.value);
    if (a.days) n.days = parseDays(a.days.value);
  }
  const roots = [];
  for (const n of Object.values(nodes)) {
    const p = nodes[n.parentUid];
    if (p) p.children.push(n);
    else if (n.parentUid === pageUid) roots.push(n);
  }
  const sortRec = (list, depth, parent) => {
    list.sort((a, b) => a.order - b.order);
    for (const n of list) {
      n.depth = depth;
      n.parent = parent;
      sortRec(n.children, depth + 1, n);
    }
  };
  // The explanation block at the top (a quote, "> …") and everything under it isn't part of the outline.
  const drop = (n) => {
    delete nodes[n.uid];
    n.children.forEach(drop);
  };
  for (const r of roots.filter((n) => n.raw.trim().startsWith(">"))) {
    drop(r);
    roots.splice(roots.indexOf(r), 1);
  }
  sortRec(roots, 0, null);
  hierTitles = Object.values(nodes).map((n) => n.title);
  const quiet = [...NODE_QUIET_TAGS].map((t) => new RegExp(`\\s*#(?:\\[\\[)?${reEsc(t)}(?:\\]\\])?(?![\\w\\-/])`, "gi"));
  for (const n of Object.values(nodes)) {
    // An estimate on the line (~24h) is the node's; tags add-ons keep there (#roadmap) aren't part of its name.
    n.estimate = parseEstimate(n.raw);
    n.tags = [...n.raw.matchAll(/(?:^|\s)#(?:\[\[([^\]]+)\]\]|([\w\-/]+))/g)].map((m) => (m[1] || m[2]).toLowerCase());
    let core = entryCore(n.raw).replace(EST_RE, "$1");
    for (const re of quiet) core = core.replace(re, "");
    n.label = core.replace(/#?\[\[([^\]]+)\]\]/g, "$1").replace(/\*\*|__/g, "").trim();
    n.type = n.tag || typeByDepth(n.depth);
  }
  const byTitle = {};
  for (const n of Object.values(nodes)) (byTitle[n.title.toLowerCase()] = byTitle[n.title.toLowerCase()] || []).push(n);
  return { pageUid, roots, nodes, byTitle };
}

/* Tags an add-on writes on a project's or milestone's line that aren't part of its name (Roadmaps: roadmap). */
const NODE_QUIET_TAGS = new Set();
/* Attribute lines under a category, project or milestone, written from its menu in the Master list. */
const NODE_ATTRS = { color: "color", colour: "color", icon: "icon", goal: "goal", limit: "limit", days: "days" };
const GOAL_PERS = ["day", "week", "month"];
/* "Days:: every day" or "Days:: weekdays" under a category, project or milestone; Master list and Roadmaps read and write the same line. */
const parseDays = (v) => (/every/i.test(v) ? "every" : /week/i.test(v) ? "weekdays" : null);
const defaultEvery = () => setting("daysCount", "Weekdays") === "Every day";
/* Whether a node's goals and pace count every day: its own Days line, else its parent's, up to the setting (weekdays). */
function nodeEvery(n) {
  for (let x = n; x; x = x.parent) if (x.days) return x.days === "every";
  return defaultEvery();
}
/* "5h / week", "30m a day", "20h per month" -> {mins, per} */
function parseGoal(v) {
  const m = String(v || "").match(/^\s*~?\s*([\d.,]+\s*h(?:\s*\d+\s*m)?|[\d]+\s*m(?:in)?|[\d.,]+)\s*(?:\/|a|per|each)?\s*(day|week|month)?/i);
  if (!m) return null;
  const amt = /[hm]/i.test(m[1]) ? parseEstimate(`~${m[1].replace(/\s+/g, "")}`) : Math.round(parseFloat(m[1].replace(",", ".")) * 60);
  return amt ? { mins: amt, per: (m[2] || "week").toLowerCase() } : null;
}
const goalText = (g) => `${estText(g.mins)} / ${g.per}`;
/* Set or clear one attribute line (Color::, Icon::, Goal::, Limit::) under a node. */
async function setNodeAttr(n, key, value) {
  const name = { color: "Color", icon: "Icon", goal: "Goal", limit: "Limit", days: "Days" }[key];
  const cur = n.attrs && n.attrs[key];
  if (!value) return cur && deleteBlock(cur.uid);
  const str = `${name}:: ${value}`;
  if (cur) {
    if (getString(cur.uid) !== str) await updateBlock(cur.uid, str);
  } else await createBlock(n.uid, str, 0);
}
/* A node's color: its own, else its category's (projects use shades of it in Stats). */
function nodeColor(n) {
  for (let x = n; x; x = x.parent) if (x.color) return x.color;
  return null;
}

const HEADER_TITLE = "> **How this page works** (Block & Conquer)";
const HEADER_LINES = [
  "Top-level blocks are **categories**, such as `[[PhD]]` or `[[Home stuff]]`.",
  "Blocks nested under a category are **projects** (`#project`). Blocks nested under a project are **milestones** (`#milestone`).",
  "New entries are tagged automatically by their level. The tag is what counts, so change it to override (e.g. make a top-level entry `#project`).",
  "Projects and milestones have a checkbox. Check one off to mark it done and hide it from the planner. Add `due [[January 15th, 2027]]` for a due date.",
  "A task belongs to a project when it tags or links the project's page (`#[[Writing]]`), or is written on or under that page.",
];
/* Put the explanation block at the top of the projects page if it isn't there. */
async function ensureProjectsHeader() {
  const pageUid = pageUidByTitle(projectsTitle());
  if (!pageUid) return false;
  if (childrenOf(pageUid).some((c) => c.string.trim().startsWith(">"))) return false;
  const h = gen();
  await api().data.block.create({ location: { "parent-uid": pageUid, order: 0 }, block: { uid: h, string: HEADER_TITLE, open: false } });
  for (let i = 0; i < HEADER_LINES.length; i++) await api().data.block.create({ location: { "parent-uid": h, order: i }, block: { string: HEADER_LINES[i] } });
  return true;
}

/* Tag untagged projects and milestones (levels 2 and 3+) and give them a checkbox. Categories stay as written. */
/* Returns whether it changed anything. */
async function ensureTypeTags() {
  let changed = await ensureProjectsHeader();
  const tree = getTree();
  if (!tree) return changed;
  for (const n of Object.values(tree.nodes)) {
    if (n.tag || n.depth === 0) continue;
    let s = n.raw;
    if (!n.checkable) s = `{{[[TODO]]}} ${s}`;
    await api().data.block.update({ block: { uid: n.uid, string: `${s} #${typeByDepth(n.depth)}` } });
    changed = true;
  }
  return changed;
}

function getTaskContexts() {
  return cached("contexts", readTaskContexts);
}
function readTaskContexts() {
  const direct = {};
  const around = {};
  const put = (map, u, t) => (map[u] = map[u] || new Set()).add(String(t).toLowerCase());
  q(`[:find ?uid ?t :where [?todo :node/title "TODO"] [?b :block/refs ?todo] [?b :block/uid ?uid]
      [?b :block/refs ?r] [?r :node/title ?t]]`).forEach(([u, t]) => put(direct, u, t));
  q(`[:find ?uid ?t :where [?todo :node/title "TODO"] [?b :block/refs ?todo] [?b :block/uid ?uid]
      [?b :block/parents ?a] [?a :block/refs ?r] [?r :node/title ?t]]`).forEach(([u, t]) => put(around, u, t));
  return { direct, around };
}

/* The node a block belongs to: the project it names in its project attribute, else the deepest node it mentions,
 * else the deepest node mentioned around it (its parents and its page). Titles are lowercase. */
function resolveNode(tree, project, direct, around) {
  if (!tree) return null;
  const deepest = (titles) => {
    let best = null;
    for (const t of titles || []) for (const n of tree.byTitle[t] || []) if (!best || n.depth > best.depth) best = n;
    return best;
  };
  return (project && deepest([project.toLowerCase()])) || deepest(direct) || deepest(around);
}
function organize(snap) {
  if (snap.org) return snap.org;
  const tree = getTree();
  const org = { tree, inbox: [], someday: [], triage: [], nodeOf: {} };
  const ctx = tree ? getTaskContexts() : { direct: {}, around: {} };
  const staleCut = Date.now() - staleDays() * DAY_MS;
  for (const task of snap.tasks) {
    task.text = plain(task.raw);
    if (task.someday) {
      org.someday.push(task);
      continue;
    }
    const around = new Set(ctx.around[task.uid] || []);
    around.add(task.page.toLowerCase());
    const node = resolveNode(tree, task.project, ctx.direct[task.uid], around);
    if (node) {
      node.tasks.push(task);
      org.nodeOf[task.uid] = node;
    } else if (task.created && task.created < staleCut && !task.due && !(snap.planned[task.uid] || []).length) org.triage.push(task);
    else org.inbox.push(task);
  }
  const byDueNew = (a, b) => (a.due && b.due ? a.due - b.due : a.due ? -1 : b.due ? 1 : b.created - a.created);
  const count = (n) => {
    n.tasks.sort(byDueNew);
    n.count = n.tasks.length + n.children.reduce((k, c) => k + count(c), 0);
    return n.count;
  };
  if (tree) tree.roots.forEach(count);
  [org.inbox, org.someday, org.triage].forEach((l) => l.sort(byDueNew));
  snap.org = org;
  return org;
}
/* All open tasks of a node and its descendants. */
function nodeTasks(n) {
  return [...n.tasks, ...n.children.flatMap(nodeTasks)];
}
function nodeByTitle(org, title) {
  return org.tree && title ? (org.tree.byTitle[String(title).toLowerCase()] || [])[0] || null : null;
}

/* ------------------------------------------------------------- attributes */
/* Due date, Someday, project and start are written one of three ways:
 *  - Better Tasks installed: through its bt_modify tool (dates as ISO; it formats them its own way).
 *  - "Better Tasks user?" = Yes but it isn't installed: as child blocks in its format (BT_attrDue:: [[date]]).
 *  - Otherwise: inline on the task: due [[date]], #someday, #[[Project]] (start isn't written).
 * Both formats are always read, so switching never hides anything. */

async function setChildAttr(taskUid, which, value) {
  const rows = attrNamesFor(which).flatMap((n) => attrRows(n)).filter((r) => r[0] === taskUid);
  if (value == null) {
    for (const r of rows) await deleteBlock(r[1]);
    return;
  }
  const str = `${attrWriteName(which)}:: ${value}`;
  if (rows.length) {
    if (rows[0][2] !== str) await updateBlock(rows[0][1], str);
    for (const r of rows.slice(1)) await deleteBlock(r[1]);
  } else await createBlock(taskUid, str, 0);
}
const PROJECT_TAG_RE = (t) => new RegExp(`\\s*#\\[\\[${reEsc(t)}\\]\\]` + (/^[\w\-/]+$/.test(t) ? `|\\s*#${reEsc(t)}(?![\\w\\-/])` : ""), "g");
/* Remove inline due/someday/project marks from the task line. */
async function stripInline(uid, which) {
  const s = getString(uid);
  if (s == null) return;
  let n = s;
  if (which === "due") n = n.replace(DUE_STRIP_RE, "");
  if (which === "gtd") n = n.replace(SOMEDAY_RE, "");
  if (which === "project") for (const t of hierTitles) n = n.replace(PROJECT_TAG_RE(t), "");
  if (n !== s) await updateBlock(uid, n);
}
/* patch: { due?: Date|null, start?: Date|null, someday?: bool, project?: title|null } */
async function writeTaskAttrs(uid, patch) {
  if (useBT()) {
    const attrs = {};
    if ("due" in patch) attrs.due = patch.due ? ymd(patch.due) : null;
    if ("start" in patch) attrs.start = patch.start ? ymd(patch.start) : null;
    if ("someday" in patch) attrs.gtd = patch.someday ? "someday" : null;
    if ("project" in patch) attrs.project = patch.project || null;
    for (const w of ["due", "gtd", "project"]) if (w in attrs || (w === "gtd" && "someday" in patch)) await stripInline(uid, w);
    const tool = btTool("bt_modify");
    if (tool) {
      try {
        // Better Tasks writes its own blocks, so record the previous values for undo.
        const prev = {};
        const isoOf = (w) => {
          const v = attrMap(w)[uid];
          const d = v ? titleToDate(linkOf(v.value)) : null;
          return d ? ymd(d) : null;
        };
        if ("due" in attrs) prev.due = isoOf("due");
        if ("start" in attrs) prev.start = isoOf("start");
        if ("gtd" in attrs) prev.gtd = attrMap("gtd")[uid]?.value || null;
        if ("project" in attrs) prev.project = attrMap("project")[uid] ? linkOf(attrMap("project")[uid].value) : null;
        const r = await tool.execute({ uid, attributes: attrs });
        if (!r?.error) {
          record("Better Tasks", () => tool.execute({ uid, attributes: prev }));
          return;
        }
        console.warn("[block-and-conquer] bt_modify:", r.error);
      } catch (e) {
        console.warn("[block-and-conquer] bt_modify failed", e);
      }
    }
    if ("due" in attrs) await setChildAttr(uid, "due", patch.due ? `[[${dayTitle(patch.due)}]]` : null);
    if ("start" in attrs) await setChildAttr(uid, "start", patch.start ? `[[${dayTitle(patch.start)}]]` : null);
    if ("gtd" in attrs) await setChildAttr(uid, "gtd", patch.someday ? "Someday" : null);
    if ("project" in attrs) await setChildAttr(uid, "project", patch.project ? `[[${patch.project}]]` : null);
    return;
  }
  // Inline mode: clear any Better Tasks-style lines for these fields, then mark the task line.
  if ("due" in patch) await setChildAttr(uid, "due", null);
  if ("someday" in patch) await setChildAttr(uid, "gtd", null);
  if ("project" in patch) await setChildAttr(uid, "project", null);
  for (const w of ["due", "gtd", "project"]) if (w in patch || (w === "gtd" && "someday" in patch)) await stripInline(uid, w);
  let s = getString(uid);
  if (s == null) return;
  if (patch.due) s = `${s} due [[${dayTitle(patch.due)}]]`;
  if (patch.someday) s = `${s} #someday`;
  if (patch.project) s = `${s} #[[${patch.project}]]`;
  if (s !== getString(uid)) await updateBlock(uid, s);
}
const setDue = (uid, date) => writeTaskAttrs(uid, { due: date || null });
const setSomeday = (uid, on) => writeTaskAttrs(uid, { someday: !!on });
const setProject = (uid, node) => writeTaskAttrs(uid, { project: node ? node.title : null });

/* With Better Tasks, a task's start date follows its day plan: the earliest upcoming day it's planned for.
 * Its Today widget then agrees with Block & Conquer. Start is never cleared, so a task you unplan stays available. */
async function syncStart(taskUid) {
  if (!useBT() || !taskUid) return;
  const t = today();
  const days = [];
  for (const p of Object.values(getDayPlans())) if (p.date >= t && p.sections.some((s) => s.entries.some((e) => e.taskUid === taskUid))) days.push(p.date);
  if (!days.length) return;
  const first = days.sort((x, y) => x - y)[0];
  const cur = attrMap("start")[taskUid];
  if (cur && sameDay(titleToDate(linkOf(cur.value)), first)) return;
  await writeTaskAttrs(taskUid, { start: first });
}

/* Write (or clear) a task's ~estimate at the end of its line. */
async function setEstimate(uid, mins) {
  const s = getString(uid);
  if (s == null) return;
  let n = s.replace(EST_RE, (m, sp, h, mm) => (h || mm ? sp : m)).replace(/ {2,}/g, " ").replace(/\s+$/, "");
  if (mins) n = `${n} ~${estText(mins)}`;
  if (n !== s) await updateBlock(uid, n);
}
/* One click picks an estimate and closes. Resolves to minutes, 0 (clear) or undefined. */
function pickEstimate(current) {
  const opts = [15, 30, 45, 60, 90, 120, 180, 240];
  return modal(
    `<div class="rp-modal-title">Estimate</div>
     <div class="rp-row rp-estpick">${opts.map((m) => `<button data-m="${m}" class="${current === m ? "rp-on" : ""}">${estText(m)}</button>`).join("")}</div>
     <div class="rp-row"><input class="rp-date" placeholder="e.g. 1h15m" style="width:120px"><button data-m="input">Set</button><span style="flex:1"></span>${current ? `<button data-m="0">Clear</button>` : ""}</div>
     <div class="rp-hint">Saved on the task line as ~45m. You can also just type it there.</div>`,
    (bg, done) => {
      const input = bg.querySelector("input");
      const fromInput = () => {
        const v = parseEstimate(`~${input.value.trim().replace(/^~/, "")}`) || parseEstimate(`~${input.value.trim()}m`);
        if (v) done(v);
      };
      input.addEventListener("keydown", (e) => e.key === "Enter" && fromInput());
      bg.querySelectorAll("button[data-m]").forEach((b) =>
        b.addEventListener("click", () => (b.dataset.m === "input" ? fromInput() : done(Number(b.dataset.m))))
      );
    }
  );
}

async function setDone(uid, done) {
  const s = getString(uid);
  if (s == null) return;
  const n = done ? s.replace(TODO_RE, "{{[[DONE]]}} ") : s.replace(DONE_RE, "{{[[TODO]]}} ");
  if (n !== s) await updateBlock(uid, n);
}

/* --------------------------------------------------------------- planning */

async function ensureDayPlan(date, opts = {}) {
  const key = ymd(date);
  let plans = getDayPlans();
  if (plans[key]) return plans[key];
  const pageUid = await ensurePage(dayTitle(date), dayUid(date));
  const planUid = gen();
  await createBlock(pageUid, dayPlanLabel(), 0, planUid, { heading: 2 });
  if (!opts.empty) {
    const labels = sectionsFor(date);
    for (let i = 0; i < labels.length; i++) await createSection(planUid, labels[i], i);
  }
  plans = getDayPlans();
  return plans[key];
}
/* Time blocks are H3 headings under the Day plan heading. */
const createSection = (planUid, label, order = "last", uid) => createBlock(planUid, label, order, uid, { heading: 3 });
/* New tasks typed into the planner go under one "Tasks added today" block at the end of the daily note, not loose on the page. */
async function addedTasksParent(date) {
  const pageUid = await ensurePage(dayTitle(date), dayUid(date));
  const found = childrenOf(pageUid).find((c) => c.string === ADDED_LABEL);
  return found ? found.uid : createBlock(pageUid, ADDED_LABEL, "last", undefined, { heading: 3 });
}
async function ensureSection(date, label) {
  const plan = await ensureDayPlan(date);
  const sec = label ? plan.sections.find((s) => s.label === label) : plan.sections[0];
  if (sec) return sec.uid;
  const uid = gen();
  await createSection(plan.planUid, label || "Tasks", "last", uid);
  return uid;
}
function sectionForNow(plan) {
  const now = new Date();
  const mins = now.getHours() * 60 + now.getMinutes();
  return plan.sections.find((s) => s.start != null && mins >= s.start && mins < s.end) || null;
}
const entryDay = (uid) => Object.entries(getDayPlans()).find(([, p]) => p.sections.some((x) => x.entries.some((e) => e.uid === uid)))?.[0] || null;
const has = (list, key, val) => list.some((e) => e[key] === val);

/* Place a task or project.
 * target: {kind:"section", date, label} | {kind:"pool", title}
 * from:   the dragged item: {taskUid|project, entryUid, kind:"day"|"pool"|"", poolTitle, hasSessions}
 * A task or project can sit on a month, a week and a day at the same time. */
async function place(item, target, from) {
  await placeInner(item, target, from);
  if (target.kind === "section" && item.taskUid) await syncStart(item.taskUid);
}
async function placeInner(item, target, from) {
  if (target.kind === "section") {
    if (!item.taskUid) return; // projects plan into months and weeks only
    const secUid = await ensureSection(target.date, target.label);
    const sec = getDayPlans()[ymd(target.date)].sections.find((s) => s.uid === secUid);
    // Dragging an entry within the same day moves it, tracked time and all. A task with logged time dragged
    // to another day stays behind as a record of that day's work.
    if (from && from.entryUid && from.kind === "day" && (!from.hasSessions || entryDay(from.entryUid) === ymd(target.date))) {
      if (sec && sec.entries.some((e) => e.uid === from.entryUid)) return;
      return moveBlock(from.entryUid, secUid);
    }
    if (sec && has(sec.entries, "taskUid", item.taskUid)) return;
    if (!item.addDay) {
      // One day at a time: reschedule the task's upcoming entry instead of adding a second day.
      // Entries with logged time stay where they are, as a record. Option-drag adds a day instead.
      const t = today();
      const upcoming = Object.values(getDayPlans())
        .filter((p) => p.date >= t)
        .sort((x, y) => x.date - y.date)
        .flatMap((p) => p.sections.flatMap((s) => s.entries))
        .filter((e) => e.taskUid === item.taskUid && !e.sessions.length);
      if (upcoming.length) return moveBlock(upcoming[0].uid, secUid);
    }
    await createBlock(secUid, `((${item.taskUid}))`);
  } else if (target.kind === "pool") {
    const pageUid = await ensurePool(target.title);
    const entries = getPool(target.title);
    const dup = item.taskUid ? has(entries, "taskUid", item.taskUid) : has(entries, "project", item.project);
    const line = item.taskUid ? `((${item.taskUid}))` : `[[${item.project}]]${item.hours ? ` ~${estText(item.hours)}` : ""}`;
    if (!dup) await createBlock(pageUid, line);
    else if (item.hours) {
      // Set-aside hours add up when dropped on the same plan again.
      const e = entries.find((x) => x.project === item.project);
      await updateBlock(e.uid, `[[${item.project}]] ~${estText((e.hours || 0) + item.hours)}`);
    }
    if (from && from.entryUid && from.kind === "day" && !from.hasSessions) return deleteBlock(from.entryUid);
  }
  // Planning down a level (month -> week -> day) keeps the item where it was.
  // Dragging sideways (one week to another, one month to another) moves it.
  if (from && from.entryUid && from.kind === "pool" && target.kind === "pool" && from.poolTitle !== target.title && isMonthPool(from.poolTitle) === isMonthPool(target.title))
    await deleteBlock(from.entryUid);
}
async function planForDay(taskUid, date) {
  const plan = await ensureDayPlan(date);
  const sec = (sameDay(date, today()) && sectionForNow(plan)) || plan.sections[0];
  await place({ taskUid }, { kind: "section", date, label: sec ? sec.label : null });
}
/* Keys used to tell whether something is already planned: a task uid, or "p:" + project title. */
const itemKey = (e) => (e.taskUid ? e.taskUid : `p:${String(e.project).toLowerCase()}`);
function poolKeys(snap, titles) {
  const s = new Set();
  for (const t of titles) for (const e of pool(snap, t)) s.add(itemKey(e));
  return s;
}
function weekTitlesOfMonth(first) {
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0);
  const out = [];
  for (let ws = weekStartOf(first); ws <= last; ws = addDays(ws, 7)) out.push(weekTitle(ws));
  return out;
}
/* Scheduled into a day from today on. */
function dayScheduled(snap, uid) {
  const t = today();
  return (snap.planned[uid] || []).some((d) => d >= t);
}

/* ---------------------------------------------------------- task context */

/* Ancestors of a block, nearest first: [{uid, string, title}] ending with the page. */
function ancestors(uid) {
  const out = [];
  let cur = uid;
  for (let i = 0; i < 40; i++) {
    const r = q(
      `[:find ?pu ?ps ?pt :in $ ?u :where [?b :block/uid ?u] [?p :block/children ?b] [?p :block/uid ?pu]
        [(get-else $ ?p :block/string "") ?ps] [(get-else $ ?p :node/title "") ?pt]]`,
      cur
    );
    if (!r.length) break;
    const [pu, ps, pt] = r[0];
    out.push({ uid: pu, string: ps, title: pt });
    if (pt) break;
    cur = pu;
  }
  return out;
}
/* Child blocks that are notes or subtasks, leaving out attribute lines (BT_attr…::) and timer logs. */
const isAttrLine = (s) => /^[^\s:`]+::/.test(s);
const isTimerLog = (s) => /^`\d{1,2}:\d{2}`/.test(s);
function taskKids() {
  const out = {};
  const rows = q(`[:find ?tuid ?cuid ?cs :where [?todo :node/title "TODO"] [?b :block/refs ?todo] [?b :block/uid ?tuid]
      [?b :block/children ?c] [?c :block/uid ?cuid] [?c :block/string ?cs]]`);
  for (const [t, , s] of rows) {
    if (isAttrLine(s) || isTimerLog(s)) continue;
    const k = (out[t] = out[t] || { notes: 0, subs: 0, done: 0 });
    if (TODO_RE.test(s)) k.subs++;
    else if (DONE_RE.test(s)) {
      k.subs++;
      k.done++;
    } else k.notes++;
  }
  return out;
}
/* Open in Roam's right sidebar, and keep the planner open beside it. */
function openInSidebar(uid, isPage) {
  api().ui.rightSidebar.addWindow({ window: { type: isPage ? "outline" : "block", "block-uid": uid } });
  try {
    api().ui.rightSidebar.open();
  } catch (e) {}
  setTimeout(fitBesideSidebar, 150);
  setTimeout(fitBesideSidebar, 600);
}
function fitBesideSidebar() {
  const root = document.getElementById(PANEL_ID);
  if (!root) return;
  const sb = document.getElementById("right-sidebar");
  const r = sb && sb.offsetParent !== null ? sb.getBoundingClientRect() : null;
  const w = r ? r.width : 0;
  // Only sit beside a sidebar that is really showing at the right edge and still leaves the planner room.
  // In narrow windows (and Roam's phone app) that element can span most of the screen even when closed;
  // making room for it squeezed the planner to nothing.
  const beside = w > 40 && Math.abs(r.right - window.innerWidth) < 4 && window.innerWidth - w >= 640;
  root.style.right = beside ? `${Math.round(w)}px` : "0px";
  root.classList.toggle("rp-beside", beside);
}

/* ------------------------------------------------------ time-block editing */

/* Keep a day's blocks in outline order that matches time order. */
async function reorderSections(date) {
  const plan = getDayPlans()[ymd(date)];
  if (!plan) return;
  const want = [...plan.sections].sort(bySectionTime);
  const have = [...plan.sections].sort((a, b) => a.order - b.order);
  if (want.every((s, i) => s.uid === have[i].uid)) return;
  for (let i = 0; i < want.length; i++) await moveBlock(want[i].uid, plan.planUid, i);
}
async function createTimeBlock(date, start, end, name) {
  const plan = await ensureDayPlan(date, { empty: true });
  await createSection(plan.planUid, blockLabel(start, end, name || "Block"));
  await reorderSections(date);
}
async function updateTimeBlock(uid, fromDate, toDate, start, end, name) {
  await updateBlock(uid, blockLabel(start, end, name));
  if (!sameDay(fromDate, toDate)) {
    const plan = await ensureDayPlan(toDate, { empty: true });
    await moveBlock(uid, plan.planUid);
  }
  await reorderSections(toDate);
}

/* Set or clear a block name's weekly goal (kind "goal") or limit ("limit"). */
async function setBlockGoal(name, kind, mins) {
  const cur = getBlockGoals()[colorKey(name)]?.[kind];
  const line = mins ? `${name}: at ${kind === "goal" ? "least" : "most"} ${estText(mins)} a week` : null;
  if (cur) return line ? updateBlock(cur.uid, line) : deleteBlock(cur.uid);
  if (!line) return;
  const pageUid = await ensureTemplatesPage();
  let holder = childrenOf(pageUid).find((c) => c.string.trim() === BLOCK_GOALS_LABEL);
  const hUid = holder ? holder.uid : await createBlock(pageUid, BLOCK_GOALS_LABEL);
  await createBlock(hUid, line);
}
async function ensureTemplatesPage() {
  return ensurePage(templatesTitle());
}
/* Save the week as a template (overwrites one with the same name). */
async function saveTemplate(name, ws, snap) {
  const pageUid = await ensureTemplatesPage();
  const existing = getTemplates().find((t) => t.name === name);
  if (existing) await deleteBlock(existing.uid);
  const tUid = gen();
  await createBlock(pageUid, name, "last", tUid);
  for (let i = 0; i < 7; i++) {
    const d = addDays(ws, i);
    const labels = (snap.plans[ymd(d)]?.sections || []).map((s) => s.label);
    if (!labels.length) continue;
    const dUid = gen();
    await createBlock(tUid, WEEKDAYS[d.getDay()], "last", dUid);
    for (const l of labels) await createBlock(dUid, l);
  }
}
/* Load a template into a week. "replace" removes the week's blocks that hold no tasks first. */
async function loadTemplate(tpl, ws, mode) {
  for (let i = 0; i < 7; i++) {
    const d = addDays(ws, i);
    const labels = templateDay(tpl, d) || [];
    const plan = await ensureDayPlan(d, { empty: true });
    if (mode === "replace") for (const s of plan.sections) if (!s.entries.length) await deleteBlock(s.uid);
    const now = getDayPlans()[ymd(d)];
    for (const l of labels) if (!now.sections.some((s) => s.label === l)) await createSection(plan.planUid, l);
    await reorderSections(d);
  }
}

/* ------------------------------------------------------------------ timers */

const hmOf = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const nowHM = () => hmOf(new Date());
/* "20" or "20m" = 20 minutes ago, "1h", "1h15m", or a clock time like "9:40" (today). */
/* When a timer started: minutes or hours ago (20, 20m, 1h, 1h15m, 1.5h), or a clock time (9:40, 21:40, 9:40pm, 9pm).
 * A time without am/pm is the latest one that isn't in the future: at 12:56am, "12:20" is 12:20am and "11:30" is
 * last night. Up to a day back, so a timer can start before midnight. */
function parseStartedAgo(s) {
  s = String(s).trim().toLowerCase().replace(/\s+/g, "");
  const now = new Date();
  let m = s.match(/^(\d{1,2})(?:[:.](\d{2}))?(am|pm|a|p)?$/);
  if (m && (m[2] || m[3])) {
    const h = +m[1];
    const mi = +(m[2] || 0);
    if (h > 23 || mi > 59 || (m[3] && h > 12)) return null;
    const ap = m[3] ? m[3][0] : "";
    const hours = ap === "p" ? [(h % 12) + 12] : ap === "a" ? [h % 12] : h > 12 ? [h] : [h % 12, (h % 12) + 12];
    let best = null;
    for (const hh of hours)
      for (const back of [0, 1]) {
        const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - back, hh, mi);
        if (d <= now && (!best || d > best)) best = d;
      }
    return best && now - best < DAY_MS ? best : null;
  }
  m = s.match(/^(?:(\d+(?:[.,]\d+)?)h)?(?:(\d+)(?:m|min)?)?$/);
  if (!m || (!m[1] && !m[2])) return null;
  const mins = Math.round(parseFloat((m[1] || "0").replace(",", ".")) * 60 + (+m[2] || 0));
  return mins > 0 && mins < 1440 ? new Date(now.getTime() - mins * 60000) : null;
}
function openMinutes(session) {
  const m = session.raw.match(OPEN_SESSION_RE);
  if (!m) return 0;
  const now = new Date();
  let diff = now.getHours() * 60 + now.getMinutes() - (+m[1] * 60 + +m[2]);
  if (diff < 0) diff += 1440;
  return diff;
}
async function stopSession(session, end) {
  const m = session.raw.match(OPEN_SESSION_RE);
  if (!m) return;
  // Stopping "earlier" (because the next task was backdated) only works if that's after this one began.
  // Counted back from now, so a session that ran past midnight adds up too.
  const ran = openMinutes(session);
  const back = end ? Math.round((Date.now() - end.getTime()) / 60000) : 0;
  if (end && back >= ran) end = null;
  const endHM = end ? hmOf(end) : nowHM();
  const mins = end ? ran - back : ran;
  await updateBlock(session.uid, `\`${pad(+m[1])}:${m[2]}\` - \`${endHM}\` (**${mins}'**)`);
}
/* From Roam itself (command palette, hotkey, block menu): start the timer on a task, planning it for today if it
 * isn't yet; or stop it if it's the one running. A day-plan entry (a ((ref)) to a task) counts as its task. */
async function toggleTimerOn(uid) {
  const snap = snapshot();
  const raw = getString(uid) || "";
  const ref = raw.trim().match(/^\(\(([\w-]{9,})\)\)/);
  const taskUid = ref && snap.taskMap[ref[1]] ? ref[1] : uid;
  if (snap.running && (snap.running.taskUid === taskUid || snap.running.uid === uid)) {
    await stopSession(snap.running.open);
    return "stopped";
  }
  const entryFor = () => {
    const p = getDayPlans()[ymd(today())];
    for (const s of p ? p.sections : []) for (const e of s.entries) if (e.taskUid === taskUid || e.uid === uid) return e;
    return null;
  };
  let e = entryFor();
  if (!e) {
    await ensureTodo(taskUid);
    await planForDay(taskUid, today());
    invalidate();
    e = entryFor();
  }
  if (!e) return null;
  await startTimer(e.uid);
  return "started";
}
async function startTimer(entryUid, from) {
  const snap = snapshot();
  if (snap.running) await stopSession(snap.running.open, from);
  await createBlock(entryUid, `\`${from ? hmOf(from) : nowHM()}\``);
}

/* ------------------------------------------------------------------ modals */

function modal(innerHtml, wire) {
  return new Promise((resolve) => {
    const bg = document.createElement("div");
    bg.className = "rp-modal-bg";
    bg.innerHTML = `<div class="rp-modal">${innerHtml}</div>`;
    document.body.appendChild(bg);
    let closed = false;
    const done = (v) => {
      if (closed) return; // already closing (e.g. Enter, then the blur that removing the dialog causes)
      closed = true;
      bg.remove();
      resolve(v);
    };
    bg.addEventListener("mousedown", (e) => e.target === bg && done(undefined));
    bg.addEventListener("keydown", (e) => e.key === "Escape" && (e.stopPropagation(), done(undefined)));
    wire(bg, done);
  });
}
/* Resolves to a Date, null (clear), or undefined (cancel). */
function pickDate(title, allowClear, current) {
  const t = today();
  let first = new Date((current || t).getFullYear(), (current || t).getMonth(), 1);
  const cal = () => {
    const last = new Date(first.getFullYear(), first.getMonth() + 1, 0);
    let rows = "";
    for (let ws = weekStartOf(first); ws <= last; ws = addDays(ws, 7)) {
      let cells = "";
      for (let i = 0; i < 7; i++) {
        const d = addDays(ws, i);
        const cls = [d.getMonth() !== first.getMonth() ? "rp-o" : "", sameDay(d, t) ? "rp-t" : "", current && sameDay(d, current) ? "rp-on" : "", d < t ? "rp-past" : ""].join(" ");
        cells += `<button class="${cls}" data-day="${ymd(d)}" title="${esc(shortDate(d))}">${d.getDate()}</button>`;
      }
      rows += `<div class="rp-pcrow">${cells}</div>`;
    }
    const dow = [...Array(7)].map((_, i) => `<i>${WEEKDAYS[addDays(weekStartOf(first), i).getDay()][0]}</i>`).join("");
    return `<div class="rp-pchead"><button class="rp-pcnav" data-mnav="-1" title="Previous month">‹</button><span class="rp-pcmonth">${MONTHS[first.getMonth()]} ${first.getFullYear()}</span><button class="rp-pcnav" data-mnav="1" title="Next month">›</button></div>
      <div class="rp-pcrow rp-pcdow">${dow}</div>${rows}`;
  };
  return modal(
    `<div class="rp-modal-title">${esc(title)}</div>
     <div class="rp-row"><button data-d="0">Today</button><button data-d="1">Tomorrow</button>
       <button data-d="7">In a week</button>${allowClear && current ? `<button data-d="clear">Clear</button>` : ""}</div>
     <div class="rp-pcal rp-dcal">${cal()}</div>`,
    (bg, done) => {
      const box = bg.querySelector(".rp-dcal");
      bg.querySelectorAll("button[data-d]").forEach((b) =>
        b.addEventListener("click", () => (b.dataset.d === "clear" ? done(null) : done(addDays(t, Number(b.dataset.d)))))
      );
      // One click on a day picks it; the arrows change the month.
      box.addEventListener("click", (e) => {
        const day = e.target.closest("[data-day]");
        if (day) return done(parseYmd(day.dataset.day));
        const nav = e.target.closest("[data-mnav]");
        if (!nav) return;
        first = new Date(first.getFullYear(), first.getMonth() + Number(nav.dataset.mnav), 1);
        box.innerHTML = cal();
      });
    }
  );
}
/* Change an entry on the Projects page to a category, project or milestone (by its tag; checkbox follows). */
async function setNodeType(n, type) {
  let s = n.raw.replace(new RegExp(TYPE_TAG_RE.source, "gi"), "").trim();
  if (type === "category") s = s.replace(TODO_RE, "").replace(DONE_RE, "").trim();
  else if (!TODO_RE.test(s) && !DONE_RE.test(s)) s = `{{[[TODO]]}} ${s}`;
  // A top-level entry is a category by default, so it needs no tag.
  if (!(type === "category" && n.depth === 0)) s = `${s} #${type}`;
  await updateBlock(n.uid, s);
}
/* Plan one task for a month, a week or a day. Plans stack: a task can be on a month, a week in it and a day in that.
 * - Same level: moves it (one month, one week, one day at a time).
 * - More general plans that don't contain the new one are dropped (a January week drops a December month).
 * - More specific plans stay, unless removeSpecific (the user chose "just plan it for …").
 * Day entries with tracked time are never touched: they're a record of work done. */
const LEVEL = { month: 0, week: 1, day: 2 };
async function setPlan(uid, level, date, opts = {}) {
  const t = today();
  const curWeek = weekStartOf(t);
  const curMonth = new Date(t.getFullYear(), t.getMonth(), 1);
  const L = level === "none" ? -1 : LEVEL[level];
  const dropped = [];
  // Which month and week plans may stay.
  const keepMonth = (key) => {
    if (level === "none") return false;
    if (L > 0) {
      // General level: keep only if it contains the target.
      if (level === "day") return key === monthTitle(date);
      return key === monthTitle(date) || key === monthTitle(addDays(date, 6));
    }
    return key === monthTitle(date);
  };
  const keepWeek = (key) => {
    if (level === "none") return false;
    if (level === "day") return key === weekTitle(date);
    if (level === "week") return key === weekTitle(date);
    return !opts.removeSpecific; // planning a month: weeks are more specific
  };
  for (const y of new Set([t.getFullYear(), t.getFullYear() + 1, date ? date.getFullYear() : t.getFullYear()]))
    for (const c of yearIndex(y).containers) {
      const isM = c.key.startsWith("m:");
      if (keyStart(c.key) < (isM ? curMonth : curWeek)) continue;
      if (isM ? keepMonth(c.key) : keepWeek(c.key)) continue;
      for (const e of getPool(c.key))
        if (e.taskUid === uid) {
          await deleteBlock(e.uid);
          // A broader plan that no longer fits (not a same-level move): tell the user.
          const lvl = isM ? 0 : 1;
          if (L > lvl) dropped.push(isM ? MONTHS[keyStart(c.key).getMonth()] : `week ${weekNum(keyStart(c.key))}`);
        }
    }
  const upcoming = Object.values(getDayPlans())
    .filter((p) => p.date >= t)
    .flatMap((p) => p.sections.flatMap((s) => s.entries.map((e) => ({ ...e, date: p.date }))))
    .filter((e) => e.taskUid === uid && !(e.sessions && e.sessions.length));
  if (level === "day") {
    const keep = upcoming.find((e) => sameDay(e.date, date));
    for (const e of upcoming) if (e !== keep) await deleteBlock(e.uid);
    if (!keep) await place({ taskUid: uid }, { kind: "section", date, label: null });
  } else if (level === "none" || opts.removeSpecific) {
    for (const e of upcoming) await deleteBlock(e.uid);
  }
  if (level === "week" || level === "month") await place({ taskUid: uid }, { kind: "pool", title: level === "week" ? weekTitle(date) : monthTitle(date) });
  if (typeof syncStart === "function") await syncStart(uid);
  return dropped;
}
const planLabel = (level, d) => (level === "month" ? MONTHS[d.getMonth()] : level === "week" ? `week ${weekNum(d)} (${weekRange(d)})` : shortDate(d));
function askGeneral(specific, target) {
  return modal(
    `<div class="rp-modal-title">Plan for ${esc(target)}?</div>
     <div>This is already planned for ${esc(specific)}. Do you want to remove that and just plan it for ${esc(target)}?</div>
     <div class="rp-row"><button data-v="">Cancel</button><span style="flex:1"></span><button data-v="both">Keep both</button><button class="rp-primary" data-v="just">Just ${esc(target)}</button></div>`,
    (bg, done) => bg.querySelectorAll("button[data-v]").forEach((b) => b.addEventListener("click", () => done(b.dataset.v)))
  );
}

/* ------------------------------------------------- Time Tracker categories
 * Keeps Block & Conquer's categories, projects and milestones mirrored as plain text under the
 * "Categories" block on [[roam/depot/time tracker]], in the same hierarchy, after anything the user put there.
 * Mirror blocks have uids "bc-" + the Projects-page block's uid, so they're recognisable and stable
 * (Time Tracker can match by text, page ref or block ref; renames carry over). Writes skip undo on purpose. */
const TT_PAGE = "roam/depot/time tracker";
const isMirror = (uid) => uid.length === 12 && uid.startsWith("bc-");
let ttBusy = false;
let ttAgain = false;
let ttTimer = null;
function scheduleTTSync(delay = 1500) {
  clearTimeout(ttTimer);
  ttTimer = setTimeout(syncTimeTracker, delay);
}
function ttCategoriesBlock() {
  const page = pageUidByTitle(TT_PAGE);
  if (!page) return null;
  return childrenOf(page).find((c) => /categor/i.test(c.string) && !isMirror(c.uid)) || null;
}
async function syncTimeTracker() {
  if (TEST) return; // the test build never touches Time Tracker's page
  if (setting("ttMirror", true) === false) return;
  if (ttBusy) return void (ttAgain = true);
  ttBusy = true;
  try {
    const cat = ttCategoriesBlock();
    const tree = cat && getTree();
    if (!cat || !tree) return;
    const W = api().data;
    // What's there now: every mirror block under the Categories block.
    const have = {};
    const walk = (uid) => {
      for (const c of childrenOf(uid)) {
        if (isMirror(c.uid)) have[c.uid] = { ...c, parent: uid };
        walk(c.uid);
      }
    };
    walk(cat.uid);
    const want = new Set();
    const place = async (nodes, parentUid) => {
      // Completed projects stay listed, so Time Tracker's stats for them keep working.
      const open = nodes;
      for (const n of open) {
        const mu = `bc-${n.uid}`;
        want.add(mu);
        const label = n.label.trim() || n.title;
        if (!have[mu]) {
          await W.block.create({ location: { "parent-uid": parentUid, order: "last" }, block: { uid: mu, string: label } });
          have[mu] = { uid: mu, string: label, parent: parentUid };
        } else {
          if (have[mu].string !== label) await W.block.update({ block: { uid: mu, string: label } });
          if (have[mu].parent !== parentUid) {
            await W.block.move({ location: { "parent-uid": parentUid, order: "last" }, block: { uid: mu } });
            have[mu].parent = parentUid;
          }
        }
      }
      // Keep the user's own blocks first, then ours in the Projects page's order.
      const kids = childrenOf(parentUid);
      const ours = kids.filter((k) => isMirror(k.uid)).map((k) => k.uid);
      const order = open.map((n) => `bc-${n.uid}`);
      const tail = kids.slice(kids.length - ours.length).map((k) => k.uid);
      if (ours.join() !== order.filter((u) => ours.includes(u)).join() || tail.join() !== ours.join())
        for (const u of order) await W.block.move({ location: { "parent-uid": parentUid, order: "last" }, block: { uid: u } });
      for (const n of open) await place(n.children, `bc-${n.uid}`);
    };
    await place(tree.roots, cat.uid);
    // Gone from the Projects page: remove ours, keeping anything the user nested under it.
    for (const u of Object.keys(have)) {
      if (want.has(u)) continue;
      for (const k of childrenOf(u)) if (!isMirror(k.uid)) await W.block.move({ location: { "parent-uid": cat.uid, order: "last" }, block: { uid: k.uid } });
      await W.block.delete({ block: { uid: u } });
    }
  } catch (e) {
    console.error("[block-and-conquer] time tracker sync", e);
  } finally {
    ttBusy = false;
    if (ttAgain) {
      ttAgain = false;
      scheduleTTSync(300);
    }
  }
}

/* Delete a task: the block itself (with its notes and subtasks) and its entries in month, week and day plans.
 * Day entries with tracked time keep their time logs; the entry becomes the task's text so the record still reads. */
function taskFootprint(uid) {
  const t = today();
  const pools = [];
  for (const y of new Set([t.getFullYear() - 1, t.getFullYear(), t.getFullYear() + 1]))
    for (const c of yearIndex(y).containers) for (const e of getPool(c.key)) if (e.taskUid === uid) pools.push(e);
  const days = Object.values(getDayPlans()).flatMap((p) => p.sections.flatMap((s) => s.entries)).filter((e) => e.taskUid === uid);
  return { pools, days, kids: childrenOf(uid).length };
}
async function deleteTask(uid) {
  const text = plain(getString(uid) || "");
  const f = taskFootprint(uid);
  for (const e of f.pools) await deleteBlock(e.uid);
  for (const e of f.days) {
    if (e.sessions && e.sessions.length) await updateBlock(e.uid, text);
    else await deleteBlock(e.uid);
  }
  await deleteBlock(uid);
}
function confirmDeleteTask(uid) {
  const text = plain(getString(uid) || "");
  const f = taskFootprint(uid);
  const bits = [];
  if (f.kids) bits.push(`its ${f.kids} note${f.kids === 1 ? "" : "s"} and subtasks`);
  const plans = f.pools.length + f.days.filter((e) => !(e.sessions && e.sessions.length)).length;
  if (plans) bits.push(`${plans} plan${plans === 1 ? "" : "s"}`);
  const tracked = f.days.some((e) => e.sessions && e.sessions.length);
  return modal(
    `<div class="rp-narrow"><div class="rp-modal-title">Delete “${esc(text)}”?</div>
     <div>This deletes the block from your graph${bits.length ? `, along with ${esc(bits.join(" and "))}` : ""}.${tracked ? " Tracked time stays on its days as a record." : ""} Undo brings it back.</div>
     <div class="rp-row"><span style="flex:1"></span><button data-v="">Cancel</button><button class="rp-primary rp-dangerbtn" data-v="yes">Delete</button></div></div>`,
    (bg, done) => bg.querySelectorAll("button[data-v]").forEach((b) => b.addEventListener("click", () => done(b.dataset.v === "yes")))
  );
}

async function setNodeDue(n, date) {
  let s = n.raw.replace(DUE_STRIP_RE, "");
  const tag = s.match(TYPE_TAG_RE);
  const due = date ? ` due [[${dayTitle(date)}]]` : "";
  // Keep the type tag last: "[[Writing]] due [[…]] #project".
  s = tag ? s.replace(TYPE_TAG_RE, "").trimEnd() + due + ` #${tag[1].toLowerCase()}` : s.trimEnd() + due;
  await updateBlock(n.uid, s);
}
/* Everything with a due date, by day: open tasks plus open projects and milestones. */
function dueByDay(snap) {
  if (snap.dueByDay) return snap.dueByDay;
  const out = {};
  const put = (d, item) => (out[ymd(d)] = out[ymd(d)] || []).push(item);
  for (const t of snap.tasks) if (t.due && !t.someday) put(t.due, { kind: "task", label: plain(t.raw), uid: t.uid });
  const tree = organize(snap).tree;
  if (tree) for (const n of Object.values(tree.nodes)) if (n.due && !n.done && n.type !== "category") put(n.due, { kind: n.type, label: n.label, uid: n.uid });
  for (const list of Object.values(out)) list.sort((a, b) => (a.kind === "task") - (b.kind === "task"));
  return (snap.dueByDay = out);
}
const showDue = () => setting("showDue", true) !== false;
const dueTip = (list) => esc(list.map((x) => `${x.kind === "task" ? "" : x.kind === "project" ? "⚑ " : "◆ "}${x.label}`).join("\n"));
function dueChips(list, max = 3) {
  if (!list || !list.length) return "";
  const shown = list.slice(0, max).map((x) => `<span class="rp-duemk rp-duemk-${x.kind}" title="Due: ${esc(x.label)}">${x.kind === "task" ? "" : x.kind === "project" ? "⚑ " : "◆ "}${esc(x.label)}</span>`);
  if (list.length > max) shown.push(`<span class="rp-duemk rp-duemore" title="${dueTip(list.slice(max))}">+${list.length - max}</span>`);
  return shown.join("");
}

/* Rename a category, project or milestone. One that links to its own page renames that page, so every task that
 * tags it keeps pointing at it; one written as plain text just gets new text. Resolves to false if the name is taken. */
async function renameNode(n, name) {
  name = name.trim();
  if (!name || name === n.label) return true;
  const pu = nodePage(n);
  if (pu) {
    if (pageUidByTitle(name)) return false;
    await renamePage(pu, n.title, name);
    return true;
  }
  await updateBlock(n.uid, n.raw.includes(n.label) ? n.raw.replace(n.label, name) : `${name} ${n.raw}`.trim());
  return true;
}
/* The page a node's name links to, if any (renaming the node renames that page). */
function nodePage(n) {
  const linked = n.title && (n.raw.includes(`[[${n.title}]]`) || new RegExp(`(^|\\s)#${reEsc(n.title)}(?![\\w\\-/])`).test(n.raw));
  return linked ? pageUidByTitle(n.title) : null;
}
function confirmRenamePage(n, name) {
  return modal(
    `<div class="rp-narrow"><div class="rp-modal-title">Rename the page?</div>
     <div>“${esc(n.label)}” is a page in your graph. Renaming it to “${esc(name)}” renames the page, and every link and tag to it changes too. Undo changes it back.</div>
     <div class="rp-row"><span style="flex:1"></span><button data-v="">Cancel</button><button class="rp-primary" data-v="yes">Rename</button></div></div>`,
    (bg, done) => bg.querySelectorAll("button[data-v]").forEach((b) => b.addEventListener("click", () => done(b.dataset.v === "yes")))
  );
}
function confirmDeleteNode(n) {
  const nested = (function count(u) { return childrenOf(u).reduce((a, c) => a + 1 + count(c.uid), 0); })(n.uid);
  return modal(
    `<div class="rp-narrow"><div class="rp-modal-title">Delete the ${esc(n.type)} “${esc(n.label)}”?</div>
     <div>This deletes it from your Projects page${nested ? `, along with the ${nested} block${nested === 1 ? "" : "s"} nested under it there` : ""}. Tasks written elsewhere that mention it keep their text. Undo brings it back.</div>
     <div class="rp-row"><span style="flex:1"></span><button data-v="">Cancel</button><button class="rp-primary rp-dangerbtn" data-v="yes">Delete</button></div></div>`,
    (bg, done) => bg.querySelectorAll("button[data-v]").forEach((b) => b.addEventListener("click", () => done(b.dataset.v === "yes")))
  );
}
function confirmNodeDone(n) {
  return confirmBox(`Mark the ${n.type} “${n.label}” done? It will be hidden from the planner.`, "Mark done");
}
function nodeMenuHtml(n) {
  const types = [
    ["category", ICON.folder, "Category"],
    ["project", ICON.flag, "Project"],
    ["milestone", ICON.milestone, "Milestone"],
  ];
  const inherited = !n.color && n.parent ? nodeColor(n.parent) : null;
  const goals = [n.goal ? `At least ${goalText(n.goal)}` : "", n.limit ? `At most ${goalText(n.limit)}` : ""].filter(Boolean).join(" · ");
  return `<div class="rp-modal-title rp-ntitle" title="Click to rename">${esc(n.label)}</div>
     ${n.type !== "category" ? `<dl class="rp-dl rp-ndl">
       ${ADDONS.nodeMenu.map((f) => f(n)).join("")}
       <dt>Due</dt><dd>${n.due ? esc(shortDate(n.due)) : "—"} <button class="rp-link" data-v="due">${n.due ? "Change" : "Set"}</button></dd>
       <dt>Planned</dt><dd><button class="rp-planbtn" data-v="plan" title="Plan for a week or month">${esc(planSummary(nodePlanState(n, snapshot())))}</button></dd>
     </dl>` : ""}
     <div class="rp-hint">Type</div>
     <div class="rp-row rp-typepick">${types.map(([k, ic, l]) => `<button data-v="type:${k}" class="${n.type === k ? "rp-on" : ""}">${ic}${l}</button>`).join("")}</div>
     <div class="rp-hint">Color${inherited ? " (now its category's)" : ""}</div>
     <div class="rp-row rp-swatches"><button class="rp-swatch ${n.color ? "" : "rp-on"}" data-v="color:" title="${n.parent ? "Same as its category" : "No color"}">∅</button>
       ${BLOCK_COLORS.map((c) => `<button class="rp-swatch rp-c-${c} ${n.color === c ? "rp-on" : ""}" data-v="color:${c}" title="${c}"></button>`).join("")}</div>
     <div class="rp-hint">Icon</div>
     <div class="rp-row rp-iconpick">${Object.keys(NODE_ICONS).map((k) => `<button data-v="icon:${k}" class="${nodeIcon(n) === k ? "rp-on" : ""} ${nodeColor(n) ? `rp-c-${nodeColor(n)}` : ""}" title="${k}">${ICON[k]}</button>`).join("")}</div>
     <div class="rp-hint">Time goal</div>
     <div class="rp-row"><span>${goals ? esc(goals) : "None"}</span><button data-v="goal">${goals ? "Change…" : "Set…"}</button></div>
     <div class="rp-hint">Days that count for goals and pace</div>
     <div class="rp-row rp-ndays"><button data-v="days:" class="${n.days ? "" : "rp-on"}">${n.parent ? "Like its parent" : "Default"}</button><button data-v="days:wd" class="${n.days === "weekdays" ? "rp-on" : !n.days && !nodeEvery(n) ? "rp-soft" : ""}" ${!n.days && !nodeEvery(n) ? 'title="What it follows now"' : ""}>Weekdays</button><button data-v="days:every" class="${n.days === "every" ? "rp-on" : !n.days && nodeEvery(n) ? "rp-soft" : ""}" ${!n.days && nodeEvery(n) ? 'title="What it follows now"' : ""}>Every day</button></div>
     <div class="rp-row rp-nactions">${n.type !== "category" ? `<button data-v="done">Mark done…</button>` : ""}<button data-v="open">Open in sidebar ↗</button><button class="rp-danger" data-v="delete">Delete…</button><span style="flex:1"></span><button data-v="">Close</button></div>`;
}
/* A category's, project's or milestone's menu. Choices made right in it (type, color, icon, days, people's roles) are
 * saved and the menu stays open, redrawn; it closes on Close or a click outside. Choices that open their own dialog
 * (due, plan, goal, adding someone, renaming…) resolve with their value. */
function nodeMenu(uid, apply) {
  // Only these close it; everything else is saved and the menu stays, with any dialog it needs opening on top.
  const CLOSE = /^(done|open|delete)$/;
  return modal(nodeMenuHtml(nodeByUid(uid)), (bg, done) => {
    const box = bg.querySelector(".rp-modal");
    let busy = false;
    const wired = new WeakSet();
    const run = async (v, b = null) => {
      if (busy) return;
      if (!v || CLOSE.test(v)) return done(v);
      busy = true;
      // Show the choice at once; the graph write follows, then the menu is brought up to date in place.
      const group = b && b.parentElement;
      if (/^(type|color|icon|days):/.test(v) && group) for (const x of group.querySelectorAll("button[data-v]")) x.classList.toggle("rp-on", x === b);
      await apply(v);
      busy = false;
      const n = nodeByUid(uid);
      if (!n) return done(undefined);
      const fresh = document.createElement("div");
      fresh.innerHTML = nodeMenuHtml(n);
      morph(box, fresh);
      wireTitle();
    };
    const wireTitle = () => {
      // Click the name to rename it in place, as with a task: Enter saves, Esc puts it back.
      const title = box.querySelector(".rp-ntitle");
      if (!title || wired.has(title)) return;
      wired.add(title);
      title.addEventListener("click", () => {
        const n = nodeByUid(uid);
        if (!n) return;
        const input = document.createElement("input");
        input.className = "rp-ntitle-input";
        input.value = n.label;
        title.replaceWith(input);
        input.focus();
        input.select();
        let left = false;
        const leave = (save) => {
          if (left) return;
          left = true;
          const v = input.value.trim();
          input.replaceWith(title);
          if (save && v && v !== n.label) run(`rename:${v}`);
        };
        input.addEventListener("keydown", (e) => {
          if (e.key === "Enter") leave(true);
          else if (e.key === "Escape") (e.stopPropagation(), leave(false));
        });
        input.addEventListener("blur", () => leave(true));
      });
    };
    wireTitle();
    box.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-v]");
      if (b) run(b.dataset.v, b);
    });
  });
}
/* Bring an element's contents up to date with another's without rebuilding what hasn't changed (so nothing blinks,
 * pictures don't reload, and the pointer stays where it was). */
function morph(cur, next) {
  const a = [...cur.childNodes];
  const b = [...next.childNodes];
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i];
    const y = b[i];
    if (!y) {
      x.remove();
      continue;
    }
    if (!x) {
      cur.appendChild(y.cloneNode(true));
      continue;
    }
    if (x.nodeType !== y.nodeType || x.nodeName !== y.nodeName) {
      cur.replaceChild(y.cloneNode(true), x);
      continue;
    }
    if (x.nodeType === 3) {
      if (x.nodeValue !== y.nodeValue) x.nodeValue = y.nodeValue;
      continue;
    }
    if (x.nodeType !== 1) continue;
    for (const at of [...x.attributes]) if (!y.hasAttribute(at.name)) x.removeAttribute(at.name);
    for (const at of [...y.attributes]) if (x.getAttribute(at.name) !== at.value) x.setAttribute(at.name, at.value);
    morph(x, y);
  }
}
/* At least / at most so much time per day, week or month. Resolves to {goal, limit} or undefined. */
function pickGoal(title, cur, weekOnly, note) {
  const per = (k, g) =>
    weekOnly ? `<span>a week</span><input type="hidden" data-p="${k}" value="week">` : `<span>per</span><select class="rp-select" data-p="${k}">${GOAL_PERS.map((p) => `<option ${(g ? g.per : "week") === p ? "selected" : ""}>${p}</option>`).join("")}</select>`;
  const row = (k, label, g) => `<div class="rp-row rp-goalrow"><span style="width:64px">${label}</span>
      <input class="rp-date" data-f="${k}" value="${g ? estText(g.mins) : ""}" placeholder="e.g. 5h" style="width:90px">${per(k, g)}</div>`;
  return modal(
    `<div class="rp-modal-title">${esc(title)}</div>
     ${row("goal", "At least", cur.goal)}${row("limit", "At most", cur.limit)}
     <div class="rp-hint" style="margin-top:8px">${note ? `${esc(note)} ` : ""}Leave one empty to have no goal or no limit. Stats shows your progress.</div>
     <div class="rp-row"><span style="flex:1"></span><button data-v="cancel">Cancel</button><button class="rp-primary" data-v="save">Save</button></div>`,
    (bg, done) => {
      const read = (k) => {
        const v = bg.querySelector(`[data-f="${k}"]`).value.trim();
        if (!v) return null;
        const g = parseGoal(v);
        return g ? { mins: g.mins, per: bg.querySelector(`[data-p="${k}"]`).value } : null;
      };
      const save = () => done({ goal: read("goal"), limit: read("limit") });
      setTimeout(() => bg.querySelector("input").focus(), 0);
      bg.querySelectorAll("input").forEach((i) => i.addEventListener("keydown", (e) => e.key === "Enter" && save()));
      bg.querySelector('[data-v="save"]').addEventListener("click", save);
      bg.querySelector('[data-v="cancel"]').addEventListener("click", () => done(undefined));
    }
  );
}

/* The running timer, floating over Roam's own pages while the planner is closed. */
const FLOAT_ID = TEST ? "rpt-floattimer" : "rp-floattimer";
function findRunning() {
  for (const p of Object.values(getDayPlans())) for (const s of p.sections) for (const e of s.entries) if (e.open && e.taskUid) return e;
  return null;
}
function refreshFloatTimer() {
  let el = document.getElementById(FLOAT_ID);
  const run = document.getElementById(PANEL_ID) ? null : findRunning();
  if (!run) return el?.remove();
  if (!el) {
    el = document.createElement("div");
    el.id = FLOAT_ID;
    el.addEventListener("click", async (ev) => {
      if (ev.target.closest("[data-float=stop]")) {
        const r = findRunning();
        if (r) await act(() => stopSession(r.open), "stop timer");
        return refreshFloatTimer();
      }
      openPanel("day");
    });
    document.body.appendChild(el);
  }
  el.title = "Open Block & Conquer";
  el.innerHTML = `<span class="rp-dot"></span><span class="rp-runtext">${esc(plain(getString(run.taskUid) || ""))}</span>
    <b>${openMinutes(run.open)}m</b><button data-float="stop">Stop</button>`;
}

/* Icons for the kinds of things on most to-do lists, grouped: talking to people, desk work, making and learning,
 * time and priority, money and paperwork, home and errands, body and health, family and life, getting around. */
const TAG_EMOJIS = [
  ["📞", "Call", "phone ring"], ["📧", "Email", "mail inbox"], ["💬", "Message", "chat text slack"], ["👥", "Meeting", "people team"], ["🤝", "Client", "deal partner handshake"], ["🗣️", "Talk", "speak present"],
  ["💻", "Computer", "laptop code work"], ["📝", "Notes", "memo"], ["✍️", "Writing", "write draft"], ["📊", "Report", "chart data stats"], ["🔍", "Research", "search look find"], ["🗂️", "Organize", "files folders"],
  ["📋", "Admin", "clipboard forms checklist"], ["🐛", "Bug", "debug error"], ["🔧", "Fix", "tool wrench maintenance"], ["🚀", "Launch", "ship release rocket"], ["🎨", "Design", "art paint"], ["📷", "Photo", "camera picture"],
  ["🎬", "Video", "film movie"], ["🎵", "Music", "song practice"], ["📚", "Reading", "books read"], ["🎓", "Study", "school class course learn"], ["💡", "Idea", "light bulb"], ["🧠", "Think", "brain plan"],
  ["📅", "Appointment", "calendar date schedule"], ["⏰", "Deadline", "alarm clock due"], ["🎯", "Goal", "target focus"], ["⭐", "Important", "star"], ["❗", "Urgent", "exclamation"], ["⏳", "Waiting", "hourglass later"],
  ["💰", "Money", "cash budget"], ["🧾", "Bills", "receipt invoice"], ["💳", "Payment", "card pay"], ["🏦", "Bank", "finance"], ["📮", "Mail", "post letter"], ["📦", "Package", "box shipping return"],
  ["🛒", "Shopping", "groceries cart buy"], ["🏠", "Home", "house"], ["🧹", "Cleaning", "broom tidy chores"], ["🧺", "Laundry", "clothes wash"], ["🔨", "Repair", "hammer diy"], ["🪴", "Garden", "plants"],
  ["🍳", "Cooking", "food meal kitchen"], ["🏃", "Exercise", "run gym workout"], ["🧘", "Rest", "meditate yoga relax"], ["💊", "Medicine", "pills meds"], ["🩺", "Doctor", "health checkup"], ["🦷", "Dentist", "teeth tooth"],
  ["👶", "Kids", "baby child school"], ["🐶", "Pets", "dog cat vet"], ["🎁", "Gift", "present birthday"], ["🎉", "Event", "party celebrate"], ["❤️", "Family", "love heart partner"], ["🙏", "Thanks", "pray grateful"],
  ["✈️", "Travel", "flight plane trip"], ["🧳", "Packing", "luggage suitcase"], ["🚗", "Car", "drive"], ["🚆", "Commute", "train"], ["🗺️", "Plan a trip", "map"], ["🌍", "Abroad", "world globe"],
];
const TAG_EMOJI_CHARS = TAG_EMOJIS.map((x) => x[0]);
/* A tag's color or icon on the Block & Conquer/Tags page (value "" takes it off). */
async function setTagStyle(name, key, value) {
  const page = await ensurePage(tagsTitle());
  const st = tagStyles()[name.toLowerCase()];
  const uid = st ? st.uid : await createBlock(page, /^[\w\-/]+$/.test(name) ? `#${name}` : `#[[${name}]]`);
  const cur = st && st[key];
  if (!value) return cur && deleteBlock(cur.uid);
  const str = `${key === "color" ? "Color" : "Icon"}:: ${value}`;
  if (cur) await updateBlock(cur.uid, str);
  else await createBlock(uid, str);
}
/* Pick a tag's color (one click) or icon (type it, Enter). */
function pickTagStyle(name) {
  const cur = tagColor(name);
  const ic = tagIcon(name);
  return modal(
    `<div class="rp-narrow"><div class="rp-modal-title">Tag ${tagChip(name)}</div>
     <div class="rp-colhead">Color</div>
     <div class="rp-row rp-swatches">${BLOCK_COLORS.map((c) => `<button class="rp-swatch rp-c-${c} ${cur === c ? "rp-on" : ""}" data-v="color:${c}" title="${c}"></button>`).join("")}</div>
     <div class="rp-colhead rp-iconhead">Icon</div>
     <div class="rp-row rp-tagicorow"><input class="rp-date rp-tagicoin" value="${TAG_EMOJI_CHARS.includes(ic) ? "" : esc(ic)}" placeholder="Search, or paste any emoji" maxlength="24"><span class="rp-cspace"></span>${ic ? `<button data-v="icon:">No icon</button>` : ""}</div>
     <div class="rp-emojis">${TAG_EMOJIS.map(([x, t, k]) => `<button class="${x === ic ? "rp-on" : ""}" data-v="icon:${x}" data-k="${esc(`${t} ${k}`.toLowerCase())}" title="${t}" aria-label="${t}">${x}</button>`).join("")}</div>
     <div class="rp-hint">Type to search; Enter picks the first. For every emoji, ${/Mac/i.test(navigator.platform) ? "press ⌃⌘Space" : /Win/i.test(navigator.platform) ? "press Windows + ." : "use your system's emoji picker"} in the box. Kept on the ${esc(tagsTitle())} page.</div></div>`,
    (bg, done) => {
      bg.querySelectorAll("button[data-v]").forEach((b) => b.addEventListener("click", () => done(b.dataset.v)));
      const inp = bg.querySelector(".rp-tagicoin");
      // Typing filters the grid by name; an emoji typed or pasted is used as it is.
      const isEmoji = (v) => /\p{Extended_Pictographic}/u.test(v);
      const shown = () => [...bg.querySelectorAll(".rp-emojis button")].filter((b) => !b.hidden);
      inp.addEventListener("input", () => {
        const q = inp.value.trim().toLowerCase();
        for (const b of bg.querySelectorAll(".rp-emojis button")) b.hidden = !!q && !isEmoji(q) && !b.dataset.k.split(" ").some((w) => w.startsWith(q));
      });
      inp.addEventListener("keydown", (e) => {
        if (e.key !== "Enter") return;
        const v = inp.value.trim();
        if (!v || isEmoji(v)) return done(`icon:${v}`);
        const first = shown()[0];
        if (first) done(first.dataset.v);
      });
    }
  ).then((v) => {
    if (!v) return;
    const [key, ...rest] = v.split(":");
    const value = rest.join(":");
    if (key === "icon" && value === ic) return;
    return act(() => setTagStyle(name, key, value), key === "color" ? "tag color" : "tag icon");
  });
}
function confirmBox(text, yes = "Yes", note = "") {
  return modal(
    `<div class="rp-narrow"><div class="rp-modal-title">${esc(text)}</div>${note ? `<div>${esc(note)}</div>` : ""}
     <div class="rp-row"><button data-v="no">Cancel</button><button class="rp-primary" data-v="yes">${esc(yes)}</button></div></div>`,
    (bg, done) => bg.querySelectorAll("button").forEach((b) => b.addEventListener("click", () => done(b.dataset.v === "yes")))
  );
}
function promptBox(title, placeholder, value = "") {
  return modal(
    `<div class="rp-modal-title">${esc(title)}</div>
     <div class="rp-row"><input class="rp-date rp-wide" placeholder="${esc(placeholder)}" value="${esc(value)}"><button class="rp-primary" data-v="ok">OK</button></div>`,
    (bg, done) => {
      const input = bg.querySelector("input");
      setTimeout(() => input.focus(), 0);
      const ok = () => input.value.trim() && done(input.value.trim());
      input.addEventListener("keydown", (e) => e.key === "Enter" && ok());
      bg.querySelector("button").addEventListener("click", ok);
    }
  );
}
function pickNode(org) {
  const rows = [];
  const walk = (n) => {
    rows.push(`<button class="rp-nodepick" data-uid="${esc(n.uid)}" style="padding-left:${12 + n.depth * 18}px">${nodeIco(n)}<span>${esc(n.label)}</span></button>`);
    n.children.forEach(walk);
  };
  (org.tree ? org.tree.roots : []).forEach(walk);
  return modal(
    `<div class="rp-modal-title">Move to…</div>
     <div class="rp-nodelist"><button class="rp-nodepick" data-uid="">${ICON.inbox}<span>Inbox (no project)</span></button>${rows.join("")}</div>`,
    (bg, done) => bg.querySelectorAll(".rp-nodepick").forEach((b) => b.addEventListener("click", () => done(b.dataset.uid ? org.tree.nodes[b.dataset.uid] : null)))
  );
}


/* ------------------------------------------------------------------- stats
 * Time comes from the timers in day plans (Time Tracker's log format). Each logged entry belongs to its task's
 * node on the Projects page; time rolls up to the node's parents, so a category's total includes its projects
 * and milestones, and every minute counts once in the total. Tags are a second, separate lens: a task's own tags
 * (#calls), optionally plus the tags around it; tags overlap, so they never add up to the total. */

/* What we need from a task that may be done (and so isn't in the open-task list): its line, page, references,
 * the references and lines around it, and its child lines (for a project attribute). Cached per snapshot. */
function blockInfo(uid, snap) {
  snap.binfo = snap.binfo || {};
  if (uid in snap.binfo) return snap.binfo[uid];
  let r = null;
  try {
    r = api().data.pull(
      "[:block/string {:block/page [:node/title]} {:block/refs [:node/title]} {:block/parents [:block/string :node/title {:block/refs [:node/title]}]} {:block/children [:block/string]}]",
      [":block/uid", uid]
    );
  } catch (e) {}
  if (!r || r[":block/string"] == null) return (snap.binfo[uid] = null);
  const titles = (xs) => (xs || []).map((x) => x[":node/title"]).filter(Boolean);
  const parents = r[":block/parents"] || [];
  return (snap.binfo[uid] = {
    raw: r[":block/string"],
    page: (r[":block/page"] && r[":block/page"][":node/title"]) || "",
    refs: titles(r[":block/refs"]),
    around: parents.flatMap((p) => titles(p[":block/refs"])),
    aroundLines: parents.map((p) => p[":block/string"] || "").filter(Boolean),
    kids: (r[":block/children"] || []).map((c) => c[":block/string"] || ""),
  });
}
/* #tags written on a line (not plain [[links]]), minus project names, type tags and #someday. */
const TAG_RE = /#\[\[([^\]]+)\]\]|(?:^|[\s(])#([\w\-/]+)/g;
const NOT_TAGS = new Set(["someday", "category", "project", "milestone", "todo", "done"]);
function lineTags(s) {
  const out = [];
  // Names match ignoring case, as filing a task under a project does: #writing is the [[Writing]] project, not a tag.
  const hier = new Set(hierTitles.map((x) => x.toLowerCase()));
  for (const m of String(s || "").matchAll(TAG_RE)) {
    const t = (m[1] || m[2]).trim();
    const k = t.toLowerCase();
    if (!t || NOT_TAGS.has(k) || hier.has(k) || titleToDate(t)) continue;
    out.push(t);
  }
  return out;
}
const hiddenTags = () =>
  String(setting("hiddenTags", ""))
    .split(",")
    .map((x) => x.trim().replace(/^#/, "").toLowerCase())
    .filter(Boolean);
async function setHiddenTags(list) {
  extAPI.settings.set("hiddenTags", [...new Set(list)].join(", "));
}

/* Who a tracked task belongs to, and its tags: {node, own:[tags], around:[tags], raw, done, estimate}. */
function taskFacts(uid, snap, org) {
  snap.tfacts = snap.tfacts || {};
  if (snap.tfacts[uid]) return snap.tfacts[uid];
  const open = snap.taskMap[uid];
  const info = blockInfo(uid, snap);
  const raw = open ? open.raw : info ? info.raw : "";
  let node = open ? org.nodeOf[uid] || null : null;
  if (!node && info && org.tree) {
    const projLine = info.kids.find((k) => attrNamesFor("project").some((n) => k.startsWith(`${n}::`)));
    const project = projLine ? linkOf(projLine.slice(projLine.indexOf("::") + 2)) : null;
    const around = new Set(info.around.map((x) => x.toLowerCase()));
    if (info.page) around.add(info.page.toLowerCase());
    node = resolveNode(org.tree, project, info.refs.map((x) => x.toLowerCase()), around);
  }
  const aroundTags = [];
  if (info) for (const l of info.aroundLines) aroundTags.push(...lineTags(l));
  for (let n = node; n; n = n.parent) aroundTags.push(...lineTags(n.raw));
  return (snap.tfacts[uid] = { node, raw, done: !open && DONE_RE.test(raw), own: lineTags(raw), around: aroundTags, estimate: parseEstimate(raw) });
}

/* Minutes logged in a day-plan entry, up to a time of day (for comparing "the same point" of an earlier period). */
function entryMinutes(e, untilMin, isToday) {
  if (untilMin == null) return e.minutes + (isToday && e.open ? openMinutes(e.open) : 0);
  let n = minutesIn(e.raw);
  for (const x of e.sessions) {
    const m = x.raw.match(/^`(\d{1,2}):(\d{2})`/);
    if (m && +m[1] * 60 + +m[2] <= untilMin) n += minutesIn(x.raw);
  }
  return n;
}

/* The last day each task has time logged on (cached on the snapshot). */
function lastWorked(snap) {
  if (snap.lastWorked) return snap.lastWorked;
  const m = {};
  for (const p of Object.values(snap.plans)) for (const s of p.sections) for (const e of s.entries) if (e.taskUid && e.minutes > 0 && (!m[e.taskUid] || p.date > m[e.taskUid])) m[e.taskUid] = p.date;
  return (snap.lastWorked = m);
}
/* Everything Stats shows for one period. range: {from, to, cutoff?: {date, min}} (cutoff = "so far"). */
function statsData(range, snap) {
  const org = organize(snap);
  const t0 = today();
  const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
  const items = [];
  for (const p of Object.values(snap.plans)) {
    if (p.date < range.from || p.date > range.to) continue;
    if (range.cutoff && p.date > range.cutoff.date) continue;
    const until = range.cutoff && sameDay(p.date, range.cutoff.date) && !sameDay(p.date, t0) ? range.cutoff.min : null;
    for (const s of p.sections)
      for (const e of s.entries) {
        const mins = entryMinutes(e, until, sameDay(p.date, t0));
        if (mins > 0) items.push({ date: p.date, sec: s, e, mins });
      }
  }
  const out = { total: 0, byNode: {}, none: 0, byDay: {}, blockTracked: {}, offplan: {}, items, tags: {}, tagsAround: {} };
  const rootKey = (n) => {
    while (n && n.parent) n = n.parent;
    return n ? n.uid : "none";
  };
  for (const it of items) {
    const f = it.e.taskUid ? taskFacts(it.e.taskUid, snap, org) : { node: null, own: [], around: [] };
    it.facts = f;
    out.total += it.mins;
    if (f.node) out.byNode[f.node.uid] = (out.byNode[f.node.uid] || 0) + it.mins;
    else out.none += it.mins;
    const rk = rootKey(f.node);
    const dk = ymd(it.date);
    (out.byDay[dk] = out.byDay[dk] || {})[rk] = (out.byDay[dk][rk] || 0) + it.mins;
    if (it.sec.start != null) {
      const bk = colorKey(it.sec.name);
      (out.blockTracked[bk] = out.blockTracked[bk] || { name: it.sec.name, mins: 0 }).mins += it.mins;
    } else out.offplan[rk] = (out.offplan[rk] || 0) + it.mins;
    for (const tg of new Set(f.own)) (out.tags[tg.toLowerCase()] = out.tags[tg.toLowerCase()] || { name: tg, mins: 0 }).mins += it.mins;
    for (const tg of new Set([...f.own, ...f.around])) (out.tagsAround[tg.toLowerCase()] = out.tagsAround[tg.toLowerCase()] || { name: tg, mins: 0 }).mins += it.mins;
  }
  // Time planned in timed blocks, so far.
  out.planned = {};
  for (const p of Object.values(snap.plans)) {
    if (p.date < range.from || p.date > range.to || p.date > t0) continue;
    for (const s of p.sections) {
      if (s.start == null) continue;
      let len = s.end - s.start;
      if (sameDay(p.date, t0) && range.cutoff) len = Math.max(0, Math.min(s.end, nowMin) - s.start);
      if (len <= 0) continue;
      const bk = colorKey(s.name);
      (out.planned[bk] = out.planned[bk] || { name: s.name, mins: 0 }).mins += len;
    }
  }
  // Finished tasks with an estimate whose last tracked time is in this period: estimate against all their tracked time.
  out.estTasks = [];
  const seen = new Set();
  for (const it of items) {
    const u = it.e.taskUid;
    if (!u || seen.has(u)) continue;
    seen.add(u);
    const lw = lastWorked(snap)[u];
    if (!lw || lw < range.from || lw > (range.cutoff ? range.cutoff.date : range.to)) continue;
    const f = it.facts;
    if (f.done && f.estimate && snap.minutes[u]) out.estTasks.push({ uid: u, est: f.estimate, actual: snap.minutes[u], tags: f.own });
  }
  return out;
}
/* Node totals with their children rolled in. */
function rollup(n, byNode) {
  return (byNode[n.uid] || 0) + n.children.reduce((k, c) => k + rollup(c, byNode), 0);
}

/* The period Stats shows: {kind, from, to, label, title, cutoff, prev}. */
function statsRange() {
  const st = (ui.stats = ui.stats || { kind: "week", anchor: today() });
  const t = today();
  const a = st.anchor;
  let from;
  let to;
  if (st.kind === "day") from = to = a;
  else if (st.kind === "week") {
    from = weekStartOf(a);
    to = addDays(from, 6);
  } else if (st.kind === "month") {
    from = new Date(a.getFullYear(), a.getMonth(), 1);
    to = new Date(a.getFullYear(), a.getMonth() + 1, 0);
  } else if (st.kind === "quarter") {
    const q0 = Math.floor(a.getMonth() / 3) * 3;
    from = new Date(a.getFullYear(), q0, 1);
    to = new Date(a.getFullYear(), q0 + 3, 0);
  } else {
    from = st.from || addDays(t, -13);
    to = st.to || t;
    if (to < from) [from, to] = [to, from];
  }
  const days = Math.round((to - from) / DAY_MS) + 1;
  const now = new Date();
  const live = t >= from && t <= to;
  const cutoff = live ? { date: t, min: now.getHours() * 60 + now.getMinutes() } : null;
  // The period before, cut at the same point when this one is still running.
  let pFrom;
  let pTo;
  if (st.kind === "month") {
    pFrom = new Date(from.getFullYear(), from.getMonth() - 1, 1);
    pTo = new Date(from.getFullYear(), from.getMonth(), 0);
  } else if (st.kind === "quarter") {
    pFrom = new Date(from.getFullYear(), from.getMonth() - 3, 1);
    pTo = addDays(from, -1);
  } else {
    pFrom = addDays(from, -days);
    pTo = addDays(from, -1);
  }
  let pCut = null;
  if (cutoff) {
    const off = Math.round((t - from) / DAY_MS);
    const d = addDays(pFrom, off);
    // A shorter previous month has no matching day (Mar 31 vs February): it counts in full.
    if (d <= pTo) pCut = { date: d, min: cutoff.min };
  }
  const prevName = { day: "yesterday", week: "last week", month: "last month", quarter: "last quarter", custom: "the period before" }[st.kind];
  return { kind: st.kind, from, to, days, cutoff, live, prev: { from: pFrom, to: pTo, cutoff: pCut }, prevName };
}
/* -------------------------------------------------------------- rendering */

const ICON = {
  inbox: `<svg viewBox="0 0 24 24" class="rp-ico"><path d="M3 13h5l1.5 3h5L16 13h5M5.5 5h13L21 13v5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-5z"/></svg>`,
  folder: `<svg viewBox="0 0 24 24" class="rp-ico"><path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2.5h8.5A1.5 1.5 0 0 1 21 9v9.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z"/></svg>`,
  flag: `<svg viewBox="0 0 24 24" class="rp-ico"><path d="M5 21V4m0 0h11l-2 4 2 4H5"/></svg>`,
  hourglass: `<svg viewBox="0 0 24 24" class="rp-ico"><path d="M6 3h12M6 21h12M7 3c0 5 10 5 10 9s-10 4-10 9M17 3c0 5-10 5-10 9s10 4 10 9"/></svg>`,
  sweep: `<svg viewBox="0 0 24 24" class="rp-ico"><path d="M12 3v8m-6 3h12l1 7H5zM9 14l.5-3h5l.5 3"/></svg>`,
  chev: `<svg viewBox="0 0 24 24" class="rp-chev"><path d="M9 6l6 6-6 6"/></svg>`,
  milestone: `<svg viewBox="0 0 24 24" class="rp-ico"><path d="M12 3l7 9-7 9-7-9z"/></svg>`,
  pie: `<svg viewBox="0 0 24 24" class="rp-ico"><path d="M12 3a9 9 0 1 0 9 9h-9zM15 3.5A9 9 0 0 1 20.5 9H15z"/></svg>`,
  panel: `<svg viewBox="0 0 24 24" class="rp-ico"><path d="M4 5h16v14H4zM10 5v14"/></svg>`,
  // Hover buttons on cards: one icon each, its name in the tooltip.
  sun: `<svg viewBox="0 0 24 24" class="rp-aico"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/></svg>`,
  weekdays: `<svg viewBox="0 0 24 24" class="rp-aico"><rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/><circle cx="7" cy="14.5" r=".9" class="rp-fill"/><circle cx="10.3" cy="14.5" r=".9" class="rp-fill"/><circle cx="13.7" cy="14.5" r=".9" class="rp-fill"/><circle cx="17" cy="14.5" r=".9" class="rp-fill"/></svg>`,
  tomorrow: `<svg viewBox="0 0 24 24" class="rp-aico"><rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4M8 15.2h7.5M13 12.7l2.5 2.5-2.5 2.5"/></svg>`,
  outline: `<svg viewBox="0 0 24 24" class="rp-aico"><circle cx="5.5" cy="6" r="1.3" class="rp-fill"/><circle cx="10" cy="12" r="1.3" class="rp-fill"/><circle cx="10" cy="18" r="1.3" class="rp-fill"/><path d="M9 6h11M13.5 12H20M13.5 18H20"/></svg>`,
  sidebar: `<svg viewBox="0 0 24 24" class="rp-aico"><rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M14 4.5v15"/><rect x="14" y="4.5" width="6.5" height="15" rx="1.5" class="rp-fill" opacity=".35"/></svg>`,
  dots: `<svg viewBox="0 0 24 24" class="rp-aico"><circle cx="12" cy="5.5" r="1.6" class="rp-fill"/><circle cx="12" cy="12" r="1.6" class="rp-fill"/><circle cx="12" cy="18.5" r="1.6" class="rp-fill"/></svg>`,
  x: `<svg viewBox="0 0 24 24" class="rp-aico"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg>`,
  note: `<svg viewBox="0 0 24 24" class="rp-noteico"><path d="M5 4h10l4 4v12H5z M8 11h8 M8 15h6"/></svg>`,
};
/* Icons a category, project or milestone can have (Icon:: on its block). Folder, flag and diamond are the defaults. */
const NODE_ICONS = {
  folder: "M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2.5h8.5A1.5 1.5 0 0 1 21 9v9.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z",
  flag: "M5 21V4m0 0h11l-2 4 2 4H5",
  milestone: "M12 3l7 9-7 9-7-9z",
  briefcase: "M4 7.5h16a1 1 0 0 1 1 1V19a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8.5a1 1 0 0 1 1-1zM8.5 7.5V5.5a1.5 1.5 0 0 1 1.5-1.5h4a1.5 1.5 0 0 1 1.5 1.5v2M3 12.5h18",
  book: "M5 19.5V5a2 2 0 0 1 2-2h12v14H7a2 2 0 0 0-2 2 2 2 0 0 0 2 2h12",
  home: "M3.5 11 12 4l8.5 7M6 9.5V20h12V9.5M10 20v-5h4v5",
  heart: "M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z",
  star: "M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z",
  code: "M8.5 8 4.5 12l4 4M15.5 8l4 4-4 4M13.5 5.5l-3 13",
  pen: "M4.5 19.5l1-4.2L16 4.8a2 2 0 0 1 2.9 0l.3.3a2 2 0 0 1 0 2.9L8.7 18.5zM14 6.8l3.2 3.2",
  people: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14a6 6 0 0 1 3.5 6",
  money: "M3 6.5h18v11H3zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6.5 9.5v5M17.5 9.5v5",
  leaf: "M5 19c0-8 6-14 15-14 0 9-6 15-14 15M5 19l7-7",
  music: "M9 18V5.5l11-2V16M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z",
  camera: "M3 8.5a1.5 1.5 0 0 1 1.5-1.5h3l1.5-2.5h6L16.5 7h3A1.5 1.5 0 0 1 21 8.5v10a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z",
  run: "M13.5 5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM7 21l3.5-6 3 2.5V22M10.5 15 12 9l-3.5 1.5L7 13.5M12 9l2.5 3.5H18",
  cap: "M2.5 9.5 12 5l9.5 4.5L12 14zM6.5 11.5V16c0 1.5 2.5 3 5.5 3s5.5-1.5 5.5-3v-4.5M21.5 9.5V15",
  globe: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c2.5 2.7 3.5 5.7 3.5 9s-1 6.3-3.5 9c-2.5-2.7-3.5-5.7-3.5-9s1-6.3 3.5-9z",
  coffee: "M4.5 9h12v6a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5zM16.5 10.5h1.5a2.5 2.5 0 0 1 0 5h-1.5M8 3.5v2.5M11.5 3.5v2.5",
};
for (const [k, d] of Object.entries(NODE_ICONS)) if (!ICON[k]) ICON[k] = `<svg viewBox="0 0 24 24" class="rp-ico"><path d="${d}"/></svg>`;
/* A node's icon, in its color when it has one (its own or its category's). */
function nodeIco(n) {
  const c = nodeColor(n);
  const svg = ICON[nodeIcon(n)];
  return c ? svg.replace('class="rp-ico"', `class="rp-ico rp-c-${c}"`) : svg;
}
const SMART = {
  inbox: { label: "Inbox", icon: "inbox" },
  someday: { label: "Someday", icon: "hourglass" },
  triage: { label: "Triage", icon: "sweep" },
};
const GROUP_LABELS = { overdue: "Overdue", today: "Due today", soon: "Next 7 days", later: "Due later", nodue: "No due date", stale: "Triage", someday: "Someday" };

function chipsFor(task, snap, skipDate, extra = "") {
  const out = [];
  const t = today();
  if (task && task.due) {
    const d = task.due;
    const cls = d < t ? "rp-overdue" : sameDay(d, t) ? "rp-duetoday" : "";
    out.push(`<span class="rp-chip rp-due ${cls}" title="Due">Due ${esc(shortDate(d))}</span>`);
  }
  if (task) {
    const dates = (snap.planned[task.uid] || []).filter((d) => d >= t && !sameDay(d, skipDate)).sort((a, b) => a - b);
    for (const d of dates.slice(0, 3)) out.push(`<span class="rp-chip rp-plan" title="Planned for">▸ ${esc(shortDate(d))}</span>`);
    const m = snap.minutes[task.uid];
    if (task.estimate) out.push(`<span class="rp-chip rp-est ${m > task.estimate ? "rp-estover" : ""}" title="Estimate${m ? `: ${fmtDur(m)} tracked so far` : ""}">~${estText(task.estimate)}</span>`);
    if (m) out.push(`<span class="rp-chip rp-tracked" title="Time tracked">⏱ ${fmtMin(m)}</span>`);
  }
  for (const f of ADDONS.chips) out.push(f(task, snap));
  return out.join("") + extra;
}

/* opts: {entry, kind:"day"|"pool"|"", poolTitle, timer, compact, actions:[...] | "plan", showPage, chip} */
/* A card's hover buttons, always in this order: planning moves, Sidebar, Context, Menu, then × (rightmost, so it's
 * always in the same spot). "plan" = a week or month plan or a day in Days: Context, Menu, ×. */
const ibtn = (a, icon, title, extra = "") => `<button class="rp-act rp-iact${extra}" data-act="${a}" title="${esc(title)}" aria-label="${esc(title)}">${ICON[icon]}</button>`;
const tbtn = (a, label, title) => `<button class="rp-act" data-act="${a}" title="${esc(title)}">${label}</button>`;
function cardActions(actions, { task, raw, e, plan, day }) {
  const has = (a) => actions.includes(a);
  const out = [];
  if (has("today")) out.push(ibtn("today", "sun", "Plan for today"));
  if (has("tomorrow")) out.push(ibtn("tomorrow", "tomorrow", e ? "Move to tomorrow" : "Plan for tomorrow"));
  if (has("day")) out.push(tbtn("day", "Day…", "Plan for a day"));
  if (has("week")) out.push(ibtn("week", "weekdays", "Add to this week"));
  if (has("month")) out.push(tbtn("month", "Month", "Add to this month"));
  if (has("due")) out.push(tbtn("due", "Due", "Set due date"));
  if (has("someday")) out.push(task && task.someday ? tbtn("unsomeday", "Revive", "Back to the active list") : tbtn("someday", "Someday", "Move to Someday"));
  if (has("open")) out.push(ibtn("open", "sidebar", "Open in Roam's sidebar"));
  if (!actions.length && !plan) return raw != null ? ibtn("taskmenu", "dots", "Edit and more", " rp-kebab") : "";
  out.push(ibtn("context", "outline", "Context"));
  if (raw != null) out.push(ibtn("taskmenu", "dots", plan ? "Plan, due date, edit and more" : "Edit and more", " rp-kebab"));
  if (has("remove") && e) out.push(ibtn("remove", "x", day ? "Remove from this day (the task stays)" : "Remove from this plan (the task stays)"));
  return out.join("");
}
function card(taskUid, snap, opts = {}) {
  const task = snap.taskMap[taskUid];
  const raw = task ? task.raw : getString(taskUid);
  const done = !task && raw != null && DONE_RE.test(raw);
  const tags = [];
  const text = raw == null ? "(deleted block)" : plain(raw, tags);
  const e = opts.entry;
  const actionHtml = cardActions(opts.actions === "plan" ? ["remove"] : opts.actions || [], { task, raw, e, plan: opts.actions === "plan", day: opts.kind === "day" });
  return cardHtml(taskUid, snap, opts, { task, raw, done, text, tags, e, actionHtml });
}
function cardHtml(taskUid, snap, opts, { task, raw, done, text, tags, e, actionHtml }) {
  let timer = "";
  if (opts.timer && e && !done)
    timer = e.open
      ? `<button class="rp-timer rp-running" data-act="stop" title="Stop timer">■ ${openMinutes(e.open)}m</button>`
      : `<button class="rp-timer" data-act="start" title="Start timer\nShift-click if you started a while ago (e.g. 20 minutes)">▶</button>`;
  const page = opts.showPage && task ? `<span class="rp-page">${esc(task.page)}</span>` : "";
  // Notes and subtasks under the task; click to see the task in its context.
  const k = snap.kids && snap.kids[taskUid];
  const ctx = k && (k.notes || k.subs)
    ? `<button class="rp-ctxbtn" data-act="context" title="Show notes and context">${k.notes ? `${ICON.note}${k.notes > 1 ? k.notes : ""}` : ""}${k.subs ? `<span class="rp-subs">☑ ${k.done}/${k.subs}</span>` : ""}</button>`
    : "";
  const chips = chipsFor(task, snap, e && e.date, opts.chip || "");
  // Breadcrumbs on planned cards (Months, Weeks, Days, Today), never in the Master list or the sidebars.
  const crumbs = task && !opts.noCrumbs && (opts.kind === "pool" || opts.kind === "day") ? crumbsFor(task, snap) : "";
  return `<div class="rp-card ${done ? "rp-done" : ""} ${crumbs ? "rp-hascrumb" : ""} ${opts.compact ? "rp-compact" : ""} ${opts.dim ? "rp-dim" : ""} ${timer ? "rp-hastimer" : ""} ${opts.cls || ""}" draggable="true"
      data-task="${esc(taskUid)}" data-entry="${esc(e ? e.uid : "")}" data-kind="${esc(opts.kind || "")}"
      data-pool="${esc(opts.poolTitle || "")}" data-sessions="${e && e.sessions && e.sessions.length ? 1 : 0}" ${opts.attrs || ""}>
    ${crumbs}<input type="checkbox" class="rp-check" data-act="check" ${done ? "checked" : ""} aria-label="Done">
    <div class="rp-main"><div class="rp-text">${esc(text)}${tags && tags.length ? tagChips(tags) : ""}${ctx}</div>${page || chips ? `<div class="rp-meta">${page}${chips}</div>` : ""}</div>
    ${actionHtml ? `<div class="rp-actions">${actionHtml}</div>` : ""}${timer}
  </div>`;
}

/* Where a task lives on the Projects page: its project › milestone, or with "Full path" its category too. */
function crumbPath(task, snap) {
  const mode = setting("breadcrumbs", "Off");
  if (mode === "Off") return null;
  const n = organize(snap).nodeOf[task.uid];
  if (!n) return null;
  const path = [];
  for (let x = n; x; x = x.parent) if (mode === "Full path" || x.type !== "category") path.unshift(x.label);
  return path.length ? path : null;
}
function crumbsFor(task, snap) {
  const path = crumbPath(task, snap);
  if (!path) return "";
  return `<div class="rp-crumbs" title="${esc(path.join(" › "))}">${path.map(esc).join('<i>›</i>')}</div>`;
}

/* A planned project: a draggable chip that expands to its open tasks. */
function projectCard(title, snap, opts = {}) {
  const org = organize(snap);
  const node = nodeByTitle(org, title);
  const tasks = node ? nodeTasks(node) : [];
  const key = `p:${opts.poolTitle || ""}:${title}`;
  const open = opts.expand ?? ui.open[key] ?? !!opts.openByDefault;
  const e = opts.entry;
  const body = open
    ? `<div class="rp-pbody">${tasks.map((t) => card(t.uid, snap, { compact: true, actions: opts.taskActions || ["open"], chip: opts.chipFor ? opts.chipFor(t) : "", dim: opts.dimTask ? opts.dimTask(t.uid) : false })).join("") || `<div class="rp-empty">No open tasks.</div>`}</div>`
    : "";
  return `<div class="rp-proj ${open ? "rp-open" : ""} ${opts.dim ? "rp-dim" : ""}" draggable="true" data-project="${esc(title)}" data-entry="${esc(e ? e.uid : "")}"
      data-kind="${esc(opts.kind || "")}" data-pool="${esc(opts.poolTitle || "")}">
    <div class="rp-phead">${opts.expand === undefined ? `<button class="rp-tog" data-toggleopen="${esc(key)}" data-isopen="${open ? 1 : ""}" title="Show tasks">${ICON.chev}</button>` : ""}
      ${node ? nodeIco(node) : ICON.flag}<span class="rp-plabel">${esc(node ? node.label : title)}</span>${node ? nodeDueChip(node) : ""}${e && e.hours ? `<span class="rp-chip rp-est" title="Hours set aside for it in this plan">~${fmtMin(e.hours)}</span>` : ""}<span class="rp-count">${tasks.length}</span>
      ${e ? `<span class="rp-pacts"><button class="rp-act rp-iact" data-act="nodectx" data-node="${esc(node ? node.uid : "")}" title="Context" aria-label="Context">${ICON.outline}</button>${node ? `<button class="rp-act rp-iact rp-kebab" data-act="nodemenu" data-node="${esc(node.uid)}" title="Type, color, icon, goal, due date" aria-label="Type, color, icon, goal, due date">${ICON.dots}</button>` : ""}${ibtn("remove", "x", "Remove from this plan")}</span>` : ""}</div>
    ${body}</div>`;
}

function zone(attrs, title, inner, extra = "", cls = "") {
  const a = Object.entries(attrs)
    .map(([k, v]) => `data-${k}="${esc(v)}"`)
    .join(" ");
  return `<div class="rp-zone ${cls}" ${a}><div class="rp-zone-title"><span>${title}</span>${extra}</div>${inner || `<div class="rp-empty">Drag tasks or projects here from the sidebar.</div>`}</div>`;
}

/* Pool contents (tasks and projects) for month/week drop targets. */
/* What Months, Weeks and the Planned sidebar show of a plan: finished tasks never; finished projects and milestones
 * unless "Hide finished projects and milestones" (in the sidebar) is on. */
const hideFinishedOn = () => setting("hideFinished", false) === true;
/* A task also planned through its project or milestone shows once: inside that project's card. */
function coveredByProject(items, org) {
  const nodes = items.filter((e) => !e.taskUid).map((e) => nodeByTitle(org, e.project)).filter(Boolean);
  return (uid) => {
    for (let n = org.nodeOf[uid]; n; n = n.parent) if (nodes.includes(n)) return true;
    return false;
  };
}
function planPool(snap, title) {
  const org = organize(snap);
  const all = pool(snap, title);
  const covered = coveredByProject(all, org);
  return all.filter((e) => {
    if (e.taskUid) return !covered(e.taskUid) && !taskFacts(e.taskUid, snap, org).done;
    if (!hideFinishedOn()) return true;
    const n = nodeByTitle(org, e.project);
    return !(n && n.done);
  });
}
/* Tasks planned on this plan on their own that live under the given project (they show inside its card). */
function plannedInside(snap, title, project) {
  const org = organize(snap);
  const n = nodeByTitle(org, project);
  if (!n) return [];
  return pool(snap, title).filter((e) => {
    if (!e.taskUid) return false;
    for (let x = org.nodeOf[e.taskUid]; x; x = x.parent) if (x === n) return true;
    return false;
  });
}
function poolItems(title, snap, actions, extra = {}) {
  return poolCards(
    planPool(snap, title).filter((e) => !extra.hide || !extra.hide(e)),
    snap,
    (e, o) => card(e.taskUid, snap, { entry: e, kind: "pool", poolTitle: title, compact: true, actions, chip: extra.chipFor ? extra.chipFor(e.taskUid) : "", ...o }),
    // A project with tasks planned here on their own opens, so those tasks stay in view.
    (e) => projectCard(e.project, snap, { entry: e, kind: "pool", poolTitle: title, taskActions: extra.taskActions, openByDefault: plannedInside(snap, title, e.project).length > 0 })
  );
}
/* A plan's cards. With breadcrumbs on, tasks that live in the same place share one breadcrumb, with them under it. */
function poolCards(items, snap, taskCard, projCard) {
  const groups = [];
  const byPath = {};
  for (const e of items) {
    if (!e.taskUid) {
      groups.push({ proj: e });
      continue;
    }
    const task = snap.taskMap[e.taskUid];
    const path = task ? crumbPath(task, snap) : null;
    const key = path ? path.join("\u0000") : null;
    if (key && byPath[key]) byPath[key].items.push(e);
    else {
      const g = { path, items: [e] };
      groups.push(g);
      if (key) byPath[key] = g;
    }
  }
  return groups
    .map((g) =>
      g.proj
        ? projCard(g.proj)
        : g.path
        ? `<div class="rp-crumbgroup"><div class="rp-crumbs rp-crumbhead" title="${esc(g.path.join(" › "))}">${g.path.map(esc).join("<i>›</i>")}</div>${g.items.map((e) => taskCard(e, { noCrumbs: true })).join("")}</div>`
        : g.items.map((e) => taskCard(e, {})).join("")
    )
    .join("");
}

function daySections(date, snap) {
  const plan = snap.plans[ymd(date)];
  if (plan) return { real: true, plan, sections: plan.sections };
  return { real: false, plan, sections: sectionsFor(date).map((label) => ({ label, entries: [], ...parseBlock(label) })) };
}
function sectionZones(date, snap, compact) {
  const { real, sections } = daySections(date, snap);
  if (!sections.length) return `<div class="rp-empty">No time blocks today. Add one below, or set up your week in Schedule.</div>`;
  return sections
    .map((s) => {
      const inner = s.entries
        .filter((e) => e.taskUid)
        .map((e) =>
          card(e.taskUid, snap, { entry: e, kind: "day", timer: !compact, compact, actions: compact ? "plan" : ["tomorrow", "remove", "open"] })
        )
        .join("") +
        (compact ? "" : `<input class="rp-add rp-secadd" data-day="${ymd(date)}" data-sec="${esc(s.label)}" placeholder="+ Add a task">`);
      const mins = s.entries.reduce((n, e) => n + (e.minutes || 0), 0);
      const est = estimateLoad(s.entries, snap);
      const len = s.start != null ? s.end - s.start : null;
      const estHtml = est
        ? `<span class="rp-estsum ${len != null && est > len ? "rp-estover" : ""}" title="Estimated time of the open tasks in this block${len != null ? ", against the block's length" : ""}">~${fmtMin(est)}${len != null ? ` of ${fmtMin(len)}` : ""}</span>`
        : "";
      const title = s.start != null ? `<b class="rp-stime">${tmRange(s.start, s.end)}</b> <span class="rp-sname">${esc(s.name)}</span>` : `<span class="rp-sname">${esc(s.name)}</span>`;
      const edit = !compact && real && s.uid ? `<button class="rp-act rp-secedit" data-tbedit="${esc(s.uid)}" data-date="${ymd(date)}" title="Rename, retime or delete this block">Edit</button>` : "";
      return zone(
        { kind: "section", date: ymd(date), label: s.label },
        title,
        inner,
        `${estHtml}${mins ? `<span class="rp-count">⏱ ${fmtMin(mins)}</span>` : ""}${edit}`,
        `rp-section ${real ? "" : "rp-ghostsec"} ${colorCls(s.name)}`
      );
    })
    .join("");
}

/* Estimated minutes of the open tasks among these entries (a day's block, a day, a week's plan). */
function estimateLoad(entries, snap) {
  let n = 0;
  for (const e of entries) {
    const t = e.taskUid && snap.taskMap[e.taskUid];
    if (t && t.estimate) n += t.estimate;
  }
  return n;
}
/* A day's estimated work against the time in its timed blocks. */
function dayLoad(date, snap) {
  const plan = snap.plans[ymd(date)];
  if (!plan) return { est: 0, blocks: 0 };
  return {
    est: estimateLoad(plan.sections.flatMap((s) => s.entries), snap),
    blocks: plan.sections.reduce((n, s) => n + (s.start != null ? s.end - s.start : 0), 0),
  };
}

/* ----------------------------------------------------------------- sidebar */

function dueGroups(snap) {
  const t = today();
  const f = ui.filter.trim().toLowerCase();
  let list = snap.tasks.filter((x) => !f || plain(x.raw).toLowerCase().includes(f) || x.page.toLowerCase().includes(f));
  if (ui.unplannedOnly) list = list.filter((x) => !(snap.planned[x.uid] || []).some((d) => d >= t));
  const someday = list.filter((x) => x.someday);
  list = list.filter((x) => !x.someday);
  const staleCut = Date.now() - staleDays() * DAY_MS;
  const g = { overdue: [], today: [], soon: [], later: [], nodue: [], stale: [] };
  for (const x of list) {
    if (x.due) {
      const diff = Math.round((x.due - t) / DAY_MS);
      g[diff < 0 ? "overdue" : diff === 0 ? "today" : diff <= 7 ? "soon" : "later"].push(x);
    } else if (x.created && x.created < staleCut && !(snap.planned[x.uid] || []).length) g.stale.push(x);
    else g.nodue.push(x);
  }
  const byDue = (a, b) => a.due - b.due;
  const byNew = (a, b) => b.created - a.created;
  return [
    ["overdue", g.overdue.sort(byDue)],
    ["today", g.today],
    ["soon", g.soon.sort(byDue)],
    ["later", g.later.sort(byDue)],
    ["nodue", g.nodue.sort(byNew)],
    ["stale", g.stale.sort(byNew)],
    ["someday", ui.showSomeday ? someday.sort(byNew) : []],
  ];
}

function group(key, label, inner, count, extra = "") {
  const collapsed = ui.collapsed[key];
  return `<div class="rp-group"><div class="rp-group-title" data-collapse="${esc(key)}"><span class="rp-gchev ${collapsed ? "" : "rp-down"}">${ICON.chev}</span><span>${esc(label)}</span><span class="rp-count">${count || ""}</span>${extra}</div>
    ${collapsed ? "" : `<div class="rp-gbody">${inner || `<div class="rp-empty">Nothing here.</div>`}</div>`}</div>`;
}

function sideDue(snap, actions, stage) {
  return dueGroups(snap)
    .filter(([k]) => ["overdue", "today", "soon", "later"].includes(k))
    .map(([k, items]) => group(`due:${k}`, GROUP_LABELS[k], items.map((x) => card(x.uid, snap, { compact: true, actions, dim: stage.task(x.uid) })).join(""), items.length))
    .join("");
}

function sideProjects(snap, actions, stage) {
  const org = organize(snap);
  const f = ui.filter.trim().toLowerCase();
  const search = `<div class="rp-tools"><input class="rp-filter" placeholder="Search all tasks…" value="${esc(ui.filter)}"></div>`;
  if (f) {
    const hits = snap.tasks.filter((x) => !x.someday && (plain(x.raw).toLowerCase().includes(f) || x.page.toLowerCase().includes(f)));
    return search + (hits.map((x) => card(x.uid, snap, { compact: true, actions, dim: stage.task(x.uid) })).join("") || `<div class="rp-empty">No matches.</div>`);
  }
  if (!org.tree) return search + `<div class="rp-empty">No projects yet. Set them up in the Master list.</div>`;
  const nodeTree = (n) => {
    const key = `n:${n.uid}`;
    const open = ui.open[key];
    const inner = open ? `<div class="rp-tbody">${n.children.filter((x) => !x.done).map(nodeTree).join("")}${n.tasks.map((t) => card(t.uid, snap, { compact: true, actions, dim: stage.task(t.uid) })).join("")}</div>` : "";
    return `<div class="rp-tnode"><div class="rp-trow rp-zone ${stage.project(n.title) ? "rp-dim" : ""}" draggable="true" data-project="${esc(n.title)}" data-kind="node" data-node="${esc(n.uid)}">
        <button class="rp-tog ${open ? "rp-down" : ""}" data-toggleopen="${esc(key)}">${ICON.chev}</button>${nodeIco(n)}
        <span class="rp-plabel">${esc(n.label)}</span>${nodeDueChip(n)}<span class="rp-count">${n.count || ""}</span></div>${inner}</div>`;
  };
  const inboxOpen = ui.open["s:inbox"];
  const inbox = `<div class="rp-tnode"><div class="rp-trow rp-zone" data-kind="smart" data-smart="inbox">
      <button class="rp-tog ${inboxOpen ? "rp-down" : ""}" data-toggleopen="s:inbox">${ICON.chev}</button>${ICON.inbox}<span class="rp-plabel">Inbox</span><span class="rp-count">${org.inbox.length || ""}</span></div>
      ${inboxOpen ? `<div class="rp-tbody">${org.inbox.map((t) => card(t.uid, snap, { compact: true, actions, dim: stage.task(t.uid) })).join("")}</div>` : ""}</div>`;
  return search + `<div class="rp-hintline">Drag a project, milestone or task into the plan.</div>` + inbox + org.tree.roots.filter((n) => !n.done).map(nodeTree).join("");
}

/* "Planned": everything planned for the period above this one. Items already placed at this stage are greyed. */
function sidePlanned(snap, view, stage) {
  if (view === "weeks") {
    const m = ui.planMonth || new Date(ui.date.getFullYear(), ui.date.getMonth(), 1);
    const title = monthTitle(m);
    const items = planPool(snap, title);
    const body = poolCards(
      items,
      snap,
      (e, o) => card(e.taskUid, snap, { entry: e, kind: "pool", poolTitle: title, compact: true, actions: "plan", dim: stage.task(e.taskUid), ...o }),
      (e) => projectCard(e.project, snap, { entry: e, kind: "pool", poolTitle: title, expand: true, dim: stage.project(e.project), dimTask: stage.task })
    );
    return `<div class="rp-pernav"><button class="rp-pill rp-icon rp-tiny" data-planmonth="-1">‹</button><span>Planned for <b>${MONTHS[m.getMonth()]}</b></span><button class="rp-pill rp-icon rp-tiny" data-planmonth="1">›</button></div>
      ${zone({ kind: "pool", title }, "Month plan", body, `<span class="rp-count">${items.length || ""}</span>`, "rp-flat")}`;
  }
  const ws = weekStartOf(ui.date);
  const title = weekTitle(ws);
  const items = planPool(snap, title);
  const body = poolCards(
    items,
    snap,
    (e, o) => card(e.taskUid, snap, { entry: e, kind: "pool", poolTitle: title, compact: true, actions: "plan", dim: stage.task(e.taskUid), ...o }),
    (e) => projectCard(e.project, snap, { entry: e, kind: "pool", poolTitle: title, expand: true, taskActions: ["today", "tomorrow", "open"], dim: stage.project(e.project), dimTask: stage.task })
  );
  let out = zone({ kind: "pool", title }, `Week ${weekNum(ws)} plan`, body, `<span class="rp-count">${items.length || ""}</span>`, "rp-flat");
  return out;
}
/* Tasks planned for an earlier day, not done, and not planned for today or later. */
function leftBehind(snap) {
  if (snap.leftBehind) return snap.leftBehind;
  const t = today();
  return (snap.leftBehind = snap.tasks
    .filter((x) => {
      const ds = snap.planned[x.uid] || [];
      return ds.length && ds.every((dd) => dd < t);
    })
    .map((x) => ({ task: x, last: Math.max(...snap.planned[x.uid].map((d) => d.getTime())) }))
    .sort((a, b) => b.last - a.last));
}
function sideLeftBehind(snap) {
  const list = leftBehind(snap);
  if (!list.length) return `<div class="rp-empty">Nothing left behind. Everything planned for earlier days is done or rescheduled.</div>`;
  const d = ui.date;
  const label = sameDay(d, today()) ? "today" : shortDate(d);
  return `<div class="rp-hintline">Planned for an earlier day and not done. <button class="rp-act rp-bulk" data-bulk="carry">All → ${esc(label)}</button></div>` +
    list.map(({ task, last }) => card(task.uid, snap, { compact: true, actions: ["week", "someday", "open"], chip: `<span class="rp-chip rp-lb">Was ${esc(shortDate(new Date(last)))}</span>` })).join("");
}

/* What counts as "already planned" depends on the stage you're planning:
 * months -> on any month plan; weeks -> on any week plan; days/today -> scheduled into a day.
 * A task scheduled into a day (today or later) is always done planning. */
function stageFor(snap, view) {
  const sched = (uid) => dayScheduled(snap, uid);
  const org = organize(snap);
  // A project or milestone placed on a plan covers everything under it: "this whole milestone, that week".
  const covered = (set) => {
    const nodeIn = (n) => {
      for (let x = n; x; x = x.parent) if (set.has(`p:${String(x.title).toLowerCase()}`)) return true;
      return false;
    };
    return {
      task: (u) => set.has(u) || sched(u) || nodeIn(org.nodeOf[u]),
      project: (p) => nodeIn(nodeByTitle(org, p)) || set.has(`p:${String(p).toLowerCase()}`),
    };
  };
  if (view === "months") {
    const start = new Date(ui.date.getFullYear(), ui.date.getMonth() - 1, 1);
    return covered(poolKeys(snap, [...Array(12)].map((_, i) => monthTitle(new Date(start.getFullYear(), start.getMonth() + i, 1)))));
  }
  if (view === "weeks") {
    const d = ui.date;
    const titles = new Set();
    for (let ws = weekStartOf(new Date(d.getFullYear(), d.getMonth() - 1, 1)); ws <= new Date(d.getFullYear(), d.getMonth() + 4, 0); ws = addDays(ws, 7)) titles.add(weekTitle(ws));
    if (ui.planMonth) weekTitlesOfMonth(ui.planMonth).forEach((t) => titles.add(t));
    return covered(poolKeys(snap, [...titles]));
  }
  return {
    task: sched,
    project: (p) => {
      const n = nodeByTitle(org, p);
      const ts = n ? nodeTasks(n) : [];
      return ts.length > 0 && ts.every((t) => sched(t.uid));
    },
  };
}

function sidebar(snap, view) {
  const tabs = view === "months" ? ["projects", "due"] : view === "day" || view === "days" ? ["planned", "left", "projects", "due"] : ["planned", "projects", "due"];
  for (const [k, a] of Object.entries(ADDONS.sideTabs)) if (a.views.includes(view)) tabs.push(k);
  let tab = ui.sideTab[view] || tabs[0];
  if (!tabs.includes(tab)) tab = tabs[0];
  const nLeft = tabs.includes("left") ? leftBehind(snap).length : 0;
  const names = { planned: view === "weeks" ? "This month" : "This week", left: `Left behind${nLeft ? ` <span class="rp-tabcount">${nLeft}</span>` : ""}`, projects: "Projects", due: "Due" };
  for (const [k, a] of Object.entries(ADDONS.sideTabs)) names[k] = a.label;
  const head = `<div class="rp-seg rp-seg-sm rp-sidetabs">${tabs.map((t) => `<button class="rp-pill ${t === tab ? "rp-on" : ""}" data-sidetab="${view}:${t}">${names[t]}</button>`).join("")}</div>`;
  const toTarget = view === "months" ? ["month", "due", "open"] : view === "weeks" ? ["week", "due", "open"] : ["today", "tomorrow", "due", "open"];
  const stage = stageFor(snap, view);
  const body = ADDONS.sideTabs[tab] ? ADDONS.sideTabs[tab].body(snap, view, stage) : tab === "planned" ? sidePlanned(snap, view, stage) : tab === "left" ? sideLeftBehind(snap) : tab === "projects" ? sideProjects(snap, toTarget, stage) : sideDue(snap, toTarget, stage);
  const finToggle = view === "months" || view === "weeks" ? `<label class="rp-toggle rp-sidefoot"><input type="checkbox" data-togglesetting="hideFinished" ${hideFinishedOn() ? "checked" : ""}> Hide finished projects and milestones</label>` : "";
  return `${head}<div class="rp-scroll" data-scroll="side-${view}-${tab}">${body}</div>${finToggle}`;
}

/* ---------------------------------------------------------- master columns */

function columnItems(org, key) {
  if (key === null) {
    const items = [{ key: "s:inbox", type: "smart" }];
    if (org.tree) org.tree.roots.filter((n) => !n.done).forEach((n) => items.push({ key: `n:${n.uid}`, type: "node", node: n }));
    items.push({ key: "s:someday", type: "smart" });
    if (org.triage.length) items.push({ key: "s:triage", type: "smart" });
    return items;
  }
  if (key.startsWith("s:")) return org[key.slice(2)].map((t) => ({ key: `t:${t.uid}`, type: "task", task: t }));
  if (key.startsWith("n:")) {
    const n = org.tree.nodes[key.slice(2)];
    if (!n) return [];
    return [...n.children.filter((c) => !c.done).map((c) => ({ key: `n:${c.uid}`, type: "node", node: c })), ...n.tasks.map((t) => ({ key: `t:${t.uid}`, type: "task", task: t }))];
  }
  return [];
}
const nodeIcon = (n) => n.icon || (n.type === "category" ? "folder" : n.type === "milestone" ? "milestone" : "flag");
function nodeDueChip(n, short) {
  if (!n.due) return "";
  if (short) {
    const t0 = today();
    const c = n.due < t0 ? "rp-overdue" : sameDay(n.due, t0) ? "rp-duetoday" : "";
    return `<span class="rp-chip rp-ndue ${c}" title="Due ${esc(shortDate(n.due))}">${MON3[n.due.getMonth()]} ${n.due.getDate()}</span>`;
  }
  const t = today();
  const cls = n.due < t ? "rp-overdue" : sameDay(n.due, t) ? "rp-duetoday" : "";
  return `<span class="rp-chip rp-ndue ${cls}">Due ${esc(shortDate(n.due))}</span>`;
}
function nodeRow(item, org, selected, col) {
  const isSmart = item.type === "smart";
  const k = item.key.slice(2);
  const label = isSmart ? SMART[k].label : item.node.label;
  const iconHtml = isSmart ? ICON[SMART[k].icon] : nodeIco(item.node);
  const count = isSmart ? org[k].length : item.node.count;
  const drop = isSmart ? `data-kind="smart" data-smart="${k}"` : `data-kind="node" data-node="${esc(item.node.uid)}" draggable="true" data-project="${esc(item.node.title)}"`;
  return `<div class="rp-mitem rp-zone ${selected ? "rp-sel" : ""}" data-mkey="${esc(item.key)}" data-col="${col}" ${drop}>
    ${!isSmart && item.node.type !== "category" ? `<input type="checkbox" class="rp-check rp-ncheck" data-act="nodedone" data-node="${esc(item.node.uid)}" title="Mark ${item.node.type} done">` : ""}
    ${iconHtml}<span class="rp-mlab">${esc(label)}</span>${!isSmart ? nodeDueChip(item.node, true) + ADDONS.mitem.map((f) => f(item.node)).join("") : ""}<span class="rp-mcount">${count || ""}</span>${!isSmart ? `<button class="rp-nmenu" data-act="nodemenu" data-node="${esc(item.node.uid)}" title="Type, color, icon, goal, due date">⋯</button>` : ""}${ICON.chev}</div>`;
}
function taskDetail(uid, snap, org) {
  const task = snap.taskMap[uid];
  if (!task) {
    const raw = getString(uid);
    if (raw == null) return `<div class="rp-empty">This task is gone.</div>`;
    const b = (a, label, cls = "") => `<button class="rp-pill rp-tiny ${cls}" data-act="${a}">${label}</button>`;
    const isDone = DONE_RE.test(raw);
    return `<div class="rp-card rp-detail" data-task="${esc(uid)}" data-entry="" data-kind="" data-pool="" data-sessions="0">
    <div class="rp-dtitle"><input type="checkbox" class="rp-check" data-act="check" ${isDone ? "checked" : ""}><span class="rp-dtext">${esc(plain(raw))}</span></div>
    <div class="rp-hint">${isDone ? "Done. Uncheck it to put it back on your lists." : "Not an open task."}</div>
    <div class="rp-dbtns">${b("context", "Context")}${b("open", "Open in sidebar ↗")}${b("delete", "Delete…", "rp-danger")}</div>
  </div>`;
  }
  const path = [];
  for (let n = org.nodeOf[uid]; n; n = n.parent) path.unshift(n.label);
  const dTags = [];
  const dText = plain(task.raw, dTags);
  const planned = (snap.planned[uid] || []).sort((a, b) => a - b);
  const btn = (a, label) => `<button class="rp-pill rp-tiny" data-act="${a}">${label}</button>`;
  return `<div class="rp-card rp-detail" data-task="${esc(uid)}" data-entry="" data-kind="" data-pool="" data-sessions="0">
    <div class="rp-dtitle"><input type="checkbox" class="rp-check" data-act="check"><span class="rp-dtext" title="Click to edit">${esc(dText)}</span>${tagChips(dTags)}<button class="rp-pill rp-tiny rp-dedit" data-act="edittitle" title="Edit the task's text">Edit</button></div>
    <dl class="rp-dl">
      <dt>Project</dt><dd>${esc(path.join(" › ") || (task.someday ? "Someday" : "Inbox"))} <button class="rp-link" data-act="move">Move…</button></dd>
      <dt>Written on</dt><dd>${esc(task.page)}</dd>
      ${ADDONS.detail.map((f) => f(task, snap)).join("")}
      <dt>Due</dt><dd>${task.due ? esc(shortDate(task.due)) : "—"} <button class="rp-link" data-act="due">${task.due ? "Change" : "Set"}</button></dd>
      <dt>Estimate</dt><dd>${task.estimate ? `~${esc(estText(task.estimate))}` : "—"} <button class="rp-link" data-act="estimate">${task.estimate ? "Change" : "Set"}</button></dd>
      <dt>Planned</dt><dd><button class="rp-planbtn" data-act="plancal" title="Plan for a day, week or month">${esc(planSummary(planState(uid, snap)))}</button></dd>
      ${snap.minutes[uid] ? `<dt>Tracked</dt><dd>${fmtMin(snap.minutes[uid])}</dd>` : ""}
    </dl>
    <div class="rp-dbtns">${btn("today", "Today")}${btn("tomorrow", "Tomorrow")}${btn("day", "Pick a day…")}${btn("week", "This week")}${btn("month", "This month")}
      ${task.someday ? btn("unsomeday", "Out of Someday") : btn("someday", "Someday")}${btn("context", "Context")}${btn("open", "Open in sidebar ↗")}
      <button class="rp-pill rp-tiny rp-danger" data-act="delete">Delete…</button></div>
  </div>`;
}
/* Where a task is planned from today on: its day, week and month (the most specific one is what it's "planned for"). */
function planState(uid, snap) {
  const t = today();
  // Day entries with tracked time are a record of work done, not a plan.
  const days = Object.values(snap.plans)
    .filter((p) => p.date >= t && p.sections.some((sec) => sec.entries.some((e) => e.taskUid === uid && !(e.sessions && e.sessions.length))))
    .map((p) => p.date)
    .sort((a, b) => a - b);
  const weeks = [];
  const months = [];
  const curWeek = weekStartOf(t);
  const curMonth = new Date(t.getFullYear(), t.getMonth(), 1);
  for (const y of new Set([t.getFullYear(), t.getFullYear() + 1]))
    for (const c of yearIndex(y).containers) {
      const start = keyStart(c.key);
      if (start < (c.key.startsWith("m:") ? curMonth : curWeek)) continue;
      const ent = pool(snap, c.key);
      const n0 = organize(snap).nodeOf[uid];
      const viaNode = (e) => e.project && (() => { for (let x = n0; x; x = x.parent) if (String(x.title).toLowerCase() === String(e.project).toLowerCase()) return true; return false; })();
      if (!ent.some((e) => e.taskUid === uid || viaNode(e))) continue;
      (c.key.startsWith("m:") ? months : weeks).push(start);
    }
  weeks.sort((a, b) => a - b);
  months.sort((a, b) => a - b);
  return { days, weeks, months };
}
/* The month and week plans a category, project or milestone is on (they don't go on days). */
function nodePlanState(n, snap) {
  const t = today();
  const weeks = [];
  const months = [];
  const curWeek = weekStartOf(t);
  const curMonth = new Date(t.getFullYear(), t.getMonth(), 1);
  for (const y of new Set([t.getFullYear(), t.getFullYear() + 1]))
    for (const c of yearIndex(y).containers) {
      const start = keyStart(c.key);
      if (start < (c.key.startsWith("m:") ? curMonth : curWeek)) continue;
      if (!pool(snap, c.key).some((e) => e.project && e.project.toLowerCase() === n.title.toLowerCase())) continue;
      (c.key.startsWith("m:") ? months : weeks).push(start);
    }
  return { days: [], weeks: weeks.sort((a, b) => a - b), months: months.sort((a, b) => a - b) };
}
function planSummary(p) {
  const parts = [...p.months.map((m) => MONTHS[m.getMonth()]), ...p.weeks.map((w) => `Week ${weekNum(w)}`), ...p.days.map((d) => shortDate(d))];
  return parts.length ? parts.join(" · ") : "Not planned · Plan…";
}
/* Tiny calendar: click a day, a week number, or the month name. One click plans it and closes. */
function planCalHtml(p, first, noDays = false) {
  const t = today();
  const dayKeys = new Set(p.days.map(ymd));
  const wkKeys = new Set(p.weeks.map(ymd));
  const dayWeeks = new Set(p.days.map((d) => ymd(weekStartOf(d))));
  const mKey = (d) => `${d.getFullYear()}-${d.getMonth()}`;
  const mon = new Set(p.months.map(mKey));
  const monSoft = new Set([...p.days, ...p.weeks].map(mKey));
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0);
  let rows = "";
  for (let ws = weekStartOf(first); ws <= last; ws = addDays(ws, 7)) {
    let cells = "";
    for (let i = 0; i < 7; i++) {
      const d = addDays(ws, i);
      const cls = [d.getMonth() !== first.getMonth() ? "rp-o" : "", sameDay(d, t) ? "rp-t" : "", dayKeys.has(ymd(d)) ? "rp-on" : "", d < t ? "rp-past" : ""].join(" ");
      cells += noDays
        ? `<button class="${cls} rp-noday" disabled>${d.getDate()}</button>`
        : `<button class="${cls}" data-v="day:${ymd(d)}" ${d < t ? "disabled" : ""} title="Plan for ${esc(shortDate(d))}">${d.getDate()}</button>`;
    }
    const wcls = wkKeys.has(ymd(ws)) ? "rp-on" : dayWeeks.has(ymd(ws)) ? "rp-soft" : "";
    const wpast = addDays(ws, 6) < t;
    rows += `<div class="rp-pcrow"><button class="rp-pcwk ${wcls}" data-v="week:${ymd(ws)}" ${wpast ? "disabled" : ""} title="Plan for week ${weekNum(ws)}">${weekNum(ws)}</button>${cells}</div>`;
  }
  const dow = [...Array(7)].map((_, i) => `<i>${WEEKDAYS[addDays(weekStartOf(first), i).getDay()][0]}</i>`).join("");
  const mcls = mon.has(mKey(first)) ? "rp-on" : monSoft.has(mKey(first)) ? "rp-soft" : "";
  return `<div class="rp-pchead"><button class="rp-pcnav" data-nav="-1" title="Previous month">‹</button>
      <button class="rp-pcmonth ${mcls}" data-v="month:${ymd(first)}" title="Plan for ${MONTHS[first.getMonth()]}">${MONTHS[first.getMonth()]} ${first.getFullYear()}</button>
      <button class="rp-pcnav" data-nav="1" title="Next month">›</button></div>
    <div class="rp-pcrow rp-pcdow"><i>Wk</i>${dow}</div>${rows}`;
}
function planPicker(uid, snap, node = null) {
  const task = uid && snap.taskMap[uid];
  const p = node ? nodePlanState(node, snap) : planState(uid, snap);
  const t = today();
  let first = new Date(t.getFullYear(), t.getMonth(), 1);
  const anchor = p.days[0] || p.weeks[0] || p.months[0];
  if (anchor && anchor > first) first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  return modal(
    `<div class="rp-modal-title">Plan “${esc(node ? node.label : task ? plain(task.raw) : "")}”</div>
     <div class="rp-pcal">${planCalHtml(p, first, !!node)}</div>
     <div class="rp-hint">${node ? `Click a week number or the month. A ${esc(node.type)} can be on a month and its weeks at once; click a highlighted one to take it off.` : "Click a day, a week number, or the month. More specific plans add to what's there."}</div>
     <div class="rp-row">${p.days.length || p.weeks.length || p.months.length ? `<button data-v="clear">Unplan</button>` : ""}<span style="flex:1"></span><button data-v="">Cancel</button></div>`,
    (bg, done) => {
      const cal = bg.querySelector(".rp-pcal");
      bg.addEventListener("click", (e) => {
        const nav = e.target.closest("[data-nav]");
        if (nav) {
          first = new Date(first.getFullYear(), first.getMonth() + Number(nav.dataset.nav), 1);
          cal.innerHTML = planCalHtml(p, first, !!node);
          return;
        }
        const b = e.target.closest("button[data-v]");
        if (b && !b.disabled) done(b.dataset.v);
      });
    }
  );
}
function addFooter(col, key) {
  if (ui.adding && ui.adding.col === col) {
    const ph = { task: "New task…", project: "New project…", milestone: "New milestone…", category: "New category…" }[ui.adding.kind];
    return `<div class="rp-mfoot"><input class="rp-madd" data-addkind="${ui.adding.kind}" data-addkey="${esc(key || "")}" placeholder="${ph} (Enter)"></div>`;
  }
  const keyOf = { task: "N", project: "P", milestone: "I", category: "C" };
  const b = (kind, icon, label) =>
    `<button class="rp-mbtn" data-addcol="${col}" data-addkind="${kind}" title="Add a ${kind} (${keyOf[kind]})">${icon === "+" ? `<span class="rp-plus">+</span>` : icon}${label}<kbd class="rp-key">${keyOf[kind]}</kbd></button>`;
  if (key === null) return `<div class="rp-mfoot">${b("category", "+", "Category")}</div>`;
  if (key.startsWith("n:")) {
    const parent = organize(snapshot()).tree?.nodes[key.slice(2)];
    const child = parent && parent.type !== "category" ? ["milestone", ICON.milestone, "Milestone"] : ["project", ICON.flag, "Project"];
    return `<div class="rp-mfoot">${b("task", "+", "Task")}${b(child[0], child[1], child[2])}</div>`;
  }
  if (key === "s:inbox" || key === "s:someday") return `<div class="rp-mfoot">${b("task", "+", "Task")}</div>`;
  return "";
}

/* ------------------------------------------------------------------- views */

function viewDay(snap) {
  const d = ui.date;
  const t = today();
  const top = ADDONS.dayTop.map((f) => f(snap)).join("");
  return `<div class="rp-cols"><div class="rp-left">${sidebar(snap, "day")}</div>
    <div class="rp-right rp-dayright rp-scroll" data-scroll="dayright">
      ${top || `<input class="rp-add rp-addday" data-day="${ymd(d)}" placeholder="Add a task to ${esc(sameDay(d, t) ? "today" : shortDate(d))}… (Enter)">`}
      ${loadLine(dayLoad(d, snap), "rp-daysum")}
      ${ADDONS.dayEvents.map((f) => f(d)).join("")}
      ${sectionZones(d, snap, false)}
      <button class="rp-addblock" data-tbadd="${ymd(d)}">+ Add time block</button>
      <div class="rp-foot"><button class="rp-link" data-act-global="openplan">Open this plan in Roam</button></div>
    </div>${ADDONS.dayRail.map((f) => f(snap)).join("")}</div>`;
}

/* Days shows the whole week, its weekdays, or three days from the one you're on. */
const daysShown = () => +setting("daysShown", "7") || 7;
/* Weekends take less room in Days and Schedule (a setting). */
const narrowWeekends = () => setting("weekendSize", "Narrower") !== "Same as weekdays";
const isWeekend = (d) => d.getDay() === 0 || d.getDay() === 6;
function daysList() {
  const n = daysShown();
  if (n === 3) return [0, 1, 2].map((i) => addDays(ui.date, i));
  const ws = weekStartOf(ui.date);
  const week = [...Array(7)].map((_, i) => addDays(ws, i));
  return n === 5 ? week.filter((d) => d.getDay() !== 0 && d.getDay() !== 6) : week;
}
function viewDays(snap) {
  const t = today();
  const cols = daysList()
    .map((d, i) => {
      const m = d.getMonth();
      return `<div class="rp-dcol ${narrowWeekends() && daysShown() === 7 && isWeekend(d) ? "rp-wkend" : ""} ${sameDay(d, t) ? "rp-istoday" : ""} ${(d.getFullYear() * 12 + m) % 2 ? "rp-alt" : ""}">
        <div class="rp-dhead" data-goto="${ymd(d)}" title="Open this day">
          <span class="rp-ddow">${WEEKDAYS[d.getDay()].slice(0, 3)}</span>${d.getDate() === 1 || i === 0 ? `<span class="rp-dmon">${MON3[m]}</span>` : ""}<span class="rp-dnum">${d.getDate()}</span></div>
        ${loadLine(dayLoad(d, snap), "rp-dsum", true)}
        ${showDue() && dueByDay(snap)[ymd(d)] ? `<div class="rp-ddue">${dueChips(dueByDay(snap)[ymd(d)], 3)}</div>` : ""}
        ${sectionZones(d, snap, true)}</div>`;
    })
    .join("");
  return `<div class="rp-cols"><div class="rp-left">${sidebar(snap, "days")}</div><div class="rp-right rp-days rp-n${daysShown()} rp-scroll" data-scroll="days">${cols}</div></div>`;
}

/* "~4h30 estimated · 6h of time blocks", flagged when the estimates don't fit. */
function loadLine(l, cls, short) {
  if (!l.est) return "";
  const over = l.blocks && l.est > l.blocks;
  const txt = short ? `~${fmtMin(l.est)}${l.blocks ? ` / ${fmtMin(l.blocks)}` : ""}` : `~${fmtDur(l.est)} estimated${l.blocks ? ` · ${fmtDur(l.blocks)} in time blocks` : ""}${over ? ` · ${fmtDur(l.est - l.blocks)} too much` : ""}`;
  return `<div class="${cls} ${over ? "rp-estover" : ""}" title="Estimated time of the open tasks planned for this day${l.blocks ? ", against the time in its timed blocks" : ""}">${txt}</div>`;
}

/* Weeks are grouped by month. A week belongs to the month that has most of its days (its middle day), so a month's
 * plan never lands in the middle of the month before. The plan sits in a column beside its weeks, or, with the column
 * hidden (and on phones), in a bar pinned at the top for the month you've scrolled to. */
const weekMonth = (ws) => {
  const m = addDays(ws, 3);
  return new Date(m.getFullYear(), m.getMonth(), 1);
};
const monthColOn = () => setting("weeksMonthCol", true) !== false;
function monthPlanBody(first, snap) {
  const title = monthTitle(first);
  const inWeeks = poolKeys(snap, weekTitlesOfMonth(first));
  const placed = planPool(snap, title).filter((e) => inWeeks.has(itemKey(e))).length;
  return `<div class="rp-tasks">${poolItems(title, snap, "plan", { hide: (e) => inWeeks.has(itemKey(e)) })}
    ${placed ? `<div class="rp-mhidden">${placed} more already placed in weeks. See the sidebar's This month tab.</div>` : ""}
    <input class="rp-add" data-pool="${esc(title)}" placeholder="+ Add a task for ${MONTHS[first.getMonth()]}"></div>`;
}
function monthBar(first, snap) {
  const title = monthTitle(first);
  const inWeeks = poolKeys(snap, weekTitlesOfMonth(first));
  const org = organize(snap);
  const items = planPool(snap, title).filter((e) => !inWeeks.has(itemKey(e)));
  const chips = items
    .map((e) => {
      const n = e.project && nodeByTitle(org, e.project);
      const label = e.taskUid ? plain(getString(e.taskUid) || "") : n ? n.label : e.project;
      return `<span class="rp-mchip" title="${esc(label)}">${e.taskUid ? "" : n ? nodeIco(n) : ICON.flag}${esc(label)}</span>`;
    })
    .join("");
  const open = ui.mbarOpen === ymd(first);
  return `<div class="rp-mbar rp-zone" data-kind="pool" data-title="${esc(title)}" data-mbar="${ymd(first)}">
    <div class="rp-mbarhead"><div class="rp-mbarname" data-planmonthset="${ymd(first)}" title="Show this month's plan in the sidebar"><b>${MONTHS[first.getMonth()]}</b><small>month plan</small></div>
      <div class="rp-mchips">${chips || `<span class="rp-mchipnone">Nothing yet: drop projects and tasks here</span>`}</div>
      <button class="rp-pill rp-tiny" data-mbaropen="${ymd(first)}">${open ? "Close" : "Open"}</button><button class="rp-mcoltog" data-act-global="togglemcol" title="Show the month plans beside the weeks" aria-label="Show the month plans beside the weeks">${ICON.panel}</button></div>
    ${open ? `<div class="rp-mbarbody">${monthPlanBody(first, snap)}</div>` : ""}</div>`;
}
function weeksBody(weeks, snap, row = (ws) => weekRow(ws, snap)) {
  const groups = [];
  for (const ws of weeks) {
    const m = weekMonth(ws);
    const g = groups[groups.length - 1];
    if (g && sameDay(g.first, m)) g.weeks.push(ws);
    else groups.push({ first: m, weeks: [ws] });
  }
  const t = today();
  const body = groups
    .map((g) => {
      const now = monthKey(g.first) === monthKey(t);
      return `<section class="rp-mgroup ${now ? "rp-mnow" : ""}" data-mstart="${ymd(g.first)}">
        <div class="rp-mplan rp-zone" data-kind="pool" data-title="${esc(monthTitle(g.first))}"><div class="rp-mpsticky">
          <div class="rp-mbig" data-planmonthset="${ymd(g.first)}" title="Show this month's plan in the sidebar">${MONTHS[g.first.getMonth()]}</div>
          <div class="rp-gsmall">${g.first.getFullYear()} · Month plan</div>${monthPlanBody(g.first, snap)}</div></div>
        <div class="rp-mweeks">${g.weeks.map(row).join("")}</div></section>`;
    })
    .join("");
  return `<div class="rp-mbars">${groups.map((g) => monthBar(g.first, snap)).join("")}</div>${body}`;
}
function weekRow(ws, snap) {
  const t = today();
  const days = [...Array(7)].map((_, i) => addDays(ws, i));
  const main = addDays(ws, 3).getMonth();
  const current = sameDay(ws, weekStartOf(t));
  let cells = "";
  let strip = "";
  let dueRow = "";
  let anyDue = false;
  days.forEach((d, i) => {
    const m = d.getMonth();
    const cls = ["rp-cell"];
    if ((d.getFullYear() * 12 + m) % 2) cls.push("rp-alt");
    if (addDays(d, -7).getMonth() !== m) cls.push("rp-mt");
    if (i > 0 && addDays(d, -1).getMonth() !== m) cls.push("rp-ml");
    if (sameDay(d, t)) cls.push("rp-today");
    const due = showDue() ? dueByDay(snap)[ymd(d)] : null;
    dueRow += `<div class="rp-wduecell">${due ? dueChips(due, 3) : ""}</div>`;
    if (due) anyDue = true;
    cells += `<div class="${cls.join(" ")}">${d.getDate() === 1 ? `<span class="rp-wmmon">${MONTHS[m]}</span>` : ""}<span class="rp-wmnum">${d.getDate()}</span></div>`;
    strip += `<i class="${m !== main ? "rp-o" : ""}${sameDay(d, t) ? " rp-t" : ""}${due ? " rp-hasdue" : ""}" ${due ? `title="Due:\n${dueTip(due)}"` : ""}>${d.getDate()}</i>`;
  });
  const onDays = days.reduce((n, d) => n + (snap.plans[ymd(d)]?.sections || []).reduce((k, s) => k + s.entries.length, 0), 0);
  const title = weekTitle(ws);
  return `<section class="rp-wrow ${current ? "rp-current" : ""}" data-wstart="${ymd(ws)}">
    <div class="rp-gut">
      <div class="rp-wk"><small>Wk</small><b>${weekNum(ws)}</b></div>
      <div class="rp-strip">${strip}</div>
      ${current ? `<div class="rp-nowtag">This week</div>` : ""}
      ${weekEst(title, snap) ? `<div class="rp-gsmall rp-west" title="Estimated time of the open tasks on this week's plan">~${fmtMin(weekEst(title, snap))} est.</div>` : ""}
      <button class="rp-pill rp-tiny" data-days="${ymd(ws)}" title="Schedule this week's tasks into days">Days →${onDays ? ` <span class="rp-count">${onDays}</span>` : ""}</button>
    </div>
    <div class="rp-box rp-zone" data-kind="pool" data-title="${esc(title)}">
      <div class="rp-grid">${cells}</div>
      ${anyDue ? `<div class="rp-wdue">${dueRow}</div>` : ""}
      <div class="rp-tasks">${poolItems(title, snap, "plan")}
        <input class="rp-add" data-pool="${esc(title)}" placeholder="+ Add a task"></div>
    </div></section>`;
}
function weekEst(title, snap) {
  let n = 0;
  const org = organize(snap);
  const all = pool(snap, title);
  const covered = coveredByProject(all, org);
  for (const e of all) {
    if (e.taskUid && covered(e.taskUid)) continue; // counted with its project
    if (e.hours) {
      n += e.hours;
      continue;
    }
    const ts = e.taskUid ? [snap.taskMap[e.taskUid]].filter(Boolean) : (nodeByTitle(org, e.project) ? nodeTasks(nodeByTitle(org, e.project)) : []);
    for (const t of ts) n += t.estimate || 0;
  }
  return n;
}
function viewWeeks(snap) {
  const d = ui.date;
  const first = new Date(d.getFullYear(), d.getMonth() - 1, 1);
  const last = new Date(d.getFullYear(), d.getMonth() + 4, 0);
  const weeks = [];
  for (let ws = weekStartOf(first); ws <= last; ws = addDays(ws, 7)) weeks.push(ws);
  return `<div class="rp-cols"><div class="rp-left">${sidebar(snap, "weeks")}</div>
    <div class="rp-right rp-weeks ${monthColOn() ? "rp-wmcol" : ""} rp-scroll" data-scroll="weeks">
      ${ADDONS.weeksTop.map((f) => f(snap)).join("")}
      ${weeksHead(d)}
      ${weeksBody(weeks, snap)}</div></div>`;
}
const weeksHead = (d, plans = "Plans for the week") =>
  `<div class="rp-dow"><div class="rp-dow-m">Month plan <button class="rp-mcoltog" data-act-global="togglemcol" title="Hide the month plans (the month in view stays pinned at the top)" aria-label="Hide the month plans">${ICON.panel}</button></div><div class="rp-dow-g"><div class="rp-strip rp-dowl">${[...Array(7)].map((_, i) => `<span>${WEEKDAYS[addDays(weekStartOf(d), i).getDay()][0]}</span>`).join("")}</div></div><div class="rp-dow-plans">${plans}</div></div>`;

function miniMonth(first, due) {
  const t = today();
  const ws = weekStartOf(first);
  let cells = [...Array(7)].map((_, i) => `<i class="rp-mmh">${WEEKDAYS[addDays(ws, i).getDay()][0]}</i>`).join("");
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0);
  for (let d = ws; !(d > last && d.getDay() === ws.getDay()); d = addDays(d, 1))
    {
      const dl = due && d.getMonth() === first.getMonth() ? due[ymd(d)] : null;
      cells += `<i class="${d.getMonth() !== first.getMonth() ? "rp-o" : ""} ${sameDay(d, t) ? "rp-t" : ""} ${dl ? "rp-hasdue" : ""}" ${dl ? `title="Due ${esc(shortDate(d))}:\n${dueTip(dl)}"` : ""}>${d.getDate()}</i>`;
    }
  return `<div class="rp-mini">${cells}</div>`;
}
/* Twelve months, starting with last month. */
function viewMonths(snap) {
  const t = today();
  const start = new Date(ui.date.getFullYear(), ui.date.getMonth() - 1, 1);
  const cards = [...Array(12)]
    .map((_, i) => {
      const first = new Date(start.getFullYear(), start.getMonth() + i, 1);
      const m = first.getMonth();
      const y = first.getFullYear();
      const title = monthTitle(first);
      const past = new Date(y, m + 1, 0) < t;
      const now = monthKey(first) === monthKey(t);
      const n = planPool(snap, title).length;
      const due = showDue() ? dueByDay(snap) : null;
      const monthDue = due
        ? Object.entries(due)
            .filter(([k]) => k.slice(0, 7) === ymd(first).slice(0, 7))
            .sort(([a], [b]) => (a < b ? -1 : 1))
            .flatMap(([k, list]) => list.filter((x) => x.kind !== "task").map((x) => ({ ...x, d: parseYmd(k) })))
        : [];
      const dueLine = monthDue.length
        ? `<div class="rp-mcdue">${monthDue.slice(0, 4).map((x) => `<span class="rp-duemk rp-duemk-${x.kind}" title="${esc(x.label)}">${x.kind === "project" ? "⚑" : "◆"} ${x.d.getDate()} · ${esc(x.label)}</span>`).join("")}${monthDue.length > 4 ? `<span class="rp-duemk rp-duemore" title="${dueTip(monthDue.slice(4))}">+${monthDue.length - 4}</span>` : ""}</div>`
        : "";
      return `<section class="rp-mcard rp-zone ${past ? "rp-past" : ""} ${now ? "rp-mnow" : ""} ${(y * 12 + m) % 2 ? "rp-alt" : ""}" data-kind="pool" data-title="${esc(title)}">
        <div class="rp-mchead"><div><div class="rp-mcname">${MONTHS[m]}</div><div class="rp-gsmall">${now ? "This month" : `${y}${n ? ` · ${n} item${n === 1 ? "" : "s"}` : ""}`}</div></div>${miniMonth(first, due)}</div>${dueLine}
        <div class="rp-mcbody">${poolItems(title, snap, "plan", { taskActions: ["open"] })}
          <input class="rp-add" data-pool="${esc(title)}" placeholder="+ Add a task for ${MONTHS[m]}"></div>
      </section>`;
    })
    .join("");
  return `<div class="rp-cols"><div class="rp-left">${sidebar(snap, "months")}</div><div class="rp-right rp-months rp-scroll" data-scroll="months">${cards}</div></div>`;
}

/* ---------------------------------------------------------- schedule view */

const PPM = 1; // pixels per minute in the schedule grid
function viewSchedule(snap) {
  const ws = weekStartOf(ui.date);
  const t = today();
  const startMin = dayStartHour() * 60;
  const endMin = dayEndHour() * 60;
  const height = (endMin - startMin) * PPM;
  const tpls = getTemplates();
  const def = setting("defaultTemplate", "");
  const sel = ui.sched.tpl && tpls.some((x) => x.name === ui.sched.tpl) ? ui.sched.tpl : def || (tpls[0] && tpls[0].name) || "";
  const tbar = `<div class="rp-schbar">
      <span class="rp-colhead rp-inline">Templates</span>
      <select class="rp-select" data-tplselect>${tpls.length ? tpls.map((x) => `<option ${x.name === sel ? "selected" : ""}>${esc(x.name)}</option>`).join("") : `<option value="">No templates yet</option>`}</select>
      <button class="rp-pill rp-tiny" data-tpl="replace" ${tpls.length ? "" : "disabled"} title="Replace this week's empty blocks with the template">Apply to week</button>
      <button class="rp-pill rp-tiny" data-tpl="merge" ${tpls.length ? "" : "disabled"} title="Add the template's blocks, keep what's there">Add to week</button>
      <button class="rp-pill rp-tiny" data-tpl="default" ${tpls.length ? "" : "disabled"}>${sel && sel === def ? "★ Default" : "Make default"}</button>
      <span class="rp-vsep"></span>
      <button class="rp-pill rp-tiny" data-tpl="save">Save week as template…</button>
      <button class="rp-pill rp-tiny" data-tpl="clear" title="Remove this week's blocks that hold no tasks">Clear week</button>
      ${ADDONS.schedBar.map((f) => f(ws)).join("")}
      <span class="rp-hint">Drag in the grid to add a block. Drag a block to move it, its bottom edge to resize, click to edit.</span>
    </div>`;
  let heads = "";
  let untimed = "";
  let cols = "";
  // On phones Schedule shows one day: the one picked below (today, if it's in this week).
  const inWeek = (k) => k && parseYmd(k) >= ws && parseYmd(k) < addDays(ws, 7);
  const selDay = inWeek(ui.schedDay) ? ui.schedDay : inWeek(ymd(t)) ? ymd(t) : ymd(ws);
  let pick = "";
  const scols = `--scols:56px ${[...Array(7)].map((_, i) => (narrowWeekends() && isWeekend(addDays(ws, i)) ? ".55fr" : "1fr")).join(" ")}`;
  for (let i = 0; i < 7; i++) {
    const d = addDays(ws, i);
    const plan = snap.plans[ymd(d)];
    const sd = ymd(d) === selDay ? "rp-sday" : "";
    pick += `<button class="${sd ? "rp-on" : ""} ${sameDay(d, t) ? "rp-t" : ""}" data-sday="${ymd(d)}"><small>${WEEKDAYS[d.getDay()].slice(0, 3)}</small><b>${d.getDate()}</b></button>`;
    heads += `<div class="rp-shead ${sameDay(d, t) ? "rp-istoday" : ""} ${sd}" data-goto="${ymd(d)}"><span class="rp-ddow">${WEEKDAYS[d.getDay()].slice(0, 3)}</span><span class="rp-dnum">${d.getDate()}</span></div>`;
    const secs = plan ? plan.sections : [];
    const ghosts = plan ? [] : sectionsFor(d).map((l) => parseBlock(l));
    const dueHere = showDue() ? dueByDay(snap)[ymd(d)] : null;
    // Add-ons can draw on a day: things at a time in its column, things with no time in the No time row.
    const extra = ADDONS.schedDay.map((f) => f(d, { startMin, endMin, ppm: PPM }) || {});
    untimed += `<div class="rp-ucell ${sd}">${extra.map((x) => x.untimed || "").join("")}${dueHere ? dueChips(dueHere, 3) : ""}${secs.filter((s) => s.start == null).map((s) => `<span class="rp-uchip ${colorCls(s.name)}" data-tbedit="${esc(s.uid)}" data-date="${ymd(d)}">${esc(s.name)}${s.entries.length ? ` <b>${s.entries.length}</b>` : ""}</span>`).join("")}
      ${ghosts.filter((g) => g.start == null).map((g) => `<span class="rp-uchip rp-ghosttb">${esc(g.name)}</span>`).join("")}</div>`;
    const block = (s, ghost) => {
      const top = Math.max(0, (s.start - startMin) * PPM);
      const h = Math.max(15, (Math.min(s.end, endMin) - Math.max(s.start, startMin)) * PPM);
      const n = ghost ? 0 : s.entries.length;
      return `<div class="rp-tb ${ghost ? "rp-ghosttb" : ""} ${h < 40 ? "rp-short" : ""} ${colorCls(s.name)}" ${ghost ? "" : `data-tb="${esc(s.uid)}" data-date="${ymd(d)}" data-start="${s.start}" data-end="${s.end}"`} style="top:${top}px;height:${h}px">
        <div class="rp-tbtime">${tmRange(s.start, s.end)}</div><div class="rp-tbname">${esc(s.name)}</div>${n ? `<div class="rp-tbn">${n} task${n > 1 ? "s" : ""}</div>` : ""}
        ${ghost ? "" : `<div class="rp-tbresize"></div>`}</div>`;
    };
    const now = new Date();
    const nowLine = sameDay(d, t) ? `<div class="rp-nowline" style="top:${(now.getHours() * 60 + now.getMinutes() - startMin) * PPM}px"></div>` : "";
    cols += `<div class="rp-scol ${sameDay(d, t) ? "rp-istoday" : ""} ${sd}" data-scol="${ymd(d)}">${secs.filter((s) => s.start != null).map((s) => block(s, false)).join("")}${ghosts.filter((g) => g.start != null).map((g) => block(g, true)).join("")}${extra.map((x) => x.col || "").join("")}${nowLine}</div>`;
  }
  let hours = "";
  for (let h = dayStartHour(); h < dayEndHour(); h++) hours += `<div class="rp-hour" style="height:${60 * PPM}px"><span>${hourLabel(h)}</span></div>`;
  const starter = starterWeekCard(tpls, def);
  const ghostNote = !def && !starter ? `<div class="rp-schnote">Days with no blocks show your default sections (${esc(setting("defaultSections", "Anytime"))}) in the other views. Make a template the default to use it instead.</div>` : "";
  return `<div class="rp-single rp-sched">${tbar}${starter}${ghostNote}${weekBudget(ws, snap)}<div class="rp-sdaypick">${pick}</div>
    <div class="rp-sgrid-head" style="${scols}"><div class="rp-sgut"></div>${heads}</div>
    <div class="rp-sgrid-head rp-untimed" style="${scols}"><div class="rp-sgut"><span>No time</span></div>${untimed}</div>
    <div class="rp-scroll rp-sbody" data-scroll="sched"><div class="rp-sgrid" style="height:${height}px;${scols}"><div class="rp-sgut rp-hours">${hours}</div>${cols}</div></div>
  </div>`;
}

/* The week's time in each kind of block (as drawn: real blocks, and the default template on days without a plan),
 * with weekly goals and limits set by clicking a total. */
function weekBlockTotals(ws, snap) {
  const totals = {};
  for (let i = 0; i < 7; i++) {
    const d = addDays(ws, i);
    const plan = snap.plans[ymd(d)];
    const secs = plan ? plan.sections : sectionsFor(d).map((l) => parseBlock(l));
    for (const s of secs) {
      if (s.start == null) continue;
      const k = colorKey(s.name);
      (totals[k] = totals[k] || { name: s.name, mins: 0 }).mins += s.end - s.start;
    }
  }
  return totals;
}
function goalStatus(mins, g, kind, full) {
  if (kind === "goal") return mins >= g.mins ? { text: full ? "goal met ✓" : "met ✓", ok: true } : { text: `${fmtDur(g.mins - mins)} short of ${fmtDur(g.mins)}`, ok: false };
  return mins <= g.mins ? { text: `under the ${fmtDur(g.mins)} limit`, ok: true } : { text: `${fmtDur(mins - g.mins)} over the ${fmtDur(g.mins)} limit`, ok: false, over: true };
}
function weekBudget(ws, snap) {
  const totals = weekBlockTotals(ws, snap);
  const goals = getBlockGoals();
  for (const [k, g] of Object.entries(goals)) if (!totals[k]) totals[k] = { name: g.name, mins: 0 };
  const list = Object.entries(totals).sort((a, b) => !!(goals[b[0]]) - !!(goals[a[0]]) || b[1].mins - a[1].mins);
  if (!list.length) return "";
  const all = list.reduce((n, [, t]) => n + t.mins, 0);
  const hidden = setting("budgetHidden", false) === true;
  const chips = list
    .map(([k, t]) => {
      const g = goals[k] || {};
      const rows = [];
      let bar = "";
      for (const kind of ["goal", "limit"]) {
        if (!g[kind]) continue;
        const st = goalStatus(t.mins, g[kind], kind, true);
        rows.push(`<span class="${st.ok ? "" : "rp-bwarn"}">${esc(st.text)}</span>`);
        if (!bar) bar = `<span class="rp-bbar"><i style="width:${Math.min(100, Math.round((t.mins / g[kind].mins) * 100))}%"></i></span>`;
      }
      return `<button class="rp-bchip ${colorCls(t.name)} ${rows.length ? "rp-bhasgoal" : ""}" data-bgoal="${esc(t.name)}" title="${rows.length ? "Change the goal or limit" : "Set a weekly goal or limit"} for ${esc(t.name)}">
        <span class="rp-bname">${esc(t.name)}</span><b>${fmtDur(t.mins)}</b>${bar}${rows.length ? `<span class="rp-bstat">${rows.join(" · ")}</span>` : `<span class="rp-bplus">+ goal</span>`}</button>`;
    })
    .join("");
  return `<div class="rp-budget ${hidden ? "rp-bhidden" : ""}">
    <div class="rp-budhead"><span class="rp-colhead rp-inline">This week's blocks</span><span class="rp-hint">${fmtDur(all)} blocked · click a total to set a weekly goal or limit</span>
      <button class="rp-pill rp-tiny" data-act-global="togglebudget">${hidden ? "Show" : "Hide"}</button></div>
    ${hidden ? "" : `<div class="rp-bchips">${chips}</div>`}</div>`;
}

/* Edit a time block: name, start, end, or delete. Resolves to {name,start,end} | "delete" | undefined. */
function editBlockModal(sec) {
  const tval = (m) => (m == null ? "" : `${pad(Math.floor(m / 60))}:${pad(m % 60)}`);
  const n = sec.entries ? sec.entries.length : 0;
  return modal(
    `<div class="rp-modal-title">${sec.isNew ? "New time block" : "Time block"}</div>
     <div class="rp-row"><input class="rp-date rp-wide" data-f="name" value="${esc(sec.name)}" placeholder="Name"></div>
     <div class="rp-row"><input type="time" class="rp-date" data-f="start" value="${tval(sec.start)}" step="900"> to <input type="time" class="rp-date" data-f="end" value="${tval(sec.end)}" step="900"></div>
     <div class="rp-hint" style="margin-top:6px">Leave the times empty for a block without a set time.</div>
     <div class="rp-row rp-swatches"><span class="rp-hint">Color</span>
       <button class="rp-swatch ${colorFor(sec.name) ? "" : "rp-on"}" data-color="" title="No color">∅</button>
       ${BLOCK_COLORS.map((c) => `<button class="rp-swatch rp-c-${c} ${colorFor(sec.name) === c ? "rp-on" : ""}" data-color="${c}" title="${c}"></button>`).join("")}</div>
     <div class="rp-hint">The color goes with the name, so every block called this gets it.</div>
     <div class="rp-row">${sec.isNew ? "" : `<button data-v="delete" class="rp-danger">Delete${n ? ` (and unplan ${n} task${n > 1 ? "s" : ""})` : ""}</button>`}<span style="flex:1"></span><button data-v="cancel">Cancel</button><button class="rp-primary" data-v="save">Save</button></div>`,
    (bg, done) => {
      const get = (f) => bg.querySelector(`[data-f="${f}"]`).value;
      const toMin = (v) => (v ? +v.split(":")[0] * 60 + +v.split(":")[1] : null);
      setTimeout(() => bg.querySelector('[data-f="name"]').focus(), 0);
      let color = colorFor(sec.name) || "";
      bg.querySelectorAll(".rp-swatch").forEach((s) =>
        s.addEventListener("click", () => {
          color = s.dataset.color;
          bg.querySelectorAll(".rp-swatch").forEach((x) => x.classList.toggle("rp-on", x === s));
        })
      );
      const save = () => {
        let start = toMin(get("start"));
        let end = toMin(get("end"));
        if (start != null && (end == null || end <= start)) end = start + 30;
        if (start == null) end = null;
        done({ name: get("name").trim() || "Block", start, end, color });
      };
      bg.querySelectorAll("input").forEach((i) => i.addEventListener("keydown", (e) => e.key === "Enter" && save()));
      bg.querySelector('[data-v="save"]').addEventListener("click", save);
      bg.querySelector('[data-v="cancel"]').addEventListener("click", () => done(undefined));
      bg.querySelector('[data-v="delete"]')?.addEventListener("click", () => done("delete"));
    }
  );
}

/* ----------------------------------------------------------- master views */

function viewMiller(snap) {
  const org = organize(snap);
  if (!org.tree) return viewSetup(snap);
  const keys = [null, ...ui.mpath];
  const cols = [];
  for (let c = 0; c < keys.length; c++) {
    const key = keys[c];
    if (key && key.startsWith("t:")) {
      cols.push(`<div class="rp-mcol rp-mdetail">${taskDetail(key.slice(2), snap, org)}</div>`);
      break;
    }
    const items = columnItems(org, key);
    const sel = ui.mpath[c];
    const head = key === null ? "Master list" : key.startsWith("s:") ? SMART[key.slice(2)].label : org.tree.nodes[key.slice(2)]?.label || "";
    const body =
      items
        .map((it) =>
          it.type === "task"
            ? card(it.task.uid, snap, { compact: false, actions: ["today", "week"], dim: dayScheduled(snap, it.task.uid), cls: `rp-mtask ${sel === it.key ? "rp-sel" : ""}`, attrs: `data-mkey="${esc(it.key)}" data-col="${c}"` })
            : nodeRow(it, org, sel === it.key, c)
        )
        .join("") || `<div class="rp-empty">${key === null ? "Nothing here yet." : "No tasks yet. Add one below, or write a TODO anywhere that mentions it."}</div>`;
    cols.push(`<div class="rp-mcol ${ui.mcol === c ? "rp-active" : ""}"><div class="rp-colhead">${esc(head)}</div>
      <div class="rp-scroll" data-scroll="m${c}">${body}${addFooter(c, key)}</div></div>`);
  }
  const back = ui.mpath.length ? `<button class="rp-pill rp-tiny rp-mback" data-mback>‹ Back</button>` : "";
  return `<div class="rp-single">${masterTools()}${unfiledBanner(org)}${back}<div class="rp-miller">${cols.join("")}</div></div>`;
}
function masterTools() {
  const mode = `<div class="rp-seg rp-seg-sm"><button class="rp-pill ${ui.masterMode !== "due" ? "rp-on" : ""}" data-mmode="columns">Columns</button><button class="rp-pill ${ui.masterMode === "due" ? "rp-on" : ""}" data-mmode="due">By due date</button></div>`;
  const extra =
    ui.masterMode === "due"
      ? `<input class="rp-filter" placeholder="Filter tasks or pages…" value="${esc(ui.filter)}">
         <label class="rp-toggle"><input type="checkbox" data-toggle="unplannedOnly" ${ui.unplannedOnly ? "checked" : ""}> Unplanned</label>
         <label class="rp-toggle"><input type="checkbox" data-toggle="showSomeday" ${ui.showSomeday ? "checked" : ""}> Someday</label>`
      : `<span class="rp-hint">↑ ↓ to move, → to open, ← to go back. Drag a task onto a project to move it.</span>`;
  return `<div class="rp-tools">${mode}${extra}<span style="flex:1"></span><button class="rp-pill rp-tiny rp-primary" data-proc="open:triage">Process Triage &amp; Inbox →</button></div>`;
}
const bulkBtn = (key) => (key === "stale" ? `<button class="rp-act rp-bulk" data-bulk="stale" title="Move all of these to Someday">All → Someday</button>` : "");
function viewBoard(snap) {
  const actions = ["today", "tomorrow", "day", "week", "month", "due", "someday", "open"];
  const cols = dueGroups(snap)
    .filter(([key, items]) => items.length || ["overdue", "soon", "later", "nodue"].includes(key))
    .map(
      ([key, items]) => `<div class="rp-bcol rp-bcol-${key}">
        <div class="rp-bhead"><span>${esc(GROUP_LABELS[key])}</span><span class="rp-count">${items.length}</span>${bulkBtn(key)}</div>
        <div class="rp-bbody rp-scroll" data-scroll="b-${key}">${items.map((x) => card(x.uid, snap, { actions, showPage: true, dim: dayScheduled(snap, x.uid) })).join("") || `<div class="rp-empty">Nothing here.</div>`}</div>
      </div>`
    )
    .join("");
  return `<div class="rp-single">${masterTools()}<div class="rp-board">${cols}</div></div>`;
}

/* ------------------------------------------------------------- stats view */

/* Color values for charts (CSS classes can't color the slices of a conic gradient). [light, dark] */
const HEX = {
  blue: ["#2D4CC2", "#93A6FF"], teal: ["#1F8A73", "#5FD0B5"], green: ["#4E8A2B", "#9CCB6F"], amber: ["#B57610", "#EBB55A"],
  coral: ["#C4532E", "#F08C74"], rose: ["#B6436E", "#EC8DB2"], violet: ["#6B57C9", "#A99BF2"], slate: ["#5F687A", "#A6AEBB"],
};
const isDark = () => !!(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
const hexOf = (c) => (HEX[c] || HEX.blue)[isDark() ? 1 : 0];
function mixHex(a, b, t) {
  const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, "0")).join("")}`;
}
const NONE_HEX = () => (isDark() ? "#4A515E" : "#B7BEC9");
/* Each category gets its own color (or the next one in the palette); its projects get their own or lighter shades. */
function statsColors(tree) {
  const map = { none: NONE_HEX() };
  if (!tree) return map;
  const bg = isDark() ? "#161A21" : "#FDFDFB";
  tree.roots.forEach((r, i) => {
    const base = hexOf(r.color || BLOCK_COLORS[i % BLOCK_COLORS.length]);
    map[r.uid] = base;
    const shade = (n, k) => {
      n.children.forEach((c, j) => {
        map[c.uid] = c.color ? hexOf(c.color) : mixHex(map[n.uid], bg, Math.min(0.7, 0.15 + (k ? 0.1 : 0) + j * 0.2));
        shade(c, k + 1);
      });
    };
    shade(r, 0);
  });
  return map;
}
function donutCss(parts) {
  const total = parts.reduce((n, p) => n + p.mins, 0);
  if (!total) return "var(--rule)";
  let acc = 0;
  return `conic-gradient(${parts.map((p) => `${p.color} ${(acc / total) * 100}% ${((acc += p.mins) / total) * 100}%`).join(", ")})`;
}
function statsTitle(r) {
  if (r.kind === "day") return `${WEEKDAYS[r.from.getDay()]} <span>${MON3[r.from.getMonth()]} ${r.from.getDate()}</span>`;
  if (r.kind === "week") return `Week ${weekNum(r.from)} <span>${weekRange(r.from)}</span>`;
  if (r.kind === "month") return `${MONTHS[r.from.getMonth()]} <span>${r.from.getFullYear()}</span>`;
  if (r.kind === "quarter") return `Q${Math.floor(r.from.getMonth() / 3) + 1} <span>${r.from.getFullYear()}</span>`;
  return `Stats <span>${MON3[r.from.getMonth()]} ${r.from.getDate()} – ${MON3[r.to.getMonth()]} ${r.to.getDate()}</span>`;
}
const statCard = (title, sub, inner, cls = "") =>
  `<section class="rp-stcard ${cls}"><div class="rp-sthead"><h2>${title}</h2>${sub ? `<span>${sub}</span>` : ""}</div>${inner}</section>`;
const kpi = (label, big, small) => `<div class="rp-kpi"><div class="rp-kpil">${label}</div><div class="rp-kpib">${big}</div><div class="rp-kpisub">${small}</div></div>`;

function goalsNote(goals) {
  const bad = goals.filter((g) => !g.ok).map((g) => g.name);
  if (!bad.length) return "All on pace";
  return `${esc(bad.slice(0, 2).join(" and "))}${bad.length > 2 ? ` and ${bad.length - 2} more` : ""} ${bad.length === 1 ? "needs" : "need"} attention`;
}
function viewStats(snap) {
  const r = statsRange();
  const org = organize(snap);
  const tree = org.tree;
  const d = statsData(r, snap);
  const prev = statsData(r.prev, snap);
  const col = statsColors(tree);
  const t = today();
  const kinds = [["day", "Day"], ["week", "Week"], ["month", "Month"], ["quarter", "Quarter"], ["custom", "Custom"]];
  const atNow = r.live && r.kind !== "custom";
  const nowLabel = { day: "Today", week: "This week", month: "This month", quarter: "This quarter" }[r.kind];
  const nav =
    r.kind === "custom"
      ? `<label class="rp-stdate">From <input type="date" data-stfrom value="${ymd(r.from)}"></label><label class="rp-stdate">to <input type="date" data-stto value="${ymd(r.to)}"></label>`
      : `<button class="rp-pill rp-icon" data-stnav="-1" title="Back">‹</button><button class="rp-pill rp-icon" data-stnav="1" title="Forward">›</button><button class="rp-pill ${atNow ? "rp-primary" : ""}" data-stnav="0">${nowLabel}</button>`;
  const soFar = r.live ? (r.kind === "day" ? `so far, until ${tm(r.cutoff.min)}` : `so far, through ${WEEKDAYS[t.getDay()]} ${tm(r.cutoff.min)}`) : `${r.days} day${r.days === 1 ? "" : "s"}`;
  const bar = `<div class="rp-stbar"><div class="rp-seg rp-seg-sm">${kinds.map(([k, l]) => `<button class="rp-pill ${r.kind === k ? "rp-on" : ""}" data-stkind="${k}">${l}</button>`).join("")}</div>${nav}<span class="rp-hint">${soFar}</span></div>`;

  if (!d.total)
    return `<div class="rp-single rp-stats">${bar}<div class="rp-scroll" data-scroll="stats"><div class="rp-stempty">
      <div class="rp-modal-title">No time tracked ${r.live ? "yet" : "in this period"}</div>
      <p>Stats adds up the timers in your day plans. Press ▶ on a task in Today (or use the Time Tracker extension) and the time shows up here, by category, project, time block and tag.</p></div></div></div>`;

  // KPIs
  const delta = d.total - prev.total;
  const deltaTxt = prev.total || d.total ? `<b>${delta >= 0 ? "▲" : "▼"} ${fmtDur(Math.abs(delta))}</b> vs ${r.live ? `the same point ${r.prevName}` : r.prevName}` : "";
  const plannedAll = Object.values(d.planned).reduce((n, x) => n + x.mins, 0);
  const inBlocks = Object.values(d.blockTracked).reduce((n, x) => n + x.mins, 0);
  const offAll = Object.values(d.offplan).reduce((n, x) => n + x, 0);
  const estSum = d.estTasks.reduce((n, x) => n + x.est, 0);
  const actSum = d.estTasks.reduce((n, x) => n + x.actual, 0);
  const estPct = d.estTasks.length ? Math.round(d.estTasks.reduce((n, x) => n + (x.actual / x.est) * 100, 0) / d.estTasks.length) : null; // the average of each task's own percentage
  const goals = statsGoals(r, d, tree);
  const onPace = goals.filter((g) => g.ok).length;
  const kpis = `<div class="rp-kpis">
    ${kpi("Tracked", fmtDur(d.total), deltaTxt)}
    ${kpi("Planned timeblocks usage", plannedAll ? `${Math.round((inBlocks / plannedAll) * 100)}%` : "—", plannedAll ? `${fmtDur(inBlocks)} used of ${fmtDur(plannedAll)} scheduled${r.live ? " so far" : ""}` : "No timed blocks in this period")}
    ${kpi("Estimates", estPct == null ? "—" : `${estPct}%`, estPct == null ? "No finished tasks with an estimate" : "of the estimated time, on average (100% = right on)")}
    ${kpi("Goals", goals.length ? `${onPace} <small>of ${goals.length} on pace</small>` : "—", goals.length ? goalsNote(goals) : "Set goals in the Master list ⋯ menu or on Schedule")}
  </div>`;

  // Where your time went: categories, stacked by project; click to open.
  const roots = tree ? tree.roots.map((n) => ({ n, mins: rollup(n, d.byNode) })).filter((x) => x.mins > 0) : [];
  roots.sort((a, b) => b.mins - a.mins);
  if (d.none) roots.push({ n: null, mins: d.none });
  const max = Math.max(...roots.map((x) => x.mins), 1);
  const prevRoot = (n) => (n ? rollup(n, prev.byNode) : prev.none);
  ui.statsOpen = ui.statsOpen || {};
  const catRows = roots
    .map(({ n, mins }) => {
      const key = n ? n.uid : "none";
      const open = !!ui.statsOpen[key];
      const kids = n ? n.children.map((c) => ({ c, mins: rollup(c, d.byNode) })).filter((x) => x.mins > 0).sort((a, b) => b.mins - a.mins) : [];
      const own = n ? d.byNode[n.uid] || 0 : mins;
      const segs = [...kids.map(({ c, mins: m }) => ({ name: c.label, mins: m, color: col[c.uid] })), ...(own ? [{ name: n ? `${n.label} (no project)` : "No project", mins: own, color: col[key] }] : [])];
      const dp = mins - prevRoot(n);
      const icon = n ? nodeIco({ ...n, color: n.color || BLOCK_COLORS[tree.roots.indexOf(n) % BLOCK_COLORS.length] }) : ICON.inbox;
      const sub = open
        ? `<div class="rp-stsub">${kids
            .map(({ c, mins: m }) => {
              const ms = c.children.map((g) => ({ g, m: rollup(g, d.byNode) })).filter((x) => x.m > 0);
              return `<div class="rp-stprow"><span class="rp-stpname"><i style="background:${col[c.uid]}"></i>${esc(c.label)}</span><span class="rp-sttrack"><i style="width:${(m / max) * 100}%;background:${col[c.uid]}"></i></span><b>${fmtDur(m)}</b>
                ${ms.length ? `<span class="rp-stnote">incl. ${ms.map((x) => `${esc(x.g.label)} ${fmtDur(x.m)}`).join(", ")}</span>` : ""}</div>`;
            })
            .join("")}${own && n ? `<div class="rp-stprow"><span class="rp-stpname"><i style="background:${col[key]}"></i>Directly in ${esc(n.label)}</span><span class="rp-sttrack"><i style="width:${(own / max) * 100}%;background:${col[key]}"></i></span><b>${fmtDur(own)}</b></div>` : ""}
            ${!n ? `<div class="rp-stnote">Tasks that aren't filed under a project. Still counted in the total.</div>` : ""}</div>`
        : "";
      return `<div class="rp-stcat"><button class="rp-strow" data-stopen="${esc(key)}" aria-expanded="${open}">
          <span class="rp-stcname"><span class="rp-stcaret">${open ? "▾" : "▸"}</span>${icon}<span>${esc(n ? n.label : "No project")}</span></span>
          <span class="rp-stbarw"><span class="rp-stbar2" style="width:${(mins / max) * 100}%">${segs.map((sg) => `<i title="${esc(`${sg.name}: ${fmtDur(sg.mins)}`)}" style="flex:${sg.mins};background:${sg.color}"></i>`).join("")}</span></span>
          <span class="rp-stnum"><b>${fmtDur(mins)}</b> <small>${Math.round((mins / d.total) * 100)}%</small><br><small>${dp === 0 ? `same as ${r.prevName}` : `${dp > 0 ? "▲" : "▼"} ${fmtDur(Math.abs(dp))}`}</small></span></button>${sub}</div>`;
    })
    .join("");
  const where = statCard("Where your time went", "Category › project › milestone · click a row to open it", `<div class="rp-stcats">${catRows}</div>`);

  // The split: one donut for the period, small ones per day / week / month.
  const parts = roots.map(({ n, mins }) => ({ key: n ? n.uid : "none", name: n ? n.label : "No project", mins, color: col[n ? n.uid : "none"] }));
  const legend = parts.map((p) => `<span class="rp-stleg"><i style="background:${p.color}"></i>${esc(p.name)} <b>${Math.round((p.mins / d.total) * 100)}%</b></span>`).join("");
  const small = statsSmall(r, d, snap, col, parts);
  const split = statCard(
    "The split",
    "",
    `<div class="rp-stsplit"><div class="rp-donut rp-donutbig" style="background:${donutCss(parts)}" role="img" aria-label="Share of tracked time by category"><div><b>${fmtDur(d.total)}</b><small>${r.live ? "so far" : "tracked"}</small></div></div>
     <div class="rp-stlegend">${legend}</div></div>${small}`
  );

  // Estimates vs actual by kind of task (own tags of finished tasks).
  const hid = new Set(hiddenTags());
  const byTag = {};
  for (const x of d.estTasks)
    for (const tg of new Set(x.tags.map((y) => y.toLowerCase())))
      if (!hid.has(tg)) {
        const b = (byTag[tg] = byTag[tg] || { name: x.tags.find((y) => y.toLowerCase() === tg), n: 0, est: 0, act: 0, pcs: [] });
        b.pcs.push((x.actual / x.est) * 100); // share of the estimate it took: 100% = right on
        b.n++;
        b.est += x.est;
        b.act += x.actual;
      }
  const tagRows = Object.values(byTag)
    .sort((a, b) => b.n - a.n)
    .map((b) => {
      const pc = Math.round(b.pcs.reduce((a, c) => a + c, 0) / b.pcs.length); // the average of each task's own percentage
      const dev = pc - 100; // the bar is centred on 100%
      const w = (Math.min(Math.abs(dev), 100) / 100) * 50; // each half spans 100 points: 0% at the left end, 200%+ at the right
      return `<div class="rp-estrow"><span class="rp-sttag">${tagChip(b.name)}</span><span class="rp-stn">${b.n}</span>
        <span class="rp-div"><i class="rp-div0"></i><i class="${dev >= 0 ? "rp-divover" : "rp-divunder"}" style="left:${dev >= 0 ? 50 : 50 - w}%;width:${w}%"></i></span>
        <b class="${pc > 125 ? "rp-warntxt" : ""}">${pc}%</b><span class="rp-stnote">${fmtDur(b.est)} estimated → ${fmtDur(b.act)} tracked</span></div>`;
    })
    .join("");
  const est = statCard(
    "Estimates vs actual, by kind of task",
    "Finished tasks (last tracked in this period) with a ~estimate, by their own tags",
    d.estTasks.length
      ? `${tagRows ? `<div class="rp-estrow rp-esthead"><span>Tag</span><span class="rp-stn">Tasks</span><span class="rp-divlab"><span>under</span><span>on target</span><span>over</span></span><span>Average</span></div>${tagRows}` : `<div class="rp-empty">None of them have tags yet. Tag tasks by kind (#writing, #calls) to compare.</div>`}
        <div class="rp-stfoot">All ${d.estTasks.length} finished task${d.estTasks.length === 1 ? "" : "s"} with an estimate: ${fmtDur(estSum)} estimated → <b>${fmtDur(actSum)}</b> tracked (${estPct}% of the estimate, on average).</div>`
      : `<div class="rp-empty">No finished tasks with an estimate in this period. Add one like ~45m to a task line.</div>`
  );

  // Planned vs tracked, by kind of block.
  const bkeys = [...new Set([...Object.keys(d.planned), ...Object.keys(d.blockTracked)])].sort((a, b) => (d.planned[b]?.mins || 0) - (d.planned[a]?.mins || 0));
  const brow = bkeys
    .map((k) => {
      const name = (d.planned[k] || d.blockTracked[k]).name;
      const pl = d.planned[k]?.mins || 0;
      const tr = d.blockTracked[k]?.mins || 0;
      return `<div class="rp-stblock ${colorCls(name)}"><div><span>${esc(name)}</span><span><b>${fmtDur(tr)}</b>${pl ? ` of ${fmtDur(pl)}` : " (no block planned)"}</span></div>
        <span class="rp-sttrack rp-stbig"><i style="width:${pl ? Math.min(100, (tr / pl) * 100) : 100}%"></i></span></div>`;
    })
    .join("");
  const offParts = Object.entries(d.offplan).map(([k, m]) => ({ name: k === "none" ? "No project" : tree?.nodes[k]?.label || "?", mins: m, color: col[k] })).sort((a, b) => b.mins - a.mins);
  const off = offAll
    ? `<div class="rp-stoff"><div><span>Off-plan</span><b>${fmtDur(offAll)}</b></div><span class="rp-stbar2 rp-stoffbar">${offParts.map((p) => `<i style="flex:${p.mins};background:${p.color}"></i>`).join("")}</span>
       <div class="rp-stnote">${offParts.map((p) => `${esc(p.name)} ${fmtDur(p.mins)}`).join(" · ")}</div></div>`
    : "";
  const pvt = statCard("Planned vs tracked", "Time tracked inside each kind of time block", `<div class="rp-stblocks">${brow || `<div class="rp-empty">No time blocks in this period. Draw some on Schedule.</div>`}</div>${off}`);

  // Goals and limits.
  const goalHtml = goals.length
    ? goals
        .map((g) => {
          const pc = Math.round((g.mins / Math.max(1, g.target)) * 100);
          return `<div class="rp-stgoal"><span class="rp-ring" style="background:conic-gradient(${g.color} 0 ${Math.min(100, pc)}%, var(--rule) 0)"><b>${pc}%</b></span>
            <div><div class="rp-stgname">${esc(g.name)}</div><div class="rp-stnote">${esc(g.rule)} · <span class="${g.ok ? "rp-oktxt" : "rp-warntxt"}">${esc(g.status)}</span></div></div></div>`;
        })
        .join("")
    : `<div class="rp-empty">No goals yet. Give a project a time goal from its ⋯ menu in the Master list, or a kind of time block from its total on Schedule.</div>`;
  const goalsCard = statCard("Goals &amp; limits", "Projects: ⋯ in the Master list · Time blocks: on Schedule", `<div class="rp-stgoals">${goalHtml}</div>`);

  // Tags, with hide buttons.
  const inherit = setting("tagsInherited", false) === true;
  const tagMap = inherit ? d.tagsAround : d.tags;
  const tlist = Object.entries(tagMap).filter(([k]) => !hid.has(k)).sort((a, b) => b[1].mins - a[1].mins);
  const tmax = Math.max(...tlist.map(([, x]) => x.mins), 1);
  const tagHtml = tlist.length
    ? tlist
        .map(([k, x]) => `<div class="rp-sttagrow"><span class="rp-sttag">${tagChip(x.name)}</span><span class="rp-sttrack"><i style="width:${(x.mins / tmax) * 100}%"></i></span><b>${fmtDur(x.mins)}</b>
          <button class="rp-sthide" data-sthide="${esc(k)}" title="Hide #${esc(x.name)} from stats" aria-label="Hide #${esc(x.name)} from stats"><svg viewBox="0 0 24 24" class="rp-ico"><path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6 0 9.5 7 9.5 7a17 17 0 0 1-2.6 3.4M6.2 6.3C3.8 8 2.5 12 2.5 12S6 19 12 19a9.6 9.6 0 0 0 4.4-1"/></svg></button></div>`)
        .join("")
    : `<div class="rp-empty">No tags on the tasks you tracked${hid.size ? " (other than hidden ones)" : ""}.</div>`;
  const hidHtml = hid.size
    ? `<div class="rp-sthidden"><span>Hidden:</span>${[...hid].map((k) => `<button data-stshow="${esc(k)}" title="Show #${esc(k)} again">#${esc(k)} ↺</button>`).join("")}</div>`
    : "";
  const tags = statCard(
    "Tags",
    "Tags overlap, so they never add up to the total",
    `<div class="rp-sttags">${tagHtml}</div><label class="rp-toggle rp-stinherit"><input type="checkbox" data-stinherit ${inherit ? "checked" : ""}> Include tags from the blocks and projects around each task</label>${hidHtml}`
  );

  return `<div class="rp-single rp-stats">${bar}<div class="rp-scroll" data-scroll="stats">${kpis}
    <div class="rp-stgrid"><div class="rp-stmain">${where}${split}${est}</div><div class="rp-stside">${pvt}${goalsCard}${tags}</div></div></div></div>`;
}

/* Small donuts: per day for a week (or a short custom range), per week for a month, per month for a quarter. */
function statsSmall(r, d, snap, col, parts) {
  if (r.kind === "day") return "";
  const t = today();
  const buckets = [];
  const span = r.days;
  if (r.kind === "week" || (r.kind === "custom" && span <= 14)) {
    for (let i = 0; i < span; i++) {
      const day = addDays(r.from, i);
      buckets.push({ label: r.kind === "week" ? WEEKDAYS[day.getDay()].slice(0, 3) : `${MON3[day.getMonth()]} ${day.getDate()}`, days: [day], now: sameDay(day, t) });
    }
  } else if (r.kind === "quarter") {
    for (let m = 0; m < 3; m++) {
      const f = new Date(r.from.getFullYear(), r.from.getMonth() + m, 1);
      const days = [];
      for (let x = f; x.getMonth() === f.getMonth(); x = addDays(x, 1)) days.push(x);
      buckets.push({ label: MON3[f.getMonth()], days, now: monthKey(f) === monthKey(t) });
    }
  } else {
    for (let ws = weekStartOf(r.from); ws <= r.to; ws = addDays(ws, 7)) {
      const days = [...Array(7)].map((_, i) => addDays(ws, i)).filter((x) => x >= r.from && x <= r.to);
      buckets.push({ label: `Wk ${weekNum(ws)}`, days, now: sameDay(weekStartOf(t), ws) });
    }
  }
  const order = parts.map((p) => p.key);
  const cells = buckets
    .map((b) => {
      const sum = {};
      for (const day of b.days) for (const [k, m] of Object.entries(d.byDay[ymd(day)] || {})) sum[k] = (sum[k] || 0) + m;
      const tot = Object.values(sum).reduce((n, x) => n + x, 0);
      const future = b.days[0] > t;
      let planned = 0;
      if (future) for (const day of b.days) planned += dayLoad(day, snap).blocks;
      const ps = order.filter((k) => sum[k]).map((k) => ({ mins: sum[k], color: col[k] }));
      return `<div class="rp-stday ${b.now ? "rp-now" : ""}"><span class="rp-donut ${tot ? "" : "rp-donutempty"}" style="${tot ? `background:${donutCss(ps)}` : ""}"><b>${tot ? fmtMin(tot) : future && planned ? fmtMin(planned) : "–"}</b></span><span>${esc(b.label)}</span></div>`;
    })
    .join("");
  return `<div class="rp-stsmall"><div class="rp-stnote">${r.kind === "quarter" ? "Month by month" : buckets.length && buckets[0].days.length > 1 ? "Week by week" : "Day by day"}${buckets.some((b) => b.days[0] > t) ? " · dashed: still to come (planned time in blocks)" : ""}</div><div class="rp-stdays" style="grid-template-columns:repeat(${Math.min(buckets.length, 7)},minmax(0,1fr))">${cells}</div></div>`;
}

/* Goals for the period: project goals (scaled to the period's length) and weekly goals for kinds of time blocks. */
function statsGoals(r, d, tree) {
  const out = [];
  const t0 = today();
  // How much of the period has gone, counting only the days that count (and the part of today gone so far).
  const elapsedOf = (every) => {
    if (!r.live) return 1;
    const all = wdCount(r.from, r.to, every);
    return all ? (wdCount(r.from, addDays(t0, -1), every) + (isWork(t0, every) ? r.cutoff.min / 1440 : 0)) / all : 1;
  };
  // Days that count in the whole of each month the period touches, averaged (a 30- and a 31-day month count as 30.5).
  const monthDays = (every) => {
    let sum = 0;
    let k = 0;
    for (let m = new Date(r.from.getFullYear(), r.from.getMonth(), 1); m <= r.to; m = new Date(m.getFullYear(), m.getMonth() + 1, 1)) {
      sum += wdCount(m, new Date(m.getFullYear(), m.getMonth() + 1, 0), every);
      k++;
    }
    return sum / k;
  };
  const scale = (g, every) => {
    const days = wdCount(r.from, r.to, every);
    if (g.per === "day") return g.mins * days;
    if (g.per === "week") return (g.mins * days) / (every ? 7 : 5);
    return (g.mins * days) / monthDays(every);
  };
  const push = (name, mins, g, kind, color, every) => {
    const elapsed = elapsedOf(every);
    const target = Math.round(scale(g, every));
    const rule = `${kind === "goal" ? "goal" : "limit"} ${estText(g.mins)} a ${g.per}`;
    let status;
    let ok;
    if (kind === "goal") {
      if (mins >= target) [status, ok] = ["met ✓", true];
      else {
        ok = mins >= target * elapsed;
        status = `${ok ? "on pace" : "behind"} · ${fmtDur(target - mins)} to go`;
      }
    } else {
      ok = mins <= target;
      status = ok ? (mins > target * 0.8 ? `${fmtDur(target - mins)} before the limit` : `under the limit · ${fmtDur(target - mins)} left`) : `${fmtDur(mins - target)} over the limit`;
      if (ok && mins > target * Math.max(elapsed, 0.8)) ok = false;
    }
    out.push({ name, mins, target, rule, status, ok, color: kind === "limit" && !ok ? "var(--warn)" : color });
  };
  if (tree) {
    const col = statsColors(tree);
    for (const n of Object.values(tree.nodes)) for (const kind of ["goal", "limit"]) if (n[kind]) push(n.label, rollup(n, d.byNode), n[kind], kind, col[n.uid], nodeEvery(n));
  }
  for (const [k, g] of Object.entries(getBlockGoals()))
    for (const kind of ["goal", "limit"]) if (g[kind]) push(`${g.name} blocks`, d.blockTracked[k]?.mins || 0, g[kind], kind, colorFor(g.name) ? hexOf(colorFor(g.name)) : "var(--accent)", defaultEvery());
  return out;
}

/* ------------------------------------------------------------------ header */

function headerTitle() {
  const d = ui.date;
  if (ADDONS.views[ui.view]) return ADDONS.views[ui.view].title();
  switch (ui.view) {
    case "day":
      return `${WEEKDAYS[d.getDay()]} <span>${MON3[d.getMonth()]} ${d.getDate()}</span>`;
    case "days":
      if (daysShown() === 3) return `${shortDate(d)} <span>– ${shortDate(addDays(d, 2))}</span>`;
    // falls through
    case "schedule": {
      const ws = weekStartOf(d);
      return `Week ${weekNum(ws)} <span>${weekRange(ws)}</span>`;
    }
    case "weeks":
      return `${MONTHS[d.getMonth()]} <span>${d.getFullYear()}</span>`;
    case "months": {
      const a = new Date(d.getFullYear(), d.getMonth() - 1, 1);
      const b = new Date(d.getFullYear(), d.getMonth() + 10, 1);
      return `Months <span>${MON3[a.getMonth()]} ${a.getFullYear()} – ${MON3[b.getMonth()]} ${b.getFullYear()}</span>`;
    }
    case "stats":
      return statsTitle(statsRange());
    case "process":
      return `Process <span>${ui.proc?.source === "inbox" ? "Inbox" : "Triage"}</span>`;
    default:
      return `Master list <span>${ui.lastCount ?? ""}</span>`;
  }
}
function headerHtml(snap) {
  const v = ui.view;
  const tips = {
    master: "An overview of all the TODOs in your graph, organized into a full task list",
    months: "Plan what projects and tasks you'll work on each month",
    weeks: "Plan what you'll tackle each week. Draw from your monthly plan, master list, and your due dates.",
    schedule: "Create a schedule for your week first. Then you'll have structure, and you can schedule your tasks into these timeblocks later.\n\nThis lets you build your schedule to fit your brain, and to bundle similar tasks together (it otherwise takes 8-20 minutes to switch tasks).",
    days: "Plan what you'll work on each day this week. Draw from your weekly plan and other places. Slide things into your time blocks.",
    day: "Let's get things done!",
  };
  const tab = (id, name) => `<button class="rp-pill ${v === id ? "rp-on" : ""}" data-view="${id}" aria-label="${esc(`${name}: ${(tips[id] || "").replace(/\n+/g, " ")}`)}"><span class="rp-tl">${name}</span><span class="rp-cap" aria-hidden="true">${VIEW_KEY_OF[id] || ""}</span><span class="rp-ts">${{ master: "List", day: "Today" }[id] || name}</span><span class="rp-tip" aria-hidden="true"><b>${name}</b>${esc(tips[id] || "").replace(/\n/g, "<br>")}</span></button>`;
  const running = snap.running
    ? `<div class="rp-runbar"><span class="rp-dot"></span><span class="rp-runtext">${esc(plain(getString(snap.running.taskUid) || ""))}</span>
       <b>${openMinutes(snap.running.open)}m</b><button class="rp-pill rp-tiny" data-act-global="stoprunning">Stop</button></div>`
    : "";
  // "This week" / "This month" / "Today" is dark only while you're looking at the current period.
  const t0 = today();
  const atNow =
    v === "day" ? sameDay(ui.date, t0) : v === "days" || v === "schedule" ? sameDay(weekStartOf(ui.date), weekStartOf(t0)) : monthKey(ui.date) === monthKey(t0);
  const nowLabel = { day: "Today", months: "This month", weeks: "This week", days: "This week", schedule: "This week" }[v];
  return `<header class="rp-header">
    <div class="rp-hrow">
      <div class="rp-titles"><div class="rp-brand">${esc(APP)}</div><h1 class="rp-big" id="rp-big">${headerTitle()}</h1></div>
      ${running}
    </div>
    <div class="rp-controls">
      <div class="rp-seg rp-viewtabs">${tab("master", "Master list")}${tab("months", "Months")}${tab("weeks", "Weeks")}${tab("schedule", "Schedule")}${tab("days", "Days")}${tab("day", "Today")}</div>
      ${v !== "master" && v !== "process" && v !== "stats" && !ADDONS.views[v] ? `<button class="rp-pill rp-icon" data-nav="-1" title="Back">‹</button><button class="rp-pill rp-icon" data-nav="1" title="Forward">›</button><button class="rp-pill ${atNow ? "rp-primary" : ""}" data-nav="0" title="${atNow ? "You're on the current period" : `Go to ${nowLabel.toLowerCase()}`}">${nowLabel}</button>` : ""}
      ${v === "days" ? `<div class="rp-seg rp-dayn" title="How many days to show">${[3, 5, 7].map((n) => `<button class="rp-pill ${daysShown() === n ? "rp-on" : ""}" data-daysn="${n}">${n}</button>`).join("")}</div>` : ""}
      ${["weeks", "months", "schedule", "days"].includes(v) ? `<button class="rp-pill ${showDue() ? "rp-dueon" : ""}" data-act-global="toggledue" title="Show due dates of tasks, projects and milestones on the calendar">◆<span class="rp-tl"> Due dates</span></button>` : ""}
      <span class="rp-cspace"></span>
      ${ADDONS.toolbar.map((f) => f(v)).join("")}
      <button class="rp-pill rp-icon" data-act-global="keys" title="Shortcuts and the Guide (?)">?</button>
      <button class="rp-pill rp-statsbtn ${v === "stats" ? "rp-primary" : ""}" data-view="stats" title="Stats: where your time went">${ICON.pie}<span class="rp-tl"> Stats</span></button>
      <button class="rp-pill rp-undo" data-act-global="undo" ${undoStack.length ? "" : "disabled"} title="${undoStack.length ? `Undo ${esc(undoStack[undoStack.length - 1].label)} (⌘Z)` : "Nothing to undo"}">↶<span class="rp-tl"> Undo</span></button>
      <button class="rp-pill rp-icon rp-refresh" data-act-global="refresh" title="Refresh">⟳</button>
      <button class="rp-pill rp-icon" data-act-global="close" title="Close (Esc)">✕</button>
    </div>
  </header>`;
}

/* While a weeks calendar scrolls: the month plan bar follows the month in view, and on Weeks, so does the title. */
function trackMonth(root) {
  const sc = root.querySelector(".rp-weeks.rp-scroll");
  const big = sc && sc.dataset.scroll === "weeks" ? root.querySelector("#rp-big") : null;
  if (!sc) return;
  const update = () => {
    const edge = sc.getBoundingClientRect().top + 40;
    const row = [...sc.querySelectorAll(".rp-wrow[data-wstart]")].find((r) => r.getBoundingClientRect().bottom > edge);
    if (!row) return;
    const mid = addDays(parseYmd(row.dataset.wstart), 3);
    const html = `${MONTHS[mid.getMonth()]} <span>${mid.getFullYear()}</span>`;
    if (big && big.innerHTML !== html) big.innerHTML = html;
    const mk = ymd(new Date(mid.getFullYear(), mid.getMonth(), 1));
    for (const b of sc.querySelectorAll(".rp-mbar")) b.classList.toggle("rp-on", b.dataset.mbar === mk);
    // "This week" is dark only while the current week is in view.
    const cur = sc.querySelector(".rp-wrow.rp-current");
    const nowBtn = root.querySelector('[data-nav="0"]');
    if (cur && nowBtn) {
      const a = sc.getBoundingClientRect();
      const r = cur.getBoundingClientRect();
      nowBtn.classList.toggle("rp-primary", r.bottom > a.top + 40 && r.top < a.bottom);
    }
  };
  sc.addEventListener("scroll", () => requestAnimationFrame(update), { passive: true });
  update();
}

function render() {
  const root = document.getElementById(PANEL_ID);
  if (!root) return;
  if (ui.editing) return; // never redraw under someone's typing; saving redraws

  const scroll = {};
  root.querySelectorAll("[data-scroll]").forEach((el) => (scroll[el.dataset.scroll] = el.scrollTop));
  const focused = document.activeElement && root.contains(document.activeElement) && document.activeElement.classList.contains("rp-filter");
  let snap;
  try {
    snap = snapshot();
    ui.lastCount = snap.tasks.filter((x) => !x.someday).length;
    organize(snap);
    const views = { day: viewDay, days: viewDays, weeks: viewWeeks, months: viewMonths, schedule: viewSchedule, process: viewProcess, stats: viewStats };
    const body = ui.view === "day" && welcomeShown(snap) ? viewWelcome(snap) : views[ui.view] ? views[ui.view](snap) : ADDONS.views[ui.view] ? ADDONS.views[ui.view].view(snap) : ui.masterMode === "due" ? viewBoard(snap) : viewMiller(snap);
    // Close the popup once its task is done or deleted (one opened on a finished task stays while the block exists)
    if (ui.pop && !snap.taskMap[ui.pop] && !(ui.popDone && getString(ui.pop) != null)) ui.pop = null;
    const pop = ui.pop ? `<div class="rp-popbg"><div class="rp-pop">${taskDetail(ui.pop, snap, organize(snap))}</div></div>` : "";
    root.querySelector(".rp-panel").innerHTML = headerHtml(snap) + `<div class="rp-body">${body}</div>` + pop;
  } catch (e) {
    console.error("[planner]", e);
    root.querySelector(".rp-panel").innerHTML = `<div class="rp-empty" style="padding:30px">Block &amp; Conquer error: ${esc(e.message)}</div>`;
    return;
  }
  document.getElementById(FLOAT_ID)?.remove();
  root.querySelectorAll("[data-scroll]").forEach((el) => scroll[el.dataset.scroll] && (el.scrollTop = scroll[el.dataset.scroll]));
  if (ui.view === "weeks") {
    if (ui.scrollToWeek) {
      const sc = root.querySelector('[data-scroll="weeks"]');
      const row = sc && sc.querySelector(`.rp-wrow[data-wstart="${ui.scrollToWeek}"]`);
      if (row) {
        const prev = row.previousElementSibling;
        const anchor = prev && prev.classList.contains("rp-wrow") ? prev : row;
        sc.scrollTop = Math.max(0, anchor.offsetTop - sc.querySelector(".rp-dow").offsetHeight);
      }
      ui.scrollToWeek = null;
    }
  }
  trackMonth(root);
  if (ui.view === "schedule" && !scroll.sched) {
    const sb = root.querySelector('[data-scroll="sched"]');
    if (sb) sb.scrollTop = Math.max(0, (8 - dayStartHour()) * 60 * PPM);
  }
  // Phones: Days opens scrolled to today.
  if (ui.view === "days" && window.matchMedia("(max-width: 760px)").matches && !scroll.days) root.querySelector(".rp-dcol.rp-istoday")?.scrollIntoView({ block: "start" });
  const miller = root.querySelector(".rp-miller");
  if (miller) miller.scrollLeft = miller.scrollWidth;
  const madd = root.querySelector(".rp-madd");
  const again = ui.refocus && root.querySelector(ui.refocus);
  ui.refocus = null;
  if (again) again.focus();
  else if (madd) madd.focus();
  else if (!document.activeElement || document.activeElement === document.body) root.focus({ preventScroll: true });
  if (focused) {
    const f = root.querySelector(".rp-filter");
    if (f) {
      f.focus();
      f.setSelectionRange(f.value.length, f.value.length);
    }
  }
}

/* Run one user action as a single undoable step. */
async function act(fn, label = "last change") {
  invalidate();
  txn = [];
  tagScan = [];
  try {
    await fn();
    if (tagScan.length) {
      const lines = tagScan;
      tagScan = [];
      await rememberTags(lines);
    }
  } catch (e) {
    console.error("[block-and-conquer]", e);
  }
  if (txn.length) {
    undoStack.push({ label, ops: txn });
    if (undoStack.length > 50) undoStack.shift();
  }
  txn = null;
  invalidate();
  render();
  scheduleTTSync();
}
async function undo() {
  const step = undoStack.pop();
  if (!step) return;
  for (const op of [...step.ops].reverse()) {
    try {
      await op.fn();
    } catch (e) {
      console.error("[block-and-conquer] undo", e);
    }
  }
  if (step.procUid && ui.proc) ui.proc.seen.delete(step.procUid); // bring the card back in Process mode
  invalidate();
  render();
  toast(`Undid: ${step.label}`);
}
/* A short message when the planner isn't open (e.g. a timer started from Roam's own view). */
function notice(text) {
  document.getElementById("rp-notice")?.remove();
  const t = document.createElement("div");
  t.id = "rp-notice";
  t.textContent = text;
  t.style.cssText = "position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:100000;background:#1C2230;color:#F5F6F3;font:500 13.5px/1.3 system-ui,sans-serif;padding:9px 16px;border-radius:999px;box-shadow:0 8px 24px rgba(0,0,0,.25)";
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2600);
}
function toast(text) {
  const root = document.getElementById(PANEL_ID);
  if (!root) return notice(text);
  root.querySelector(".rp-toast")?.remove();
  const t = document.createElement("div");
  t.className = "rp-toast";
  t.textContent = text;
  root.appendChild(t);
  setTimeout(() => t.remove(), Math.max(2500, text.length * 55));
}


/* -------------------------------------------------------------- first run
 * A new graph opens on a welcome instead of an empty Today: four steps that tick themselves off. It goes away once
 * the steps are done or it's skipped (setting "welcomeDone"). */
const STARTERS = {
  work: { name: "Work and life", note: "Work, Personal and Home, each with a couple of projects to rename.", tree: [["Work", ["A work project"]], ["Personal", ["Health", "Learning"]], ["Home", ["Finances"]]] },
  student: { name: "Student", note: "Classes, Research and Life.", tree: [["Classes", ["A class"]], ["Research", ["A paper"]], ["Life", ["Health"]]] },
  freelance: { name: "Freelance", note: "Clients, Business (admin, marketing) and Personal.", tree: [["Clients", ["A client"]], ["Business", ["Admin", "Marketing"]], ["Personal", ["Health"]]] },
  empty: { name: "Start empty", note: "One category to rename. Write your own outline.", tree: [["A category", []]] },
};
function welcomeSteps(snap) {
  const org = organize(snap);
  const ws = weekStartOf(today());
  const weekPlanned = pool(snap, weekTitle(ws)).length > 0;
  const blocks = !!setting("defaultTemplate", "") || String(setting("defaultSections", "Anytime")).trim() !== "Anytime" || [...Array(7)].some((_, i) => (snap.plans[ymd(addDays(ws, i))]?.sections || []).some((s) => TIME_RE.test(s.label)));
  return [
    { done: true, title: "Find your tasks", text: `Found ${snap.tasks.length} open TODO${snap.tasks.length === 1 ? "" : "s"} in your graph. Nothing to do here.` },
    { done: !!org.tree, title: "Set up categories and projects", text: "An outline on one page, like Work › Website redesign. Tasks join a project when they mention it.", act: "welcome:setup", btn: "Set up" },
    { done: weekPlanned, title: "Plan this week", text: "Drag tasks and projects from the sidebar onto this week in Weeks.", act: "welcome:weeks", btn: "Open Weeks" },
    { done: blocks, title: "Block out your days", text: "Draw time blocks on Schedule (Deep work, Meetings…), start from a typical week, or skip time blocks and just use morning, afternoon and evening.", act: "welcome:schedule", btn: "Open Schedule" },
  ];
}
const welcomeShown = (snap) => !setting("welcomeDone", false) && !welcomeSteps(snap).every((s) => s.done);
function viewWelcome(snap) {
  const steps = welcomeSteps(snap);
  const next = steps.findIndex((s) => !s.done);
  const p = (t) => `<span class="rp-pagename">${esc(t)}</span>`;
  return `<div class="rp-single rp-scroll"><div class="rp-welcome">
    <h2 class="rp-whead">Welcome to Block &amp; Conquer</h2>
    <p class="rp-wlede">Plan your to-dos from month to week to day, give each day time blocks, and see where your time went. Your tasks stay plain Roam blocks, right where you wrote them.</p>
    <div class="rp-wsteps">${steps
      .map(
        (s, i) => `<div class="rp-wstep ${s.done ? "rp-done" : ""}"><span class="rp-wnum">${s.done ? "✓" : i + 1}</span>
        <div class="rp-wtext"><b>${esc(s.title)}</b><div>${esc(s.text)}</div></div>
        ${s.act && !s.done ? `<button class="rp-pill ${i === next ? "rp-primary" : ""}" data-act-global="${s.act}">${s.btn}</button>` : ""}</div>`
      )
      .join("")}</div>
    <div class="rp-wnotes">
      <div><b>What it writes, and where</b><br>Plans go on year pages like ${p(yearTitle(today().getFullYear()))}. Setup lives on ${p(projectsTitle())} and, if you use them, ${p(`${prefix()}/Tags`)} and ${p(`${prefix()}/People`)}. Your tasks are never moved.</div>
      <div><b>Open it any time</b><br>The button in Roam's top bar, Block &amp; Conquer in the left sidebar${TEST ? "" : ", or ⌘⇧P (Ctrl+Shift+P on Windows)"}.</div>
    </div>
    <div class="rp-wfoot"><button class="rp-pill" data-act-global="welcome:skip">Skip, I'll look around</button><span>This page goes away once the steps are done, or when you skip it. Labs (Roadmaps, Collaboration) are in Settings.</span></div>
  </div></div>`;
}

/* Setting up the Projects page: a starter set, plus the pages your open tasks mention most (or are written on),
 * brought in as projects and dragged onto the category each belongs to. */
function setupCandidates(snap) {
  const counts = new Map();
  const skip = new Set(["someday", "project", "milestone", "category", "todo", "done", "roadmap"]);
  const people = new Set(ADDONS.mentions.map((f) => f()).filter(Boolean).flatMap((m) => m.items().map((x) => x.label.toLowerCase())));
  const ok = (n) => {
    const k = n.toLowerCase();
    return n && !skip.has(k) && !people.has(k) && !titleToDate(n) && !n.startsWith(prefix()) && !n.includes("/") && !n.startsWith("roam/") && !tagStyles()[k];
  };
  const bump = (n, w) => counts.set(n, (counts.get(n) || 0) + w);
  for (const t of snap.tasks) {
    const seen = new Set();
    for (const m of t.raw.matchAll(/#\[\[([^\]]+)\]\]|\[\[([^\]]+)\]\]|(?:^|\s)#([\w\-/]+)/g)) {
      const n = (m[1] || m[2] || m[3]).trim();
      if (!ok(n) || seen.has(n.toLowerCase())) continue;
      seen.add(n.toLowerCase());
      bump(n, 1);
    }
    // A task written on a page (not a daily note) counts for that page too.
    if (t.page && ok(t.page) && !seen.has(t.page.toLowerCase())) bump(t.page, 1);
  }
  return [...counts.entries()].filter(([, c]) => c >= 2).sort((a, b) => b[1] - a[1]).slice(0, 20).map(([name, count]) => ({ name, count }));
}
/* The outline being set up starts as a copy of a starter set; its categories can be renamed, added and removed. */
const setupCats = (k) => STARTERS[k].tree.map(([c, kids]) => [c, [...kids]]);
function setupState(snap) {
  if (!ui.setup) ui.setup = { set: "work", cats: setupCats("work"), cands: setupCandidates(snap), pages: new Set(), place: {} };
  return ui.setup;
}
function viewSetup(snap) {
  const st = setupState(snap);
  const cats = st.cats.map((c) => c[0]);
  const where = (p) => Math.min(st.place[p] ?? 0, cats.length - 1);
  const icon = (k) => `<span class="rp-sico">${k === "c" ? ICON.folder : ICON.flag}</span>`;
  const grip = `<span class="rp-grip" aria-hidden="true">⠿</span>`;
  const x = (act, label) => `<button class="rp-pvx" data-act-global="${act}" title="${label}" aria-label="${label}">×</button>`;
  const preview =
    st.cats
      .map(([cat, kids], i) => {
        const mine = [...st.pages].filter((p) => where(p) === i);
        return `<div class="rp-pvgroup" data-setupdrop="${i}"><div class="rp-pvcat">${icon("c")}<input class="rp-pvcatname" data-setupcat="${i}" value="${esc(cat)}" aria-label="Category name" title="Click to rename">${st.cats.length > 1 ? x(`setup:rmcat:${i}`, `Remove ${esc(cat)}`) : ""}</div>${mine
          .map((p) => `<div class="rp-pvproj rp-pvmine" draggable="true" data-setupdrag="${esc(p)}" title="Drag onto the category it belongs to">${grip}${icon("p")}${esc(p)}</div>`)
          .join("")}${kids.map((k, j) => `<div class="rp-pvproj">${icon("p")}<span>${esc(k)}</span>${x(`setup:rmkid:${i}:${j}`, `Leave out ${esc(k)}`)}</div>`).join("")}</div>`;
      })
      .join("") + `<button class="rp-link rp-pvadd" data-act-global="setup:addcat">+ Category</button>`;
  return `<div class="rp-single rp-scroll"><div class="rp-setup2">
    <div class="rp-setupmain">
      <h2 class="rp-whead">Set up categories and projects</h2>
      <p class="rp-wlede">They live as an outline on one page, <span class="rp-pagename">${esc(projectsTitle())}</span>. Top-level blocks are categories; the blocks under them are projects, and anything deeper is a milestone. A task joins a project when it mentions it, like <span class="rp-pagename">Send invoice #[[Acme]]</span>, or when it's written on that project's page.</p>
      <div class="rp-colhead">Start with</div>
      <div class="rp-starters">${Object.entries(STARTERS)
        .map(([k, s]) => `<button class="rp-starter ${st.set === k ? "rp-on" : ""}" data-act-global="setup:set:${k}" aria-pressed="${st.set === k}"><b>${esc(s.name)}</b><small>${esc(s.note)}</small></button>`)
        .join("")}</div>
      ${
        st.cands.length
          ? `<div class="rp-bringin"><div><b>Bring in pages you already use as projects</b><br><span>The pages your open tasks mention most, or are written on. Tick the ones that are projects, then drag each onto its category on the right.</span></div>
             <div class="rp-cands">${st.cands
               .map((c) => `<label class="rp-cand"><input type="checkbox" data-setuppage="${esc(c.name)}" ${st.pages.has(c.name) ? "checked" : ""}>${esc(c.name)} <span title="${c.count} open tasks">${c.count}</span></label>`)
               .join("")}</div></div>`
          : ""
      }
      <div class="rp-row"><button class="rp-pill rp-primary" data-act-global="setup:create">Create the page</button><button class="rp-pill" data-act-global="welcome:back">Back</button><span class="rp-dim">You can change the page freely afterwards.</span></div>
    </div>
    <aside class="rp-setupside"><div class="rp-colhead">The page it makes</div><div class="rp-preview">${preview}</div>
      <p class="rp-dim">Click a category to rename it.${st.pages.size ? " Blue: pages you already use; drag them between categories." : ""} Grey: starter projects, to rename later or leave out (×).</p></aside>
  </div></div>`;
}
async function createFromSetup() {
  const st = ui.setup;
  const uid = await ensurePage(projectsTitle());
  const P = (t) => `{{[[TODO]]}} [[${t}]] #project`;
  const where = (p) => Math.min(st.place[p] ?? 0, st.cats.length - 1);
  for (let i = 0; i < st.cats.length; i++) {
    const [cat, kids] = st.cats[i];
    const c = gen();
    await createBlock(uid, `[[${cat}]]`, i, c);
    let j = 0;
    for (const p of [...st.pages].filter((p) => where(p) === i)) await createBlock(c, P(p), j++);
    for (const k of kids) await createBlock(c, P(k), j++);
  }
  ui.setup = null;
}

/* After setup, the Master list says how many open tasks aren't in a project, and points old ones to Triage. */
function unfiledBanner(org) {
  if (setting("unfiledDismissed", false)) return "";
  const loose = org.inbox.length + org.triage.length;
  if (loose < 10) return "";
  return `<div class="rp-unfiled"><span><b>${loose} of your open tasks aren't in a project yet.</b> They still show in Weeks and Days. ${
    org.triage.length
      ? `${org.triage.length} of them haven't been touched in ${staleDays()} days: Triage takes you through those, a page at a time, to keep, plan, file or let go of each one.`
      : "File them from the sidebar, or leave them."
  }</span>${org.triage.length ? `<button class="rp-pill" data-proc="open:triage">Go through Triage</button>` : ""}<button class="rp-pill rp-icon" data-act-global="unfiled:hide" title="Hide this">✕</button></div>`;
}

/* A first Schedule: start from a typical week, or skip clock times and plan by part of the day. */
const STARTER_WEEKS = {
  focused: {
    name: "Focused week",
    title: "Focused",
    note: "Deep work 9–11:30, email and admin before lunch, project work after, and an open hour to end the day.",
    days: ["9:00–11:30 Deep work", "11:30–12:00 Email & admin", "13:00–16:00 Project work", "16:00–17:00 Open"],
    colors: { "deep work": "blue", "email & admin": "slate", "project work": "teal", open: "green" },
  },
  simple: { name: "Simple week", title: "Simple", note: "Deep work 9–11, then work 11–5.", days: ["9:00–11:00 Deep work", "11:00–17:00 Work"], colors: { "deep work": "blue", work: "teal" } },
};
function starterWeekCard(tpls, def) {
  if (tpls.length || def || setting("starterDone", false) || String(setting("defaultSections", "Anytime")).trim() !== "Anytime") return "";
  const bars = (w) =>
    `<div class="rp-stmini" aria-hidden="true">${[...Array(5)].map(() => `<div>${w.days.map((l) => { const b = parseBlock(l); return `<i class="rp-c-${w.colors[b.name.toLowerCase()] || "slate"}" style="flex:${(b.end - b.start) / 30}"></i>`; }).join("")}</div>`).join("")}</div>`;
  const opt = (k, title, note, mini) => `<button class="rp-starter" data-act-global="starter:${k}"><b>${title}</b><small>${note}</small>${mini}</button>`;
  return `<div class="rp-stweek"><div><b>Start from a typical week</b><br><span>Time blocks are the shape of your day, and tasks go inside them. Pick a starting point for Monday to Friday: it's saved as a template and made your default, and every block can be moved, stretched or renamed. Days without blocks get your default sections, <b>Anytime</b> to start with: for tasks you'll do that day, at no set time.</span></div>
    <div class="rp-stopts">${opt("focused", "Focused", STARTER_WEEKS.focused.note, bars(STARTER_WEEKS.focused))}${opt("simple", "Simple", STARTER_WEEKS.simple.note, bars(STARTER_WEEKS.simple))}
      <div class="rp-starter rp-stnone"><b>No time blocks</b><small>Skip clock times. Parts of the day replace Anytime as your default sections; type your own if you like. You can still add blocks on busy days.</small>
        <input class="rp-date rp-stsecs" value="Morning, Afternoon, Evening" aria-label="Your default sections, separated by commas">
        <button class="rp-pill" data-act-global="starter:none">Use these</button></div></div>
    <div class="rp-stfoot"><button class="rp-pill" data-act-global="starter:skip">Not now, I'll draw my own</button><span>Any other way works too: draw a week in the grid and <b>Save week as template…</b> above, keep as many templates as you like, and pick the default there. Default sections are also in Settings › Schedule.</span></div></div>`;
}
async function useStarterWeek(k, ws) {
  const w = STARTER_WEEKS[k];
  const pageUid = await ensureTemplatesPage();
  const tUid = gen();
  await createBlock(pageUid, w.name, "last", tUid);
  const dUid = gen();
  await createBlock(tUid, "Weekdays", "last", dUid);
  for (const l of w.days) await createBlock(dUid, l);
  setSetting("defaultTemplate", w.name);
  // Its kinds of blocks get colors, unless you've already picked some.
  const cur = setting("blockColors", {}) || {};
  setSetting("blockColors", { ...w.colors, ...cur });
  // Lay it on this week's weekdays (weekends keep Anytime).
  for (let i = 0; i < 7; i++) {
    const d = addDays(ws, i);
    if (isWeekend(d)) continue;
    const plan = await ensureDayPlan(d, { empty: true });
    for (const l of w.days) if (!getDayPlans()[ymd(d)].sections.some((x) => x.label === l)) await createSection(plan.planUid, l);
    await reorderSections(d);
  }
}
/* ------------------------------------------------------------------- events */

function cardInfo(el) {
  const c = el.closest(".rp-card, .rp-proj, .rp-trow[data-project], .rp-mitem[data-project]");
  if (!c) return null;
  return {
    taskUid: c.dataset.task || null,
    project: c.dataset.task ? null : c.dataset.project || null,
    entryUid: c.dataset.entry || null,
    kind: c.classList.contains("rp-card") || c.classList.contains("rp-proj") ? c.dataset.kind || "" : "",
    poolTitle: c.dataset.pool || "",
    hasSessions: c.dataset.sessions === "1",
    hours: c.dataset.hours ? Number(c.dataset.hours) : null,
  };
}
function zoneTarget(el) {
  const z = el.closest(".rp-zone[data-kind]");
  if (!z) return null;
  const k = z.dataset.kind;
  if (k === "node") return { kind: "node", uid: z.dataset.node };
  if (k === "smart") return { kind: "smart", smart: z.dataset.smart };
  if (k === "section") return { kind: "section", date: parseYmd(z.dataset.date), label: z.dataset.label };
  if (k === "pool") return { kind: "pool", title: z.dataset.title };
  return null;
}
const closestData = (t, attr) => t.closest(`[data-${attr}]`);

/* Click a task's text to edit it in place (in the Master list columns, click the selected task's text, like renaming in Finder). */
function startEdit(el, uid, node = null) {
  const raw = getString(uid);
  if (raw == null) return;
  const prefix = (raw.match(/^\s*\{\{\[\[(?:TODO|DONE)\]\]\}\}\s*/) || [""])[0];
  const before = node ? node.label : raw.slice(prefix.length);
  const ta = document.createElement("textarea");
  ta.className = "rp-edit";
  ta.value = before;
  ta.rows = 1;
  const card = el.closest("[draggable]");
  if (card) card.setAttribute("draggable", "false");
  ui.editing = true;
  el.replaceWith(ta);
  const size = () => {
    ta.style.height = "auto";
    ta.style.height = `${ta.scrollHeight}px`;
  };
  size();
  ta.focus();
  ta.setSelectionRange(ta.value.length, ta.value.length);
  let finished = false;
  const finish = (save) => {
    if (finished) return;
    finished = true;
    ui.editing = false;
    const v = ta.value.replace(/\s*\n+\s*/g, " ").trim();
    // Keep keyboard focus in the planner afterwards, so Esc, ⌘Z and arrow keys keep working.
    const refocus = () => document.getElementById(PANEL_ID)?.focus({ preventScroll: true });
    if (save && v && v !== before.trim()) {
      if (node) return saveNodeName(node, v).then(() => (render(), refocus()));
      return act(() => updateBlock(uid, `${prefix || "{{[[TODO]]}} "}${v}`), "edit task").then(refocus);
    }
    render();
    refocus();
  };
  ta.addEventListener("keydown", (ev) => {
    ev.stopPropagation();
    if (ev.key === "Enter" && !ev.shiftKey) {
      ev.preventDefault();
      finish(true);
    } else if (ev.key === "Escape") {
      ev.preventDefault();
      finish(false);
    }
  });
  ta.addEventListener("input", size);
  ta.addEventListener("blur", () => finish(true));
  for (const k of ["click", "mousedown", "dblclick", "contextmenu"]) ta.addEventListener(k, (ev) => ev.stopPropagation());
}

async function onClick(e) {
  const t = e.target;
  if (t.closest(".rp-modal-bg")) return;
  const sdayEl = t.closest("[data-sday]");
  if (sdayEl) {
    ui.schedDay = sdayEl.dataset.sday;
    return render();
  }
  if (t.closest("[data-mback]")) {
    ui.mpath = ui.mpath.slice(0, -1);
    ui.mcol = Math.max(0, Math.min(ui.mcol, ui.mpath.length));
    return render();
  }
  if (t.classList.contains("rp-popbg")) {
    ui.pop = null;
    return render();
  }
  if (t.closest('[data-act="taskmenu"]')) {
    e.stopPropagation();
    const uid = t.closest("[data-task]")?.dataset.task;
    if (uid) {
      ui.pop = uid;
      ui.popDone = !snapshot().taskMap[uid]; // a finished task gets its own short menu
      render();
    }
    return;
  }
  // Click a selected category, project or milestone's name in the Master list to rename it, like a task.
  const mlab = t.closest(".rp-mitem.rp-sel .rp-mlab");
  if (mlab) {
    const n = nodeByUid(mlab.closest(".rp-mitem").dataset.node || "");
    if (n) {
      e.stopPropagation();
      return startEdit(mlab, n.uid, n);
    }
  }
  const txt = t.closest(".rp-text, .rp-dtext");
  if (txt && !t.closest(".rp-ctxbtn, button, input, a")) {
    const host = txt.closest("[data-task]");
    const uid = host && host.dataset.task;
    if (uid && (!host.classList.contains("rp-mtask") || host.classList.contains("rp-sel"))) {
      e.stopPropagation();
      return startEdit(txt, uid);
    }
  }
  let el;
  if (ui.view === "stats" && onStatsClick(t)) return;
  for (const f of ADDONS.click) if (f(t)) return;
  if ((el = closestData(t, "view"))) {
    if (el.dataset.view === "weeks" && ui.view !== "weeks") ui.scrollToWeek = ymd(weekStartOf(ui.date));
    ui.view = el.dataset.view;
    ui.adding = null;
    return render();
  }
  if ((el = closestData(t, "days"))) {
    ui.date = parseYmd(el.dataset.days);
    ui.view = "days";
    return render();
  }
  if ((el = closestData(t, "tagpick"))) return pickTagStyle(el.dataset.tagpick);
  if ((el = closestData(t, "daysn"))) {
    const n = +el.dataset.daysn;
    // Three days start from today when it's in the week you're looking at, else from the week's first day.
    if (n === 3 && daysShown() !== 3) ui.date = sameDay(weekStartOf(today()), weekStartOf(ui.date)) ? today() : weekStartOf(ui.date);
    setSetting("daysShown", String(n));
    return render();
  }
  if ((el = closestData(t, "nav"))) {
    const n = Number(el.dataset.nav);
    const v = ui.view;
    if (n === 0) ui.date = today();
    else if (v === "day") ui.date = addDays(ui.date, n);
    else if (v === "days" && daysShown() === 3) ui.date = addDays(ui.date, 3 * n);
    else if (v === "days" || v === "schedule") ui.date = addDays(ui.date, 7 * n);
    else if (v === "weeks") ui.date = new Date(ui.date.getFullYear(), ui.date.getMonth() + n, 1);
    else if (v === "months") ui.date = new Date(ui.date.getFullYear(), ui.date.getMonth() + 3 * n, 1);
    if (v === "weeks") {
      ui.scrollToWeek = ymd(weekStartOf(n === 0 ? today() : ui.date));
      ui.planMonth = null;
    }
    return render();
  }
  if ((el = closestData(t, "goto"))) {
    ui.date = parseYmd(el.dataset.goto);
    ui.view = "day";
    return render();
  }
  if (t.dataset.toggle) {
    ui[t.dataset.toggle] = t.checked;
    return render();
  }
  if (t.dataset.togglesetting) {
    setSetting(t.dataset.togglesetting, t.checked);
    return render();
  }
  if ((el = closestData(t, "toggleopen"))) {
    const k = el.dataset.toggleopen;
    ui.open[k] = !(ui.open[k] ?? !!el.dataset.isopen); // a card can start open (see openByDefault)
    return render();
  }
  if ((el = closestData(t, "sidetab"))) {
    const [v, tab] = el.dataset.sidetab.split(":");
    ui.sideTab[v] = tab;
    ui.filter = "";
    return render();
  }
  if ((el = closestData(t, "planmonth"))) {
    const m = ui.planMonth || new Date(ui.date.getFullYear(), ui.date.getMonth(), 1);
    ui.planMonth = new Date(m.getFullYear(), m.getMonth() + Number(el.dataset.planmonth), 1);
    return render();
  }
  if ((el = closestData(t, "mbaropen"))) {
    ui.mbarOpen = ui.mbarOpen === el.dataset.mbaropen ? null : el.dataset.mbaropen;
    return render();
  }
  if ((el = closestData(t, "planmonthset"))) {
    ui.planMonth = parseYmd(el.dataset.planmonthset);
    ui.sideTab.weeks = "planned";
    return render();
  }
  if ((el = closestData(t, "bulk"))) return onBulk(el.dataset.bulk);
  if ((el = closestData(t, "mmode"))) {
    ui.masterMode = el.dataset.mmode;
    return render();
  }
  if ((el = closestData(t, "addcol"))) {
    ui.adding = { col: Number(el.dataset.addcol), kind: el.dataset.addkind };
    return render();
  }
  if ((el = closestData(t, "collapse"))) {
    ui.collapsed[el.dataset.collapse] = !ui.collapsed[el.dataset.collapse];
    return render();
  }
  if ((el = closestData(t, "tpl"))) return onTemplate(el.dataset.tpl);
  if ((el = closestData(t, "proc"))) return onProc(el.dataset.proc);
  if ((el = closestData(t, "bgoal"))) return editBlockGoal(el.dataset.bgoal);
  if ((el = closestData(t, "tbedit"))) return editTimeBlock(el.dataset.tbedit, parseYmd(el.dataset.date));
  if ((el = closestData(t, "tbadd"))) return addTimeBlock(parseYmd(el.dataset.tbadd));
  if ((el = closestData(t, "act-global"))) return onGlobal(el.dataset.actGlobal);
  const mk = closestData(t, "mkey");
  if (mk && !t.closest("[data-act]")) {
    const col = Number(mk.dataset.col);
    ui.mpath = [...ui.mpath.slice(0, col), mk.dataset.mkey];
    ui.mcol = col;
    ui.adding = null;
    return render();
  }
  const a = t.closest("[data-act]")?.dataset.act;
  if (!a) return;
  if (a === "edittitle") {
    e.stopPropagation();
    const d = t.closest(".rp-detail");
    const txt = d && d.querySelector(".rp-dtext");
    if (txt) startEdit(txt, d.dataset.task);
    return;
  }
  if (a === "plancal") {
    const uid = t.closest("[data-task]")?.dataset.task;
    if (!uid) return;
    const v = await planPicker(uid, snapshot());
    if (!v) return;
    if (v === "clear") return act(() => setPlan(uid, "none", null), "unplan");
    const [level, ds] = v.split(":");
    const date = parseYmd(ds);
    // Going more general than an existing plan asks first.
    const p = planState(uid, snapshot());
    const specific = [
      ...(level === "month" ? p.weeks.map((w) => planLabel("week", w)) : []),
      ...(level !== "day" ? p.days.map((d) => planLabel("day", d)) : []),
    ];
    let removeSpecific = false;
    if (specific.length) {
      const ans = await askGeneral(specific.join(" and "), planLabel(level, level === "week" ? weekStartOf(date) : date));
      if (!ans) return;
      removeSpecific = ans === "just";
    }
    let dropped = [];
    await act(async () => (dropped = await setPlan(uid, level, date, { removeSpecific })), `plan for a ${level}`);
    if (dropped.length) {
      const target = planLabel(level, level === "week" ? weekStartOf(date) : date);
      const was = dropped.join(" and ");
      toast(`This task was planned for ${was}, but since you chose ${target}, ${dropped.length > 1 ? "those plans have" : `the ${dropped[0].startsWith("week") ? "week" : "month"} plan has`} been dropped.`);
    }
    return;
  }
  if (a === "nodedone") {
    e.stopPropagation();
    t.checked = false;
    return nodeDone(t.dataset.node);
  }
  if (a === "nodectx") {
    e.stopPropagation();
    return t.dataset.node && showContext(t.dataset.node);
  }
  if (a === "nodemenu") {
    e.stopPropagation();
    return openNodeMenu(t.dataset.node);
  }
  const info = cardInfo(t);
  if (!info) return;
  const uid = info.taskUid;
  const d = ui.view === "day" || ui.view === "days" ? ui.date : today();
  if (info.project && a === "remove") return info.entryUid && act(() => deleteBlock(info.entryUid));
  if (!uid) return;
  switch (a) {
    case "check":
      return act(() => setDone(uid, t.checked), t.checked ? "check off" : "uncheck");
    case "today":
      return act(() => planForDay(uid, ui.view === "day" ? ui.date : today()), "plan for today");
    case "tomorrow":
      return act(async () => {
        const target = addDays(info.kind === "day" ? ui.date : today(), 1);
        if (info.kind === "day" && !info.hasSessions) {
          const plan = await ensureDayPlan(target);
          await moveBlock(info.entryUid, plan.sections[0]?.uid || (await ensureSection(target, null)));
          await syncStart(uid);
        } else {
          await planForDay(uid, target);
        }
      });
    case "day": {
      const date = await pickDate("Plan for which day?", false);
      if (date) return act(() => planForDay(uid, date), "plan for a day");
      return;
    }
    case "week":
      return act(() => place({ taskUid: uid }, { kind: "pool", title: weekTitle(d) }, info.kind === "pool" ? info : null));
    case "month":
      return act(() => place({ taskUid: uid }, { kind: "pool", title: monthTitle(ui.view === "months" ? ui.date : today()) }));
    case "due": {
      const date = await pickDate("Due date", true, snapshot().taskMap[uid]?.due);
      if (date !== undefined) return act(() => setDue(uid, date), "due date");
      return;
    }
    case "estimate": {
      const m = await pickEstimate(snapshot().taskMap[uid]?.estimate || null);
      if (m !== undefined) return act(() => setEstimate(uid, m), m ? "estimate" : "clear estimate");
      return;
    }
    case "someday":
      return act(() => setSomeday(uid, true), "move to Someday");
    case "unsomeday":
      return act(() => setSomeday(uid, false), "out of Someday");
    case "move": {
      const node = await pickNode(organize(snapshot()));
      if (node !== undefined) return act(() => setProject(uid, node), "move to project");
      return;
    }
    case "remove":
      if (!info.entryUid) return;
      if (info.hasSessions && !(await confirmBox("This entry has tracked time. Remove it and its time log?", "Remove"))) return;
      return act(() => deleteBlock(info.entryUid), "remove from plan");
    case "open":
      return openInSidebar(uid, false);
    case "delete":
      if (!(await confirmDeleteTask(uid))) return;
      return act(() => deleteTask(uid), "delete task");
    case "context":
      return showContext(uid);
    case "start": {
      if (!e.shiftKey) return act(() => startTimer(info.entryUid), "start timer");
      const ans = await promptBox("When did you start? Minutes ago (20, 1h15m) or a time (9:40, 9:40pm, 21:40)", "e.g. 20 or 9:40");
      if (!ans) return;
      const from = parseStartedAgo(ans);
      if (!from) return toast("Couldn't read that. Try 20 (minutes ago), 1h15m, 9:40 or 9:40pm, within the last day.");
      return act(() => startTimer(info.entryUid, from), "start timer");
    }
    case "stop":
      return act(async () => {
        for (const p of Object.values(getDayPlans())) for (const s of p.sections) for (const en of s.entries) if (en.uid === info.entryUid && en.open) await stopSession(en.open);
      });
  }
}

/* Stats: period, navigation, opening a category, hiding and showing tags. Returns true when handled. */
function onStatsClick(t) {
  const st = (ui.stats = ui.stats || { kind: "week", anchor: today() });
  let el;
  if ((el = closestData(t, "stkind"))) {
    const k = el.dataset.stkind;
    if (k === "custom" && st.kind !== "custom") {
      const r = statsRange();
      st.from = r.from;
      st.to = r.to < today() ? r.to : today();
    }
    st.kind = k;
    render();
    return true;
  }
  if ((el = closestData(t, "stnav"))) {
    const n = Number(el.dataset.stnav);
    const a = st.anchor;
    if (n === 0) st.anchor = today();
    else if (st.kind === "day") st.anchor = addDays(a, n);
    else if (st.kind === "week") st.anchor = addDays(a, 7 * n);
    else if (st.kind === "month") st.anchor = new Date(a.getFullYear(), a.getMonth() + n, 1);
    else if (st.kind === "quarter") st.anchor = new Date(a.getFullYear(), a.getMonth() + 3 * n, 1);
    render();
    return true;
  }
  if ((el = closestData(t, "stopen"))) {
    ui.statsOpen = ui.statsOpen || {};
    ui.statsOpen[el.dataset.stopen] = !ui.statsOpen[el.dataset.stopen];
    render();
    return true;
  }
  if ((el = closestData(t, "sthide"))) {
    setHiddenTags([...hiddenTags(), el.dataset.sthide]);
    toast(`#${el.dataset.sthide} is hidden from Stats. Click it under Hidden to bring it back.`);
    render();
    return true;
  }
  if ((el = closestData(t, "stshow"))) {
    setHiddenTags(hiddenTags().filter((x) => x !== el.dataset.stshow));
    render();
    return true;
  }
  if (t.matches && t.matches("input[data-stinherit]")) {
    extAPI.settings.set("tagsInherited", t.checked);
    render();
    return true;
  }
  return false;
}

async function onProc(cmd) {
  const [k, ...rest] = cmd.split(":");
  const arg = rest.join(":");
  if (k === "open") {
    ui.proc = { source: arg || "triage", mode: "groups", page: null, seen: new Set() };
    ui.view = "process";
    return render();
  }
  if (k === "src") {
    ui.proc = { source: arg, mode: "groups", page: null, seen: new Set() };
    return render();
  }
  if (k === "groups") {
    ui.proc.mode = "groups";
    ui.proc.page = null;
    ui.proc.seen = new Set();
    return render();
  }
  if (k === "one") {
    ui.proc.mode = "tasks";
    ui.proc.page = arg || null;
    ui.proc.seen = new Set();
    return render();
  }
  if (k === "do") return procDecide(arg);
  if (k === "sidebar") {
    const task = procQueue(snapshot())[0];
    if (task) openContextInSidebar(task.uid, contextParts(task.uid));
    return;
  }
  if (k.startsWith("all-")) return procGroup(arg, k.slice(4));
}

async function onBulk(kind) {
  const snap = snapshot();
  if (kind === "stale") {
    const items = dueGroups(snap).find((g) => g[0] === "stale")[1];
    if (!items.length || !(await confirmBox(`Move ${items.length} old, never-planned tasks to Someday?`, "Move"))) return;
    return act(async () => {
      for (const x of items) await setSomeday(x.uid, true);
    });
  }
  if (kind === "carry") {
    const d = ui.date;
    const items = leftBehind(snap).map((x) => x.task);
    return act(async () => {
      for (const x of items) await planForDay(x.uid, d);
    });
  }
}

async function onTemplate(kind) {
  const ws = weekStartOf(ui.date);
  const tpls = getTemplates();
  const sel = document.querySelector(`#${PANEL_ID} [data-tplselect]`)?.value;
  const tpl = tpls.find((x) => x.name === sel);
  if (kind === "save") {
    const name = await promptBox("Save this week as a template", "e.g. Default week, Conference week", sel || "");
    if (!name) return;
    if (tpls.some((x) => x.name === name) && !(await confirmBox(`Replace the template "${name}"?`, "Replace"))) return;
    ui.sched.tpl = name;
    return act(() => saveTemplate(name, ws, snapshot()));
  }
  if (kind === "clear") {
    if (!(await confirmBox("Remove this week's time blocks that hold no tasks?", "Clear"))) return;
    return act(async () => {
      const plans = getDayPlans();
      for (let i = 0; i < 7; i++) for (const s of plans[ymd(addDays(ws, i))]?.sections || []) if (!s.entries.length) await deleteBlock(s.uid);
    });
  }
  if (!tpl) return;
  if (kind === "default") {
    extAPI.settings.set("defaultTemplate", setting("defaultTemplate", "") === tpl.name ? "" : tpl.name);
    return render();
  }
  if (kind === "replace" && !(await confirmBox(`Apply "${tpl.name}" to this week? Blocks that hold tasks are kept.`, "Apply"))) return;
  return act(() => loadTemplate(tpl, ws, kind === "replace" ? "replace" : "merge"), "apply template");
}

async function editBlockGoal(name) {
  const g = getBlockGoals()[colorKey(name)] || {};
  const r = await pickGoal(`${name}: time each week`, { goal: g.goal, limit: g.limit }, true, `Counts every block called “${name}”.`);
  if (!r) return;
  return act(async () => {
    await setBlockGoal(name, "goal", r.goal ? r.goal.mins : null);
    await setBlockGoal(name, "limit", r.limit ? r.limit.mins : null);
  }, "block goal");
}
async function addTimeBlock(date) {
  const r = await editBlockModal({ name: "", start: null, end: null, entries: [], isNew: true });
  if (!r || r === "delete") return;
  if (r.color !== undefined) setColorFor(r.name, r.color);
  return act(async () => {
    if (r.start != null) return createTimeBlock(date, r.start, r.end, r.name);
    const plan = await ensureDayPlan(date, { empty: true });
    await createSection(plan.planUid, r.name);
    await reorderSections(date);
  }, "add time block");
}
async function editTimeBlock(uid, date) {
  const plan = getDayPlans()[ymd(date)];
  const sec = plan && plan.sections.find((s) => s.uid === uid);
  if (!sec) return;
  const r = await editBlockModal(sec);
  if (r === undefined) return;
  if (r === "delete") return act(() => deleteBlock(uid), "delete time block");
  if (r.color !== undefined) setColorFor(r.name, r.color);
  return act(() => updateTimeBlock(uid, date, date, r.start, r.end, r.name), "edit time block");
}

async function onGlobal(a) {
  if (a === "close") return closePanel();
  if (a === "refresh") {
    invalidate();
    return render();
  }
  if (a === "togglebudget") {
    extAPI.settings.set("budgetHidden", !(setting("budgetHidden", false) === true));
    return render();
  }
  if (a === "togglemcol") {
    setSetting("weeksMonthCol", !monthColOn());
    return render();
  }
  if (a === "toggledue") {
    extAPI.settings.set("showDue", !showDue());
    return render();
  }
  if (a === "undo") return undo();
  if (a.startsWith("welcome:")) {
    const w = a.slice(8);
    if (w === "skip") setSetting("welcomeDone", true);
    if (w === "back") ui.setup = null;
    ui.view = { setup: "master", weeks: "weeks", schedule: "schedule", skip: "day", back: "day" }[w] || ui.view;
    if (w === "setup") ui.mpath = [];
    if (w === "weeks") ui.scrollToWeek = ymd(weekStartOf(today()));
    return render();
  }
  if (a.startsWith("setup:set:")) {
    const st = setupState(snapshot());
    st.set = a.slice(10);
    st.cats = setupCats(st.set);
    return render();
  }
  if (a === "setup:addcat" && ui.setup) {
    ui.setup.cats.push(["New category", []]);
    render();
    const inp = [...document.querySelectorAll(`#${PANEL_ID} .rp-pvcatname`)].pop();
    if (inp) (inp.focus(), inp.select());
    return;
  }
  if (a.startsWith("setup:rmcat:") && ui.setup) {
    const i = +a.slice(12);
    const st = ui.setup;
    st.cats.splice(i, 1);
    // Pages that were under it go to the first category; those after it move up one.
    for (const p of Object.keys(st.place)) st.place[p] = st.place[p] === i ? 0 : st.place[p] > i ? st.place[p] - 1 : st.place[p];
    return render();
  }
  if (a.startsWith("setup:rmkid:") && ui.setup) {
    const [i, j] = a.slice(12).split(":").map(Number);
    ui.setup.cats[i][1].splice(j, 1);
    return render();
  }
  if (a === "setup:create") {
    await act(() => createFromSetup(), "set up projects");
    return render();
  }
  if (a.startsWith("starter:")) {
    const k = a.slice(8);
    if (k === "none") {
      const v = (document.querySelector(".rp-stsecs")?.value || "").split(",").map((x) => x.trim()).filter(Boolean).join(", ");
      setSetting("defaultSections", v || "Morning, Afternoon, Evening");
    }
    if (STARTER_WEEKS[k]) await act(() => useStarterWeek(k, weekStartOf(ui.date)), "starter week");
    setSetting("starterDone", true);
    return render();
  }
  if (a === "cal:about") return calAbout();
  if (a === "keys") return showKeys();
  if (a === "unfiled:hide") {
    setSetting("unfiledDismissed", true);
    return render();
  }
  if (a === "openplan") {
    const plan = await ensureDayPlan(ui.date);
    closePanel();
    return api().ui.mainWindow.openBlock({ block: { uid: plan.planUid } });
  }
  if (a === "stoprunning") {
    const snap = snapshot();
    if (snap.running) return act(() => stopSession(snap.running.open));
  }
}

/* The task in place: where it was written, the blocks around it, and its notes and subtasks. */
/* The task in place: breadcrumb, parent, nearby blocks, and its notes and subtasks (two levels). */
function contextParts(uid) {
  const anc = ancestors(uid);
  const parent = anc[0];
  const page = anc[anc.length - 1];
  const line = (s, cls = "") => {
    const done = DONE_RE.test(s);
    const box = TODO_RE.test(s) || done ? `<span class="rp-cbox ${done ? "rp-cdone" : ""}">${done ? "✓" : ""}</span>` : `<span class="rp-cdot"></span>`;
    return `<div class="rp-cline ${cls} ${done ? "rp-cdoneline" : ""}">${box}<span>${esc(plain(s) || s)}</span></div>`;
  };
  const kidsOf = (u) => childrenOf(u).filter((c) => !isAttrLine(c.string) && !isTimerLog(c.string));
  const crumbs = [...anc].reverse().map((a) => esc(a.title || plain(a.string))).join(' <span class="rp-sep">›</span> ');
  const siblings = parent ? childrenOf(parent.uid).filter((c) => !isAttrLine(c.string)) : [];
  const idx = siblings.findIndex((s) => s.uid === uid);
  const shown = siblings.slice(Math.max(0, idx - 4), idx + 5);
  const kids = kidsOf(uid);
  const body = shown
    .map((s) =>
      s.uid === uid
        ? `${line(s.string, "rp-cself")}<div class="rp-ckids">${kids.map((k) => line(k.string) + kidsOf(k.uid).map((g) => `<div class="rp-ckids">${line(g.string)}</div>`).join("")).join("")}</div>`
        : line(s.string)
    )
    .join("");
  const more = siblings.length > shown.length ? `<div class="rp-cmore">${siblings.length - shown.length} more block${siblings.length - shown.length === 1 ? "" : "s"} at this level</div>` : "";
  const parentLine = parent && !parent.title ? `<div class="rp-cparent">${line(parent.string)}</div>` : "";
  const html = `<div class="rp-crumbs rp-ccrumbs">${crumbs}</div>${parentLine}<div class="rp-cbody ${parentLine ? "rp-cindent" : ""}">${body}${more}</div>`;
  return { html, parent, page };
}
function openContextInSidebar(uid, parts) {
  if (parts.parent && !parts.parent.title) openInSidebar(parts.parent.uid, false);
  else if (parts.page) openInSidebar(parts.page.uid, true);
}
async function showContext(uid) {
  const parts = contextParts(uid);
  const r = await modal(
    `<div class="rp-ctx">${parts.html}
      <div class="rp-row"><button data-v="close">Close</button><span style="flex:1"></span>
        <button data-v="task">Open task in sidebar</button>
        <button class="rp-primary" data-v="around">Open with surroundings in sidebar</button></div></div>`,
    (bg, done) => bg.querySelectorAll("button[data-v]").forEach((b) => b.addEventListener("click", () => done(b.dataset.v)))
  );
  if (r === "task") openInSidebar(uid, false);
  if (r === "around") openContextInSidebar(uid, parts);
}

/* --------------------------------------------- Process mode (experimental)
 * Work through Triage or the Inbox: first by source page (one decision for a whole page), then one task at a time
 * with single-key decisions. Every decision is one undo step. */
async function notATask(uid) {
  const s = getString(uid);
  if (s != null && TODO_RE.test(s)) await updateBlock(uid, s.replace(TODO_RE, ""));
}
/* Laid out in rows: decide its fate / plan it / organize it. */
const PROC_KEYS = {
  d: ["done", "Done"],
  n: ["notask", "No longer needed"],
  s: ["someday", "Someday"],
  t: ["today", "Today"],
  w: ["week", "This week"],
  m: ["month", "This month"],
  p: ["project", "File in project…"],
  u: ["due", "Due date…"],
};
function procQueue(snap) {
  const org = organize(snap);
  const pr = ui.proc;
  let list = pr.source === "inbox" ? org.inbox : org.triage;
  if (pr.page) list = list.filter((t) => t.page === pr.page);
  return list.filter((t) => !pr.seen.has(t.uid));
}
async function procDecide(kind) {
  const snap = snapshot();
  const task = procQueue(snap)[0];
  if (!task) return;
  const uid = task.uid;
  const labels = { done: "done", notask: "no longer needed", someday: "Someday", today: "plan for today", week: "this week", month: "this month", due: "due date", project: "file in project" };
  if (kind === "skip") {
    ui.proc.seen.add(uid);
    return render();
  }
  let fn;
  if (kind === "done") fn = () => setDone(uid, true);
  else if (kind === "notask") fn = () => notATask(uid);
  else if (kind === "someday") fn = () => setSomeday(uid, true);
  else if (kind === "today") fn = () => planForDay(uid, today());
  else if (kind === "week") fn = () => place({ taskUid: uid }, { kind: "pool", title: weekTitle(today()) });
  else if (kind === "month") fn = () => place({ taskUid: uid }, { kind: "pool", title: monthTitle(today()) });
  else if (kind === "due") {
    const d = await pickDate("Due date", false, snapshot().taskMap[uid]?.due);
    if (!d) return;
    fn = () => setDue(uid, d);
  } else if (kind === "project") {
    const node = await pickNode(organize(snap));
    if (node === undefined) return;
    fn = () => setProject(uid, node);
  }
  ui.proc.seen.add(uid); // planned or dated Inbox tasks stay in the Inbox, so move past them explicitly
  await act(fn, `${labels[kind]} (Process)`);
  undoStack[undoStack.length - 1] && (undoStack[undoStack.length - 1].procUid = uid);
}
async function procGroup(page, kind) {
  const org = organize(snapshot());
  const list = (ui.proc.source === "inbox" ? org.inbox : org.triage).filter((t) => t.page === page);
  if (!list.length) return;
  const label = { someday: "Someday", done: "done", notask: "no longer needed" }[kind];
  if (!(await confirmBox(`Mark all ${list.length} task${list.length === 1 ? "" : "s"} from "${page}" as ${label}?`, "Yes"))) return;
  await act(async () => {
    for (const t of list) {
      if (kind === "someday") await setSomeday(t.uid, true);
      if (kind === "done") await setDone(t.uid, true);
      if (kind === "notask") await notATask(t.uid);
    }
  }, `${list.length} tasks → ${label}`);
}
function viewProcess(snap) {
  const org = organize(snap);
  const pr = ui.proc;
  const all = pr.source === "inbox" ? org.inbox : org.triage;
  const srcName = pr.source === "inbox" ? "Inbox" : "Triage";
  const switcher = `<div class="rp-seg rp-seg-sm"><button class="rp-pill ${pr.source === "triage" ? "rp-on" : ""}" data-proc="src:triage">Triage ${org.triage.length}</button><button class="rp-pill ${pr.source === "inbox" ? "rp-on" : ""}" data-proc="src:inbox">Inbox ${org.inbox.length}</button></div>`;
  if (pr.mode === "groups") {
    const groups = {};
    for (const t of all) (groups[t.page] = groups[t.page] || []).push(t);
    const rows = Object.entries(groups)
      .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))
      .map(
        ([page, ts]) => `<div class="rp-pgroup">
          <div class="rp-pghead"><span class="rp-pgname">${esc(page)}</span><span class="rp-count">${ts.length} task${ts.length === 1 ? "" : "s"}</span>
            <span style="flex:1"></span>
            <button class="rp-pill rp-tiny" data-proc="one:${esc(page)}">Go through these</button>
            <button class="rp-pill rp-tiny" data-proc="all-someday:${esc(page)}">All → Someday</button>
            <button class="rp-pill rp-tiny" data-proc="all-notask:${esc(page)}">None needed anymore</button>
            <button class="rp-pill rp-tiny" data-proc="all-done:${esc(page)}">All done</button></div>
          <div class="rp-pgtasks">${ts.slice(0, 4).map((t) => `<div class="rp-pgtask">${esc(plain(t.raw))}</div>`).join("")}${ts.length > 4 ? `<div class="rp-pgtask rp-pgmore">+ ${ts.length - 4} more</div>` : ""}</div>
        </div>`
      )
      .join("");
    return `<div class="rp-single rp-process">
      <div class="rp-tools">${switcher}<span class="rp-hint">Grouped by the page each task was written on. Clear whole pages first, then go one by one.</span>
        <span style="flex:1"></span><button class="rp-pill rp-primary" data-proc="one:" ${all.length ? "" : "disabled"}>Go through all ${all.length}, one by one →</button></div>
      <div class="rp-scroll" data-scroll="proc">${rows || `<div class="rp-pdone">${srcName} is empty. Nicely done.</div>`}</div></div>`;
  }
  const queue = procQueue(snap);
  const total = queue.length + pr.seen.size;
  const task = queue[0];
  const back = `<button class="rp-pill rp-tiny" data-proc="groups">← Pages</button>`;
  if (!task)
    return `<div class="rp-single rp-process"><div class="rp-tools">${back}${switcher}</div>
      <div class="rp-pdone">${pr.page ? `Done with “${esc(pr.page)}”.` : `${srcName} is clear.`} <button class="rp-pill" data-proc="groups">Back to pages</button></div></div>`;
  const parts = contextParts(task.uid);
  const done = pr.seen.size;
  const btns = Object.entries(PROC_KEYS)
    .map(([k, [kind, label]]) => `<button class="rp-pkey" data-proc="do:${kind}"><kbd>${k.toUpperCase()}</kbd>${label}</button>`)
    .join("");
  return `<div class="rp-single rp-process">
    <div class="rp-tools">${back}${switcher}<span class="rp-hint">${pr.page ? `From “${esc(pr.page)}” · ` : ""}${done + 1} of ${total}</span>
      <div class="rp-pbar"><i style="width:${Math.round((done / Math.max(1, total)) * 100)}%"></i></div></div>
    <div class="rp-scroll" data-scroll="proc"><div class="rp-pcard">
      <div class="rp-ptitle">${esc(plain(task.raw))}</div>
      <div class="rp-pmeta">Written ${task.created ? new Date(task.created).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : ""} on ${esc(task.page)}</div>
      <div class="rp-pctx">${parts.html}<button class="rp-link" data-proc="sidebar">Open with surroundings in sidebar</button></div>
      <div class="rp-pkeys">${btns}<button class="rp-pkey rp-pskip" data-proc="do:skip"><kbd>→</kbd>Skip <span class="rp-hint">(or Tab)</span></button></div>
      <div class="rp-hint">⌘Z undoes the last decision.</div>
    </div></div></div>`;
}

/* Schedule grid: drag to create, drag to move, drag the bottom edge to resize, click to edit. */
const snap15 = (m) => Math.round(m / 15) * 15;
function onPointerDown(e) {
  if (ui.view !== "schedule" || e.button !== 0) return;
  const col = e.target.closest(".rp-scol");
  if (!col) return;
  const tb = e.target.closest(".rp-tb[data-tb]");
  e.preventDefault();
  const startMin = dayStartHour() * 60;
  const endMin = dayEndHour() * 60;
  const y0 = e.clientY;
  let moved = false;
  let onMove;
  let onUp;
  if (tb) {
    const mode = e.target.classList.contains("rp-tbresize") ? "resize" : "move";
    const s0 = +tb.dataset.start;
    const e0 = +tb.dataset.end;
    let s1 = s0;
    let e1 = e0;
    let toDate = tb.dataset.date;
    tb.classList.add("rp-dragging");
    onMove = (ev) => {
      const dy = (ev.clientY - y0) / PPM;
      if (Math.abs(ev.clientY - y0) > 3 || Math.abs(ev.clientX - e.clientX) > 3) moved = true;
      if (mode === "resize") {
        e1 = Math.min(endMin, Math.max(s0 + 15, snap15(e0 + dy)));
        tb.style.height = `${(e1 - s0) * PPM}px`;
      } else {
        const len = e0 - s0;
        s1 = Math.max(startMin, Math.min(endMin - len, snap15(s0 + dy)));
        e1 = s1 + len;
        tb.style.top = `${(s1 - startMin) * PPM}px`;
        const over = document.elementsFromPoint(ev.clientX, ev.clientY).find((x) => x.classList && x.classList.contains("rp-scol"));
        if (over && over.dataset.scol !== toDate) {
          over.appendChild(tb);
          toDate = over.dataset.scol;
        }
      }
      tb.querySelector(".rp-tbtime").textContent = tmRange(s1, e1);
    };
    onUp = () => {
      tb.classList.remove("rp-dragging");
      if (!moved) return editTimeBlock(tb.dataset.tb, parseYmd(tb.dataset.date));
      const name = parseBlock(getString(tb.dataset.tb)).name;
      act(() => updateTimeBlock(tb.dataset.tb, parseYmd(tb.dataset.date), parseYmd(toDate), s1, e1, name), "move time block");
    };
  } else {
    const rect = col.getBoundingClientRect();
    const at = (y) => Math.max(startMin, Math.min(endMin, snap15((y - rect.top) / PPM + startMin)));
    const m0 = Math.max(startMin, Math.min(endMin, Math.floor(((y0 - rect.top) / PPM + startMin) / 15) * 15));
    let m1 = m0 + 60;
    const ghost = document.createElement("div");
    ghost.className = "rp-tb rp-newtb";
    col.appendChild(ghost);
    const draw = () => {
      const a = Math.min(m0, m1);
      const b = Math.max(m0, m1);
      ghost.style.top = `${(a - startMin) * PPM}px`;
      ghost.style.height = `${(b - a) * PPM}px`;
      ghost.innerHTML = `<div class="rp-tbtime">${tmRange(a, b)}</div>`;
    };
    draw();
    onMove = (ev) => {
      if (Math.abs(ev.clientY - y0) > 4) moved = true;
      if (moved) {
        m1 = at(ev.clientY);
        if (m1 === m0) m1 = m0 + 15;
        draw();
      }
    };
    onUp = async () => {
      const a = Math.min(m0, m1);
      const b = Math.max(m0, m1);
      const name = await promptBox(`New block, ${tmRange(a, b)}`, "e.g. Deep work, Emails, Reading");
      ghost.remove();
      if (name) act(() => createTimeBlock(parseYmd(col.dataset.scol), a, b, name), "add time block");
    };
  }
  const move = (ev) => onMove(ev);
  const up = () => {
    document.removeEventListener("pointermove", move);
    document.removeEventListener("pointerup", up);
    onUp();
  };
  document.addEventListener("pointermove", move);
  document.addEventListener("pointerup", up);
}

function millerKey(e) {
  if (ui.view !== "master" || ui.masterMode === "due") return false;
  if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) return false;
  const org = organize(snapshot());
  if (!org.tree) return false;
  const keys = [null, ...ui.mpath];
  const c = Math.min(ui.mcol, keys.length - 1);
  const items = columnItems(org, keys[c]);
  const idx = items.findIndex((it) => it.key === ui.mpath[c]);
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    const ni = Math.max(0, Math.min(items.length - 1, idx + (e.key === "ArrowDown" ? 1 : -1)));
    if (items[ni]) ui.mpath = [...ui.mpath.slice(0, c), items[ni].key];
  } else if (e.key === "ArrowRight") {
    const cur = ui.mpath[c];
    if (cur && !cur.startsWith("t:")) {
      const next = columnItems(org, cur);
      if (next.length) {
        ui.mpath = [...ui.mpath.slice(0, c + 1), next[0].key];
        ui.mcol = c + 1;
      }
    } else if (!cur && items[0]) ui.mpath = [items[0].key];
  } else if (e.key === "ArrowLeft" && c > 0) {
    ui.mpath = ui.mpath.slice(0, c);
    ui.mcol = c - 1;
  }
  render();
  return true;
}

/* Master list keys, caught at the window (like Process mode) so they work wherever focus is and before Roam takes them:
 * arrows move, N adds a task, P a project, I a milestone, C a category, in whatever you're looking at. */
function addKey(e) {
  const kind = { n: "task", p: "project", i: "milestone", c: "category" }[e.key.toLowerCase()];
  if (!kind) return false;
  const org = organize(snapshot());
  // The deepest selected container (category, project, Inbox, Someday): its column is where the new item goes.
  let c = 0;
  let key = null;
  ui.mpath.forEach((k, i) => {
    if (!k.startsWith("t:")) {
      c = i + 1;
      key = k;
    }
  });
  const node = key && key.startsWith("n:") ? org.tree?.nodes[key.slice(2)] : null;
  const ok =
    kind === "category" ? true
    : kind === "task" ? key && (key.startsWith("n:") || key === "s:inbox" || key === "s:someday")
    : kind === "project" ? node && node.type === "category"
    : node && node.type !== "category";
  if (!ok) return false;
  ui.adding = kind === "category" ? { col: 0, kind } : { col: c, kind };
  render();
  return true;
}
/* One key per view, anywhere in the planner (not while typing). Triage's one-by-one keys come first while you triage. */
const VIEW_KEYS = { l: "master", m: "months", w: "weeks", s: "schedule", d: "days", t: "day" };
const VIEW_KEY_OF = Object.fromEntries(Object.entries(VIEW_KEYS).map(([k, v]) => [v, k.toUpperCase()]));
function viewKey(e) {
  if (e.key === "?" && ui.view !== "process") return (showKeys(), true);
  if (e.shiftKey || ui.view === "process") return false;
  const k = e.key.toLowerCase();
  const view = VIEW_KEYS[k];
  if (!view || ui.view === view) return !!view;
  if (view === "weeks") ui.scrollToWeek = ymd(weekStartOf(ui.date));
  ui.view = view;
  ui.adding = null;
  ui.pop = null;
  render();
  return true;
}
/* Every shortcut on one card, with the Guide. */
function showKeys() {
  const k = (...x) => x.map((c) => `<span class="rp-cap">${c}</span>`).join("");
  return modal(
    `<div class="rp-narrow"><div class="rp-modal-title">Shortcuts</div>
     <div class="rp-keys">
       ${TEST ? "" : `<span>${k("⌘", "⇧", "P")}</span><span>Open or close (Ctrl+Shift+P on Windows)</span>`}
       <span>${k("L", "M", "W", "S", "D", "T")}</span><span>Master list, Months, Weeks, Schedule, Days, Today</span>
       <span>${k("N")} ${k("I")}</span><span>New task, new milestone (Master list)</span>
       <span>${k("P")} ${k("C")}</span><span>New project, new category (Master list)</span>
       <span>${k("#")} ${k("@")}</span><span>Tags, and people with Collaboration, while typing a task</span>
       <span>${k("⌘", "Z")}</span><span>Undo</span>
       <span>${k("?")}</span><span>This card</span>
     </div>
     <div class="rp-row"><a class="rp-link" href="${REPO_URL}/blob/main/GUIDE.md" target="_blank" rel="noopener">Open the Guide ↗</a><span class="rp-cspace"></span><button data-v="">Close</button></div></div>`,
    (bg, done) => {
      bg.querySelectorAll("button[data-v]").forEach((b) => b.addEventListener("click", () => done()));
      setTimeout(() => bg.querySelector("button[data-v]").focus(), 0); // so Esc closes it
    }
  );
}
function onPanelKeys(e) {
  if (!document.getElementById(PANEL_ID) || document.querySelector(".rp-modal-bg")) return;
  const t = e.target;
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable) return;
  if (t.closest && !t.closest(`#${PANEL_ID}`) && t !== document.body && t !== document.documentElement) return;
  // ⌘Z works even when focus has dropped to the page (after a dialog closes, say).
  if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "z") {
    e.preventDefault();
    e.stopPropagation();
    return undo();
  }
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  let handled = false;
  if (e.key === "Escape") {
    if (ui.pop) {
      ui.pop = null;
      render();
    } else closePanel();
    handled = true;
  } else if (ui.view === "master" && ui.masterMode !== "due") handled = millerKey(e) || addKey(e);
  if (!handled) handled = ADDONS.panelKey.some((f) => f(e));
  if (!handled) handled = viewKey(e);
  if (handled) {
    e.preventDefault();
    e.stopPropagation();
  }
}
/* Right-clicks inside the planner, caught at the window so Roam's own menu doesn't take them. */
function onPanelContextMenu(e) {
  if (!e.target.closest || !e.target.closest(`#${PANEL_ID}`)) return;
  onContextMenu(e);
  if (e.defaultPrevented) e.stopPropagation();
}

/* Process mode keys are caught at the window, before Roam's own shortcuts can take them. */
function onProcKeys(e) {
  if (!document.getElementById(PANEL_ID) || ui.view !== "process" || ui.proc?.mode !== "tasks") return;
  if (document.querySelector(".rp-modal-bg")) return;
  const t = e.target;
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable) return;
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key.toLowerCase();
  const kind = k === "arrowright" || k === "tab" ? "skip" : PROC_KEYS[k] ? PROC_KEYS[k][0] : null;
  if (!kind) return;
  e.preventDefault();
  e.stopPropagation();
  procDecide(kind);
}

async function onKeydown(e) {
  if (e.target.closest(".rp-modal-bg")) return;
  for (const f of ADDONS.keydown) if (f(e)) return;
  if (e.target.classList.contains("rp-madd")) {
    if (e.key === "Escape") {
      e.stopPropagation();
      ui.adding = null;
      return render();
    }
    if (e.key !== "Enter") return;
    const text = e.target.value.trim();
    const kind = e.target.dataset.addkind;
    const key = e.target.dataset.addkey || null;
    ui.adding = null;
    if (!text) return render();
    return act(async () => {
      const org = organize(snapshot());
      const node = key && key.startsWith("n:") ? org.tree.nodes[key.slice(2)] : null;
      if (kind === "category") return createBlock(await ensurePage(projectsTitle()), `[[${text}]]`);
      if ((kind === "project" || kind === "milestone") && node) return createBlock(node.uid, `{{[[TODO]]}} [[${text}]] #${kind}`);
      if (node) return createBlock(await ensurePage(node.title), `{{[[TODO]]}} ${text}`);
      const t = today();
      const uid = gen();
      await createBlock(await addedTasksParent(t), `{{[[TODO]]}} ${text}`, "last", uid);
      if (key === "s:someday") await setSomeday(uid, true);
    });
  }
  if (e.target.classList.contains("rp-add") && e.key === "Enter") {
    const input = e.target;
    const text = input.value.trim();
    if (!text) return;
    input.value = "";
    return act(async () => {
      // New tasks are written on today's daily note, then planned where you typed them.
      const t = today();
      const uid = gen();
      await createBlock(await addedTasksParent(t), `{{[[TODO]]}} ${text}`, "last", uid);
      if (input.dataset.pool) return place({ taskUid: uid }, { kind: "pool", title: input.dataset.pool });
      const d = parseYmd(input.dataset.day);
      if (input.dataset.sec) {
        // Typed into a time block: it goes in that block. Keep the cursor there for the next one.
        ui.refocus = `.rp-secadd[data-day="${input.dataset.day}"][data-sec="${window.CSS.escape(input.dataset.sec)}"]`;
        return place({ taskUid: uid }, { kind: "section", date: d, label: input.dataset.sec });
      }
      const plan = await ensureDayPlan(d);
      const sec = (sameDay(d, t) && sectionForNow(plan)) || plan.sections[0];
      await place({ taskUid: uid }, { kind: "section", date: d, label: sec ? sec.label : null });
    });
  }
  if (e.key === "Escape" && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) {
    e.stopPropagation();
    return closePanel();
  }
  if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === "z" && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) {
    e.preventDefault();
    e.stopPropagation();
    return undo();
  }
}

let filterTimer = null;
function onInput(e) {
  if (e.target.classList.contains("rp-filter")) {
    ui.filter = e.target.value;
    clearTimeout(filterTimer);
    filterTimer = setTimeout(render, 200);
  }
}
function onChange(e) {
  for (const f of ADDONS.change) if (f(e.target)) return;
  if (e.target.matches("[data-setupcat]") && ui.setup) {
    const v = e.target.value.trim();
    if (v) ui.setup.cats[+e.target.dataset.setupcat][0] = v;
    return render();
  }
  if (e.target.matches("[data-setuppage]") && ui.setup) {
    const n = e.target.dataset.setuppage;
    if (e.target.checked) ui.setup.pages.add(n);
    else ui.setup.pages.delete(n);
    return render();
  }

  if (e.target.matches("[data-stfrom], [data-stto]") && e.target.value) {
    const st = (ui.stats = ui.stats || { kind: "custom", anchor: today() });
    st[e.target.matches("[data-stfrom]") ? "from" : "to"] = parseYmd(e.target.value);
    return render();
  }
  if (e.target.matches("[data-tplselect]")) {
    ui.sched.tpl = e.target.value;
    render();
  }
}

function onDragStart(e) {
  const sd = e.target.closest && e.target.closest("[data-setupdrag]");
  if (sd && ui.setup) {
    // Setup: a page you're bringing in, dragged onto the category it belongs to.
    ui.setupDrag = sd.dataset.setupdrag;
    e.dataTransfer.setData("text/plain", ui.setupDrag);
    e.dataTransfer.effectAllowed = "move";
    tiltDragImage(e, sd);
    return;
  }
  const info = cardInfo(e.target);
  if (!info) return;
  e.stopPropagation();
  e.dataTransfer.setData("application/x-rp", JSON.stringify(info));
  e.dataTransfer.setData("text/plain", info.taskUid ? `((${info.taskUid}))` : `[[${info.project}]]`);
  e.dataTransfer.effectAllowed = "copyMove";
  const el = e.target.closest(".rp-card, .rp-proj, .rp-trow, .rp-mitem");
  if (el) {
    tiltDragImage(e, el);
    el.classList.add("rp-dragging");
  }
}
/* What you pick up tilts a little, like a card lifted off the table: a rotated copy becomes the drag image. */
function tiltDragImage(e, el) {
  const root = document.getElementById(PANEL_ID);
  if (!root || !e.dataTransfer.setDragImage) return;
  const r = el.getBoundingClientRect();
  const wrap = document.createElement("div");
  wrap.className = "rp-tiltwrap";
  const copy = el.cloneNode(true);
  copy.classList.add("rp-tilted");
  copy.style.width = `${Math.min(r.width, 420)}px`;
  wrap.appendChild(copy);
  root.appendChild(wrap);
  // Where you grabbed it stays under the pointer (plus the wrapper's padding).
  e.dataTransfer.setDragImage(wrap, Math.min(e.clientX - r.left, 420) + 16, e.clientY - r.top + 16);
  setTimeout(() => wrap.remove(), 0);
}
function onDragOver(e) {
  const sz = ui.setupDrag && e.target.closest("[data-setupdrop]");
  if (sz) {
    e.preventDefault();
    document.querySelectorAll(".rp-over").forEach((x) => x !== sz && x.classList.remove("rp-over"));
    sz.classList.add("rp-over");
    return;
  }
  const z = e.target.closest(".rp-zone[data-kind]");
  if (!z) return;
  e.preventDefault();
  document.querySelectorAll(".rp-over").forEach((x) => x !== z && x.classList.remove("rp-over"));
  z.classList.add("rp-over");
}
function onDragLeave(e) {
  const z = e.target.closest(".rp-zone[data-kind]");
  if (z && !z.contains(e.relatedTarget)) z.classList.remove("rp-over");
}
function onDrop(e) {
  const sz = ui.setupDrag && e.target.closest("[data-setupdrop]");
  if (ui.setupDrag) {
    document.querySelectorAll(".rp-over").forEach((x) => x.classList.remove("rp-over"));
    if (sz && ui.setup) {
      e.preventDefault();
      ui.setup.pages.add(ui.setupDrag);
      ui.setup.place[ui.setupDrag] = +sz.dataset.setupdrop;
    }
    ui.setupDrag = null;
    return render();
  }
  const target = zoneTarget(e.target);
  document.querySelectorAll(".rp-over").forEach((x) => x.classList.remove("rp-over"));
  if (!target) return;
  e.preventDefault();
  let info;
  try {
    info = JSON.parse(e.dataTransfer.getData("application/x-rp"));
  } catch (err) {
    return;
  }
  if (target.kind === "pool" && info.kind === "pool" && info.poolTitle === target.title) return;
  if (target.kind === "node" || target.kind === "smart") {
    if (!info.taskUid) return;
    return act(async () => {
      if (target.kind === "smart" && target.smart === "someday") return setSomeday(info.taskUid, true);
      await setSomeday(info.taskUid, false);
      const tree = getTree();
      return setProject(info.taskUid, target.kind === "node" ? tree.nodes[target.uid] : null);
    });
  }
  // Option/Alt-drag adds another day instead of rescheduling.
  act(() => place({ taskUid: info.taskUid, project: info.project, hours: info.hours, addDay: e.altKey }, target, info), "move");
}

/* --------------------------------------------------------------- panel/life */

function nodeByUid(uid) {
  return organize(snapshot()).tree?.nodes[uid] || null;
}
async function nodeDone(uid) {
  const n = nodeByUid(uid);
  if (!n || !(await confirmNodeDone(n))) return render();
  return act(() => setDone(uid, true), `complete ${n.type}`);
}
async function saveNodeName(n, name) {
  name = name.trim();
  if (!name || name === n.label) return;
  // Renaming a page changes every link to it across the graph: ask first.
  if (nodePage(n) && !(await confirmRenamePage(n, name))) return;
  let ok = true;
  await act(async () => (ok = await renameNode(n, name)), `rename ${n.type}`);
  if (!ok) toast(`There's already a page called “${name.trim()}”`);
}
async function openNodeMenu(uid) {
  if (!nodeByUid(uid)) return;
  const v = await nodeMenu(uid, (x) => nodeChoice(uid, x));
  if (v) await nodeChoice(uid, v);
}
async function nodeChoice(uid, v) {
  const n = nodeByUid(uid);
  if (!n) return;
  for (const f of ADDONS.nodeAct) if (await f(v, n)) return;
  if (v.startsWith("type:")) {
    const type = v.slice(5);
    if (type !== n.type) await act(() => setNodeType(n, type), `make ${type}`);
  } else if (v.startsWith("color:")) {
    await act(() => setNodeAttr(n, "color", v.slice(6) || null), "color");
  } else if (v.startsWith("icon:")) {
    const ic = v.slice(5);
    // Picking the default icon for its type clears the attribute.
    const dflt = n.type === "category" ? "folder" : n.type === "milestone" ? "milestone" : "flag";
    await act(() => setNodeAttr(n, "icon", ic === dflt ? null : ic), "icon");
  } else if (v === "goal") {
    const r = await pickGoal(`Time goal for “${n.label}”`, { goal: n.goal, limit: n.limit });
    if (r)
      await act(async () => {
        await setNodeAttr(n, "goal", r.goal ? goalText(r.goal) : null);
        await setNodeAttr(nodeByUid(n.uid) || n, "limit", r.limit ? goalText(r.limit) : null);
      }, "time goal");
  } else if (v.startsWith("days:")) {
    await act(() => setNodeAttr(n, "days", v === "days:every" ? "every day" : v === "days:wd" ? "weekdays" : null), "days that count");
  } else if (v === "plan") {
    const w = await planPicker(null, snapshot(), n);
    if (!w) return;
    const p = nodePlanState(n, snapshot());
    const t = today();
    const futurePools = () => {
      const out = [];
      for (const y of new Set([t.getFullYear(), t.getFullYear() + 1]))
        for (const c of yearIndex(y).containers) {
          if (keyStart(c.key) < (c.key.startsWith("m:") ? new Date(t.getFullYear(), t.getMonth(), 1) : weekStartOf(t))) continue;
          out.push(...getPool(c.key).filter((e) => e.project && e.project.toLowerCase() === n.title.toLowerCase()).map((e) => ({ ...e, key: c.key })));
        }
      return out;
    };
    if (w === "clear") return act(async () => { for (const e of futurePools()) await deleteBlock(e.uid); }, "unplan");
    const [level, ds] = w.split(":");
    const date = parseYmd(ds);
    const title = level === "week" ? weekTitle(weekStartOf(date)) : monthTitle(date);
    const on = (level === "week" ? p.weeks : p.months).some((x) => sameDay(x, level === "week" ? weekStartOf(date) : new Date(date.getFullYear(), date.getMonth(), 1)));
    if (on) return act(async () => { for (const e of futurePools().filter((e) => e.key === title)) await deleteBlock(e.uid); }, `take off a ${level}`);
    return act(() => place({ project: n.title }, { kind: "pool", title }), `plan for a ${level}`);
  } else if (v === "due") {
    const date = await pickDate(`Due date for “${n.label}”`, true, n.due);
    if (date !== undefined) await act(() => setNodeDue(n, date), "due date");
  } else if (v === "done") return nodeDone(uid);
  else if (v === "open") openInSidebar(uid, false);
  else if (v.startsWith("rename:")) await saveNodeName(n, v.slice(7));
  else if (v === "delete") {
    if (await confirmDeleteNode(n)) await act(() => deleteBlock(uid), `delete ${n.type}`);
  }
}
function onContextMenu(e) {
  if (e.target.closest("input,textarea")) return;
  const task = e.target.closest("[data-task]");
  if (task && task.dataset.task && !e.target.closest(".rp-pop")) {
    // Right-click any task: its details, the same panel as in the Master list.
    e.preventDefault();
    ui.pop = task.dataset.task;
    return render();
  }
  const el = e.target.closest("[data-node]");
  if (!el) return;
  e.preventDefault();
  openNodeMenu(el.dataset.node);
}

/* Tab tooltips wait 1.5s the first time; once one has shown, moving along the tabs shows each at once. */
let tipTimer = null;
function onTipHover(e) {
  const tabs = e.target.closest && e.target.closest(".rp-viewtabs");
  if (tabs) {
    if (!tabs.classList.contains("rp-tipwarm") && !tipTimer) tipTimer = setTimeout(() => tabs.classList.add("rp-tipwarm"), 1500);
    return;
  }
  clearTimeout(tipTimer);
  tipTimer = null;
  document.querySelector(`#${PANEL_ID} .rp-viewtabs`)?.classList.remove("rp-tipwarm");
}
function openPanel(view) {
  if (view) {
    ui.view = view;
    ui.date = today();
    if (view === "weeks") ui.scrollToWeek = ymd(weekStartOf(today()));
  }
  let root = document.getElementById(PANEL_ID);
  if (!root) {
    root = document.createElement("div");
    root.lang = document.documentElement.lang || "en"; // lets long words hyphenate in narrow columns
    root.id = PANEL_ID;
    root.innerHTML = `<div class="rp-panel"></div>`;
    root.addEventListener("mousedown", (e) => e.target === root && closePanel());
    root.addEventListener("click", onClick);
    root.addEventListener("mouseover", onTipHover);
    window.addEventListener("contextmenu", onPanelContextMenu, true);
    root.addEventListener("keydown", onKeydown);
    root.addEventListener("input", onInput);
    root.addEventListener("input", acInput);
    root.addEventListener("change", onChange);
    root.addEventListener("pointerdown", onPointerDown);
    root.addEventListener("dragstart", onDragStart);
    root.addEventListener("dragover", onDragOver);
    root.addEventListener("dragleave", onDragLeave);
    root.addEventListener("drop", onDrop);
    root.addEventListener("dragend", () => ((ui.setupDrag = null), root.querySelectorAll(".rp-dragging,.rp-over").forEach((x) => x.classList.remove("rp-dragging", "rp-over"))));
    document.body.appendChild(root);
    window.addEventListener("keydown", acKey, true); // first, so picking a suggestion doesn't also submit the field
    window.addEventListener("keydown", onProcKeys, true);
    window.addEventListener("keydown", onPanelKeys, true);
  }
  root.tabIndex = -1;
  // Fresh data on open, one render; again only if the Projects page needed its type tags.
  invalidate();
  render();
  ensureTypeTags().then((changed) => {
    if (!changed) return;
    invalidate();
    render();
  });
  root.focus();
  fitBesideSidebar();
  const sb = document.getElementById("right-sidebar");
  if (sb && window.ResizeObserver) {
    ui.sbObserver?.disconnect();
    ui.sbObserver = new ResizeObserver(fitBesideSidebar);
    ui.sbObserver.observe(sb);
  }
  clearInterval(tickTimer);
  tickTimer = setInterval(() => {
    const r = document.getElementById(PANEL_ID);
    if (r && !document.querySelector(".rp-modal-bg")) {
      invalidate();
      render();
    }
  }, 60000);
}
/* Autocomplete in task text: # offers the tags on the Tags page, and a lab can add its own
 * trigger (Collaboration: @ for people). Arrows move, Enter or Tab picks, Escape closes. */
const AC_FIELDS = ".rp-add, .rp-madd, .rp-edit";
let ac = null;
function acSources() {
  const tags = knownTags().map((n) => ({ label: n, chip: tagChip(n, true), insert: /^[\w\-/]+$/.test(n) ? `#${n}` : `#[[${n}]]` }));
  return [{ trigger: "#", items: () => tags }, ...ADDONS.mentions.map((f) => f()).filter(Boolean)];
}
function acClose() {
  ac?.box.remove();
  ac = null;
}
function acDraw() {
  const { box, list, sel } = ac;
  box.innerHTML = list
    .map((x, i) => `<button type="button" class="rp-acitem ${i === sel ? "rp-on" : ""}" data-aci="${i}">${x.chip || `<span class="rp-aclab">${ac.trigger}${esc(x.label)}</span>`}${x.note ? `<small>${esc(x.note)}</small>` : ""}</button>`)
    .join("");
}
function acInput(e) {
  const el = e.target;
  if (!el.matches || !el.matches(AC_FIELDS)) return;
  const before = el.value.slice(0, el.selectionStart);
  const src = acSources().find((x) => new RegExp(`(^|\\s)${reEsc(x.trigger)}(?:\\[\\[)?([^\\s\\[\\]#@]*)$`).test(before));
  if (!src) return acClose();
  const m = before.match(new RegExp(`(^|\\s)${reEsc(src.trigger)}(?:\\[\\[)?([^\\s\\[\\]#@]*)$`));
  const q = m[2].toLowerCase();
  const all = src.items();
  const list = [...all.filter((x) => x.label.toLowerCase().startsWith(q)), ...all.filter((x) => !x.label.toLowerCase().startsWith(q) && x.label.toLowerCase().includes(q))].slice(0, 8);
  if (!list.length) return acClose();
  if (!ac || ac.el !== el) {
    acClose();
    const box = document.createElement("div");
    box.className = "rp-ac";
    box.addEventListener("mousedown", (ev) => {
      ev.preventDefault(); // keep the focus in the field
      const b = ev.target.closest("[data-aci]");
      if (b) acPick(+b.dataset.aci);
    });
    document.body.appendChild(box);
    ac = { el, box };
    el.addEventListener("blur", acClose, { once: true });
  }
  Object.assign(ac, { list, sel: 0, start: before.length - m[0].length + m[1].length, trigger: src.trigger });
  const r = el.getBoundingClientRect();
  const below = r.bottom + 220 < window.innerHeight;
  Object.assign(ac.box.style, { left: `${Math.round(r.left)}px`, top: below ? `${Math.round(r.bottom + 4)}px` : "", bottom: below ? "" : `${Math.round(window.innerHeight - r.top + 4)}px` });
  acDraw();
}
function acPick(i) {
  const x = ac && ac.list[i];
  if (!x) return;
  const el = ac.el;
  const end = el.selectionStart;
  const text = `${x.insert} `;
  el.value = el.value.slice(0, ac.start) + text + el.value.slice(end);
  const at = ac.start + text.length;
  el.setSelectionRange(at, at);
  acClose();
  el.dispatchEvent(new Event("input", { bubbles: true }));
}
function acKey(e) {
  if (!ac || e.target !== ac.el) return;
  const k = e.key;
  if (k === "ArrowDown" || k === "ArrowUp") ac.sel = (ac.sel + (k === "ArrowDown" ? 1 : ac.list.length - 1)) % ac.list.length;
  else if (k === "Enter" || k === "Tab") acPick(ac.sel);
  else if (k === "Escape") acClose();
  else return;
  e.preventDefault();
  e.stopImmediatePropagation();
  if (ac) acDraw();
}
function closePanel() {
  clearInterval(tickTimer);
  acClose();
  window.removeEventListener("keydown", acKey, true);
  window.removeEventListener("keydown", onProcKeys, true);
  window.removeEventListener("keydown", onPanelKeys, true);
  window.removeEventListener("contextmenu", onPanelContextMenu, true);
  ui.sbObserver?.disconnect();
  document.getElementById(PANEL_ID)?.remove();
  refreshFloatTimer();
}
const togglePanel = (view) => (document.getElementById(PANEL_ID) ? closePanel() : openPanel(view));

async function ensureTodo(uid) {
  const s = getString(uid);
  if (s != null && !TODO_RE.test(s) && !DONE_RE.test(s)) await updateBlock(uid, `{{[[TODO]]}} ${s}`);
}
const blockCommands = [
  [`${APP}: Plan for today`, async (uid) => planForDay(uid, today())],
  [`${APP}: Plan for tomorrow`, async (uid) => planForDay(uid, addDays(today(), 1))],
  [
    `${APP}: Plan for a day…`,
    async (uid) => {
      const d = await pickDate("Plan for which day?", false);
      if (d) await planForDay(uid, d);
    },
  ],
  [`${APP}: Add to this week`, async (uid) => place({ taskUid: uid }, { kind: "pool", title: weekTitle(today()) })],
  [`${APP}: Add to this month`, async (uid) => place({ taskUid: uid }, { kind: "pool", title: monthTitle(today()) })],
  [
    `${APP}: Set due date…`,
    async (uid) => {
      const d = await pickDate("Due date", true, snapshot().taskMap[uid]?.due);
      if (d !== undefined) await setDue(uid, d);
    },
  ],
  [
    `${APP}: Move to project…`,
    async (uid) => {
      const node = await pickNode(organize(snapshot()));
      if (node !== undefined) await setProject(uid, node);
    },
  ],
];

const TOPBAR_SVG = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6.5l2 2 3.5-3.5"/><path d="M3 16.5l2 2 3.5-3.5"/><path d="M12 7h9"/><path d="M12 17h9"/><path d="M12 12h6"/></svg>`;

function refreshStyle() {
  const s = document.getElementById(STYLE_ID);
  if (s) s.textContent = CSS + ADDONS.css.join("");
}
function addStyle() {
  if (!document.getElementById(STYLE_ID)) {
    const s = document.createElement("style");
    s.id = STYLE_ID;
    s.textContent = CSS + ADDONS.css.join("");
    document.head.appendChild(s);
  }
  if (!document.getElementById(STYLE_ID + "-font")) {
    const l = document.createElement("link");
    l.id = STYLE_ID + "-font";
    l.rel = "stylesheet";
    l.href = FONT_HREF;
    document.head.appendChild(l);
  }
}
/* Optional link in Roam's left sidebar, under Daily Notes / Graph Overview / All Pages. */
const SIDEBAR_ID = TEST ? "rp-sidebar-link-test" : "rp-sidebar-link";
let sidebarObserver = null;
function addSidebarLink() {
  const existing = document.getElementById(SIDEBAR_ID);
  if (setting("sidebarLink", true) === false) {
    existing?.remove();
    return;
  }
  if (existing) return;
  const items = [...document.querySelectorAll(".roam-sidebar-content .log-button, .log-button")];
  const anchor = items.find((x) => /all pages/i.test(x.textContent)) || items[items.length - 1];
  if (!anchor) return;
  const el = document.createElement("div");
  el.id = SIDEBAR_ID;
  el.className = anchor.className;
  el.innerHTML = `<span class="rp-sbicon">${TOPBAR_SVG}</span><span>Block &amp; Conquer</span>`;
  el.addEventListener("click", () => openPanel(ui.view || "day"));
  anchor.insertAdjacentElement("afterend", el);
}
function watchSidebar() {
  addSidebarLink();
  let queued = false;
  sidebarObserver = new MutationObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      addSidebarLink();
    });
  });
  sidebarObserver.observe(document.body, { childList: true, subtree: true });
}

function addTopbarButton() {
  if (document.getElementById(TOPBAR_ID)) return;
  const bar = document.querySelector(".rm-topbar");
  if (!bar) return;
  const b = document.createElement("span");
  b.id = TOPBAR_ID;
  b.className = "bp3-button bp3-minimal bp3-small rp-topbtn";
  b.title = APP;
  b.innerHTML = TOPBAR_SVG;
  b.addEventListener("click", () => togglePanel());
  // Sit just before Roam's daily-notes / "more" icons when they can be found.
  const cal = bar.querySelector(".bp3-icon-calendar");
  const anchor = cal && (cal.closest(".bp3-popover-wrapper") || cal.closest(".bp3-popover-target") || cal.closest(".bp3-button") || cal);
  if (anchor && anchor.parentElement) anchor.parentElement.insertBefore(b, anchor);
  else bar.appendChild(b);
}

function onload({ extensionAPI }) {
  extAPI = extensionAPI;
  // Switches that default to on: store it (read back from memory until Roam has it, so the panel shows them on).
  for (const k of ["ttMirror", "sidebarLink", "showCalendar"]) if (extensionAPI.settings.get(k) === undefined) setSetting(k, true);
  createSettingsPanel();
  addStyle();
  for (const k of Object.keys(LABS)) if (labsOn(k)) labStart(k);
  addTopbarButton();
  watchSidebar();
  document.addEventListener("input", onRoamEdit, true);
  document.addEventListener("mouseup", onRoamEdit, true);
  document.addEventListener("keyup", onRoamEdit, true);
  refreshFloatTimer();
  floatTimer = setInterval(refreshFloatTimer, 30000);
  watchProjectsPage();
  scheduleTTSync(3000);
  // Timers started or stopped from Roam itself (Time Tracker) show up within a couple of seconds.
  try {
    floatPull = () => setTimeout(refreshFloatTimer, 300);
    api().data.addPullWatch && dayPlanWatch();
  } catch (e) {}
  // Better Tasks may load after us; pick up its configured attribute names once it's there.
  loadBTNames();
  setTimeout(loadBTNames, 3000);
  const cmd = (label, callback) => extensionAPI.ui.commandPalette.addCommand({ label, callback });
  // Cmd-Shift-P (Ctrl-Shift-P on Windows) by default; change it in Roam's Hotkeys settings.
  extensionAPI.ui.commandPalette.addCommand({ label: `${APP}: Open`, ...(TEST ? {} : { "default-hotkey": "defmod-shift-p" }), callback: () => togglePanel() });
  cmd(`${APP}: Days of this week`, () => openPanel("days"));
  cmd(`${APP}: Weeks`, () => openPanel("weeks"));
  cmd(`${APP}: Months`, () => openPanel("months"));
  cmd(`${APP}: Schedule (time blocks)`, () => openPanel("schedule"));
  cmd(`${APP}: Master list`, () => openPanel("master"));
  cmd(`${APP}: Stats`, () => openPanel("stats"));
  // Time tracking without opening the planner: on the block you're in, or stop whatever's running.
  extensionAPI.ui.commandPalette.addCommand({
    label: `${APP}: Start or stop the timer`,
    "default-hotkey": "alt-shift-t",
    callback: async () => {
      const f = api().ui.getFocusedBlock();
      const uid = f && f["block-uid"];
      const snap = snapshot();
      if (!uid) {
        if (!snap.running) return toast("Click into a task first, then start its timer.");
        await act(() => stopSession(snap.running.open), "stop timer");
        return toast("Timer stopped");
      }
      let res;
      await act(async () => (res = await toggleTimerOn(uid)), "timer");
      toast(res === "stopped" ? "Timer stopped" : res === "started" ? "Timer started (planned for today if it wasn't)" : "Couldn't start a timer here");
    },
  });
  api().ui.blockContextMenu.addCommand({
    label: `${APP}: Start or stop the timer`,
    callback: async (ctx) => {
      let res;
      await act(async () => (res = await toggleTimerOn(ctx["block-uid"])), "timer");
      toast(res === "stopped" ? "Timer stopped" : "Timer started");
    },
  });
  for (const [label, fn] of blockCommands) {
    cmd(label, async () => {
      const f = api().ui.getFocusedBlock();
      const uid = f && f["block-uid"];
      if (!uid) return;
      await ensureTodo(uid);
      await fn(uid);
    });
    api().ui.blockContextMenu.addCommand({
      label,
      callback: async (ctx) => {
        await ensureTodo(ctx["block-uid"]);
        await fn(ctx["block-uid"]);
      },
    });
  }
}

let floatTimer = null;
let floatPull = null;
let floatWatched = [];
/* Edits made straight on the Projects page (not through the planner) also update the mirror. */
let projWatch = null;
function watchProjectsPage() {
  try {
    if (projWatch) api().data.removePullWatch(...projWatch);
    const pattern = "[:block/string {:block/children ...}]";
    const id = `[:node/title "${projectsTitle().replace(/"/g, '\\"')}"]`;
    const cb = () => scheduleTTSync();
    api().data.addPullWatch(pattern, id, cb);
    projWatch = [pattern, id, cb];
  } catch (e) {}
}
function dayPlanWatch() {
  // Watch today's daily note for timer blocks being added or closed.
  const uid = api().util.dateToPageUid(today());
  const pattern = "[:block/children {:block/children {:block/children {:block/children [:block/string]}}}]";
  const id = `[:block/uid "${uid}"]`;
  api().data.addPullWatch(pattern, id, floatPull);
  floatWatched.push([pattern, id]);
}
function onRoamEdit(e) {
  if (!e.target.closest || !e.target.closest(`#${PANEL_ID}, .rp-modal-bg, #${FLOAT_ID}`)) invalidate();
}
function stopProjectsWatch() {
  try {
    if (projWatch) api().data.removePullWatch(...projWatch);
  } catch (e) {}
  projWatch = null;
  clearTimeout(ttTimer);
}
/* The Settings panel: one full-width row that draws its own collapsible groups (like Roam Studio), with Roam's own
 * React and Blueprint classes. Rows use Roam's settings format (switch, select, input, button). Add-on rows can carry
 * "when" (show it only while that's true, e.g. its lab is on); call refreshSettings() when that changes. */
const settingsListeners = new Set();
function refreshSettings() {
  for (const f of [...settingsListeners]) f();
}
function settingsGroups() {
  const general = [
    {
      id: "version",
      name: `Installed version: ${VERSION}`,
      action: { type: "button", content: "What's new", onClick: () => window.open(`${REPO_URL}/blob/main/CHANGELOG.md`, "_blank") },
    },
    { id: "weekStart", name: "Week starts on", action: { type: "select", items: ["Sunday", "Monday"] } },
    { id: "sidebarLink", defaultOn: true, name: "Link in Roam's left sidebar", description: "Adds Block & Conquer under Daily Notes, Graph Overview and All Pages.", action: { type: "switch", onChange: () => setTimeout(addSidebarLink, 0) } },
  ];
  const schedule = [
    { id: "scheduleHours", name: "Schedule hours", description: "When the Schedule view starts and ends, on the 24-hour clock.", action: { type: "input", placeholder: "7 – 22" } },
    { id: "weekendSize", name: "Weekends in Days and Schedule", description: "Saturday and Sunday can take less room than the weekdays.", action: { type: "select", items: ["Narrower", "Same as weekdays"] } },
    {
      id: "showCalendar",
      defaultOn: true,
      name: "Show Google Calendar events",
      description: `On Schedule and Today, read through the Google extension by RoamJS (Roam Depot), which keeps your sign-in and which calendars to show. Nothing is written to your graph.${calApi() ? "" : " The Google extension isn't installed yet."}`,
      action: { type: "switch", onChange: (e) => (e.target.checked ? labStart("calendar") : labStop("calendar"), setTimeout(render, 0)) },
    },
    { id: "defaultSections", name: "Default day sections", description: "Comma-separated. Days with no time blocks (and no default template) start with these. Default: Anytime, for tasks planned for the day but not for a particular time.", action: { type: "input", placeholder: "Anytime" } },
  ];
  const tasks = [
    {
      id: "btMode",
      name: "Better Tasks",
      description: `${btTools() ? "Found it, so" : "Not installed, so"} with Automatic, due dates, projects and Someday are written ${btTools() ? "its way (and planning a day sets its start date)" : "on the task line (due [[date]], #[[Project]], #someday)"}. Tasks written either way are always read.`,
      action: { type: "segmented", items: ["Automatic", "Always", "Never"], onChange: () => setTimeout(() => (invalidate(), refreshSettings(), render()), 0) },
    },
    { id: "ttMirror", defaultOn: true, name: "Mirror projects to Time Tracker", description: "Keeps your categories, projects and milestones as plain-text Time Tracker categories on [[roam/depot/time tracker]], below your own. Requires the Time Tracker extension.", action: { type: "switch", onChange: () => setTimeout(syncTimeTracker, 0) } },
    { id: "breadcrumbs", name: "Show where each task lives", description: "Breadcrumbs on cards in Months, Weeks, Days and Today: the project and milestone, or the full path with its category.", action: { type: "segmented", items: ["Off", "Project", "Full path"], onChange: () => setTimeout(render, 0) } },
    { id: "staleDays", name: "Triage threshold (days)", description: "Tasks untouched this long show up for triage.", action: { type: "input", placeholder: "90" } },
  ];
  const stats = [
    { id: "daysCount", name: "Days that count for goals and pace", description: "Weekdays or every day. A category, project, milestone or roadmap can change it in its ⋯ menu, and what's under it follows.", action: { type: "select", items: ["Weekdays", "Every day"], onChange: () => setTimeout(() => (invalidate(), render()), 0) } },
    { id: "hiddenTags", name: "Tags hidden from Stats", description: "Comma-separated. Hide a tag from Stats with its button there; edit the list here.", action: { type: "input", placeholder: "e.g. later, ref" } }];
  // Each lab: its switch, then its own settings while it's on.
  const lab = Object.values(LABS)
    .filter((h) => h.key !== "calendar")
    .sort((a, b) => a.order - b.order)
    .flatMap((h) => [
      {
        id: `labs_${h.key}`,
        name: `Labs: ${h.name}`,
        description: h.description,
        action: {
          type: "switch",
          onChange: (e) => {
            if (e.target.checked) labStart(h.key);
            else labStop(h.key);
            invalidate();
            refreshSettings();
            setTimeout(render, 0);
          },
        },
      },
      ...(h.on ? h.settings.filter((x) => !x.when || x.when()).map(({ when, ...x }) => x) : []),
    ]);
  return [
    { key: "general", title: "General", rows: general, open: true },
    { key: "schedule", title: "Schedule", rows: schedule, open: true },
    { key: "tasks", title: "Tasks", rows: tasks, open: false },
    { key: "stats", title: "Stats", rows: stats, open: false },
    ...(lab.length ? [{ key: "labs", title: "Labs", note: "Optional, experimental features. Each is off until you turn it on, and its settings show while it's on.", rows: lab, open: true }] : []),
  ];
}
function SettingsPanel() {
  const R = window.React;
  const [, bump] = R.useState(0);
  const ref = R.useRef(null);
  R.useEffect(() => {
    const f = () => bump((v) => v + 1);
    settingsListeners.add(f);
    // Widen Roam's row: hide its empty name column and let the panel take the full width.
    const row = ref.current && ref.current.closest(".rm-settings-panel__section");
    const marked = [];
    if (row) {
      marked.push([row, "rp-set-row"]);
      for (const c of row.children) marked.push([c, c.contains(ref.current) ? "rp-set-host" : "rp-set-hidecol"]);
      for (const [el, cls] of marked) el.classList.add(cls);
    }
    return () => {
      settingsListeners.delete(f);
      for (const [el, cls] of marked) el.classList.remove(cls);
    };
  }, []);
  const open = setting("settingsOpen", {}) || {};
  const h = R.createElement;
  return h(
    "div",
    { className: "rp-set", ref },
    h("style", null, SETTINGS_CSS),
    ...settingsGroups().map((g) => {
      const isOpen = open[g.key] === undefined ? g.open : open[g.key];
      return h(
        "div",
        { key: g.key, className: `rp-set-group${isOpen ? " rp-set-open" : ""}` },
        h(
          "button",
          { className: "bp3-button bp3-minimal bp3-fill rp-set-head", onClick: () => (setSetting("settingsOpen", { ...open, [g.key]: !isOpen }), refreshSettings()) },
          h("span", { className: `bp3-icon bp3-icon-${isOpen ? "chevron-down" : "chevron-right"}` }),
          h("span", { className: "rp-set-title" }, g.title),
          h("span", { className: "rp-set-count bp3-text-muted" }, isOpen ? "" : `${g.rows.length}`)
        ),
        isOpen ? h("div", { className: "rp-set-body" }, g.note ? h("div", { className: "rp-set-note bp3-text-muted" }, g.note) : null, ...g.rows.map((r) => h(SettingRow, { key: r.id, row: r }))) : null
      );
    })
  );
}
function SettingRow({ row }) {
  const R = window.React;
  const h = R.createElement;
  const a = row.action;
  const fire = (target) => a.onChange && a.onChange({ target });
  let control;
  if (a.type === "switch") {
    const on = setting(row.id, !!row.defaultOn) === true;
    control = h(
      "label",
      { className: "bp3-control bp3-switch bp3-align-right rp-set-switch" },
      h("input", { type: "checkbox", checked: on, onChange: (e) => (setSetting(row.id, e.target.checked), fire({ checked: e.target.checked }), refreshSettings()) }),
      h("span", { className: "bp3-control-indicator" })
    );
  } else if (a.type === "select") {
    const v = setting(row.id, a.items[0]);
    control = h(
      "div",
      { className: "bp3-html-select" },
      h("select", { value: v, onChange: (e) => (setSetting(row.id, e.target.value), fire({ value: e.target.value }), refreshSettings()) }, ...a.items.map((x) => h("option", { key: x, value: x }, x))),
      h("span", { className: "bp3-icon bp3-icon-double-caret-vertical" })
    );
  } else if (a.type === "segmented") {
    // Every choice in view at once (Blueprint's button group).
    const v = setting(row.id, a.items[0]);
    control = h(
      "div",
      { className: "bp3-button-group rp-set-seg", role: "group", "aria-label": row.name },
      ...a.items.map((x) => h("button", { key: x, type: "button", className: `bp3-button bp3-small${v === x ? " bp3-active bp3-intent-primary" : ""}`, "aria-pressed": v === x, onClick: () => (setSetting(row.id, x), fire({ value: x }), refreshSettings()) }, x))
    );
  } else if (a.type === "input") {
    control = h(SettingInput, { row });
  } else if (a.type === "button") {
    control = h("button", { className: "bp3-button bp3-small", onClick: a.onClick }, a.content);
  }
  return h(
    "div",
    { className: "rp-set-item" },
    h("div", { className: "rp-set-text" }, h("div", { className: "rp-set-label" }, row.name), row.description ? h("div", { className: "rp-set-desc bp3-text-muted" }, row.description) : null),
    h("div", { className: "rp-set-control" }, control)
  );
}
function SettingInput({ row }) {
  const R = window.React;
  const [v, setV] = R.useState(() => String(setting(row.id, "")));
  return R.createElement("input", {
    className: "bp3-input rp-set-input",
    value: v,
    placeholder: row.action.placeholder || "",
    onChange: (e) => {
      setV(e.target.value);
      setSetting(row.id, e.target.value);
      row.action.onChange && row.action.onChange({ target: { value: e.target.value } });
    },
  });
}
const SETTINGS_CSS = `
.rp-set-row{display:block !important}
.rp-set-hidecol{display:none !important}
.rp-set-host{width:100% !important;max-width:none !important;flex:1 1 auto !important}
.rp-set{display:flex;flex-direction:column;width:100%}
.rp-set-group{border-bottom:1px solid rgba(16,22,26,.15)}
.rp-set-head{display:flex !important;align-items:center;gap:8px;justify-content:flex-start !important;font-weight:600;padding:8px 6px !important}
.rp-set-title{flex:1;text-align:left}
.rp-set-count{font-weight:400;font-size:12px}
.rp-set-body{padding:0 6px 14px 30px}
.rp-set-note{font-size:12px;margin:0 0 6px}
.rp-set-item{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:7px 0}
.rp-set-text{flex:1 1 auto;min-width:0}
.rp-set-label{font-weight:500}
.rp-set-desc{font-size:12px;line-height:16px;margin-top:2px}
.rp-set-control{flex:0 0 auto}
.rp-set-input{width:190px}
.rp-set-switch{margin:0 !important}
.rp-set-seg{flex-wrap:nowrap}
`;
function createSettingsPanel() {
  const R = window.React;
  if (!R) return;
  extAPI.settings.panel.create({
    tabTitle: APP,
    settings: [{ id: "rp-settings", name: "", description: "", action: { type: "reactComponent", component: SettingsPanel } }],
  });
}

function onunload() {
  for (const k of Object.keys(LABS)) labStop(k);
  stopProjectsWatch();
  document.removeEventListener("input", onRoamEdit, true);
  document.removeEventListener("mouseup", onRoamEdit, true);
  document.removeEventListener("keyup", onRoamEdit, true);
  closePanel();
  clearInterval(floatTimer);
  try {
    for (const [p, id] of floatWatched) api().data.removePullWatch(p, id, floatPull);
  } catch (e) {}
  document.getElementById(FLOAT_ID)?.remove();
  for (const [label] of blockCommands) {
    try {
      api().ui.blockContextMenu.removeCommand({ label });
    } catch (e) {}
  }
  document.getElementById(STYLE_ID)?.remove();
  document.getElementById(STYLE_ID + "-font")?.remove();
  document.getElementById(TOPBAR_ID)?.remove();
  sidebarObserver?.disconnect();
  document.getElementById(SIDEBAR_ID)?.remove();
  document.querySelectorAll(".rp-modal-bg").forEach((x) => x.remove());
}

const FONT_HREF = "https://fonts.googleapis.com/css2?family=Big+Shoulders+Display:wght@500;600;700;800&family=Instrument+Sans:wght@400;500;600&display=swap";

const CSS = `
#${PANEL_ID}, .rp-modal-bg, #${FLOAT_ID}, .rp-ac{
  --paper:#F5F6F3; --sheet:#FDFDFB; --sheet-alt:#F1F2F0; --ink:#1C2230; --ink-2:#556072; --ink-3:#8A93A2;
  --rule:#DCE0E6; --wkline:#AEB5C2; --dayline:rgba(28,34,48,.10); --mline:#5F687A; --monthline:#959CA8; --wm:rgba(28,34,48,.03); --dline:rgba(28,34,48,.02); --wm-mon:rgba(28,34,48,.28);
  --chip-hover:#FFFFFF; --accent:#2D4CC2; --accent-soft:rgba(45,76,194,.10); --hl:rgba(255,212,59,.42);
  --warn:#B4452C; --warn-soft:rgba(180,69,44,.10); --amber:#9A6A12; --amber-soft:rgba(232,170,40,.16);
  --shadow:0 10px 30px rgba(28,34,48,.12); --gut:132px;
  --display:"Big Shoulders Display","Arial Narrow","Roboto Condensed",sans-serif;
  --body:"Instrument Sans",ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;
}
@media (prefers-color-scheme: dark){
  #${PANEL_ID}, .rp-modal-bg, #${FLOAT_ID}{
    --paper:#101318; --sheet:#161A21; --sheet-alt:#191E26; --ink:#E6E8EE; --ink-2:#A6AEBB; --ink-3:#6F7786;
    --rule:#2A303A; --wkline:#4B5361; --dayline:rgba(230,232,238,.11); --mline:#8E97A7; --monthline:#6E7685; --wm:rgba(230,232,238,.035); --dline:rgba(230,232,238,.022); --wm-mon:rgba(230,232,238,.30);
    --chip-hover:#1F242D; --accent:#93A6FF; --accent-soft:rgba(147,166,255,.14); --hl:rgba(255,205,60,.28);
    --warn:#F08C74; --warn-soft:rgba(240,140,116,.12); --amber:#E8B85A; --amber-soft:rgba(232,184,90,.14); --shadow:0 10px 30px rgba(0,0,0,.45);
  }
}
#${PANEL_ID}{position:fixed;inset:0;z-index:20;background:rgba(16,19,24,.38);display:flex;align-items:center;justify-content:center;outline:none}
#${PANEL_ID} *{box-sizing:border-box}
#${PANEL_ID} .rp-panel{background:var(--paper);color:var(--ink);font-family:var(--body);font-size:14px;line-height:1.4;width:min(1440px,96vw);height:92vh;border-radius:12px;box-shadow:var(--shadow);display:flex;flex-direction:column;overflow:hidden}
:where(#${PANEL_ID}) button{font:inherit;color:inherit}
#${PANEL_ID} :focus-visible{outline:2px solid var(--accent);outline-offset:2px}
#${PANEL_ID} .rp-add:focus-visible{outline:none}

/* header */
.rp-header{display:flex;flex-direction:column;align-items:stretch;gap:10px;padding:14px 22px 12px;border-bottom:1px solid var(--rule)}
.rp-hrow{display:flex;align-items:center;gap:20px;height:56px;min-width:0}
.rp-hrow .rp-titles{flex:1;min-width:0}
.rp-hrow .rp-big{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rp-titles{display:flex;flex-direction:column;gap:2px;margin-right:auto;min-width:0}
.rp-brand{font-size:11px;font-weight:600;letter-spacing:.14em;text-transform:uppercase;color:var(--ink-3)}
.rp-big{font-family:var(--display);font-weight:700;font-size:40px;line-height:.95;letter-spacing:.01em;margin:0;color:var(--ink)}
.rp-big span{color:var(--ink-3);font-weight:500}
.rp-controls{display:flex;align-items:center;gap:8px;flex-wrap:nowrap;min-height:40px}
.rp-viewtabs{flex:none}
.rp-seg{display:inline-flex;gap:2px;padding:2px;border:1px solid var(--rule);border-radius:999px;background:var(--sheet);margin-right:6px}
.rp-seg .rp-pill{border-color:transparent;background:transparent}
.rp-seg .rp-pill.rp-on{background:var(--ink);color:var(--paper)}
.rp-pill{border:1px solid var(--rule);background:var(--sheet);padding:6px 12px;border-radius:999px;cursor:pointer;font-size:13px;font-weight:500;white-space:nowrap}
.rp-pill:hover{border-color:var(--ink-3)}
.rp-pill.rp-primary{background:var(--ink);color:var(--paper);border-color:var(--ink)}
.rp-pill.rp-icon{width:32px;padding:6px 0;text-align:center}
.rp-pill.rp-tiny{padding:2px 9px;font-size:11.5px}
.rp-runbar{display:flex;align-items:center;gap:8px;max-width:420px;padding:5px 6px 5px 12px;border-radius:999px;background:var(--amber-soft);color:var(--amber);font-size:13px;font-weight:500}
.rp-runtext{overflow:hidden;white-space:nowrap;text-overflow:ellipsis;color:var(--ink)}
.rp-dot{width:8px;height:8px;border-radius:50%;background:var(--amber);flex:none;animation:rp-pulse 1.6s infinite}
@keyframes rp-pulse{50%{opacity:.35}}
.rp-link{background:none;border:none;color:var(--accent);cursor:pointer;padding:0;font-size:13px}
.rp-link:hover{text-decoration:underline}

/* layout */
.rp-body{flex:1;min-height:0;display:flex}
.rp-cols{display:flex;flex:1;min-height:0}
.rp-left{width:320px;flex:none;border-right:1px solid var(--rule);padding:14px 14px 0;display:flex;flex-direction:column;min-height:0;background:var(--paper)}
.rp-right{flex:1;min-width:0;padding:14px 22px}
.rp-single{flex:1;min-width:0;padding:14px 22px 0;display:flex;flex-direction:column;min-height:0}
.rp-scroll{overflow:auto;min-height:0;flex:1}
.rp-colhead{font-size:10.5px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:var(--ink-3);margin:0 0 8px}
.rp-colhead.rp-sub{margin-top:16px}

/* tools */
.rp-tools{display:flex;gap:8px;align-items:center;margin-bottom:10px;flex-wrap:wrap}
.rp-filter{flex:1;min-width:140px;font:inherit;font-size:13px;color:var(--ink);background:var(--sheet);border:1px solid var(--rule);border-radius:999px;padding:6px 12px}
.rp-filter:focus{outline:none;border-color:var(--accent)}
.rp-toggle{display:inline-flex;align-items:center;gap:5px;font-size:12.5px;color:var(--ink-2);cursor:pointer;user-select:none}
.rp-toggle input{accent-color:var(--accent)}
.rp-sidefoot{flex:none;padding:10px 2px 12px;border-top:1px solid var(--rule)}
.rp-count{font-size:11px;font-weight:500;color:var(--ink-3);font-variant-numeric:tabular-nums}
.rp-empty{color:var(--ink-3);font-size:12.5px;padding:4px 6px}

/* task rows */
.rp-card{display:flex;align-items:flex-start;gap:9px;padding:4px 6px;border-radius:6px;border:1px solid transparent;cursor:grab;min-width:0;position:relative}
.rp-card:hover{border-color:var(--rule);background:var(--chip-hover)}
.rp-card.rp-dragging{opacity:.4}
.rp-tiltwrap{position:fixed;top:-2000px;left:0;padding:16px;pointer-events:none;z-index:-1}
.rp-tiltwrap .rp-tilted{transform:rotate(-2deg);background:var(--sheet);border:1px solid var(--rule);border-radius:7px;box-shadow:0 2px 4px rgba(28,34,48,.18),0 1px 1px rgba(28,34,48,.12);opacity:1;max-height:220px;overflow:hidden}
.rp-tiltwrap .rp-tilted .rp-actions{display:none}
.rp-check{appearance:none;-webkit-appearance:none;flex:none;width:15px;height:15px;margin:2px 0 0;border:1.5px solid var(--ink-3);border-radius:4px;background:var(--sheet);cursor:pointer;display:grid;place-content:center}
.rp-check:checked{background:var(--accent);border-color:var(--accent)}
.rp-check:checked::after{content:"";width:7px;height:4px;border:2px solid var(--paper);border-top:0;border-right:0;transform:translateY(-1px) rotate(-45deg)}
.rp-main{flex:1;min-width:0}
.rp-ac{position:fixed;z-index:100000;min-width:200px;max-width:320px;background:var(--sheet);border:1px solid var(--rule);border-radius:8px;box-shadow:0 6px 20px rgba(28,34,48,.16);padding:4px;font-family:var(--body);font-size:13px;color:var(--ink);display:flex;flex-direction:column}
.rp-acitem{display:flex;align-items:center;gap:8px;border:none;background:none;font:inherit;color:inherit;text-align:left;padding:5px 8px;border-radius:6px;cursor:pointer}
.rp-acitem.rp-on{background:var(--accent-soft)}
.rp-acitem .rp-tagchip{margin-left:0;cursor:pointer}
.rp-acitem small{margin-left:auto;color:var(--ink-3);font-size:11px}
.rp-tagchip{display:inline-flex;align-items:center;gap:3px;font:inherit;font-size:11.5px;font-weight:500;line-height:18px;padding:0 7px;margin-left:5px;border:none;border-radius:999px;background:var(--tbg);color:var(--tink);vertical-align:1px;cursor:pointer;white-space:nowrap}
.rp-tagchip:hover{box-shadow:inset 0 0 0 1px var(--tbd)}
.rp-tagico{font-size:11px;line-height:1}
.rp-sttag .rp-tagchip{margin-left:0}
.rp-tagicorow{align-items:center;gap:8px;margin:2px 0 2px}
.rp-iconhead{margin-top:12px}
.rp-tagicoin{width:190px}
.rp-emojis{display:grid;grid-template-columns:repeat(12,1fr);gap:2px;margin:4px 0 10px}
.rp-emojis button{border:none!important;background:none!important;font-size:18px;line-height:1;padding:5px 0!important;border-radius:6px!important;cursor:pointer}
.rp-emojis button:hover,.rp-emojis button.rp-on{background:var(--accent-soft)!important}
.rp-modal-title .rp-tagchip{font-family:var(--body);font-size:14px;line-height:24px;padding:0 10px;margin-left:6px;vertical-align:4px;cursor:default}
.rp-crumbs{font-size:11px;line-height:15px;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rp-crumbs i{font-style:normal;opacity:.6;padding:0 4px}
.rp-crumbhead{padding:6px 6px 0}
.rp-crumbgroup > .rp-crumbhead{margin-bottom:4px}
.rp-crumbgroup{margin-bottom:12px}
.rp-crumbgroup > .rp-card{padding-top:2px;padding-bottom:2px}
.rp-hascrumb{flex-wrap:wrap;row-gap:0;align-content:flex-start}
.rp-hascrumb > .rp-crumbs{flex:0 0 100%;box-sizing:border-box;padding-left:24px;height:15px;margin-bottom:1px}
.rp-text{overflow-wrap:anywhere;hyphens:auto;min-width:0}
.rp-compact .rp-text{font-size:13px}
.rp-card.rp-done .rp-text{text-decoration:line-through;text-decoration-color:var(--ink-3);color:var(--ink-3)}
.rp-meta{display:flex;flex-wrap:wrap;gap:3px 8px;margin-top:1px;font-size:11px;color:var(--ink-3);font-variant-numeric:tabular-nums}
.rp-page{max-width:240px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.rp-chip{white-space:nowrap}
.rp-chip.rp-overdue{color:var(--warn);font-weight:600}
.rp-chip.rp-duetoday{color:var(--amber);font-weight:600}
.rp-chip.rp-plan{color:var(--accent)}
.rp-actions{display:none;gap:2px;position:absolute;right:4px;top:3px;padding:1px 2px;border-radius:6px;background:var(--chip-hover);box-shadow:-10px 0 10px var(--chip-hover)}
.rp-card:hover .rp-actions{display:flex}
.rp-act{border:1px solid transparent;background:none;color:var(--ink-2);padding:1px 6px;border-radius:999px;cursor:pointer;font-size:11.5px;font-weight:500;line-height:1.5}
.rp-act:hover{color:var(--ink);border-color:var(--rule);background:var(--sheet)}
.rp-bulk{margin-left:auto;border-color:var(--rule)}
.rp-timer{flex:none;border:1px solid var(--rule);background:var(--sheet);border-radius:999px;padding:0 9px;height:22px;cursor:pointer;font-size:11px;color:var(--ink-2)}
.rp-timer:hover{border-color:var(--ink-3);color:var(--ink)}
.rp-timer.rp-running{background:var(--amber);border-color:var(--amber);color:var(--paper);font-weight:600}

/* drop zones */
.rp-zone{position:relative}
.rp-zone.rp-over::after{content:"";position:absolute;inset:3px;border:2px dashed var(--accent);border-radius:6px;background:var(--accent-soft);z-index:3;pointer-events:none}
.rp-zone-title{display:flex;align-items:center;gap:6px;font-size:10.5px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:var(--ink-3);padding:0 6px 4px}
.rp-flat{margin-bottom:14px}
.rp-ghost{font-size:9.5px;letter-spacing:.08em;color:var(--ink-3);border:1px solid var(--rule);border-radius:999px;padding:0 6px;font-weight:500}

/* master column groups */
.rp-group{margin-bottom:10px}
.rp-group-title{display:flex;align-items:center;gap:6px;font-size:12px;font-weight:600;color:var(--ink-2);cursor:pointer;padding:4px 6px;user-select:none}

/* master board */
.rp-board{flex:1;min-height:0;display:flex;gap:14px;overflow-x:auto;padding-bottom:14px}
.rp-bcol{flex:1 0 250px;max-width:360px;display:flex;flex-direction:column;min-height:0;background:var(--sheet);border:1px solid var(--rule);border-radius:10px;overflow:hidden}
.rp-bhead{display:flex;align-items:baseline;gap:8px;padding:12px 14px 8px;font-family:var(--display);font-weight:700;font-size:22px;letter-spacing:.01em;border-bottom:1px solid var(--rule)}
.rp-bhead .rp-count{font-family:var(--body);font-size:12px}
.rp-bhead .rp-bulk{font-family:var(--body)}
.rp-bcol-overdue .rp-bhead{color:var(--warn)}
.rp-bcol-today .rp-bhead{color:var(--amber)}
.rp-bcol-someday,.rp-bcol-stale{background:var(--sheet-alt)}
.rp-bbody{padding:8px}
.rp-bcol .rp-card{flex-wrap:wrap}
.rp-bcol .rp-actions{position:static;box-shadow:none;background:none;flex-basis:100%;flex-wrap:wrap;padding:2px 0 0 22px}

/* weeks calendar */
.rp-weeks{padding:0 22px 40px;position:relative}
.rp-dow{position:sticky;top:0;z-index:5;display:grid;grid-template-columns:var(--gut) 1fr;background:var(--paper);border-bottom:1px solid var(--rule);padding-top:10px}
.rp-dow-g{display:flex;justify-content:flex-end;align-items:end;padding:0 14px 6px 0}
.rp-dow-plans{font-size:10.5px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:var(--ink-3);padding:0 16px 6px;align-self:end}
.rp-wrow{display:grid;grid-template-columns:var(--gut) 1fr}
.rp-wrow .rp-gut{box-shadow:inset 0 1.5px 0 var(--wkline)}
.rp-gut{display:flex;flex-direction:column;align-items:flex-end;gap:5px;padding:10px 14px 10px 0;text-align:right}
.rp-wk{display:flex;align-items:baseline;gap:4px;line-height:1}
.rp-wk small{font-size:10px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:var(--ink-3)}
.rp-wk b{font-family:var(--display);font-weight:600;font-size:30px;color:var(--ink-2);font-variant-numeric:tabular-nums}
.rp-strip{display:grid;grid-template-columns:repeat(7,1fr);width:112px;font-size:10px;font-variant-numeric:tabular-nums;color:var(--ink-2);text-align:center}
.rp-strip i{font-style:normal;padding:1px 0;border-radius:3px}
.rp-strip i.rp-o{color:var(--ink-3);opacity:.6}
.rp-strip i.rp-t{background:var(--accent);color:var(--paper);opacity:1}
.rp-dowl{font-size:9.5px;font-weight:600;color:var(--ink-3)}
.rp-nowtag{font-size:10px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:var(--accent)}
.rp-current .rp-wk b{color:var(--accent)}
.rp-box{position:relative;min-height:104px;border-inline:1px solid var(--rule);background:var(--sheet)}
.rp-wrow:last-child .rp-box{border-bottom:1px solid var(--rule)}
.rp-current .rp-box::before{content:"";position:absolute;left:-1px;top:0;bottom:0;width:3px;background:var(--accent);z-index:2}
.rp-grid{position:absolute;inset:0;display:grid;grid-template-columns:repeat(7,1fr);pointer-events:none}
.rp-cell{position:relative;background:var(--sheet);box-shadow:inset 0 1.5px 0 var(--wkline);overflow:hidden}
.rp-cell.rp-alt{background:var(--sheet-alt)}
.rp-cell.rp-mt{box-shadow:inset 0 2px 0 var(--monthline)}
.rp-cell.rp-ml{box-shadow:inset 0 1.5px 0 var(--wkline),inset 2px 0 0 var(--monthline)}
.rp-cell.rp-mt.rp-ml{box-shadow:inset 0 2px 0 var(--monthline),inset 2px 0 0 var(--monthline)}
.rp-cell+.rp-cell:not(.rp-ml)::before{content:"";position:absolute;left:0;top:0;bottom:0;width:1px;background:repeating-linear-gradient(to bottom,var(--dayline) 0 2px,transparent 2px 6px)}
.rp-wmnum{position:absolute;right:9px;bottom:4px;font-family:var(--display);font-weight:800;font-size:42px;line-height:.8;color:var(--wm);font-variant-numeric:tabular-nums}
.rp-wmmon{position:absolute;right:10px;bottom:48px;font-size:10px;font-weight:600;letter-spacing:.16em;text-transform:uppercase;color:var(--wm-mon)}
.rp-cell.rp-today .rp-wmnum{color:var(--wm-mon);background:linear-gradient(transparent 38%,var(--hl) 38%,var(--hl) 88%,transparent 88%);padding:0 3px}
.rp-tasks{position:relative;z-index:1;display:flex;flex-direction:column;gap:1px;padding:10px 14px 12px;max-width:600px}
/* "+ Add a task" lines: quiet text until you hover the plan or click in (Today's time blocks set the look) */
.rp-add{width:100%;max-width:420px;box-sizing:border-box;font:inherit;font-size:13px;color:var(--ink);background:transparent!important;border:none!important;box-shadow:none!important;border-radius:0;padding:4px 8px}
.rp-add::placeholder{color:var(--ink-3);opacity:.55}
.rp-wrow:hover .rp-add::placeholder,.rp-mplan:hover .rp-add::placeholder,.rp-mcard:hover .rp-add::placeholder,.rp-mbar:hover .rp-add::placeholder{opacity:1}
.rp-add:focus{outline:none}
.rp-add:focus::placeholder{opacity:.6}
.rp-mbig{font-family:var(--display);font-weight:800;font-size:34px;line-height:.9;letter-spacing:.02em;text-transform:uppercase;color:var(--ink)}
.rp-gsmall{font-size:10px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:var(--ink-3)}
.rp-mnow .rp-mbig{color:var(--accent)}

/* days */
.rp-days{display:flex;gap:10px;align-items:flex-start;padding:14px 22px}
.rp-dcol{flex:1;min-width:120px;background:var(--sheet);border:1px solid var(--rule);border-radius:10px;padding:0 6px 8px;min-height:100%;position:relative}
.rp-dcol.rp-alt{background:var(--sheet-alt)}
.rp-dcol.rp-istoday{border-color:var(--accent);box-shadow:inset 0 3px 0 var(--accent)}
.rp-dhead{display:flex;align-items:baseline;gap:6px;padding:10px 6px 8px;cursor:pointer;border-bottom:1px solid var(--rule);margin-bottom:8px}
.rp-ddow{font-size:10.5px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:var(--ink-3)}
.rp-dnum{font-family:var(--display);font-weight:800;font-size:34px;line-height:.85;color:var(--ink-2);margin-left:auto;font-variant-numeric:tabular-nums}
.rp-dmon{font-size:10px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:var(--ink-3)}
.rp-istoday .rp-dnum{color:var(--ink);background:linear-gradient(transparent 40%,var(--hl) 40%,var(--hl) 90%,transparent 90%);padding:0 3px}
.rp-dhead:hover .rp-ddow{color:var(--accent)}
.rp-section{padding:4px 0 6px;border-radius:6px;min-height:34px}
.rp-section + .rp-section{border-top:1px dashed var(--rule);padding-top:8px}
.rp-section .rp-zone-title{letter-spacing:.04em;text-transform:none;font-size:11.5px;color:var(--ink-2)}

/* today */
.rp-dayright{max-width:860px}
.rp-addday{margin-bottom:14px;max-width:none;border:1px solid var(--rule)!important;background:var(--sheet)!important;border-radius:999px;padding:7px 14px}
.rp-dayright .rp-section{background:var(--sheet);border:1px solid var(--rule);border-radius:10px;padding:10px 8px 8px;margin-bottom:12px}
.rp-dayright .rp-section + .rp-section{border-top:1px solid var(--rule)}
.rp-dayright .rp-section .rp-zone-title{font-family:var(--display);font-size:19px;font-weight:700;letter-spacing:.01em;color:var(--ink);padding-bottom:6px}
.rp-dayright .rp-text{font-size:14.5px}
.rp-foot{margin:6px 0 20px}

/* miller columns */
.rp-miller{flex:1;min-height:0;display:flex;overflow-x:auto;gap:0;padding-bottom:12px}
.rp-plus{font-size:17px;line-height:1}
.rp-mcol{flex:none;width:320px;display:flex;flex-direction:column;min-height:0;padding:0 16px 0 0;margin-right:16px;border-right:1px solid var(--rule)}
.rp-mcol:last-child{border-right:none}
.rp-mcol .rp-colhead{padding:0 4px;min-height:16px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.rp-mitem{display:flex;align-items:center;gap:12px;padding:12px 14px;margin-bottom:8px;border-radius:10px;background:var(--sheet);border:1px solid var(--rule);cursor:pointer;font-size:15px;user-select:none;transition:background .1s}
.rp-mitem:hover{border-color:var(--ink-3)}
.rp-mitem .rp-ico{width:20px;height:20px;flex:none;fill:none;stroke:var(--ink-3);stroke-width:1.6;stroke-linejoin:round;stroke-linecap:round}
.rp-mlab{flex:1;min-width:0;overflow-wrap:anywhere}
.rp-mcount{font-size:12px;color:var(--ink-3);font-variant-numeric:tabular-nums}
.rp-chev{width:16px;height:16px;flex:none;fill:none;stroke:var(--ink-3);stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.rp-mitem.rp-sel{background:var(--accent);border-color:var(--accent);color:var(--paper)}
.rp-mitem.rp-sel .rp-ico,.rp-mitem.rp-sel .rp-chev{stroke:var(--paper)}
.rp-mitem.rp-sel .rp-mcount{color:var(--paper);opacity:.8}
.rp-mcol:not(.rp-active) .rp-mitem.rp-sel{background:var(--accent-soft);border-color:var(--accent);color:var(--ink)}
.rp-mcol:not(.rp-active) .rp-mitem.rp-sel .rp-ico,.rp-mcol:not(.rp-active) .rp-mitem.rp-sel .rp-chev{stroke:var(--accent)}
.rp-mcol:not(.rp-active) .rp-mitem.rp-sel .rp-mcount{color:var(--accent)}
.rp-mitem.rp-over::after{inset:-1px;border-radius:10px}
.rp-mtask{padding:10px 12px;margin-bottom:8px;border-radius:10px;background:var(--sheet);border:1px solid var(--rule);cursor:pointer}
.rp-mtask .rp-text{font-size:14.5px}
.rp-mtask.rp-sel{border-color:var(--accent);box-shadow:inset 3px 0 0 var(--accent);background:var(--chip-hover)}
.rp-mfoot{display:flex;gap:4px;justify-content:center;padding:4px 0 10px}
.rp-mbtn{display:inline-flex;align-items:center;gap:6px;border:none;background:none;color:var(--ink-3);font-size:13.5px;font-weight:500;padding:6px 10px;border-radius:999px;cursor:pointer}
.rp-mbtn:hover{color:var(--ink);background:var(--sheet)}
.rp-mbtn .rp-ico{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linejoin:round;stroke-linecap:round}
.rp-madd{width:100%;font:inherit;font-size:14px;color:var(--ink);background:var(--sheet);border:1px solid var(--accent);border-radius:10px;padding:10px 12px;outline:none}
.rp-mdetail{width:380px}
.rp-detail{display:block;cursor:default;background:var(--sheet);border:1px solid var(--rule);border-radius:12px;padding:16px 18px}
.rp-detail:hover{background:var(--sheet)}
.rp-dtitle{display:flex;gap:10px;align-items:flex-start;font-family:var(--body);font-weight:600;font-size:17px;line-height:1.35;margin-bottom:12px}
.rp-dtitle .rp-check{margin-top:3px}
.rp-dl{display:grid;grid-template-columns:auto 1fr;gap:6px 14px;margin:0 0 14px;font-size:13px}
.rp-dl dt{font-size:10.5px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:var(--ink-3);padding-top:2px}
.rp-dl dd{margin:0;color:var(--ink)}
.rp-ndl{margin:4px 0 6px}
.rp-modal .rp-row.rp-nactions{margin-top:24px!important}
.rp-ndays button.rp-on{border-color:var(--accent)!important;color:var(--accent)!important;background:var(--accent-soft)!important}
.rp-ndays button.rp-soft{border-style:dashed!important;border-color:var(--accent)!important;color:var(--accent)!important}
.rp-pcrow .rp-noday{opacity:.45;cursor:default}
.rp-dbtns{display:flex;flex-wrap:wrap;gap:6px}
.rp-hint{font-size:12px;color:var(--ink-3);margin-left:auto}
.rp-seg-sm .rp-pill{padding:4px 12px;font-size:12.5px}
.rp-welcome{max-width:780px;margin:28px auto 40px;display:flex;flex-direction:column;gap:18px;padding:0 20px}
.rp-whead{margin:0;font-family:var(--display);font-weight:800;font-size:40px;line-height:1;color:var(--ink)}
.rp-wlede{margin:6px 0 0;font-size:15px;color:var(--ink-2);max-width:700px;line-height:1.5}
.rp-wsteps{display:flex;flex-direction:column;gap:10px}
.rp-wstep{display:flex;gap:14px;align-items:center;padding:13px 16px;border:1px solid var(--rule);border-radius:10px;background:var(--sheet)}
.rp-wstep .rp-wtext{flex:1;min-width:0;font-size:14px}.rp-wstep .rp-wtext div{color:var(--ink-2);font-size:13px}
.rp-wnum{flex:none;width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:600;font-size:13px;background:var(--paper);border:1px solid var(--rule);color:var(--ink)}
.rp-wstep.rp-done .rp-wnum{background:var(--accent);border-color:var(--accent);color:#fff}
.rp-wstep.rp-done b{color:var(--ink-2)}
.rp-wnotes{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.rp-wnotes>div{background:var(--sheet);border:1px solid var(--rule);border-radius:10px;padding:12px 14px;font-size:13px;color:var(--ink-2);line-height:1.5}
.rp-wnotes b{color:var(--ink)}
.rp-pagename{font-family:ui-monospace,Menlo,monospace;font-size:12px;background:var(--paper);border:1px solid var(--rule);border-radius:4px;padding:0 5px;white-space:nowrap}
.rp-wfoot{display:flex;align-items:center;gap:12px;font-size:13px;color:var(--ink-3)}
.rp-setup2{max-width:1100px;margin:24px auto 40px;padding:0 20px;display:flex;gap:28px;align-items:flex-start}
.rp-setupmain{flex:1;min-width:0;display:flex;flex-direction:column;gap:14px}
.rp-starters{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.rp-starter{display:flex;flex-direction:column;gap:3px;text-align:left;padding:12px 14px;border:1px solid var(--rule);border-radius:10px;background:var(--sheet);font:inherit;color:var(--ink);cursor:pointer}
.rp-starter small{color:var(--ink-2);font-size:12.5px;line-height:1.4}
.rp-starter.rp-on{border:2px solid var(--accent);padding:11px 13px;background:var(--accent-soft)}
.rp-bringin{background:var(--sheet);border:1px solid var(--rule);border-radius:10px;padding:12px 14px;font-size:13px;color:var(--ink-2)}
.rp-bringin b{color:var(--ink)}
.rp-cands{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
.rp-cand{display:inline-flex;gap:6px;align-items:center;border:1px solid var(--rule);border-radius:999px;padding:3px 10px 3px 8px;font-size:13px;color:var(--ink);cursor:pointer}
.rp-cand span{color:var(--ink-3)}
.rp-setupside{flex:0 0 330px;background:var(--sheet);border:1px solid var(--rule);border-radius:10px;padding:14px 16px}
.rp-preview{font-size:13.5px;line-height:1.8;margin:6px 0 8px}
.rp-pvcat,.rp-pvproj{display:flex;align-items:center;gap:7px}
.rp-pvgroup{border:1px dashed transparent;border-radius:8px;padding:2px 6px;margin:0 -6px 2px}
.rp-pvgroup.rp-over{border-color:var(--accent);background:var(--accent-soft)}
.rp-pvmine[draggable]{cursor:grab}
.rp-pvcatname{flex:1;min-width:0;border:1px solid transparent;border-radius:5px;background:transparent;font:inherit;font-weight:600;color:var(--ink);padding:0 4px;margin-left:-4px}
.rp-pvcatname:hover{border-color:var(--rule)}
.rp-pvcatname:focus{outline:none;border-color:var(--accent);background:var(--sheet)}
.rp-pvx{margin-left:auto;border:none;background:none;color:var(--ink-3);font-size:15px;line-height:1;cursor:pointer;padding:0 4px;opacity:0}
.rp-pvcat:hover .rp-pvx,.rp-pvproj:hover .rp-pvx{opacity:1}
.rp-pvx:hover{color:var(--warn)}
.rp-pvadd{margin-top:4px}
.rp-grip{color:var(--ink-3);font-size:11px;margin-left:-14px;width:10px}
.rp-pvproj{padding-left:20px;color:var(--ink-3)}
.rp-pvproj.rp-pvmine{color:var(--ink)}
.rp-sico{display:inline-flex;color:var(--ink-3)}
.rp-sico .rp-ico{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linejoin:round;stroke-linecap:round}
.rp-pvcat .rp-sico{color:var(--ink-2)}
.rp-pvmine .rp-sico{color:var(--accent)}
.rp-setupside .rp-dim{font-size:12.5px;margin:0}
.rp-stweek{display:flex;flex-direction:column;gap:12px;margin:0 0 12px;padding:16px 18px;background:var(--sheet);border:1px solid var(--rule);border-radius:12px;font-size:13.5px}
.rp-stweek>div:first-child span{color:var(--ink-2)}
.rp-stopts{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
.rp-stmini{display:grid;grid-template-columns:repeat(5,1fr);gap:3px;height:84px;margin-top:6px}
.rp-stmini>div{display:flex;flex-direction:column;gap:2px;height:100%}
.rp-stmini i{display:block;min-height:3px;border-radius:3px;background:var(--tbg,var(--paper));border:1px solid var(--tbd,var(--rule))}
.rp-stnone{cursor:default}
.rp-stnone .rp-stsecs{margin-top:8px;width:100%;box-sizing:border-box}
.rp-stnone .rp-pill{align-self:flex-start;margin-top:6px}
.rp-stfoot{display:flex;align-items:center;gap:12px;font-size:12.5px;color:var(--ink-2)}
.rp-keys{display:grid;grid-template-columns:auto 1fr;gap:8px 14px;align-items:center;margin:8px 0 14px;font-size:13px}
.rp-keys .rp-cap{position:static;opacity:1;display:inline-block;margin-right:3px;font-size:11px;padding:2px 5px}
.rp-unfiled{display:flex;align-items:center;gap:12px;max-width:760px;box-sizing:border-box;margin:0 0 10px;padding:10px 14px;border-radius:10px;background:var(--amber-soft);border:1px solid color-mix(in srgb, var(--amber) 40%, transparent);font-size:13.5px;color:var(--ink)}
.rp-unfiled>span{flex:1;min-width:0}
.rp-setup{max-width:620px;margin:40px auto;background:var(--sheet);border:1px solid var(--rule);border-radius:12px;padding:22px 26px;line-height:1.55}
.rp-setup .rp-primary,.rp-row .rp-primary{background:var(--ink);color:var(--paper);border:1px solid var(--ink);padding:7px 16px;border-radius:999px;cursor:pointer;font:inherit}
.rp-crumbs{font-size:12.5px;color:var(--ink-3);margin:0 2px 8px;display:flex;flex-wrap:wrap;gap:4px;align-items:center}
.rp-crumb{cursor:pointer;color:var(--accent)}
.rp-crumb:last-child{color:var(--ink);font-weight:600;cursor:default}
.rp-left .rp-mitem{padding:8px 10px;margin-bottom:6px;font-size:13.5px}
.rp-left .rp-mitem .rp-ico{width:16px;height:16px}
.rp-sub-gap{height:8px}
.rp-nodelist{display:flex;flex-direction:column;max-height:60vh;overflow:auto;min-width:320px}
.rp-nodepick{display:flex;align-items:center;gap:8px;border:none;background:none;text-align:left;padding:7px 12px;border-radius:8px;cursor:pointer;font:inherit;color:var(--ink)}
.rp-nodepick:hover{background:var(--accent-soft)}
.rp-nodepick .rp-ico{width:16px;height:16px;fill:none;stroke:var(--ink-3);stroke-width:1.6;stroke-linejoin:round;stroke-linecap:round}


/* v0.4 additions */
.rp-topbtn svg{display:block}
.rp-left{width:340px}
.rp-sidetabs{display:flex;flex-wrap:nowrap;gap:0;margin:0 0 12px;align-self:flex-start;max-width:100%;box-sizing:border-box;overflow-x:auto;scrollbar-width:none}
.rp-sidetabs::-webkit-scrollbar{display:none}
.rp-sidetabs .rp-pill{padding:4px 8px;flex:0 0 auto;white-space:nowrap;font-size:12px}
.rp-sidetabs .rp-tabcount{margin-left:3px}
.rp-hintline{font-size:11.5px;color:var(--ink-3);margin:0 4px 8px}
.rp-group-title .rp-gchev{display:inline-flex;transition:transform .12s}
.rp-gchev .rp-chev{width:13px;height:13px}
.rp-gchev.rp-down,.rp-tog.rp-down{transform:rotate(90deg)}
.rp-gbody{padding-left:4px}
.rp-tog{border:none;background:none;padding:0;width:18px;height:18px;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;flex:none;transition:transform .12s}
.rp-tog .rp-chev{width:13px;height:13px}
.rp-trow{display:flex;align-items:center;gap:7px;padding:6px 8px;border-radius:8px;cursor:grab;font-size:13.5px;font-weight:500;user-select:none}
.rp-trow:hover{background:var(--sheet)}
.rp-trow .rp-ico{width:16px;height:16px;flex:none;fill:none;stroke:var(--ink-3);stroke-width:1.6;stroke-linejoin:round;stroke-linecap:round}
.rp-tbody{margin-left:18px;border-left:1px solid var(--rule);padding-left:6px;margin-bottom:4px}
.rp-plabel{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rp-proj{border:1px solid var(--rule);border-radius:8px;background:var(--sheet);margin:2px 0 4px;cursor:grab}
.rp-phead{display:flex;align-items:center;gap:7px;padding:5px 8px;font-size:13px;font-weight:600}
.rp-phead .rp-ico{width:15px;height:15px;flex:none;fill:none;stroke:var(--accent);stroke-width:1.8;stroke-linejoin:round;stroke-linecap:round}
.rp-proj.rp-open .rp-tog{transform:rotate(90deg)}
.rp-pbody{padding:0 6px 6px 22px}
.rp-pacts{display:none;gap:2px;margin-left:auto;padding:1px 2px;border-radius:6px;background:var(--chip-hover)}
.rp-proj>.rp-phead:hover .rp-pacts{display:flex}
.rp-proj>.rp-phead{position:relative}
.rp-pacts{position:absolute;right:4px;top:50%;transform:translateY(-50%);box-shadow:-10px 0 10px var(--chip-hover)}
.rp-pernav{display:flex;align-items:center;gap:8px;margin:0 0 10px;font-size:13px;color:var(--ink-2)}
.rp-pernav span{flex:1;text-align:center}
.rp-stime{font-weight:600;font-variant-numeric:tabular-nums;margin-right:4px;white-space:nowrap}
.rp-days .rp-section .rp-zone-title{display:flow-root}
.rp-days .rp-section .rp-zone-title .rp-stime{display:block;font-size:10.5px;color:var(--ink-3)}
.rp-days .rp-section .rp-zone-title .rp-count{float:right}
.rp-ghostsec .rp-zone-title{color:var(--ink-3)!important;font-style:italic}
.rp-ghostsec .rp-empty{opacity:.6}

/* months */
.rp-months{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));grid-auto-rows:max-content;gap:14px;align-content:start;padding:14px 22px 30px}
.rp-mcard{background:var(--sheet);border:1px solid var(--rule);border-radius:12px;padding:14px 14px 10px;min-height:190px;display:flex;flex-direction:column}
.rp-mcard.rp-alt{background:var(--sheet-alt)}
.rp-mcard.rp-past{opacity:.55}
.rp-mcard.rp-mnow{border-color:var(--accent);box-shadow:inset 0 3px 0 var(--accent)}
.rp-mchead{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;margin-bottom:8px}
.rp-mcname{font-family:var(--display);font-weight:800;font-size:30px;line-height:.95;text-transform:uppercase;letter-spacing:.02em}
.rp-mnow .rp-mcname{color:var(--accent)}
.rp-mini{display:grid;grid-template-columns:repeat(7,14px);gap:1px;font-size:8.5px;color:var(--ink-3);text-align:center;font-variant-numeric:tabular-nums}
.rp-mini i{font-style:normal;line-height:13px;border-radius:2px}
.rp-mini i.rp-o{opacity:.35}
.rp-mini i.rp-t{background:var(--accent);color:var(--paper)}
.rp-mini i.rp-mmh{font-weight:600}
.rp-mcbody{flex:none}
.rp-mcbody .rp-add{padding-left:8px}
.rp-mbig{cursor:pointer}

/* schedule */
.rp-sched{padding-bottom:0}
.rp-schbar{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:10px}
.rp-colhead.rp-inline{margin:0 4px 0 0}
.rp-select{font:inherit;font-size:13px;color:var(--ink);background:var(--sheet);border:1px solid var(--rule);border-radius:999px;padding:4px 10px;max-width:220px}
.rp-vsep{width:1px;height:20px;background:var(--rule);margin:0 6px}
.rp-schnote{font-size:12px;color:var(--ink-3);margin:-4px 0 8px}
.rp-pill[disabled]{opacity:.45;cursor:default}
.rp-sgrid-head,.rp-sgrid{display:grid;grid-template-columns:var(--scols,56px repeat(7,1fr))}
.rp-sgrid-head{border-bottom:1px solid var(--rule)}
.rp-shead{display:flex;align-items:baseline;justify-content:center;gap:6px;padding:4px 0 6px;cursor:pointer}
.rp-shead .rp-dnum{margin:0;font-size:26px}
.rp-shead.rp-istoday .rp-dnum{color:var(--ink);background:linear-gradient(transparent 40%,var(--hl) 40%,var(--hl) 90%,transparent 90%);padding:0 3px}
.rp-untimed{min-height:30px}
.rp-untimed .rp-sgut span{white-space:nowrap;font-size:9.5px;font-weight:600;letter-spacing:.1em;text-transform:uppercase;color:var(--ink-3)}
.rp-sgut{display:flex;align-items:center;justify-content:flex-end;padding-right:8px}
.rp-ucell{display:flex;flex-wrap:wrap;align-items:flex-start;align-content:flex-start;gap:3px;padding:4px;border-left:1px solid var(--rule);min-width:0}
.rp-uchip{font-size:11.5px;line-height:18px;padding:0 8px;border-radius:999px;white-space:nowrap;max-width:100%;overflow:hidden;text-overflow:ellipsis;box-sizing:border-box;background:var(--accent-soft);color:var(--accent);cursor:pointer}
.rp-uchip b{font-weight:600}
.rp-sbody{flex:1;min-height:0;border-bottom:1px solid var(--rule)}
.rp-sgrid{position:relative}
.rp-hours{display:block;padding:0}
.rp-hour{position:relative;text-align:right;padding-right:8px}
.rp-hour span{position:relative;top:-7px;font-size:10.5px;color:var(--ink-3);font-variant-numeric:tabular-nums}
.rp-scol{position:relative;border-left:1px solid var(--rule);background-image:repeating-linear-gradient(to bottom,var(--rule) 0 1px,transparent 1px 60px),repeating-linear-gradient(to bottom,transparent 0 30px,var(--dline) 30px 31px,transparent 31px 60px);cursor:crosshair}
.rp-scol.rp-istoday{background-color:var(--accent-soft)}
.rp-tb{position:absolute;left:3px;right:3px;border-radius:7px;background:var(--sheet);border:1px solid var(--accent);border-left:4px solid var(--accent);padding:3px 7px;overflow:hidden;cursor:grab;box-shadow:0 1px 2px rgba(28,34,48,.08);font-size:12px;line-height:1.25;user-select:none;touch-action:none}
.rp-tb.rp-dragging{opacity:.85;box-shadow:var(--shadow);z-index:5;cursor:grabbing}
.rp-tbtime{font-size:10.5px;color:var(--accent);font-weight:600;font-variant-numeric:tabular-nums}
.rp-tbname{font-weight:600;color:var(--ink);overflow:hidden;text-overflow:ellipsis}
.rp-tbn{font-size:10.5px;color:var(--ink-3)}
.rp-tb.rp-short{display:flex;gap:6px;align-items:baseline}
.rp-tbresize{position:absolute;left:0;right:0;bottom:0;height:7px;cursor:ns-resize}
.rp-scol .rp-ghosttb{pointer-events:none}
.rp-ghosttb{border-style:dashed;border-color:var(--rule);border-left-color:var(--rule);background:transparent;cursor:default;opacity:.8}
.rp-ghosttb .rp-tbtime,.rp-ghosttb .rp-tbname{color:var(--ink-3)}
.rp-uchip.rp-ghosttb{border:1px dashed var(--rule);background:none;color:var(--ink-3)}
.rp-newtb{background:var(--accent-soft);border-style:dashed;cursor:crosshair}
.rp-nowline{position:absolute;left:0;right:0;height:2px;background:var(--warn);z-index:4;pointer-events:none}
.rp-nowline::before{content:"";position:absolute;left:-4px;top:-3px;width:8px;height:8px;border-radius:50%;background:var(--warn)}
.rp-wide{flex:1;min-width:260px;border-radius:8px}
.rp-row .rp-danger{color:var(--warn);border-color:var(--warn)}

/* v0.5: already planned at this stage */
.rp-dim{opacity:.42}
.rp-dim:hover{opacity:.75}
.rp-proj.rp-dim{opacity:1}
.rp-proj.rp-dim>.rp-phead{opacity:.42}
.rp-mhidden{font-size:11.5px;color:var(--ink-3);padding:2px 6px 4px}


/* v0.7: context */
#${PANEL_ID}.rp-beside{background:rgba(16,19,24,.18)}
#${PANEL_ID} .rp-panel{width:min(1440px,calc(100% - 40px))}
.rp-ctxbtn{display:inline-flex;align-items:center;gap:3px;margin-left:6px;border:1px solid var(--rule);background:var(--sheet);border-radius:999px;padding:0 6px;height:18px;vertical-align:1px;cursor:pointer;color:var(--ink-3);font-size:10.5px;font-weight:600}
.rp-ctxbtn:hover{color:var(--accent);border-color:var(--accent)}
.rp-noteico{width:12px;height:12px;fill:none;stroke:currentColor;stroke-width:2;stroke-linejoin:round;stroke-linecap:round}
.rp-subs{font-variant-numeric:tabular-nums}
.rp-ctx{width:min(640px,80vw)}
.rp-ccrumbs{font-size:12px;margin-bottom:12px}
.rp-ccrumbs .rp-sep{margin:0 2px}
.rp-cbody{border-left:1px solid var(--rule);padding-left:12px;margin:4px 0 12px 6px;max-height:55vh;overflow:auto}
.rp-cparent{margin-bottom:2px}
.rp-cline{display:flex;gap:8px;align-items:flex-start;padding:3px 6px;border-radius:6px;font-size:14px;line-height:1.4}
.rp-cline.rp-cself{background:var(--hl);font-weight:600}
.rp-cdoneline span:last-child{color:var(--ink-3);text-decoration:line-through}
.rp-cdot{flex:none;width:5px;height:5px;border-radius:50%;background:var(--ink-3);margin:8px 5px 0}
.rp-cbox{flex:none;width:13px;height:13px;border:1.5px solid var(--ink-3);border-radius:3px;margin-top:3px;font-size:9px;line-height:11px;text-align:center;color:var(--paper)}
.rp-cbox.rp-cdone{background:var(--accent);border-color:var(--accent)}
.rp-ckids{margin-left:22px;border-left:1px dashed var(--rule);padding-left:6px}
.rp-cmore{font-size:11.5px;color:var(--ink-3);padding:4px 6px}

/* v0.8 */
.rp-hastimer .rp-actions{position:static;box-shadow:none;background:none;padding:0;align-self:center}
.rp-banner{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:8px 22px;background:var(--accent-soft);color:var(--ink);font-size:13px;border-bottom:1px solid var(--rule)}

.rp-undo[disabled]{opacity:.4;cursor:default}
.rp-panel{position:relative}
.rp-toast{position:absolute;left:50%;bottom:36px;font-family:var(--body);transform:translateX(-50%);background:var(--ink);color:var(--paper);padding:8px 16px;border-radius:999px;font-size:13px;box-shadow:var(--shadow);z-index:10}

/* v0.11 experimental: Process mode */
.rp-process .rp-tools{margin-bottom:14px}
.rp-pbar{flex:0 0 160px;height:6px;border-radius:999px;background:var(--rule);overflow:hidden}
.rp-pbar i{display:block;height:100%;background:var(--accent)}
.rp-pgroup{background:var(--sheet);border:1px solid var(--rule);border-radius:10px;padding:10px 14px;margin-bottom:10px}
.rp-pghead{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.rp-pgname{font-family:var(--display);font-weight:700;font-size:19px}
.rp-pgtasks{margin-top:6px;padding-left:2px}
.rp-pgtask{font-size:13px;color:var(--ink-2);padding:1px 0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.rp-pgtask::before{content:"☐ ";color:var(--ink-3)}
.rp-pgmore{color:var(--ink-3)}
.rp-pgmore::before{content:""}
.rp-pcard{max-width:820px;margin:0 auto;background:var(--sheet);border:1px solid var(--rule);border-radius:14px;padding:24px 28px}
.rp-ptitle{font-family:var(--display);font-weight:700;font-size:32px;line-height:1.05}
.rp-pmeta{font-size:12.5px;color:var(--ink-3);margin:6px 0 16px}
.rp-pctx{background:var(--paper);border:1px solid var(--rule);border-radius:10px;padding:12px 14px;margin-bottom:18px}
.rp-pctx .rp-cbody{max-height:34vh}
.rp-pkeys{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:10px}
.rp-pkey{display:flex;align-items:center;gap:10px;border:1px solid var(--rule);background:var(--paper);border-radius:10px;padding:9px 12px;cursor:pointer;font:inherit;font-size:14px;color:var(--ink);text-align:left}
.rp-pkey:hover{border-color:var(--accent);background:var(--accent-soft)}
.rp-pkey kbd{font-family:var(--body);font-size:11px;font-weight:600;min-width:22px;text-align:center;padding:2px 5px;border:1px solid var(--rule);border-bottom-width:2px;border-radius:5px;background:var(--sheet);color:var(--ink-2)}
.rp-pskip{color:var(--ink-2)}
.rp-pdone{text-align:center;padding:60px 0;font-family:var(--display);font-size:26px;font-weight:700;color:var(--ink-2)}

/* v0.12: projects & milestones */
.rp-ncheck{margin:0 -2px 0 0}
.rp-mitem.rp-sel .rp-ncheck{border-color:var(--paper)}
.rp-ndue{font-size:11px;margin-right:4px}
.rp-mitem.rp-sel .rp-ndue{color:var(--paper)}

/* v0.13: time blocks from Today */
.rp-addblock{display:block;width:100%;border:1px dashed var(--rule);background:transparent;border-radius:10px;padding:10px;color:var(--ink-3);font:inherit;font-size:13.5px;cursor:pointer;margin:2px 0 12px}
.rp-addblock:hover{border-color:var(--accent);color:var(--accent);background:var(--accent-soft)}
.rp-secedit{margin-left:auto;font-family:var(--body);opacity:0}
.rp-section:hover .rp-secedit{opacity:1}

/* v0.14: time-block colors (light / dark) */
.rp-c-blue{--tbg:#E9EDFA;--tbd:#2D4CC2;--tink:#1F3690}
.rp-c-teal{--tbg:#E2F2EE;--tbd:#1F8A73;--tink:#14614F}
.rp-c-green{--tbg:#E9F1E2;--tbd:#4E8A2B;--tink:#355F1D}
.rp-c-amber{--tbg:#FBF1DE;--tbd:#B57610;--tink:#7D500A}
.rp-c-coral{--tbg:#FBEAE4;--tbd:#C4532E;--tink:#8A3519}
.rp-c-rose{--tbg:#F9E9F0;--tbd:#B6436E;--tink:#7E2A4B}
.rp-c-violet{--tbg:#EFECFB;--tbd:#6B57C9;--tink:#46388F}
.rp-c-slate{--tbg:#ECEEF1;--tbd:#5F687A;--tink:#3A4150}
@media (prefers-color-scheme: dark){
  .rp-c-blue{--tbg:#1E2640;--tbd:#93A6FF;--tink:#CDD6FF}
  .rp-c-teal{--tbg:#15302A;--tbd:#5FD0B5;--tink:#BCEDE0}
  .rp-c-green{--tbg:#1E2B17;--tbd:#9CCB6F;--tink:#D4EAC0}
  .rp-c-amber{--tbg:#33270F;--tbd:#EBB55A;--tink:#F6DFB2}
  .rp-c-coral{--tbg:#3A1F17;--tbd:#F08C74;--tink:#F9CCBF}
  .rp-c-rose{--tbg:#36192A;--tbd:#EC8DB2;--tink:#F7CDDE}
  .rp-c-violet{--tbg:#251F3D;--tbd:#A99BF2;--tink:#DBD4FC}
  .rp-c-slate{--tbg:#20252D;--tbd:#A6AEBB;--tink:#D7DCE4}
}
.rp-tb[class*="rp-c-"]{background:var(--tbg);border-color:var(--tbd)}
.rp-tb[class*="rp-c-"] .rp-tbtime{color:var(--tbd)}
.rp-tb[class*="rp-c-"] .rp-tbname{color:var(--tink)}
.rp-tb.rp-ghosttb[class*="rp-c-"]{background:transparent;border-color:var(--tbd);opacity:.55}
.rp-uchip[class*="rp-c-"]{background:var(--tbg);color:var(--tink)}
.rp-section[class*="rp-c-"]{box-shadow:inset 4px 0 0 var(--tbd)}
.rp-dayright .rp-section[class*="rp-c-"]{background:linear-gradient(90deg,var(--tbg),var(--sheet) 55%)}
.rp-section[class*="rp-c-"] .rp-zone-title,.rp-section[class*="rp-c-"] .rp-stime{color:var(--tink)!important}
.rp-days .rp-section[class*="rp-c-"]{padding-left:8px}
.rp-swatches{flex-wrap:wrap;gap:6px}
.rp-swatch{width:24px;height:24px;border-radius:50%!important;padding:0!important;border:2px solid transparent!important;background:var(--tbg,var(--paper))!important;box-shadow:inset 0 0 0 6px var(--tbd,transparent);cursor:pointer;font-size:11px;color:var(--ink-3)}
.rp-swatch.rp-on{border-color:var(--ink)!important}
/* timer stays put on the right */
.rp-timer{width:64px;text-align:center;padding:0}
.rp-card .rp-timer{margin-left:auto;align-self:center}
/* sidebar link */
#rp-sidebar-link .rp-sbicon{display:inline-flex;width:16px;height:16px;margin-right:8px;vertical-align:-3px}
#rp-sidebar-link .rp-sbicon svg{width:16px;height:16px}

/* v0.15: node menu + floating timer */
.rp-nmenu{flex:none;border:none;background:none;color:var(--ink-3);font-size:15px;line-height:1;padding:0 4px;cursor:pointer;border-radius:4px;opacity:0}
.rp-mitem:hover .rp-nmenu,.rp-mitem.rp-sel .rp-nmenu{opacity:1}
.rp-nmenu:hover{color:var(--ink);background:var(--accent-soft)}
.rp-typepick button{display:inline-flex;align-items:center;gap:6px}
.rp-typepick button.rp-on{border-color:var(--accent)!important;color:var(--accent)!important;background:var(--accent-soft)!important}
.rp-typepick .rp-ico{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
#${FLOAT_ID}{position:fixed;right:18px;bottom:18px;z-index:30;display:flex;align-items:center;gap:8px;max-width:380px;padding:6px 6px 6px 12px;border-radius:999px;
  background:var(--sheet);border:1px solid var(--amber);color:var(--amber);box-shadow:var(--shadow);font:500 13px/1.2 var(--body);cursor:pointer}
#${FLOAT_ID} .rp-runtext{overflow:hidden;white-space:nowrap;text-overflow:ellipsis;color:var(--ink)}
#${FLOAT_ID} button{border:1px solid var(--rule);background:var(--sheet);color:var(--ink-2);border-radius:999px;padding:3px 10px;font:500 12px var(--body);cursor:pointer}
#${FLOAT_ID} button:hover{border-color:var(--warn);color:var(--warn)}

/* v0.16: actions float over the text instead of pushing it */
.rp-hastimer .rp-actions{position:absolute;right:78px;top:50%;transform:translateY(-50%);box-shadow:-10px 0 10px var(--chip-hover);background:var(--chip-hover);padding:1px 2px;align-self:auto}
.rp-bcol .rp-card{flex-wrap:nowrap}
.rp-bcol .rp-actions{position:absolute;right:4px;top:3px;flex-basis:auto;flex-wrap:nowrap;padding:1px 2px;background:var(--chip-hover);box-shadow:-10px 0 10px var(--chip-hover)}
/* due markers */
.rp-pill.rp-dueon{border-color:var(--warn);color:var(--warn);background:var(--warn-soft)}
.rp-duemk{display:inline-block;max-width:100%;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:10.5px;line-height:15px;padding:0 5px;border-radius:4px;
  background:var(--warn-soft);color:var(--warn);pointer-events:auto;cursor:default}
.rp-duemk-task{background:var(--sheet);border:1px solid var(--warn-soft);border-left:3px solid var(--warn);color:var(--ink)}
.rp-duemore{color:var(--ink-3);background:transparent}
.rp-cdue{position:absolute;top:4px;left:4px;right:4px;display:flex;flex-direction:column;align-items:flex-end;gap:2px;z-index:1}
.rp-strip i.rp-hasdue,.rp-mini i.rp-hasdue{box-shadow:inset 0 -2px 0 var(--warn);color:var(--warn);font-weight:600}
.rp-mini i.rp-hasdue{pointer-events:auto;cursor:default}
.rp-mcdue{display:flex;flex-wrap:wrap;gap:3px;padding:0 14px 6px}
.rp-ucell .rp-duemk{max-width:100%}
/* plan calendar in the task detail */
.rp-pcal{margin:6px 0 10px;padding:8px 10px;border:1px solid var(--rule);border-radius:8px;width:max-content;background:var(--sheet)}
.rp-pchead{display:flex;align-items:center;gap:4px;margin-bottom:4px}
.rp-pcmonth{flex:1;border:none;background:none;font:600 13px var(--body);color:var(--ink);cursor:pointer;border-radius:5px;padding:3px 6px}
.rp-pcmonth:hover,.rp-pcal button:hover{background:var(--accent-soft);color:var(--accent)}
.rp-pcnav{border:none;background:none;color:var(--ink-2);cursor:pointer;width:24px;height:24px;border-radius:5px}
.rp-pcrow{display:grid;grid-template-columns:30px repeat(7,26px);gap:2px}
.rp-pcrow i{font-style:normal;font-size:10px;color:var(--ink-3);text-align:center;line-height:18px}
.rp-pcrow button{height:24px;border:none;background:none;border-radius:5px;font:12px var(--body);color:var(--ink);cursor:pointer;font-variant-numeric:tabular-nums;padding:0}
.rp-pcrow button.rp-o{color:var(--ink-3)}
.rp-pcrow button.rp-past{opacity:.45}
.rp-pcrow button.rp-t{box-shadow:inset 0 0 0 1px var(--accent)}
.rp-pcal button.rp-on{background:var(--accent);color:var(--paper)}
.rp-pcwk{color:var(--ink-3)!important;font-size:10.5px!important;border-right:1px solid var(--rule)!important;border-radius:5px 0 0 5px!important}
.rp-pcwk.rp-on{color:var(--paper)!important}

.rp-mitem .rp-mlab{min-width:70px}
.rp-mitem .rp-ndue{flex:none}
.rp-mitem{position:relative}
.rp-nmenu{position:absolute;right:28px;top:50%;transform:translateY(-50%);background:var(--sheet);box-shadow:-8px 0 8px var(--sheet)}
.rp-mitem.rp-sel .rp-nmenu{opacity:0;background:var(--accent);color:var(--paper);box-shadow:-8px 0 8px var(--accent)}
.rp-mcol:not(.rp-active) .rp-mitem.rp-sel .rp-nmenu{background:var(--accent-soft)}
.rp-mitem:hover .rp-nmenu{opacity:1}

.rp-wdue{position:relative;z-index:1;display:grid;grid-template-columns:repeat(7,1fr);pointer-events:none}
.rp-wduecell{display:flex;flex-direction:column;align-items:flex-start;gap:2px;padding:4px 4px 0;min-width:0}

/* v0.17 */
.rp-planbtn{border:1px dashed var(--rule);background:none;border-radius:6px;padding:2px 8px;font:inherit;color:var(--accent);cursor:pointer}
.rp-planbtn:hover{border-color:var(--accent);background:var(--accent-soft)}
.rp-pcal button.rp-soft{background:var(--accent-soft);color:var(--accent)}
.rp-pcal button:disabled{cursor:default;opacity:.35}
.rp-pcrow:has(.rp-pcwk:hover:not(:disabled)) > button{background:var(--accent-soft);color:var(--accent)}
.rp-pcal button:disabled:hover{background:none;color:inherit}
.rp-modal:has(.rp-pcal){width:330px;max-width:330px}
.rp-modal .rp-pcal{width:auto;margin:4px 0 8px;border:none;padding:0}
.rp-modal .rp-pcrow{grid-template-columns:30px repeat(7,1fr)}
.rp-modal .rp-dcal .rp-pcrow{grid-template-columns:repeat(7,1fr)}
.rp-dcal .rp-pcrow button{height:30px}
.rp-dcal .rp-pcrow button.rp-on{opacity:1}
.rp-dcal .rp-pcmonth{cursor:default;text-align:center}
.rp-dcal .rp-pcmonth:hover{background:none;color:var(--ink)}
.rp-tabcount{display:inline-block;min-width:16px;padding:0 4px;border-radius:8px;background:var(--warn-soft);color:var(--warn);font-size:10.5px;line-height:15px;margin-left:3px}
.rp-chip.rp-lb{color:var(--warn)}

.rp-pill.rp-danger{color:var(--warn);border-color:var(--warn-soft)}
.rp-pill.rp-danger:hover{background:var(--warn-soft);border-color:var(--warn)}
.rp-row .rp-primary.rp-dangerbtn{background:var(--warn);border-color:var(--warn);color:#fff}

.rp-ddue{display:flex;flex-direction:column;align-items:flex-start;gap:2px;padding:2px 6px 6px;min-width:0;box-sizing:border-box;overflow:hidden;contain:inline-size}
.rp-ddue .rp-duemk{max-width:100%;box-sizing:border-box}

/* v0.27: edit in place, task popup */
.rp-text,.rp-dtext{cursor:text}
.rp-mtask:not(.rp-sel) .rp-text{cursor:inherit}
.rp-edit{display:block;width:100%;box-sizing:border-box;font:inherit;line-height:inherit;color:var(--ink);background:var(--sheet);border:1px solid var(--accent);border-radius:5px;padding:1px 6px;margin:-2px 0;resize:none;outline:none;box-shadow:0 0 0 3px var(--accent-soft);overflow:hidden}
.rp-dtitle .rp-edit{flex:1}
.rp-popbg{position:absolute;inset:0;z-index:40;display:flex;align-items:center;justify-content:center;background:rgba(28,34,48,.28)}
.rp-pop{width:min(560px,92%);max-height:84%;overflow:auto;border-radius:12px;box-shadow:var(--shadow)}
.rp-pop .rp-detail{margin:0}

.rp-key{font:600 10px/1 var(--body);color:var(--ink-3);border:1px solid var(--rule);border-bottom-width:2px;border-radius:4px;padding:2px 4px;margin-left:2px;background:var(--sheet)}
.rp-mbtn:hover .rp-key{color:var(--ink-2)}

.rp-kebab{font-size:15px;line-height:1;padding:0 6px!important;font-weight:700}
.rp-dtitle{align-items:flex-start}
.rp-dedit{flex:none;margin-left:auto;align-self:center}

/* v0.32: tab tooltips (drawn by us; Roam doesn't show native ones here), add-to-block inputs */
.rp-viewtabs .rp-pill{position:relative}
.rp-tip{position:absolute;top:calc(100% + 12px);left:50%;width:250px;margin-left:-125px;box-sizing:border-box;padding:10px 12px;border-radius:10px;
  background:var(--sheet);color:var(--ink-2);border:1px solid var(--rule);box-shadow:0 12px 32px rgba(28,34,48,.16),0 2px 6px rgba(28,34,48,.08);
  font:400 12.5px/1.45 var(--body);text-align:left;white-space:normal;text-transform:none;letter-spacing:0;z-index:80;pointer-events:none;
  opacity:0;visibility:hidden;transform:translateY(-4px);transition:opacity .18s ease,transform .18s ease,visibility 0s linear .18s}
.rp-tip b{display:block;font:600 13px/1.3 var(--body);color:var(--ink);margin-bottom:3px}
.rp-tip::before{content:"";position:absolute;top:-6px;left:50%;margin-left:-6px;width:10px;height:10px;background:var(--sheet);border-left:1px solid var(--rule);border-top:1px solid var(--rule);transform:rotate(45deg)}
.rp-viewtabs .rp-pill:first-child .rp-tip{left:0;margin-left:0}
.rp-viewtabs .rp-pill:first-child .rp-tip::before{left:28px}
.rp-viewtabs .rp-pill:hover .rp-tip{opacity:1;visibility:visible;transform:none;transition:opacity .2s ease 1.5s,transform .2s ease 1.5s,visibility 0s linear 1.5s}
.rp-viewtabs.rp-tipwarm .rp-pill:hover .rp-tip{transition:opacity .12s ease,transform .12s ease,visibility 0s}
.rp-secadd{display:block;width:100%;max-width:420px;box-sizing:border-box;margin:4px 0 0;padding:4px 8px;border:none!important;box-shadow:none!important;border-radius:0;background:transparent!important;font:inherit;font-size:13px;color:var(--ink);outline:none}
.rp-secadd::placeholder{color:var(--ink-3);opacity:.55}
.rp-section:hover .rp-secadd::placeholder{opacity:1}
.rp-secadd:focus{outline:none}
.rp-secadd:focus::placeholder{opacity:.6}

/* v0.38: estimates */
.rp-chip.rp-est{color:var(--ink-2)}
.rp-estover{color:var(--warn)!important}
.rp-estsum{font-size:11px;font-weight:500;color:var(--ink-3);font-variant-numeric:tabular-nums;letter-spacing:0;text-transform:none;white-space:nowrap}
.rp-dayright .rp-estsum{font-family:var(--body);font-size:12px;margin-left:auto}
.rp-dayright .rp-estsum + .rp-count{margin-left:8px}
.rp-estsum ~ .rp-secedit{margin-left:6px}
.rp-daysum{font-size:12.5px;color:var(--ink-2);margin:-6px 4px 12px;font-variant-numeric:tabular-nums}
.rp-dsum{font-size:11px;color:var(--ink-3);padding:0 6px 6px;font-variant-numeric:tabular-nums}
.rp-west{letter-spacing:.04em;text-transform:none}
.rp-estpick{flex-wrap:wrap}
.rp-estpick button.rp-on{border-color:var(--accent);color:var(--accent);background:var(--accent-soft)}
.rp-days .rp-section .rp-zone-title .rp-estsum{float:right;margin-left:6px}

/* v0.39: node colors, icons, goals */
.rp-ico[class*="rp-c-"]{stroke:var(--tbd)!important}
.rp-mitem.rp-sel .rp-ico[class*="rp-c-"]{stroke:var(--paper)!important}
.rp-mcol:not(.rp-active) .rp-mitem.rp-sel .rp-ico[class*="rp-c-"]{stroke:var(--tbd)!important}
.rp-iconpick{flex-wrap:wrap;gap:4px!important;max-width:380px}
.rp-iconpick button{width:34px;height:34px;padding:0!important;display:inline-flex;align-items:center;justify-content:center;border-radius:8px!important}
.rp-iconpick .rp-ico{width:18px;height:18px;fill:none;stroke:var(--ink-2);stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
.rp-iconpick button[class*="rp-c-"] .rp-ico{stroke:var(--tbd)}
.rp-iconpick button.rp-on{border-color:var(--ink)!important;background:var(--tbg,var(--accent-soft))!important}
.rp-modal .rp-swatches .rp-swatch{border-radius:50%!important}
.rp-goalrow .rp-select{border-radius:999px}
.rp-modal > .rp-hint{display:block;margin:12px 0 0}

/* v0.40: week budget on Schedule */
.rp-budget{margin:0 0 10px;padding:10px 12px;border:1px solid var(--rule);border-radius:10px;background:var(--sheet)}
.rp-budget.rp-bhidden{padding:6px 12px}
.rp-budhead{display:flex;align-items:center;gap:10px}
.rp-budhead .rp-hint{margin-left:0;flex:1}
.rp-bchips{display:flex;flex-wrap:wrap;align-items:flex-start;gap:6px;margin-top:8px}
.rp-bchip{display:inline-flex;flex-wrap:wrap;align-items:baseline;gap:3px 8px;max-width:240px;padding:4px 10px;border-radius:8px;border:1px solid var(--rule);border-left:3px solid var(--accent);background:var(--paper);cursor:pointer;text-align:left;font-size:12.5px;color:var(--ink)}
.rp-bchip:hover{border-color:var(--ink-3)}
.rp-bchip[class*="rp-c-"]{background:var(--tbg);border-color:transparent;border-left-color:var(--tbd);color:var(--tink)}
.rp-bchip b{margin-left:auto;font-variant-numeric:tabular-nums}
.rp-bhasgoal{min-width:180px;padding:6px 10px}
.rp-bchip:not(.rp-bhasgoal) .rp-bplus{display:none}
.rp-bchip:not(.rp-bhasgoal):hover .rp-bplus{display:inline}
.rp-bbar{flex:1 1 100%;height:4px;border-radius:2px;background:rgba(28,34,48,.12);overflow:hidden}
.rp-bbar i{display:block;height:100%;background:var(--tbd,var(--accent))}
.rp-bstat{flex:1 1 100%;font-size:11px;font-weight:600}
.rp-bwarn{color:var(--warn)}
.rp-bplus{font-size:11px;color:var(--ink-3);opacity:0;transition:opacity .1s}
.rp-bchip:hover .rp-bplus{opacity:1}
@media (hover: none){ .rp-bplus{opacity:.7} }

/* v0.41: toolbar groups, Stats */
.rp-cspace{flex:1;min-width:4px}
.rp-statsbtn{display:inline-flex;align-items:center;gap:5px}
.rp-statsbtn .rp-ico{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linejoin:round;stroke-linecap:round}
.rp-stats{background:var(--paper)}
.rp-stbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:12px}
.rp-stbar .rp-hint{margin-left:auto}
.rp-stdate{display:inline-flex;align-items:center;gap:6px;font-size:13px;color:var(--ink-2)}
.rp-stdate input{font:inherit;font-size:13px;color:var(--ink);background:var(--sheet);border:1px solid var(--rule);border-radius:999px;padding:4px 10px}
.rp-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:1px;background:var(--rule);border:1px solid var(--rule);border-radius:10px;overflow:hidden;margin-bottom:16px}
.rp-kpi{background:var(--sheet);padding:12px 16px}
.rp-kpil{font-size:10.5px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:var(--ink-3)}
.rp-kpib{font-family:var(--display);font-weight:800;font-size:40px;line-height:1;margin:2px 0;font-variant-numeric:tabular-nums}
.rp-kpib small{font-size:22px;color:var(--ink-3);font-weight:600}
.rp-kpisub{font-size:12.5px;color:var(--ink-2)}
.rp-kpisub b{color:var(--ink)}
.rp-stgrid{display:flex;flex-wrap:wrap;gap:16px;align-items:flex-start;padding-bottom:24px}
.rp-stmain{flex:999 1 520px;min-width:0;display:flex;flex-direction:column;gap:16px}
.rp-stside{flex:1 1 320px;min-width:0;display:flex;flex-direction:column;gap:16px}
.rp-stcard{background:var(--sheet);border:1px solid var(--rule);border-radius:10px;padding:0 0 12px}
.rp-sthead{display:flex;align-items:baseline;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:12px 16px 8px;border-bottom:1px solid var(--rule);margin-bottom:8px}
.rp-sthead h2{margin:0;font-family:var(--display);font-weight:700;font-size:22px;letter-spacing:.01em}
.rp-sthead span{font-size:12px;color:var(--ink-3)}
.rp-stnote{font-size:12px;color:var(--ink-3)}
.rp-stcats{padding:0 6px}
.rp-strow{width:100%;display:grid;grid-template-columns:minmax(120px,170px) minmax(0,1fr) 112px;align-items:center;gap:12px;padding:8px 10px;border:none;background:none;border-radius:8px;cursor:pointer;text-align:left;font:inherit;color:var(--ink)}
.rp-strow:hover{background:var(--paper)}
.rp-stcname{display:flex;align-items:center;gap:8px;font-weight:600;min-width:0}
.rp-stcname span:last-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rp-stcname .rp-ico{width:18px;height:18px;flex:none;fill:none;stroke:var(--ink-3);stroke-width:1.7;stroke-linejoin:round;stroke-linecap:round}
.rp-stcaret{width:10px;font-size:10px;color:var(--ink-3)}
.rp-stbarw{display:block;height:20px;background:var(--sheet-alt);border-radius:5px;overflow:hidden}
.rp-stbar2{display:flex;height:100%;gap:2px}
.rp-stbar2 i{display:block;height:100%;min-width:2px}
.rp-stnum{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums;line-height:1.25}
.rp-stnum small{font-size:11.5px;color:var(--ink-3)}
.rp-stsub{margin:0 10px 8px 30px;padding:2px 0 2px 14px;border-left:2px solid var(--rule)}
.rp-stprow{display:grid;grid-template-columns:minmax(110px,150px) minmax(0,1fr) 72px;gap:12px;align-items:center;padding:4px 0;font-size:13px}
.rp-stprow b{text-align:right;font-variant-numeric:tabular-nums}
.rp-stprow .rp-stnote{grid-column:1/-1;padding-left:16px;margin-top:-2px}
.rp-stpname{display:flex;align-items:center;gap:8px;min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.rp-stpname i{width:8px;height:8px;border-radius:50%;flex:none}
.rp-sttrack{display:block;height:8px;border-radius:4px;background:var(--sheet-alt);overflow:hidden}
.rp-sttrack i{display:block;height:100%;border-radius:4px;background:var(--mline)}
.rp-stsplit{display:flex;flex-wrap:wrap;align-items:center;gap:24px;padding:8px 16px 4px}
.rp-donut{position:relative;display:inline-flex;align-items:center;justify-content:center;width:64px;height:64px;border-radius:50%;flex:none}
.rp-donut::before{content:"";position:absolute;inset:11px;border-radius:50%;background:var(--sheet)}
.rp-donut>b,.rp-donut>div{position:relative;z-index:1;text-align:center}
.rp-donut>b{font-size:11px;font-weight:700;font-variant-numeric:tabular-nums}
.rp-donutbig{width:170px;height:170px}
.rp-donutbig::before{inset:30px}
.rp-donutbig b{display:block;font-family:var(--display);font-weight:800;font-size:28px;line-height:1}
.rp-donutbig small{display:block;font-size:11.5px;color:var(--ink-3)}
.rp-donutempty{background:transparent;border:2px dashed var(--rule)}
.rp-donutempty::before{inset:9px}
.rp-donutempty b{color:var(--ink-3)}
.rp-stlegend{flex:1 1 220px;display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,200px));gap:8px 24px}
.rp-stleg{display:flex;align-items:center;gap:8px;font-size:13px;min-width:0}
.rp-stleg i{width:10px;height:10px;border-radius:3px;flex:none}
.rp-stleg b{margin-left:auto}
.rp-stsmall{border-top:1px solid var(--rule);margin-top:12px;padding:10px 16px 0}
.rp-stdays{display:grid;gap:8px;margin-top:8px}
.rp-stday{display:flex;flex-direction:column;align-items:center;gap:5px;font-size:12px;color:var(--ink-3)}
.rp-stday.rp-now{color:var(--ink);font-weight:700}
.rp-estrow{display:grid;grid-template-columns:minmax(70px,110px) 44px minmax(0,1fr) 56px;gap:10px;align-items:center;padding:7px 16px;border-bottom:1px solid var(--sheet-alt);font-size:13px}
.rp-estrow>b{text-align:right}
.rp-estrow .rp-stnote{grid-column:3/5}
.rp-esthead{font-size:11.5px;color:var(--ink-3);border-bottom:1px solid var(--rule)}
.rp-esthead span:last-child{text-align:right}
.rp-stn{text-align:right;color:var(--ink-3)}
.rp-sttag{font-weight:600;color:var(--accent);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rp-div{position:relative;display:block;height:12px;background:var(--sheet-alt);border-radius:3px}
.rp-div i{position:absolute;top:0;bottom:0;border-radius:3px}
.rp-div .rp-div0{left:50%;top:-3px;bottom:-3px;width:1.5px;background:var(--mline);border-radius:0}
.rp-divover{background:var(--warn)}
.rp-divunder{background:var(--accent)}
.rp-divlab{display:flex;justify-content:space-between}
.rp-warntxt{color:var(--warn)}
.rp-oktxt{color:var(--ink);font-weight:600}
.rp-stfoot{font-size:12.5px;color:var(--ink-2);padding:10px 16px 0}
.rp-stblocks{display:flex;flex-direction:column;gap:12px;padding:4px 16px}
.rp-stblock>div{display:flex;justify-content:space-between;gap:8px;font-size:13px;margin-bottom:4px}
.rp-stblock>div span:first-child{font-weight:600}
.rp-stblock>div span:last-child{color:var(--ink-3)}
.rp-stblock b{color:var(--ink)}
.rp-stbig{height:11px;border-radius:6px;background:var(--tbg,var(--accent-soft))}
.rp-stbig i{background:var(--tbd,var(--accent));border-radius:6px}
.rp-stoff{margin:12px 16px 0;padding-top:10px;border-top:1px solid var(--rule)}
.rp-stoff>div:first-child{display:flex;justify-content:space-between;font-size:13px;font-weight:600;margin-bottom:6px}
.rp-stoffbar{height:9px;border-radius:5px;overflow:hidden;margin-bottom:6px}
.rp-stgoals{display:flex;flex-direction:column;gap:12px;padding:4px 16px}
.rp-stgoal{display:grid;grid-template-columns:44px minmax(0,1fr);gap:12px;align-items:center}
.rp-ring{position:relative;display:flex;align-items:center;justify-content:center;width:44px;height:44px;border-radius:50%}
.rp-ring::before{content:"";position:absolute;inset:5px;border-radius:50%;background:var(--sheet)}
.rp-ring b{position:relative;font-size:10.5px;font-variant-numeric:tabular-nums}
.rp-stgname{font-weight:600;font-size:13.5px}
.rp-sttags{display:flex;flex-direction:column;gap:2px;padding:0 16px}
.rp-sttagrow{display:grid;grid-template-columns:minmax(70px,110px) minmax(0,1fr) 64px 30px;gap:8px;align-items:center;font-size:13px}
.rp-sttagrow b{text-align:right;font-variant-numeric:tabular-nums}
.rp-sthide{width:30px;height:30px;border:none;background:none;border-radius:6px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;opacity:.45}
.rp-sthide:hover{opacity:1;background:var(--paper)}
.rp-sthide .rp-ico{width:16px;height:16px;fill:none;stroke:var(--ink-2);stroke-width:1.8;stroke-linecap:round}
.rp-stinherit{margin:10px 16px 0}
.rp-sthidden{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:10px 16px 0;padding-top:10px;border-top:1px solid var(--rule);font-size:12px;color:var(--ink-3)}
.rp-sthidden button{border:1px dashed var(--ink-3);background:none;border-radius:999px;padding:3px 10px;font:inherit;font-size:12px;color:var(--ink-2);cursor:pointer}
.rp-sthidden button:hover{border-style:solid;color:var(--ink)}
.rp-stempty{max-width:560px;margin:40px auto;background:var(--sheet);border:1px solid var(--rule);border-radius:12px;padding:22px 26px;line-height:1.55}
@media (max-width: 760px){
  #${PANEL_ID} .rp-stbar .rp-hint{display:none}
  #${PANEL_ID} .rp-kpis{grid-template-columns:1fr 1fr}
  #${PANEL_ID} .rp-kpib{font-size:30px}
  #${PANEL_ID} .rp-strow{grid-template-columns:minmax(0,1fr) 92px;gap:6px 10px}
  #${PANEL_ID} .rp-stbarw{grid-column:1/-1;grid-row:2;height:12px}
  #${PANEL_ID} .rp-stprow{grid-template-columns:minmax(0,1fr) 64px}
  #${PANEL_ID} .rp-stprow .rp-sttrack{display:none}
  #${PANEL_ID} .rp-stsub{margin-left:14px}
  #${PANEL_ID} .rp-donutbig{width:140px;height:140px}
  #${PANEL_ID} .rp-donutbig::before{inset:24px}
  #${PANEL_ID} .rp-stdays{gap:4px}
  #${PANEL_ID} .rp-stday .rp-donut{width:42px;height:42px}
  #${PANEL_ID} .rp-stday .rp-donut::before{inset:7px}
  #${PANEL_ID} .rp-stday .rp-donut b{font-size:9px}
  #${PANEL_ID} .rp-estrow{grid-template-columns:minmax(0,1fr) 30px 56px}
  #${PANEL_ID} .rp-estrow .rp-div,#${PANEL_ID} .rp-esthead .rp-divlab{display:none}
  #${PANEL_ID} .rp-estrow .rp-stnote{grid-column:1/-1}
}

.rp-ts,.rp-mback,.rp-sdaypick{display:none}
/* Touch screens: no hover tooltips. */
@media (hover: none){
  .rp-tip{display:none!important}
  /* No hover on touch screens (phones, tablets, unfolded foldables): keep ⋮ visible, it opens everything else. */
  #${PANEL_ID} .rp-card .rp-actions{display:flex;background:none;box-shadow:none}
  #${PANEL_ID} .rp-card .rp-actions .rp-act:not(.rp-kebab){display:none}
  #${PANEL_ID} .rp-kebab{font-size:18px;padding:2px 8px!important}
}
/* Phones: a layout of its own. Tabs move to a bottom bar, one column at a time, ⋮ for actions. */
@media (max-width: 760px){
  #${PANEL_ID}{align-items:stretch;justify-content:stretch}
  #${PANEL_ID} .rp-panel{width:100vw!important;height:100%!important;max-width:none!important;border-radius:0!important}
  #${PANEL_ID} .rp-header{padding:8px 12px 6px;gap:6px;position:relative;z-index:60}
  #${PANEL_ID} .rp-hrow{height:auto;flex-wrap:wrap;gap:6px}
  #${PANEL_ID} .rp-brand{display:none}
  #${PANEL_ID} .rp-big{font-size:26px}
  #${PANEL_ID} .rp-runbar{max-width:100%;flex:1 1 100%;font-size:12.5px}
  #${PANEL_ID} .rp-controls{gap:6px;min-height:0}
  #${PANEL_ID} .rp-controls .rp-pill{height:32px;padding:0 10px;font-size:13px}
  #${PANEL_ID} .rp-controls .rp-icon{width:32px;padding:0}
  #${PANEL_ID} .rp-refresh{display:none}
  #${PANEL_ID} .rp-controls [data-act-global="close"]{margin-left:auto}
  #${PANEL_ID} .rp-tl{display:none}
  #${PANEL_ID} .rp-ts{display:inline}
  /* bottom tab bar */
  #${PANEL_ID} .rp-viewtabs{position:fixed;left:0;right:0;bottom:0;z-index:50;display:flex;justify-content:space-around;border-radius:0;border:none;border-top:1px solid var(--rule);
    background:var(--sheet);padding:6px 4px calc(6px + env(safe-area-inset-bottom));margin:0;box-shadow:0 -6px 20px rgba(28,34,48,.06)}
  #${PANEL_ID} .rp-viewtabs .rp-pill{flex:1;height:36px;padding:0 2px;font-size:12.5px;border-radius:10px}
  #${PANEL_ID} .rp-body{padding-bottom:calc(56px + env(safe-area-inset-bottom));min-width:0;overflow-x:hidden}
  /* one column */
  #${PANEL_ID} .rp-cols{flex-direction:column;width:100%;min-width:0}
  #${PANEL_ID} .rp-left{display:none}
  #${PANEL_ID} .rp-right{width:100%;max-width:none;box-sizing:border-box;min-width:0;padding:10px 12px}
  #${PANEL_ID} .rp-single{padding:10px 12px 0;min-width:0}
  #${PANEL_ID} .rp-days{flex-direction:column}
  #${PANEL_ID} .rp-dcol{min-width:0;width:100%;box-sizing:border-box}
  #${PANEL_ID} .rp-months{grid-template-columns:1fr;padding:10px 12px 20px}
  #${PANEL_ID} .rp-wrow{grid-template-columns:1fr}
  #${PANEL_ID} .rp-gut{flex-direction:row;align-items:center;justify-content:flex-start;padding:10px 0 6px;text-align:left;flex-wrap:wrap}
  #${PANEL_ID} .rp-dow{display:none}
  #${PANEL_ID} .rp-mcoltog{display:none}
  #${PANEL_ID} .rp-weeks.rp-wmcol .rp-mgroup{grid-template-columns:minmax(0,1fr)}
  #${PANEL_ID} .rp-weeks.rp-wmcol .rp-mplan{display:none}
  #${PANEL_ID} .rp-weeks.rp-wmcol .rp-mbars{display:block}
  #${PANEL_ID} .rp-mbars{top:0;margin-left:0}
  #${PANEL_ID} .rp-wrow .rp-grid,#${PANEL_ID} .rp-wrow .rp-wdue{display:none}
  #${PANEL_ID} .rp-wrow .rp-box{background:var(--sheet)}
  /* master list: one column at a time, with Back */
  #${PANEL_ID} .rp-tools .rp-hint{display:none}
  #${PANEL_ID} .rp-tools{flex-wrap:wrap;gap:8px}
  #${PANEL_ID} .rp-mback{display:inline-flex;align-self:flex-start;margin:4px 0 8px}
  #${PANEL_ID} .rp-miller{overflow:visible}
  #${PANEL_ID} .rp-miller .rp-mcol{display:none;border:none;margin:0;padding:0}
  #${PANEL_ID} .rp-miller .rp-mcol:last-child{display:flex;width:100%;max-width:none;flex:1}
  #${PANEL_ID} .rp-mkey,#${PANEL_ID} .rp-key{display:none}
  /* schedule: one day at a time, picked from a strip of the week's days */
  #${PANEL_ID} .rp-sdaypick{display:grid;grid-template-columns:repeat(7,1fr);gap:4px;margin:4px 0 8px}
  #${PANEL_ID} .rp-sdaypick button{display:flex;flex-direction:column;align-items:center;gap:1px;border:1px solid var(--rule);background:var(--sheet);border-radius:10px;padding:5px 0;font:inherit;color:var(--ink-2)}
  #${PANEL_ID} .rp-sdaypick small{font-size:10px;text-transform:uppercase;letter-spacing:.06em;color:var(--ink-3)}
  #${PANEL_ID} .rp-sdaypick b{font-family:var(--display);font-size:20px;line-height:1}
  #${PANEL_ID} .rp-sdaypick .rp-t b{color:var(--accent)}
  #${PANEL_ID} .rp-sdaypick .rp-on{background:var(--ink);border-color:var(--ink)}
  #${PANEL_ID} .rp-sdaypick .rp-on small,#${PANEL_ID} .rp-sdaypick .rp-on b{color:var(--paper)}
  #${PANEL_ID} .rp-sgrid-head,#${PANEL_ID} .rp-sgrid{grid-template-columns:48px 1fr}
  #${PANEL_ID} .rp-shead:not(.rp-sday),#${PANEL_ID} .rp-ucell:not(.rp-sday),#${PANEL_ID} .rp-scol:not(.rp-sday){display:none}
  #${PANEL_ID} .rp-sgrid-head:not(.rp-untimed){display:none}
  #${PANEL_ID} .rp-schbar .rp-vsep{display:none}
  /* triage */
  #${PANEL_ID} .rp-pghead .rp-pgname{flex:1 1 100%;font-size:17px}
  #${PANEL_ID} .rp-pghead > span[style]{display:none}
  #${PANEL_ID} .rp-pgroup{padding:10px 12px}
  #${PANEL_ID} .rp-pcard{padding:14px 14px;border-radius:12px}
  #${PANEL_ID} .rp-ptitle{font-size:24px}
  #${PANEL_ID} .rp-pctx .rp-cbody{max-height:28vh}
  #${PANEL_ID} .rp-pkeys{grid-template-columns:1fr 1fr}
  #${PANEL_ID} .rp-pkey{padding:10px;font-size:13.5px}
  #${PANEL_ID} .rp-pkey kbd,#${PANEL_ID} .rp-pskip .rp-hint{display:none}
  #${PANEL_ID} .rp-process .rp-tools .rp-primary{width:100%;justify-content:center}
  #${PANEL_ID} .rp-schbar{flex-wrap:wrap}
  #${PANEL_ID} .rp-schbar .rp-hint{display:none}
  /* tasks: just ⋮ */
  #${PANEL_ID} .rp-actions{display:flex;position:static;box-shadow:none;background:none;flex:none;align-self:center;transform:none}
  #${PANEL_ID} .rp-actions .rp-act:not(.rp-kebab){display:none}
  #${PANEL_ID} .rp-kebab{font-size:18px;padding:4px 8px!important}
  .rp-modal{min-width:0;max-width:94vw;box-sizing:border-box}
}

/* modals */
.rp-modal-bg{position:fixed;inset:0;z-index:30;background:rgba(16,19,24,.3);display:flex;align-items:center;justify-content:center;font-family:var(--body)}
.rp-modal{background:var(--sheet);color:var(--ink);border:1px solid var(--rule);border-radius:12px;padding:18px 20px;min-width:340px;box-shadow:var(--shadow)}
.rp-modal-title{font-family:var(--display);font-weight:700;font-size:22px;margin-bottom:10px}
.rp-row{display:flex;gap:6px;margin-top:8px;align-items:center}
.rp-row button{border:1px solid var(--rule);background:var(--sheet);padding:6px 12px;border-radius:999px;cursor:pointer;font:inherit;font-size:13px;color:var(--ink)}
.rp-row .rp-primary{background:var(--ink);color:var(--paper);border-color:var(--ink)}
.rp-date{font:inherit;padding:5px 10px;border:1px solid var(--rule);border-radius:999px;background:var(--paper);color:var(--ink)}
/* v0.8.1: how many days the Days view shows */
.rp-dayn .rp-pill{padding:4px 10px}
.rp-days.rp-n3 .rp-dcol{min-width:220px}
.rp-days.rp-n5 .rp-dcol{min-width:150px}
/* Weeks grouped by month: the month plan beside its weeks, or pinned at the top (column hidden, and on phones) */
.rp-weeks{--mcolw:220px}
.rp-dow-m{display:none}
.rp-weeks.rp-wmcol .rp-dow{grid-template-columns:var(--mcolw) var(--gut) 1fr}
.rp-weeks.rp-wmcol .rp-dow-m{display:flex;align-items:center;gap:6px;font-size:10.5px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:var(--ink-3);padding:0 12px 6px;align-self:end}
.rp-mgroup{display:grid;grid-template-columns:minmax(0,1fr);width:100%}
.rp-weeks.rp-wmcol .rp-mgroup{grid-template-columns:var(--mcolw) minmax(0,1fr)}
.rp-mplan{display:none;border-top:3px solid var(--mline);background:var(--paper);background-image:repeating-linear-gradient(135deg,transparent 0 9px,var(--dline) 9px 10px);border-left:1px solid var(--rule)}
.rp-weeks.rp-wmcol .rp-mplan{display:block}
.rp-mpsticky{position:sticky;top:34px;padding:12px 10px 14px}
.rp-mpsticky .rp-mbig{font-size:26px;cursor:pointer}
.rp-mpsticky .rp-gsmall{margin:3px 0 8px}
.rp-mpsticky .rp-tasks{padding:0;max-width:none}
.rp-mplan.rp-over{box-shadow:inset 0 0 0 2px var(--accent)}
.rp-mbars{position:sticky;top:34px;z-index:4;margin-left:var(--gut)}
.rp-weeks.rp-wmcol .rp-mbars{display:none}
.rp-mbar{display:none;margin:8px 0 10px;border:1px solid var(--rule);border-radius:10px;background:var(--sheet);box-shadow:0 6px 18px rgba(28,34,48,.08)}
.rp-mbar.rp-on{display:block}
.rp-mbarhead{display:flex;align-items:center;gap:14px;padding:8px 12px}
.rp-mbarname{display:flex;flex-direction:column;line-height:1.05;cursor:pointer;flex:none}
.rp-mbarname b{font-family:var(--display);font-weight:800;font-size:21px;letter-spacing:.04em;text-transform:uppercase}
.rp-mbarname small{font-size:10px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:var(--ink-3)}
.rp-mchips{display:flex;flex-wrap:wrap;gap:6px;flex:1;min-width:0}
.rp-mchip{display:inline-flex;align-items:center;gap:5px;max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12.5px;padding:3px 9px;border-radius:999px;background:var(--chip-hover);border:1px solid var(--rule)}
.rp-mchip svg{width:12px;height:12px;flex:none}
.rp-mchipnone{font-size:12px;color:var(--ink-3)}
.rp-mbarbody{border-top:1px solid var(--rule);max-height:50vh;overflow:auto}
.rp-mbarbody .rp-tasks{max-width:none}
.rp-mbar.rp-over{box-shadow:0 0 0 2px var(--accent)}
.rp-days .rp-dcol.rp-wkend{flex:.55;min-width:84px}
.rp-mcoltog{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;padding:0;border:1px solid transparent;border-radius:6px;background:none;color:var(--ink-3);cursor:pointer;flex:none}
.rp-mcoltog:hover{border-color:var(--rule);background:var(--sheet);color:var(--ink)}
.rp-mcoltog .rp-ico{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linejoin:round}
.rp-addday::placeholder{opacity:1}
/* Weeks: plain task rows (a card shows on hover), a touch heavier; under each, just its due date and estimate */
.rp-wrow .rp-tasks .rp-text{font-weight:500;color:var(--ink)}
.rp-wrow .rp-tasks>.rp-card{border-radius:8px;background:transparent;border-color:transparent;margin:0;width:fit-content;max-width:100%;box-sizing:border-box;padding-right:10px}
.rp-wrow .rp-tasks>.rp-card:hover{background:var(--chip-hover);border-color:var(--rule)}
.rp-wrow .rp-tasks .rp-meta>.rp-plan,.rp-wrow .rp-tasks .rp-meta>.rp-tracked{display:none}
/* Weeks: a planned project is a bold row with its flag, not a bar */
.rp-wrow .rp-tasks>.rp-proj{border-color:transparent;background:transparent;width:fit-content;max-width:100%;margin:0}
.rp-wrow .rp-tasks>.rp-proj:hover,.rp-wrow .rp-tasks>.rp-proj.rp-open{border-color:var(--rule);background:var(--chip-hover)}
.rp-wrow .rp-tasks>.rp-proj>.rp-phead{font-size:14px;font-weight:650;padding-right:12px}
/* Text keeps a soft outline in the sheet's color, so a month line or day number behind it never cuts through */
.rp-wrow .rp-tasks .rp-text,.rp-wrow .rp-tasks .rp-meta,.rp-wrow .rp-tasks .rp-phead{text-shadow:0 0 2px var(--sheet),0 0 2px var(--sheet),0 0 4px var(--sheet),0 0 6px var(--sheet)}
/* Hover buttons: one icon each */
#${PANEL_ID} .rp-act.rp-iact{padding:3px!important;border-radius:6px;display:inline-flex;align-items:center;justify-content:center;line-height:0}
.rp-aico{width:15px;height:15px;display:block;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.rp-aico .rp-fill{fill:currentColor;stroke:none}
.rp-actions,.rp-pacts{align-items:center}
@media (max-width: 600px){#${PANEL_ID} .rp-kebab .rp-aico{width:19px;height:19px}}
/* View keys: little key caps on the tabs while you point at the tab bar */
.rp-viewtabs .rp-pill{position:relative}
.rp-cap{position:absolute;top:-8px;right:-3px;z-index:2;font:700 10px/1 var(--body);color:var(--ink-2);background:var(--sheet);border:1px solid var(--rule);border-bottom-width:2px;border-radius:4px;padding:2px 4px;opacity:0;pointer-events:none;transition:opacity .12s}
.rp-cap:empty{display:none}
@media (hover:hover){.rp-viewtabs:hover .rp-cap{opacity:1}}
/* Month plan column: a project's name keeps its room; its due date wraps under it if there isn't space */
.rp-mplan .rp-phead{flex-wrap:wrap;row-gap:0}
.rp-mplan .rp-phead>.rp-count{order:1}
.rp-mplan .rp-phead>.rp-chip{order:2;margin-left:48px;flex:0 0 auto;font-size:11.5px;font-weight:500}
/* Categories, projects and milestones read a touch heavier than tasks */
.rp-mitem[data-node] .rp-mlab,.rp-trow[data-node] .rp-plabel{font-weight:500}
.rp-mitem[data-node] .rp-mlab .rp-edit{font-weight:500}
/* Dialogs that are mostly a message stay a readable width */
.rp-modal:has(.rp-narrow){max-width:min(440px,94vw);box-sizing:border-box}
/* Click a category, project or milestone's name in its menu to rename it */
.rp-ntitle{cursor:text;border-radius:6px;margin-left:-4px;padding:0 4px}
.rp-ntitle:hover{background:var(--chip-hover);box-shadow:inset 0 0 0 1px var(--rule)}
.rp-ntitle-input{font-family:var(--display);font-weight:700;font-size:22px;margin:0 0 10px -4px;padding:0 4px;width:100%;box-sizing:border-box;border:1px solid var(--accent);border-radius:6px;background:var(--sheet);color:var(--ink);outline:none}
`;

/* Labs add-on: Calendar (switch: labs_calendar). Your Google Calendar events on Schedule and Today, read through the
 * Google extension by RoamJS (Roam Depot), which keeps your sign-in, your linked calendars and its filters.
 * Events are only shown, never written to the graph. Its API:
 *   window.roamjs.extension.google.fetchGoogleCalendar({ startDatePageTitle, endDatePageTitle })
 *   → [{ text, event? }]: one node per event (event = Google's own event: summary, start/end, htmlLink, location),
 *     and text-only nodes for errors ("Error: …") or for no events. */
const CAL_LAB = labHooks("calendar", "Calendar", 'Your Google Calendar events on Schedule and Today, read through the Google extension by RoamJS (install it from Roam Depot and sign in there; its linked calendars and filters apply). Nothing is written to your graph.', 2);


/* ---- labs: calendar (data) ---- */
const CAL = { days: {}, fetched: {}, loading: false, tried: {}, error: "", nagged: 0 };
const CAL_STALE = 60 * 60 * 1000; // after an hour, drawing new blocks suggests a refresh
const calOn = () => labsOn("calendar");
const calApi = () => window.roamjs && window.roamjs.extension && window.roamjs.extension.google && window.roamjs.extension.google.fetchGoogleCalendar;
const calDays = (from, to) => {
  const out = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
};
const calWeek = (ws) => [ws, addDays(ws, 6)];
/* One Google event → what each day shows of it: timed (start, end in minutes) or all day. */
function calParse(ev) {
  const base = { title: ev.summary || "(busy)", link: ev.htmlLink || "", where: ev.location || "", free: ev.transparency === "transparent" };
  if (ev.start && ev.start.dateTime) {
    const s = new Date(ev.start.dateTime);
    const e = new Date((ev.end && ev.end.dateTime) || ev.start.dateTime);
    const end = sameDay(s, e) ? e.getHours() * 60 + e.getMinutes() : 24 * 60;
    return [{ ...base, day: ymd(s), start: s.getHours() * 60 + s.getMinutes(), end: Math.max(end, s.getHours() * 60 + s.getMinutes() + 15) }];
  }
  if (ev.start && ev.start.date) {
    // All day: Google's end date is the day after the last one.
    const s = parseYmd(ev.start.date);
    const e = ev.end && ev.end.date ? addDays(parseYmd(ev.end.date), -1) : s;
    return calDays(s, e < s ? s : e).map((d) => ({ ...base, day: ymd(d), allDay: true }));
  }
  return [];
}
async function calFetch(from, to, quiet) {
  const f = calApi();
  if (!f) {
    CAL.error = "missing";
    if (!quiet) toast("The calendar needs the Google extension by RoamJS (Roam Depot), signed in to your Google account.");
    return render();
  }
  if (CAL.loading) return;
  CAL.loading = true;
  render();
  try {
    const nodes = (await f({ startDatePageTitle: dayTitle(from), endDatePageTitle: dayTitle(to) })) || [];
    const days = calDays(from, to);
    for (const d of days) {
      CAL.days[ymd(d)] = [];
      CAL.fetched[ymd(d)] = Date.now();
    }
    for (const n of nodes) if (n && n.event) for (const x of calParse(n.event)) if (CAL.days[x.day]) CAL.days[x.day].push(x);
    for (const d of days) CAL.days[ymd(d)].sort((a, b) => (a.allDay ? -1 : b.allDay ? 1 : a.start - b.start));
    const err = nodes.find((n) => n && !n.event && /^Error/i.test(n.text || ""));
    CAL.error = err ? err.text.replace(/^Error:\s*/i, "") : "";
    if (!quiet) toast(CAL.error ? `Calendar: ${CAL.error}` : "Calendar updated");
  } catch (e) {
    CAL.error = (e && e.message) || "Couldn't reach Google Calendar";
    if (!quiet) toast(`Calendar: ${CAL.error}`);
  }
  CAL.loading = false;
  render();
}
/* The first time a week (Schedule) or day (Today) is shown, its events are fetched once by themselves. */
function calAuto(from, to) {
  const k = `${ymd(from)}:${ymd(to)}`;
  if (CAL.tried[k] || !calApi() || calDays(from, to).every((d) => CAL.fetched[ymd(d)])) return;
  CAL.tried[k] = true;
  setTimeout(() => calFetch(from, to, true), 0);
}
const calOldest = (from, to) => Math.min(...calDays(from, to).map((d) => CAL.fetched[ymd(d)] || 0));
const calAgo = (t) => {
  const m = Math.round((Date.now() - t) / 60000);
  return m < 1 ? "just now" : m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`;
};
function calStatus(from, to) {
  if (CAL.error === "missing" || !calApi()) return "";
  if (CAL.loading) return `<span class="rp-calstat">updating…</span>`;
  if (CAL.error) return `<span class="rp-calstat rp-warntxt" title="${esc(CAL.error)}">${esc(CAL.error.length > 48 ? `${CAL.error.slice(0, 46)}…` : CAL.error)}</span>`;
  const t = calOldest(from, to);
  return t ? `<span class="rp-calstat">updated ${calAgo(t)}</span>` : "";
}

/* ---- labs: calendar (views) ---- */
/* Schedule: a refresh button for the week, events at their times in each day, all-day events in the No time row. */
/* Without the Google extension, the Calendar button explains how to get it (and how to hide the button). */
const CAL_ICON = `<svg viewBox="0 0 24 24" class="rp-ico" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>`;
const calSetupBtn = (cls = "") => `<button class="rp-pill rp-tiny ${cls}" data-act-global="cal:about" title="Show your Google Calendar here">${CAL_ICON} Calendar</button>`;
function calAbout() {
  return modal(
    `<div class="rp-narrow"><div class="rp-modal-title">See your Google Calendar here</div>
     <div>Block &amp; Conquer shows your events beside your time blocks, read through the free <b>Google</b> extension by RoamJS. It keeps your sign-in and which calendars to show. Nothing is written to your graph.</div>
     <ol class="rp-calsteps"><li>In Roam, open <b>Settings › Roam Depot › Browse</b> and search “Google”.</li><li>Install it, then sign in to Google in its settings.</li><li>Come back here: your events show up by themselves.</li></ol>
     <div class="rp-row"><button class="rp-primary" data-v="ok">Got it</button><button data-v="hide">Hide the Calendar button</button></div></div>`,
    (bg, done) => bg.querySelectorAll("button[data-v]").forEach((b) => b.addEventListener("click", () => done(b.dataset.v)))
  ).then((v) => {
    if (v !== "hide") return;
    setSetting("showCalendar", false);
    labStop("calendar");
    toast("Calendar hidden. Turn it back on in Settings › Schedule.");
    render();
  });
}
CAL_LAB.schedBar.push((ws) => {
  if (!calOn()) return "";
  if (!calApi()) return `<span class="rp-vsep"></span>${calSetupBtn()}`;
  const [a, b] = calWeek(ws);
  calAuto(a, b);
  return `<span class="rp-vsep"></span><button class="rp-pill rp-tiny" data-calrefresh="${ymd(a)}:${ymd(b)}" title="Get this week's events from Google Calendar again">↻ Calendar</button>${calStatus(a, b)}`;
});
CAL_LAB.schedDay.push((d, { startMin, endMin, ppm }) => {
  if (!calOn()) return null;
  const evs = CAL.days[ymd(d)] || [];
  const timed = evs.filter((e) => !e.allDay && e.end > startMin && e.start < endMin);
  // Overlapping events side by side, in the right part of the day (time blocks keep the rest).
  const lanes = [];
  for (const e of timed) {
    let i = lanes.findIndex((end) => end <= e.start);
    if (i < 0) i = lanes.push(0) - 1;
    lanes[i] = e.end;
    e.lane = i;
  }
  const n = Math.max(1, lanes.length);
  const col = timed
    .map((e) => {
      const top = (Math.max(e.start, startMin) - startMin) * ppm;
      const h = Math.max(14, (Math.min(e.end, endMin) - Math.max(e.start, startMin)) * ppm);
      const w = 44 / n;
      return `<a class="rp-calev ${e.free ? "rp-calfree" : ""} ${h < 30 ? "rp-short" : ""}" ${e.link ? `href="${esc(e.link)}" target="_blank" rel="noopener"` : ""} style="top:${top}px;height:${h}px;right:${3 + e.lane * w}%;width:${w - 1}%" title="${esc(`${tmRange(e.start, e.end)} ${e.title}${e.where ? `\n${e.where}` : ""}\n(Google Calendar)`)}"><b>${esc(e.title)}</b><small>${tmRange(e.start, e.end)}</small></a>`;
    })
    .join("");
  const untimed = evs
    .filter((e) => e.allDay)
    .map((e) => `<a class="rp-calchip" ${e.link ? `href="${esc(e.link)}" target="_blank" rel="noopener"` : ""} title="${esc(`${e.title} (all day, Google Calendar)`)}">${esc(e.title)}</a>`)
    .join("");
  return { col, untimed };
});
/* Today: the day's events above its time blocks, with a refresh button. */
CAL_LAB.dayEvents.push((d) => {
  if (!calOn()) return "";
  if (!calApi()) return `<div class="rp-calsetup">${calSetupBtn()}</div>`;
  calAuto(d, d);
  const evs = CAL.days[ymd(d)] || [];
  const rows = evs
    .map((e) => `<a class="rp-calrow ${e.free ? "rp-calfree" : ""}" ${e.link ? `href="${esc(e.link)}" target="_blank" rel="noopener"` : ""}><span class="rp-caltime">${e.allDay ? "All day" : tmRange(e.start, e.end)}</span><span class="rp-caltitle">${esc(e.title)}</span>${e.where ? `<span class="rp-calwhere">${esc(e.where)}</span>` : ""}</a>`)
    .join("");
  const fetched = CAL.fetched[ymd(d)];
  return `<section class="rp-calday"><div class="rp-calhead"><span class="rp-colhead rp-inline">Calendar</span>${calStatus(d, d)}<span style="flex:1"></span><button class="rp-pill rp-tiny" data-calrefresh="${ymd(d)}:${ymd(d)}" title="Get today's events from Google Calendar again">↻ Refresh</button></div>
    ${rows || (fetched ? `<div class="rp-calnone">No events.</div>` : "")}</section>`;
});

/* ---- labs: calendar (events) ---- */
CAL_LAB.click.push((t) => {
  const el = t.closest("[data-calrefresh]");
  if (!el) return false;
  const [a, b] = el.dataset.calrefresh.split(":").map(parseYmd);
  calFetch(a, b);
  return true;
});
/* Starting a new block in the Schedule when the week's events are an hour old or more: suggest a refresh (once an hour).
 * A click on an event opens it in Google Calendar instead of starting a block. */
function calMouseDown(e) {
  if (!calOn() || !document.getElementById(PANEL_ID)) return;
  if (e.target.closest(".rp-calev,.rp-calchip")) {
    e.stopPropagation();
    return;
  }
  if (ui.view !== "schedule" || !e.target.closest("[data-scol]") || e.target.closest("[data-tb]")) return;
  const [a, b] = calWeek(weekStartOf(ui.date));
  const t = calOldest(a, b);
  if (!calApi() || CAL.loading || (t && Date.now() - t < CAL_STALE) || Date.now() - CAL.nagged < CAL_STALE) return;
  CAL.nagged = Date.now();
  toast(t ? `Your calendar was last updated ${calAgo(t)}. Click ↻ Calendar above to see any new events.` : "Click ↻ Calendar above to see this week's events while you lay it out.");
}
CAL_LAB.load.push(() => document.addEventListener("mousedown", calMouseDown, true));
CAL_LAB.unload.push(() => document.removeEventListener("mousedown", calMouseDown, true));


/* ---- labs: calendar (styles) ---- */
CAL_LAB.css.push(`
.rp-calev{position:absolute;box-sizing:border-box;z-index:3;display:flex;flex-direction:column;overflow:hidden;padding:2px 5px;border-radius:6px;border:1px solid color-mix(in srgb,var(--accent) 55%,transparent);background:repeating-linear-gradient(135deg,color-mix(in srgb,var(--accent) 10%,var(--sheet)) 0 6px,color-mix(in srgb,var(--accent) 17%,var(--sheet)) 6px 12px);color:var(--ink);text-decoration:none;font-size:10.5px;line-height:1.25;cursor:pointer}
.rp-calev b{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rp-calev small{color:var(--ink-2);font-size:9.5px;white-space:nowrap}
.rp-calev.rp-short small{display:none}
.rp-calev:hover{border-color:var(--accent);z-index:4}
.rp-calfree{opacity:.6}
.rp-calchip{display:inline-block;max-width:100%;box-sizing:border-box;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin:1px 2px;padding:1px 7px;border-radius:999px;font-size:10.5px;color:var(--ink);text-decoration:none;background:color-mix(in srgb,var(--accent) 12%,var(--sheet));border:1px solid color-mix(in srgb,var(--accent) 40%,transparent)}
.rp-calstat{font-size:11.5px;color:var(--ink-3);margin-left:6px;white-space:nowrap}
.rp-calday{margin:0 0 14px;padding:8px 12px 10px;border:1px solid var(--rule);border-radius:12px;background:var(--sheet)}
.rp-calhead{display:flex;align-items:center;gap:6px;margin-bottom:4px}
.rp-calrow{display:flex;align-items:baseline;gap:10px;padding:3px 4px;border-radius:6px;color:var(--ink);text-decoration:none;font-size:13px}
.rp-calrow:hover{background:var(--chip-hover)}
.rp-caltime{flex:none;min-width:92px;font-size:12px;font-weight:600;color:var(--accent);font-variant-numeric:tabular-nums}
.rp-caltitle{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rp-calwhere{font-size:11.5px;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rp-calnone{font-size:12.5px;color:var(--ink-3);padding:2px 4px}
.rp-calsetup{display:flex;justify-content:flex-end;margin:-4px 0 8px}
.rp-calsteps{margin:8px 0 4px;padding-left:20px;line-height:1.6}
[data-act-global="cal:about"] .rp-ico{width:13px;height:13px;fill:none;stroke:currentColor;stroke-width:2;vertical-align:-2px}
`);
/* Labs add-on: Collaboration (switch: labs_collab). For shared graphs: people on projects, milestones and tasks,
 * each person's own plans, and one switch for whose work you see (Mine · Mine + progress · Everyone).
 *
 * In the graph:
 *   a task:                {{[[TODO]]}} Pilot the survey with [[Ben Okafor]]       (people in the lab's format)
 *   a project / milestone: Owner:: [[Michael]]   Watching:: [[Ana Ruiz]] [[Dana Levi]]   (lines under it)
 *   plans:                 Day plan #[[Plans/Michael]]   Week plan #[[Plans/Michael]]   Month plan #[[Plans/Michael]]
 *   roster:                Block & Conquer/People   >  [[Ana Ruiz]]  >  Photo:: ![](…)  Roam user:: Ana Ruiz  Status:: former */
const CO_LAB = labHooks("collab", "Collaboration", "For shared graphs. People on projects, milestones and tasks; each person's own plans; and a switch for whose work you see (Mine · Mine + progress · Everyone).", 3);


/* ---- labs: collaboration (people) ---- */
const coOn = () => labsOn("collab");
const coMe = () => String(ui.coMe ?? setting("collabMe", "") ?? "").trim();
const coFmt = () => String(setting("collabFormat", "[[{name}]]") || "[[{name}]]").trim();
const coPlansFmt = () => "[[Plans/{name}]]"; // the same for every graph
const coLens = () => (coOn() && coMe() ? ui.coLens || setting("collabLens", "mine") : "all");
const coSame = (a, b) => String(a || "").toLowerCase() === String(b || "").toLowerCase();
const coIsMe = (name) => coSame(name, coMe());
const peopleTitle = () => `${prefix()}/People`;
NODE_ATTRS.owner = NODE_ATTRS.owners = "owner";
NODE_ATTRS.watching = NODE_ATTRS.watchers = "watching";

/* How a person is written, and how to find people in text. A plain [[{name}]] format can't tell people from other
 * pages, so then only people on the roster count; a format with something of its own ([[People/{name}]], #{name}) finds
 * anyone written that way. */
function coWrite(name) {
  return coFmt().replace("{name}", name);
}
function coPattern() {
  const f = coFmt();
  const i = f.indexOf("{name}");
  const pre = f.slice(0, i);
  const post = f.slice(i + 6);
  const inner = post ? "([^\\]\\n]+?)" : "([\\w\\-/.]+)";
  return { re: new RegExp(reEsc(pre) + inner + reEsc(post), "g"), distinct: !(pre === "[[" && post === "]]") };
}
function coRoster() {
  const uid = pageUidByTitle(peopleTitle());
  if (!uid) return [];
  const { re } = coPattern();
  return childrenOf(uid)
    .map((b) => {
      const m = [...b.string.matchAll(re)][0] || [...b.string.matchAll(/\[\[([^\]]+)\]\]/g)][0];
      if (!m) return null;
      const a = {};
      for (const c of childrenOf(b.uid))
        if (isAttrLine(c.string)) a[c.string.slice(0, c.string.indexOf("::")).trim().toLowerCase()] = c.string.slice(c.string.indexOf("::") + 2).trim();
      const photo = (String(a.photo || "").match(/!\[[^\]]*\]\(([^)]+)\)/) || String(a.photo || "").match(/(https?:\/\/\S+)/) || [])[1] || null;
      return { name: m[1].trim(), uid: b.uid, photo, roamUser: a["roam user"] || "", former: /former|archived|inactive/i.test(a.status || "") };
    })
    .filter(Boolean);
}
/* People named in a string, as names. */
function coPeopleIn(s) {
  const { re, distinct } = coPattern();
  const roster = coPeople();
  const out = [];
  for (const m of String(s || "").matchAll(re)) {
    const n = m[1].trim();
    const r = roster.find((p) => coSame(p.name, n));
    if ((r || distinct) && !out.some((x) => coSame(x, n))) out.push(r ? r.name : n);
  }
  return out;
}
/* Everyone known: the roster, plus anyone named in the lab's format (cached with the snapshot). */
let coCache = null;
function coPeople() {
  if (coCache && coCache.at === snapAt) return coCache.people;
  coCache = { at: snapAt, people: coRoster() };
  return coCache.people;
}
const coActive = () => coPeople().filter((p) => !p.former);
const coPerson = (name) => coPeople().find((p) => coSame(p.name, name)) || { name, photo: null, former: false };
const CO_COLORS = ["#2D4CC2", "#B4452C", "#1F7A5A", "#7A4BB5", "#9A6A12", "#0E7490", "#BE185D", "#4D5B70"];
function coColor(name) {
  let h = 0;
  for (const ch of String(name).toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return CO_COLORS[h % CO_COLORS.length];
}
const coInitials = (name) => String(name).split(/[\s/]+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("");
function coAv(name, size = 20, faded = false) {
  const p = coPerson(name);
  const st = `width:${size}px;height:${size}px;font-size:${Math.round(size * 0.42)}px${faded ? ";opacity:.45" : ""}`;
  return p.photo
    ? `<img class="rp-av" src="${esc(p.photo)}" alt="" title="${esc(p.name)}" style="${st};object-fit:cover">`
    : `<span class="rp-av" title="${esc(p.name)}" style="${st};background:${coColor(p.name)}">${esc(coInitials(p.name))}</span>`;
}
function coStack(names, size = 18) {
  if (!names.length) return "";
  return `<span class="rp-avs">${names.slice(0, 2).map((n) => coAv(n, size)).join("")}${names.length > 2 ? `<span class="rp-avmore">+${names.length - 2}</span>` : ""}</span>`;
}
const coFirst = (name) => (coIsMe(name) ? "You" : String(name).split(" ")[0]);

/* ---- labs: collaboration (who's on what) ---- */
const coAttrNames = (n, key) => (n && n.attrs && n.attrs[key] ? coNamesIn(n.attrs[key].value) : []);
/* In an Owner:: or Watching:: line, any [[link]] is a person, whatever the format. */
function coNamesIn(v) {
  const out = coPeopleIn(v);
  for (const m of String(v || "").matchAll(/\[\[([^\]]+)\]\]/g)) if (!out.some((x) => coSame(x, m[1]))) out.push(m[1].trim());
  return out;
}
const coOwners = (n) => coAttrNames(n, "owner");
const coWatchers = (n) => coAttrNames(n, "watching");
/* Whose task this is: the people named on it; else whoever owns its nearest milestone or project. */
function coTaskOwners(task, full) {
  const named = coPeopleIn(task.raw);
  if (named.length) return { names: named, via: null };
  for (let n = organize(full).nodeOf[task.uid]; n; n = n.parent) if (coOwners(n).length) return { names: coOwners(n), via: n };
  return { names: [], via: null };
}
/* Tasks nobody is on are yours if you wrote them (Roam records who made each block). */
let coCreators = null;
function coCreatedByMe(uid) {
  const api0 = window.roamAlphaAPI;
  const me = api0 && api0.user && api0.user.uid && api0.user.uid();
  if (!me) return true;
  if (!coCreators || coCreators.at !== snapAt) {
    const rows = q(`[:find ?uid ?cu :where [?todo :node/title "TODO"] [?b :block/refs ?todo] [?b :block/uid ?uid] [?b :create/user ?u] [?u :user/uid ?cu]]`);
    coCreators = { at: snapAt, map: Object.fromEntries(rows) };
  }
  const c = coCreators.map[uid];
  return !c || c === me;
}
function coIsMine(task, full) {
  const o = coTaskOwners(task, full);
  return o.names.length ? o.names.some(coIsMe) : coCreatedByMe(task.uid);
}
CO_LAB.taskFilter.push((t, full) => coLens() === "all" || coIsMine(t, full));

/* Plans: each person's carry their tag. Everyone view: look at someone else's day. */
const coTagFor = (name) => {
  const f = coPlansFmt().replace("{name}", name);
  return f.startsWith("#") ? f : `#${f}`;
};
const coViewingOther = () => coOn() && coMe() && coLens() === "all" && ui.coViewAs && !coIsMe(ui.coViewAs);
CO_LAB.planOwner = () => (coOn() && coMe() ? coTagFor(coViewingOther() ? ui.coViewAs : coMe()) : "");
CO_LAB.planOfOther = () => !!coViewingOther();

/* ---- labs: collaboration (views) ---- */
const coToolbar = (v) => {
  if (!coOn() || v === "stats") return "";
  if (!coMe()) return `<button class="rp-pill" data-coact="me" title="Pick who you are, to see your own work">Who are you?</button>`;
  const l = coLens();
  const b = (k, label) => `<button class="rp-pill ${l === k ? "rp-on" : ""}" data-colens="${k}">${label}</button>`;
  return `<div class="rp-seg rp-lens" title="Whose work you see">${coAv(coMe(), 24)}${b("mine", "Mine")}${b("progress", "Mine + progress")}${b("all", "Everyone")}</div>`;
};
coToolbar.rank = 10; // the people filter sits first, in the middle of the toolbar
CO_LAB.toolbar.push(coToolbar);

/* @ in task text offers people from the roster, written in your people format. */
CO_LAB.mentions.push(() =>
  coOn() ? { trigger: "@", items: () => coPeople().filter((p) => !p.former).map((p) => ({ label: p.name, note: coIsMe(p.name) ? "you" : "", insert: coWrite(p.name) })) } : null
);
/* People tagged on a task show as icons beside it, not in its text. */
CO_LAB.strip.push((t) => {
  if (!coOn()) return t;
  const { re, distinct } = coPattern();
  const roster = coPeople();
  return t.replace(re, (m, n) => (distinct || roster.some((p) => coSame(p.name, n.trim())) ? "" : m)).replace(/\s{2,}/g, " ").trim();
});
/* A task's people as icons beside its other labels (their names are left out of its text, and show on hover). */
CO_LAB.chips.push((task) => {
  if (!coOn() || !task) return "";
  const named = coPeopleIn(task.raw);
  if (!named.length) return "";
  return `<span class="rp-chip rp-with" title="${esc(named.map((n) => (coIsMe(n) ? "You" : n)).join(", "))}">${coStack(named, 16)}</span>`;
});
CO_LAB.mitem.push((n) => (coOn() && n ? coStack([...coOwners(n), ...coWatchers(n).filter((w) => !coOwners(n).some((o) => coSame(o, w)))]) : ""));
CO_LAB.detail.push((task, snap) => {
  if (!coOn() || !task) return "";
  const o = coTaskOwners(task, snap.full || snap);
  const who = o.names.length
    ? `${o.names.map((n) => `<span class="rp-avline">${coAv(n, 18, !!o.via)} ${esc(coIsMe(n) ? "You" : n)}</span>`).join(" ")}${o.via ? ` <span class="rp-dim">via ${esc(o.via.label)}</span>` : ""}`
    : `<span class="rp-dim">No one</span>`;
  return `<dt>People</dt><dd>${who} <button class="rp-link" data-cotag="${esc(task.uid)}">Tag someone</button></dd>`;
});
/* A node's ⋯ menu: who owns it and who watches it; flip anyone, remove, or add someone. */
CO_LAB.nodeMenu.push((n) => {
  if (!coOn() || n.type === "category") return "";
  const own = coOwners(n);
  const watch = coWatchers(n).filter((w) => !own.some((o) => coSame(o, w)));
  // The same row as a task's People, plus each person's role (click it to switch) and ×.
  const who = (name, owns) => `<span class="rp-avline rp-nperson">${coAv(name, 18)} ${esc(coIsMe(name) ? "You" : name)}
    <button class="rp-link rp-nrole" data-v="co:${owns ? "watch" : "own"}:${esc(name)}" title="Click to make them ${owns ? "a watcher" : "an owner"}">${owns ? "owns" : "watching"}</button><button class="rp-link rp-nrm" data-v="co:rm:${esc(name)}" title="Remove ${esc(name)}">×</button></span>`;
  const list = [...own.map((p) => who(p, true)), ...watch.map((p) => who(p, false))].join(" ");
  return `<dt>People</dt><dd>${list || `<span class="rp-dim">No one</span>`} <button class="rp-link" data-v="co:add">Tag someone</button></dd>`;
});
const coDefault = (n) => (/^own/i.test(setting(n.type === "milestone" ? "collabMilestone" : "collabProject", n.type === "milestone" ? "Owns it" : "Watching")) ? "owner" : "watching");

/* Today, Mine + progress: the milestones of the projects you're on, in a column on the right. */
function coDone(full) {
  if (full.coDone) return full.coDone;
  const rows = q(`[:find ?uid ?s ?pt :where [?d :node/title "DONE"] [?b :block/refs ?d] [?b :block/string ?s] [?b :block/uid ?uid] [?b :block/page ?p] [?p :node/title ?pt]]`);
  const org = organize(full);
  const by = {};
  for (const [, s, pt] of rows) {
    if (pt === projectsTitle()) continue;
    const links = [...s.matchAll(/\[\[([^\]]+)\]\]|#([\w\-/]+)/g)].map((m) => m[1] || m[2]);
    // The deepest node it names (else its page), and everything above it, like an open task.
    const named = links.map((t) => nodeByTitle(org, t)).filter(Boolean);
    const pick = (list) => list.reduce((a, c) => (!a || c.depth > a.depth ? c : a), null);
    for (let n = named.length ? pick(named) : nodeByTitle(org, pt); n; n = n.parent) by[n.uid] = (by[n.uid] || 0) + 1;
  }
  return (full.coDone = by);
}
/* You're on a project or milestone if you own or watch it, or something under it, or a task in it names you. */
const coInvolved = (n) => [...coOwners(n), ...coWatchers(n)].some(coIsMe) || n.children.some(coInvolved) || nodeTasks(n).some((t) => coPeopleIn(t.raw).some(coIsMe));
function coProjectsOf(full) {
  const org = organize(full);
  if (!org.tree) return [];
  return Object.values(org.tree.nodes).filter((n) => n.type === "project" && !n.done && coInvolved(n));
}
CO_LAB.dayRail.push((snap) => {
  if (coLens() !== "progress") return "";
  const full = snap.full || snap;
  const done = coDone(full);
  const t = today();
  const projs = coProjectsOf(full)
    .map((p) => {
      const people = [...coOwners(p), ...coWatchers(p)];
      const mineMs = p.children.filter((c) => coOwners(c).some(coIsMe)).map((c) => c.label);
      const role = [...(mineMs.length ? [`You own ${mineMs.join(", ")}`] : coOwners(p).some(coIsMe) ? ["You own it"] : []), coWatchers(p).some(coIsMe) ? (mineMs.length ? "watching the rest" : "Watching") : ""].filter(Boolean).join(" · ") || "You have tasks here";
      const rows = p.children
        .filter((c) => !c.done && c.type === "milestone")
        .map((c) => {
          const open = nodeTasks(c).length;
          const d = done[c.uid] || 0;
          const total = open + d;
          const late = c.due && c.due < t;
          const o = coOwners(c)[0];
          const due = c.due ? (late ? `${Math.round((t - c.due) / DAY_MS)} days late` : shortDate(c.due).replace(/^\w+, /, "")) : "";
          return `<button class="rp-msrow" data-coms="${esc(c.uid)}">${o ? coAv(o, 20) : `<span class="rp-av rp-avnone"></span>`}<div class="rp-mslab"><span>${esc(c.label)}</span><i><b style="width:${total ? Math.round((d / total) * 100) : 0}%;${late ? "background:var(--warn)" : ""}"></b></i></div><span class="rp-msnum ${late ? "rp-late" : ""}">${d}/${total}<br>${esc(due)}</span></button>`;
        })
        .join("");
      return `<div class="rp-proj rp-open"><div class="rp-phead">${nodeIco(p)}<span class="rp-plabel">${esc(p.label)}</span>${coStack(people)}</div><div class="rp-pbody"><div class="rp-msrole">${esc(role)}</div>${rows || `<div class="rp-empty">No open milestones.</div>`}</div></div>`;
    })
    .join("");
  return `<aside class="rp-rail rp-scroll" data-scroll="corail"><div class="rp-colhead">Projects you're on</div>${projs || `<div class="rp-empty">You aren't on any projects yet. Add yourself in a project's ⋯ menu in the Master list.</div>`}
    ${projs ? `<div class="rp-empty" style="text-align:left">Milestones only. Click one to open it in the Master list.</div>` : ""}</aside>`;
});
/* Today, Everyone: whose day you're looking at, in place of the add-a-task box. */
CO_LAB.dayTop.push(() => {
  if (coLens() !== "all") return "";
  const cur = ui.coViewAs || coMe();
  const people = [coMe(), ...coActive().map((p) => p.name).filter((n) => !coIsMe(n))];
  if (people.length < 2) return ""; // no one else yet: keep the add-a-task box
  return `<div class="rp-seg rp-who">${people.map((n) => `<button class="rp-pill ${coSame(n, cur) ? "rp-on" : ""}" data-coview="${esc(n)}">${coAv(n, 20)} ${esc(coFirst(n))}</button>`).join("")}</div>`;
});

/* ---- labs: collaboration (with Roadmaps) ----
 * Roadmaps reads these hooks if it's there: stage and roadmap owners as avatars, and only the roadmaps you're on in
 * Mine and Mine + progress. */
CO_LAB.nodeBadge.push((n) => (coOn() ? coStack(coOwners(n), 18) : ""));
/* Nobody is on it yet: no owner or watcher anywhere in it, and no task in it names anyone. */
const coUnclaimed = (n) => ![...coOwners(n), ...coWatchers(n)].length && n.children.every(coUnclaimed) && nodeTasks(n).every((t) => !coPeopleIn(t.raw).length);
// Mine shows what you're on, plus what nobody has claimed yet (a roadmap you just started, say).
CO_LAB.nodeVisible.push((n) => coLens() === "all" || coInvolved(n) || coUnclaimed(n));

/* ---- labs: collaboration (events) ---- */
async function coPickPerson(title, exclude = []) {
  const list = coActive().filter((p) => !exclude.some((x) => coSame(x, p.name)));
  return modal(
    `<div class="rp-modal-title">${esc(title)}</div>
     <div class="rp-nodelist">${list.map((p) => `<button class="rp-nodepick" data-name="${esc(p.name)}">${coAv(p.name, 22)}<span>${esc(p.name)}${coIsMe(p.name) ? " (you)" : ""}</span></button>`).join("") || `<div class="rp-empty">No one on the roster yet.</div>`}</div>
     <div class="rp-row"><input class="rp-date rp-wide" placeholder="Someone else: their name"><button class="rp-primary" data-v="ok">Add</button></div>`,
    (bg, done) => {
      bg.querySelectorAll("[data-name]").forEach((b) => b.addEventListener("click", () => done(b.dataset.name)));
      const input = bg.querySelector("input");
      const ok = () => input.value.trim() && done(input.value.trim());
      input.addEventListener("keydown", (e) => e.key === "Enter" && ok());
      bg.querySelector("[data-v=ok]").addEventListener("click", ok);
    }
  );
}
/* Write a node's Owner:: and Watching:: lines (removed when empty). */
async function coSetPeople(n, owners, watchers) {
  const kids = childrenOf(n.uid);
  const put = async (label, keys, names) => {
    const cur = kids.find((c) => isAttrLine(c.string) && keys.includes(c.string.slice(0, c.string.indexOf("::")).trim().toLowerCase()));
    const v = names.map((x) => `[[${x}]]`).join(" ");
    if (!names.length) return cur && deleteBlock(cur.uid);
    if (cur) return updateBlock(cur.uid, `${label}:: ${v}`);
    return createBlock(n.uid, `${label}:: ${v}`, 0);
  };
  await put("Owner", ["owner", "owners"], owners);
  await put("Watching", ["watching", "watchers"], watchers);
}
async function coAddToRoster(name) {
  if (coPeople().some((p) => coSame(p.name, name))) return;
  const uid = await ensurePage(peopleTitle());
  await coPeopleHeader(uid);
  await createBlock(uid, coWrite(name));
}
/* The People page explains itself in a collapsed block at the top, like the Projects page. */
const CO_PEOPLE_HEADER = "> **How this page works** (Block & Conquer)";
const CO_PEOPLE_LINES = [
  "One block per person: their name as you write it on tasks, such as `[[Ana Ruiz]]`. People you tag are added here for you.",
  "**Photo:** add a line `Photo::` under the person and drag a picture in, or paste an image link. Without one they get their initials in a color.",
  "**Roam user:** add `Roam user::` with their Roam display name if it's different from how you write their name.",
  "**Former teammates:** add `Status:: former`. They stay on old work but aren't offered when you tag someone.",
  "Who you are and how names are written are set in Block & Conquer's settings, under Labs → Collaboration.",
];
async function coPeopleHeader(pageUid) {
  if (childrenOf(pageUid).some((c) => c.string.trim().startsWith(">"))) return;
  const h = await createBlock(pageUid, CO_PEOPLE_HEADER, 0, undefined, { open: false });
  for (const line of CO_PEOPLE_LINES) await createBlock(h, line);
}
async function coOpenPeople() {
  const uid = await act(async () => {
    const u = await ensurePage(peopleTitle());
    await coPeopleHeader(u);
    return u;
  }, "people page");
  const pageUid = uid || pageUidByTitle(peopleTitle());
  if (pageUid) api().ui.mainWindow.openPage({ page: { uid: pageUid } });
}
CO_LAB.nodeAct.push(async (v, n) => {
  if (!v.startsWith("co:")) return false;
  const [, op, ...rest] = v.split(":");
  const name = rest.join(":");
  let own = coOwners(n);
  let watch = coWatchers(n).filter((w) => !own.some((o) => coSame(o, w)));
  const drop = (l) => l.filter((x) => !coSame(x, name));
  if (op === "add") {
    const who = await coPickPerson(`Add someone to ${n.label}`, [...own, ...watch]);
    if (!who) return true;
    if (coDefault(n) === "owner") own = [...own, who];
    else watch = [...watch, who];
    await act(async () => {
      await coAddToRoster(who);
      await coSetPeople(n, own, watch);
    }, "add someone");
    return true;
  }
  if (op === "own") (own = [...drop(own), name]), (watch = drop(watch));
  else if (op === "watch") (watch = [...drop(watch), name]), (own = drop(own));
  else if (op === "rm") (own = drop(own)), (watch = drop(watch));
  await act(() => coSetPeople(n, own, watch), op === "rm" ? "remove someone" : "change role");
  return true;
});
CO_LAB.click.push((t) => {
  let el;
  if ((el = t.closest("[data-colens]"))) {
    // Switch at once in memory; saving the choice to Roam's settings happens in the background.
    ui.coLens = el.dataset.colens;
    extAPI.settings.set("collabLens", el.dataset.colens);
    if (el.dataset.colens !== "all") ui.coViewAs = null;
    invalidate();
    render();
    return true;
  }
  if ((el = t.closest("[data-coview]"))) {
    ui.coViewAs = coIsMe(el.dataset.coview) ? null : el.dataset.coview;
    invalidate();
    render();
    return true;
  }
  if ((el = t.closest("[data-coms]"))) {
    const n = nodeByUid(el.dataset.coms);
    if (n) {
      const path = [];
      for (let x = n; x; x = x.parent) path.unshift(`n:${x.uid}`);
      ui.mpath = path;
      ui.mcol = path.length - 1;
      ui.masterMode = "columns";
      ui.view = "master";
      render();
    }
    return true;
  }
  if ((el = t.closest("[data-cotag]"))) {
    const uid = el.dataset.cotag;
    const raw = getString(uid);
    coPickPerson("Tag someone on this task", coPeopleIn(raw)).then((who) => {
      if (!who) return;
      act(async () => {
        await coAddToRoster(who);
        await updateBlock(uid, `${getString(uid).trimEnd()} ${coWrite(who)}`);
      }, "tag someone");
    });
    return true;
  }
  if (t.closest("[data-coact=me]")) {
    promptBox("Who are you? Your name as it's written in the graph", "e.g. Ana Ruiz", "").then((v) => {
      if (!v) return;
      ui.coMe = v;
      extAPI.settings.set("collabMe", v);
      act(() => coAddToRoster(v), "add yourself");
    });
    return true;
  }
  return false;
});

/* Show only my plans in Roam: hide teammates' plans (their tag) on daily notes and year pages. */
const CO_STYLE = "rp-collab-hide";
function coHideStyle() {
  document.getElementById(CO_STYLE)?.remove();
  if (!coOn() || !coMe() || setting("collabHide", true) === false) return;
  const f = coPlansFmt().replace(/^#/, "").replace(/^\[\[/, "").replace(/\]\]$/, "");
  const pre = f.slice(0, f.indexOf("{name}")).replace(/"/g, '\\"');
  const mine = f.replace("{name}", coMe()).replace(/"/g, '\\"');
  const s = document.createElement("style");
  s.id = CO_STYLE;
  s.textContent = `.roam-block-container:has(> .rm-block-main [data-tag^="${pre}"]):not(:has(> .rm-block-main [data-tag="${mine}" i])){display:none}`;
  document.head.appendChild(s);
}
CO_LAB.load.push(coHideStyle);
CO_LAB.unload.push(() => document.getElementById(CO_STYLE)?.remove());
const coRefresh = () =>
  setTimeout(() => {
    coHideStyle();
    invalidate();
    render();
  }, 0);
CO_LAB.settings.push(
  { id: "collabPeople", name: "Collaboration: the People page", description: "Everyone on the team, with a photo for each if you like. The page explains how at the top.", action: { type: "button", content: "Open the People page", onClick: () => coOpenPeople() } },
  { id: "collabMe", name: "Collaboration: you are", description: "Your name as it's written in the graph, so Block & Conquer knows which tasks and plans are yours. Until it's set, plans stay as in a solo graph.", action: { type: "input", placeholder: "e.g. Ana Ruiz", onChange: (e) => ((ui.coMe = e && e.target ? e.target.value : undefined), coRefresh()) } },
  { id: "collabFormat", name: "Collaboration: how people are written", description: "Your lab's pattern for people, with {name} for the name. Examples: [[{name}]], [[People/{name}]], #{name}. With plain [[{name}]], only people on the roster page count as people.", action: { type: "input", placeholder: "[[{name}]]", onChange: coRefresh } },
  { id: "collabMilestone", name: "Collaboration: tagged on a milestone means", description: "The default when you add someone to a milestone. Flip it for anyone in the milestone's ⋯ menu.", action: { type: "select", items: ["Owns it", "Watching"], onChange: coRefresh } },
  { id: "collabProject", name: "Collaboration: tagged on a project means", description: "The default when you add someone to a project.", action: { type: "select", items: ["Watching", "Owns it"], onChange: coRefresh } },
  { id: "collabHide", defaultOn: true, name: "Collaboration: show only my plans in Roam", description: "Hides teammates' plans on daily notes and the year pages, so no Roam filters are needed. Off: everyone's show.", action: { type: "switch", onChange: coRefresh } }
);
CO_LAB.load.unshift(() => extAPI.settings.get("collabHide") === undefined && setSetting("collabHide", true));

/* ---- labs: collaboration (styles) ---- */
CO_LAB.css.push(`
.rp-av{flex:none;display:inline-flex;align-items:center;justify-content:center;border-radius:50%;color:#fff;font-weight:700;letter-spacing:.02em;line-height:1;font-family:var(--body);vertical-align:middle}
.rp-avnone{width:20px;height:20px;background:var(--rule)}
.rp-avs{display:inline-flex;align-items:center}
.rp-avs .rp-av{box-shadow:0 0 0 2px var(--sheet)}
.rp-avs .rp-av+.rp-av{margin-left:-6px}
.rp-avmore{font-size:11px;color:var(--ink-3);margin-left:3px}
.rp-mitem.rp-sel .rp-avmore{color:inherit}
.rp-lens{margin-right:0;align-items:center;padding-left:4px}
.rp-lens .rp-av{margin-right:2px}
.rp-chip.rp-with{display:inline-flex;align-items:center;gap:4px}
.rp-chip.rp-with .rp-av+.rp-av{margin-left:-4px}
.rp-rail{width:290px;flex:none;border-left:1px solid var(--rule);padding:14px 16px;min-height:0}
.rp-msrole{font-size:11.5px;color:var(--ink-3);margin:0 0 4px}
.rp-msrow{display:grid;grid-template-columns:20px minmax(0,1fr) auto;gap:8px;align-items:center;padding:6px 0;width:100%;border:none;background:none;font:inherit;color:inherit;text-align:left;cursor:pointer;border-radius:6px}
.rp-msrow:hover{background:var(--accent-soft)}
.rp-mslab span{display:block;font-size:13px}
.rp-mslab i{display:block;height:5px;border-radius:3px;background:var(--rule);margin-top:4px;overflow:hidden}
.rp-mslab b{display:block;height:100%;background:var(--accent)}
.rp-msnum{font-size:11px;color:var(--ink-3);text-align:right;line-height:1.3;font-variant-numeric:tabular-nums}
.rp-msnum.rp-late{color:var(--warn)}
.rp-who{margin:0 0 10px;flex-wrap:wrap}
.rp-who .rp-pill{display:inline-flex;align-items:center;gap:6px}
.rp-avline{display:inline-flex;align-items:center;gap:6px}
.rp-nperson{margin-right:8px}
.rp-nrole{font-size:12px!important;color:var(--ink-3)!important}
.rp-nrole:hover{color:var(--accent)!important}
.rp-nrm{color:var(--ink-3)!important;font-size:14px!important}
.rp-dim{color:var(--ink-3)}
.rp-prow{align-items:center}
.rp-pname{flex:1}
.rp-prow .rp-seg{margin-right:0}
.rp-pnote{font-size:12px;color:var(--ink-3);line-height:1.4;margin:2px 0 4px}
@media (max-width: 600px){#${PANEL_ID} .rp-rail{display:none} #${PANEL_ID} .rp-lens .rp-pill{padding:0 8px}}
`);
/* Labs add-on: Roadmaps (switch: labs_roadmaps). Long projects with a deadline and stages you plan by dragging bars.
 *
 * In the graph (plain text, readable without the extension):
 *   [[Book proposal]] #roadmap due [[February 26th, 2027]] #project      a roadmap (#roadmap-archived when archived)
 *       Days:: every day                                                   or weekdays; optional, inherited, also set from the Master list
 *       {{[[TODO]]}} [[Sample chapter]] ~24h due [[January 22nd, 2027]] #milestone    a stage: estimate optional, its due = plan end
 *           Starts:: [[December 14th, 2026]]                               or: after [[Chapter outline]] at 75%
 *       Changes::                                                          last, collapsed: a log of changes, newest first
 *           Dec 7, 2026 · Sample chapter moved to Dec 14 → Jan 22
 * A stage with no Starts:: begins when the one above it ends. */
const RM_LAB = labHooks("roadmaps", "Roadmaps", "Long projects with a deadline: drag each stage onto a timeline, see whether each is on pace, and all your roadmaps' weekly hours together.", 1);


/* ---- labs: roadmaps (data) ---- */
/* Hooks other add-ons can fill (Collaboration does): badges for a stage or roadmap (its people), which roadmaps to list. */
const rmBadge = (n) => ADDONS.nodeBadge.map((f) => f(n)).join("");
function rmAttrs(uid) {
  const out = {};
  for (const c of childrenOf(uid)) {
    if (!isAttrLine(c.string)) continue;
    const i = c.string.indexOf("::");
    out[c.string.slice(0, i).trim().toLowerCase()] = { uid: c.uid, value: c.string.slice(i + 2).trim() };
  }
  return out;
}
async function rmSetAttr(uid, name, value) {
  const cur = rmAttrs(uid)[name.toLowerCase()];
  if (!value) return cur && deleteBlock(cur.uid);
  const str = `${name}:: ${value}`;
  if (cur) {
    if (getString(cur.uid) !== str) await updateBlock(cur.uid, str);
  } else await createBlock(uid, str, 0);
}
const rmLinks = (s) => [...String(s || "").matchAll(/\[\[([^\]]+)\]\]/g)].map((m) => m[1]);
const maxDate = (a, b) => (a > b ? a : b);
const minDate = (a, b) => (a < b ? a : b);
const daysBetween = (a, b) => Math.round((b - a) / DAY_MS);
const rmIsRoadmap = (n) => !!(n && n.tags && n.tags.includes("roadmap"));
const rmIsArchived = (n) => !!(n && n.tags && n.tags.includes("roadmap-archived"));
function addWd(a, n, every) {
  let d = new Date(a);
  let left = Math.max(0, Math.round(n));
  while (!isWork(d, every)) d = addDays(d, 1);
  while (left > 1) {
    d = addDays(d, 1);
    if (isWork(d, every)) left--;
  }
  return d;
}
/* Done tasks per project or milestone (with their estimates), for progress. */
function rmDone(snap) {
  if (snap.rmDone) return snap.rmDone;
  const org = organize(snap);
  const by = {};
  // Only done tasks that link to a roadmap's stage (or sit on its page): a whole-graph scan is slow in a big graph.
  const titles = [];
  if (org.tree) for (const n of Object.values(org.tree.nodes)) if (rmIsRoadmap(n) || rmIsArchived(n)) for (const c of n.children) c.title && titles.push(c.title);
  if (!titles.length) return (snap.rmDone = by);
  try {
    const rows = q(
      `[:find ?s ?pt :in $ [?t ...] :where [?d :node/title "DONE"] [?b :block/refs ?d] [?r :node/title ?t] (or [?b :block/refs ?r] [?b :block/page ?r]) [?b :block/string ?s] [?b :block/page ?p] [?p :node/title ?pt]]`,
      titles
    );
    for (const [s, pt] of rows) {
      if (pt === projectsTitle()) continue;
      const links = [...s.matchAll(/\[\[([^\]]+)\]\]|#([\w\-/]+)/g)].map((m) => m[1] || m[2]);
      const n = [...links, pt].map((t) => nodeByTitle(org, t)).find(Boolean);
      if (n) (by[n.uid] = by[n.uid] || []).push(parseEstimate(s) || 0);
    }
  } catch (e) {}
  return (snap.rmDone = by);
}
/* Everything about one roadmap. A stage's plan is its start and due date; its forecast follows its pace:
 * tasks done against days gone, within the stage (weighted by estimates when its tasks have them). */
function roadmapOf(n, snap) {
  snap = snap.full || snap; // a roadmap counts everyone's tasks, whatever the view shows
  snap.rmCache = snap.rmCache || {};
  if (snap.rmCache[n.uid] !== undefined) return snap.rmCache[n.uid];
  const org0 = organize(snap);
  n = (org0.tree && org0.tree.nodes[n.uid]) || n; // the node as the full snapshot sees it (all its tasks)
  if (!rmIsRoadmap(n) && !rmIsArchived(n)) return (snap.rmCache[n.uid] = null);
  const t = today();
  const every = nodeEvery(n);
  const done = rmDone(snap);
  const kids = n.children.filter((c) => c.type !== "category");
  const stages = kids.map((c) => {
    const sa = rmAttrs(c.uid);
    const open = nodeTasks(c);
    const doneEst = done[c.uid] || [];
    const weighted = open.some((x) => x.estimate) || doneEst.some((x) => x);
    const openW = weighted ? open.reduce((k, x) => k + (x.estimate || 0), 0) : open.length;
    const doneW = weighted ? doneEst.reduce((k, x) => k + x, 0) : doneEst.length;
    const total = openW + doneW;
    const listed = open.reduce((k, x) => k + (x.estimate || 0), 0) + doneEst.reduce((k, x) => k + x, 0);
    let start = null;
    let after;
    let pct = 1;
    if (sa.starts) {
      const v = sa.starts.value;
      const d = rmLinks(v).map(titleToDate).find(Boolean);
      if (d && !/after/i.test(v)) start = d;
      else if (/after/i.test(v)) {
        after = rmLinks(v)[0];
        const m = v.match(/(\d+)\s*%/);
        if (m) pct = Math.min(100, Math.max(0, +m[1])) / 100;
      }
    }
    return {
      node: c, title: c.title, label: c.label, done: !!c.done, open, doneN: doneEst.length, total, progress: c.done ? 1 : total ? doneW / total : 0,
      est: c.estimate || (listed || null), estOwn: c.estimate || null, start, after, pct, due: c.due || null, attrs: sa,
    };
  });
  // Plans in order: a stage starts on its date, after the stage it names (at a share of it), or after the stage above.
  stages.forEach((s, i) => {
    const dep = s.after ? stages.slice(0, i).find((x) => x.title.toLowerCase() === s.after.toLowerCase()) || null : !s.start && i ? stages[i - 1] : null;
    s.dep = dep;
    let from = s.start;
    if (!from && dep && dep.plan) from = s.after ? addDays(dep.plan.from, Math.round(daysBetween(dep.plan.from, dep.plan.to) * s.pct)) : addDays(dep.plan.to, 1);
    s.plan = from && s.due && s.due >= from ? { from, to: s.due } : null;
  });
  // Forecasts, then shifts down the chain.
  stages.forEach((s) => {
    s.fc = s.plan ? { from: s.plan.from, to: s.plan.to } : null;
    s.status = s.done ? "done" : !s.plan ? "unplanned" : t < s.plan.from ? "upcoming" : "on";
    if (!s.plan || s.done || t < s.plan.from) return;
    const span = wdCount(s.plan.from, s.plan.to, every);
    const gone = wdCount(s.plan.from, minDate(addDays(t, -1), s.plan.to), every);
    s.daysGone = gone;
    s.daysAll = span;
    if (!s.total) return; // no tasks yet: nothing to measure
    if (s.progress > 0) {
      const need = Math.max(gone, 1) / s.progress;
      s.fc.to = maxDate(addWd(s.plan.from, need, every), t);
    } else if (gone / Math.max(1, span) >= 0.25) {
      s.fc.to = maxDate(addWd(t, span, every), s.plan.to); // nothing done yet: as if it started today
      s.stalled = true;
    }
    if (s.fc.to > s.plan.to) s.status = "behind";
  });
  stages.forEach((s) => {
    if (!s.dep || !s.fc || !s.dep.fc || s.done) return;
    const depPoint = s.after ? addDays(s.dep.fc.from, Math.round(daysBetween(s.dep.fc.from, s.dep.fc.to) * s.pct)) : addDays(s.dep.fc.to, 1);
    const shift = daysBetween(s.fc.from, depPoint);
    if (shift > 0 && s.status !== "on" && s.status !== "behind") {
      s.fc = { from: addDays(s.fc.from, shift), to: addDays(s.fc.to, shift) };
      s.pushed = shift;
    }
  });
  const planned = stages.filter((s) => s.plan);
  const end = planned.length ? planned.reduce((m, s) => maxDate(m, s.fc.to), planned[0].fc.to) : null;
  const planEnd = planned.length ? planned.reduce((m, s) => maxDate(m, s.plan.to), planned[0].plan.to) : null;
  const rm = { node: n, stages, every, end, planEnd, deadline: n.due || null, archived: rmIsArchived(n) };
  rm.current = stages.find((s) => s.status === "on" || s.status === "behind") || stages.find((s) => !s.done) || null;
  rm.behind = stages.filter((s) => s.status === "behind" || s.pushed);
  rm.buffer = rm.deadline && end ? daysBetween(end, rm.deadline) : null;
  rm.tasksDone = stages.reduce((k, s) => k + s.doneN, 0);
  rm.tasksAll = stages.reduce((k, s) => k + s.doneN + s.open.length, 0);
  return (snap.rmCache[n.uid] = rm);
}
function roadmaps(snap, archived = false) {
  snap = snap.full || snap;
  const org = organize(snap);
  if (!org.tree) return [];
  return Object.values(org.tree.nodes)
    .filter((n) => (archived ? rmIsArchived(n) : rmIsRoadmap(n)))
    .map((n) => roadmapOf(n, snap))
    .filter((rm) => rm && ADDONS.nodeVisible.every((f) => f(rm.node, rm)));
}
/* Hours a week a stage asks for, from its estimate over its plan's days. */
const rmPerWeek = (s, every) => (s.est && s.plan ? s.est / Math.max(1, wdCount(s.plan.from, s.plan.to, every) / (every ? 7 : 5)) : 0);
/* How much you usually track in a week (all work), over the last eight weeks. */
function rmUsual(snap) {
  const since = addDays(today(), -56);
  let m = 0;
  for (const p of Object.values(snap.plans)) if (p.date >= since && p.date < today()) for (const s of p.sections) for (const e of s.entries) m += e.minutes || 0;
  return Math.round(m / 8);
}
/* A log of changes, out of the way: nested under a collapsed "Changes::" block, the project's last child (attribute
 * blocks and what's under them aren't taken for stages). Plain dates, so nothing lands on your daily notes. */
const rmLogBlock = (n) => childrenOf(n.uid).find((c) => /^Changes::/.test(c.string));
async function rmNote(n, text) {
  const log = rmLogBlock(n);
  const uid = log ? log.uid : await createBlock(n.uid, "Changes::", "last", undefined, { open: false });
  const t = today();
  await createBlock(uid, `${MON3[t.getMonth()]} ${t.getDate()}, ${t.getFullYear()} · ${text}`, 0);
}
function rmChanges(n) {
  const log = rmLogBlock(n);
  return log ? childrenOf(log.uid).map((c) => c.string) : [];
}
/* Write a stage's plan: its start (a date) and its due date. */
async function rmSetPlan(s, from, to) {
  await rmSetAttr(s.node.uid, "Starts", `[[${dayTitle(from)}]]`);
  await setNodeDue(s.node, to);
}
/* Put a tag on a project's line, before its type tag (or take it off). */
async function rmSetTag(n, tag) {
  let s = getString(n.uid).replace(/\s*#(?:\[\[)?roadmap(?:-archived)?(?:\]\])?(?![\w\-/])/gi, "");
  if (tag) {
    const tt = s.match(TYPE_TAG_RE);
    s = tt ? s.replace(TYPE_TAG_RE, ` #${tag}$&`) : `${s.trimEnd()} #${tag}`;
  }
  await updateBlock(n.uid, s);
}
async function rmSetEstimate(s, mins) {
  let str = getString(s.node.uid).replace(EST_RE, "$1").replace(/\s{2,}/g, " ");
  if (mins) {
    const dm = str.match(DUE_STRIP_RE) || str.match(TYPE_TAG_RE);
    str = dm ? str.replace(dm[0], ` ~${estText(mins)}${dm[0]}`) : `${str.trimEnd()} ~${estText(mins)}`;
  }
  await updateBlock(s.node.uid, str.replace(/\s{2,}/g, " "));
}

/* ---- labs: roadmaps (views) ---- */
const rmState = () => (ui.rm = ui.rm || { sel: null, view: "timeline", stage: null, archived: false });
const fmtSpan = (d) => (Math.abs(d) >= 14 ? `${Math.round(Math.abs(d) / 7)} weeks` : `${Math.abs(d)} day${Math.abs(d) === 1 ? "" : "s"}`);
const md = (d) => (d ? `${MON3[d.getMonth()]} ${d.getDate()}` : "—");
const RM_PALETTE = ["#7A4BB5", "#2D4CC2", "#1F7A5A", "#B4452C", "#9A6A12", "#0E7490", "#BE185D", "#4D5B70"];
function rmColor(n, i) {
  const c = nodeColor(n);
  return c ? hexOf(c) : RM_PALETTE[i % RM_PALETTE.length];
}
function rmBufferText(rm) {
  if (rm.buffer == null) return { text: rm.deadline ? "add dates to its stages" : "no deadline set", cls: "" };
  if (rm.buffer < 0) return { text: `${fmtSpan(rm.buffer)} past the deadline${rm.behind.length ? " at this pace" : ""}`, cls: "rp-warntxt" };
  return { text: `${fmtSpan(rm.buffer)} before the deadline`, cls: rm.buffer < 7 ? "rp-warntxt" : "rp-oktxt" };
}
/* A month axis from a to b, with x(date) in % (the track also carries its start and span for dragging). */
function rmAxis(a, b) {
  const from = new Date(a.getFullYear(), a.getMonth(), 1);
  const to = new Date(b.getFullYear(), b.getMonth() + 1, 1);
  const span = Math.max(1, daysBetween(from, to));
  const x = (d) => Math.max(0, Math.min(100, (daysBetween(from, d) / span) * 100));
  const months = [];
  for (let m = from; m < to; m = new Date(m.getFullYear(), m.getMonth() + 1, 1)) {
    const nx = new Date(m.getFullYear(), m.getMonth() + 1, 1);
    months.push({ label: `${MON3[m.getMonth()]}${m.getMonth() === 0 || months.length === 0 ? ` ’${String(m.getFullYear()).slice(2)}` : ""}`, left: x(m), width: x(nx) - x(m), now: monthKey(m) === monthKey(today()) });
  }
  const weeks = [];
  for (let w = weekStartOf(addDays(from, 6)); w < to; w = addDays(w, 7)) weeks.push(w);
  for (const m of months) m.first = new Date(from.getFullYear(), from.getMonth() + months.indexOf(m), 1);
  return { x, months, weeks, from, span, data: `data-rma="${ymd(from)}" data-rmspan="${span}"` };
}
/* A month's tiny calendar, so you can see which dates a week line stands for. */
function rmMiniCal(first) {
  const t = today();
  const ws = weekStartOf(first);
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0);
  let cells = "";
  for (let d = ws; d <= last || d.getDay() !== ws.getDay(); d = addDays(d, 1)) cells += `<i class="${d.getMonth() !== first.getMonth() ? "rp-o" : ""} ${sameDay(d, t) ? "rp-t" : ""}">${d.getMonth() === first.getMonth() ? d.getDate() : ""}</i>`;
  return `<span class="rp-rmcal">${cells}</span>`;
}
/* The header of a timeline: months (with a tiny calendar where there's room), and where today and the deadlines are. */
const rmHead = (ax, dues) =>
  `<div class="rp-rmaxis">${ax.months.map((m) => `<span class="${m.now ? "rp-now" : ""}" style="left:${m.left}%;width:${m.width}%"><em>${m.label}</em>${m.width > 9 ? rmMiniCal(m.first) : ""}</span>`).join("")}<b class="rp-rmtodaylab" style="left:${ax.x(today())}%">Today</b>${(dues || []).map((d) => `<b class="rp-rmduelab" style="left:${ax.x(d)}%">Due</b>`).join("")}</div>`;
const rmLines = (ax, dues) =>
  `<div class="rp-rmlines">${ax.weeks.map((w) => `<i class="rp-rmwk" style="left:${ax.x(w)}%"></i>`).join("")}${ax.months.map((m) => `<i style="left:${m.left}%"></i>`).join("")}<b class="rp-rmtoday" style="left:${ax.x(today())}%"></b>${(dues || []).map((d) => `<b class="rp-rmdue" style="left:${ax.x(d)}%"></b>`).join("")}</div>`;
const rmHw = (m) => (m < 30 ? "<1h" : `${Math.round(m / 60)}h`);
/* One stage's bar: its plan (drag it, or its ends), filled with its progress, and a red tail if its pace runs late. */
function rmBar(rm, s, ax, color, labelled) {
  if (!s.plan) return `<button class="rp-rmplace" data-rmplace="${esc(s.node.uid)}" title="Click where it should start">Not on the timeline · click to place it</button>`;
  const L = ax.x(s.plan.from);
  const W = Math.max(0.6, ax.x(addDays(s.plan.to, 1)) - L);
  const per = rmPerWeek(s, rm.every);
  const lab = labelled ? `<em>${esc(s.label)}${per ? ` · <span class="rp-rmnoest">${rmHw(per)}/wk</span>` : s.est || s.done ? "" : ` · <span class="rp-rmnoest">no time estimated</span>`}</em>` : "";
  const tail = s.fc && s.fc.to > s.plan.to ? `<span class="rp-rmfc rp-late" style="left:${ax.x(addDays(s.plan.to, 1))}%;width:${ax.x(addDays(s.fc.to, 1)) - ax.x(addDays(s.plan.to, 1))}%" title="At this pace: ends ${md(s.fc.to)}"></span>` : "";
  return `<span class="rp-rmpbar ${s.done ? "rp-bdone" : ""}" data-rmbar="${esc(s.node.uid)}" data-rmrm="${esc(rm.node.uid)}" style="left:${L}%;width:${W}%;--c:${color}" aria-label="${esc(`${s.label}: ${md(s.plan.from)} – ${md(s.plan.to)}`)}"><i style="width:${Math.round(s.progress * 100)}%"></i><b class="rp-grip rp-gl" data-rmgrip="l"></b><b class="rp-grip rp-gr" data-rmgrip="r"></b>${lab}</span>${tail}`;
}
const rmStatusText = (s) =>
  s.done ? "done" : s.status === "behind" ? `<span class="rp-warntxt">at this pace, ends ${md(s.fc.to)}</span>` : s.pushed ? `<span class="rp-warntxt">pushed ${fmtSpan(s.pushed)} by ${esc(s.dep.label)}</span>` : s.status === "on" ? "on track" : s.status === "unplanned" ? "no dates yet" : "";

function viewRoadmaps(snap) {
  const st = rmState();
  const list = roadmaps(snap);
  const arch = roadmaps(snap, true);
  let rm = st.sel ? list.concat(arch).find((r) => r.node.uid === st.sel) : null;
  // A roadmap you picked shows even when the people switch hides it from the list.
  if (st.sel && !rm && nodeByUid(st.sel)) rm = roadmapOf(nodeByUid(st.sel), snap);
  if (st.sel && !rm) st.sel = null;
  const tabs = [`<button class="rp-rmtab ${!rm && !st.archived ? "rp-on" : ""}" data-rmsel="">All roadmaps</button>`]
    .concat(list.map((r) => `<button class="rp-rmtab ${rm === r ? "rp-on" : ""}" data-rmsel="${esc(r.node.uid)}">${esc(r.node.label)}</button>`))
    .concat(rm && !list.includes(rm) ? [`<button class="rp-rmtab rp-on">${esc(rm.node.label)}</button>`] : [])
    .join("");
  const band = `<div class="rp-rmband"><span class="rp-rmlogo">Roadmaps</span><nav class="rp-rmtabs">${tabs}</nav><span class="rp-cspace"></span>
    ${arch.length ? `<button class="rp-rmtab rp-rmarch ${st.archived && !rm ? "rp-on" : ""}" data-rmarch="1">Archived ${arch.length}</button>` : ""}<button class="rp-rmnew" data-rmact="new">+ New roadmap</button></div>`;
  if (!rm) return `<div class="rp-roadmaps">${band}<div class="rp-scroll rp-rmpad" data-scroll="rm-all">${st.archived ? rmArchived(arch) : rmPortfolio(list, snap)}</div></div>`;
  const sub = `<div class="rp-rmsub">
    <div class="rp-seg rp-rmviews"><button class="rp-pill ${st.view !== "weeks" ? "rp-on" : ""}" data-rmview="timeline">Timeline</button><button class="rp-pill ${st.view === "weeks" ? "rp-on" : ""}" data-rmview="weeks">Weeks</button></div>
    <span class="rp-hint">${st.view === "weeks" ? "Drag a stage's tasks onto its weeks" : "Drag a bar to plan a stage; drag its ends to change its dates"}</span>
    <span class="rp-cspace"></span>
    ${rm.archived ? `<span class="rp-hint">Archived</span>` : ""}
    <button class="rp-pill" data-rmact="due">${rm.deadline ? `Due ${md(rm.deadline)}` : "Set a deadline"}</button>
    <button class="rp-pill" data-rmact="stage">+ Stage</button>
    <button class="rp-pill" data-rmact="more" title="Which days count, archive, or make it a plain project">⋯</button></div>`;
  const body = st.view === "weeks" ? rmWeeksView(rm, snap) : `<div class="rp-scroll rp-rmpad" data-scroll="rm-${rm.node.uid}-t">${rmTimeline(rm, snap)}</div>`;
  return `<div class="rp-roadmaps">${band}${sub}${body}</div>`;
}

/* All roadmaps on one timeline, grouped by roadmap, with the hours a week they ask for underneath. */
function rmPortfolio(list, snap) {
  const st = rmState();
  if (!list.length)
    return `<div class="rp-stempty"><div class="rp-modal-title">No roadmaps yet</div>
      <p>A roadmap is a long project with a deadline, broken into stages (its milestones). Drag each stage's bar to when you'll work on it. As you finish its tasks, each stage shows whether it's on pace, and the deadline shows how much room is left.</p>
      <button class="rp-pill rp-primary" data-rmact="new">+ New roadmap</button></div>`;
  const t = today();
  const dates = list.flatMap((r) => r.stages.filter((s) => s.plan).flatMap((s) => [s.plan.from, s.fc.to])).concat(list.map((r) => r.deadline).filter(Boolean));
  const a = dates.reduce((m, d) => minDate(m, d), t);
  const b = dates.reduce((m, d) => maxDate(m, d), addDays(t, 60));
  const ax = rmAxis(addDays(a, -7), addDays(b, 7));
  const ws0 = weekStartOf(ax.from);
  const weeks = [];
  for (let w = ws0; w < addDays(ax.from, ax.span); w = addDays(w, 7)) weeks.push(w);
  const load = weeks.map(() => list.map(() => 0));
  let rows = "";
  const unplanned = [];
  list.forEach((rm, ri) => {
    const color = rmColor(rm.node, ri);
    rows += `<div class="rp-rmgrow rp-pfhead"><button class="rp-rmcell" data-rmsel="${esc(rm.node.uid)}"><b><i style="background:${color}"></i>${esc(rm.node.label)}${rmBadge(rm.node)}</b><small>${rm.deadline ? `due ${md(rm.deadline)}` : "no deadline"}${rm.behind.length ? ` · <span class="rp-warntxt">${rm.behind.length} behind</span>` : ""}</small></button>
      <div class="rp-rmtrack rp-pfhtrack">${rm.deadline ? `<span class="rp-pfdue" style="left:${ax.x(rm.deadline)}%" title="Deadline">◆ ${md(rm.deadline)}</span>` : ""}</div></div>`;
    for (const s of rm.stages) {
      if (s.done) continue;
      if (!s.plan) unplanned.push({ rm, s });
      rows += `<div class="rp-rmgrow rp-pfrow ${st.pf === s.node.uid ? "rp-sel" : ""}"><button class="rp-rmcell rp-pfcell" data-rmpf="${esc(s.node.uid)}"><small>${esc(s.label)}</small></button>
        <div class="rp-rmtrack rp-pftrack" ${ax.data}>${rmBar(rm, s, ax, color, true)}</div></div>`;
      if (s.plan && s.est) {
        const per = rmPerWeek(s, rm.every);
        weeks.forEach((w, wi) => {
          let k = 0;
          for (let d = w; d < addDays(w, 7); d = addDays(d, 1)) if (d >= s.plan.from && d <= s.plan.to && isWork(d, rm.every)) k++;
          load[wi][ri] += (per * k) / (rm.every ? 7 : 5);
        });
      }
    }
  });
  const tracked = rmUsual(snap);
  const cap = Math.round(parseFloat(setting("rmCapacity", "")) * 60) || 0; // hours a week you set aside for roadmaps
  const usual = cap || tracked;
  const peak = Math.max(usual * 1.4, ...load.map((l) => l.reduce((k, x) => k + x, 0)), 60);
  const cells = weeks
    .map((w, wi) => {
      const tot = load[wi].reduce((k, x) => k + x, 0);
      const bars = load[wi].map((v, ri) => (v > 0 ? `<i style="height:${(v / peak) * 100}%;background:${rmColor(list[ri].node, ri)}"></i>` : "")).join("");
      return `<div class="rp-ldcell ${usual && tot > usual ? "rp-over" : ""} ${sameDay(w, weekStartOf(t)) ? "rp-ldnow" : ""}" title="Week of ${md(w)}: ~${rmHw(tot)} planned on roadmaps"><div class="rp-ldbar">${bars}</div><span>${tot ? rmHw(tot) : ""}</span></div>`;
    })
    .join("");
  const wl = weeks.map((w, i) => `<i style="left:${ax.x(w)}%"></i>`).join("");
  const strip = `<div class="rp-rmgrow rp-ldrow"><div class="rp-rmcell"><b>Hours a week</b><small>all roadmaps, from their estimates</small>
      <label class="rp-rmcap">Room for <input data-rmcap value="${cap ? cap / 60 : ""}" placeholder="${tracked ? Math.round(tracked / 60) : "–"}" inputmode="decimal"> h a week</label>
      <small>${cap ? "your number" : tracked ? `what you usually track (all work, last 8 weeks)` : "set how many hours a week roadmaps get"}</small></div>
    <div class="rp-rmtrack rp-ldtrack" style="grid-template-columns:repeat(${weeks.length},1fr)">${usual ? `<div class="rp-ldcap" style="bottom:${22 + (usual / peak) * 56}px"><span>${rmHw(usual)} a week</span></div>` : ""}${cells}</div></div>`;
  const pick = st.pf && list.map((rm) => ({ rm, s: rm.stages.find((x) => x.node.uid === st.pf) })).find((x) => x.s);
  if (st.pf && !pick) st.pf = null;
  const side = pick
    ? `<div class="rp-pfside rp-pfdetail"><div class="rp-pfdhead"><span>${esc(pick.rm.node.label)}</span><button class="rp-pill rp-tiny" data-rmsel="${esc(pick.rm.node.uid)}" data-rmstage="${esc(pick.s.node.uid)}">Open its roadmap →</button><button class="rp-pill rp-icon rp-tiny" data-rmpfclose title="Close">✕</button></div>${rmEditor(pick.rm, pick.s)}</div>`
    : unplanned.length
    ? `<div class="rp-pfside"><div class="rp-colhead">Not on the timeline yet</div>${unplanned
        .map(({ rm, s }) => `<button class="rp-proj rp-pfun" data-rmsel="${esc(rm.node.uid)}" data-rmstage="${esc(s.node.uid)}"><div class="rp-phead">${ICON.flag}<span class="rp-plabel">${esc(s.label)}</span>${s.est ? `<span class="rp-chip">~${fmtDur(s.est)}</span>` : ""}</div><div class="rp-rmresnote">${esc(rm.node.label)} · click its row on the timeline to place it</div></button>`)
        .join("")}</div>`
    : "";
  return `<div class="rp-pfwrap"><section class="rp-stcard rp-rmgantt rp-pf"><div class="rp-rmgrow rp-rmghead"><div class="rp-rmcell"><small>All roadmaps</small></div><div class="rp-rmtrack">${rmHead(ax)}</div></div>
    <div class="rp-rmrows">${rmLines(ax)}${rows}</div>${strip}
    <div class="rp-rmlegend"><span>Drag a bar to move a stage, or its ends to change its dates; its hours spread over the new weeks.</span>${usual ? `<span>Weeks over ${rmHw(usual)} turn red.</span>` : ""}${list.some((r) => r.stages.some((x) => !x.done && x.plan && !x.est)) ? "<span>Stages with no time estimated aren't in the hours.</span>" : ""}</div></section>${side}</div>`;
}
function rmArchived(arch) {
  if (!arch.length) return `<div class="rp-empty">No archived roadmaps.</div>`;
  return `<div class="rp-rmlist">${arch
    .map((r) => `<div class="rp-rmrow rp-rmarow"><span class="rp-rmrname">${nodeIco(r.node)}<span><b>${esc(r.node.label)}</b><small>${r.deadline ? `due ${md(r.deadline)}` : "no deadline"} · ${r.tasksDone} of ${r.tasksAll} tasks done</small></span></span><span></span>
      <span class="rp-row"><button class="rp-pill" data-rmsel="${esc(r.node.uid)}">Open</button><button class="rp-pill" data-rmunarch="${esc(r.node.uid)}">Unarchive</button></span></div>`)
    .join("")}</div><p class="rp-hint" style="margin-top:10px">Archived roadmaps keep everything in your graph; only their tag changes, to #roadmap-archived.</p>`;
}

function rmTimeline(rm, snap) {
  const st = rmState();
  const t = today();
  const sel = rm.stages.find((s) => s.node.uid === st.stage) || rm.current || rm.stages[0];
  const bt = rmBufferText(rm);
  const kpis = `<div class="rp-kpis">
    ${kpi("Forecast finish", rm.end ? md(rm.end) : "—", rm.end && rm.planEnd ? (rm.end > rm.planEnd ? `at today's pace · plan: ${md(rm.planEnd)}` : `on the plan (${md(rm.planEnd)})`) : "drag the stages onto the timeline")}
    ${kpi("Buffer", rm.buffer == null ? "—" : rm.buffer < 0 ? `<span class="rp-warntxt">−${fmtSpan(rm.buffer)}</span>` : fmtSpan(rm.buffer), `<span class="${bt.cls}">${esc(bt.text)}</span>`)}
    ${kpi("Progress", `${rm.tasksDone} <small>of ${rm.tasksAll} tasks</small>`, `${rm.stages.filter((s) => s.done).length} of ${rm.stages.length} stages done`)}
    ${kpi("Pace", rm.behind.length ? `${rm.behind.length} <small>behind</small>` : "On track", rm.behind.length ? esc(rm.behind.map((s) => s.label).join(", ")) : `counting ${rm.every ? "every day" : "weekdays"}`)}
  </div>`;
  if (!rm.stages.length)
    return `${kpis}<div class="rp-stempty"><div class="rp-modal-title">No stages yet</div><p>Add the stages this project goes through (they're its milestones), then drag each onto the timeline.</p><button class="rp-pill rp-primary" data-rmact="stage">+ Stage</button></div>`;
  const dates = rm.stages.filter((s) => s.plan).flatMap((s) => [s.plan.from, s.fc.to]).concat([rm.deadline].filter(Boolean));
  const a = dates.reduce((m, d) => minDate(m, d), t);
  const b = dates.reduce((m, d) => maxDate(m, d), addDays(t, 45));
  const ax = rmAxis(a, addDays(b, 7));
  const rows = rm.stages
    .map((s, i) => {
      const c = rmColor(s.node, i);
      const meta = `${s.est ? `~${fmtDur(s.est)}` : "no estimate"} · ${s.doneN} of ${s.doneN + s.open.length} task${s.doneN + s.open.length === 1 ? "" : "s"} done`;
      const dep = s.after && s.dep ? `starts when ${s.dep.label} is ${s.pct < 1 ? `${Math.round(s.pct * 100)}% ` : ""}done` : !s.start && s.dep ? `after ${s.dep.label}` : "";
      return `<div class="rp-rmgrow ${s === sel ? "rp-sel" : ""} ${s.done ? "rp-rmdone" : ""}">
        <button class="rp-rmcell" data-rmstage="${esc(s.node.uid)}"><b><i style="background:${c}"></i>${esc(s.label)}${rmBadge(s.node)}</b><small>${esc(meta)}</small><small>${esc(dep) || "&nbsp;"}</small></button>
        <div class="rp-rmtrack" ${ax.data}>${rmBar(rm, s, ax, c, true)}${s.plan ? `<small class="rp-rmdates" style="left:${ax.x(s.plan.from)}%">${md(s.plan.from)} – ${md(s.plan.to)}${rmStatusText(s) ? ` · ${rmStatusText(s)}` : ""}</small>` : ""}</div></div>`;
    })
    .join("");
  const buf =
    rm.deadline && rm.end
      ? `<div class="rp-rmgrow rp-rmbufrow"><div class="rp-rmcell"><b>Buffer</b><small>before the deadline</small></div><div class="rp-rmtrack">
        ${rm.buffer >= 0 ? `<span class="rp-rmbuf" style="left:${ax.x(rm.end)}%;width:${ax.x(rm.deadline) - ax.x(rm.end)}%"></span>` : `<span class="rp-rmover" style="left:${ax.x(rm.deadline)}%;width:${ax.x(rm.end) - ax.x(rm.deadline)}%"></span>`}
        <small class="rp-rmdates ${bt.cls}" style="left:${ax.x(rm.buffer >= 0 ? rm.end : rm.deadline)}%">${esc(bt.text)}</small></div></div>`
      : "";
  const gantt = `<section class="rp-stcard rp-rmgantt"><div class="rp-rmgrow rp-rmghead"><div class="rp-rmcell"><small>Stages / Milestones</small></div><div class="rp-rmtrack">${rmHead(ax, [rm.deadline].filter(Boolean))}</div></div>
    <div class="rp-rmrows">${rmLines(ax, [rm.deadline].filter(Boolean))}${rows}${buf}</div>
    <div class="rp-rmlegend"><span><i class="rp-rmpbar" style="--c:var(--accent);position:static;display:inline-block;width:26px;height:10px"></i>the plan: drag it, or drag its ends; click it and press Delete to take it off</span><span><i class="rp-rmfc rp-late" style="position:static;display:inline-block;width:26px"></i>where its pace is heading</span><span>Fill is tasks done.</span></div></section>`;
  return `${kpis}<div class="rp-stgrid"><div class="rp-stmain">${gantt}</div><div class="rp-stside">${sel ? rmEditor(rm, sel) : ""}${rmLog(rm)}</div></div>`;
}
function rmEditor(rm, s) {
  const i = rm.stages.indexOf(s);
  const earlier = rm.stages.slice(0, i);
  const startsVal = s.after ? s.after : s.start ? "date" : "";
  const bar = (p, cls) => `<i class="rp-rmmeter"><b class="${cls || ""}" style="width:${Math.round(p * 100)}%"></b></i>`;
  const going =
    s.plan && s.daysAll && !s.done
      ? `<div class="rp-colhead" style="margin:12px 16px 6px">How it's going</div>
      <div class="rp-rmgoing"><span>Days</span><span>${bar(s.daysGone / s.daysAll)} ${s.daysGone} of ${s.daysAll} ${rm.every ? "days" : "workdays"}</span>
      <span>Tasks</span><span>${bar(s.progress, s.status === "behind" ? "rp-bad" : "")} ${s.doneN} of ${s.doneN + s.open.length} done</span></div>
      ${s.status === "behind" ? `<p class="rp-rmexplain">${s.stalled ? "No tasks done yet" : `${Math.round(s.progress * 100)}% of its tasks done in ${Math.round((s.daysGone / s.daysAll) * 100)}% of its days`}. At this pace it ends <b>${md(s.fc.to)}</b>, ${fmtSpan(daysBetween(s.plan.to, s.fc.to))} after its plan${rm.stages.some((x) => x.dep === s) ? `, and what follows it moves too` : ""}.</p>
      <div class="rp-rmopts"><button class="rp-pill" data-rmkeep="${esc(s.node.uid)}">Keep the dates: I'll give it more time</button><button class="rp-pill" data-rmmove="${esc(s.node.uid)}">Move its end to ${md(s.fc.to)}${rm.stages.some((x) => x.dep === s) ? " (and what follows)" : ""}</button></div>` : ""}`
      : "";
  return `<section class="rp-stcard rp-rmed"><div class="rp-sthead"><h2>${esc(s.label)}</h2><span class="${s.status === "behind" ? "rp-warntxt" : ""}">${s.status === "behind" ? "behind" : "stage"}</span></div>
    <div class="rp-rmform">
      <label>Time</label><span class="rp-rmestf"><span><input class="rp-date rp-rmhrs" data-rmest="${esc(s.node.uid)}" value="${s.estOwn ? +(s.estOwn / 60).toFixed(1) : ""}" placeholder="${s.est ? +(s.est / 60).toFixed(1) : "–"}" inputmode="decimal"> hours</span><small>Optional: how long the whole stage takes.${s.estOwn ? "" : s.est ? " Empty: its tasks' estimates add up to this." : ""}</small></span>
      <label>Starts</label><span><select class="rp-select" data-rmstarts="${esc(s.node.uid)}">
        <option value="date" ${startsVal === "date" ? "selected" : ""}>on its date (drag the bar)</option>
        ${i ? `<option value="" ${startsVal === "" ? "selected" : ""}>after the stage above</option>` : ""}
        ${earlier.map((x) => `<option value="${esc(x.title)}" ${s.after && s.after.toLowerCase() === x.title.toLowerCase() ? "selected" : ""}>when ${esc(x.label)} is…</option>`).join("")}
      </select>${s.after ? ` <select class="rp-select" data-rmpct="${esc(s.node.uid)}">${[100, 75, 50, 25].map((p) => `<option value="${p}" ${Math.round(s.pct * 100) === p ? "selected" : ""}>${p}% done</option>`).join("")}</select>` : ""}</span>
      <label>Plan</label><span>${s.plan ? `${md(s.plan.from)} → ${md(s.plan.to)}` : "not on the timeline yet"}</span>
      <label>Tasks</label><span>${s.open.length} open${s.doneN ? ` · ${s.doneN} done` : ""}</span>
    </div>${going}
    <div class="rp-row" style="margin:12px 16px 0"><button class="rp-pill" data-rmweeks="${esc(s.node.uid)}">Fit into weeks →</button><button class="rp-pill" data-rmopen="${esc(s.node.uid)}">View tasks in Master list</button></div></section>`;
}
function rmLog(rm) {
  const changes = rmChanges(rm.node);
  return statCard(
    "Changes to the plan",
    "",
    changes.length
      ? `<div class="rp-rmlog">${changes
          .slice(0, 8)
          .map((c) => {
            const m = c.match(/^(\w{3} \d{1,2}), \d{4} · (.*)$/);
            return `<div>${m ? `<b>${m[1]}</b> · ${esc(plain(m[2]))}` : esc(plain(c))}</div>`;
          })
          .join("")}</div>`
      : `<div class="rp-empty">No changes yet.</div>`
  );
}

/* Two panes: a stage's tasks on the left, its weeks on the right, as in Weeks. */
function rmWeeksView(rm, snap) {
  const st = rmState();
  const live = rm.stages.filter((s) => !s.done);
  const sel = live.find((s) => s.node.uid === st.stage) || (rm.current && !rm.current.done ? rm.current : live[0]);
  if (!sel) return `<div class="rp-rmpad"><div class="rp-stempty"><div class="rp-modal-title">Nothing left to fit</div><p>All stages are done.</p></div></div>`;
  const t = today();
  const from = sel.plan ? maxDate(sel.plan.from, t) : t;
  const to = sel.plan ? maxDate(sel.fc.to, t) : addDays(t, 28);
  const weeks = [];
  for (let ws = weekStartOf(from); ws <= to; ws = addDays(ws, 7)) weeks.push(ws);
  const keys = poolKeys(snap, weeks.map(weekTitle));
  const covered = weeks.some((ws) => pool(snap, weekTitle(ws)).some((e) => e.project && e.project.toLowerCase() === sel.title.toLowerCase()));
  const tabs = live.map((s) => `<button class="rp-pill ${s === sel ? "rp-on" : ""}" data-rmstage="${esc(s.node.uid)}">${esc(s.label)}</button>`).join("");
  const tasks = sel.open.map((x) => card(x.uid, snap, { compact: true, actions: ["open"], dim: covered || keys.has(x.uid) })).join("");
  const left = `<div class="rp-left rp-rmleft">
    <div class="rp-colhead">Stage</div><div class="rp-rmstagepick">${tabs}</div>
    <div class="rp-rmsum">${sel.plan ? `<b>${md(sel.plan.from)} → ${md(sel.plan.to)}</b>` : "<b>Not on the timeline yet</b>"}${sel.est ? ` · ~${fmtDur(sel.est)}` : ""}<br>${sel.doneN} of ${sel.doneN + sel.open.length} tasks done</div>
    <div class="rp-scroll" data-scroll="rm-left">
      <div class="rp-proj" draggable="true" data-project="${esc(sel.title)}"><div class="rp-phead">${nodeIco(sel.node)}<span class="rp-plabel">${esc(sel.label)}</span></div></div>
      <div class="rp-rmhint">Drag it onto a week to plan the whole milestone for that week, or drag its tasks one by one.</div>
      <div class="rp-colhead">Its tasks</div>${tasks || `<div class="rp-empty">No open tasks yet.</div>`}
      <button class="rp-pill rp-tiny rp-rmmaster" data-rmopen="${esc(sel.node.uid)}">View tasks in Master list</button>
      <input class="rp-add rp-rmaddtask" data-rmtask="${esc(sel.node.uid)}" placeholder="Add a task to this stage… (Enter)">
    </div></div>`;
  // The stage's weeks, with how much of it each one has. Month plans show as the pinned bar (no column: the stage's
  // tasks take that side).
  const row = (ws) => {
    const mine = pool(snap, weekTitle(ws)).filter((e) => (e.project && e.project.toLowerCase() === sel.title.toLowerCase()) || (e.taskUid && sel.open.some((x) => x.uid === e.taskUid)));
    const info = `<div class="rp-gsmall rp-rmgut">${mine.some((e) => e.project) ? "<b>all of it</b>" : `<b>${mine.length}</b> of its task${mine.length === 1 ? "" : "s"}`}</div>`;
    return weekRow(ws, snap).replace(`<button class="rp-pill rp-tiny" data-days=`, `${info}<button class="rp-pill rp-tiny" data-days=`);
  };
  // Roadmap work wears the roadmap's cream and amber here, so this never reads as the regular Weeks; the rest of each
  // week's plan stays quiet behind it.
  const titles = [], walk = (n) => { titles.push(n.title); n.children.forEach(walk); };
  walk(rm.node);
  const q = (v) => `"${String(v).replace(/[\\"<]/g, "")}"`;
  const mineSel = [...nodeTasks(rm.node).map((x) => `[data-task=${q(x.uid)}]`), ...titles.map((x) => `[data-project=${q(x)}],.rp-mchip[title=${q(x)}]`)].join(",");
  const style = `<style>#${PANEL_ID} .rp-rmweeks :is(${mineSel}){background:var(--rm-soft);border-color:var(--rm-line)}
    #${PANEL_ID} .rp-rmweeks .rp-tasks > :is(.rp-card,.rp-proj):not(:is(${mineSel})){opacity:.5}
    #${PANEL_ID} .rp-rmweeks .rp-tasks > :is(.rp-card,.rp-proj):not(:is(${mineSel})):hover{opacity:1}</style>`;
  return `${style}<div class="rp-cols rp-rmweeks">${left}
    <div class="rp-right rp-weeks rp-scroll" data-scroll="rm-weeks-${esc(sel.node.uid)}">
      ${weeksHead(t, `${esc(sel.label)}: its weeks`)}
      ${weeksBody(weeks, snap, row)}</div></div>`;
}

/* Weeks sidebar tab: stages running this month, each draggable as a whole, with tasks not on a week yet. */
function rmSideTab(snap) {
  const d = ui.date;
  const m0 = new Date(d.getFullYear(), d.getMonth(), 1);
  const m1 = new Date(d.getFullYear(), d.getMonth() + 1, 0);
  const keys = poolKeys(snap, weekTitlesOfMonth(m0));
  const out = [];
  for (const rm of roadmaps(snap))
    for (const s of rm.stages) {
      if (s.done || !s.plan || s.fc.to < m0 || s.plan.from > m1) continue;
      const placed = keys.has(`p:${s.title.toLowerCase()}`);
      const open = s.open.filter((x) => !keys.has(x.uid));
      out.push(`<div class="rp-rmside"><div class="rp-rmsidehead"><b>${esc(rm.node.label)}</b><br><small>${md(s.plan.from)} → ${md(s.plan.to)}${s.status === "behind" ? ` · <span class="rp-warntxt">behind</span>` : ""}</small></div>
        <div class="rp-proj ${placed ? "rp-dim" : ""}" draggable="true" data-project="${esc(s.title)}" title="Drag onto a week to plan the whole milestone for it"><div class="rp-phead">${nodeIco(s.node)}<span class="rp-plabel">${esc(s.label)}</span></div></div>
        ${placed ? "" : open.map((x) => card(x.uid, snap, { compact: true, actions: ["week", "open"] })).join("")}</div>`);
    }
  return out.join("") || `<div class="rp-empty">No roadmap stages run in ${MONTHS[d.getMonth()]}.</div>`;
}

/* Check-in, at the top of Weeks: stages whose pace has them ending past their plan. */
const RM_CHECK = { "3 days or more": 3, "A week or more": 7, "Two weeks or more": 14, Never: Infinity };
function rmBehind(snap) {
  const wk = weekTitle(today());
  const dismissed = { ...(setting("rmDismissed", {}) || {}), ...(ui.rmDismissed || {}) };
  const min = RM_CHECK[setting("rmCheck", "A week or more")] ?? 7;
  const out = [];
  for (const rm of roadmaps(snap)) for (const s of rm.stages) if (s.status === "behind" && daysBetween(s.plan.to, s.fc.to) >= min && dismissed[s.node.uid] !== wk) out.push({ rm, s });
  return out;
}
function rmCheckIn(snap) {
  return rmBehind(snap)
    .map(({ rm, s }) => `<div class="rp-rmcheck"><div class="rp-colhead">Roadmap check-in</div>
      <div><b>${esc(rm.node.label)} · ${esc(s.label)}</b> is behind: ${s.stalled ? "no tasks done yet" : `${Math.round(s.progress * 100)}% of its tasks done in ${Math.round((s.daysGone / s.daysAll) * 100)}% of its days`}. At this pace it ends ${md(s.fc.to)} (plan: ${md(s.plan.to)}).</div>
      <div class="rp-row"><button class="rp-pill" data-rmkeep="${esc(s.node.uid)}">Keep the dates: I'll give it more time</button><button class="rp-pill" data-rmmove="${esc(s.node.uid)}">Move its end to ${md(s.fc.to)}</button><button class="rp-pill" data-rmgo="${esc(rm.node.uid)}" data-rmgostage="${esc(s.node.uid)}">Open roadmap →</button></div></div>`)
    .join("");
}

const RM_ICON = `<svg viewBox="0 0 24 24" class="rp-ico"><path d="M4 6h9M8 12h12M4 18h7"/></svg>`;
const rmToolbar = (v) => (labsOn("roadmaps") ? `<button class="rp-pill rp-statsbtn rp-rmbtn ${v === "roadmaps" ? "rp-rmon" : ""}" data-view="roadmaps" title="Roadmaps: long projects with stages and a deadline">${RM_ICON}<span class="rp-tl"> Roadmaps</span>${rmBehind(snapshot()).length ? `<i class="rp-rmdot" title="A roadmap stage is behind: see the check-in at the top of Weeks"></i>` : ""}</button>` : "");
rmToolbar.rank = 20; // Roadmaps: a module of its own, right of the people filter, next to Stats
RM_LAB.toolbar.push(rmToolbar);
RM_LAB.views.roadmaps = {
  view: (snap) => (labsOn("roadmaps") ? viewRoadmaps(snap) : `<div class="rp-single"><div class="rp-empty">Roadmaps is a lab. Turn it on in Settings › Labs.</div></div>`),
  title: () => {
    const st = rmState();
    const n = st.sel && nodeByUid(st.sel);
    return n ? `${esc(n.label)} <span>${st.view === "weeks" ? "fitting stages into weeks" : "roadmap"}</span>` : `Roadmaps <span>${st.archived ? "archived" : "long projects"}</span>`;
  },
};
RM_LAB.sideTabs.roadmaps = { label: "Roadmaps", get views() { return labsOn("roadmaps") ? ["weeks"] : []; }, body: (snap) => rmSideTab(snap) };
RM_LAB.weeksTop.push((snap) => (labsOn("roadmaps") ? rmCheckIn(snap) : ""));

/* ---- labs: roadmaps (events) ---- */
function rmNewRoadmap(org) {
  const rows = [];
  const walk = (n) => {
    if (n.done) return;
    if (n.type === "project" && !rmIsRoadmap(n) && !rmIsArchived(n)) rows.push(`<button class="rp-nodepick" data-uid="${esc(n.uid)}" style="padding-left:${12 + n.depth * 18}px">${nodeIco(n)}<span>${esc(n.label)}</span></button>`);
    n.children.forEach(walk);
  };
  (org.tree ? org.tree.roots : []).forEach(walk);
  return modal(
    `<div class="rp-modal-title">New roadmap</div>
     <div class="rp-hint">Start a new project</div>
     <div class="rp-row"><input class="rp-date rp-wide" data-rmnewname placeholder="Its name (Enter)" style="flex:1"></div>
     <div class="rp-hint">Or make one of your projects a roadmap. Its milestones become the stages; its due date is the deadline.</div>
     <div class="rp-nodelist">${rows.join("") || `<div class="rp-empty">No projects yet.</div>`}</div>`,
    (bg, done) => {
      bg.querySelectorAll(".rp-nodepick").forEach((b) => b.addEventListener("click", () => done({ node: org.tree.nodes[b.dataset.uid] })));
      const input = bg.querySelector("[data-rmnewname]");
      input.addEventListener("keydown", (e) => e.key === "Enter" && input.value.trim() && done({ name: input.value.trim() }));
      setTimeout(() => input.focus(), 0);
    }
  );
}
function rmMoreMenu(rm) {
  return modal(
    `<div class="rp-modal-title">${esc(rm.node.label)}</div>
     <div class="rp-hint">Days that count for pace${rm.node.days ? "" : ` (now ${rm.every ? "every day" : "weekdays"})`}</div>
     <div class="rp-row"><button data-v="days:" class="${rm.node.days ? "" : "rp-on"}">${rm.node.parent ? "Like its parent" : "Default"}</button><button data-v="days:wd" class="${rm.node.days === "weekdays" ? "rp-on" : ""}">Weekdays</button><button data-v="days:every" class="${rm.node.days === "every" ? "rp-on" : ""}">Every day</button></div>
     <div class="rp-hint">This roadmap</div>
     <div class="rp-row">${rm.archived ? `<button data-v="unarchive">Unarchive</button>` : `<button data-v="archive">Archive</button>`}<button data-v="stop">Make it a plain project</button><button data-v="open">Open the project ↗</button></div>
     <p class="rp-hint"><b>Archive</b> keeps it a roadmap but moves it under Archived (for one that's finished or on hold). <b>Make it a plain project</b> takes it out of Roadmaps altogether; it stays in your Master list as an ordinary project. Either way only its tag changes (#roadmap-archived, or none); its milestones and tasks stay as they are.</p>`,
    (bg, done) => bg.querySelectorAll("[data-v]").forEach((b) => b.addEventListener("click", () => done(b.dataset.v)))
  );
}
const rmFresh = (uid) => {
  const n = uid && nodeByUid(uid);
  return n ? roadmapOf(n, snapshot()) : null;
};
/* The roadmap and stage a stage's uid belongs to. */
function rmFindStage(uid) {
  const n = nodeByUid(uid);
  for (let p = n && n.parent; p; p = p.parent) {
    const rm = roadmapOf(p, snapshot());
    if (rm) return { rm, s: rm.stages.find((x) => x.node.uid === uid) };
  }
  return {};
}
function rmGo(uid, view, stage) {
  const st = rmState();
  st.sel = uid;
  st.stage = stage || null;
  st.archived = false;
  if (view) st.view = view;
  ui.view = "roadmaps";
  render();
}
/* Move a stage's end to its forecast; what follows it (stages after it) moves by the same amount. */
async function rmMoveToForecast(rm, s) {
  const shift = daysBetween(s.plan.to, s.fc.to);
  if (shift <= 0) return;
  await setNodeDue(s.node, s.fc.to);
  const follow = new Set([s]);
  for (const x of rm.stages)
    if (x !== s && x.plan && x.dep && follow.has(x.dep)) {
      follow.add(x);
      if (x.start) await rmSetAttr(x.node.uid, "Starts", `[[${dayTitle(addDays(x.start, shift))}]]`);
      await setNodeDue(x.node, addDays(x.plan.to, shift));
    }
  await rmNote(rm.node, `${s.label} moved its end to ${shortDate(s.fc.to)} (its pace)${follow.size > 1 ? `, and ${follow.size - 1} stage${follow.size > 2 ? "s" : ""} after it` : ""}`);
}
let rmDragged = 0;
async function rmClick(t) {
  let el;
  const st = rmState();
  if (Date.now() - rmDragged < 300) return true; // the click that ends a drag
  if ((el = t.closest("[data-rmplace]"))) return true; // handled on mousedown
  if ((el = t.closest("[data-rmarch]"))) {
    st.archived = true;
    st.sel = null;
    render();
    return true;
  }
  if ((el = t.closest("[data-rmunarch]"))) {
    const n = nodeByUid(el.dataset.rmunarch);
    if (n) act(() => rmSetTag(n, "roadmap"), "unarchive");
    return true;
  }
  if ((el = t.closest("[data-rmsel]"))) {
    st.sel = el.dataset.rmsel || null;
    st.stage = el.dataset.rmstage || null;
    st.pf = null;
    st.archived = false;
    render();
    return true;
  }
  if ((el = t.closest("[data-rmview]"))) {
    st.view = el.dataset.rmview;
    render();
    return true;
  }
  if ((el = t.closest("[data-rmweeks]"))) {
    st.stage = el.dataset.rmweeks;
    st.view = "weeks";
    render();
    return true;
  }
  if ((el = t.closest("[data-rmstage]")) && ui.view === "roadmaps") {
    st.stage = el.dataset.rmstage;
    render();
    return true;
  }
  if ((el = t.closest("[data-rmopen]"))) {
    // The stage in the Master list, its tasks in the last column.
    const n = nodeByUid(el.dataset.rmopen);
    if (n) {
      const path = [];
      for (let x = n; x; x = x.parent) path.unshift(`n:${x.uid}`);
      ui.mpath = path;
      ui.mcol = path.length - 1;
      ui.masterMode = "columns";
      ui.view = "master";
      render();
    }
    return true;
  }
  if ((el = t.closest("[data-rmgo]"))) {
    rmGo(el.dataset.rmgo, "timeline", el.dataset.rmgostage);
    return true;
  }
  if ((el = t.closest("[data-rmkeep]"))) {
    const { rm, s } = rmFindStage(el.dataset.rmkeep);
    if (!rm) return true;
    ui.rmDismissed = { ...(setting("rmDismissed", {}) || {}), ...(ui.rmDismissed || {}), [s.node.uid]: weekTitle(today()) };
    extAPI.settings.set("rmDismissed", ui.rmDismissed);
    act(() => rmNote(rm.node, `${s.label}: kept its dates (its pace pointed to ${shortDate(s.fc.to)})`), "keep the dates");
    return true;
  }
  if ((el = t.closest("[data-rmmove]"))) {
    const { rm, s } = rmFindStage(el.dataset.rmmove);
    if (rm && s) act(() => rmMoveToForecast(rm, s), "move to the forecast");
    return true;
  }
  if (!(el = t.closest("[data-rmact]"))) return false;
  const a = el.dataset.rmact;
  if (a === "new") {
    const s0 = snapshot(), r = await rmNewRoadmap(organize(s0.full || s0)); // every project, not just the ones the lens shows
    if (!r) return true;
    let uid = r.node && r.node.uid;
    await act(async () => {
      if (r.node) await rmSetTag(r.node, "roadmap");
      else {
        // Under your first category (move it in the Master list if it belongs elsewhere).
        const s1 = snapshot(), org = organize(s1.full || s1);
        const cat = org.tree && org.tree.roots.find((x) => x.type === "category" && !x.done);
        uid = await createBlock(cat ? cat.uid : await ensurePage(projectsTitle()), `{{[[TODO]]}} [[${r.name}]] #roadmap #project`);
      }
    }, "new roadmap");
    rmGo(uid, "timeline");
    return true;
  }
  const rm = rmFresh(st.sel);
  if (!rm) return true;
  if (a === "due") {
    const d = await pickDate("Deadline", true, rm.deadline);
    if (d !== undefined) act(() => setNodeDue(rm.node, d), "deadline");
  } else if (a === "stage") {
    const name = await promptBox("New stage", "e.g. Draft");
    if (name) act(() => createBlock(rm.node.uid, `{{[[TODO]]}} [[${name}]] #milestone`), "new stage");
  } else if (a === "more") {
    const v = await rmMoreMenu(rm);
    if (!v) return true;
    if (v === "archive") act(() => rmSetTag(rm.node, "roadmap-archived"), "archive");
    else if (v === "unarchive") act(() => rmSetTag(rm.node, "roadmap"), "unarchive");
    else if (v === "stop") {
      act(() => rmSetTag(rm.node, ""), "stop being a roadmap");
      st.sel = null;
    } else if (v === "open") openInSidebar(rm.node.uid);
    else if (v.startsWith("days:")) act(() => setNodeAttr(rm.node, "days", v === "days:every" ? "every day" : v === "days:wd" ? "weekdays" : null), "days");
  }
  return true;
}
RM_LAB.click.push((t) => {
  const st = rmState();
  if (ui.view === "roadmaps" && Date.now() - rmDragged > 300) {
    // All roadmaps: a stage's row or bar opens its details on the right; a click anywhere else closes them.
    const pf = t.closest("[data-rmpf]") || t.closest(".rp-pf [data-rmbar]");
    if (pf) {
      st.pf = pf.dataset.rmpf || pf.dataset.rmbar;
      render();
      return true;
    }
    if (t.closest("[data-rmpfclose]") || (st.pf && !t.closest(".rp-pfdetail, .rp-modal-bg, .rp-popbg"))) {
      const was = st.pf;
      st.pf = null;
      if (was) render();
      if (t.closest("[data-rmpfclose]")) return true;
    }
    // A stage's own timeline: clicking its bar selects it.
    const bar = t.closest(".rp-rmgantt:not(.rp-pf) [data-rmbar]");
    if (bar) {
      st.stage = bar.dataset.rmbar;
      render();
      return true;
    }
  }
  if (!t.closest("[data-rmsel],[data-rmview],[data-rmweeks],[data-rmstage],[data-rmopen],[data-rmgo],[data-rmkeep],[data-rmmove],[data-rmact],[data-rmarch],[data-rmunarch],[data-rmplace]")) return false;
  rmClick(t);
  return true;
});
RM_LAB.change.push((el) => {
  let r;
  if (el.matches("[data-rmcap]")) {
    const v = el.value.trim().replace(",", ".");
    if (v && !(parseFloat(v) > 0)) return true;
    setSetting("rmCapacity", v);
    render();
    return true;
  }
  if (el.matches("[data-rmest]") && (r = rmFindStage(el.dataset.rmest)).s) {
    const { rm, s } = r;
    const v = el.value.trim().replace(",", ".");
    const m = !v ? null : /^\d+(\.\d+)?$/.test(v) ? Math.round(parseFloat(v) * 60) : parseEstimate(`~${v.replace(/\s+/g, "")}`); // plain numbers are hours
    if (el.value.trim() && !m) return true;
    act(async () => {
      await rmSetEstimate(s, m);
      await rmNote(rm.node, `${s.label}: estimate ${s.estOwn ? estText(s.estOwn) : "none"} → ${m ? estText(m) : "none"}`);
    }, "estimate");
    return true;
  }
  if (el.matches("[data-rmstarts]") && (r = rmFindStage(el.dataset.rmstarts)).s) {
    const { s } = r;
    const v = el.value;
    const from = s.plan ? s.plan.from : today();
    act(() => rmSetAttr(s.node.uid, "Starts", v === "date" ? `[[${dayTitle(from)}]]` : v === "" ? "" : `after [[${v}]]${s.pct < 1 ? ` at ${Math.round(s.pct * 100)}%` : ""}`), "start");
    return true;
  }
  if (el.matches("[data-rmpct]") && (r = rmFindStage(el.dataset.rmpct)).s && r.s.after) {
    const p = +el.value;
    act(() => rmSetAttr(r.s.node.uid, "Starts", `after [[${r.s.dep ? r.s.dep.title : r.s.after}]]${p < 100 ? ` at ${p}%` : ""}`), "start");
    return true;
  }
  return false;
});
RM_LAB.keydown.push((e) => {
  const el = e.target;
  if (!el.matches || !el.matches("[data-rmtask]") || e.key !== "Enter") return false;
  const text = el.value.trim();
  const n = nodeByUid(el.dataset.rmtask);
  if (!text || !n) return true;
  act(async () => createBlock(await ensurePage(n.title), `{{[[TODO]]}} ${text}`), "add task");
  return true;
});

/* Delete or Backspace takes the plan off the stage you clicked (its dates), after a confirm. */
RM_LAB.panelKey.push((e) => {
  if (ui.view !== "roadmaps" || (e.key !== "Delete" && e.key !== "Backspace")) return false;
  const st = rmState();
  const uid = !st.sel ? st.pf : st.view !== "weeks" ? st.stage : null;
  const { rm, s } = uid ? rmFindStage(uid) : {};
  if (!s || !s.plan) return false;
  (async () => {
    const after = rm.stages.filter((x) => x.dep === s && !x.start && x.plan);
    const more = after.length ? ` ${after.map((x) => x.label).join(", ")} start${after.length === 1 ? "s" : ""} after it, so ${after.length === 1 ? "it loses its" : "they lose their"} dates too.` : "";
    if (!(await confirmBox(`Take ${s.label} off the timeline?`, "Remove plan", `Its start and due dates come off; its tasks stay. Undo brings them back.${more}`))) return;
    act(async () => {
      await rmSetAttr(s.node.uid, "Starts", null);
      await setNodeDue(s.node, null);
      await rmNote(rm.node, `${s.label} taken off the timeline`);
    }, "remove stage plan");
  })();
  return true;
});

/* Dragging bars: the body moves a stage, an end changes one date. Clicking an empty row places a stage there. */
function rmTrackDate(track, clientX) {
  const r = track.getBoundingClientRect();
  const a = parseYmd(track.dataset.rma);
  return addDays(a, Math.round(((clientX - r.left) / Math.max(1, r.width)) * +track.dataset.rmspan));
}
function rmMouseDown(e) {
  if (e.button !== 0 || !labsOn("roadmaps")) return;
  const place = e.target.closest("[data-rmplace]");
  if (place) {
    const track = place.closest("[data-rma]");
    const { rm, s } = rmFindStage(place.dataset.rmplace);
    if (!track || !s) return;
    e.preventDefault();
    const from = rmTrackDate(track, e.clientX);
    const len = s.est ? Math.max(5, Math.ceil(s.est / 60 / 2)) : 14; // a guess: ~2h a day, at least a week
    act(async () => {
      await rmSetPlan(s, from, addDays(from, len - 1));
      await rmNote(rm.node, `${s.label} placed on ${shortDate(from)} → ${shortDate(addDays(from, len - 1))}`);
    }, "place stage");
    return;
  }
  const bar = e.target.closest("[data-rmbar]");
  if (!bar) return;
  const track = bar.closest("[data-rma]");
  if (!track) return;
  const { rm, s } = rmFindStage(bar.dataset.rmbar);
  if (!s || !s.plan) return;
  e.preventDefault();
  // The ends are 8px wide grab zones (the grips just show where they are); the rest moves the whole bar.
  const br = bar.getBoundingClientRect();
  const edge = Math.min(8, br.width / 3);
  const grip = e.target.closest("[data-rmgrip]");
  const mode = grip ? grip.dataset.rmgrip : e.clientX - br.left < edge ? "l" : br.right - e.clientX < edge ? "r" : "move";
  const r = track.getBoundingClientRect();
  const span = +track.dataset.rmspan;
  const pxDay = r.width / Math.max(1, span);
  const x0 = e.clientX;
  const left0 = br.left - r.left;
  const width0 = br.width;
  let dd = 0;
  let dx = 0;
  let raf = 0;
  const tip = document.createElement("span");
  tip.className = "rp-rmtip";
  bar.classList.add("rp-drag", `rp-drag-${mode}`);
  document.body.classList.add(mode === "move" ? "rp-grabbing" : "rp-resizing");
  track.appendChild(tip);
  const dates = () => {
    const from = mode === "r" ? s.plan.from : addDays(s.plan.from, dd);
    let to = mode === "l" ? s.plan.to : addDays(s.plan.to, dd);
    if (to < from) to = from;
    return { from, to };
  };
  const wd = (d) => `${WEEKDAYS[d.getDay()].slice(0, 3)} ${md(d)}`;
  // The bar follows the mouse pixel by pixel; the dates snap to whole days.
  const paint = () => {
    raf = 0;
    if (mode === "move") bar.style.transform = `translateX(${dx}px)`;
    else if (mode === "l") {
      const w = Math.max(pxDay, width0 - dx);
      bar.style.left = `${((left0 + width0 - w) / r.width) * 100}%`;
      bar.style.width = `${(w / r.width) * 100}%`;
    } else bar.style.width = `${(Math.max(pxDay, width0 + dx) / r.width) * 100}%`;
    const d = dates();
    const weeks = Math.max(1, Math.round(wdCount(d.from, d.to, rm.every) / (rm.every ? 7 : 5)));
    const per = s.est ? s.est / Math.max(1, wdCount(d.from, d.to, rm.every) / (rm.every ? 7 : 5)) : 0;
    const mid = (mode === "move" ? left0 + dx : bar.getBoundingClientRect().left - r.left) + bar.getBoundingClientRect().width / 2;
    tip.style.left = `${mid}px`;
    tip.innerHTML = `${wd(d.from)} → ${wd(d.to)}${per ? `<br><small>${fmtDur(s.est)} over ${weeks} week${weeks === 1 ? "" : "s"} ≈ ${rmHw(per)} a week</small>` : ""}`;
  };
  const move = (ev) => {
    dx = ev.clientX - x0;
    dd = Math.round(dx / pxDay);
    if (!raf) raf = requestAnimationFrame(paint);
  };
  const up = () => {
    document.removeEventListener("mousemove", move, true);
    document.removeEventListener("mouseup", up, true);
    if (raf) cancelAnimationFrame(raf);
    tip.remove();
    bar.classList.remove("rp-drag", `rp-drag-${mode}`);
    document.body.classList.remove("rp-grabbing", "rp-resizing");
    if (!dd) {
      bar.style.transform = "";
      return;
    }
    rmDragged = Date.now();
    // Snap to the new dates right away; the graph is written in the background.
    const d = dates();
    bar.style.transform = "";
    bar.style.left = `${(daysBetween(ax0(track), d.from) / span) * 100}%`;
    bar.style.width = `${((daysBetween(d.from, d.to) + 1) / span) * 100}%`;
    act(async () => {
      await rmSetPlan(s, d.from, d.to);
      await rmNote(rm.node, `${s.label} moved to ${shortDate(d.from)} → ${shortDate(d.to)}`);
    }, "move stage");
  };
  paint();
  document.addEventListener("mousemove", move, true);
  document.addEventListener("mouseup", up, true);
}
const ax0 = (track) => parseYmd(track.dataset.rma);
RM_LAB.load.push(() => {
  NODE_QUIET_TAGS.add("roadmap");
  NODE_QUIET_TAGS.add("roadmap-archived");
  document.addEventListener("mousedown", rmMouseDown, true);
});
RM_LAB.unload.push(() => {
  NODE_QUIET_TAGS.delete("roadmap");
  NODE_QUIET_TAGS.delete("roadmap-archived");
  document.removeEventListener("mousedown", rmMouseDown, true);
});

RM_LAB.settings.push(
  { id: "rmCheck", name: "Check in when a stage falls behind", description: "At the top of Weeks, when a stage's pace has it ending this much past its plan.", action: { type: "select", items: ["A week or more", "3 days or more", "Two weeks or more", "Never"] } },
  { id: "rmCapacity", name: "Hours a week for roadmaps", description: "The line on All roadmaps' Hours a week strip; weeks over it turn red. Empty: what you usually track in a week (all work, last 8 weeks).", action: { type: "input", placeholder: "e.g. 10", onChange: () => setTimeout(render, 0) } }
);

/* ---- labs: roadmaps (styles) ---- */
RM_LAB.css.push(`
body.rp-grabbing,body.rp-grabbing *{cursor:grabbing!important;user-select:none}
body.rp-resizing,body.rp-resizing *{cursor:ew-resize!important;user-select:none}
.rp-rmpbar.rp-drag{will-change:transform,left,width}
.rp-rmnoest{font-weight:500;font-style:italic;color:var(--ink-3)}
.rp-rmcap{display:flex;align-items:center;gap:5px;margin:6px 0 2px;font-size:12px;color:var(--ink-2)}
.rp-rmcap input{width:44px;font:inherit;font-size:12px;padding:2px 5px;border:1px solid var(--rule);border-radius:5px;background:var(--sheet);color:var(--ink)}
.rp-rmestf{display:flex;flex-direction:column;gap:3px}
.rp-rmestf>span{display:flex;align-items:center;gap:6px}
.rp-rmform input.rp-rmhrs{width:64px}
.rp-pfside.rp-pfdetail{width:360px}
.rp-pfdetail .rp-rmopts .rp-pill,.rp-pfdetail .rp-row .rp-pill{white-space:normal;text-align:left}
.rp-pfdetail .rp-rmform{grid-template-columns:76px minmax(0,1fr)}
.rp-pfdetail .rp-rmed{margin:0}
.rp-pfdhead{display:flex;align-items:center;gap:6px;margin:0 0 8px;font-size:11px;font-weight:600;letter-spacing:.1em;text-transform:uppercase;color:var(--ink-3)}
.rp-pfdhead>span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#${PANEL_ID}{--rm:#B57610;--rm-soft:#FFF8EC;--rm-line:#EBD3A3;--rm-band:#1E1B16;--rm-band-ink:#F3EBDD}
@media (prefers-color-scheme: dark){#${PANEL_ID}{--rm:#E8B85A;--rm-soft:rgba(232,184,90,.10);--rm-line:rgba(232,184,90,.4);--rm-band:#0B0A08;--rm-band-ink:#F3EBDD}}
.rp-rmbtn.rp-rmon{background:var(--rm-band);color:var(--rm-band-ink);border-color:var(--rm)}
.rp-rmbtn{position:relative}
.rp-rmdot{position:absolute;top:3px;right:5px;width:7px;height:7px;border-radius:50%;background:var(--rm)}
.rp-roadmaps{flex:1;min-width:0;min-height:0;display:flex;flex-direction:column;background:var(--paper)}
.rp-rmband{display:flex;align-items:center;gap:14px;padding:0 22px;height:44px;flex:none;background:var(--rm-band);color:var(--rm-band-ink);border-bottom:3px solid var(--rm)}
.rp-rmlogo{font-family:var(--display);font-weight:800;font-size:20px;letter-spacing:.04em;text-transform:uppercase;color:var(--rm)}
.rp-rmtabs{display:flex;gap:2px;min-width:0;overflow-x:auto;scrollbar-width:none}
.rp-rmtab{border:none;background:none;color:rgba(243,235,221,.65);font:inherit;font-size:13px;font-weight:500;padding:6px 12px;border-radius:999px;cursor:pointer;white-space:nowrap}
.rp-rmtab:hover{color:var(--rm-band-ink);background:rgba(255,255,255,.07)}
.rp-rmtab.rp-on{background:var(--rm);color:#1E1B16;font-weight:600}
.rp-rmnew{border:1px solid rgba(243,235,221,.3);background:none;color:var(--rm-band-ink);font:inherit;font-size:12.5px;padding:5px 12px;border-radius:999px;cursor:pointer;white-space:nowrap}
.rp-rmnew:hover{border-color:var(--rm);color:var(--rm)}
.rp-rmsub{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:10px 22px;flex:none;border-bottom:1px solid var(--rule);background:var(--rm-soft)}
.rp-rmsub .rp-hint{margin-left:4px}
.rp-rmviews .rp-pill{min-width:92px}
.rp-rmpad{padding:16px 22px}
.rp-roadmaps > .rp-scroll{flex:1}
/* list */
.rp-rmlist{background:var(--sheet);border:1px solid var(--rule);border-radius:10px;overflow:hidden}
.rp-rmrow{width:100%;display:grid;grid-template-columns:240px minmax(0,1fr) 190px;gap:16px;align-items:center;padding:12px 16px;border:none;border-bottom:1px solid var(--rule);background:none;font:inherit;color:var(--ink);text-align:left;cursor:pointer}
.rp-rmrow:last-child{border-bottom:none}
.rp-rmrow:hover:not(.rp-rmhead){background:var(--rm-soft)}
.rp-rmhead{cursor:default;padding-top:8px;padding-bottom:4px;font-size:10.5px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:var(--ink-3)}
.rp-rmrname{display:flex;gap:8px;align-items:flex-start;min-width:0}
.rp-rmrname .rp-ico{width:16px;height:16px;flex:none;margin-top:2px}
.rp-rmrname b{display:block;font-size:14px}
.rp-rmrname small,.rp-rmrstat small{display:block;font-size:12px;color:var(--ink-3)}
.rp-rmrstat b{display:block;font-size:13px}
.rp-rmmini{position:relative;display:block;min-height:28px}
.rp-rmmini > i{position:absolute;height:6px;border-radius:3px}
.rp-rmmini .rp-rmtoday,.rp-rmmini .rp-rmdue{position:absolute;top:0;bottom:0;width:0;border-left:1.5px solid var(--accent)}
.rp-rmmini .rp-rmdue{border-left:2px solid var(--warn)}
/* axis and lines */
.rp-rmaxis{position:relative;height:86px}
.rp-rmaxis>span{position:absolute;top:0;bottom:16px;padding-left:6px;box-sizing:border-box;border-left:1px solid var(--rule);white-space:nowrap;overflow:hidden}
.rp-rmaxis>span>em{display:block;font-style:normal;font-size:10.5px;font-weight:600;letter-spacing:.1em;text-transform:uppercase;color:var(--ink-3);line-height:20px}
.rp-rmaxis span.rp-now>em{color:var(--ink)}
.rp-rmcal{display:grid;grid-template-columns:repeat(7,11px);row-gap:0;font-size:7.5px;line-height:8.5px;color:var(--ink-3);font-variant-numeric:tabular-nums}
.rp-rmcal i{font-style:normal;text-align:right;padding-right:2px}
.rp-rmcal i.rp-t{color:var(--accent);font-weight:800}
.rp-rmtodaylab,.rp-rmduelab{position:absolute;bottom:2px;transform:translateX(-50%);font-size:9.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--accent);background:var(--sheet);padding:0 3px;line-height:12px;border-radius:3px;z-index:2}
.rp-rmduelab{color:var(--warn)}
.rp-rmgantt{padding:0 0 10px}
.rp-rmgrow{display:grid;grid-template-columns:210px minmax(0,1fr);border-bottom:1px solid var(--rule)}
.rp-rmghead{border-bottom:1px solid var(--rule)}
.rp-rmghead .rp-rmcell{padding:4px 14px}
.rp-rmrows{position:relative}
.rp-rmlines{position:absolute;left:210px;right:16px;top:0;bottom:0;pointer-events:none}
.rp-rmghead .rp-rmtrack{margin-right:16px}
.rp-rmlines i{position:absolute;top:0;bottom:0;border-left:1px solid var(--rule)}
.rp-rmlines i.rp-rmwk{border-left:1px dashed color-mix(in srgb,var(--rule) 65%,transparent)}
.rp-rmlines b{position:absolute;top:0;bottom:0;width:0;border-left:1.5px solid var(--accent);z-index:2}
.rp-rmlines b span{position:absolute;bottom:2px;left:4px;font-size:10px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:var(--accent);white-space:nowrap}
.rp-rmlines .rp-rmdue{border-left:2px solid var(--warn)}
.rp-rmlines .rp-rmdue span{color:var(--warn)}
.rp-rmcell{display:flex;flex-direction:column;justify-content:center;gap:1px;padding:8px 14px;border:none;border-right:1px solid var(--rule);background:none;font:inherit;color:var(--ink);text-align:left;cursor:pointer;min-width:0}
.rp-rmcell b{display:flex;align-items:center;gap:7px;font-size:13.5px;font-weight:600;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.rp-rmcell b i{width:9px;height:9px;border-radius:3px;flex:none}
.rp-rmcell small{font-size:11.5px;color:var(--ink-3);overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
button.rp-rmcell:hover{background:var(--rm-soft)}
.rp-rmgrow.rp-sel .rp-rmcell{background:var(--rm-soft);box-shadow:inset 3px 0 0 var(--rm)}
.rp-rmgrow.rp-sel .rp-rmpbar{outline:2px solid var(--rm);outline-offset:2px}
.rp-rmdone .rp-rmcell b{color:var(--ink-3);text-decoration:line-through}
.rp-rmtrack{position:relative;min-height:54px;margin-right:16px}
.rp-rmdates{position:absolute;top:33px;font-size:11px;color:var(--ink-3);white-space:nowrap;padding-left:1px}
.rp-rmbufrow .rp-rmcell{cursor:default}
.rp-rmbuf{position:absolute;top:15px;height:12px;border-radius:4px;background:repeating-linear-gradient(135deg,var(--rm-soft) 0 5px,color-mix(in srgb,var(--rm) 35%,transparent) 5px 7px);border:1px solid var(--rm);box-sizing:border-box}
.rp-rmover{position:absolute;top:15px;height:12px;border-radius:4px;background:var(--warn-soft);border:1px solid var(--warn);box-sizing:border-box}
.rp-rmlegend{display:flex;gap:18px;flex-wrap:wrap;padding:10px 16px 0;font-size:12px;color:var(--ink-3)}
.rp-rmlegend span{display:inline-flex;align-items:center;gap:6px}
.rp-rmlegend i{position:static;display:inline-block;width:26px;height:10px;top:auto}
/* stage editor */
.rp-rmform{display:grid;grid-template-columns:92px minmax(0,1fr);gap:9px 12px;align-items:center;padding:4px 16px 0;font-size:13px}
.rp-rmform > label{font-size:10.5px;font-weight:600;letter-spacing:.1em;text-transform:uppercase;color:var(--ink-3)}
.rp-rmform small{color:var(--ink-3)}
.rp-rmform input.rp-date{width:90px;background:var(--sheet)}
.rp-rmform .rp-select{margin:2px 4px 2px 0}
.rp-rmlog{padding:0 16px;font-size:12.5px;color:var(--ink-2);display:flex;flex-direction:column;gap:6px}
/* weeks */
.rp-rmweeks{flex:1}
.rp-rmmaster{margin:6px 0 4px}
.rp-rmweeks .rp-mcoltog{display:none}
.rp-rmweeks .rp-nowtag,.rp-rmweeks .rp-current .rp-wk b{color:var(--rm)}
.rp-rmweeks .rp-current .rp-box::before{background:var(--rm)}
.rp-rmhint{margin:4px 2px 12px;padding:7px 9px;border-radius:7px;background:var(--chip-hover);font-size:11.5px;line-height:1.4;color:var(--ink-3)}
.rp-rmstagepick{display:flex;flex-wrap:wrap;gap:4px;margin-bottom:10px}
.rp-rmstagepick .rp-pill{padding:4px 11px;font-size:12.5px}
.rp-rmstagepick .rp-pill.rp-on{background:var(--rm);border-color:var(--rm);color:#1E1B16}
.rp-rmsum{font-size:12.5px;color:var(--ink-2);line-height:1.5;padding:8px 10px;margin-bottom:10px;border-radius:8px;background:var(--rm-soft);border-left:3px solid var(--rm)}
.rp-rmsum b{color:var(--ink)}
.rp-rmaddtask{margin:4px 0 14px}
/* sidebar tab and check-in */
.rp-rmside{margin-bottom:14px}
.rp-rmsidehead{font-size:13px;padding:6px 2px 6px 10px;margin-bottom:6px;border-left:3px solid var(--rm)}
.rp-rmsidehead small{font-size:11.5px;color:var(--ink-3)}
.rp-rmcheck{margin:0 0 12px;padding:10px 14px;border-radius:10px;background:var(--rm-soft);border:1px solid var(--rm);font-size:13px;line-height:1.5;display:flex;flex-direction:column;gap:6px}
.rp-rmcheck .rp-colhead{color:var(--rm);margin:0}
.rp-rmcheck .rp-row{margin:2px 0 0}
.rp-rmresnote{font-size:11.5px;color:var(--ink-3);padding:0 10px 8px 34px}
.rp-rmgut{margin:6px 0;line-height:1.45;letter-spacing:.04em;text-transform:none;font-weight:500;font-size:11px}
.rp-rmgut b{color:var(--rm);font-weight:700}
/* bars you drag */
.rp-rmpbar{position:absolute;top:13px;height:16px;border-radius:5px;background:color-mix(in srgb,var(--c) 26%,var(--sheet));box-shadow:inset 0 0 0 1.5px var(--c);cursor:grab;user-select:none}
.rp-rmpbar>i{display:block;height:100%;border-radius:5px 0 0 5px;background:var(--c);opacity:.85;pointer-events:none}
.rp-rmpbar.rp-bdone{opacity:.45}
.rp-grip{position:absolute;top:0;bottom:0;width:8px;opacity:0;cursor:ew-resize;z-index:1}
.rp-grip::after{content:"";position:absolute;top:3px;bottom:3px;left:2px;width:4px;border-radius:2px;background:var(--sheet);box-shadow:0 0 0 1px var(--c)}
.rp-gl{left:0}.rp-gr{right:0}
.rp-rmpbar:hover .rp-grip,.rp-rmpbar.rp-drag .rp-grip{opacity:1}
.rp-rmpbar.rp-drag{box-shadow:inset 0 0 0 1.5px var(--c),0 2px 4px rgba(28,34,48,.18),0 1px 1px rgba(28,34,48,.12);cursor:grabbing;z-index:2}
.rp-rmpbar>em{position:absolute;left:8px;top:0;bottom:0;display:flex;align-items:center;font-style:normal;font-size:11px;font-weight:600;color:var(--ink);white-space:nowrap;pointer-events:none;text-shadow:0 0 3px var(--sheet),0 0 3px var(--sheet)}
.rp-rmfc{position:absolute;top:20px;height:0;border-top:2px dashed var(--warn)}
.rp-rmfc::after{content:"";position:absolute;right:-4px;top:-5px;width:8px;height:8px;border-radius:50%;background:var(--warn)}
.rp-rmtip{position:absolute;top:-34px;transform:translateX(-50%);background:var(--ink);color:var(--paper);font-size:11.5px;line-height:1.3;padding:5px 9px;border-radius:6px;white-space:nowrap;z-index:5;text-align:center;pointer-events:none}
.rp-rmtip small{opacity:.75;font-size:10.5px}
.rp-rmplace{position:absolute;left:0;right:0;top:8px;bottom:8px;border:1.5px dashed var(--rule);border-radius:6px;background:none;color:var(--ink-3);font:inherit;font-size:11.5px;cursor:copy;text-align:left;padding:0 10px}
.rp-rmplace:hover{border-color:var(--rm);color:var(--rm)}
.rp-rmgrow.rp-sel{position:relative;z-index:1}
.rp-rmarch{opacity:.8}
/* the stage panel */
.rp-rmmeter{display:inline-block;width:120px;height:6px;border-radius:3px;background:var(--rule);vertical-align:middle;overflow:hidden;margin-right:6px}
.rp-rmmeter b{display:block;height:100%;background:var(--ink-3)}
.rp-rmmeter b.rp-bad{background:var(--warn)}
.rp-rmgoing{display:grid;grid-template-columns:auto 1fr;gap:4px 12px;align-items:center;margin:0 16px;font-size:12.5px}
.rp-rmexplain{margin:10px 16px 8px;font-size:13px;line-height:1.5}
.rp-rmopts{display:flex;flex-direction:column;gap:6px;margin:0 16px}
.rp-rmopts .rp-pill{justify-content:flex-start}
/* all roadmaps */
.rp-pfwrap{display:flex;gap:16px;align-items:flex-start}
.rp-pf{flex:1;min-width:0}
.rp-pf .rp-rmgrow{grid-template-columns:190px minmax(0,1fr)}
.rp-pf .rp-rmlines{left:190px}
.rp-pfhead{border-bottom:none}
.rp-pfhead .rp-rmcell{padding:8px 14px 2px}
.rp-pfhtrack{min-height:30px}
.rp-pfdue{position:absolute;top:10px;transform:translateX(-50%);font-size:11px;font-weight:600;color:var(--warn);white-space:nowrap}
.rp-pfrow{border-bottom:none}
.rp-pfcell{padding:2px 14px 2px 30px}
.rp-pfcell small{font-size:12px;color:var(--ink-2)}
.rp-pftrack{min-height:30px}
.rp-pftrack .rp-rmpbar{top:5px;height:20px}
.rp-pftrack .rp-rmfc{top:15px}
.rp-pftrack .rp-rmplace{top:4px;bottom:4px}
.rp-ldrow{border-top:1px solid var(--rule)}
.rp-ldrow .rp-rmcell small{white-space:normal}
.rp-ldtrack{display:grid;min-height:96px;position:relative;align-items:end;padding:8px 0 4px}
.rp-ldcell{display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:3px;height:88px;border-radius:4px}
.rp-ldbar{display:flex;flex-direction:column-reverse;width:60%;height:56px}
.rp-ldbar i{display:block;width:100%;opacity:.75}
.rp-ldcell span{font-size:10px;color:var(--ink-3);font-variant-numeric:tabular-nums;white-space:nowrap}
.rp-ldcell.rp-over{background:var(--warn-soft)}
.rp-ldcell.rp-over span{color:var(--warn);font-weight:700}
.rp-ldcell.rp-ldnow{box-shadow:inset 0 0 0 1.5px var(--accent)}
.rp-ldcap{position:absolute;left:0;right:0;border-top:1.5px dashed var(--ink-3);pointer-events:none;z-index:1}
.rp-ldcap span{position:absolute;right:4px;top:-16px;font-size:10px;color:var(--ink-3);background:var(--sheet);padding:0 3px}
.rp-pfside{width:230px;flex:none}
.rp-pfun{width:100%;text-align:left;border-style:dashed !important;font:inherit;cursor:pointer}
.rp-pfun .rp-chip{margin-left:auto}
.rp-rmarow{cursor:default}
`);

export default { onload, onunload };
