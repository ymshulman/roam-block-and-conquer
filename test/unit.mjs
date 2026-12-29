// Unit tests for the pure parts (dates, parsing, stats arithmetic): node --test test/unit.mjs (after ./build.sh).
// No dependencies: extension.js runs in a small sandbox with just enough of Roam and the browser to load.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const EXPOSE = ["PROJECT_LINE_RE", "projectLine", "withTTTimes", "readTTLog", "nodeNamedIn", "logMinutes", "logTimes", "withTimes", "parseRange", "cutMiddle", "onlyTime", "splitNotes", "editedNotes", "parseWhen", "plain", "nodeTitleOf", "isJustLink", "stripEstimate", "parseEstimate", "parseBlock", "planYears", "weekStartOf", "entryMinutes", "statsGoals", "safeUrl", "BOX_RE", "TODO_RE", "splitBox", "today", "addDays", "ymd", "sumEst", "estTotal", "estMissing", "orderAfterMove", "orderToWrite", "estSummary", "byHour", "procSkipMention", "rmShiftTo", "rmRange", "calParse", "parseContainer", "weekTitle", "containerLabel", "DUE_RE", "openTimers", "planYears", "stripDue"];

function load({ now = new Date(2026, 11, 14, 12, 0), blocks = {}, settings = {} } = {}) {
  const RealDate = Date;
  // A clock that can be set: new Date() and Date.now() say `now`; new Date(y, m, d) still works.
  class FakeDate extends RealDate {
    constructor(...a) {
      super(...(a.length ? a : [now.getTime()]));
    }
    static now() {
      return now.getTime();
    }
  }
  const el = () => ({ style: {}, classList: { add() {}, remove() {}, contains: () => false }, appendChild() {}, addEventListener() {}, remove() {}, querySelector: () => null, querySelectorAll: () => [] });
  const window = {
    CSS: { escape: (s) => String(s).replace(/[^\w-]/g, (c) => `\\${c}`) },
    roamAlphaAPI: {
      data: { q: () => [], pull: (_, [, uid]) => (uid in blocks ? { ":block/string": blocks[uid] } : null) },
      util: { dateToPageTitle: (d) => d.toDateString(), dateToPageUid: (d) => `${d.getMonth() + 1}-${d.getDate()}-${d.getFullYear()}`, pageTitleToDate: () => null },
    },
  };
  const ctx = {
    window,
    document: { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: el, body: el(), head: el(), documentElement: {} },
    Date: FakeDate,
    Intl,
    console,
    setTimeout: () => 0,
    clearTimeout() {},
    setInterval: () => 0,
    clearInterval() {},
    requestAnimationFrame: () => 0,
  };
  vm.createContext(ctx);
  const src = readFileSync(new URL("../extension.js", import.meta.url), "utf8").replace(/^export default .*$/m, "");
  vm.runInContext(
    `${src}
     extAPI = { settings: { get: (k) => (${JSON.stringify(settings)})[k], set() {} } };
     globalThis.__t = { ${EXPOSE.join(", ")} };`,
    ctx
  );
  return ctx.__t;
}

test("isJustLink: links and tags are entries, other text is a note", () => {
  const t = load();
  for (const s of ["[[Website]]", "[[Newsletter]] ~3h", "[[Work]] 💼", "#Errands", "[[[p] Website]]"]) assert.equal(t.isJustLink(s), true, s);
  for (const s of ["Remember: Dana is out", "Ask [[Dana]] about budget", "Website", "---"]) assert.equal(t.isJustLink(s), false, s);
});

test("parseWhen: real dates only", () => {
  const t = load();
  assert.equal(t.ymd(t.parseWhen("12/23")), "2026-12-23");
  assert.equal(t.ymd(t.parseWhen("dec 23")), "2026-12-23");
  assert.equal(t.ymd(t.parseWhen("1/5")), "2027-01-05"); // already past this year: next year
  assert.equal(t.parseWhen("2/30"), null);
  assert.equal(t.parseWhen("13/5"), null);
  assert.equal(t.parseWhen("feb 30"), null);
  assert.equal(t.ymd(t.parseWhen("3d")), "2026-12-17");
});

