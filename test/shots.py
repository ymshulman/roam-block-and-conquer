# Regenerate README screenshots: from the repo root, run `python3 -m http.server 8766 &` then `python3 test/shots.py`, then resize the *-raw.png files to 1600px wide as docs/screenshots/<name>.png.
# The planner fills the window and scrolls inside it, so before each shot fit() makes the window as tall as the view's
# content (or, for Weeks, down to the end of December), so nothing is cut off at the bottom.
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/usr/bin/google-chrome"); errs=[]
    pg=b.new_page(viewport={"width":1440,"height":900},device_scale_factor=2); pg.on("pageerror",lambda e: errs.append(str(e)))
    import datetime
    pg.clock.install(time=datetime.datetime(2026, 12, 2, 11, 0))  # demo data is built around Wed Dec 2; keep shots the same any day
    pg.goto("http://localhost:8766/test/demo.html"); pg.wait_for_function("window.ready"); pg.evaluate("document.fonts.ready"); pg.wait_for_timeout(500)
    pg.click("#rp-topbar-btn"); pg.wait_for_timeout(400)
    panel=lambda: pg.locator(".rp-panel")
    W=1440
    def fit(until=None, cap=2000, pad=40):
        pg.set_viewport_size({"width":W,"height":900}); pg.wait_for_timeout(250)
        extra=pg.evaluate("""(until)=>{const sc=[...document.querySelectorAll('#rp-overlay .rp-scroll')].filter(e=>e.offsetParent&&e.scrollHeight>e.clientHeight+2);
          if(!sc.length) return 0;
          if(until){const el=document.querySelector(until); if(el){const s=el.closest('.rp-scroll'); return Math.max(0,el.getBoundingClientRect().bottom-s.getBoundingClientRect().bottom+24)}}
          return Math.max(...sc.map(e=>e.scrollHeight-e.clientHeight))}""", until)
        pg.set_viewport_size({"width":W,"height":min(900+int(extra)+(pad if extra else 0),cap)}); pg.mouse.move(W-10,880); pg.wait_for_timeout(300)
    pg.click("[data-view=day]"); pg.wait_for_timeout(400); fit(); panel().screenshot(path="docs/screenshots/today-raw.png")
    pg.locator(".rp-dayright .rp-card", has_text="Finalize homepage wireframes").locator(".rp-ctxbtn").click(); pg.wait_for_selector(".rp-modal"); pg.wait_for_timeout(300)
    bb=panel().bounding_box(); pg.screenshot(path="docs/screenshots/context-raw.png", clip=bb)
    pg.locator(".rp-modal button", has_text="Close").first.click(); pg.wait_for_timeout(200)
    pg.click("[data-view=schedule]"); pg.wait_for_timeout(500); fit(); pg.evaluate("document.querySelectorAll('.rp-sbody').forEach(e=>e.scrollTop=0)"); pg.wait_for_timeout(200); panel().screenshot(path="docs/screenshots/schedule-raw.png")
    pg.click("[data-view=stats]"); pg.wait_for_timeout(500); pg.locator(".rp-strow").first.click(); pg.wait_for_timeout(300); fit(cap=2600, pad=110); panel().screenshot(path="docs/screenshots/stats-raw.png")
    # stats-more: just the "Estimates vs actual" card
    pg.locator(".rp-stcard", has_text="Estimates vs actual").first.screenshot(path="docs/screenshots/stats-more-raw.png")
    pg.click("[data-view=days]"); pg.wait_for_timeout(500); fit(); panel().screenshot(path="docs/screenshots/days-raw.png")
    pg.click("[data-view=weeks]"); pg.wait_for_timeout(500); fit(until='.rp-mgroup[data-mstart="2026-12-01"]'); panel().screenshot(path="docs/screenshots/weeks-raw.png")
    W=1800; pg.set_viewport_size({"width":1800,"height":950}); pg.click("[data-view=master]"); pg.wait_for_timeout(300)
    pg.locator(".rp-mitem", has_text="Work").first.click(); pg.wait_for_timeout(200)
    pg.locator(".rp-mitem", has_text="Website redesign").first.click(); pg.wait_for_timeout(200)
    pg.locator(".rp-mcol").last.locator(".rp-mtask .rp-meta").first.click(); pg.wait_for_timeout(300)
    pg.mouse.move(1430,890); pg.evaluate("document.querySelector('.rp-miller').scrollLeft=0"); pg.wait_for_timeout(200); panel().screenshot(path="docs/screenshots/master-raw.png")
    pg.click("[data-proc='open:triage']"); pg.wait_for_timeout(400); panel().screenshot(path="docs/screenshots/triage-raw.png")
    pg.locator("[data-proc^='one:']").last.click(); pg.wait_for_timeout(400); panel().screenshot(path="docs/screenshots/triage-one-raw.png")
    print("errors:",errs or "none")
