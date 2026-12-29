/*
 * Block & Conquer v0.7.20
 * A planning layer for Roam Research.
 *
 *  Tasks        every open {{[[TODO]]}} in the graph, wherever it was written.
 *  Attributes   Better Tasks format, as child blocks of the task:
 *                 BT_attrDue:: [[December 15th, 2026]]   BT_attrGTD:: Someday   BT_attrProject:: [[Writing]]
 *  Pages        everything lives under one namespace (default "Block & Conquer"):
 *                 Block & Conquer/Projects             outline: categories > projects > subprojects
 *                 Block & Conquer/Schedule templates   template > weekday > time blocks
 *                 Block & Conquer/Task order           lists you've put in your own order: [[Project]] > ((task))
 *                 Block & Conquer/2026                 one page per year; month and week plans as sibling blocks:
 *                                                December
 *                                                  ((task)) / [[Project]]
 *                                                Week 49 · Nov 29 – Dec 5
 *                                                  ((task)) / [[Project]]
 *  Day plans    a "[[Day plan]]" heading (H2) on the daily note; children are time blocks (H3)
 *               ("9:00-11:00 Deep work"); grandchildren are ((task)) entries, or [[Project]] ~1h for time on a
 *               category, project or milestone itself.
 *  Timers       child blocks of a day entry, Time Tracker format: `10:05` - `10:40` (**35'**)
 */
const VERSION = "0.7.20";
const REPO_URL = "https://github.com/ymshulman/roam-block-and-conquer";
/* Add-ons (the labs branch) plug in here instead of editing core code:
 * toolbar: [(view) => html]          buttons before Stats
 * views:   {name: {view(snap), title()}}  extra views (no period navigation)
 * sideTabs: {name: {label, views: [...], body(snap, view, stage), count(snap, view, stage)}}   count (optional): the number on the tab
 * weeksTop: [(snap) => html]         above the week rows in Weeks
 * click:   [(target) => bool]        handled clicks
 * settings: [Roam settings items]    appended to the settings panel
 * nodeDue: [async (node)]            before a project's or milestone's due date is written
 * planned: [async (title, key, fromKey)]   after a project or milestone is put on a month or week (fromKey: the one it moved from)
 * planMark: [(node, snap, card) => html]   before the name of a project or milestone in a plan (card: it's on the plan itself)
 * planNode: [(node) => "yours"|"theirs"|null]   whose a milestone is, in the planning sidebar (null: don't list it)
 * daysEvents: [(days) => ({"2026-12-02": html})]   at the top of each day in Days
 * refresh: [()]                      the header's ⟳ button */
const ADDONS = { toolbar: [], views: {}, sideTabs: {}, weeksTop: [], click: [], change: [], keydown: [], css: [], settings: [], planOwner: null, planOfOther: null, chips: [], mitem: [], detail: [], nodeMenu: [], nodeAct: [], planTop: [], planBody: [], planTask: [], newTask: [], hideBlocks: [], notMine: [], snapKey: [], asMe: [], planFor: [], masterTools: [], groupTasks: [], dayRail: [], dayEvents: [], schedBar: [], schedDay: [], taskFilter: [], nodeBadge: [], nodeVisible: [], strip: [], panelKey: [], mentions: [], opened: [], nodeDue: [], planNode: [], planned: [], planMark: [], daysEvents: [], refresh: [] }; // used in error messages; bump with the header line above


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
        count: v.count && labGuard(h, v.count),
      };
    if (h.planOwner) ADDONS.planOwner = labGuard(h, h.planOwner);
    if (h.planOfOther) ADDONS.planOfOther = labGuard(h, h.planOfOther);
    ADDONS.css.push(...h.css);
    forgetPast();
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
  plannerName = null;
  forgetPast();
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

const APP = "Block & Conquer";
const PANEL_ID = "rp-overlay";
const STYLE_ID = "rp-style";
const TOPBAR_ID = "rp-topbar-btn";
/* The headings on daily notes are page links, so Roam's filters can hide them. Headings without the brackets are read as well:
 * they're the same plan. The first of each pair is what's written. */
const DAY_PLANS = ["[[Day plan]]", "Day plan"];
const ADDED_LABELS = ["[[Tasks added today]]", "Tasks added today"]; // parent for tasks created in the planner, at the end of the daily note
const HEADING_PAGES = [DAY_PLANS[1], ADDED_LABELS[1]];

// The checkbox that makes a line a task. Formatting around the whole line can come first (^^{{[[TODO]]}} Call Sam^^); it
// isn't part of the match, so taking the checkbox off or swapping it leaves the formatting whole.
const TODO_RE = /(?<=^(?:\^\^|__|\*\*|~~)*)\{\{(?:\[\[TODO\]\]|TODO)\}\}\s*/;
const DONE_RE = /(?<=^(?:\^\^|__|\*\*|~~)*)\{\{(?:\[\[DONE\]\]|DONE)\}\}\s*/;
// The checkbox at the start of a line, either way Roam writes it ({{[[TODO]]}} or {{TODO}}), open or done.
const BOX_RE = /^\s*(?:\^\^|__|\*\*|~~)*\{\{(?:\[\[)?(?:TODO|DONE)(?:\]\])?\}\}\s*/;
/* A line as [checkbox, text, ending]: the ending closes any formatting that opened before the checkbox. */
function splitBox(raw) {
  const box = (raw.match(BOX_RE) || [""])[0];
  const text = raw.slice(box.length).trim();
  const close = (box.match(/\^\^|__|\*\*|~~/g) || []).reverse().join("");
  return close && text.length > close.length && text.endsWith(close) ? [box, text.slice(0, -close.length).trim(), close] : [box, text, ""];
}
// Inline due dates: "due [[December 20th, 2026]]" (also "due: [[…]]").
const DUE_RE = /\bdue:?\s*\[\[((?:[^\[\]]|\[[^\[\]]*\])+)\]\]/i;
const DUE_STRIP_RE = /\s*\bdue:?\s*\[\[(?:[^\[\]]|\[[^\[\]]*\])+\]\]/gi;
const SOMEDAY_RE = /\s*#someday\b/gi;
// Time estimates on a task line: ~15m, ~1h, ~1h30m, ~1h30, ~1.5h. A bare number (~45) isn't one: it's often a count ("~50 people").
const EST_RE = /(^|\s)~(?!~)\s?(?:(\d+(?:[.,]\d+)?)\s?h([0-5]?\d(?=$|[\s.,;)]))?)?\s?(?:(\d+)\s?m(?:in)?)?(?=$|[\s.,;)])/gi;
// Takes estimates off a line; a lone ~ (as in "~ 50 people") isn't one and stays.
const stripEstimate = (s) => String(s ?? "").replace(EST_RE, (m, sp, h, hm, mm) => (h || mm ? sp : m));
/* Notes typed along with a task: "Call Sam --his number is 555 --ask about Friday" is a task with two notes under it.
 * Each -- starts one, with or without spaces around it, except in a web address, a [[link]] or `code`. */
const NOT_NOTES_RE = /https?:\/\/\S+|\[\[(?:[^\[\]]|\[[^\[\]]*\])*\]\]|`[^`]*`/g;
const noteMarks = (s) => [...s.replace(NOT_NOTES_RE, (m) => " ".repeat(m.length)).matchAll(/(?<!-)--(?!-)/g)].map((m) => m.index);
function splitNotes(s) {
  const at = noteMarks(s);
  const part = (i) => s.slice(at[i] + 2, at[i + 1]).trim();
  return { text: at.length ? s.slice(0, at[0]).trim() : s, notes: at.map((_, i) => part(i)).filter(Boolean) };
}
const REF_RE = /\(\(([^()\s]+)\)\)/;
const ELAPSED_RE = /\(\*\*(?:(\d+)\s*h\s*)?(\d+)\s*['’′]\*\*\)/g;
// The same with the asterisks outside, **(35')**, too. That's how Time Tracker writes its totals, so on its own it isn't
// tracked time: only after two times (see logMinutes).
const ANY_ELAPSED_RE = /(?:\(\*\*|\*\*\()\s*(?:(\d+)\s*h\s*)?(\d+)\s*['’′]\s*(?:\*\*\)|\)\*\*)/g;
const OPEN_SESSION_RE = /^`(\d{1,2}):(\d{2})`\s*$/;
// A project on a plan, perhaps with time set aside for it: [[Project]] ~5h
const PROJECT_LINE_RE = /^\s*#?\[\[((?:[^\[\]]|\[[^\[\]]*\])+)\]\]\s*(~\s?[\d.,hm ]+)?\s*$/;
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
  saving: [], // tasks just typed that are still being written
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
const prefix = () => "Block & Conquer"; // every graph uses the same page names
/* Whose plans these are. A solo graph has one plan per day, week and month. In a shared graph an add-on (collaboration)
 * names the person, and their plans carry their tag, e.g. "[[Day plan]] #[[Plans/Ana]]"; untagged plans count as yours too. */
/* The views where you look at a plan: months, weeks, days. Everywhere else (Master list, Stats), plans are your own. */
const planningView = () => ["months", "weeks", "schedule", "days", "day"].includes(ui.view);
const planTag = () => (ADDONS.planOwner && ADDONS.planOwner()) || "";
// Untagged plans are yours, not those of someone else you're looking at.
const planUntagged = () => !(ADDONS.planOfOther && ADDONS.planOfOther());
/* Your own things in a shared graph carry your tag. They're still read with Collaboration off (it remembers your name),
 * so turning it on and off loses nothing; new things then go back to having no tag. */
const planTagFor = (name) => `#[[Plans/${name}]]`;
let plannerName = null; // looked up once (it goes through every page title), and again when a lab is turned off
const ownTag = () => {
  const me = String(setting("collabMe", "") || "").trim() || (labsOn("collab") ? "" : (plannerName ??= onlyPlanner()));
  return me ? planTagFor(me) : "";
};
/* Collaboration off and no name saved: the one name plans are saved under, if it can only be you: it's your name in
 * Roam, or you're the only person in the graph. */
function onlyPlanner() {
  const names = [...new Set(q(`[:find ?t ?u :in $ ?pre :where [?p :node/title ?t] [(clojure.string/starts-with? ?t ?pre)] [?p :block/uid ?u]]`, "Plans/").map(([t]) => t.slice(6)))];
  const people = graphPeople();
  const me = people.find((p) => p.uid === myUserUid());
  const mine = me && names.find((n) => n.toLowerCase() === me.name.toLowerCase());
  return mine || (names.length === 1 && people.length < 2 ? names[0] : "");
}
/* Your Roam user, and everyone in the graph Roam has a name for: [{uid, name}]. Not API tokens or Roam's AI, which write
 * as users of their own (your AI's blocks count as yours). */
const myUserUid = () => window.roamAlphaAPI?.user?.uid?.() || null;
const humanUid = (uid) => String(uid || "").replace(/-ai$/, "");
const graphPeople = () =>
  cached("graphPeople", () => {
    const rows = [
      ...q(`[:find ?cu ?n :where [?u :user/uid ?cu] [?u :user/display-name ?n]]`),
      ...q(`[:find ?cu ?t :where [?u :user/uid ?cu] [?u :user/display-page ?p] [?p :node/title ?t]]`),
    ];
    const by = new Map();
    for (const [uid, name] of rows) if (!/^roam-graph-|-ai$/.test(uid) && !by.has(uid)) by.set(uid, { uid, name });
    return [...by.values()];
  });
const dayPlanLabels = (tag) => DAY_PLANS.map((h) => (tag ? `${h} ${tag}` : h));
const dayPlanLabel = () => dayPlanLabels(planTag())[0];
const poolLabel = (key, tag = planTag()) => `${key.startsWith("m:") ? "Month" : "Week"} plan ${tag}`;
const projectsTitle = () => `${prefix()}/Projects`;
const orderTitle = () => `${prefix()}/Task order`;
const templatesTitle = () => `${prefix()}/Schedule templates`;
const yearTitle = (y) => `${prefix()}/${y}`;
const launchTitle = () => `${prefix()}/Mobile app launch`;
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
/* Year pages that can hold plans from this week on: the current week can start on last year's page (Jan 1 in a week
 * that began in December), and the dates passed in add their own years. */
function planYears(...dates) {
  const t = today();
  const weekOf = (d) => addDays(weekStartOf(d), -1).getFullYear();
  const ys = [weekOf(t), t.getFullYear(), t.getFullYear() + 1];
  for (const d of dates) if (d) ys.push(weekOf(d), d.getFullYear());
  return [...new Set(ys)];
}
/* The month and week plans on those years' pages, each once: a week around New Year can be on both. The day before counts
 * too, since after changing the first day of the week, this week's plan can be on the page of the year it used to start in. */
function planKeys(years) {
  return [...new Set(years.flatMap((y) => yearIndex(y).containers.map((c) => c.key)))];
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
// Links from outside the graph's own text (calendar events, photos) open only if they're web addresses.
const safeUrl = (u) => (/^https?:\/\//i.test(String(u || "").trim()) ? String(u).trim() : "");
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
// What a deleted block needs to come back as it was: its text, heading and whether it was collapsed.
function subtree(uid) {
  const r = api().data.pull("[:block/string :block/heading :block/open]", [":block/uid", uid]) || {};
  return { uid, string: r[":block/string"] ?? "", heading: r[":block/heading"], open: r[":block/open"], children: childrenOf(uid).map((c) => subtree(c.uid)) };
}
async function restoreTree(node, parent, order) {
  const block = { uid: node.uid, string: node.string };
  if (node.heading) block.heading = node.heading;
  if (node.open === false) block.open = false;
  await api().data.block.create({ location: { "parent-uid": parent, order }, block });
  for (let i = 0; i < node.children.length; i++) await restoreTree(node.children[i], node.uid, i);
}

/* Undoing something B&C created takes back only what it wrote. By the time a create is undone, everything the same action
 * put under it is already gone, so whatever is left was added since, by you or by Roam's sync: that stays, and so does
 * the block or page it's in. Empty blocks (Roam adds one to a new page) don't count, nor do Better Tasks' own lines. */
let undoKept = false;
const isTaskAttr = (s) => {
  const name = isAttrLine(s) ? s.slice(0, s.indexOf("::")).trim() : "";
  return !!name && (name.startsWith("BT_attr") || Object.keys(BT_DEFAULTS).some((w) => attrNamesFor(w).includes(name)));
};
const hasAdditions = (uid) => childrenOf(uid).some((c) => c.string !== HEADER_TITLE && !isTaskAttr(c.string) && (!!c.string.trim() || hasAdditions(c.uid)));
async function undoCreatePage(uid) {
  invalidate();
  if (hasAdditions(uid)) return void (undoKept = true);
  await api().data.page.delete({ page: { uid } });
}
async function undoCreateBlock(uid, written) {
  invalidate();
  const now = getString(uid);
  if (now == null) return; // already gone
  if (now.trim() !== written.trim() || hasAdditions(uid)) return void (undoKept = true);
  await api().data.block.delete({ block: { uid } });
}

async function ensurePage(title, uid) {
  invalidate();
  const existing = pageUidByTitle(title);
  if (existing) return existing;
  const u = uid || gen();
  await api().data.page.create({ page: { title, uid: u } });
  record("create page", () => undoCreatePage(u));
  return u;
}
async function createBlock(parentUid, string, order = "last", uid, extra = {}) {
  invalidate();
  forgetPast(parentUid);
  scanTags(string);
  const u = uid || gen();
  await api().data.block.create({ location: { "parent-uid": parentUid, order }, block: { string, uid: u, ...extra } });
  record("create", () => undoCreateBlock(u, string));
  return u;
}
/* Task lines written in this change; act() adds their new tags to the Tags page. */
let tagScan = [];
const scanTags = (string) => txn && (TODO_RE.test(string) || DONE_RE.test(string)) && tagScan.push(string);
async function updateBlock(uid, string) {
  invalidate();
  forgetPast(uid);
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
  forgetPast(uid);
  const where = parentOf(uid);
  const tree = where ? subtree(uid) : null;
  await api().data.block.delete({ block: { uid } });
  if (tree) record("delete", () => restoreTree(tree, where.parent, where.order));
}
/* Deletes a page and everything on it. Undo makes it again, or fills it again if a link has brought it back since. */
async function deletePage(uid, title) {
  invalidate();
  const kids = childrenOf(uid).map((c) => subtree(c.uid));
  await api().data.page.delete({ page: { uid } });
  record("delete page", async () => {
    invalidate();
    let at = pageUidByTitle(title);
    if (!at) await api().data.page.create({ page: { title, uid: (at = uid) } });
    for (let i = 0; i < kids.length; i++) await restoreTree(kids[i], at, i);
  });
}
async function moveBlock(uid, parentUid, order = "last") {
  invalidate();
  forgetPast(uid, parentUid);
  const where = parentOf(uid);
  await api().data.block.move({ location: { "parent-uid": parentUid, order }, block: { uid } });
  if (where) record("move", () => api().data.block.move({ location: { "parent-uid": where.parent, order: where.order }, block: { uid } }));
}
/* Puts a block at a place (from 0) among its new siblings, as one undoable step. Moving down under the same parent, the
 * place can be counted with or without the block itself, so it's checked after. */
async function putBlockAt(uid, parentUid, i) {
  const where = parentOf(uid);
  if (!where) return;
  const put = async (parent, to) => {
    const move = (order) => (invalidate(), api().data.block.move({ location: { "parent-uid": parent, order }, block: { uid } }));
    await move(to);
    invalidate();
    const at = childrenOf(parent).findIndex((c) => c.uid === uid);
    if (at !== to && at >= 0) await move(to + (to - at));
    invalidate();
  };
  await put(parentUid, i);
  record("reorder", () => put(where.parent, where.order));
}
function childrenOf(uid) {
  return cached(`kids:${uid}`, () =>
    q("[:find ?u ?s ?o :in $ ?pu :where [?p :block/uid ?pu] [?p :block/children ?c] [?c :block/uid ?u] [?c :block/string ?s] [?c :block/order ?o]]", uid)
      .map(([u, s, o]) => ({ uid: u, string: s, order: o }))
      .sort((a, b) => a.order - b.order)
  ).map((c) => ({ ...c }));
}

/* Reads three levels under a page in one go, for childrenOf to answer from. */
function readUnder(uid) {
  cached(`under:${uid}`, () => {
    const line = ":block/uid :block/string :block/order";
    const keep = (u, xs, depth) => {
      const kids = (xs || []).filter((x) => x[":block/string"] != null);
      readCache.set(`kids:${u}`, kids.map((x) => ({ uid: x[":block/uid"], string: x[":block/string"], order: x[":block/order"] || 0 })).sort((a, b) => a.order - b.order));
      if (depth < 3) for (const x of kids) keep(x[":block/uid"], x[":block/children"], depth + 1);
    };
    const r = api().data.pull(`[{:block/children [${line} {:block/children [${line} {:block/children [${line}]}]}]}]`, [":block/uid", uid]);
    keep(uid, r?.[":block/children"], 1);
    return true;
  });
}

let hierTitles = [];
// Every project tag in two patterns (#[[Title]] and #Title), rebuilt when the titles change, so plain() doesn't
// build two regexes per title on every call.
let hierRes = [];
let hierSig = "";
function setHierTitles(titles) {
  const sig = [...titles].sort().join("\n");
  if (sig === hierSig) return;
  hierSig = sig;
  forgetPast(); // whether a line on a day plan is a project depends on these
  hierTitles = titles;
  const list = [...new Set(titles.filter(Boolean))].sort((a, b) => b.length - a.length);
  const bare = list.filter((h) => /^[\w\-/]+$/.test(h));
  hierRes = [
    list.length && new RegExp(`\\s*#\\[\\[(?:${list.map(reEsc).join("|")})\\]\\]`, "g"),
    bare.length && new RegExp(`\\s*#(?:${bare.map(reEsc).join("|")})(?![\\w\\-/])`, "g"),
  ].filter(Boolean);
}
/* Without its due date. "due [[Steve]]" isn't one, so that stays. */
const stripDue = (s) => s.replace(DUE_STRIP_RE, (m) => (titleToDate(m.slice(m.indexOf("[[") + 2, -2)) ? "" : m));
/* Plain text for display: drop checkbox, inline due/someday and project tags; resolve one level of block refs. */
function plain(s, tags = null, depth = 0, note = false) {
  if (!s) return "";
  // A note reads as it's written, at any length: a ~20m or a due date in it is just text.
  if (note) return plainMarks(s.replace(TODO_RE, "").replace(DONE_RE, "").replace(/\(\(([^()\s]+)\)\)/g, (m, uid) => plain(getString(uid), null, 1) || m));
  let t = stripDue(s.replace(TODO_RE, "").replace(DONE_RE, "")).replace(SOMEDAY_RE, "");
  t = stripEstimate(t);
  for (const re of hierRes) t = t.replace(re, "");
  t = t.replace(/\[([^\]]*)\]\(\(\(([^()\s]+)\)\)\)/g, "$1");
  t = t.replace(/\(\(([^()\s]+)\)\)/g, (m, uid) => {
    // One level only: a block that refers to itself (or two that refer to each other) would never end.
    const r = depth ? null : getString(uid);
    return r == null ? m : plain(r, null, depth + 1);
  });
  for (const f of ADDONS.strip) {
    const r = f(t); // a lab can take its own tags out of the text (Collaboration: people)
    if (typeof r === "string" && r.trim()) t = r;
  }
  // Tags come out of the text when the caller shows them as chips (pass an array to collect them).
  if (tags) t = t.replace(/(^|\s)#(?:\[\[((?:[^\[\]]|\[[^\[\]]*\])+)\]\]|([\w\-/]+))(?![\w\-/])/g, (m, sp, a, b) => {
    const n = (a || b).trim();
    if (!showTag(n)) return m;
    if (!tags.some((x) => x.toLowerCase() === n.toLowerCase())) tags.push(n);
    return sp;
  }).replace(/\s{2,}/g, " ");
  t = plainMarks(t);
  return t.length > 160 ? t.slice(0, 157) + "…" : t;
}

/* Text without Roam's marks: [[links]], bold, italics, highlights and {{buttons}}. */
function plainMarks(s) {
  const t = s.replace(/#\[\[((?:[^\[\]]|\[[^\[\]]*\])+)\]\]/g, "#$1").replace(/\[\[((?:[^\[\]]|\[[^\[\]]*\])+)\]\]/g, "$1");
  return t.replace(/\*\*|__|\^\^|~~/g, "").replace(/\{\{[^}]*\}\}/g, "").trim();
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
  const inner = `${ic ? `<span class="rp-tagico">${esc(ic)}</span>` : ""}<span class="rp-tagname">${esc(n)}</span>`;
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

function minutesIn(s, re = ELAPSED_RE) {
  let total = 0;
  for (const m of String(s || "").matchAll(re)) total += Number(m[1] || 0) * 60 + Number(m[2]);
  return total;
}
/* Tracked time as written in the graph: `10:05` - `10:40` (**35'**). Lines typed by hand count too, without the backticks,
 * with am/pm, or with just the two times. */
const LOG_TIMES_RE = /^\s*`?(\d{1,2}):(\d{2})\s*([ap]m?)?`?(?:\s*[-–—]\s*`?(\d{1,2}):(\d{2})\s*([ap]m?)?`?)?/i;
/* The times a log line starts with, in minutes since midnight: {from, to (null: not there), text}, or null. */
function logTimes(s) {
  const m = String(s || "").match(LOG_TIMES_RE);
  if (!m) return null;
  const at = (h, mi, ap) => (h > 23 || mi > 59 ? null : ((ap ? (+h % 12) + (/^p/i.test(ap) ? 12 : 0) : +h) * 60 + +mi));
  const from = at(m[1], m[2], m[3]);
  const to = m[4] == null ? null : at(m[4], m[5], m[6]);
  return from == null || (m[4] != null && to == null) ? null : { from, to, text: m[0] };
}
/* Past midnight, the end is on the next day. */
const spanMin = (from, to) => (to - from + 1440) % 1440;
/* Minutes on a line under a day entry: the duration written on it, or else worked out from its two times. A line with
 * words after plain times ("2:00-3:00 is when he's free") is a note; one in backticks is always a log. */
function logMinutes(s) {
  const t = logTimes(s);
  const re = t && t.to != null ? ANY_ELAPSED_RE : ELAPSED_RE;
  if (String(s || "").search(re) >= 0) return minutesIn(s, re);
  if (!t || t.to == null) return 0;
  const rest = String(s).slice(t.text.length).replace(/\b\d+\s*(?:h|hrs?|m|mins?)?\b/gi, "");
  return t.text.trim().startsWith("`") || !/\p{L}/u.test(rest) ? spanMin(t.from, t.to) : 0;
}
const hhmm = (m) => hm(m).padStart(5, "0");
const logLine = (from, to) => `\`${hhmm(from)}\` - \`${hhmm(to)}\` (**${spanMin(from, to)}'**)`;
/* A log line with other times. Anything else written on it stays. */
function withTimes(s, from, to) {
  s = String(s);
  const t = logTimes(s);
  const rest = (t ? s.slice(t.text.length) : s).replace(ANY_ELAPSED_RE, "").trim();
  return `${logLine(from, to)}${rest ? ` ${rest}` : ""}`;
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
    if (!m[2] && !m[4]) continue;
    total = (total || 0) + Math.round(parseFloat(String(m[2] || "0").replace(",", ".")) * 60) + Number(m[3] || 0) + Number(m[4] || 0);
  }
  return total;
}
const estText = (m) => (m < 60 ? `${m}m` : `${Math.floor(m / 60)}h${m % 60 ? `${m % 60}m` : ""}`);

/* Time block labels: "9:00-11:00 [[Deep work]]" -> {start:540, end:660, name:"Deep work", text:"[[Deep work]]"}. The name is for
 * showing; text is what's written, links and tags included, so it's what goes back when the block is moved or edited. */
function parseBlock(label) {
  const s = String(label || "");
  const m = s.match(TIME_RE);
  if (!m) return { start: null, end: null, name: plain(label) || label, text: s };
  const text = s.replace(TIME_RE, "");
  return { start: +m[1] * 60 + +m[2], end: +m[3] * 60 + +m[4], name: plain(text), text };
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
  setSetting("blockColors", m);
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
  const m = String(v || "").match(/\[\[((?:[^\[\]]|\[[^\[\]]*\])+)\]\]/);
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

/* All day plans: { "2026-12-02": { date, planUid, sections:[{uid,label,order,start,end,name,entries}] } }
 * Read once until the graph changes (shared by every caller; nobody changes what it returns). With days, only those
 * days' plans, read fresh: enough for most changes, and for the floating timer, which looks every 30 seconds.
 * Plans from more than a week ago hardly ever change, so they're kept in memory instead of being read again after every
 * change. Writing to one, editing anything in Roam, opening the planner, ⟳, Undo and ten minutes all drop them. */
const PAST_DAYS = 7;
const PAST_MAX_AGE = 10 * 60000;
let pastPlans = new Map(); // plan uid -> its plan
let pastUids = new Map(); // each block in those plans -> its plan's uid
let pastAt = 0;
let pastTouched = []; // what the action that's running wrote to: dropped again when it's done, in case it was read meanwhile
/* Drop the kept plans that these blocks are in, or with none given, all of them. */
function forgetPast(...uids) {
  if (!uids.length) {
    pastPlans = new Map();
    pastUids = new Map();
    return;
  }
  if (txn) pastTouched.push(...uids);
  for (const u of uids) pastPlans.delete(pastUids.get(u));
}
function getDayPlans(days = null) {
  const tag = planTag() || ownTag();
  const labels = [...(tag ? dayPlanLabels(tag) : []), ...(planUntagged() ? DAY_PLANS : [])];
  if (!days) return cached(`dayPlans:${labels.join("|")}`, () => readDayPlans(labels, null));
  return readDayPlans(labels, days.map(dayUid));
}
/* The three levels under some day plans (time blocks, their entries, and what's under those), as [parent, uid, string, order].
 * A few plans are read one by one, which takes no time; a query goes through every block in the graph, so it's for many. */
const PULL_MAX = 40;
function planRowsUnder(ids) {
  const out = [[], [], []];
  if (ids.length <= PULL_MAX) {
    const line = ":block/uid :block/string :block/order";
    const under = (parent, xs, depth) => {
      for (const x of xs || []) {
        if (x[":block/string"] == null) continue;
        out[depth].push([parent, x[":block/uid"], x[":block/string"], x[":block/order"] || 0]);
        if (depth < 2) under(x[":block/uid"], x[":block/children"], depth + 1);
      }
    };
    for (const id of ids) under(id, api().data.pull(`[{:block/children [${line} {:block/children [${line} {:block/children [${line}]}]}]}]`, [":block/uid", id])?.[":block/children"], 0);
  } else {
    const steps = ["[?plan :block/children ?c]", "[?plan :block/children ?p] [?p :block/children ?c]", "[?plan :block/children ?sec] [?sec :block/children ?p] [?p :block/children ?c]"];
    steps.forEach((s, i) => {
      out[i] = q(`[:find ?pu ?cu ?cs ?co :in $ [?id ...] :where [?plan :block/uid ?id] ${s} [${i ? "?p" : "?plan"} :block/uid ?pu] [?c :block/uid ?cu] [?c :block/string ?cs] [?c :block/order ?co]]`, ids);
    });
  }
  return { secRows: out[0], entRows: out[1], sesRows: out[2] };
}
function readDayPlans(labels, pageUids) {
  const plans = {};
  const all = !pageUids;
  if (all) getTree(); // first: new project names drop the kept plans
  if (all && Date.now() - pastAt > PAST_MAX_AGE) {
    forgetPast();
    pastAt = Date.now();
  }
  const past = addDays(today(), -PAST_DAYS);
  const planRows = pageUids
    ? q(
        `[:find ?puid ?pt ?s :in $ [?s ...] [?pgu ...] :where [?pg :block/uid ?pgu] [?pg :node/title ?pt]
          [?plan :block/page ?pg] [?plan :block/string ?s] [?plan :block/uid ?puid]]`,
        labels,
        pageUids
      )
    : q(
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
    const kept = all && date < past && pastPlans.get(planUid);
    if (kept && sameDay(kept.date, date)) plans[ymd(date)] = kept;
    else plans[ymd(date)] = byUid[planUid] = { date, planUid, sections: [] };
  }
  const ids = Object.keys(byUid);
  if (!ids.length) return plans;
  const { secRows, entRows, sesRows } = planRowsUnder(ids);
  const secs = {};
  for (const [puid, suid, ss, so] of secRows) {
    const p = byUid[puid];
    if (!p) continue;
    const sec = { uid: suid, label: ss, order: so, entries: [], ...parseBlock(ss) };
    p.sections.push(sec);
    secs[suid] = { sec, plan: p };
  }
  const entries = {};
  let onList = null; // looked up only if there's a line that could be a project
  const isNode = (title) => !!(onList = onList || getTree()?.byTitle || {})[title.toLowerCase()]; // a link to any other page is your own note
  for (const [suid, ruid, rs, ro] of entRows) {
    const s = secs[suid];
    if (!s) continue;
    const m = rs.match(REF_RE);
    const p = !m && rs.match(PROJECT_LINE_RE);
    const project = p && isNode(p[1]) ? p[1] : null;
    const e = { uid: ruid, raw: rs, order: ro, taskUid: m ? m[1] : null, project, hours: project && p[2] ? parseEstimate(p[2]) : null, sessions: [], notes: [], date: s.plan.date, section: s.sec };
    s.sec.entries.push(e);
    entries[ruid] = e;
  }
  // Under an entry: its time log, and anything you've written there yourself.
  for (const [ruid, cuid, cs, co] of sesRows) {
    if (!entries[ruid]) continue;
    if (isTimerLog(cs) || logMinutes(cs)) entries[ruid].sessions.push({ uid: cuid, raw: cs, order: co });
    else if (cs.trim()) entries[ruid].notes.push({ uid: cuid, raw: cs, order: co });
  }
  for (const p of Object.values(byUid)) {
    p.sections.sort(bySectionTime);
    for (const s of p.sections) {
      s.entries.sort((a, b) => a.order - b.order);
      for (const e of s.entries) {
        e.sessions.sort((a, b) => a.order - b.order);
        e.minutes = minutesIn(e.raw) + e.sessions.reduce((n, x) => n + logMinutes(x.raw), 0);
        e.open = e.sessions.find((x) => OPEN_SESSION_RE.test(x.raw)) || null;
      }
    }
    if (!all || p.date >= past) continue;
    pastPlans.set(p.planUid, p);
    const keep = (uid) => pastUids.set(uid, p.planUid);
    keep(p.planUid);
    for (const s of p.sections) {
      keep(s.uid);
      for (const e of s.entries) [e, ...e.sessions, ...e.notes].forEach((x) => keep(x.uid));
    }
  }
  return plans;
}
/* Your own day plans, whoever's are in view. */
const myPlans = (days) => (ADDONS.asMe.length ? ADDONS.asMe[0](() => getDayPlans(days)) : getDayPlans(days)) || {};
/* The entries with a timer still running, the one started last first. Starting a timer stops any other, so there's only more
 * than one when two devices each started one. */
function openTimers(plans) {
  const at = (e) => logTimes(e.open.raw)?.from ?? 0;
  return Object.values(plans)
    .flatMap((p) => p.sections.flatMap((s) => s.entries))
    .filter((e) => e.open && (e.taskUid || e.project))
    .sort((a, b) => b.date - a.date || at(b) - at(a));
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
/* The last day of a month or week. */
const keyEnd = (key) => (key.startsWith("m:") ? new Date(yearOfKey(key), Number(key.slice(7, 9)), 0) : addDays(keyStart(key), 6));
function parseContainer(label, year) {
  const t = plain(label).trim();
  const mi = MONTHS.indexOf(t);
  if (mi >= 0) return `m:${year}-${pad(mi + 1)}`;
  const w = t.match(/·\s*([A-Z][a-z]{2})\s+(\d{1,2})/);
  // By its middle day, so plans made before you changed which day the week starts on are found under the closest week.
  if (w && MON3.includes(w[1])) return weekTitle(new Date(year, MON3.indexOf(w[1]), +w[2] + 3));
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
  readUnder(pageUid);
  const containers = [];
  for (const c of childrenOf(pageUid)) {
    const key = parseContainer(c.string, year);
    if (key) addContainer(containers, { ...c, key, uids: [c.uid] });
  }
  return { pageUid, containers };
}
/* Two blocks can stand for the same week, if you planned it both before and after changing the first day of the week. They're
 * read as one (uids: all of them); what's new goes in the one with today's label (uid). */
function addContainer(list, c) {
  const same = list.find((x) => x.key === c.key);
  if (!same) return void list.push(c);
  same.uids.push(...c.uids);
  if (c.string.trim() === containerLabel(c.key)) same.uid = c.uid;
}
function findContainer(key) {
  const start = keyStart(key);
  // A week around New Year may have been planned on the other year's page.
  const years = isMonthPool(key) ? [yearOfKey(key)] : [...new Set([0, 1, -1].map((n) => addDays(start, n).getFullYear()))];
  const found = [];
  for (const y of years) for (const c of yearIndex(y).containers) if (c.key === key) addContainer(found, c);
  return found[0] || null;
}
/* A month/week plan's entries: tasks as ((uid)), projects as [[Project]]. */
function getPool(key) {
  const c = findContainer(key);
  if (!c) return [];
  const tag = planTag() || ownTag();
  const under = c.uids.map((u) => childrenOf(u));
  const own = tag ? under.flat().filter((k) => k.string === poolLabel(key, tag)) : [];
  return [...own.flatMap((k) => childrenOf(k.uid)), ...(planUntagged() ? under.flat() : [])]
    .map(({ uid, string: raw, order }) => {
      const m = raw.match(REF_RE);
      if (m) return { uid, raw, order, taskUid: m[1] };
      const p = raw.match(PROJECT_LINE_RE);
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

/* The templates page. In a shared graph each person's templates (and goals for time blocks) sit under their own block;
 * anything not under someone's is shared, and shows for everyone:
 *   Default week
 *   Templates #[[Plans/Ana Ruiz]]
 *     Studio week
 *     Goals for time blocks */
const PERSON_TPL_RE = /^Templates\s+#\[\[Plans\/.+\]\]$/i;
function templatePage() {
  const pageUid = pageUidByTitle(templatesTitle());
  const all = pageUid ? childrenOf(pageUid).filter((c) => c.string.trim()) : [];
  const mine = ownTag() ? all.find((c) => c.string.trim().toLowerCase() === `templates ${ownTag()}`.toLowerCase()) : null;
  return { pageUid, mineUid: mine ? mine.uid : null, mine: mine ? childrenOf(mine.uid).filter((c) => c.string.trim()) : [], shared: all.filter((c) => !PERSON_TPL_RE.test(c.string.trim())) };
}
/* [{uid, name, shared, days:{sunday:[labels], ...}}]: yours, then shared ones whose names you haven't used. */
function getTemplates() {
  const { mine, shared } = templatePage();
  const read = (t, isShared) => {
    const days = {};
    for (const d of childrenOf(t.uid)) {
      const key = plain(d.string).toLowerCase().replace(/[^a-z]/g, "");
      days[key] = childrenOf(d.uid).map((b) => b.string).filter((s) => s.trim());
    }
    return { uid: t.uid, name: plain(t.string), shared: isShared && !!planTag(), days };
  };
  const tpl = (c) => c.string.trim() !== BLOCK_GOALS_LABEL;
  const own = mine.filter(tpl).map((t) => read(t, false));
  return [...own, ...shared.filter(tpl).map((t) => read(t, true)).filter((t) => !own.some((o) => o.name === t.name))];
}
/* Weekly goals for kinds of time blocks, by block name, on the templates page:
 *   Goals for time blocks
 *     Deep work: at least 15h a week
 *     Admin: at most 4h a week */
const BLOCK_GOALS_LABEL = "Goals for time blocks";
const BLOCK_GOAL_RE = /^(.+?):\s*at (least|most)\s+(\S+)\s+(?:a|per|\/)\s*week\s*$/i;
const isGoalsList = (c) => c.string.trim() === BLOCK_GOALS_LABEL;
// Your own list once you have one (it starts as a copy of the shared one, the first time you change a goal).
const blockGoalsList = () => templatePage().mine.find(isGoalsList) || templatePage().shared.find(isGoalsList);
function getBlockGoals() {
  const out = {};
  const holder = blockGoalsList();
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
  if (!planUntagged()) return ["Anytime"]; // someone else's unplanned day: not your default blocks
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
const SNAP_MAX_AGE = 5 * 60000;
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
let snapFor = "";
const snapKey = () => [planTag(), ...ADDONS.snapKey.map((f) => f())].join("|");
function snapshot() {
  // Whose plans and tasks it holds can change with the view (an add-on shows someone else's).
  if (snapCache && snapFor === snapKey() && Date.now() - snapAt < SNAP_MAX_AGE) return snapCache;
  snapFor = snapKey();
  snapAt = Date.now(); // before building, so anything cached during the build belongs to this snapshot
  snapCache = buildSnapshot();
  return snapCache;
}
/* Day plans as plain lists: no time blocks and no tracked time, for someone who shares only their tasks. Just for
 * showing: writes read the real plan. A task dropped on the list goes to their Anytime section. */
function withoutBlocks(plans) {
  const plain1 = (p) => ({ ...p, sections: [{ uid: "", label: "Anytime", name: "Planned", start: null, end: null, order: 0, entries: p.sections.flatMap((s) => s.entries).map((e) => ({ ...e, minutes: 0, open: null })) }] });
  return Object.fromEntries(Object.entries(plans).map(([k, p]) => [k, plain1(p)]));
}
function buildSnapshot() {
  const tasks = getTasks();
  const taskMap = Object.fromEntries(tasks.map((t) => [t.uid, t]));
  const plans = ADDONS.hideBlocks.some((f) => f()) ? withoutBlocks(getDayPlans()) : getDayPlans();
  const planned = {};
  const minutes = {};
  for (const p of Object.values(plans))
    for (const s of p.sections)
      for (const e of s.entries) {
        if (!e.taskUid) continue;
        (planned[e.taskUid] = planned[e.taskUid] || []).push(p.date);
        minutes[e.taskUid] = (minutes[e.taskUid] || 0) + e.minutes;
      }
  // Time logged with Time Tracker is yours, so it isn't part of someone else's plan.
  const tied = planUntagged() ? tiedLogs() : {};
  for (const [t, xs] of Object.entries(tied)) for (const x of xs) minutes[t] = (minutes[t] || 0) + x.mins;
  // The timer that's running is yours, whoever's plan is in view.
  const running = openTimers(myPlans())[0] || null;
  const snap = { tasks, taskMap, plans, planned, minutes, tied, running, pools: {}, kids: taskKids() };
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
 * and is used to tag new entries automatically. Under a category, an entry is a line that's just a link or tag, or has a
 * checkbox or a type tag; any other text there is your note, left as written and out of the outline. */
const TYPE_TAG_RE = /\s*#(?:\[\[)?(category|project|milestone)(?:\]\])?(?![\w\-/])/i;
const typeByDepth = (d) => (d === 0 ? "category" : d === 1 ? "project" : "milestone");
const entryCore = (s) => stripDue(s.replace(TODO_RE, "").replace(DONE_RE, "").replace(new RegExp(TYPE_TAG_RE.source, "gi"), ""));
const LINK_RE = /#?\[\[(?:[^\[\]]|\[[^\[\]]*\])+\]\]|(?:^|\s)#[\w\-/]+/g;
const isJustLink = (s) => {
  const core = stripEstimate(entryCore(s));
  const rest = core.replace(LINK_RE, "");
  return rest !== core && !/[\p{L}\p{N}]/u.test(rest);
};
const nodeTitleOf = (s) => {
  let c = entryCore(s);
  for (const t of NODE_QUIET_TAGS) c = c.replace(new RegExp(`\\s*#(?:\\[\\[)?${reEsc(t)}(?:\\]\\])?(?![\\w\\-/])`, "gi"), "");
  const m = c.match(/#?\[\[((?:[^\[\]]|\[[^\[\]]*\])+)\]\]/) || c.match(/(?:^|\s)#([\w\-/]+)/);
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
  // Notes aren't entries. An entry written under a note belongs to whatever the note is under.
  const notes = {};
  const noteNodes = [];
  for (const n of Object.values(nodes))
    if (n.parentUid !== pageUid && !n.tag && !n.checkable && !isJustLink(n.raw)) {
      notes[n.uid] = n.parentUid;
      noteNodes.push(n);
      delete nodes[n.uid];
    }
  const roots = [];
  for (const n of Object.values(nodes)) {
    while (notes[n.parentUid]) n.parentUid = notes[n.parentUid];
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
  setHierTitles(Object.values(nodes).map((n) => n.title));
  const quiet = [...NODE_QUIET_TAGS].map((t) => new RegExp(`\\s*#(?:\\[\\[)?${reEsc(t)}(?:\\]\\])?(?![\\w\\-/])`, "gi"));
  for (const n of Object.values(nodes)) {
    // An estimate on the line (~24h) is the node's; tags add-ons keep there (#roadmap) aren't part of its name.
    n.estimate = parseEstimate(n.raw);
    n.tags = [...n.raw.matchAll(/(?:^|\s)#(?:\[\[((?:[^\[\]]|\[[^\[\]]*\])+)\]\]|([\w\-/]+))/g)].map((m) => (m[1] || m[2]).toLowerCase());
    let core = stripEstimate(entryCore(n.raw));
    for (const re of quiet) core = core.replace(re, "");
    n.label = core.replace(/#?\[\[((?:[^\[\]]|\[[^\[\]]*\])+)\]\]/g, "$1").replace(/\*\*|__/g, "").trim();
    n.type = n.tag || typeByDepth(n.depth);
  }
  const byTitle = {};
  for (const n of Object.values(nodes)) (byTitle[n.title.toLowerCase()] = byTitle[n.title.toLowerCase()] || []).push(n);
  // Notes right under an entry, and what each would be if it's meant as one (see askAboutNotes).
  const looseNotes = noteNodes
    .filter((n) => nodes[n.parentUid] && /[\p{L}\p{N}]/u.test(n.raw))
    .map((n) => ({ uid: n.uid, raw: n.raw, order: n.order, under: nodes[n.parentUid], type: nodes[n.parentUid].type === "category" ? "project" : "milestone" }))
    .sort((a, b) => (a.under.uid === b.under.uid ? a.order - b.order : 0));
  return { pageUid, roots, nodes, byTitle, looseNotes };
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
  "New entries that are a link (`[[Website]]`) or have a checkbox are tagged automatically by their level. Any other text is left as your own note. The tag is what counts, so change it to override (e.g. make a top-level entry `#project`).",
  "Projects and milestones have a checkbox. Check one off to mark it done and hide it from the planner. Add `due [[January 15th, 2027]]` for a due date.",
  "A task belongs to a project when it tags or links the project's page (`#[[Writing]]`), or is written on or under that page.",
];
/* Put the explanation block at the top of the projects page if it isn't there. */
async function ensureProjectsHeader() {
  const pageUid = pageUidByTitle(projectsTitle());
  if (!pageUid) return false;
  if (childrenOf(pageUid).some((c) => c.string.trim().startsWith(">"))) return false;
  const h = await createBlock(pageUid, HEADER_TITLE, 0, undefined, { open: false });
  for (let i = 0; i < HEADER_LINES.length; i++) await createBlock(h, HEADER_LINES[i], i);
  return true;
}

/* Tag untagged projects and milestones (levels 2 and 3+) and give them a checkbox. Categories and notes stay as written.
 * Runs when the planner opens, in turn with your own changes. It isn't something you did, so it isn't an Undo step.
 * Resolves to whether it changed anything. */
function ensureTypeTags() {
  const p = actQueue.then(async () => {
    invalidate();
    let changed = await ensureProjectsHeader();
    for (const n of Object.values(getTree()?.nodes || {})) {
      if (n.tag || n.depth === 0 || getString(n.uid) !== n.raw) continue; // edited meanwhile: next time
      await updateBlock(n.uid, `${n.checkable ? "" : "{{[[TODO]]}} "}${n.raw} #${typeByDepth(n.depth)}`);
      changed = true;
    }
    return changed;
  });
  actQueue = p.catch(() => {});
  return p;
}

/* Plain text added under a category or project might be a note, or a new project typed without a link. On opening, ask
 * once about each new line. Ones kept as notes are remembered; closing the dialog asks again after Roam reloads. */
const notesPutOff = new Set();
async function askAboutNotes() {
  const loose = getTree()?.looseNotes || [];
  const kept = setting("projectNotes", []) || [];
  const fresh = loose.filter((n) => !kept.includes(n.uid) && !notesPutOff.has(n.uid));
  if (!fresh.length || !document.getElementById(PANEL_ID) || document.querySelector(".rp-modal-bg")) return;
  const one = fresh.length === 1 ? fresh[0] : null;
  const text = (n) => esc(plain(n.raw) || n.raw);
  const types = [...new Set(fresh.map((n) => n.type))].sort().reverse(); // project, then milestone
  const picked = await modal(
    one
      ? `<div class="rp-narrow"><div class="rp-modal-title">Is “${text(one)}” a ${one.type}?</div>
     <div>It's a new line under ${esc(one.under.label)} on the Projects page.</div>
     <div class="rp-row"><span style="flex:1"></span><button data-v="none">Keep as a note</button><button class="rp-primary" data-v="all">Make it a ${one.type}</button></div></div>`
      : `<div class="rp-narrow"><div class="rp-modal-title">Are any of these ${types.map((x) => `${x}s`).join(" or ")}?</div>
     <div>They're new lines on the Projects page. Tick the ones that are; the rest stay as notes.</div>
     <div class="rp-cands rp-tagcands">${fresh.map((n) => `<label class="rp-cand"><input type="checkbox" value="${esc(n.uid)}"><span class="rp-noteline">${text(n)}<small>${n.type} under ${esc(n.under.label)}</small></span></label>`).join("")}</div>
     <div class="rp-row"><span style="flex:1"></span><button data-v="none">Keep all as notes</button><button class="rp-primary" data-v="checked">Convert checked</button></div></div>`,
    (bg, done) => {
      bg.querySelectorAll("button[data-v]").forEach((b) =>
        b.addEventListener("click", () => done(b.dataset.v === "none" ? [] : b.dataset.v === "all" ? [one.uid] : [...bg.querySelectorAll("input:checked")].map((x) => x.value)))
      );
      setTimeout(() => bg.querySelector('[data-v="none"]')?.focus(), 0); // Enter changes nothing; Esc works
    }
  );
  if (!picked) return fresh.forEach((n) => notesPutOff.add(n.uid));
  // Remember the notes, and forget ones that are gone.
  const still = new Set(loose.map((n) => n.uid));
  setSetting("projectNotes", [...kept.filter((u) => still.has(u)), ...fresh.map((n) => n.uid).filter((u) => !picked.includes(u))]);
  const make = fresh.filter((n) => picked.includes(n.uid));
  if (make.length) await act(async () => { for (const n of make) await updateBlock(n.uid, `{{[[TODO]]}} ${(getString(n.uid) ?? n.raw).trim()} #${n.type}`); }, one ? `make it a ${one.type}` : "make projects and milestones");
}

function getTaskContexts() {
  return cached("contexts", readTaskContexts);
}
function readTaskContexts() {
  const direct = {};
  const around = {};
  const names = {}; // lowercase title → title as written, for display (Triage's "Pages mentioned")
  const put = (map, u, t) => {
    const l = String(t).toLowerCase();
    names[l] = names[l] || String(t);
    (map[u] = map[u] || new Set()).add(l);
  };
  q(`[:find ?uid ?t :where [?todo :node/title "TODO"] [?b :block/refs ?todo] [?b :block/uid ?uid]
      [?b :block/refs ?r] [?r :node/title ?t]]`).forEach(([u, t]) => put(direct, u, t));
  q(`[:find ?uid ?t :where [?todo :node/title "TODO"] [?b :block/refs ?todo] [?b :block/uid ?uid]
      [?b :block/parents ?a] [?a :block/refs ?r] [?r :node/title ?t]]`).forEach(([u, t]) => put(around, u, t));
  return { direct, around, names };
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
/* What's planned for today, this week, this month or later: task uids, and "p:" + title for projects. */
function plannedAhead(snap) {
  if (snap.ahead) return snap.ahead;
  const t = today();
  const s = new Set(Object.keys(snap.planned).filter((u) => dayScheduled(snap, u)));
  for (const key of planKeys(planYears())) if (keyEnd(key) >= t) for (const e of pool(snap, key)) s.add(itemKey(e));
  return (snap.ahead = s);
}
/* An old task with no due date and no plan ahead: one for Triage. Once the day, week or month it was planned for is over and
 * it still isn't done, it's back. */
const isStale = (task, snap) => !!task.created && task.created < Date.now() - staleDays() * DAY_MS && !task.due && !plannedAhead(snap).has(task.uid);
function organize(snap) {
  if (snap.org) return snap.org;
  const tree = getTree();
  const org = { tree, inbox: [], someday: [], triage: [], nodeOf: {} };
  const ctx = tree ? getTaskContexts() : { direct: {}, around: {} };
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
    } else if (isStale(task, snap)) org.triage.push(task);
    else org.inbox.push(task);
  }
  const byDueNew = (a, b) => (a.due && b.due ? a.due - b.due : a.due ? -1 : b.due ? 1 : b.created - a.created);
  // A list you've put in your own order comes first, in that order; anything not in it yet follows in the usual one.
  const sortList = (list, key) => {
    const rank = new Map(orderOf(key).map((u, i) => [u, i]));
    list.sort((a, b) => (rank.get(a.uid) ?? Infinity) - (rank.get(b.uid) ?? Infinity) || byDueNew(a, b));
  };
  const count = (n) => {
    sortList(n.tasks, orderKey(n));
    n.count = n.tasks.length + n.children.reduce((k, c) => k + count(c), 0);
    return n.count;
  };
  if (tree) tree.roots.forEach(count);
  for (const k of ["inbox", "someday"]) sortList(org[k], `s:${k}`);
  org.triage.sort(byDueNew);
  snap.org = org;
  return org;
}
/* ------------------------------------------------------------ your own order
 * A Master list column you've dragged into order is written on the Block & Conquer/Task order page, as a link to its
 * project (or Inbox, or Someday) with the tasks under it. The tasks themselves stay where they were written:
 *   [[Website redesign]]
 *     ((task))
 *     ((task)) */
const orderKey = (n) => `n:${n.title.toLowerCase()}`;
const ORDER_LISTS = { "s:inbox": "Inbox", "s:someday": "Someday" };
/* { "n:website redesign": { uid, entries: [{uid, taskUid}] } } */
function taskOrders() {
  return cached("taskOrders", () => {
    const out = {};
    const page = pageUidByTitle(orderTitle());
    for (const c of page ? childrenOf(page) : []) {
      const m = c.string.match(/^\s*#?\[\[((?:[^\[\]]|\[[^\[\]]*\])+)\]\]\s*$/);
      const key = m ? `n:${m[1].toLowerCase()}` : Object.keys(ORDER_LISTS).find((k) => ORDER_LISTS[k].toLowerCase() === c.string.trim().toLowerCase());
      if (!key || out[key]) continue;
      out[key] = { uid: c.uid, entries: childrenOf(c.uid).map((x) => ({ uid: x.uid, taskUid: (x.string.match(REF_RE) || [])[1] })).filter((x) => x.taskUid) };
    }
    return out;
  });
}
/* A list's tasks in your order. One you've just dragged counts as you left it, even while that's still being written. */
const ordersSaving = new Map();
const orderOf = (key) => ordersSaving.get(key) || (taskOrders()[key]?.entries || []).map((e) => e.taskUid);
/* The order key and tasks of a Master list column ("n:<uid>", "s:inbox", "s:someday"), or null if it can't be ordered. */
function orderable(org, colKey) {
  if (ORDER_LISTS[colKey]) return { key: colKey, label: ORDER_LISTS[colKey], tasks: org[colKey.slice(2)] };
  const n = colKey && colKey.startsWith("n:") && org.tree?.nodes[colKey.slice(2)];
  return n ? { key: orderKey(n), label: `[[${n.title}]]`, tasks: n.tasks } : null;
}
/* The tasks with one of them moved before or after another, or null if that changes nothing. */
function orderAfterMove(uids, uid, nextTo, after) {
  const seq = uids.filter((u) => u !== uid);
  const i = seq.indexOf(nextTo);
  if (i < 0) return null;
  seq.splice(i + (after ? 1 : 0), 0, uid);
  return seq.every((u, k) => u === uids[k]) ? null : seq;
}
/* The whole list is written down, except a very long one (a big Inbox): that only as far as you've ordered it. */
const ORDER_MAX = 80;
const orderToWrite = (seq, uid, listed) => (seq.length <= ORDER_MAX ? seq : seq.slice(0, Math.max(seq.indexOf(uid), ...listed.map((u) => seq.indexOf(u))) + 1));
/* Put a task before or after another in its column. It's worked out from what's on screen, and changed there at once, so
 * the next drag doesn't wait for this one to be written. Tasks hidden by a filter (Collaboration: Mine) keep their
 * places. Returns what writes it down, or null if nothing changes. */
function reorderTask(colKey, uid, nextTo, after) {
  const snap = ui.snap;
  const list = orderable(organize(snap.full || snap), colKey);
  const all = list && orderAfterMove(list.tasks.map((t) => t.uid), uid, nextTo, after);
  if (!all) return null;
  const rank = new Map(all.map((u, i) => [u, i]));
  for (const s of new Set([snap, snap.full || snap])) orderable(organize(s), colKey)?.tasks.sort((a, b) => rank.get(a.uid) - rank.get(b.uid));
  ordersSaving.set(list.key, all);
  return () => writeOrder(list, all, uid).finally(() => ordersSaving.get(list.key) === all && ordersSaving.delete(list.key));
}
async function writeOrder(list, all, uid) {
  const had = taskOrders()[list.key];
  const seq = orderToWrite(all, uid, (had?.entries || []).map((e) => e.taskUid));
  // The list you arranged last is first on the page.
  const page = await ensurePage(orderTitle());
  const home = had ? had.uid : await createBlock(page, list.label, 0);
  if (had && parentOf(home)?.order) await moveBlock(home, page, 0);
  // What moved and what's been finished comes off; then the gaps are filled in.
  const line = new Map(); // task -> its line on the page
  const moved = [];
  for (const e of had?.entries || []) {
    if (e.taskUid === uid) moved.push(e.uid);
    else if (seq.includes(e.taskUid) && !line.has(e.taskUid)) line.set(e.taskUid, e.uid);
    else if ((line.has(e.taskUid) || !TODO_RE.test(getString(e.taskUid) || "")) && !hasAdditions(e.uid)) await deleteBlock(e.uid); // one with your notes under it stays
  }
  for (let i = 0; i < seq.length; i++) {
    if (line.has(seq[i])) continue;
    // Right after the task before it, wherever that is: the page can have your own notes in it too.
    const at = i ? childrenOf(home).findIndex((c) => c.uid === line.get(seq[i - 1])) + 1 : 0;
    line.set(seq[i], await createBlock(home, `((${seq[i]}))`, at));
  }
  for (const u of moved) {
    await moveNotes(u, line.get(uid));
    await deleteBlock(u);
  }
}
/* A task added to a list with its own order goes at the end of it. */
async function appendToOrder(key, uid) {
  const had = taskOrders()[key];
  if (had && had.entries.length) await createBlock(had.uid, `((${uid}))`);
}
/* Once a day, when the planner opens: tasks finished more than 90 days ago (by when they were last edited) and tasks that
 * no longer exist come off the Task order page, and so do lists with nothing left. Only those lines go, never a task, and
 * nothing you wrote there yourself. It isn't something you did, so it isn't an Undo step. */
const ORDER_KEEP_DAYS = 90;
function tidyOrders() {
  const t = ymd(today());
  if (setting("ordersTidied", "") === t) return;
  const p = actQueue.then(async () => {
    invalidate();
    const lists = Object.values(taskOrders());
    const uids = [...new Set(lists.flatMap((l) => l.entries.map((e) => e.taskUid)))];
    const edited = new Map(uids.length ? q(`[:find ?u ?e :in $ [?u ...] :where [?b :block/uid ?u] [?b :edit/time ?e]]`, uids) : []);
    const cut = Date.now() - ORDER_KEEP_DAYS * DAY_MS;
    const old = (uid) => {
      const s = getString(uid);
      return s == null || (!TODO_RE.test(s) && edited.get(uid) < cut);
    };
    for (const l of lists) {
      for (const e of l.entries) if (old(e.taskUid) && !hasAdditions(e.uid)) await deleteBlock(e.uid);
      if (!childrenOf(l.uid).some((c) => c.string.trim() || hasAdditions(c.uid))) await deleteBlock(l.uid);
    }
    setSetting("ordersTidied", t);
  });
  actQueue = p.catch((e) => console.error("[block-and-conquer] Task order", e));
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
  if (which === "due") n = stripDue(n);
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
  let n = stripEstimate(s).replace(/ {2,}/g, " ").replace(/\s+$/, "");
  if (mins) n = `${n} ~${estText(mins)}`;
  if (n !== s) await updateBlock(uid, n);
}
/* How long tasks with a tag really take: at least 5 finished tasks with an estimate, last worked on in the past 3 months,
 * leaving out any far from the rest, and at least 3 in 4 of them off in the same direction. {tag, x, n} or null. */
function tagPace(tags, snap) {
  if (!tags.length || !planUntagged()) return null; // your pace, not a teammate's
  if (!snap.tagPace) {
    const org = organize(snap);
    const lw = lastWorked(snap);
    const since = addDays(today(), -90);
    const by = {};
    for (const [u, m] of Object.entries(snap.minutes)) {
      if (!m || !lw[u] || lw[u] < since) continue;
      const f = taskFacts(u, snap, org);
      if (f.done && f.estimate) for (const t of new Set(f.own.map((x) => x.toLowerCase()))) (by[t] = by[t] || []).push(m / f.estimate);
    }
    snap.tagPace = {};
    for (const [t, all] of Object.entries(by)) {
      const mid = [...all].sort((a, b) => a - b)[all.length >> 1];
      const xs = all.filter((x) => x <= mid * 2.5 && x >= mid / 2.5);
      if (xs.length < 5) continue;
      const x = xs.reduce((n, y) => n + y, 0) / xs.length;
      if (x > 0.8 && x < 1.2) continue;
      if (xs.filter((y) => (x > 1 ? y > 1 : y < 1)).length / xs.length < 0.75) continue;
      snap.tagPace[t] = { x, n: xs.length };
    }
  }
  for (const t of tags) if (snap.tagPace[t.toLowerCase()]) return { tag: t, ...snap.tagPace[t.toLowerCase()] };
  return null;
}
const paceLine = (p) => (p ? `${tagChip(p.tag, true)}&nbsp; usually ${p.x.toFixed(1)}× the estimate <small>· ${p.n} tasks, past 3 months</small>` : "");
const paceMins = (p, m) => estText(Math.max(5, Math.round((m * p.x) / 5) * 5));
/* One click picks an estimate and closes. Resolves to minutes, 0 (clear) or undefined. */
function pickEstimate(current, tags = [], title = "Estimate") {
  const pace = tagPace(tags, snapshot());
  const opts = [15, 30, 45, 60, 90, 120, 180, 240];
  return modal(
    `<div class="rp-modal-title">${title}</div>
     ${pace ? `<div class="rp-pace">${paceLine(pace)}</div>` : ""}
     <div class="rp-row rp-estpick">${opts.map((m) => `<button data-m="${m}" class="${current === m ? "rp-on" : ""}">${estText(m)}</button>`).join("")}</div>
     <div class="rp-row"><input class="rp-date" placeholder="e.g. 1h15m" style="width:120px"><button data-m="input">Set</button><span style="flex:1"></span>${current ? `<button data-m="0">Clear</button>` : ""}</div>
     <div class="rp-hint">Saved on ${title === "Estimate" ? "the task" : "its"} line as ~45m. You can also just type it there.</div>`,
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

/* Stop your timers on a task, on whichever day they were started. */
async function stopTimersOn(uid) {
  const open = q(
    `[:find ?ses ?sess :in $ ?u :where [?b :block/uid ?u] [?e :block/refs ?b] [?e :block/children ?c] [?c :block/string ?sess] [?c :block/uid ?ses]]`,
    uid
  ).filter(([, s]) => OPEN_SESSION_RE.test(s));
  const mine = new Set(onlyMine(open.map(([u]) => u)));
  for (const [u, raw] of open) if (mine.has(u)) await stopSession({ uid: u, raw });
}
/* The same for several tasks at once, and for time on the projects with these titles. */
async function stopTimersAmong(tasks, titles) {
  const names = new Set(titles.map((x) => String(x).toLowerCase()));
  for (const e of openTimers(myPlans())) if (tasks.has(e.taskUid) || (e.project && names.has(e.project.toLowerCase()))) await stopSession(e.open);
}
/* Checking off the task you're timing stops its timer too. */
async function setDone(uid, done) {
  const s = getString(uid);
  if (s == null) return;
  if (done) await stopTimersOn(uid);
  const n = done ? s.replace(TODO_RE, "{{[[DONE]]}} ") : s.replace(DONE_RE, "{{[[TODO]]}} ");
  if (n !== s) await updateBlock(uid, n);
}

/* --------------------------------------------------------------- planning */

async function ensureDayPlan(date, opts = {}) {
  const key = ymd(date);
  const had = getDayPlans([date])[key];
  if (had) return had;
  const pageUid = await ensurePage(dayTitle(date), dayUid(date));
  const planUid = gen();
  await createBlock(pageUid, dayPlanLabel(), 0, planUid, { heading: 2 });
  if (!opts.empty) {
    const labels = sectionsFor(date);
    for (let i = 0; i < labels.length; i++) await createSection(planUid, labels[i], i);
  }
  return getDayPlans([date])[key];
}
/* Time blocks are H3 headings under the Day plan heading. */
const createSection = (planUid, label, order = "last", uid) => createBlock(planUid, label, order, uid, { heading: 3 });
/* New tasks typed into the planner go under one "Tasks added today" block at the end of the daily note, not loose on the page. */
async function addedTasksParent(date) {
  const pageUid = await ensurePage(dayTitle(date), dayUid(date));
  const found = childrenOf(pageUid).find((c) => ADDED_LABELS.includes(c.string));
  return found ? found.uid : createBlock(pageUid, ADDED_LABELS[0], "last", undefined, { heading: 3 });
}
/* A day's Anytime section: what's planned for the day, but not for a time block. Everything goes here unless you put it in
 * a block yourself. It's made when it's first needed, above the timed blocks. */
const anytimeOf = (sections) => sections.find((s) => /^anytime$/i.test(s.label.trim()))?.label || "Anytime";
/* The section with this label (none: Anytime), made if it isn't there. */
async function ensureSection(date, label, plan) {
  plan = plan || (await ensureDayPlan(date));
  const any = !label;
  label = label || anytimeOf(plan.sections);
  const sec = plan.sections.find((s) => s.label === label);
  if (sec) return sec.uid;
  const uid = gen();
  await createSection(plan.planUid, label, any ? 0 : "last", uid);
  return uid;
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
/* What's written under a plan entry goes along when another entry takes its place. */
async function moveNotes(fromUid, toUid) {
  for (const c of childrenOf(fromUid)) await moveBlock(c.uid, toUid);
}
/* Take a task off a plan. Notes written under the plan's line go under the task itself, so they aren't lost with it. */
async function unplanEntry(entryUid, taskUid) {
  if (getString(taskUid) != null)
    for (const c of childrenOf(entryUid)) if (c.string.trim() && !isTimerLog(c.string) && !logMinutes(c.string)) await moveBlock(c.uid, taskUid);
  await deleteBlock(entryUid);
}
/* Notes typed with a task (see splitNotes), as blocks under it. */
async function addNotes(uid, notes, uids = []) {
  for (const [i, s] of (notes || []).entries()) await createBlock(uid, s, "last", uids[i]);
}
/* A category, project or milestone on a day: [[Project]] ~1h, for time on it rather than on one of its tasks. It can be on
 * a day more than once, in different blocks. Hours set aside for a week or month don't come along. */
async function placeProject({ project, hours }, { date, label }, from) {
  const secUid = await ensureSection(date, label);
  const sec = getDayPlans([date])[ymd(date)].sections.find((s) => s.uid === secUid);
  const own = from && from.entryUid && from.kind === "day";
  // As with a task: one with tracked time stays on its day as a record.
  if (own && (!from.hasSessions || entryDay(from.entryUid) === ymd(date))) {
    if (!sec.entries.some((e) => e.uid === from.entryUid)) await moveBlock(from.entryUid, secUid);
    return;
  }
  if (sec.entries.some((e) => sameProject(e, project))) return;
  return createBlock(secUid, projectLine(project, own ? hours : null));
}
const sameProject = (e, title) => !!e.project && e.project.toLowerCase() === String(title).toLowerCase();
const projectLine = (title, hours) => `[[${title}]]${hours ? ` ~${estText(hours)}` : ""}`;
const projectLines = (title, date) => (getDayPlans([date])[ymd(date)]?.sections || []).flatMap((s) => s.entries.filter((e) => sameProject(e, title)));
/* The line "set aside time" is about: one you haven't started, or the last one. */
const setAsideLine = (title) => {
  const all = projectLines(title, today());
  return all.find((e) => !e.sessions.length) || all[all.length - 1] || null;
};
async function setAside(title, mins) {
  const e = setAsideLine(title);
  if (e) return updateBlock(e.uid, projectLine(e.project, mins));
  return createBlock(await ensureSection(today(), null), projectLine(title, mins));
}
/* Start a timer on a project itself, today. It goes in the time block you're in, or Anytime between blocks. Time already
 * tracked in another block stays there, on its own line. */
async function startProject(title) {
  timerSwap = null;
  const plan = await ensureDayPlan(today());
  const now = blockAt(plan, new Date());
  const all = projectLines(title, today());
  const here = (now || plan.sections.find((s) => s.label === anytimeOf(plan.sections)))?.entries || [];
  const e = here.find((x) => sameProject(x, title)) || all.find((x) => !x.sessions.length);
  if (e?.open) return true;
  return startTimer(e ? e.uid : await createBlock(await ensureSection(today(), now ? now.label : null), projectLine(title)));
}
/* Stopping one offers to say what you did. The note goes on the end of its time log. */
async function stopRunning() {
  const run = snapshot().running;
  if (!run) return;
  const mins = openMinutes(run.open);
  await act(() => stopSession(run.open), "stop timer");
  if (!run.project || !mins) return;
  offer(`${fmtMin(mins)} on ${runLabel(run)}.`, "Add a note", async () => {
    const note = await promptBox("What did you work on?", "");
    if (note) act(() => updateBlock(run.open.uid, `${getString(run.open.uid)} ${note}`), "note");
  });
}
const runLabel = (run) => (run.project ? getTree()?.byTitle[run.project.toLowerCase()]?.[0]?.label || run.project : plain(getString(run.taskUid) || ""));
async function placeInner(item, target, from) {
  if (target.kind === "section") {
    if (!item.taskUid) return placeProject(item, target, from);
    const secUid = await ensureSection(target.date, target.label);
    const sec = getDayPlans([target.date])[ymd(target.date)].sections.find((s) => s.uid === secUid);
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
    const dup = entries.find((x) => (item.taskUid ? x.taskUid === item.taskUid : x.project === item.project));
    // Planning down a level (month -> week -> day) keeps the item where it was.
    // Dragging sideways (one week to another, one month to another) moves it, with any notes under it.
    const sideways = from && from.entryUid && from.kind === "pool" && from.poolTitle !== target.title && isMonthPool(from.poolTitle) === isMonthPool(target.title);
    if (sideways && !dup) return moveBlock(from.entryUid, pageUid);
    const line = item.taskUid ? `((${item.taskUid}))` : `[[${item.project}]]${item.hours ? ` ~${estText(item.hours)}` : ""}`;
    const to = dup ? dup.uid : await createBlock(pageUid, line);
    if (dup && item.hours) {
      // Set-aside hours add up when dropped on the same plan again.
      await updateBlock(dup.uid, `[[${item.project}]] ~${estText((dup.hours || 0) + item.hours)}`);
    }
    if (sideways) {
      await moveNotes(from.entryUid, dup.uid);
      return deleteBlock(from.entryUid);
    }
    if (from && from.entryUid && from.kind === "day" && !from.hasSessions) {
      await moveNotes(from.entryUid, to);
      return deleteBlock(from.entryUid);
    }
  }
}
/* Plan a task that was just written. It can't be on any plan yet, so the others aren't read to check, which is slow in a
 * big graph. label: the day's time block (none: Anytime). */
async function planNew(uid, { title, date, label }) {
  if (title) return createBlock(await ensurePool(title), `((${uid}))`);
  const plan = getDayPlans([date])[ymd(date)] || (await ensureDayPlan(date));
  await createBlock(await ensureSection(date, label, plan), `((${uid}))`);
  await syncStart(uid);
}
/* Plan a task for a day, in its Anytime section. If it's in one of that day's blocks already, it stays there. */
async function planForDay(taskUid, date) {
  const plan = await ensureDayPlan(date);
  if (plan.sections.some((s) => has(s.entries, "taskUid", taskUid))) return;
  await place({ taskUid }, { kind: "section", date, label: null });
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
/* Lines that aren't notes or subtasks: attributes (BT_attr…::) and timer logs. */
const isAttrLine = (s) => /^[^\s:`]+::/.test(s);
const isTimerLog = (s) => /^`\d{1,2}:\d{2}`/.test(s);
function taskKids() {
  const out = {};
  const rows = q(`[:find ?tuid ?cuid ?cs :where [?todo :node/title "TODO"] [?b :block/refs ?todo] [?b :block/uid ?tuid]
      [?b :block/children ?c] [?c :block/uid ?cuid] [?c :block/string ?cs]]`);
  for (const [t, , s] of rows) countKid(out, t, s);
  return out;
}
/* Counts one line under a task among its notes and subtasks. */
function countKid(out, uid, s) {
  if (isAttrLine(s) || isTimerLog(s) || (readTTLog(s) && onlyTime(s))) return;
  const k = (out[uid] = out[uid] || { notes: 0, subs: 0, done: 0 });
  if (TODO_RE.test(s)) k.subs++;
  else if (DONE_RE.test(s)) {
    k.subs++;
    k.done++;
  } else k.notes++;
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
  const plan = getDayPlans([date])[ymd(date)];
  if (!plan) return;
  const want = [...plan.sections].sort(bySectionTime);
  const have = [...plan.sections].sort((a, b) => a.order - b.order);
  if (want.every((s, i) => s.uid === have[i].uid)) return;
  for (let i = 0; i < want.length; i++) await moveBlock(want[i].uid, plan.planUid, i);
}
/* Delete a time block, but not its plans: its tasks stay planned for the day, in the day's untimed section
   (the first one, or the first of your default sections, made if needed). */
async function deleteTimeBlock(date, sec) {
  if (sec.entries.length) {
    const plan = getDayPlans([date])[ymd(date)];
    let to = plan.sections.find((s) => s.uid !== sec.uid && s.start == null);
    if (!to) {
      // The first default section without a time (Anytime, or a part of the day), never a timed one.
      const label = String(setting("defaultSections", "Anytime")).split(",").map((x) => x.trim()).find((x) => x && parseBlock(x).start == null) || "Anytime";
      to = { uid: await createSection(plan.planUid, label) };
    }
    for (const e of sec.entries) await moveBlock(e.uid, to.uid, "last");
  }
  await deleteBlock(sec.uid);
  await reorderSections(date);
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
  const line = mins ? `${name}: at ${kind === "goal" ? "least" : "most"} ${estText(mins)} a week` : null;
  if (!line && !getBlockGoals()[colorKey(name)]?.[kind]) return;
  const hUid = await ensureBlockGoalsList();
  const cur = getBlockGoals()[colorKey(name)]?.[kind];
  if (cur) return line ? updateBlock(cur.uid, line) : deleteBlock(cur.uid);
  if (line) await createBlock(hUid, line);
}
/* The goals list to write in. In a shared graph that's your own: a copy of the shared one, the first time. */
async function ensureBlockGoalsList() {
  const now = blockGoalsList();
  const { mine } = templatePage();
  if (now && (!planTag() || mine.some((c) => c.uid === now.uid))) return now.uid;
  const lines = now ? childrenOf(now.uid).map((c) => c.string) : [];
  const uid = await createBlock(await ensureTemplatesHome(), BLOCK_GOALS_LABEL);
  for (const l of lines) await createBlock(uid, l);
  return uid;
}
/* Where your templates and goals go: under your own block in a shared graph, else straight on the page. */
async function ensureTemplatesHome() {
  const pageUid = await ensurePage(templatesTitle());
  if (!planTag()) return pageUid;
  return templatePage().mineUid || createBlock(pageUid, `Templates ${ownTag()}`);
}
/* The days of a week with no plan of their own, which show your default template's blocks: [date]. */
function defaultDays(ws, snap) {
  const tpl = planUntagged() ? defaultTemplate() : null;
  return [...Array(7)].map((_, i) => addDays(ws, i)).filter((d) => !snap.plans[ymd(d)] && templateDay(tpl, d)?.length);
}
/* Save the week as a template (overwrites one of yours with the same name; a shared one stays, and yours is used).
 * defaults: with your default template's blocks on the days that only show those. */
async function saveTemplate(name, ws, snap, defaults = false) {
  // Worked out first: it can be the default template itself that's being replaced.
  const tpl = defaults ? defaultTemplate() : null;
  const week = [...Array(7)].map((_, i) => addDays(ws, i)).map((d) => [d, snap.plans[ymd(d)]?.sections.map((s) => s.label) || templateDay(tpl, d) || []]);
  const home = await ensureTemplatesHome();
  const existing = getTemplates().find((t) => t.name === name && !t.shared);
  if (existing) await deleteBlock(existing.uid);
  const tUid = gen();
  await createBlock(home, name, "last", tUid);
  for (const [d, labels] of week) {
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
    // A day the template leaves empty gets no new Day plan (and no new daily note); one already there is still cleared.
    if (!labels.length && (mode !== "replace" || !getDayPlans([d])[ymd(d)])) continue;
    const plan = await ensureDayPlan(d, { empty: true });
    if (mode === "replace") for (const s of plan.sections) if (!s.entries.length) await deleteBlock(s.uid);
    const now = getDayPlans([d])[ymd(d)];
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
/* The running timer: this session, or with an estimate, all the task's time against it ("1h10 of ~1h30"). Its earlier time is
 * looked up once per session, so the floating timer doesn't read every day plan each minute. */
let runBefore = { uid: null, mins: 0 };
function runTime(run) {
  const est = run.project ? run.hours : parseEstimate(getString(run.taskUid) || "");
  const now = openMinutes(run.open);
  if (!est) return `${now}m`;
  if (runBefore.uid !== run.open.uid) {
    // Yours, whoever's plan is in view.
    const mine = Object.values(myPlans());
    // Time set aside for a project is for that line; an estimate is for the whole task.
    const its = (e) => (run.project ? e.uid === run.uid : e.taskUid === run.taskUid);
    const mins = mine.flatMap((p) => p.sections.flatMap((s) => s.entries)).reduce((n, e) => n + (its(e) ? e.minutes : 0), 0) + (tiedLogs()[run.taskUid] || []).reduce((n, x) => n + x.mins, 0);
    runBefore = { uid: run.open.uid, mins };
  }
  const all = runBefore.mins + now;
  return `<span class="${all > est ? "rp-warntxt" : ""}">${fmtMin(all)}</span> <small>of ~${estText(est)}</small>`;
}
async function stopSession(session, end) {
  const m = session.raw.match(OPEN_SESSION_RE);
  if (!m) return;
  // Stopping "earlier" (because the next task was backdated) only works if that's after this one began. Counted between
  // the two times written down, so they always agree, past midnight too.
  const ran = openMinutes(session);
  const until = end ? spanMin(+m[1] * 60 + +m[2], end.getHours() * 60 + end.getMinutes()) : 0;
  const early = until > 0 && until < ran;
  const endHM = early ? hmOf(end) : nowHM();
  const mins = early ? until : ran;
  await updateBlock(session.uid, `\`${pad(+m[1])}:${m[2]}\` - \`${endHM}\` (**${mins}'**)`);
  return mins;
}
/* From Roam itself (command palette, hotkey, block menu): start the timer on a task, planning it for today if it
 * isn't yet; or stop it if it's the one running. A day-plan entry (a ((ref)) to a task) counts as its task. */
async function toggleTimerOn(uid) {
  const raw = getString(uid) || "";
  const ref = raw.trim().match(/^\(\(([\w-]{9,})\)\)/);
  const taskUid = ref && snapshot().taskMap[ref[1]] ? ref[1] : uid;
  const on = openTimers(myPlans()).filter((e) => e.taskUid === taskUid || e.uid === uid);
  for (const e of on) await stopSession(e.open);
  if (on.length) return "stopped";
  const entryFor = () => {
    const p = getDayPlans([today()])[ymd(today())];
    for (const s of p ? p.sections : []) for (const e of s.entries) if (e.taskUid === taskUid || e.uid === uid) return e;
    return null;
  };
  let e = entryFor();
  if (!e) {
    await ensureTodo(taskUid);
    const now = blockAt(await ensureDayPlan(today()), new Date());
    await place({ taskUid }, { kind: "section", date: today(), label: now ? now.label : null });
    invalidate();
    e = entryFor();
  }
  if (!e) return null;
  await startTimer(e.uid);
  return "started";
}
/* The timed block this moment falls in. */
function blockAt(plan, when) {
  const mins = when.getHours() * 60 + when.getMinutes();
  return plan.sections.find((s) => s.start != null && mins >= s.start && mins < s.end) || null;
}
/* Only one timer runs at a time, so starting one stops any other. Afterwards, sayStarted says so, or else the message it's given. */
let timerSwap = null;
function sayStarted(msg) {
  const { stopped = [], started } = timerSwap || {};
  timerSwap = null;
  if (!stopped.length) return msg && toast(msg);
  const raw = getString(started) || "";
  const task = (raw.match(REF_RE) || [])[1];
  const now = runLabel(task ? { taskUid: task } : { project: (raw.match(PROJECT_LINE_RE) || [])[1] || "" });
  const short = (s) => `“${cutMiddle(s, 40)}”`;
  toast(`${stopped.map((x) => `${short(x.name)} timer stopped (${fmtMin(x.mins)}${x.since ? `; it was started ${shortDate(x.since)}, so check its time` : ""})`).join(", ")}. ${short(now)} started.`);
}
/* Started during a time block, a task waiting in Anytime moves into that block. One with time tracked today already stays:
 * that's a record. So does one you put in another block. */
async function startTimer(entryUid, from) {
  timerSwap = { stopped: [], started: entryUid };
  for (const run of openTimers(myPlans())) {
    const recent = run.date >= addDays(today(), -1);
    timerSwap.stopped.push({ name: runLabel(run), since: recent ? null : run.date, mins: await stopSession(run.open, recent ? from : null) });
  }
  const when = from || new Date();
  if (sameDay(when, today())) await joinBlock(entryUid, today(), when);
  await createBlock(entryUid, `\`${from ? hmOf(from) : nowHM()}\``);
  return true;
}
async function joinBlock(entryUid, date, when) {
  const plan = getDayPlans([date])[ymd(date)];
  const sec = plan && plan.sections.find((s) => s.entries.some((e) => e.uid === entryUid));
  const to = sec && sec.label === anytimeOf(plan.sections) && blockAt(plan, when);
  const entry = to && sec.entries.find((e) => e.uid === entryUid);
  if (entry && !entry.minutes && !entry.sessions.length) await moveBlock(entryUid, to.uid, "last");
}

/* ----------------------------------------------- time logged afterwards
 * "8:30-9:05", "9-10am", "11:30 to 1pm": {from, to} in minutes, null if it isn't a range, or {late: true} if it hasn't
 * happened yet. Without am/pm, today it's the latest that has passed, like a timer's start; on another day, hours before 7
 * are in the afternoon. */
function parseRange(s, date) {
  const m = String(s).trim().toLowerCase().match(/^(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a|p)?\s*(?:-|–|—|to)\s*(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a|p)?$/);
  if (!m) return null;
  const times = (h, mi, ap) => {
    h = +h;
    mi = +(mi || 0);
    if (h > 23 || mi > 59 || (ap && (h > 12 || !h))) return [];
    const hours = ap ? [(h % 12) + (ap[0] === "p" ? 12 : 0)] : h > 12 || !h ? [h] : [h % 12, (h % 12) + 12];
    return hours.map((x) => x * 60 + mi);
  };
  const ends = times(m[4], m[5], m[6]);
  const starts = times(m[1], m[2], m[3]);
  if (!ends.length || !starts.length) return null;
  const now = new Date();
  let to;
  if (sameDay(date, now)) {
    const past = ends.filter((x) => x <= now.getHours() * 60 + now.getMinutes());
    if (!past.length) return { late: true };
    to = Math.max(...past);
  } else if (m[6] || ends.length === 1) to = ends[0];
  else if (m[3]) to = ends.reduce((a, b) => (spanMin(starts[0], b) < spanMin(starts[0], a) ? b : a));
  else to = +m[4] < 7 || +m[4] === 12 ? ends[1] : ends[0];
  // The start closest before the end.
  const from = starts.reduce((a, b) => (spanMin(b, to) < spanMin(a, to) ? b : a));
  return from === to ? null : { from, to };
}
/* Time that's over, under a day entry. */
async function logTime(entryUid, date, from, to) {
  const when = new Date(date);
  when.setHours(Math.floor(from / 60), from % 60);
  await joinBlock(entryUid, date, when);
  await createBlock(entryUid, logLine(from, to));
}
/* An entry on a day to log time under: the one there, or a new one. Not planning, so a task's start date is left alone.
 * of: a task's uid, or {project: title}. */
const isOf = (e, of) => (of.project ? sameProject(e, of.project) : e.taskUid === of);
async function entryForLog(of, date) {
  const had = getDayPlans([date])[ymd(date)]?.sections.flatMap((s) => s.entries).find((e) => isOf(e, of));
  if (had) return had.uid;
  const plan = await ensureDayPlan(date, { empty: !sameDay(date, today()) });
  return createBlock(await ensureSection(date, null, plan), of.project ? projectLine(of.project) : `((${of}))`);
}
/* All the time tracked on a task, or on a project itself (not its tasks), oldest first. "line" is time written on the entry's own line, after the reference. */
function taskSessions(of) {
  const out = [];
  for (const p of Object.values(getDayPlans()))
    for (const e of p.sections.flatMap((s) => s.entries)) {
      if (!isOf(e, of)) continue;
      if (minutesIn(e.raw)) out.push({ uid: e.uid, raw: e.raw, date: p.date, mins: minutesIn(e.raw), line: true });
      for (const x of e.sessions) {
        const t = logTimes(x.raw);
        out.push({ uid: x.uid, raw: x.raw, date: p.date, from: t?.from ?? null, to: t?.to ?? null, mins: logMinutes(x.raw), open: OPEN_SESSION_RE.test(x.raw) });
      }
    }
  if (!of.project) for (const x of tiedLogs()[of] || []) out.push({ ...x, tt: true });
  return out.sort((a, b) => a.date - b.date || (a.from ?? -1) - (b.from ?? -1));
}
/* See, change, add and remove its tracked time. Resolves to {set: [{x, from, to}], del: [x], add: [{date, from, to}]}. */
function editTimesModal(of, date) {
  const list = taskSessions(of);
  const tval = (m) => (m == null ? "" : hhmm(m));
  const toMin = (v) => (v ? +v.split(":")[0] * 60 + +v.split(":")[1] : null);
  const times = (from, to, open) =>
    `<input type="time" class="rp-date" data-f="from" value="${tval(from)}" aria-label="Start"><span>to</span>${open ? `<span class="rp-tmnow">now</span>` : `<input type="time" class="rp-date" data-f="to" value="${tval(to)}" aria-label="End">`}`;
  const x = `<button class="rp-tmdel" title="Remove" aria-label="Remove">×</button>`;
  const row = (s, i) =>
    `<div class="rp-row rp-tmrow" data-i="${i}"><span class="rp-tmday">${esc(shortDate(s.date))}</span>${s.line ? `<span class="rp-tmnow rp-tmline">On its line in the day plan</span>` : times(s.from, s.to, s.open)}<b></b>${s.line ? "" : x}</div>`;
  const blank = (d) => `<div class="rp-row rp-tmrow"><input type="date" class="rp-date rp-tmday" data-f="date" value="${ymd(d)}" max="${ymd(today())}" aria-label="Day">${times(null, null)}<b></b>${x}</div>`;
  return modal(
    `<div class="rp-modal-title">Tracked time</div>
     <div class="rp-hint rp-tmtask">${esc(of.project ? `${runLabel(of)}, apart from its tasks` : plain(getString(of) || ""))}</div>
     <div class="rp-tmrows">${list.map(row).join("")}${list.length ? "" : blank(date)}</div>
     <div class="rp-row"><button data-v="add">+ Add time</button><span class="rp-hint rp-tmsay"></span><span style="flex:1"></span><button data-v="cancel">Cancel</button><button class="rp-primary" data-v="save">Save</button></div>`,
    (bg, done) => {
      const box = bg.querySelector(".rp-tmrows");
      const say = bg.querySelector(".rp-tmsay");
      const get = (r, f) => r.querySelector(`[data-f="${f}"]`)?.value || "";
      const now = () => new Date().getHours() * 60 + new Date().getMinutes();
      const read = (r) => {
        const s = r.dataset.i != null ? list[+r.dataset.i] : null;
        const from = toMin(get(r, "from"));
        const to = s?.open ? now() : toMin(get(r, "to"));
        return { r, s, from, to, day: s ? s.date : get(r, "date") ? parseYmd(get(r, "date")) : null, same: !!s && from === s.from && (s.open || to === s.to) };
      };
      const count = () => {
        for (const r of box.children) {
          const v = read(r);
          const mins = v.s && (v.s.line || (v.same && !v.s.open)) ? v.s.mins : v.from != null && v.to != null ? spanMin(v.from, v.to) : null;
          r.querySelector("b").textContent = mins == null ? "" : fmtMin(mins);
        }
        say.textContent = "";
        box.querySelectorAll(".rp-bad").forEach((el) => el.classList.remove("rp-bad"));
      };
      const gone = [];
      const add = () => {
        box.insertAdjacentHTML("beforeend", blank(date));
        box.lastElementChild.querySelector('[data-f="from"]').focus();
        box.scrollTop = box.scrollHeight;
      };
      const bad = (r, f, text) => {
        say.textContent = text;
        const el = r.querySelector(`[data-f="${f}"]`) || r.querySelector("input");
        el.classList.add("rp-bad");
        el.focus();
      };
      const save = () => {
        const out = { set: [], del: gone, add: [] };
        for (const r of [...box.children]) {
          const v = read(r);
          if (v.s?.line || v.same || (!v.s && v.from == null && v.to == null)) continue;
          if (v.from == null || v.to == null) return bad(r, v.from == null ? "from" : "to", "Needs a start and an end");
          if (!v.day) return bad(r, "date", "Which day?");
          // Today, an end before the start would be tomorrow's.
          const isToday = sameDay(v.day, today());
          const late = v.day > today() ? "date" : isToday && v.from > now() ? "from" : isToday && !v.s?.open && (v.to > now() || v.to < v.from) ? "to" : null;
          if (late) return bad(r, late, "That's still to come");
          if (!v.s?.open && v.from === v.to) return bad(r, "to", "That's no time at all");
          if (v.s) out.set.push({ x: v.s, from: v.from, to: v.to });
          else out.add.push({ date: v.day, from: v.from, to: v.to });
        }
        done(out);
      };
      box.addEventListener("input", count);
      box.addEventListener("click", (e) => {
        const b = e.target.closest(".rp-tmdel");
        if (!b) return;
        const r = b.closest(".rp-tmrow");
        if (r.dataset.i != null) gone.push(list[+r.dataset.i]);
        r.remove();
      });
      bg.addEventListener("keydown", (e) => e.key === "Enter" && e.target.matches("input") && save());
      bg.querySelector('[data-v="add"]').addEventListener("click", add);
      bg.querySelector('[data-v="cancel"]').addEventListener("click", () => done(undefined));
      bg.querySelector('[data-v="save"]').addEventListener("click", save);
      count();
      box.scrollTop = box.scrollHeight;
      if (!list.length) setTimeout(() => box.querySelector('[data-f="from"]').focus(), 0);
    }
  );
}
async function saveTimes(of, { set, del, add }) {
  runBefore = { uid: null, mins: 0 };
  ttTied = null;
  for (const { x, from, to } of set) await updateBlock(x.uid, x.tt ? withTTTimes(x.raw, from, to) : x.open ? `\`${hhmm(from)}\`` : withTimes(x.raw, from, to));
  for (const x of del) {
    // Words written on the line, or under it, stay.
    const t = logTimes(x.raw);
    let rest = x.raw.slice(t ? t.text.length : 0).replace(ANY_ELAPSED_RE, "").trim();
    if (x.tt) {
      rest = x.raw.replace(TT_LOG_RE, "").replace(/ {2,}/g, " ").trim();
      // Only references and tags left: they said what the time was for.
      if (!BOX_RE.test(rest) && !/[\p{L}\p{N}]/u.test(rest.replace(/\(\([\w-]+\)\)|#?\[\[(?:[^\[\]]|\[[^\[\]]*\])*\]\]|#[\w\-/]+/g, ""))) rest = "";
    }
    if (rest || childrenOf(x.uid).length) await updateBlock(x.uid, rest);
    else await deleteBlock(x.uid);
  }
  for (const a of add) await logTime(await entryForLog(of, a.date), a.date, a.from, a.to);
  ttTied = null; // again, in case it was read while these were being written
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
  let s = (getString(n.uid) ?? n.raw).replace(new RegExp(TYPE_TAG_RE.source, "gi"), "").trim();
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
  const withNotes = []; // entries being replaced that have notes under them, which go to the new entry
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
  for (const key of planKeys(planYears(date))) {
    const isM = key.startsWith("m:");
    if (keyStart(key) < (isM ? curMonth : curWeek)) continue;
    if (isM ? keepMonth(key) : keepWeek(key)) continue;
    for (const e of getPool(key))
      if (e.taskUid === uid) {
        if (L >= 0 && childrenOf(e.uid).length) {
          if (level === "day") continue; // a day's entry holds time logs, so this one stays, with its notes
          withNotes.push(e.uid);
        } else await unplanEntry(e.uid, uid);
        // A broader plan that no longer fits (not a same-level move): tell the user.
        const lvl = isM ? 0 : 1;
        if (L > lvl) dropped.push(isM ? MONTHS[keyStart(key).getMonth()] : `week ${weekNum(keyStart(key))}`);
      }
  }
  const upcoming = Object.values(getDayPlans())
    .filter((p) => p.date >= t)
    .flatMap((p) => p.sections.flatMap((s) => s.entries.map((e) => ({ ...e, date: p.date }))))
    .filter((e) => e.taskUid === uid && !(e.sessions && e.sessions.length));
  if (level === "day") {
    const keep = upcoming.find((e) => sameDay(e.date, date));
    // Placing it moves its next entry there; any others go, and their notes join it.
    if (!keep) await place({ taskUid: uid }, { kind: "section", date, label: null });
    const now = keep || getDayPlans([date])[ymd(date)]?.sections.flatMap((s) => s.entries).find((e) => e.taskUid === uid);
    for (const e of upcoming) {
      if (!now || e.uid === now.uid) continue;
      await moveNotes(e.uid, now.uid);
      await deleteBlock(e.uid);
    }
  } else if (level === "none" || opts.removeSpecific) {
    for (const e of upcoming) {
      if (level !== "none" && e.notes.length) withNotes.push(e.uid);
      else await unplanEntry(e.uid, uid);
    }
  }
  if (level === "week" || level === "month") {
    const title = level === "week" ? weekTitle(date) : monthTitle(date);
    await place({ taskUid: uid }, { kind: "pool", title });
    const now = getPool(title).find((e) => e.taskUid === uid);
    for (const u of withNotes) {
      if (!now) break;
      await moveNotes(u, now.uid);
      await deleteBlock(u);
    }
  }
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
// Mirrors of Roam's 9-character uids are 12 long; longer for imported blocks with longer uids. A block of the user's own
// (9 characters) can't be mistaken for one.
const isMirror = (uid) => uid.length >= 12 && uid.startsWith("bc-");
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
        // Moved out of Categories? It comes back: the same block can't be made twice.
        const away = !have[mu] && getString(mu);
        if (away != null && away !== false) have[mu] = { uid: mu, string: away, parent: null };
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
      // Keep the user's own blocks first, then ours in the Projects page's order. Read fresh: the writes above
      // skip the helpers, so the cached children are from before them.
      invalidate();
      const kids = childrenOf(parentUid);
      const ours = kids.filter((k) => isMirror(k.uid)).map((k) => k.uid);
      const order = open.map((n) => `bc-${n.uid}`);
      const tail = kids.slice(kids.length - ours.length).map((k) => k.uid);
      if (ours.join() !== order.filter((u) => ours.includes(u)).join() || tail.join() !== ours.join())
        for (const u of order) await W.block.move({ location: { "parent-uid": parentUid, order: "last" }, block: { uid: u } });
      for (const n of open) await place(n.children, `bc-${n.uid}`);
    };
    await place(tree.roots, cat.uid);
    // Gone from the Projects page: remove ours, keeping anything the user nested under it. The deepest ones first, since
    // deleting a block takes everything under it along.
    for (const u of Object.keys(have).reverse()) {
      if (want.has(u)) continue;
      invalidate();
      for (const k of childrenOf(u)) if (!isMirror(k.uid)) await W.block.move({ location: { "parent-uid": cat.uid, order: "last" }, block: { uid: k.uid } });
      await W.block.delete({ block: { uid: u } });
    }
  } catch (e) {
    console.error("[block-and-conquer] time tracker sync", e);
  } finally {
    invalidate();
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
  return { ...plansOfTasks(new Set([uid])), kids: childrenOf(uid).length };
}
function plansOfTasks(uids) {
  const pools = [];
  for (const key of planKeys([today().getFullYear() - 1, ...planYears()])) for (const e of getPool(key)) if (uids.has(e.taskUid)) pools.push(e);
  const days = Object.values(getDayPlans()).flatMap((p) => p.sections.flatMap((s) => s.entries)).filter((e) => uids.has(e.taskUid));
  return { pools, days };
}
/* A task's day entries come off its plans; ones with tracked time (logged under them or on the entry line itself) stay
 * as a record, with the task's text in place of the reference. */
async function keepTimeRecords(uid, days, text) {
  for (const e of days) {
    if (e.minutes > 0 || e.sessions.length || e.notes.length) await updateBlock(e.uid, e.raw.split(`((${uid}))`).join(text || "(task)"));
    else await deleteBlock(e.uid);
  }
}
/* Take tasks off every plan and list. All looked up first: each write makes the next read start over. */
async function takeOffPlans(uids) {
  const set = new Set(uids);
  const { pools, days } = plansOfTasks(set);
  const text = new Map(uids.map((u) => [u, plain(getString(u) || "")]));
  const orders = Object.values(taskOrders()).flatMap((l) => l.entries).filter((e) => set.has(e.taskUid));
  for (const e of [...pools, ...orders]) await deleteBlock(e.uid);
  for (const e of days) await keepTimeRecords(e.taskUid, [e], text.get(e.taskUid));
}
async function deleteTask(uid) {
  await stopTimersOn(uid);
  await takeOffPlans([uid]);
  await deleteBlock(uid);
}
/* Keep the blocks but stop them being tasks: the {{[[TODO]]}} comes off, and so do their plans (tracked time stays as a
   record, like a deleted task's). The block, its text and anything under it stay where they are. */
async function untaskBlocks(uids) {
  await stopTimersAmong(new Set(uids), []);
  await takeOffPlans(uids);
  for (const u of uids) await updateBlock(u, (getString(u) || "").replace(TODO_RE, "").replace(/^\s+/, ""));
}
/* Resolves to "delete", "keep" (keep the block, remove the to-do) or false. */
function confirmDeleteTask(uid) {
  const text = plain(getString(uid) || "");
  const f = taskFootprint(uid);
  const bits = [];
  if (f.kids) bits.push(`its ${f.kids} note${f.kids === 1 ? "" : "s"} and subtasks`);
  const plans = f.pools.length + f.days.filter((e) => !e.sessions.length && !e.notes.length).length;
  if (plans) bits.push(`${plans} plan${plans === 1 ? "" : "s"}`);
  const tracked = f.days.some((e) => e.sessions && e.sessions.length);
  return modal(
    `<div class="rp-narrow"><div class="rp-modal-title">Delete “${esc(text)}”?</div>
     <div>This deletes the block from your graph${bits.length ? `, along with ${esc(bits.join(" and "))}` : ""}.${tracked ? " Tracked time stays on its days as a record." : ""} Undo brings it back.</div>
     <div class="rp-row"><span style="flex:1"></span><button data-v="">Cancel</button><button data-v="keep" title="Leaves the block and its text where they are; it just stops being a to-do">Keep block, remove to-do</button><button class="rp-primary rp-dangerbtn" data-v="delete">Delete</button></div></div>`,
    (bg, done) => {
      bg.querySelectorAll("button[data-v]").forEach((b) => b.addEventListener("click", () => done(b.dataset.v || false)));
      setTimeout(() => bg.querySelector('[data-v="delete"]')?.focus(), 0); // Delete stays the default: Enter picks it
    }
  );
}

async function setNodeDue(n, date) {
  for (const f of ADDONS.nodeDue) await f(n);
  // Kept as a line under it (Better Tasks style)? Then that's where it's changed or taken off.
  const [line, ...more] = childrenOf(n.uid).filter((c) => isAttrLine(c.string) && attrNamesFor("due").includes(c.string.slice(0, c.string.indexOf("::")).trim()));
  for (const c of date ? more : line ? [line, ...more] : []) await deleteBlock(c.uid);
  if (line && date) {
    await updateBlock(line.uid, `${line.string.slice(0, line.string.indexOf("::"))}:: [[${dayTitle(date)}]]`);
    date = null; // and not on its own line too
  }
  let s = stripDue(getString(n.uid) ?? n.raw);
  const tag = s.match(TYPE_TAG_RE);
  const due = date ? ` due [[${dayTitle(date)}]]` : "";
  // Keep the type tag last: "[[Writing]] due [[…]] #project".
  s = tag ? s.replace(TYPE_TAG_RE, "").trimEnd() + due + ` #${tag[1].toLowerCase()}` : s.trimEnd() + due;
  await updateBlock(n.uid, s);
}
/* Finished, or part of something that is: a finished project's milestones may still be open. */
const nodeOver = (n) => !!n && (n.done || nodeOver(n.parent));
/* Everything with a due date, by day: open tasks plus open projects and milestones. */
function dueByDay(snap) {
  if (snap.dueByDay) return snap.dueByDay;
  const out = {};
  const put = (d, item) => (out[ymd(d)] = out[ymd(d)] || []).push(item);
  for (const t of snap.tasks) if (t.due && !t.someday) put(t.due, { kind: "task", label: plain(t.raw), uid: t.uid });
  const tree = organize(snap).tree;
  if (tree) for (const n of Object.values(tree.nodes)) if (n.due && !nodeOver(n) && n.type !== "category") put(n.due, { kind: n.type, label: n.label, uid: n.uid });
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
  const order = taskOrders()[orderKey(n)];
  if (order) await updateBlock(order.uid, `[[${name}]]`);
  // Only the text after the checkbox, so a name like "DO" can't land inside {{[[TODO]]}}.
  const raw = getString(n.uid) ?? n.raw;
  const box = (raw.match(BOX_RE) || [""])[0];
  const rest = raw.slice(box.length);
  await updateBlock(n.uid, box + (rest.includes(n.label) ? rest.replace(n.label, () => name) : `${name} ${rest}`.trim()));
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
/* What deleting a project or milestone would touch, for it and everything under it on the Projects page:
 *   pages      their own pages: [{uid, title}] (not one that's also a daily note, or another project's too)
 *   gone       every block on those pages or under it on the Projects page: uid -> text
 *   tasks      its open tasks; elsewhere: the ones written on other pages
 *   lines      Block & Conquer's own lines that are only a link to it: in month and week plans, and on Task order
 *   mentions   how many other blocks link to it */
function nodeFootprint(n) {
  const snap = snapshot();
  const org = organize(snap.full || snap); // in a shared graph, everyone's tasks
  const root = org.tree.nodes[n.uid];
  const nodes = [];
  (function walk(x) { nodes.push(x); x.children.forEach(walk); })(root);
  const mine = new Set(nodes);
  const alsoOthers = new Set(Object.values(org.tree.nodes).filter((x) => !mine.has(x)).map((x) => String(x.title).toLowerCase()));
  const pages = [];
  for (const x of nodes) {
    const uid = !alsoOthers.has(String(x.title).toLowerCase()) && !titleToDate(x.title) && !x.title.startsWith(prefix()) && nodePage(x);
    if (uid && !pages.some((p) => p.uid === uid)) pages.push({ uid, title: x.title });
  }
  const gone = new Map();
  const under = (uid) => childrenOf(uid).forEach((c) => (gone.set(c.uid, c.string), under(c.uid)));
  under(n.uid);
  const nested = gone.size;
  pages.forEach((p) => under(p.uid));
  const tasks = nodeTasks(root);
  const its = new Set(tasks.map((t) => t.uid));
  const elsewhere = tasks.filter((t) => !gone.has(t.uid));
  // Tasks of other projects that happen to be written on its page.
  const others = [...gone].filter(([uid, str]) => TODO_RE.test(str) && !its.has(uid) && !org.tree.nodes[uid]);
  const extras = [...gone].slice(nested).filter(([uid, str]) => str.trim() && !its.has(uid) && !isTaskAttr(str)).length - others.length;
  const lines = [];
  let mentions = 0;
  const seen = new Set([n.uid]);
  for (const p of pages)
    for (const [uid, str, title] of q("[:find ?u ?s ?t :in $ ?pu :where [?p :block/uid ?pu] [?b :block/refs ?p] [?b :block/uid ?u] [?b :block/string ?s] [?b :block/page ?pg] [?pg :node/title ?t]]", p.uid)) {
      if (seen.has(uid) || gone.has(uid) || its.has(uid)) continue;
      seen.add(uid);
      if (title.startsWith(`${prefix()}/`) && title !== projectsTitle() && /^\s*#?\[\[(?:[^\[\]]|\[[^\[\]]*\])+\]\]\s*(~\s?[\d.,hm ]+)?\s*$/.test(str)) lines.push({ uid, title });
      else mentions++;
    }
  return { nodes, pages, gone, nested, tasks, elsewhere, others: others.length, extras, lines, mentions };
}
/* A line in a month or week that's over. */
function isPastPlan({ uid, title }) {
  const year = +(title.match(/\/(\d{4})$/) || [])[1];
  const key = year && ancestors(uid).map((a) => parseContainer(a.string, year)).find(Boolean);
  const t = today();
  return !!key && keyStart(key) < (key.startsWith("m:") ? new Date(t.getFullYear(), t.getMonth(), 1) : weekStartOf(t));
}
/* Delete a project or milestone from the Projects page, or everywhere: with its page and its open tasks, wherever they're
 * written. Either way its lines in plans (past ones stay, unless it's everywhere) and on Task order go. Anything you
 * wrote under one of those lines stays, and so does tracked time, as a record. */
async function deleteNode(n, f, everywhere) {
  const doomed = new Set([...f.gone].slice(0, everywhere ? undefined : f.nested).filter(([, str]) => TODO_RE.test(str) || DONE_RE.test(str)).map(([uid]) => uid));
  if (everywhere) f.elsewhere.forEach((t) => doomed.add(t.uid));
  // Timers running on any of it stop first.
  await stopTimersAmong(doomed, f.nodes.map((x) => x.title));
  // Everything is looked up first: each write makes the next read start over.
  const { pools, days } = plansOfTasks(doomed);
  const text = new Map([...doomed].map((uid) => [uid, plain(getString(uid) || "")]));
  const orders = Object.values(taskOrders()).flatMap((l) => l.entries).filter((e) => doomed.has(e.taskUid));
  const lines = f.lines.filter((l) => everywhere || !isPastPlan(l));
  for (const l of lines) {
    if (l.title === orderTitle()) for (const c of childrenOf(l.uid)) if (REF_RE.test(c.string) && !hasAdditions(c.uid)) await deleteBlock(c.uid);
    if (!hasAdditions(l.uid)) await deleteBlock(l.uid);
  }
  for (const e of [...pools, ...orders]) if (getString(e.uid) != null) await deleteBlock(e.uid);
  for (const e of days) await keepTimeRecords(e.taskUid, [e], text.get(e.taskUid));
  if (everywhere) for (const t of f.elsewhere) if (getString(t.uid) != null) await deleteBlock(t.uid);
  await deleteBlock(n.uid);
  if (everywhere) for (const p of f.pages) await deletePage(p.uid, p.title);
}
/* Resolves to "everywhere", "projects" or undefined (cancel). A category with projects in it only comes off the
 * Projects page: everywhere would be every project it holds. */
function confirmDeleteNode(n, f) {
  const many = (k, one, more = `${one}s`) => `${k} ${k === 1 ? one : more}`;
  const nested = f.nested ? `, along with the ${many(f.nested, "block")} nested under it there` : "";
  const buttons = (html) => `<div class="rp-row"><span style="flex:1"></span><button data-v="">Cancel</button>${html}</div>`;
  const wire = (bg, done) => bg.querySelectorAll("button[data-v]").forEach((b) => b.addEventListener("click", () => done(b.dataset.v || undefined)));
  const title = `<div class="rp-modal-title">Delete the ${esc(n.type)} “${esc(n.label)}”?</div>`;
  if ((n.type === "category" && f.nodes.length > 1) || (!f.pages.length && !f.tasks.length))
    return modal(
      `<div class="rp-narrow">${title}
       <div>This deletes it from your Projects page${nested}.${f.tasks.length ? " Its tasks and pages stay, without a project." : ""} Undo brings it back.</div>
       ${buttons(`<button class="rp-primary rp-dangerbtn" data-v="projects">Delete</button>`)}</div>`,
      wire
    );
  const subs = f.nodes.slice(1);
  const kind = subs.every((x) => x.type === "milestone") ? ["milestone"] : subs.every((x) => x.type === "project") ? ["project"] : ["project or milestone", "projects and milestones"];
  const page = f.pages.length === 1 ? "its page" : `${f.pages.length} pages`;
  const parts = [
    subs.length ? `its ${subs.length === 1 ? kind[0] : many(subs.length, ...kind)}` : "",
    f.pages.length ? page : "",
    f.tasks.length ? `${many(f.tasks.length, "open task")}${f.elsewhere.length && f.elsewhere.length < f.tasks.length ? ` (${f.elsewhere.length} on other pages)` : ""}` : "",
    f.extras > 0 ? `${many(f.extras, "other block")} there` : "",
  ].filter(Boolean);
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts[0];
  const kept = [f.pages.length ? (f.pages.length === 1 ? "page" : "pages") : "", f.tasks.length ? "tasks" : ""].filter(Boolean).join(" and ");
  return modal(
    `<div class="rp-narrow">${title}
     <div class="rp-delopt"><b>Everywhere</b> also deletes ${esc(list)}.${f.others ? ` <span class="rp-warntxt">${many(f.others, "task")} there ${f.others === 1 ? "is" : "are"} from other projects.</span>` : ""}${labsOn("collab") ? " It's gone for everyone in this graph." : ""}</div>
     <div class="rp-delopt"><b>Only from Projects</b> keeps its ${kept}.</div>
     <div class="rp-delopt rp-delnote">It comes off your plans either way.${f.mentions ? ` ${many(f.mentions, "mention")} elsewhere ${f.mentions === 1 ? "stays" : "stay"}.` : ""} Undo brings it back.</div>
     ${buttons(`<button data-v="projects">Only from Projects</button><button class="rp-primary rp-dangerbtn" data-v="everywhere">Everywhere</button>`)}</div>`,
    wire
  );
}
/* Resolves to false (cancel), or what to do with its open tasks: "done", "plain" (keep the blocks, take off their checkboxes)
 * or "leave". */
function confirmNodeDone(n, open) {
  if (!open) return confirmBox(`Mark the ${n.type} “${n.label}” done? It will be hidden from the planner.`, "Mark done").then((yes) => yes && "leave");
  const it = open === 1 ? "it" : "them";
  return modal(
    `<div class="rp-narrow"><div class="rp-modal-title">Mark the ${esc(n.type)} “${esc(n.label)}” done?</div>
     <div>It still has ${open} open task${open === 1 ? "" : "s"}${labsOn("collab") ? ", everyone's included" : ""}. What should happen to ${it}?</div>
     <div class="rp-row rp-choices"><button class="rp-primary" data-v="done">Mark ${it} done</button><button data-v="plain" title="The text stays where it is, without a checkbox">Turn ${it} into ${open === 1 ? "a plain block" : "plain blocks"}</button><button data-v="leave" title="Hidden along with the ${esc(n.type)}">Leave ${it} open</button></div>
     <div class="rp-row"><span style="flex:1"></span><button data-v="">Cancel</button></div></div>`,
    (bg, done) => {
      bg.querySelectorAll("button[data-v]").forEach((b) => b.addEventListener("click", () => done(b.dataset.v || false)));
      setTimeout(() => bg.querySelector('[data-v="done"]')?.focus(), 0);
    }
  );
}
/* Taking something off a plan takes what's written under it along, so that's asked first. uids: the plan's lines. */
async function okToRemove(uids) {
  const under = uids.flatMap((u) => childrenOf(u)).filter((c) => c.string.trim() || childrenOf(c.uid).length);
  if (!under.length) return true;
  const logs = under.filter((c) => isTimerLog(c.string) || logMinutes(c.string)).length;
  const notes = under.length - logs;
  const what = [logs ? "tracked time" : "", notes ? (notes === 1 ? "a note" : `${notes} notes`) : ""].filter(Boolean).join(" and ");
  return confirmBox(`This has ${what} under it. Remove ${what === "tracked time" || (notes === 1 && !logs) ? "it" : "them"} too?`, "Remove");
}
/* Time on a category, project or milestone itself: start now, set some aside for today, and what's been tracked. */
function nodeTimeRows(n) {
  if (!planUntagged()) return "";
  const run = snapshot().running;
  const e = setAsideLine(n.title);
  const mins = taskSessions({ project: n.title }).reduce((k, x) => k + x.mins, 0);
  const amount = (m, label) => `<button class="rp-planbtn ${e && (e.hours || 0) === m ? "rp-on" : ""}" data-v="aside:${m}">${label}</button>`;
  return `<dt>Today</dt><dd class="rp-ntoday">${run && sameProject(run, n.title) ? `<button class="rp-link" data-v="stop">■ Stop</button>` : `<button class="rp-link" data-v="start">▶ Start now</button>`}
       <span>or set aside</span>${[30, 60, 120].map((m) => amount(m, estText(m))).join("")}${amount(0, "Any amount")}</dd>
       <dt>Tracked</dt><dd title="On the ${n.type} itself, apart from its tasks">${mins ? fmtMin(mins) : "—"} <button class="rp-link" data-v="times">${mins ? "Edit" : "Add"}</button></dd>`;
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
     <dl class="rp-dl rp-ndl">${n.type !== "category" ? `
       ${ADDONS.nodeMenu.map((f) => f(n)).join("")}
       <dt>Due</dt><dd>${n.due ? esc(shortDate(n.due)) : "—"} <button class="rp-link" data-v="due">${n.due ? "Change" : "Set"}</button></dd>
       <dt>Planned</dt><dd><button class="rp-planbtn" data-v="plan" title="Plan for a week or month">${esc(planSummary(nodePlanState(n, snapshot())))}</button></dd>
       ` : ""}${nodeTimeRows(n)}</dl>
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
  const CLOSE = /^(done|open|delete|start|stop|aside:.*)$/;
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
const FLOAT_ID = "rp-floattimer";
// Today's and yesterday's plans only (a timer can run past midnight), read fresh: this runs every 30 seconds.
function findRunning() {
  const t = today();
  return openTimers(myPlans([t, addDays(t, -1)]))[0] || null;
}
/* Checking off the task you're timing in Roam itself stops its timer too, wherever the task is written. */
let runWatch = null;
function watchRunning(uid) {
  if (runWatch?.uid === uid) return;
  try {
    if (runWatch) api().data.removePullWatch(...runWatch.args);
    runWatch = null;
    if (!uid) return;
    const isDone = () => DONE_RE.test(getString(uid) || "");
    let was = isDone();
    const cb = () => {
      const now = isDone();
      const checked = now && !was;
      was = now;
      const run = checked && findRunning(); // none if it was checked off in the planner, which stops it itself
      if (run && run.taskUid === uid) act(() => stopSession(run.open), "stop timer").then(refreshFloatTimer);
    };
    const args = ["[:block/string]", `[:block/uid "${uid}"]`, cb];
    api().data.addPullWatch(...args);
    runWatch = { uid, args };
  } catch (e) {}
}
function refreshFloatTimer() {
  refreshRoamTimers();
  let el = document.getElementById(FLOAT_ID);
  const run = findRunning();
  watchRunning(run?.taskUid);
  if (!run || document.getElementById(PANEL_ID)) return el?.remove();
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
  el.innerHTML = `<span class="rp-dot"></span><span class="rp-runtext">${esc(runLabel(run))}</span>
    <b>${runTime(run)}</b><button data-float="stop">Stop</button>`;
}

/* ------------------------------------------- timer buttons on Roam's own pages
 * With the "Timer buttons in Roam" setting on, open tasks get a ▶ after their text: today's always, any other while you
 * point at it (it's added to today when you press it), the same as the timer hotkey. A task counts wherever it's drawn:
 * where it's written, or as a line that starts with a reference to it. Nothing is written to the graph for them. Roam
 * redraws its blocks as you edit and scroll, taking our buttons with them, so they're put back after each change. */
const RT = "rp-rtimer";
const RT_PRESS = ["pointerdown", "mousedown", "touchstart", "pointerup", "mouseup", "touchend", "click"];
let rt = null; // while they're on: what's planned and running, and what's being watched

function syncRoamTimers() {
  if (!!setting("roamTimers", false) === !!rt) return;
  if (rt) return stopRoamTimers();
  rt = { tasks: new Set(), running: null, over: null, busy: false, draw: 0, read: 0 };
  rt.observer = new MutationObserver((list) => {
    const ours = `#${PANEL_ID}, .rp-modal-bg, #${FLOAT_ID}`;
    if (rt && list.some((m) => !m.target.closest?.(ours))) queueRoamTimers();
  });
  rt.observer.observe(document.body, { childList: true, subtree: true });
  // At the window, ahead of Roam's own handlers: pressing a button mustn't open its block for editing.
  for (const k of RT_PRESS) window.addEventListener(k, onRoamTimer, { capture: true });
  if (window.matchMedia("(hover: hover)").matches) document.addEventListener("mouseover", onRoamHover);
  refreshRoamTimers();
}
function stopRoamTimers() {
  if (!rt) return;
  rt.observer.disconnect();
  clearTimeout(rt.draw);
  clearTimeout(rt.read);
  rt = null;
  for (const k of RT_PRESS) window.removeEventListener(k, onRoamTimer, { capture: true });
  document.removeEventListener("mouseover", onRoamHover);
  document.querySelectorAll(`.${RT}`).forEach((x) => x.remove());
}
/* What's on today's plan, read again soon (after a change, and every 30 seconds for the minutes). */
function refreshRoamTimers() {
  if (!rt) return;
  clearTimeout(rt.read);
  rt.read = setTimeout(() => {
    if (!rt || rt.busy) return;
    const t = today();
    const plan = getDayPlans([t])[ymd(t)];
    rt.tasks = new Set((plan ? plan.sections : []).flatMap((s) => s.entries).map((e) => e.taskUid).filter(Boolean));
    rt.running = findRunning();
    drawRoamTimers();
  }, 60);
}
function queueRoamTimers() {
  clearTimeout(rt.draw);
  rt.draw = setTimeout(() => rt && drawRoamTimers(), 100);
}
/* The open task a block on the page stands for, if it does. */
/* The block a Roam element shows: its id ends in the block's. That's 9 characters, but imported blocks can have longer ones,
 * with dashes in them. */
function roamBlockUid(id) {
  if (getString(id.slice(-9)) != null) return id.slice(-9);
  for (let at = id.lastIndexOf("-"); at > 0; at = id.lastIndexOf("-", at - 1)) if (id.length - at > 10 && getString(id.slice(at + 1)) != null) return id.slice(at + 1);
  return null;
}
function roamTaskOf(block) {
  if (!block.querySelector(".rm-checkbox.rm-todo")) return null;
  const uid = roamBlockUid(block.id);
  const s = uid && getString(uid);
  if (s == null) return null;
  if (TODO_RE.test(s)) return uid;
  const ref = s.trim().match(/^(?:\^\^|__|\*\*|~~)*\(\(([\w-]{9,})\)\)/);
  return ref && TODO_RE.test(getString(ref[1]) || "") ? ref[1] : null;
}
function drawRoamTimers() {
  const keep = new Set();
  for (const box of document.querySelectorAll(".roam-block .rm-checkbox.rm-todo")) {
    const block = box.closest(".roam-block");
    if (keep.has(block)) continue;
    const task = roamTaskOf(block);
    if (!task) continue;
    const planned = rt.tasks.has(task) || rt.running?.taskUid === task;
    if (!planned && rt.over !== block) continue;
    keep.add(block);
    putRoamTimer(block, task, !planned);
  }
  for (const x of document.querySelectorAll(`.${RT}`)) if (!keep.has(x.parentElement)) x.remove();
  rt.observer.takeRecords(); // our own changes
}
function putRoamTimer(block, task, hover) {
  const run = rt.running?.taskUid === task ? rt.running : null;
  const text = run ? `■ ${run.open ? openMinutes(run.open) : 0}m` : "▶";
  const cls = `${RT}${run ? " rp-ron" : ""}${hover ? " rp-rhover" : ""}`;
  let b = block.querySelector(`:scope > .${RT}`);
  if (!b) {
    b = document.createElement("span");
    b.setAttribute("role", "button");
  }
  if (block.lastChild !== b) block.appendChild(b); // after the text, also when Roam has redrawn that
  b.dataset.task = task;
  if (b.textContent !== text) b.textContent = text;
  if (!b.classList.contains("rp-rover") || !hover) b.className = cls;
  b.title = run ? "Stop the timer" : hover ? "Start a timer (adds it to today)" : "Start a timer";
  if (!hover) return;
  // No room after the text? Then over the end of it.
  const main = block.closest(".rm-block-main");
  const last = main.lastElementChild;
  const edge = last !== block && last.offsetWidth ? last.getBoundingClientRect().left : main.getBoundingClientRect().right;
  b.style.marginLeft = "";
  const by = b.getBoundingClientRect().right - edge;
  if (by > 0) {
    b.style.marginLeft = `${8 - by}px`;
    b.classList.add("rp-rover");
  }
}
function onRoamHover(e) {
  const main = e.target.closest?.(".rm-block-main");
  const block = main?.querySelector(":scope > .roam-block") || null;
  if (!rt || block === rt.over) return;
  const was = rt.over;
  rt.over = block;
  was?.querySelector(":scope > .rp-rhover")?.remove();
  const task = block && !block.querySelector(`:scope > .${RT}`) && roamTaskOf(block);
  if (task) putRoamTimer(block, task, true);
  rt.observer.takeRecords();
}
async function onRoamTimer(e) {
  const b = e.target.closest?.(`.${RT}`);
  if (!b || e.button > 0) return; // a right-click still gets Roam's menu
  e.stopImmediatePropagation();
  if (!e.type.startsWith("touch")) e.preventDefault();
  if (e.type !== "click" || !rt || rt.busy) return;
  const task = b.dataset.task;
  const added = !rt.tasks.has(task);
  // Shown right away; writing it down comes behind.
  rt.busy = true;
  rt.running = rt.running?.taskUid === task ? null : { taskUid: task };
  rt.tasks.add(task);
  drawRoamTimers();
  let res;
  await act(async () => (res = await toggleTimerOn(task)), "timer");
  if (rt) rt.busy = false;
  refreshFloatTimer();
  if (res === null) toast("Couldn't start a timer here"); // undefined: it failed, and act() said so
  else if (res === "started") sayStarted(added ? "Timer started. The task is on today's plan now." : "");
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
/* Tags already on your open tasks that aren't on the Tags page yet, most used first. */
function tagsOnTasks(snap) {
  const known = tagStyles();
  const counts = new Map();
  for (const t of snap.tasks) {
    const tags = [];
    plain(t.raw, tags);
    for (const n of tags) if (!known[n.toLowerCase()]) counts.set(n, (counts.get(n) || 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([name, count]) => ({ name, count }));
}
/* Pick which of them # should offer: tick some, or add them all. */
function chooseTags() {
  const found = tagsOnTasks(snapshot());
  if (!found.length) return toast("Every tag on your open tasks is already on the Tags page."), Promise.resolve();
  return modal(
    `<div class="rp-narrow"><div class="rp-modal-title">Tags for # suggestions</div>
     <div>These tags are on your open tasks. Tick the ones you want offered when you type <b>#</b>; they're added to the ${esc(tagsTitle())} page, where each gets a color.</div>
     <div class="rp-cands rp-tagcands">${found.map((t) => `<label class="rp-cand"><input type="checkbox" value="${esc(t.name)}">${tagChip(t.name, true)} <span>${t.count}</span></label>`).join("")}</div>
     <div class="rp-row"><button class="rp-primary" data-v="checked">Add checked</button><button data-v="all">Add all ${found.length}</button><span class="rp-cspace"></span><button data-v="">Not now</button></div></div>`,
    (bg, done) => bg.querySelectorAll("button[data-v]").forEach((b) => b.addEventListener("click", () => done(b.dataset.v === "checked" ? [...bg.querySelectorAll(".rp-tagcands input:checked")].map((x) => x.value) : b.dataset.v === "all" ? found.map((t) => t.name) : null)))
  ).then((names) => {
    if (!names || !names.length) return;
    return act(() => rememberTags(names.map((n) => (/^[\w\-/]+$/.test(n) ? `#${n}` : `#[[${n}]]`))), "add tags");
  });
}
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
 * Time comes from the timers in day plans (Time Tracker's log format), and Time Tracker's own logs on daily notes. Each logged entry belongs to its task's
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
const TAG_RE = /#\[\[((?:[^\[\]]|\[[^\[\]]*\])+)\]\]|(?:^|[\s(])#([\w\-/]+)/g;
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
  setSetting("hiddenTags", [...new Set(list)].join(", "));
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

/* Finished tasks by the category, project or milestone each belongs to: node uid -> [estimate, or 0]. They're filed the way open
 * ones are (see organize): by a project attribute, what they link to, what's around them and their page. */
function doneByNode(snap) {
  snap = snap.full || snap;
  if (snap.doneBy) return snap.doneBy;
  const by = (snap.doneBy = {});
  const { tree } = organize(snap);
  const titles = tree ? [...new Set(Object.values(tree.nodes).map((n) => n.title).filter(Boolean))] : [];
  if (!titles.length) return by;
  const tasks = new Map();
  const at = (uid, s) => tasks.get(uid) || tasks.set(uid, { s, project: null, direct: new Set(), around: new Set() }).get(uid);
  // From the projects' own links, not every DONE in the graph.
  const find = (vars, where) => q(`[:find ${vars} :in $ [?t ...] :where [?r :node/title ?t] [?d :node/title "DONE"] ${where} [?b :block/refs ?d] [?b :block/uid ?done] [?b :block/string ?ds]]`, titles);
  for (const [u, s, t] of find("?done ?ds ?t", "[?b :block/refs ?r]")) at(u, s).direct.add(t.toLowerCase());
  for (const [u, s, t] of find("?done ?ds ?t ?pr", "[?a :block/refs ?r] [?b :block/parents ?a] [?a :block/uid ?pr]")) at(u, s).around.add(t.toLowerCase());
  for (const [u, s, t] of find("?done ?ds ?t ?pg", "[?b :block/page ?r] [?r :block/uid ?pg]")) at(u, s).around.add(t.toLowerCase());
  const names = attrNamesFor("project");
  for (const [u, s, , line] of find("?done ?ds ?t ?line", "[?c :block/refs ?r] [?b :block/children ?c] [?c :block/string ?line]")) if (names.some((x) => line.startsWith(`${x}::`))) at(u, s).project = linkOf(line.slice(line.indexOf("::") + 2));
  for (const [u, x] of tasks) {
    if (tree.nodes[u] || !DONE_RE.test(x.s)) continue; // a finished project itself, or a line that just mentions [[DONE]]
    const n = resolveNode(tree, x.project, x.direct, x.around);
    if (n) (by[n.uid] = by[n.uid] || []).push(parseEstimate(x.s) || 0);
  }
  return by;
}
/* A node's finished tasks, with those of everything under it. */
const doneUnder = (n, by) => [...(by[n.uid] || []), ...n.children.flatMap((c) => doneUnder(c, by))];

/* The same for time on a project itself (or, with no project, on something that isn't there any more). */
function projectFacts(title, org) {
  const f = { node: nodeByTitle(org, title), own: [], around: [] };
  for (let n = f.node; n; n = n.parent) f.around.push(...lineTags(n.raw));
  return f;
}
/* Minutes logged in a day-plan entry, up to a time of day (for comparing "the same point" of an earlier period). */
function entryMinutes(e, untilMin, live) {
  if (untilMin == null) return e.minutes + (live && e.open ? openMinutes(e.open) : 0);
  let n = minutesIn(e.raw);
  for (const x of e.sessions) {
    const t = logTimes(x.raw);
    if (!t) continue;
    const { from, to } = t;
    if (from > untilMin) continue;
    const logged = logMinutes(x.raw);
    // A session still going at that time counts only up to it.
    n += to != null && to >= from && to > untilMin ? Math.min(logged, untilMin - from) : logged;
  }
  return n;
}

/* The last day each task has time logged on (cached on the snapshot). */
function lastWorked(snap) {
  if (snap.lastWorked) return snap.lastWorked;
  const m = {};
  for (const p of Object.values(snap.plans)) for (const s of p.sections) for (const e of s.entries) if (e.taskUid && e.minutes > 0 && (!m[e.taskUid] || p.date > m[e.taskUid])) m[e.taskUid] = p.date;
  for (const [t, xs] of Object.entries(snap.tied)) for (const x of xs) if (!m[t] || x.date > m[t]) m[t] = x.date;
  return (snap.lastWorked = m);
}
/* ------------------------------------- time logged on daily notes, outside the day plan
 * Written by the Time Tracker extension on any line: "10:05 - 10:40 (**35'**) Reading", perhaps after a checkbox or other
 * words. Its totals have no times before them, so they aren't taken for logs. Stats counts them all; ones tied to a task
 * (on its line, under it, or on a line that refers to it) are also part of that task's tracked time. */
const TT_LOG_RE = /(`?\b)(\d{1,2}):(\d{2})([^\d\n]{1,14})(\d{1,2}):(\d{2})(`?\s*)(?:\(\*\*|\*\*\()\s*(?:\d+\s*h\s*)?\d+\s*['’′]\s*(?:\*\*\)|\)\*\*)/;
function readTTLog(s) {
  const m = String(s || "").match(TT_LOG_RE);
  if (!m) return null;
  const from = +m[2] * 60 + +m[3];
  const to = +m[5] * 60 + +m[6];
  const mins = minutesIn(m[0], ANY_ELAPSED_RE);
  if (from >= 1440 || to >= 1440 || !mins) return null;
  return { mins, from, to, raw: `\`${hhmm(from)}\` - \`${hhmm(to)}\` (**${mins}'**)`, words: s.replace(m[0], " ") };
}
/* The same line with other times, otherwise as it was. */
const withTTTimes = (s, from, to) => s.replace(TT_LOG_RE, (_, a, h, m, sep, h2, m2, end) => `${a}${hhmm(from)}${sep}${hhmm(to)}${end}(**${spanMin(from, to)}'**)`);
const isDayPlanHead = (s) => DAY_PLANS.some((h) => s.trim() === h || s.trim().startsWith(`${h} #[[`));
/* The task a line is, or refers to. */
function taskOnLine(uid, s) {
  if (BOX_RE.test(s)) return uid;
  const ref = (s.match(REF_RE) || [])[1];
  return ref && BOX_RE.test(getString(ref) || "") ? ref : null;
}
/* In a shared graph, only what you wrote. */
function onlyMine(uids) {
  const me = labsOn("collab") && window.roamAlphaAPI.user?.uid?.();
  if (!me || !uids.length) return uids;
  const by = Object.fromEntries(q("[:find ?lu ?cu :in $ [?lu ...] :where [?b :block/uid ?lu] [?b :create/user ?u] [?u :user/uid ?cu]]", uids));
  return uids.filter((u) => !by[u] || by[u] === me);
}
/* Logs tied to a task, on every daily note: { taskUid: [{uid, raw, date, from, to, mins}] }. It reads the whole graph, so
 * it's kept through ordinary changes in the planner, and read again after an edit in Roam, on opening, or after five minutes. */
let ttTied = null;
function tiedLogs() {
  if (ttTied && Date.now() - ttTied.at < SNAP_MAX_AGE) return ttTied.by;
  const logs = {};
  const rows = q(`[:find ?lu ?ls ?lt :where [?b :block/string ?ls] [(clojure.string/includes? ?ls "**")] [?b :block/uid ?lu] [?b :block/page ?p] [?p :node/title ?lt]]`);
  for (const [uid, raw, title] of rows) {
    const log = readTTLog(raw);
    const date = log && titleToDate(title);
    if (date) logs[uid] = { uid, raw, date, from: log.from, to: log.to, mins: log.mins };
  }
  // The day plan's own logs count there already, so there's no need to look at what they're under.
  for (const p of Object.values(getDayPlans())) for (const s of p.sections) for (const e of s.entries) for (const x of e.sessions) delete logs[x.uid];
  const above = {};
  if (Object.keys(logs).length)
    for (const [uid, pu, ps] of q("[:find ?lu ?pu ?ps :in $ [?lu ...] :where [?b :block/uid ?lu] [?b :block/parents ?p] [?p :block/uid ?pu] [?p :block/string ?ps]]", Object.keys(logs))) (above[uid] = above[uid] || {})[pu] = ps;
  const found = [];
  for (const x of Object.values(logs)) {
    const up = above[x.uid] || {};
    if (Object.values(up).some(isDayPlanHead)) continue;
    let task = taskOnLine(x.uid, x.raw);
    if (!task) {
      const tasks = Object.entries(up).map(([u, s]) => [u, taskOnLine(u, s)]).filter(([, t]) => t);
      if (tasks.length < 2) task = tasks[0]?.[1];
      else for (let u = parentOf(x.uid)?.parent; u && !task; u = parentOf(u)?.parent) task = tasks.find(([v]) => v === u)?.[1];
    }
    if (task) found.push([task, x]);
  }
  const mine = new Set(onlyMine(found.map(([, x]) => x.uid)));
  const by = {};
  for (const [t, x] of found) if (mine.has(x.uid)) (by[t] = by[t] || []).push(x);
  ttTied = { at: Date.now(), by };
  return by;
}
/* The project a line names: a link or tag, or its name in plain words, as Time Tracker matches its categories (which
 * mirror these). The deepest one, then the longest name. */
function nodeNamedIn(tree, refs, words) {
  const linked = resolveNode(tree, null, refs.map((x) => x.toLowerCase()), null);
  if (linked) return linked;
  const text = plain(words).toLowerCase();
  let best = null;
  for (const n of Object.values(tree.nodes)) {
    const name = n.title.toLowerCase();
    if (name.length < 2 || !text.includes(name) || (best && (n.depth < best.depth || (n.depth === best.depth && name.length <= best.title.length)))) continue;
    if (new RegExp(`(?<![\\p{L}\\p{N}])${reEsc(name)}(?![\\p{L}\\p{N}])`, "u").test(text)) best = n;
  }
  return best;
}
/* What a log is for: the nearest of its own line and the lines above it that says. A line can be a task, refer to one, or
 * name a project. Null: it's in a day plan, which is counted on its own. */
function ttLogFacts(uid, words, snap, org) {
  const f = { node: null, own: [], around: [], raw: words, task: null };
  for (let u = uid, s = words, first = true; u; first = false) {
    if (!first) {
      s = getString(u);
      if (s == null) break; // the page
      if (isDayPlanHead(s)) return null;
    }
    const tags = lineTags(s);
    if (first) f.own = tags;
    else f.around.push(...tags);
    const t = !f.task && taskOnLine(u, s);
    if (t) {
      f.task = t;
      const tf = taskFacts(t, snap, org);
      if (!f.node) f.node = tf.node;
      f.own = [...new Set([...f.own, ...tf.own])];
      f.around.push(...tf.around);
    }
    if (!f.node && org.tree) f.node = nodeNamedIn(org.tree, blockInfo(u, snap)?.refs || [], s);
    u = parentOf(u)?.parent;
  }
  for (let n = f.node; n; n = n.parent) f.around.push(...lineTags(n.raw));
  return f;
}
/* The logs on these days' notes: [{date, sec, e, facts}], like a day plan's entries. Kept with the snapshot. */
function ttLogs(from, to, snap, org) {
  const seen = (snap.ttLogs = snap.ttLogs || {});
  const need = {};
  for (let d = from; d <= to && d <= today(); d = addDays(d, 1)) if (!seen[ymd(d)]) need[dayUid(d)] = d;
  if (Object.keys(need).length) {
    for (const d of Object.values(need)) seen[ymd(d)] = [];
    const rows = q(
      `[:find ?pgu ?u ?s :in $ [?pgu ...] :where [?pg :block/uid ?pgu] [?b :block/page ?pg] [?b :block/string ?s]
        [(clojure.string/includes? ?s "**")] [?b :block/uid ?u]]`,
      Object.keys(need)
    );
    const mine = new Set(onlyMine(rows.filter(([, , s]) => readTTLog(s)).map(([, u]) => u)));
    for (const [pgu, uid, s] of rows) {
      const log = readTTLog(s);
      if (!log || !mine.has(uid)) continue;
      const facts = ttLogFacts(uid, log.words, snap, org);
      if (!facts) continue;
      const e = { uid, raw: "", taskUid: facts.task, minutes: log.mins, open: null, sessions: [{ uid, raw: log.raw }] };
      seen[ymd(need[pgu])].push({ date: need[pgu], sec: { name: "", start: null, end: null }, e, facts });
    }
  }
  const out = [];
  for (let d = from; d <= to && d <= today(); d = addDays(d, 1)) out.push(...(seen[ymd(d)] || []));
  return out;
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
        // A running timer counts on its day: today, or yesterday if it was started before midnight.
        const mins = entryMinutes(e, until, sameDay(p.date, t0) || sameDay(p.date, addDays(t0, -1)));
        if (mins > 0) items.push({ date: p.date, sec: s, e, mins });
      }
  }
  for (const x of ttLogs(range.from, range.cutoff && range.cutoff.date < range.to ? range.cutoff.date : range.to, snap, org)) {
    const until = range.cutoff && sameDay(x.date, range.cutoff.date) && !sameDay(x.date, t0) ? range.cutoff.min : null;
    const mins = entryMinutes(x.e, until, false);
    if (mins > 0) items.push({ ...x, mins });
  }
  const out = { total: 0, byNode: {}, none: 0, byDay: {}, blockTracked: {}, offplan: {}, items, tags: {}, tagsAround: {} };
  const rootKey = (n) => {
    while (n && n.parent) n = n.parent;
    return n ? n.uid : "none";
  };
  for (const it of items) {
    const f = it.facts || (it.e.taskUid ? taskFacts(it.e.taskUid, snap, org) : projectFacts(it.e.project, org));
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
  // Time planned in timed blocks, so far. A kind of block with nothing tracked in this period isn't counted (listed instead).
  const timed = new Set(Object.keys(out.blockTracked));
  out.untimed = {};
  out.planned = {};
  for (const p of Object.values(snap.plans)) {
    if (p.date < range.from || p.date > range.to || p.date > t0) continue;
    for (const s of p.sections) {
      if (s.start == null) continue;
      let len = s.end - s.start;
      if (sameDay(p.date, t0) && range.cutoff) len = Math.max(0, Math.min(s.end, nowMin) - s.start);
      if (len <= 0) continue;
      const bk = colorKey(s.name);
      const to = timed.has(bk) ? out.planned : out.untimed;
      (to[bk] = to[bk] || { name: s.name, mins: 0 }).mins += len;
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
    const f = taskFacts(u, snap, org);
    if (f.done && f.estimate && snap.minutes[u]) out.estTasks.push({ uid: u, est: f.estimate, actual: snap.minutes[u], tags: f.own });
  }
  return out;
}
/* How finished tasks did against their estimates: xs = [{est, actual}]. Everything is a ratio: 1 = right on, 2 = took twice as long.
 * avg: each task's own ratio, averaged (so a short task counts as much as a long one). all: the tasks' time added up, against
 * their estimates added up. skewed: the average needs explaining, and without: what it'd be without the tasks in `off`. That's when
 * (a) tasks far from the rest are under a tenth of the time but move the average by 0.2 or more, or (b) avg and all are 0.3 or more apart. */
const estRatio = (x) => x.actual / x.est;
function estSummary(xs) {
  const sum = (ys, f) => ys.reduce((n, x) => n + f(x), 0);
  const mean = (ys) => sum(ys, estRatio) / ys.length;
  const est = sum(xs, (x) => x.est);
  const actual = sum(xs, (x) => x.actual);
  const out = { avg: mean(xs), all: actual / est, est, actual, skewed: false, off: [], without: null };
  if (xs.length < 2) return out;
  const mid = xs.map(estRatio).sort((a, b) => a - b)[xs.length >> 1];
  const far = xs.length < 3 ? [] : xs.filter((x) => estRatio(x) >= mid * 2 || estRatio(x) <= mid / 2);
  if (far.length && sum(far, (x) => x.actual) < actual * 0.1) {
    const rest = mean(xs.filter((x) => !far.includes(x)));
    if (Math.abs(out.avg - rest) >= 0.2) return { ...out, skewed: true, off: far, without: rest };
  }
  if (Math.abs(out.avg - out.all) < 0.3) return out;
  if (xs.length < 3) return { ...out, skewed: true };
  // The one task that pulls the average away the most.
  const one = xs.map((x) => ({ x, w: mean(xs.filter((y) => y !== x)) })).sort((a, b) => Math.abs(out.avg - b.w) - Math.abs(out.avg - a.w))[0];
  return { ...out, skewed: true, off: [one.x], without: one.w };
}
/* Minutes tracked in each hour of the day, by category: from the start and end times of each session. */
function byHour(items) {
  const hours = [...Array(24)].map(() => ({}));
  for (const it of items) {
    let k = it.facts.node;
    while (k && k.parent) k = k.parent;
    k = k ? k.uid : "none";
    for (const x of it.e.sessions) {
      const t = logTimes(x.raw);
      if (!t) continue;
      let a = t.from;
      let len = t.to != null ? logMinutes(x.raw) : openMinutes(x);
      while (len > 0) {
        const h = Math.floor(a / 60) % 24;
        const step = Math.min(len, 60 - (a % 60));
        hours[h][k] = (hours[h][k] || 0) + step;
        a += step;
        len -= step;
      }
    }
  }
  return hours;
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
  const prevName = st.kind === "custom" ? "the period before" : live ? { day: "yesterday", week: "last week", month: "last month", quarter: "last quarter" }[st.kind] : `the ${st.kind} before`;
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
  filter: `<svg viewBox="0 0 24 24" class="rp-ico"><path d="M4 6.5h16M7 12h10M10 17.5h4"/></svg>`,
  cal: `<svg viewBox="0 0 24 24" class="rp-ico"><rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>`,
  page: `<svg viewBox="0 0 24 24" class="rp-ico"><path d="M6 3.5h8l4 4v13H6z"/><path d="M14 3.5v4h4"/></svg>`,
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
  if (task && task.due && !task.done) {
    const d = task.due;
    const cls = d < t ? "rp-overdue" : sameDay(d, t) ? "rp-duetoday" : "";
    out.push(`<span class="rp-chip rp-due ${cls}" title="Due">Due ${esc(shortDate(d))}</span>`);
  }
  if (task) {
    const dates = (task.done ? [] : snap.planned[task.uid] || []).filter((d) => d >= t && !sameDay(d, skipDate)).sort((a, b) => a - b);
    for (const d of dates.slice(0, 3)) out.push(`<span class="rp-chip rp-plan" title="Planned for">▸ ${esc(shortDate(d))}</span>`);
    const m = snap.minutes[task.uid];
    if (task.estimate) out.push(`<span class="rp-chip rp-est ${m > task.estimate ? "rp-estover" : ""}" title="Estimate${m ? `: ${fmtDur(m)} tracked so far` : ""}">~${estText(task.estimate)}</span>`);
    if (m) out.push(`${planUntagged() ? `<button class="rp-chip rp-tracked" data-act="times" title="Edit tracked time">⏱ ${fmtMin(m)}</button>` : `<span class="rp-chip rp-tracked" title="Time tracked">⏱ ${fmtMin(m)}</span>`}`);
  }
  for (const f of ADDONS.chips) out.push(f(task, snap));
  return out.join("") + extra;
}

/* opts: {entry, kind:"day"|"pool"|"", poolTitle, timer, compact, actions:[...] | "plan", showPage, chip, drag: false = can't be dragged} */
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
      : `<button class="rp-timer" data-act="start" title="Start timer\nShift-click if you forgot to">▶</button>`;
  // A finished task isn't in the task list, but its card still says where it lives, how long it took and what's under it.
  const shown = task || (done ? { uid: taskUid, raw, done, estimate: parseEstimate(raw) } : null);
  const page = opts.showPage && task ? `<span class="rp-page">${esc(task.page)}</span>` : "";
  // Notes and subtasks under the task; click to see the task in its context.
  let k = snap.kids && snap.kids[taskUid];
  if (!k && done) {
    const kids = {};
    for (const c of childrenOf(taskUid)) countKid(kids, taskUid, c.string);
    k = kids[taskUid];
  }
  const ctx = k && (k.notes || k.subs)
    ? `<button class="rp-ctxbtn" data-act="context" title="Show notes and context">${k.notes ? `${ICON.note}${k.notes > 1 ? k.notes : ""}` : ""}${k.subs ? `<span class="rp-subs">☑ ${k.done}/${k.subs}</span>` : ""}</button>`
    : "";
  const chips = chipsFor(shown, snap, e && e.date, opts.chip || "");
  // Breadcrumbs on planned cards (Months, Weeks, Days, Today), never in the Master list.
  const crumbs = opts.crumbs ?? (shown && !opts.noCrumbs && (opts.kind === "pool" || opts.kind === "day") ? crumbsFor(shown, snap) : "");
  return `<div class="rp-card ${done ? "rp-done" : ""} ${crumbs ? "rp-hascrumb" : ""} ${opts.compact ? "rp-compact" : ""} ${opts.dim ? "rp-dim" : ""} ${timer ? "rp-hastimer" : ""} ${opts.cls || ""}" draggable="${opts.drag !== false}"
      data-task="${esc(taskUid)}" data-entry="${esc(e ? e.uid : "")}" data-kind="${esc(opts.kind || "")}"
      data-pool="${esc(opts.poolTitle || "")}" data-sessions="${e && e.sessions && e.sessions.length ? 1 : 0}" ${opts.attrs || ""}>
    ${crumbs}<input type="checkbox" class="rp-check" data-act="check" ${done ? "checked" : ""} aria-label="Done">
    <div class="rp-main"><div class="rp-text">${esc(text)}${tags && tags.length ? tagChips(tags) : ""}</div>${page || chips || ctx ? `<div class="rp-meta">${page}${chips}${ctx}</div>` : ""}</div>
    ${actionHtml ? `<div class="rp-actions">${actionHtml}</div>` : ""}${timer}
  </div>`;
}

/* Where a task lives on the Projects page: its project › milestone, or with "Full path" its category too. */
const crumbMode = () => setting("breadcrumbs", "Project");
/* The sidebar's plans always gather tasks under their project, even with breadcrumbs off. */
const sideCrumbMode = () => (crumbMode() === "Off" ? "Project" : crumbMode());
function crumbPath(task, snap, mode = crumbMode()) {
  if (mode === "Off") return null;
  const full = snap.full || snap; // a task on your plan can be in someone else's project
  const org = organize(full);
  return crumbPathOf(task.done ? taskFacts(task.uid, full, org).node : org.nodeOf[task.uid], mode);
}
function crumbPathOf(n, mode = crumbMode()) {
  if (mode === "Off" || !n) return null;
  const path = [];
  for (let x = n; x; x = x.parent) if (mode === "Full path" || x.type !== "category") path.unshift(x.label);
  // A task filed straight under a category (no project) shows the category rather than nothing.
  if (!path.length) path.push(n.label);
  return path;
}
/* Above a planned project or milestone: what it sits under. Full path shows every level; Project shows a milestone's
   project (a project's own name is already its card's title). */
function nodeCrumbPath(node, mode = crumbMode()) {
  if (mode === "Off" || !node) return null;
  const path = [];
  for (let x = node.parent; x; x = x.parent) if (mode === "Full path" || x.type !== "category") path.unshift(x.label);
  return path.length ? path : null;
}
const crumbsFor = (task, snap) => crumbsHtml(crumbPath(task, snap));
function crumbsHtml(path) {
  if (!path) return "";
  return `<div class="rp-crumbs" title="${esc(path.join(" › "))}">${path.map(esc).join('<i>›</i>')}</div>`;
}

/* A project's or milestone's open tasks that count toward the plan you're looking at: all of them, or, in a shared
 * graph, those of the person whose plan it is. */
const planTasks = (node, snap) => nodeTasks(node).filter((t) => ADDONS.planTask.every((f) => f(t, snap)));
/* The estimates of some tasks added up, and how many of them have none. */
function sumEst(tasks) {
  const est = { mins: 0, missing: 0 };
  for (const t of tasks) {
    if (t.estimate) est.mins += t.estimate;
    else est.missing++;
  }
  return est;
}
/* "~1h30", or "~1h30+" when some tasks have no estimate (the total is at least that). Nothing when none has one. */
const estTotal = (est) => (est.mins ? `~${fmtMin(est.mins)}${est.missing ? "+" : ""}` : "");
const estMissing = (est) => (est.missing ? `${est.missing} task${est.missing === 1 ? " has" : "s have"} no estimate` : "");
const estTip = (est, what) => esc(`${what}${est.missing ? ` (${estMissing(est)})` : ""}`);
const estSpan = (est) => (est.mins ? `<span class="rp-estsum" title="${estTip(est, "Estimated time of these open tasks")}">${estTotal(est)}</span>` : "");

const planMark = (node, snap, card) => ADDONS.planMark.map((f) => f(node, snap, card) || "").join("");
/* A planned project: a draggable chip that expands to its open tasks. */
function projectCard(title, snap, opts = {}) {
  const org = organize(snap);
  const node = nodeByTitle(org, title);
  const tasks = node ? nodeTasks(node) : [];
  const key = `p:${opts.poolTitle || ""}:${title}`;
  const open = opts.expand ?? ui.open[key] ?? !!opts.openByDefault;
  const e = opts.entry;
  const taskCards = (list) => list.map((t) => card(t.uid, snap, { compact: true, actions: opts.taskActions || ["open"], chip: opts.chipFor ? opts.chipFor(t) : "", dim: opts.dimTask ? opts.dimTask(t.uid) : false })).join("");
  // With its milestones (planning weeks from a month: This month and the Month plan column): each can be dragged onto a week, with its tasks under it.
  const inside = (n) => `${taskCards(n.tasks)}${n.children.filter((c) => !c.done && (nodeTasks(c).length || ADDONS.planNode.every((f) => f(c)))).map(milestone).join("")}`;
  const milestone = (n) => {
    const its = nodeTasks(n);
    const dim = opts.dimProject(n.title) || (its.length > 0 && its.every((t) => opts.dimTask(t.uid)));
    const under = inside(n);
    return `<div class="rp-tnode"><div class="rp-trow ${dim ? "rp-dim" : ""}" draggable="true" data-project="${esc(n.title)}">${nodeIco(n)}${planMark(n, snap)}<span class="rp-plabel" title="${esc(n.label)}">${esc(n.label)}</span>${nodeDueChip(n, true)}</div>${under ? `<div class="rp-tbody">${under}</div>` : ""}</div>`;
  };
  const body = open ? `<div class="rp-pbody">${(opts.dimProject && node ? inside(node) : taskCards(tasks)) || `<div class="rp-empty">No open tasks.</div>`}</div>` : "";
  const time = e && e.hours ? `<span class="rp-chip rp-est" title="Hours set aside for it in this plan">~${fmtMin(e.hours)}</span>` : opts.totals && node ? estSpan(sumEst(planTasks(node, snap))) : "";
  const npath = opts.kind === "pool" || opts.kind === "day" ? nodeCrumbPath(node, opts.totals ? sideCrumbMode() : undefined) : null;
  return `<div class="rp-proj ${open ? "rp-open" : ""} ${opts.dim ? "rp-dim" : ""}" draggable="true" data-project="${esc(title)}" data-entry="${esc(e ? e.uid : "")}"
      data-kind="${esc(opts.kind || "")}" data-pool="${esc(opts.poolTitle || "")}">
    ${npath ? `<div class="rp-crumbs rp-pcrumbs" title="${esc(npath.join(" › "))}">${npath.map(esc).join("<i>›</i>")}</div>` : ""}<div class="rp-phead ${opts.totals ? "rp-ptotals" : ""}">${opts.expand === undefined ? `<button class="rp-tog" data-toggleopen="${esc(key)}" data-isopen="${open ? 1 : ""}" title="Show tasks">${ICON.chev}</button>` : ""}
      ${node ? nodeIco(node) + planMark(node, snap, opts.kind === "pool") : ICON.flag}<span class="rp-plabel">${esc(node ? node.label : title)}</span>${opts.totals ? time : ""}${node ? nodeDueChip(node) : ""}${opts.totals ? "" : time}<span class="rp-count">${tasks.length}</span>
      ${e ? `<span class="rp-pacts">${node && opts.totals ? goBtn(node, snap) : ""}<button class="rp-act rp-iact" data-act="nodectx" data-node="${esc(node ? node.uid : "")}" title="Context" aria-label="Context">${ICON.outline}</button>${node ? `<button class="rp-act rp-iact rp-kebab" data-act="nodemenu" data-node="${esc(node.uid)}" title="Type, color, icon, goal, due date" aria-label="Type, color, icon, goal, due date">${ICON.dots}</button>` : ""}${ibtn("remove", "x", "Remove from this plan")}</span>` : ""}</div>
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
    // An open task is in the task list; only the others need a look at the block (done, or gone).
    if (e.taskUid) return !covered(e.taskUid) && (!!snap.taskMap[e.taskUid] || !taskFacts(e.taskUid, snap, org).done);
    if (!hideFinishedOn()) return true;
    return !nodeOver(nodeByTitle(org, e.project));
  });
}
/* Estimated time of everything on a plan. Hours set aside for a project or milestone stand for all of its tasks, and a
 * task planned more than once (its project and its milestone) counts once. */
function planEst(title, snap) {
  const org = organize(snap);
  const seen = new Set();
  const tasks = [];
  let setAside = 0;
  const items = planPool(snap, title).map((e) => {
    const node = e.taskUid ? null : nodeByTitle(org, e.project);
    return { hours: e.hours, tasks: e.taskUid ? [snap.taskMap[e.taskUid]].filter(Boolean) : node ? planTasks(node, snap) : [] };
  });
  for (const x of items.filter((i) => i.hours)) {
    setAside += x.hours;
    x.tasks.forEach((t) => seen.add(t.uid));
  }
  for (const t of items.flatMap((x) => x.tasks)) {
    if (seen.has(t.uid)) continue;
    seen.add(t.uid);
    tasks.push(t);
  }
  const est = sumEst(tasks);
  return { mins: est.mins + setAside, missing: est.missing };
}
/* "• 1 project, 2 milestones, 5 tasks" after a plan's name; tasks are the ones planned on their own. */
function planCounts(items, snap) {
  const org = organize(snap);
  const n = { category: 0, project: 0, milestone: 0, task: 0 };
  for (const e of items) {
    const type = e.taskUid ? "task" : (nodeByTitle(org, e.project) || {}).type;
    n[type in n ? type : "project"]++;
  }
  const plural = { category: "categories", project: "projects", milestone: "milestones", task: "tasks" };
  const txt = Object.keys(n).filter((k) => n[k]).map((k) => `${n[k]} ${n[k] === 1 ? k : plural[k]}`).join(", ");
  return txt ? `<span class="rp-count rp-plancount">• ${txt}</span>` : "";
}
/* The plan's total, pinned under the sidebar's list. */
function planFoot(view, snap) {
  const t = today();
  let title, when;
  if (view === "weeks") {
    const m = ui.planMonth || new Date(ui.date.getFullYear(), ui.date.getMonth(), 1);
    title = monthTitle(m);
    when = title === monthTitle(t) ? "this month" : `for ${MONTHS[m.getMonth()]}`;
  } else {
    title = weekTitle(ui.date);
    when = title === weekTitle(t) ? "this week" : `for week ${weekNum(weekStartOf(ui.date))}`;
  }
  const est = planEst(title, snap);
  return est.mins ? `<div class="rp-planfoot" title="${estTip(est, "Estimated time of the open tasks on this plan")}"><span>Estimated ${when}</span><b>${estTotal(est)}</b></div>` : "";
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
    (e) => projectCard(e.project, snap, { entry: e, kind: "pool", poolTitle: title, taskActions: extra.taskActions, openByDefault: plannedInside(snap, title, e.project).length > 0, dimTask: extra.stage?.task, dimProject: extra.stage?.project })
  );
}
/* A plan's cards. With breadcrumbs on (and always in the sidebar, which asks for totals), tasks that live in the same
 * place share one breadcrumb, with them under it. */
function poolCards(items, snap, taskCard, projCard, totals) {
  const groups = [];
  const byPath = {};
  for (const e of items) {
    if (!e.taskUid) {
      groups.push({ proj: e });
      continue;
    }
    const task = snap.taskMap[e.taskUid];
    const path = task ? crumbPath(task, snap, totals ? sideCrumbMode() : undefined) : null;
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
        ? `<div class="rp-crumbgroup"><div class="rp-crumbs rp-crumbhead" title="${esc(g.path.join(" › "))}">${g.path.map(esc).join("<i>›</i>")}${totals ? estSpan(sumEst(g.items.map((e) => snap.taskMap[e.taskUid]).filter(Boolean))) : ""}</div>${g.items.map((e) => taskCard(e, { noCrumbs: true })).join("")}</div>`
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
  return sections.map((s) => sectionZone(s, date, snap, compact, real)).join("");
}
/* A project on a day: like a task's card, with its icon where a task has a checkbox. */
function dayProjectCard(e, snap, compact) {
  const node = nodeByTitle(organize(snap), e.project);
  const mine = planUntagged();
  const path = nodeCrumbPath(node);
  const chip = (act, cls, title, text) => (mine ? `<button class="rp-chip ${cls}" data-act="${act}" title="${title}">${text}</button>` : `<span class="rp-chip ${cls}">${text}</span>`);
  const chips = `${e.hours ? chip("aside", `rp-est ${e.minutes > e.hours ? "rp-estover" : ""}`, "Time set aside", `~${estText(e.hours)}`) : ""}${e.minutes ? chip("times", "rp-tracked", "Edit tracked time", `⏱ ${fmtMin(e.minutes)}`) : ""}`;
  const timer = compact || !mine ? "" : e.open ? `<button class="rp-timer rp-running" data-act="stop" title="Stop timer">■ ${openMinutes(e.open)}m</button>` : `<button class="rp-timer" data-act="start" title="Start timer\nShift-click if you forgot to">▶</button>`;
  const acts = !mine ? "" : `${e.hours || compact ? "" : tbtn("aside", "Set aside time", "")}${ibtn("remove", "x", "Remove from this day")}`;
  return `<div class="rp-card rp-dproj ${path ? "rp-hascrumb" : ""} ${compact ? "rp-compact" : ""} ${timer ? "rp-hastimer" : ""}" draggable="${mine}" data-project="${esc(e.project)}" data-entry="${esc(e.uid)}" data-kind="day" data-pool="" data-hours="${e.hours || ""}" data-sessions="${e.sessions.length ? 1 : 0}">
    ${crumbsHtml(path)}<span class="rp-dpico">${node ? nodeIco(node) : ICON.flag}</span>
    <div class="rp-main"><div class="rp-dpname">${esc(node ? node.label : e.project)}</div>${chips ? `<div class="rp-meta">${chips}</div>` : ""}</div>
    ${acts ? `<div class="rp-actions">${acts}</div>` : ""}${timer}</div>`;
}
/* ▶ on a category, project or milestone in Today's sidebar, while you point at it. (Elsewhere it's in the ⋯ menu.) */
function goBtn(n, snap) {
  if (ui.view !== "day" || !planUntagged()) return "";
  const run = snap?.running;
  const on = run && sameProject(run, n.title);
  return `<button class="rp-timer rp-go ${on ? "rp-running" : ""}" data-act="${on ? "nodestop" : "nodestart"}" data-node="${esc(n.uid)}" title="${on ? "Stop timer" : `Start a timer on this ${n.type}`}">${on ? `■ ${openMinutes(run.open)}m` : "▶"}</button>`;
}
function sectionZone(s, date, snap, compact, real) {
  const inner = s.entries
    .filter((e) => e.taskUid || e.project)
    .map((e) =>
      e.project ? dayProjectCard(e, snap, compact) : card(e.taskUid, snap, { entry: e, kind: "day", timer: !compact && planUntagged(), compact, actions: compact ? "plan" : ["tomorrow", "remove", "open"] })
    )
    .join("") +
    (compact ? "" : `<textarea rows="1" class="rp-add rp-secadd" data-day="${ymd(date)}" data-sec="${esc(s.label)}" placeholder="${esc(taskHint("+ Add a task", { short: true }))}"></textarea>`);
  const mins = s.entries.reduce((n, e) => n + (e.minutes || 0), 0);
  const est = entriesEst(s.entries, snap);
  const len = s.start != null ? Math.max(0, s.end - s.start) : null;
  const estHtml = est.mins
    ? `<span class="rp-estsum ${len != null && est.mins > len ? "rp-estover" : ""}" title="${estTip(est, `Estimated time of the open tasks in this block${len != null ? ", against the block's length" : ""}`)}">${estTotal(est)}${len != null ? ` of ${fmtMin(len)}` : ""}</span>`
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
}

/* Estimated minutes of the open tasks among these entries (a day's block, a whole day), with the time set aside for
 * projects, and how many tasks have none. */
function entriesEst(entries, snap) {
  const tasks = entries.map((e) => e.taskUid && snap.taskMap[e.taskUid]).filter(Boolean);
  const aside = entries.reduce((n, e) => n + (e.project && e.hours ? e.hours : 0), 0);
  return { mins: sumEst(tasks).mins + aside, missing: sumEst(new Set(tasks)).missing };
}
/* A day's estimated work against the time in its timed blocks. */
function dayLoad(date, snap) {
  const plan = snap.plans[ymd(date)];
  if (!plan) return { est: { mins: 0, missing: 0 }, blocks: 0 };
  return {
    est: entriesEst(plan.sections.flatMap((s) => s.entries), snap),
    blocks: plan.sections.reduce((n, s) => n + (s.start != null ? Math.max(0, s.end - s.start) : 0), 0),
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
  const org = organize(snap);
  // A task in a project that's planned ahead is taken care of too.
  const viaProject = (x) => {
    for (let n = org.nodeOf[x.uid]; n; n = n.parent) if (plannedAhead(snap).has(`p:${n.title.toLowerCase()}`)) return true;
    return false;
  };
  const g = { overdue: [], today: [], soon: [], later: [], nodue: [], stale: [] };
  for (const x of list) {
    if (x.due) {
      const diff = Math.round((x.due - t) / DAY_MS);
      g[diff < 0 ? "overdue" : diff === 0 ? "today" : diff <= 7 ? "soon" : "later"].push(x);
    } else if (isStale(x, snap) && !viaProject(x)) g.stale.push(x);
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
        <span class="rp-plabel">${esc(n.label)}</span>${nodeDueChip(n)}<span class="rp-count">${n.count || ""}</span>${goBtn(n, snap)}</div>${inner}</div>`;
  };
  const inboxOpen = ui.open["s:inbox"];
  const inbox = `<div class="rp-tnode"><div class="rp-trow rp-zone" data-kind="smart" data-smart="inbox">
      <button class="rp-tog ${inboxOpen ? "rp-down" : ""}" data-toggleopen="s:inbox">${ICON.chev}</button>${ICON.inbox}<span class="rp-plabel">Inbox</span><span class="rp-count">${org.inbox.length || ""}</span></div>
      ${inboxOpen ? `<div class="rp-tbody">${org.inbox.map((t) => card(t.uid, snap, { compact: true, actions, dim: stage.task(t.uid) })).join("")}</div>` : ""}</div>`;
  return search + `<div class="rp-hintline">Drag a project, milestone or task into the plan.</div>` + inbox + org.tree.roots.filter((n) => !n.done).map(nodeTree).join("");
}

/* ‹ Planned for December › */
const monthPager = (label, m) => `<div class="rp-pernav"><button class="rp-pill rp-icon rp-tiny" data-planmonth="-1">‹</button><span>${label} <b>${MONTHS[m.getMonth()]}</b></span><button class="rp-pill rp-icon rp-tiny" data-planmonth="1">›</button></div>`;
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
      (e) => projectCard(e.project, snap, { entry: e, kind: "pool", poolTitle: title, expand: true, totals: true, dim: stage.project(e.project), dimTask: stage.task, dimProject: stage.project }),
      true
    );
    return `${monthPager("Planned for", m)}
      ${zone({ kind: "pool", title }, "Month plan", body, planCounts(items, snap), "rp-flat")}`;
  }
  const ws = weekStartOf(ui.date);
  const title = weekTitle(ws);
  const items = planPool(snap, title);
  const body = poolCards(
    items,
    snap,
    (e, o) => card(e.taskUid, snap, { entry: e, kind: "pool", poolTitle: title, compact: true, actions: "plan", dim: stage.task(e.taskUid), ...o }),
    (e) => projectCard(e.project, snap, { entry: e, kind: "pool", poolTitle: title, expand: true, totals: true, taskActions: ["today", "tomorrow", "open"], dim: stage.project(e.project), dimTask: stage.task }),
      true
  );
  let out = zone({ kind: "pool", title }, `Week ${weekNum(ws)} plan`, body, planCounts(items, snap), "rp-flat");
  return out;
}
/* Tasks whose plan is over and that aren't done: [{ task, level, start, end }], the latest first, by the last day, week or month
 * each was planned for. Planning it again takes it off: for today or later, for this week or later if that was a week or month
 * (or a day before it), and so on. Still being on the month's plan doesn't, for a week in it that has passed. Someday isn't left
 * behind: you decided. */
function leftBehind(snap) {
  if (snap.leftBehind) return snap.leftBehind;
  const t = today();
  const plans = {}; // task uid -> its plans, { level, start, end }
  const add = (uid, level, start, end) => (plans[uid] = plans[uid] || []).push({ level, start, end });
  for (const [uid, ds] of Object.entries(snap.planned)) for (const d of ds) add(uid, "day", d, d);
  for (const key of planKeys([t.getFullYear() - 1, ...planYears()])) for (const e of pool(snap, key)) if (e.taskUid) add(e.taskUid, isMonthPool(key) ? "month" : "week", keyStart(key), keyEnd(key));
  const out = [];
  for (const task of snap.tasks) {
    const mine = plans[task.uid];
    if (!mine || task.someday) continue;
    const last = mine.filter((p) => p.end < t).sort((a, b) => b.end - a.end || LEVEL[b.level] - LEVEL[a.level])[0];
    if (last && !mine.some((p) => p.end >= t && (LEVEL[p.level] >= LEVEL[last.level] || p.start > last.end))) out.push({ task, ...last });
  }
  return (snap.leftBehind = out.sort((a, b) => b.end - a.end));
}
function sideLeftBehind(snap) {
  const list = leftBehind(snap);
  if (!list.length) return `<div class="rp-empty">Nothing left behind. Everything you planned earlier is done or rescheduled.</div>`;
  const was = ({ level, start }) => (level === "day" ? shortDate(start) : level === "week" ? `week ${weekNum(start)}` : `${MONTHS[start.getMonth()]}${start.getFullYear() === today().getFullYear() ? "" : ` ${start.getFullYear()}`}`);
  const group = (name, xs, bulk, to) =>
    xs.length
      ? `<div class="rp-hintline">${name} <button class="rp-act rp-bulk" data-bulk="${bulk}">All → ${esc(to)}</button></div>` +
        xs.map((x) => card(x.task.uid, snap, { compact: true, actions: ["week", "someday", "open"], chip: `<span class="rp-chip rp-lb" ${x.level === "week" ? `title="${esc(weekRange(x.start))}"` : ""}>Was ${esc(was(x))}</span>` })).join("")
      : "";
  return (
    group("Planned for an earlier day", list.filter((x) => x.level === "day"), "carry", sameDay(ui.date, today()) ? "today" : shortDate(ui.date)) +
    group("Planned for an earlier week or month", list.filter((x) => x.level !== "day"), "carryweek", "this week")
  );
}

/* The plans you can see in Months or Weeks: twelve months, or the weeks of six. */
function stageTitles(view) {
  const d = ui.date;
  if (view === "months") return [...Array(12)].map((_, i) => monthTitle(new Date(d.getFullYear(), d.getMonth() - 1 + i, 1)));
  const titles = new Set();
  for (let ws = weekStartOf(new Date(d.getFullYear(), d.getMonth() - 1, 1)); ws <= new Date(d.getFullYear(), d.getMonth() + 4, 0); ws = addDays(ws, 7)) titles.add(weekTitle(ws));
  if (ui.planMonth) weekTitlesOfMonth(ui.planMonth).forEach((t) => titles.add(t));
  return [...titles];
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
  if (view === "months" || view === "weeks") return covered(poolKeys(snap, stageTitles(view)));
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
  const stage = stageFor(snap, view);
  for (const [k, a] of Object.entries(ADDONS.sideTabs)) {
    const n = tabs.includes(k) && a.count ? a.count(snap, view, stage) : 0;
    names[k] = `${a.label}${n ? ` <span class="rp-tabcount">${n}</span>` : ""}`;
  }
  const head = `<div class="rp-seg rp-seg-sm rp-sidetabs">${tabs.map((t) => `<button class="rp-pill ${t === tab ? "rp-on" : ""}" data-sidetab="${view}:${t}">${names[t]}</button>`).join("")}</div>`;
  const toTarget = view === "months" ? ["month", "due", "open"] : view === "weeks" ? ["week", "due", "open"] : ["today", "tomorrow", "due", "open"];
  const body = ADDONS.sideTabs[tab] ? ADDONS.sideTabs[tab].body(snap, view, stage) : tab === "planned" ? sidePlanned(snap, view, stage) : tab === "left" ? sideLeftBehind(snap) : tab === "projects" ? sideProjects(snap, toTarget, stage) : sideDue(snap, toTarget, stage);
  const finToggle = view === "months" || view === "weeks" ? `<label class="rp-toggle rp-sidefoot"><input type="checkbox" data-togglesetting="hideFinished" ${hideFinishedOn() ? "checked" : ""}> Hide finished projects and milestones</label>` : "";
  return `${head}<div class="rp-scroll" data-scroll="side-${view}-${tab}">${body}</div>${tab === "planned" ? planFoot(view, snap) : ""}${finToggle}`;
}

/* ---------------------------------------------------------- master columns */

/* A column's tasks, by due date and then newest; an add-on can group them (each item then has its group's heading). */
const taskItems = (tasks) => ADDONS.groupTasks.reduce((items, f) => f(items) || items, tasks.map((t) => ({ key: `t:${t.uid}`, type: "task", task: t })));
/* What a Master list column shows, without tasks being deleted right now. */
const columnItems = (org, key) => allColumnItems(org, key).filter((it) => !ui.deleting?.has(it.task?.uid));
function allColumnItems(org, key) {
  if (key === null) {
    const items = [{ key: "s:inbox", type: "smart" }];
    if (org.tree) org.tree.roots.filter((n) => !n.done).forEach((n) => items.push({ key: `n:${n.uid}`, type: "node", node: n }));
    items.push({ key: "s:someday", type: "smart" });
    if (org.triage.length) items.push({ key: "s:triage", type: "smart" });
    return items;
  }
  if (key.startsWith("s:")) return taskItems(org[key.slice(2)]);
  if (key.startsWith("n:")) {
    const n = org.tree.nodes[key.slice(2)];
    if (!n) return [];
    return [...n.children.filter((c) => !c.done).map((c) => ({ key: `n:${c.uid}`, type: "node", node: c })), ...taskItems(n.tasks)];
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
    <div class="rp-dbtns">${planUntagged() ? b("times", "Tracked time") : ""}${b("context", "Context")}${b("open", "Open in sidebar ↗")}${b("delete", "Delete…", "rp-danger")}<button class="rp-pill rp-tiny rp-dclose" data-popclose>Close</button></div>
  </div>`;
  }
  const path = [];
  for (let n = org.nodeOf[uid]; n; n = n.parent) path.unshift(n.label);
  const dTags = [];
  const dText = plain(task.raw, dTags);
  const btn = (a, label) => `<button class="rp-pill rp-tiny" data-act="${a}">${label}</button>`;
  return `<div class="rp-card rp-detail" data-task="${esc(uid)}" data-entry="" data-kind="" data-pool="" data-sessions="0">
    <div class="rp-dtitle"><input type="checkbox" class="rp-check" data-act="check"><span class="rp-dtext" title="Click to edit (type -- to add a note)">${esc(dText)}${tagChips(dTags)}</span><button class="rp-pill rp-tiny rp-dedit" data-act="edittitle" title="Edit the task's text">Edit</button></div>
    <dl class="rp-dl">
      <dt>Project</dt><dd>${esc(path.join(" › ") || (task.someday ? "Someday" : "Inbox"))} <button class="rp-link" data-act="move">Move…</button></dd>
      <dt>Written on</dt><dd>${esc(task.page)}</dd>
      ${ADDONS.detail.map((f) => f(task, snap)).join("")}
      <dt>Due</dt><dd>${task.due ? esc(shortDate(task.due)) : "—"} <button class="rp-link" data-act="due">${task.due ? "Change" : "Set"}</button></dd>
      <dt>Estimate</dt><dd>${task.estimate ? `~${esc(estText(task.estimate))}` : "—"} <button class="rp-link" data-act="estimate">${task.estimate ? "Change" : "Set"}</button></dd>
      <dt>Planned</dt><dd><button class="rp-planbtn" data-act="plancal" title="Plan for a day, week or month">${esc(planSummary(planState(uid, snap)))}</button></dd>
      ${snap.minutes[uid] || planUntagged() ? `<dt>Tracked</dt><dd>${snap.minutes[uid] ? fmtMin(snap.minutes[uid]) : "—"}${planUntagged() ? ` <button class="rp-link" data-act="times">${snap.minutes[uid] ? "Edit" : "Add"}</button>` : ""}</dd>` : ""}
      <dt>Notes</dt><dd class="rp-dnotes">${detailNotes(uid)}
    </dl>
    <div class="rp-dbtns">${btn("today", "Today")}${btn("tomorrow", "Tomorrow")}${btn("day", "Pick a day…")}${btn("week", "This week")}${btn("month", "This month")}
      ${task.someday ? btn("unsomeday", "Out of Someday") : btn("someday", "Someday")}${btn("context", "Context")}${btn("open", "Open in sidebar ↗")}
      <button class="rp-pill rp-tiny rp-danger" data-act="delete">Delete…</button><button class="rp-pill rp-tiny rp-dclose" data-popclose>Close</button></div>
  </div>`;
}
/* A task's notes in its details: the ones under it, with a box for another, then what you've written about it elsewhere
 * (see taskPlaces), newest first. Past NOTE_LINES lines of text, "Show more" shows the rest in place (see fitNotes), until
 * you leave the task (see render). While the box for adding notes is open, the ones you've added all show, by the box;
 * closing it brings the limit back. */
const NOTE_LINES = 8;
const NOTES_MAX = 60; // blocks read; there's no use for more in this space
const noteLine = (uid, s, depth = 0) =>
  `<div class="rp-dnote" data-note="${esc(uid)}" data-depth="${depth}" style="margin-left:${Math.min(depth, 5) * 16}px" title="Click to edit">${contextLine(s, "", true)}</div>`;
const noteKids = (uid) => childrenOf(uid).filter((c) => c.string.trim() && !isAttrLine(c.string) && !isTimerLog(c.string) && !onlyTime(c.string));
function noteRows(uid, depth = 0, out = [], max = NOTES_MAX) {
  for (const k of noteKids(uid)) {
    if (out.length >= max) break;
    out.push({ uid: k.uid, s: k.string, depth, top: depth ? out[out.length - 1].top : k.uid });
    noteRows(k.uid, depth + 1, out, max);
  }
  return out;
}
/* Nothing but tracked time (and references, as given): not a note. */
function onlyTime(s, uid) {
  const bare = (uid ? s.split(`((${uid}))`).join("") : s).replace(ANY_ELAPSED_RE, "").replace(/`[\d:\s–—-]*`/g, "").replace(TIME_RE, "").replace(TODO_RE, "").replace(DONE_RE, "");
  return !/[\p{L}\p{N}]/u.test(bare) && (!!uid || bare !== s);
}
/* Everywhere else a task is referenced with something written there: on a day's plan or anywhere on its page, on a project's
 * or a meeting's page. All count the same. Newest first: a daily page by its date, any other by when it was last added to.
 * Left out: references with nothing written there (they only plan it, or track time on it), and lists that aren't notes. */
function taskPlaces(uid, max = NOTES_MAX) {
  const refs = q(
    `[:find ?ruid ?rs ?pt :in $ ?u :where [?b :block/uid ?u] [?r :block/refs ?b] [?r :block/uid ?ruid] [?r :block/string ?rs]
      [?r :block/page ?pg] [?pg :node/title ?pt]]`,
    uid
  ).filter(([, s, page]) => page !== orderTitle() && page !== "Workspaces configuration" && !page.startsWith("roam/") && !isAttrLine(s));
  const seen = new Set(noteRows(uid, 0, [], Infinity).map((r) => r.uid)); // already there, under the task
  const out = [];
  for (const [ruid, s, page] of refs) {
    if (ruid === uid || seen.has(ruid)) continue;
    const notes = noteRows(ruid, 0, [], max);
    const says = !onlyTime(s, uid); // more than the reference itself
    const planPage = page.startsWith(`${prefix()}/`);
    if (!notes.length && !says) continue;
    out.push({ uid: ruid, s, says, notes, page, planPage, date: planPage ? null : titleToDate(page) });
  }
  const undated = out.filter((p) => !p.date).flatMap((p) => [p.uid, ...p.notes.map((r) => r.uid)]);
  const made = new Map(undated.length ? q(`[:find ?u ?ct :in $ [?u ...] :where [?b :block/uid ?u] [?b :create/time ?ct]]`, undated) : []);
  for (const p of out) p.at = p.date ? +p.date : Math.max(0, ...[p.uid, ...p.notes.map((r) => r.uid)].map((u) => made.get(u) || 0));
  // A reference inside another one's notes shows there.
  const inner = new Set(out.flatMap((p) => p.notes.map((r) => r.uid)));
  return out.filter((p) => !inner.has(p.uid)).sort((a, b) => b.at - a.at);
}
/* "Today", "Wed, Dec 2", or the page's name and when you last added to it. */
function placeLabel(p) {
  const day = (d) => (sameDay(d, today()) ? "Today" : `${shortDate(d)}${d.getFullYear() === today().getFullYear() ? "" : `, ${d.getFullYear()}`}`);
  if (p.date) return day(p.date);
  if (!p.planPage) return `${p.page}${p.at ? ` · ${day(new Date(p.at))}` : ""}`;
  const at = ancestors(p.uid).find((a) => a.string && !/^\w+ plan\b/.test(a.string)); // the week or month
  return at ? plain(at.string) : p.page;
}
/* Where it is, down to the block it's under: "Today › Day plan › Lunch". */
function placeCrumbs(p) {
  const label = placeLabel(p);
  // Your name on your own plan ("Day plan #[[Plans/…]]") says nothing here.
  const trail = ancestors(p.uid).slice(0, -1).reverse().map((a) => plain(a.string.replace(ownTag() || planTag(), "")));
  return [`<span class="rp-cwhen">${esc(label)}</span>`, ...trail.filter((x) => x && !label.startsWith(x)).map((x) => `<span class="rp-cstep">${esc(x)}</span>`)].join(' <span class="rp-sep">›</span> ');
}
/* A breadcrumb too long for its line loses its middle, not its end: first the steps between the page and the last one, then
 * the middle of what's left ("Today › … › Lunch with the client…about Q4"). All of it is in the tooltip. */
const cutMiddle = (s, n) => (s.length <= n ? s : `${s.slice(0, Math.ceil((n - 1) / 2)).trimEnd()}…${s.slice(s.length - Math.floor((n - 1) / 2)).trimStart()}`);
function fitCrumbs(el) {
  const text = document.createRange();
  text.selectNodeContents(el);
  const room = el.parentElement.getBoundingClientRect().width; // the button itself is only as wide as its text
  const over = () => text.getBoundingClientRect().width > room;
  if (!over()) return;
  el.title = `${el.textContent.trim()} (open in Roam's sidebar)`;
  const steps = [...el.querySelectorAll(".rp-cstep")];
  const mid = steps.slice(0, -1);
  if (mid.length) {
    mid.slice(1).forEach((x) => {
      x.previousElementSibling.remove(); // its ›
      x.remove();
    });
    mid[0].textContent = "…";
  }
  for (const [x, least] of [[steps[steps.length - 1], 16], [el.querySelector(".rp-cwhen"), 14]]) {
    if (!x || !over()) continue;
    const full = x.textContent;
    let lo = Math.min(least, full.length);
    let hi = full.length;
    while (lo < hi) {
      const n = Math.ceil((lo + hi) / 2);
      x.textContent = cutMiddle(full, n);
      over() ? (hi = n - 1) : (lo = n);
    }
    x.textContent = cutMiddle(full, lo);
  }
}
function detailNotes(uid) {
  const all = ui.allNotes === uid;
  const max = all ? Infinity : NOTES_MAX;
  const rows = noteRows(uid, 0, [], max);
  const isNew = (r) => ui.noting === uid && ui.newNotes?.has(r.top);
  const html = (list, by = 0) => list.map((r) => noteLine(r.uid, r.s, r.depth + by)).join("");
  const more = `<button class="rp-link rp-dmore" data-act="allnotes" hidden>${all ? "Show less" : "Show more"}</button>`;
  const places = taskPlaces(uid, max).map(
    (p) => `<div class="rp-dplace"><button class="rp-dwhere" data-ref="${esc(p.uid)}" title="Open in Roam's sidebar">${placeCrumbs(p)}</button>${
      p.says ? `<div class="rp-dnote rp-dsaid" data-ref="${esc(p.uid)}" title="Open in Roam's sidebar">${contextLine(p.s, "", true)}</div>` : ""
    }${html(p.notes, p.says ? 1 : 0)}</div>`
  );
  return `<div class="rp-dnlist">${html(rows.filter((r) => !isNew(r)))}</div>${more}${html(rows.filter(isNew))}${
    ui.noting === uid
      ? `<div class="rp-cline rp-notebox"><span class="rp-cdot"></span><textarea rows="1" class="rp-noteadd" data-noteadd="${esc(uid)}" placeholder="Write a note, then Enter"></textarea></div>`
      : `<button class="rp-link rp-dnoteadd" data-act="addnote">+ Add note</button>`
  }</dd>${places.length ? `<dt class="rp-dalso">Also appears in</dt><dd class="rp-dnotes rp-dplaces">${places.join("")}${more}</dd>` : ""}`;
}
/* Once drawn (how text wraps depends on the width): keep NOTE_LINES lines and offer the rest under Show more. The task's
 * own notes and the ones from elsewhere get half each, or what the other doesn't need. */
function fitNotes(root) {
  const measure = (els) => [...els].map((el) => {
    const text = el.querySelector(".rp-cline > span:last-child");
    return { el, text, lines: Math.max(1, Math.round(text.offsetHeight / parseFloat(getComputedStyle(text).lineHeight))) };
  });
  const total = (rows) => rows.reduce((n, r) => n + r.lines, 0);
  // Keep `left` lines of these; what's left over, or -1 if some had to go.
  const cut = (rows, left) => {
    let over = false;
    for (const r of rows) {
      if (r.lines <= left) {
        left -= r.lines;
        continue;
      }
      if (left >= 2) {
        r.text.classList.add("rp-clamp");
        r.text.style.webkitLineClamp = left;
      } else r.el.hidden = true;
      left = 0;
      over = true;
    }
    return over ? -1 : left;
  };
  root.querySelectorAll(".rp-dplaces .rp-dwhere").forEach(fitCrumbs);
  for (const dd of root.querySelectorAll(".rp-dl")) {
    const own = measure(dd.querySelectorAll(".rp-dnlist > .rp-dnote"));
    const places = [...dd.querySelectorAll(".rp-dplace")].map((el) => ({ el, rows: measure(el.querySelectorAll(".rp-dnote")) }));
    const [ownMore, more] = dd.querySelectorAll(".rp-dmore");
    const ownLines = total(own);
    const lines = places.reduce((n, p) => n + 1 + total(p.rows), 0); // each with its label
    if (ownLines + lines <= NOTE_LINES + 1) continue; // one line over takes no more room than the link
    if (ui.allNotes && ui.allNotes === dd.closest("[data-task]")?.dataset.task) {
      (places.length ? more : ownMore).hidden = false; // all of them, with Show less
      continue;
    }
    let left = Math.min(lines, Math.max(NOTE_LINES / 2, NOTE_LINES - ownLines));
    if (cut(own, NOTE_LINES - left) < 0) ownMore.hidden = false;
    for (const p of places) {
      if (left < 2) {
        p.el.hidden = true;
        more.hidden = false;
        continue;
      }
      left = cut(p.rows, left - 1);
      if (left < 0) more.hidden = false;
    }
  }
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
  for (const key of planKeys(planYears())) {
    const start = keyStart(key);
    if (start < (key.startsWith("m:") ? curMonth : curWeek)) continue;
    const ent = pool(snap, key);
    const n0 = organize(snap).nodeOf[uid];
    const viaNode = (e) => e.project && (() => { for (let x = n0; x; x = x.parent) if (String(x.title).toLowerCase() === String(e.project).toLowerCase()) return true; return false; })();
    if (!ent.some((e) => e.taskUid === uid || viaNode(e))) continue;
    (key.startsWith("m:") ? months : weeks).push(start);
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
  for (const key of planKeys(planYears())) {
    const start = keyStart(key);
    if (start < (key.startsWith("m:") ? curMonth : curWeek)) continue;
    if (!pool(snap, key).some((e) => e.project && e.project.toLowerCase() === n.title.toLowerCase())) continue;
    (key.startsWith("m:") ? months : weeks).push(start);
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
    return `<div class="rp-mfoot"><textarea rows="1" class="rp-madd" data-addkind="${ui.adding.kind}" data-addkey="${esc(key || "")}" placeholder="${esc(ui.adding.kind === "task" ? taskHint("New task", { plan: true, short: true }) : `${ph} (Enter)`)}"></textarea></div>`;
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
  const who = ADDONS.planOfOther && ADDONS.planOfOther(); // the person whose day it is, if not yours
  const what = `New task${who ? ` for ${who}` : ""}${sameDay(d, t) ? "" : who ? `, ${shortDate(d)}` : ` for ${shortDate(d)}`}`;
  const hint = esc(taskHint(what, { plan: true }));
  const addRow =
    ui.dayAdding === ymd(d) // + Task turns its row into a box
      ? `<textarea rows="1" class="rp-add rp-addday" data-day="${ymd(d)}" data-row="1" placeholder="${hint}"></textarea>`
      : `<button class="rp-addblock" data-act-global="dayadd" title="Add a task to this day (N)">+ Task</button>${ADDONS.hideBlocks.some((f) => f()) ? "" : `<button class="rp-addblock" data-tbadd="${ymd(d)}">+ Time block</button>`}`;
  return `<div class="rp-cols"><div class="rp-left">${sidebar(snap, "day")}</div>
    <div class="rp-daymain"><div class="rp-right rp-dayright rp-scroll" data-scroll="dayright">
      ${ADDONS.dayEvents.map((f) => f(d)).join("")}
      ${sectionZones(d, snap, false)}
      <div class="rp-addrow">${addRow}</div>
      <div class="rp-foot"><button class="rp-link" data-act-global="openplan">Open this plan in Roam</button></div>
    </div>${dayFoot(d, snap)}</div>${ADDONS.dayRail.map((f) => f(snap)).join("")}</div>`;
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
  const days = daysList();
  const events = ADDONS.daysEvents.map((f) => f(days) || {});
  const cols = days
    .map((d, i) => {
      const m = d.getMonth();
      return `<div class="rp-dcol ${narrowWeekends() && daysShown() === 7 && isWeekend(d) ? "rp-wkend" : ""} ${sameDay(d, t) ? "rp-istoday" : ""}">
        <div class="rp-dhead" data-goto="${ymd(d)}" title="Open this day">
          <span class="rp-ddow">${WEEKDAYS[d.getDay()].slice(0, 3)}</span>${d.getDate() === 1 || i === 0 ? `<span class="rp-dmon">${MON3[m]}</span>` : ""}<span class="rp-dnum">${d.getDate()}</span></div>
        ${showDue() && dueByDay(snap)[ymd(d)] ? `<div class="rp-ddue">${dueChips(dueByDay(snap)[ymd(d)], 3)}</div>` : ""}
        ${events.map((x) => x[ymd(d)] || "").join("")}
        ${sectionZones(d, snap, true)}
        ${loadLine(d, snap)}</div>`;
    })
    .join("");
  return `<div class="rp-cols"><div class="rp-left">${sidebar(snap, "days")}</div><div class="rp-right rp-days rp-n${daysShown()} rp-scroll" data-scroll="days"><div class="rp-dcols">${cols}</div></div></div>`;
}

/* "Estimated Monday ~4h30 / 6h" at the bottom of a day in Days: estimates against time blocks, flagged when they don't fit. */
function loadLine(d, snap) {
  const { est, blocks } = dayLoad(d, snap);
  if (!est.mins) return "";
  const over = blocks && est.mins > blocks;
  return `<div class="rp-dsum ${over ? "rp-estover" : ""}" title="${estTip(est, `Estimated time of the open tasks planned for this day${blocks ? ", against the time in its timed blocks" : ""}`)}"><span>Estimated ${sameDay(d, today()) ? "today" : WEEKDAYS[d.getDay()]}</span><span><b>${estTotal(est)}</b>${blocks ? ` / ${fmtMin(blocks)}` : ""}</span></div>`;
}
/* The day's total, pinned under Today's list like the sidebar's plan total. */
function dayFoot(d, snap) {
  const { est, blocks: len } = dayLoad(d, snap);
  if (!est.mins) return "";
  const over = len && est.mins > len;
  const blocks = len ? ` of ${fmtMin(len)} in time blocks${over ? ` · ${fmtMin(est.mins - len)} too much` : ""}` : "";
  return `<div class="rp-planfoot rp-dayfoot ${over ? "rp-estover" : ""}" title="${estTip(est, "Estimated time of the open tasks planned for this day")}"><span>Estimated ${sameDay(d, today()) ? "today" : `for ${esc(shortDate(d))}`}</span><span><b>${estTotal(est)}</b>${blocks}</span></div>`;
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
  return `<div class="rp-tasks">${poolItems(title, snap, "plan", { hide: (e) => inWeeks.has(itemKey(e)), stage: stageFor(snap, "weeks") })}
    ${placed ? `<div class="rp-mhidden">${placed} more already placed in weeks. See the sidebar's This month tab.</div>` : ""}
    <textarea rows="1" class="rp-add" data-pool="${esc(title)}" placeholder="+ Add a task for ${MONTHS[first.getMonth()]}" data-hints="${esc(taskHint("", { short: true }))}"></textarea></div>`;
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
/* Every other month is shaded. */
const altMonth = (d) => (d.getFullYear() * 12 + d.getMonth()) % 2 === 1;
function weekRow(ws, snap) {
  const t = today();
  const days = [...Array(7)].map((_, i) => addDays(ws, i));
  const main = addDays(ws, 3).getMonth();
  const current = sameDay(ws, weekStartOf(t));
  let cells = "";
  let strip = "";
  let dueRow = "";
  let anyDue = false;
  days.forEach((d) => {
    const m = d.getMonth();
    const cls = ["rp-cell"];
    if (altMonth(d)) cls.push("rp-alt");
    if (sameDay(d, t)) cls.push("rp-today");
    const due = showDue() ? dueByDay(snap)[ymd(d)] : null;
    dueRow += `<div class="rp-wduecell">${due ? dueChips(due, 3) : ""}</div>`;
    if (due) anyDue = true;
    cells += `<div class="${cls.join(" ")}">${d.getDate() === 1 ? `<span class="rp-wmmon">${MONTHS[m]}</span>` : ""}<span class="rp-wmnum">${d.getDate()}</span></div>`;
    strip += `<i class="${m !== main ? "rp-o" : ""}${sameDay(d, t) ? " rp-t" : ""}${due ? " rp-hasdue" : ""}" ${due ? `title="Due:\n${dueTip(due)}"` : ""}>${d.getDate()}</i>`;
  });
  const onDays = days.reduce((n, d) => n + (snap.plans[ymd(d)]?.sections || []).reduce((k, s) => k + s.entries.length, 0), 0);
  const title = weekTitle(ws);
  const est = planEst(title, snap);
  return `<section class="rp-wrow ${current ? "rp-current" : ""} ${altMonth(ws) ? "rp-walt" : ""}" data-wstart="${ymd(ws)}">
    <div class="rp-gut">
      <div class="rp-wk"><small>Wk</small><b>${weekNum(ws)}</b></div>
      <div class="rp-strip">${strip}</div>
      ${current ? `<div class="rp-nowtag">This week</div>` : ""}
      <button class="rp-pill rp-tiny" data-days="${ymd(ws)}" title="Schedule this week's tasks into days">Days →${onDays ? ` <span class="rp-count">${onDays}</span>` : ""}</button>
      ${est.mins ? `<div class="rp-gsmall rp-west" title="${estTip(est, "Estimated time of the open tasks on this week's plan")}">${estTotal(est)} est.</div>` : ""}
    </div>
    <div class="rp-box rp-zone" data-kind="pool" data-title="${esc(title)}">
      <div class="rp-grid">${cells}</div>
      ${anyDue ? `<div class="rp-wdue">${dueRow}</div>` : ""}
      <div class="rp-tasks">${poolItems(title, snap, "plan")}
        <textarea rows="1" class="rp-add" data-pool="${esc(title)}" placeholder="${esc(taskHint("+ Add a task", { short: true }))}"></textarea></div>
    </div></section>`;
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
      return `<section class="rp-mcard rp-zone ${past ? "rp-past" : ""} ${now ? "rp-mnow" : ""} ${altMonth(first) ? "rp-alt" : ""}" data-kind="pool" data-title="${esc(title)}">
        <div class="rp-mchead"><div><div class="rp-mcname">${MONTHS[m]}</div><div class="rp-gsmall">${now ? "This month" : `${y}${n ? ` · ${n} item${n === 1 ? "" : "s"}` : ""}`}</div></div>${miniMonth(first, due)}</div>${dueLine}
        <div class="rp-mcbody">${poolItems(title, snap, "plan", { taskActions: ["open"] })}
          <textarea rows="1" class="rp-add" data-pool="${esc(title)}" placeholder="${esc(taskHint(`+ Add a task for ${MONTHS[m]}`, { short: true }))}"></textarea></div>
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
  // Templates: a menu, each with Apply to week, Add to week, Make default and Delete beside it. Pointing at Apply or Add
  // draws the template over the week (a faint dashed wash) until you move off.
  const defTip = "Make this your usual week: every day you haven't planned yet gets these blocks, so you build your schedule once instead of every week. Days you've already set up keep their own blocks.";
  const rows = tpls
    .map(
      (x, i) => `<span class="rp-tplrow" data-tpli="${i}"><span class="rp-tplname">${esc(x.name)}${x.name === def ? " <small>★ default</small>" : ""}${x.shared ? ` <small title="Everyone in this graph sees it">shared</small>` : ""}</span><span class="rp-tplarr" aria-hidden="true">›</span>
        <span class="rp-tplsub">
          <button class="rp-tplitem" data-tplact="replace" data-tplname="${esc(x.name)}" data-tpli="${i}" data-tip="Scroll to see the rest of the week">Apply to week<small>replaces empty blocks</small></button>
          <button class="rp-tplitem" data-tplact="merge" data-tplname="${esc(x.name)}" data-tpli="${i}" data-tip="Scroll to see the rest of the week">Add to week<small>keeps this week's</small></button>
          <button class="rp-tplitem" data-tplact="default" data-tplname="${esc(x.name)}" title="${esc(defTip)}">${x.name === def ? "★ Default · click to unset" : "Make default"}</button>
          <button class="rp-tplitem rp-danger" data-tplact="delete" data-tplname="${esc(x.name)}">Delete…</button>
        </span></span>`
    )
    .join("");
  const menu = `<span class="rp-tplmenu"><button class="rp-pill rp-tiny rp-tplbtn" data-tplmenu>Templates <span aria-hidden="true">▾</span></button>
      <span class="rp-tpllist">${rows || `<span class="rp-tplnone">No templates yet. Draw a week, then <b>Save week as template…</b></span>`}</span></span>`;
  const tbar = `<div class="rp-schbar">${menu}
      <button class="rp-pill rp-tiny" data-tpl="save">Save week as template…</button>
      <button class="rp-pill rp-tiny" data-tpl="clear" title="Remove this week's blocks that hold no tasks">Clear week</button>
      ${ADDONS.schedBar.map((f) => f(ws)).join("")}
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
    // Every template's blocks are drawn, hidden; pointing at one in the Templates menu shows it as a dashed wash.
    const prevLayers = tpls.map((tp, ti) => {
      const prev = (templateDay(tp, d) || []).map((l) => parseBlock(l));
      const col = prev
        .filter((g) => g.start != null)
        .map((g) => {
          const top = Math.max(0, (g.start - startMin) * PPM);
          const h = Math.max(15, (Math.min(g.end, endMin) - Math.max(g.start, startMin)) * PPM);
          return `<div class="rp-tbprev ${h < 40 ? "rp-short" : ""} ${colorCls(g.name)}" style="top:${top}px;height:${h}px"><div class="rp-tbtime">${tmRange(g.start, g.end)}</div><div class="rp-tbname">${esc(g.name)}</div></div>`;
        })
        .join("");
      const unt = prev.filter((g) => g.start == null).map((g) => `<span class="rp-uchip rp-tbprev ${colorCls(g.name)}">${esc(g.name)}</span>`).join("");
      return { col: col && `<div class="rp-tplprev" data-tpli="${ti}">${col}</div>`, unt: unt && `<span class="rp-tplprev" data-tpli="${ti}">${unt}</span>` };
    });
    const prevCol = prevLayers.map((x) => x.col).join("");
    const prevUntimed = prevLayers.map((x) => x.unt).join("");
    untimed += `<div class="rp-ucell ${sd}">${extra.map((x) => x.untimed || "").join("")}${dueHere ? dueChips(dueHere, 3) : ""}${secs.filter((s) => s.start == null).map((s) => `<span class="rp-uchip ${colorCls(s.name)}" data-tbedit="${esc(s.uid)}" data-date="${ymd(d)}">${esc(s.name)}${s.entries.length ? ` <b>${s.entries.length}</b>` : ""}</span>`).join("")}
      ${ghosts.filter((g) => g.start == null).map((g) => `<span class="rp-uchip rp-ghosttb">${esc(g.name)}</span>`).join("")}${prevUntimed}</div>`;
    const block = (s, ghost) => {
      const top = Math.max(0, (s.start - startMin) * PPM);
      const h = Math.max(15, (Math.min(s.end, endMin) - Math.max(s.start, startMin)) * PPM);
      const n = ghost ? 0 : s.entries.length;
      return `<div class="rp-tb ${ghost ? "rp-ghosttb" : ""} ${n ? "rp-tbfull" : ""} ${h < 40 ? "rp-short" : ""} ${colorCls(s.name)}" ${ghost ? "" : `data-tb="${esc(s.uid)}" data-date="${ymd(d)}" data-start="${s.start}" data-end="${s.end}" title="Drag to move · ⌥ drag to duplicate · click to edit"`} style="top:${top}px;height:${h}px">
        <div class="rp-tbtime">${tmRange(s.start, s.end)}</div><div class="rp-tbname">${esc(s.name)}</div>${n ? `<div class="rp-tbn">${n} task${n > 1 ? "s" : ""}</div>` : ""}
        ${ghost ? "" : `<div class="rp-tbresize"></div>`}</div>`;
    };
    const now = new Date();
    const nowLine = sameDay(d, t) ? `<div class="rp-nowline" style="top:${(now.getHours() * 60 + now.getMinutes() - startMin) * PPM}px"></div>` : "";
    cols += `<div class="rp-scol ${sameDay(d, t) ? "rp-istoday" : ""} ${sd}" data-scol="${ymd(d)}">${secs.filter((s) => s.start != null).map((s) => block(s, false)).join("")}${ghosts.filter((g) => g.start != null).map((g) => block(g, true)).join("")}${extra.map((x) => x.col || "").join("")}${prevCol}${nowLine}</div>`;
  }
  let hours = "";
  for (let h = dayStartHour(); h < dayEndHour(); h++) hours += `<div class="rp-hour" style="height:${60 * PPM}px"><span>${hourLabel(h)}</span></div>`;
  const starter = starterWeekCard(tpls, def);
  // One line under the toolbar: what days without blocks show (until a template is the default), then the drag tips.
  const ghostNote = `<div class="rp-schnote">${!def && !starter ? `<span>Days with no blocks show your default sections (${esc(setting("defaultSections", "Anytime"))}) in the other views. Make a template the default to use it instead.</span>` : ""}<span>Drag to add, move or resize a block · ⌥ drag to duplicate</span></div>`;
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
      // A block written backwards (14:00-13:00) or across midnight adds nothing rather than taking time away.
      (totals[k] = totals[k] || { name: s.name, mins: 0 }).mins += Math.max(0, s.end - s.start);
    }
  }
  return totals;
}
function goalStatus(mins, g, kind, full) {
  if (kind === "goal") return mins >= g.mins ? { text: full ? "goal met ✓" : "met ✓", ok: true } : { text: `${fmtDur(g.mins - mins)} short of ${fmtDur(g.mins)}`, ok: false };
  return mins <= g.mins ? { text: `under the ${fmtDur(g.mins)} limit`, ok: true } : { text: `${fmtDur(mins - g.mins)} over the ${fmtDur(g.mins)} limit`, ok: false, over: true };
}
function weekBudget(ws, snap) {
  if (!planUntagged()) return ""; // your goals, not theirs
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
  const text = sec.text ?? sec.name; // as it's written, so its links and tags stay
  return modal(
    `<div class="rp-modal-title">${sec.isNew ? "New time block" : "Time block"}</div>
     <div class="rp-row"><input class="rp-date rp-wide" data-f="name" value="${esc(text)}" placeholder="Name"></div>
     <div class="rp-row"><input type="time" class="rp-date" data-f="start" value="${tval(sec.start)}" step="900"> to <input type="time" class="rp-date" data-f="end" value="${tval(sec.end)}" step="900"></div>
     <div class="rp-hint" style="margin-top:6px">Leave the times empty for a block without a set time.</div>
     <div class="rp-row rp-swatches"><span class="rp-hint">Color</span>
       <button class="rp-swatch ${colorFor(sec.name) ? "" : "rp-on"}" data-color="" title="No color">∅</button>
       ${BLOCK_COLORS.map((c) => `<button class="rp-swatch rp-c-${c} ${colorFor(sec.name) === c ? "rp-on" : ""}" data-color="${c}" title="${c}"></button>`).join("")}</div>
     <div class="rp-hint">The color goes with the name, so every block called this gets it.</div>
     <div class="rp-row">${sec.isNew ? "" : `<button data-v="delete" class="rp-danger">Delete</button>${n ? `<span class="rp-hint">Its ${n} task${n > 1 ? "s stay" : " stays"} planned for the day.</span>` : ""}`}<span style="flex:1"></span><button data-v="cancel">Cancel</button><button class="rp-primary" data-v="save">Save</button></div>`,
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
      cols.push(`<div class="rp-mcol rp-mdetail" data-scroll="detail-${esc(key)}">${taskDetail(key.slice(2), snap, org)}</div>`);
      break;
    }
    const items = columnItems(org, key);
    const sel = ui.mpath[c];
    const place = orderable(org, key);
    const order = new Set(place ? orderOf(place.key) : []);
    const head = key === null ? "Master list" : key.startsWith("s:") ? SMART[key.slice(2)].label : org.tree.nodes[key.slice(2)]?.label || "";
    const body =
      items
        .map((it, i) =>
          it.type === "task"
            ? (it.group && it.group !== items[i - 1]?.group ? `<div class="rp-mgrouphead">${esc(it.group)}</div>` : "") +
              card(it.task.uid, snap, { compact: false, actions: ["today", "week"], dim: dayScheduled(snap, it.task.uid), cls: `rp-mtask ${sel === it.key ? "rp-sel" : ""}`, attrs: `data-mkey="${esc(it.key)}" data-col="${c}" data-due="${it.task.due ? ymd(it.task.due) : ""}" data-listed="${order.has(it.task.uid) ? 1 : ""}" data-group="${esc(it.group || "")}"` })
            : nodeRow(it, org, sel === it.key, c)
        )
        .join("") || `<div class="rp-empty">${key === null ? "Nothing here yet." : "No tasks yet. Add one below, or write a TODO anywhere that mentions it."}</div>`;
    cols.push(`<div class="rp-mcol ${ui.mcol === c ? "rp-active" : ""}" data-colkey="${esc(key || "")}"><div class="rp-colhead">${esc(head)}${order.size ? `<button class="rp-link rp-unorder" data-unorder="${esc(place.key)}" title="These tasks are in your own order. Click to go back to due date, then newest.">Sort by due date</button>` : ""}</div>
      <div class="rp-scroll" data-scroll="m${c}">${body}${addFooter(c, key)}</div></div>`);
  }
  const back = ui.mpath.length ? `<button class="rp-pill rp-tiny rp-mback" data-mback>‹ Back</button>` : "";
  return `<div class="rp-single">${masterTools()}${unfiledBanner(org, snap)}${back}<div class="rp-miller">${cols.join("")}</div></div>`;
}
function masterTools() {
  const mode = `<div class="rp-seg rp-seg-sm"><button class="rp-pill ${ui.masterMode !== "due" ? "rp-on" : ""}" data-mmode="columns">Columns</button><button class="rp-pill ${ui.masterMode === "due" ? "rp-on" : ""}" data-mmode="due">By due date</button></div>`;
  const extra =
    ui.masterMode === "due"
      ? `<input class="rp-filter" placeholder="Filter tasks or pages…" value="${esc(ui.filter)}">
         <label class="rp-toggle"><input type="checkbox" data-toggle="unplannedOnly" ${ui.unplannedOnly ? "checked" : ""}> Unplanned</label>
         <label class="rp-toggle"><input type="checkbox" data-toggle="showSomeday" ${ui.showSomeday ? "checked" : ""}> Someday</label>`
      : `${ADDONS.masterTools.map((f) => f()).join("")}<span class="rp-hint">↑ ↓ to move, → to open, ← to go back, ⌫ to delete a task. Drag to reorder, or drag a task onto a project to move it.</span>`;
  return `<div class="rp-tools">${mode}${extra}<span style="flex:1"></span><button class="rp-pill rp-tiny rp-primary" data-proc="open:triage">Process Triage &amp; Inbox →</button></div>`;
}
const bulkBtn = (key) => (key === "stale" ? `<button class="rp-act rp-bulk" data-bulk="stale" title="Move all of these to Someday">All → Someday</button>` : "");
function viewBoard(snap) {
  const actions = ["today", "tomorrow", "week"]; // the rest is in ⋮
  const cols = dueGroups(snap)
    .filter(([key, items]) => items.length || ["overdue", "soon", "later", "nodue"].includes(key))
    .map(
      ([key, items]) => `<div class="rp-bcol rp-bcol-${key}">
        <div class="rp-bhead"><span>${esc(GROUP_LABELS[key])}</span><span class="rp-count">${items.length}</span>${bulkBtn(key)}</div>
        <div class="rp-bbody rp-scroll" data-scroll="b-${key}">${items.map((x) => card(x.uid, snap, { actions, showPage: true, drag: false, dim: dayScheduled(snap, x.uid) })).join("") || `<div class="rp-empty">Nothing here.</div>`}</div>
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
/* "2.3×", and on hover (or a tap) how it's worked out, from the tasks themselves. An i marks an average that needs explaining. */
const times = (x) => `${x.toFixed(1)}×`;
const estWarn = (x) => (x > 1.25 ? "rp-warntxt" : "");
function estNumber(xs, big = false) {
  const t = estSummary(xs);
  const name = (x) => plain(getString(x.uid) || "", []).trim();
  const row = (x) => `<span class="rp-xn" title="${esc(name(x))}">${esc(name(x))}</span><span>${fmtDur(x.est)} → ${fmtDur(x.actual)}</span><b>${times(estRatio(x))}</b>`;
  // The ones that skew it first, then the furthest off.
  const rank = (x) => (t.off.includes(x) ? 100 : 0) + Math.abs(estRatio(x) - 1);
  const list = [...xs].sort((a, b) => rank(b) - rank(a));
  const why = t.skewed ? `<span class="rp-xf">Short tasks count as much as long ones in the average.${t.off.length ? ` Without ${t.off.length === 1 ? `“${esc(name(t.off[0]))}”` : `the ${t.off.length} short tasks furthest off`}, it's ${times(t.without)}.` : ""}</span>` : "";
  const tip =
    xs.length === 1
      ? `<span class="rp-xt">${row(xs[0])}</span>`
      : `<span class="rp-xh">On average, each task took <b>${times(t.avg)}</b> its estimate.</span><span class="rp-xt">${list.slice(0, 4).map(row).join("")}${xs.length > 4 ? `<span class="rp-xn rp-xm">and ${xs.length - 4} more</span>` : ""}<span class="rp-xsum"></span><span class="rp-xn">All together</span><span>${fmtDur(t.est)} → ${fmtDur(t.actual)}</span><b>${times(t.all)}</b></span>${why}`;
  const i = t.skewed ? `<span class="rp-outl" aria-hidden="true">i</span>` : "";
  return `<span class="rp-xnum ${big ? "rp-xbig" : estWarn(t.avg)}" tabindex="0">${big ? `${times(t.avg)}${i}` : `${i}${times(t.avg)}`}<span class="rp-xtip">${tip}</span></span>`;
}
/* A row of Estimates vs actual. The bar is centred on "as estimated"; each half spans 1×: 0× at the left end, 2× and up at the right. */
function estRow(label, xs, cls = "") {
  const off = estSummary(xs).avg - 1;
  const w = Math.min(Math.abs(off), 1) * 50;
  return `<div class="rp-estrow ${cls}"><span class="rp-sttag">${label}</span><span class="rp-stn">${xs.length}</span><span class="rp-div"><i class="rp-div0"></i><i class="${off >= 0 ? "rp-divover" : "rp-divunder"}" style="left:${off >= 0 ? 50 : 50 - w}%;width:${w}%"></i></span><b>${estNumber(xs)}</b></div>`;
}
/* Room for the longest of these names, so the bars line up and yield to the names. */
const nameCol = (names) => `${Math.round(Math.max(...names.map((x) => [...x].length)) * 0.88) + 2}ch`;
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
      <p>Stats adds up the timers in your day plans. Press ▶ on a task in Today (or log time on a daily note with the Time Tracker extension) and the time shows up here, by category, project, time block and tag.</p></div></div></div>`;

  // KPIs
  const delta = d.total - prev.total;
  const deltaTxt = prev.total ? `<b>${delta >= 0 ? "▲" : "▼"} ${fmtDur(Math.abs(delta))}</b> vs ${r.live ? `the same point ${r.prevName}` : r.prevName}` : "";
  const plannedAll = Object.values(d.planned).reduce((n, x) => n + x.mins, 0);
  const inBlocks = Object.values(d.blockTracked).reduce((n, x) => n + x.mins, 0);
  const offAll = Object.values(d.offplan).reduce((n, x) => n + x, 0);
  const goals = statsGoals(r, d, tree);
  const onPace = goals.filter((g) => g.ok).length;
  const kpis = `<div class="rp-kpis">
    ${kpi("Tracked", fmtDur(d.total), deltaTxt)}
    ${plannedAll ? kpi("Planned timeblocks usage", `${Math.round((inBlocks / plannedAll) * 100)}%`, `${fmtDur(inBlocks)} used of ${fmtDur(plannedAll)} scheduled${r.live ? " so far" : ""}`) : ""}
    ${d.estTasks.length ? kpi("Estimates", estNumber(d.estTasks, true), `your estimate, on average · ${d.estTasks.length} task${d.estTasks.length === 1 ? "" : "s"}`) : ""}
    ${goals.length ? kpi("Goals", `${onPace} <small>of ${goals.length} on pace</small>`, goalsNote(goals)) : ""}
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
        ? `<div class="rp-stsub" style="--stpname:${nameCol([...kids.map((x) => x.c.label), own && n ? `Directly in ${n.label}` : ""])}">${kids
            .map(({ c, mins: m }) => {
              const ms = c.children.map((g) => ({ g, m: rollup(g, d.byNode) })).filter((x) => x.m > 0);
              return `<div class="rp-stprow"><span class="rp-stpname"><i class="rp-stcolor" data-stcolor="${esc(c.uid)}" role="button" title="Change color" style="background:${col[c.uid]}"></i>${esc(c.label)}</span><span class="rp-sttrack"><i style="width:${(m / max) * 100}%;background:${col[c.uid]}"></i></span><b>${fmtDur(m)}</b>
                ${ms.length ? `<span class="rp-stnote">incl. ${ms.map((x) => `${esc(x.g.label)} ${fmtDur(x.m)}`).join(", ")}</span>` : ""}</div>`;
            })
            .join("")}${own && n ? `<div class="rp-stprow"><span class="rp-stpname"><i style="background:${col[key]}"></i>Directly in ${esc(n.label)}</span><span class="rp-sttrack"><i style="width:${(own / max) * 100}%;background:${col[key]}"></i></span><b>${fmtDur(own)}</b></div>` : ""}
            ${!n ? `<div class="rp-stnote">Tasks that aren't filed under a project. Still counted in the total.</div>` : ""}</div>`
        : "";
      return `<div class="rp-stcat"><button class="rp-strow" data-stopen="${esc(key)}" aria-expanded="${open}">
          <span class="rp-stcname"><span class="rp-stcaret">${open ? "▾" : "▸"}</span>${n ? `<i class="rp-stkey rp-stcolor" data-stcolor="${esc(n.uid)}" role="button" title="Change color" style="background:${col[key]}"></i>` : `<i class="rp-stkey" style="background:${col[key]}"></i>`}${icon}<span>${esc(n ? n.label : "No project")}</span></span>
          <span class="rp-stbarw"><span class="rp-stbar2" style="width:${(mins / max) * 100}%">${segs.map((sg) => `<i title="${esc(`${sg.name}: ${fmtDur(sg.mins)}`)}" style="flex:${sg.mins};background:${sg.color}"></i>`).join("")}</span></span>
          <span class="rp-stnum"><b>${fmtDur(mins)}</b> <small>${Math.round((mins / d.total) * 100)}%</small><br><small>${dp === 0 ? `same as ${r.prevName}` : `${dp > 0 ? "▲" : "▼"} ${fmtDur(Math.abs(dp))}`}</small></span></button>${sub}</div>`;
    })
    .join("");

  // The pie, with the rows as its key.
  const parts = roots.map(({ n, mins }) => ({ key: n ? n.uid : "none", name: n ? n.label : "No project", mins, color: col[n ? n.uid : "none"] }));
  const pie = `<div class="rp-donut rp-donutbig" style="background:${donutCss(parts)}" role="img" aria-label="Share of tracked time by category"><div><b>${fmtDur(d.total)}</b><small>${r.live ? "so far" : "tracked"}</small></div></div>`;
  const where = statCard("Where your time went", "Click a row to open it, or its color to change it", `<div class="rp-stwhere">${pie}<div class="rp-stcats" style="--stname:${nameCol(roots.map((x) => (x.n ? x.n.label : "No project")))}">${catRows}</div></div>`);

  // Estimates vs actual, by finished tasks' own tags; the most tasks first.
  const hid = new Set(hiddenTags());
  const byTag = {};
  for (const x of d.estTasks)
    for (const tg of new Set(x.tags.map((y) => y.toLowerCase())))
      if (!hid.has(tg)) (byTag[tg] = byTag[tg] || { name: x.tags.find((y) => y.toLowerCase() === tg), xs: [] }).xs.push(x);
  const est = d.estTasks.length
    ? statCard(
        "Estimates vs actual",
        "How long finished tasks took, next to your estimate",
        `<div class="rp-estrow rp-esthead"><span>Tag</span><span class="rp-stn">Tasks</span><span class="rp-divlab"><span>faster</span><span>as estimated</span><span>slower</span></span><span>On average</span></div>
         ${Object.values(byTag).sort((a, b) => b.xs.length - a.xs.length).map((b) => estRow(tagChip(b.name), b.xs)).join("")}${estRow("All tasks", d.estTasks, "rp-estall")}`
      )
    : "";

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
    ? `<div class="rp-stoff"><div><span>Not in a time block</span><b>${fmtDur(offAll)}</b></div><span class="rp-stbar2 rp-stoffbar">${offParts.map((p) => `<i style="flex:${p.mins};background:${p.color}"></i>`).join("")}</span>
       <div class="rp-stnote">${offParts.map((p) => `${esc(p.name)} ${fmtDur(p.mins)}`).join(" · ")}</div></div>`
    : "";
  const pvt = statCard("Planned vs tracked", "Time on the tasks in each kind of block", `<div class="rp-stblocks">${brow || `<div class="rp-empty">No time blocks in this period. Draw some on Schedule.</div>`}</div>${off}${Object.keys(d.untimed).length ? `<div class="rp-stnote rp-stunt">Not timed, so not counted: ${Object.values(d.untimed).sort((a, b) => b.mins - a.mins).map((x) => `${esc(x.name)} (${fmtDur(x.mins)})`).join(", ")}</div>` : ""}`);

  // Goals and limits.
  const goalHtml = goals.length
    ? goals
        .map((g) => {
          const pc = Math.round((g.mins / Math.max(1, g.target)) * 100);
          return `<div class="rp-stgoal"><span class="rp-ring" style="background:conic-gradient(${g.color} 0 ${Math.min(100, pc)}%, var(--rule) 0)"><b>${pc}%</b></span>
            <div><div class="rp-stgname">${esc(g.name)}</div><div class="rp-stnote">${esc(g.rule)} · <span class="${g.ok ? "rp-oktxt" : "rp-warntxt"}">${esc(g.status)}</span></div></div></div>`;
        })
        .join("")
    : `<div class="rp-empty">No goals yet. Give a project a time goal from its settings in the Master list, or a kind of time block from its total on Schedule.</div>`;
  const goalsCard = statCard("Goals &amp; limits", "Projects: settings in the Master list · Time blocks: on Schedule", `<div class="rp-stgoals">${goalHtml}</div>`);

  // Tags, with hide buttons.
  const inherit = setting("tagsInherited", false) === true;
  const tagMap = inherit ? d.tagsAround : d.tags;
  const tlist = Object.entries(tagMap).filter(([k]) => !hid.has(k)).sort((a, b) => b[1].mins - a[1].mins);
  const tmax = Math.max(...tlist.map(([, x]) => x.mins), 1);
  const tagHtml = tlist.length
    ? tlist
        .map(([k, x]) => `<div class="rp-sttagrow"><span class="rp-sttag">${tagChip(x.name)}</span><span class="rp-sttrack"><i style="width:${(x.mins / tmax) * 100}%"></i></span><b>${fmtDur(x.mins)} <small>${Math.round((x.mins / d.total) * 100)}%</small></b>
          <button class="rp-sthide" data-sthide="${esc(k)}" title="Hide #${esc(x.name)} from stats" aria-label="Hide #${esc(x.name)} from stats"><svg viewBox="0 0 24 24" class="rp-ico"><path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6 0 9.5 7 9.5 7a17 17 0 0 1-2.6 3.4M6.2 6.3C3.8 8 2.5 12 2.5 12S6 19 12 19a9.6 9.6 0 0 0 4.4-1"/></svg></button></div>`)
        .join("")
    : `<div class="rp-empty">No tags on the tasks you tracked${hid.size ? " (other than hidden ones)" : ""}.</div>`;
  const hidHtml = hid.size
    ? `<div class="rp-sthidden"><span>Hidden:</span>${[...hid].map((k) => `<button data-stshow="${esc(k)}" title="Show #${esc(k)} again">#${esc(k)} ↺</button>`).join("")}</div>`
    : "";
  const tags = statCard(
    "Tags",
    "Share of all tracked time · tags can overlap",
    `<div class="rp-sttags">${tagHtml}</div><label class="rp-toggle rp-stinherit"><input type="checkbox" data-stinherit ${inherit ? "checked" : ""}> Include tags from the blocks and projects around each task</label>${hidHtml}`
  );

  return `<div class="rp-single rp-stats">${bar}<div class="rp-scroll" data-scroll="stats">${kpis}
    <div class="rp-stgrid"><div class="rp-stmain">${where}${statsDays(r, d, snap, col, parts)}${statsHours(r, d, col, parts)}${est}</div><div class="rp-stside">${pvt}${r.days === 1 && !goals.length ? "" : goalsCard}${tags}</div></div></div></div>`;
}

/* A column chart, stacked by category. cols: [{label, sum: {key: mins}, top, ghost, now}] */
function stackCols(cols, parts, col, h) {
  const tot = (c) => Object.values(c.sum).reduce((n, x) => n + x, 0);
  const max = Math.max(1, ...cols.map((c) => Math.max(tot(c), c.ghost || 0)));
  return `<div class="rp-stcols">${cols
    .map((c) => {
      const t = tot(c);
      const segs = parts.filter((p) => c.sum[p.key]).map((p) => `<i style="flex:${c.sum[p.key]};background:${col[p.key]}" title="${esc(`${p.name}: ${fmtDur(c.sum[p.key])}`)}"></i>`).reverse().join("");
      const body = t ? `<span class="rp-stcolb" style="height:${(t / max) * h}px">${segs}</span>` : c.ghost ? `<span class="rp-stcolb rp-stghost" style="height:${(c.ghost / max) * h}px"></span>` : "";
      return `<div class="rp-stcol ${c.now ? "rp-now" : ""}"><b>${c.top || ""}</b>${body}<span>${esc(c.label)}</span></div>`;
    })
    .join("")}</div>`;
}
/* Tracked time per day for a week (or a short custom range), per week for a month, per month for a quarter. */
function statsDays(r, d, snap, col, parts) {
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
  const cols = buckets.map((b) => {
    const sum = {};
    for (const day of b.days) for (const [k, m] of Object.entries(d.byDay[ymd(day)] || {})) sum[k] = (sum[k] || 0) + m;
    const tot = Object.values(sum).reduce((n, x) => n + x, 0);
    const ghost = b.days[0] > t ? b.days.reduce((n, day) => n + dayLoad(day, snap).blocks, 0) : 0;
    return { label: b.label, sum, ghost, now: b.now, top: tot ? fmtMin(tot) : ghost ? `<small>${fmtMin(ghost)}</small>` : "" };
  });
  // A typical day: finished days with tracked time.
  const full = Object.entries(d.byDay).filter(([k]) => k !== ymd(t)).map(([, x]) => Object.values(x).reduce((n, m) => n + m, 0));
  const avg = full.length ? `${fmtDur(Math.round(full.reduce((n, x) => n + x, 0) / full.length))} on an average day you tracked` : "";
  const title = buckets.length && buckets[0].days.length > 1 ? (r.kind === "quarter" ? "Month by month" : "Week by week") : "Day by day";
  return statCard(title, [avg, cols.some((c) => c.ghost) ? "outlined: scheduled" : ""].filter(Boolean).join(" · "), `<div class="rp-stcolw">${stackCols(cols, parts, col, 120)}</div>`);
}
/* When you worked: a weekday-by-hour heat map in the categories' colors. A stronger color = more of that hour tracked (averaged over a
 * longer period's weeks); an hour with more than one category is split between them. */
function statsHours(r, d, col, parts) {
  const rows = [...Array(7)].map((_, i) => addDays(weekStartOf(r.from), i)).map((x) => ({ wd: x.getDay(), hours: Array(24).fill(0), cats: [], n: 0 }));
  const t = today();
  for (let x = r.from; x <= r.to && x <= t; x = addDays(x, 1)) rows.find((w) => w.wd === x.getDay()).n++;
  let lo = 24;
  let hi = -1;
  for (const w of rows) {
    byHour(d.items.filter((it) => it.date.getDay() === w.wd)).forEach((sum, h) => {
      const m = Object.values(sum).reduce((n, x) => n + x, 0);
      if (!m) return;
      w.hours[h] = Math.min(60, m / Math.max(1, w.n));
      w.cats[h] = sum;
      lo = Math.min(lo, h);
      hi = Math.max(hi, h);
    });
  }
  if (hi < 0) return "";
  lo = Math.min(lo, 8);
  hi = Math.max(hi, 17);
  const hrs = [...Array(hi - lo + 1)].map((_, i) => lo + i);
  const list = r.kind === "day" ? rows.filter((w) => w.wd === r.from.getDay()) : rows;
  const per = d.items.length && r.days > 7 ? " on average" : "";
  const body = list
    .map((w) => {
      const day = WEEKDAYS[w.wd].slice(0, 3);
      const cells = hrs.map((h) => {
        const m = Math.round(w.hours[h]);
        if (!m) return `<i class="${w.n ? "" : "rp-heatf"}" title="${day} ${tm(h * 60)}: ${w.n ? "nothing tracked" : "still to come"}"></i>`;
        const cats = parts.filter((p) => w.cats[h][p.key]);
        const tot = cats.reduce((n, p) => n + w.cats[h][p.key], 0);
        let at = 0;
        const stops = cats.map((p) => {
          const c = `color-mix(in srgb, ${col[p.key]} ${Math.round((p.key === "none" ? 50 : 25) + (m / 60) * (p.key === "none" ? 50 : 75))}%, var(--sheet))`;
          return `${c} ${at}% ${(at += (w.cats[h][p.key] / tot) * 100)}%`;
        });
        return `<i style="background:linear-gradient(90deg, ${stops.join(", ")})" title="${esc(`${day} ${tm(h * 60)}: ${m}m${per} (${cats.map((p) => p.name).join(", ")})`)}"></i>`;
      });
      return `<span class="rp-heatd">${day}</span>${cells.join("")}`;
    })
    .join("");
  const foot = `<span></span>${hrs.map((h, i) => `<span class="rp-heath ${i % 2 ? "rp-heatodd" : ""}">${tm(h * 60)}</span>`).join("")}`;
  return statCard("When you worked", `Stronger color: more of the hour tracked${per ? ", on average" : ""}`, `<div class="rp-heat" style="grid-template-columns:34px repeat(${hrs.length},minmax(0,1fr))">${body}${foot}</div>`);
}

/* Goals for the period: project goals (scaled to the period's length) and weekly goals for kinds of time blocks. */
function statsGoals(r, d, tree) {
  const out = [];
  const t0 = today();
  // How much of the period has gone, counting only the days that count (and the part of today gone so far).
  const elapsedOf = (every) => {
    if (!r.live) return 1;
    const all = wdCount(r.from, r.to, every);
    const [a, b] = schedHours().map((h) => h * 60); // today goes by your Schedule hours, not midnight to midnight
    const gone = isWork(t0, every) ? Math.max(0, Math.min(1, (r.cutoff.min - a) / (b - a))) : 0;
    return all ? (wdCount(r.from, addDays(t0, -1), every) + gone) / all : 1;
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
    if (r.days === 1 && g.per !== "day") return; // a week's or month's goal says nothing about one day
    // A weekdays-only goal on a weekend day (or weekend days only) has nothing to measure.
    if (!wdCount(r.from, r.to, every)) return;
    const elapsed = elapsedOf(every);
    const target = Math.round(scale(g, every));
    const rule = `${kind === "goal" ? "goal" : "limit"} ${estText(g.mins)} a ${g.per}`;
    let status;
    let ok;
    if (kind === "goal") {
      if (mins >= target) [status, ok] = ["met ✓", true];
      else {
        ok = mins >= target * elapsed;
        status = `${elapsed ? (ok ? "on pace · " : "behind · ") : ""}${fmtDur(target - mins)} to go`;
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
/* What you're looking at when it isn't just yours (from an add-on), e.g. "Dana's plan"; the window is colored then. */
const notMine = () => ADDONS.notMine.map((f) => f()).find(Boolean) || "";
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
    ? `<div class="rp-runbar"><span class="rp-dot"></span><span class="rp-runtext">${esc(runLabel(snap.running))}</span>
       <b>${runTime(snap.running)}</b><button class="rp-pill rp-tiny" data-act-global="stoprunning">Stop</button></div>`
    : "";
  // "This week" / "This month" / "Today" is dark only while you're looking at the current period.
  const t0 = today();
  const atNow =
    v === "day" ? sameDay(ui.date, t0) : v === "days" || v === "schedule" ? sameDay(weekStartOf(ui.date), weekStartOf(t0)) : monthKey(ui.date) === monthKey(t0);
  const nowLabel = { day: "Today", months: "This month", weeks: "This week", days: "This week", schedule: "This week" }[v];
  return `<header class="rp-header">
    <div class="rp-hrow">
      <div class="rp-titles"><div class="rp-brand">${esc(notMine() || APP)}</div><h1 class="rp-big" id="rp-big">${headerTitle()}</h1></div>
      ${running}${gettingStartedPill(snap)}${planTop(snap)}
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

/* Days: a column too narrow for a block's time and estimate side by side ("11:30am–12:30pm ~2h15+ of 2h30"). */
function fitDays(root) {
  root.querySelectorAll(".rp-dcol").forEach((c) => c.classList.toggle("rp-dnarrow", c.clientWidth < 184));
}
/* The header row never wraps or squeezes its buttons: when it runs out of room, labels give way in steps
   (first the words next to icons, then the longer names, then the padding; on a narrow window, a second row), so nothing overlaps and the view tabs never move. */
function fitHeader(root) {
  // The title comes first: people beside it shrink to their pictures when it would be cut off.
  const row = root.querySelector(".rp-hrow");
  const big = row && row.querySelector(".rp-big");
  if (big) {
    row.classList.remove("rp-htight");
    row.classList.toggle("rp-htight", big.scrollWidth > big.clientWidth + 1);
  }
  const c = root.querySelector(".rp-controls");
  if (!c) return;
  const steps = ["rp-tight1", "rp-tight2", "rp-tight3", "rp-tight4"];
  c.classList.remove(...steps);
  for (const k of steps) {
    if (c.scrollWidth <= c.clientWidth + 1) return;
    c.classList.add(k);
  }
}

/* A redraw (the minute timer, a change elsewhere) must not lose a task being typed: find the same box again
   after it and put back its text, its pills and the cursor. */
function keepTyping(root) {
  const el = document.activeElement;
  if (!el || !root.contains(el) || !el.matches(".rp-add, .rp-madd, .rp-noteadd")) return null;
  const attrs = ["data-day", "data-pool", "data-sec", "data-addkey", "data-addkind", "data-rmtask", "data-noteadd", "data-row"].filter((a) => el.hasAttribute(a));
  const sel = `.${el.classList[0]}` + attrs.map((a) => `[${a}="${window.CSS.escape(el.getAttribute(a))}"]`).join("");
  const { value, _rpTok: toks, selectionStart: at } = el;
  // Scrolled away from it? Then the redraw doesn't pull you back.
  const r = el.getBoundingClientRect();
  const sc = el.closest(".rp-scroll")?.getBoundingClientRect();
  const seen = !sc || (r.bottom > sc.top && r.top < sc.bottom);
  acClose();
  return () => {
    const again = root.querySelector(sel);
    if (!again) return;
    again.value = again._rpWas = value;
    again._rpTok = toks;
    again.focus({ preventScroll: !seen });
    again.setSelectionRange(at, at);
    again.matches(AC_FIELDS) ? tkRow(again) : grow(again);
  };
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

/* Each minute: the running timer's time and Schedule's line for now, without reading the graph or redrawing. */
function updateClock(root) {
  const run = ui.snap?.running;
  if (run) {
    for (const b of root.querySelectorAll(".rp-timer.rp-running")) b.textContent = `■ ${openMinutes(run.open)}m`;
    const bar = root.querySelector(".rp-runbar b");
    if (bar) bar.innerHTML = runTime(run);
  }
  const line = root.querySelector(".rp-nowline");
  const now = new Date();
  if (line) line.style.top = `${(now.getHours() * 60 + now.getMinutes() - dayStartHour() * 60) * PPM}px`;
}

/* Beside the title, at the right, in the planning views and the Master list (Collaboration: whose plan you're looking at). */
function planTop(snap) {
  if (!(planningView() || ui.view === "master") || (ui.view === "day" && welcomeShown(snap))) return "";
  const html = ADDONS.planTop.map((f) => f(snap)).join("");
  return html ? `<div class="rp-plantop">${html}</div>` : "";
}
function render() {
  const root = document.getElementById(PANEL_ID);
  if (!root) return;
  if (ui.editing) return; // never redraw under someone's typing; saving redraws
  if (ui.barDrag) return void (ui.heldRender = true); // nor under a bar being dragged; letting go redraws

  const scroll = {};
  root.querySelectorAll("[data-scroll]").forEach((el) => (scroll[el.dataset.scroll] = el.scrollTop));
  const focused = document.activeElement && root.contains(document.activeElement) && document.activeElement.classList.contains("rp-filter");
  const typing = keepTyping(root);
  ptipClear();
  // The month picked in the sidebar isn't carried between Months and the other views.
  if (ui.inMonths !== (ui.view === "months")) ui.planMonth = null;
  ui.inMonths = ui.view === "months";
  let snap;
  try {
    snap = snapshot();
    ui.lastCount = snap.tasks.filter((x) => !x.someday).length;
    ui.snap = snap;
    ui.org = organize(snap);
    ui.dragTask = null; // what was being dragged is redrawn
    firstOpen(snap);
    // A task's notes stay expanded only while you're on it.
    if (ui.allNotes && ui.allNotes !== ui.pop && !(ui.view === "master" && ui.mpath[ui.mpath.length - 1] === `t:${ui.allNotes}`)) ui.allNotes = null;
    const views = { day: viewDay, days: viewDays, weeks: viewWeeks, months: viewMonths, schedule: viewSchedule, process: viewProcess, stats: viewStats };
    // An add-on can take over a planning view (Collaboration: Team).
    const over = ADDONS.planBody.map((f) => f(snap)).join("");
    const body = over ? over : ui.view === "day" && welcomeShown(snap) ? viewWelcome(snap) : views[ui.view] ? views[ui.view](snap) : ADDONS.views[ui.view] ? ADDONS.views[ui.view].view(snap) : ui.masterMode === "due" ? viewBoard(snap) : viewMiller(snap);
    // Close the popup once its task is done or deleted (one opened on a finished task stays while the block exists)
    if (ui.pop && !snap.taskMap[ui.pop] && !(ui.popDone && getString(ui.pop) != null)) ui.pop = null;
    const pop = ui.pop ? `<div class="rp-popbg"><div class="rp-pop" data-scroll="pop-${esc(ui.pop)}">${taskDetail(ui.pop, snap, organize(snap))}</div></div>` : "";
    root.querySelector(".rp-panel").classList.toggle("rp-notmine", !!notMine());
    root.querySelector(".rp-panel").innerHTML = headerHtml(snap) + `<div class="rp-body">${body}</div>` + pop;
  } catch (e) {
    console.error("[planner]", e);
    root.querySelector(".rp-panel").innerHTML = `<div class="rp-empty" style="padding:30px">Block &amp; Conquer error: ${esc(e.message)}</div>`;
    return;
  }
  document.getElementById(FLOAT_ID)?.remove();
  root.querySelectorAll("[data-scroll]").forEach((el) => scroll[el.dataset.scroll] && (el.scrollTop = scroll[el.dataset.scroll]));
  if (ui.view === "process") fitProcFilter(root);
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
  placeSaving();
  fitNotes(root);
  trackMonth(root);
  fitHeader(root);
  fitDays(root);
  if (ui.view === "schedule" && !scroll.sched) {
    const sb = root.querySelector('[data-scroll="sched"]');
    if (sb) sb.scrollTop = Math.max(0, (8 - dayStartHour()) * 60 * PPM);
  }
  // Phones: Days opens scrolled to today.
  if (ui.view === "days" && window.matchMedia("(max-width: 760px)").matches && !scroll.days) root.querySelector(".rp-dcol.rp-istoday")?.scrollIntoView({ block: "start" });
  const miller = root.querySelector(".rp-miller");
  if (miller) miller.scrollLeft = miller.scrollWidth;
  // Rows of tabs that scroll sideways on a phone: keep the one you're on in view.
  root.querySelectorAll("[data-tabstrip]").forEach((el) => {
    const on = el.querySelector(".rp-on");
    if (on) el.scrollLeft += on.getBoundingClientRect().left - el.getBoundingClientRect().left - (el.clientWidth - on.offsetWidth) / 2;
  });
  const madd = root.querySelector(".rp-madd");
  const again = ui.refocus && root.querySelector(ui.refocus);
  ui.refocus = null;
  if (again) again.focus();
  else if (madd) madd.focus();
  else if (!document.activeElement || document.activeElement === document.body) root.focus({ preventScroll: true });
  if (typing) typing();
  if (focused) {
    const f = root.querySelector(".rp-filter");
    if (f) {
      f.focus();
      f.setSelectionRange(f.value.length, f.value.length);
    }
  }
}

/* Run one user action as a single undoable step. */
/* One action at a time: a second click while the first is still writing waits its turn, so each records its own
 * undo step. Resolves to what fn returned (undefined if it failed). */
let actQueue = Promise.resolve();
let actWaiting = 0;
let actEnded = 0; // when the last one finished
/* opts, for adding several tasks in a row: burst = redraw once, after the last of them; whenIdle = and not while you're
 * still typing, or dragging, the next one (a redraw reads the whole graph again). */
function act(fn, label = "last change", opts = {}) {
  actWaiting++;
  const run = () => actOne(fn, label, opts);
  const p = actQueue.then(run, run);
  actQueue = p.catch(() => {});
  return p;
}
let redrawTimer = null;
let typedAt = 0;
const TYPING_MS = 600;
function renderWhenIdle() {
  clearTimeout(redrawTimer);
  // In a field that saves when you leave it, a redraw would lose what you've typed so far.
  const el = document.activeElement;
  const unsaved = el?.matches?.("[data-hold]") && el.value !== el.defaultValue;
  const wait = ac || ui.dragTask || unsaved ? TYPING_MS : typedAt + TYPING_MS - Date.now();
  if (wait > 0) redrawTimer = setTimeout(renderWhenIdle, wait);
  else if (!actWaiting) render();
}
/* opts.step is filled in with the undo step it made, if it changed anything. */
async function actOne(fn, label, opts) {
  const { burst, whenIdle } = opts;
  invalidate();
  pastTouched = [];
  txn = [];
  tagScan = [];
  let out;
  try {
    out = await fn();
    if (tagScan.length) {
      const lines = tagScan;
      tagScan = [];
      await rememberTags(lines);
    }
  } catch (e) {
    console.error("[block-and-conquer]", e);
    // Whatever was written before the error stays undoable as this step.
    toast(`Couldn't finish: ${label}${txn.length ? " (Undo takes back what was done)" : ""}`);
  }
  if (txn.length) {
    opts.step = { label, ops: txn };
    undoStack.push(opts.step);
    if (undoStack.length > 50) undoStack.shift();
  }
  txn = null;
  if (pastTouched.length) forgetPast(...pastTouched);
  invalidate();
  actWaiting--;
  actEnded = Date.now();
  if (whenIdle) renderWhenIdle();
  else if (!burst || !actWaiting) render();
  scheduleTTSync();
  refreshRoamTimers();
  return out;
}
// Undo waits for an action still writing, so it takes back that one.
function undo() {
  actWaiting++;
  const run = () => undoOne().finally(() => actWaiting--);
  const p = actQueue.then(run, run);
  actQueue = p.catch(() => {});
  return p;
}
async function undoOne() {
  const step = undoStack.pop();
  if (!step) return;
  undoKept = false;
  const failed = [];
  for (const op of [...step.ops].reverse()) {
    try {
      await op.fn();
    } catch (e) {
      console.error("[block-and-conquer] undo", e);
      failed.unshift(op);
    }
  }
  // What didn't work stays as the next step, to try once more. After that it's let go, so the steps before it can be undone.
  if (failed.length && !step.failed) undoStack.push({ ...step, ops: failed, failed: true });
  forgetPast();
  actEnded = Date.now();
  ttTied = null;
  runBefore = { uid: null, mins: 0 };
  if (step.procUid && ui.proc) ui.proc.seen.delete(step.procUid); // bring the card back in Process mode
  invalidate();
  render();
  scheduleTTSync();
  refreshRoamTimers();
  if (failed.length) return toast(step.failed ? `Still couldn't undo: ${step.label}. Skipped it.` : `Couldn't undo${failed.length < step.ops.length ? " all of" : ""}: ${step.label}. Undo again to retry.`);
  toast(`Undid: ${step.label}${undoKept ? ". Kept what was added since." : ""}`);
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
/* A message with one button you can take or leave. It never has to be dismissed: it goes with your next click or key
 * anywhere else, or by itself after a few seconds (not while you're pointing at it). */
function offer(text, label, fn) {
  toast(text);
  const old = document.querySelector(`#${PANEL_ID} .rp-toast`);
  if (!old) return;
  const t = old.cloneNode(true); // toast() removes its own soon; this one keeps its own time
  old.replaceWith(t);
  t.classList.add("rp-offer");
  t.setAttribute("role", "status");
  const b = document.createElement("button");
  b.textContent = label;
  t.appendChild(b);
  let timer = 0;
  const away = (e) => !t.contains(e.target) && close();
  const close = () => {
    clearTimeout(timer);
    document.removeEventListener("mousedown", away, true);
    document.removeEventListener("keydown", away, true);
    t.remove();
  };
  const wait = () => ((timer = setTimeout(close, 8000)), undefined);
  t.addEventListener("mouseenter", () => clearTimeout(timer));
  t.addEventListener("mouseleave", wait);
  t.addEventListener("click", (e) => {
    e.stopPropagation(); // not a click on the view under it
    if (e.target !== b) return;
    close();
    fn();
  });
  document.addEventListener("mousedown", away, true);
  document.addEventListener("keydown", away, true);
  wait();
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
    ...coWelcomeStep(),
    { done: !!org.tree, title: "Set up categories and projects", text: "An outline on one page, like Work › Website redesign. Tasks join a project when they mention it.", act: "welcome:setup", btn: "Set up" },
    { done: weekPlanned, title: "Plan this week", text: "Drag tasks and projects from the sidebar onto this week in Weeks.", act: "welcome:weeks", btn: "Open Weeks" },
    ...(tagsOnTasks(snap).length && !Object.keys(tagStyles()).length
      ? [{ done: false, optional: true, title: "Choose your tags", text: `${tagsOnTasks(snap).length} tags are on your open tasks. Pick the ones to offer when you type # (optional).`, act: "choosetags", btn: "Choose tags" }]
      : []),
    { done: blocks, title: "Block out your days", text: "Draw time blocks on Schedule (Deep work, Meetings…), start from a typical week, or skip time blocks and just use morning, afternoon and evening.", act: "welcome:schedule", btn: "Open Schedule" },
  ];
}
/* Decided the first time the planner opens: a graph that already has projects and plans is set up, so it gets neither
   the welcome nor the Getting started pill (Settings › Show the welcome still brings it back). */
function firstOpen(snap) {
  if (setting("welcomeDone", null) !== null) return;
  // Someone new in a graph their teammates set up still gets asked about Collaboration.
  const setUp = !!organize(snap).tree && Object.keys(snap.plans).length > 0 && coWelcomeStep().every((s) => s.done);
  setSetting("welcomeDone", setUp);
  if (setUp) setSetting("welcomeQuiet", true);
}
const welcomeShown = (snap) => (firstOpen(snap), !setting("welcomeDone", false) && (ui.welcome || !welcomeSteps(snap).every((s) => s.done || s.optional)));
function viewWelcome(snap) {
  const steps = welcomeSteps(snap);
  const next = steps.findIndex((s) => !s.done);
  const num = (i) => steps.slice(0, i + 1).filter((s) => !s.optional).length;
  const p = (t) => `<span class="rp-pagename">${esc(t)}</span>`;
  return `<div class="rp-single rp-scroll"><div class="rp-welcome">
    <h2 class="rp-whead">Welcome to Block &amp; Conquer</h2>
    <p class="rp-wlede">Plan your to-dos from month to week to day, give each day time blocks, and see where your time went. Your tasks stay plain Roam blocks, right where you wrote them.</p>
    <div class="rp-wsteps">${steps
      .map(
        (s, i) => `<div class="rp-wstep ${s.done ? "rp-done" : ""}"><span class="rp-wnum">${s.done ? "✓" : s.optional ? "+" : num(i)}</span>
        <div class="rp-wtext"><b>${esc(s.title)}</b><div>${esc(s.text)}</div></div>
        ${s.alt && !s.done ? `<button class="rp-pill" data-act-global="${s.alt}">${s.altBtn}</button>` : ""}${s.act && !s.done ? `<button class="rp-pill ${i === next ? "rp-primary" : ""}" data-act-global="${s.act}">${esc(s.btn)}</button>` : ""}</div>`
      )
      .join("")}</div>
    <div class="rp-wnotes">
      <div><b>What it writes, and where</b><br>Plans go on year pages like ${p(yearTitle(today().getFullYear()))}. Setup lives on ${p(projectsTitle())} and, if you use them, ${p(`${prefix()}/Tags`)} and ${p(`${prefix()}/People`)}. Your tasks are never moved.</div>
      <div><b>Open it any time</b><br>The button in Roam's top bar, Block &amp; Conquer in the left sidebar, or ⌘⇧P (Ctrl+Shift+P on Windows).</div>
    </div>
    <div class="rp-wfoot"><button class="rp-pill rp-wskip" data-act-global="welcome:skip">${welcomeSteps(snapshot()).every((s) => s.done || s.optional) ? "Close" : "Skip, I'll look around"}</button><span>This page goes away once the steps are done, or when you skip it; bring it back from <b>Getting started</b> in the header, or in Settings. Labs (Roadmaps, Collaboration) are in Settings.</span></div>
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
    for (const m of t.raw.matchAll(/#\[\[((?:[^\[\]]|\[[^\[\]]*\])+)\]\]|\[\[((?:[^\[\]]|\[[^\[\]]*\])+)\]\]|(?:^|\s)#([\w\-/]+)/g)) {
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
        return `<div class="rp-pvgroup" data-setupdrop="${i}"><div class="rp-pvcat">${icon("c")}<input class="rp-pvcatname" data-hold data-setupcat="${i}" value="${esc(cat)}" aria-label="Category name" title="Click to rename">${st.cats.length > 1 ? x(`setup:rmcat:${i}`, `Remove ${esc(cat)}`) : ""}</div>${mine
          .map((p) => `<div class="rp-pvproj rp-pvmine" draggable="true" data-setupdrag="${esc(p)}" title="Drag onto the category it belongs to">${grip}${icon("p")}${esc(p)}</div>`)
          .join("")}${kids.map((k, j) => `<div class="rp-pvproj">${icon("p")}<span>${esc(k)}</span>${x(`setup:rmkid:${i}:${j}`, `Leave out ${esc(k)}`)}</div>`).join("")}</div>`;
      })
      .join("") + `<button class="rp-link rp-pvadd" data-act-global="setup:addcat">+ Category</button>`;
  return `<div class="rp-single rp-scroll"><div class="rp-setup2">
    <div class="rp-setupmain">
      <h2 class="rp-whead">Set up categories and projects</h2>
      <p class="rp-wlede">They live as an outline on one page, <span class="rp-pagename">${esc(projectsTitle())}</span>. Top-level blocks are categories; the blocks under them are projects, and anything deeper is a milestone (these defaults can be changed in each item's menu). A task joins a project when it mentions it, like <span class="rp-pagename">Send invoice #[[Acme]]</span>, or when it's written on that project's page.</p>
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
/* Part of getting started: shown while a new graph still has setup steps left, then never again (a graph that was
   already set up never sees it). */
function unfiledBanner(org, snap) {
  if (setting("unfiledDismissed", false) || setting("welcomeQuiet", false)) return "";
  if (welcomeSteps(snap).every((x) => x.done || x.optional)) return "";
  const loose = org.inbox.length + org.triage.length;
  if (loose < 10) return "";
  return `<div class="rp-unfiled"><span><b>${loose} of your open tasks aren't in a project yet.</b> They still show in Weeks and Days. ${
    org.triage.length
      ? `${org.triage.length} of them are more than ${staleDays()} days old: Triage takes you through those, a page at a time, to keep, plan, file or let go of each one.`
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
    `<div class="rp-stmini" aria-hidden="true">${[...Array(5)].map(() => `<div>${w.days.map((l) => { const b = parseBlock(l); return `<i class="rp-c-${w.colors[b.name.toLowerCase()] || "slate"}" style="flex:${Math.max(0, b.end - b.start) / 30}"></i>`; }).join("")}</div>`).join("")}</div>`;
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
  const pageUid = await ensureTemplatesHome();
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
    for (const l of w.days) if (!getDayPlans([d])[ymd(d)].sections.some((x) => x.label === l)) await createSection(plan.planUid, l);
    await reorderSections(d);
  }
}

/* Skipped the welcome with steps still to do? A small pill in the header brings it back. */
function gettingStartedPill(snap) {
  if (!setting("welcomeDone", false) || setting("welcomeQuiet", false) || ui.view === "process") return "";
  const st = welcomeSteps(snap).filter((x) => !x.optional);
  const done = st.filter((x) => x.done).length;
  return done < st.length ? `<button class="rp-pill" data-act-global="welcome:show" title="Getting started: show the welcome and its setup steps">Getting started ${done}/${st.length}</button>` : "";
}
/* ------------------------------------------------------------------- events */

function cardInfo(el) {
  const c = el.closest(".rp-card, .rp-proj, .rp-trow[data-project], .rp-mitem[data-project], .rp-pill[data-project]");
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

/* Click a task's text to edit it in place, or to add notes to it (-- starts one, as in a new task) (in the Master list columns, click the selected task's text, like renaming in Finder). */
function startEdit(el, uid, node = null) {
  const raw = getString(uid);
  if (raw == null) return;
  const [prefix, inBox, ending] = splitBox(raw);
  const before = node ? node.label : inBox;
  const ta = document.createElement("textarea");
  ta.className = "rp-edit";
  ta.value = ta._rpWas = before;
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
      const { text, notes } = editedNotes(before.trim(), v);
      return act(async () => {
        if (text !== before.trim()) await updateBlock(uid, `${prefix || "{{[[TODO]]}} "}${text}${ending}`);
        await addNotes(uid, notes);
      }, text === before.trim() ? "add note" : "edit task").then(refocus);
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

/* A task's text after an edit: the text itself, and any notes typed after it. A -- that was already there stays. */
function editedNotes(before, v) {
  const keep = !noteMarks(before).length ? 0 : v.startsWith(before) ? before.length : v.length;
  const { text, notes } = splitNotes(v.slice(keep));
  return { text: `${v.slice(0, keep)}${text}`.trim() || before, notes };
}
/* The details' note box: Enter saves the note and leaves the box open for the next one. */
function saveNote(input) {
  const s = input.value.trim();
  const uid = input.dataset.noteadd;
  if (!s) return;
  input.value = input._rpWas = "";
  grow(input);
  const { text, notes } = splitNotes(s);
  const all = [text, ...notes].filter(Boolean);
  const uids = all.map(() => gen());
  uids.forEach((u) => (ui.newNotes = ui.newNotes || new Set()).add(u));
  // They show right away; writing them down (and the redraw after) comes behind.
  input.closest(".rp-notebox")?.insertAdjacentHTML("beforebegin", all.map((x, i) => noteLine(uids[i], x)).join(""));
  typedAt = Date.now();
  return act(() => addNotes(uid, all, uids), "add note", { burst: true, whenIdle: true });
}
/* Click a note in a task's details to edit it in place. Enter or clicking away saves, Escape doesn't; Enter on an emptied
 * note deletes it (unless something is written under it). */
function editNote(el) {
  const uid = el.dataset.note;
  const raw = getString(uid);
  const span = el.querySelector(".rp-cline > span:last-child");
  if (raw == null || !span) return;
  const [prefix, before, ending] = splitBox(raw); // a subtask keeps its checkbox
  const ta = document.createElement("textarea");
  ta.className = "rp-noteedit";
  ta.value = ta._rpWas = before;
  ta.rows = 1;
  ui.editing = true;
  span.replaceWith(ta);
  const size = () => {
    ta.style.height = "auto";
    ta.style.height = `${ta.scrollHeight}px`;
  };
  size();
  ta.focus();
  ta.setSelectionRange(before.length, before.length);
  let finished = false;
  const finish = (save, enter) => {
    if (finished) return;
    finished = true;
    ui.editing = false;
    typedAt = Date.now();
    const v = ta.value.replace(/\s*\n+\s*/g, " ").trim();
    const gone = save && enter && !v && !childrenOf(uid).length;
    const { text, notes } = save && v && v !== before ? editedNotes(before, v) : { text: before, notes: [] };
    // As it'll be, right away: the redraw waits, so it doesn't swallow the click that got you here.
    const uids = notes.map(() => gen());
    const depth = +el.dataset.depth;
    let last = el; // new notes go after it and what's under it
    while (last.nextElementSibling?.dataset.depth > depth) last = last.nextElementSibling;
    last.insertAdjacentHTML("afterend", notes.map((x, i) => noteLine(uids[i], x, depth)).join(""));
    if (gone) el.remove();
    else el.outerHTML = noteLine(uid, prefix + text + ending, depth);
    if (enter) document.getElementById(PANEL_ID)?.focus({ preventScroll: true });
    const opts = { burst: true, whenIdle: true };
    if (gone) return act(() => deleteBlock(uid), "delete note", opts);
    if (text === before && !notes.length) return renderWhenIdle();
    return act(async () => {
      if (text !== before) await updateBlock(uid, prefix + text + ending);
      const at = notes.length && parentOf(uid);
      for (const [i, x] of notes.entries()) await createBlock(at.parent, x, at.order + 1 + i, uids[i]);
    }, "edit note", opts);
  };
  ta.addEventListener("keydown", (ev) => {
    ev.stopPropagation();
    if (ev.key !== "Escape" && (ev.key !== "Enter" || ev.shiftKey)) return;
    ev.preventDefault();
    finish(ev.key === "Enter", true);
  });
  ta.addEventListener("input", () => (undash(ta), size()));
  ta.addEventListener("blur", () => finish(true, false));
}
/* Clicking away keeps what you typed. The redraw waits, so it doesn't swallow that click. */
function onFocusOut(e) {
  const el = e.target;
  if (el.dataset?.hints) setTimeout(() => el.isConnected && tkRow(el), 0);
  if (el.matches?.("[data-row]")) {
    // Today's + Task box, left empty: back to its buttons.
    setTimeout(() => {
      if (document.activeElement?.matches("[data-row]")) return; // a redraw put it back
      const box = document.querySelector(`#${PANEL_ID} [data-row]`);
      if (box?.value.trim() || box?._rpTok?.length) return;
      ui.dayAdding = null;
      typedAt = Date.now();
      renderWhenIdle();
    }, 0);
    return;
  }
  if (!el.matches?.(".rp-noteadd")) return;
  setTimeout(() => {
    if (document.activeElement?.matches(".rp-noteadd")) return; // a redraw put it back
    ui.noting = null;
    if (!el.value.trim()) return ((typedAt = Date.now()), renderWhenIdle());
    saveNote(el);
  }, 0);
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
  if (t.classList.contains("rp-popbg") || t.closest("[data-popclose]")) {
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
  const ref = t.closest("[data-ref]");
  if (ref) {
    e.stopPropagation();
    return openInSidebar(ref.dataset.ref, false);
  }
  const note = t.closest("[data-note]");
  if (note) {
    e.stopPropagation();
    if (t.tagName !== "TEXTAREA") editNote(note);
    return;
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
    if (el.dataset.view === "master" && ui.view !== "master") ui.masterMode = "columns"; // the Master list always opens in columns
    ui.view = el.dataset.view;
    ui.adding = ui.dayAdding = null;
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
    }
    if (v === "weeks" || v === "months") ui.planMonth = null;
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
  if ((el = closestData(t, "unorder"))) {
    const key = el.dataset.unorder;
    return act(async () => {
      const list = taskOrders()[key];
      if (list) await deleteBlock(list.uid);
    }, "sort by due date");
  }
  if ((el = closestData(t, "addcol"))) {
    ui.adding = { col: Number(el.dataset.addcol), kind: el.dataset.addkind };
    return render();
  }
  if ((el = closestData(t, "collapse"))) {
    ui.collapsed[el.dataset.collapse] = !ui.collapsed[el.dataset.collapse];
    return render();
  }
  if (!t.closest(".rp-tplmenu")) document.querySelectorAll(`#${PANEL_ID} .rp-tplmenu.rp-open`).forEach((m) => m.classList.remove("rp-open"));
  if ((el = closestData(t, "tplmenu"))) return el.parentElement.classList.toggle("rp-open");
  if ((el = closestData(t, "tplact"))) return onTemplate(el.dataset.tplact, el.dataset.tplname);
  if ((el = closestData(t, "tpl"))) return onTemplate(el.dataset.tpl);
  if ((el = closestData(t, "pfpage"))) {
    const f = procFilter();
    const l = el.dataset.pfpage;
    // An active filter chip just comes off; any other chip includes, or with Shift/Alt excludes.
    if (f.inc.has(l) || f.exc.has(l)) return procFilterToggle(l, el.dataset.pfname, f.exc.has(l));
    return procFilterToggle(l, el.dataset.pfname, e.shiftKey || e.altKey);
  }
  if ((el = closestData(t, "proc"))) return onProc(el.dataset.proc);
  if ((el = closestData(t, "bgoal"))) return editBlockGoal(el.dataset.bgoal);
  if ((el = closestData(t, "tbedit"))) return editTimeBlock(el.dataset.tbedit, parseYmd(el.dataset.date));
  if ((el = closestData(t, "tbadd"))) return addTimeBlock(parseYmd(el.dataset.tbadd));
  if ((el = closestData(t, "act-global"))) return onGlobal(el.dataset.actGlobal);
  const mk = closestData(t, "mkey");
  if (mk && Date.now() - heldAt < 1000) return; // held for its menu (phones), not tapped
  if (mk && !t.closest("[data-act]")) {
    const col = Number(mk.dataset.col);
    ui.mpath = [...ui.mpath.slice(0, col), mk.dataset.mkey];
    ui.mcol = col;
    ui.adding = null;
    return render();
  }
  const a = t.closest("[data-act]")?.dataset.act;
  if (!a) return;
  if (PLAN_ACTS.has(a)) return planning(t.closest("[data-task]")?.dataset.task, () => onAct(a, e, t));
  return onAct(a, e, t);
}
/* Planning a task, on the right plan: an add-on can ask whose (Collaboration). fn runs with that plan in place. */
const PLAN_ACTS = new Set(["today", "tomorrow", "day", "week", "month", "plancal"]);
async function planning(uid, fn, text) {
  const run = uid || text ? ADDONS.planFor[0] : null;
  return run ? run(uid ? getString(uid) : text, fn) : fn();
}
async function onAct(a, e, t) {
  if (a === "edittitle") {
    e.stopPropagation();
    const d = t.closest(".rp-detail");
    const txt = d && d.querySelector(".rp-dtext");
    if (txt) startEdit(txt, d.dataset.task);
    return;
  }
  if (a === "allnotes") {
    e.stopPropagation();
    const uid = t.closest("[data-task]")?.dataset.task;
    ui.allNotes = ui.allNotes === uid ? null : uid;
    return render();
  }
  if (a === "addnote") {
    e.stopPropagation();
    ui.noting = t.closest("[data-task]")?.dataset.task;
    ui.newNotes = new Set();
    ui.refocus = ".rp-noteadd";
    return render();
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
  // These buttons hold an icon, so read the node from the button, not from the icon that was clicked.
  const nodeOfBtn = t.closest("[data-act]")?.dataset.node;
  if (a === "nodedone") {
    e.stopPropagation();
    t.checked = false;
    return nodeDone(nodeOfBtn);
  }
  if (a === "nodectx") {
    e.stopPropagation();
    return nodeOfBtn && showContext(nodeOfBtn);
  }
  if (a === "nodestop") {
    e.stopPropagation();
    return stopRunning();
  }
  if (a === "nodestart") {
    e.stopPropagation();
    return startNode(nodeByUid(nodeOfBtn));
  }
  if (a === "nodemenu") {
    e.stopPropagation();
    return nodeOfBtn && openNodeMenu(nodeOfBtn);
  }
  const info = cardInfo(t);
  if (!info) return;
  const uid = info.taskUid;
  const d = ui.view === "day" || ui.view === "days" ? ui.date : today();
  if (info.project && info.kind === "day" && info.entryUid) {
    if (a === "start") return startEntry(info.entryUid, e.shiftKey);
    if (a === "stop") return stopRunning();
    if (a === "times") return editTimes({ project: info.project }, info.entryUid);
    if (a === "aside") {
      const m = await pickEstimate(info.hours, [], "Set aside time");
      if (m !== undefined) return act(() => updateBlock(info.entryUid, projectLine(info.project, m)), "set aside time");
      return;
    }
  }
  if (info.project && a === "remove") return info.entryUid && (await okToRemove([info.entryUid])) && act(() => deleteBlock(info.entryUid), "remove from plan");
  if (!uid) return;
  switch (a) {
    case "check":
      return act(() => setDone(uid, t.checked), t.checked ? "check off" : "uncheck");
    case "today":
      return sayPlanned(uid, "today", () => act(() => planForDay(uid, ui.view === "day" ? ui.date : today()), "plan for today"));
    case "tomorrow":
      return act(async () => {
        const target = addDays(info.kind === "day" ? ui.date : today(), 1);
        if (info.kind === "day" && !info.hasSessions) {
          // Already planned for tomorrow? Then it just comes off this day, with its notes joining it there.
          const there = getDayPlans([target])[ymd(target)]?.sections.flatMap((s) => s.entries).find((x) => x.taskUid === uid);
          if (there) {
            await moveNotes(info.entryUid, there.uid);
            await deleteBlock(info.entryUid);
          } else await moveBlock(info.entryUid, await ensureSection(target, null));
          await syncStart(uid);
        } else {
          await planForDay(uid, target);
        }
      }, "move to tomorrow");
    case "day": {
      const date = await pickDate("Plan for which day?", false);
      if (date) return act(() => planForDay(uid, date), "plan for a day");
      return;
    }
    case "week":
      return sayPlanned(uid, "this week", () => act(() => place({ taskUid: uid }, { kind: "pool", title: weekTitle(d) }, info.kind === "pool" ? info : null), "plan for this week"));
    case "month":
      return act(() => place({ taskUid: uid }, { kind: "pool", title: monthTitle(ui.view === "months" ? ui.date : today()) }), "plan for a month");
    case "due": {
      const date = await pickDate("Due date", true, snapshot().taskMap[uid]?.due);
      if (date !== undefined) return act(() => setDue(uid, date), "due date");
      return;
    }
    case "times":
      return editTimes(uid, info.entryUid);
    case "estimate": {
      const m = await pickEstimate(snapshot().taskMap[uid]?.estimate || null, lineTags(getString(uid)));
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
      return act(() => unplanEntry(info.entryUid, uid), "remove from plan");
    case "open":
      return openInSidebar(uid, false);
    case "delete":
      const how = await confirmDeleteTask(uid);
      if (how === "keep") return act(() => untaskBlocks([uid]), "remove to-do");
      if (how !== "delete") return;
      return act(() => deleteTask(uid), "delete task");
    case "context":
      return showContext(uid);
    case "start":
      return startEntry(info.entryUid, e.shiftKey);
    case "stop":
      return act(async () => {
        for (const p of Object.values(getDayPlans())) for (const s of p.sections) for (const en of s.entries) if (en.uid === info.entryUid && en.open) await stopSession(en.open);
      }, "stop timer");
  }
}

/* ▶ on a day's line. With Shift: when you started, or the times you worked, if you forgot. */
async function startEntry(entryUid, ask) {
  if (!ask) return act(() => startTimer(entryUid), "start timer").then((ok) => ok && sayStarted());
  const ans = await promptBox("When did you start? Or start and finish", "20 (minutes ago), 9:40 or 9:40-10:15");
  if (!ans) return;
  const day = parseYmd(entryDay(entryUid) || ymd(today()));
  const r = parseRange(ans, day);
  if (r?.late) return toast("That's still to come.");
  if (r) {
    await act(() => logTime(entryUid, day, r.from, r.to), "log time");
    return toast(`Logged ${tmRange(r.from, r.to)} (${fmtMin(spanMin(r.from, r.to))})`);
  }
  const from = parseStartedAgo(ans);
  if (!from) return toast("Couldn't read that. Try 20 (minutes ago), 1h15m, 9:40pm, or 9:40-10:15.");
  return act(() => startTimer(entryUid, from), "start timer").then((ok) => ok && sayStarted());
}
async function editTimes(of, entryUid) {
  const r = await editTimesModal(of, parseYmd((entryUid && entryDay(entryUid)) || ymd(today())));
  if (r && (r.set.length || r.del.length || r.add.length)) return act(() => saveTimes(of, r), "tracked time");
}
async function startNode(n) {
  if (!n) return;
  if (await act(() => startProject(n.title), "start timer")) sayStarted(ui.view !== "day" ? `Timer started on ${n.label}. It's on today.` : "");
}

/* In the Master list, where you can't see the plan you're adding to, a message says what happened. */
async function sayPlanned(uid, when, plan) {
  if (ui.view !== "master") return plan();
  const t = today();
  const on = () => {
    const p = planState(uid, snapshot());
    return { here: when === "today" ? p.days.some((d) => sameDay(d, t)) : p.weeks.some((w) => sameDay(w, weekStartOf(t))), later: p.days.filter((d) => d > t) };
  };
  const was = on();
  await plan();
  const now = on();
  if (!now.here) return; // it didn't work, and that has its own message
  const from = was.later.find((d) => !now.later.some((x) => sameDay(x, d)));
  toast(was.here ? `Already planned for ${when}` : from ? `Moved from ${shortDate(from)} to ${when}` : `Added to ${when}`);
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
  if ((el = closestData(t, "stcolor"))) {
    const n = nodeByUid(el.dataset.stcolor);
    if (n)
      modal(
        `<div class="rp-modal-title">${esc(n.label)}</div><div class="rp-row rp-swatches"><button class="rp-swatch ${n.color ? "" : "rp-on"}" data-v="" title="${n.parent ? "Same as its category" : "No color"}">∅</button>${BLOCK_COLORS.map((c) => `<button class="rp-swatch rp-c-${c} ${n.color === c ? "rp-on" : ""}" data-v="${c}" title="${c}"></button>`).join("")}</div>`,
        (bg, done) => bg.querySelectorAll("[data-v]").forEach((b) => b.addEventListener("click", () => done(b.dataset.v)))
      ).then((v) => v !== undefined && act(() => setNodeAttr(n, "color", v || null), "color"));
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
    setSetting("tagsInherited", t.checked);
    render();
    return true;
  }
  return false;
}

async function onProc(cmd) {
  const [k, ...rest] = cmd.split(":");
  const arg = rest.join(":");
  if (k === "open") {
    ui.proc = { source: arg || "triage", mode: "groups", group: null, seen: new Set() };
    ui.procFilter = null; // a fresh visit starts unfiltered
    ui.view = "process";
    return render();
  }
  if (k === "src") {
    ui.proc = { source: arg, mode: "groups", group: null, seen: new Set() };
    return render();
  }
  if (k === "groupby") {
    setSetting("triageGroup", arg);
    return render();
  }
  if (k === "zoom") {
    setSetting("triageZoom", arg);
    return render();
  }
  if (k === "place") {
    setSetting("triagePlace", procPlace() === "page" ? "task" : "page");
    return render();
  }
  if (k === "sort") {
    setSetting("triageSort", procSort() === "edited" ? "created" : "edited");
    return render();
  }
  if (k === "check") {
    // Show it ticked and struck through for a moment, then mark it done (it then leaves the list).
    const row = [...document.querySelectorAll(`#${PANEL_ID} .rp-pgcb`)].find((b) => b.dataset.proc === `check:${arg}`)?.closest(".rp-pgtask");
    if (row) {
      if (row.classList.contains("rp-pgticked")) return;
      row.classList.add("rp-pgticked");
      await new Promise((res) => setTimeout(res, 700));
    }
    return act(() => setDone(arg, true), "done (Process)");
  }
  if (k === "groups") {
    ui.proc.mode = "groups";
    ui.proc.group = null;
    ui.proc.seen = new Set();
    return render();
  }
  if (k === "one") {
    // Going through one group remembers how it was grouped, so the queue holds still while you work.
    const by = procGrouping();
    const g = arg ? procGroups(procList(snapshot()), by).find((x) => x.key === arg) : null;
    ui.proc.mode = "tasks";
    ui.proc.group = g ? { key: g.key, by, label: g.label, kind: g.kind, period: g.period } : null;
    ui.proc.seen = new Set();
    return render();
  }
  if (k === "do") return procDecide(arg);
  if (k === "pf") {
    const f = procFilter();
    if (arg === "more") f.more = !f.more;
    if (arg === "hide" || arg === "show") f.hidden = arg === "hide";
    if (arg === "clear") {
      f.inc.clear();
      f.exc.clear();
      f.q = "";
    }
    return render();
  }
  if (k === "page") {
    const pu = pageUidByTitle(arg);
    if (pu) openInSidebar(pu, true);
    return;
  }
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
    return items.length ? triageAll(items, "someday") : undefined;
  }
  if (kind === "carry") {
    const d = ui.date;
    const items = leftBehind(snap).filter((x) => x.level === "day");
    return act(async () => {
      for (const x of items) await planForDay(x.task.uid, d);
    }, "plan what was left behind");
  }
  if (kind === "carryweek") {
    const items = leftBehind(snap).filter((x) => x.level !== "day");
    return act(async () => {
      for (const x of items) await place({ taskUid: x.task.uid }, { kind: "pool", title: weekTitle(today()) });
    }, "plan what was left behind");
  }
}

async function onTemplate(kind, name) {
  const ws = weekStartOf(ui.date);
  const tpls = getTemplates();
  const tpl = tpls.find((x) => x.name === name);
  if (kind === "save") {
    const nm = await promptBox("Save this week as a template", "e.g. Default week, Conference week", "");
    if (!nm) return;
    const replace = tpls.some((x) => x.name === nm && !x.shared);
    const snap = snapshot();
    const days = defaultDays(ws, snap);
    const drawn = [...Array(7)].some((_, i) => snap.plans[ymd(addDays(ws, i))]?.sections.length);
    let defaults = days.length > 0;
    if (defaults && drawn) {
      const v = await askDefaultDays(nm, replace, days);
      if (!v) return;
      defaults = v === "all";
    } else if (replace && !(await confirmBox(`Replace the template "${nm}"?`, "Replace"))) return;
    return act(() => saveTemplate(nm, ws, snap, defaults), "save template");
  }
  if (kind === "clear") {
    if (!(await confirmBox("Remove this week's time blocks that hold no tasks?", "Clear"))) return;
    return act(async () => {
      const plans = getDayPlans();
      for (let i = 0; i < 7; i++) for (const s of plans[ymd(addDays(ws, i))]?.sections || []) if (!s.entries.length) await deleteBlock(s.uid);
    }, "clear empty time blocks");
  }
  if (!tpl) return;
  if (kind === "default") {
    setSetting("defaultTemplate", setting("defaultTemplate", "") === tpl.name ? "" : tpl.name);
    return render();
  }
  if (kind === "delete") {
    if (!(await confirmBox(`Delete the template "${tpl.name}"? ${tpl.shared ? "It's shared, so this deletes it for everyone. " : ""}Weeks it was applied to keep their blocks.`, "Delete"))) return;
    if (setting("defaultTemplate", "") === tpl.name) setSetting("defaultTemplate", "");
    return act(() => deleteBlock(tpl.uid), "delete template");
  }
  // What it does was just shown on the week while you pointed at it, so it applies at once (and undoes).
  return act(() => loadTemplate(tpl, ws, kind === "replace" ? "replace" : "merge"), kind === "replace" ? "apply template" : "add template");
}

/* Some days of the week being saved only show the default template's blocks: whether those are part of it too. Resolves to "all"
 * (they are), "drawn" (just the days you've planned) or false. */
function askDefaultDays(name, replace, days) {
  const list = days.map((d) => WEEKDAYS[d.getDay()].slice(0, 3));
  const said = list.length > 1 ? `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]} show` : `${list[0]} shows`;
  return modal(
    `<div class="rp-narrow"><div class="rp-modal-title">${replace ? "Replace the template" : "Save"} “${esc(name)}”${replace ? "?" : ""}</div>
     <div>${said} the blocks of your default template, “${esc(defaultTemplate()?.name || "")}”. Include them?</div>
     <div class="rp-row rp-choices"><button class="rp-primary" data-v="all">Include them</button><button data-v="drawn">Only save the days I drew</button></div>
     <div class="rp-row"><span style="flex:1"></span><button data-v="">Cancel</button></div></div>`,
    (bg, done) => {
      bg.querySelectorAll("button[data-v]").forEach((b) => b.addEventListener("click", () => done(b.dataset.v || false)));
      setTimeout(() => bg.querySelector('[data-v="all"]')?.focus(), 0);
    }
  );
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
  if (r.color !== undefined) setColorFor(parseBlock(r.name).name, r.color);
  return act(async () => {
    if (r.start != null) return createTimeBlock(date, r.start, r.end, r.name);
    const plan = await ensureDayPlan(date, { empty: true });
    await createSection(plan.planUid, r.name);
    await reorderSections(date);
  }, "add time block");
}
async function editTimeBlock(uid, date) {
  const plan = getDayPlans([date])[ymd(date)];
  const sec = plan && plan.sections.find((s) => s.uid === uid);
  if (!sec) return;
  const r = await editBlockModal(sec);
  if (r === undefined) return;
  if (r === "delete") return act(() => deleteTimeBlock(date, sec), "delete time block");
  if (r.color !== undefined) setColorFor(parseBlock(r.name).name, r.color);
  return act(() => updateTimeBlock(uid, date, date, r.start, r.end, r.name), "edit time block");
}

async function onGlobal(a) {
  if (a === "close") return closePanel();
  if (a === "refresh") {
    invalidate();
    forgetPast();
    ttTied = null;
    for (const f of ADDONS.refresh) f();
    return render();
  }
  if (a === "togglebudget") {
    setSetting("budgetHidden", !(setting("budgetHidden", false) === true));
    return render();
  }
  if (a === "togglemcol") {
    setSetting("weeksMonthCol", !monthColOn());
    return render();
  }
  if (a === "toggledue") {
    setSetting("showDue", !showDue());
    return render();
  }
  if (a === "undo") return undo();
  if (a.startsWith("welcome:")) {
    const w = a.slice(8);
    if (w === "collab") return coTurnOn();
    if (w === "nocollab") return (setSetting("collabAsked", true), render());
    if (w === "skip") (setSetting("welcomeDone", true), (ui.welcome = false));
    if (w === "show") (setSetting("welcomeDone", false), (ui.welcome = true));
    if (w === "back") ui.setup = null;
    ui.view = { setup: "master", weeks: "weeks", schedule: "schedule", skip: "day", back: "day", show: "day" }[w] || ui.view;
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
  if (a === "dayadd") return openDayAdd();
  if (a === "choosetags") return chooseTags();

  if (a === "unfiled:hide") {
    setSetting("unfiledDismissed", true);
    return render();
  }
  if (a === "openplan") {
    const plan = await act(() => ensureDayPlan(ui.date), "day plan");
    if (!plan) return;
    closePanel();
    return api().ui.mainWindow.openBlock({ block: { uid: plan.planUid } });
  }
  if (a === "stoprunning") {
    const snap = snapshot();
    if (snap.running) return stopRunning();
  }
}

/* One line around or under a task: a checkbox or a bullet, and its text. */
function contextLine(s, cls = "", note = false) {
  const done = DONE_RE.test(s);
  const box = TODO_RE.test(s) || done ? `<span class="rp-cbox ${done ? "rp-cdone" : ""}">${done ? "✓" : ""}</span>` : `<span class="rp-cdot"></span>`;
  return `<div class="rp-cline ${cls} ${done ? "rp-cdoneline" : ""}">${box}<span>${lineHtml(s, note)}</span></div>`;
}
/* Its text, with block references marked: that text lives somewhere else. */
function lineHtml(s, note) {
  const refs = [];
  const mark = (text) => `\uE000${refs.push(text) - 1}\uE001`;
  const t = s
    .replace(/\[([^\]]*)\]\(\(\(([^()\s]+)\)\)\)/g, (m, text) => mark(text))
    .replace(/\(\(([^()\s]+)\)\)/g, (m, uid) => (getString(uid) == null ? m : mark(plain(getString(uid), null, 1) || m)));
  return esc(plain(t, null, 0, note) || t).replace(/\uE000(\d+)\uE001/g, (m, i) => `<span class="rp-bref">${esc(refs[i])}</span>`);
}
/* The task in place: breadcrumb, parent, nearby blocks, and its notes and subtasks, at every level. */
function contextParts(uid) {
  const anc = ancestors(uid);
  const parent = anc[0];
  const page = anc[anc.length - 1];
  const line = contextLine;
  const crumbs = [...anc].reverse().map((a) => esc(a.title || plain(a.string))).join(' <span class="rp-sep">›</span> ');
  const siblings = parent ? childrenOf(parent.uid).filter((c) => !isAttrLine(c.string)) : [];
  const idx = siblings.findIndex((s) => s.uid === uid);
  const shown = siblings.slice(Math.max(0, idx - 4), idx + 5);
  const under = (u) => noteKids(u).map((k) => {
    const more = under(k.uid);
    return line(k.string, "", true) + (more && `<div class="rp-ckids">${more}</div>`);
  }).join("");
  const body = shown
    .map((s) =>
      s.uid === uid
        ? `${line(s.string, "rp-cself")}<div class="rp-ckids">${under(uid)}</div>`
        : line(s.string)
    )
    .join("");
  const more = siblings.length > shown.length ? `<div class="rp-cmore">${siblings.length - shown.length} more block${siblings.length - shown.length === 1 ? "" : "s"} at this level</div>` : "";
  const parentLine = parent && !parent.title ? `<div class="rp-cparent">${line(parent.string)}</div>` : "";
  const html = `<div class="rp-crumbs rp-ccrumbs">${crumbs}</div>${parentLine}<div class="rp-cbody ${parentLine ? "rp-cindent" : ""}">${body}${more}</div>`;
  return { html, parent, page };
}
/* Below its own context: everywhere else you've referenced the task, newest first (see taskPlaces). */
function contextElsewhere(uid) {
  const under = (u) => noteKids(u).map((k) => {
    const more = under(k.uid);
    return contextLine(k.string, "", true) + (more && `<div class="rp-ckids">${more}</div>`);
  }).join("");
  const places = taskPlaces(uid).map((p) => {
    const kids = under(p.uid);
    return `<button class="rp-crumbs rp-ccrumbs rp-dwhere" data-v="ref" data-ref="${esc(p.uid)}" title="Open in Roam's sidebar">${placeCrumbs(p)}</button>${
      // Just the reference? The breadcrumb says it all, and what's under it follows. More than that gets its own line.
      p.says ? `<div class="rp-cbody">${contextLine(p.s, "rp-cref", true)}${kids ? `<div class="rp-ckids">${kids}</div>` : ""}</div>` : `<div class="rp-cbody">${kids}</div>`
    }`;
  });
  return places.length ? `<div class="rp-calso">Also appears in</div>${places.join("")}` : "";
}
function openContextInSidebar(uid, parts) {
  if (parts.parent && !parts.parent.title) openInSidebar(parts.parent.uid, false);
  else if (parts.page) openInSidebar(parts.page.uid, true);
}
async function showContext(uid) {
  const parts = contextParts(uid);
  const r = await modal(
    `<div class="rp-ctx"><div class="rp-cscroll">${parts.html}${contextElsewhere(uid)}</div>
      <div class="rp-row"><button data-v="close">Close</button><span style="flex:1"></span>
        <button data-v="task">Open task in sidebar</button>
        <button class="rp-primary" data-v="around">Open with surroundings in sidebar</button></div></div>`,
    (bg, done) => bg.querySelectorAll("button[data-v]").forEach((b) => b.addEventListener("click", () => done(b.dataset.ref || b.dataset.v)))
  );
  if (r && !["close", "task", "around"].includes(r)) openInSidebar(r, false);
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
/* ------------------------------------------------- Triage & Inbox groups
 * Three ways to group, each answering one question:
 * - Page: where a task is written.
 * - Pages mentioned: what it's about — pages in the task, in its parent blocks, and the page it's on, like Roam's
 *   linked-reference filters. A task that mentions several pages is in each of their groups.
 * - Timeline: when. Newest first, by week (inside month headings) or by month. In each week or month, one card for its
 *   daily notes (by the day they were written) and one for each other page (by when it was last edited, or created). */
const PROC_GROUPINGS = [["page", "Page"], ["mentions", "Pages mentioned"], ["timeline", "Timeline"]];
const procGrouping = () => {
  const g = setting("triageGroup", "page");
  return PROC_GROUPINGS.some(([k]) => k === g) ? g : "page";
};
const procZoom = () => (setting("triageZoom", "week") === "month" ? "month" : "week");
const procSort = () => (setting("triageSort", "edited") === "created" ? "created" : "edited");
// Pages other than daily notes go on the Timeline as a whole (by their page's date) or task by task (by each task's).
const procPlace = () => (setting("triagePlace", "page") === "task" ? "task" : "page");
// The filter key for "on a daily note" (no page title can start with this character).
const PF_DAILY = "\u2063daily";
const procAll = (snap) => (ui.proc.source === "inbox" ? organize(snap).inbox : organize(snap).triage).filter((t) => !procGoing.has(t.uid));
const procGoing = new Set(); // tasks of a group you've just marked, while that's being written: already off the list
/* Page filter over Triage & Inbox, like Roam's linked-reference filters: keep only tasks that mention every included
 * page and none of the excluded ones ("mention" as in Pages mentioned below). Kept while the planner is loaded. */
// Kept while the planner is loaded and cleared on each visit, with the bar shown again.
const procFilter = () => (ui.procFilter = ui.procFilter || { inc: new Set(), exc: new Set(), names: {}, q: "", more: false, hidden: false });
const procFiltering = () => procFilter().inc.size + procFilter().exc.size > 0;
function procList(snap) {
  const all = procAll(snap);
  if (!procFiltering()) return all;
  const f = procFilter();
  const has = (t, l) => (l === PF_DAILY ? !!titleToDate(t.page) : procMentions(t).has(l));
  return all.filter((t) => {
    for (const l of f.inc) if (!has(t, l)) return false;
    for (const l of f.exc) if (has(t, l)) return false;
    return true;
  });
}
function procFilterToggle(l, name, exclude) {
  const f = procFilter();
  f.names[l] = name;
  const [mine, other] = exclude ? [f.exc, f.inc] : [f.inc, f.exc];
  other.delete(l);
  if (mine.has(l)) mine.delete(l);
  else mine.add(l);
  f.q = "";
  render();
}
// Not worth grouping by: checkbox pages, Better Tasks attributes, the planner's own pages, and dates (the date
// groupings cover those).
const procSkipMention = (name) => /^(TODO|DONE)$/.test(name) || /^BT_attr/i.test(name) || name.startsWith(`${prefix()}/`) || HEADING_PAGES.includes(name) || !!titleToDate(name);
function procMentions(task) {
  return cached(`procMentions:${task.uid}`, () => {
    const ctx = getTaskContexts();
    const out = new Map(); // lowercase title → title as written
    const add = (l, name) => !out.has(l) && !procSkipMention(name) && out.set(l, name);
    for (const set of [ctx.direct[task.uid], ctx.around[task.uid]]) if (set) for (const l of set) add(l, (ctx.names && ctx.names[l]) || l);
    add(task.page.toLowerCase(), task.page);
    return out;
  });
}
/* The groups one task is in, for a grouping. kind: page (a real page), daily (a week's or month's daily notes), none
 * (mentions no page). Timeline groups also carry their week or month (period) and the date they're placed by (at). */
function procKeysOf(task, by) {
  if (by === "mentions") {
    const m = procMentions(task);
    if (!m.size) return [{ key: "r:", label: "No page mentioned", kind: "none" }];
    return [...m].map(([l, name]) => ({ key: `r:${l}`, label: name, kind: "page" }));
  }
  if (by !== "timeline") return [{ key: `p:${task.page}`, label: task.page, kind: "page" }];
  const day = titleToDate(task.page);
  const own = procSort() === "edited" ? procTaskEdited()[task.uid] : task.created;
  const at = day || new Date((procPlace() === "task" ? own : (procPageTimes()[task.page] || {})[procSort()]) || task.created || 0);
  const period = procPeriod(at);
  if (day) return [{ key: `${period.key}|d`, label: "Daily notes", kind: "daily", period, at }];
  return [{ key: `${period.key}|p:${task.page}`, label: task.page, kind: "page", period, at }];
}
/* The week or month a date falls in, newest first in the Timeline. A week sits under the month that holds most of its
 * days, which is always the month of its middle day. */
function procPeriod(d) {
  if (procZoom() === "month") {
    const start = new Date(d.getFullYear(), d.getMonth(), 1);
    return { key: `m:${monthKey(d)}`, start, month: start, label: `${MONTHS[d.getMonth()]} ${d.getFullYear()}` };
  }
  const start = weekStartOf(d);
  const mid = addDays(start, 3);
  return { key: `w:${ymd(start)}`, start, month: new Date(mid.getFullYear(), mid.getMonth(), 1), label: `the week of ${weekRange(start)}, ${mid.getFullYear()}` };
}
function procGroups(list, by) {
  const groups = new Map();
  for (const t of list)
    for (const k of procKeysOf(t, by)) {
      if (!groups.has(k.key)) groups.set(k.key, { ...k, tasks: [] });
      const g = groups.get(k.key);
      g.tasks.push(t);
      if (k.at && k.at > g.at) g.at = k.at; // task by task, a page's card is dated by its newest task
    }
  const bySize = (a, b) => b.tasks.length - a.tasks.length || a.label.localeCompare(b.label);
  if (by === "timeline")
    // Newest week or month first; in each, its daily notes, then pages by when they were edited (or created).
    return [...groups.values()].sort((a, b) => b.period.start - a.period.start || (b.kind === "daily") - (a.kind === "daily") || b.at - a.at || bySize(a, b));
  // Pages by size, then "No page mentioned".
  const rank = (g) => (g.kind === "none" ? 1 : 0);
  return [...groups.values()].sort((a, b) => rank(a) - rank(b) || bySize(a, b));
}
/* When each Triage or Inbox task (not on a daily note) was last edited, by uid. */
function procTaskEdited() {
  return cached("procTaskEdited", () => {
    const org = organize(snapshot());
    const uids = [...org.triage, ...org.inbox].filter((t) => !titleToDate(t.page)).map((t) => t.uid);
    const out = {};
    if (uids.length) q(`[:find ?u ?e :in $ [?u ...] :where [?b :block/uid ?u] [?b :edit/time ?e]]`, uids).forEach(([u, e]) => (out[u] = e));
    return out;
  });
}
/* When each page with Triage or Inbox tasks was created and last edited (its newest block), by title. */
function procPageTimes() {
  return cached("procPageTimes", () => {
    const org = organize(snapshot());
    const titles = [...new Set([...org.triage, ...org.inbox].map((t) => t.page))].filter((t) => !titleToDate(t));
    const out = {};
    for (const t of titles) out[t] = { edited: 0, created: 0 };
    if (titles.length) {
      q(`[:find ?t (max ?e) :in $ [?t ...] :where [?p :node/title ?t] [?b :block/page ?p] [?b :edit/time ?e]]`, titles).forEach(([t, e]) => (out[t].edited = e));
      q(`[:find ?t ?c :in $ [?t ...] :where [?p :node/title ?t] [?p :create/time ?c]]`, titles).forEach(([t, c]) => (out[t].created = c));
    }
    return out;
  });
}
const procInGroup = (t, grp) => procKeysOf(t, grp.by).some((k) => k.key === grp.key);
function procGroupPhrase(grp) {
  if (grp.kind === "none") return "mentioning no page";
  if (grp.by === "mentions") return `mentioning “${grp.label}”`;
  if (grp.kind === "daily") return `on daily notes from ${grp.period.label}`;
  if (grp.by === "timeline" && procPlace() === "task") return `from “${grp.label}” in ${grp.period.label}`;
  return `from “${grp.label}”`;
}

function procQueue(snap) {
  const pr = ui.proc;
  let list = procList(snap);
  if (pr.group) list = list.filter((t) => procInGroup(t, pr.group));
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
  const go = async () => {
    ui.proc.seen.add(uid); // planned or dated Inbox tasks stay in the Inbox, so move past them explicitly
    await act(fn, `${labels[kind]} (Process)`);
    undoStack[undoStack.length - 1] && (undoStack[undoStack.length - 1].procUid = uid);
  };
  return ["today", "week", "month"].includes(kind) ? planning(uid, go) : go();
}
async function procGroup(key, kind) {
  const g = procGroups(procList(snapshot()), procGrouping()).find((x) => x.key === key);
  if (g) return triageAll(g.tasks, kind);
}
/* Mark a whole group at once. No question first: it goes right away, and a message offers Undo. */
async function triageAll(list, kind) {
  const what = `${list.length} task${list.length === 1 ? "" : "s"} ${{ someday: "moved to Someday", done: "marked done", notask: "marked no longer needed" }[kind]}`;
  list.forEach((t) => procGoing.add(t.uid));
  render();
  const ok = await act(async () => {
    try {
      for (const t of list) {
        if (kind === "someday") await setSomeday(t.uid, true);
        if (kind === "done") await setDone(t.uid, true);
        if (kind === "notask") await notATask(t.uid);
      }
      return true;
    } finally {
      list.forEach((t) => procGoing.delete(t.uid));
    }
  }, what);
  const step = undoStack[undoStack.length - 1];
  // If you've already marked another group, its message comes next, with its own Undo.
  if (ok && !actWaiting) offer(what, "Undo", () => undoStack[undoStack.length - 1] === step && undo());
}
/* The filter bar, on one line: the find box, active filters, then "Daily notes" and the pages the shown tasks mention,
 * with how many tasks mention each, as many as fit (fitProcFilter hides the rest behind "+ N more", which opens them all).
 * Click a page to show only tasks that mention it, Shift-click (or Alt-click) to hide them; click an active one to drop it. */
function procFilterBar(list) {
  const f = procFilter();
  const counts = new Map();
  for (const t of list) for (const [l, name] of procMentions(t)) if (!f.inc.has(l)) counts.set(l, { name, n: ((counts.get(l) || {}).n || 0) + 1 });
  const q = f.q.trim().toLowerCase();
  let pages = [...counts].sort((a, b) => b[1].n - a[1].n || a[1].name.localeCompare(b[1].name)).filter(([l]) => !f.exc.has(l));
  if (q) pages = pages.filter(([l]) => l.includes(q));
  const chip = (l, name, cls, extra) =>
    `<button class="rp-pfchip ${cls} ${l === PF_DAILY ? "rp-pfdaily" : ""}" data-pfpage="${esc(l)}" data-pfname="${esc(name)}" title="${cls ? "Click to remove this filter" : l === PF_DAILY ? "Show only tasks on daily notes · Shift-click to hide them" : `Show only tasks that mention “${esc(name)}” · Shift-click to hide them`}">${l === PF_DAILY ? ICON.cal : ""}<span>${esc(name)}</span>${extra}</button>`;
  const active = [...[...f.inc].map((l) => chip(l, f.names[l] || l, "rp-pfinc", `<i>×</i>`)), ...[...f.exc].map((l) => chip(l, f.names[l] || l, "rp-pfexc", `<i>×</i>`))].join("");
  // "Daily notes" always comes first, ahead of the pages.
  const nDaily = list.filter((t) => titleToDate(t.page)).length;
  const dailyChip = nDaily && !f.inc.has(PF_DAILY) && !f.exc.has(PF_DAILY) && (!q || "daily notes".includes(q)) ? chip(PF_DAILY, "Daily notes", "rp-pfsug", `<b>${nDaily}</b>`) : "";
  const rest = dailyChip + pages.map(([l, { name, n }]) => chip(l, name, "rp-pfsug", `<b>${n}</b>`)).join("");
  if (f.hidden) return "";
  return `<div class="rp-pfbar"><div class="rp-pfrow rp-pfone ${f.more ? "rp-pfall" : ""}">
    <span class="rp-pflabel" title="Click a page: only tasks mentioning it · Shift-click: hide them">Filter</span>
    <input class="rp-filter rp-pffind" placeholder="Find a page…" value="${esc(f.q)}">${active}${procFiltering() ? `<button class="rp-link" data-proc="pf:clear">Clear filters</button>` : ""}
    ${rest || `<span class="rp-hint">${q ? "No page matches." : "No other pages mentioned."}</span>`}
    <button class="rp-link rp-pfmore" data-proc="pf:more">${f.more ? "Show fewer" : "+ more"}</button>
  </div><button class="rp-link rp-pfhide" data-proc="pf:hide" title="Hide the filter (the filter button at the top brings it back)">Hide</button></div>`;
}
/* Runs after each redraw. Moves the Timeline's Week/Month down to the explanation line when it would wrap the top row
 * (a narrow window or a phone), and keeps the filter on one line: hides the chips that don't fit and counts them on
 * "+ N more". */
function fitProcFilter(root) {
  const zoom = root.querySelector(".rp-ptop .rp-pzoom");
  if (zoom) {
    const top = zoom.parentElement;
    const h = top.offsetHeight;
    zoom.style.display = "none";
    const wraps = h > top.offsetHeight;
    zoom.style.display = "";
    if (wraps) root.querySelector(".rp-pgby")?.prepend(zoom);
  }
  const row = root.querySelector(".rp-pfone");
  if (!row) return;
  const more = row.querySelector(".rp-pfmore");
  const chips = [...row.querySelectorAll(".rp-pfsug")];
  if (row.classList.contains("rp-pfall")) return void (more.style.display = chips.length ? "" : "none");
  const limit = row.getBoundingClientRect().right;
  more.style.display = "none";
  const last = chips[chips.length - 1];
  if (!last || last.getBoundingClientRect().right <= limit) return;
  more.style.display = "";
  let n = 0;
  for (let i = chips.length - 1; i >= 0; i--) {
    more.textContent = `+ ${n} more`;
    if (more.getBoundingClientRect().right <= limit) break;
    chips[i].style.display = "none";
    n++;
  }
  more.textContent = `+ ${n} more`;
}
function viewProcess(snap) {
  const org = organize(snap);
  const pr = ui.proc;
  const all = procList(snap);
  const shownOf = procFiltering() ? `<span class="rp-pfshown">${all.length} of ${procAll(snap).length} shown</span>` : "";
  const srcName = pr.source === "inbox" ? "Inbox" : "Triage";
  const switcher = `<div class="rp-seg rp-seg-sm"><button class="rp-pill ${pr.source === "triage" ? "rp-on" : ""}" data-proc="src:triage">Triage ${org.triage.length}</button><button class="rp-pill ${pr.source === "inbox" ? "rp-on" : ""}" data-proc="src:inbox">Inbox ${org.inbox.length}</button></div>`;
  if (pr.mode === "groups") {
    const by = procGrouping();
    const groups = procGroups(all, by);
    const sortWord = procSort() === "edited" ? "last edited" : "created";
    const hints = {
      page: "Grouped by the page each task was written on.",
      mentions: "Grouped by the pages mentioned in a task or its parent blocks, or the page it's on. A task that mentions several pages shows up under each.",
      timeline: `Newest first: daily notes by the day they were written, other pages by when they were ${sortWord}`,
    };
    // Two switches in one sentence, each explained on a hover of 1.5 seconds; phones show just "Sorted by page, last edited".
    const unit = procZoom();
    const whose = procPlace() === "page" ? "anything on the page" : "the task";
    const placeTip = `<b>Their page or each task</b>By their page: each page shows up once, in the ${unit} it was ${sortWord}, with all of its tasks. By each task: every task goes in the ${unit} it was itself ${sortWord}, so a page can show up in several ${unit}s, each time with just those tasks. That suits long pages that gather tasks over time, like a project page or a year of meeting notes.`;
    const sortTip = `<b>Last edited or created</b>Last edited: when ${whose} last changed. Created: when ${procPlace() === "page" ? "the page" : "the task"} was first written. Daily notes always go by their own date.`;
    const why =
      by === "timeline"
        ? `<span class="rp-pgwhylong">Newest first: daily notes by the day they were written, other tasks by when </span><span class="rp-pgwhyshort">Sorted by </span><button class="rp-link rp-pgsort" data-proc="place" data-ptip="${esc(placeTip)}">${procPlace() === "page" ? `<span class="rp-pgwhylong">their page</span><span class="rp-pgwhyshort">page</span>` : `<span class="rp-pgwhylong">each task</span><span class="rp-pgwhyshort">task</span>`} ▾</button><span class="rp-pgwhylong"> was </span><span class="rp-pgwhyshort">, </span><button class="rp-link rp-pgsort" data-proc="sort" data-ptip="${esc(sortTip)}">${sortWord} ▾</button>`
        : `<span class="rp-pgwhylong">${hints[by]}</span>`; // phones show only the Timeline's sort switch
    const zoom = by === "timeline" ? `<div class="rp-seg rp-seg-sm rp-pzoom">${[["week", "Week"], ["month", "Month"]].map(([k, l]) => `<button class="rp-pill ${procZoom() === k ? "rp-on" : ""}" data-proc="zoom:${k}">${l}</button>`).join("")}</div>` : "";
    // One row of choices (the Timeline's Week/Month too, unless it would wrap the row: see fitProcFilter), then the
    // explanation on a line of fixed height (one line, cut short with the rest on hover), so nothing ever moves.
    const groupSeg = `<div class="rp-seg rp-seg-sm">${PROC_GROUPINGS.map(([k, l]) => `<button class="rp-pill ${by === k ? "rp-on" : ""}" data-proc="groupby:${k}">${l}</button>`).join("")}</div>`;
    const groupBy = `<div class="rp-tools rp-pgby"><span class="rp-hint rp-pgwhy" ${by === "timeline" ? "" : `title="${esc(hints[by])}"`}>${why}</span>${by === "mentions" && groups.length ? `<span class="rp-hint">${groups.filter((g) => g.kind === "page").length} pages</span>` : ""}${shownOf}</div>`;
    const now = today();
    const monthsAgo = (m) => (now.getFullYear() - m.getFullYear()) * 12 + now.getMonth() - m.getMonth();
    const ago = (n) => (n === 0 ? "this month" : n === 1 ? "last month" : n < 12 ? `${n} months ago` : Math.round(n / 12) === 1 ? "a year ago" : `${Math.round(n / 12)} years ago`);
    const card = (g) => {
      const ts = g.tasks;
      const icon = by === "timeline" ? (g.kind === "daily" ? ICON.cal : ICON.page) : "";
      const name = g.kind === "page" ? `<span class="rp-pgname rp-pglink" data-proc="page:${esc(g.label)}" title="Open “${esc(g.label)}” in the sidebar">${esc(g.label)}</span>` : `<span class="rp-pgname">${esc(g.label)}</span>`;
      const days = g.kind === "daily" ? new Set(ts.map((t) => t.page)).size : 0;
      const sub = by !== "timeline" ? "" : g.kind === "daily" ? `${days} daily note${days === 1 ? "" : "s"}` : `${sortWord} ${MON3[g.at.getMonth()]} ${g.at.getDate()}${g.at.getFullYear() === g.period.month.getFullYear() ? "" : `, ${g.at.getFullYear()}`}`;
      const from = (t) => {
        if (g.kind !== "daily") return "";
        const d = titleToDate(t.page);
        return `<span class="rp-pgfrom"> · ${WEEKDAYS[d.getDay()].slice(0, 3)} ${MON3[d.getMonth()]} ${d.getDate()}</span>`;
      };
      // A click anywhere else on the card also goes through its tasks, unannounced: "Go through these" stays the way in,
      // and its buttons, checkboxes and page link do their own thing.
      return `<div class="rp-pgroup ${by === "timeline" && procZoom() === "week" ? "rp-tlin" : ""}" data-proc="one:${esc(g.key)}">
          <div class="rp-pghead">${icon}${name}${sub ? `<span class="rp-pgsub">${sub}</span>` : ""}<span class="rp-count">${ts.length} task${ts.length === 1 ? "" : "s"}</span>
            <span style="flex:1"></span>
            <button class="rp-pill rp-tiny" data-proc="one:${esc(g.key)}">Go through these</button>
            <button class="rp-pill rp-tiny" data-proc="all-someday:${esc(g.key)}">All → Someday</button>
            <button class="rp-pill rp-tiny" data-proc="all-notask:${esc(g.key)}">None needed anymore</button>
            <button class="rp-pill rp-tiny" data-proc="all-done:${esc(g.key)}">All done</button></div>
          <div class="rp-pgtasks">${ts
            .slice(0, 4)
            .map((t) => `<div class="rp-pgtask"><button class="rp-pgcb" data-proc="check:${esc(t.uid)}" title="Mark done" aria-label="Mark done"></button>${esc(plain(t.raw))}${from(t)}</div>`)
            .join("")}${ts.length > 4 ? `<div class="rp-pgtask rp-pgmore">+ ${ts.length - 4} more</div>` : ""}</div>
        </div>`;
    };
    // The Timeline puts a heading over each month and, by week, a line over each week.
    let month = null;
    let week = null;
    const rows = groups
      .map((g) => {
        let head = "";
        if (by === "timeline") {
          if (+g.period.month !== month) {
            month = +g.period.month;
            head += `<div class="rp-tlmonth">${MONTHS[g.period.month.getMonth()]} ${g.period.month.getFullYear()}<span>· ${ago(monthsAgo(g.period.month))}</span></div>`;
          }
          if (procZoom() === "week" && g.period.key !== week) {
            week = g.period.key;
            const n = Math.round((weekStartOf(now) - g.period.start) / (7 * 864e5));
            head += `<div class="rp-tlweek">Week ${weekNum(g.period.start)} · ${weekRange(g.period.start)}${n === 0 ? " · this week" : n === 1 ? " · last week" : ""}</div>`;
          }
        }
        return head + card(g);
      })
      .join("");
    return `<div class="rp-single rp-process">
      <div class="rp-tools rp-ptop">${switcher}${groupSeg}${zoom}<span style="flex:1"></span>${
        procFilter().hidden
          ? `<button class="rp-pill rp-pfshow ${procFiltering() ? "rp-on" : ""}" data-proc="pf:show" title="Show the filter" aria-label="Show the filter">${ICON.filter}${procFiltering() ? `<b>${procFilter().inc.size + procFilter().exc.size}</b>` : ""}</button>`
          : ""
      }<button class="rp-pill rp-primary" data-proc="one:" ${all.length ? "" : "disabled"}>Go through all ${all.length}${procFiltering() ? " shown" : ""}, one by one →</button></div>
      ${groupBy}${procFilterBar(all)}
      <div class="rp-scroll" data-scroll="proc">${rows || `<div class="rp-pdone">${procFiltering() ? `No task matches these filters. <button class="rp-pill" data-proc="pf:clear">Clear filters</button>` : `${srcName} is empty. Nicely done.`}</div>`}</div></div>`;
  }
  const queue = procQueue(snap);
  const total = queue.length + pr.seen.size;
  const task = queue[0];
  const back = `<button class="rp-pill rp-tiny" data-proc="groups">← Groups</button>`;
  const from = pr.group ? procGroupPhrase(pr.group) : "";
  if (!task)
    return `<div class="rp-single rp-process"><div class="rp-tools">${back}${switcher}</div>
      <div class="rp-pdone">${pr.group ? `Done with the tasks ${esc(from)}.` : procFiltering() ? "Done with the tasks that match the filters." : `${srcName} is clear.`} <button class="rp-pill" data-proc="groups">Back to groups</button></div></div>`;
  const parts = contextParts(task.uid);
  const done = pr.seen.size;
  const btns = Object.entries(PROC_KEYS)
    .map(([k, [kind, label]]) => `<button class="rp-pkey" data-proc="do:${kind}"><kbd>${k.toUpperCase()}</kbd>${label}</button>`)
    .join("");
  return `<div class="rp-single rp-process">
    <div class="rp-tools">${back}${switcher}<span class="rp-hint">${pr.group ? `${esc(from.charAt(0).toUpperCase() + from.slice(1))} · ` : ""}${done + 1} of ${total}${procFiltering() ? " · filtered" : ""}</span>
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
  let tb = e.target.closest(".rp-tb[data-tb]");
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
    // Holding ⌥ Option (Alt) copies the block: a copy follows the pointer and the original stays put.
    const copy = e.altKey && mode === "move";
    const orig = tb;
    if (copy) {
      tb = orig.cloneNode(true);
      tb.removeAttribute("title");
      tb.classList.add("rp-tbcopy");
      orig.after(tb);
    }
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
      if (copy && !moved) tb.remove();
      if (!moved) return editTimeBlock(orig.dataset.tb, parseYmd(orig.dataset.date));
      const name = parseBlock(getString(orig.dataset.tb)).text;
      if (copy) return act(() => createTimeBlock(parseYmd(toDate), s1, e1, name), "copy time block");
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

/* Delete or Backspace on a task selected in the Master list deletes it: the block and what's under it. The next one is
 * selected, so you can go on. Undo brings it back. */
function deleteKey(e) {
  if ((e.key !== "Delete" && e.key !== "Backspace") || ui.pop) return false;
  const key = ui.mpath[ui.mpath.length - 1];
  if (!key?.startsWith("t:")) return false; // categories, projects and milestones are deleted from their menu
  if (e.repeat) return true; // holding the key down deletes one
  const uid = key.slice(2);
  const path = ui.mpath.slice(0, -1);
  const items = columnItems(organize(snapshot()), path[path.length - 1] ?? null);
  const i = items.findIndex((it) => it.key === key);
  if (i < 0) return true;
  const next = items[i + 1] || items[i - 1];
  const notes = noteRows(uid, 0, [], Infinity).length;
  ui.mpath = next ? [...path, next.key] : path;
  ui.mcol = next ? path.length : Math.max(0, path.length - 1);
  // Off the list right away; deleting it comes behind.
  (ui.deleting = ui.deleting || new Set()).add(uid);
  render();
  act(async () => {
    try {
      await deleteTask(uid);
    } finally {
      ui.deleting.delete(uid);
    }
  }, "delete task").then(() => getString(uid) == null && toast(`Task deleted${notes ? `, with its ${notes === 1 ? "note" : `${notes} notes`}` : ""}`));
  return true;
}

/* Master list keys, caught at the window (like Process mode) so they work wherever focus is and before Roam takes them:
 * arrows move, N adds a task, P a project, I a milestone, C a category, in whatever you're looking at. */
/* Today: N (or "+ Task") jumps to the add-a-task box at the top. */
/* Schedule's Templates menu: pointing at Apply to week or Add to week (or a template's name) draws that template over
   the week; Apply also hides the blocks it would replace. Moving off the menu takes the preview away. */
function onTplHover(e) {
  const sched = e.target.closest?.(".rp-sched");
  if (!sched) return;
  const row = e.target.closest(".rp-tplmenu.rp-open .rp-tplrow");
  const act = e.target.closest("[data-tplact]")?.dataset.tplact;
  const i = row ? row.dataset.tpli : null;
  const key = `${i}:${act || ""}`;
  if (sched.dataset.pv === key) return;
  sched.dataset.pv = key;
  sched.querySelectorAll(".rp-tplprev").forEach((x) => x.classList.toggle("rp-on", i != null && x.dataset.tpli === i && act !== "default" && act !== "delete"));
  const on = i != null && act !== "default" && act !== "delete";
  sched.classList.toggle("rp-previewing", on);
  sched.classList.toggle("rp-pv-replace", on && act === "replace");
  sched.classList.toggle("rp-pv-merge", on && act === "merge");
}
/* Scrolling over the open Templates menu scrolls the week under it, so a long day can be checked while previewing. */
function onTplWheel(e) {
  if (!e.target.closest?.(".rp-tplmenu.rp-open")) return;
  const body = document.querySelector(`#${PANEL_ID} .rp-sbody`);
  if (!body) return;
  e.preventDefault();
  body.scrollTop += e.deltaY;
}
function onPanelResize() {
  const root = document.getElementById(PANEL_ID);
  if (root) fitHeader(root), fitDays(root);
}

/* + Task under Today (or N): its row turns into a box, ready to type in. */
function openDayAdd() {
  if (!document.querySelector(`#${PANEL_ID} .rp-addrow`)) return false;
  ui.dayAdding = ymd(ui.date);
  ui.refocus = "[data-row]";
  render();
  document.querySelector(`#${PANEL_ID} [data-row]`)?.scrollIntoView({ block: "nearest" });
  return true;
}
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
  if (view === "master") ui.masterMode = "columns";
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
       <span>${k("⌘", "⇧", "P")}</span><span>Open or close (Ctrl+Shift+P on Windows)</span>
       <span>${k("L", "M", "W", "S", "D", "T")}</span><span>Master list, Months, Weeks, Schedule, Days, Today</span>
       <span>${k("N")}</span><span>New task (Master list, Today)</span>
       <span>${k("I")}</span><span>New milestone (Master list)</span>
       <span>${k("P")} ${k("C")}</span><span>New project, new category (Master list)</span>
       <span>${k("⌫")}</span><span>Delete the selected task (Master list)</span>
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
  } else if (ui.view === "master" && ui.masterMode !== "due") handled = millerKey(e) || deleteKey(e) || addKey(e);
  else if (ui.view === "day" && !e.metaKey && !e.ctrlKey && !e.altKey && e.key.toLowerCase() === "n") handled = openDayAdd();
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

/* Enter in the Master list's new-task box. The box empties and stays open for the next task (Escape, or Enter on an empty
 * box, closes it) while this one is written; meanwhile it shows, greyed, where it will be. */
async function addMasterTask(input, key) {
  const typed = { value: input.value, toks: [...(input._rpTok || [])] };
  const tk = takeTokens(input, input.value);
  if (!tk.text) {
    ui.adding = null;
    return render();
  }
  input.value = "";
  tkRow(input);
  typedAt = Date.now();
  const org = ui.org || organize(snapshot()); // as drawn: reading the graph again here would hold up the typing
  const node = key && key.startsWith("n:") ? org.tree?.nodes[key.slice(2)] : null;
  // A / pick puts it in that project or milestone, wherever the column was.
  const into = (tk.node && org.tree?.nodes[tk.node]) || node;
  const someday = key === "s:someday" && !tk.node;
  const line = `{{[[TODO]]}} ${ADDONS.newTask.reduce((s, f) => f(s) || s, tk.text)}`;
  const uid = gen();
  const notSaving = () => (ui.saving = ui.saving.filter((x) => x.uid !== uid));
  if (into === node) {
    ui.saving.push({ uid, key, text: plain(line), due: tk.due ? ymd(tk.due) : "" });
    placeSaving();
  }
  let saved = false;
  const add = () =>
    act(
      async () => {
        await createBlock(into ? await ensurePage(into.title) : await addedTasksParent(today()), line, "last", uid);
        saved = true;
        await addNotes(uid, tk.notes);
        if (someday) await setSomeday(uid, true);
        await appendToOrder(into ? orderKey(into) : someday ? "s:someday" : "s:inbox", uid);
        await applyTokens(uid, { ...tk, node: null });
        notSaving();
      },
      "add task",
      { burst: true, whenIdle: true }
    );
  // Planned as it's typed (+today): on whose plan can depend on who it names.
  await (tk.plans?.length ? planning(null, add, tk.text) : add());
  notSaving();
  if (saved) return;
  // Not written (an error, or you backed out of a question): the text goes back in the box, unless you've typed on.
  render();
  const box = document.querySelector(`#${PANEL_ID} .rp-madd`);
  if (!box || box.value || box.dataset.addkey !== (key || "")) return;
  box.value = typed.value;
  box._rpTok = typed.toks;
  tkRow(box);
}
/* Tasks still being written, drawn in the column where they'll land. */
function placeSaving() {
  for (const x of ui.saving) {
    if (x.box) {
      placeSavingCard(x);
      continue;
    }
    const col = document.querySelector(`#${PANEL_ID} .rp-mcol[data-colkey="${x.key}"]`);
    if (!col || col.querySelector(`[data-task="${x.uid}"], [data-saving="${x.uid}"]`)) continue;
    const cards = [...col.querySelectorAll(".rp-mtask")];
    const listed = cards.filter((c) => c.dataset.listed);
    const el = document.createElement("div");
    el.className = "rp-card rp-mtask rp-saving";
    el.dataset.saving = x.uid;
    el.dataset.due = x.due;
    el.innerHTML = `<input type="checkbox" class="rp-check" disabled><div class="rp-main"><div class="rp-text">${esc(x.text)}</div></div>`;
    const foot = col.querySelector(".rp-mfoot");
    let before = foot;
    if (listed.length) {
      el.dataset.listed = 1; // your own order: at the end of it
      before = listed[listed.length - 1].nextElementSibling;
    } else if (!cards.some((c) => c.dataset.group)) before = cards.find((c) => !c.dataset.due || (x.due && c.dataset.due > x.due)) || foot; // by due date, then newest
    col.querySelector(".rp-scroll > .rp-empty")?.remove();
    foot.parentElement.insertBefore(el, before);
    foot.scrollIntoView({ block: "nearest" });
  }
}

/* Enter in a new-task box on a plan (a time block, + Task under Today, a week or a month). As in the Master list, the box
 * is ready for the next one right away, and the task shows, greyed, where it will be until it's written. */
function addPlanTask(input) {
  const typed = { value: input.value, toks: [...(input._rpTok || [])] };
  const tk = takeTokens(input, input.value);
  if (!tk.text) return;
  const { pool, day, sec } = input.dataset;
  const date = day ? parseYmd(day) : null;
  const snap = ui.snap || snapshot(); // as drawn: reading the graph again here would hold up the typing
  const label = pool ? null : sec || anytimeOf(daySections(date, snap).sections);
  const node = tk.node && (ui.org || organize(snap)).tree?.nodes[tk.node];
  const uid = gen();
  const line = `{{[[TODO]]}} ${ADDONS.newTask.reduce((s, f) => f(s) || s, tk.text)}`;
  const at = pool ? { title: pool } : { date, label: sec };
  addShown(input, typed, {
    uid,
    // A + plan picked in Today's box replaces planning it for the day shown, so there it isn't shown here.
    box: tk.plans.length ? null : pool ? `.rp-right .rp-add[data-pool="${window.CSS.escape(pool)}"]` : `.rp-secadd[data-day="${day}"][data-sec="${window.CSS.escape(label || "")}"]`,
    section: sec || pool ? null : label,
    html: newCard(uid, line, tk, snap, { kind: pool ? "pool" : "day", crumbs: crumbsHtml(crumbPathOf(node)), entry: { uid: "", date, sessions: [] }, timer: !pool && planUntagged(), compact: !!pool }),
    write: async () => {
      // New tasks are written on today's daily note, then planned where you typed them.
      await createBlock(await addedTasksParent(today()), line, "last", uid);
      return async () => {
        await addNotes(uid, tk.notes);
        if (node) await setProject(uid, node);
        if (!(await applyTokens(uid, { ...tk, node: null }))) await planNew(uid, at);
      };
    },
  });
}
/* A new task's card before it's written: what the redraw will show, so nothing moves when it does. */
function newCard(uid, line, { due, notes }, snap, opts) {
  const task = { uid, raw: line, page: dayTitle(today()), created: Date.now(), due: due || null, estimate: parseEstimate(line), attrs: {} };
  const tags = [];
  const kids = notes?.length ? { ...snap.kids, [uid]: { notes: notes.length, subs: 0, done: 0 } } : snap.kids;
  return cardHtml(uid, { ...snap, kids }, { cls: "rp-saving", drag: false, ...opts }, { task, raw: line, done: false, text: plain(line, tags), tags, e: opts.entry, actionHtml: "" });
}
/* Empties the box, shows the card, then writes (write resolves to the rest, once the task itself is in the graph). If it
 * couldn't be written, the text goes back in the box, unless you've typed on. */
async function addShown(input, typed, { uid, box, before, section, html, write }) {
  input.value = "";
  input._rpTok = [];
  tkRow(input);
  typedAt = Date.now();
  if (box) {
    ui.saving.push({ uid, box, before, section, html });
    const top = input.getBoundingClientRect().top;
    placeSaving();
    // + Task under Today: the card goes in a time block further up, so scroll by its height to keep the box in place.
    if (input.matches("[data-row]")) input.closest(".rp-scroll").scrollTop += input.getBoundingClientRect().top - top;
    else input.scrollIntoView({ block: "nearest" });
  }
  let saved = false;
  await act(
    async () => {
      const rest = await write();
      saved = true;
      await rest();
      ui.saving = ui.saving.filter((x) => x.uid !== uid);
    },
    "add task",
    { burst: true, whenIdle: true }
  );
  ui.saving = ui.saving.filter((x) => x.uid !== uid);
  if (saved) return;
  const sel = `.${input.classList[0]}` + ["data-pool", "data-day", "data-sec", "data-row", "data-rmtask"].filter((a) => input.hasAttribute(a)).map((a) => `[${a}="${window.CSS.escape(input.getAttribute(a))}"]`).join("");
  render();
  const again = document.querySelector(`#${PANEL_ID} ${sel}`);
  if (!again || again.value) return;
  again.value = typed.value;
  again._rpTok = typed.toks;
  tkRow(again);
}
/* At the end of its list, wherever that's drawn (a month's plan can be both beside its weeks and in the bar on top). */
function placeSavingCard({ uid, box, before, section, html }) {
  // The day has no Anytime section yet: it shows too, on top, as it will be.
  const first = section && !document.querySelector(`#${PANEL_ID} ${box}`) && document.querySelector(`#${PANEL_ID} .rp-dayright .rp-section, #${PANEL_ID} .rp-addrow`);
  if (first && box.includes(`"${ymd(ui.date)}"`)) first.insertAdjacentHTML("beforebegin", sectionZone({ label: section, entries: [], ...parseBlock(section) }, ui.date, ui.snap, false, true));
  for (const el of document.querySelectorAll(`#${PANEL_ID} ${box}`)) {
    const list = el.parentElement;
    if (!list.querySelector(`[data-task="${uid}"]`)) ((before && list.querySelector(before)) || el).insertAdjacentHTML("beforebegin", html);
  }
}

async function onKeydown(e) {
  if (e.target.closest(".rp-modal-bg")) return;
  if (e.key === "Enter" && e.target.matches(".rp-add, .rp-madd, .rp-noteadd")) {
    e.preventDefault(); // these wrap, but Enter adds
    if (e.isComposing) return;
  }
  for (const f of ADDONS.keydown) if (f(e)) return;
  if (e.target.classList.contains("rp-noteadd") && (e.key === "Enter" || e.key === "Escape")) {
    e.preventDefault();
    e.stopPropagation();
    if (e.key === "Enter" && e.target.value.trim()) return saveNote(e.target);
    e.target.value = "";
    ui.noting = null; // Escape, or Enter on an empty box, closes it
    return render();
  }
  if (e.target.classList.contains("rp-madd")) {
    if (e.key === "Escape") {
      e.stopPropagation();
      ui.adding = null;
      return render();
    }
    if (e.key !== "Enter") return;
    const kind = e.target.dataset.addkind;
    const key = e.target.dataset.addkey || null;
    if (kind === "task") return addMasterTask(e.target, key);
    const text = e.target.value.trim();
    ui.adding = null;
    if (!text) return render();
    return act(async () => {
      const org = organize(snapshot());
      const node = key && key.startsWith("n:") ? org.tree.nodes[key.slice(2)] : null;
      if (kind === "category") return createBlock(await ensurePage(projectsTitle()), `[[${text}]]`);
      if (node) return createBlock(node.uid, `{{[[TODO]]}} [[${text}]] #${kind}`);
    }, `add a ${kind}`);
  }
  if (e.target.matches("[data-row]") && (e.key === "Escape" || (e.key === "Enter" && !e.target.value.trim() && !e.target._rpTok?.length))) {
    e.preventDefault();
    e.stopPropagation();
    ui.dayAdding = null;
    return render();
  }
  if (e.target.classList.contains("rp-add") && e.key === "Enter") {
    return addPlanTask(e.target);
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
  if (e.target.matches(".rp-add, .rp-madd, .rp-noteadd")) typedAt = Date.now();
  if (e.target.classList.contains("rp-pffind")) {
    procFilter().q = e.target.value;
    clearTimeout(filterTimer);
    filterTimer = setTimeout(render, 150);
    return;
  }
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
  const el = e.target.closest(".rp-card, .rp-proj, .rp-trow, .rp-mitem, .rp-pill[data-project]");
  if (el) {
    const colKey = el.classList.contains("rp-mtask") ? el.closest(".rp-mcol")?.dataset.colkey : "";
    ui.dragTask = colKey && orderable(ui.org, colKey) ? { uid: info.taskUid, colKey, group: el.dataset.group } : null;
    ui.dragNode = el.matches(".rp-mitem[data-node]") ? { uid: el.dataset.node, col: el.closest(".rp-mcol") } : null;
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
/* A Master list task dragged within its own column: the task it would land next to, or null (over a project, or
 * another column). Anywhere above the first task means the top. Grouped by person, it stays in its group. */
function dropSpot(e) {
  const d = ui.dragTask;
  if (!d || e.target.closest(".rp-zone") || !e.target.closest(".rp-single")) return null;
  const col = document.querySelector(`#${PANEL_ID} .rp-mcol[data-colkey="${d.colKey}"]`);
  const r = col && col.getBoundingClientRect();
  if (!r || e.clientX < r.left || e.clientX > r.right) return null;
  // Among the projects listed above the tasks, it's on its way to one of them.
  const rows = col.querySelectorAll(".rp-mitem");
  if (rows.length && e.clientY < rows[rows.length - 1].getBoundingClientRect().bottom) return null;
  const cards = [...col.querySelectorAll(".rp-mtask[data-task]")].filter((c) => c.dataset.group === d.group);
  if (!cards.length) return null;
  const next = cards.find((c) => {
    const b = c.getBoundingClientRect();
    return e.clientY < b.top + b.height / 2;
  });
  return next ? { el: next, after: false } : { el: cards[cards.length - 1], after: true };
}
/* A category, project or milestone dragged up or down its own column: the one it would land next to. */
function nodeSpot(e) {
  const d = ui.dragNode;
  if (!d || !d.col.isConnected || !d.col.contains(e.target)) return null;
  const rows = [...d.col.querySelectorAll(".rp-mitem[data-node]")];
  const next = rows.find((r) => {
    const b = r.getBoundingClientRect();
    return e.clientY < b.top + b.height / 2;
  });
  return next ? { el: next, after: false } : { el: rows[rows.length - 1], after: true };
}
/* Their order is the Projects page's, so the block itself moves there, with everything under it. */
async function reorderNode(uid, nextTo, after) {
  const at = parentOf(nextTo);
  if (!at) return;
  const rest = childrenOf(at.parent).filter((c) => c.uid !== uid);
  await putBlockAt(uid, at.parent, rest.findIndex((c) => c.uid === nextTo) + (after ? 1 : 0));
}
let marked = null;
function markSpot(spot) {
  if (marked && spot && marked.el === spot.el && marked.after === spot.after) return;
  if (marked) marked.el.classList.remove("rp-insbefore", "rp-insafter");
  marked = spot;
  if (spot) spot.el.classList.add(spot.after ? "rp-insafter" : "rp-insbefore");
}
function markZone(z) {
  if (z && z.classList.contains("rp-over")) return;
  document.querySelectorAll(`#${PANEL_ID} .rp-over`).forEach((x) => x.classList.remove("rp-over"));
  if (z) z.classList.add("rp-over");
}
function onDragOver(e) {
  const sz = ui.setupDrag && e.target.closest("[data-setupdrop]");
  if (sz) {
    e.preventDefault();
    return markZone(sz);
  }
  const spot = nodeSpot(e) || dropSpot(e);
  markSpot(spot);
  if (spot) e.preventDefault();
  if (spot && ui.dragNode) return markZone(null);
  const z = e.target.closest(".rp-zone[data-kind]");
  if (!z) return;
  e.preventDefault();
  markZone(z);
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
  const row = nodeSpot(e);
  if (row) {
    e.preventDefault();
    markSpot(null);
    const { uid } = ui.dragNode;
    const rows = [...ui.dragNode.col.querySelectorAll(".rp-mitem[data-node]")].map((r) => r.dataset.node);
    const to = rows.indexOf(row.el.dataset.node) + (row.after ? 1 : 0);
    const from = rows.indexOf(uid);
    if (to === from || to === from + 1) return; // where it was
    return act(() => reorderNode(uid, row.el.dataset.node, row.after), "reorder");
  }
  const spot = dropSpot(e);
  markSpot(null);
  if (spot) {
    e.preventDefault();
    const { uid, colKey } = ui.dragTask;
    const nextTo = spot.el.dataset.task;
    const write = nextTo !== uid && reorderTask(colKey, uid, nextTo, spot.after);
    if (!write) return;
    // The card moves right away; writing it down (and the redraw after) comes behind.
    const el = document.querySelector(`#${PANEL_ID} .rp-mcol[data-colkey="${colKey}"] .rp-mtask[data-task="${uid}"]`);
    if (el) spot.after ? spot.el.after(el) : spot.el.before(el);
    // The column is in your own order from here on: a task typed next shows at its end.
    const cards = [...(el?.parentElement.querySelectorAll(".rp-mtask") || [])];
    cards.slice(0, cards.length > ORDER_MAX ? cards.indexOf(el) + 1 : cards.length).forEach((c) => (c.dataset.listed = 1));
    typedAt = Date.now();
    return act(write, "reorder", { burst: true, whenIdle: true });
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
    // Out of its column right away; the redraw after it's written shows where it went.
    const from = ui.dragTask;
    if (from && from.colKey !== (target.kind === "node" ? `n:${target.uid}` : `s:${target.smart}`))
      document.querySelector(`#${PANEL_ID} .rp-mcol[data-colkey="${from.colKey}"] .rp-mtask[data-task="${from.uid}"]`)?.classList.add("rp-gone");
    return act(() => {
      if (target.kind === "smart" && target.smart === "someday") return setSomeday(info.taskUid, true);
      const node = target.kind === "node" ? getTree().nodes[target.uid] : null;
      return writeTaskAttrs(info.taskUid, { someday: false, project: node ? node.title : null });
    }, "move");
  }
  // Option/Alt-drag adds another day instead of rescheduling.
  const o = {};
  const moved = act(() => place({ taskUid: info.taskUid, project: info.project, hours: info.hours, addDay: e.altKey }, target, info), "move", o);
  if (info.project && target.kind === "pool") {
    const sideways = info.entryUid && info.kind === "pool" && isMonthPool(info.poolTitle) === isMonthPool(target.title);
    moved.then(() => nodePlanned(info.project, target.title, sideways ? info.poolTitle : null, o.step));
  }
}

/* --------------------------------------------------------------- panel/life */

// step: the undo step that put it there. Without one nothing changed (it was on that plan already), so there's nothing to ask.
const nodePlanned = async (title, key, fromKey = null, step) => step && Promise.all(ADDONS.planned.map((f) => f(title, key, fromKey, step)));
function nodeByUid(uid) {
  return organize(snapshot()).tree?.nodes[uid] || null;
}
async function nodeDone(uid) {
  const snap = snapshot();
  const n = organize(snap.full || snap).tree?.nodes[uid]; // with everyone's tasks, in a shared graph
  const tasks = n ? nodeTasks(n) : [];
  const how = n && (await confirmNodeDone(n, tasks.length));
  if (!how) return render();
  return act(async () => {
    if (how === "done") for (const t of tasks) await setDone(t.uid, true);
    if (how === "plain") await untaskBlocks(tasks.map((t) => t.uid));
    // Time on the project itself, or on a milestone in it, stops as well.
    const titles = (x) => [x.title, ...x.children.flatMap(titles)];
    await stopTimersAmong(new Set(), titles(n));
    await setDone(uid, true);
  }, `complete ${n.type}`);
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
  if (v === "start") return startNode(n);
  if (v === "stop") return stopRunning();
  if (v === "times") return editTimes({ project: n.title });
  if (v.startsWith("aside:")) {
    const m = +v.slice(6);
    await act(() => setAside(n.title, m), "set aside time");
    return toast(`${n.label} is on today${m ? `, for ${estText(m)}` : ""}.`);
  }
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
      for (const key of planKeys(planYears())) {
        if (keyStart(key) < (isMonthPool(key) ? new Date(t.getFullYear(), t.getMonth(), 1) : weekStartOf(t))) continue;
        out.push(...getPool(key).filter((e) => e.project && e.project.toLowerCase() === n.title.toLowerCase()).map((e) => ({ ...e, key })));
      }
      return out;
    };
    const takeOff = async (list, label) => (await okToRemove(list.map((e) => e.uid))) && act(async () => { for (const e of list) await deleteBlock(e.uid); }, label);
    if (w === "clear") return takeOff(futurePools(), "unplan");
    const [level, ds] = w.split(":");
    const date = parseYmd(ds);
    const title = level === "week" ? weekTitle(weekStartOf(date)) : monthTitle(date);
    const on = (level === "week" ? p.weeks : p.months).some((x) => sameDay(x, level === "week" ? weekStartOf(date) : new Date(date.getFullYear(), date.getMonth(), 1)));
    if (on) return takeOff(futurePools().filter((e) => e.key === title), `take off a ${level}`);
    const o = {};
    return act(() => place({ project: n.title }, { kind: "pool", title }), `plan for a ${level}`, o).then(() => nodePlanned(n.title, title, null, o.step));
  } else if (v === "due") {
    const date = await pickDate(`Due date for “${n.label}”`, true, n.due);
    if (date !== undefined) await act(() => setNodeDue(n, date), "due date");
  } else if (v === "done") return nodeDone(uid);
  else if (v === "open") openInSidebar(uid, false);
  else if (v.startsWith("rename:")) await saveNodeName(n, v.slice(7));
  else if (v === "delete") {
    const f = nodeFootprint(n);
    const how = await confirmDeleteNode(n, f);
    if (how) await act(() => deleteNode(n, f, how === "everywhere"), `delete ${n.type}`);
  }
}
function onContextMenu(e) {
  if (e.target.closest("input,textarea")) return;
  // A phone's own long-press menu: the hold below opens ours instead (once, not twice).
  if (hold || Date.now() - heldAt < 1000) return void e.preventDefault();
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

/* Phones: press and hold a category, project or milestone in the Master list for its menu (a tap opens it).
 * Moving the finger (scrolling) or lifting it early cancels. */
const HOLD_MS = 450;
let hold = null;
let heldAt = 0;
function onHoldStart(e) {
  if (e.pointerType !== "touch" || !window.matchMedia("(max-width: 760px)").matches) return;
  const row = e.target.closest(".rp-mitem[data-node]");
  if (!row || e.target.closest("[data-act]")) return;
  const x = e.clientX;
  const y = e.clientY;
  const stop = () => {
    clearTimeout(hold?.timer);
    hold = null;
    window.removeEventListener("pointermove", move, true);
    window.removeEventListener("pointerup", stop, true);
    window.removeEventListener("pointercancel", stop, true);
  };
  const move = (ev) => Math.hypot(ev.clientX - x, ev.clientY - y) > 10 && stop();
  stop();
  hold = {
    timer: setTimeout(() => {
      stop();
      heldAt = Date.now(); // the tap that ends the hold doesn't also open the row
      navigator.vibrate?.(10);
      openNodeMenu(row.dataset.node);
    }, HOLD_MS),
    stop,
  };
  window.addEventListener("pointermove", move, true);
  window.addEventListener("pointerup", stop, true);
  window.addEventListener("pointercancel", stop, true);
}

/* Tab tooltips wait 1.5s the first time; once one has shown, moving along the tabs shows each at once. */
let tipTimer = null;
/* Tips on elements with data-ptip: shown after 1.5 seconds of hovering, floating over the panel so nothing clips them. */
let ptipFor = null;
let ptipTimer = null;
function ptipClear() {
  clearTimeout(ptipTimer);
  ptipTimer = null;
  ptipFor = null;
  document.getElementById("rp-ptip")?.remove();
}
function onPtipHover(e) {
  const el = e.target.closest && e.target.closest("[data-ptip]");
  if (el === ptipFor) return;
  ptipClear();
  if (!el) return;
  ptipFor = el;
  ptipTimer = setTimeout(() => {
    if (!el.isConnected) return;
    const r = el.getBoundingClientRect();
    const tip = document.createElement("div");
    tip.id = "rp-ptip";
    tip.className = "rp-tip rp-ptip";
    tip.innerHTML = el.dataset.ptip;
    const w = 300;
    const left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2));
    tip.style.cssText = `left:${left}px;top:${r.bottom + 12}px;width:${w}px;--ax:${r.left + r.width / 2 - left}px`;
    document.getElementById(PANEL_ID)?.appendChild(tip);
  }, 1500);
}
function onTipHover(e) {
  onPtipHover(e);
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
  ui.masterMode = "columns";
  if (view) {
    ui.view = view;
    ui.date = today();
    if (view === "weeks") ui.scrollToWeek = ymd(weekStartOf(today()));
  }
  let root = document.getElementById(PANEL_ID);
  if (!root) {
    for (const f of ADDONS.opened) f();
    root = document.createElement("div");
    root.lang = document.documentElement.lang || "en"; // lets long words hyphenate in narrow columns
    root.id = PANEL_ID;
    root.innerHTML = `<div class="rp-panel"></div>`;
    root.addEventListener("mousedown", (e) => e.target === root && closePanel());
    root.addEventListener("click", onClick);
    root.addEventListener("mouseover", onTipHover);
    root.addEventListener("mouseover", onTplHover);
    root.addEventListener("wheel", onTplWheel, { passive: false });
    window.addEventListener("contextmenu", onPanelContextMenu, true);
    root.addEventListener("keydown", onKeydown);
    root.addEventListener("input", onInput);
    root.addEventListener("input", acInput);
    root.addEventListener("focusout", onFocusOut);
    root.addEventListener("focusin", (e) => e.target.dataset?.hints && tkRow(e.target));
    root.addEventListener("change", onChange);
    root.addEventListener("pointerdown", onPointerDown);
    root.addEventListener("pointerdown", onHoldStart);
    root.addEventListener("dragstart", onDragStart);
    root.addEventListener("dragover", onDragOver);
    root.addEventListener("dragleave", onDragLeave);
    root.addEventListener("drop", onDrop);
    root.addEventListener("dragend", () => ((ui.setupDrag = ui.dragTask = ui.dragNode = null), markSpot(null), root.querySelectorAll(".rp-dragging,.rp-over").forEach((x) => x.classList.remove("rp-dragging", "rp-over"))));
    document.body.appendChild(root);
    window.addEventListener("keydown", acKey, true); // first, so picking a suggestion doesn't also submit the field
    window.addEventListener("keydown", onProcKeys, true);
    window.addEventListener("keydown", onPanelKeys, true);
    window.addEventListener("resize", onPanelResize);
  }
  root.tabIndex = -1;
  // Fresh data on open, one render; again only if the Projects page needed its type tags.
  invalidate();
  forgetPast();
  ttTied = null;
  render();
  tidyOrders();
  ensureTypeTags().then((changed) => {
    if (changed) {
      invalidate();
      render();
    }
    return askAboutNotes();
  }).catch((e) => console.error("[block-and-conquer]", e));
  root.focus();
  fitBesideSidebar();
  const sb = document.getElementById("right-sidebar");
  if (sb && window.ResizeObserver) {
    ui.sbObserver?.disconnect();
    ui.sbObserver = new ResizeObserver(fitBesideSidebar);
    ui.sbObserver.observe(sb);
  }
  // Each minute the clock moves on. The graph is read again on a new day, or when what's shown is over five minutes old.
  clearInterval(tickTimer);
  let day = ymd(today());
  tickTimer = setInterval(() => {
    const r = document.getElementById(PANEL_ID);
    if (!r || ui.dragTask || document.querySelector(".rp-modal-bg")) return;
    if (day === ymd(today()) && Date.now() - snapAt < SNAP_MAX_AGE) return updateClock(r);
    day = ymd(today());
    invalidate();
    renderWhenIdle();
  }, 60000);
}
/* Autocomplete in task text. Everywhere: # offers the tags on the Tags page, and a lab can add its own trigger
 * (Collaboration: @ for people). In a new task's box also: / puts it in a project or milestone (a cascade, or a search
 * once you type), ~ an estimate, "due " a deadline, and + a plan (Master list and Today). Picking from a menu writes a
 * short token into the text and remembers what it meant; on Enter the tokens come out and are applied.
 * Arrows move, Enter or Tab picks, Escape closes. */
const AC_FIELDS = ".rp-add, .rp-madd, .rp-edit";
let ac = null;
const isNewTaskField = (el) => el.matches(".rp-add") || (el.matches(".rp-madd") && el.dataset.addkind === "task");
// + plans only where the box doesn't already say when: the Master list and the Today view.
const planAllowed = (el) => el.matches(".rp-madd") || (el.matches(".rp-addday") && ui.view === "day");
const mentionOn = () => ADDONS.mentions.some((f) => f());
/* The grey hint in a new task's box: full words where there's room, symbols where there isn't. */
function taskHint(lead, { plan = false, people = true, short = false } = {}) {
  const at = people && mentionOn();
  const parts = short
    ? ["/", "#", at && "@", "~", "due", plan && "+", "--"]
    : ["/project", "#tag", at && "@person", "~time", "due", plan && "+plan", "--note"];
  return `${lead} (${parts.filter(Boolean).join(" ")})`;
}
function acTagSources() {
  const tags = knownTags().map((n) => ({ label: n, chip: tagChip(n, true), insert: /^[\w\-/]+$/.test(n) ? `#${n}` : `#[[${n}]]` }));
  return [{ trigger: "#", items: () => tags }, ...ADDONS.mentions.map((f) => f()).filter(Boolean)];
}
function usualEstimate() {
  const n = {};
  for (const t of snapshot().tasks) {
    const m = parseEstimate(t.raw);
    if (m) n[m] = (n[m] || 0) + 1;
  }
  const best = Object.entries(n).sort((a, b) => b[1] - a[1])[0];
  return best && best[1] >= 3 ? +best[0] : null;
}
const monthStart = (d, k = 0) => new Date(d.getFullYear(), d.getMonth() + k, 1);
const acMd = (d) => d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
function dueItems() {
  const t = today();
  const out = [
    { label: "Today", note: shortDate(t), date: t },
    { label: "Tomorrow", note: shortDate(addDays(t, 1)), date: addDays(t, 1) },
  ];
  for (let i = 2; i < 7; i++) {
    const d = addDays(t, i);
    if (d.getDay() === weekStartOf(t).getDay()) break;
    out.push({ label: WEEKDAYS[d.getDay()], note: acMd(d), date: d });
  }
  const nextWeek = addDays(weekStartOf(t), 7);
  out.push({ label: `Next ${WEEKDAYS[nextWeek.getDay()]}`, note: acMd(nextWeek), date: nextWeek });
  const eom = new Date(t.getFullYear(), t.getMonth() + 1, 0);
  if (!sameDay(eom, t)) out.push({ label: "End of month", note: acMd(eom), date: eom });
  out.push({ sep: true }, { label: "Pick a date…", note: "calendar", keys: "pick date calendar", cal: true });
  return out.map((x) => (x.date ? { ...x, text: `due ${acMd(x.date)}`, pick: { kind: "due", value: x.date } } : x));
}
function planItems() {
  const t = today();
  const ws = weekStartOf(t);
  const P = (label, note, level, date, text) => ({ label, note, text: `+${text || label}`, pick: { kind: "plan", value: { level, date } } });
  const wk = (d) => `${acMd(d)}–${addDays(d, 6).getDate()}`;
  return [
    P("Today", shortDate(t), "day", t),
    P("Tomorrow", shortDate(addDays(t, 1)), "day", addDays(t, 1)),
    { sep: true },
    P("This week", wk(ws), "week", ws),
    P("Next week", wk(addDays(ws, 7)), "week", addDays(ws, 7)),
    { sep: true },
    P("This month", MONTHS[t.getMonth()], "month", monthStart(t)),
    P("Next month", MONTHS[monthStart(t, 1).getMonth()], "month", monthStart(t, 1)),
    { sep: true },
    { label: "Pick a date…", note: "calendar", keys: "pick date calendar day week month", cal: true },
  ];
}
const acPace = (el) => (el ? tagPace([...(el._rpTok || []).filter((t) => t.kind === "tag").flatMap((t) => lineTags(t.insert)), ...lineTags(el.value)], snapshot()) : null);
/* Minutes in a typed estimate: 20, 20m, 1h, 1.5h, 1h25, 1h25m. */
function estMinutes(q) {
  const m = String(q).toLowerCase().match(/^(?:(\d+(?:[.,]\d+)?)h)?(?:(\d+)m?)?$/);
  if (!m || (!m[1] && !m[2])) return null;
  const v = Math.round(parseFloat((m[1] || "0").replace(",", ".")) * 60) + +(m[2] || 0);
  return v > 0 ? v : null;
}
function estItems(q = "", pace = null) {
  const usual = usualEstimate();
  const preset = [15, 30, 45, 60, 90, 120];
  const list = preset.map((m) => ({ label: estText(m), note: pace ? `likely ${paceMins(pace, m)}` : m === usual ? "your usual" : "", insert: `~${estText(m)}` }));
  // Any amount typed (~20m, ~1h20, ~1.5h, or just ~20 for minutes) is offered first.
  const own = q && estMinutes(q);
  if (own && !preset.includes(own)) list.unshift({ label: estText(own), note: "", insert: `~${estText(own)}`, always: true });
  return list;
}
/* A day typed after due or + (3d, fri, next wed is typed out, 12/23) is offered first. */
function ownWhen(q, kind) {
  if (!q) return null;
  if (kind === "plan") {
    const p = planWord(q);
    if (!p) return null;
    const label = p.level === "day" ? shortDate(p.date) : p.level === "week" ? `Week of ${acMd(p.date)}` : `${MONTHS[p.date.getMonth()]} ${p.date.getFullYear()}`;
    return { label, note: "", text: `+${label}`, pick: { kind: "plan", value: p }, always: true };
  }
  const d = parseWhen(q);
  return d ? { label: shortDate(d), note: "", text: `due ${acMd(d)}`, pick: { kind: "due", value: d }, always: true } : null;
}
const liveNodes = (list) => (list || []).filter((n) => !n.done);
/* In a note (after --) what you type is just text: only / still works there, since it's about the whole task. */
const inNote = (el) => noteMarks(el.value.slice(0, el.selectionStart)).length > 0;
/* Phones and Macs can turn -- into a long dash as you type. Put it back; a long dash you paste in stays one. */
function undash(el) {
  const was = el._rpWas || "";
  const v = el.value;
  let i = 0;
  while (i < v.length && v[i] === was[i]) i++;
  if (v[i] === "—" && was[i] === "-") {
    const at = el.selectionStart + 1;
    el.value = `${v.slice(0, i)}--${v.slice(i + 1)}`;
    el.setSelectionRange(at, at);
  }
  el._rpWas = el.value;
}
/* What the text before the cursor asks for, if anything. */
function acMatch(el) {
  const before = el.value.slice(0, el.selectionStart);
  const at = (m) => before.length - m[0].length + m[1].length;
  let m;
  const note = inNote(el);
  if (isNewTaskField(el) && !note) {
    // "due" offers dates as soon as it's typed, with nothing chosen, so Enter still adds the task; any other letter closes it.
    // A query can start with "this ", "next " or "in 3 ", so "next wed" and "in 3 days" stay in the list as you type.
    const Q = "((?:(?:this|next|in) (?:\\d+ )?)?[^\\s]*)";
    if ((m = before.match(new RegExp(`(^|\\s)due(?: ${Q})?$`, "i")))) return { kind: "due", q: m[2] || "", soft: m[2] == null, start: at(m), head: "<b>due</b> When it's due" };
    if (planAllowed(el) && (m = before.match(new RegExp(`(^|\\s)\\+${Q}$`, "i")))) return { kind: "plan", q: m[2], start: at(m), head: "<b>+</b> Plan it for a day, week or month" };
    if ((m = before.match(/(^|\s)~([^\s]*)$/))) return { kind: "est", q: m[2], start: at(m), head: "<b>~</b> How long it takes" };
  }
  if (isNewTaskField(el)) {
    if ((m = before.match(/(^|\s)\/([^\s/]*)$/)) && organize(snapshot()).tree) return { kind: "proj", q: m[2], start: at(m), head: "<b>/</b> Put it in a project or milestone" };
  }
  if (note) return null;
  for (const src of acTagSources()) {
    m = before.match(new RegExp(`(^|\\s)${reEsc(src.trigger)}(?:\\[\\[)?([^\\s\\[\\]#@]*)$`));
    if (m) return { kind: "tag", q: m[2], start: at(m), src, trigger: src.trigger };
  }
  return null;
}
const acHit = (x, q) => !q || `${x.label} ${x.keys || ""}`.toLowerCase().split(/\s+/).some((w) => w.startsWith(q)) || x.label.toLowerCase().includes(q);
function acList(mt) {
  const q = mt.q.toLowerCase();
  if (mt.kind === "tag") {
    const all = mt.src.items();
    const list = [...all.filter((x) => x.label.toLowerCase().startsWith(q)), ...all.filter((x) => !x.label.toLowerCase().startsWith(q) && x.label.toLowerCase().includes(q))].slice(0, 8);
    // # with tags on your tasks that aren't on the Tags page yet: a way to choose them.
    if (mt.trigger === "#" && tagsOnTasks(snapshot()).length) list.push({ label: "", choose: true });
    return list;
  }
  if (mt.kind === "proj") {
    const nodes = Object.values(organize(snapshot()).tree.nodes).filter((n) => !nodeOver(n));
    const hit = nodes.filter((n) => n.label.toLowerCase().includes(q));
    hit.sort((a, b) => !a.label.toLowerCase().startsWith(q) - !b.label.toLowerCase().startsWith(q) || a.depth - b.depth);
    return hit.slice(0, 8).map((n) => ({ label: n.label, note: n.parent ? n.parent.label : "", node: n }));
  }
  if (mt.kind === "est") {
    const all = estItems(q, acPace(document.activeElement));
    return q ? all.filter((x) => x.always || acHit(x, q)) : all;
  }
  const all = mt.kind === "due" ? dueItems() : planItems();
  if (!q) return all;
  const own = ownWhen(q, mt.kind);
  const hits = all.filter((x) => !x.sep && acHit(x, q));
  return own && !hits.some((x) => x.pick && +((x.pick.value.date || x.pick.value)) === +((own.pick.value.date || own.pick.value)) && (x.pick.value.level || "") === (own.pick.value.level || "")) ? [own, ...hits] : hits;
}
function acOpenBox(el) {
  acClose();
  const box = document.createElement("div");
  box.className = "rp-ac";
  box.addEventListener("mousedown", (ev) => {
    ev.preventDefault(); // keep the focus in the field
    const c = ev.target.closest("[data-acv]");
    if (c && !c.disabled) return acCalPick(c.dataset.acv);
    const nav = ev.target.closest("[data-acnav]");
    if (nav) return acCalMove(0, +nav.dataset.acnav);
    const b = ev.target.closest("[data-aci]");
    if (b) acPick(+b.dataset.aci, b.dataset.acc != null ? +b.dataset.acc : null);
  });
  box.addEventListener("mouseover", (ev) => {
    const b = ev.target.closest("[data-acc]");
    if (!b || !ac || ac.mode !== "cascade") return;
    const c = +b.dataset.acc;
    const i = +b.dataset.aci;
    if (ac.focus === c && ac.sel[c] === i) return;
    ac.sel = ac.sel.slice(0, c + 1);
    ac.sel[c] = i;
    ac.focus = c;
    acDraw();
  });
  document.body.appendChild(box);
  ac = { el, box };
  el.addEventListener("blur", acClose, { once: true });
}
function acPlace() {
  const r = ac.el.getBoundingClientRect();
  const below = r.bottom + 300 < window.innerHeight;
  Object.assign(ac.box.style, { left: `${Math.round(Math.min(r.left, window.innerWidth - ac.box.offsetWidth - 8))}px`, top: below ? `${Math.round(r.bottom + 4)}px` : "", bottom: below ? "" : `${Math.round(window.innerHeight - r.top + 4)}px` });
}
function acClose() {
  ac?.box.remove();
  ac = null;
}
/* The columns of the / cascade: categories, then the children of whatever is selected in each column. */
function cascadeCols() {
  const cols = [liveNodes(organize(snapshot()).tree.roots)];
  for (let c = 0; c < ac.sel.length; c++) {
    const n = cols[c][ac.sel[c]];
    const kids = n ? liveNodes(n.children) : [];
    if (!kids.length) break;
    cols.push(kids);
  }
  return cols;
}
const acFoot = (keys) => `<div class="rp-acfoot">${keys}</div>`;
const acK = (k) => `<kbd class="rp-key">${k}</kbd>`;
function acDraw() {
  const { box } = ac;
  const pl = ac.kind === "est" ? paceLine(acPace(ac.el)) : "";
  const head = pl || ac.head ? `<div class="rp-achead">${pl || ac.head}</div>` : "";
  box.classList.toggle("rp-acwide", ac.mode === "cascade");
  if (ac.mode === "cal") {
    box.innerHTML = head + acCalHtml() + acFoot(ac.kind === "plan" ? `${acK("←↑↓→")} move · ${acK("Enter")} day · ${acK("W")} week · ${acK("M")} month` : `${acK("←↑↓→")} move · ${acK("Enter")} pick · ${acK("Esc")} back`);
    return acPlace();
  }
  if (ac.mode === "cascade") {
    const cols = (ac.cols = cascadeCols());
    box.innerHTML =
      head +
      `<div class="rp-accols">${cols
        .map(
          (list, c) =>
            `<div class="rp-accol">${list
              .map((n, i) => {
                const on = ac.sel[c] === i;
                const cls = on ? (ac.focus === c ? "rp-on" : "rp-path") : "";
                return `<button type="button" class="rp-acitem ${cls}" data-aci="${i}" data-acc="${c}"><span class="rp-aclab">${esc(n.label)}</span>${liveNodes(n.children).length ? "<small>›</small>" : ""}</button>`;
              })
              .join("")}</div>`
        )
        .join("")}</div>` +
      acFoot(`${acK("↑")}${acK("↓")} choose · ${acK("→")} open · ${acK("←")} back · ${acK("Enter")} put it here · type to search`);
    return acPlace();
  }
  box.innerHTML =
    head +
    ac.list
      .map((x, i) =>
        x.sep
          ? `<div class="rp-acsep"></div>`
          : x.choose
          ? `<button type="button" class="rp-acitem rp-acchoose ${i === ac.sel ? "rp-on" : ""}" data-aci="${i}">Choose from the tags on your tasks…</button>`
          : `<button type="button" class="rp-acitem ${i === ac.sel ? "rp-on" : ""}" data-aci="${i}">${x.chip || `<span class="rp-aclab">${ac.kind === "tag" ? ac.trigger : ""}${esc(x.label)}</span>`}${x.note ? `<small>${esc(x.note)}</small>` : ""}</button>`
      )
      .join("") +
    (ac.kind === "proj"
      ? acFoot(`${acK("Enter")} put it here · ${acK("Esc")} keep as text`)
      : ac.kind === "est" || ac.kind === "due" || ac.kind === "plan"
      ? acFoot(`${acK("↑↓")} choose, then ${acK("Enter")}, ${acK("Tab")} or ${acK("Space")} to set it`)
      : "");
  acPlace();
}
function acInput(e) {
  const el = e.target;
  if (el.matches?.(".rp-add, .rp-madd, .rp-noteadd")) oneLine(el);
  if (el.matches?.(".rp-noteadd")) return (undash(el), grow(el));
  if (!el.matches || !el.matches(AC_FIELDS)) return;
  undash(el);
  if (isNewTaskField(el)) {
    typedToken(el);
    tkRow(el);
  }
  const mt = acMatch(el);
  if (!mt) return acClose();
  const cascade = mt.kind === "proj" && !mt.q;
  const list = cascade ? null : acList(mt);
  if (!cascade && !list.filter((x) => !x.sep).length) return acClose();
  if (!ac || ac.el !== el) acOpenBox(el);
  Object.assign(ac, { kind: mt.kind, src: mt.src, trigger: mt.trigger, start: mt.start, head: mt.head || "", list, mode: cascade ? "cascade" : "list", moved: false });
  if (cascade) Object.assign(ac, { sel: [0], focus: 0 });
  else ac.sel = mt.soft ? -1 : list.findIndex((x) => !x.sep);
  acDraw();
}
/* In a new task's box a pick becomes a pill under the text (what was typed for it goes); elsewhere (editing a task's
 * text) it's written into the text. */
function acWrite(text, tok) {
  const el = ac.el;
  const end = el.selectionStart;
  if (tok && isNewTaskField(el)) {
    cutText(el, ac.start, end);
    addTok(el, tok);
  } else {
    el.value = el.value.slice(0, ac.start) + `${text} ` + el.value.slice(end);
    const at = ac.start + text.length + 1;
    el.setSelectionRange(at, at);
  }
  acClose();
  el.focus();
  el.dispatchEvent(new Event("input", { bubbles: true }));
}
function cutText(el, a, b) {
  let pre = el.value.slice(0, a);
  let post = el.value.slice(b);
  if (/\s$/.test(pre) || !pre) post = post.replace(/^\s+/, "");
  el.value = pre + post;
  el.setSelectionRange(pre.length, pre.length);
}
/* Pills: what's been picked for a new task, each in its own color (a tag's or a person's own, a project's color and icon). */
const SINGLE_TOK = ["node", "est", "due"];
function addTok(el, tok) {
  const same = (t) => (SINGLE_TOK.includes(tok.kind) && t.kind === tok.kind) || (tok.kind === "plan" && t.kind === "plan" && t.value.level === tok.value.level) || (tok.insert && t.insert === tok.insert);
  const list = (el._rpTok = (el._rpTok || []).filter((t) => !same(t)));
  list.push(tok);
  tkRow(el);
}
function tokHtml(t) {
  if (t.kind === "tag") return t.html;
  if (t.kind === "person") return `<span class="rp-tkpill rp-tkperson">${t.html}</span>`;
  if (t.kind === "node") {
    const n = organize(snapshot()).tree?.nodes[t.value];
    if (!n) return "";
    const c = nodeColor(n);
    return `<span class="rp-tkpill rp-c-${c || "slate"}">${nodeIco(n)}${n.parent ? `<span class="rp-tkdim">${esc(n.parent.label)} ›</span> ` : ""}${esc(n.label)}</span>`;
  }
  if (t.kind === "est") return `<span class="rp-tkpill rp-c-slate">~${esc(estText(t.value))}</span>`;
  if (t.kind === "due") return `<span class="rp-tkpill rp-tkdue">Due ${esc(shortDate(t.value))}</span>`;
  if (t.kind === "plan") {
    const { level, date } = t.value;
    const label = level === "day" ? shortDate(date) : level === "week" ? `Week ${weekNum(date)} · ${acMd(date)}–${addDays(date, 6).getMonth() === date.getMonth() ? addDays(date, 6).getDate() : acMd(addDays(date, 6))}` : `${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
    return `<span class="rp-tkpill rp-c-blue">▸ ${esc(label)}</span>`;
  }
  return "";
}
const HINT_KIND = { "/": "node", "#": "tag", "@": "person", "~": "est", d: "due", "+": "plan", "-": "note" };
/* Boxes for a new task or note wrap, and get taller with what's in them. */
function grow(el) {
  if (el.tagName !== "TEXTAREA") return;
  el.style.height = "";
  if (el.value && el.scrollHeight > el.clientHeight + 1) el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`;
}
/* They hold one line of text, however it wraps: pasted line breaks become spaces, and Enter always adds. */
function oneLine(el) {
  if (el.tagName !== "TEXTAREA" || !el.value.includes("\n")) return;
  const at = el.selectionStart;
  el.value = el.value.replace(/\n/g, " ");
  el.setSelectionRange(at, at);
}
/* The line under a new task's box once you type: its pills, then the hints not used yet (from its placeholder). */
function tkRow(el) {
  grow(el);
  let row = el.nextElementSibling && el.nextElementSibling.classList.contains("rp-tkrow") ? el.nextElementSibling : null;
  const toks = el._rpTok || [];
  // A narrow box (data-hints) shows its hints here as soon as you click in it; the others have them in the box itself.
  if (!el.value.trim() && !toks.length && !(el.dataset.hints && document.activeElement === el)) return row && row.remove();
  if (!row) {
    row = document.createElement("div");
    row.className = "rp-tkrow";
    row.addEventListener("mousedown", (ev) => {
      ev.preventDefault();
      const x = ev.target.closest("[data-tkx]");
      if (!x) return;
      el._rpTok.splice(+x.dataset.tkx, 1);
      tkRow(el);
      el.focus();
    });
    el.after(row);
    if (el.matches(".rp-madd, [data-row]")) row.scrollIntoView({ block: "nearest" }); // at the end of a long column
  }
  const notes = splitNotes(el.value).notes.length;
  const used = new Set(toks.map((t) => t.kind));
  const hints = ((el.dataset.hints || el.getAttribute("placeholder") || "").match(/\(([^)]*)\)\s*$/) || ["", ""])[1]
    .split(" ")
    .filter((h) => {
      const k = HINT_KIND[h[0]];
      if (k === "tag" || k === "person" || k === "note") return true; // there can be more than one
      return h && !used.has(k);
    });
  // With the cursor in a note, only the hints that work there show. The others keep their room, so nothing below moves.
  const here = inNote(el);
  row.dataset.innote = here ? 1 : "";
  const works = (h) => !here || h[0] === "/" || h[0] === "-";
  const off = hints.filter((h) => !works(h));
  row.innerHTML =
    toks.map((t, i) => `<span class="rp-tk">${tokHtml(t)}<button type="button" class="rp-tkx" data-tkx="${i}" title="Remove" aria-label="Remove">×</button></span>`).join("") +
    (notes ? `<span class="rp-tkpill rp-tknote" title="Saved as notes under the task">${ICON.note}${notes} note${notes === 1 ? "" : "s"}</span>` : "") +
    (hints.length ? `<span class="rp-tkhint">${hints.filter(works).map(esc).join(" ")}${off.length ? `<span class="rp-tkoff" aria-hidden="true"> ${off.map(esc).join(" ")}</span>` : ""}</span>` : "");
}
/* The cursor moved into or out of a note: the hints follow. */
function onCaret() {
  const el = document.activeElement;
  if (!el?.matches?.(".rp-add, .rp-madd") || !isNewTaskField(el)) return;
  const row = el.nextElementSibling;
  if (row?.classList.contains("rp-tkrow") && !!row.dataset.innote !== inNote(el)) tkRow(el);
}
function acPick(i, col = null) {
  if (!ac) return;
  if (ac.mode === "cascade") {
    const c = col == null ? ac.focus : col;
    const n = ac.cols[c] && ac.cols[c][col == null ? ac.sel[c] : i];
    if (n) acWrite(`/${n.label}`, { kind: "node", value: n.uid });
    return;
  }
  const x = ac.list[i];
  if (!x || x.sep) return;
  if (x.choose) return (acClose(), chooseTags());
  if (x.cal) return acCalOpen();
  if (x.node) return acWrite(`/${x.label}`, { kind: "node", value: x.node.uid });
  if (x.pick) return acWrite(x.text, x.pick);
  if (ac.kind === "est") return acWrite(x.insert, { kind: "est", value: parseEstimate(x.insert) });
  if (ac.kind === "tag") return acWrite(x.insert, ac.trigger === "#" ? { kind: "tag", insert: x.insert, html: x.chip || esc(x.insert) } : { kind: "person", insert: x.insert, html: x.pill || esc(x.insert) });
  acWrite(x.insert);
}
/* Pick a date…: a small calendar in the same box, worked with the keyboard or the mouse. */
function acCalOpen() {
  const t = today();
  Object.assign(ac, { mode: "cal", cur: t, first: monthStart(t) });
  acDraw();
}
function acCalMove(days, months = 0) {
  const t = today();
  let cur = months ? new Date(ac.cur.getFullYear(), ac.cur.getMonth() + months, Math.min(ac.cur.getDate(), 28)) : addDays(ac.cur, days);
  if (cur < t) cur = t;
  ac.cur = cur;
  ac.first = monthStart(cur);
  acDraw();
}
function acCalHtml() {
  const t = today();
  const { first, cur } = ac;
  const plan = ac.kind === "plan";
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0);
  let rows = "";
  for (let ws = weekStartOf(first); ws <= last; ws = addDays(ws, 7)) {
    let cells = "";
    for (let i = 0; i < 7; i++) {
      const d = addDays(ws, i);
      const cls = [d.getMonth() !== first.getMonth() ? "rp-o" : "", sameDay(d, t) ? "rp-t" : "", sameDay(d, cur) ? "rp-accur" : "", d < t ? "rp-past" : ""].join(" ");
      cells += `<button type="button" class="${cls}" data-acv="day:${ymd(d)}" ${d < t ? "disabled" : ""}>${d.getDate()}</button>`;
    }
    const wk = plan ? `<button type="button" class="rp-pcwk" data-acv="week:${ymd(ws)}" ${addDays(ws, 6) < t ? "disabled" : ""} title="Plan for week ${weekNum(ws)}">${weekNum(ws)}</button>` : "";
    rows += `<div class="rp-pcrow ${plan ? "" : "rp-pcnowk"}">${wk}${cells}</div>`;
  }
  const dow = [...Array(7)].map((_, i) => `<i>${WEEKDAYS[addDays(weekStartOf(first), i).getDay()][0]}</i>`).join("");
  const month = `${MONTHS[first.getMonth()]} ${first.getFullYear()}`;
  return `<div class="rp-pcal rp-accal"><div class="rp-pchead"><button type="button" class="rp-pcnav" data-acnav="-1" title="Previous month">‹</button>
      ${plan ? `<button type="button" class="rp-pcmonth" data-acv="month:${ymd(first)}" title="Plan for ${MONTHS[first.getMonth()]}">${month}</button>` : `<span class="rp-pcmonth">${month}</span>`}
      <button type="button" class="rp-pcnav" data-acnav="1" title="Next month">›</button></div>
    <div class="rp-pcrow ${plan ? "" : "rp-pcnowk"} rp-pcdow">${plan ? "<i>Wk</i>" : ""}${dow}</div>${rows}</div>`;
}
function acCalPick(v) {
  const [level, ds] = v.split(":");
  const date = parseYmd(ds);
  if (ac.kind === "due") return acWrite(`due ${acMd(date)}`, { kind: "due", value: date });
  const text = level === "day" ? acMd(date) : level === "week" ? `Week of ${acMd(date)}` : `${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
  acWrite(`+${text}`, { kind: "plan", value: { level, date } });
}
function acKey(e) {
  const f = e.target;
  if (e.key === "Backspace" && f.matches?.(AC_FIELDS) && isNewTaskField(f) && f.selectionStart === 0 && f.selectionEnd === 0 && f._rpTok?.length) {
    // Backspace at the very start takes off the last pill.
    e.preventDefault();
    f._rpTok.pop();
    tkRow(f);
    return;
  }
  // Enter or Tab right after a typed-out token (~20m, due 3d, +next fri) makes it a pill and stays in the box.
  if ((e.key === "Enter" || e.key === "Tab") && f.matches?.(AC_FIELDS) && (!ac || ac.el !== f || ac.sel < 0) && typedToken(f, true)) {
    e.preventDefault();
    e.stopImmediatePropagation();
    acClose();
    return;
  }
  if (!ac || e.target !== ac.el) return;
  const k = e.key;
  if (ac.mode === "cal") {
    const lk = k.toLowerCase();
    if (k === "ArrowLeft") acCalMove(-1);
    else if (k === "ArrowRight") acCalMove(1);
    else if (k === "ArrowUp") acCalMove(-7);
    else if (k === "ArrowDown") acCalMove(7);
    else if (k === "Enter" || k === "Tab") acCalPick(`day:${ymd(ac.cur)}`);
    else if (ac.kind === "plan" && lk === "w") acCalPick(`week:${ymd(weekStartOf(ac.cur))}`);
    else if (ac.kind === "plan" && lk === "m") acCalPick(`month:${ymd(monthStart(ac.cur))}`);
    else if (k === "Escape") ((ac.mode = "list"), acDraw());
    else return;
    e.preventDefault();
    e.stopImmediatePropagation();
    return;
  }
  if (ac.mode === "cascade") {
    const c = ac.focus;
    const n = ac.cols[c].length;
    if (k === "ArrowDown" || k === "ArrowUp") {
      ac.sel = ac.sel.slice(0, c + 1);
      ac.sel[c] = (ac.sel[c] + (k === "ArrowDown" ? 1 : n - 1)) % n;
    } else if (k === "ArrowRight") {
      if (ac.cols[c + 1]) ((ac.focus = c + 1), (ac.sel[c + 1] = ac.sel[c + 1] || 0));
    } else if (k === "ArrowLeft") {
      if (c > 0) ((ac.sel = ac.sel.slice(0, c)), (ac.focus = c - 1));
    } else if (k === "Enter" || k === "Tab") return (e.preventDefault(), e.stopImmediatePropagation(), acPick(null));
    else if (k === "Escape") acClose();
    else return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (ac) acDraw();
    return;
  }
  if (ac.sel < 0 && (k === "Enter" || k === "Tab")) return acClose(); // nothing chosen: the key does its usual job
  const step = (d) => {
    let i = ac.sel < 0 ? (d > 0 ? -1 : 0) : ac.sel;
    do i = (i + d + ac.list.length) % ac.list.length;
    while (ac.list[i].sep);
    ac.sel = i;
  };
  const own = ac.list[ac.sel]?.always;
  if (k === "ArrowDown" || k === "ArrowUp") (step(k === "ArrowDown" ? 1 : -1), (ac.moved = true));
  else if (k === "Enter" || k === "Tab" || (k === " " && ac.kind !== "tag" && ac.kind !== "proj" && ac.sel >= 0 && (ac.moved || own))) acPick(ac.sel);
  else if (k === "Escape") acClose();
  else return;
  e.preventDefault();
  e.stopImmediatePropagation();
  if (ac && ac.mode === "list" && !(k === "Enter" || k === "Tab" || k === " ")) acDraw();
}
/* On Enter in a new task's box: take the tokens out of the text and say what they set. Typed-out ones work too
 * (~45m stays in the text as the estimate; "due fri", "due 12/23", "+tomorrow", "+next-week"). */
/* A day in words: today, tomorrow, 3d (in 3 days), 2w, fri (the next Friday, or today), this fri, next fri (in next
 * week), 12/23, dec 23. */
function parseWhen(w) {
  const t = today();
  const s = String(w).toLowerCase().trim().replace(/\s+/g, " ").replace(/^in /, "");
  if (s === "today" || s === "tod") return t;
  if (s === "tomorrow" || s === "tmr" || s === "tom") return addDays(t, 1);
  let m = s.match(/^(\d+) ?(d|days?|w|wks?|weeks?)$/);
  if (m) return addDays(t, +m[1] * (m[2][0] === "w" ? 7 : 1));
  m = s.match(/^(?:(this|next) )?([a-z]{3,})$/);
  const wd = m ? WEEKDAYS.findIndex((x) => x.toLowerCase().startsWith(m[2])) : -1;
  if (wd >= 0) {
    const ws = weekStartOf(t);
    const off = (wd - ws.getDay() + 7) % 7;
    if (m[1] === "next") return addDays(ws, 7 + off);
    const d = addDays(ws, off);
    return d < t ? addDays(d, 7) : d;
  }
  m = s.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/) || null;
  let y, mo, da;
  if (m) [y, mo, da] = [m[3] ? +m[3] : null, +m[1] - 1, +m[2]];
  else if ((m = s.match(/^([a-z]{3})[a-z]* (\d{1,2})$/)) && MON3.some((x) => x.toLowerCase() === m[1])) [y, mo, da] = [null, MON3.findIndex((x) => x.toLowerCase() === m[1]), +m[2]];
  else return null;
  if (y != null && y < 100) y += 2000;
  let d = new Date(y ?? t.getFullYear(), mo, da);
  if (y == null && d < t) d = new Date(t.getFullYear() + 1, mo, da);
  // No such day (2/30, 13/5): Date would roll it over into another month.
  return isNaN(d) || d.getMonth() !== mo || d.getDate() !== da ? null : d;
}
const WHEN_WORD = "(?:in )?\\d+ ?(?:days?|d|weeks?|wks?|w)|today|tod|tomorrow|tmr|tom|(?:(?:this|next) )?(?:sun|mon|tue|wed|thu|fri|sat)[a-z]*|\\d{1,2}/\\d{1,2}(?:/\\d{2,4})?|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* \\d{1,2}";
const PLAN_WORD = `this[- ]?week|next[- ]?week|this[- ]?month|next[- ]?month|week|month|${WHEN_WORD}`;
function planWord(w) {
  const t = today();
  const s = w.toLowerCase().replace(/[- ]/g, "");
  const lv = { week: ["week", weekStartOf(t)], thisweek: ["week", weekStartOf(t)], nextweek: ["week", addDays(weekStartOf(t), 7)], month: ["month", monthStart(t)], thismonth: ["month", monthStart(t)], nextmonth: ["month", monthStart(t, 1)] }[s];
  if (lv) return { level: lv[0], date: lv[1] };
  const d = parseWhen(w);
  return d ? { level: "day", date: d } : null;
}
/* Typed out in full and followed by a space (~45m, due fri, +tomorrow), a token turns into its pill too. */
function typedToken(el, atEnter = false) {
  if (!isNewTaskField(el) || inNote(el)) return false;
  const before = el.value.slice(0, el.selectionStart);
  const end = atEnter ? "\\s*$" : " $";
  let m = before.match(new RegExp(`(^|\\s)~(\\d+(?:[.,]\\d+)?h(?:\\d+m?)?|\\d+m|\\d+)${end}`, "i"));
  const mins = m && estMinutes(m[2]);
  let tok = mins ? { kind: "est", value: mins } : null;
  if (!tok && (m = before.match(new RegExp(`(^|\\s)due (${WHEN_WORD})${end}`, "i")))) tok = parseWhen(m[2]) && { kind: "due", value: parseWhen(m[2]) };
  if (!tok && planAllowed(el) && (m = before.match(new RegExp(`(^|\\s)\\+(${PLAN_WORD})${end}`, "i")))) tok = planWord(m[2]) && { kind: "plan", value: planWord(m[2]) };
  if (!tok) return false;
  cutText(el, before.length - m[0].length + m[1].length, before.length);
  addTok(el, tok);
  return true;
}
/* On Enter: the pills (and any tokens still typed out) say what to set; tags, people and estimates go back into the text. */
function takeTokens(el, text) {
  const out = {};
  const inserts = [];
  // Notes come off first, so a "due Friday" in one stays there.
  const split = splitNotes(text);
  if (split.text) [text, out.notes] = [split.text, split.notes];
  out.plans = [];
  for (const t of el._rpTok || []) {
    if (t.kind === "tag" || t.kind === "person") inserts.push(t.insert);
    else if (t.kind === "est") inserts.push(`~${estText(t.value)}`);
    else if (t.kind === "plan") out.plans.push(t.value);
    else out[t.kind] = t.value;
  }
  el._rpTok = [];
  text = text.replace(new RegExp(`(^|\\s)due (${WHEN_WORD})(?=\\s|$)`, "i"), (m0, sp, w) => {
    const d = parseWhen(w);
    if (!d || out.due) return m0;
    out.due = d;
    return sp;
  });
  if (planAllowed(el))
    text = text.replace(new RegExp(`(^|\\s)\\+(${PLAN_WORD})(?=\\s|$)`, "i"), (m0, sp, w) => {
      const p = planWord(w);
      if (!p || out.plans.some((x) => x.level === p.level)) return m0;
      out.plans.push(p);
      return sp;
    });
  text = text.replace(/\s{2,}/g, " ").trim();
  if (text && inserts.length) text = `${text} ${inserts.join(" ")}`;
  tkRow(el);
  return { text, ...out };
}
/* Apply what the tokens set to a task just written. Returns whether it planned the task. */
async function applyTokens(uid, tk) {
  if (tk.node) {
    const n = organize(snapshot()).tree?.nodes[tk.node];
    if (n) await setProject(uid, n);
  }
  if (tk.due) await setDue(uid, tk.due);
  // Plans stack: a month, a week and a day picked together are all kept.
  const plans = [...(tk.plans || [])].sort((a, b) => ["month", "week", "day"].indexOf(a.level) - ["month", "week", "day"].indexOf(b.level));
  for (const { level, date } of plans) {
    if (level === "day") await planForDay(uid, date);
    else await place({ taskUid: uid }, { kind: "pool", title: level === "week" ? weekTitle(date) : monthTitle(date) });
  }
  return plans.length > 0;
}
function closePanel() {
  clearInterval(tickTimer);
  clearTimeout(redrawTimer);
  ptipClear();
  hold?.stop();
  acClose();
  window.removeEventListener("keydown", acKey, true);
  window.removeEventListener("resize", onPanelResize);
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
/* Commands on a Roam block: [label, undo label, ask]. ask(uid) asks anything it needs first and returns the write,
 * or nothing to cancel; the write runs inside act(), so it can be undone. */
const blockCommands = [
  [`${APP}: Plan for today`, "plan for today", async (uid) => () => planForDay(uid, today())],
  [`${APP}: Plan for tomorrow`, "plan for tomorrow", async (uid) => () => planForDay(uid, addDays(today(), 1))],
  [
    `${APP}: Plan for a day…`,
    "plan for a day",
    async (uid) => {
      const d = await pickDate("Plan for which day?", false);
      return d ? () => planForDay(uid, d) : null;
    },
  ],
  [`${APP}: Add to this week`, "plan for this week", async (uid) => () => place({ taskUid: uid }, { kind: "pool", title: weekTitle(today()) })],
  [`${APP}: Add to this month`, "plan for this month", async (uid) => () => place({ taskUid: uid }, { kind: "pool", title: monthTitle(today()) })],
  [
    `${APP}: Set due date…`,
    "due date",
    async (uid) => {
      const d = await pickDate("Due date", true, snapshot().taskMap[uid]?.due);
      return d !== undefined ? () => setDue(uid, d) : null;
    },
  ],
  [
    `${APP}: Move to project…`,
    "move to project",
    async (uid) => {
      const node = await pickNode(organize(snapshot()));
      return node !== undefined ? () => setProject(uid, node) : null;
    },
  ],
];
async function runBlockCommand(uid, undoLabel, ask) {
  if (!uid) return;
  const write = await ask(uid);
  if (!write) return;
  await act(async () => {
    await ensureTodo(uid);
    await write();
  }, undoLabel);
}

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
    const f = document.createElement("style");
    f.id = STYLE_ID + "-font";
    f.textContent = FONT_CSS; // the fonts themselves, bundled by build.sh
    document.head.appendChild(f);
  }
}
/* Optional link in Roam's left sidebar, under Daily Notes / Graph Overview / All Pages. */
const SIDEBAR_ID = "rp-sidebar-link";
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
      if (!sidebarObserver) return; // unloaded meanwhile
      addSidebarLink();
      addTopbarButton(); // also when Roam drew its top bar after we loaded
      checkLaunch(); // Roam can change pages without a hashchange event
    });
  });
  sidebarObserver.observe(document.body, { childList: true, subtree: true });
}

/* The Mobile app launch page: a link can only open a page in Roam, so arriving at this one opens the planner on Today.
 * Only arriving counts, so the planner can be closed to read the page. */
let launchOn = false; // we're on the page, and the planner has opened for it
let launchHash = null; // the address last looked at
const isPhone = () => window.matchMedia("(max-width: 760px)").matches;
async function onLaunchPage() {
  const uid = pageUidByTitle(launchTitle());
  if (!uid) return false;
  if (/^#\/(app|offline)\//.test(location.hash)) return (location.hash.match(/\/page\/([^/?]+)/) || [])[1] === uid;
  return (await api().ui.mainWindow.getOpenPageOrBlockUid()) === uid; // no address to go by
}
async function checkLaunch(force) {
  if (!force && location.hash === launchHash) return;
  launchHash = location.hash;
  try {
    const here = await onLaunchPage();
    if (!sidebarObserver) return; // unloaded meanwhile
    const arrived = here && !launchOn;
    launchOn = here;
    if (arrived) openPanel("day");
  } catch (e) {
    console.error("[block-and-conquer]", e);
  }
}
const onHashChange = () => checkLaunch();
/* On a phone, tapping the icon again while Roam is still on the page changes nothing but which app is in front. */
function onAppShown() {
  if (document.visibilityState !== "visible") return;
  if (isPhone() && !document.getElementById(PANEL_ID)) launchOn = false;
  checkLaunch(true);
}
function watchLaunch() {
  window.addEventListener("hashchange", onHashChange);
  document.addEventListener("visibilitychange", onAppShown);
  checkLaunch(true);
}
function stopLaunch() {
  window.removeEventListener("hashchange", onHashChange);
  document.removeEventListener("visibilitychange", onAppShown);
  launchOn = false;
  launchHash = null;
}
const LAUNCH_ICON = "https://raw.githubusercontent.com/ymshulman/roam-block-and-conquer/main/docs/icon/block-and-conquer.png";
/* Makes the page (once) and shows it, without the planner on top. */
async function showLaunchPage() {
  await act(async () => {
    const uid = await ensurePage(launchTitle());
    if (childrenOf(uid).length) return;
    const graph = (location.hash.match(/^#\/(?:app|offline)\/([^/?]+)/) || [])[1] || api().graph?.name;
    await createBlock(uid, "Opening this page opens Block & Conquer on Today. Put a link to it on your phone's home screen, and one tap takes you there. To read this page, close Block & Conquer with its ×.");
    await createBlock(uid, `The link: https://roamresearch.com/#/app/${graph}/page/${uid}`);
    const ios = await createBlock(uid, "**On an iPhone**");
    for (const s of [`For the Block & Conquer icon, open [the image](${LAUNCH_ICON}) on your phone, press and hold it, and save it to Photos.`, "Open this page on your phone, press and hold the link above, and copy it.", "In Apple's Shortcuts app, tap + and add the action **Open URLs**. Paste the link into it.", "Tap the shortcut's name at the top, then **Add to Home Screen**. Name it there, and tap the icon beside the name to choose the image from your photos."]) await createBlock(ios, s);
    const android = await createBlock(uid, "**On Android**");
    for (const s of ["Open the link in Chrome.", "Tap ⋮, then **Add to Home screen**."]) await createBlock(android, s);
    await createBlock(uid, `![Block & Conquer icon](${LAUNCH_ICON})`);
    await createBlock(uid, "Keep this page's name as it is: that's how Block & Conquer knows it.");
  }, "create the Mobile app launch page");
  const uid = pageUidByTitle(launchTitle());
  if (!uid) return;
  launchOn = true;
  closePanel();
  await api().ui.mainWindow.openPage({ page: { uid } });
  notice("Close Settings to see the page");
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
  watchLaunch();
  document.addEventListener("input", onRoamEdit, true);
  document.addEventListener("selectionchange", onCaret);
  document.addEventListener("mouseup", onRoamEdit, true);
  document.addEventListener("keyup", onRoamEdit, true);
  refreshFloatTimer();
  syncRoamTimers();
  floatTimer = setInterval(() => {
    // Roam left open past midnight: watch the new day's note for timers.
    if (floatDay !== ymd(today())) rewatchDay();
    refreshFloatTimer();
  }, 30000);
  watchProjectsPage();
  scheduleTTSync(3000);
  // Timers started or stopped from Roam itself (Time Tracker) show up within a couple of seconds.
  try {
    floatPull = () => {
      setTimeout(refreshFloatTimer, 300);
      seeChange();
    };
    api().data.addPullWatch && dayPlanWatch();
  } catch (e) {}
  // Better Tasks may load after us; pick up its configured attribute names once it's there.
  loadBTNames();
  btTimer = setTimeout(loadBTNames, 3000);
  const cmd = (label, callback) => extensionAPI.ui.commandPalette.addCommand({ label, callback });
  // Cmd-Shift-P (Ctrl-Shift-P on Windows) by default; change it in Roam's Hotkeys settings.
  extensionAPI.ui.commandPalette.addCommand({ label: `${APP}: Open`, "default-hotkey": "defmod-shift-p", callback: () => togglePanel() });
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
      if (!uid) {
        const run = snapshot().running;
        if (!run) return toast("Click into a task first, then start its timer.");
        await act(() => stopSession(run.open), "stop timer");
        return toast("Timer stopped");
      }
      let res;
      await act(async () => (res = await toggleTimerOn(uid)), "timer");
      if (res === "started") return sayStarted("Timer started (planned for today if it wasn't)");
      if (res !== undefined) toast(res === "stopped" ? "Timer stopped" : "Couldn't start a timer here");
    },
  });
  api().ui.blockContextMenu.addCommand({
    label: TIMER_MENU,
    callback: async (ctx) => {
      let res;
      await act(async () => (res = await toggleTimerOn(ctx["block-uid"])), "timer");
      if (res === "started") return sayStarted("Timer started");
      if (res !== undefined) toast(res === "stopped" ? "Timer stopped" : "Couldn't start a timer here");
    },
  });
  for (const [label, undoLabel, ask] of blockCommands) {
    cmd(label, () => {
      const f = api().ui.getFocusedBlock();
      return runBlockCommand(f && f["block-uid"], undoLabel, ask);
    });
    api().ui.blockContextMenu.addCommand({ label, callback: (ctx) => runBlockCommand(ctx["block-uid"], undoLabel, ask) });
  }
}

/* Today's note changed, and not through the planner (a timer started on your phone, say): the planner shows it soon after. */
let changeTimer = null;
function seeChange() {
  clearTimeout(changeTimer);
  changeTimer = setTimeout(() => {
    if (!document.getElementById(PANEL_ID) || actWaiting || Date.now() - actEnded < 3000 || document.querySelector(".rp-modal-bg")) return;
    invalidate();
    ttTied = null;
    renderWhenIdle();
  }, 1500);
}
let floatTimer = null;
let floatPull = null;
let floatWatched = [];
let floatDay = null;
let btTimer = null;
const TIMER_MENU = `${APP}: Start or stop the timer`;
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
  // Watch today's daily note for timer blocks being added or closed, and yesterday's for one that ran past midnight.
  const pattern = "[:block/children {:block/children {:block/children {:block/children [:block/string]}}}]";
  for (const d of [today(), addDays(today(), -1)]) {
    const id = `[:block/uid "${dayUid(d)}"]`;
    api().data.addPullWatch(pattern, id, floatPull);
    floatWatched.push([pattern, id]);
  }
  floatDay = ymd(today());
}
function unwatchDays() {
  try {
    for (const [p, id] of floatWatched) api().data.removePullWatch(p, id, floatPull);
  } catch (e) {}
  floatWatched = [];
}
function rewatchDay() {
  unwatchDays();
  try {
    api().data.addPullWatch && dayPlanWatch();
  } catch (e) {}
}
function onRoamEdit(e) {
  if (!e.target.closest || !e.target.closest(`#${PANEL_ID}, .rp-modal-bg, #${FLOAT_ID}`)) {
    invalidate();
    forgetPast();
    ttTied = null;
  }
}
function stopProjectsWatch() {
  try {
    if (projWatch) api().data.removePullWatch(...projWatch);
  } catch (e) {}
  projWatch = null;
  clearTimeout(ttTimer);
}
/* The Settings panel: one full-width row that draws its own collapsible groups (like Roam Studio), with Roam's own
 * React and Blueprint classes. Rows use Roam's settings format (switch, select, input, button). Call refreshSettings()
 * to redraw it. */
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
    { id: "launchPage", name: "Open from your phone's home screen", description: "Makes a page that opens Block & Conquer on Today, with steps for putting it on your home screen.", action: { type: "button", content: "Show the page", onClick: () => showLaunchPage() } },
    { id: "roamTimers", name: "Timer buttons in Roam", description: "Start and stop timers from Roam's own pages: ▶ after each task on today's plan, and after any other open task when you point at it (which adds it to today).", action: { type: "switch", onChange: () => setTimeout(syncRoamTimers, 0) } },
  ];
  const schedule = [
    { id: "scheduleHours", name: "Schedule hours", description: "When your day starts and ends, on the 24-hour clock. Used by the Schedule view and by goal pace in Stats.", action: { type: "input", placeholder: "7 – 22" } },
    { id: "weekendSize", name: "Weekends in Days and Schedule", description: "Saturday and Sunday can take less room than the weekdays.", action: { type: "select", items: ["Narrower", "Same as weekdays"] } },
    {
      id: "showCalendar",
      defaultOn: true,
      name: "Show Google Calendar events",
      description: `On Schedule, Days and Today. Read through the Google extension by RoamJS (Roam Depot), which knows your sign-in and which calendars to show. Nothing is written to your graph, and Block & Conquer does not have access to your Google account.${calApi() ? "" : " The Google extension isn't installed yet."}`,
      action: { type: "switch", onChange: (e) => (e.target.checked ? labStart("calendar") : labStop("calendar"), setTimeout(render, 0)) },
    },
    { id: "chooseTags", name: "Tags for # suggestions", description: "Pick which tags on your open tasks are offered when you type #.", action: { type: "button", content: "Choose tags…", onClick: () => chooseTags() } },
    { id: "welcomeAgain", name: "Welcome page", description: "Bring back the welcome page and its setup steps. It opens on Today the next time you open Block & Conquer.", action: { type: "button", content: "Show it next time", onClick: () => (setSetting("welcomeDone", false), (ui.view = "day"), (ui.welcome = true), render()) } },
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
    { id: "breadcrumbs", defaultItem: "Project", name: "Show where each task lives", description: "Breadcrumbs on cards in Months, Weeks, Days and Today: the project and milestone, or the full path with its category. The sidebar's This week and This month always show at least the project.", action: { type: "segmented", items: ["Off", "Project", "Full path"], onChange: () => setTimeout(render, 0) } },
    { id: "staleDays", name: "Triage threshold (days)", description: "Unfiled tasks this old, with no due date and no plan for today or later, go to Triage.", action: { type: "input", placeholder: "90" } },
  ];
  const stats = [
    { id: "daysCount", name: "Days that count for goals and pace", description: "Weekdays or every day. A category, project, milestone, or roadmap can change this default in its menu (inherited by its children).", action: { type: "select", items: ["Weekdays", "Every day"], onChange: () => setTimeout(() => (invalidate(), render()), 0) } },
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
      ...(h.on ? h.settings : []),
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
    const v = setting(row.id, row.defaultItem || a.items[0]);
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
  // First, so taking our buttons out of Roam's page doesn't put them straight back.
  sidebarObserver?.disconnect();
  sidebarObserver = null;
  stopLaunch();
  stopRoamTimers();
  for (const k of Object.keys(LABS)) labStop(k);
  stopProjectsWatch();
  document.removeEventListener("input", onRoamEdit, true);
  document.removeEventListener("selectionchange", onCaret);
  document.removeEventListener("mouseup", onRoamEdit, true);
  document.removeEventListener("keyup", onRoamEdit, true);
  closePanel();
  clearInterval(floatTimer);
  watchRunning(null);
  clearTimeout(btTimer);
  clearTimeout(filterTimer);
  clearTimeout(tipTimer);
  clearTimeout(changeTimer);
  unwatchDays();
  document.getElementById(FLOAT_ID)?.remove();
  document.getElementById("rp-notice")?.remove();
  for (const label of [TIMER_MENU, ...blockCommands.map(([l]) => l)]) {
    try {
      api().ui.blockContextMenu.removeCommand({ label });
    } catch (e) {}
  }
  document.getElementById(STYLE_ID)?.remove();
  document.getElementById(STYLE_ID + "-font")?.remove();
  document.getElementById(TOPBAR_ID)?.remove();
  document.getElementById(SIDEBAR_ID)?.remove();
  document.querySelectorAll(".rp-modal-bg").forEach((x) => x.remove());
}

// The fonts' @font-face rules (FONT_CSS) are added by build.sh from fonts/, so nothing loads from outside.

const CSS = `
#${PANEL_ID}, .rp-modal-bg, #${FLOAT_ID}, .rp-ac{
  --paper:#F5F6F3; --sheet:#FDFDFB; --sheet-alt:#F1F2F0; --month-alt:#EDEFF5; --ink:#1C2230; --ink-2:#556072; --ink-3:#8A93A2;
  --rule:#DCE0E6; --wkline:#AEB5C2; --dayline:rgba(28,34,48,.165); --mline:#5F687A; --wm:rgba(28,34,48,.03); --dline:rgba(28,34,48,.02); --wm-mon:rgba(28,34,48,.28);
  --chip-hover:#FFFFFF; --accent:#2D4CC2; --accent-soft:rgba(45,76,194,.10); --hl:rgba(255,212,59,.42);
  --warn:#B4452C; --warn-soft:rgba(180,69,44,.10); --amber:#9A6A12; --amber-soft:rgba(232,170,40,.16);
  --shadow:0 10px 30px rgba(28,34,48,.12); --gut:132px;
  --display:"Big Shoulders Display","Arial Narrow","Roboto Condensed",sans-serif;
  --body:"Instrument Sans",ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;
}
/* Dark: the surfaces stay close together (the glassy look); the text is what's tuned to read on ordinary external
   monitors as well as Retina screens: muted text ~5.5:1, like GitHub's dark theme. */
@media (prefers-color-scheme: dark){
  #${PANEL_ID}, .rp-modal-bg, #${FLOAT_ID}, .rp-ac{
    --paper:#101318; --sheet:#161A21; --sheet-alt:#191E26; --month-alt:#1C2331; --ink:#EDEFF4; --ink-2:#B9C0CC; --ink-3:#8E97A6;
    --rule:#2D333E; --wkline:#4E5665; --dayline:rgba(230,232,238,.185); --mline:#8E97A7; --wm:rgba(230,232,238,.035); --dline:rgba(230,232,238,.022); --wm-mon:rgba(230,232,238,.30);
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
#${PANEL_ID} :is(textarea.rp-add,textarea.rp-madd,textarea.rp-noteadd){display:block;resize:none;overflow:hidden;margin-left:0;margin-right:0;overflow-wrap:anywhere}
#${PANEL_ID} :is(.rp-add,.rp-madd,.rp-noteadd):placeholder-shown{white-space:nowrap;text-overflow:ellipsis}

/* header */
.rp-header{display:flex;flex-direction:column;align-items:stretch;gap:10px;padding:14px 22px 12px;border-bottom:1px solid var(--rule)}
/* Not your own work (someone else's plan, your team, everyone's tasks): a colored header, so you never lose track.
 * Three colors make it: the band, its accent and its text. */
#${PANEL_ID} .rp-panel.rp-notmine{--nm-band:#24483A;--nm:#74BE95;--nm-ink:#FFFFFF;--paper:color-mix(in srgb,var(--nm) 11%,#F8F8F6)}
@media (prefers-color-scheme: dark){ #${PANEL_ID} .rp-panel.rp-notmine{--paper:color-mix(in srgb,var(--nm) 7%,#101318)} }
.rp-notmine>.rp-header{background:var(--nm-band);border-bottom:3px solid var(--nm)}
.rp-notmine>.rp-header .rp-big{color:var(--nm-ink)}
.rp-notmine>.rp-header :is(.rp-big span,.rp-brand){color:color-mix(in srgb,var(--nm-ink) 68%,var(--nm-band))}
.rp-notmine>.rp-header .rp-runbar{background:#FBF1DA;color:#8A5E0E}
.rp-notmine>.rp-header .rp-runtext{color:#1C2230}
.rp-notmine>.rp-header .rp-pill:disabled{opacity:.6}
.rp-notmine>.rp-header .rp-controls>.rp-pill.rp-dueon{background:#FBEDE9;color:#A23A22;border-color:#E9B7AA}
.rp-notmine>.rp-header .rp-controls>.rp-pill.rp-primary{background:color-mix(in srgb,var(--nm) 60%,#fff);color:#1B1D28;border-color:transparent}
.rp-hrow{display:flex;align-items:center;gap:20px;height:56px;min-width:0}
.rp-hrow .rp-titles{flex:1;min-width:0}
.rp-hrow .rp-big{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rp-titles{display:flex;flex-direction:column;gap:2px;margin-right:auto;min-width:0}
.rp-brand{font-size:11px;font-weight:600;letter-spacing:.14em;text-transform:uppercase;color:var(--ink-3)}
.rp-big{font-family:var(--display);font-weight:700;font-size:40px;line-height:.95;letter-spacing:.01em;margin:0;color:var(--ink)}
.rp-big span{color:var(--ink-3);font-weight:500}
.rp-controls{display:flex;align-items:center;gap:8px;flex-wrap:nowrap;min-height:40px}
.rp-viewtabs{flex:none}
.rp-controls > *{flex-shrink:0}
.rp-controls .rp-cspace{flex:1 1 0;min-width:0}
.rp-controls.rp-tight1 > :not(.rp-viewtabs) .rp-tl,.rp-controls.rp-tight2 .rp-tl2{display:none}
.rp-controls.rp-tight3{gap:5px}
.rp-controls.rp-tight3 > :not(.rp-viewtabs) .rp-pill:not(.rp-icon),.rp-controls.rp-tight3 > .rp-pill:not(.rp-icon){padding-left:8px;padding-right:8px}
.rp-controls.rp-tight3 > .rp-seg:not(.rp-viewtabs){margin-right:2px}
.rp-controls.rp-tight4{flex-wrap:wrap;row-gap:6px}
.rp-controls.rp-tight4 .rp-cspace{display:none}
.rp-seg{display:inline-flex;gap:2px;padding:2px;border:1px solid var(--rule);border-radius:999px;background:var(--sheet);margin-right:6px}
.rp-seg .rp-pill{border-color:transparent;background:transparent}
.rp-seg .rp-pill.rp-on{background:var(--ink);color:var(--paper)}
.rp-pill{border:1px solid var(--rule);background:var(--sheet);padding:6px 12px;border-radius:999px;cursor:pointer;font-size:13px;font-weight:500;white-space:nowrap}
.rp-pill:hover{border-color:var(--ink-3)}
.rp-pill.rp-primary{background:var(--ink);color:var(--paper);border-color:var(--ink)}
.rp-pill.rp-icon{width:32px;padding:6px 0;text-align:center}
.rp-pill.rp-tiny{padding:2px 9px;font-size:11.5px}
.rp-runbar{display:flex;align-items:center;gap:8px;max-width:420px;padding:5px 6px 5px 12px;border-radius:999px;background:var(--amber-soft);color:var(--amber);font-size:13px;font-weight:500}
.rp-runtext{overflow:hidden;white-space:nowrap;text-overflow:ellipsis;color:var(--ink);min-width:0}
/* Only the task's name gives way when it's long, never the time or Stop. */
.rp-runbar>:not(.rp-runtext),#${FLOAT_ID}>:not(.rp-runtext){flex:none;white-space:nowrap}
.rp-dot{width:8px;height:8px;border-radius:50%;background:var(--amber);flex:none;animation:rp-pulse 1.6s infinite}
@keyframes rp-pulse{50%{opacity:.35}}
.rp-link{background:none;border:none;color:var(--accent);cursor:pointer;padding:0;font-size:13px}
.rp-link:hover{text-decoration:underline}

/* layout */
.rp-body{flex:1;min-height:0;display:flex}
.rp-cols{display:flex;flex:1;min-height:0;min-width:0}
.rp-left{width:320px;flex:none;border-right:1px solid var(--rule);padding:14px 14px 0;display:flex;flex-direction:column;min-height:0;background:var(--paper)}
.rp-right{flex:1;min-width:0;padding:14px 22px}
.rp-single{flex:1;min-width:0;padding:14px 22px 0;display:flex;flex-direction:column;min-height:0}
.rp-scroll{overflow:auto;min-height:0;flex:1}
.rp-single.rp-scroll>*{flex-shrink:0} /* scrolls; never squeezes what's in it to fit a short window */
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
.rp-card[draggable="false"]{cursor:default;user-select:none}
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
.rp-acchoose{border-top:1px solid var(--rule)!important;border-radius:0 0 6px 6px!important;color:var(--accent);font-size:12.5px}
.rp-tagcands{max-height:260px;overflow:auto;margin:10px 0 14px}
.rp-cand .rp-noteline{color:var(--ink);font-size:14px}
.rp-noteline small{display:block;color:var(--ink-3);font-size:12px}
.rp-acitem .rp-tagchip{margin-left:0;cursor:pointer}
.rp-acitem small{margin-left:auto;color:var(--ink-3);font-size:11px}
.rp-ac.rp-acwide{max-width:none}
.rp-achead{font-size:11.5px;color:var(--ink-3);padding:4px 8px 6px;border-bottom:1px solid var(--rule);margin:-4px -4px 4px;white-space:nowrap}
.rp-achead b{color:var(--ink);font-weight:700;margin-right:2px}
.rp-acfoot{font-size:11px;line-height:20px;color:var(--ink-3);padding:5px 8px 2px;border-top:1px solid var(--rule);margin:4px -4px 0;max-width:300px}
.rp-acwide .rp-acfoot{max-width:none;white-space:nowrap}
.rp-acfoot .rp-key{margin:0 1px}
.rp-acsep{height:1px;background:var(--rule);margin:3px 6px}
.rp-accols{display:flex;align-items:flex-start}
.rp-accol{display:flex;flex-direction:column;width:180px;padding-right:4px}
.rp-accol + .rp-accol{border-left:1px solid var(--rule);padding-left:4px}
.rp-acitem .rp-aclab{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rp-acitem.rp-path{background:var(--chip-hover)}
.rp-ac .rp-accal{padding:2px 4px;border:none;background:none;box-shadow:none;margin:0 auto}
.rp-accal .rp-pcrow button.rp-accur{background:var(--ink);color:var(--paper)}
.rp-pcrow.rp-pcnowk{grid-template-columns:repeat(7,26px)}
.rp-tkrow{display:flex;flex-wrap:wrap;align-items:center;gap:4px 6px;margin:2px 8px 6px;font-size:12px;line-height:20px;min-height:20px}
.rp-tk{display:inline-flex;align-items:center}
.rp-tk .rp-tagchip{margin-left:0;cursor:default}
.rp-tkpill{display:inline-flex;align-items:center;gap:4px;font-size:11.5px;font-weight:500;line-height:18px;padding:0 7px;border-radius:999px;background:var(--tbg);color:var(--tink);white-space:nowrap}
.rp-tkpill .rp-ico{width:12px;height:12px}
.rp-tkdim{opacity:.7;font-weight:400}
.rp-tkdue{background:var(--warn-soft);color:var(--warn)}
.rp-tkperson{background:var(--chip-hover);color:var(--ink);padding-left:2px}
.rp-tkperson .rp-av{flex:none}
.rp-tkx{border:none;background:none;color:var(--ink-3);font-size:13px;line-height:1;padding:0 2px;margin-left:1px;cursor:pointer;opacity:0;transition:opacity .1s}
.rp-tk:hover .rp-tkx{opacity:1}
.rp-tknote{background:none;color:var(--ink-2);padding:0 2px}
.rp-tkoff{visibility:hidden}
.rp-tkhint{color:var(--ink-3);letter-spacing:.01em;word-spacing:3px}
.rp-tagchip{display:inline-flex;align-items:center;gap:3px;font:inherit;font-size:11.5px;font-weight:500;line-height:18px;padding:0 7px;margin-left:5px;border:none;border-radius:10px;background:var(--tbg);color:var(--tink);vertical-align:1px;cursor:pointer;text-align:left}
/* All of a tag always shows: one wider than its line or column wraps inside its pill. */
.rp-tagchip{flex:none;max-width:calc(100% - 5px)}
.rp-tagchip .rp-tagico{flex:none}
.rp-tagname{min-width:0;white-space:normal;overflow-wrap:anywhere}
.rp-tagchip:hover{box-shadow:inset 0 0 0 1px var(--tbd)}
.rp-tagico{font-size:11px;line-height:1}
.rp-sttag .rp-tagchip{margin-left:0;max-width:100%}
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
.rp-hascrumb > .rp-crumbs{display:block;flex:0 0 100%;box-sizing:border-box;padding-left:24px;height:15px;margin-bottom:1px}
.rp-proj > .rp-pcrumbs{display:block;font-size:11px;line-height:15px;margin:0;padding:4px 10px 0 32px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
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
/* Every other month is shaded blue, here and in Months and Days: that alone marks where a month begins, so no line cuts
 * through the text of a week that's in two months. */
.rp-cell.rp-alt{background:var(--month-alt)}
.rp-cell+.rp-cell::before{content:"";position:absolute;left:0;top:0;bottom:0;width:1px;background:repeating-linear-gradient(to bottom,var(--dayline) 0 2px,transparent 2px 6px)}
.rp-wmnum{position:absolute;right:9px;bottom:4px;font-family:var(--display);font-weight:800;font-size:42px;line-height:.8;color:var(--wm);font-variant-numeric:tabular-nums}
.rp-wmmon{position:absolute;right:10px;bottom:48px;font-size:10px;font-weight:600;letter-spacing:.16em;text-transform:uppercase;color:var(--wm-mon)}
.rp-cell.rp-today .rp-wmnum{color:var(--wm-mon);background:linear-gradient(transparent 38%,var(--hl) 38%,var(--hl) 88%,transparent 88%);padding:0 3px}
.rp-tasks{position:relative;z-index:1;display:flex;flex-direction:column;gap:1px;padding:10px 14px 12px;max-width:600px}
/* "+ Add a task" lines: quiet text until you hover the plan or click in (Today's time blocks set the look) */
.rp-add{width:100%;box-sizing:border-box;font:inherit;font-size:13px;color:var(--ink);background:transparent!important;border:none!important;box-shadow:none!important;border-radius:0;padding:4px 8px}
.rp-add::placeholder{color:var(--ink-3);opacity:.55}
.rp-wrow:hover .rp-add::placeholder,.rp-mplan:hover .rp-add::placeholder,.rp-mcard:hover .rp-add::placeholder,.rp-mbar:hover .rp-add::placeholder{opacity:1}
.rp-add:focus{outline:none}
.rp-add:focus::placeholder{opacity:.6}
.rp-mbig{font-family:var(--display);font-weight:800;font-size:34px;line-height:.9;letter-spacing:.02em;text-transform:uppercase;color:var(--ink)}
.rp-gsmall{font-size:10px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:var(--ink-3)}
.rp-mnow .rp-mbig{color:var(--accent)}

/* days */
.rp-days{padding:14px 22px}
.rp-dcols{display:flex;gap:10px;min-height:100%}
.rp-dcol{flex:1;min-width:120px;background:var(--sheet);border:1px solid var(--rule);border-radius:10px;padding:0 6px 8px;min-height:100%;position:relative;display:flex;flex-direction:column}
.rp-dcol>*{flex:none}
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
.rp-unorder{float:right;font-size:11px;line-height:14px;letter-spacing:0;text-transform:none;font-weight:500}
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
.rp-insbefore::before,.rp-insafter::before{content:"";position:absolute;left:0;right:0;height:3px;border-radius:2px;background:var(--accent);pointer-events:none;z-index:3}
.rp-insbefore::before{top:-7px}
.rp-mtask.rp-insbefore:first-child::before{top:-1px} /* above it would be cut off by the scrolling list */
.rp-insafter::before{bottom:-7px}
.rp-gone{display:none}
.rp-saving{opacity:.55;pointer-events:none}
.rp-mtask.rp-sel{border-color:var(--accent);box-shadow:inset 3px 0 0 var(--accent);background:var(--chip-hover)}
.rp-mfoot{display:flex;gap:4px;justify-content:center;padding:4px 0 10px}
.rp-mfoot:has(.rp-madd){display:block}
.rp-madd + .rp-tkrow{margin-top:8px}
.rp-mbtn{display:inline-flex;align-items:center;gap:6px;border:none;background:none;color:var(--ink-3);font-size:13.5px;font-weight:500;padding:6px 10px;border-radius:999px;cursor:pointer}
.rp-mbtn:hover{color:var(--ink);background:var(--sheet)}
.rp-mbtn .rp-ico{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linejoin:round;stroke-linecap:round}
.rp-madd{width:100%;font:inherit;font-size:14px;color:var(--ink);background:var(--sheet);border:1px solid var(--accent);border-radius:10px;padding:10px 12px;outline:none}
.rp-mdetail{width:380px;overflow-y:auto}
.rp-detail{display:block;cursor:default;background:var(--sheet);border:1px solid var(--rule);border-radius:12px;padding:16px 18px}
.rp-detail:hover{background:var(--sheet)}
.rp-dtitle{display:flex;gap:10px;align-items:flex-start;font-family:var(--body);font-weight:600;font-size:17px;line-height:1.35;margin-bottom:12px}
.rp-dtitle .rp-check{margin-top:3px}
.rp-dtitle .rp-dtext{flex:1;min-width:0;overflow-wrap:anywhere}
.rp-dl{display:grid;grid-template-columns:auto 1fr;gap:6px 14px;margin:0 0 14px;font-size:13px}
.rp-dl dt{font-size:10.5px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:var(--ink-3);padding-top:2px}
.rp-dl dd{margin:0;color:var(--ink)}
.rp-ndl{margin:4px 0 6px}
.rp-dnotes{min-width:0;overflow-wrap:anywhere}
.rp-dnotes .rp-cline{padding:0 0 3px;font-size:13px}
.rp-dnotes .rp-cdot{margin:7px 3px 0 0}
.rp-dnotes .rp-link{display:block;height:24px}
.rp-dnotes [hidden]{display:none!important}
.rp-clamp{display:-webkit-box;-webkit-box-orient:vertical;overflow:hidden}
.rp-dl dt.rp-dalso{font-size:10.5px;font-weight:400;letter-spacing:0;text-transform:none;padding-top:2px;opacity:.85}
.rp-dplace + .rp-dplace{margin-top:8px}
.rp-dplaces .rp-dwhere{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rp-dplaces{min-width:0}
.rp-dplaces .rp-cwhen,.rp-ctx .rp-cwhen{color:var(--ink-2);font-weight:600}
.rp-dplaces .rp-sep{opacity:.6;margin:0 1px}
.rp-bref{color:color-mix(in srgb,currentColor 74%,transparent);text-decoration:underline dotted;text-decoration-thickness:1px;text-underline-offset:3px;text-decoration-color:var(--ink-3)}
.rp-dwhere{display:block;max-width:100%;border:none!important;background:none!important;box-shadow:none!important;padding:0;margin:0 0 3px;font:inherit;font-size:12px;color:var(--ink-3);cursor:pointer;text-align:left}
.rp-dwhere:hover{color:var(--accent)}
.rp-dsaid{cursor:pointer!important}
.rp-dnote{cursor:text;border-radius:4px}
.rp-dnote:hover:not(:has(.rp-noteedit)){background:var(--accent-soft)}
.rp-dnote .rp-cline>span:last-child{flex:1;min-width:0}
#${PANEL_ID} .rp-noteedit{flex:1;min-width:0;display:block;box-sizing:border-box;font:inherit;line-height:1.4;color:var(--ink);background:none;border:none;border-radius:0;box-shadow:0 1px 0 var(--accent);padding:0;margin:0;outline:none;resize:none;overflow:hidden}
.rp-dnotes .rp-notebox{min-height:24px;padding:0}
#${PANEL_ID} .rp-noteadd{flex:1;min-width:0;min-height:22px;box-sizing:border-box;font:inherit;line-height:1.4;color:var(--ink);background:none;border:none;border-bottom:1px solid var(--accent);border-radius:0;box-shadow:none;padding:0;outline:none}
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
@media (max-width:700px){.rp-wstep{flex-wrap:wrap;justify-content:flex-end}.rp-wstep .rp-wtext{flex:1 1 calc(100% - 42px)}.rp-wstep{max-width:100%;box-sizing:border-box}.rp-welcome{box-sizing:border-box;max-width:100%}}
.rp-wnotes{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.rp-wnotes>div{background:var(--sheet);border:1px solid var(--rule);border-radius:10px;padding:12px 14px;font-size:13px;color:var(--ink-2);line-height:1.5}
.rp-wnotes b{color:var(--ink)}
.rp-pagename{font-family:ui-monospace,Menlo,monospace;font-size:12px;background:var(--paper);border:1px solid var(--rule);border-radius:4px;padding:0 5px;white-space:nowrap}
.rp-wfoot{display:flex;align-items:center;gap:12px;font-size:13px;color:var(--ink-3)}
.rp-wfoot .rp-wskip{flex-shrink:0}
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
.rp-addrow{display:flex;gap:8px}
.rp-addrow .rp-addblock{flex:1}
.rp-addrow:has(.rp-addday){display:flow-root}
.rp-addrow .rp-addday{margin:2px 0 12px;padding:10px 14px;border:1px solid var(--rule)!important;border-radius:10px;background:var(--sheet)!important;font-size:13.5px}
.rp-addrow .rp-addday + .rp-tkrow{margin:-6px 14px 12px}
.rp-addday:focus{border-color:var(--accent)!important;box-shadow:0 0 0 1px var(--accent)!important}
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
/* A block in Days: its time and estimate on one line, then its name and tracked time. With no estimate, tracked time
 * goes beside the time. In a narrow column (rp-dnarrow, set by fitDays) the estimate goes beside the name instead. */
.rp-days .rp-section .rp-zone-title{display:flex;flex-wrap:wrap;gap:0 6px;align-items:baseline}
.rp-days .rp-section .rp-zone-title>span:first-child{display:contents}
.rp-days .rp-zone-title .rp-sname{flex:1 1 0;min-width:0;order:1}
.rp-days .rp-zone-title .rp-stime{order:1}
.rp-days .rp-zone-title .rp-estsum{order:2;margin-left:auto}
.rp-days .rp-zone-title .rp-count{order:2;margin-left:auto}
.rp-days .rp-zone-title .rp-stime + .rp-sname{order:3;flex-basis:100%}
.rp-days .rp-zone-title:has(.rp-estsum + .rp-count) .rp-stime + .rp-sname{flex-basis:calc(100% - 60px)}
.rp-days .rp-zone-title .rp-estsum + .rp-count{order:4}
.rp-days .rp-dnarrow .rp-zone-title .rp-stime{flex:1 0 100%}
.rp-days .rp-dnarrow .rp-zone-title .rp-stime + .rp-sname{order:1;flex:1 1 auto!important}
.rp-days .rp-section .rp-zone-title .rp-stime,.rp-days .rp-section .rp-zone-title .rp-estsum{font-size:10.5px;letter-spacing:0;white-space:nowrap}
.rp-days .rp-section .rp-zone-title .rp-estsum{letter-spacing:-.01em}
.rp-days .rp-section .rp-zone-title .rp-stime{display:block;font-size:10.5px;color:var(--ink-3)}
.rp-ghostsec .rp-zone-title{color:var(--ink-3)!important;font-style:italic}
.rp-ghostsec .rp-empty{opacity:.6}

/* months */
.rp-months{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));grid-auto-rows:max-content;gap:14px;align-content:start;padding:14px 22px 30px}
.rp-mcard{background:var(--sheet);border:1px solid var(--rule);border-radius:12px;padding:14px 14px 10px;min-height:190px;display:flex;flex-direction:column}
.rp-mcard.rp-alt{background:var(--month-alt)}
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
/* Faded cards fade less in dark mode, where light-on-dark loses contrast faster */
@media (prefers-color-scheme: dark){.rp-dim,.rp-proj.rp-dim>.rp-phead{opacity:.58}}
.rp-mhidden{font-size:11.5px;color:var(--ink-3);padding:2px 6px 4px}


/* v0.7: context */
#${PANEL_ID}.rp-beside{background:rgba(16,19,24,.18)}
#${PANEL_ID} .rp-panel{width:min(1440px,calc(100% - 40px))}
.rp-ctxbtn{display:inline-flex;align-items:center;gap:3px;margin-left:6px;border:1px solid var(--rule);background:var(--sheet);border-radius:999px;padding:0 6px;height:18px;vertical-align:1px;cursor:pointer;color:var(--ink-3);font-size:10.5px;font-weight:600}
.rp-ctxbtn:hover{color:var(--accent);border-color:var(--accent)}
.rp-noteico{width:12px;height:12px;fill:none;stroke:currentColor;stroke-width:2;stroke-linejoin:round;stroke-linecap:round}
.rp-subs{font-variant-numeric:tabular-nums}
.rp-ctx{width:min(640px,80vw)}
.rp-cscroll{max-height:64vh;overflow:auto}
.rp-cscroll .rp-cbody{max-height:none;overflow:visible;overflow-wrap:anywhere}
.rp-calso{font-size:10.5px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:var(--ink-3);border-top:1px solid var(--rule);padding-top:14px;margin:16px 0 10px}
.rp-ctx .rp-ccrumbs.rp-dwhere{margin:0 0 6px;font-size:12px;white-space:normal}
.rp-cline.rp-cref{background:var(--accent-soft);font-weight:600}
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
.rp-offer{display:flex;align-items:center;gap:12px;padding:6px 6px 6px 16px;white-space:nowrap}
.rp-offer button{border:1px solid color-mix(in srgb,var(--paper) 40%,transparent);background:none;color:inherit;font:inherit;font-weight:600;padding:3px 11px;border-radius:999px;cursor:pointer}
.rp-offer button:hover{background:color-mix(in srgb,var(--paper) 16%,transparent)}

/* v0.11 experimental: Process mode */
.rp-process .rp-tools{margin-bottom:14px}
.rp-pbar{flex:0 0 160px;height:6px;border-radius:999px;background:var(--rule);overflow:hidden}
.rp-pbar i{display:block;height:100%;background:var(--accent)}
.rp-pgroup{background:var(--sheet);border:1px solid var(--rule);border-radius:10px;padding:10px 14px;margin-bottom:10px}
.rp-pghead{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.rp-pgname{font-family:var(--display);font-weight:700;font-size:19px}
.rp-pgtasks{margin-top:6px;padding-left:2px}
.rp-pgtask{font-size:13px;color:var(--ink-2);padding:1px 0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.rp-process .rp-tools.rp-pgby{margin-top:-6px}
.rp-pgby .rp-hint{margin-left:0}
.rp-pgby{flex-wrap:nowrap;height:32px}
.rp-pgwhyshort{display:none}
.rp-pgby .rp-pgwhy{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rp-process .rp-tools.rp-ptop{gap:14px}
.rp-pglink{cursor:pointer}
.rp-pglink:hover{color:var(--accent);text-decoration:underline;text-underline-offset:3px}
.rp-pgfrom{color:var(--ink-3)}
.rp-pfbar{display:flex;align-items:center;gap:10px;margin:-4px 0 14px;padding:8px 12px;border:1px solid var(--rule);border-radius:10px;background:var(--sheet)}
.rp-pfrow{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
.rp-pfrow + .rp-pfrow{margin-top:6px}
.rp-pfone{flex-wrap:nowrap;overflow:hidden}
.rp-pfone > *{flex:none}
.rp-pfone.rp-pfall{flex-wrap:wrap;max-height:150px;overflow:auto}
.rp-pfmore{white-space:nowrap}
.rp-pfbar > .rp-pfone{flex:1;min-width:0}
.rp-pfhide{flex:none;color:var(--ink-3);font-size:12.5px}
.rp-pfhide:hover{color:var(--accent)}
.rp-pfshow{display:inline-flex;align-items:center;gap:5px}
.rp-pfshow .rp-ico{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round}
.rp-pfshow b{font-size:11px;font-weight:600}
.rp-pflabel{font-size:12px;font-weight:600;color:var(--ink-2);margin-right:2px}
.rp-pffind.rp-filter{flex:0 1 180px;min-width:120px;padding:3px 10px;font-size:12.5px}
.rp-pfchip span{overflow:hidden;text-overflow:ellipsis}
.rp-pfchip{display:inline-flex;align-items:center;gap:6px;font:inherit;font-size:12.5px;line-height:20px;padding:1px 9px;border:1px solid var(--rule);border-radius:999px;background:var(--paper);color:var(--ink);cursor:pointer;white-space:nowrap;max-width:260px;overflow:hidden;text-overflow:ellipsis}
.rp-pfchip:hover{border-color:var(--accent);color:var(--accent)}
.rp-pfchip b{font-weight:600;font-size:11px;color:var(--ink-3)}
.rp-pfchip i{font-style:normal;opacity:.7}
.rp-pfchip.rp-pfinc{background:var(--accent);border-color:var(--accent);color:var(--paper)}
.rp-pfchip.rp-pfexc{background:var(--warn-soft);border-color:var(--warn);color:var(--warn)}
.rp-pfchip.rp-pfexc span{text-decoration:line-through}
.rp-pfshown{font-size:12px;font-weight:600;color:var(--accent)}
.rp-pgcb{width:13px;height:13px;padding:0;margin:0 8px 0 2px;border:1.4px solid var(--ink-3);border-radius:3px;background:transparent;vertical-align:-2px;cursor:pointer}
.rp-pgcb:hover{border-color:var(--accent);background:var(--rule)}
.rp-pgticked{color:var(--ink-3);text-decoration:line-through}
.rp-pgticked .rp-pgcb{background:var(--ink-2);border-color:var(--ink-2);position:relative}
.rp-pgticked .rp-pgcb::after{content:"";position:absolute;left:3.5px;top:.5px;width:3.5px;height:7px;border:solid var(--paper);border-width:0 1.6px 1.6px 0;transform:rotate(45deg)}
.rp-pghead .rp-ico{width:17px;height:17px;flex:none;fill:none;stroke:var(--ink-3);stroke-width:1.6;stroke-linejoin:round;stroke-linecap:round}
.rp-pgsub{font-size:13px;color:var(--ink-3)}
.rp-pgsort{font-size:inherit;padding:0;line-height:inherit;vertical-align:baseline;color:var(--ink-2);text-decoration:none;border-bottom:1px dotted currentColor;white-space:nowrap}
.rp-tlmonth{display:flex;align-items:center;gap:8px;margin:22px 2px 8px;font-size:12px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--ink-3)}
.rp-tlmonth:first-child{margin-top:4px}
.rp-tlmonth span{font-weight:400;letter-spacing:0;text-transform:none}
.rp-tlmonth::after{content:"";flex:1;height:1px;background:var(--rule)}
.rp-tlweek{display:flex;align-items:center;gap:10px;margin:12px 4px 6px 14px;font-size:12.5px;color:var(--ink-3)}
.rp-tlweek::after{content:"";flex:1;border-top:1px dashed var(--rule)}
.rp-pgroup.rp-tlin{margin-left:14px}
.rp-pfchip .rp-ico{width:13px;height:13px;flex:none;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linejoin:round;stroke-linecap:round}
.rp-pfchip.rp-pfdaily{font-weight:600}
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
/* Template preview: a watercolor wash with a dashed edge, over the week */
.rp-tplprev{display:none}
.rp-tplprev.rp-on{display:contents}
/* Previewing: this week's blocks fade back; Apply hides the ones it would replace (blocks holding tasks stay); Add keeps them. */
.rp-sched.rp-previewing .rp-scol > .rp-tb{opacity:.4}
.rp-sched.rp-pv-replace .rp-scol > .rp-tb:not(.rp-tbfull){opacity:0}
.rp-sched.rp-pv-merge .rp-scol > .rp-tb{opacity:1}
.rp-tbprev:not([class*="rp-c-"]){--tbg:#E9EDFA;--tbd:#2D4CC2;--tink:#1F3690}
.rp-tbprev{position:absolute;left:5px;right:5px;z-index:3;pointer-events:none;box-sizing:border-box;padding:3px 8px;font-size:12px;line-height:1.25;color:var(--tink);overflow:hidden;
  border:1.5px dashed color-mix(in srgb,var(--tbd) 70%,transparent);border-radius:12px 8px 13px 9px / 9px 13px 8px 12px;
  background:radial-gradient(70% 55% at 24% 22%,color-mix(in srgb,var(--tbd) 7%,transparent) 0%,transparent 70%),radial-gradient(60% 50% at 80% 78%,color-mix(in srgb,var(--tbd) 9%,transparent) 0%,transparent 72%),color-mix(in srgb,var(--tbg) 30%,transparent)}
.rp-tbprev .rp-tbtime{color:var(--tink);opacity:.6}
.rp-tbprev .rp-tbname{font-weight:600;opacity:.8}
.rp-tbprev.rp-short{display:flex;gap:6px;align-items:baseline}
.rp-uchip.rp-tbprev{position:static;display:inline-block;padding:0 8px;margin:1px 2px}
.rp-tb.rp-tbcopy{opacity:.85;box-shadow:var(--shadow);z-index:6}
/* Schedule's toolbar: one line; the tip at its end gives way first */
.rp-schbar{flex-wrap:nowrap}
.rp-schbar > *{flex-shrink:0}
.rp-sched > .rp-schnote{display:flex;justify-content:space-between;gap:2px 22px;flex-wrap:wrap}
.rp-sched > .rp-schnote > span:last-child{margin-left:auto}
/* A tip that waits two seconds, so it doesn't get in the way of pointing around the menu */
.rp-tplitem[data-tip]{position:relative}
.rp-tplitem[data-tip]::after{content:attr(data-tip);position:absolute;left:10px;top:calc(100% + 2px);z-index:2;padding:4px 8px;border-radius:6px;background:var(--ink);color:var(--paper);font-size:11.5px;white-space:nowrap;opacity:0;visibility:hidden;pointer-events:none;transition:opacity .15s,visibility 0s linear .15s}
.rp-tplitem[data-tip]:hover::after{opacity:1;visibility:visible;transition:opacity .15s ease 2s,visibility 0s linear 2s}
.rp-tplmenu{position:relative;display:inline-flex}
.rp-tplbtn{display:inline-flex;gap:6px}
.rp-tpllist{display:none;position:absolute;top:calc(100% + 4px);left:0;z-index:50;min-width:220px;flex-direction:column;padding:4px;background:var(--sheet);border:1px solid var(--rule);border-radius:8px;box-shadow:0 6px 20px rgba(28,34,48,.16)}
.rp-tplmenu.rp-open .rp-tpllist{display:flex}
.rp-tplrow{position:relative;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:6px 10px;border-radius:6px;font-size:13px;cursor:default;white-space:nowrap}
.rp-tplrow:hover{background:var(--accent-soft)}
.rp-tplname small{color:var(--ink-3);margin-left:6px}
.rp-tplarr{color:var(--ink-3)}
.rp-tplsub{display:none;position:absolute;left:100%;top:-5px;margin-left:2px;flex-direction:column;min-width:210px;padding:4px;background:var(--sheet);border:1px solid var(--rule);border-radius:8px;box-shadow:0 6px 20px rgba(28,34,48,.16)}
.rp-tplrow:hover .rp-tplsub{display:flex}
.rp-tplrow:hover::after{content:"";position:absolute;left:100%;top:0;width:8px;height:100%}
.rp-tplnone{padding:6px 10px;font-size:12.5px;color:var(--ink-3);white-space:normal;width:220px}
.rp-tplitem{border:none;background:none;font:inherit;font-size:13px;color:var(--ink);text-align:left;white-space:nowrap;padding:5px 10px;border-radius:6px;cursor:pointer;display:flex;gap:10px;justify-content:space-between;align-items:baseline}
.rp-tplitem:hover{background:var(--accent-soft)}
.rp-tplitem.rp-danger{color:var(--red,#B3261E)}
.rp-tplitem small{color:var(--ink-3);font-weight:400}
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
.rp-mitem.rp-sel .rp-nmenu{opacity:1}
/* Only where there's a real hover: on a touch screen, a ⋯ that appears on hover made the first tap only show it. */
@media (hover: hover){ .rp-mitem:hover .rp-nmenu{opacity:1} }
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
.rp-bcol .rp-actions{position:absolute;right:4px;top:1px;height:22px;flex-basis:auto;flex-wrap:nowrap;justify-content:flex-end;max-width:calc(100% - 32px);box-sizing:border-box;padding:0 2px;background:var(--chip-hover);box-shadow:none}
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
.rp-pill.rp-on .rp-tabcount{background:var(--warn);color:var(--sheet)}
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
.rp-dclose{display:none}
/* On a phone there's little to tap outside it, so it gets a Close button. */
@media (max-width:760px){
  #${PANEL_ID} .rp-popbg{z-index:60} /* over the header and tabs, which reach into its space */
  .rp-pop .rp-dclose{display:inline-flex;margin-left:auto}
}
/* Timer buttons on Roam's own pages: they take their colors from the text around them, whatever its theme. */
.rp-rtimer{display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;min-width:30px;height:18px;margin-left:8px;padding:0 7px;border:1px solid color-mix(in srgb,currentColor 24%,transparent);border-radius:999px;color:color-mix(in srgb,currentColor 75%,transparent);font:500 9px/1 system-ui,sans-serif;white-space:nowrap;vertical-align:2px;cursor:pointer;user-select:none;-webkit-user-select:none}
.rp-rtimer:hover{border-color:currentColor}
.rp-rtimer.rp-ron{background:#9A6700;border-color:#9A6700;color:#fff;font-weight:600;font-size:11px}
/* Shown while you point at a task: over the page, so no text moves. */
.rp-rtimer.rp-rhover{position:absolute;margin-top:3px;z-index:2}
.rp-rtimer.rp-rover{-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}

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
.rp-tip.rp-ptip{position:fixed;margin-left:0;opacity:1;visibility:visible;transform:none}
.rp-tip.rp-ptip::before{left:var(--ax)}
.rp-viewtabs .rp-pill:first-child .rp-tip::before{left:28px}
.rp-viewtabs .rp-pill:hover .rp-tip{opacity:1;visibility:visible;transform:none;transition:opacity .2s ease 1.5s,transform .2s ease 1.5s,visibility 0s linear 1.5s}
.rp-viewtabs.rp-tipwarm .rp-pill:hover .rp-tip{transition:opacity .12s ease,transform .12s ease,visibility 0s}
.rp-secadd{display:block;width:100%;box-sizing:border-box;margin:4px 0 0;padding:4px 8px;border:none!important;box-shadow:none!important;border-radius:0;background:transparent!important;font:inherit;font-size:13px;color:var(--ink);outline:none}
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
.rp-dsum{position:sticky;bottom:-14px;z-index:2;margin:auto -6px -8px;display:flex;flex-wrap:wrap;justify-content:space-between;gap:0 8px;padding:7px 12px 8px;border-top:1px solid var(--rule);border-radius:0 0 9px 9px;background:var(--sheet);font-size:11px;color:var(--ink-3);font-variant-numeric:tabular-nums}
.rp-days:not(.rp-n3) .rp-dsum{flex-direction:column;flex-wrap:nowrap}
.rp-dsum b{font-weight:600;color:var(--ink)}
.rp-dsum.rp-estover b{color:inherit}
.rp-plancount{letter-spacing:0;text-transform:none}
.rp-crumbhead .rp-estsum{margin-left:8px}
.rp-mgrouphead{display:flex;align-items:center;gap:8px;margin:12px 4px 6px;font-size:11.5px;font-weight:500;color:var(--ink-3)}
.rp-mgrouphead::after{content:"";flex:1;border-top:1px solid var(--rule)}
.rp-mgrouphead:first-child{margin-top:0}
.rp-ptotals>.rp-plabel{flex:0 1 auto}
.rp-ptotals>.rp-count{margin-left:auto}
.rp-plantop{flex:none}
.rp-planfoot{flex:none;display:flex;justify-content:space-between;gap:8px;padding:10px 6px 12px;border-top:1px solid var(--rule);font-size:12.5px;color:var(--ink-3);font-variant-numeric:tabular-nums}
.rp-planfoot b{font-weight:600;color:var(--ink)}
.rp-daymain{flex:1;min-width:0;min-height:0;max-width:860px;display:flex;flex-direction:column}
.rp-dayfoot{justify-content:flex-end;margin:0 22px}
.rp-dayfoot.rp-estover b{color:inherit}
.rp-west{margin-top:auto;letter-spacing:.04em;text-transform:none}
.rp-estpick{flex-wrap:wrap}
.rp-estpick button.rp-on{border-color:var(--accent);color:var(--accent);background:var(--accent-soft)}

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
.rp-strow{width:100%;display:grid;grid-template-columns:min(45%,max(120px,var(--stname) + 70px)) minmax(0,1fr) 112px;align-items:center;gap:12px;padding:8px 10px;border:none;background:none;border-radius:8px;cursor:pointer;text-align:left;font:inherit;color:var(--ink)}
.rp-strow:hover{background:var(--paper)}
.rp-stcname{display:flex;align-items:center;gap:8px;font-weight:600;min-width:0}
.rp-stcname span:last-child{min-width:0;overflow-wrap:anywhere}
.rp-stcname .rp-ico{width:18px;height:18px;flex:none;fill:none;stroke:var(--ink-3);stroke-width:1.7;stroke-linejoin:round;stroke-linecap:round}
.rp-stcaret{flex:none;width:10px;font-size:10px;color:var(--ink-3)}
.rp-stbarw{display:block;height:20px;background:var(--sheet-alt);border-radius:5px;overflow:hidden}
.rp-stbar2{display:flex;height:100%;gap:2px}
.rp-stbar2 i{display:block;height:100%;min-width:2px}
.rp-stnum{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums;line-height:1.25}
.rp-stnum small{font-size:11.5px;color:var(--ink-3)}
.rp-stsub{margin:0 10px 8px 30px;padding:2px 0 2px 14px;border-left:2px solid var(--rule)}
.rp-stprow{display:grid;grid-template-columns:min(45%,max(110px,var(--stpname) + 20px)) minmax(0,1fr) 72px;gap:12px;align-items:center;padding:4px 0;font-size:13px}
.rp-stprow b{text-align:right;font-variant-numeric:tabular-nums}
.rp-stprow .rp-stnote{grid-column:1/-1;padding-left:16px;margin-top:-2px}
.rp-stpname{display:flex;align-items:center;gap:8px;min-width:0;overflow-wrap:anywhere}
.rp-stpname i{width:8px;height:8px;border-radius:50%;flex:none}
.rp-sttrack{display:block;height:8px;border-radius:4px;background:var(--sheet-alt);overflow:hidden}
.rp-sttrack i{display:block;height:100%;border-radius:4px;background:var(--mline)}
.rp-donut{position:relative;display:inline-flex;align-items:center;justify-content:center;width:64px;height:64px;border-radius:50%;flex:none}
.rp-donut::before{content:"";position:absolute;inset:11px;border-radius:50%;background:var(--sheet)}
.rp-donut>b,.rp-donut>div{position:relative;z-index:1;text-align:center}
.rp-donutbig small{display:block;font-size:11.5px;color:var(--ink-3)}
.rp-stcolw{padding:4px 16px 0}
.rp-stcols{display:flex;align-items:flex-end;gap:8px}
.rp-stcol{flex:1 1 0;min-width:0;display:flex;flex-direction:column;align-items:center;gap:5px;font-size:12px;color:var(--ink-3)}
.rp-stcol.rp-now{color:var(--ink);font-weight:700}
.rp-stcol>b{font-size:12px;color:var(--ink);font-variant-numeric:tabular-nums}
.rp-stcol>b small{font-size:12px;font-weight:500;color:var(--ink-3)}
.rp-stcolb{display:flex;flex-direction:column;gap:2px;width:100%;max-width:64px;border-radius:5px 5px 0 0;overflow:hidden}
.rp-stcolb i{display:block;min-height:2px}
.rp-stghost{border:1.5px dashed var(--rule);border-bottom:none;box-sizing:border-box}
.rp-stwhere{display:flex;flex-wrap:wrap;align-items:flex-start;gap:4px 12px;padding-left:16px}
.rp-donut{margin-top:6px}
.rp-stwhere .rp-stcats{flex:1 1 380px;min-width:0}
.rp-donutbig{width:150px;height:150px}
.rp-donutbig::before{inset:27px}
.rp-donutbig b{display:block;font-family:var(--display);font-weight:800;font-size:25px;line-height:1}
.rp-xnum{position:relative;cursor:help;white-space:nowrap}
.rp-xtip{display:none;position:absolute;right:-6px;bottom:calc(100% + 8px);width:min(330px,78vw);box-sizing:border-box;padding:12px 14px;border-radius:10px;background:var(--sheet);color:var(--ink);border:1px solid var(--rule);box-shadow:0 8px 26px rgba(28,34,48,.2);font:400 12.5px/1.45 var(--body);text-align:left;white-space:normal;z-index:20}
.rp-xnum:hover .rp-xtip,.rp-xnum:focus-visible .rp-xtip{display:block}
@media (hover:none){.rp-xnum:focus .rp-xtip{display:block}}
/* Covers the gap to the number, so the popup stays while the mouse crosses it. */
.rp-xtip::before{content:"";position:absolute;left:0;right:0;top:100%;height:12px}
.rp-xbig .rp-xtip::before{top:-12px}
.rp-xh{display:block;font-size:13.5px;margin-bottom:8px}
.rp-xt{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:4px 12px;color:var(--ink-2)}
.rp-xt b{text-align:right;color:var(--ink)}
.rp-xn{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rp-xm{color:var(--ink-3)}
.rp-xsum{grid-column:1/-1;border-top:1px solid var(--rule);margin:3px 0 1px}
.rp-xn.rp-xm{grid-column:1/-1}
/* In the tiles on top, which clip what's inside: fixed, so it isn't cut off. */
.rp-xbig .rp-xtip{position:fixed;right:auto;bottom:auto;margin-top:6px}
.rp-xbig .rp-outl{margin:0 0 0 8px}
.rp-xf{display:block;margin-top:9px;color:var(--ink-3)}
.rp-estall{font-weight:600;border-bottom:none}
.rp-estall .rp-sttag{color:var(--ink)}
.rp-esthead>span:nth-child(4),.rp-esthead>span:nth-child(5){text-align:right;white-space:nowrap}
.rp-heat{display:grid;gap:3px;padding:4px 16px 0;align-items:center}
.rp-heat i{display:block;height:20px;border-radius:4px;background:var(--sheet-alt)}
.rp-heatd,.rp-heath{font-size:11.5px;color:var(--ink-3)}
.rp-heath{text-align:center;white-space:nowrap}
.rp-stcolor{cursor:pointer;display:inline-flex;border-radius:50%}
.rp-stkey{width:14px;height:14px;border-radius:4px;flex:none;display:inline-block}
.rp-stkey.rp-stcolor{border-radius:4px}
.rp-stcolor{position:relative}
.rp-stcolor::after{content:"";position:absolute;inset:-6px}
.rp-stcolor:hover{outline:2px solid var(--ink-3);outline-offset:2px}
.rp-outl{position:relative;display:inline-flex;align-items:center;justify-content:center;width:15px;height:15px;margin:0 6px;border-radius:50%;border:1px solid var(--ink-3);color:var(--ink-3);font:italic 700 10px/1 Georgia,serif;vertical-align:middle;cursor:help}
.rp-heat i.rp-heatf{background:none;box-shadow:inset 0 0 0 1px var(--sheet-alt)}
.rp-runbar b small,#${FLOAT_ID} b small{font-weight:500;opacity:.8}
.rp-pace{font-size:13px;margin:-2px 0 10px;color:var(--ink-2)}
.rp-stunt{padding:10px 16px 0}
.rp-sttagrow b small{font-weight:500;color:var(--ink-3)}
.rp-estrow{display:grid;grid-template-columns:minmax(70px,min(30%,150px)) 44px minmax(0,1fr) 74px;gap:10px;align-items:center;padding:7px 16px;border-bottom:1px solid var(--sheet-alt);font-size:13px}
.rp-estrow>b{text-align:right;white-space:nowrap}
.rp-esthead{font-size:11.5px;color:var(--ink-3);border-bottom:1px solid var(--rule)}
.rp-esthead span:last-child{text-align:right}
.rp-stn{text-align:right;color:var(--ink-3)}
.rp-sttag{font-weight:600;color:var(--accent);min-width:0}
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
.rp-sttags{display:flex;flex-direction:column;gap:6px;padding:0 16px}
.rp-sttagrow{display:grid;grid-template-columns:minmax(70px,min(34%,150px)) minmax(0,1fr) 92px 30px;gap:8px;align-items:center;font-size:13px}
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
  #${PANEL_ID} .rp-estrow{grid-template-columns:minmax(0,1fr) 40px 74px}
  #${PANEL_ID} .rp-estrow .rp-div,#${PANEL_ID} .rp-esthead .rp-divlab{display:none}
  #${PANEL_ID} .rp-xbig .rp-xtip{left:11vw}
  #${PANEL_ID} .rp-heat{padding:4px 12px 0;gap:2px}
  .rp-heatodd{visibility:hidden}
}

.rp-ts,.rp-mback,.rp-sdaypick{display:none}
/* Touch screens: no hover tooltips. */
@media (hover: none){
  .rp-tip{display:none!important}
  /* No hover on touch screens (phones, tablets, unfolded foldables): keep ⋮ visible, it opens everything else. */
  #${PANEL_ID} .rp-card .rp-actions{display:flex;background:none;box-shadow:none}
  #${PANEL_ID} .rp-card .rp-actions .rp-act:not(.rp-kebab){display:none}
  #${PANEL_ID} .rp-kebab{font-size:18px;padding:2px 8px!important}
  /* Categories, projects and milestones: ⋯ always shows (like ⋮ on cards); press and hold opens it on a phone. */
  #${PANEL_ID} .rp-mitem .rp-nmenu{opacity:1}
  #${PANEL_ID} .rp-mitem{-webkit-touch-callout:none}
}
/* Phones: holding a row opens its menu, so it isn't picked up to drag (nothing to drop it on in one column). */
@media (hover: none) and (max-width: 760px){ #${PANEL_ID} .rp-mitem{-webkit-user-drag:none} }
/* Phones: a layout of its own. Tabs move to a bottom bar, one column at a time, ⋮ for actions. */
@media (max-width: 760px){
  #${PANEL_ID}{align-items:stretch;justify-content:stretch}
  #${PANEL_ID} .rp-panel{width:100vw!important;height:100%!important;max-width:none!important;border-radius:0!important}
  #${PANEL_ID} .rp-header{padding:8px 12px 6px;gap:6px;position:relative;z-index:60}
  #${PANEL_ID} .rp-hrow{height:auto;flex-wrap:wrap;gap:6px}
  #${PANEL_ID} .rp-brand{display:none}
  #${PANEL_ID} .rp-big{font-size:26px;line-height:1.15}
  #${PANEL_ID} .rp-runbar{max-width:100%;flex:1 1 100%;font-size:12.5px}
  #${PANEL_ID} .rp-plantop{flex:1 1 100%;min-width:0;overflow-x:auto}
  #${PANEL_ID} .rp-controls{gap:6px;min-height:0}
  #${PANEL_ID} .rp-controls .rp-pill{height:32px;padding:0 10px;font-size:13px}
  #${PANEL_ID} .rp-controls .rp-icon{width:32px;padding:0}
  #${PANEL_ID} .rp-refresh{display:none}
  #${PANEL_ID} .rp-controls [data-act-global="close"]{margin-left:auto}
  #${PANEL_ID} .rp-tl{display:none}
  #${PANEL_ID} .rp-ts{display:inline}
  /* bottom tab bar */
  .rp-toast{bottom:84px;width:max-content;max-width:calc(100vw - 32px);box-sizing:border-box;border-radius:18px;z-index:55}
  #${PANEL_ID} .rp-viewtabs{position:fixed;left:0;right:0;bottom:0;z-index:50;display:flex;justify-content:space-around;border-radius:0;border:none;border-top:1px solid var(--rule);
    background:var(--sheet);padding:6px 4px calc(6px + env(safe-area-inset-bottom));margin:0;box-shadow:0 -6px 20px rgba(28,34,48,.06)}
  #${PANEL_ID} .rp-viewtabs .rp-pill{flex:1;height:36px;padding:0 2px;font-size:12.5px;border-radius:10px}
  #${PANEL_ID} .rp-body{padding-bottom:calc(56px + env(safe-area-inset-bottom));min-width:0;overflow-x:hidden}
  /* one column */
  #${PANEL_ID} .rp-cols{flex-direction:column;width:100%;min-width:0}
  #${PANEL_ID} .rp-left{display:none}
  #${PANEL_ID} .rp-right{width:100%;max-width:none;box-sizing:border-box;min-width:0;padding:10px 12px}
  #${PANEL_ID} .rp-single{padding:10px 12px 0;min-width:0}
  #${PANEL_ID} .rp-days{display:flex;flex-direction:column;gap:10px}
  #${PANEL_ID} .rp-dcols{display:contents}
  #${PANEL_ID} .rp-days .rp-dsum{flex-direction:row;bottom:-10px}
  #${PANEL_ID} .rp-dcol{flex:none;min-width:0;width:100%;box-sizing:border-box}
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
  #${PANEL_ID} .rp-tools .rp-hint.rp-pgwhy{display:block}
  #${PANEL_ID} .rp-pgwhylong{display:none}
  #${PANEL_ID} .rp-pgwhyshort{display:inline}
  #${PANEL_ID} .rp-process .rp-tools.rp-pgby{flex-wrap:nowrap}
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
  #${PANEL_ID} .rp-pghead .rp-ico + .rp-pgname{flex-basis:calc(100% - 26px)}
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

/* A phone on its side: the header is one slim row (two if it has to be), so there's room for the view. */
@media (min-width: 560px) and (max-height: 500px) and (hover: none){
  #${PANEL_ID}{align-items:stretch;justify-content:stretch}
  #${PANEL_ID} .rp-panel{width:100vw!important;height:100%!important;max-width:none!important;border-radius:0!important}
  #${PANEL_ID} .rp-header{flex-direction:row;align-items:center;gap:8px;padding:4px calc(10px + env(safe-area-inset-right)) 4px calc(10px + env(safe-area-inset-left))}
  /* a fixed width, so the tabs stay in one spot; with a timer or people to pick, those take the title's place */
  #${PANEL_ID} .rp-hrow{flex:0 0 122px;height:auto;min-width:0;flex-wrap:nowrap;gap:8px;overflow-x:auto;scrollbar-width:none}
  #${PANEL_ID} .rp-hrow:has(.rp-runbar,.rp-plantop) .rp-titles,#${PANEL_ID} .rp-runbar b small{display:none}
  #${PANEL_ID} .rp-brand,#${PANEL_ID} .rp-runtext,#${PANEL_ID} .rp-controls .rp-tl,#${PANEL_ID} .rp-controls [data-act-global="keys"],#${PANEL_ID} .rp-refresh{display:none}
  #${PANEL_ID} .rp-controls .rp-ts{display:inline}
  #${PANEL_ID} .rp-big{font-size:20px;line-height:1.2}
  #${PANEL_ID} .rp-runbar{flex:none;padding:2px 3px 2px 9px;font-size:12px}
  #${PANEL_ID} .rp-hrow:has(.rp-plantop){flex-wrap:wrap;gap:4px}
  #${PANEL_ID} .rp-plantop{flex:none;max-width:100%;overflow-x:auto;scrollbar-width:none}
  #${PANEL_ID} .rp-controls{flex:1 1 auto;min-width:0;min-height:0;gap:5px}
  #${PANEL_ID} .rp-controls .rp-pill,#${PANEL_ID} .rp-controls .rp-pill:not(.rp-icon){height:28px;padding:0 6px;font-size:12.5px}
  #${PANEL_ID} .rp-controls .rp-icon{width:28px;padding:0}
  #${PANEL_ID} .rp-dayfoot{padding:3px 0;margin:0 12px}
  #${PANEL_ID} .rp-body{padding-left:env(safe-area-inset-left);padding-right:env(safe-area-inset-right)}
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
.rp-mplan{display:none;border-top:1.5px solid var(--wkline);background:var(--paper);background-image:repeating-linear-gradient(135deg,transparent 0 9px,var(--dline) 9px 10px);border-left:1px solid var(--rule)}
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
@media (min-width:761px){.rp-days.rp-n7 .rp-wkend .rp-dmon{display:none}} /* no room beside the number; the title has the month */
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
/* Text keeps a soft outline in the color behind it (the week's first day's), so a day's line or number never cuts through */
.rp-wrow{--halo:var(--sheet)}
.rp-wrow.rp-walt{--halo:var(--month-alt)}
.rp-wrow .rp-tasks .rp-text,.rp-wrow .rp-tasks .rp-meta,.rp-wrow .rp-tasks .rp-phead{text-shadow:0 0 2px var(--halo),0 0 2px var(--halo),0 0 4px var(--halo)}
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
.rp-delopt{margin-bottom:8px;line-height:1.45}
.rp-delnote{font-size:12px;color:var(--ink-3)}
.rp-modal .rp-row.rp-choices{flex-direction:column;align-items:stretch;gap:8px}
.rp-modal .rp-row.rp-choices button{font-size:14px}
.rp-modal:has(.rp-narrow){max-width:min(440px,94vw);box-sizing:border-box}
/* Click a category, project or milestone's name in its menu to rename it */
.rp-ntitle{cursor:text;border-radius:6px;margin-left:-4px;padding:0 4px}
.rp-ntitle:hover{background:var(--chip-hover);box-shadow:inset 0 0 0 1px var(--rule)}
.rp-ntitle-input{font-family:var(--display);font-weight:700;font-size:22px;margin:0 0 10px -4px;padding:0 4px;width:100%;box-sizing:border-box;border:1px solid var(--accent);border-radius:6px;background:var(--sheet);color:var(--ink);outline:none}
.rp-chip.rp-tracked[data-act]{cursor:pointer;font:inherit;border:none;background:none;margin:0;padding:0;color:inherit}
.rp-chip.rp-tracked[data-act]:hover{color:var(--ink)}
.rp-modal:has(.rp-tmrows){width:min(530px,94vw);box-sizing:border-box}
.rp-tmtask{margin:0 0 6px}
.rp-tmrows{max-height:50vh;overflow:auto;font-size:13px;margin:-6px;padding:6px} /* room for the ring around the box you're in, which would be cut off */
.rp-tmday{width:92px;flex:none;box-sizing:border-box;color:var(--ink-2)}
input.rp-tmday{width:132px;color:var(--ink)}
.rp-tmrow b{margin-left:auto;font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap}
.rp-tmnow{color:var(--ink-3)}
.rp-row .rp-tmdel{border:none;background:none;padding:2px 6px;color:var(--ink-3);font-size:16px;line-height:1}
.rp-row .rp-tmdel:hover{color:var(--warn)}
.rp-date.rp-bad{border-color:var(--warn)}
@media (max-width:480px){.rp-tmrow{flex-wrap:wrap}.rp-tmrow .rp-tmday{width:100%}}

/* Time on a project itself */
.rp-dproj .rp-dpico{display:flex;flex:none;width:15px;margin-top:2px}
.rp-dproj .rp-dpico .rp-ico{width:16px;height:16px;fill:none;stroke-width:1.7;stroke-linejoin:round;stroke-linecap:round}
.rp-dpname{font-weight:600;overflow-wrap:anywhere}
.rp-dproj button.rp-chip{border:none;background:none;margin:0;padding:0;font:inherit;cursor:pointer}
.rp-trow{position:relative}
.rp-go{position:absolute;right:6px;top:50%;transform:translateY(-50%);opacity:0;pointer-events:none}
.rp-trow:hover>.rp-go,.rp-go:focus-visible,.rp-go.rp-running{opacity:1;pointer-events:auto}
.rp-pacts .rp-go{position:static;transform:none;opacity:1;pointer-events:auto}
@media (hover:none){.rp-go:not(.rp-running){display:none}}
/* On a phone the × always shows, since a project's line has no ⋮. */
@media (hover:none),(max-width:760px){#${PANEL_ID} .rp-card.rp-dproj .rp-actions .rp-act.rp-iact{display:inline-flex}}
.rp-ntoday{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
.rp-ntoday span{color:var(--ink-3);font-size:12px}
.rp-ntoday .rp-planbtn.rp-on{border-style:solid;background:var(--accent-soft)}
`;

/* Labs add-on: Calendar (switch: labs_calendar). Your Google Calendar events on Schedule, Days and Today, read through the
 * Google extension by RoamJS (Roam Depot), which keeps your sign-in, your linked calendars and its filters.
 * Events are only shown, never written to the graph. Its API:
 *   window.roamjs.extension.google.fetchGoogleCalendar({ startDatePageTitle, endDatePageTitle })
 *   → [{ text, event? }]: one node per event (event = Google's own event: summary, start/end, htmlLink, location),
 *     and text-only nodes for errors ("Error: …") or for no events. */
const CAL_LAB = labHooks("calendar", "Calendar", 'Your Google Calendar events on Schedule, Days and Today, read through the Google extension by RoamJS (install it from Roam Depot and sign in there; its linked calendars and filters apply). Nothing is written to your graph.', 2);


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
    const min = (d) => d.getHours() * 60 + d.getMinutes();
    if (sameDay(s, e)) return [{ ...base, day: ymd(s), start: min(s), end: Math.max(min(e), min(s) + 15) }];
    // Past midnight: its part of each day. A day it fills shows as all day.
    return calDays(addDays(s, 0), addDays(e, 0))
      .map((d) => ({ ...base, day: ymd(d), start: sameDay(d, s) ? min(s) : 0, end: sameDay(d, e) ? min(e) : 24 * 60 }))
      .filter((x) => x.end > x.start)
      .map((x) => (x.end - x.start === 24 * 60 ? { ...base, day: x.day, allDay: true } : x));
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
/* The first time a week (Schedule, Days) or day (Today) is shown, its events are fetched once by themselves. */
function calAuto(from, to) {
  const k = `${ymd(from)}:${ymd(to)}`;
  // Not while another fetch runs (it would return at once and this week would never be tried again).
  if (CAL.tried[k] || CAL.loading || !calApi() || calDays(from, to).every((d) => CAL.fetched[ymd(d)])) return;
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
     <div>Block &amp; Conquer shows your events beside your time blocks, read through the free <b>Google</b> extension by RoamJS, which knows your sign-in and which calendars to show. Nothing is written to your graph, and Block &amp; Conquer does not have access to your Google account.</div>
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
  if (!calOn() || !planUntagged()) return ""; // it's your calendar: not on someone else's plan
  if (!calApi()) return `<span class="rp-vsep"></span>${calSetupBtn()}`;
  const [a, b] = calWeek(ws);
  calAuto(a, b);
  return `<span class="rp-vsep"></span><button class="rp-pill rp-tiny" data-calrefresh="${ymd(a)}:${ymd(b)}" title="Get this week's events from Google Calendar again">↻ Calendar</button>${calStatus(a, b)}`;
});
CAL_LAB.schedDay.push((d, { startMin, endMin, ppm }) => {
  if (!calOn() || !planUntagged()) return null;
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
      return `<a class="rp-calev ${e.free ? "rp-calfree" : ""} ${h < 30 ? "rp-short" : ""}" ${safeUrl(e.link) ? `href="${esc(safeUrl(e.link))}" target="_blank" rel="noopener"` : ""} style="top:${top}px;height:${h}px;right:${3 + e.lane * w}%;width:${w - 1}%" title="${esc(`${tmRange(e.start, e.end)} ${e.title}${e.where ? `\n${e.where}` : ""}\n(Google Calendar)`)}"><b>${esc(e.title)}</b><small>${tmRange(e.start, e.end)}</small></a>`;
    })
    .join("");
  const untimed = evs
    .filter((e) => e.allDay)
    .map((e) => `<a class="rp-calchip" ${safeUrl(e.link) ? `href="${esc(safeUrl(e.link))}" target="_blank" rel="noopener"` : ""} title="${esc(`${e.title} (all day, Google Calendar)`)}">${esc(e.title)}</a>`)
    .join("");
  return { col, untimed };
});
/* Today: the day's events above its time blocks, with a refresh button. */
CAL_LAB.dayEvents.push((d) => {
  if (!calOn() || !planUntagged()) return "";
  if (!calApi()) return `<div class="rp-calsetup">${calSetupBtn()}</div>`;
  calAuto(d, d);
  const evs = CAL.days[ymd(d)] || [];
  const rows = evs
    .map((e) => `<a class="rp-calrow ${e.free ? "rp-calfree" : ""}" ${safeUrl(e.link) ? `href="${esc(safeUrl(e.link))}" target="_blank" rel="noopener"` : ""}><span class="rp-caltime">${e.allDay ? "All day" : tmRange(e.start, e.end)}</span><span class="rp-caltitle">${esc(e.title)}</span>${e.where ? `<span class="rp-calwhere">${esc(e.where)}</span>` : ""}</a>`)
    .join("");
  const fetched = CAL.fetched[ymd(d)];
  return `<section class="rp-calday"><div class="rp-calhead"><span class="rp-colhead rp-inline">Calendar</span>${calStatus(d, d)}<span style="flex:1"></span><button class="rp-pill rp-tiny" data-calrefresh="${ymd(d)}:${ymd(d)}" title="Get today's events from Google Calendar again">↻ Refresh</button></div>
    ${rows || (fetched ? `<div class="rp-calnone">No events.</div>` : "")}</section>`;
});
/* Days: each day's events above its time blocks, one line each. The header's ⟳ gets them again. */
CAL_LAB.daysEvents.push((days) => {
  if (!calOn() || !planUntagged() || !calApi()) return null; // Schedule and Today show how to set it up
  calAuto(days[0], days[days.length - 1]);
  const out = {};
  for (const d of days) {
    const rows = (CAL.days[ymd(d)] || []).map((e) => {
      const when = e.allDay ? "All day" : tmRange(e.start, e.end);
      return `<a class="rp-calline ${e.free ? "rp-calfree" : ""}" ${safeUrl(e.link) ? `href="${esc(safeUrl(e.link))}" target="_blank" rel="noopener"` : ""} title="${esc(`${when} ${e.title}${e.where ? `\n${e.where}` : ""}\n(Google Calendar)`)}">${e.allDay ? "" : `<b>${tm(e.start)}</b> `}${esc(e.title)}</a>`;
    });
    if (rows.length) out[ymd(d)] = `<div class="rp-callines">${rows.join("")}</div>`;
  }
  return out;
});
CAL_LAB.refresh.push(() => {
  if (ui.view !== "days" || !calOn() || !planUntagged() || !calApi()) return;
  const days = daysList();
  calFetch(days[0], days[days.length - 1]);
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
const calMouseDownGuarded = labGuard(CAL_LAB, calMouseDown);
CAL_LAB.load.push(() => document.addEventListener("mousedown", calMouseDownGuarded, true));
CAL_LAB.unload.push(() => document.removeEventListener("mousedown", calMouseDownGuarded, true));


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
.rp-callines{display:flex;flex-direction:column;gap:2px;padding:0 0 8px;min-width:0;contain:inline-size}
.rp-calline{display:block;box-sizing:border-box;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:1px 6px;border-radius:5px;font-size:11px;line-height:16px;color:var(--ink);text-decoration:none;background:color-mix(in srgb,var(--accent) 12%,var(--sheet));border:1px solid color-mix(in srgb,var(--accent) 40%,transparent)}
.rp-calline:hover{border-color:var(--accent);color:var(--ink);text-decoration:none}
.rp-calline b{font-weight:600;color:var(--accent);font-variant-numeric:tabular-nums}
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
 *   a task:                {{[[TODO]]}} Pilot the survey with [[Ben Okafor]]       (people in the team's format)
 *   a project / milestone: Owner:: [[Michael]]   Watching:: [[Ana Ruiz]] [[Dana Levi]]   (lines under it)
 *   plans:                 [[Day plan]] #[[Plans/Michael]]   Week plan #[[Plans/Michael]]   Month plan #[[Plans/Michael]]
 *   roster:                Block & Conquer/People   >  [[Ana Ruiz]]  >  Photo:: ![](…)  Roam user:: Ana Ruiz  Status:: former */
const CO_LAB = labHooks("collab", "Collaboration", "For shared graphs. People on projects, milestones and tasks; each person's own plans; and a switch for whose work you see (Mine · Mine + progress · Everyone).", 3);


/* ---- labs: collaboration (people) ---- */
const coOn = () => labsOn("collab");
const coMe = () => String(ui.coMe ?? setting("collabMe", "") ?? "").trim();
// While the setting is being typed it can lack {name}; the default stands in until it has one.
const coFmt = () => {
  const f = String(setting("collabFormat", "[[{name}]]") || "").trim();
  return f.includes("{name}") ? f : "[[{name}]]";
};
const coPlansFmt = () => "[[Plans/{name}]]"; // the same for every graph
const coLens = () => (coOn() && coMe() ? ui.coLens || "progress" : "all");
CO_LAB.opened.push(() => (ui.coLens = null)); // the planner always opens on Mine + progress
const coSame = (a, b) => String(a || "").toLowerCase() === String(b || "").toLowerCase();
const coIsMe = (name) => coSame(name, coMe());
const peopleTitle = () => `${prefix()}/People`;
// Owner:: and Watching:: lines on projects and milestones are read only while the lab is on.
const CO_ATTRS = { owner: "owner", owners: "owner", watching: "watching", watchers: "watching" };
CO_LAB.load.push(() => Object.assign(NODE_ATTRS, CO_ATTRS));
CO_LAB.unload.push(() => Object.keys(CO_ATTRS).forEach((k) => delete NODE_ATTRS[k]));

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
      const m = [...b.string.matchAll(re)][0] || [...b.string.matchAll(/\[\[((?:[^\[\]]|\[[^\[\]]*\])+)\]\]/g)][0];
      if (!m) return null;
      const a = {};
      for (const c of childrenOf(b.uid))
        if (/^[^:`]+::/.test(c.string.trim())) a[c.string.slice(0, c.string.indexOf("::")).trim().toLowerCase()] = c.string.slice(c.string.indexOf("::") + 2).trim();
      const photo = safeUrl((String(a.photo || "").match(/!\[[^\]]*\]\(([^)]+)\)/) || String(a.photo || "").match(/(https?:\/\/\S+)/) || [])[1]) || null;
      return { name: m[1].trim(), uid: b.uid, photo, roamUser: a["roam user"] || "", former: /former|archived|inactive/i.test(a.status || ""), shares: childrenOf(b.uid).filter((c) => /^shares::/i.test(c.string.trim())).map((c) => ({ uid: c.uid, tasksOnly: /task/i.test(c.string) })) };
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
/* The text without this person. Where the name is part of the sentence ("Call [[Dana Lee]] about the logo", "Review it with
 * [[Dana Lee]]") it stays, as plain words; a tag after the task's words just goes. */
const CO_LEADS_IN = /(?:^|[\s(])(?:with|to|for|from|by|and|or|via|about|ask|call|email|text|message|tell|remind|thank|meet|ping|&)\s*$/i;
function coWithout(s, name) {
  const { re } = coPattern();
  const isTag = (n) => coSame(n.trim(), name);
  const swap = (keep) =>
    s.replace(re, (m, n, ...rest) => {
      if (!isTag(n)) return m;
      const at = rest[0];
      const after = stripDue(s.slice(at + m.length)).replace(/#\[\[(?:[^\[\]]|\[[^\[\]]*\])+\]\]|[#~]\S+/g, "").replace(re, "");
      return keep && (CO_LEADS_IN.test(s.slice(0, at)) || /[\p{L}\p{N}]/u.test(after)) ? n.trim() : "";
    }).replace(/ {2,}/g, " ").trim();
  const out = swap(true);
  return coPeopleIn(out).some((n) => coSame(n, name)) ? swap(false) : out;
}
/* Everyone known: the roster, plus anyone named in the team's format (cached with the snapshot). */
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
  for (const m of String(v || "").matchAll(/\[\[((?:[^\[\]]|\[[^\[\]]*\])+)\]\]/g)) if (!out.some((x) => coSame(x, m[1]))) out.push(m[1].trim());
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
/* Which Roam user a person is: by their name in Roam, or their "Roam user::" line on the People page if they're written
 * differently. */
const coMyUser = myUserUid;
function coUserOf(name) {
  const known = coPerson(name).roamUser || name;
  return (graphPeople().find((p) => coSame(p.name, known)) || {}).uid || null;
}
/* Does this person share only their tasks, not their time blocks? It's a "Shares:: tasks" line under them on the
 * People page. If there's more than one, the one they wrote counts. (To keep people from changing each other's, the
 * graph can be set so people can't edit each other's blocks.) */
function coShareLine(name) {
  const lines = coPerson(name).shares || [];
  if (lines.length < 2) return lines[0] || null;
  const who = coUserOf(name);
  return lines.find((l) => who && coWroteBlock(l.uid) === who) || lines[0];
}
const coWroteBlock = (uid) => (q(`[:find ?cu :in $ ?uid :where [?b :block/uid ?uid] [?b :create/user ?u] [?u :user/uid ?cu]]`, uid)[0] || []).map(humanUid)[0] || null;
const coHides = (name) => cached(`coHides:${String(name).toLowerCase()}`, () => !!coShareLine(name)?.tasksOnly);
async function coSetShare(tasksOnly) {
  await coAddToRoster(coMe());
  invalidate();
  snapshot();
  const p = coPerson(coMe());
  if (!p.uid) return;
  // If there's ever more than one line, yours is found by your Roam name: write it down if it differs from the one here.
  const mine = (graphPeople().find((p) => p.uid === coMyUser()) || {}).name;
  if (mine && !coSame(mine, p.roamUser || p.name)) {
    const line = childrenOf(p.uid).find((c) => /^roam user::/i.test(c.string.trim()));
    if (line) await updateBlock(line.uid, `Roam user:: ${mine}`);
    else await createBlock(p.uid, `Roam user:: ${mine}`);
  }
  // Your own line, even if someone else has written one for you.
  const text = `Shares:: ${tasksOnly ? "tasks" : "time blocks"}`;
  const own = p.shares.find((l) => [coMyUser(), null].includes(coWroteBlock(l.uid)));
  if (own) await updateBlock(own.uid, text);
  else await createBlock(p.uid, text);
}
const CO_SHARE_TIP = "What teammates see of your plan in Block & Conquer. With Only my tasks, they see what's planned for each day, not your time blocks or tracked time. (It's all still in the shared graph, so it can be found in Roam.)";
/* Your own Schedule: what teammates see of it. */
CO_LAB.schedBar.push(() => {
  if (!coOn() || !coMe() || coViewingOther()) return "";
  const only = coHides(coMe());
  const b = (v, on, label) => `<button class="rp-pill rp-tiny ${on ? "rp-on" : ""}" data-coshare="${v}" aria-pressed="${on}">${label}</button>`;
  return `<span class="rp-coshare" title="${esc(CO_SHARE_TIP)}"><span class="rp-hint">Teammates see</span><span class="rp-seg">${b("blocks", !only, "My time blocks")}${b("tasks", only, "Only my tasks")}</span></span>`;
});

/* Tasks nobody is on belong to whoever wrote them (Roam records who made each block). */
let coCreators = null;
function coCreatedBy(uid, name) {
  if (!coCreators || coCreators.at !== snapAt) {
    const rows = q(`[:find ?uid ?cu :where [?todo :node/title "TODO"] [?b :block/refs ?todo] [?b :block/uid ?uid] [?b :create/user ?u] [?u :user/uid ?cu]]`);
    coCreators = { at: snapAt, map: Object.fromEntries(rows) };
  }
  const c = humanUid(coCreators.map[uid]);
  if (coIsMe(name)) {
    const me = coMyUser();
    return !me || !c || c === me;
  }
  // Someone else: by their Roam display name (their "Roam user::" line on the People page, if it differs).
  return !!c && c === coUserOf(name);
}
function coIsTheirs(task, full, name) {
  const o = coTaskOwners(task, full);
  return o.names.length ? o.names.some((n) => coSame(n, name)) : coCreatedBy(task.uid, name);
}
const coIsMine = (task, full) => coIsTheirs(task, full, coMe());
CO_LAB.taskFilter.push((t, full) => {
  if (coLens() !== "all") return coIsMine(t, full);
  // Everyone: outside the planning views (the Master list), the tasks of whoever's picked.
  const who = planningView() ? null : coPickedNames();
  return !who || who.some((n) => coIsTheirs(t, full, n));
});
CO_LAB.snapKey.push(() => (coLens() !== "all" ? "mine" : planningView() ? "all" : (coPickedNames() || ["all"]).join(",")));

/* Plans: each person's carry their tag. Everyone view: look at someone else's day. */
const coTagFor = planTagFor;
/* Everyone: who's picked beside the title, the same in every view. Someone (coViewAs), Team (coTeam), You (coYou), or no
 * one yet: then the Master list has everyone's tasks and the planning views your own plan. */
const coOther = () => (coOn() && coMe() && coLens() === "all" && !ui.coTeam && ui.coViewAs && !coIsMe(ui.coViewAs) ? ui.coViewAs : "");
const coPickedNames = () => (ui.coTeam && coTeam().length ? [coMe(), ...coTeam()] : coOther() ? [coOther()] : ui.coYou ? [coMe()] : null);
function coPick(who) {
  ui.coTeam = who === "team";
  ui.coYou = who !== "team" && who !== "all" && coIsMe(who);
  ui.coViewAs = who === "team" || who === "all" || coIsMe(who) ? null : who;
}
/* Whose plan is in view, and gets what you plan, if it isn't yours: the person picked, in the planning views and the
 * Master list. (Stats and everything outside the planner's window use your own plan.) ui.coPlanFor names someone for the
 * length of one read or action. */
const coViewingOther = () => {
  if (ui.coPlanFor) return coIsMe(ui.coPlanFor) ? "" : ui.coPlanFor;
  return (planningView() || ui.view === "master" || ui.view === "process") && document.getElementById(PANEL_ID) ? coOther() : "";
};
function coAs(name, read) {
  const was = ui.coPlanFor;
  ui.coPlanFor = name;
  try {
    return read();
  } finally {
    ui.coPlanFor = was;
  }
}
CO_LAB.asMe.push((read) => (coOn() && coMe() ? coAs(coMe(), read) : read()));
/* Planning from the Master list with everyone's (or your team's) tasks: one tagged with someone else, and not you, asks
 * whose plan. Resolves once fn is done. */
CO_LAB.planFor.push(async (text, fn) => {
  if (!coOn() || !coMe() || coLens() !== "all" || planningView() || coOther() || ui.coYou) return fn();
  const names = coPeopleIn(text);
  if (!names.length || names.some(coIsMe)) return fn();
  const who = await modal(
    `<div class="rp-modal-title">Whose plan?</div>
     <div>This task is tagged ${esc(names.join(", "))}.</div>
     <div class="rp-nodelist">${[...names, coMe()].map((n) => `<button class="rp-nodepick" data-name="${esc(n)}">${coAv(n, 22)}<span>${esc(coIsMe(n) ? "My plan" : `${n}'s plan`)}</span></button>`).join("")}</div>`,
    (bg, done) => {
      const b = [...bg.querySelectorAll("[data-name]")];
      b.forEach((x) => x.addEventListener("click", () => done(x.dataset.name)));
      b[0].focus();
    }
  );
  if (!who) return;
  if (coIsMe(who)) return fn();
  ui.coPlanFor = who;
  const before = undoStack[undoStack.length - 1];
  try {
    await fn();
  } finally {
    ui.coPlanFor = null;
    invalidate();
    render();
  }
  if (undoStack[undoStack.length - 1] !== before) toast(`On ${coFirst(who)}'s plan.`);
});
// Everyone: a plan's estimates count the tasks of the person whose plan it is.
CO_LAB.planTask.push((t, snap) => coLens() !== "all" || !coOn() || !coMe() || coIsTheirs(t, snap.full || snap, coViewingOther() || coMe()));
CO_LAB.planOwner = () => (coOn() && coMe() ? coTagFor(coViewingOther() || coMe()) : "");
CO_LAB.hideBlocks.push(() => !!coViewingOther() && coHides(coViewingOther()));
// The window is colored whenever it isn't just your own work.
CO_LAB.notMine.push(() => {
  if (!coOn() || !coMe() || coLens() !== "all") return "";
  if (ui.view === "master" || ui.view === "process") return ui.coYou ? "" : coOther() ? `${coFirst(coOther())}'s tasks` : coPickedNames() ? "Your team's tasks" : "Everyone's tasks";
  if (coTeamView()) return "Your team";
  return coViewingOther() ? `${coFirst(coViewingOther())}'s plan` : "";
});
CO_LAB.planOfOther = () => (coViewingOther() ? coFirst(coViewingOther()) : "");
// Everyone, with one person picked: a task you type is theirs, unless it names someone. That goes for you too. (In the
// planning views it's you until you pick someone.)
const coNewFor = () => (!coOn() || !coMe() || coLens() !== "all" || (ui.coTeam && coTeam().length) ? "" : coOther() || (ui.coYou || planningView() ? coMe() : ""));
CO_LAB.newTask.push((text) => (coNewFor() && !coPeopleIn(text).length ? `${text} ${coWrite(coNewFor())}` : text));

/* ---- labs: collaboration (views) ---- */
const coToolbar = (v) => {
  if (!coOn() || v === "stats") return "";
  if (!coMe()) return `<button class="rp-pill" data-coact="me" title="Pick who you are, to see your own work">Who are you?</button>`;
  const l = coLens();
  const b = (k, label) => `<button class="rp-pill ${l === k ? "rp-on" : ""}" data-colens="${k}">${label}</button>`;
  return `<div class="rp-seg rp-lens" title="Whose work you see">${coAv(coMe(), 24)}${b("mine", "Mine")}${b("progress", `<span class="rp-tl2">Mine </span>+ progress`)}${b("all", "Everyone")}</div>`;
};
coToolbar.rank = 10; // the people filter sits first, in the middle of the toolbar
CO_LAB.toolbar.push(coToolbar);

/* @ in task text offers people from the roster, written in your people format. */
CO_LAB.mentions.push(() =>
  coOn() ? { trigger: "@", items: () => coPeople().filter((p) => !p.former).map((p) => ({ label: p.name, note: coIsMe(p.name) ? "you" : "", insert: coWrite(p.name), pill: `${coAv(p.name, 16)}${esc(p.name)}` })) } : null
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
  // Named on the task itself: × takes them off. (Someone who's there through the project is removed in the project's menu.)
  const x = (n) => (o.via ? "" : `<button class="rp-link rp-nrm" data-countag="${esc(task.uid)}" data-name="${esc(n)}" title="Remove ${esc(n)}" aria-label="Remove ${esc(n)}">×</button>`);
  const who = o.names.length
    ? `${o.names.map((n) => `<span class="rp-avline">${coAv(n, 18, !!o.via)} ${esc(coIsMe(n) ? "You" : n)}${x(n)}</span>`).join(" ")}${o.via ? ` <span class="rp-dim">via ${esc(o.via.label)}</span>` : ""}`
    : `<span class="rp-dim">No one</span>`;
  return `<dt>People</dt><dd class="rp-people">${who} <button class="rp-link" data-cotag="${esc(task.uid)}">Tag someone</button></dd>`;
});
/* A node's ⋯ menu: who owns it and who watches it; flip anyone, remove, or add someone. */
CO_LAB.nodeMenu.push((n) => {
  if (!coOn() || n.type === "category") return "";
  const own = coOwners(n);
  const watch = coWatchers(n).filter((w) => !own.some((o) => coSame(o, w)));
  // The same row as a task's People, plus each person's role (click it to switch) and ×.
  const who = (name, owns) => `<span class="rp-avline rp-nperson">${coAv(name, 18)} ${esc(coIsMe(name) ? "You" : name)}
    <button class="rp-link rp-nrole" data-v="co:${owns ? "watch" : "own"}:${esc(name)}" title="Click to make them ${owns ? "a watcher" : "an owner"}">${owns ? `${CO_ROLE.own}owns` : `${CO_ROLE.watch}watching`}</button><button class="rp-link rp-nrm" data-v="co:rm:${esc(name)}" title="Remove ${esc(name)}">×</button></span>`;
  const list = [...own.map((p) => who(p, true)), ...watch.map((p) => who(p, false))].join(" ");
  return `<dt>People</dt><dd class="rp-people">${list || `<span class="rp-dim">No one</span>`} <button class="rp-link" data-v="co:add">Tag someone</button></dd>`;
});
const coDefault = (n) => (/^own/i.test(setting(n.type === "milestone" ? "collabMilestone" : "collabProject", "Owns it")) ? "owner" : "watching");

/* Today, Mine + progress: the milestones of the projects you're on, in a column on the right. */
const coOwns = (n, who) => coOwners(n).some((x) => coSame(x, who));
const coWatches = (n, who) => coWatchers(n).some((x) => coSame(x, who));
/* You're on a project or milestone if you own or watch it, or something under it, or a task in it names you. */
const coInvolved = (n) => coOwns(n, coMe()) || coWatches(n, coMe()) || n.children.some((c) => coInvolved(c)) || nodeTasks(n).some((t) => coPeopleIn(t.raw).some(coIsMe));
/* Owning and watching, as icons: a person with a check and an eye. */
const CO_ROLE = {
  own: `<svg viewBox="0 0 24 24" class="rp-roleico"><circle cx="9.5" cy="8" r="3.8"/><path d="M2.5 20c0-4 3-6.5 7-6.5 1.8 0 3.3.5 4.5 1.4M14.5 18l2.5 2.5 5-5.5"/></svg>`,
  watch: `<svg viewBox="0 0 24 24" class="rp-roleico"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/></svg>`,
};
/* What someone's on, for the column on the right in Today: a group per project, with its open milestones. Yours has
 * everything you're on: all of a project's milestones, and any deeper ones you own or watch. Someone else's has what
 * they own: a whole project, or just their milestones in it. Milestones that aren't in a project go under their category. */
function coWorkOf(full, who) {
  const org = organize(full);
  if (!org.tree) return [];
  const mine = coIsMe(who);
  const on = (n) => coOwns(n, who) || (mine && coWatches(n, who));
  const above = (n) => (n.parent ? [n.parent, ...above(n.parent)] : []);
  const nodes = Object.values(org.tree.nodes).filter((n) => !n.done && !above(n).some((x) => x.done));
  const milestones = nodes.filter((n) => n.type === "milestone");
  const projectOf = (n) => above(n).find((x) => x.type === "project");
  const groups = nodes
    .filter((n) => n.type === "project")
    .map((n) => {
      const its = milestones.filter((m) => projectOf(m) === n);
      return { node: n, rows: its.filter((m) => on(m) || (m.parent === n && (mine || coOwns(n, who)))), show: mine ? coInvolved(n) : coOwns(n, who) || its.some(on) };
    })
    .filter((g) => g.show);
  for (const m of milestones.filter((m) => on(m) && !projectOf(m))) {
    const top = above(m).pop() || m;
    const g = groups.find((x) => x.node === top) || groups[groups.push({ node: top, rows: [] }) - 1];
    g.rows.push(m);
  }
  return groups;
}
/* "You own Public launch · watching the rest" */
function coRoleLine({ node, rows }, who) {
  const me = coIsMe(who);
  const names = (test) => rows.filter((m) => test(m, who)).map((m) => esc(m.label)).join(", ");
  const own = coOwns(node, who) ? "it" : names(coOwns);
  const watch = !me || coOwns(node, who) ? "" : coWatches(node, who) ? (own ? "the rest" : "it") : names((m, w) => coWatches(m, w) && !coOwns(m, w));
  const parts = [...(own ? [`${CO_ROLE.own}${me ? "You own" : "Owns"} ${own}`] : []), ...(watch ? [`${CO_ROLE.watch}${own ? "watching" : "Watching"} ${watch}`] : [])];
  return parts.join(" · ") || "You have tasks here";
}
/* Today, on the right: yours in Mine + progress, and in Everyone the one person's you're looking at. */
CO_LAB.dayRail.push((snap) => {
  if (!coOn() || !coMe() || coLens() === "mine" || coTeamView()) return "";
  const who = coLens() === "all" ? coOther() || coMe() : coMe();
  const me = coIsMe(who);
  const full = snap.full || snap;
  const done = doneByNode(full);
  const t = today();
  const row = (c) => {
    const open = nodeTasks(c).length;
    const d = doneUnder(c, done).length;
    const total = open + d;
    const late = c.due && c.due < t;
    const o = coOwners(c)[0];
    const due = c.due ? (late ? `${Math.round((t - c.due) / DAY_MS)} days late` : shortDate(c.due).replace(/^\w+, /, "")) : "";
    const eye = me && coWatches(c, who) && !coOwns(c, who) ? `<em title="You're watching it">${CO_ROLE.watch}</em>` : "";
    return `<button class="rp-msrow" data-coms="${esc(c.uid)}" title="Open it in the Master list">${o ? coAv(o, 20) : `<span class="rp-av rp-avnone"></span>`}<div class="rp-mslab"><span>${esc(c.label)}${eye}</span><i><b style="width:${total ? Math.round((d / total) * 100) : 0}%;${late ? "background:var(--warn)" : ""}"></b></i></div><span class="rp-msnum ${late ? "rp-late" : ""}" title="${d} of ${total} task${total === 1 ? "" : "s"} done">${d}/${total}<br>${esc(due)}</span></button>`;
  };
  const groups = coWorkOf(full, who)
    .map((g) => {
      const people = g.node.type === "project" ? [...coOwners(g.node), ...coWatchers(g.node)] : [];
      return `<div class="rp-proj rp-open"><div class="rp-phead">${nodeIco(g.node)}<span class="rp-plabel">${esc(g.node.label)}</span>${coStack(people)}</div><div class="rp-pbody"><div class="rp-msrole">${coRoleLine(g, who)}</div>${g.rows.map(row).join("") || `<div class="rp-empty">No open milestones.</div>`}</div></div>`;
    })
    .join("");
  const none = me ? "You aren't on any projects yet. Add yourself in a project's ⋯ menu in the Master list." : `${esc(coFirst(who))} doesn't own any projects or milestones yet.`;
  return `<aside class="rp-rail rp-scroll" data-scroll="corail"><div class="rp-colhead">${me ? "Projects you're on" : `What ${esc(coFirst(who))} owns`}</div>${groups || `<div class="rp-empty">${none}</div>`}</aside>`;
});
/* Everyone: whose plan (or, in the Master list, whose tasks) you're looking at. You, then your team, then everyone else behind "+N". */
const coTeam = () => {
  const names = setting("collabTeam", []);
  return Array.isArray(names) ? names.filter((n) => !coIsMe(n) && !coPerson(n).former) : [];
};
const coOthers = () => coActive().map((p) => p.name).filter((n) => !coIsMe(n));
const CO_SHOWN = 4; // without a team, how many people show before "+N"
CO_LAB.planTop.push(() => {
  if (coLens() !== "all") return "";
  const others = coOthers();
  // No one else yet: say why, where they'll be.
  const add = (label) => `<button class="rp-link" data-coact="openpeople" title="Open the People page, where everyone on the team is listed">${label}</button>`;
  if (!others.length) return coMe() ? `<div class="rp-cofirst"><b>You're the first one here.</b> <span>Teammates show up once they turn on Collaboration too, or ${add("add them now")} to assign them tasks.</span><span class="rp-coshort">${add("Add teammates")}</span></div>` : "";
  const cur = ui.coViewAs || coMe();
  const team = coTeam();
  const shown = team.length ? team : others.slice(0, CO_SHOWN);
  if (!coIsMe(cur) && !shown.some((n) => coSame(n, cur))) shown.push(cur); // picked from "+N"
  const more = others.filter((n) => !shown.some((x) => coSame(x, n))).length;
  const list = !planningView(); // the Master list, which can also show everyone
  const inTeam = !!ui.coTeam && team.length > 0;
  const all = list && !coPickedNames();
  const b = (n) => `<button class="rp-pill ${!inTeam && !all && coSame(n, cur) ? "rp-on" : ""}" data-coview="${esc(n)}" title="${esc(`${coIsMe(n) ? "Your" : `${n}'s`} ${list ? "tasks" : "plan"}`)}">${coAv(n, 20)}<span>${esc(coFirst(n))}</span></button>`;
  return `<div class="rp-seg rp-who">${list ? `<button class="rp-pill ${all ? "rp-on" : ""}" data-coact="all" title="Everyone's tasks">All</button>` : ""}${b(coMe())}<button class="rp-pill ${inTeam ? "rp-on" : ""}" data-coact="teamview" title="${team.length ? list ? "Your tasks and your team's" : "What you and your team have planned" : "Choose your team, to see everyone in it together"}">Team</button><i class="rp-whosep"></i>${shown.map(b).join("")}<button class="rp-pill rp-whomore" data-coact="people" title="Everyone else, and your team">${more ? `+${more}` : "⋯"}</button></div>`;
});
/* Master list, with everyone's or your team's tasks: group each column's by person. You first, then your team in its
 * order, then everyone else; a task with several people goes under the first of them. */
const coCanGroup = () => coOn() && coMe() && coLens() === "all" && ui.view === "master" && !coOther() && !ui.coYou;
CO_LAB.masterTools.push(() => (coCanGroup() ? `<label class="rp-toggle" title="Group each project's tasks by whose they are. Each group stays in due date order."><input type="checkbox" data-togglesetting="collabGroup" ${setting("collabGroup", false) === true ? "checked" : ""}> Group by person</label>` : ""));
CO_LAB.groupTasks.push((items) => {
  if (!coCanGroup() || setting("collabGroup", false) !== true || !items.length) return items;
  const snap = snapshot();
  const full = snap.full || snap;
  const team = coTeam();
  const order = [coMe(), ...team, ...coOthers().filter((n) => !team.some((x) => coSame(x, n)))];
  const rank = (t) => {
    const i = order.findIndex((n) => coIsTheirs(t, full, n));
    return i < 0 ? order.length : i;
  };
  return items
    .map((it) => ({ it, i: rank(it.task) }))
    .sort((a, b) => a.i - b.i)
    .map(({ it, i }) => ({ ...it, group: i === order.length ? "No one on your People page" : coIsMe(order[i]) ? "You" : order[i] }));
});
/* "+N": anyone else's plan in one click, or choose who's on your team. */
async function coMorePeople() {
  const team = coTeam();
  const rest = coOthers().filter((n) => !team.some((x) => coSame(x, n)));
  const v = await modal(
    `<div class="rp-modal-title">${planningView() ? "Whose plan?" : "Whose tasks?"}</div>
     <div class="rp-nodelist">${rest.map((n) => `<button class="rp-nodepick" data-name="${esc(n)}">${coAv(n, 22)}<span>${esc(n)}</span></button>`).join("") || `<div class="rp-empty">Everyone is on your team.</div>`}</div>
     <div class="rp-row"><button data-v="team">Choose your team…</button></div>`,
    (bg, done) => {
      bg.querySelectorAll("[data-name]").forEach((b) => b.addEventListener("click", () => done({ name: b.dataset.name })));
      bg.querySelector("[data-v=team]").addEventListener("click", () => done("team"));
    }
  );
  if (v === "team") return coEditTeam();
  if (!v) return;
  coPick(v.name);
  invalidate();
  render();
}
/* Who's on your team, in your order: it's the order they have beside the title, in Team and when tasks are grouped by
 * person. Ticked people sit at the top, where the handle drags them (or the arrow keys, with the handle focused). */
async function coEditTeam() {
  const team = coTeam();
  const rest = coOthers().filter((n) => !team.some((x) => coSame(x, n)));
  const line = (n, on) => `<div class="rp-nodepick rp-tmpick ${on ? "rp-on" : ""}"><button class="rp-tmgrip" title="Drag to reorder" aria-label="Move ${esc(n)}: arrow keys">⠿</button><label><input type="checkbox" value="${esc(n)}" ${on ? "checked" : ""}>${coAv(n, 22)}<span>${esc(n)}</span></label></div>`;
  const names = await modal(
    `<div class="rp-modal-title">Your team</div>
     <div class="rp-hint rp-tmhint">Each of them gets a row in the Team view, and a button in the menu bar (under Everyone) that shows their plan or tasks. Drag to set their order.</div>
     <div class="rp-nodelist rp-tmlist">${team.map((n) => line(n, true)).join("")}${rest.map((n) => line(n, false)).join("")}</div>
     <div class="rp-row"><span style="flex:1"></span><button data-v="">Cancel</button><button class="rp-primary" data-v="ok">Save</button></div>`,
    (bg, done) => {
      const list = bg.querySelector(".rp-tmlist");
      const on = () => [...list.querySelectorAll(".rp-tmpick.rp-on")];
      bg.querySelectorAll(".rp-row [data-v]").forEach((b) => b.addEventListener("click", () => done(b.dataset.v ? on().map((x) => x.querySelector("input").value) : undefined)));
      // Ticking puts someone last on the team; unticking, first below it.
      list.addEventListener("change", (e) => {
        const row = e.target.closest(".rp-tmpick");
        const last = on().filter((x) => x !== row).pop();
        row.classList.toggle("rp-on", e.target.checked);
        if (last) last.after(row);
        else list.prepend(row);
      });
      list.addEventListener("pointerdown", (e) => {
        const grip = e.target.closest(".rp-tmgrip");
        if (!grip) return;
        e.preventDefault();
        const row = grip.closest(".rp-tmpick");
        row.classList.add("rp-tmdrag");
        const move = (ev) => {
          const others = on().filter((x) => x !== row);
          const after = others.find((x) => ev.clientY < x.getBoundingClientRect().top + x.offsetHeight / 2);
          const prev = after ? null : others[others.length - 1];
          if (after && row.nextElementSibling !== after) after.before(row);
          else if (prev && row.previousElementSibling !== prev) prev.after(row);
        };
        const end = () => {
          row.classList.remove("rp-tmdrag");
          for (const t of ["pointerup", "pointercancel"]) document.removeEventListener(t, end, true);
          document.removeEventListener("pointermove", move, true);
        };
        // On the document: moving the row in the list would end a drag captured by its handle.
        document.addEventListener("pointermove", move, true);
        for (const t of ["pointerup", "pointercancel"]) document.addEventListener(t, end, true);
      });
      list.addEventListener("keydown", (e) => {
        const grip = e.target.closest(".rp-tmgrip");
        if (!grip || !/^Arrow(Up|Down)$/.test(e.key)) return;
        e.preventDefault();
        const rows = on();
        const row = grip.closest(".rp-tmpick");
        const to = rows[rows.indexOf(row) + (e.key === "ArrowUp" ? -1 : 1)];
        if (!to) return;
        if (e.key === "ArrowUp") to.before(row);
        else to.after(row);
        grip.focus();
      });
    }
  );
  if (!names) return false;
  setSetting("collabTeam", names);
  render();
  return names.length > 0;
}
/* The first time, Team asks who's on it. */
async function coOpenTeam() {
  if (!coTeam().length && !(await coEditTeam())) return;
  coPick("team");
  render();
}

/* ---- labs: collaboration (Team) ----
 * Everyone > Team: you and your team, a row each, with what's planned: day by day in Days and Today, week by week in
 * Weeks, month by month in Months. Tasks, or just the projects and milestones they belong to. No times or time blocks. */
const coTeamView = () => coOn() && coMe() && coLens() === "all" && ui.coTeam && planningView() && coTeam().length > 0;
const coTeamMode = () => (setting("collabTeamShow", "projects") === "tasks" ? "tasks" : "projects");
const coNoDayLast = () => setting("collabNoDayLast", false) === true;
/* What's under one person's plans, read without changing whose plan is in view. */
const coPlanOf = (name, full, read) => coAs(name, () => read({ ...full, plans: getDayPlans(), pools: {} }));
/* The project a task is in, and its milestone if it's in one. */
function coProjectOf(uid, full, org) {
  const node = taskFacts(uid, full, org).node;
  let p = node;
  while (p && p.type === "milestone" && p.parent && p.parent.type !== "category") p = p.parent;
  return p && p.type !== "category" ? { project: p, milestone: node !== p ? node : null } : null;
}
function coTeamTask(uid, full, org) {
  const raw = getString(uid);
  if (raw == null) return "";
  const p = coProjectOf(uid, full, org);
  return `<div class="rp-tmtask ${DONE_RE.test(raw) ? "rp-tmdone" : ""}"><span>${esc(plain(raw, []))}</span>${p ? `<small>${esc(p.project.label)}</small>` : ""}</div>`;
}
/* "2 tasks, 1 done · ~3h+" */
function coTally(uids, full, hours) {
  const done = uids.filter((u) => DONE_RE.test(getString(u) || "")).length;
  const est = hours ? { mins: hours, missing: 0 } : sumEst(uids.map((u) => full.taskMap[u]).filter(Boolean));
  const n = uids.length;
  return `${n} task${n === 1 ? "" : "s"}${done ? `, ${done === n ? (n === 1 ? "done" : "all done") : `${done} done`}` : ""}${est.mins ? ` · <span title="${estTip(est, hours ? "Hours set aside for it in this plan" : "Estimated time of the open tasks")}">${estTotal(est)}</span>` : ""}`;
}
/* A whole project or milestone on a plan: all of its open tasks (that person's), or, with x.left, the rest of them: the
 * ones that don't have a day (or week) yet. */
const coWhole = (x, theirs) => `${x.left ? "Rest of" : "Whole"} ${x.node.type === "milestone" ? "milestone" : x.node.type === "category" ? "category" : "project"} · ${coTally(x.left || planTasks(x.node, theirs).map((t) => t.uid), theirs, x.left ? null : x.hours)}`;
/* What a plan holds, by project: its tasks counted, under their milestone if they're in one, and projects or milestones
 * planned whole marked so. Tasks in no project come last, as one line. */
function coTeamProjects(uids, whole, theirs, org) {
  const by = new Map();
  const of = (p) => by.get(p.uid) || by.set(p.uid, { p, lines: [], loose: [], ms: new Map() }).get(p.uid);
  const other = [];
  for (const x of whole) {
    let p = x.node;
    while (p.type === "milestone" && p.parent && p.parent.type !== "category") p = p.parent;
    of(p).lines.push(p === x.node ? coWhole(x, theirs) : `${esc(x.node.label)}: ${coWhole(x, theirs)}`);
  }
  for (const u of uids) {
    const x = coProjectOf(u, theirs, org);
    if (!x) other.push(u);
    else if (!x.milestone) of(x.project).loose.push(u);
    else {
      const m = of(x.project).ms;
      m.set(x.milestone.label, [...(m.get(x.milestone.label) || []), u]);
    }
  }
  const line = (l) => `<small>${l}</small>`;
  return (
    [...by.values()]
      .map(({ p, lines, loose, ms }) => `<div class="rp-tmproj">${nodeIco(p)}<span>${esc(p.label)}${[...lines, ...[...ms].map(([k, us]) => `${esc(k)}: ${coTally(us, theirs)}`), ...(loose.length ? [`${ms.size || lines.length ? "Other: " : ""}${coTally(loose, theirs)}`] : [])].map(line).join("")}</span></div>`)
      .join("") + (other.length ? `<div class="rp-tmproj rp-tmother"><span>No project${line(coTally(other, theirs))}</span></div>` : "")
  );
}
/* The columns for the view you're in: each with its plan for a person, and the plan above it, whose items without a
 * place in any column go under "no day yet" (or "no week yet"). */
const coWholeItems = (items, org) => items.filter((e) => !e.taskUid).map((e) => ({ node: nodeByTitle(org, e.project), hours: e.hours })).filter((x) => x.node);
function coTeamCols() {
  const t = today();
  const dayUids = (p, d) => [...new Set((p.plans[ymd(d)]?.sections || []).flatMap((s) => s.entries).map((e) => e.taskUid).filter(Boolean))];
  const poolCol = (title, label, now, to, date, tip) => ({
    label, now, to, date, tip,
    read: (p, org) => {
      const items = planPool(p, title);
      return { uids: items.filter((e) => e.taskUid).map((e) => e.taskUid), whole: coWholeItems(items, org), est: planEst(title, p) };
    },
  });
  if (ui.view === "months")
    return { cols: [0, 1, 2, 3].map((i) => new Date(ui.date.getFullYear(), ui.date.getMonth() + i, 1)).map((m) => poolCol(monthTitle(m), `${MONTHS[m.getMonth()]}${m.getFullYear() === t.getFullYear() ? "" : ` ${m.getFullYear()}`}`, monthKey(m) === monthKey(t), "weeks", m, MONTHS[m.getMonth()])) };
  if (ui.view === "weeks") {
    const first = new Date(ui.date.getFullYear(), ui.date.getMonth(), 1);
    const weeks = [];
    for (let ws = weekStartOf(first); ws <= new Date(first.getFullYear(), first.getMonth() + 1, 0); ws = addDays(ws, 7)) if (sameDay(weekMonth(ws), first)) weeks.push(ws);
    return { above: monthTitle(first), rest: `${MONTHS[first.getMonth()]}, no week yet`, cols: weeks.map((ws) => poolCol(weekTitle(ws), `Week ${weekNum(ws)} <small>${weekRange(ws)}</small>`, sameDay(ws, weekStartOf(t)), "days", ws, `week ${weekNum(ws)}`)) };
  }
  const days = ui.view === "day" ? [ui.date] : daysList();
  return {
    above: weekTitle(ui.date),
    rest: "This week, no day yet",
    // Anything on a day of that week has a day, whether or not that day is showing.
    placed: (p) => [...Array(7)].flatMap((_, i) => dayUids(p, addDays(weekStartOf(ui.date), i))),
    cols: days.map((d) => ({
      label: sameDay(d, t) ? "Today" : `${WEEKDAYS[d.getDay()].slice(0, 3)} ${d.getDate()}`,
      now: sameDay(d, t), to: "day", date: d, tip: shortDate(d),
      read: (p) => ({ uids: dayUids(p, d), whole: [], est: dayLoad(d, p).est }),
    })),
  };
}
const coShareNote = (who, title, text) => `<div class="rp-conote">${who}<b>${title}</b><span>${text}</span></div>`;
CO_LAB.planBody.push((snap) => {
  if (ui.view === "schedule") {
    if (coTeamView()) return coShareNote("", "Team shows what's planned, not schedules", `Pick a person above for theirs, or see your team's week in <button class="rp-link" data-view="days">Days</button>.`);
    if (coViewingOther() && coHides(ui.coViewAs)) return coShareNote(coAv(ui.coViewAs, 44), `${esc(coFirst(ui.coViewAs))} shares tasks, not time blocks`, `See what ${esc(coFirst(ui.coViewAs))} is working on in <button class="rp-link" data-view="days">Days</button>.`);
  }
  if (!coTeamView()) return "";
  const full = snap.full || snap;
  const org = organize(full);
  const mode = coTeamMode();
  const { cols, above, rest, placed } = coTeamCols();
  const last = coNoDayLast();
  const list = (uids, whole, theirs) =>
    mode === "tasks"
      ? whole.map((x) => `<div class="rp-tmproj">${nodeIco(x.node)}<span>${esc(x.node.label)}<small>${coWhole(x, theirs)}</small></span></div>`).join("") + uids.map((u) => coTeamTask(u, theirs, org)).join("")
      : coTeamProjects(uids, whole, theirs, org);
  const row = (name) =>
    coPlanOf(name, full, (theirs) => {
      const whose = coIsMe(name) ? "your" : `${coFirst(name)}'s`;
      const got = cols.map((c) => c.read(theirs, org));
      const cells = cols.map((c, i) => `<td class="${c.now ? "rp-tmnow" : ""}"><div class="rp-tmcell" role="button" tabindex="0" data-coday="${ymd(c.date)}" data-coto="${c.to}" data-who="${esc(name)}" title="Open ${esc(whose)} ${esc(c.tip)}">${list(got[i].uids, got[i].whole, theirs)}${got[i].est.mins ? `<div class="rp-tmest" title="${estTip(got[i].est, "Estimated time of the open tasks here")}">${estTotal(got[i].est)}</div>` : ""}</div></td>`);
      let extra = "";
      if (above) {
        const under = (x) => planTasks(x.node, theirs).map((t) => t.uid);
        const has = new Set(placed ? placed(theirs) : got.flatMap((g) => [...g.uids, ...g.whole.flatMap(under)]));
        const nodes = new Set(got.flatMap((g) => g.whole.map((x) => x.node)));
        const items = planPool(theirs, above);
        // A whole project with some of its tasks placed already shows the rest of them, and with all of them, nothing.
        const rest = coWholeItems(items, org).filter((x) => !nodes.has(x.node)).map((x) => {
          const all = under(x);
          const left = all.filter((u) => !has.has(u));
          return left.length === all.length ? x : left.length ? { ...x, left } : null;
        });
        extra = `<td class="rp-tmweek"><div class="rp-tmcell">${list(items.filter((e) => e.taskUid && !has.has(e.taskUid)).map((e) => e.taskUid), rest.filter(Boolean), theirs)}</div></td>`;
      }
      return `<tr><th><button data-coview="${esc(name)}" title="Open ${esc(whose)} plan">${coAv(name, 26)}<span>${esc(coFirst(name))}</span></button></th>${last ? "" : extra}${cells.join("")}${last ? extra : ""}</tr>`;
    });
  const move = `Show this column ${last ? "first" : "last"}`;
  const restHead = above ? `<td class="rp-tmweek"><i>${esc(rest)}</i> <button class="rp-act" data-coact="noday" title="${move}" aria-label="${move}">${last ? "⇤" : "⇥"}</button></td>` : "";
  const tab = (k, label, tip) => `<button title="${tip}" class="rp-pill ${mode === k ? "rp-on" : ""}" data-comode="${k}">${label}</button>`;
  return `<div class="rp-teamwrap rp-scroll" data-scroll="team">
    <div class="rp-tmbar"><div class="rp-seg">${tab("projects", "Projects", "Each person's projects, with task counts")}${tab("tasks", "Tasks", "Each person's tasks")}</div><button class="rp-link" data-coact="team">Edit team</button></div>
    <table class="rp-team"><thead><tr><th></th>${last ? "" : restHead}${cols.map((c) => `<td class="${c.now ? "rp-tmnow" : ""}">${c.label}</td>`).join("")}${last ? restHead : ""}</tr></thead>
    <tbody>${[coMe(), ...coTeam()].map(row).join("")}</tbody></table></div>`;
});

/* ---- labs: collaboration (with Roadmaps) ----
 * Roadmaps reads these hooks if it's there: stage and roadmap owners as avatars, and only the roadmaps you're on in
 * Mine and Mine + progress. */
CO_LAB.nodeBadge.push((n) => (coOn() ? coStack(coOwners(n), 18) : ""));
/* Nobody is on it yet: no owner or watcher anywhere in it, and no task in it names anyone. */
const coUnclaimed = (n) => ![...coOwners(n), ...coWatchers(n)].length && n.children.every(coUnclaimed) && nodeTasks(n).every((t) => !coPeopleIn(t.raw).length);
// Mine shows what you're on, plus what nobody has claimed yet (a roadmap you just started, say).
CO_LAB.nodeVisible.push((n) => coLens() === "all" || coInvolved(n) || coUnclaimed(n));
// Planning from a roadmap: yours are the milestones you own (or nobody does), or with a task that names you.
CO_LAB.planNode.push((n) => {
  if (!coOn() || !coMe()) return "yours";
  const who = coViewingOther() || coMe();
  let o = n;
  while (o && !coOwners(o).length) o = o.parent; // a milestone without an owner is its project's owner's
  if (!o || coOwns(o, who) || nodeTasks(n).some((t) => coPeopleIn(t.raw).some((x) => coSame(x, who)))) return "yours";
  return coLens() === "all" ? "theirs" : null;
});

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
/* The welcome's step for a graph other people use too: turn Collaboration on as yourself in one click. Offered, never
 * done for you: it changes where plans are saved. */
const coWelcomeName = () => {
  const me = graphPeople().find((p) => p.uid === myUserUid());
  if (!me) return "";
  return (coPeople().find((p) => coSame(p.roamUser || p.name, me.name)) || me).name;
};
function coWelcomeStep() {
  const others = graphPeople().filter((p) => p.uid !== myUserUid());
  if (coOn()) return others.length && coMe() ? [{ done: true, title: "Work with others", text: `Collaboration is on, and you're ${coMe()}.` }] : [];
  if (!others.length || !myUserUid() || setting("collabAsked", false)) return [];
  const n = others.length - 1;
  // An old graph can know hundreds of people, most long gone: no names or count there.
  const who = n > 9 ? "Other people are" : `${others[0].name}${n ? ` and ${n} other${n === 1 ? "" : "s"} are` : " is"}`;
  const me = coWelcomeName();
  return [
    {
      done: false,
      title: "Working with others here?",
      text: `${who} in this graph too. Turn on Collaboration to keep your plans separate from theirs and see who's doing what.`,
      act: "welcome:collab",
      btn: me ? `Turn on as ${me}` : "Turn on",
      alt: "welcome:nocollab",
      altBtn: "Not now",
    },
  ];
}
async function coTurnOn() {
  const name = coWelcomeName() || (await promptBox("Who are you? Your name as it's written in the graph", "e.g. Ana Ruiz", ""));
  if (!name) return;
  ui.coMe = name;
  setSetting("collabMe", name);
  setSetting("labs_collab", true);
  labStart("collab");
  invalidate();
  refreshSettings();
  act(() => coAddToRoster(name), "add yourself");
}
/* The People page explains itself in a collapsed block at the top, like the Projects page. */
const CO_PEOPLE_HEADER = "> **How this page works** (Block & Conquer)";
const CO_PEOPLE_LINES = [
  "One block per person: their name as you write it on tasks, such as `[[Ana Ruiz]]`. People you tag are added here for you.",
  "**Photo:** add a line `Photo::` under the person and drag a picture in, or paste an image link. Without one they get their initials in a color.",
  "**Roam user:** add `Roam user::` with their Roam display name if it's different from how you write their name.",
  "**Shares:** `Shares:: tasks` means Block & Conquer shows others this person's tasks, not their time blocks. Each person can set it at the top of Schedule. If there's more than one, the one they wrote themselves counts.",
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
    ui.coLens = el.dataset.colens;
    invalidate();
    render();
    return true;
  }
  if ((el = t.closest("[data-coview]"))) {
    coPick(el.dataset.coview);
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
  if ((el = t.closest("[data-countag]"))) {
    const { countag: uid, name } = el.dataset;
    act(() => updateBlock(uid, coWithout(getString(uid), name)), "remove someone");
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
  if (t.closest("[data-coact=teamview]")) {
    coOpenTeam();
    return true;
  }
  if (t.closest("[data-coact=all]")) {
    coPick("all");
    render();
    return true;
  }
  if (t.closest("[data-coact=team]")) {
    coEditTeam();
    return true;
  }
  if ((el = t.closest("[data-coshare]"))) {
    const only = el.dataset.coshare === "tasks";
    if (only !== coHides(coMe())) act(() => coSetShare(only), "what teammates see");
    return true;
  }
  if (t.closest("[data-coact=noday]")) {
    setSetting("collabNoDayLast", !coNoDayLast());
    render();
    return true;
  }
  if ((el = t.closest("[data-comode]"))) {
    setSetting("collabTeamShow", el.dataset.comode);
    render();
    return true;
  }
  if ((el = t.closest("[data-coday]"))) {
    coPick(el.dataset.who);
    ui.view = el.dataset.coto;
    ui.date = parseYmd(el.dataset.coday);
    if (ui.view === "weeks") ui.scrollToWeek = ymd(weekStartOf(ui.date));
    invalidate();
    render();
    return true;
  }
  if (t.closest("[data-coact=openpeople]")) {
    coOpenPeople().then(closePanel);
    return true;
  }
  if (t.closest("[data-coact=people]")) {
    coMorePeople();
    return true;
  }
  if (t.closest("[data-coact=me]")) {
    promptBox("Who are you? Your name as it's written in the graph", "e.g. Ana Ruiz", "").then((v) => {
      if (!v) return;
      ui.coMe = v;
      setSetting("collabMe", v);
      act(() => coAddToRoster(v), "add yourself");
    });
    return true;
  }
  return false;
});

CO_LAB.keydown.push((e) => {
  if (e.key !== "Enter" || !e.target.matches?.("[data-coday]")) return false;
  e.preventDefault();
  e.target.click();
  return true;
});

/* Show only my plans in Roam: hide teammates' plans (their tag) on daily notes and year pages. */
const CO_STYLE = "rp-collab-hide";
function coHideStyle() {
  document.getElementById(CO_STYLE)?.remove();
  if (!coOn() || !coMe() || setting("collabHide", true) === false) return;
  const f = coPlansFmt().replace(/^#/, "").replace(/^\[\[/, "").replace(/\]\]$/, "");
  const pre = window.CSS.escape(f.slice(0, f.indexOf("{name}")));
  const mine = window.CSS.escape(f.replace("{name}", coMe()));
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
  { id: "collabFormat", name: "Collaboration: how people are written", description: "Your team's way of writing people's names, with {name} for the name. Examples: [[{name}]], [[People/{name}]], #{name}. With plain [[{name}]], only people on the roster page count as people.", action: { type: "input", placeholder: "[[{name}]]", onChange: coRefresh } },
  { id: "collabMilestone", name: "Collaboration: tagged on a milestone means", description: "The default when you add someone to a milestone. Flip it for anyone in the milestone's ⋯ menu.", action: { type: "select", items: ["Owns it", "Watching"], onChange: coRefresh } },
  { id: "collabProject", name: "Collaboration: tagged on a project means", description: "The default when you add someone to a project. Flip it for anyone in the project's ⋯ menu.", action: { type: "select", items: ["Owns it", "Watching"], onChange: coRefresh } },
  { id: "collabHide", defaultOn: true, name: "Collaboration: show only my plans in Roam", description: "Hides teammates' plans on daily notes and the year pages, and their schedule templates, so no Roam filters are needed. Off: everyone's show.", action: { type: "switch", onChange: coRefresh } }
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
.rp-roleico{width:13px;height:13px;margin-right:3px;vertical-align:-2px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}
.rp-mslab em{color:var(--ink-3);margin-left:5px}
.rp-mslab em .rp-roleico{margin:0}
.rp-msrow{display:grid;grid-template-columns:20px minmax(0,1fr) auto;gap:8px;align-items:center;padding:6px 0;width:100%;border:none;background:none;font:inherit;color:inherit;text-align:left;cursor:pointer;border-radius:6px}
.rp-msrow:hover{background:var(--accent-soft)}
.rp-mslab span{display:block;font-size:13px}
.rp-mslab i{display:block;height:5px;border-radius:3px;background:var(--rule);margin-top:4px;overflow:hidden}
.rp-mslab b{display:block;height:100%;background:var(--accent)}
.rp-msnum{font-size:11px;color:var(--ink-3);text-align:right;line-height:1.3;font-variant-numeric:tabular-nums}
.rp-msnum.rp-late{color:var(--warn)}
.rp-cofirst{max-width:500px;font-size:12.5px;line-height:1.4;color:var(--ink-2)}.rp-cofirst b{color:var(--ink)}.rp-cofirst .rp-link{font-size:inherit;text-decoration:underline}.rp-coshort{display:none}
@media (min-width:761px) and (max-width:1240px){.rp-cofirst{white-space:nowrap}.rp-cofirst span{display:none}.rp-cofirst .rp-coshort{display:inline}}
.rp-who{flex-wrap:nowrap;width:max-content;margin-right:0}
.rp-whomore{color:var(--ink-3)}
.rp-coshare{display:inline-flex;align-items:center;gap:6px;margin-left:auto}
.rp-coshare .rp-seg{margin:0}
@media (max-width: 760px),(max-height: 500px) and (hover: none){#${PANEL_ID} .rp-coshare{display:none}} /* set once, from a computer */
.rp-conote{margin:auto;padding:30px;display:flex;flex-direction:column;align-items:center;gap:8px;text-align:center;font-size:14px;color:var(--ink-2)}
.rp-conote b{font-size:16px;color:var(--ink)}
.rp-team thead small{font-size:11px;font-weight:400}
.rp-tmhint{max-width:340px;margin-bottom:8px}
.rp-tmpick{cursor:default;gap:4px;padding:3px 8px;background:var(--sheet);user-select:none}
.rp-tmpick label{display:flex;align-items:center;gap:8px;flex:1;padding:4px;cursor:pointer}
.rp-tmgrip{border:none;background:none;color:var(--ink-3);font-size:15px;line-height:1;padding:5px 4px;border-radius:5px;cursor:grab;touch-action:none;visibility:hidden}
.rp-tmpick.rp-on .rp-tmgrip{visibility:visible}
.rp-tmpick.rp-on + .rp-tmpick:not(.rp-on){margin-top:6px;border-top:1px solid var(--rule);border-radius:0}
.rp-tmdrag{box-shadow:0 4px 14px rgba(28,34,48,.18);position:relative;z-index:1}
.rp-tmdrag .rp-tmgrip{cursor:grabbing}
.rp-whosep{width:1px;margin:5px 4px;background:var(--rule)}
.rp-teamwrap{flex:1;min-width:0;padding:14px 22px 22px}
.rp-tmbar{display:flex;align-items:center;gap:10px;margin-bottom:12px}
.rp-team{width:100%;min-width:860px;border-collapse:separate;border-spacing:0;table-layout:fixed;background:var(--sheet);border:1px solid var(--rule);border-radius:10px;overflow:hidden}
.rp-team th{width:92px;text-align:left;vertical-align:top;padding:8px 6px}
.rp-team th button{display:block;border:none;background:none;text-align:left;font:inherit;font-size:13px;font-weight:600;color:var(--ink);cursor:pointer;padding:4px 8px;border-radius:8px}
.rp-team th button:hover,.rp-tmcell[data-coday]:hover{background:var(--chip-hover)}
.rp-team th button>span:last-child{display:block;margin-top:4px}
.rp-team tbody>tr>*{border-top:1px solid var(--rule)}
.rp-team tbody td{vertical-align:top;padding:6px;border-left:1px solid var(--rule);height:1px}
.rp-team thead td{padding:9px 12px;color:var(--ink-3);font-size:12px;font-weight:500}
.rp-team thead .rp-act{padding:0 4px;font-size:12px}
.rp-tmcell{display:flex;flex-direction:column;gap:7px;box-sizing:border-box;height:100%;min-height:44px;padding:6px;border-radius:8px}
.rp-tmcell[data-coday]{cursor:pointer}
.rp-tmtask,.rp-tmproj{font-size:13px;line-height:1.35;color:var(--ink);overflow-wrap:anywhere}
.rp-tmtask small,.rp-tmproj small{display:block;font-size:11.5px;font-weight:400;color:var(--ink-3)}
.rp-tmdone>span{color:var(--ink-3);text-decoration:line-through}
.rp-tmproj{display:flex;gap:6px;font-weight:600}
.rp-tmproj .rp-ico{width:14px;height:14px;flex:none;margin-top:2px;fill:none;stroke:var(--accent);stroke-width:1.8;stroke-linejoin:round;stroke-linecap:round}
.rp-tmother{font-weight:400;color:var(--ink-3)}
.rp-tmest{margin-top:auto;padding-top:2px;text-align:right;font-size:11.5px;font-weight:500;color:var(--ink-3);font-variant-numeric:tabular-nums}
.rp-tmnow{background:var(--accent-soft)}
.rp-htight .rp-who .rp-pill:not(.rp-on)>span:not(.rp-av){display:none}
.rp-who .rp-pill{white-space:nowrap}
.rp-who .rp-pill{display:inline-flex;align-items:center;gap:6px}
.rp-avline{display:inline-flex;align-items:center;gap:6px}
.rp-people{display:flex;flex-wrap:wrap;align-items:center;gap:4px 14px}
.rp-people .rp-avline{white-space:nowrap}
.rp-nrole{font-size:12px!important;color:var(--ink-3)!important}
.rp-nrole:hover{color:var(--accent)!important}
.rp-nrm{color:var(--ink-3)!important;font-size:14px!important}
@media (hover:none){.rp-nrm{padding:9px 11px!important;margin:-9px -8px!important}}
.rp-dim{color:var(--ink-3)}
.rp-prow{align-items:center}
.rp-pname{flex:1}
.rp-prow .rp-seg{margin-right:0}
.rp-pnote{font-size:12px;color:var(--ink-3);line-height:1.4;margin:2px 0 4px}
@media (max-width: 760px),(max-height: 500px) and (hover: none){#${PANEL_ID} .rp-rail{display:none}} /* phones: no room beside the day */
@media (max-width: 600px){#${PANEL_ID} .rp-lens .rp-pill{padding:0 8px}}
`);
/* Labs add-on: Roadmaps (switch: labs_roadmaps). Long projects with a deadline and stages you plan by dragging bars.
 *
 * In the graph (plain text, readable without the extension):
 *   [[Book proposal]] #roadmap due [[February 26th, 2027]] #project      a roadmap (#roadmap-archived when archived)
 *       Days:: every day                                                   or weekdays; optional, inherited, also set from the Master list
 *       {{[[TODO]]}} [[Sample chapter]] ~24h due [[January 22nd, 2027]] #milestone    a stage: estimate and due date optional
 *           Starts:: [[December 14th, 2026]]                               when you'll work on it; or: after [[Chapter outline]] at 75%
 *           Ends:: [[January 15th, 2027]]                                  separate from its due date; without it, the due date
 *       Changes::                                                          last, collapsed: a log of changes, newest first
 *           Dec 7, 2026 · Sample chapter moved to Dec 14 → Jan 22
 * A stage with no Starts:: begins when the one above it ends ("Starts:: not planned" keeps it off the timeline). */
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
  } else await createBlock(uid, str, name === "Ends" && childrenOf(uid)[0]?.string.startsWith("Starts::") ? 1 : 0); // Ends goes under Starts
}
const rmLinks = (s) => [...String(s || "").matchAll(/\[\[((?:[^\[\]]|\[[^\[\]]*\])+)\]\]/g)].map((m) => m[1]);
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
/* Everything about one roadmap. A stage's plan is when you'll work on it, its start and end (its due date is separate); its forecast follows its pace:
 * tasks done against days gone, within the stage (weighted by estimates when all of its tasks have one). */
function roadmapOf(n, snap) {
  snap = snap.full || snap; // a roadmap counts everyone's tasks, whatever the view shows
  snap.rmCache = snap.rmCache || {};
  if (snap.rmCache[n.uid] !== undefined) return snap.rmCache[n.uid];
  const org0 = organize(snap);
  n = (org0.tree && org0.tree.nodes[n.uid]) || n; // the node as the full snapshot sees it (all its tasks)
  if (!rmIsRoadmap(n) && !rmIsArchived(n)) return (snap.rmCache[n.uid] = null);
  const t = today();
  const every = nodeEvery(n);
  const done = doneByNode(snap);
  const kids = n.children.filter((c) => c.type !== "category");
  const stages = kids.map((c) => {
    const sa = rmAttrs(c.uid);
    const open = nodeTasks(c);
    const doneEst = doneUnder(c, done);
    // By estimates only if every task has one; otherwise each task counts the same.
    const weighted = open.every((x) => x.estimate) && doneEst.every((x) => x);
    const openW = weighted ? open.reduce((k, x) => k + (x.estimate || 0), 0) : open.length;
    const doneW = weighted ? doneEst.reduce((k, x) => k + x, 0) : doneEst.length;
    const total = openW + doneW;
    const listed = open.reduce((k, x) => k + (x.estimate || 0), 0) + doneEst.reduce((k, x) => k + x, 0);
    let start = null;
    let after;
    let off = false; // taken off the timeline
    let pct = 1;
    if (sa.starts) {
      const v = sa.starts.value;
      const d = rmLinks(v).map(titleToDate).find(Boolean);
      if (d && !/after/i.test(v)) start = d;
      else if (/after/i.test(v)) {
        after = rmLinks(v)[0];
        const m = v.match(/(\d+)\s*%/);
        if (m) pct = Math.min(100, Math.max(0, +m[1])) / 100;
      } else off = v === RM_OFF;
    }
    const ends = sa.ends ? rmLinks(sa.ends.value).map(titleToDate).find(Boolean) || null : null;
    return {
      node: c, title: c.title, label: c.label, done: !!c.done, open, doneN: doneEst.length, total, progress: c.done ? 1 : total ? doneW / total : 0,
      est: c.estimate || (listed || null), estOwn: c.estimate || null, start, after, off, pct, ends, due: c.due || null, attrs: sa,
    };
  });
  // Plans in order: a stage starts on its date, after the stage it names (at a share of it), or after the stage above.
  stages.forEach((s, i) => {
    const dep = s.after ? stages.slice(0, i).find((x) => x.title.toLowerCase() === s.after.toLowerCase()) || null : !s.start && i ? stages[i - 1] : null;
    s.dep = dep;
    let from = s.start;
    if (!from && !s.off && dep && dep.plan) from = s.after ? addDays(dep.plan.from, Math.round(daysBetween(dep.plan.from, dep.plan.to) * s.pct)) : addDays(dep.plan.to, 1);
    const to = s.ends || s.due; // with no end of its own, it's worked on until it's due
    s.plan = from && to && to >= from ? { from, to } : null;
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
/* Write a stage's plan, when you'll work on it. Its due date is never touched. */
const RM_OFF = "not planned"; // a stage taken off the timeline that would otherwise follow the one above
const rmSetEnd = (s, to) => rmSetAttr(s.node.uid, "Ends", `[[${dayTitle(to)}]]`);
async function rmSetPlan(s, from, to) {
  await rmSetAttr(s.node.uid, "Starts", `[[${dayTitle(from)}]]`);
  await rmSetEnd(s, to);
}
/* A stage that ends when it's due keeps its bar when that due date changes or goes. */
RM_LAB.nodeDue.push(async (n) => {
  const { s } = rmFindStage(n.uid);
  if (s && s.plan && !s.ends) await rmSetEnd(s, s.plan.to);
});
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
  let str = stripEstimate(getString(s.node.uid)).replace(/\s{2,}/g, " ");
  if (mins) {
    const dm = str.match(DUE_STRIP_RE) || str.match(TYPE_TAG_RE);
    str = dm ? str.replace(dm[0], ` ~${estText(mins)}${dm[0]}`) : `${str.trimEnd()} ~${estText(mins)}`;
  }
  await updateBlock(s.node.uid, str.replace(/\s{2,}/g, " "));
}

/* ---- labs: roadmaps (views) ---- */
const rmOnPhone = () => window.matchMedia("(max-width: 760px)").matches;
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
/* The dates a roadmap's timeline has to show. */
const rmDates = (rm) => rm.stages.flatMap((s) => (s.plan ? [s.plan.from, s.fc.to] : []).concat(s.due && !s.done && (s.plan || s.due >= today()) ? [s.due] : []));
/* The months last drawn, while every date still fits in them: a bar you've just dropped stays where you dropped it. */
function rmSteadyAxis(key, dates, a, b) {
  const st = rmState();
  const ax = st.axis;
  if (ax && ax.key === key && dates.every((d) => d >= ax.from && d < ax.to)) return rmAxis(ax.from, addDays(ax.to, -1));
  const now = rmAxis(a, b);
  st.axis = { key, from: now.from, to: addDays(now.from, now.span) };
  return now;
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
/* The part of a bar that runs past the due date turns red. */
function rmPastDue(s, d) {
  const days = daysBetween(d.from, d.to) + 1;
  const ok = s.due && !s.done ? Math.max(0, Math.min(days, daysBetween(d.from, s.due) + 1)) : days;
  return `left:${(ok / days) * 100}%;${ok < days ? "" : "display:none"}`;
}
/* A stage's due date on its row. */
function rmDueMark(s, ax) {
  if (!s.due || s.done || s.due < ax.from || s.due >= addDays(ax.from, ax.span)) return "";
  const apart = !s.plan || s.due < s.plan.from || s.due > s.plan.to; // over the bar, it leaves the bar's end free to grab
  return `<span class="rp-rmdmk ${apart ? "rp-apart" : ""}" style="left:${(ax.x(s.due) + ax.x(addDays(s.due, 1))) / 2}%" title="Due ${md(s.due)}"></span>`;
}
/* One stage's bar: its plan (drag it, or its ends), filled with its progress, and a red tail if its pace runs late. */
const rmBar = (rm, s, ax, color, labelled) => rmBarOnly(rm, s, ax, color, labelled) + rmDueMark(s, ax);
function rmBarOnly(rm, s, ax, color, labelled) {
  if (!s.plan) return `<button class="rp-rmplace" data-rmplace="${esc(s.node.uid)}" style="--c:${color}">Not on the timeline${s.due ? ` (due ${md(s.due)})` : ""} · drag across its dates, or click a week</button>`;
  const L = ax.x(s.plan.from);
  const W = Math.max(0.6, ax.x(addDays(s.plan.to, 1)) - L);
  const per = rmPerWeek(s, rm.every);
  // The text stops before the due date's mark: the name shortens (it's also at the left of the row), its hours stay.
  const mark = rmDueMark(s, ax) ? ((ax.x(s.due) + ax.x(addDays(s.due, 1))) / 2 - L) / W : 0;
  const lab = labelled ? `<em ${mark > 0 ? `class="rp-cut" style="max-width:calc(${(mark * 100).toFixed(2)}% - 18px)"` : ""}><span>${esc(s.label)}</span>${per ? `<span class="rp-rmnoest">&nbsp;· ${rmHw(per)}/wk</span>` : s.est || s.done ? "" : `<span class="rp-rmnoest rp-rmnone">&nbsp;· no time estimated</span>`}</em>` : "";
  const tail = s.fc && s.fc.to > s.plan.to ? `<span class="rp-rmfc rp-late" style="left:${ax.x(addDays(s.plan.to, 1))}%;width:${ax.x(addDays(s.fc.to, 1)) - ax.x(addDays(s.plan.to, 1))}%" title="At this pace: ends ${md(s.fc.to)}"></span>` : "";
  return `<span class="rp-rmpbar ${s.done ? "rp-bdone" : ""}" data-rmbar="${esc(s.node.uid)}" data-rmrm="${esc(rm.node.uid)}" style="left:${L}%;width:${W}%;--c:${color}" aria-label="${esc(`${s.label}: ${md(s.plan.from)} – ${md(s.plan.to)}`)}"><i style="width:${Math.round(s.progress * 100)}%"></i><u style="${rmPastDue(s, s.plan)}"></u><b class="rp-rmgrip rp-gl" data-rmgrip="l"></b><b class="rp-rmgrip rp-gr" data-rmgrip="r"></b>${lab}</span>${tail}`;
}
const rmMissesDue = (s) => !!(s.due && s.fc && !s.done && s.fc.to > s.due);
const rmStatusText = (s) =>
  s.done ? "done" : s.status === "behind" ? `<span class="rp-warntxt">at this pace, ends ${md(s.fc.to)}${rmMissesDue(s) ? `, after it's due (${md(s.due)})` : ""}</span>` : s.plan && s.due && s.plan.to > s.due ? `<span class="rp-warntxt">ends after it's due (${md(s.due)})</span>` : s.pushed ? `<span class="rp-warntxt">pushed ${fmtSpan(s.pushed)} by ${esc(s.dep.label)}</span>` : s.status === "on" ? "on track" : s.status === "unplanned" ? "no dates yet" : "";

/* Phones: the dates beside a stage's name, as its row has no room for them on the bar. */
function rmPhoneDates(s) {
  const late = s.plan && !s.done && (s.status === "behind" || rmMissesDue(s) || (s.due && s.plan.to > s.due));
  return `<small class="rp-rmph ${late ? "rp-warntxt" : ""}">${s.plan ? `${md(s.plan.from)} – ${md(s.plan.to)}` : `no dates yet${s.due ? ` · due ${md(s.due)}` : ""}`}</small>`;
}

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
  const band = `<div class="rp-rmband" data-tabstrip><span class="rp-rmlogo">Roadmaps</span><nav class="rp-rmtabs">${tabs}</nav><span class="rp-cspace"></span>
    ${arch.length ? `<button class="rp-rmtab rp-rmarch ${st.archived && !rm ? "rp-on" : ""}" data-rmarch="1">Archived ${arch.length}</button>` : ""}<button class="rp-rmnew" data-rmact="new">+ New roadmap</button></div>`;
  if (!rm) return `<div class="rp-roadmaps">${band}<div class="rp-scroll rp-rmpad" data-scroll="rm-all">${st.archived ? rmArchived(arch) : rmPortfolio(list, snap)}</div></div>`;
  const sub = `<div class="rp-rmsub">
    <div class="rp-seg rp-rmviews"><button class="rp-pill ${st.view !== "weeks" ? "rp-on" : ""}" data-rmview="timeline">Timeline</button><button class="rp-pill ${st.view === "weeks" ? "rp-on" : ""}" data-rmview="weeks">Weeks</button></div>
    <span class="rp-hint">${st.view === "weeks" ? "Drag a stage's tasks onto the weeks you plan to do them" : "Drag a bar to plan a stage; drag its ends to change its dates"}</span>
    <span class="rp-cspace"></span>
    ${rm.archived ? `<span class="rp-hint">Archived</span>` : ""}
    ${rmApartNote(rm.node.title)}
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
  const dates = list.flatMap((r) => rmDates(r)).concat(list.map((r) => r.deadline).filter(Boolean));
  const a = dates.reduce((m, d) => minDate(m, d), t);
  const b = dates.reduce((m, d) => maxDate(m, d), addDays(t, 60));
  const ax = rmSteadyAxis("all", [a, b], addDays(a, -7), addDays(b, 7));
  const ws0 = weekStartOf(ax.from);
  const weeks = [];
  for (let w = ws0; w < addDays(ax.from, ax.span); w = addDays(w, 7)) weeks.push(w);
  const load = weeks.map(() => list.map(() => 0));
  let rows = "";
  const unplanned = [];
  list.forEach((rm, ri) => {
    const color = rmColor(rm.node, ri);
    rows += `<div class="rp-rmgrow rp-pfhead"><button class="rp-rmcell" data-rmsel="${esc(rm.node.uid)}"><b><i style="background:${color}"></i>${rmApartMark(rm.node.title, snap, "span")}${esc(rm.node.label)}${rmBadge(rm.node)}</b><small>${rm.deadline ? `due ${md(rm.deadline)}` : "no deadline"}${rm.behind.length ? ` · <span class="rp-warntxt">${rm.behind.length} behind</span>` : ""}</small></button>
      <div class="rp-rmtrack rp-pfhtrack">${rm.deadline ? `<span class="rp-pfdue" style="left:${ax.x(rm.deadline)}%" title="Deadline">◆ ${md(rm.deadline)}</span>` : ""}</div></div>`;
    for (const s of rm.stages) {
      if (s.done) continue;
      if (!s.plan) unplanned.push({ rm, s });
      rows += `<div class="rp-rmgrow rp-pfrow ${st.pf === s.node.uid ? "rp-sel" : ""} ${s.plan ? "" : "rp-rmnodates"}"><button class="rp-rmcell rp-pfcell" data-rmpf="${esc(s.node.uid)}"><small>${rmApartMark(s.title, snap, "span")}${esc(s.label)}</small>${rmPhoneDates(s)}</button>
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
      <label class="rp-rmcap">Room for <input data-hold data-rmcap value="${cap ? cap / 60 : ""}" placeholder="${tracked ? Math.round(tracked / 60) : "–"}" inputmode="decimal"> h a week</label>
      <small>${cap ? "your number" : tracked ? `what you usually track (all work, last 8 weeks)` : "set how many hours a week roadmaps get"}</small></div>
    <div class="rp-rmtrack rp-ldtrack" style="grid-template-columns:repeat(${weeks.length},1fr)">${usual ? `<div class="rp-ldcap" style="bottom:${22 + (usual / peak) * 56}px"><span>${rmHw(usual)} a week</span></div>` : ""}${cells}</div></div>`;
  const pick = st.pf && list.map((rm) => ({ rm, s: rm.stages.find((x) => x.node.uid === st.pf) })).find((x) => x.s);
  if (st.pf && !pick) st.pf = null;
  const side = pick
    ? `<div class="rp-pfside rp-pfdetail"><div class="rp-pfdhead"><span>${esc(pick.rm.node.label)}</span><button class="rp-pill rp-tiny" data-rmsel="${esc(pick.rm.node.uid)}" data-rmstage="${esc(pick.s.node.uid)}">Open its roadmap →</button><button class="rp-pill rp-icon rp-tiny" data-rmpfclose title="Close">✕</button></div>${rmEditor(pick.rm, pick.s)}</div>`
    : unplanned.length
    ? `<div class="rp-pfside"><div class="rp-colhead">Not on the timeline yet</div>${unplanned
        .map(({ rm, s }) => `<button class="rp-proj rp-pfun" data-rmsel="${esc(rm.node.uid)}" data-rmstage="${esc(s.node.uid)}"><div class="rp-phead">${ICON.flag}<span class="rp-plabel">${esc(s.label)}</span>${s.est ? `<span class="rp-chip">~${fmtDur(s.est)}</span>` : ""}</div><div class="rp-rmresnote">${esc(rm.node.label)} · drag across its row to place it</div></button>`)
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
  const dates = rmDates(rm).concat([rm.deadline].filter(Boolean));
  const a = dates.reduce((m, d) => minDate(m, d), t);
  const b = dates.reduce((m, d) => maxDate(m, d), addDays(t, 45));
  const ax = rmSteadyAxis(rm.node.uid, [a, b], a, addDays(b, 7));
  const rows = rm.stages
    .map((s, i) => {
      const c = rmColor(s.node, i);
      const meta = `${s.est ? `~${fmtDur(s.est)}` : "no estimate"} · ${s.doneN} of ${s.doneN + s.open.length} task${s.doneN + s.open.length === 1 ? "" : "s"} done`;
      const dep = s.after && s.dep ? `starts when ${s.dep.label} is ${s.pct < 1 ? `${Math.round(s.pct * 100)}% ` : ""}done` : !s.start && s.dep ? `after ${s.dep.label}` : "";
      return `<div class="rp-rmgrow ${s === sel ? "rp-sel" : ""} ${s.done ? "rp-rmdone" : ""} ${s.plan ? "" : "rp-rmnodates"}">
        <button class="rp-rmcell" data-rmstage="${esc(s.node.uid)}"><b><i style="background:${c}"></i>${rmApartMark(s.title, snap, "span")}${esc(s.label)}${rmBadge(s.node)}</b><small>${esc(meta)}</small><small class="rp-rmdep">${esc(dep) || "&nbsp;"}</small>${rmPhoneDates(s)}</button>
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
    <div class="rp-rmlegend"><span><i class="rp-rmpbar" style="--c:var(--accent);position:static;display:inline-block;width:26px;height:10px"></i>the plan: drag it, or drag its ends; click it and press Delete to take it off</span><span><i class="rp-rmfc rp-late" style="position:static;display:inline-block;width:26px"></i>where its pace is heading</span>${rm.stages.some((s) => s.due && !s.done) ? `<span><span class="rp-warntxt">◆</span> due</span>` : ""}<span>Fill is tasks done.</span></div></section>`;
  return `${kpis}<div class="rp-stgrid"><div class="rp-stmain">${gantt}</div><div class="rp-stside">${sel ? rmEditor(rm, sel) : ""}${rmLog(rm)}</div></div>`;
}
function rmEditor(rm, s) {
  const i = rm.stages.indexOf(s);
  const earlier = rm.stages.slice(0, i);
  const startsVal = s.after ? s.after : s.start || s.off ? "date" : "";
  const bar = (p, cls) => `<i class="rp-rmmeter"><b class="${cls || ""}" style="width:${Math.round(p * 100)}%"></b></i>`;
  const going =
    s.plan && s.daysAll && !s.done
      ? `<div class="rp-colhead" style="margin:12px 16px 6px">How it's going</div>
      <div class="rp-rmgoing"><span>Days</span><span>${bar(s.daysGone / s.daysAll)} ${s.daysGone} of ${s.daysAll} ${rm.every ? "days" : "workdays"}</span>
      <span>Tasks</span><span>${bar(s.progress, s.status === "behind" ? "rp-bad" : "")} ${s.doneN} of ${s.doneN + s.open.length} done</span></div>
      ${s.status === "behind" ? `<p class="rp-rmexplain">${s.stalled ? "No tasks done yet" : `${Math.round(s.progress * 100)}% of its tasks done in ${Math.round((s.daysGone / s.daysAll) * 100)}% of its days`}. At this pace it ends <b>${md(s.fc.to)}</b>, ${fmtSpan(daysBetween(s.plan.to, s.fc.to))} after its plan${rm.stages.some((x) => x.dep === s) ? `, and what follows it moves too` : ""}.${rmMissesDue(s) ? ` <span class="rp-warntxt">That's after it's due (${md(s.due)}).</span>` : ""}</p>
      <div class="rp-rmopts"><button class="rp-pill" data-rmkeep="${esc(s.node.uid)}">Keep the dates: I'll give it more time</button><button class="rp-pill" data-rmmove="${esc(s.node.uid)}">Move its end to ${md(s.fc.to)}${rm.stages.some((x) => x.dep === s) ? " (and what follows)" : ""}</button></div>` : ""}`
      : "";
  return `<section class="rp-stcard rp-rmed"><div class="rp-sthead"><h2>${esc(s.label)}</h2><span class="${s.status === "behind" ? "rp-warntxt" : ""}">${s.status === "behind" ? "behind" : "stage"}</span></div>
    <div class="rp-rmform">
      <label>Time</label><span class="rp-rmestf"><span><input class="rp-date rp-rmhrs" data-hold data-rmest="${esc(s.node.uid)}" value="${s.estOwn ? +(s.estOwn / 60).toFixed(1) : ""}" placeholder="${s.est ? +(s.est / 60).toFixed(1) : "–"}" inputmode="decimal"> hours</span><small>Optional: how long the whole stage takes.${s.estOwn ? "" : s.est ? " Empty: its tasks' estimates add up to this." : ""}</small></span>
      <label>Starts</label><span><select class="rp-select" data-rmstarts="${esc(s.node.uid)}">
        <option value="date" ${startsVal === "date" ? "selected" : ""}>on its date (drag the bar)</option>
        ${i ? `<option value="" ${startsVal === "" ? "selected" : ""}>after the stage above</option>` : ""}
        ${earlier.map((x) => `<option value="${esc(x.title)}" ${s.after && s.after.toLowerCase() === x.title.toLowerCase() ? "selected" : ""}>when ${esc(x.label)} is…</option>`).join("")}
      </select>${s.after ? ` <select class="rp-select" data-rmpct="${esc(s.node.uid)}">${[100, 75, 50, 25].map((p) => `<option value="${p}" ${Math.round(s.pct * 100) === p ? "selected" : ""}>${p}% done</option>`).join("")}</select>` : ""}</span>
      <label>Plan</label><span>${s.plan ? `${md(s.plan.from)} → ${md(s.plan.to)}${rmApartNote(s.title)}` : "not on the timeline yet"}</span>
      <label>Due</label><span><button class="rp-pill rp-tiny" data-rmdue="${esc(s.node.uid)}">${s.due ? md(s.due) : "Set a due date"}</button></span>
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
  // Click a stage to see its tasks; drag it to plan all of it for one week. (Not a <button>: Firefox won't drag those.)
  const tabs = live.map((s) => `<div role="button" tabindex="0" class="rp-pill ${s === sel ? "rp-on" : ""}" draggable="true" data-project="${esc(s.title)}" data-rmstage="${esc(s.node.uid)}">${esc(s.label)}</div>`).join("");
  const tasks = sel.open.map((x) => card(x.uid, snap, { compact: true, actions: ["open"], dim: covered || keys.has(x.uid) })).join("");
  const left = `<div class="rp-left rp-rmleft">
    <div class="rp-colhead">Stage</div><div class="rp-rmstagepick">${tabs}</div>
    <div class="rp-rmpickhint">Fits in one week? Drag the stage itself.</div>
    <div class="rp-rmsum">${sel.plan ? `<b>${md(sel.plan.from)} → ${md(sel.plan.to)}</b>${rmApartNote(sel.title)}` : "<b>Not on the timeline yet</b>"}${sel.est ? ` · ~${fmtDur(sel.est)}` : ""} · ${sel.doneN} of ${sel.doneN + sel.open.length} tasks done</div>
    <div class="rp-scroll" data-scroll="rm-left">
      <div class="rp-colhead">Its tasks</div>${tasks || `<div class="rp-empty">No open tasks yet.</div>`}
      <button class="rp-pill rp-tiny rp-rmmaster" data-rmopen="${esc(sel.node.uid)}">View tasks in Master list</button>
      <textarea rows="1" class="rp-add rp-rmaddtask" data-rmtask="${esc(sel.node.uid)}" placeholder="Add a task to this stage… (Enter)"></textarea>
    </div></div>`;
  // The stage's weeks, with how much of it each one has. Month plans show as the pinned bar (no column: the stage's
  // tasks take that side).
  const row = (ws) => {
    const mine = pool(snap, weekTitle(ws)).filter((e) => (e.project && e.project.toLowerCase() === sel.title.toLowerCase()) || (e.taskUid && sel.open.some((x) => x.uid === e.taskUid)));
    const info = `<div class="rp-gsmall rp-rmgut">${mine.some((e) => e.project) ? "<b>all of it</b>" : `<b>${mine.length}</b> of its tasks`}</div>`;
    return weekRow(ws, snap).replace(`<button class="rp-pill rp-tiny" data-days=`, `${info}<button class="rp-pill rp-tiny" data-days=`);
  };
  // Roadmap work wears the roadmap's cream and amber here, so this never reads as the regular Weeks; the rest of each
  // week's plan stays quiet behind it.
  const titles = [], walk = (n) => { titles.push(n.title); n.children.forEach(walk); };
  walk(rm.node);
  // Graph text inside a selector: CSS.escape keeps quotes, newlines and "</style>" from breaking out (and still matches).
  const q = (v) => `"${window.CSS.escape(String(v))}"`;
  const mineSel = [...nodeTasks(rm.node).map((x) => `[data-task=${q(x.uid)}]`), ...titles.map((x) => `[data-project=${q(x)}]:not(.rp-pill),.rp-mchip[title=${q(x)}]`)].join(",");
  const style = `<style>#${PANEL_ID} .rp-rmweeks :is(${mineSel}){background:var(--rm-soft);border-color:var(--rm-line)}
    #${PANEL_ID} .rp-rmweeks .rp-tasks > :is(.rp-card,.rp-proj):not(:is(${mineSel})){opacity:.5}
    #${PANEL_ID} .rp-rmweeks .rp-tasks > :is(.rp-card,.rp-proj):not(:is(${mineSel})):hover{opacity:1}</style>`;
  return `${style}<div class="rp-cols rp-rmweeks">${left}
    <div class="rp-right rp-weeks rp-scroll" data-scroll="rm-weeks-${esc(sel.node.uid)}">
      ${weeksHead(t, `${esc(sel.label)}: its weeks`)}
      ${weeksBody(weeks, snap, row)}</div></div>`;
}

/* ---- labs: roadmaps (dates and plans that disagree) ----
 * A stage has dates here, and can also be on your month and week plans. When one of those plans falls completely outside
 * its dates, a "!" shows beside its name, and a change that pulls them apart asks what to do. It's worked out from your
 * own plans each time, never stored; only "Keep both" is remembered (setting "rmKept"), which turns the "!" gray. */

/* What has dates, by title: each stage that isn't done, and each roadmap as a whole (its first stage to its last).
 * until: a stage that's running late can still be planned up to where its pace has it ending. */
function rmDated(snap) {
  snap = snap.full || snap;
  if (snap.rmDated) return snap.rmDated;
  const out = (snap.rmDated = new Map());
  const org = organize(snap);
  const rms = Object.values(org.tree ? org.tree.nodes : {}).filter((n) => rmIsRoadmap(n) && !n.done).map((n) => roadmapOf(n, snap));
  const add = (node, d) => out.has(node.title.toLowerCase()) || out.set(node.title.toLowerCase(), { node, ...d });
  for (const rm of rms) for (const s of rm.stages) if (s.plan && !s.done) add(s.node, { rm, s, move: [s], from: s.plan.from, to: s.plan.to, until: maxDate(s.plan.to, s.fc.to) });
  for (const rm of rms) {
    const all = rm.stages.filter((s) => s.plan);
    const move = all.filter((s) => !s.done);
    if (!move.length) continue;
    const to = all.map((s) => s.plan.to).reduce(maxDate);
    add(rm.node, { rm, move, from: all.map((s) => s.plan.from).reduce(minDate), to, until: maxDate(to, rm.end) });
  }
  return out;
}
/* The month and week plans each project and milestone is on, from this week and month on: title -> [{uid, key, hours}]. */
function rmPlans(snap) {
  if (snap.rmPlans) return snap.rmPlans;
  const out = (snap.rmPlans = new Map());
  const t = today();
  for (const key of planKeys(planYears())) {
    if (keyEnd(key) < t) continue;
    for (const e of pool(snap, key)) {
      if (!e.project) continue;
      const k = e.project.toLowerCase();
      out.set(k, [...(out.get(k) || []), { uid: e.uid, key, hours: e.hours }]);
    }
  }
  for (const l of out.values()) l.sort((a, b) => keyStart(a.key) - keyStart(b.key));
  return out;
}
const rmOutside = (key, d) => keyEnd(key) < d.from || keyStart(key) > d.until;
/* The plans that fall outside something's dates, or null. dates: other dates to try. Someone else's plan is theirs to fix. */
function rmApart(title, snap, dates) {
  const d0 = planUntagged() && rmDated(snap).get(String(title).toLowerCase());
  if (!d0 && !dates) return null;
  const d = { ...d0, ...dates };
  const plans = rmPlans(snap).get(String(title).toLowerCase()) || [];
  const off = plans.filter((p) => rmOutside(p.key, d));
  if (!off.length) return null;
  const kept = (setting("rmKept", {}) || {})[d.node?.uid];
  return { title, d, plans, off, kept: !!kept && kept.dates === `${ymd(d.from)} ${ymd(d.to)}` && off.every((p) => kept.keys.includes(p.key)) };
}
const rmRange = (a, b) => (monthKey(a) === monthKey(b) ? `${md(a)}${sameDay(a, b) ? "" : ` – ${b.getDate()}`}` : `${md(a)} – ${md(b)}`);
const rmKeyName = (key) => (isMonthPool(key) ? MONTHS[keyStart(key).getMonth()] : `week ${weekNum(keyStart(key))}`);
const rmKeyNames = (keys) => {
  const n = [...new Set(keys)].sort((a, b) => keyStart(a) - keyStart(b)).map(rmKeyName);
  return n.length > 1 ? `${n.slice(0, -1).join(", ")} and ${n[n.length - 1]}` : n[0] || "";
};
function rmApartMark(title, snap, tag = "button") {
  const a = rmApart(title, snap);
  return a ? `<${tag} ${tag === "button" ? "" : `role="button"`} class="rp-mism ${a.kept ? "rp-kept" : ""}" data-rmapart="${esc(title)}" title="${esc(`Planned for ${rmKeyNames(a.off.map((p) => p.key))}, but its dates are ${rmRange(a.d.from, a.d.to)}`)}" aria-label="Its plan and dates don't match">!</${tag}>` : "";
}
/* The same with what it's planned for, where there's room (a stage's details). */
function rmApartNote(title) {
  const a = rmApart(title, snapshot());
  return a ? ` <span class="rp-apnote">${rmApartMark(title, snapshot())} planned for ${rmKeyNames(a.off.map((p) => p.key))}</span>` : "";
}
RM_LAB.planMark.push((n, snap, card) => {
  const mark = rmApartMark(n.title, snap);
  if (!mark || !card || ui.view !== "months") return mark;
  const a = rmApart(n.title, snap);
  return `${mark}<span class="rp-chip rp-apdates ${a.kept ? "rp-kept" : ""}">${rmRange(a.d.from, a.d.to)}</span>`;
});

/* Where plans that are off go so they fit the dates: [{...plan, to: key}], or null when the dates are all in the past.
 * was: the dates before a drag, so a plan moves by as much as the dates did. */
function rmPlanMoves({ d, off }, was) {
  const t = today();
  if (d.until < t) return null;
  const lo = maxDate(d.from, t);
  const months = (x) => x.getFullYear() * 12 + x.getMonth();
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const first = (month) => off.find((p) => isMonthPool(p.key) === month);
  return off.map((p) => {
    const at = keyStart(p.key);
    if (isMonthPool(p.key)) {
      const by = was ? months(d.from) - months(was.from) : months(lo) - months(keyStart(first(true).key));
      const m = clamp(months(at) + by, months(lo), months(d.until));
      return { ...p, to: monthTitle(new Date(Math.floor(m / 12), m % 12, 1)) };
    }
    const by = was ? daysBetween(weekStartOf(was.from), weekStartOf(d.from)) : daysBetween(keyStart(first(false).key), weekStartOf(lo));
    return { ...p, to: weekTitle(new Date(clamp(+addDays(at, by), +weekStartOf(lo), +weekStartOf(d.until)))) };
  });
}
/* How many days to move dates so they start in a month or week: whole weeks, so the days of the week stay the same. */
function rmShiftTo({ from, to }, key) {
  const c0 = keyStart(key);
  const c1 = keyEnd(key);
  if (!isMonthPool(key)) return daysBetween(weekStartOf(from), c0);
  const lo = maxDate(c0, weekStartOf(today()));
  const up = Math.ceil(daysBetween(from, lo) / 7);
  let k = up;
  if (from > c1) {
    k = Math.floor(daysBetween(to, c1) / 7); // moving back: the latest that still ends in it
    if (addDays(from, k * 7) < lo) k = up;
  }
  if (addDays(from, k * 7) > c1) k--;
  return k * 7;
}
/* Move stages by some days. One that starts after another moved stage only needs a new end. */
async function rmShift(d, days) {
  const moved = new Set(d.move);
  for (const x of d.move) {
    const to = addDays(x.plan.to, days);
    if (!x.start && x.dep && moved.has(x.dep)) await rmSetEnd(x, to);
    else await rmSetPlan(x, addDays(x.plan.from, days), to);
  }
  await rmNote(d.rm.node, `${d.node.label} moved to ${shortDate(addDays(d.move.map((x) => x.plan.from).reduce(minDate), days))} → ${shortDate(addDays(d.to, days))}, to match its plan`);
}
/* The dates that would also take in a plan: to the last workday of a later one, or from the first of an earlier one. */
function rmStretch(d, key) {
  const day = (x, by) => {
    while (!isWork(x, d.rm.every)) x = addDays(x, by);
    return x;
  };
  return keyStart(key) > d.to ? { from: d.from, to: day(keyEnd(key), -1) } : { from: day(maxDate(keyStart(key), today()), 1), to: d.to };
}
/* The choices for a mismatch. how: {by: "dates", was, step} (you changed its dates), {by: "plan", key, fromKey, step}
 * (you planned it), or {} (you clicked the "!"). Each says what you'd end up with. */
function rmApartChoices(a, how) {
  const { d, plans, off } = a;
  const keys = plans.map((p) => p.key);
  const names = (ks) => rmKeyNames(ks);
  const end = (ks, x) => ({ text: `${ks.length ? `Planned for ${names(ks)}` : "Not planned"}, ${x ? `dates ${rmRange(x.from, x.to)}` : "no dates"}`, late: x && d.s && d.s.due && x.to > d.s.due ? `after it's due (${md(d.s.due)})` : "" });
  const fix = [];
  if (how.by !== "plan") {
    const moves = rmPlanMoves(a, how.was);
    if (moves) {
      const now = [...keys.filter((k) => !off.some((p) => p.key === k)), ...moves.map((m) => m.to)];
      fix.push({ id: "plan", name: `Move the plan to ${names(moves.map((m) => m.to))}`, ...end(now, d), moves });
    }
  }
  if (how.by !== "dates") {
    const key = how.key || off[0].key;
    const days = rmShiftTo({ from: d.move.map((x) => x.plan.from).reduce(minDate), to: d.move.map((x) => x.plan.to).reduce(maxDate) }, key);
    // A roadmap's finished stages stay where they were.
    const x = d.rm.stages.filter((o) => o.plan && (d.move.includes(o) || (!d.s && o.done))).map((o) => (o.done ? o.plan : { from: addDays(o.plan.from, days), to: addDays(o.plan.to, days) })).reduce((p, o) => ({ from: minDate(p.from, o.from), to: maxDate(p.to, o.to) }));
    if (!plans.some((p) => rmOutside(p.key, { ...x, until: x.to }))) fix.push({ id: "dates", name: `Move the dates to ${rmKeyName(key)}`, ...end(keys, x), days });
    else if (d.s && off.length < plans.length) {
      // It's also on a plan its dates do fit: take in both.
      const y = off.reduce((r, p) => (rmOutside(p.key, { ...r, until: r.to }) ? rmStretch({ ...d, ...r }, p.key) : r), { from: d.from, to: d.to });
      fix.push({ id: "stretch", name: `Stretch the dates to take in ${names(off.map((p) => p.key))}`, ...end(keys, y), dates: y });
    }
  }
  if (how.by === "dates") fix.push({ id: "undo", name: "Undo the drag", ...end(keys, how.was) });
  if (how.by === "plan") {
    const back = [...keys.filter((k) => k !== how.key), ...(how.fromKey ? [how.fromKey] : [])];
    fix.push({ id: "undo", name: how.fromKey ? `Move it back to ${rmKeyName(how.fromKey)}` : `Don't plan it for ${rmKeyName(how.key)}`, ...end(back, d) });
  }
  return { fix, keep: { id: "keep", name: "Keep both", ...end(keys, d) } };
}
function rmApartWhy({ d, off }, how) {
  const plan = rmKeyNames(off.map((p) => p.key));
  const one = isMonthPool(off[0].key) && monthKey(d.from) === monthKey(d.to);
  const where = one ? `in ${MONTHS[d.from.getMonth()]}` : rmRange(d.from, d.to);
  if (how.by === "dates") return `You moved a ${d.node.type} planned for ${plan} to ${one ? "dates " : ""}${where}.`;
  return how.by === "plan" ? `You planned a ${d.node.type} for ${rmKeyName(how.key)}, but its dates are ${where}.` : `This ${d.node.type} is planned for ${plan}, but its dates are ${where}.`;
}
const rmForgetKept = (gone) => {
  const all = Object.entries(setting("rmKept", {}) || {});
  if (all.some(([uid]) => gone(uid))) setSetting("rmKept", Object.fromEntries(all.filter(([uid]) => !gone(uid))));
};
let rmAsking = false;
/* Ask what to do about a mismatch. Resolves to what was picked (undefined: later, and the "!" stays red). */
async function rmAskApart(title, how = {}) {
  const a = !rmAsking && rmApart(title, snapshot());
  if (!a || (how.by === "plan" && !a.off.some((p) => p.key === how.key))) return undefined;
  if (how.by) rmForgetKept((uid) => uid === a.d.node.uid); // you've changed it since you kept both: red again until you say
  const { fix, keep } = rmApartChoices(a, how);
  const all = [...fix, keep];
  const btn = (o, i) => `<button class="rp-apopt ${i === 0 ? "rp-first" : ""}" data-v="${o.id}"><b>${esc(o.name)}</b><span>${esc(o.text)}${o.late ? `, <i class="rp-warntxt">${esc(o.late)}</i>` : ""}</span></button>`;
  const shared = labsOn("collab") && fix.some((o) => o.id === "dates" || o.id === "stretch") ? `<div class="rp-delnote">Changing the dates changes them for everyone.</div>` : "";
  rmAsking = true;
  const v = await modal(
    `<div class="rp-narrow rp-apask"><div class="rp-modal-title">${esc(a.d.node.label)}: plan and dates don't match</div>
     <div>${esc(rmApartWhy(a, how))} <b>How should we resolve this?</b></div>
     <div class="rp-colhead">Resolve the mismatch</div>${fix.map(btn).join("")}${shared}
     <div class="rp-colhead">Leave the mismatch</div>${btn(keep, 1)}
     <div class="rp-row"><span style="flex:1"></span><button data-v="">Decide later</button></div></div>`,
    (bg, done) => {
      bg.querySelectorAll("button[data-v]").forEach((b) => b.addEventListener("click", () => done(b.dataset.v || undefined)));
      setTimeout(() => bg.querySelector(".rp-apopt")?.focus(), 0);
    }
  ).finally(() => (rmAsking = false));
  const o = all.find((x) => x.id === v);
  if (!o) {
    if (how.by) render();
    return undefined;
  }
  if (o.id === "undo") {
    if (undoStack[undoStack.length - 1] === how.step) await undo();
    else toast("Something else has changed since: use Undo at the top.");
  } else if (o.id === "keep") {
    // Only what's still apart stays on the list.
    const dated = rmDated(snapshot());
    const still = new Set([...dated.values()].filter((x) => rmApart(x.node.title, snapshot())).map((x) => x.node.uid));
    rmForgetKept((uid) => !still.has(uid));
    setSetting("rmKept", { ...(setting("rmKept", {}) || {}), [a.d.node.uid]: { dates: `${ymd(a.d.from)} ${ymd(a.d.to)}`, keys: a.off.map((p) => p.key) } });
    render();
  } else {
    await act(async () => {
      if (o.id === "dates") return rmShift(a.d, o.days);
      if (o.id === "stretch") {
        if (!sameDay(o.dates.from, a.d.from)) await rmSetPlan(a.d.s, o.dates.from, o.dates.to);
        else await rmSetEnd(a.d.s, o.dates.to);
        return rmNote(a.d.rm.node, `${a.d.node.label} moved to ${shortDate(o.dates.from)} → ${shortDate(o.dates.to)}, to match its plan`);
      }
      for (const m of o.moves) await place({ project: a.title, hours: m.hours }, { kind: "pool", title: m.to }, { project: a.title, entryUid: m.uid, kind: "pool", poolTitle: m.key });
    }, o.id === "plan" ? "move the plan" : "move the dates");
    // One Undo takes back the change and this together.
    const n = undoStack.length;
    if (how.step && undoStack[n - 2] === how.step) {
      const last = undoStack.pop();
      undoStack[n - 2] = { ...how.step, ops: [...how.step.ops, ...last.ops] };
    }
  }
  return v;
}
RM_LAB.planned.push((title, key, fromKey, step) => rmAskApart(title, { by: "plan", key, fromKey, step }));

/* The Roadmaps tab in the sidebar of Months and Weeks: the stages you'll be working on that month, to drag onto your plan,
 * each with its tasks that aren't planned yet. The tab's number is how many of yours still have some. */
const rmTabMonth = () => ui.planMonth || new Date(ui.date.getFullYear(), ui.date.getMonth(), 1);
function rmTabStages(snap, view) {
  const m0 = rmTabMonth();
  const m1 = new Date(m0.getFullYear(), m0.getMonth() + 1, 0);
  const org = organize(snap);
  const months = view === "months";
  // A task is planned once it's in any plan (in Months, one that's already in a week doesn't need a month). A whole
  // milestone or project counts only for the month it's put on: it may run in others, still to be planned there.
  const any = poolKeys(snap, [...stageTitles("weeks"), ...(months ? stageTitles("months") : [])]);
  const here = poolKeys(snap, [...weekTitlesOfMonth(m0), ...(months ? [monthTitle(m0)] : [])]);
  const whole = (n) => !!n && (here.has(`p:${String(n.title).toLowerCase()}`) || whole(n.parent));
  const inView = new Set(snap.tasks.map((x) => x.uid)); // in Mine, not your teammates' tasks
  const out = [];
  for (const rm of roadmaps(snap))
    for (const s of rm.stages) {
      if (s.done || !s.plan || s.fc.to < m0 || s.plan.from > m1) continue;
      const whose = ADDONS.planNode.reduce((w, f) => w && f(s.node), "yours");
      if (!whose) continue;
      const tasks = s.open.filter((x) => inView.has(x.uid));
      const left = tasks.filter((x) => !any.has(x.uid) && !dayScheduled(snap, x.uid) && !whole(org.nodeOf[x.uid]));
      const placed = whole(s.node) || (tasks.length > 0 && !left.length);
      out.push({ rm, s, left, placed, yours: whose === "yours" && left.some((x) => ADDONS.planTask.every((f) => f(x, snap))) });
    }
  return out;
}
function rmSideTab(snap, view) {
  const m0 = rmTabMonth();
  const to = view === "months" ? "month" : "week";
  // Grouped by roadmap: its name once, then its stages, each with its dates.
  const groups = new Map();
  for (const x of rmTabStages(snap, view)) groups.set(x.rm, [...(groups.get(x.rm) || []), x]);
  const stageRow = ({ s, left, placed }) => `<div class="rp-proj ${placed ? "rp-dim" : ""}" draggable="true" data-project="${esc(s.title)}" title="Drag onto a ${to} to plan the whole ${s.node.type} for it"><div class="rp-phead">${nodeIco(s.node)}${rmApartMark(s.title, snap)}<span class="rp-plabel">${esc(s.label)}<small>${md(s.plan.from)} → ${md(s.plan.to)}${s.status === "behind" ? ` · <span class="rp-warntxt">behind</span>` : ""}</small></span>${rmBadge(s.node)}</div></div>
      ${left.length ? `<div class="rp-rmsidetasks">${left.map((x) => card(x.uid, snap, { compact: true, actions: [to, "open"] })).join("")}</div>` : ""}`;
  const rows = [...groups].map(([rm, list]) => `<div class="rp-rmside"><div class="rp-rmsidehead">${rmApartMark(rm.node.title, snap)}${esc(rm.node.label)}</div>${list.map(stageRow).join("")}</div>`);
  return monthPager("Roadmaps in", m0) + (rows.join("") || `<div class="rp-empty">No roadmap stages run in ${MONTHS[m0.getMonth()]}.</div>`);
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
      <div><b>${esc(rm.node.label)} · ${esc(s.label)}</b> is behind: ${s.stalled ? "no tasks done yet" : `${Math.round(s.progress * 100)}% of its tasks done in ${Math.round((s.daysGone / s.daysAll) * 100)}% of its days`}. At this pace it ends ${md(s.fc.to)} (plan: ${md(s.plan.to)}${rmMissesDue(s) ? `, due: ${md(s.due)}` : ""}).</div>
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
RM_LAB.sideTabs.roadmaps = { label: "Roadmaps", get views() { return labsOn("roadmaps") ? ["months", "weeks"] : []; }, body: rmSideTab, count: (snap, view) => rmTabStages(snap, view).filter((x) => x.yours).length };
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
function rmFindStage(uid, snap = snapshot()) {
  const n = organize(snap).tree?.nodes[uid];
  for (let p = n && n.parent; p; p = p.parent) {
    const rm = roadmapOf(p, snap);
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
let rmDueTied = null; // the stage last dragged, if it was due the day it ended
const rmDueOnPlace = () => setting("rmDueOnPlace", false) === true;
const rmChangeDue = (rm, s, d, was) =>
  act(async () => {
    await setNodeDue(s.node, d);
    await rmNote(rm.node, `${s.label}: ${d ? `due ${shortDate(d)}` : "no due date"}${was ? ` (was ${shortDate(was)})` : ""}`);
  }, "due date");
/* Move a stage's end to its forecast; what follows it (stages after it) moves by the same amount. */
async function rmMoveToForecast(rm, s) {
  const shift = daysBetween(s.plan.to, s.fc.to);
  if (shift <= 0) return;
  await rmSetEnd(s, s.fc.to);
  // Each stage after it moves as far as the point it waits for: "after [[A]] at 50%" by half of what A's end does.
  const follow = new Map([[s, { from: 0, to: shift }]]);
  for (const x of rm.stages)
    if (x !== s && x.plan && x.dep?.plan && follow.has(x.dep)) {
      const d = follow.get(x.dep);
      const long = daysBetween(x.dep.plan.from, x.dep.plan.to);
      const by = x.after ? d.from + Math.round((long + d.to - d.from) * x.pct) - Math.round(long * x.pct) : d.to;
      if (!by) continue;
      follow.set(x, { from: by, to: by });
      if (x.start) await rmSetAttr(x.node.uid, "Starts", `[[${dayTitle(addDays(x.start, by))}]]`);
      await rmSetEnd(x, addDays(x.plan.to, by));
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
    // On a phone its details are below the timeline.
    if (st.view !== "weeks" && rmOnPhone()) document.querySelector(`#${PANEL_ID} .rp-rmed`)?.scrollIntoView({ block: "start", behavior: "smooth" });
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
    setSetting("rmDismissed", ui.rmDismissed);
    act(() => rmNote(rm.node, `${s.label}: kept its dates (its pace pointed to ${shortDate(s.fc.to)})`), "keep the dates");
    return true;
  }
  if ((el = t.closest("[data-rmdue]"))) {
    const { rm, s } = rmFindStage(el.dataset.rmdue);
    if (!s) return true;
    const d = await pickDate(`Due date for “${s.label}”`, true, s.due);
    if (d !== undefined && +(d || 0) !== +(s.due || 0))
      rmChangeDue(rm, s, d, s.due);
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
  const apart = t.closest("[data-rmapart]");
  if (apart) return rmAskApart(apart.dataset.rmapart).then(() => true);
  if (ui.view === "roadmaps" && Date.now() - rmDragged > 300) {
    // All roadmaps: a stage's row or bar opens its details on the right; a click anywhere else closes them.
    const pf = t.closest("[data-rmpf]") || t.closest(".rp-pf [data-rmbar]");
    if (pf) {
      st.pf = pf.dataset.rmpf || pf.dataset.rmbar;
      render();
      // On a phone its details cover the bottom half: bring its row above them.
      if (rmOnPhone()) document.querySelector(`#${PANEL_ID} .rp-pfrow.rp-sel`)?.scrollIntoView({ block: "start", behavior: "smooth" });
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
  if (!t.closest("[data-rmsel],[data-rmview],[data-rmweeks],[data-rmstage],[data-rmopen],[data-rmgo],[data-rmkeep],[data-rmmove],[data-rmdue],[data-rmact],[data-rmarch],[data-rmunarch],[data-rmplace]")) return false;
  // Handled; an error in it still reaches the lab's guard (which turns the lab off) instead of getting lost.
  return rmClick(t).then(() => true);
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
  if (el.matches && el.matches(".rp-rmstagepick [data-rmstage]") && (e.key === "Enter" || e.key === " ")) {
    e.preventDefault();
    el.click();
    return true;
  }
  if (!el.matches || !el.matches("[data-rmtask]") || e.key !== "Enter") return false;
  const { text, notes } = splitNotes(el.value.trim());
  const n = nodeByUid(el.dataset.rmtask);
  if (!text || !n) return true;
  const uid = gen();
  const line = `{{[[TODO]]}} ${text}`;
  addShown(el, { value: el.value, toks: [] }, {
    uid,
    box: `[data-rmtask="${n.uid}"]`,
    before: ".rp-rmmaster",
    html: newCard(uid, line, { notes }, ui.snap || snapshot(), { compact: true }),
    write: async () => {
      await createBlock(await ensurePage(n.title), line, "last", uid);
      return () => addNotes(uid, notes);
    },
  });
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
    if (!(await confirmBox(`Take ${s.label} off the timeline?`, "Remove plan", `Its start and end come off; its ${s.due ? "due date and " : ""}tasks stay. Undo brings them back.${more}`))) return;
    act(async () => {
      await rmSetAttr(s.node.uid, "Ends", null);
      await rmSetAttr(s.node.uid, "Starts", s.due && rm.stages.indexOf(s) ? RM_OFF : null); // else it would run from the stage above to its due date
      await rmNote(rm.node, `${s.label} taken off the timeline`);
    }, "remove stage plan");
  })();
  return true;
});

/* Dragging bars: the body moves a stage, an end changes one date. On an empty row, dragging draws the bar. */
/* Follows the mouse until it's let go. at(x) runs on every move, paint() once a frame, and drop(moved) at the end returns
 * true if it saves (which redraws). Redraws wait meanwhile, so the bar isn't replaced under the mouse. */
function rmTrackMouse(e, cursor, { at, paint, drop }) {
  let raf = 0;
  let cover = null;
  ui.barDrag = true;
  const move = (ev) => {
    if (!(ev.buttons & 1)) return up(); // let go outside the window
    if (!cover) {
      if (Math.abs(ev.clientX - e.clientX) < 3) return;
      // Keeps the cursor while dragging. (A class on the body would restyle all of Roam's page, which is slow.)
      cover = document.createElement("div");
      cover.style.cssText = `position:fixed;inset:0;z-index:100000;cursor:${cursor}`;
      document.getElementById(PANEL_ID)?.appendChild(cover);
    }
    at(ev.clientX);
    if (!raf) raf = requestAnimationFrame(() => ((raf = 0), paint()));
  };
  const up = () => {
    document.removeEventListener("mousemove", move, true);
    document.removeEventListener("mouseup", up, true);
    if (raf) cancelAnimationFrame(raf);
    cover?.remove();
    ui.barDrag = false;
    const held = ui.heldRender;
    ui.heldRender = false;
    if (cover) rmDragged = Date.now();
    if (!drop(!!cover) && held) render();
  };
  document.addEventListener("mousemove", move, true);
  document.addEventListener("mouseup", up, true);
}
const rmDay = (d) => `${WEEKDAYS[d.getDay()].slice(0, 3)} ${md(d)}`;
function rmTipHtml(rm, s, d) {
  const weeks = Math.max(1, Math.round(wdCount(d.from, d.to, rm.every) / (rm.every ? 7 : 5)));
  const per = s.est ? s.est / Math.max(1, wdCount(d.from, d.to, rm.every) / (rm.every ? 7 : 5)) : 0;
  return `${rmDay(d.from)} → ${rmDay(d.to)}${per ? `<br><small>${fmtDur(s.est)} over ${weeks} week${weeks === 1 ? "" : "s"} ≈ ${rmHw(per)} a week</small>` : ""}`;
}
function rmMouseDown(e) {
  if (e.button !== 0 || !labsOn("roadmaps")) return;
  const hit = e.target.closest("[data-rmplace],[data-rmbar]");
  const track = hit && hit.closest("[data-rma]");
  if (!track) return;
  // As drawn: reading the graph again here would hold up the start of the drag.
  const { rm, s } = rmFindStage(hit.dataset.rmplace || hit.dataset.rmbar, ui.snap || snapshot());
  if (!s) return;
  if (hit.dataset.rmplace) rmDrawBar(e, hit, track, rm, s);
  else if (s.plan) rmDragBar(e, hit, track, rm, s);
}
/* An empty row: where you press is one end and where you let go is the other, in either direction. The ends snap to the
 * line between two days. A plain click starts the stage at the beginning of that week. */
function rmDrawBar(e, place, track, rm, s) {
  e.preventDefault();
  const r = track.getBoundingClientRect();
  const span = +track.dataset.rmspan;
  const start = ax0(track);
  const dayAt = (x) => Math.max(0, Math.min(span, ((x - r.left) / Math.max(1, r.width)) * span)); // in days from the track's start
  const p0 = Math.min(span - 1, Math.round(dayAt(e.clientX)));
  let p1 = p0;
  const dates = () => ({ from: addDays(start, Math.min(p0, p1)), to: addDays(start, Math.max(p0 + (p1 < p0 ? 0 : 1), p1) - 1) });
  const bar = document.createElement("span");
  bar.className = "rp-rmpbar rp-drag";
  bar.style.setProperty("--c", place.style.getPropertyValue("--c"));
  bar.innerHTML = `<u></u><em>${esc(s.label)}</em>`;
  const tip = document.createElement("span");
  tip.className = "rp-rmtip";
  const show = (d) => {
    const left = daysBetween(start, d.from);
    const days = daysBetween(d.from, d.to) + 1;
    bar.style.left = `${(left / span) * 100}%`;
    bar.style.width = `${(days / span) * 100}%`;
    bar.querySelector("u").style.cssText = rmPastDue(s, d);
    tip.style.left = `${((left + days / 2) / span) * 100}%`;
  };
  const paint = () => {
    const d = dates();
    show(d);
    tip.innerHTML = rmTipHtml(rm, s, d);
  };
  show(dates());
  tip.textContent = rmDay(addDays(start, p0));
  place.classList.add("rp-placing");
  track.append(bar, tip);
  rmTrackMouse(e, "ew-resize", {
    at: (x) => (p1 = Math.round(dayAt(x))),
    paint,
    drop: (moved) => {
      rmDragged = Date.now();
      tip.remove();
      let d = dates();
      if (!moved) {
        const from = maxDate(start, weekStartOf(addDays(start, Math.min(span - 1, Math.floor(dayAt(e.clientX))))));
        const len = s.est ? Math.max(5, Math.ceil(s.est / 60 / 2)) : 14; // a guess: ~2h a day, at least a week
        const to = addDays(from, len - 1);
        d = { from, to: s.due && s.due >= from ? minDate(s.due, to) : to };
      }
      show(d);
      const st = rmState();
      if (st.sel) st.stage = s.node.uid;
      // A due date it already has is left alone. Otherwise its end can be its due date too: offered, or set if that's your setting.
      const due = !s.due && rmDueOnPlace();
      const clash = rmApart(s.title, ui.snap || snapshot(), { ...d, until: d.to });
      const say = () => {
        if (due) offer(`${s.label} ends and is due ${md(d.to)}`, "Remove due date", () => rmChangeDue(rm, s, null, d.to));
        else if (!s.due) offer(`${s.label} ends ${md(d.to)}`, "Set as due date", () => rmChangeDue(rm, s, d.to, null));
      };
      if (!clash) say();
      const o = {};
      const saved = act(async () => {
        await rmSetPlan(s, d.from, d.to);
        if (due) await setNodeDue(s.node, d.to);
        await rmNote(rm.node, `${s.label} placed on ${shortDate(d.from)} → ${shortDate(d.to)}${due ? ", its due date too" : ""}`);
      }, "place stage", o);
      rmAfterDates(saved, o, s, null, clash && say);
      return true;
    },
  });
}
/* Once new dates are written (saved, with its undo step in o): ask if they've left a plan behind, then say what was held back for it (about its due date). */
function rmAfterDates(saved, o, s, was, say) {
  saved
    .then(() => o.step && rmAskApart(s.title, { by: "dates", was, step: o.step }))
    .then((v) => say && v !== "undo" && say())
    .catch((e) => labFail(RM_LAB, e));
}
function rmDragBar(e, bar, track, rm, s) {
  e.preventDefault();
  // The ends are 8px wide grab zones (the grips just show where they are); the rest moves the whole bar.
  const br = bar.getBoundingClientRect();
  const edge = Math.min(8, br.width / 3);
  const grip = e.target.closest("[data-rmgrip]");
  const mode = grip ? grip.dataset.rmgrip : e.clientX - br.left < edge ? "l" : br.right - e.clientX < edge ? "r" : "move";
  const r = track.getBoundingClientRect();
  const span = +track.dataset.rmspan;
  const pxDay = r.width / Math.max(1, span);
  const left0 = br.left - r.left;
  const width0 = br.width;
  const was = { left: bar.style.left, width: bar.style.width };
  let dd = 0;
  let dx = 0;
  const tip = document.createElement("span");
  tip.className = "rp-rmtip";
  bar.classList.add("rp-drag", `rp-drag-${mode}`);
  track.appendChild(tip);
  const dates = () => {
    let from = mode === "r" ? s.plan.from : addDays(s.plan.from, dd);
    let to = mode === "l" ? s.plan.to : addDays(s.plan.to, dd);
    if (to < from) mode === "l" ? (from = to) : (to = from);
    return { from, to };
  };
  // The bar follows the mouse pixel by pixel; the dates snap to whole days.
  const paint = () => {
    let left = left0;
    let width = width0;
    if (mode === "move") {
      left = left0 + dx;
      bar.style.transform = `translateX(${dx}px)`;
    } else if (mode === "l") {
      width = Math.max(pxDay, width0 - dx);
      left = left0 + width0 - width;
      bar.style.left = `${(left / r.width) * 100}%`;
      bar.style.width = `${(width / r.width) * 100}%`;
    } else {
      width = Math.max(pxDay, width0 + dx);
      bar.style.width = `${(width / r.width) * 100}%`;
    }
    tip.style.left = `${left + width / 2}px`;
    const d = dates();
    bar.querySelector("u").style.cssText = rmPastDue(s, d);
    tip.innerHTML = rmTipHtml(rm, s, d);
  };
  paint();
  rmTrackMouse(e, mode === "move" ? "grabbing" : "ew-resize", {
    at: (x) => {
      dx = x - e.clientX;
      dd = Math.round(dx / pxDay);
    },
    paint,
    drop: () => {
      tip.remove();
      bar.classList.remove("rp-drag", `rp-drag-${mode}`);
      bar.style.transform = "";
      Object.assign(bar.style, was);
      bar.querySelector("u").style.cssText = rmPastDue(s, dates());
      if (!dd) return false;
      // Snap to the new dates right away; the graph is written in the background.
      const d = dates();
      bar.style.left = `${(daysBetween(ax0(track), d.from) / span) * 100}%`;
      bar.style.width = `${((daysBetween(d.from, d.to) + 1) / span) * 100}%`;
      // Due the day it ended: offer to move the due date along (still, if you adjust the same bar again).
      const tied = !!s.due && (sameDay(s.due, s.plan.to) || rmDueTied === s.node.uid);
      rmDueTied = tied ? s.node.uid : null;
      let say = () => {};
      if (tied && !sameDay(d.to, s.plan.to) && !sameDay(d.to, s.due)) say = () => offer(`${s.label} now ends ${md(d.to)}`, "Move due date too", () => rmChangeDue(rm, s, d.to, s.due));
      const clash = rmApart(s.title, ui.snap || snapshot(), { ...d, until: d.to });
      if (!clash) say();
      const had = s.plan;
      s.plan = d; // as drawn now, if you drag it again before the redraw
      const o = {};
      const saved = act(async () => {
        // Dragging only the end keeps how the stage starts (a date, or after another stage).
        if (mode === "r") await rmSetEnd(s, d.to);
        else await rmSetPlan(s, d.from, d.to);
        await rmNote(rm.node, `${s.label} moved to ${shortDate(d.from)} → ${shortDate(d.to)}`);
      }, "move stage", o);
      rmAfterDates(saved, o, s, had, clash && say);
      return true;
    },
  });
}
const rmMouseDownGuarded = labGuard(RM_LAB, rmMouseDown);
const ax0 = (track) => parseYmd(track.dataset.rma);
RM_LAB.opened.push(() => (rmState().axis = null)); // each time the planner opens, the timeline fits its dates again
RM_LAB.load.push(() => {
  NODE_QUIET_TAGS.add("roadmap");
  NODE_QUIET_TAGS.add("roadmap-archived");
  document.addEventListener("mousedown", rmMouseDownGuarded, true);
});
RM_LAB.unload.push(() => {
  NODE_QUIET_TAGS.delete("roadmap");
  NODE_QUIET_TAGS.delete("roadmap-archived");
  document.removeEventListener("mousedown", rmMouseDownGuarded, true);
});

RM_LAB.settings.push(
  { id: "rmDueOnPlace", name: "Give stages a due date when you place them", description: "When you put a stage on the timeline, the day it ends also becomes its due date, and a button offers to remove it. Off: it gets no due date, and a button offers to add one. Either way, a due date already assigned is always kept.", action: { type: "switch" } },
  { id: "rmCheck", name: "Check in when a stage falls behind", description: "At the top of Weeks, when a stage's pace has it ending this much past its plan.", action: { type: "select", items: ["A week or more", "3 days or more", "Two weeks or more", "Never"] } },
  { id: "rmCapacity", name: "Hours a week for roadmaps", description: "The line on All roadmaps' Hours a week strip; weeks over it turn red. Empty: what you usually track in a week (all work, last 8 weeks).", action: { type: "input", placeholder: "e.g. 10", onChange: () => setTimeout(render, 0) } }
);

/* ---- labs: roadmaps (styles) ---- */
RM_LAB.css.push(`
.rp-mism{display:inline-flex;align-items:center;justify-content:center;flex:none;width:16px;height:16px;padding:0;margin:0 5px 0 0;border:none;border-radius:50%;background:var(--warn);color:var(--sheet);font:700 11.5px/1 var(--body);cursor:pointer;position:relative;z-index:4;vertical-align:1px}
.rp-mism::before{content:"";position:absolute;inset:-6px} /* easier to hit */
.rp-mism.rp-kept{background:var(--ink-3)}
.rp-phead .rp-mism{margin:0 -2px 0 0}
.rp-rmcell b .rp-mism{margin:0}
.rp-apnote{white-space:nowrap;font-size:12.5px;color:var(--ink-2);margin-left:6px}
.rp-phead:has(.rp-apdates){flex-wrap:wrap;row-gap:0}
.rp-chip.rp-apdates{order:3;flex:0 0 100%;box-sizing:border-box;padding:0 0 0 48px;background:none;color:var(--warn);font-weight:600}
.rp-chip.rp-apdates.rp-kept{color:var(--ink-3)}
.rp-apask .rp-colhead{margin:14px 0 6px}
.rp-modal .rp-apopt{display:block;width:100%;height:auto;box-sizing:border-box;text-align:left;white-space:normal;padding:8px 12px;margin:0 0 6px;border:1px solid var(--rule);border-radius:9px;background:var(--sheet);color:var(--ink);font:400 13.5px/1.4 var(--body);cursor:pointer}
.rp-modal .rp-apopt b{display:block;font-weight:600}
.rp-modal .rp-apopt span{font-size:12.5px;color:var(--ink-3)}
.rp-modal .rp-apopt i{font-style:normal}
.rp-modal .rp-apopt.rp-first{border-color:var(--accent)}
.rp-modal .rp-apopt:hover,.rp-modal .rp-apopt:focus-visible{border-color:var(--accent);background:var(--accent-soft,var(--paper))}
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
.rp-rmstagepick .rp-pill{cursor:grab;user-select:none}
.rp-rmstagepick{display:flex;flex-wrap:wrap;gap:4px;margin-bottom:5px}
.rp-rmpickhint{font-size:11.5px;color:var(--ink-3);margin:0 2px 12px}
.rp-rmstagepick .rp-pill{padding:4px 11px;font-size:12.5px}
.rp-rmstagepick .rp-pill.rp-on{background:var(--rm);border-color:var(--rm);color:#1E1B16}
/* plain text, so it doesn't look like something to drag */
.rp-rmsum{font-size:12px;color:var(--ink-3);line-height:1.5;margin:0 2px 16px}
.rp-rmsum b{color:var(--ink-2);font-weight:600}
.rp-rmaddtask{margin:4px 0 14px}
/* sidebar tab and check-in */
.rp-rmside{margin-bottom:18px;padding-left:10px;border-left:3px solid var(--rm)}
.rp-rmsidehead{font-size:13px;font-weight:650;padding:2px 0 6px}
.rp-rmside .rp-plabel small{display:block;font-size:11.5px;font-weight:400;color:var(--ink-3)}
.rp-rmsidetasks{margin:0 0 8px 12px}
.rp-rmcheck{margin:0 0 12px;padding:10px 14px;border-radius:10px;background:var(--rm-soft);border:1px solid var(--rm);font-size:13px;line-height:1.5;display:flex;flex-direction:column;gap:6px}
.rp-rmcheck .rp-colhead{color:var(--rm);margin:0}
.rp-rmcheck .rp-row{margin:2px 0 0}
.rp-rmresnote{font-size:11.5px;color:var(--ink-3);padding:0 10px 8px 34px}
.rp-rmgut{margin:6px 0;line-height:1.45;letter-spacing:.04em;text-transform:none;font-weight:500;font-size:11px}
.rp-rmgut b{color:var(--rm);font-weight:700}
/* bars you drag */
.rp-rmpbar{position:absolute;top:13px;height:16px;border-radius:5px;background:color-mix(in srgb,var(--c) 26%,var(--sheet));box-shadow:inset 0 0 0 1.5px var(--c);cursor:grab;user-select:none}
.rp-rmpbar>i{display:block;height:100%;border-radius:5px 0 0 5px;background:var(--c);opacity:.85;pointer-events:none}
.rp-rmpbar>u{position:absolute;top:0;bottom:0;right:0;border-radius:0 5px 5px 0;background:color-mix(in srgb,var(--warn) 30%,var(--sheet));box-shadow:inset 0 0 0 1.5px var(--warn);pointer-events:none}
.rp-rmpbar.rp-bdone{opacity:.45}
/* the due date, centered on the bar */
.rp-rmdmk{position:absolute;top:21px;width:8px;height:8px;margin:-4px 0 0 -4px;transform:rotate(45deg);background:var(--warn);box-shadow:0 0 0 1.5px var(--sheet);z-index:3;pointer-events:none}
.rp-rmdmk.rp-apart{pointer-events:auto;cursor:default}
.rp-pftrack .rp-rmdmk{top:15px}
.rp-rmgrip{position:absolute;top:0;bottom:0;width:8px;opacity:0;cursor:ew-resize;z-index:1}
.rp-rmgrip::after{content:"";position:absolute;top:3px;bottom:3px;left:2px;width:4px;border-radius:2px;background:var(--sheet);box-shadow:0 0 0 1px var(--c)}
.rp-gl{left:0}.rp-gr{right:0}
.rp-rmpbar:hover .rp-rmgrip,.rp-rmpbar.rp-drag .rp-rmgrip{opacity:1}
.rp-rmpbar.rp-drag{box-shadow:inset 0 0 0 1.5px var(--c),0 2px 4px rgba(28,34,48,.18),0 1px 1px rgba(28,34,48,.12);cursor:grabbing;z-index:2}
.rp-rmpbar>em.rp-cut{overflow:hidden}
.rp-rmpbar>em.rp-cut>span{flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis}
.rp-rmpbar>em.rp-cut>.rp-rmnoest{flex-shrink:0}
.rp-rmpbar>em.rp-cut>.rp-rmnone{flex:1 1 0}
.rp-rmpbar>em{position:absolute;left:8px;top:0;bottom:0;display:flex;align-items:center;font-style:normal;font-size:11px;font-weight:600;color:var(--ink);white-space:nowrap;pointer-events:none;text-shadow:0 0 3px var(--sheet),0 0 3px var(--sheet)}
.rp-rmfc{position:absolute;top:20px;height:0;border-top:2px dashed var(--warn)}
.rp-rmfc::after{content:"";position:absolute;right:-4px;top:-5px;width:8px;height:8px;border-radius:50%;background:var(--warn)}
.rp-rmtip{position:absolute;top:-34px;transform:translateX(-50%);background:var(--ink);color:var(--paper);font-size:11.5px;line-height:1.3;padding:5px 9px;border-radius:6px;white-space:nowrap;z-index:5;text-align:center;pointer-events:none}
.rp-rmtip small{opacity:.75;font-size:10.5px}
.rp-rmplace{position:absolute;left:0;right:0;top:8px;bottom:8px;border:1.5px dashed var(--rule);border-radius:6px;background:none;color:var(--ink-3);font:inherit;font-size:11.5px;cursor:crosshair;text-align:left;padding:0 10px}
.rp-rmplace:hover{border-color:var(--rm);color:var(--rm)}
.rp-rmplace.rp-placing{color:transparent}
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
/* Phones: for looking, not for dragging. Each stage's name and dates sit above its bar, so the timeline gets the full width;
 * tap a stage for its details. */
.rp-rmph{display:none}
@media (max-width: 760px){
  #${PANEL_ID} .rp-rmband{gap:4px;padding:0 12px;overflow-x:auto;scrollbar-width:none}
  #${PANEL_ID} .rp-rmband > *{flex:none}
  #${PANEL_ID} .rp-rmlogo,#${PANEL_ID} .rp-rmband .rp-cspace{display:none}
  #${PANEL_ID} .rp-rmtabs{overflow:visible}
  #${PANEL_ID} .rp-rmsub{padding:8px 12px;gap:5px;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none}
  #${PANEL_ID} .rp-rmsub .rp-pill{flex:none;padding:0 9px;height:32px;font-size:13px;white-space:nowrap}
  #${PANEL_ID} .rp-rmviews{flex:none}
  #${PANEL_ID} .rp-rmsub .rp-hint,#${PANEL_ID} .rp-rmlegend,#${PANEL_ID} .rp-rmpickhint{display:none}
  #${PANEL_ID} .rp-rmviews .rp-pill{min-width:0}
  #${PANEL_ID} .rp-rmpad{padding:12px}
  #${PANEL_ID} .rp-rmgrow{grid-template-columns:minmax(0,1fr);border-bottom:none}
  #${PANEL_ID} .rp-rmtrack,#${PANEL_ID} .rp-rmghead .rp-rmtrack{margin:0 12px;pointer-events:none}
  #${PANEL_ID} .rp-rmlines{left:12px;right:12px}
  /* months stand out from weeks: here the bars have no names or dates on them to go by */
  #${PANEL_ID} .rp-rmlines i:not(.rp-rmwk),#${PANEL_ID} .rp-rmaxis > span{border-left-color:color-mix(in srgb,var(--ink-3) 75%,transparent)}
  #${PANEL_ID} .rp-rmghead{border-bottom:1px solid var(--rule)}
  #${PANEL_ID} .rp-rmghead .rp-rmcell,#${PANEL_ID} .rp-rmcal,#${PANEL_ID} .rp-rmdates,#${PANEL_ID} .rp-rmpbar > em,#${PANEL_ID} .rp-pfhtrack,#${PANEL_ID} .rp-rmnodates .rp-rmtrack,#${PANEL_ID} .rp-rmdep{display:none}
  #${PANEL_ID} .rp-rmaxis{height:36px}
  /* the months stay in view as you scroll */
  #${PANEL_ID} .rp-rmghead{position:sticky;top:-12px;z-index:5;background:var(--sheet);border-radius:10px 10px 0 0}
  #${PANEL_ID} .rp-rmaxis > span{padding-left:4px}
  #${PANEL_ID} .rp-rmaxis > span > em{letter-spacing:.04em}
  /* the names cover the timeline's lines, and tapping a bar is tapping its stage */
  #${PANEL_ID} .rp-rmcell{position:relative;z-index:3;border-right:none;padding:8px 12px 3px;background:var(--sheet)}
  #${PANEL_ID} .rp-rmgrow.rp-sel{z-index:auto}
  #${PANEL_ID} .rp-rmnodates{position:relative;z-index:3;background:var(--sheet)}
  #${PANEL_ID} .rp-rmnodates .rp-rmcell{padding-bottom:8px}
  #${PANEL_ID} .rp-pfrow{margin-top:0;gap:0;scroll-margin-top:36px}
  #${PANEL_ID} .rp-ldcell span{font-size:8px;letter-spacing:-.03em}
  #${PANEL_ID} .rp-rmgrow.rp-sel .rp-rmcell{background:linear-gradient(var(--rm-soft),var(--rm-soft)),var(--sheet)}
  #${PANEL_ID} button.rp-rmcell::after{content:"";position:absolute;inset:0 0 -26px}
  #${PANEL_ID} .rp-pfhead button.rp-rmcell::after,#${PANEL_ID} .rp-rmnodates button.rp-rmcell::after{bottom:0}
  #${PANEL_ID} .rp-rmgrow .rp-rmtrack:not(.rp-ldtrack){min-height:26px}
  #${PANEL_ID} .rp-rmghead .rp-rmtrack{min-height:36px}
  #${PANEL_ID} .rp-rmtrack .rp-rmpbar{top:4px;height:14px}
  #${PANEL_ID} .rp-rmtrack .rp-rmfc,#${PANEL_ID} .rp-rmtrack .rp-rmdmk{top:11px}
  #${PANEL_ID} .rp-rmbuf,#${PANEL_ID} .rp-rmover{top:5px}
  #${PANEL_ID} .rp-rmph{display:block;flex:none}
  #${PANEL_ID} .rp-rmph.rp-warntxt{color:var(--warn)}
  #${PANEL_ID} .rp-pfcell{flex-direction:row;justify-content:space-between;align-items:baseline;gap:10px}
  #${PANEL_ID} .rp-pfcell small:first-child{font-size:13px;color:var(--ink)}
  #${PANEL_ID} .rp-pfhead:not(:first-child){border-top:1px solid var(--rule)}
  /* all roadmaps: a stage's details slide over the bottom; the ones without dates are already in the list */
  #${PANEL_ID} .rp-pfwrap{display:block}
  #${PANEL_ID} .rp-pfwrap:has(.rp-pfdetail){padding-bottom:55vh}
  #${PANEL_ID} .rp-pfside:not(.rp-pfdetail){display:none}
  #${PANEL_ID} .rp-pfside.rp-pfdetail{position:fixed;left:0;right:0;bottom:calc(49px + env(safe-area-inset-bottom));z-index:40;width:auto;max-height:55vh;overflow:auto;box-sizing:border-box;padding:12px;background:var(--paper);border-top:1px solid var(--rule);border-radius:14px 14px 0 0;box-shadow:0 -8px 24px rgba(28,34,48,.16)}
  /* fitting a roadmap into weeks: its tasks, then its weeks, in one scroll */
  #${PANEL_ID} .rp-rmweeks{overflow-y:auto;flex-wrap:nowrap}
  #${PANEL_ID} .rp-rmweeks > *{flex:none;overflow:visible;height:auto}
  #${PANEL_ID} .rp-rmweeks .rp-rmleft{display:block;width:100%;max-width:none;box-sizing:border-box;padding:10px 12px 0;border:none}
  #${PANEL_ID} .rp-rmleft .rp-scroll{overflow:visible;height:auto}
}
/* On its side: names beside the bars as on a computer, but still for looking, and low. */
@media (min-width: 761px) and (max-height: 500px) and (hover: none){
  #${PANEL_ID} .rp-rmband{height:34px;padding:0 12px}
  #${PANEL_ID} .rp-rmlogo,#${PANEL_ID} .rp-rmcal,#${PANEL_ID} .rp-rmsub .rp-hint,#${PANEL_ID} .rp-rmlegend{display:none}
  #${PANEL_ID} .rp-rmsub{padding:4px 12px}
  #${PANEL_ID} .rp-rmpad{padding:8px 12px}
  #${PANEL_ID} .rp-rmaxis,#${PANEL_ID} .rp-rmghead .rp-rmtrack{height:34px;min-height:0}
  #${PANEL_ID} .rp-kpis{grid-template-columns:repeat(4,1fr)}
  #${PANEL_ID} .rp-rmviews .rp-pill{min-width:0}
  #${PANEL_ID} .rp-rmghead{position:sticky;top:-8px;z-index:5;background:var(--sheet);border-radius:10px 10px 0 0}
  #${PANEL_ID} .rp-rmtrack{pointer-events:none}
  #${PANEL_ID} .rp-pfrow{scroll-margin-top:28px}
  #${PANEL_ID} .rp-pfside:not(.rp-pfdetail){display:none}
  #${PANEL_ID} .rp-pfside.rp-pfdetail{width:320px;position:sticky;top:0;max-height:calc(100vh - 100px);overflow:auto}
}
`);

const FONT_CSS = `@font-face{font-family:"Big Shoulders Display";font-style:normal;font-weight:500;font-display:swap;src:url(data:font/woff2;base64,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) format("woff2")}
@font-face{font-family:"Big Shoulders Display";font-style:normal;font-weight:600;font-display:swap;src:url(data:font/woff2;base64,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) format("woff2")}
@font-face{font-family:"Big Shoulders Display";font-style:normal;font-weight:700;font-display:swap;src:url(data:font/woff2;base64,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) format("woff2")}
@font-face{font-family:"Big Shoulders Display";font-style:normal;font-weight:800;font-display:swap;src:url(data:font/woff2;base64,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) format("woff2")}
@font-face{font-family:"Instrument Sans";font-style:normal;font-weight:400;font-display:swap;src:url(data:font/woff2;base64,d09GMgABAAAAAEHcABAAAAAAlAAAAEF5AAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAGoIQG4GIDByGEAZgP1NUQVReAIUCEQgK9RzdHguDagABNgIkA4dQBCAFhWIHhzkMBxv9hDWy85lwOwD5P38/cbMREWwcgnmMz56FwMYBIMcvzf7/E5KOMRxYYxhk+Qd6BD2GZDOUiUkIGci8pAykctbVs+6eiVw0d9Pl8HOCF8nRFbj5GiE8nqb919B2O2v/tO0NyZmIQOFh5UZBDPV28/+hZeq4OkG563faasPPxHGfpaWIAA/RNivxQEYcEJ3guECnPDqLwLjFjqozUy8PT+Oe/tyZtxYjgSSkDUVpI/5vdBQT5+f5bf657xElAtYzxp7oKBEVozBwVjDsnlGYi2jnopwrF+VnLl0Gi3LN0N+NPP/8IXru/VmaAAYoHA2ODZ6uBdJSgcbWekXLxRLMBxUe2MzuJam3BoUSlriGD2DPsWhtoRR6wNubGDp/S4oM0ZzeFB5pHfFKxAgxIh/5z3vy//mYAYGEYFqghhaobKOdVTavzbQ2dZiZMwDwbNJh8s/vHTs80Q+aixXRtE3X3/9ezSAv8LjwIWMMlxhRZaqWqxY1ukr3pAEBrAT+/++W3YdpxZimK8Yq+UIKFQVq1CUzDiMMVJwmQT7XgJYZZ3pOTplsaoJVmNY5GZLdTxH92u1/AP+/A7r19UV3nVnl7d0X735Rn7g/dn0eKz7qiEuwGMSJkhASTJL94P4BYFHOsltjH3R5VpfkEGHAa62BpIVfiPWVv0EEQwOaKGz/y5afqd72rdCg9/eIxvJWeY/3IEh0FxmY4t0eSfvfvN9awdFT3xxwq731b2o+bY1JMsnmFDAEoLkxy6Ra85oV2vzrIiMEsUNz5iChOAbKXQ7C2LHA/7/mZ0/Vm084W0AQjkChrfFv7p3Jg8n8zJkpTDIL+b8UKEyylM0vJLOUEpJ7JU7+rlqWBXSkgI2pao2srpF1hl2FdYV//k/lf15n1tagXfOOtc0iUJVStWC1XR//pui+9iNZ62RlJOfZtzfVC7XJdekaGWOMkfJMMKVUpb2/PPRSZrITrTo7kLk2kL3WggkhGCOMEMIIIYTwlfpvMmZyBMcPZ76NPqaIcXQtw+kEtosYb4Ea0gSCzK4yAqYKqAv8TYAuUaIoIRTcuUPouvWYYaZZeo1AKFAcAsNCg6p0Q+mixiibWblhONX+VQx/MASEAWGzgdhxhkwihJCkEE9+kAABkCAaSLRYSLxkSKo8SIEySIUKSK3pkHotkDZtkHZdkG6zYHr1wowYgbnjLsTEBGc2Bve1b+AQBFSHUJm0evXpI6AmKS1s8tTkDOBuWalvBC4KoBT5s+X45rWtkeg9fT44PazzRbBl2sRJaCkLKnmIYxIjQTwF1tmR13tz5xfhoHInRBCkQ75OF4B/zRNcWbN6Je+ScbQN4ndBzqATIsdJnB8RxkJb3MtR1VdaZLTiPBJFhA2IlnyDgjbrjKIu8SYYPLWzFPoD009JHkkXfFlD4ndPSnXSiOICsEdeWFsp6EIW//IXvwONQz46etMzQg+Vbmu+xate0OAJBx0A7URen+td6WLn2gPSwzVGTZQhKIis0FIiuqMj3CBVKgBBGqhSnCR10lYuiIE8DP7zh598wwx6j15eeeK+m+m+ZWEABQ0zLkrmMDY8FyzRKUlJssgA9XPp5SHhnifKWDKHUImc2EccnK6Lj8YS2nKEgSeDphRdlcwh2KtXzswmsmycgZIxNCg2BzHUZUOkw2Jyha3I/VXJECocDRWs4ivLOqD6wRA1Y9FsQ5TH5sxBiJIh1HEz1DJKUI2SIYTqUouo/k+aqVHVXzI0xWIE04kh70UGn3By81AEBIcn6dIz8/ljXJDlXJIj1DegO3SE1lHTvBoNS3itVqpX6t2K/M8yMWB9vsDK4QikDff4AAX0eiMzQabw/BfQxMaK4TR8aJayswUtmB1zi3QJQZWAYHKZBAEEtCd3ZEV53eyVhIGWSiAAllaJkkoNxYSEECP+jQyTgTpEHThYE6urAQBSwEgMCUdDglUgcAg3SECLKg1TASeFDIUF8igFauilKjSBoS42zcKjiVIsaJ7vbk2rqyNrKWUqgnOT6FoclBmV9yBJAVCtDpGaNIR0RYfm3hmm0EWLtOZKgswePT7aOQVqyIAXHpi90FRdMQWsPRrFoTf0nLgmt/f6PE6QpIQyqmDezH7at3KiESjESzNMdqV05SBJ8QF2rIddv7ah2JnpxNNK3cLWIGVDPiRaemGZCPdUKULAP3lBHxYYDSmzyRS0Mx1P431AH74FJjdx0o2lFdCW1kt25mhskGvHRng0T6ZZQ7I9IXUi0h0J/t1TqUMnEfU47rRxiWDOghNAC3rnlXXw4KoxDO1MDAzorpMhgaOo2Roj5PEwbQMcJkkAfjuGsJGkDg5oI6GOWTFFbMEsQtdml19qqYyJtbkhymQ12rOHpuuo1xYCBlTIo0k+y6IVfKSqCzGyDS/EnqnBDhkQRtrYNuM7m0V5t2lMw0BJ51QwSRmfgDykcACkthSiivocwZQoaKKmOZtbQFX2nFtivMcYMKoM7HBM3m/shhjYAzsEfiwUeKArA17abFJma7PMatdBSkICUF1E6TqwKbfAm2XPmzxvUHWWzYFx8smEZFQfgH+Tc0JaKHvc609mXyYiE9x03ZBqiKKfT4HWB3tr12YkMg47q5tahguaW36EBI7wVWucWvp4SSiRgrUm6aITAQNTRQKh0s2gDX9SMKkYshvigUaQiV1mwGAV7eAvtKrbBJeoySMgeqpAUrVkobQhUkxIEzOCbWtBRI0QZ1zI6ypg2a2f8qLFJtYy7dDaFusWd+aMaEQUSLypK6TXK/LFzZFaU91WPx6qXUvjKt0t6vlCmpLD6IIR2t+TgTzFuTN7IDJ3YgBS4uB0wZJGAulezbkxB5Nv4HzPlSmPGU7ds2lKNQz0TafNIYaQCOP019CzPGltywjRaTFatFZaHL4pptN6SIdrnsyP1yYY9stcmnE8hLZzSFOcM8UiiWe2xJbAr1oYhGtCo+VxeIrU5MWtMzax1Zp0Ekt0VtLV8zQ9TQLOoPeKoFCF7RFdaZ5xS4yTy1SXAEaFVdtEuuSNgNu5wqrHLW9aKqOJeEcrofBJXpqUxl12zEuSZj4bet14eDeE56VJ+olFLGxQ40BaTwWUkw1ckccIZ+xWopeSazOIoSJNt5gRfGLGSZLNhF9oF0RVsyUsVlGLVk17ldWRTswzabCgmn5kGEVeziHESEkNRoDBMuXvzRuSFKxkCSJkSU9ZMFwiVDkKCs1moT+GWWqtwm2sUMEiTVLP4bFqcqBppLM3PkUQUSAKSFkJbQbCgKa2GRucpissHuOfKG4ATQavp5fmd8Pl2uedtwAFHGIYhRuq6xUcn2QzFoThJexoqUIoTybmaqr3joJqgc6obQqhdC6kyLOZ9jmWSF+vv4Ms6TNdctbgqKesYWr4qiSqBNbntUxNLMrbiUmUXcFINS3a9C+WiQkVTxmJxIbqlkmyJDQ4tNYBTnNtMWs3w0+mq4bmOI/733iZRuDECusbo1SA5qEdHamc0aUDI5RkEFRXTH3fNtiWDVvw5we2sp3G3BoyZddTN8j2VrurPhgVpt89XKsaRA7D9qgyVoIFKYjK4CVeSOGpdDRaAURV0+iKrII1/SuQvmMpp38wl2BiWp8a6/+QPFo4cWYvyKe/UX3R7Vz7Vx9iwuCVGB77d0U0BPQiWYmW3vUc2zk6CLVF1y7hG9t3YmUWOpR0mMxa+2V9v/BD50/MwjcYsWaQar/m5/HBDg4pE/UMvuFyeSJJG6+DUjvgoURxC24ifIKhGDtR1i+L41D2L+vUvEr0Jwak9jxDty0e+hbAqgE2EYqM1cjdUxuFlsVPO7o95suUzkOxDkoNgBda40OzYUbDEnzFydZpiHHkIR5b7CqoYA5AcAgV9kUU7mCMfKbIdJyc85rlRVxIOyxtTPQIZkp1FV2kHivemuqE33s8XrYmOjVxTPutXvQc6IKNjy0lk0Bt2ohI/Gwxb1mzxJbXl1JLw+Tac9T4QGlJk6KmLi3hQDqEwSd0mFWzUk0bupY78YPEUs5iMV5Z6QgwyZWFWU1LLCh2WQ1ECt0wn1SEae3yraHgiKYwmvDDWdAUhWt8J+5/cauKHFypOILxTIAJ9o4zLQ/CFDqzCIF4AYZmS3iOE2Rvui/iBxFLWFQn5/Q8Jv638qjIAM0qjCbEiuaSnBhR+QKXJh29Gv5f2YiOYme4LvVUD2HmyBVZDG5BGgQxuK9sxMZDwMhDaVaf3cR2iOTEA5aw1SMp0+xo7jnr4q1CSmYF+lOKHz3MCtEgR3CO+u4hEh2zNCInhAM5W/bXNxPfVk22aYU/3hQAqqviUihVUsIDrwqTOtxTBJoJIZxMMIhDLW7VFGFikrRhgjOJggCijplCZW/xB3JoalAS1dayx/v1MoilMO03yYIoba4DUnW5VVqh3ae6OgjKjrJ/UGtZ1LtIh7EoEBIrU24VOACHFwyqZ3dbSVRS3ugb1ZVZPHr05VKIN3msCJAG82qp60gR6alrV+lJ7NMmAFOxMX//uP4xl5brdJ+mEU4tlMbItI3xufVCiqHaxMN4732QkdRSaYB8eHRWppX7sxAYUPXaitZGEz7QHFuMHJikq2cLTh8LGI29Fms7hLUKTzOiBCPGQyUWDCKLQYpnySYRg8CukJVEIBg/LEmXcyRV3heixHLr4I6d8n3aAiz6cL3LQMzzKVZsFpsyNX2qmbDeWti4xNY0jSMCQj0/8D0zG0zhx/6CqB1yJKEMO/+9LYpFeM+JobhHXtcOaAYWYPWQzMIsHHoUIYknf3DLFKrm1Theowx5OdBMA827h/cHLTC6EeIhVRnbfmmlfz2Xr/LUxbQLsbFvxTxlQ23Urrqxog9pA9hzB6pfEBNbGsIeB5ZGQ85CEGZ73ntaYv0ulfdMWcNO2yZKn44i6IbMpyX13fJ6g+pZoUpcTFeR6LLYYy0QlYK5KDGehYWNhxphxCDL6hT47NXPXnNKMAEqXU8eKKwGjx9IRTImYwWi7zutzmFhQFDXi+ThbYoUE8NisgR9AMa7mCXNqanGhQ7VNaPJEAWukMU+HKu+WDLzixyFYpHltNOYcCmipb4mPUQkupqZ3R83owpSLoFC/ovbiHLE0azPSbLyA+zB0d6MdmiPUXTvvSYM0hGIVyPF0gtyDHtoe6mrLeHYXqhuPxVDLjiQlthEQBG8vA5k0T37PBVNXVrjEzVwIg11QapHdUkmL3TZU+6UJQ2ZvEDXJRmGQJPHL7hj2cQKbrXz1JtEExb5Q1t5B02WuMxsZvGZJRfKykfGR5+QU7s2I1QBJ/3+w/ahsZbyfGC4tw1USjqOzS5IzxfDmA5yRLekAgABj2/qWNq+fnUiL0NVSxMjxSQGlZOlqMA4kvEzi4a0pNwlQHWczD8aLEH4dB/6glPxtdYOS9ilypbhN0nZN4ADfHnhKRmAdSUSSsY46bQOFa/Kxqe8vJJMfXtI3oZEIV3kSUnv+mtTkdjUNyIz8RuIw8wxI8kbJ0bNYzL3DzcA6y+F4mlLTZae+Vuqs7lKR4uX0SWvLfE7u9BojYVBdUlDr7pgts+k2tUhUvQtTSgs5lKoUIste47mJzUp+mO4GLVOFjUSEbIfE/qqdDjLMEo+LGoBVgxBRv6+9xiTa32PfHQpYxzSQXxgWbr8hq+Dt6Jz5OjqCf+ugW5kp1r+lxEHYlvEoMpl9aNMxvkwbMA1HZEOY8qqDYudy4zUNhjRAEtvATVL1JjSgJgFDRIVCDCN2r5bR8vWUbdUlaTpr8CidCmuaEZfPjFhWtt+tXs16usKvHZzMR0y5PrIGR0odb2gpySdzsL6DXpbxo/hyGQBMaWiNAgK9IFHl3yT1zsBoCOjKD24Zi9NPMPCDzFk9YOoiJMQl2nxYckj+qisgau0muTKgmWHP/C1ttgqccT4FzHn+5roGMHc+idXApRpZJpvtE/cdHdJVAYn6x049ZzpCbMS4mr0YenvGaNBVpBOCoG2YvpnjWKAN3S00cqynOwasuqY79YSFXevQPlRPIhm/Q6EBb0MFxP1BOSAhcCGVBFSIhYF0NWUXbTmTdfT8VL0kYzQyP/VOLWyXdBAQfn3tJvAiIaziBNAc61wBKJnJVPfmmg3D17tX6NZtWmD2fRlGGYyCGGtCRpbm9S43oRfDKajP1nkUxmD2uwRr2IyW6Ic5M/pNRJaVAnPTixtU1oMPyafF84kMTYGKdTjtkqbmipwF2VVNKC2gdKzOmDXs+WgNoMYnZ4ZNEsbOGKEq2ycatM4GUx9eUXzs17LDQBtOy7H8BamszYarSNTH4OqcNUJTI5wHqnd1quCnLKNC0KhH+C2fElKMeWb+EesLMFfK2XjTLyO4wNLvpHUU95249o/T0qooQDSB5S8CidYcwMPZkl3GMq1IghjWHSe7VkNkHh6JiCw2daUpPDAc7FmeqR6W5iVtAnurSF5Oi0DbS1a0z0b76SASeMrNNboVLO8sDMJPy91GHegaK1SB+GDu6Lv8tnn8iZwgG2amA4gPMo+hz+w3qdowucszfxLwjUylcMUzpdbSe0zo/0SA22z3aoy9RffdgNhbGh2VgVJhNhdWxPg5tDxJHtsrP4IftlDNd0+f9NlZll0A6rar/urOKw2RUHFo797OVQWo+iGdKCsVioAxTqpg1MsxOK8jtzSbjjPA0iAQfONiUjVlYHGOPwnZ7kUENLSRjRVWkbMuwh62vSM2kFw6GvDJw0Jfr1ggqSAHliYZpndfiFJHWkmAOX54XbqQ4QNWXXov6OQobkF0lLfWtj92xAbr6unMox7897yIqLJUCrOT+JhTEw6Z1RXTkUMM2mfjhBNpN7qgjvEO+P0mnD3mrE11WE8zrSOBFMzLC9kznTTrrJaCzzIDwhnW3mGfiYJZRi/8/MTSErBFiDTD25E1BIgtS5G5WXkWUGIyZV94GaHMMAZn8ZMTMxsOh1W1z0z5maNaFn4N9OsZ7ViC+N2llEnlBzj0qp0+Hp0taXZrBX28Zcsw7682iMxtjDAD1bGgr5AyYz2PL2WDbH9GngmJKLyF78w3V0GnRHuIOxWCwUJwRY2U9GzeU4ez1qGB45AeYOc5WlbfWhfDTi/w5eepoYz/+uS0YzmuuTG08PnlWlq0akKxrAjms9lymvxYKps1COnCJBVu1+/dUmtxuAEgy3f4iC4ecY1rTksLMut2CoLHUeKiOvMyh2vo2sSZ4gd0Bwh+cTPeiF7rsScknIkhZjnw4+XIkwanakyZYuTK1ei/JM+K9XSIZuW0eRmfTptd+y2E3v04wwD9TMdctwsJ+sXOm3EIrdwvbv1Gzz0yEaP63s999Jm6Ka/REMEU1AOA4qJCsQG2hg3wCB2R6zZY6BWwoYUD205DLEDB6CKoVwjHX19Dj7QARPOmw8cQ2Bq2GkwWBN0QKGG6zwCix/dClcYq/3scJAL8rrwFSqEJ0W+coJ4UAFgPy7gfFLQFhgKjt0DGAGwr0lHVxPxA9gTSGeBMeFkMpLccNoBWjCgzAxJ1+PCWYCosIEYQsY3+02liv04E62tpIRALOIfyu4CVpxQ72sD2QjCvUlbtMCaCx4A1AM7O0Ukp2hRvaj3ATq30+n7IRaBaAJ2SfDu9kBHwI+e8GXAvAMJ6eMvsnRx4nmKNY1WFI1UKSJ4ArRiHKar3B5GDc2TScSynk4CJTUwBug/4SgpJpLJyMlLbjIGmLGJZQC0YeBg+0jBEk+mRhS2X2vg7F6WQCsIFwQJxAJCgK17/l+uzrnZk/qsSl78xvboiYoQBPM61q8mqlH7ez/hm9zW/rHRVtu8bbcKSzRb/ICv5Atvwn3sxx7MQoAIBARg6L9e1sU6oaQtVati9VWv1r7qrKRY5C9Mrku/zMhmqZcySWbfuiqRij2/4kGeYReTjCKN/tN5cS6f3rPwzK6WXC22GnG4dKB9vO/vwb19d1TNqCrcxBpdGVXCl/tymv/mjzHPpTkxvbN0oiq8/tDrXd+lnV99Ts3ROaBEBeVg32RpdMkvXMDIYkPVpB7DxIazQhrrYjpbdhgITlgnz4sVEdCaJI9HzhufP3VLEeiXNFU0V3GSuEmRQiqNloxONo8vreDjiqmUAgOVY5Cqjz9YrUYhWnWI1GWeGAssk6bXDll2/bDInvpie+1X4tDHU+GwkyoNOaveRVe0uu6WTnd+9TPc89BMxvq5eoDiqxVJ/N8JlRqJpJwlWVNMaaYhFOPjoxIsmxLGiQvYxRyyThWWs6aoh8aH+a5FBfdzq6BN1O7A4dLpPKQa8x5rb1xlRmjimqEwTy1o3LlV2iZv53BwOzlcsFZMCBlBkHoUmUbFPI7CWLcXnOYVCgo8XQVNAeeOUEkaZURTYsKsR4TXQbLCShEb0pQSp+FRgxielZFKus4qs+ISMT6WSw3NvnYIC85GcokvEXaL+ER2CUujul6WDWE9SGCKXZ6OZhTtkFMDXvpraNHA7Vs92NgcXnFR/fAIpwaaLCaIK9vlnDIumtvMZ95qzHKrmCB1EDN1PWwDjMBf8r8PxXRMAWDMZsAyrpVc63u5TSkEZFPMaWaGOcc8Mcx3LLUFEZgJbGMZ/9cr0c80LM/4v3MBuc+0pPBQl1cQ3EiZ4GbD9WjFeGLgWMh10E3kSWW80O+dS2e7WtKxnTvNe0aCjH9n4JxnYTJF21MOOkhBruwvpJJZg1AMus+IDXvgnQpelmClOBmFk/IRBUo4ycVMMeeR4/CFvyJX1eNhouSLGQYzBWAW9SisN90cACHTKRrkygj0SQ56w+Vfm7MKl3SvoIqelFyU2e8A7rLcYxnTfMD2UPIR12O1Kgvvdpyj5qnAJLIbnWSNuCb5Kf9J80e5YjxxwQT/kC/msjTKf8W/5/1fgRlJST2TSl3UmxHrARt+VoLQ5/ecx0tOxsQPAVlGmAAOdnCAUyLakIKa9veM1ROb5x3+sUrZLznkIO8JjUiZSZoQeKhBCFmw5sVdRMqQDolJAz0S+vmb/4aGdu5fcve2kIX3i/up1fcdvrZEwCvQLCiFu7B+CfNOib7oC6plye92848qsUO6cOxl/x5o0VUvXGO6oRE0oXbntg7OTNOf4yQ5AiRhlAqNjHGNgqggT8icSea40AmxfZ5RdDaDB47kWWuS/dQ7vON0HNu7WE/GJeRO4HPsnMIYqkpWQKPgRH8AIeoJozFDuSg5Z3+MUdUR2GxhaAZ2Tos2BVbVkNT6jYMkRx2HtQHCoTcOV2kilwEaGQdZ4bYAOzjIz5IhaBj7ESBoQg3qvPqCOaBexMDunLQBTEEHCEY414qiId0uC69Na0iIPAQNBECBSzJG68NExJNJ5Lg72oRievFDCZEcq0DeM48yhfDxCAQRKpMUzjpgnLCqkhduNx9QwF3apR3iMbc5Tk5cjkhlCJeDXIELwOkEtPSkQxeqcDPIZT0UVl3JGzz/JsPCiZVRE4g4WIXqLU0YaeNmIRZXOHmSCJJ50CAQp9AcUE3mvCa7AgihQAO44SgpodbuVBNfdw0Ovk6zIO2dA0XF1i0x84ZQmgNIEie1UT4AIZiaKxBj1QEfrAn8AQQgCN3BQerh4GgAx9ZLAlOQtC6DbJRZd4NwK/aWAkhjSZPyNqnNqRDNLCbOaVT4eIqAFGU1PLhdARBUSiLmLuOsT1tWBWoFJWpI15CXUpbszQ5RwMCdhjcVXxprmtLmjPxJJUkp1TQgC2EILMcFtryqhCeAvQEY4N71BLArgDCtgbZJWjumzoqrELphzJuwTHyInpM3QC9MLUg5IUuyIfCMcAetknXWUkXxKIKToqAGEfEJuZPK8whOdYeUlmC8IpSsaFyAAI+PSmxuzjoZ4w4zeQcmT8tl62Y0B7SSn/qgRffoyejY6T0JYwB6LrtQAOEADga5KAVM62ThJ/JZkxvofC9XiP4RTzoKHgaRHkfk8QJE1FKDWAWPsMOVOPQqN4/uwW9qegSFkkM06Y7YUyNQCRsHzgwQkuCESUnU8DctGXdq3uR8qbSmEmQkTVJSaTkGxxIL2fM6CgOY5kQqvOC9KKrA9GkHzXgnEvlChYgRD4fUoebAVK/KL6w82uDZVft2OiROew3S+Dg5QS46KMnfM1qAOW/N9bg7orDd6Y6ARmh5awGeTs0Zrewe8UrtQh1cn4i7VGw3/HPz+nFYAjXMW/ROia8sdE+E5665FDyLhjNoIX4EBgrAk/TBPA9Uy09WqAryXBpna07Renda8/Q2NaPtqB0BjdAinSAgRa1PY8vS0zND52pf2Ph8nQXyC+HrSJt6se26O6SeEGnUbVmvE3xQjtSnOCql47giT0XixdcEkUD+9+jNVHNlVpvjfh5ygbjb/jKOlbxrXazDbQpgO/MO5r0ahHcbmZvttzAHXLa77ZDuVO+S3c960CWJpjxLI+LEYXdnFYqeKQmVxe5JPgRWuXnn4zw1Pxf8SBST6wyADCCeqQrgIQMpwyRi4IrwlNAUJFNQTwHjtKo5+Gfzu8zmmC0y89qusdxsvst2t23AMmi33zblhnUuR0nS9Bg+85W1VTDgmvRaGUG7sG2SyiBYuExMk5OpCIs6MzIhzWiCdtz/k2CKh4ZoY7ab0BnxBBttzNJFvysJN8ze46/4YNXk9/p/42w1nxa8X/Q+U5tHYQXtHcaELUsBgzDgHSahh3z5mwCBL93k3Yz7YPMN1J1Lqs44qR/JCnKQiGBmq5JahGO7HonNNmPmQTY1JQLeqUXqUIo0KI5MYIbVy0reSSdnUIeHYz2QMSAQgx4QQa+kVdyq8vMSghQskg/9JAYAYMvmBkJDAkz7Zh6R0D2Ph5VoBrEwalEk4yb4aK0GkZslJ0zOdNs6ysqkTYc+8BKNq4Yfj3hxnIr6FT97iKw2e/vxGp/AK5Jr268B2e9UFOXet7oSbcKiGBK6jjQZG2uOdAfmHGvyFuJvdgcG3eiSOlJQyi/sIPqzlvn5ZLTJqJNRJsMVtjsFUErujYm1enVDM+gf1FaXQuODpvJ6qHmtylSBylLaEyU+aWxvgOgXHF6B2UmxFE1RFUXhiq4wxXlYUCeW2hNVD0VyXeTCfQu5dMLoJWVkvZIIgQv5EZhDK/Sqp7Wz4Nq06RlB7zwsM2HyzIDR6oFLkaf7LWtPU4p1DnkGYfD7DiMnsNwKK62y2hprD/zue+9/8nr0zdt37z9glPsTAA+fsQxe8mv0InKKpOhoLJ6YHYAxePL0WQNBIHt//NWH1mVBF3HHw31WtUdDm3oJXI/shpUREU7dEdTYLw96SlClaUwttrX78ESr8gfCJIsXRAQD6pMXPkw/F5wJjH7lBaMboy5Iq4hkTxMc7j+UbJTk51qoIF1KDjDr7fPGMuIEzgMnYH15U+R/av5u4DJyX4DfvTSQP58zYFUs/o8R0B4OgfY40Ph1L71h+9foaxAHYP9tjR5ZAfpN1ilkB0acCX+HsbDAHXIWCy5aC6SXe4J72ZYKsJwFKjN6i5TUSON9b6YC/QSbba99DjthyLDzJiIhH9PTzYzmbRFOwRnki3QihaSIFJMh5BFXkes61w0iwcQE2vMWYrd9DjhmiME5I5fLOgQ8TzxJgnSZLPgP2XyA7gAjAZTA//Yp+O+6/XbMxo2WAgCf7mP446lvq7/JfuP54HufhywIYEdfBvBtvwL43d/+BQDoBZDua3RHP7A5H9RTvuEe9nHlCo3GNtTT0jGlyna6M9UYX9xXKURDS88YSftpTQ9b8fleqH+zt3snS3h/1mzZc+TsfCNdSCzXT7la3JLcUz/w0Ro0jLZZeke7aqx51vd/XH+BgnUXKtzBPup+XEIf1tuDHnenH7vb8a53r9+NdbuB/nCiG/UrjAZDwUBFx8Rhg4dPwBnBkRMuV2Ju3ElNYSThx4eKr2Ae6kRQC6MRLlKUGMkSJEqSRSddhjiFyhQrUaHUY+VaNGrSrEO1TjKVzhh22hcMhiCoFPUA/gLEd0D0AOrtAE2+A+QXQLoBIMHL9gxUqQKDSikOofhySO5GdogksmKaNXMpI5ihzhqFjkqxwK5rnXUjLUnsut5OC3Qb7zKZrU1AE3eN8u4EKgpKA7LEe0aKiFXXAphnTOCXO9Saj4keWXz4OK7GmMJiRSsUrDvbjzJRRL9jVHvBMtX1Z+eum7JnOkygTRCTtn2yA0FgUNOxYoPJiDLYjtx5wFEKRcV0EtPTGDufXTZ0fLh7mMaFXJ9KJrnhA1VunA1g44rdnkGDMozePASxwAsbGkYf04mtPL2vHn7cmh2Agy2TtGyDB92LVmIzHEkDL2FjTvfrlRkovTL1LXbLPBxGo1VVOBJF7OY7uPcDTztRPV6BHL3gLti0sWSbuOpVNRQtFxcLmmjP6N160G/9sC/9/LEsP1o8bR45YU03ckgxfwEwOsQpE2mjO0FX5okJUTgR1DPW65ySwFpgpX8ol6FLonEl8OgCt+kGOPKEnib3TrGmYoOD6TjxI3zvLMGIwObGSg/Zf+B5zSUZSINVYCF8cnshM5NfbCFY+fejt1kTtNox2iMZkh6TiUihj0gFvsvp4guNz3IzYeKRXWc2G/u+2Yu3XRiVqDX8KivoJfY0q+gFnMprKhDLwBBHd1ALwkVzHg+T2zUcYgbdSzNqtzbpfS66XVbqGO16xhzW8fe0z1nXl+XhInmfsVo9Op8JScYrskJwf3t4kwgpKeFUrKAs1UeYxZcfCUsxhttxhNb0oiRaKSFhKQLwxIYCaxrdqEk/dmfh9CMZ5sug5ZTbHJOZUO09mR9Wsg1zc/YZNFvN5ewhv+czXegZmfU4vcB6fXpGV4LnJsy8bp956yySPIKZ7/uOBmDocB1cN+ktked4sAzPxAfRPOMdSIt7tWW6Qk7ZX7AZEOHfMEgNQshI6VJtqZuLrI3SyKdbOW4GPcTn/JRogci1PxlnSsZOZ1waS9eYGLbyX9il26ymQSGwGT+TH+R0g0GRAHGzsBdtjG1OVbxW/I95kYkNUItZls9Hwy2ag8mBxnpizTPURtFNWrDPCP89XJMRnK26JLzHkmm7p9y1CZAHC432bPHJaX6SWCbreepB1oFsR1jPfO/XEPyo5fs+w4mSN4nrzH1DAq7nc/dnBWEWPeDmR80iGe13di2x78CzaB+llHOKr/hJpLKoXQl2OPalO92kgY3W5YJRX7FCcEJNrRUbb7HfIXKq7+TryDFIi32Q6OwLcXrPIQ3noQtmw7IbINuuzVXsIzM/fpmJHjrnEiKvH86Wp7V3z2kGefR+T/W8IBJp1oIXPDFGGRiYjva3sNymF3lHWxb5FY/Miu38MQ0WIQeuE/Fqm7yECjTaa1PTyq0MVSZ1Cc/TVUHzPAWvh0Oc5HZQZPIvMlsiTYV1xZWv3xjbLFu3P3fL9TQFL8XY4H4OqjAx5t7ZzbH0kmSeXmP0WeMOf9Io84onjjN9ZGZCWHy+PKk1J726x3v+n/f7q7Emb+7Dwv6877f9Y0yr1XB3jHZLkj1DYJDllw1eIYwjBV/BiPm9WYThKs3qU/r+76/f9k3XoMz84o8v3iEpc8Ku8/UB/r7K3I9vRCn1LV8h4YgmGHlz1Ltj1sH4I8YedhZVjDxuHoc0ZBb7yl24vYo7xGYxpwk6EQk9a1qEIdVt8T3Q9m11Lox/A0vpxj92kX86x/HkYqF7igrA0y2wz2L7h/ti80T2pVjt7L35H6Z46pPoSs/wHO36iC1TfwU7WZPkQBOTCoy86YqUTtEHKgWKqY/nafrEGvFOno1hFMb6eTlhI/fYndPLy+hwj5LrbHPX0L62xAlae0N4GayAUT5+btGCN4T9GV0806P4xK05pvg+xBNVaPy+LZ/AdZLv3y8y6fCLd6o7h/FX9XvcN0eXWBtO0r490K4NWPRHfsA3uBgEOBn9MXUVI+P0JJksk5rLqszh2ul+ss2hAtlMmfa+s7ix7ceYfXu2L4u81hG354/EksSKmvOnq+87FdyTD7M+ztFZeejMBUCIk+OPqRhECkElsFXGXzMQRXNsaLn1feE/jubuMTsZk2L2vgQkvGcfTkwc0XLny5l94Hq35t5dPvba1NgDW8vtPm7sgFgAHOyFxzVTSKvqXB00OKSGMOI77xUCZ4iIq5rxoXbtYHLgs9HRq7G4BLFdo1ppkxpcpwkl6rM66SzvL5JHQsnm3/qv/PjOfDy+n0/9lxqJhxUH3IabM3Tj0WJzbmPxA91UCBoGwslopp49xmj4G07SkJqUl7YqiSeo8xtanLQp3pSbQG5jQq2Y2+tBFQVuq9JmBlsVj6q1nqmeSRwi2V8aUc0/JL97Cjmvox2jVOiSqUSbyOJeLZlIS53f0YleffUhlMOh+Uv1UCv3WIhHo5onpqbdxic9Nv+YkZf85//iTpnDhiKUNq5dpLmL346cm04+TzRKjyofxazRZ5TSDfSMj07R3+hpiAZ78M+cKZQN9XLE+85neBJqNZEw/ib+saU16dWpPB6lHjeGdNqI2VwfalE7Nyz5jGAx5NpaH2/WzHq97MaaY3Mu7wTqG4E8vvzIUGucG3Q5ZiIRUCllk5uyeWFflo+YSwzm6Idj82hiOhwixieI+MP0lf4DkcQ1XV3J647G+n5+3scwFh/DfyRs7Kzj0E/SJ/RL6IvJ7bDJJXMwQ0+n7+Y1NDgA9VwbDV/X2xs6frAx45mAfe25hA9ihsIRz7AL2RGPO6e2E1Fb4/q0t7L9QvPg4JfffUI7rKIQC1yEtr5Dv5UWEayBxETe7+wYVrCBZhzOFb7V6eHm7a+T2z4cHdwWLRueG+7eO/yS5MEX0sJ2/B7xWfdMLHn35f91uPmvq/KvXpkhuD15RxNfNwHmIffW+nhaO+ftDB85mGzJMBW3y6t/oY+3bKt3MdwQi86FQ8j0EMPzg4xjKhxBZgdZ0AuVtJwucZ0eqDoCDRxtiB3t7ood8c0M1BI5J4QYl6dMTjDoTCSK7nBuUumDmHAi+0x/LlVo/beR+Ej+1lCWrIrr1JiSTqepoVPHfUR/EHQ0jnsJ79PzYO/V65zKU84K79OmXUTbiyJjWq7y6tg9xVao/9rG4PGul/kjCYb5bJxd3lXkGeSRnQs+n75yI7G2v5y2+c4mzvGcDb6U51oVsdlMsU4t9wJ9z31iCZvVi3nvmQ9sT/ftSgMmd/slWwoGhDxf1p/geYtZE50alcWrwzHSYg60q8muyT4oKxS4BIKlPWaDavj6CaW/wt/MxjY3g/L532mE/n0eNENTC1dddLPv9q6WwWRjy0D37b5bLtx7FbCsXYygm6rATf5JCei1xcCl/ctP70+fqVfp/fs9ryymz80UnJkB0i8Fxvamd+xrF+wXfIrmrpq660s6t2gnkJErdqa/iYprXuCfgQRW+9GBN87QX64+Ios07KxTrD/vFwsJW/BaC3cu0+9PNMajsV+LGpi/IU+CxbA4E152R6XzSOnoAamE0mMBq6aA/ClhBAOzz1nEJiN6hfCbdfvjyZj6+W8W+KjbgQTd0eU31X+oV5XOw+INYo0CKUdrvqsShlA7mcYNIzxv2tSKYnjKpu9l886q24lFLkmQzaSSUEtDcNzfxaj+ymFLiA4BuHPpFFF97bh7SUi4Tp52kngaNQ57BPNIFvUSbLAtHgu2smy4LR4NZ0EpRHbh9lGOsw93YYQ5prAIw64FymbWUGpJGIYlUVqjMTLWBdeMVYgqwKMj62VpjCRaUROdJA817kevsPQ9zIUuPwcsG8wmYsFWUA7hPRak1yMgfV1WpD4qhokLETQT2HUNOQghLVdp+5rgPfHbLjq5jdJxCqXfaqljObGKjMbjsNxDSZRLH5bf8SEgIaYXd4zwvH1TP+qi2mym8PUj2NArCM0uNtEWjSe6eA0jf0eGPoabSVLg/GtaBhyp6WW1t8idJ0/hBhyUvRbvChQQ7DG21sl7Ar7uvVAGJ7EMYhzkePNwG0LSTcRyZGLc/VX3vG1d5e5wNhoOp91sKCPZViAsDUtdyVsOmLWsQs7pC0b3d6C40BRztQDhP+E/EIqrBw+nlLy43isE7RgKhE/wbP96ruzPno35vKxmuLHz+dyj583m+iwGTS1D8qRZ1OaKh1xZDVm9eSdqdyWt/eflwC+1AXL3E/ZRlnMM92FulrP2YY7V6j7CjendWlkUjiTai2yyPQLH65HVgn3LDsPzb7wxP0W27CZso2yepLKY6YTCNJolSExNaaUuCktDlFpdy2lZCD5F00W4D8NbcfMIz5s3ZVHCmbYZE6bvxZrSXDN2iEi59ZJLa/bbVNJG+j9yt/MjKzzr7tw37czyiF0pMD8dd/9zuOniYIhpE3yaXN2z3+cCov23Y+q8rXkFB1ciccxaOs2hKwpZPgb+gRp6QzkeronSWQ0nRGVFSu8aYiXh0jtTbMCf9ZxPcm1v6zSB9WWZdzx25CqKM2IZF7DmFuuvxz/+ZdjicdnRiOCyk9b1V0pEMEuhaMgX/En4rXPbaBueVpkCZl0d51Xo0kRGawxbrNbYgBaU5wZZlvnCM+k8xQntmsem8YvxdY/g03DwK6TlpAqXpkXgLTsNdYxCzusKRufb0c3Q6Hmzwn9jZez9/378Vs2xW75J2fDH/6Z1DtmuGZqwUAcdQynLd06zZrDJukGD3356un7httHXOoLw6/vYI9vmI1/GP5Iw40cLw/lv30LJ3Sm3zCnn1X0Bh/4Dz1zRXZeX0BCdZ2f/y0bL/wuWQe9zeFm06kxRoggukPhW0suFTyGnNq7GtM9qWWU6eQrvxbedypFz7CHhf1nOGxfdm80xnar6I7QvrPbqovojj8NIUf9JAL9dK69Yfc5C5X1VFZINVhjXGuFj9RetsKquP0/FSSVIW2pFbXjZxa8UrTlcuv6Rsm13jIMXDqlJmZiqJUNhkgqGSSIYI/VyRZ1aKpeZ1HUwYKHg9gbyeHc3cXg8EXTRBHm4u4c8lv53GqBsQVo125BUTgdxuz1IKKeSDaq5IAU+3B59GjNEJJ9xXwYlTtMP8BKQkp2RhR2h7MaQ3M4QKOZ155IhKDU12p0Z6WzQiTOR3oXZjoDyEA0kEN2ld2ZyqFCeK+yhcY6yo24BiZFhC+40wbTDbguSOWi40ZHo0GFoi8oYMOtUHK/QBWwRbV3YYoXj7Vow/8DqQ+Xqq6/5gCbs7V/7jMAN6hwfKIxHCpAAYUMinnA4EsI1lOS0q2Z8K+2+v2iduNKjsGCtZkuH223p6DABMzQ+f/K2MeSGsUggMdJekIhcQCOmaOzy/WjbhTYiLjbgaYupjSRs2W4TQeH+IMMKIYZMeGmt3O2SgcOFN0yxU7ewR+jPrJ6htjfNr+Q0gfUQ22OAk5Z6dVjQadbUMkoZpzaZg9k6HM/UmYPGOhnLqNQbtR6dOlxvgZM9BjfFBDgE8TMul59BkABHJ50u1GjmMAfCYmajGwXVkKOlztaUS0cgjsOtyp9lzOoBD9p8gY2Miw3OFosp6yRtmR4TPTFz6u5R69GhkL+RiHGMRs4wMjXmC7goIQgUkDDWiB3r7sYOjyUE72gCO4wmjo81eCgTT8vmkknpFE+YzUzFTTbofxk8BbTQ0MZjl/jlOdxTguSp75GbqyH6JA3cZDYyt8OTrQnJ7XbCjlDuHDKam9o22pbq72zQiTL+3l2zmYByFw0MENGmt2dyqChEc17MTlF2lBSsPtJjdDhNsNNhMvLk+Wi00ZpI61B7g8oQMOvkHKNQ42afVhm2WE3xjBaMP7D6UFXl1R88Q0/YzddBI/CBMmMDhfFYvpPH6mHBEw57QnYlKrmRrx7vpG2Fa9aFKt2KekfKbOxwu00drR/upx2bPnXrmP34YNQbGXA7jm3DEa3Pv3szERRrkUZL/W7gbJsJp+zc9tyuMOYI6RI33vqThYObXaO3srvoJWv3rf22vKNACdEdBnP5NMowq1PrVYRS4nZvDDbXoWiqrj4qYUlVLa42hBK7MyfbDRSF8ptzjBPjtsdxziSMpUnMxBSEUFRA1sY6uCmHjrkWKdwou0TErBzg0akLYTIo0tgbLQa3fTjTbiI2j+/GcrQ3xDci3hKXP4ba2JIwlfDufQoHmiaZRUUaQRX7AJvtJw7Yi2TPXFX3Uagq40XUftD2Yj4/lL/S+6I+l3gu/y974+U+w1X/vDi7gvvE+NniBsOhpaLcSTaPEM534ql+A0O01pqDsPrdr4Pfvq+JDis/R0SrZVZhy5L5v35TyRoqiA/0nz4k0ofNKJ5GbhG66Ui/GrxiF7jlh3o1OHb3mq2tHuuYckxlFRqT9DlXVYgcuLJlkRzt66rSuX8a8caSy0MJOLP8ZTnJGQB/ex4lwThUurzsriwtri4tqwaeL9k89mPzb/FBHJAX6qLuTKLp3cGW1HvpQg5fh/RrYz3Z11IFYPuPumbOaat3youo0ar9V0kVakStkF71DsaKyPYl6kOIT6o8VDH37AakoYH5s/MPPKSU+hCw91sjKi8md+4fzBdTJIw4CFlFb4WsItoZA8i9b91LQ/C3r+/+i0e03nnZ6jN1L8crAPnfQnZuywHtHdP3Drpv/N4Uz6aB05gIwT6s4T7dDGj+rmRapy1c8VTSenng5IpCrc7dHNCk8MnwP+wt0OCN/uRlrUHrvt7u/dZ4+jJ3YDZirkmbWbdCUf3cm0/pDrFqJRZoYHXVURPGiOVWGoNuL+/wEMunPiwuuRNe45YzWNdmq5cb1yUS2s1UgNmyC28xdpW8tuP45qrUJ2Vf1/Hrtayy7Eu7faOeBX1Te84+YKioVZM+ab3eL9YQGlsykarex67inbVKRKNS3qZak3Nxdv+110P8sAFJoULvSOPqO7a4lb1yJuUNOpoUWGD9GO9hqrbAqYCzfQPITD41Ghyp04TNsCYa1cITPmzVjlUgJ1dseEC0vv3tFscLEI/VmfJ9T7RRbP36zh7BPj3V/bu/1ZOzvUfr6o1/84VWUx47niFjxYb7xQRKcHwZP2dubTXP8TxTofHseFnFiYgxfTyhGyMIokTp7AheSQ7BcZOuGUGI0k9yC90cgkhNmrDWE/4U7/E34SbC1qKBqFTQza8Yx269GuPs9ZGBksYPmz2p/JJabUnpCpvkKdl26ZhaJhKJ1V3T4M5s3Bk/qTZpTBvVbS19MVFvLNPm9Oe3+8g2T54AHn5IiopFqEQiQlCRVPbrRkQi2Yj+NiU2SMR6sVQvlhhAcHI/uR/89mEUnX1hEp1U/TL3Hbb2xKxz9vCkc9L663huAcL66mO2dtbr5VXia+6tdyLtStp/MnQ4ZkGwVpdpJhIxz2RcTjRhORw6RfmM3NKhQuzTu/vJpZ4/g7cWmOhackOzaGP21R4PWB9t1bhdWQ0cjQlXB+xON0/C6yJPJMSq2k1239lX0t/r8SM4yHf/tDP9QlTseMG0ZKT0bxzg6kuX8CMnrsSfBuP77yHv+eEEfggHsHAWufrmROL/BPWo/0/+r174uQs/i124iF2jlna3f/DJod/zJrpjV2nHJH3wUh68ZmarYptEbP4RN1qKy8pTx5GVG0XmDwOBruLSitT8jyD7Cun7wz3uFtm3KAPB0kW/6jpIzkhUXodDKUigULmYC5FqSs0clekxh12PymQaxIFonAlYsZlS7tXJEGZ7Ur0Tses07StqnQBK30Pcc9YJ/AEcsEKVe/3mucT3dXpO/X1jqpF3LyxTl5X6By92lJY5itg1aml3e/c/OehL9N9Ej+wqHZmk7z/Gny/rXlxkjItu5obXxT67Qyy8vmHj5yLBYRf7PheX7qbIsbKyNorq/Afe2RJo3ncn6kgzJEOlUeTOfSC1SCcE0SmGnNNxJ6jpb0g0oOwBuFOCt8ldV2zpuwLMkWwT3QJg8oIrQrXWwn3pvPA78IHTyyWWU1pUqalTa5ROrYJixGQgHDhQvvdUvFcqHyo8Hz5u/olwcEfHTw7ThxB9IRyQUwSv85NDxNdDXSdv/Mfct1v8wf2GC4S+DMkLgZM/9RPE20ZLOABvt7qFKAuhMxvbyCI9AOsKAqoZ89GTJb+0guM6abKGZhv5levx1/Ril9+6A2bWrnSxC47LoEl9bNYiB46VXzleltNU+mNzOTAj/VDXTOS4+j/juI00OUKzk/HX1smbY15xXBNNlsRmK2dB0E0TOqyKw3FY+eNNwdTXNw+Cr1ZbXzdStPXt4lk8+WYL1iVc9Odgmm6Z52ia/7kujP3kj59+g+merWV+XM3RqcD6euGsyBv11Yoq/bhvmgbm2dbXvWcNI7Wt1rAYCDDNtMzz1J6PHQLL1GOymaTcDOJIpe96Sm+6TW9rLlnL9WuGUJqEB+ZcVzal3wzOCct2NH2/Abrpsxas4jO2WmfUh83wpavzhJfzdkOXrpf0+depZNaYxvWVvtY31f1l5lsw7vVPPzXM7fJc7xqhftVrADteLW0bDYB6vwGdQXpWg3hc/XJ59AQDqEaWM4EsGm6twtr97HIvEK0wcm/CcHi/tR3tdD8D79jyJSr5Ix+xSvO4+mUcQAtdq6DdD0eAdAX3nXL+8EXMj8OIq5dxgidIR+bPGZDOhWOtxtpGdq1E4MmBIBrP3xHAAHhJzXPTppr7FnjbvhuZrdOCVOcvNAWQqzSPyyiPPyFx2P9XQ9uI7YLx9W+c0Egy8DSfK9PprYA0STWIeeV8DAimaMswraT3fBsol9DgfShuOh1RhZFEfa6S86+6ZCYuEzEnfUWg6Bz1FFH50fD8gLqtMSsZ3V3GhTRmdSzw0aaMYFoM5cmR8+3NhS/4yJTAgYAAbX65iIut1f+M418BfFPzvx8A3y5xfzAxMiF7OHUUUBUGEKCs44pQfegdsSQbTwPk7o391wyQ1Ve4P86vg0Izj9gxVAx/IuuuQzomC/Lof/iPZLFgwGukm/A++Tm3sO0QBpIPWsvJCnF7LQGq4Q3pfNcC1hqb/vtZQt6luPc2Wqb9nd/QUPoE4g5AsPtXE3XtUM6vUpEi2shS1gDKq308frgoZfimZDatnyRCNwPS4UZsL6nzvfWldwt1MDUwvLZq+xA3K54U3Mal61ToxxTy5OmkzWskrZCXvxu/KRJRxAZBJ7SuBLKfxonyEwFrJ/yRpg8U9LkTgEvaKLMTVbeiyhKEdUXUcKTN4eLR7Hy3LURjKVrmMYcQWiEWNOAJMRAG0RAZ+LkN6iEvpDZhNswpzR7umoPDJ/OgBqJgYZ7RwNyV9aHqfeQ5j5pltAHFVNPlf6NtIoZXR10GgbiJFlQgBTXk1ar9JS6rcQvJHOeSJrT8QKAXTVIFUi+fS5SvoP17FyuTqr/i3VvI8wuaKavQzA9n/laes6YClLyvi0Cazb41iNqg5jB1MjXYnzJpCXBrjpS12h4yQL1MLA6ocUMAIzlbLoOTkAbXYduA588JAv6SiSoOLdc5y0t1HeseosIE8CqaRRURRlfFcCO6iosKVqVQelalCrG1SqPQeG2uAEHHQhxgUVatgEPEXOopkG2ubE92KLPIvtw4WKhJg1KNEuiVqlerXGqGW7mrl60yddVq6GNQq4Jeizy9Zm1CePGS7nKtajXTe1Rqo3poCqq2bJrYIiJp1OaTrdo1qFReL12pRjzpkqBau3ppleW5lYKarDTJh5L3fX2oalX0mqi+ofxUlILpBasEKXTQJsUk5EpKSZXGz7oYoV6ulB4Vxzy1SCru1hpPrScVkWoQUkYClY+S96TNYpPpqtxqtCdER1qbHrc0NbZa7bW0K3tyecIfr5eLZuZUaptk2hxfJIO5u5tlNrGv3F9AZ3cCg1vKHFXumLWmEKsg8TWpSrfddY+MnAeF+x546FHRnPdRRVVmCtXJdY47wbdp+5XTuWeeqykxWIhT+1ZY00+tOvWma9RgtxixmsT5RrzmqJiWMrb3newlvQ6dwaFdSihFeOlpuuh0zwngM+2xxywnpftBhkxZlsmWY7a55plTrvfRfeecwlARDdERAzFhh51sygKnyu3+83HmEhZiIw6yQlxkjXjyFWgDHrbawWdtEqHDKPYS6XfNElZoBCJir4MEPKecFoWNo0iJcJGuu2HIFwzOOGTQJSOoWOGIG6alFlthuZUWKLYQPZxYpBfXj34yjORqslIajHDWxUkKnSypqyLddHeKYiVKlSnXQ4WeKlltqlVeeee1Ue+rala1VnZUMmv7llSvn6FLordvq/VW+QZSq5ZXFddW8/X4THgprM7lw1KpLNCW9NcxVaavojVtq6w9/X7JZvxv0CAkfcYQ2PgbO0xrtG3swplRwCX+nxNw6TduHIyHrPDWeNvUdDfXbDvF87JAN0n7/yrCKZ9LBnp53FRNBnvbo6Bsa/P2cebwtiLovPrKZDElUknKzFglfU4S4EXYsLGxHWHPhFp0xyTzP6mAXfhKrFZzWN6An/BssGnNKGR1t3RXc2xnezOzgf9NAo9miq93ENxA5uOqpR2Vb3ECtcPV7frOQqfKCWgeQsPUb6yvMHb4VasCh9HE2ROVVQAA) format("woff2")}
@font-face{font-family:"Instrument Sans";font-style:normal;font-weight:500;font-display:swap;src:url(data:font/woff2;base64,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) format("woff2")}
@font-face{font-family:"Instrument Sans";font-style:normal;font-weight:600;font-display:swap;src:url(data:font/woff2;base64,d09GMgABAAAAAEQAABAAAAAAlFAAAEOeAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAGoIeG4GIHhyGEAZgP1NUQVRaAIUCEQgK9SDcaAuDagABNgIkA4dQBCAFhhAHhzkMBxsRhQfwnPGku1tV1RgFlCuK+kRZ/dFshA0bB7AP0yj7/z8l6RjDsd4AVK38uxFkXHCFTEKhqFZoFeqjUJi1RmEutEzTkYXoCKTn9KuYiwiSiMQFWVmxdDeq5iNRMj2obvqMwDQKiAlB3KGjnWpvuKxzp3mCpHc12mTWZUaYeMyOr6ioRMUvNvHQrTUxH5Ona62ZLKwf3mnfpBLdoov78cl13n830qG/Di+r2/h9eX5mEdi4jJGs87qE54lOe38mjWptnZ6RE4kdojlrWg/iNUwihLjsbtSIQAgSIzSiBClmrVPXU64nbU+tBif6T8+9572t/d7ebrKPkix9AFBlRagqq8rupq5entFVp08dSxx4N/3/n497n8mv2ud9P3/iV32Hebez0+2166wq26goWqCluAUCJESIEIcECQQLFTZgzt6jkIBQOJTBKAwJBFWhmrTS1pvqJ1DWrFH2jRw5oPhlChB6BLZGbhIAObTq9dkpBWPDEwVFu8lkUsYWy6JtfaHnL4CA+X83/XvRWKkobfbEeNo8QwYVh4rPPJvTjWWmWAPPPkPfY067c1LJyYynSCbp5pxA8vP7xBbnFMZc6xHREZqtt+dPzdgY0zgsjicWXCCjJSnfG3+BFKZwp1pk9vy3BKBoGtvT5D+gIDa2VlU5BREBAnNjD5hYhZnHc+vH6yxnBAfz9FdHANWF8YNtbU6W4WuhC7FauQ0iaOOqTQMqGJn8//1Z6pNKV3d1ZjSLd2WiHx2d428cBXokhaAjqr/elzS+uvNWOyPT04uWxoE3f3XW3zKNtTgOTACgBMC/MiusEE+IJ1BRnaJNqhxX6bikunaX1KlTVHXK+O/net/ePMItIAkHJEzZ+M6cPTf7bu5mIQudyW4pJc5uiZIUACQ4cGWVEqcArNqnKgldfZXr1Isv1JdfSPVts8gbhXiP9WElpIsNQUTyqN9G5vNmU9qV6jURkUGGQTZeN62Z/GrOKovsJPsKdPa6zWAGYxojhBBCFMI0c5pbFdFuF+jsKjb8zeexkrCMzUcXqdBDzP/EICi6AviA2AmwippUYFwNatVago1e+vTbZMA+BwgWRFZROLEiHuOJOuHRecy6LIEp1Zcabgt6Q34XZgl2N54ECgUroWjlZMBSenTKgUm5QFSUjErSUHlNVFcHNeWhVrqorRh1kaBueuK9DFjKdCPFgWLFKacJj53mqWegV16zQEjHevDYq86U+/k5cTFYWvS9bFVy2n52bU8OFgDTBMfO09p8d0a9+nbfRPGvV5umqBOGRJ0rqxcserf1SmeC/Ricp4meaeWZ3FQWHiQqt15BDCd83DkiDvWAMH0U4QfM191rTZK/zbo2E3FyO67JptpqpSA55xfrp/4TSxrKShNWDbaGXJfgeVxz8LTMgtYbet1yeVLfl1WHo8YruDwDprMjDrtq+Eu3dnnLYAviId3pZ5/Bb8HPI9jdw253lfk8B6872eH2utmeifkUSZ/bbb3FFnoJfgb3sK61h9eyxtXl6phbsdIVzR0bIJFcVhK1htBVVlwROIeTVovir+8+eg1+isH33XTZWcdr314ikg/rrdBd7KQ/DR3ZCSH6kJgmNtmA//TvEMGrD3Ax/WkIVIuaRZNa4HWFWoaTqg8WpYErGMph1WL605CEucQaKZOzZXo10othAMuEr9ByLbs0UU1TVTq2bdkcpS+FEAVQk9umL+Jc+lLow41173I9fRE26UsVhBBZBMpQJtPAfhzNRZZdxPdxLn2pzHYpbZqqSiLz42rMx/VYjDWIxwZkIgeFqEYTmrERm8Vp9c+kDWBGwCfgCjgDjoA96A/u6n1ZjsP/8Z89XKAXhdC972C1Dv74lO59BuD1ClbXFuACSDbQNDLBOneD25qkUfW1nBiZCSGJ/dl/8w0gUiSQIgIEIiNFlWgGbpEAqVQpgvU1g3MdOfmopMSxocB1Eep6SE04GAtTVoZREQS8LpGmAZGDaMC5kNwqepIwRWRFpkIQqXIrlT4hgQKEBZ4Sx8fQmKpNcU0xohpimvVSR4isDWU2ZMQ0NEg0h8I4EZiBhrq2CRvYtYHNVIkgaNSY+hQD7TClLJqGooBFI4JUxKrhlDh5oV7gSZYNdc3jRJx5S0JzIPgBOAmvLKrFnKkFtVRxOsNhwy4QqxaDS8kYhxqqaUEpDch6NFNDmhGVLrW1KQZUk6B11JQJEAhNA40M3UUHh06VCiRVJqBgNaKWEsPHoDA0MVWkSz0DPbq/sTHNhEYl4Q216eZYvAiYAAcbY/GYAm6AJ6FSBVbv8U8DDhEf4ZRleHQpFAMDogGBokXGIJFYbwyobGiMBBmlLIAByyNUFLWhAry6Bi40XMmmSkGRQom0eFj5Ak5JYKJnqGsv1DK9XIdEnBbKpoamqApAEQykvnqAusRpIBNFQz+kowTB17Rolh3EpNqGMVUQvHdgpBfjdw5m16zrA4gStqVm8zolannyaEulh+wEArhhLKlCESP7kpjYiao63/QKJj3de4qgDMY9sS0C97Isf7dbg+it5HMxXk2oCn2iqKoxmknQ0IgVyymhMw/W0aYyBzkFFsC+Un5S05lmTsSTGM/UgKLzXbdclQJwrKipLl5UE0TCUSB0Jy7BQptDgtVNqkj4UabIM+lKjMDQvpJfl1Rjgk17ZR1y6g5OpJ+LDIESgaQooYjSKhisr/jLxBJbSOL4jlmRbgVOiMVgvL2EHO60Zkn9KvpGNNqXbl27ZmpjJ8oakJATTRl+LnVazYggA6/TlNSg3KmCI2v0YOw4ULUAUnbgaUJHktIYmRqZxDRKRch4EcHwFlR3fGamNHla2i0Iukk3QeFlUoVV6dcOXTlaqKimHGJDFSRaseyFLM1JAGJC/DKxaqcjfhmLQjpYcsTgmyjfsaTjVHobt7hcm9CcS9/yDhCLJ4iC9+Wno0L3itWbSOdxCJcxbV3l9dQW/4rywe0ikZesM+D9qIkWqxLq3E5ZDjYSaZQi+Eg2AV1eGUAeVfWeFptoN/V6VJpRtHPZuI/vSNlLKcA0hepeQhUHQ/pgyyk24SNgU3LrNlWq2FEzgWicHCJYlOO5oMX7ujq8rn71GxLqZTRRwfVAPJk14pXMzDFrltbQV6hxQYy0Y0yZk2ib/Bk0TZ9GdqmLRwt9MhB9TU3Fp/QcRVijKW81AJYEV7yhMCQAYBiaSeCK+25hjfEtPGbYknr7P7ZsP400ksGjQ0nJpbSViYIClgFUITFZOAykGkExXYKQsRs4B5rfSwdQ+2ya3BhVkBNjbSQqVT6ytnuggAPFxWzKrHBoKlSIiiFCBw0mQAByWGMoSZtGNsUB7WAIaB9w7PL6wlgovKIZauBTZcVGD0VFBIUJKiWpldL4yCTdWR4CSGnpsEBQOqbuJKZw3wRVedmD6iFGdEEeE6eLhu4ui77eer2iqLUSC4uvK3otSaqJlRbdVtJYE0LBa1V6vDKd4XN6HSgW0xjLmtacjoCRJBeBOxZXSASqSNNWg+XQfZHMJF2JUJlrJJuoKS1Dc7HngOnYtDobEG6j8nP9N8r6FOq6IxiMdG9KN9VCs85E3iS6UQUNfN4UKL9fRJebWZvEU7wphWjX5y5wQZkIBATbVIZjCJ/HJUEkOI00oERMMLvMEbvIL2wri2HOT7Lv940HDHiUe3A2eQ1ez8zIVh7o+3O5VFnwF0hkfHYb7/wd3zalqalUImxG89KGHa4oxmgCtda8Nx6QnuZ4zcUrL+/X8F3/q8eeLGK36VbQcvF/x0/SX5TpROvKc6KHPvdROfCSwiWFAXAZqKxjFzJ+ZqoU/W61DKCsvq2MgZqD2RIjsqoKi9A96Xq4VHntf4wWhLoE1xjcSMnRQxMjeyEFI9FjBHqwxnkxt47zju4B8miBgDLJLNza21zSrokFldGojWUH6UBXKpQFj17mTZ85ngJuI+LYxiy5a7fDqpS5lqF5tdsQaYm8Nhd0JUD2HtEzdi8drp5PS83wnIc8Sep1uexYwn8yZt3PIYIHWkTQtSTKywVF4DqdCcMFHKXEc+wXAVgQbzTlwlxqGxJS2kSE3iACUGJAMDpRi35I99YhgejmBMfW9M2TOPFR1tgEM/qlNJxGsMPS2WGqitwoSLVZ0gz/npi+rtPVMzqN6EmtWovbo5BlpRhDCyamoTvg5UB4day+zJNK24M+2MPYktAFaA6x50STNqsdBQfinSrwA/dDZkNgIFWXr0X9ckPNLrv8pSOgpw9nNXbS2ownlGad+7UBdP5SWwGZhmmxhWon1e1FGFLHm4NIQ8q/tKEneuLxOmRDUXNnpHXUlhN3VpIKF3w1ZYKno+nGIw/OJBfFRaMSMBrCyse8VTY2UnyjgE0CDW1NwL5SZWA2EkDfz5xDZiCDKsZLhDoDgj0McLBzJS7puGVgkDRggDEIq4EALhlSAKvMce6BYM1nLdpRw+MVWZnJUUPKXyZ08Vr/01Gq1E+nR9VBHXpEuwvTZVOkWLpIfRo99OrjEpNeX100cW0YWUsPUelySMdQMMWVqg9URTfpNHwduVo0bFQp5nV2OMPxE1ORkRSVBvomAeCAic03ZYRint+5Ig+QCShjzoKGPWs24oG6PLLjmLLeuVcf/+9S1UW6VOoUOYul2JOTvdcO9aeC1iTUTEujyNIohXHAKWRdx4SIT6HUaKtEEyo8kg15t9y/PJnu2n5UDbA8hEDzkGJSfXWW3edmatdZHClfZ0UQezBqDAjBoGExgjpczhIUxQaA+N+WlHdPJs10snm7qkpN0oUACudSko1VBQhkUUhpqNlSTdkWVYBFMRA0iEzhp8BBUJCEhAzSd8hq9l1z+i5IWMKqEBdQBMqsBjBrQ0PYiiNz5ghIMlBWjgGqd95MHwF6lz0mD9AhYGMNQfa6idcDZihCmXKEyghk9QEsEAQCwFQnEahdG9IUMCLDAcwAkJiCoCwASJPhVrXpNdRkqKlKOgN8QpCSqdEHr6LBGBvD4Sz6WlSpTFPzkcE/9ufYx4UIXbkZoNmcuXHj5oLkJW5YllONYFkmA+q+x3dPpVOOZyVgS2Rbz42i8RoorisRtkQ61YCCaN7K1BBJTHUbO9FOgURNaEFEQwtJJouTcchhLL6OQTjjfoI7MZBrlM78YYgbmV5AEq3K6TWXB/BwCDESUaibYelICEtFnJnKovEYocG6v5nJKy68sOT2apaAKAB9kxPN4jEdl0gfts4fc8pmXSA5EVC5CQZFQW39Om/jVOP5DhDvV72EYSFkMW6HNSUiDxtSU0QK+uRK3nO4htnU654j2ZUNYnFLjpacjpuYETfJ/Q3Po9oCrP2arteJ/c7SM2KVdYIKAaUuwGdRmqykKqmjjQdrCYhhVFSJfDr8CHkGCwgb/BEVKE5bIKqx2gZ8J0s+ee8uRTEGUlJaFjBakQ890pQe8KH7mtCeYqUKfRci2plPuH84jASZKqUD1CupoSo62jW4XPDSOLBnz0M8AstkRCkgg44R2FwGKwewBMg5ZQLrCudcsFAIgRDKPBOrXVZCbxPxFPJmD9dg868/plrvT8sgyCLQKH+GqaC2tewU3Uhbn0KQqRgt3CTaFsnfrW5iClcAYdnCRjro0IXeFqxNxEqCuVaEbrAysJilQ4RMYppp2/USY0ok3ynKtYhr4lRClJMJbUUxKN86VILlgzHaxhaxUlSxDPrVwnqNdLHHkBJHKb+FSzut+m0eR3cWdK8i7m1jKvtVpWvR/bBAugeYpq5dJ4tAqt5SUSGSUsCZ73qMXpvAxR+7v2sRAMF7HeYUDERcnhGTcm05uSScCR1CAxcOzvqtwa241OZUWtCEzY0aWmr/uvPuvqTABB8gM2S/z1utXwfNZbLnsZSMgewdNzFug6ZGJLqhiFmUyJ/LFsaJpJ5bDQWZ0H1AmiXa8VVrrmCF8gShidKGKlH8TiuwuDIXUCRD0sYqcLFyC7BLCbGQOvZT7MHDTwScNCOdjVK8oo5w4F49asrJr2JGiVpBINi9kPRNIDZ8EIaIccqD5FwJEv2CyZfsvpADCPCCU3AQQ6r80jYHSwSDg2mws1oIKcrRMyDCka75kGogMrteEDIMHoHMsWEFUXiEGQ05ggoe6L3nTCmqEX+qdL0m6kUh6u4w7rihQYc7vG5YxcgQEQ2kPFnETXU/XA8eWAKhJoSNXguGnUktuuIxNmm3YbdFtuPGgyKXIbvrwKu/ko4LewA0x4rzESrlRgNPUNaVEbXkgRcpJQkUNKWDkoNFraMHLcTgh5pMXR1YmAkorjcVsYOieb9wNqs9EirUNvusVzv2qgonQtRJsl5CiGBkLQ+lssdKg7ymDl1J77iiUj2Ls0308DghfJuip9Eoo13Da5kEWr1aWYTtur4EbN1CsCjUZYhWU0Z7DdVsAJKjNf2aNp3Q+aI2UVa2pFKoGwanUi6FkkwGF4GhByw8lZBtXp2g++TBdysnPbALgdSm47ISUvHSohWvMl9K6cAZhOhujC6wZmlFgp9P5EA1Oh6TUfItJJV8ZOHwHbkkKeKtgMvwIm05KN77P1m36fkaUuEQRdFCzqovYI4qTLAJA+qbpDifsZaOjHbYa1SdMnktKkWVNoaBaUPN9PDiW6bX0yyOh3C5OZHKDuiqpqFp8Y4mRKPMGZ8J14PRC6Hgy8W8wxFZrfNPsr+qJWFuwAyRkFVQAzjlIXrk3HMmL1SUFEVhKZi8p6nyxGdOZ3HX8VrgKMqV/6pUqAyNw16N0o9xRimj1xQ9onqnY+iffO7fMoPtghzY4+cCs9kXc8Zql5mo4BCsxoVm9NkTJTYm95TM2ARZVOZ0JIpQ50dxCVh1z9OUOw6UaAoL5hINdxRuucNA7dBYyIUP2HVTNPBjIyLWaGQJyxW6wleXVGP00RM+DJ8Av5qKLIDCyISDKekwgjsePDwiw2vy8u1FgPbtEzdBbn1uvcUkpckeONuIGK9m4wktD3r1fIUDzdW3TquuDbxrH+Q5ItaNRv4WXyHqX2nHVKLuAsWkL8DgPdGyK0NhfQrWQUwN9LRxjBadpwzpNrRUx4KucYSEtnVYfFYeObHVYE2bahTg8M0JcLywc+yWcrPqQkuqr2y+Eu8aP4/2LynLS+tzcICYceuwlLJ33OWBVVXnM7DlmC3IWpdaMTWluHeM1pzoLU+hYKbnXi4Vvh+9R1NtWy2Ys1kJvPIBGCYvAXpyDRC8czV9FXr2qNOjnW8rGl+UX/JIiBg8hsKhqBcOHd2NzxBn/5oyHbLnu/TYyYl5FUf2Zfw3Z0XcGQePvE+2/NTIpVlJSQ85bBl94serKe/70ggw75X/zchYxnIzUhq71T2oRooKVS0v28Tgj6kau2XxLtI7Cd2UFU040Wh1fG6FGmTx5d3UngJ3zL0JFXyErxdqgc37uzRbVnMXdQvL13Ju4mJRRIoLBggzXrN9tcutVQWtGFa9Sg2kaihoCeiZIBrZyDk4qDQ/9JnzM4ONZ9L4fjP1cISpl2PU2ynq40xxX3fZoJ+LxUNtccAwJ2iy08VTnHfBVJeKp7vmhhnktt9gJUEhGdH8o+ULJGuooaqmgLQE363kRPGnKISVR0XWjWR6oQAe2vKNbNgGe+EPEAeFJhOKZTSCdvQpErot6Ps5QDeGyajH9MaH/LL3C5ZFPpCUhIaHi6Ah3khseFSHyaiUoMQAYgRyAJAKuRGTQRmOyVeNDlAawCRiIV+sQiXX4AYHEC6AMujscj0uXTwhi0wIG1myLuuuuvqlnU3JoIUWSRiyQvZVzl0gmwgr3v05FWLLeVxB+rC+RMmoiH0Zgm0dsSRJRQHSAkC6BasktqXqiJMhNUBKBT73WoB4oB5T4c9iaRQKA/vht5iZnAKBjJEBDKKjJUJw7M4xxGQMyJup4KAINA8yUSLiA+QHyKQ4VnteA6eeSXSbUkC7hRVAEC2gAtvy4FA9TE0iQVdGMOypcXRGVZREakAJptGG98ytJw+P7/qPLpgU1fdVb91vV95d2y92rx21lTaVd5kte2SzROVWhvyXv/J7fsmXeS3P8la28pL73GRLv+g4jaVJ0tAl7ZMuv5WHy5klXA6R63+DwA4pjddXsI409PNLzVXIbs7Z+FSrnNUXdJJw3EE1ylyvj4fGA4cjdGNBpv20aT6ZqubQTE0b/+N3fIr78QHch9MIo4cfcBQmwzSMQhJu4Bz2oAkRWH/RI7VJ72ib6Fbc8KRuXREFJpVUUyarKt15TW3lw/NGGhu5Fkne2oZg1z5GyUf4TId3a6u7nt7M22BvN9xw7zfaWB800do+Kq3wmdva520HOaPJ1e5PfWX7Opg7puN1dLJgvYWLNxrX5dZ09UNbul68tVQ32xb/qexsoVvt6m4/5y+TFNPDljvRk0/xmZ71srMVii+mVCqY9u9cJFQYLGIRxyzBYIbBDRW8f7bkhmCTGSmLkuFk5xLiViDYU5JWBnaO9FizBMqv2Zk5ODnNclnmtuaoKNZTghlFGQ3B7mCxSPuaMSjH7IIcopw+cjFzu+ZRtR/tKEhQSxgpQhBFY9ksqRIsuW1ZRkpWiqIJAfOiuAQpwpoiRFENrDs2w85cADTLzjxgCj3Iu7ppnEI97qLHMZJJEZR1GZx9/T5DwebgwZphHCgeV3pc6GMywmSLC/qsDpq1BxJs0SGl50kErDa8hlqHt374mgEoc+w+cjjl8iUPmh8uyA8DcyNdoGQ5ubnFeDT0aRvRsV+b4ATCCtHoxTaiSbBVyTTOXf/sqRii9FSkuXhaP5Mh8GSWvCadKVEJz8zA8V5bXFzZxEeKwTRqLVvspD9y2Z2rfi0lifdLC35u0R/JC3uqQJGi2qZnTQgaGyGmeOa9WFDyM4Nfk/SSZly14O7ahuLs8dz33H6gwUm/j/fvFvwrQZXBUXxeXEv1rj8Gpf0xM5s4WhpjQ1JcyjnFMtUXdAQXRH4mF/kEFUSc46zhLVtyzkh0Li2m0I7/hEM0bm9mCWA1YXPOy2aSZG3AwybAjvFZks0VVtfNS9l2k8ldZWmQnB/JWyUxeiDgoW2PbFsW8sSep8ye+ew5n4JliiVFe0qeUf2cZlO5iz4I2hB2IOLvRX00bR3rRMwncQdu+BOLfdCSY2m/L+OPZD0Dpf1SGauKRhU2lElFqxTRJFf8jGjZXavSvpDxS1mvPVWCgIWQTCgmTiYuJm4mQQqBCYrynN0Mh1kuDwyL83O7YV7Gl7Je0rNJol17Kg0B8yPdoeR5kCJaonisAoGJDuU+wTwM3oa3rPvYumbnKD9k900u/6GHhY/FXnZ6lF1211yMdK6oSkPhKD9zhMMSH4HdbXH3/L603/ejGT8x+EVBxh+BBGkEyit2t1yOXCQL4oQ1RGCiWKyT0sT2G/DH0wwMzk++4PaKF446mGEfZs099lg6Tr/m8pTba6xHBD9S5GJ0gWDRClHIsroCngmMQ+H4aY4iXSBbxjKWMLPokYq2w1rVLhd4lnrQcC3TYRAhiTjLT8Ss+FFF5xVLr0wEJRcVcDQXLCANR0HZIRwQTjgXlF/SgY7hL6EEBchBWuSCmRLV47omSj1ogAJtKIFEbfhlK7C6PFS+oP2mTeChBRLUgXW0cpO8mBdwLkYI00xXjlUUyyCe0aIPRD7LUM+qyBmr3l8DMOC4zHpb4JzAT/fCweJ7mFCMnJxc/FiHFn0isjKig24gLYpLw6nA3Ulwi/VNZyI7ySDW60UTJJnnSoSSDp2JBO/AdT8AIiIuCo8cLoYnQsk+UxA0JYYzpW5lFr0khBfDR7HFgW5HlBliEWXI3FdL+TwPYK+I95QchBwLJGuiED1kPjKpXVd7lMFy5axSJdXmofGZGtY3YmqMxq9jyhCj5wjVSZLT+s7qO0fFKUtAzcDwCAKLX0B+A8nKwvRUma+q1qZHVxfLSZQlO6VoUeE0ARivhi1GaD0RKaxLSTtEZpIy2S1VnhEdHlh6IjfZRxobi74wvlAjocYyW5uBP4gjSaiaAZlVwZMI9t12JSNFx2tqe8Awz1tQ3nVvCfiTdRRbaVUirEl283c+UXR3tSBjKNbHEnPRT3oMwQV+4XiaY/5MsvI0sk0FEEWdCqKxw26e64IA84JY/a6Z9UD4IDtUQM5FAhOflx0znbXqqphxYSdv1cmvhfPo6jOy12G/KirFDNURfUf53OrlwHhFZUx3lORYo36ymtRZMEBR1awaWYEo95pMRNk/c8ibNROvAToDEUdBUVVpitBTKT7mW3BPHgYbtWF41a0JQeP1oNgVeCE5/SLXgzzUMYp3JgmHWzBCFwSxLqGn6kCE9zsz5yCOLCFnRgFPCJ/3f5tLRpoJ64jgYBycqFHWwaS/583oaNDoZPqcdaUk7MhXP7oZpDAuOGjOCbuuGpleK1vCDqsquLDyuvGiCFqUMEr5MLTlzMtLeiTtKazteZTsKT9zGx3Z5LAb9vVOOReQ0oB+F3iDD5I9xNax+IdlhJVFPBWFiSmLq0mxyXkqz0py4ZEbCrMSXiXdp3Gx2Ee+BAQyQDJxAffF131ZMkbBFcWxIjfJvGEiXJuCwG6jik0Ou2HfT14AIIwQcS0KIblTnw2gVVibnHZZHRw65U3ArAm3EWATAM1pN8A+gICik3yD4FzXz/bzu09ySxFUYgapUB+GtM0mpcWKNhUdjvR5p9+hIUfGfTaBtybg64NNPtgui/bObh/s9c4+H0wxOujQIWEBaYdFHHfsJKOw8BKQiJPiBMe5OffkuUkePRL0NJi1izNIL86vqb5JE2IUoAuHiFWVLOMpHSSpZRl/kcysxkToGNBkkotdkovVSvc8mlqgq5/PyJietTo+zFtRPEXFGDn+85BwTLDGKCIsqoXVkfQvJCAECTQW8KNjjB0zwhHxKIIQA1aa6I7MQZPTkJXEhkVrO+8b8mgiJsHcS4qDzHnATTvjb6Aaghb1aJD9I4UwsfcUzXDR36D6J5qvqa1NFXa7BPBWVApl8ALYqYoDmYf/gktIw6k/QvFe8ee55D+ofkCzS6+x7+IgeBXQSQqoKVt6LJAoQOZmYSNpA1mTGU0QAAmjRSCiamJYcZKUMkmFokDjYdGow0bghaAn0My0gfN4ebAmldGJUkV8sztMxUp4lpP0yYk6E1SLQxQKAzYeq0w8BLYAzhhs0Ic2grefxC/y5jDVWS+40dUflaQODaC04zSdujmzdvpYKLKfeQpS4KW4UwqmtmYO9odB9rsdHWnI7HuvMysLNUkrQQ8CWSZ1IqYD7WqoaVphcQ5kW0zqDhYA0/wJDy5lYW1fr+J65dcru14pJufOiMA0abiapok7FAXJYMDfDsLBiDsIOifYgU60ouEaVNFwKgQkyWMKAWDQgCOGJjSiAfVoRh0SuwLXf18/6LenqcVzX4lqicARr4riZvHC+IBRjsKfAYdF/znaEV3U+wXD+3HCri+ltj6UinrTyqmtl5GKbC43OqtcJTn4faekEWC0McYaZ7wJJppksiluuuW2O+66574HFG2gUeC8q5xuuMFf4vsx0CCDDTHUMMONMNIo511w0SWXXXHVDYoy2hRw0wNuXGe0ERKxm1UIsRJrZQQ+kbCQ8pMQU+kQOParbcljI2KteHgbFd2QMSH8wRRlKbBVWwr4bbxwUL0xmscQ+fkLkXORVnBFpiXUqG7g0E22Wa4KrqYVoEavHKDMWwVSHzqC/rUPRAuA1tR/cn4ZPMN4DdBXrxX07b6AXPVH/u8iMCxDko40EDQZJp2lPb66thQv6PHTsqt4I7/oukuCLSWeWL+jSiyADohF/BJTCHIbxHMOqiYqYmi5as8FbSmvADLiGHTaMmtstNVOe5iiJHPmHd/t3T2iLdpuvBgRRowRbyQbeYy1o/i4SaMp4wDzPwkGMq4Tlllhva222+1AdMZEaJ1/NsKMqOuV21QEQC6A8gB/MDHFNID/b1nP2v/zv/GHRgmAh38fph6OPqzAPj/QP9DdfxKhIEBdn4KXPoLPvvsJkK7690Ba1tbiTDXXPkucdsMh+62z3mLnzbTKDEvNMtvVnd3Od7A8RJ544/vadLTWOqVnVKGyuF4DAiLSYjAwsbBxXbTMZtet9U5eCAkZBS1dh20PN41uJxefzvf8fhKCQuISklJ6zDlpo2ummeeUs45466j+HnXMZyccttAXAzxmASsKC3Y8qhlMoLzRKlByPz6jWM47kaZGrfxPWmdBCjoKKhoOvI1E+AQgQmIwKQ0lFTUrEzMLuRYdWrXxaPeaJmLCIqK6+aXheF220xbbbLeVIKbJAfAVIC8hqYBvRyD4dwL0TqiJABo6A/1hQgziCm9BGAF2ppLVuU+xmKcUENABE5ueuxQMTJapZSpBezXTfCYoqmut6QO2CDRWHb9ejjBhqMKY4oCJIqzd0gksMXZOSx1RSB6bmdm0H+OMwaDOFQg9Z/NFYhYxbStXMH61bEUtSj+zaTMc1yHUKUoMMpQ9VM/xCz+T9blexeDz2sEqj7lPEUtu1H1jWuMhtI7DiSojLt0XwzJMQ2DFW4NN8bMCSUtluTlnTpGY4sE2zJ4xXADoHGj/jUZdHAe23Q07GYiMmccy9eF9CoeZfoI17zdRjELiw5TWLhZ5zpwq20AXftgJ43G12l2PmCB6/1kaUmU1hn5TLOXl7IMZSjuPytxnj3SQTeRGsLpUbmOdjMMXMUyvdCcP9OFNktYhDGGpJHnrtm9B8yMQI8TVT+SkX+leaGStFts8KVCLelMurrA71Pyckf9AqaGBsT6MsEODdIDBHrw4NZFtX8aKWl/8SI/fb/E+vYMJYk/stfJM4l7zFzjePcsbIKNUKCFeJTNDW8HPH0XozShyLzAbt8Sg7TFMSEwgdp3kI7Bek3JagPD0sfcrzJxUs0jEaGPFZknvmLG3mCkEo+AbbacXeq6d9NyoWFFCWwmjhwI1DE6hi0ZuaDaW0GUsPS8Wo9MW6tOwBA3NyZXHsKg3Czd97jdcYFl5NDyS7u0vNkRZKo6nJMmN5BDBvb/jCbzyjPF6TeH0EbdoxBNPph2P9tBnGCxrSalCxEXcRACePTvhlKbOUKQeEVi4GqR+rBKuyUTk1d1ahKmdI/1eR2o+mzNvQf8nwyjtO+X+pdy4AWWQRGpZwmpXtUl5uBOUtRCkmHXLSpIYwYpndQcCe1Rhk71Gz22WJ1640u9Me2/EU0dV8fLLAvLDTtm8LETU60TWn2UR7gbkAoK/aXT5pb9Tfu7YvinENfZiiCs+TF9ODxi+SEdhQR2X8/DVWhQvu2XBzhzBHkGov4FfkX23bxsgRGBqYwXfr+MF3BBR0XFS3jhwhyVaWxLN9mH2KFYeShVn4izm9y8t4e2Z09eUV5MyZyxxYeuFfu8LQdsR/dhR8xEsMpwSbtmLsodDOxctJINtvI8nDxkR50Rgib2sR26kyq2Pu3N8hfZZgIfub35/kWWvQEJ0i1yYBiBxpB9hrqT7svgoGHCkQn5nlZhjwRF0spy/daRXImpL2ZNm2t71yjJtqyY76ONTu3fbBpf7E1Y0OKAIbpb3CJypb+fFZBmk3kdA7xadwHTbKbVjkJa6nlUq/ISaqpi4bGsW37odzx5gYglxqmjL5Mnq9HJdv7LRhVnPaUQfp+XNjz0yS2KPZkd5zFm2piM9HA159mTx9oc+zTH+cJ+wFhF4rERbyZviEl30avSBrOmJrcypCyAkwyx9zSkUrw0vHlyhaIJLRL4TeBrzmPVllWSKkkv1iTdHEDZG65TfFmkb9t7k+WeMYbc66mLKmHr+1ScTvKw935+ledCH7v2qk/X0V7mP1zE+/lg+I6c9GnGiyR/9udJkmX68XPh3SJcVaZMsbfERns5EDIm12/63jG9a1SEdUUv97xnNV9RudWrbljnBWao9hgMpzQQYZPjDlM+X3p0zwnXQ0s/VM7Rz0lyFv1SbeZOrF9SSos9++2yRkMQUx9Iv/8zg8GV99hEt1GnxhuQ8yxiWOW1dU7+x0M7oJGuQY3JYYyalCa2ZO3Dr9BJuE1MPXI0Y9aRzrKgN2JQKWZoOzm6a3BRNLRCo2+RntrpnBzdu3W+xz+AcINFbb56GY++vm/RjvmHy0To0n5rfZ7vN0iBnww3xkx9sW92TAb8MM1+RRKDZeQkjfneV5Ful9yI6KDNTd2m0OCv7crMZ2rj+c4TJ7BMCV+KrGNmPE26dvmPCDcWXGNjUvhN2VS5yr3dep9f0xMszblrhoB/jj6e27/p4raL3iEvNR2B5881nwfqrVq89RebUv7E8A5WHaTtGUWgr//WpYXe81Zmf4C23lGkdnDc2RQiRHjVPYon6LoLtWchc90t0XaETeUotDTQonJ7DvlpU7VlVlvaNiqww55ZDjDzxq6VkoY3zhjxiQ+8euFv542sxWpMHGJYUBDR10I0MshBBQSCHEb9UICH4GG/5Geym2D3AzMc8yO5IQMIXV+H4bI4QLQtTBWZqMXqmmjxtD/dO6S7Ewd/GQFAsacqGfKSYoRviGxSVez0RFs5TBz1OqScMeMdcCBxTlMFUfe+GXVua64I2vBZstfG93A21xD71uKBZxIv+kOUIj7fKQ5XUt1/SWX4THm2lq3ovmTgYscAtuDFCy3t48mm1pP79XyFgMmYxVdSvJNr055rGvnOBKjYDLofkXTSLyJY08DzUVuUJpORwHM/k4pBLG9b5yIs6kjyGEWDpx8sjjL4DP3bk1h30FrFn60bhRatK/wxp9csvQ2CUjP6W17XCG1BhI+aDaS5wWPd+T+CMv8r+OrR7dbCa1lV//vz/fDHMH/99vnvVfGTx5s7NT69Cpz/n5QujCxJ/0n+3yDvtrcT6uX5wpuGrrCcYrP84R9oeY+6mkNsZT7W93Z5sM9PJGiOOLmE5yHQbl8e0dZAQZelrCyYd2mFmq5s2ZTTSJlwdwwyddQax96FMw5mGgFWDuEWspMHE6vZCsCpgzdaPZBrt/TMw2NbyMVMC4qc0an4sLjRf6bzSPWdrOxEKtZ+635HKoDvpyuwthvzfMH7qCF4sIQtVcL3if9l11nuGPImPxQCp9O/175H77/ODfY742SbHmUjEce64q8s6LbQEV8tHj7uVaolXxEqZLOzuoEAvsJXfv4k8s5enSb3+/TUfcQMN3ggji+960/fm3UWBaQe6WMbvLVl9ZcKjrOzRQE+q4+UZalIWx1yH4/mUL3W6OyWO95wQ2tX/PSJvD3htYfjsmrfObHnjWNFxx3gnXTFF/+DBAdjq0I0x2tz0aVOo+cwpZ2cX6JrPhkz0KRt8x9MFJD6E06PXsZM+sVTCdKyE3sBOMz3oRkkFgbN03ZvP4l7z3Y7kAy1t58LhtrMPOJME2cq3Oj8mRxGrJsSclMHI6dZ6C1Ge8Wjnt7wHVaEWbvvtL4i8ovc65HGG6KMMfjsCC9wRpv6W710hLGIxkb3w8QA4MdP/thAR0mhgJ3zbf0sXZfLbIHEi6LgOOaC9fcw6QmdczefDYjavJA27HfrCcWw3MKffpJrZfbZzpWeFY2atX+RaalrmWAq6BbI2RuO3iIQA+l8g7VX3SyKYQ6NBTPHdgWJxZLYjAiyrpxduyo4NrIbcCiMiIzdgnhaOoDvKnO0qoag5SdH1bE+i3AP3aNkwFyFgq7ZFxzAdpQ631rc1BDJb/eBv8/8QAC7U7LSzhw+O3uu2ten1traO+0YPHdp3FtStnh/5bmLtu4mRVfPczsyPz+1Bn9qz78Seurk9gzfn95yeqDg7AfJeh/K2HXiRVHbcduwGeTPm8Bs3SJvRh0AZKfvEvP9FZe9Hd2afyAhITXvhmvv8WU27BOWP+cFIEX318p9drxAJYlfvKlna5g1sdDm/WN++kYjSNmkgmdfozD4Wapgpeun5yrJjdUw5A5OtYTaxQXjbVey7DTiDq2+1LGZz+wMu59O5+8u7NIjAbnLn7gkxpAvX7S4r3YYt6+RuUNZWW6KwRBtBeGmdjt8dhlWKLiEvpslZF3nEDqcVfDkb+1ClmmeSWEWY7Ju91stjZuBFKZ2Se4d7+xcGpSOvtEEKiUfM8pUTpf2Qzy+QW7RahVnAV1IbpRlUoLRJBO4ZFbibHl8r8hIhy1TvhcUG3PkKJYUKl3cF27B4oXcKtniIYK7LrpfdsFTmY3WqTkimaJHc+4x6aGGJU6DoM6rFFYtSp3mSqMEgC8d4MMtcR5dGAORUDu9DEgXWrnOMuI+/t/3E9rkpH/ontIRGi3xfx1YrNfRq6GnuSay47CEsBDAoYw8Cp3U6uDsNGzQRoUByRw/ZTfsVkJwnVtnMJpVVin3yVlqQ7uK2kWBx2lvWPPR8R4cpB9u8rv69Q26lG1S/7R22Zap6Zq5T5IhQHB653A7LJR4RK67VcRKdYpnCKbk32tv/VWjrYFIkUJjUaqVRwFceXz5AFgYXvoRJ/xFdn5Dqs3r3u2GZ2dmicwLkzuAdUPx2wcPPdcSpWeVnSjmDfIXeAJB3Bt+59sXqD7/O1JnhlZXY7kTn/T3LJm8pCVdxtRcJuKzk/nYY0jnsssC79pkfw9VdLMOtSU55YcTQ1KTumM+e5/HrUcY+BOnR6ZBUH2w09cIaRlXS0zvrF+rB/lGjoql1jQKBvlFNq1V9+aNte70YV6uma/VWsRg0Lb1GjQ98znvP4uLjoBKl6UbgghbhVDes0UZhwTULe6KI2oO+UKmiUSvl59Doc1VyKq1KdeEBjyaBiNPRccXdcVglD4Kz+qqSBXbh8YVyOvZchZrNqlBdwlUN3OyTqUnS1GN2ygav9Sd2vetmiN0/Oih9NlsoGyk3C4Xy4zbA3WfFrwGUBkOva0twCEEFIur4/6/+ZWPOrJ58cSPCXzOWhvKylXIRWOHoGrCv0CVkvzMpOWXBj3UaC8z5Bg1XHjS0tcYNK2QJnZ6If6y4qLjXVqjK05g5yogeOFHFy1/seOPTQhnMYzGUYpjmxVesuhZDucDiiuTyLwY/iQ1O9KuDZJ6VSyerTBhGrayDQrWxhXxnlAowKJfd7rg6SPynLoHPP/NQxyOXaGfcQTf4wsEo24DVUpyDMOkHPOZ0tRiX1TvVAcdRPcsnB9wBr535d+TiN5FTb45f/5d75/w7XmcQFR1MxAczmgZHDv/bHe/LiPeBk3M/eWPDjm03PyZWUbdf3bpYffbgm1u+JICO62MY745Nk+SrOa+d/2PU2lcByVEb+4DrPuioCF5F3BkqLaDUvGqQFlfR8w+Vh3Nw1c/jlTsD7jB3HXbnu7FzE2MT4MGEYH/XtY2PBjax4aUa3Pe14b09gelA+56FoQW62p0Bd6piA64GsI9QSd/of4yklDjQYZZQ3JMYj1m0bS05j1GS6B3rQ12L2v91Bt8t4hGLlm4J8KwtGuDaHTKGAEK4rKkCLfGZFfj0mPpJvy2LWzKrMH1uttBvg6so+Vw7uDGHpsbi5CS506rRNlvl8ha7SlN1rK7uUFXVPbXo+4ARZZ9yaS6EQuoz0067Y8qpORMKa85PuexBllxam1araxIKiMVUwDUJlaYmrZSAl+rhFx/W170zkDJiIOZi1wIo93vN033Glmodmpqm0iG+bzzDsyUVjQzGfbRql8E32efRfrHVD7AoVZKhCKxQja6GpBCXLuYwmUIIUXplvGkCoY5OlrD946tguDVCVyoCRK6FRyOoFfXYWraeWt/IFIldMSrY9JT58BrM1u3/+Oluz/sjC6AWFZqJ5brHx2UcMgOWKuViBbNm4P3u6q27/a6fCm93J9V4rtTH43aptaJgjANg1MzUK/f0yO4Zb27yDgVz2saNLxB1uokt0JXjHKmtjiH1c7g+mQzqTHEafRwlIhQpYR5XJxbgnD+AQz53j4Dis2u3+5e3yP2+q/z5VRGARxnSDNglZJIaTWTmGaYei1NReHxbmKxSh8h8G5eKU+mxrIeZJjKpkSmEWrvpBh8fFrJYEgGXhwhYbETAVVIukcgvUsiXSKSXQDVKGWAI3KuRced7TLSrSpzjV0JVxzhSG5op8XG4XlgG+VIc3ZbZKxfT8IVhh2GIj0As9De7sDxExmbBMoBHmQZbFedDIcWZIafRNOhUnAmFFeeHXIYgiS8tT6tVZQk+TCbz4fKESlOeFkhAcZno71t0Se35AaYCff567EF8mf+KH0D+VnP/JllbiR5Dnq0n8n3TKM9oKtCZivtolS6Vb7DPpX056Qc0lCzEgAMrVFMRFkKp72UyGZBA4OUy1hMIXiL6gG1qFSxo9dGlEjeRaeHR6tV/VS2nFKPWNTJFAlcXFfifch+WZm69/74/2428P7kACCjPSCzHPeV5FdPAlCrldEVD8eL7/ZVbe/xyWX7e7UtdJXiG0MVjdKm1vGAXB3BQI2Ou3JNG7ul3Nrb2BLPbpiAJWgJPboauzFGl2jqKuJXD8Mlk/M4wx+wjixChCILJZIlYgMtqBfd7391X5Nmz0uP/uKXlUJyceY4GlCrKELqEzPpGDZn2JkOFRasoPI7NR5bLfGS2jUtFq5RY5qdUDRnfyBQKWyN0lY+yg8k6SiYfZbG3kZWYtSTSSqzrdyJxHdiAknUw2O5VyFQLm1h1qwTK9CsgaI4ulCBy6oVlAl+IoxrdcuViWnSh16EYojMgllOvotPYMjYLjgt4p2YUVJ3upMXaaD2h043XPAOgnbt2Avi4cOtpAr5n546ASuwHrf/kf76l4PPef3aqgwDt9fwbvoIbS69OH9Z3f7MUS459snN/Gf4mU6DjTQ2shhXtKYZGFSTxG3n4x+8pPPt0zTjWZDnXS4QahCaW48buyj/1eEU/6dg9C3P7yuvEeBZbTxoaGFDZU6SVbyatilfeVPbgxML1EZuW6YxVx6ou0AOyC22I2LUMZ7QqWs2AARsGJpvMh1t5SzfxgTXpzvT6EZEIahV5ZkkY4qD2r7GzMJhxVL+trfmuuvKf2tp/APx+l7+L1/ig7fU2QO7Y57bzOtsWE7H2W56WTZv37Xm7t8//drsTnPv0zhGo2SgzkoqNp4o6TulJGA+GJD45qKeLDafjyFweW+1fEyGtXxO0d+6A9HV/nIm/am0eMPtObiCVGB7KmeKkmIz2oMn6meqDJUaHJE/PtdfUJmq//56YVWOfzLSxieS5PHu5z3Z/57oye+XCxC96FHKvOlO47UMCqm8SCF4SvrjQkmZ9epkXhC+OXWpcfUOXglBnI/BQkSE9Sn3YCeh6ompkeNua/J9vtzbc/jms2TZMbAGVQpiWU3W6E43WRj2p1/E3bRrc7+h5wNS2z2flzcZDZ/iBwGGFdcTGqfWLDGYiqa5y3anioJZGhAwtGlpFE1uiQuNFYolk57rmGO+L/fvWrt3xe74MIxe1JalG2xjZYSUkJXpFfELYwuhcs6ys1OfdG5rvrLW8+FM0YbaW/yP9GEM8CQw9W362/VRKpKia8DxOM46uZgiaPY4yvgIu+h5d/Q0Wc09F/psvPzl74BmUeRND6hJZYvGN5XzVTqT+jQq2RaSlN1fJZdiwrlde1ydpb5OkasGGkVdonGYy3cbh0R1OKi9i6vlF/wsougiMtA8rSskKY74+X6cXKoOWttaYaaUioRcT8U8Wry+t8eitQlXEuOkbt2BM02VnzZTI1zSGDV4ajZcJ7YZCfZ4tOOyjm+L4fJwpnQ5Aw7go3b2dlgXFKVYbJQFBHDjwMAR3BXIq2U7eIXSxGW6xmNHOfqMFuk4HSqELvkHgKc0SmbKR3/BCvz5T2WlP5I+mJv/9j0q1QpY9tq5iSYwoz8DG6tevz6dhbZhJ4a6a1rJyba0/BM63sDfbb5SqIXVhaedkaxPD1TTd6TDlWo3NFn2OATx2EAuh6yAMpk4M1WFxv9WKMZha6DYWqTxcWXGosvLuisp7gGDkQPgA+O7RpH/y5oh/pOyPLFR4OV84s77EpY3pe73boUgzrW7SlNFInLB2pBkKRZysdXw3eVNN5nJsYlLSYCT32CAOR0W6Of2v1y5Oen97ju2TXNtHO67k6jMG+M5Xq0xVVZ63glgh1xVl6PVxJtLWuqlHwhKI/qKUN55pqsXVd3IkD+8LZVe0fS4I/sv44cTRl8ebXhrfub4xkvlXO9rO3/GV/fFXTtvfAB+Mme+Yz7pc/5IL0JG9/uysSFgiiSgVkSAUevHVsPcOlacq2oOXl0yUV0wUt5V3V5R13yiVEzHhfOSRl4m/8IzXmlhnjXke2dsJvi7YcTIRVC+uxMFUi4NTWlzQKc7H4LADLAxbArjSkgLFT+Dk67YDf2xsm2+bnVcCXf58wG43qr4UhmAUiRoMWsUTVCAZRsDAj1uvrn6HSX+ppuYcnXm+A42PBBsQ0pUtKbPOMk4C/np9wT1ffNn1ugvAyN725qwtYYlkS2QLIkEI9OIr3ReHKiYqytuDlu4trzhb3FYxWVE2eaNUnnWgEs5HXns5en/PeFOJdamY57U2Ol//2rxjYV6Bqv2BMQlFGMPvtXViDNogEv6F9TPWIEU1MLRkbTCA4V9WZwg7BY4ZikKnO2m12BpP6HVUxQywz6dmACGdOCCRTuZQJYIqw9aZrRF3AHjGLTNbwK3ip47c5z8C7i0eE/19gCcbPTLxLR/cMRK6t+DzAlQNFq8i26svYTDnqh3kBqUaB85nIt4iNNwiEm82EG4SoPzO/Hx/fsEHfi8SmPWlw2hQsGbLOj36uzO4sp23PyxYu/L09wBe1NnpBE9d50kpJZaK7YW5waxciLrBp7756v3VGIgCliazhAgbwnu8bulaapguVUKloL+U6Sm1vJxz+DDTCzwB0Lla+EAFpYq0FJhzjAHXlYr5VamaA6Uwt+TYnNaVaWCHrlZe+DuVKltKwcFSZl/OMY7kUuFqqeIqBcEcE9Bs4Cuah/2mAC9hRSPPViO1BE6+CdttzAWhZCxU1QpBnF2maCSjBGQb48xoXE1Sgry9CR34DGA8d4zHLLT70DnmCmtXMrh3mWtBarMaOUvgbGMuXoci8cCyUCM9SkDeMc6FqZuQHmMIl/0i3gKQGgsOdCaBH1ImP/GcJC92NpteoSzazWjFBs8wl3n3f4qVrP8+BBhwgCdN7Aw+8C7zAoBuQOYKPDYZPC7IX1aETwVz8tn0QiCjoKJFh/6KTAAUmP7xx4fhHv0LPU+v+FI/D4COo9PlEgAA34+AKADUIX3p/HHN2Zn3x12k7j+cuq5AyEWreagxR4+oA0DyIGu6oBhET8zBdbOl+hZXZki1bu8b9jSPa4NNm2DBqHnQmIPL9YwEtQ73n+vezlRPH8c9rNT2cQ9EXlzmLRW5fkY1HzUWycsPcOJIFyD5p+5eQEk4zbmzash3T4C79uFN5boigHL9h5KAvPOYx7Vo0wfyQ/g8aCxim4eZNYswflEhgMu9XHHbVE4TTIRktjM/vBSninNT/ub3YLZ4+Z7gvmI3dSS8otihA6jjzRrF3ctNHy0TSa/aLGdPNr+mfDO2ZgiMvEq8B/CEoVSIAMbQNQQ4MtbSpb/jFxc8WQgg8OefkN565/ufa/0S8ODx7x8AHn4k3tB3WR3ScxtYUQAIVGecwV7tPpr44nlYQv+d/XWzuLcoajR1Xl480bHfSCL+Jdy/bKo7z0tg4n/q1FtNd5BKyl4XROOh1vBWJ3GiFqNnVHEU7q5TrG70gTO1wzjygLwHrcxBG1D+cqP2jJyk0u37IILZ8yL2BF88sHogjQg7eqLXsBBkLiXl8JevTdV482GmuNxQ3APJQn4ok3KNmntPMk+7U+YJSj+cXoZQgNGzTvFD3F7VlIyeh1UaCkoj26T3XtjSr/90vqouAfa23gptyJtayXIC44WM5zJfvSermqS6fAr2avJKw3ZY0s5Kaoz/CNYNuWM/jFT5CvLLolg/q6ptVDG7AoIE8IAFaOBoggu0WYxngSJdGb9CkIYNQbvZSqHBQSuqSkoOM66Y7W29tHtHQk9Ios1OoS+c0CPeKbIaNHqGFHUZskMpSAtxkF2qGJeLuwXQOwppt6YTrgYZHrcA8lG5PStnQKU31HGrO4Co7Re9VcQcljr0s2GUgvc1964AA+/vGlRNOWogX2VgAJjXiwFLHXwC1HSfEATAuHreweDfCoBsX2Q64CLo4QU4nCL8miwBvqpmBSWsPNRF2y0/L82nLA7Z72jDC0KmrAWFj5QsaIpmWWgJFzzI42rBSgZHCj7k4Cv4Kadgf51k42zihZMMTcEbL+IX+oGDskwIByPj/MxDZACVRYS0C1NKahcU4KYTEYcLsvGezq9TMrwAjySblUPsYBFBdkphCTVxKTJe4eDKhrSTiguEo6/jIiENdrc4cHBSmOhRQBBRkf3VK9ST0chNnD1ugjpbd4mLBOgNq0RBRB44Hj/fnURYAbj5NEQcf1kqtpbG6OjxopTiKYOJ/fSqBLWLZ+JxV0YKUh3V7hXPsmL6qcioqGw5wPsoCbIhpYgudFtIajOpjKrQ48ZuAusX6JiUjkfcu8HjJ2kEyfULBKwTyjM4S+nfQ7MstO/fV5Do1RQnNHafJu43URI0D4yvuHi94rQzUtXDa3DdOeddqJaLKHyotaXQIj7JBhtl1Ua2Ojr3pmtaDsqN6/i+kV8/k4CNgrqEhZxQjEyE3NdKimZFx+rX3r/GO7rqlk7TjTZL9d3X06iHSa9+m/Q5qZ+LqvheVY2sZtRgN2jYIAPq9AJ8IrvVW95iJAoLW1w2X2A9YKXO7l+fSFE5uHj4aALC0XhCT2f8+VohxhoWKfEWO+IVbyZVCpQvlvxstkVhnghbNORW0FFhNttst8Mqq+13gAdsJYFDzHBjjDbWEA0MZVsbZjofv5NVDHFiNVKIfdNsd/vD8XS+XG/3x/P1/nx/xitinJsQVRB0hAXqiHu7vagAsY76Uiwm9apUOECm0lgrfK0mgclUcNnLy4bJSLdynViVXV/1yK9NnSnpWxkJe6/TyTSS1cuFVuv6qioiQt0MdMfWJgI9YbUUah8ufULtm+FAcfjI85AhcmFnb7QzrFtrtQifM7l2oRHaXV9G+JanI5Al0/VGICYSZEoJV/8aYU1e0DvZes/wXvXl1bLWV9Upod7ChgLhbl1mddTcG5OoxVWoUPhzVvvojLdR76lupsxqlSFXW98eP86kU1GUVsuVCD+mTSOz6XoWav/c7d3e/54QxK07leyrNEPVTP06IFQyEPQcltHPT2VdWfJfdOPybQA=) format("woff2")}
`;
export default { onload, onunload };
