# Torture test, Western side (26 December 2026)

Round two of trying to break the Western half of seidan, looking where the answer key and the Swiss Ephemeris suites
do not look. All births here are invented.

**In short.** 1,200 random and deliberately awkward charts were compared with the Swiss Ephemeris. Positions, angles,
cusps, houses, dignities, lots, aspects, firdaria, releasing, progressions, returns, stars and mansions held up. Two real
faults turned up, both small, and are fixed (W1, W2). Four things are left for you: W3 is a true inaccuracy already on
record, now measured exactly; W4 to W6 are choices.

## Findings

### W1. A 29 February that does not exist (fixed)

For someone born on 29 February the table of profections said "age 31 (from 2023-02-29)". The age itself was right: it
turns on 1 March in a common year. Only the printed date was wrong, on the site and the command line. It now prints
2023-03-01, and still 29 February in leap years.

```
node chart.js 1992-02-29 23:59 +10:30 +9:30 -33.2 138.1 female --only timing --asof 2023-02-28
```

Fixed in extras.js (`profections`). Golden chart GW1 covers it, and the key now holds the day each year of life begins.

### W2. "Solar return: not found" for a year more than five centuries away (fixed)

The search looked at eight days around the birthday. Over very long gaps the calendar and the Sun drift further apart
than that. The smallest failing gap found was 553 years, so no living person's chart was affected.

```
node chart.js 2339-06-30 00:00 +14 +14 0 -160 male --only west --return 2892
```

Fixed in extras.js (`solarReturn`): it looks wider only when the usual search finds nothing, so no return that printed
before has changed. The golden key stops at 2050 and cannot hold this, so the check is in tests-west.js.

### W3. The prenatal syzygy is late (already on record; your decision)

Measured on 1,200 charts, comparing seidan with its own printed Sun and Moon:

- The lunation is found 33 to 47 seconds late, usually 39. The Moon's place is 21 to 23 seconds of arc too far on.
- For births between 1900 and 2050 the printed minute was one too high in 249 of 724 charts, about one in three. The
  sign was never wrong.
- **New:** a birth in the 33 to 47 seconds after an exact New or Full Moon is given the *previous* lunation, two weeks
  earlier and of the other kind. These two births are a minute apart, and the Full Moon was exact before both:

```
node chart.js 1991-04-28 20:59 +0 +0 51 0 female --only west      New Moon at 24°21′ Aries, 14.1 days before
node chart.js 1991-04-28 21:00 +0 +0 51 0 female --only west      Full Moon at 8°04′ Scorpio, 0.0 days before
```

Cause: the borrowed library's Moon-phase search leaves out the aberration of the Sun's light (about 20 seconds of arc).
The Sun seidan prints includes it, and so do almanacs.

Proposed fix, in `prenatalSyzygy` (core-west.js): decide New or Full from the Sun and Moon the chart prints, then step
back to the moment those two are exactly 0° or 180° apart.

```
const el = (t) => n360(bodyLon(A, "Moon", t) - bodyLon(A, "Sun", t)), e = el(ut), isNew = e < 180, k = isNew ? 0 : 180;
let t = ut.getTime() - (e - k) / 12.19 * 864e5;
for (let i = 0; i < 8; i++) t -= (((el(new Date(t)) - k + 540) % 360) - 180) / 12.19 * 864e5;
/* then: moonLon = bodyLon(A, "Moon", new Date(t)), daysBefore = (ut - t) / 864e5, never below 0 */
```

Tried outside the repo on the same charts: for 1900 to 2050 the wrong minutes fall from 249 to 8 and the wrong lunations
from 7 of 731 to none. The 8 lie within the library's normal error. Not applied, because about a third of all charts
would print a minute less. If you say yes, the two "late new moon" entries in golden/known-disagreements.json go too.

### W4. "Rx" switches half an hour before the station (your decision)

A planet is marked retrograde when it will stand further back an hour from now. That is the written rule, but it turns
the mark on, and off again, 30 minutes before the exact station. Mercury below is still direct (station 12:57 UT, birth
12:37 UT) and prints Rx. Applying and separating are measured over the same hour, so they can flip early too when a
planet is close to its station; that happened once in 18,227 aspects.

```
node chart.js 1973-03-04 22:37 +10 +10 45 10 female --only west
```

### W5. A "Nocturnal" chart in the first hour of the day (your decision)

Sect asks whether the Sun's centre is above the true horizon. Planetary hours start at visible sunrise, when the
upper edge appears, which is about five minutes earlier at middle latitudes and longer nearer the poles. In between, a
chart is called Nocturnal and is also given "day hour 1". The mirror case comes at the end of the day: Nocturnal, but still "day hour 12" until the upper edge has set. It came up in 3 of 534
random charts.

```
node chart.js 1990-03-20 06:06 +0 +0 47 0 female --only west
```

### W6. Which day is "today" for the yearly profection (your decision)

