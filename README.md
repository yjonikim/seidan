# seidan 星団

One-page natal chart instrument, four systems side by side: Western (tropical,
traditional toolkit), BaZi four pillars, Zi Wei Dou Shu, and Jyotish (Lahiri).
Everything is computed in the browser. There is no server and nothing is
transmitted; saved charts live in that device's localStorage only.

Live: https://yjonikim.github.io/seidan/ (GitHub Pages, served from `main`).

The page opens on your first saved chart, or on an empty form when nothing is
saved in that browser.

Engines, vendored as flat files (no CDN calls at runtime). The command line
loads these same files through `libs.js`, so it always runs the version the
site runs and there is nothing to install:
- **astronomy-engine** — planetary positions, sidereal time
- **lunar-javascript** — lunar calendar, four pillars, hidden stems, luck pillars
- **iztro** — ZWDS palace derivation

## What is in it

| | Site | CLI (`chart.js`) |
|---|---|---|
| Western: planets, Asc/MC, whole-sign + Placidus, wheel; Porphyry cusps and house numbers inside the polar circles, where Placidus is undefined | yes | yes (no wheel) |
| Dignities, sect, lots, profection | yes | yes |
| Natal aspects, traditional orbs, applying/separating | yes | yes |
| Solar phase (cazimi / combust / under the beams, oriental / occidental) | yes | yes |
| Hermetic lots, planetary day and hour, prenatal syzygy, Behenian stars | yes | yes |
| Transits to natal | yes | `--transit DATE` |
| Firdaria (sub-periods proportional or equal sevenths; night-chart nodes after Mars or at the end) | yes, two selects under the timing block | yes (`--firdaria equal\|proportional`, `--firdaria-nodes middle\|end`) |
| Secondary progressions with progressed MC and Ascendant (solar arc in longitude; Naibod in RA as a labelled alternative) | yes | yes |
| Solar arc directions of the planets and of the Asc and MC, 1° hit list | yes | yes |
| Zodiacal releasing (L1 + L2, loosing of the bond), profection table | yes | yes |
| Solar return | for the as-of year | `--return YEAR` |
| Arabic lunar mansion of the Moon, and a finder for when the Moon is next in mansion N | yes (local time) | `--mansion N [--days D] [--tz OFFSET]` |
| BaZi: pillars, ten gods, hidden stems, luck pillars, 神煞 | yes | yes |
| BaZi day by day: each day's pillar against the month, year, luck and natal pillars (relations only, no score), from the `--asof` date or today, 14 days unless N (1-366) is given; dates are the birthplace's, month and year turn at the solar terms | no | `--daily [N]` |
| BaZi: na yin, life stages, 胎元 / 命宮 / 身宮, relations inside the chart and with the current luck pillar and year (the luck pillar turns on its real start date, birth plus the start offset, not on 1 January) | yes | yes |
| ZWDS board, Life palace 命宫 and Body palace 身宫 marked | yes (red frame = Life, dashed frame and 身 badge = Body; Detail adds the 38 minor stars, 長生 and 博士 cycles, decade ages) | yes (`◀◀` = Life, `◀身` = Body; `--full`, `--fly DATE`) |
| Jyotish: rasi + navamsa charts, nakshatras, vargas, chara karakas, ashtakavarga, yogas, vimshottari, panchanga, Sadhe Sati | yes | yes (no drawn charts) |
| Jyotish: higher vargas D16, D20, D24, D27, D40, D45, D60 and the Shodashavarga Vimsopaka bala | toggle above the varga table | `--full` |
| Jyotish: 8-karaka scheme (Rahu included, Pitrikaraka added); 7-karaka is the default | toggle | `--karakas 8` |
| Jyotish: sunrise-based vara next to the civil weekday, shown when the two differ | yes | yes |
| Jyotish: Shadbala (six-fold strength, all six components, lords, planetary war) | yes | yes (`--full` for sub-parts, `--sb` for convention switches) |
| As-of date for every "today" layer | date field by the Calculate button | `--asof DATE` |
| EN glosses for hanzi (one shared dictionary in `extras.js`; every term in the BaZi and ZWDS views) | toggle, on by default | `--gloss` (off by default) |
| English for the Sanskrit terms of the Jyotish section | no | `--gloss` (off by default) |
| Synastry | Synastry tab | `synastry.js` |
| Blind chart-matching test | Blind test tab | `blind.js` |
| Partnership screen | — | `tree.js` |
| Election strike calendar and hour finder | its own page, `elect.html` | `elect.js` |
| Technique board: every timing technique side by side over a span of years, facts only, with handovers and clusters | its own page, `board.html` | `board.js` |