test("plain: a block that refers to itself doesn't recurse forever", () => {
  const t = load({ blocks: { aaaaaaaaa: "see ((aaaaaaaaa))", bbbbbbbbb: "A ((ccccccccc))", ccccccccc: "B ((bbbbbbbbb))" } });
  assert.equal(t.plain("{{[[TODO]]}} ((aaaaaaaaa))"), "see ((aaaaaaaaa))");
  assert.equal(t.plain("((bbbbbbbbb))"), "A ((ccccccccc))");
});

test("estimates: a lone ~ stays, real ones come off", () => {
  const t = load();
  assert.equal(t.stripEstimate("Write intro ~45m").trim(), "Write intro");
  assert.equal(t.stripEstimate("about ~ 50 people"), "about ~ 50 people");
  assert.equal(t.parseEstimate("Draft ~1h30m"), 90);
  // The minutes after an hour don't need their m.
  assert.equal(t.parseEstimate("Draft ~1h25"), 85);
  assert.equal(t.parseEstimate("Draft ~1h05, then send"), 65);
  assert.equal(t.parseEstimate("Draft ~1h 25m"), 85);
  assert.equal(t.parseEstimate("Draft ~1.5h"), 90);
  assert.equal(t.parseEstimate("Draft ~45 min"), 45);
  assert.equal(t.stripEstimate("Draft #writing ~1h25").trim(), "Draft #writing");
  // Counts aren't estimates.
  assert.equal(t.parseEstimate("Interview for ~1h 25 people"), 60);
  assert.equal(t.parseEstimate("Recruit ~50 people"), null);
  assert.equal(t.stripEstimate("Recruit ~50 people"), "Recruit ~50 people");
});

test("checkbox prefix: both ways Roam writes it", () => {
  const t = load();
  assert.equal("{{TODO}} Call".match(t.BOX_RE)[0], "{{TODO}} ");
  assert.equal("{{[[DONE]]}} Call".match(t.BOX_RE)[0], "{{[[DONE]]}} ");
});

test("planYears: Jan 1 in a week that began in December includes last year's page", () => {
  const t = load({ now: new Date(2027, 0, 1, 9, 0) });
  assert.equal(t.ymd(t.weekStartOf(t.today())), "2026-12-27");
  assert.ok(t.planYears().includes(2026));
  assert.ok(t.planYears().includes(2028));
  const m = load({ now: new Date(2027, 0, 1, 9, 0), settings: { weekStart: "Monday" } });
  assert.ok(m.planYears().includes(2026)); // Monday Dec 28
});

test("entryMinutes: a session running across the cutoff counts only up to it", () => {
  const t = load();
  const e = { raw: "((abcdefghi))", minutes: 150, sessions: [{ raw: "`9:00` - `11:00` (**120'**)" }, { raw: "`12:00` - `12:30` (**30'**)" }] };
  assert.equal(t.entryMinutes(e, 9 * 60 + 30), 30);
  assert.equal(t.entryMinutes(e, 11 * 60 + 30), 120);
  assert.equal(t.entryMinutes(e, 13 * 60), 150);
  assert.equal(t.entryMinutes(e, null), 150);
});

test("stats goals: a weekdays-only goal on a Saturday is left out, not 6000%", () => {
  const t = load({ now: new Date(2026, 11, 12, 18, 0) }); // a Saturday
  const sat = t.today();
  const r = { from: sat, to: sat, live: true, cutoff: { date: sat, min: 18 * 60 } };
  const n = { uid: "n1", label: "Writing", goal: { mins: 60, per: "day" }, children: [], tasks: [], attrs: {} };
  const out = t.statsGoals(r, { byNode: { n1: 60 }, blockTracked: {} }, { nodes: { n1: n }, roots: [n] });
  assert.equal(out.length, 0);
});

test("stats goals: today counts by Schedule hours, and a day shows only daily goals", () => {
  const goals = (h, days, per, mins) => {
    const t = load({ now: new Date(2026, 11, 14, h, 0) }); // a Monday; Schedule hours are 7 to 22
    const from = days === 1 ? t.today() : t.addDays(t.today(), -1);
    const r = { from, to: t.addDays(from, days - 1), days, live: true, cutoff: { date: t.today(), min: h * 60 } };
    const n = { uid: "n1", label: "Writing", goal: { mins: 300, per }, children: [], tasks: [], attrs: {} };
    return t.statsGoals(r, { byNode: { n1: mins }, blockTracked: {} }, { nodes: { n1: n }, roots: [n] });
  };
  assert.equal(goals(7, 7, "week", 0)[0].ok, true); // nothing done yet as the week's first workday starts: not behind
  assert.equal(goals(22, 7, "week", 59)[0].ok, false); // a fifth of the week has gone
  assert.equal(goals(22, 7, "week", 60)[0].ok, true);
  assert.equal(goals(12, 1, "week", 0).length, 0);
  assert.equal(goals(12, 1, "day", 0).length, 1);
});

