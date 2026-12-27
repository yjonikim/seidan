# seidan 星団: repo map

This file is the map. Part 1 is for the owner, in plain words. Part 2 is for agents, terse and exact.

## Part 1. The map, in plain words

### How the pieces fit

The math lives in a few "engine" files: one for Western astrology, one for the Chinese systems (BaZi and Zi Wei Dou Shu), one for Jyotish, plus a shared toolbox (extras.js) for second-tier techniques and for the one rule that turns a degree into printed text. Two front ends sit on top of the same engines: chart.js prints a chart as text in the terminal ("the command line"), and app.js draws it on the website. The side commands (synastry, partnership screen, blind test, megacalendar, election calendar, technique board) reuse those same engines, so a fix in an engine shows up everywhere at once. The Da Liu Ren caster (dlr.py) is the exception: it is a separate Python program that shares nothing with the rest.

### Every file, and what to call it

| File | What it is for | Say this to point a Clood at it |
|---|---|---|
| **Engines (the math)** | | |
| core-west.js | Western positions, Ascendant/MC, houses, sect, dignities, lots, aspects, transits, progressions, solar arc | "the Western engine" |
| core-chinese.js | True solar time, BaZi pillars and luck pillars, 神煞, the ZWDS board and flying 四化 | "the Chinese engine" |
| core-jyotish.js | Ayanamsa, sidereal positions, nakshatras, vargas, yogas, dashas, panchanga, Sadhe Sati | "the Jyotish engine" |
| extras.js | Second-tier techniques (firdaria, releasing, profections, solar return, stars, mansions, higher vargas, ashtakavarga, karakas, BaZi extras), the English gloss dictionary, the degree-printing rule, and the search for the next sunset or sunrise | "extras" or "the gloss dictionary" or "the rounding helper" |
| shadbala.js | Jyotish six-fold planetary strength | "the shadbala module" |
| core-elect.js | The election strike calendar's math: when each rule starts and stops holding, the pool, the hour finder. Its header defines every rule | "the election engine" |
| core-board.js | The technique board's math: every timing technique laid over a span of years as periods and dated events, the handover list and the clusters. Also the sky searches megacal shares with it (crossings, stations, eclipses, the Ascendant through the bounds). Its header defines every row | "the board engine" |
| **Site (the website)** | | |
| index.html | The page itself: layout, styles, and the list of scripts it loads | "the page HTML" |
| app.js | Everything the website does: draws the tabs, wheel and boards, saves charts in the browser, import/export, blind-test tab | "the site code" |
| tint.js | The color code of the main page: decides which word gets which color (stems, branches, signs, aspects, the four transformations). The colors themselves are at the top of index.html | "the color code" |
| elect.html | The strike calendar's own page (linked from the top of the main page): layout and styles | "the strike calendar page" |
| elect-app.js | Everything that page does: draws the year, the day panel, the rule switches, the hour finder, keyboard use, saves rules in the browser, CSV and calendar downloads | "the strike calendar page code" |
| board.html | The technique board's own page (linked from the top of the main page): layout and styles | "the board page" |
| board-app.js | Everything that page does: reads the birth form or a saved chart, draws one strip per technique along a shared line of years, marks the clusters, shows a piece's dates on tap or hover, CSV download | "the board page code" |
| **Command line** | | |
| chart.js | Prints one full chart as text; the command-line twin of the site | "the CLI" or "chart.js" |
| cliargs.js | Checks command-line input (dates, offsets, coordinates, flags) for chart.js, synastry.js, tree.js, blind.js, megacal.js, elect.js, board.js | "the argument checker" |
| **Side commands** | | |
| synastry.js | Two charts read against each other, all four systems; also runs the site's Synastry tab | "synastry" |
| tree.js | Scored partnership screen for one question (a hypothesis, not a validated score) | "the tree screen" |
| blind.js | Blind chart-matching tests: build a packet, verify, score, odds | "the blind test" |
| megacal.js | Ranked calendar of loud transit days over a date span, with CSV and phone-calendar export | "the multi-hit calendar" or "megacal" |
| elect.js | Year-at-a-glance calendar of what to avoid when starting something: bad time struck, doubtful time shaded, the rest left to search; also lists concrete windows (`--find`) | "the strike calendar" or "elect" |
| board.js | The technique board: twelve timing techniques side by side over a span of years, facts only (periods, lords, handover dates, exact hits), then every handover in one list and the stretches where several techniques turn together | "the technique board" or "board" |
| dlr.py | Da Liu Ren board caster, pure Python, standalone | "the DLR caster" |
| **Tests and checks** | | |
| run-tests.js | The original quick known-answer suite (91 checks); `--full` also runs the board suites (not the review one) | "the quick tests" |
| tests-west.js, tests-timing.js | Western positions and timing techniques against Swiss Ephemeris numbers | "the Western tests", "the timing tests" |
| tests-bazi-zwds.js, tests-gloss.js | BaZi and ZWDS against an independent reference; English beside every Chinese term (chart.js `--gloss`, `--fly` and `--daily` included, and synastry) and no change by `--gloss` in the Western and timing sections | "the BaZi tests", "the gloss tests" |
| tests-jyotish.js, tests-vargas.js | Jyotish against Swiss Ephemeris and PyJHora; higher vargas, Vimsopaka, karakas | "the Jyotish tests", "the varga tests" |
| tests-torture-jyotish.js | What the second Jyotish stress test left behind: seven findings, all fixed | "the Jyotish torture tests" |
| tests-site.js | Runs the real site code without a browser and compares it with chart.js | "the site tests" |
| tests-tint.js | The color code: every stem, branch and sign gets the right element, no letter changes, every color is readable on its ground | "the color tests" |
| tests-cli.js | Bad input, flags, and random fuzzing for chart.js, synastry.js, tree.js, blind.js | "the CLI tests" |
| tests-synastry-tree.js | Synastry and tree share the engine fixes | "the synastry tests" |
| tests-elect.js | Every edge of the 2027 strike calendar against Swiss Ephemeris, its rules, finder and command line | "the election tests" |
| tests-elect-page.js | The strike calendar page's own code against elect.js, and the page itself in use, in a very small browser written inside the test | "the election page tests" |
| tests-elect-review.js | The checks the strike calendar's independent reviewer wrote: seven findings, all fixed, and four things to keep | "the election review tests" |
| tests-elect-review2.js | The checks of the second independent review (the page, and the fixes), all fixed | "the second election review tests" |
| tests-elect-wide.js | Every edge of the strike calendar 2026-2031, all rules and variants, against a second Swiss Ephemeris reference; elect-wide/README.md says how it is made | "the wide election tests" |
| tests-board.js | The technique board against a Swiss Ephemeris reference, against what chart.js and megacal already print, its always-true rules (no gaps, handovers = the rows' boundaries), its command line, and 120 random charts | "the board tests" |
| tests-board-page.js | The board page's own code against the engine: every period and event on a strip at the right place with the engine's words, and what the page files load and store. No browser | "the board page tests" |
| tests-board-review.js | The checks the board's independent reviewer wrote: eight findings, all fixed, and two things to keep | "the board review tests" |
| tests-dlr.py | DLR audit, every board under both schools, and the DLR answer key (golden/dlr.json: 720 boards and the instants they turn on, made by golden/tools/make_dlr.py) | "the DLR tests" |
| tests-golden.js, golden/ | The answer key: about fifty invented charts, all four systems, with right answers worked out by outside programs, and the one command that checks seidan against them (golden/README.md explains it) | "the golden tests", "the answer key" |
| review/ | The independent fresh-eyes harness (Python + pyswisseph), elect_page_review2.js, the strike calendar page in a real browser, board_ref.py, which prints the board's Swiss Ephemeris reference, board_ref2.py and board_cn_ref.py, the board reviewer's own references (board_ref2_dump.js feeds them), and board_page_check.py, the board page in a real browser; not part of the normal test run | "the review harness" |
| **Records** | | |
| README.md | What the tool does, flags, conventions | "the README" |
| AUDIT-2026-12.md | December audit: what was fixed, test list, open items | "the audit" |
| REVIEW-FRESH-EYES.md | Independent accuracy check; its three questions for the owner have since been settled (see the note at its top) | "the fresh-eyes review" |
| REVIEW-ELECT.md | Independent review of the strike calendar: what was wrong (F1 to F7, fixed), and the questions of doctrine still open for the owner | "the election review" |
| REVIEW-ELECT-2.md | Second independent review, of the page and of those fixes: R1 to R10 (fixed), and two questions still open for the owner | "the second election review" |
| REVIEW-BOARD.md | Independent review of the technique board: what was wrong (B1 to B9, fixed), what was left (B10; B11 has since been fixed as W1 of TORTURE-WEST.md), and the questions still open for the owner | "the board review" |
| TORTURE-WEST.md | Second round of trying to break the Western side: what was covered, W1 and W2 (fixed), four questions open for the owner | "the Western torture test" |
| TORTURE-CHINESE.md | Second round of trying to break the Chinese side: what was run, what was wrong (C1 to C4, fixed), school questions for the owner | "the Chinese torture test" |
| TORTURE-JYOTISH.md | Second Jyotish stress test: what was covered, what was found (J1 to J7, fixed), and the questions of school still open for the owner | "the Jyotish torture report" |
| STITCH-2026-12-26.md | What the branch of 26 December 2026 puts together (board, `--daily`, three stress tests), what changes in print, and one numbered list of every question still open for the owner | "the stitch note" |
| STITCH2-QUESTIONS.md | The 31 open questions of STITCH-2026-12-26.md in plain words, each with a recommendation, and what the check of that branch found, fixed and ran | "the question sheet" |
| QUESTIONS.md | The question archive: every question of taste or school that has come up, in dated batches, with what seidan does now; settled ones at the bottom. None needs an answer | "the question archive" |
| SITE-WORKOUT.md | Real-browser test of the site, with visual nits | "the site workout" |
| fixtures-pyjhora.json, fixtures-shadbala.json, fixtures-elect-swiss.json, fixtures-elect-swiss-wide.json, fixtures-board-swiss.json | Stored reference answers the tests compare against | "the fixtures" |
| **Borrowed libraries (one copy each, for the site and the command line)** | | |
| libs.js | Loads the three files below for the command line and the tests; its header says how to update one | "the library loader" |
| astronomy.browser.min.js | Planet positions (astronomy-engine). Do not edit | "the vendored libraries" |
| lunar.js | Chinese calendar and pillars (lunar-javascript). Do not edit | |
| iztro.min.js | ZWDS board (iztro). Do not edit | |

### Which piece is it?

- A degree prints one minute apart in two places: the truncating helper `signDegMin` / `fmtDegMin` in extras.js.
- The website looks wrong but the command line is right: app.js (or index.html for layout). If an engine change does not show on the site, check the `?v=` number on its script tag in index.html.
- A word has the wrong color, or none: tint.js. The color itself, or the small key above a tab: index.html.
- A planet, house, aspect, lot or dignity is off: core-west.js.
- A BaZi pillar or luck pillar (or its start date) is off: core-chinese.js, with `baziLunar` and `luckPillars` in extras.js. A whole day off, near the date line: `dateLineDays` in core-chinese.js.
- The day-by-day BaZi list (`--daily`) is off: `baziDays` in core-chinese.js; the relation wording comes from synastry.js; the printing (and its English under `--gloss`) is in chart.js. Command line only so far, not on the site. Each row is the pillars a birth at the birthplace would have at noon of that date on the chart clock, made by the same `pillars()` as the natal chart (so beside the date line too). The "Pillars for DATE" line and the "Year ... (as of ...)" line use the same function (`pillarsOn`), so they cannot differ from the list.
- A ZWDS star or palace is off: core-chinese.js (iztro does the placements).
- A Chinese term has no English, or the wrong English: the `GLOSS` dictionary in extras.js.
- A Sanskrit term has no English under `--gloss`, or on the site's Jyotish tab: `EN`, `EN_SITE` and `glossTerms` in core-jyotish.js (`glossJyotish` in app.js puts them on the page). In synastry: `MATCH_EN` in synastry.js.
- Firdaria, zodiacal releasing, profections, solar return, fixed stars, lunar mansions: extras.js.
- The planetary hour, or Shadbala's lord of the hour, is off near the poles: `nextSunCrossing` in extras.js, which core-west.js and shadbala.js both call.
- A Jyotish position, nakshatra, varga (D1-D30), dasha or yoga is off: core-jyotish.js. D16-D60, Vimsopaka, ashtakavarga, chara karakas: extras.js. Shadbala: shadbala.js.
- A command accepts bad input or rejects good input: cliargs.js (and the option list at the top of the command).
- The website and the command line disagree on a star or a pillar, or a borrowed library needs updating: libs.js.
- Synastry or the tree screen: synastry.js or tree.js (synastry.js also holds the BaZi relation tables the Chinese engine uses).
- The loud-days calendar: megacal.js only.
- The strike calendar: a rule, an orb or an edge is off: core-elect.js. The printout, a flag, the CSV or JSON: elect.js. Its page looks wrong, or a switch, the day panel or a download misbehaves: elect-app.js (elect.html for layout).
- The technique board: a date, a lord, a missing or extra line, a handover or a cluster is off: core-board.js (a BaZi or ZWDS line: `baziSpan` / `zwdsSpan` in core-chinese.js). A flag or the way it prints: board.js. Its page looks wrong, or a tap, a switch or the download misbehaves: board-app.js (board.html for layout).
- Da Liu Ren board: dlr.py only. It is Python and separate from everything else.
- Saved charts, import/export, toggles that stick between visits: app.js. With nothing saved the page opens on an empty form. Save and import take only a chart that `validateChart` accepts; the page opens on the first saved chart that passes it (board.html: `firstUsable` in board-app.js).

### The technique board

What it is: one command that lays every timing technique seidan knows side by side over a span of years, so you can see which techniques turn over when. It prints facts only: periods, their lords, the dates they hand over, and exact hits. It gives no verdict, no score and no reading; nothing in it says a date is good or bad.

How to run it (made-up chart; the birth arguments are chart.js's):

```
node board.js 2000-01-01 12:00 +0 +0 51.5 0 female                       # next year and the nine after it
node board.js 2000-01-01 12:00 +0 +0 51.5 0 female --from 2027 --to 2030 --only fird,zr,dasha --gloss
node board.js 2000-01-01 12:00 +0 +0 51.5 0 female --csv board.csv       # one flat table for a spreadsheet
```

The rows, by the short names `--only` takes: `prof` annual profections, `fird` firdaria, `return` solar returns, `prog` secondary progressions, `transit` Jupiter-to-Pluto transits and Mars stations, `eclipse` eclipses on natal points, `bounds` the Ascendant through the bounds, `zr` zodiacal releasing from Fortune and Spirit, `dasha` Vimshottari, `jtransit` Jyotish transits and Sadhe Sati, `bazi` luck and year pillars, `zwds` Zi Wei decade and year. After the rows come HANDOVERS (every boundary date of every row in one list) and CLUSTERS (stretches of 30 days in which three or more different rows have a boundary; `--cluster-days`, `--cluster-min`).

On the website it is its own page, board.html, linked from the top of the main page: the same birth form (or a saved chart), then one horizontal strip per technique along a shared line of years. A block is a period, a tick is a dated event, and the tinted bands are the clusters. Tap or hover a piece to read its dates. On the page English glosses are on by default, as on the main page.

What it does not do: it does not interpret, rank or score; it does not say which technique is right; it does not count the once-a-year turnovers (birthday, 立春, lunar new year) toward clusters unless asked (`--cluster-yearly`), because every chart has them every year; dates are UT calendar days, not local ones; English beside Chinese and Sanskrit terms is off unless `--gloss` is given, as in chart.js.

## Part 2. For agents

### Setup and run

Nothing to install: a plain clone runs. The libraries are files in this repo, loaded through libs.js.

```
node chart.js DATE TIME CLOCK_OFF STD_OFF LAT LON male|female [flags]
node chart.js 2000-01-01 12:00 +0 +0 51.5 0 female --only west     # fake data
```

- DATE `YYYY-MM-DD` (1583-2999); TIME `HH:MM` (chart.js requires a time); offsets in hours, decimal or `+5:30`, -12..+14. CLOCK_OFF includes DST; STD_OFF does not (same number when no DST). LAT strictly between -90 and 90; LON -180..180, east positive.
- `--only west,bazi,zwds,jyotish,timing` (aliases western, vedic): prints only those sections. Use it to keep output small; a full chart is long. `--fly` adds zwds; `--transit`, `--return`, `--mansion`, `--daily` always print.
- Other flags: `--asof DATE`, `--transit DATE`, `--return YEAR`, `--fly [DATE]`, `--full`, `--gloss` (English beside every Chinese term of the BaZi, ZWDS and `--daily` output, and in ‹ › after every Sanskrit term of the Jyotish section; the Western and timing sections never change), `--std-time`, `--mansion N [--days D] [--tz OFFSET]`, `--daily [N]` (BaZi day by day from the --asof date, default 14 days; always prints), `--firdaria equal|proportional`, `--firdaria-nodes middle|end`, `--av jhora|alt`, `--sb double,raman-values,modern-mean,declination,raman-war,degree-moola,equal-hora`, `--karakas 7|8`. Unknown or repeated flags are a one-line error, exit 1.
- `node synastry.js DATE TIME|- CLOCK STD LAT LON GENDER --name NAME [--self "..."] [--selfname N] [--only ...]`
- `node tree.js DATE TIME|- CLOCK STD LAT LON GENDER --name NAME [--line] [--self "..."]`
- `node blind.js odds N | score "REVEAL" "A=..,B=.." [--commit HASH] | verify "REVEAL" HASH | pack roster.json [--out DIR]`
- `node megacal.js DATE TIME|- CLOCK STD LAT LON GENDER --from DATE --to DATE [--csv FILE] [--ics FILE]` (more options in its header)
- `node board.js DATE TIME CLOCK STD LAT LON GENDER [--from YEAR] [--to YEAR] [--only prof,fird,return,prog,transit,eclipse,bounds,zr,dasha,jtransit,bazi,zwds] [--csv [FILE]] [--gloss] [--deep] [--std-time] [--firdaria ...] [--firdaria-nodes ...] [--return-place LAT LON] [--circ-key ptolemy|naibod] [--cluster-days N] [--cluster-min K] [--cluster-yearly]` (default span: next year and the nine after; at most 40 years; a full ten-year board takes about 3 s and 650 lines, so use `--only`)
- `node elect.js [--from DATE] [--to DATE] [--tz ZONE|OFFSET] [--rules common|strict|lenient|wide|FILE.json] [--set KEY=VALUE,...] [--pool LIST] [--natal "DATE TIME CLOCK STD LAT LON GENDER"] [--csv FILE|-] [--json FILE|-]`, or with `--find [--min H] [--moon-to benefic [--moon-to-struck]] [--asc SIGNS] [--asc-ruler] [--lat N --lon E] [--top N]` (no chart needed; default calendar year 2027, New York; `--help` lists every key)
- `python3 dlr.py YYYY-MM-DD HH:MM CLOCK_OFF LAT LON [--birth Y|Y-M-D --gender f|m] [--guiren a|b] [--question "..."]` (stdlib only; bad args exit 2)
- Site locally: `python3 -m http.server` in the repo folder, open the page. No build step.

### Tests

All pass as of 2026-12-26. Each suite exits nonzero on failure. Full set takes about 6 minutes.

```
node run-tests.js            # 91, ~1 s (--full also runs tests-board.js and tests-board-page.js)
node tests-west.js           # 3188, ~3 s
node tests-bazi-zwds.js      # 560, ~30 s
node tests-jyotish.js        # 56, ~7 s
node tests-vargas.js         # 42, ~8 s
node tests-torture-jyotish.js  # 16, ~10 s (the checks left by the second Jyotish stress test)
node tests-cli.js            # 149, ~26 s (--fuzz N [--seed S] for more)
node tests-site.js           # 727, ~8 s
node tests-tint.js           # 78, under 1 s (the color code; run it with tests-site.js when tint.js, app.js or the palette in index.html changes)
node tests-synastry-tree.js  # 135, ~9 s
node tests-timing.js         # 6540, ~50 s
node tests-gloss.js          # 132, ~60 s
node tests-elect.js          # 5259, ~25 s (ends with a table of how far each kind of instant is from Swiss Ephemeris)
node tests-elect-page.js     # 167, ~17 s (elect-app.js against elect.js, and the page in use; run it when either, elect.html or core-elect.js changes)
node tests-elect-review.js   # 14, ~6 s (the reviewer's checks; run it with tests-elect.js)
node tests-elect-review2.js  # 8, ~2 s (the second reviewer's checks; run it with tests-elect-page.js)
node tests-elect-wide.js     # 61199, ~8 s (tables per year and per strip; after a deliberate rule change see elect-wide/README.md)
node tests-board.js          # 170, ~2 min (--quick leaves out the 120 random charts: 167, ~30 s; --fuzz N [--seed S]; prints its largest gaps from Swiss Ephemeris)
node tests-board-page.js     # 85, ~12 s (board-app.js against core-board.js; run it when either or board.html changes)
node tests-board-review.js   # 13, ~30 s (the reviewer's checks; run it with tests-board.js)
node tests-golden.js         # 66861, ~10 s: all four systems against the answer key in golden/
node synastry.js --selftest; node tree.js --selftest; node blind.js --selftest; node megacal.js --selftest; node elect.js --selftest
python3 dlr.py --selftest; python3 tests-dlr.py   # 150 checks (part 7 reads golden/dlr.json, made by golden/tools/make_dlr.py)
```

Run the suite(s) for the files you touched before proposing a merge; run tests-site.js too whenever an engine or app.js changes, and tests-cli.js whenever arguments change. Run tests-golden.js after any change to an engine, libs.js or a vendored library. Its answers are made by the scripts in golden/tools; never type one in by hand or widen a tolerance to get a pass (golden/README.md says how to read a failure). review/ needs pyswisseph and is not part of the normal run.

### Architecture rules

- The math lives once: core-west.js, core-chinese.js, core-jyotish.js, extras.js, shadbala.js. chart.js only parses arguments and formats text; app.js only renders, stores and wires. A fix goes in the engine, never duplicated in chart.js or app.js.
- Engines are pure: plain inputs in, plain data (or text lines) out; no DOM, no console, no `process`, no reading the clock ("today" is passed in). The astronomy library is passed in as `A`.
- Every engine file works in both Node and the browser via the `IS_NODE` switch at its top: `module.exports` under Node, a `window.Seidan*` global in the browser (SeidanWest, SeidanChinese, SeidanJyotish, SeidanExtras, SeidanShadbala, SeidanSynastry). Keep that pattern in any new shared file.
- One copy of each borrowed library, for the site and for Node. Under Node take them from libs.js (`const { A, Solar, astro } = require("./libs.js")`), never from an npm package by name: a separate install drifted from the site once (iztro 2.7.1 against 2.6.1, wrong ZWDS boards on the site for 23:xx births at a lunar month-end). tests-site.js fails if a script does.
- index.html loads the vendored libraries (tagged with their version numbers, which must match libs.js), then synastry.js, extras.js, shadbala.js, the three core-*.js files, tint.js, then app.js, each with a `?v=N` cache-buster. Bump the number of any script you change so browsers fetch the new copy.
- The color code is for eyes only. tint.js (global SeidanTint) takes finished markup and adds `<span>`s, never a letter: visible text, copied text, the blind packet, the synastry text, the JSON export and the saved wheel PNG are the same with and without it (tests-site.js runs app.js both ways). The palette is defined once, as CSS variables at the top of index.html, each at 4.5:1 or better on its ground. Color text on its way into `innerHTML`, never inside `fmtLon` / `fmtSid` (the blind packet prints those), and never a chart name. The page's words name two colors, "Day master in red" and "red/gold center lines": the red frame and label of the day master, `--tense` (a red) and `--flow` (a gold) keep them true. The keys are drawn with CSS `content`, so they are not in the page's text. No red = bad or green = good. The board and the strike calendar are deliberately left out: the board's tones only tell neighbours apart, and the calendar's marks have meanings of their own.
- Printed positions truncate to the arcminute through one helper, `signDegMin` in extras.js (orbs: `fmtDegMin`; Jyotish via `sidDegMin`, which calls it). 29°59′59″ prints 29°59′, never the next sign. Do not add a rounding formatter. (Exception left as is: transit orbs in chart.js round.)
- The varga rules exist once (`vargaSignAt` in core-jyotish.js); `vargaSign` in extras.js and shadbala.js read them from there. The Lahiri ayanamsa and mean node exist only in core-jyotish.js.
- tests-west.js evaluates chart.js source in its own scope and calls `placidusHouse`, `natalAspects`, `boundLord`, `faceLord` by those names. The functions live in core-west.js; chart.js pulls them in under those names on one line. Keep that line.
- elect.html is a separate page, not a tab: it loads astronomy.browser.min.js (same version tag as index.html), extras.js, core-west.js, core-elect.js, then elect-app.js, each with `?v=N`; bump the number there too when one of them changes. elect-app.js only draws, stores and wires: its first half is DOM-free functions (exported under Node for tests-elect-page.js), and its window, CSV and chip text must stay the same as elect.js prints (the tests compare them). The Moon's line and the lines on how a window goes on are made once, in core-elect.js (`moonLine`, `joins`). Do not take the engine's words apart on the page: an aspect carries its numbers as `asp`. It ships with no chart and no place filled in. In elect-app.js, `C` is the run on screen and is null whenever none is (first load, working, dates that cannot be): make files and open days from `C` only, and never leave a calendar standing beside settings it was not made with (`blank`). Whatever comes out of storage goes through `cleanState`, `cleanSets` or `natalOf`; own sets are a Map, read afresh before each write. Whatever redraws a control puts the focus back on it. Every day of every row is a button of class `dc`, one Tab stop per row (`stopAt`, `neighbour`); the pool row's are also called `cell`, which is what review/elect_page_review2.js counts. tests-elect-page.js uses the page in a small DOM of its own, without layout, so a change of layout needs a real browser: run review/elect_page_review2.js (its header says how; no line may start with BAD), and look at 320, 380, 768 and 1100 px. That was last done on 2026-12-24, together with a comparison of every cell, strip, number and finder line of 2027 with elect.js under five settings.
- megacal.js is its own command (not loaded by chart.js or the site); its rules are frozen as v1 in its header, so a rule change is a new version, not an edit. Do not grow chart.js output for megacal's sake.
- core-elect.js is a pure engine like the core-*.js files (global SeidanElect in a page, after core-west.js and extras.js). index.html does not load it; elect.html does. The sky is passed in: `skyOf(A)`, or `skyOfTable()` on the measurements in `elect.js --json`, which rebuilds the calendar without the astronomy library. Rule and dial names, defaults and the four sets are those of the owner's strike calendar page: keep them the same on both sides (the few that exist only here are listed above DEFAULTS). What a day letter means is written above `days()` (with `shadeInPool` off the Pool goes by clear time alone: letters, counts, windows and finder alike), what the hour finder promises above `find()`; the text of a window (`fromTo`, `joins`, `beyond`, `moonLine`) is made there once for command and page; review/elect_find_ref.py checks a printed `--find` list against both, minute by minute. The questions of doctrine in REVIEW-ELECT.md section 2 are the owner's: do not settle one in passing. A new rule needs its instants cut exactly (`cross`, `track`), a line in its header, and a line in the second reading in tests-elect.js. Do not grow chart.js for it.
- core-board.js is a pure engine (global SeidanBoard in a page) and board.js only parses arguments and prints (tests-board.js fails if board.js touches the sky). The board states facts only: do not add a verdict, a score, a ranking or a sentence of interpretation to any label, note or heading (tests-board.js keeps a list of verdict words). A row is tracks of periods (`segs`, start included, end excluded) and dated `events`; a track marked `continuous` must tile the span, and HANDOVERS must stay the union of the rows' boundaries: both are tested on every random chart. Each row takes its periods from the engine that owns the technique (firdaria, releasing and the solar-return moment from extras.js, dashas from core-jyotish.js, `baziSpan` / `zwdsSpan` from core-chinese.js): a new row goes the same way, not into board.js. megacal.js takes its daily crossings, stations, eclipses and circumambulation from core-board.js (`dailyLons`, `dailyCrossings`, `groupByGap`, `dailyStations`, `eclipsesBetween`, `boundStays`): megacal's v1 rules are frozen, so those functions must keep giving megacal the same numbers (its self-test and tests-board.js check). fixtures-board-swiss.json is printed by review/board_ref.py (pyswisseph, about 3 minutes); never edit it by hand.
- board.html is a separate page like elect.html: it loads the three vendored libraries, synastry.js, extras.js, core-west.js, core-chinese.js, core-jyotish.js, core-board.js, then board-app.js, each with `?v=N`, and the numbers of the files it shares with index.html must be index.html's (tests-board-page.js compares them): bump all the pages together. board-app.js only draws, stores and wires; its first half is DOM-free functions exported under Node (`layout` places every period and event on the axis, `detailOf` is what a tap shows). It takes labels and details whole from the engine and never rewords or colours them by meaning: the two tones of a strip only tell neighbours apart. `R` is the board on screen and is null whenever none is (`blank`). It keeps `calculador.board.v1` (span and switches); it reads `calculador.profiles.v1`, `calculador.gloss`, `calculador.firdsubs` and `calculador.firdnodes` and never writes them. It ships with no chart. tests-board-page.js has no browser in it, so a change of layout or wiring needs review/board_page_check.py (its header says how; every line must start with OK) at 380 and 1100 px. That was last done on 2026-12-26. The questions in REVIEW-BOARD.md section 2 are the owner's: do not settle one in passing. A change of any birth field, year or cluster number calls `blank`: no board stands beside settings it was not made with.
- dlr.py is standalone Python 3, stdlib only; it imports nothing from the JS side.
- Do not edit astronomy.browser.min.js, lunar.js, iztro.min.js by hand. To update one, follow the header of libs.js.
- The site ships with no example chart: the page is public, so with nothing saved the form opens empty. Do not seed one.
- Site state lives only in the browser's localStorage, keys prefixed `calculador.`: saved charts `calculador.profiles.v1`, blind test `calculador.blind.v1`, toggles `calculador.gloss`, `.av`, `.firdnodes`, `.firdsubs`, `.jystyle`, `.karakas`, `.mansion`, `.vargaMore`, `.zwdetail`. The strike calendar page keeps `calculador.elect.v1` (rules, the set they came from, pool, zone, view, place, finder), `calculador.elect.sets.v1` (own rule sets) and `calculador.elect.natal.v1` (its optional chart); it reads `calculador.profiles.v1` and never writes it. The board page keeps `calculador.board.v1` and only reads the main page's keys. Renaming a key loses users' saved data.

### Workflow rules

- Work on a side branch. Never commit or push to main directly. Main moves only by fast-forward, after the owner explicitly says go. GitHub Pages serves main, so main is the live site.
- The repo is PUBLIC. Never commit real names, birth dates, times or places of real people. Use obviously invented test data.
- Do not change what the owner's charts print (conventions, rounding, defaults) without asking; that is her call.
- A question of doctrine or taste that comes up goes into QUESTIONS.md (a dated batch, numbers never reused) with what seidan does now. The owner follows no single school: do not press for answers; where two parts of seidan contradict each other, say that separately.
- Keep reports back to the main thread short: what changed, which tests ran and passed, anything left open.

### Known limits and gotchas

- Dates are limited to 1583-2999 (the libraries disagree on the calendar before the Gregorian switch).
- Planet longitudes are within about 18″ of Swiss Ephemeris for 1900-2050 (astronomy-engine precision). In elect.js that is, for 2026-2031, typically 7 s for the Moon, 20 s the Sun, 40 s Mercury to Mars, 1.3 min Jupiter and 3 min Saturn; slow edges near a station are off by up to 56 min (Jupiter), 55 (Saturn), 37 (Mars), 24 (Venus), 15 (Mercury), 8 (Sun) and 1.5 (Moon). D20+ varga cells for a planet within ~20″ of a division edge are undecided.
- After about 2100 the Moon, dashas and later the angles are indicative only (Delta-T guess); before 1800 the Moon drifts 15-45″.
- BaZi keeps the day at 23:00 while ZWDS rolls it, so 23:xx births show dates one day apart. Documented, not a bug.
- True solar time takes its date from the longitude, except beside the date line (Samoa, Tonga, Kiritimati, the Chathams, eastern Chukotka, the western Aleutians), where it takes the date the birth clock keeps. The test is an offset more than 20 hours from longitude / 15, in the clock offset and the standard offset alike: real date-line places are 20.5 to 26 hours off (Attu in summer time is the closest), all others about 4 at most. An offset in between belongs to some other zone (a birth typed in New York time for Seoul, a standard offset left at the +9 the site's form opened with until 2026-12-22) and leaves the date to the longitude. So do not date by the standard offset alone; callers of `trueSolarLocal` / `chineseTime` pass both offsets.
- dlr.py has its own copy of that 20-hour rule (`date_line_days`, the twin of `dateLineDays`: change both or neither). It has only the one offset, which therefore has to be the one in force at the place. In a clock more than 20 hours away any place is read as a date-line place (Los Angeles typed in New Zealand summer time lands a day late; the JS side is saved by its standard offset); in a nearer clock a date-line place is dated by longitude (Samoa typed in UT, a day early, on the JS side too). At solar 23:00 dlr.py keeps the day, as BaZi does; `--day-boundary zishi` rolls it, as ZWDS does.
- dlr.py finds the month general (月将) and 立春 from a finer Sun beside those instants: right to about a minute, two after 2100. (Until 2026-12-26 a cast up to 13 minutes from the change could get the wrong board.)
- Inside the polar circles, on days without a sunrise or a sunset, there is no planetary hour: "unavailable", and Shadbala leaves Vara, Hora and Tribhaga at zero; the panchanga line then names no sunrise-based weekday either. A sunrise or sunset is looked for up to two days away.
- Luck-pillar start uses lunar-javascript's default day-count rule (up to ~13 days from minute-exact). Settled by the owner on 2026-12-20: keep that rule. chart.js prints the minute-exact start on a line under the luck pillars whenever the two differ.
- Born on 29 February: the profection age turns on 1 March in common years, in chart.js, on the site and on the board.
- Solar returns are found over the whole range of years; beyond about five centuries the search widens by itself (`solarReturnMoment` in extras.js, which the board uses too).
- The prenatal syzygy is the instant at which the Sun and Moon the chart prints are exactly 0° or 180° apart (good to about 20 s against Swiss Ephemeris), and the Rx mark follows the motion over the hour centred on the birth. The applying/separating word still looks an hour ahead, so it can flip early beside a station.
- "Today", with no as-of date, is the reader's own calendar day in every line that goes by days (`asofYmd`, passed beside the instant `asof`): pillars, profections, solar-return year, flying stars and the "as of" labels. Instants (dashas, firdaria, releasing, transits) go by the moment itself.
- Synastry and tree with no birth time take noon: the Moon matching gives a range when Vashya turns that day, Mangal dosha says "clear from Moon and Venus, lagna unknown", and on a day when the month or year pillar turns both pillars are printed with the clock time of the turn (`openPillars` in core-chinese.js). Synastry's element counts and stars then use the pillar of noon and say so; tree scores neither pillar.
- Vimshottari lasts 120 years from the start of its first period, up to 20 years before the birth. After that chart.js and the site say when the round ended and mark no period.
- Inside the polar circles Placidus is undefined; Porphyry cusps print instead (CLI, site, synastry, tree). megacal's `circ` layer is unavailable there.
- `--std-time` turns off true solar time for the BaZi/ZWDS hour; near hour boundaries this changes the hour pillar.
- index.html requests a web font from fonts.googleapis.com; chart data never leaves the browser.
- extras.js solar return keeps its own position code (AUDIT open item).
- The technique board: all dates are UT calendar days (a turn late in the evening in Asia or early in the morning in America falls on the neighbouring local day). A transit pass is as exact as the planet is slow: within about 30″ of Swiss Ephemeris (the transiting and the natal planet each bring their own error), which is minutes for Jupiter and up to a day, now and then two or three, for Uranus, Neptune or Pluto near a station (58 hours in the worst of 56 invented charts). Progressed stations of the slow planets are good to weeks at best. The bounds row moves by about a year for every four minutes of birth time. ZWDS decade and year dates are iztro's (both turn at the lunar new year); before the first decade iztro gives the childhood limit, listed as such. Vimshottari stops after its 120 years. BaZi luck pillars keep the day-count start rule (see above).

### Where to look first

Read this file, then only the file(s) the task names, starting with that file's header comment (each documents its conventions). Do not read the vendored libraries, and do not read whole tests-*.js files (they are large reference tables); grep for the check you need.
