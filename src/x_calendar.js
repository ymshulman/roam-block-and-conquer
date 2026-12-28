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