test("estSummary: the average of the tasks, the total, and when the average needs explaining", () => {
  const t = load();
  const near = (a, b) => assert.ok(Math.abs(a - b) < 0.005, `${a} is not ${b}`);
  const x = (est, actual) => ({ est, actual });
  // 1.17×, 1.67× and 4×: far from the total, and one task pulls it up.
  const calls = [x(30, 35), x(15, 25), x(5, 20)];
  const a = t.estSummary(calls);
  near(a.avg, 2.278);
  near(a.all, 1.6);
  assert.equal(a.skewed, true);
  assert.equal(a.off[0], calls[2]);
  near(a.without, 1.417);
  // Small tasks far from the rest: under a tenth of the time, so all of them are named.
  const b = t.estSummary([x(120, 120), x(120, 126), x(120, 114), x(120, 120), x(5, 15), x(5, 15)]);
  assert.equal(b.off.length, 2);
  near(b.without, 1);
  // Close together, one task, or two of the same size: nothing to explain.
  assert.equal(t.estSummary([x(30, 33), x(60, 60), x(45, 50)]).skewed, false);
  assert.equal(t.estSummary([x(30, 90)]).skewed, false);
  assert.equal(t.estSummary([x(60, 30), x(60, 90)]).skewed, false);
});

test("byHour: a session is split over the hours it ran in, past midnight too", () => {
  const t = load();
  const h = t.byHour([{ facts: { node: null }, e: { sessions: [{ raw: "`09:40` - `11:10` (**90'**)" }, { raw: "`23:50` - `00:10` (**20'**)" }] } }]);
  assert.deepEqual([h[9].none, h[10].none, h[11].none, h[23].none, h[0].none], [20, 60, 10, 10, 10]);
});

test("Triage doesn't group tasks by the planner's own headings on daily notes", () => {
  const t = load();
  assert.equal(t.procSkipMention("Tasks added today"), true);
  assert.equal(t.procSkipMention("Day plan"), true);
  assert.equal(t.procSkipMention("Website redesign"), false);
});

test("safeUrl: only web addresses", () => {
  const t = load();
  assert.equal(t.safeUrl("https://calendar.google.com/x"), "https://calendar.google.com/x");
  assert.equal(t.safeUrl("javascript:alert(1)"), "");
  assert.equal(t.safeUrl(" JavaScript:alert(1)"), "");
});

test("parseBlock: times and names", () => {
  const t = load();
  const b = t.parseBlock("9:00-11:30 Deep work");
  assert.deepEqual([b.start, b.end, b.name], [540, 690, "Deep work"]);
  assert.equal(t.parseBlock("Anytime").start, null);
});

test("links whose page title has brackets ([p] Website): issue #1", () => {
  const t = load();
  assert.equal(t.nodeTitleOf("{{[[TODO]]}} [[[p] Website]] #project"), "[p] Website");
  assert.equal(t.nodeTitleOf("{{[[TODO]]}} [[Writing]] #project"), "Writing");
  assert.equal(t.nodeTitleOf("#[[Website redesign]]"), "Website redesign");
  assert.equal(t.plain("Fix footer #[[[p] Website]]"), "Fix footer #[p] Website");
  assert.equal(t.plain("See [[[meso] Teams]] and [[Writing]]"), "See [meso] Teams and Writing");
});

test("plan totals: a + when some tasks have no estimate, nothing when none has one", () => {
  const t = load();
  const show = (...mins) => t.estTotal(t.sumEst(mins.map((estimate) => ({ estimate }))));
  assert.equal(show(30, 45), "~1h15");
  assert.equal(show(90, null), "~1h30+");
  assert.equal(show(null, null), "");
  assert.equal(show(), "");
  assert.equal(t.estMissing(t.sumEst([{ estimate: 5 }, {}])), "1 task has no estimate");
  assert.equal(t.estMissing(t.sumEst([{}, {}])), "2 tasks have no estimate");
});

