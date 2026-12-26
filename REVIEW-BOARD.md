# Independent review of the technique board

Reviewed: branch `board` at 811c460 (core-board.js, board.js, board.html, board-app.js, and megacal.js as changed there).
The reviewer did not see it being built. Date: 2026-12-26. Fixes are on branch `board-review`.

**Short version.** The dates are sound. A second Swiss Ephemeris reference, written from the header of core-board.js,
and a second reading of the BaZi and ZWDS rules agree with every row for 24 invented charts born 1931 to 2020 (north,
south, 65° and 69.6° north, day and night, 1 January, 29 February, 31 December, 23:30), with spans of 1 to 30 years up
to 2114. The faults are at the edges: births on 31 December or 1 January, a span that opens on the birthday or at the
birth, and charts centuries old. Eight defects in the code and one in a document, all fixed; two smaller things left
as they are; eight questions for the owner.

How to rerun everything here:

```
node tests-board-review.js                                   # B1 to B8 and the guards, ~30 s
pip install pyswisseph lunar-python playwright --break-system-packages
node review/board_ref2_dump.js > /tmp/boards.json            # the boards of the 24 invented charts
python3 review/board_ref2.py /tmp/boards.json                # Western and Jyotish rows, ~3 min; its header says which DIFF lines are expected
python3 review/board_cn_ref.py /tmp/boards.json              # BaZi and ZWDS rows; the last line must start with {}
python3 -m http.server 8765 &  python3 review/board_page_check.py   # the page in a real browser; every line OK
```

## 1. Findings

"Defect" = wrong against the file's own promise or an outside reference. The commands show the fault on 811c460.

**B1. A solar return was missing for some 31 December birthdays.** Medium, defect. The return can fall on 1 January of
the next year. When it did so in the first year of the span, the return in force on the first day was not listed and
the strip began with a gap; the header promises there is none. The handover was lost too.
`node board.js 1965-12-31 18:17 -6 -6 -33 -95 female --from 1992 --to 1993 --only return`
starts at 1992-01-01 (07:35 UT); expected first line: the return of 1990-12-31.
*Fixed* in core-board.js: the search starts a year earlier.

**B2. A handover on the first instant of the span was left out.** Low, defect. HANDOVERS promises every boundary inside
the span, first instant included. For a 1 January birthday the profection that opens the span was missing.
`node board.js 1988-01-01 13:55 +0 +0 -7 7 male --from 2040 --to 2041 --only prof`
lists one handover; expected two. *Fixed.* tests-board.js had the same exception written into its own check, which is
why it passed; that exception is gone.