## CLI

```
node chart.js DATE TIME CLOCK_UTC_OFFSET STD_OFFSET LAT LON male|female
              [--only west,bazi,zwds,jyotish,timing] [--asof DATE] [--transit DATE]
              [--return YEAR] [--fly [DATE]] [--full] [--gloss] [--std-time]
              [--mansion N [--days D] [--tz OFFSET]]
              [--daily [N]]
              [--firdaria equal|proportional] [--firdaria-nodes middle|end]
              [--av jhora|alt] [--sb LIST] [--karakas 7|8]
```

`--gloss` prints an English gloss after every Chinese term in the BaZi and ZWDS
sections (`戊辰 Wu-Dragon`, `正财 Direct Wealth`, `贪狼 Tan Lang (平 neutral) ·禄 Lu`,
`◀身 Body`), and after every Sanskrit term in the Jyotish section (`Mesha ‹Aries›`,
`kendra ‹angular house›`). `--daily` follows the same rule. The Western and
timing sections are the same with it and without it, and without it Chinese and
Sanskrit terms stand alone.

`--only` gates what prints, never what is computed. Full flag notes are in
the `chart.js` header. `extras.js` and `synastry.js` are loaded by both the
CLI and the site, so those layers print the same text in both places.

## Architecture

The Western core and the timing layer live in one file, `core-west.js`, loaded
by the CLI (`require`) and by the site (global `SeidanWest`, script tag before
`app.js`): planet positions and retrograde flags, Asc / MC / RAMC with the true
obliquity, Placidus cusps and houses, sect, dignities, lots, profection, natal
aspects, solar phase, Hermetic lots, planetary day and hour, prenatal syzygy,
transits, progressions, solar arc and the directed hits. Its functions are
pure: plain inputs in, plain data out, the astronomy library passed in, no DOM,
no console, no `process`. `chart.js` keeps argument parsing and text layout,
`app.js` keeps rendering, storage and wiring, and `synastry.js` and `tree.js`
build their charts from the same functions. `extras.js` stays the home of the
second-tier techniques (firdaria, releasing, solar return, stars, mansions),
which `core-west.js` calls where it needs them.

The Chinese systems run from one file, `core-chinese.js` (`SeidanChinese` in the
browser), loaded by `chart.js`, the site, `synastry.js` and `tree.js`: the chart
clock (true solar or standard time), the four pillars with ten gods and hidden
stems, the luck pillars with their real start dates, the 神煞 scan, the as-of
pillars, the iztro board with its time index, and the flying 四化 layers with the
before-birth and past-the-last-decade test. Its functions take plain inputs and
return plain data; `chart.js` only formats that data as text (`--gloss`
included) and `app.js` only renders it. The gloss dictionary and the second-tier
BaZi lines stay in `extras.js`.

`core-jyotish.js` is the Jyotish engine, loaded by both `chart.js` (Node) and
the site (`window.SeidanJyotish`, script tag just before `app.js`). It holds
the only copy of the Lahiri ayanamsa, the mean node, sidereal positions,
whole-sign houses, nakshatras, the D1-D60 varga rules, dignity and combustion,
the yogas, Vimshottari, the panchanga, Sadhe Sati and the layout data for the
drawn charts. Its functions take plain inputs (the tropical planet rows and
Ascendant from the Western section, the birth instant, the place, the as-of
date) and return plain data: no DOM, no console, no `process`. `chart.js`
formats that data as text and `app.js` renders it; neither carries a Jyotish
formula of its own. Names come in two spellings, `"plain"` for the CLI and
`"iast"` for the site. `extras.js` (`vargaSign`) and `shadbala.js` read the
varga rules, ayanamsa and node from the engine at call time.

## Time zone fields (the one tricky part)

- **Clock UTC offset**: the offset on the wall clock at birth, *including* DST
  if it was in effect (Korea observed DST in 1987–88, so +10).