test("your own order: moving a task, and how much of a very long list is written down", () => {
  const t = load();
  const move = (...a) => (t.orderAfterMove(...a) || []).join("");
  assert.equal(move([..."abcd"], "d", "a", false), "dabc");
  assert.equal(move([..."abcd"], "d", "b", false), "adbc");
  assert.equal(move([..."abcd"], "a", "c", true), "bcad");
  assert.equal(t.orderAfterMove([..."abcd"], "b", "c", false), null); // dropped where it was
  assert.equal(t.orderAfterMove([..."abcd"], "b", "z", false), null); // the task it was dropped by is gone
  assert.equal(t.orderToWrite([..."abcd"], "b", []).length, 4);
  const long = [...Array(200)].map((_, i) => `t${i}`);
  assert.equal(t.orderToWrite(long, "t1", []).length, 2);
  assert.equal(t.orderToWrite(long, "t1", ["t0", "t5"]).length, 6);
});

test("notes typed after --", () => {
  const t = load();
  const split = (s) => JSON.parse(JSON.stringify(t.splitNotes(s)));
  assert.deepEqual(split("Call Sam --phone 555-1234"), { text: "Call Sam", notes: ["phone 555-1234"] });
  assert.deepEqual(split("Call Sam -- phone--ask about Friday --"), { text: "Call Sam", notes: ["phone", "ask about Friday"] });
  for (const s of ["Plain - with a dash", "A --- B", "See https://a.com/x--y", "Read [[Notes -- old]]", "Run `npm --save`", "Long — dash"]) assert.deepEqual(split(s), { text: s, notes: [] });
  const edit = (a, b) => JSON.parse(JSON.stringify(t.editedNotes(a, b)));
  assert.deepEqual(edit("Call Sam", "Call Sam --phone"), { text: "Call Sam", notes: ["phone"] });
  assert.deepEqual(edit("Call Sam", "--phone"), { text: "Call Sam", notes: ["phone"] });
  assert.deepEqual(edit("Old --kept", "Old --kept --new"), { text: "Old --kept", notes: ["new"] });
  assert.deepEqual(edit("Old --kept", "Older --kept"), { text: "Older --kept", notes: [] });
});

test("a note reads as written, however long", () => {
  const t = load();
  const note = (s) => t.plain(s, null, 0, true);
  assert.equal(note("Takes ~20m, see [[Writing]] and **this**"), "Takes ~20m, see Writing and this");
  assert.equal(note("{{[[TODO]]}} Subtask #someday"), "Subtask #someday");
  assert.equal(note("x".repeat(400)).length, 400);
  assert.equal(t.plain("x".repeat(400)).length, 158);
  assert.equal(t.plain("Call Sam ~20m"), "Call Sam");
});

test("tracked time isn't a note", () => {
  const t = load();
  for (const s of ["((abc))", "((abc)) `13:53`", "((abc)) `13:00` - `13:25` (**25'**)", "{{[[TODO]]}} ((abc))"]) assert.equal(t.onlyTime(s, "abc"), true, s);
  for (const s of ["Depends on ((abc))", "((abc)) and ((def))", "((abc)) 2nd try"]) assert.equal(t.onlyTime(s, "abc"), false, s);
  assert.equal(t.onlyTime("Lunch at 13:00"), false);
});

test("long breadcrumbs lose their middle", () => {
  const t = load();
  assert.equal(t.cutMiddle("Lunch", 10), "Lunch");
  assert.equal(t.cutMiddle("abcdefghijklmnop", 9), "abcd…mnop");
});

test("a task can have formatting around the whole line, checkbox included", () => {
  const t = load();
  for (const s of ["^^{{[[TODO]]}} Call Sam^^", "__{{[[TODO]]}} Call Sam__", "**^^{{TODO}} Call Sam^^**", "{{[[TODO]]}} __Call Sam__"]) {
    assert.ok(t.TODO_RE.test(s), s);
    assert.equal(t.plain(s), "Call Sam");
  }
  assert.equal("^^{{[[TODO]]}} Call Sam^^".replace(t.TODO_RE, "{{[[DONE]]}} "), "^^{{[[DONE]]}} Call Sam^^");
  assert.ok(!t.TODO_RE.test("See {{[[TODO]]}} later"));
  assert.deepEqual([...t.splitBox("**^^{{TODO}} Call Sam^^**")], ["**^^{{TODO}} ", "Call Sam", "^^**"]);
  assert.deepEqual([...t.splitBox("{{[[TODO]]}} __Call Sam__")], ["{{[[TODO]]}} ", "__Call Sam__", ""]);
  assert.deepEqual([...t.splitBox("^^{{[[TODO]]}} Call^^ Sam")], ["^^{{[[TODO]]}} ", "Call^^ Sam", ""]);
});

