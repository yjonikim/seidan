# Fresh-eyes review of seidan's numbers

Base: `main` at fd05676. Branch: `fresh-eyes`. Date: 2026-12-10.
Status, 2026-12-13: brought onto `main` as a record. It describes fd05676; since then the display rule it flags (rounding in
chart.js, truncation elsewhere) was settled as truncate-everywhere, and the Swiss comparison in tests-jyotish.js uses
the measured engine budget. The luck-pillar start rule it raises was settled on 2026-12-20: seidan keeps the library's day-count rule, and chart.js prints the minute-exact offset beside it whenever the two differ.
2026-12-24: the reference in `review/cn_ref.py` dated the solar clock by longitude alone, as seidan did, so both were a day early for the Chatham Islands
chart and agreed. Both now take the calendar the place keeps; every other result below stands. `dlr.py` had the same fault and, put right the same day,
agrees with the corrected reference on all 183.
Reviewer had not seen the audit, the feature work or the refactor. The repo's own tests and
`AUDIT-2026-12.md` were treated as claims; nothing below rests on them.

## Verdict in one paragraph

No wrong formula was found. On 183 charts (the owner's public test chart plus 182 invented ones, most of
them chosen to sit on an edge) and about 92,000 compared quantities, every pillar, sign, house, nakshatra,
pada, varga sign, dasha lord, cusp system and Zi Wei placement that could be settled agrees with an
independent computation. Every disagreement beyond tolerance traces to one of three things: the size of
the errors in the astronomy library seidan uses (small for 1900-2050, larger before 1800), the guess for
Delta-T after about 2050, or a documented convention. **No code in the shipped files was changed.** Three
items are left for the owner to decide (section 4): none is a wrong number, all would change what her own
chart prints.

## 1. What was compared, and against what

References actually used (none shares code with seidan, which runs on astronomy-engine 2.1.19,
lunar-javascript 1.7.9 and iztro 2.6.5):

| Reference | Used for | Note |
|---|---|---|
| pyswisseph 2.10.03, built-in Moshier ephemeris | everything astronomical | the default of `review/harness.py` |
| Swiss Ephemeris data files (`sepl_*.se1`, `semo_*.se1`, JPL DE431, fetched from the Swiss Ephemeris GitHub repo, not committed) | arbiter whenever seidan and Moshier differed | `SE_EPHE_PATH=... python3 review/harness.py`; Moshier agrees with these files to under 1″ for Sun to Saturn and under 3″ for the Moon on these charts |
| From-scratch code in `review/` (on pyswisseph only) | BaZi pillars from solar-term instants, true solar time, luck pillars, lunisolar date, Zi Wei placement, ten gods, hidden stems, vargas, panchanga, vimshottari, dignities, aspects, solar phase | written from the defining rules, not from seidan's source |
| PyJHora 5.0.6 | third opinion only: Moon nakshatra/pada, first dasha lord and start | installed with `--no-deps` plus a 4-line stand-in for `timezonefinder` (its `h3` dependency does not build here). It uses geometric ("true") positions, so its planets sit 20-45″ behind apparent ones: fine for categories, useless at arcsecond level |

Not used as a reference, by design: lunar-javascript / lunar-python / iztro.

Charts: `review/charts.json`, built by `review/make_charts.py`. 183 in all:
the owner's chart; 18 births 9-68 minutes either side of a 節 at nine places far from 120°E; 24 births
3 minutes either side of each of the twelve 節; 8 on midnight / 子-hour / double-hour edges in true solar
time; 8 southern, half-hour, 45-minute and far-west zones; 8 high-latitude (66.0°, 66.5°, 66.6°, 69°, 78°N,
78°S) plus 20 random births inside the polar circles; 8 calendar edges (1583, 1600-02-29, 1700, 2099,
2100-02-28, 2100-03-01, 2150); 10 with the Moon about 1′ either side of a nakshatra or pada edge; 7 with a
planet 1-3′ from a sign boundary; 5 within hours of a station; 60 seeded random births 1900-2060;
4 odd corners (equator at ±180°, 0°N 0°E, the 2016 leap-second minute); 2 far-future (2600, 2999).
All invented.

Method: `review/harness.py` runs `node chart.js ... --full --asof 2026-12-10` for every chart, parses the
printed text, reads the same quantities unrounded through `review/probe.js` (which only calls the shared
`core-*.js` functions), computes everything again independently and prints only the disagreements.
`review/extra.py` does the same for `dlr.py`, `--transit` and `--return`. `review/calendar_sweep.py`
measures the calendar libraries directly. A mutation run (reference fed a birth 47 minutes off) lit up
every group, so the harness is not passing by construction.

