# Regenerate the README and Guide screenshots: from the repo root, run `python3 -m http.server 8766 &` then `python3 test/shots.py`
# (needs Playwright, Chrome and Pillow). It writes docs/screenshots/<name>.png, 1600px wide.
# The demo runs with ?labs=Alex%20Kim: Roadmaps and Collaboration on, seen as Alex Kim, and stand-in Google Calendar events for
# Schedule and Today. Keep them on in every shot. Plans are taken in Everyone (on Alex's own plan); the Master list and Triage in
# Mine + progress, how the planner opens, because in Everyone they turn green.
# The planner fills the window and scrolls inside it, so before each shot fit() makes the window as tall as the view's
# content (or, for Weeks, down to the end of December), so nothing is cut off at the bottom.
import glob, os
from PIL import Image
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/usr/bin/google-chrome"); errs=[]
    pg=b.new_page(viewport={"width":1600,"height":900},device_scale_factor=2); pg.on("pageerror",lambda e: errs.append(str(e)))
    import datetime
    pg.clock.install(time=datetime.datetime(2026, 12, 2, 11, 0))  # demo data is built around Wed Dec 2; keep shots the same any day
    pg.goto("http://localhost:8766/test/demo.html?labs=Alex%20Kim"); pg.wait_for_function("window.ready"); pg.evaluate("document.fonts.ready"); pg.wait_for_timeout(500)
    pg.click("#rp-topbar-btn"); pg.wait_for_timeout(400)
    pg.locator("[data-colens]").nth(2).click(); pg.wait_for_timeout(300)  # Everyone
    panel=lambda: pg.locator(".rp-panel")
    W=1600
    def fit(until=None, cap=2000, pad=40):
        pg.set_viewport_size({"width":W,"height":900}); pg.wait_for_timeout(250)
        extra=pg.evaluate("""(until)=>{const sc=[...document.querySelectorAll('#rp-overlay .rp-scroll')].filter(e=>e.offsetParent&&e.scrollHeight>e.clientHeight+2);
          if(!sc.length) return 0;
          if(until){const el=document.querySelector(until); if(el){const s=el.closest('.rp-scroll'); return Math.max(0,el.getBoundingClientRect().bottom-s.getBoundingClientRect().bottom+24)}}
          return Math.max(...sc.map(e=>e.scrollHeight-e.clientHeight))}""", until)
        pg.set_viewport_size({"width":W,"height":min(900+int(extra)+(pad if extra else 0),cap)}); pg.mouse.move(W-10,880); pg.wait_for_timeout(300)
    pg.click("[data-view=day]"); pg.wait_for_timeout(1500); fit(); panel().screenshot(path="docs/screenshots/today-raw.png")
    pg.locator(".rp-dayright .rp-card", has_text="Finalize homepage wireframes").locator(".rp-ctxbtn").click(); pg.wait_for_selector(".rp-modal"); pg.wait_for_timeout(300)
    bb=panel().bounding_box(); pg.screenshot(path="docs/screenshots/context-raw.png", clip=bb)
    pg.locator(".rp-modal button", has_text="Close").first.click(); pg.wait_for_timeout(200)
    pg.click("[data-view=schedule]"); pg.wait_for_timeout(1500); fit(); pg.evaluate("document.querySelectorAll('.rp-sbody').forEach(e=>e.scrollTop=0)"); pg.wait_for_timeout(200); panel().screenshot(path="docs/screenshots/schedule-raw.png")
    pg.click("[data-view=stats]"); pg.wait_for_timeout(500); pg.locator(".rp-strow").first.click(); pg.wait_for_timeout(300); fit(cap=2600, pad=110); panel().screenshot(path="docs/screenshots/stats-raw.png")
    # stats-more: the "Estimates vs actual" card, with how its first number is worked out
    pg.locator(".rp-estrow .rp-xnum").first.hover(); pg.wait_for_timeout(300)
    cb=pg.locator(".rp-stcard", has_text="Estimates vs actual").first.bounding_box(); tb=pg.locator(".rp-estrow .rp-xtip").first.bounding_box(); top=tb["y"]-16
    pg.screenshot(path="docs/screenshots/stats-more-raw.png", clip={"x":cb["x"]-10,"y":top,"width":cb["width"]+20,"height":cb["y"]+cb["height"]+10-top}); pg.mouse.move(W-10,880)
    pg.click("[data-view=days]"); pg.wait_for_timeout(500); fit(); panel().screenshot(path="docs/screenshots/days-raw.png")
    pg.click("[data-view=months]"); pg.wait_for_timeout(500); fit(); panel().screenshot(path="docs/screenshots/months-raw.png")
    pg.click("[data-view=weeks]"); pg.wait_for_timeout(500); fit(until='.rp-mgroup[data-mstart="2026-12-01"]'); panel().screenshot(path="docs/screenshots/weeks-raw.png")
    # Labs: all roadmaps, then Book proposal with a stage picked, then Today in Mine + progress
    pg.locator(".rp-rmbtn").click(); pg.wait_for_timeout(600); fit(); panel().screenshot(path="docs/screenshots/roadmaps-raw.png")
    pg.locator(".rp-rmtab", has_text="Book proposal").click(); pg.wait_for_timeout(500)
    pg.locator(".rp-rmcell[data-rmstage]").nth(2).click(); pg.wait_for_timeout(300); fit(); panel().screenshot(path="docs/screenshots/roadmap-raw.png")
    pg.click("[data-view=day]"); pg.wait_for_timeout(500)
    pg.get_by_text("Mine + progress").first.click(); pg.wait_for_timeout(600); fit(); panel().screenshot(path="docs/screenshots/collab-raw.png")
    W=1800; pg.set_viewport_size({"width":1800,"height":950}); pg.click("[data-view=master]"); pg.wait_for_timeout(300)
    pg.locator(".rp-mitem", has_text="Writing").first.click(); pg.wait_for_timeout(200)
    pg.locator(".rp-mitem", has_text="Book proposal").first.click(); pg.wait_for_timeout(200)
    pg.locator(".rp-mcol").last.locator(".rp-mtask .rp-meta").first.click(); pg.wait_for_timeout(300)
    pg.mouse.move(1430,890); pg.evaluate("document.querySelector('.rp-miller').scrollLeft=0"); pg.wait_for_timeout(200); panel().screenshot(path="docs/screenshots/master-raw.png")
    pg.click("[data-proc='open:triage']"); pg.wait_for_timeout(400); panel().screenshot(path="docs/screenshots/triage-raw.png")
    pg.locator("[data-proc^='one:']").last.click(); pg.mouse.move(1430,890); pg.wait_for_timeout(400); panel().screenshot(path="docs/screenshots/triage-one-raw.png")
    # Team, in Days: the same week for you and your team (?team=1 gives the teammates plans)
    W=1600; pg.goto("http://localhost:8766/test/demo.html?labs=Alex%20Kim&team=1"); pg.wait_for_function("window.ready"); pg.evaluate("document.fonts.ready"); pg.wait_for_timeout(500)
    pg.set_viewport_size({"width":W,"height":900}); pg.click("#rp-topbar-btn"); pg.wait_for_timeout(400)
    pg.click("[data-view=days]"); pg.locator("[data-colens]").nth(2).click(); pg.wait_for_timeout(300)
    pg.locator("[data-coact=teamview]").click(); pg.wait_for_timeout(500); fit(); panel().screenshot(path="docs/screenshots/team-raw.png")
    print("errors:",errs or "none")
for f in glob.glob("docs/screenshots/*-raw.png"):
    im=Image.open(f).convert("RGB"); im.resize((1600,round(im.height*1600/im.width)),Image.LANCZOS).save(f.replace("-raw","")); os.remove(f)
