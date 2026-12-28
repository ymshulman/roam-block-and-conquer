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