Tolerances: 1.0′ on printed longitudes and cusps (the print is rounded to the minute); exact for
pillars, signs, houses, nakshatra, pada, vargas, lords, palace and star positions; 1 day for dasha starts.
A categorical mismatch counts as "edge", not as a disagreement, only when the body is closer to the
boundary than the measured difference between the two ephemerides for that body (plus 1″).

Quantities compared per chart (group: count over 183 charts):
west longitudes 1830, signs 1830, retrograde flags 1830, Asc/MC 366, cusp system 183, cusps 2196,
whole-sign houses 1830, quadrant houses 1830, sect 183, Fortune/Spirit 366, dignities about 4000,
solar phase 1830, aspects (membership, orb, applying/separating, out of sign) 3409, prenatal syzygy 183,
planetary day and hour 183; jyotish ayanamsa 183, sidereal longitudes 1830, sign / house / nakshatra /
pada / lord / D9 1830 each, 16 vargas x 10 bodies 29,280, tithi / yoga / karana / vara 183 each,
sunrise vara, Sadhe Sati, dasha balance, 9 mahadasha starts and 81 antardasha start months per chart;
BaZi true solar time and date, 4 pillars, ten gods, hidden stems, 空亡, 胎元, luck direction, start offset,
8 luck pillars with their gods, lunar date; ZWDS lunar date, Life palace stem-branch, Body palace, bureau,
紫微, 天府; progressed Sun-Saturn, solar arc, progressed MC/Asc (both methods). Second batch: `dlr.py` true
solar time, hour branch, day pillar, 月將 on all 183; ten transit longitudes and the solar-return instant
and angles on 32.

## 2. Result

`python3 review/harness.py` (identical counts with Moshier and with the DE431 files):

    charts: 183   quantities compared: 92451
    disagreements beyond tolerance: 42, in 8 charts   edge cases: 47 lines (51 with Moshier)

All 42 are in the eight charts dated 1583, 1600, 2099, 2100, 2150, 2600 and 2999. **For the 169 charts
dated 1900-2050 no printed longitude, cusp, pillar, sign, house, nakshatra, pada, lord or palace
disagrees.** The only things over tolerance in that range are among the edge lines: two births in 2046
and 2047 whose nine mahadasha starts fall 1.2-1.3 days before the reference's (tolerance 1 day), which is
the Moon's 8-9″ Delta-T difference of section 3.3 and nothing else, and the varga cells of 3.1.

Size of the agreement, 1900-2050, seidan minus Swiss Ephemeris (DE431 files), largest value seen:

| Quantity | Largest difference |
|---|---|
| Ascendant, MC, Placidus and Porphyry cusps | 0.5″ |
| True obliquity | 0.07″ |
| Lahiri ayanamsa (true) | 0.2″ |
| Mean Rahu (sidereal) | 0.3″ |
| Sun | 2.2″ |
| Moon | 8.5″ (typically 1-3″) |
| Mercury, Mars, Jupiter | 10-11″ |
| Saturn, Uranus | 12-13″ |
| Venus | 17″ |
| Neptune | 18″ |
| Pluto | 4″ |
| True solar time | under 1 minute (seidan floors to the minute) |
| Mahadasha start | 1.3 days (2046-47 births; under 1 day before 2040) |

## 3. Every disagreement, with its verdict

Verdict letters: (a) seidan wrong, (b) reference wrong or coarser, (c) legitimate convention difference.
I add (a-) for "seidan's engine is the coarser side, but inside its stated tolerance and not a formula
error", because that is what most of these are and neither (a) nor (b) says it honestly.

### 3.1 Planet longitudes up to 18″ off (1900-2050) — (a-), engine precision, nothing to fix in seidan

seidan and Moshier differ by up to 18″ (Neptune), 17″ (Venus near inferior conjunction), about 10″ for
the others. Settled with the DE431 files: Moshier is within 1″ of DE431 on every one of these, so the
deviation is on seidan's side. It is not a mistake in how seidan calls the library: recomputing through a
different astronomy-engine route (EQJ vector, rotation to the equator of date, own conversion with the
true obliquity) gives the same longitudes to 0.01″. It is astronomy-engine's truncated planetary theory.
Neptune's error is a slow swing between -18″ and +18″ over decades; the inner planets' errors peak when
they are close to the Earth.
Consequence: printed minutes are right to ±1′ everywhere; a category can differ from a high-precision
program only when a body is within about 20″ of a boundary. In the test set this happened for 21 varga
cells against DE431 (23 against Moshier; all D10-D60, where a division is as narrow as 30′) and nothing else. Vargas above D20 for a planet
within about 20″ of a division edge should be read as undecided.

