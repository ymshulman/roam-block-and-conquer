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
    const n = nodeByTitle(org, e.project);
    return !(n && n.done);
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
  const keys = new Set([t.getFullYear() - 1, ...planYears()].flatMap((y) => yearIndex(y).containers.map((c) => c.key)));
  for (const key of keys) for (const e of pool(snap, key)) if (e.taskUid) add(e.taskUid, isMonthPool(key) ? "month" : "week", keyStart(key), keyEnd(key));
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
  for (const y of planYears())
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
  for (const y of planYears())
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