- **Standard offset**: the zone's normal offset without DST (+9 for Korea).
  If no DST was in effect, the two fields are the same number.
- **True solar time** (on by default; `--std-time` turns it off): corrects the
  BaZi/ZWDS hour for longitude within the time zone plus the equation of time.
  Seoul runs ~32 min ahead of the sun on a KST clock; near hour boundaries
  this can change the hour pillar. The day follows the sun as well: a birth at
  00:20 by the clock can still belong to the evening before.
- **Beside the date line** the date is the one the birth clock keeps, not the
  one the longitude suggests: Samoa, Tonga, Kiritimati, the Chatham Islands and
  eastern Chukotka lie in west longitude on the Asian date, the western
  Aleutians in east longitude on the American one. The two offsets show it
  (+13 at 172° W can only be the Asian side), so type them as they are at the
  birthplace. Offsets within 20 hours of the longitude's own time, a chart
  typed in UT for one, leave the date as the longitude gives it.

## Conventions worth knowing

- Aspects: each planet has its own orb (Sun 15°, Moon 12°, Mercury and Venus
  7°, Mars 8°, Jupiter and Saturn 9°, outers 5°). Two planets are in aspect
  when they are within the mean of their two orbs. Angles take half the
  planet's orb. Ptolemaic aspects only.
- Solar phase: cazimi within 17′, combust within 8°30′, under the beams
  within 15°. Hermetic lots follow Paulus and reverse by night. Planetary
  hours are unequal hours from true sunrise and sunset at the birthplace,
  down to polar days and nights of a few minutes; where the Sun does not rise
  or set there is no hour to give.
- Behenian stars: computed for the chart's date from catalogue right
  ascension, declination and proper motion, through the same pipeline as the
  planets. Conjunction by longitude only, 1° orb. Checked against published
  longitudes for 2000, 2020 and 2050.
- Firdaria: sub-periods are proportional by default (major × sub-lord's years
  / 70); `--firdaria equal` gives the medieval seven equal parts. By night the
  nodes follow Mars by default (Moon, Saturn, Jupiter, Mars, North Node, South
  Node, Sun, Venus, Mercury); `--firdaria-nodes end` puts them last, at ages
  70–75. The line prints which convention is in use.
- Progressed angles: the progressed MC is the natal MC plus the solar arc in
  longitude, and the progressed Ascendant is the degree rising under it at the
  birth latitude. The Naibod-in-right-ascension pair prints beside it, marked
  "alt". Solar arc directs the Asc and MC along with the planets.
- A chart not yet born on the as-of date gets no "current" marks anywhere;
  each as-of layer says "not born yet" and lists from birth where it can.
- Lunar mansions, each in its own system: Arabic manazil are 28 equal parts of
  the tropical zodiac from 0° Aries (mansion 3 = 25°43′ Aries to 8°34′
  Taurus); nakshatras are sidereal; the Chinese 宿 shown with BaZi is the
  almanac's day mansion, not a Moon position.
- Jyotish: Lahiri ayanamsa, mean-node Rahu, whole-sign houses, 365.25-day
  dasha year. Vargas follow Parashara (D2, D3, D4, D7, D9, D10, D12, D30;
  with `--full` or the site toggle also D16, D20, D24, D27, D40, D45, D60).
  The higher seven are one function, `vargaSign` in `extras.js`, used by both
  the CLI and the site, and equal PyJHora 5.0.6's traditional Parashara
  charts (`chart_method=1`) sign for sign on 68 made-up charts and at every
  varga boundary.
- Vimsopaka bala: Shodashavarga weights; a planet scores 20 in its own sign,
  otherwise 18 / 15 / 10 / 7 / 5 by its compound friendship with the sign's
  lord, the temporary half read from the rasi chart. Equal to PyJHora's
  Shodashavarga Vimsopaka once PyJHora is given the traditional hora and
  Mars / Saturn as the only lords of Scorpio / Aquarius.
- Chara karakas: seven by default. `--karakas 8` adds Rahu, measured as 30°
  minus its degree in the sign, in the order Atma, Amatya, Bhratri, Matri,
  Pitri, Putra, Gnati, Dara.
- Panchanga: the vara is the civil weekday; when the last sunrise before the
  birth fell on another day the sunrise-based vara is printed beside it.