### 3.2 Moon 17-45″ off before 1800 — (a-), engine precision plus Delta-T

| Year | seidan minus DE431, same UT | same TT (lunar theory alone) | Delta-T, astronomy-engine / Swiss Ephemeris |
|---|---|---|---|
| 1583 | +43″ | +36″ | 129 s / 116 s |
| 1600 | +44″ | +29″ | 120 s / 90 s |
| 1700 | +16″ | +20″ | 9 s / 15 s |
| 1800 | +6″ | +8″ | 14 s / 19 s |
| 1900 | +2″ | +3″ | -3 s / -2 s |
| 1950-2000 | under 1″ | under 1″ | equal |

astronomy-engine's Moon drifts as the date goes back, and its Delta-T table differs from the Swiss
Ephemeris one before 1700. Pluto is 30-36″ off in 1583-1700 for the same kind of reason. Printed
consequences in the test charts: Fortune and Spirit 1′ off in one 1583 chart (they add the Moon's, Sun's
and Ascendant's rounding), mahadasha starts 2.0-2.4 days early in the four 1583-1700 charts. No sign,
nakshatra or pillar changed. Not fixable by a small change; it would mean another lunar theory.

### 3.3 Moon 1-12′ off after 2050 — (c), nobody knows Delta-T that far ahead

| Year | Delta-T astronomy-engine | Delta-T Swiss Ephemeris 2.10 | Moon difference |
|---|---|---|---|
| 2024 | 73.9 s | 69.1 s (observed: about 69.2 s) | +2.4″ |
| 2058 | 111 s | 77 s | +17″ |
| 2100 | 203 s | 93 s | +66″ |
| 2150 | 329 s | 122 s | +104″ |
| 2600 | — | — | +6.8′ |
| 2999 | — | — | +11.7′, Ascendant -2.5′, Sun +1.3′ |

At the same TT the two Moons agree to 1.6″ through 2150, so this is purely the Delta-T extrapolation
(astronomy-engine uses the Espenak-Meeus polynomial of 2005, which is already 4.7 s ahead of the measured
value in 2024). Printed consequences: Moon, Fortune and Spirit 1-2′ off in the 2099-2150 charts, dasha
starts 9-14 days early; in 2600 and 2999 the Moon is 7-12′ off, dasha starts 1-2 months early, and in
2999 the angles and cusps move 1.4-2.5′ and true solar time 1 minute. The CLI accepts dates to 2999;
past about 2100 the Moon, the dashas and (later) the angles are indicative only. For living people this
is 2-3″ and does not matter.

### 3.4 Luck-pillar start offset, 0-13 days from the minute-exact value — (c), documented library rule

seidan prints e.g. `start 3y 8m 20d after birth` for the owner; three days to a year computed from the
exact instants gives 3y 8m 16d (11.1415 days from the previous 節). On 183 charts the two differ by a
median of 3 and at most 13 day-units; the direction and all 1464 luck pillars agree.
Cause: `ec.getYun(gender)` uses lunar-javascript's default rule ("sect 1"): whole calendar days x 4 months
plus whole double hours x 10 days. I reimplemented that rule from scratch on my own solar-term instants
and seidan matches it exactly on all 183 charts, so there is no error inside the convention. The library
also offers the minute-exact rule (`getYun(gender, 2)`). Both are in use among practitioners. It moves
each luck pillar's start date (and therefore the "current pillar" switch) by up to about two weeks; it
moves the owner's by 4 days (start 1992-05-08 as printed, about 1992-05-04 minute-exact). Left to her:
see 4.1.

### 3.5 Lunar date one day apart, 1600-02-29 — (b), reference uses the modern rule

seidan (both lunar-javascript and iztro): 正月十六. My astronomical calendar: 正月十五. The true new moon
fell at 01:31 on 15 February 1600 in UTC+8, so the modern rule starts the month on the 15th; the library
starts it on the 14th. Before 1645 the calendar in force (Datong) was not computed from true positions,
and the library carries historical month tables. I could not confirm the historical first day from a
third source offline, so the verdict is "almost certainly (b)". The same explains the wider sweep in 3.9.

### 3.6 Solar return angles up to about 15′ apart — (a-)/(b), inherent sensitivity

On 32 charts the return instant agrees within 0.7 minute (printed to the minute) for births 1583-2099,
but the return Ascendant and MC differ by up to about 15′. One arcsecond of Sun is 24 seconds of time is
6′ of MC, and the two engines' Suns differ by up to 2″ at birth and again at the return. Neither side is
"wrong"; a solar-return Ascendant from any program is only good to about a quarter of a degree unless the
Sun is good to a small fraction of an arcsecond. The 2100 and 2600 births are 2.7 and 12.6 minutes off
(their natal Sun carries the Delta-T difference of 3.3).

### 3.7 Edge cases (about 50 lines, not disagreements)

21 varga cells (3.1); one retrograde flag for a Mars at reference speed -0.00003°/day (stationary to
the hour: undecidable); dasha balances and starts in the 1583-1700 and 2056-2999 charts (3.2, 3.3) and
the two 2046-47 births where the Moon's 8-9″ Delta-T difference moves all nine starts by 1.2-1.3 days.

### 3.8 PyJHora third opinion — (c) on its side

78 charts 1900-2060 below the polar circles: Moon nakshatra and pada equal in all, first dasha lord equal
in all, first dasha start within 3.9 days. PyJHora's planets are 20-45″ behind seidan's because it asks
the Swiss Ephemeris for geometric positions (`FLG_TRUEPOS`), and its default dasha year is 365.256364
days against seidan's documented 365.25. Both are conventions. PyJHora fails inside the polar circles
(Swiss Ephemeris house error); seidan does not.

### 3.9 The calendar libraries themselves (`review/calendar_sweep.py`)

Solar-term instants, lunar-javascript minus pyswisseph:

| Years | Terms checked | Median | 95% | Largest |
|---|---|---|---|---|
| 1583-1899 | 777 | 0.06 min | 0.5 min | 0.6 min |
| 1900-2100 | 2075 | 0.02 min | 1.2 min | 1.5 min (2099) |
| 2101-2999 | 775 | 10 min | 16 min | 17 min (Delta-T again) |

So a birth within about 1.5 minutes of a 節 (1900-2100) can get either month pillar depending on whose
solar-term instant is used; outside that window the pillar is firm. All 42 near-節 charts in the set
(3 to 68 minutes away, on both sides, at longitudes from 176°W to 175°E) get the pillar the instants
dictate, so the "節 in the chart's own clock" fix in `extras.baziLunar` holds.

Lunar dates on 6000 random civil dates, library against the astronomical rule: 3 differences in 4000 for
1900-2100 (two in 1914, one in 1916: the known cases where the official calendar of the time, computed for
the Beijing meridian, put a new moon on the other side of midnight), 31 in 1500 for 1583-1899 (leap-month
placement and one-day shifts under the older calendars), 4 in 500 for 2101-2999. iztro and lunar-javascript
agreed with each other on all 6000. Verdict (b) for the historical ones, undecidable for the future ones.

## 4. Left for the owner to decide (nothing was changed)

Each of these would change what her own chart prints, so by the rules of this review none was touched.

### 4.1 Luck-pillar start rule (3.4)
Printed: backward, `3y 8m 20d`, first pillar from 1992-05-08. Minute-exact: `3y 8m 16d`, from about
1992-05-04. The smallest change, if wanted, is `ec.getYun(gender === "male" ? 1 : 0, 2)` in
`core-chinese.js` (and the same call in `extras.js` `baziExtras`); the ages and years on her luck row
(@5 1992, @15 2002, ...) would not change, only the start day. Not a bug either way.

### 4.2 Two formatters, one rounding to the minute and one cutting it off
`chart.js` `fmt` rounds to the nearest minute; `extras.js` `fmt` (zodiacal releasing header, solar
return, Behenian star hits, mansion labels) and `core-west.js` `orbDegMin` truncate. The same number can
therefore print one minute apart in two places of one chart. In the owner's chart: `Fortune 1°23′
Capricorn` in the Western block and `From Fortune (1°22′ Capricorn)` in the releasing block (the value is
1°22′40″). Cosmetic, type (a) in the sense that the two lines contradict each other; fixing it either way
changes her printout, so it is left.

### 4.3 Rounding of the angles versus the usual truncation
Her Ascendant is 335.94985° = Pisces 5°56′59.5″ by seidan and by the Swiss Ephemeris alike (they agree to
0.1″). seidan prints `5°57′` (nearest minute). Programs that cut the seconds off, as most chart services
do, show `5°56′`, which is the figure quoted as "expected" in the brief for this review. Same number, two
display conventions (c). Worth one line in the README so nobody takes it for a discrepancy.

## 5. Conventions worth knowing (all (c), all confirmed to be applied consistently)

- Mean-node Rahu with the mean ayanamsa taken off: equal to the Swiss Ephemeris sidereal mean node to 0.3″.
- Lahiri ayanamsa: equal to the Swiss Ephemeris `SIDM_LAHIRI` true ayanamsa to 0.2″ over 1583-2150.
- Whole-sign bhavas; 365.25-day dasha year (PyJHora: 365.256364); antardashas proportional (years x
  years / 120), all 81 start months per chart reproduced.
- Apparent positions (light-time and aberration included), as the Swiss Ephemeris gives by default;
  PyJHora uses geometric ones.
- Hour pillar from true solar time; seidan floors that clock to the minute. At 23:00-23:59 true solar
  time the BaZi day pillar stays on the same day and the hour stem comes from the next day, while the
  ZWDS board moves to the next lunar day: two documented rules that differ from each other.
- ZWDS: lunar-year stem, leap month split at day 15, late 子 hour counted to the next day (iztro
  defaults). Life palace, Body palace, bureau, 紫微 and 天府 reproduced from first principles on all 182
  charts whose lunar date agreed.
- Firdaria sub-periods proportional by default: the README says so and the line is labelled. The medieval
  standard is seven equal parts (`--firdaria equal`). For the owner's chart on 2026-12-10 both give
  Mars / Jupiter.
- Inside the polar circles: Porphyry cusps, Ascendant taken as the rising point 0-180° ahead of the MC.
  Matches the Swiss Ephemeris in all 25 charts inside the circles, and the switch happens at the same latitude
  (Placidus at 66.5°N, Porphyry at 66.6°N on the test dates).
- Solar phase uses the difference in longitude only (latitude ignored), cazimi 17′.
- `dlr.py` floors true solar time to the minute (0 to -1 minute against the reference on 183 moments); its
  hour branch, day pillar and 月將 agree on all 183.

## 6. The owner's chart, line by line

`node chart.js 1988-08-18 20:44 +10 +9 37.5665 126.978 female`

| Item | seidan | Independent | Verdict |
|---|---|---|---|
| Ten longitudes | as printed | within 0.2′ (largest: Mars +9″, Uranus -6″, Neptune -5″) | agree |
| Ascendant | 5°57′ Pisces (335.9499°) | 335.94985° = 5°56′59.5″ | agree; see 4.3 |
| MC, 12 Placidus cusps | as printed | within 0.4″ | agree |
| Sect, Fortune, Spirit | nocturnal, 1°23′ Cap, 10°31′ Tau | nocturnal, 1°22′40″, 10°31′18″ | agree; see 4.2 |
| Dignities, aspects, solar phase, syzygy, planetary day and hour | as printed | same | agree |
| True solar time | 19:08 | 19:08.1 | agree |
| Four pillars | 戊辰 庚申 乙巳 丙戌 | same, from solar-term instants (立秋 11.14 days before birth) | agree |
| Ten gods, hidden stems, 空亡 寅卯, 胎元 辛亥 | as printed | same | agree |
| Luck pillars | backward, 己未 戊午 丁巳 丙辰 ... | same | agree |
| Luck start | 3y 8m 20d | 3y 8m 20d by the double-hour rule; 3y 8m 16d minute-exact | convention; see 4.1 |
| Lunar date | 七月初七 | 7th month, day 7, not leap | agree |
| ZWDS | 水二局, 命宫 壬戌, 身宫 in 午, 紫微 in 辰, 天府 in 子 | same from first principles | agree |
| Ayanamsa | 23°42′ | 23°41′57″ | agree |
| Sidereal positions, nakshatras, padas, D1-D60 | as printed | same (all 160 varga cells) | agree |
| Panchanga | Guruvara, Shukla Shashthi, Shukla yoga, Kaulava | same | agree |
| Vimshottari | balance Mars 0.05y, Ra 1988.09, Ju 2006.09, Sa 2022.09 ...; 81 antardashas | same lords; starts within 0.2 day | agree |
| Firdaria, releasing L1/L2 from Spirit and Fortune, profection | as printed | same by hand arithmetic (section 7) | agree |
| Progressed planets and angles, solar arc | as printed | within 1′ | agree |

One fact a fresh pair of eyes notices: her sidereal Moon is at 6°34′21″ Libra, 5.6′ short of the
Chitra / Swati boundary (6°40′). The Moon covers that in 11 minutes. A birth time 11 or more minutes
later than 20:44 would put the Moon in Swati and start the dashas from Rahu instead of Mars. This is not
an error; it is how much the jyotish timing rests on the recorded minute.

How her printed chart changes because of this review: **not at all.** No shipped file was modified.

## 7. What I could not check independently

- ZWDS beyond the skeleton: the other twelve major stars, the minor and adjective stars, brightness,
  四化, 長生 and 博士 cycles, decade ranges, and the flying layers (`--fly`). They follow mechanically from
  the lunar date, hour, Life palace, bureau and 紫微/天府, which are checked, but iztro's tables were not
  re-derived.
- BaZi 神煞, na yin names, 十二長生 stages, 命宮 and 身宮 of the BaZi section, the "relations" lines, the
  day mansion 宿: checked by hand for the owner's chart only (all correct there), not across the set.
- Shadbala, ashtakavarga, Vimsopaka, yogas, chara karakas, drishti: not recomputed. Their inputs
  (longitudes, signs, vargas, houses) are checked; their own rules and tables are not. PyJHora would not
  have been an independent source for ashtakavarga, since the repo's fixtures come from it.
- Egyptian bounds: recomputed for the four cardinal signs only; the other eight rows were read against
  the standard table and look right, but that is reading, not computing.
- Zodiacal releasing, firdaria and profections: hand arithmetic on the owner's chart only (L1 and L2
  dates from both lots, the Mars major period and its sub-period under both conventions, the age-38
  profection). Hermetic lots: formulas read against Paulus, not recomputed across the set.
- Behenian stars, Arabic mansions and the mansion finder, `--std-time`, `--karakas 8`, `--av alt`,
  `--sb`, `--gloss`.
- `synastry.js`, `tree.js`, `blind.js`, and the website (`app.js`, `index.html`, the vendored
  `astronomy.browser.min.js`, `lunar.js`, `iztro.min.js`). Only the CLI and the shared `core-*.js`
  functions were exercised. Whether the vendored browser bundles are the same versions as the npm
  packages was not verified.
- `dlr.py` beyond its clock, hour branch, day pillar and 月將: the plates, lessons, course types,
  transmissions and generals were not checked.
- The historical Chinese calendar before 1900 (3.5, 3.9): no independent historical table was available.
- Births before 1583 are refused by the CLI and were not tested.

Noticed in passing, outside the numbers: `index.html` loads a web font from fonts.googleapis.com, so
opening the site does make one request to a third party (no birth data in it). The README's "nothing is
transmitted" is true of the chart data but not of that request.

## 8. Reproducing

    npm install astronomy-engine iztro lunar-javascript
    pip install pyswisseph            # --break-system-packages where needed
    python3 review/make_charts.py     # rewrites review/charts.json (deterministic)
    python3 review/harness.py         # disagreements + summary; -v raises on a harness error
    python3 review/extra.py           # dlr.py, transits, solar returns
    python3 review/calendar_sweep.py  # solar terms and lunar dates of the libraries (about 2 minutes)

Files: `review/astro_ref.py` (pyswisseph helpers), `review/cn_ref.py` (BaZi, lunisolar calendar, Zi Wei),
`review/harness.py`, `review/extra.py`, `review/calendar_sweep.py` + `.js`, `review/probe.js` (unrounded
values from the core files), `review/make_charts.py`, `review/charts.json`.

Existing suites on this branch (shipped code untouched): `run-tests.js` 87 assertions, `tests-west.js`
3135, `tests-bazi-zwds.js` 518, `tests-cli.js` 91, `tests-gloss.js` 121, `tests-jyotish.js` 56,
`tests-site.js` 522, `tests-synastry-tree.js` 19, `tests-timing.js` 6540, `tests-vargas.js` 42,
`tests-dlr.py` 109, and the three `--selftest`s (21, 10, 7): all pass.

Housekeeping seen while running them: `__pycache__/dlr.cpython-313.pyc` is tracked in git and is rewritten
whenever `dlr.py` is imported (the committed copy is stale), so running `tests-dlr.py` dirties the tree.
