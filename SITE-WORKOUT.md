# Site workout, 2026-12-10

Branch `site-workout`, started from main fd05676. Real-browser run of the parts
of the site that had not been exercised since the shared-engine refactor.

How it was run: `python3 -m http.server` on the repo folder, driven by
Playwright (playwright-core) with the Google Chrome for Testing 158 binary
already on the machine, headless. Desktop pass at 1280x900, phone pass at
390x844 (2x, touch). Console errors, page errors, failed requests and dialogs
were logged at every step. Test charts: the owner's public test chart
(1988-08-18 20:44 +10/+9, 37.5665 N 126.978 E, female) saved as "Test Seoul",
plus three invented ones ("Synthetic Bravo", "Synthetic Polar" at 69.65 N,
"Synthetic Delta" in the southern hemisphere).

Limits of this setup: the sandbox blocks fonts.googleapis.com, so the Gowun
Batang web font never loaded and every screenshot shows the fallback serif.
Spacing on the live site can differ slightly. The only console errors in the
whole run were that blocked font request and a 404 for /favicon.ico (the repo
has no favicon).

## Results

All six items were exercised in real headless Chrome (none needed the
simulated-DOM fallback). No page errors and no error box at any step.

1. **Synastry tab: pass, one bug fixed.** Six comparisons at desktop and phone
   width. Five were checked against `node synastry.js` for the same data
   (timed/timed, with the polar chart on either side, "time unknown" on either
   side): character-for-character identical. Western-only, same-chart and
   no-system cases behave. Copy text puts the full listing on the clipboard.
   *Bug (app.js, renderSynPick):* with one saved chart both selects start on
   it; after saving a second chart, Person B stayed on Person A's chart, so the
   tab opened as "Joni vs Joni" and Compare answered "Pick two different
   charts". Seen in the first run (default A/B logged as Joni / Joni). Fixed:
   B moves to another chart in that case, a choice the user made is kept.
   Confirmed in Chrome after the fix (Joni / Synthetic Bravo).
2. **Blind test tab: pass.** Under three ticks gives the hint. A 4-chart packet
   builds, with no names in the chart blocks and no birth date, time or
   coordinates; the chart on screen is restored afterwards. Copy packet works.
   Scoring with a missing answer is refused; with two answers swapped the page
   says 2 of 4, 29.2%, and `node blind.js verify` accepts the reveal line
   against the packet's commitment and `node blind.js score` gives the same
   2 of 4 (29.17%). Test and answers survive a reload. Replace (confirm) and
   Discard (confirm) work; "list the names" off drops the names line.
   Not compared: the site packet's chart blocks against `blind.js pack`, which
   prints a different, longer block format by design (positions spot-checked
   equal).
3. **Export / import: pass.** The downloaded seidan-charts.json equals
   localStorage. After `localStorage.clear()` and reload (only the seeded
   chart left), importing brought all charts back; the four test charts are
   field-for-field identical and every chart tab's HTML is identical to before
   the export. Re-import asks before overwriting. Broken JSON gives "Import
   failed: ..."; an array file with one bad date imports the good entry and
   reports the skipped one; a name with HTML in it is shown escaped.
   Note, not a bug: the seeded "Joni" chart has no `solartime` field, and
   import writes it back with `solartime: true`, which is what a missing field
   already means.
4. **Wheel PNG: pass.** Downloads "<name>-wheel.png", a valid 1200x1200 PNG;
   looked at it: paper background, colours resolved, all glyphs and lines there.
5. **Visual pass: no broken layout; five things for the owner to judge**
   (nothing changed, all look older than the refactor):
   - North Indian diamond: the red centre title ("Rasi", "Navamsa D9") sits
     exactly on the crossing of the two diagonals, so the lines run through the
     text. Hard to read, worse for the longer D9 title.
   - South grid: the red lagna slash is drawn from the cell's top-left corner
     straight through the sign abbreviation in that cell.
   - South grid: sign abbreviations are the first two letters, so Meena/Mesha
     are both "Me", Vrishabha/Vrischika both "Vr", Karka/Kanya both "Ka", and
     "Ma"/"Me" also read like Mars/Mercury. Positions are fixed, so nothing is
     wrong, only ambiguous.
   - Wheel: the "Asc" label touches the outer ring (the "c" meets the line),
     at both widths and in the PNG.
   - Phone ZWDS: text in the Body palace sits tight against its dashed frame.
   Otherwise clean at 1280 and 390: wheel (with and without transits), BaZi
   pillar boxes and luck row (scrolls sideways as intended), ZWDS grid with
   detail on and off and glosses on and off, both Jyotish styles, varga
   tables. At 390 the Jyotish panel scrolls sideways (wide table), which the
   stylesheet intends; the page itself never does.
6. **Polar synastry: pass.** "Synthetic Polar" (69.65 N) against two charts, in
   both seats and with "time unknown": no errors; the overlay line reads
   "House overlays (whole-sign / Placidus; Porphyry for Synthetic Polar, born
   inside a polar circle)" and matches the CLI. The polar chart's own tabs and
   wheel render (Porphyry spokes), and its blind-packet block carries the
   Porphyry note and Po column.

## Tests after the fix

run-tests 87, tests-bazi-zwds 518, tests-cli 91, tests-gloss 121,
tests-jyotish 56, tests-site 522, tests-synastry-tree 19, tests-timing 6540,
tests-vargas 42, tests-west 3135, selftests synastry 21 / tree 10 / blind 7,
tests-dlr.py 109: all pass. `node chart.js 1988-08-18 20:44 +10 +9 37.5665
126.978 female` is byte-identical to main fd05676.

## Also noticed

- `__pycache__/dlr.cpython-313.pyc` is tracked in the repo and changes every
  time tests-dlr.py runs; it probably wants to be in .gitignore. Left alone.
- No favicon, so every load logs one 404.
- No regression test was added for the Person B default (tests-site.js runs
  on a DOM stub; the fix was confirmed in Chrome only).
