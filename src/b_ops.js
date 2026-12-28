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
