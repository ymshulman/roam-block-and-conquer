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
      const after = s.slice(at + m.length).replace(DUE_STRIP_RE, "").replace(/#\[\[(?:[^\[\]]|\[[^\[\]]*\])+\]\]|[#~]\S+/g, "").replace(re, "");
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
function coDone(full) {
  if (full.coDone) return full.coDone;
  const org = organize(full);
  const by = {};
  // Only done tasks that name a category, project or milestone (or sit on its page), not every DONE in the graph.
  const titles = org.tree ? [...new Set(Object.values(org.tree.nodes).map((n) => n.title).filter(Boolean))] : [];
  if (!titles.length) return (full.coDone = by);
  const rows = q(
    `[:find ?uid ?s ?pt :in $ [?t ...] :where [?d :node/title "DONE"] [?b :block/refs ?d] [?r :node/title ?t] (or [?b :block/refs ?r] [?b :block/page ?r]) [?b :block/string ?s] [?b :block/uid ?uid] [?b :block/page ?p] [?p :node/title ?pt]]`,
    titles
  );
  for (const [, s, pt] of rows) {
    if (pt === projectsTitle() || !DONE_RE.test(s)) continue; // done tasks, not blocks that just mention [[DONE]]
    const links = [...s.matchAll(/\[\[((?:[^\[\]]|\[[^\[\]]*\])+)\]\]|#([\w\-/]+)/g)].map((m) => m[1] || m[2]);
    // The deepest node it names (else its page), and everything above it, like an open task.
    const named = links.map((t) => nodeByTitle(org, t)).filter(Boolean);
    const pick = (list) => list.reduce((a, c) => (!a || c.depth > a.depth ? c : a), null);
    for (let n = named.length ? pick(named) : nodeByTitle(org, pt); n; n = n.parent) by[n.uid] = (by[n.uid] || 0) + 1;
  }
  return (full.coDone = by);
}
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
  const done = coDone(full);
  const t = today();
  const row = (c) => {
    const open = nodeTasks(c).length;
    const d = done[c.uid] || 0;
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
  {
    id: "collabShare",
    when: () => !!coMe(),
    name: "Collaboration: teammates see",
    description: CO_SHARE_TIP,
    get action() {
      const items = ["My time blocks", "Only my tasks"];
      const v = items[coHides(coMe()) ? 1 : 0];
      return { type: "segmented", items, value: v, pick: (x) => x !== v && act(() => coSetShare(x === items[1]), "what teammates see").then(() => refreshSettings()) };
    },
  },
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
@media (max-width: 600px){#${PANEL_ID} .rp-rail{display:none} #${PANEL_ID} .rp-lens .rp-pill{padding:0 8px}}
`);
