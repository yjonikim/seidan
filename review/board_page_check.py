#!/usr/bin/env python3
"""seidan review/board_page_check.py: the technique board's page (board.html) in a real browser, at 380 and 1100 px.

    python3 -m http.server 8765          (in the repo folder, in another terminal)
    pip install playwright               (uses an installed Chrome: set CHROME to its path if it is not /usr/bin/google-chrome)
    python3 review/board_page_check.py [http://localhost:8765]

Not part of the normal test run. It opens the page with nothing saved (the form must be empty and nothing drawn), then
with one made-up chart saved under the main page's key, and uses it. Every line it prints starts with OK or BAD.
"""
import json, os, sys
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8765"
CHART = {"Made-up chart": {"name": "Made-up chart", "date": "2000-01-01", "time": "12:00", "clockoff": 0, "stdoff": 0, "lat": 51.5, "lon": 0, "gender": "female", "solartime": True}}
bad = 0
def say(ok, what, info=""):
    global bad
    if not ok: bad += 1
    print(("OK  " if ok else "BAD ") + what + (f"  [{info}]" if info and not ok else ""))

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    for width, height in ((380, 800), (1100, 900)):
        tag = f"{width}px:"
        # nothing saved: an empty form, nothing drawn
        ctx = browser.new_context(viewport={"width": width, "height": height}); pg = ctx.new_page(); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(BASE + "/board.html"); pg.wait_for_function("document.getElementById('status').textContent.length > 0")
        say(pg.evaluate("['pname','bdate','btime','clockoff','stdoff','lat','lon'].every(id => document.getElementById(id).value === '')") and pg.is_hidden("#out") and pg.is_hidden("#profileBar"), f"{tag} with nothing saved the form is empty and no board is drawn")
        pg.click("#calcBtn"); say(pg.is_visible("#errbox") and "Date" in pg.inner_text("#errbox"), f"{tag} Show the board on an empty form gives one plain sentence", pg.inner_text("#errbox"))
        say(not errs, f"{tag} no script error on the empty page", errs); ctx.close()

        # one saved chart: the page opens on it
        ctx = browser.new_context(viewport={"width": width, "height": height}, accept_downloads=True)
        ctx.add_init_script("if (!localStorage.getItem('calculador.profiles.v1')) localStorage.setItem('calculador.profiles.v1', %s)" % json.dumps(json.dumps(CHART)))
        pg = ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(BASE + "/board.html"); pg.wait_for_selector("#board .sg", timeout=90000)
        m = pg.evaluate("""() => { const R = SeidanBoardPage.result(), q = (s) => document.querySelectorAll(s).length, de = document.documentElement, b = document.getElementById('board'), sc = document.getElementById('scroll');
          return { pieces: R.rows.reduce((n, r) => n + r.tracks.reduce((k, t) => k + t.segs.length, 0) + r.events.length, 0), drawn: q('#board .sg') + q('#board .ev'), clusters: R.clusters.length, marks: q('#board .cm'), listed: q('#clusters button'),
            pageW: de.scrollWidth, viewW: de.clientWidth, boardW: b.scrollWidth, boxW: sc.clientWidth, name: document.getElementById('pname').value, gloss: document.getElementById('gloss').checked,
            saved: localStorage.getItem('calculador.profiles.v1'), rows: [...document.querySelectorAll('#board .rh')].map(e => e.textContent).join('|') }; }""")
        say(m["name"] == "Made-up chart" and m["drawn"] == m["pieces"] and m["pieces"] > 200, f"{tag} the page opens on the first saved chart and draws every period and event ({m['drawn']})", m)
        say(m["marks"] == m["clusters"] == m["listed"] and m["clusters"] > 0, f"{tag} every cluster has its mark on the axis and its line in the list ({m['clusters']})", m)
        say(m["rows"].count("|") == 11, f"{tag} twelve rows", m["rows"])
        say(m["pageW"] <= m["viewW"], f"{tag} the page itself does not scroll sideways", m)
        say((m["boardW"] > m["boxW"]) if width < 900 else (m["boardW"] <= m["boxW"] + 1), f"{tag} the board " + ("scrolls inside its own box" if width < 900 else "fits its box without scrolling"), m)
        say(m["gloss"], f"{tag} English glosses are on by default, as on the main page")
        # labels stay put while the strips scroll
        if width < 900:
            pg.evaluate("document.getElementById('scroll').scrollLeft = 300")
            x = pg.evaluate("[...document.querySelectorAll('#board .lab')].map(e => Math.round(e.getBoundingClientRect().left - document.getElementById('scroll').getBoundingClientRect().left))")
            say(max(x) <= 2 and min(x) >= 0, f"{tag} the strip labels stay at the left edge while the strips scroll", x[:5]); pg.evaluate("document.getElementById('scroll').scrollLeft = 0")
        # a tap on a period, on an event, on a cluster
        seg = pg.locator("#board .sg").nth(2); seg.scroll_into_view_if_needed(); seg.click()
        d = pg.inner_text("#detail"); say(pg.is_visible("#detail") and "→" in d and "PROFECTIONS" in d, f"{tag} a tap on a period shows its dates and words", d[:120])
        ev = pg.locator("#board .ev").first; ev.scroll_into_view_if_needed(); ev.click(force=True)
        d = pg.inner_text("#detail"); say("progressed" in d or "natal" in d, f"{tag} a tap on a tick shows the event", d[:120])
        box = ev.bounding_box(); say(box["width"] >= 9 and box["height"] >= 14, f"{tag} a tick is wide enough to tap ({box['width']:.0f} x {box['height']:.0f} px)")
        pg.locator("#clusters button").first.click(); d = pg.inner_text("#detail")
        say(" rows: " in d and pg.evaluate("document.querySelector('#board .cm.on') !== null"), f"{tag} a tap on a cluster line marks it on the board and lists its boundaries", d[:120])
        # keyboard: one Tab stop a strip, arrows walk along it
        pg.locator("#board .sg").first.focus(); pg.keyboard.press("ArrowRight")
        say(pg.evaluate("document.activeElement === document.querySelectorAll('#board .ln.pe')[0].querySelectorAll('.sg')[1]"), f"{tag} the right arrow moves to the next period of the strip")
        say(pg.evaluate("[...document.querySelectorAll('#board .ln.pe, #board .ln.es')].every(l => l.querySelectorAll('button[tabindex=\"0\"]').length <= 1)"), f"{tag} one Tab stop a strip")
        # by keyboard alone, from the button above the board through every strip: the focused piece is never under the detail box
        pg.evaluate("document.activeElement.blur(); window.scrollTo(0, 0)"); pg.focus("#csvBtn"); under = []; stops = 0
        for _ in range(45):
            pg.keyboard.press("Tab"); pg.wait_for_timeout(80)
            q = pg.evaluate("""() => { const a = document.activeElement; if (!a.closest('#board')) return null; const r = a.getBoundingClientRect(), d = document.getElementById('detail').getBoundingClientRect();
              return { t: a.title.slice(0, 60), under: r.bottom > d.top && r.top < d.bottom, out: r.top < 0 || r.bottom > innerHeight }; }""")
            if q is None: break
            stops += 1
            if q["under"] or q["out"]: under.append(q["t"])
        say(stops >= 20 and not under, f"{tag} every strip reached with Tab ({stops}) is in view and clear of the detail box", under[:3])
        # switches redraw; the glosses go
        before = pg.inner_text("#board"); pg.uncheck("#gloss"); pg.wait_for_function("document.getElementById('status').textContent.includes('strips')", timeout=90000)
        after = pg.inner_text("#board"); say(before != after and "Ding-Goat" in before and "Ding-Goat" not in after, f"{tag} unticking the glosses redraws the board without them")
        say(json.loads(pg.evaluate("localStorage.getItem('calculador.board.v1')"))["gloss"] is False and pg.evaluate("localStorage.getItem('calculador.profiles.v1')") == m["saved"] and pg.evaluate("localStorage.getItem('calculador.gloss')") is None, f"{tag} the switch is kept under the page's own key; the saved charts and the main page's toggle are untouched")
        # another birth time: the old board does not stay beside it
        pg.fill("#btime", "13:00")
        say(pg.is_hidden("#out") and pg.is_disabled("#csvBtn") and "Press Show the board" in pg.inner_text("#status"), f"{tag} a change of the birth data takes the board away and says so", pg.inner_text("#status"))
        pg.click("#calcBtn"); pg.wait_for_selector("#board .sg", timeout=90000)
        # a span that cannot be: nothing stays on screen
        pg.fill("#from", "1990"); pg.fill("#to", "1995"); pg.click("#calcBtn")
        say(pg.is_visible("#errbox") and "birth year" in pg.inner_text("#errbox") and pg.is_hidden("#out") and pg.is_disabled("#csvBtn"), f"{tag} a span before the birth clears the board and says why", pg.inner_text("#errbox"))
        pg.fill("#from", "2027"); pg.fill("#to", "2028"); pg.click("#calcBtn"); pg.wait_for_selector("#board .sg", timeout=90000)
        with pg.expect_download() as dl: pg.click("#csvBtn")
        csv = open(dl.value.path(), encoding="utf8").read(); want = pg.evaluate("SeidanBoard.toCsv(SeidanBoardPage.result())")
        say(csv == want and csv.startswith("row,start,end,label,detail\n") and dl.value.suggested_filename == "seidan-board-2027-2028.csv", f"{tag} Download CSV gives the engine's table for the span on screen")
        say(not errs, f"{tag} no script error in use", errs)
        pg.screenshot(path=f"/tmp/board-page-{width}.png"); ctx.close()
    browser.close()
print(f"{'BAD: ' + str(bad) + ' line(s) failed' if bad else 'all lines OK'}")
sys.exit(1 if bad else 0)
