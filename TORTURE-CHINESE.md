# Torture test, Chinese side (26 December 2026)

A second attempt to break BaZi (four pillars), Zi Wei Dou Shu (ZWDS, the star-palace board) and Da Liu Ren (DLR, `dlr.py`),
aimed at what the existing tests did not cover. All birth data here is invented.

**In short:** the pillars, luck pillars, star boards and DLR boards held up. Four defects turned up, all fixed: two gave
wrong answers in narrow windows of time, one left Chinese without English, one was a crash on odd typing.

## Coverage before this round

| Output | Before | Now |
|---|---|---|
| Pillars, ten gods, hidden stems, voids, 神煞 (symbolic stars), luck pillars | independent, 48 charts | same, plus the sweeps below |
| ZWDS palaces, stars, bureau (the board's element number), decades, flying 四化 (four transformations) | independent, 48 charts and 156 table boards | same, plus the sweeps |
| Brightness of a ZWDS main star | independent for 146 of 168 places, snapshot for 22 | unchanged |
| Lunar year that synastry and tree send into the other person's board | not checked | independent, every golden chart (C2) |
| DLR: the instant the month general changes | not checked to the minute | independent, `golden/dlr.json` (C1) |
| DLR: transmissions | a second copy written from dlr.py's own header | also worked from the rule texts, `golden/dlr.json` |
| Day lodge (宿): its animal and verdict | not checked | checked once by hand against the usual list; two animals are spelled with variant characters |
| Pillars 10 to 16 of the luck row | only up to the one in force | swept once, 1,500 charts |
| English beside every term in synastry and `--fly --gloss` | not checked | tested (C3) |
| Years ahead line, synastry prose, tree marks | partly | unchanged |

## What was run

References: Swiss Ephemeris (solar terms, new moons, true solar time), the golden rules in `golden/tools`, the unrelated
program fortel-ziweidoushu for ZWDS, and a second DLR board written from the nine-method rules. Those golden rules are not
seidan's code, but they were written for this repo: a rule misread in both would not show.
`lunar-python` and `sxtwl` share their almanac with seidan's library, so agreement with them was not counted.

| Sweep | Size | Result |
|---|---|---|
| Random births 1900-2100, seed 11 | 1,500 | pillars all agree |
| Random births 1600-1899 (seed 21), 2101-2399 (seed 22) | 600 + 600 | pillars all agree; lunar dates differ in 14 old charts and luck starts in 29 late ones, see "Looked wrong" |
| Births from 3 min before to 4 min after each of the 12 month-turning solar terms, 20 years (1601-2150), seed 31 | 1,920 | year and month pillars never wrong by more than 30 s up to 2068; 1.3 min in 2099, 3.2 min in 2150 (the Earth's rotation is a forecast there) |
| Births around true-solar hour edges and midnight, 30 longitudes, seed 31 | 3,600 | hour pillars: 2 differ, both within about 3 s of the edge |
| Sixteen luck pillars, 1600-2390 | 1,500 | order, direction and dates all right |
| New year's eves 1901-2099 at 21:30, 22:30, 23:30 | 597 | found C2 |
| ZWDS board and flying table under 11 computer time zones | 260 days | identical |
| DLR, 60 days x 12 hours x 12 month generals | 8,640 | transmissions all agree with the second board, including the Eight Specials days |
| DLR casts within 15 min of the month general's change, 20 years | 7,440 | found C1; after the fix 43 differ, all within 30 s |
| DLR hour and day at true-solar edges | 3,120 | 6 differ, all within about 1 s |
| Command lines (`--gloss --full --fly --std-time`, synastry, tree, dlr) | 64 random runs plus extremes (1583, 2999, near the poles, +/-180) | no crash in chart, synastry or tree, no "undefined"; found C3 and C4 |

A published DLR package, kinliuren 0.1.2.9, disagrees with dlr.py on 120 of 720 boards. The few worked through by hand
(for example 甲子 day, second turn) were its mistakes; the rest were not examined, and it was not used as evidence.

## Findings

**C1. DLR used the wrong month general for minutes around its change. Fixed.** The month general (月将) turns the whole
heaven plate, and changes twelve times a year at a 中氣 (mid-month solar term). dlr.py's Sun was good to 0.01 degree, which
is up to 13 minutes of time, so a cast in that window got an entirely different board. The same error put the printed time of
立春 (start of spring, in the `--birth` note) up to 8.5 minutes out. A finer Sun now takes over beside those instants; it is good to
about a minute (two after 2100). Casts further away print exactly as before, and the pinned inaugural board has not moved.

    python3 dlr.py 2026-03-20 14:40 0 0 0 --no-solar     # general must be 亥 (Pig); it was 戌 (Dog) from 14:38. True change: 14:45:58 UT

**C2. Synastry and tree sent the wrong birth year for 23:xx births on lunar new year's eve. Fixed.** The ZWDS board turns
the day at 23:00, so such a person's own board is already in the new year; but the year sent into the other person's board
was still the old one, giving the wrong palace and the wrong four transformations. The tree tally can change. All 199 new
year's eves tried were wrong; no other birth is affected.

    node synastry.js 1966-01-20 23:08 +8 +8 31.1 121.4 male --self "1984-06-05 09:20 +1 +1 48.1 11.5 female" --only zwds     # year must be Bing-Horse, was Yi-Snake

**C3. Chinese without English. Fixed.** Synastry printed the bureau (水二局) and a star's natal mark (忌) bare; `--gloss` left 四化,
命宮 and one 大限 bare in the flying table; four DLR tie-break names had no meaning beside them. This changes the wording of
synastry's normal printout, and of chart.js only under `--gloss`. One check in tests-gloss.js held the old bare wording and
was updated to match.

    node chart.js 1984-06-05 09:20 +1 +1 48.1 11.5 female --only zwds --gloss --fly 2024-02-20

**C4. dlr.py crashed on a superscript digit in the time or birth year. Fixed.** Now the usual one-line error.

    python3 dlr.py 2026-10-18 ²:17 -7 34 -118

## Left for the owner

**C5. A person with no birth time, born on a day when the month (or year) pillar changes.** Synastry and tree take noon and
print the month pillar without a warning, though it depends on the hour. This happens on about one day in thirty.

    node synastry.js 1991-04-05 - +0 +0 51 0 male --self "1991-04-18 12:00 +0 +0 51 0 female" --only bazi     # Ren-Dragon; a birth at 00:01 has Xin-Rabbit

Should it print "month pillar uncertain", or both?

**Q1. When is a pair of day pillars FAN YIN (反吟, "heaven clashes, earth clashes")?** The two commands disagree. Tree says so
whenever the stems stand in the Seven Killings relation (七杀, one controls the other) and the branches clash: 120 of the 300
branch-clashing pairs, counted in both orders. Synastry wants one of four named stem clashes (Jia-Geng, Yi-Xin, Bing-Ren,
Ding-Gui): 48 of them. So a Jia-Rat day with a Wu-Horse day is tree's strongest warning and only a branch clash in synastry. Which one is yours?

    node tree.js 1991-04-24 12:00 +0 +0 51 0 male --self "1991-04-18 12:00 +0 +0 51 0 female"

**Q2. When does the DLR annual year-star (行年) step on?** Now on 1 January, while the birth year turns at 立春 (about 4
February). So each January the age used is one higher than a count by 立春 would give. Not changed.

    python3 dlr.py 2026-01-01 12:00 -5 40 -74 --birth 1990-06-15 --gender f     # age 37; on 2025-12-31 it is 36

**Q3. Flying four transformations during a leap month.** Seidan counts the first 15 days as the month before and the rest as the
next month, the same as it does for births. fortel moves the month's stem but not its palace, and counts the days on
through the leap month. Only the monthly and daily lines for a leap-month date are affected.

    node chart.js 1970-03-03 09:20 +8 +8 31 121 male --only zwds --gloss --fly 2025-08-09     # leap 6th month, day 16

**Q4. The third transformation (科, "recognition") for three year stems.** Schools differ for Wu (戊), Geng (庚) and Ren (壬).
Seidan uses You Bi, the Moon and Zuo Fu, the table in common use; fortel follows the Zhongzhou school and has others. Nothing
to do unless you prefer another school.

**Q5. DLR day and night.** The noble person's day table is used for the hours Rabbit to Monkey (05:00 to 17:00 solar), not from real
sunrise to sunset. The header says so. Some readers go by the actual Sun, which would differ in summer evenings and winter mornings.

## Looked wrong, but is not

- Lunar dates that differ from today's calendar rule before about 1915 (14 charts in 1600-1899, one in 1906): a day or a leap
  month. The calendar then in force was computed differently, as golden/README.md says; the few leap months checked from memory
  (1651, 1727, 1805) match history in seidan. The rest were not looked up.
- 7 August 2097 as the first of the 7th lunar month: the new moon falls one minute past midnight by Swiss Ephemeris, but the
  Hong Kong Observatory's published table gives the same date as seidan.
- The minute-exact luck start sometimes differs by one day of the count: twelve minutes of real time make one such day.
- Luck starts 10 days apart in charts after 2100: a solar term within a few minutes of a double-hour edge, while the clock
  drift that far ahead is a forecast.

## To repeat

    python3 golden/tools/make_dlr.py --check
    python3 tests-dlr.py ; node tests-golden.js ; node tests-synastry-tree.js ; node tests-gloss.js

The random sweeps were made with `golden/tools/make_refs.py --key DIR --only bazi,zwds --allow-notes` on generated chart lists;
the generators were scratch files and are not in the repo.