- Ashtakavarga: two printings of the Moon and Venus tables exist. The default
  is the set Jagannatha Hora uses; `--av alt` (or the picker on the site)
  gives the other. Both match PyJHora 5.0.5 cell for cell on the two fixture
  charts; the reference output is stored in `fixtures-pyjhora.json`.
- Shadbala: lives in `shadbala.js`. Checked against onlinejyotish.com's table
  on four charts (the standing fixture plus three made-up moments covering a
  day birth, a waning Moon, a lone Mercury and two planetary wars); every
  component agrees to within 0.2 virupa. Reference tables are in
  `fixtures-shadbala.json`. The defaults are that site's conventions; the
  textbook alternatives are behind `--sb` (`double`, `raman-values`,
  `modern-mean`, `declination`, `raman-war`, `degree-moola`, `equal-hora`),
  each explained in the `shadbala.js` header. PyJHora was tried first and
  dropped for this: it does not fold arcs over 180°, so its Dig and Cheshta
  values are wrong. Ishta/Kashta phala and Bhava bala are not built.
- Zodiacal releasing: Valens' minor years, 360-day years, loosing of the bond
  after a full Level 2 circuit. Details in the `extras.js` header.
- ZWDS: iztro's default school. BaZi 天乙貴人: 甲戊庚 → 丑未.

## board.js — the technique board

One command that lays every timing technique seidan knows side by side over a
span of years. It prints **facts only**: periods, their lords, the dates they
hand over, and exact hits. No verdicts, no scores, no interpretation.

```
node board.js DATE TIME CLOCK_OFF STD_OFF LAT LON male|female [--from YEAR] [--to YEAR] [--only LIST]
              [--csv [FILE]] [--gloss] [--deep] [--std-time] [--firdaria equal|proportional]
              [--firdaria-nodes middle|end] [--return-place LAT LON] [--circ-key ptolemy|naibod]
              [--cluster-days N] [--cluster-min K] [--cluster-yearly]
node board.js 2000-01-01 12:00 +0 +0 51.5 0 female --from 2027 --to 2030     # a made-up chart
```

The birth arguments are those of `chart.js`. Without `--from` and `--to` the
span is next year and the nine after it (at most 40 years a run). One block
per row, in time order; `--only` picks rows by these names:

