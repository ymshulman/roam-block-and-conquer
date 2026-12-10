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

