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