With no as-of date, the command line and the site's profection table take today's date from Greenwich. The site's
one-line profection takes it from your own clock. In New York on the evening before a birthday, the site's table has
already moved to the new year of life while the line has not. This was found by reading the code (app.js, `asOf` and
`asOfYMD`), not by a chart run. Giving an as-of date avoids it.

### Not faults

- **Neptune, 2009 and 2014:** up to 18.3 seconds of arc off, where CLAUDE.md says "about 18".
- **Angles after 2050:** the Ascendant and MC drift from the Swiss Ephemeris, by 11 seconds of arc before 2200 and 33 by
  2400, even with the same guess for the Earth's rotation. The gap grows in step with that guess, so it looks like two
  formulas for sidereal time. I have not proved which is better. CLAUDE.md already calls late angles indicative.
- **One polar return, 82.8° south:** Ascendant and MC coincide, and a minute's difference in the return turns the
  Ascendant to the opposite point. Neither program can settle that.

## Questions for you

1. Syzygy (W3): shall it use the same Sun as the rest of the chart? I recommend yes.
2. Retrograde (W4): should the mark follow the planet's motion at the moment of birth? I recommend yes. It would also
   change the Jyotish section, which uses the same mark.
3. Sect (W5): keep the Sun's centre on the true horizon, or count from visible sunrise and sunset so that sect and
   planetary hour always agree? It would change sect, lots and firdaria for births in those few minutes.
4. Today (W6): the reader's own calendar day everywhere?

## What was covered before, and what was not

"Independent" means checked against an outside program or a rule written a second time. "Now" is this round.

| Output | Before | Gap | Now |
|---|---|---|---|
| Positions, angles, Placidus and Porphyry cusps | independent, 48 + 118 charts, to 2050 | after 2050; right beside the polar circle | 1600-2400; 40,000 Placidus figures, half within 2° of the circle |
| Houses, sect, dignities, bounds, faces, phases | independent | births on the edge itself | ingress, sunrise and sunset minutes |
| Lots, Hermetic lots by day and night | independent | few charts | 1,200 |
| Aspects, applying and separating | independent | speed taken over an hour in both, so the same blind spot | true speed at birth (W4) |
| Retrograde mark | independent, same hour rule | same blind spot | true speed at birth (W4) |
| Planetary hour | independent | few sunrise-minute births | own sunrise search, 120 births at the horizon |
| Prenatal syzygy | independent, known offset | births just after a lunation | 70 such births (W3) |
| Profections | independent, but only the year | day and month of the change; 29 February | W1, now in the key |
| Firdaria | independent; equal parts with nodes at the end not in the key | third cycle | all four settings, ages to 160 |
| Zodiacal releasing, loosing of the bond | independent | few long periods | 1,200 charts, both lots |
| Progressions, solar arc, directed hits, transits | independent | few charts | 1,200 |
| Solar return | independent, the as-of year only | distant years | two years per chart, plus 32,864 searches over 1583-2999 (W2) |
| Behenian stars | independent, to 2050 | later centuries | 1600-2400 |
| Mansion finder | independent, a few windows | not in the key | one search per chart |
| Synastry, Western part | not in the key | aspects, receptions, overlays, antiscia | 600 pairs |
| megacal | its own selftest | no outside check of scores, stations or eclipses | 60 charts, two years each |
| The printed text | snapshot of one chart, some fields elsewhere | most lines | 1,200 full printouts |

There was no "snapshot only" Western value in the key.

## What was run

Reference: pyswisseph 2.10.3.2 with JPL-based files, written fresh for this test, seed 20261226. It was given
seidan's estimate of the Earth's rotation (Delta-T), so that two guesses about the future do not count as errors.
Births: 700 random, 60 on 29 February, 110 on a sign ingress, 70 near a station, 120 at sunrise or sunset, 70 beside the
polar circle, 70 around a lunation. About a quarter of the random births are at 00:00 or 23:59, a third of latitudes lie
inside the polar circles, and offsets include half and quarter hours and summer time.

| Run | Size | Result |
|---|---|---|
| Engine against the reference | 1,200 charts, 280,127 checks | W3, W4, and the notes above |
| Lists of contacts, return houses | 2,099,100 checks | the one polar return |
| Printed output of chart.js | 1,200 charts | W1 |
| Placidus beside the polar circle | 40,000 | none; largest gap 0.04 seconds of arc |
| Synastry, Western | 600 pairs, 144,000 checks | none |
| megacal | 60 charts: 635 peaks, 389 stations, 193 eclipse contacts, 4,672 exact contacts | none; two Pluto contacts at a station within ephemeris error |
| Command-line fuzz, 1583-2999, to latitude 89.99 | 2,800 runs | no crash, NaN, undefined, negative or 60′ value |

Limits: a value nearer an edge than the two programs can agree was not called either way. That includes 16 births where the
Sun only grazes the horizon, so their planetary hours are untested. In megacal, profection and releasing rows were counted but not checked; Mars contacts were
checked for extra rows only. Its rules and output are unchanged. The reference scripts are not in the repo.