| Row | What it lists |
|---|---|
| `prof` | Annual profections, birthday to birthday: sign, house, lord of the year, and that lord's natal sign, houses (Placidus first, whole-sign beside it), dignities and sect |
| `fird` | Firdaria major and sub-period lords with dates (`--firdaria`, `--firdaria-nodes` as in `chart.js`) |
| `return` | Solar returns (birthplace, or `--return-place LAT LON`): return Ascendant, its ruler and the ruler's return house, bodies within 5° of the return angles |
| `prog` | Secondary progressions: the progressed Moon's signs, progressed New and Full Moons, exact aspects of the progressed Sun, Mercury, Venus and Mars to natal planets and angles, progressed stations |
| `transit` | Jupiter, Saturn, Uranus, Neptune and Pluto exactly conjunct, square or opposite a natal planet or angle: every pass, numbered, direct or retrograde; Mars stations within 2°30′ of such an aspect |
| `eclipse` | Eclipses within 3° of a conjunction, opposition or square to a natal planet or angle, with kind and date |
| `bounds` | The Ascendant directed through the Egyptian bounds (megacal's `circ` layer): bound lord with handover dates, planets' bodies and rays met (`--circ-key`) |
| `zr` | Zodiacal releasing from Fortune and from Spirit, levels 1 and 2 |
| `dasha` | Vimshottari major and sub lords with dates; sub-sub with `--deep` |
| `jtransit` | Sidereal signs of Saturn, Jupiter and the nodes counted from the natal Moon and from the rising sign, with ingress dates; Sadhe Sati and eighth-from-Moon Saturn spans |
| `bazi` | Luck pillar with its handover date, each year's pillar, and their relations to the natal pillars (clash, combination, harm, punishment, three-harmony), as relations only |
| `zwds` | Zi Wei Dou Shu decade palace and annual palace with handovers, and their four transformations: which star, in which natal palace |

After the rows come **HANDOVERS**, every boundary date of every row in one
list, and **CLUSTERS**, the stretches of at most 30 days in which three or
more different rows have a boundary (`--cluster-days N`, `--cluster-min K`).
The turnovers every chart has once a year (profection and solar return at the
birthday, the BaZi year at 立春, the ZWDS year at the lunar new year) are in
the handovers but are not counted toward clusters unless `--cluster-yearly`
is given.

`--csv` prints one flat table instead (`row,start,end,label,detail`; with a
file name it is written there). `--gloss` adds English beside every Chinese
term and Sanskrit sign name; it is off by default, as in `chart.js`.

On the site the board is its own page, `board.html`, linked from the top of
the main page: the same birth form or a saved chart, one horizontal strip per
technique along a shared line of years, the clusters marked as bands, and a
tap or hover on any piece for its dates. Glosses are on by default there.

What it does not do: interpret, rank, score, or say which technique is right.
Dates are UT calendar days. How close the dates are to the Swiss Ephemeris,
and what cannot be closer, is in `CLAUDE.md` under Known limits; the rules of
every row are in the header of `core-board.js`.

## Tests

`node run-tests.js` is the quick one (91 checks, about a second). The full list
of suites, with what each covers and how long it takes, is in `CLAUDE.md` under
Tests. Every suite exits nonzero when something fails.

## dlr.py — Da Liu Ren board caster

`python3 dlr.py YYYY-MM-DD HH:MM CLOCK_UTC_OFFSET LAT LON [--birth YYYY|YYYY-MM-DD --gender f|m] [--question "..."]`

Pure Python, no installs. Casts the full board from a moment: day pillar and
voids, hour branch from true solar time, yue jiang from the Sun's longitude,
both plates, four lessons, the course-type cascade (all nine patterns), three
transmissions with hidden stems and the twelve generals, and optional
benming / xingnian overlays. School choices are documented in the file
header. The noble-man table defaults to scheme b (the house table since
Nov 7, 2026); `--guiren a` gives the other school. `python3 dlr.py --selftest`
replays the Oct 18, 2026 inaugural board under scheme a and checks the default
table against three later casts and the date line against two (21 checks). Its
day pillars agree with lunar-javascript.
`python3 tests-dlr.py` runs the audit suite (150 checks: exhaustive 8640-board
sweep against an independent reimplementation, hand-derived boards, argument
handling, the date line, and the answer key in `golden/dlr.json`). The month
general changes at its solar term to within about a minute.

Type the offset in force at the place of the cast. Beside the date line it also
tells the date: in Samoa, Tonga, Kiritimati, the Chatham Islands, eastern
Chukotka and the western Aleutians the day pillar follows the calendar that the
clock there keeps, by the same rule as for BaZi (an offset more than 20 hours
from the longitude's own time). There is only this one offset to go by, so a
cast typed in some other clock that far away is read as a date-line place (Los
Angeles in New Zealand summer time lands a day late), and a date-line place
typed in a nearer clock is dated by its longitude (Samoa in UT, a day early).

## tree.js — partnership screen

`node tree.js DATE TIME|- CLOCK_OFF STD_OFF LAT LON male|female --name NAME [--line]`

Screens one person against Joni's chart (override with `--self`) across BaZi,
ZWDS and Western: do they rate her, and are they structurally good for her
money? `[+]` fits the spec, `[-]` repeats the pattern of the control case.
Use `-` for an unknown birth time. `--line` prints a one-line summary for
looping over a roster; `--selftest` replays the control. Hypothesis v1, built
from a single case: a sorting aid, not a validated score. Rules are in the
file header.

## synastry.js — two charts against each other

`node synastry.js DATE TIME|- CLOCK_OFF STD_OFF LAT LON male|female --name NAME [--only west,bazi,zwds,jyotish]`

Reads one person against Joni's chart (override with `--self "..."` and
`--selfname`). Where tree.js is a scored screen for one question, this is the
neutral listing: Western aspects with reception, house overlays and antiscia;
BaZi pillar-to-pillar relations, element gaps and the stars each chart assigns
to the other; ZWDS birth-year-enters-the-chart both ways; Jyotish ashtakoota
(36-point Moon matching) and Mangal dosha (from the lagna, the Moon and
Venus, as in chart.js). With no birth time on a day when the month or year
pillar turns, both pillars are printed. Nothing is weighted except the
ashtakoota, which is a traditional points system. Use `-` for an unknown
birth time. `--selftest` runs 21 checks, including a published ashtakoota
example reproduced koota for koota. Conventions are in the file header.

## Blind test — chart-matching without knowing who is who

On the site: the **Blind test** tab. Tick three or more saved charts and press
*Build blind packet*. The page shuffles them, strips names and birth data,
and produces a text packet to paste to a reader. The answer key stays in that
browser. When the reader answers, pick their answers from the dropdowns and
press *Score and reveal key* for the hit count and the chance of doing that
well by luck.

The packet carries a commitment (a SHA-256 hash of the sealed key), so the
key shown at the end can be proven to be the one fixed at the start:

```
node blind.js verify "seidan-blind|A=...|salt=..." COMMITMENT
node blind.js score  "seidan-blind|A=...|salt=..." "A=Name,B=Name,C=Name"
node blind.js odds 5
node blind.js pack roster.json --out DIR     # same thing from the terminal
```

Two limits, both in the blind.js header: one test is one data point (3 of 3
happens by luck one time in six), and a chart's positions encode its birth
date, so the packet only blinds a reader who holds no birth data for the
people in it.

## megacal.js — a ranked calendar of loud transit days

`node megacal.js DATE TIME|- CLOCK_OFF STD_OFF LAT LON male|female --from YYYY-MM-DD --to YYYY-MM-DD [--csv FILE] [--ics FILE]`

Scores every day in the span by how many hard transits (Mars through Pluto, by
conjunction, square and opposition within 2.5°) stack on the natal chart,
weighted by tightness, and lists: the peak days of each calendar year, every
pass of each retrograde loop, single exact contacts from Jupiter outward,
stations on natal points (Venus included) and eclipses on natal points.
A row means "loud here"; the score does not know good from bad. The rules are
frozen as v1 in the file header.

Options: `--orb`, `--top` (percent of each year that can be a peak),
`--station-orb`, `--eclipse-orb`, `--dial A/B` (45° dial to a natal midpoint
joins the score), `--watch Moon,Jupiter` (tag rows touching those points),
`--layers profection,zr,firdaria,circ` (context rows from other techniques,
never scored; `circ` is circumambulation, the Ascendant directed through the
Egyptian bounds, with `--circ-key ptolemy|naibod`; its arcs were
checked on 2026-12-12 against Swiss Ephemeris's rising point for a given RAMC
and against flatlib's primary-direction arc on five charts, 199 events, all
agreeing to 1e-10 degrees or better). `--csv` writes a sheet with blank "what happened" and "hit" columns;
`--ics` writes all-day events for a phone calendar. TIME `-` runs without
Moon, Asc and MC.

```
node megacal.js --selftest   # 18 checks, replaying the dates the rules were frozen on
```

## elect.js — the election strike calendar

`node elect.js [--from YYYY-MM-DD] [--to YYYY-MM-DD] [--tz America/New_York] [--rules common|strict|lenient|wide] [--set KEY=VALUE,...] [--pool money|writing|people|moon|LIST]`

A year at a glance of when not to begin something. It works by elimination:
bad time is struck, doubtful time is shaded, and what is left is the pool to
search. Each planet, the Sun and the Moon has its own strip; the pool is the
time when none of the strips you count is struck. With no arguments it covers
2027 in New York time, in about a second. It needs no birth chart. Part of one
month:

```
MAY 2027                                      1         2         3
             clear   awake  shaded   1234567890123456789012345678901
Moon *       458 h   306 h    54 h   /P./NB........P.Nff/.P/H../.N..
Venus *      410 h   274 h   201 h   mmMMMMMmmmmmmm.................
Jupiter *    744 h   496 h     0 h   ...............................
POOL         227 h   152 h   211 h   %P-----%ssssssP.Nss/.P/-../.N..
```

A dot is an open day (eight waking hours or more left), a slash one that is
open but cut: as many left, yet four waking hours or more struck (`cutH`). A
capital names the rule that takes the day (V void of course, M malefic aspect,
R retrograde and so on; the legend is printed), a small letter means open but
shaded, P part of the day, N only overnight, Z a cazimi in waking hours. On the
POOL row s is a mostly shaded day and % one that is cut as well. A day the zone
skipped (Samoa, 30 December 2011) has no column; a date it had twice
(Kwajalein, 30 September 1969) has one, with the waking hours of both rounds.

Shaded time counts as pool unless you say `--set shadeInPool=off`. Then the
POOL row, the counts of days and the windows go by clear time alone: no day is
s or %, and a slash means four waking hours or more struck or shaded. In 2027,
with the money pool, the 17 open and 5 cut days stay as they are; of the 86
shaded ones (17 of them cut as well) two keep enough clear hours to be part
days, and the rest are gone.

- **Rules.** Retrograde, combustion with cazimi as an exception, under the
  beams, hard aspects from Mars and Saturn with separate applying and
  separating orbs, detriment and fall with reception, stations, besiegement,
  bounds, difficult fixed stars, support from Venus or Jupiter; for the Moon
  void of course, beams, applying to a malefic, Scorpio, Capricorn, via
  combusta, slow, eclipses. Each can be off, shade or strike, and every number
  can be changed: `--set station=shade,stationDays=5,orbOut=8`. `--help` lists
  them all; what each one means exactly is in the header of `core-elect.js`.
- **Finder.** `--find` lists concrete windows with start and end times:
  `node elect.js --find --from 2027-05-01 --to 2027-06-30 --pool Moon,Venus --min 2 --moon-to benefic --asc Leo --asc-ruler`.
  `--min` has to fit in one unbroken piece of waking time. `--moon-to` leaves a
  benefic out when it is itself struck (retrograde, combust, hit by a malefic),
  whatever the pool; `--moon-to-struck` lists it too, and any window that points
  at a struck or shaded benefic says so ("trine Jupiter (Sat 19:46), but Jupiter
  is retrograde"). Time that turns from clear to shaded is two windows, so clear
  hours stay on top, and each says how it goes on ("continues shaded until ...").
  A window that the dates themselves cut off says that too, and one that runs
  from one year into another names both.
- **One chart.** `--natal "2000-01-01 12:00 +0 +0 51.5 0 female"` adds a strip
  for Mars or Saturn in hard aspect to that chart's planets, angles and Lot of
  Fortune.
- **Files.** `--csv` writes every stretch as a row. `--json` writes the same
  plus the raw positions, so a page can apply its own dials without an
  ephemeris (`skyOfTable` in `core-elect.js`).

Edges are solved to the instant, not read off daily positions, and verified
against Swiss Ephemeris for 2026-2031, every one of them. How far off they are:

| | Moon | Sun | Mercury | Venus | Mars | Jupiter | Saturn |
|---|---|---|---|---|---|---|---|
| typically | 7 s | 20 s | 40 s | 40 s | 40 s | 1.3 min | 3 min |
| at worst | 1.5 min | 8 min | 15 min | 24 min | 37 min | 56 min | 55 min |

The worst are slow edges, where a planet nearly stands still and a few
arcseconds of position take many minutes to cover. The `--natal` strip is
typically off by a minute, at worst by an hour and a half (Saturn turning on
one point). Other years use the same method but were not checked edge by edge.

**The page.** `elect.html` (linked from the top of the main page) is the same
calendar in a browser, worked out there by the same engine: a strip per body
and one for the pool, a cell per day with that day drawn underneath from
midnight to midnight (short pieces a little wider than they are, so that they
can be seen), the exact clock times and reasons for any day, the rule switches
and their numbers, named and saved rule sets, the hour finder, an optional natal
chart, and CSV and calendar-file downloads. It never shows an old calendar
beside new settings: with dates that cannot be, it shows none and says why. On a
phone each month slides sideways; with a keyboard, Tab goes from row to row and
the arrow keys from day to day. Its script is `elect-app.js`.

```
node elect.js --selftest    # 28 checks
node tests-elect.js         # 5259 checks, against fixtures-elect-swiss.json
node tests-elect-page.js    # 167 checks: the page's own code against elect.js, and the page in use
node tests-elect-review.js  # 14 checks an independent reviewer wrote (REVIEW-ELECT.md)
node tests-elect-review2.js # 8 checks a second reviewer wrote (REVIEW-ELECT-2.md)
node tests-elect-wide.js    # 61199 checks: every edge of 2026-2031 against a second Swiss Ephemeris reference
```