test("rmShiftTo: dates move by whole weeks, to start in the month or week they're planned for", () => {
  const t = load();
  const d = (m, x) => new Date(2027, m - 1, x);
  const moved = (from, to, key) => {
    const by = t.rmShiftTo({ from, to }, key);
    assert.ok(by % 7 === 0);
    return t.rmRange(t.addDays(from, by), t.addDays(to, by));
  };
  assert.equal(moved(d(5, 3), d(5, 16), "m:2027-06"), "Jun 7 – 20");
  assert.equal(moved(d(7, 5), d(7, 16), "m:2027-06"), "Jun 14 – 25"); // back: the latest that still ends in June
  assert.equal(moved(d(7, 5), d(9, 17), "m:2027-06"), "Jun 7 – Aug 20"); // longer than June: starts in it
  assert.equal(moved(d(5, 5), d(5, 14), "w:2027-06-06"), "Jun 9 – 18");
});

test("tracked time typed by hand counts, notes that mention times don't", () => {
  const t = load();
  for (const [s, n] of [
    ["`08:30` - `09:05` (**35'**)", 35],
    ["`08:30` - `09:05` **(35')**", 35],
    ["`08:30` - `09:05` (**35’**) good call", 35],
    ["`08:30` - `09:05`", 35],
    ["8:30-9:05", 35],
    ["8:30 - 9:05 (35 min)", 35],
    ["11:30am - 1:00pm", 90],
    ["`23:50` - `00:10`", 20],
    ["`09:45` - `10:20` (**38'**)", 38], // what's written wins
    ["(**1h05'**)", 65],
    ["`08:30`", 0],
    ["2:00-3:00 is when he's free", 0],
    ["Total: **30'**", 0],
    ["Total time: **(35')**", 0], // how Time Tracker writes totals
    ["Ask about 9:30", 0],
  ]) assert.equal(t.logMinutes(s), n, s);
  assert.equal(t.withTimes("`08:30` - `09:05` **(35')** good call", 540, 600), "`09:00` - `10:00` (**60'**) good call");
});

