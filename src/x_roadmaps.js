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
      if (pt === projectsTitle() || !DONE_RE.test(s)) continue; // done tasks, not blocks that just mention [[DONE]]
      const links = [...s.matchAll(/\[\[((?:[^\[\]]|\[[^\[\]]*\])+)\]\]|#([\w\-/]+)/g)].map((m) => m[1] || m[2]);
      // The deepest stage it names (a task tagged with a project and its milestone counts for the milestone), else its page.
      const named = links.map((t) => nodeByTitle(org, t)).filter(Boolean);
      const n = named.length ? named.reduce((a, c) => (c.depth > a.depth ? c : a)) : nodeByTitle(org, pt);
      if (n) (by[n.uid] = by[n.uid] || []).push(parseEstimate(s) || 0);
    }
  } catch (e) {}
  return (snap.rmDone = by);
}
/* Everything about one roadmap. A stage's plan is when you'll work on it, its start and end (its due date is separate); its forecast follows its pace:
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
      <label class="rp-rmcap">Room for <input data-rmcap value="${cap ? cap / 60 : ""}" placeholder="${tracked ? Math.round(tracked / 60) : "–"}" inputmode="decimal"> h a week</label>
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
      <label>Time</label><span class="rp-rmestf"><span><input class="rp-date rp-rmhrs" data-rmest="${esc(s.node.uid)}" value="${s.estOwn ? +(s.estOwn / 60).toFixed(1) : ""}" placeholder="${s.est ? +(s.est / 60).toFixed(1) : "–"}" inputmode="decimal"> hours</span><small>Optional: how long the whole stage takes.${s.estOwn ? "" : s.est ? " Empty: its tasks' estimates add up to this." : ""}</small></span>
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
  for (const y of planYears())
    for (const { key } of yearIndex(y).containers) {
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
const rmLastStep = () => undoStack[undoStack.length - 1];
RM_LAB.planned.push((title, key, fromKey) => rmAskApart(title, { by: "plan", key, fromKey, step: rmLastStep() }));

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
  const follow = new Set([s]);
  for (const x of rm.stages)
    if (x !== s && x.plan && x.dep && follow.has(x.dep)) {
      follow.add(x);
      if (x.start) await rmSetAttr(x.node.uid, "Starts", `[[${dayTitle(addDays(x.start, shift))}]]`);
      await rmSetEnd(x, addDays(x.plan.to, shift));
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
      const saved = act(async () => {
        await rmSetPlan(s, d.from, d.to);
        if (due) await setNodeDue(s.node, d.to);
        await rmNote(rm.node, `${s.label} placed on ${shortDate(d.from)} → ${shortDate(d.to)}${due ? ", its due date too" : ""}`);
      }, "place stage");
      rmAfterDates(saved, s, null, clash && say);
      return true;
    },
  });
}
/* Once new dates are written: ask if they've left a plan behind, then say what was held back for it (about its due date). */
function rmAfterDates(saved, s, was, say) {
  saved
    .then(() => rmAskApart(s.title, { by: "dates", was, step: rmLastStep() }))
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
      const saved = act(async () => {
        // Dragging only the end keeps how the stage starts (a date, or after another stage).
        if (mode === "r") await rmSetEnd(s, d.to);
        else await rmSetPlan(s, d.from, d.to);
        await rmNote(rm.node, `${s.label} moved to ${shortDate(d.from)} → ${shortDate(d.to)}`);
      }, "move stage");
      rmAfterDates(saved, s, had, clash && say);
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