**B3. The first period could begin hours after the birth.** Low, defect. Profections and ZWDS are dated by calendar
day. East of Greenwich a morning birth is still the day before in UT, so the first year of life began up to 14 hours
after the birth, leaving a gap (ZWDS: only for a birth on lunar new year's day).
`node board.js 1941-02-28 08:18 +9 +9 25 129 female --from 1941 --to 1942 --only prof`
*Fixed*: that first period now holds from the birth. Its first date is then the birth's UT day, which can read one day
before the birthday chart.js prints for age 0. Every later year is unchanged.

**B4. "Pluto conjunct natal Pluto" at the birth itself.** Low, defect. A board that starts in the birth year listed
some planets as transiting their own natal place at the moment of birth, and others not, by rounding luck. They also
stood in the handovers and could count toward a cluster.
`node board.js 1931-05-17 04:12 +1 +1 48.2 16.37 female --from 1931 --to 1931 --only transit | grep 1931-05-17`
printed five. *Fixed*: none is listed. The numbering is as before (see Q3).

**B5. Firdaria stopped after 300 years.** Low, defect (chart.js and the board disagreed). For an old chart the row said
"nothing in this span" while chart.js names a period.
`node board.js 1650-03-03 10:00 +0 +0 45 10 male --from 2027 --to 2028 --only fird`
against chart.js `--asof 2027-06-01`: Sun / Venus. *Fixed*: the 75-year cycle repeats as long as it is asked for.

**B6. The bounds row ran out without saying so.** Low, defect. The Ascendant is directed through half the zodiac at
most; after that the row said "nothing in this span". Vimshottari says on which day it ends.
`node board.js 1840-03-03 10:00 +0 +0 45 10 male --from 2027 --to 2030 --only bounds`
*Fixed*: the row's heading now gives the day.

**B7. By keyboard, the piece you are on could lie under the detail box.** Medium for keyboard use, defect. The box with
the dates sticks to the bottom of the window. Walking through the 29 strips with Tab, 7 to 10 of the focused pieces
were hidden by it, at 320, 380, 768 and 1100 px.
`python3 review/board_page_check.py` (the line "every strip reached with Tab").
*Fixed* in board-app.js and board.html: the page moves up until the piece is clear.

**B8. The command took part-days for clusters, the page does not.** Low, defect (page and command differ).
`node board.js 2000-01-01 12:00 +0 +0 51.5 0 female --only prof --cluster-days 1.5` was accepted.
*Fixed*: whole days in both.

**B9. The stated accuracy of a transit was too good.** Low, defect in CLAUDE.md. It said 19″ from Swiss Ephemeris. The
transiting and the natal planet each have an error: the largest here is 30″ (Neptune square natal Neptune in 2018), 13
hours in time, and Jupiter reaches 26″. *Fixed* in the text.

**B10. The kind of a few eclipses is not what the catalogues say.** Low, left as it is, now stated in the header of
core-board.js. The date, the degree and the contacts are right. The library names the kind at the point of greatest
eclipse: hybrid eclipses (2031-11-14) are called total, and annular or total ones whose axis just misses the Earth
(2014-04-29, 2043-04-09) partial. Two lunar ones at the very edge of the umbra (1988-03-03, 2042-09-29) are partial
here and penumbral in Swiss Ephemeris; tables may differ on those. megacal prints the same words, and its v1 is frozen.
`node board.js 2008-11-11 11:11 +8 +8 1.3 103.8 male --from 2013 --to 2014 --only eclipse`

**B11. chart.js prints 29 February in years that have none.** Low, not the board's and already on main; not changed,
because it changes what charts print. The board says 1 March, and both turn the age on the same day.
*Fixed since*, on 26 December 2026 (TORTURE-WEST.md, W1): chart.js prints 1 March in common years.
`node chart.js 1944-02-29 13:30 +2 +1 51.5 -0.12 male --asof 2026-06-01 --only timing | grep "02-29"`

## 2. Questions for the owner (choices, not bugs)

- **Q1. Childhood years in clusters.** Before the first Zi Wei decade, the childhood limit (童限, the years before the
  decades start) moves to a new palace every lunar new year. The board counts those moves toward clusters, though other
  once-a-year turnovers are left out. Leave them out too?
- **Q2. 29 February birthdays.** The profection year turns on 1 March in common years. Some use 28 February. Keep
  1 March? (chart.js now prints 1 March as well, see B11, so the two will move together if you change it.)
- **Q3. "Pass 3 of 3" near the birth.** Passes are counted within the whole loop, so for a span at the birth the
  earlier passes can lie before the birth, and the birth itself counts as one for a planet on its own place. Count only
  passes after the birth?
- **Q4. The same sky twice.** Transits and Jyotish transits are two rows, so one stretch of Saturn can supply two of
  the three rows a cluster needs. With slow and frequent rows together, one invented chart has 29 clusters in ten
  years. Is that what a cluster should mean, or should some rows not count, or the minimum be four?
- **Q5. How clusters are cut.** The search takes the first 30 days that hold enough rows, then goes on after them. A
  denser stretch starting a week later can be split in two. Keep it, or look for the densest stretch?
- **Q6. Solar returns by the tropical zodiac at the birthplace.** The usual choice, and `--return-place` recasts them.
  The page has no box for the place. Add one?
- **Q7. Year lengths.** Firdaria uses 365.2422-day years, bounds 365.2425, Vimshottari 365.25 and releasing 360. Each
  is stated in the header, and each matches chart.js or megacal. Vimshottari is the one where schools differ (360-day
  years would move the dates by years). Keep all four?
- **Q8. Editing the form.** *(Settled 26 December 2026: same rule here; the board goes away.)* If you change the birth data or the years, the old board stays on screen until you press
  "Show the board". The strike calendar page never leaves an old result beside new settings. Same rule here?

## 3. What was checked and found sound

- **Every row against a reference that is not seidan** (review/board_ref2.py, review/board_cn_ref.py): profections,
  firdaria, returns (moment, angles, ruler's houses, bodies on the angles), progressions, transits with their pass
  numbers, Mars stations, eclipses, bounds, releasing with the loosing of the bond, Vimshottari to the third level,
  Jyotish signs and Sadhe Sati, BaZi years and luck pillars, ZWDS years and decades with all four transformations.
  Largest gaps: returns 1 minute before 2085 and 2.4 after 2100, progressed Moon 31 minutes, Jyotish signs 2.3 hours
  (Saturn near a station), Vimshottari 5.3 hours, bound lords 28 minutes.
- **Every row against chart.js**, year by year for 17 charts: no difference but B11. The firdaria flags and
  `--std-time` too. `--circ-key naibod` scales as it should; `--return-place` angles are Swiss Ephemeris's.
- **Handovers and clusters**, rebuilt by brute force from the strips for about 1,000 random charts: right, but for B1 to B3.
- **megacal.js**: text, CSV and calendar file byte-identical to main's in 17 runs (nine charts, spans 1965 to 2101,
  both bound keys, a chart without a birth time, a polar one); in the calendar file the line with the time of writing is ignored.
- **Command line**: bad values, missing values, repeated and unknown flags, spans of 1 and 30 years, across 2100, at
  1583 and 2999, before the birth: one plain line and exit 1, or a full board. There is no `--help`, as in chart.js and
  megacal.js (elect.js has one); running it with no arguments prints the usage.
- **The page**: its CSV, handovers and clusters equal board.js's under five settings in Chrome. At 320, 380, 768 and
  1100 px nothing sticks out sideways, and the form, the board and every strip can be used by keyboard alone.

Not checked against an outside source: the childhood limit's palaces (iztro's own table), and the relations between
pillars (compared with chart.js only). Not tried: Firefox, Safari, a screen reader, a real phone.