test("a start and finish: the latest that has passed", () => {
  const t = load({ now: new Date(2026, 11, 28, 13, 20) });
  const r = (s, d = 0) => {
    const x = t.parseRange(s, t.addDays(t.today(), d));
    return x && (x.late ? "late" : [x.from, x.to].map((m) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`).join("-"));
  };
  assert.equal(r("8:30-9:05"), "8:30-9:05");
  assert.equal(r("11:30 to 12:15"), "11:30-12:15");
  assert.equal(r("12:30-1:10"), "12:30-13:10");
  assert.equal(r("9-10am"), "9:00-10:00");
  assert.equal(r("2-3pm"), "late");
  assert.equal(r("23:50-0:10"), "23:50-0:10");
  assert.equal(r("2-3", -1), "14:00-15:00");
  assert.equal(r("8:30-9:05", -1), "8:30-9:05");
  assert.equal(r("11-1pm", -1), "11:00-13:00");
  assert.equal(r("9pm-10", -1), "21:00-22:00");
  assert.equal(r("20"), null);
  assert.equal(r("9:40"), null);
  assert.equal(r("25:00-26:00"), null);
});

test("Time Tracker's logs are read, its totals aren't", () => {
  const t = load();
  const r = (s) => t.readTTLog(s)?.mins ?? null;
  assert.equal(r("10:46 - 11:02 (**16'**) #[[Website redesign]] checkin"), 16);
  assert.equal(r("{{[[TODO]]}} 09:44 - 10:02 (**18'**) Draft"), 18);
  assert.equal(r("23:50 → 00:10 (**20'**)"), 20);
  for (const s of ["Total time: **(7h02)**", "__Uncategorized__: **(19')**", "#[[Website redesign]] : **(36')**  __(0.60h)__", "Lunch 12:00 - 13:00", "10:46 something else"]) assert.equal(r(s), null, s);
  const node = (title, depth) => ({ title, depth });
  const nodes = { a: node("Work", 0), b: node("Website redesign", 1), c: node("Art", 0) };
  const tree = { nodes, byTitle: { work: [nodes.a], "website redesign": [nodes.b], art: [nodes.c] } };
  assert.equal(t.nodeNamedIn(tree, ["Work"], "website redesign"), nodes.a); // a link wins
  assert.equal(t.nodeNamedIn(tree, [], "Work on the Website Redesign"), nodes.b);
  assert.equal(t.nodeNamedIn(tree, [], "start early"), null);
});

test("editing a Time Tracker log changes only its times", () => {
  const t = load();
  assert.equal(t.withTTTimes("{{[[TODO]]}} 09:44 - 10:02 (**18'**) Draft #x", 540, 600), "{{[[TODO]]}} 09:00 - 10:00 (**60'**) Draft #x");
  assert.equal(t.withTTTimes("`09:44` - `10:02` (**18'**) ((abcdefghi))", 540, 600), "`09:00` - `10:00` (**60'**) ((abcdefghi))");
});

test("a project on a day: what's written reads back", () => {
  const t = load();
  for (const [title, h] of [["Website redesign", 60], ["[p] Website", null], ["Work", 90]]) {
    const m = t.projectLine(title, h).match(t.PROJECT_LINE_RE);
    assert.equal(m[1], title);
    assert.equal(m[2] ? t.parseEstimate(m[2]) : null, h);
  }
  assert.equal("[[Website]] call with Dana".match(t.PROJECT_LINE_RE), null);
});

test("a time block keeps the links in its name", () => {
  const t = load();
  const b = t.parseBlock("9:00-10:00 [[Client call]] with [[Dana]] #focus");
  assert.equal(b.text, "[[Client call]] with [[Dana]] #focus");
  assert.equal(b.name, t.parseBlock("9:00-10:00 Client call with Dana #focus").name);
  assert.equal(t.parseBlock("[[Anytime]]").text, "[[Anytime]]");
});

test("weeks planned before changing the first day of the week are found under the closest one", () => {
  const sunday = load({ settings: { weekStart: "Sunday" } });
  const monday = load({ settings: { weekStart: "Monday" } });
  for (let i = 0; i < 900; i += 7) {
    const d = new Date(2025, 0, 1 + i);
    for (const [from, to] of [[sunday, monday], [monday, sunday], [sunday, sunday], [monday, monday]]) {
      const key = from.weekTitle(d);
      const label = from.containerLabel(key);
      const start = from.weekStartOf(d);
      const got = to.parseContainer(label, start.getFullYear());
      const off = Math.round((new Date(got.slice(2) + "T00:00") - start) / 864e5);
      assert.ok(Math.abs(off) <= 1, `${label}: ${got}`);
    }
  }
});

test("calendar events past midnight show on each day", () => {
  const t = load();
  const parts = (a, b) => t.calParse({ summary: "x", start: { dateTime: a }, end: { dateTime: b } }).map((x) => `${x.day} ${x.allDay ? "all day" : `${x.start}-${x.end}`}`).join(", ");
  assert.equal(parts("2026-12-02T22:00:00", "2026-12-04T06:00:00"), "2026-12-02 1320-1440, 2026-12-03 all day, 2026-12-04 0-360");
  assert.equal(parts("2026-12-02T22:00:00", "2026-12-03T00:00:00"), "2026-12-02 1320-1440");
});

test("open timers: the one started last comes first", () => {
  const t = load();
  const entry = (uid, day, raw) => ({ uid, taskUid: uid, date: new Date(2026, 11, day), open: raw && { raw } });
  const plan = (...entries) => ({ sections: [{ entries }] });
  const plans = { a: plan(entry("old", 1, "`15:00`")), b: plan(entry("one", 2, "`09:00`"), entry("none", 2, null), entry("two", 2, "`10:00`")) };
  assert.equal(t.openTimers(plans).map((e) => e.uid).join(), "two,one,old");
});

test("only a date counts as a due date", () => {
  const t = load();
  assert.equal(t.stripDue("Refund due [[Steve]] due [[2026-12-09]]"), "Refund due [[Steve]]");
});

test("the week around New Year is looked for on both years' pages", () => {
  // Jan 1, 2029 is a Monday: this week's plan, made when weeks started on Sunday, is on 2028's page.
  const t = load({ settings: { weekStart: "Monday" } });
  assert.ok(t.planYears(new Date(2029, 0, 3)).includes(2028));
  assert.equal(t.parseContainer("Week 1 · Dec 31 – Jan 6", 2028), "w:2029-01-01");
});
