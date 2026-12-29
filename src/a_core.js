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

