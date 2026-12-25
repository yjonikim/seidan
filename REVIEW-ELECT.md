# Independent review of the election strike calendar

Reviewed: branch `elect` at 3194987 (core-elect.js, elect.js, tests-elect.js, fixtures-elect-swiss.json).
Reviewer did not see it being built and did not change the engine. Date: 2026-12-24.

**Since then: F1 to F7 are fixed**, on branch `elect-fix`, commit 5cd1038 and the commits after it (2026-12-24).
What was done is noted under each finding in section 1. No computed interval changed: 82,912 stretches in 164 runs
(four years, four zones, five rule settings, with and without an invented chart) are the same to the second, but
for the reworded text of F6. The doctrinal questions in section 2 are still open, and nothing there was touched.

**Short version.** The arithmetic is sound. An independent Swiss Ephemeris reference written from the rule
definitions agrees with every rule in six different years, and I could not make an edge move, vanish or
appear by changing the range, the zone or the place. What is left is seven smaller findings in the finder
and the printout (none is a wrong instant), and a list of doctrinal choices that are the owner's to make.

How to rerun everything here:

```
node tests-elect-review.js                       # F1 to F7, all passing now, and 4 guards, ~6 s
pip install pyswisseph --break-system-packages
ALL=station=shade,beams=shade,encl=strike,enclBen=on,bounds=shade,star=shade,sup=mark,mDetr=shade,mVia=strike,mSlow=shade,mEcl=strike
node elect.js --from 2031-01-01 --to 2031-12-31 --tz +0 --pool all --set $ALL --json /tmp/y.json
python3 -I review/elect_ref.py /tmp/y.json --verbose        # every rule, every 5 minutes, against Swiss Ephemeris
node elect.js --from 2026-01-01 --to 2026-12-31 --tz Australia/Lord_Howe --json /tmp/d.json > /tmp/d.txt
python3 -I review/elect_days_ref.py /tmp/d.json /tmp/d.txt  # day and month hour counts, recomputed with zoneinfo
node elect.js --find --from 2027-01-01 --to 2027-12-31 --pool moon --moon-to benefic --top 1000 > /tmp/w.txt
node elect.js --from 2027-01-01 --to 2028-01-05 --pool moon --json /tmp/w.json > /dev/null
python3 -I review/elect_find_ref.py /tmp/w.json /tmp/w.txt  # the hour finder, minute by minute (added with the fixes)
```

## 1. Confirmed defects, ranked by how much they could mislead (all fixed)

None gives a wrong time. All are about what is listed or how it is labelled. Each has a check in
tests-elect-review.js (F1 to F7).

**F1. `--moon-to` accepts a benefic that the calendar's own rules strike.** The finder asks only that the
Moon's next aspect is a conjunction, sextile or trine with Venus or Jupiter. It does not look at the state of
that benefic. With a pool that does not hold the benefic (`--pool moon`, `--pool writing`), 217 of 610
"Moon to a benefic" windows in 2026-2031 point at a Venus or Jupiter that is retrograde, combust or under a
malefic at that moment. The same windows are also ranked above the others for it.
`node elect.js --find --pool moon --moon-to Jupiter --from 2028-04-14 --to 2028-04-14`
prints a clear window "Moon in Capricorn: trine Jupiter" while Jupiter is retrograde. Expected: not offered as a benefic application, or at least marked. The default pool
(Moon, Venus, Jupiter) is not affected, because there a struck benefic strikes the window anyway.
Related: a window counts as "Moon to a benefic" for ranking if any part of it overlaps such a stretch, even
the first minute of a two-day window.
*Fixed.* `--moon-to` counts a benefic only while nothing strikes it from the window until the aspect is exact,
whatever the pool. `--moon-to-struck` (a box on the page) lists the others too. Wherever the Moon heads for a
struck or shaded benefic, her line says so: "trine Jupiter (Sat 19:46), but Jupiter is retrograde". A window ranks
as "Moon to a benefic" only if it has the hours asked for of that, in one piece, with a benefic that is not struck.

**F2. `--min` adds up waking time from different days.** "That much of it in waking hours" is met by an
evening piece plus the next morning's piece.
`node elect.js --find --min 3 --top 100 | grep -A1 "May 14 21"` lists
"Fri May 14 21:26 to Sat May 15 08:47 · 11 h, 3 h 22 m awake": 2 h 34 m before midnight and 47 m after 08:00.
Expected: three usable hours in one piece (2 of 79 windows in 2027 at `--min 3`).
*Fixed.* The hours have to fit in one unbroken piece of waking time.

**F3. One unstruck stretch is listed as two unrelated windows.** Where a stretch turns from shaded to clear
(or back) the finder cuts it and ranks the halves apart; nothing says they touch. In 2027:
"Mon Sep 27 10:28 to Tue Sep 28 06:35, clear" is #12 and the shaded time it runs straight into is #50.
Consequence worth knowing: each half must meet `--min` alone, so a stretch that is long enough only as a whole
would not be listed at all. I looked for a real case of that in 2026, 2027, 2028 and 2031 with three pools and
found none, so that part is SUSPECTED, not confirmed.
*Fixed.* The cut stays, because it keeps clear before shaded honest (merged, a few clear minutes would lift hours of
shaded time to the top), but each part says how it goes on: "continues shaded until Tue Sep 28 15:48", "follows
clear time from Mon Sep 27 10:29"; the month lists do too. Parts too short alone are listed together, as "partly
shaded", among the shaded. The suspected case is real: `--rules strict --min 3` in July 2030 missed the 19th, 19:01
to 05:43, which is long enough only as a whole.

**F4. A day printed `.` can be half struck.** `.` means "8 waking hours or more are left", as the legend says,
but at a glance it reads as an open day. In 2027, 54 of the Moon's 210 `.` days have 4 or more of their 16
waking hours struck, 15 have 7 or more (2027-01-03: 7.4 h). On the POOL row it is 5 of 22. This is the stated
definition, so it is a design question more than a bug: a third letter for "open, with a hole in it" would
remove the surprise.
*Fixed.* Such a day is now `/`, "open but cut": 4 waking hours or more struck (setting `cutH`; 24 = never). On the
page its cell has a cut corner. In 2027 that is 54 days for the Moon and 5 for the pool, counted apart from open days.

**F5. `Z` is printed for a cazimi nobody is awake for.** `Z` wins over every other letter if any part of a
cazimi is unstruck that day. 9 of the 61 `Z` days in 2026-2031 have the cazimi wholly between midnight and
08:00 (2027-12-12, Mercury), and the rest of such a day is combust. Expected: `Z` only when it touches
waking hours, otherwise the day's own letter (`C`).
*Fixed.* Such a day gets the letter it would have without the cazimi. That is often `N`, not `C`: the cazimi itself
leaves two hours or more overnight. The stretch is still listed.

**F6. "Separating from" is printed for an aspect that never happened.** "Applying" means the orb is shrinking.
When the faster planet turns back before reaching the aspect, the label flips to "separating from square with
Saturn" at the turn. 9 cases in 2026-2031, all Mercury, e.g. from 2026-07-23 20:09 New York (orb 1.6°, never
closer). At least two of them are strikes inside the 1° separating orb. The strike or shade itself follows the stated
rule; the word is wrong. See also question Q2.
*Fixed*, in the words only: "moving away from square with Saturn without reaching it", for support and natal points
as well. Two of the nine are Jupiter's, not Mercury's (2027-03-28 with Mars, 2029-01-27 with Saturn). The words do
not depend on where a range starts, and Swiss Ephemeris agrees with each of them for 2026 to 2031.

**F7. A calendar day that does not exist gets a column.**
`node elect.js --from 2011-12-29 --to 2011-12-31 --tz Pacific/Apia` shows a letter under the 30th, a day
Samoa skipped. Hours are right (it adds zero). Cosmetic.
*Fixed.* A skipped day has no entry, column or row anywhere; a range that is only that day is refused with a reason.

## 2. Doctrinal questions for the owner (choices, not bugs)

Each is a plain either/or. "Reachable" means a `--set` key exists today.

- **Q1. Combust in another sign.** Now: within 8.5° of the Sun whatever the signs. Lilly and some medieval
  authors want planet and Sun in the same sign. 15% of all combust hours in 2026-2031 are out of sign.
  Keep by degree only, or add a same-sign option? Not reachable today. The same question applies to beams.
- **Q2. A planet that turns back before the aspect.** Now: struck as "applying" while the orb shrinks, then
  treated as separating. Alternative: count it as applying only if the aspect will in fact perfect
  (refranation is its own thing). Not reachable today. Which do you want, and what should the label say?
- **Q3. Reception.** Now: only the domicile ruler counts, it need only be in a sign that sees the planet
  (whole-sign, conjunction included), no orb, no application; the ruler must be direct, not combust, not itself
  in detriment or fall; and a received debility is cleared completely. Alternatives: exaltation ruler also
  counts; require an actual aspect by degree; mitigate (shade) instead of clear. Reachable: off, and "malefics
  cannot receive". The rest is not.
- **Q4. The Moon gets no reception.** Planets in detriment or fall can be cleared by reception; the Moon in
  Scorpio or Capricorn never is. Same rule for her, or keep her apart?
- **Q5. The Moon and the malefics.** Now: struck only when her *next* exact aspect in the sign is a hard one
  to Mars or Saturn. Not struck: within 1° past a conjunction with Mars, or 2° from Saturn's square while a
  sextile to Mercury comes first. The planets have orbs (5 in, 1 out); the Moon has none. Add an orb rule for
  the Moon too, or is "next aspect" what you mean? Not reachable today.
- **Q6. Besiegement.** Now: by body only, both malefics within 30°, any of the seven bodies in between breaks
  it, rays ignored. Alternative: by ray as well (Hellenistic: within 7°), and a benefic's ray breaks it. Off by
  default. Only the distance is reachable.
- **Q7. Slow Moon.** Now: under 12.5° a day. The traditional line is her mean motion, 13°11′. Reachable
  (`mSlowSpeed=13.18`), but the default is not the mainstream one. Change the default?
- **Q8. Eclipses.** Now: any eclipse anywhere on Earth, ±3 days, penumbral included. Alternative: only those
  visible from the place. Reachable: days, and penumbral on or off. Visibility is not.
- **Q9. Cazimi.** 17′ (Lilly) is the default and 16′ or 1° are reachable. A cazimi hour counts as clear pool
  time; a retrograde planet at cazimi stays struck. The Moon's cazimi (the conjunction itself) is not treated
  as good. All three look right to me; say if not.
- **Q10. Fortune by night.** The natal strip reverses the Lot of Fortune by night (the mainstream choice;
  checked against Swiss Ephemeris for day and night charts). Ptolemy's unreversed lot is not reachable.
  Add the option?
- **Q11. Void of course.** Default: no exact aspect to the seven before she leaves the sign (the standard
  modern reading); by-orb and 30° are reachable. Because an exact aspect always has both bodies at the same
  degree of their signs, "the planet changed sign first" comes out right by itself: the aspect then
  perfects after the Moon has changed sign too, and she is void. No change suggested.
- **Mainstream and reachable, no question:** Egyptian bounds (the only table; Ptolemaic is not offered);
  via combusta 15° Libra to 15° Scorpio with both ends on dials; station window in days; Moon's beams 12°;
  orbs.

## 3. Gaps in the builder's tests

The suite is better than most: its second reading of the rules is honestly separate code. What it leaves out:

- **Only 2027 is compared with Swiss Ephemeris** (enclosure 2024-2026). No other year, nothing before 1950 or
  after 2040. Now covered here for 1937, 2026, 2028, 2031, 2045 and a range across New Year.
- **The second reading (part 2) uses the engine's own sky table and the engine's own eclipse list.** A missed
  eclipse or a bad star place outside 2027 could not show there. Stations are excluded from it
  (`x.rule !== "station"`).
- **Station, star and eclipse strips have no Swiss edges** in the fixture (the 1b rule list leaves them out);
  stars are compared at 0.2″ with a "hand-made place" that follows the same recipe.
- **Rising signs against Swiss at one place only** (the default), at four two-day samples. Other latitudes,
  the southern hemisphere and 66° are only checked for "in order, no gaps".
- **Clock changes only for New York**, plus one São Paulo instant. No half-hour change, no skipped day. (The skipped
  day is now covered.)
- **The round-trip tolerance is a minute**, which would hide a real loss of precision on the Moon. Measured:
  Moon 0.5 s; the minute is only needed for Saturn's stations (up to 86 s in 2045, from rounding the table to
  0.000001°).
- **Nothing tests the meaning of the letters** beyond three spot checks, so F4 and F5 could not be seen. (Now
  covered: every dot, slash and Z of 2027.)
- **The finder tests check the promises it makes, not the ones a reader assumes** (F1, F2, F3). (Now covered: a
  sweep of whole years, five minutes at a time.)
- **Range independence is not tested**: that the same stretch comes out the same whatever `--from` is.

## 4. Checked and found sound

- **Every rule against my own Swiss Ephemeris reference** (review/elect_ref.py: positions and speeds every
  5 minutes, each rule restated from its definition, compared with the `--json` intervals): 1937, 2026, 2027,
  2028, 2031, 2045 and 2029-11-15 to 2030-02-10, all rules switched on. Worst disagreement per rule is one grid
  step (5 min) for the Moon and for fast planets, 10-30 min for malefic aspects and support, under an hour for
  bounds. The only runs past tolerance are a slow Saturn or a stationing Mars at the edge of a star's orb
  (up to 7 h in 1937), which is my reference leaving out the 20″ of annual aberration, not the engine.
  Stations, eclipse times and eclipse types all match.
- **Star places**: within 30″ of my own precession from Hipparcos, 1937 to 2045.
- **Rising sign**: 64,608 instants (start, middle, end of 21,536 finder windows) at New York, Sydney,
  Reykjavik, 66°N, 66°S, the equator in 1937 and the Chatham Islands in 2045 against `swe.houses`: no mismatch.
- **Finder windows**: none overlaps a strike on a pool strip or on the ruler's strip; none called clear
  overlaps a shade; a 2-minute brute-force sweep found nothing that fits and is left out, apart from stretches
  the stated rule splits at a change of rising sign.
- **Hour counts**: every day figure and every month row recomputed with Python zoneinfo for New York, Lord
  Howe (half-hour change), Apia 2011 (skipped day), Santiago, Casablanca, Havana, Dublin, Beirut and UTC+5:45:
  all equal. (Europe/Amsterdam in 1937 differs only because Node and Python ship different history for it.)
- **Range and zone independence**: 60 random sub-ranges of 2026-2028 give the same stretches as the three-year
  run, edges within 26 ms. A made-up planet peeking 0.07″ over a sign line between two samples is caught.
- **`--json` round trip**: identical stretches and labels; Moon within 0.5 s. `--rules FILE` accepts what
  `--json` wrote. `--csv` has every stretch. Output is byte-identical between runs.
- **Bad input**: 40 malformed command lines, each one line on stderr and exit 1, including unknown and
  repeated `--set` keys, `__proto__`, out-of-range numbers, bad zones, bad rule files.
- **Speed**: one day 0.2 s, a year 0.6 s, ten years 7.7 s.
- **Natal strip**: the ten points agree with Swiss Ephemeris to 0.001°, day and night formula both.

## 5. Privacy

Nothing personal in the diff between main and elect: every chart is plainly invented (2000-01-01 at 51.5, 0;
2001-02-03 at 10, 20; 1999-09-09 at 20, 30; 1977-07-07; 2010-10-10). The one item is the already flagged
default place, which was given to four decimals, exact to about ten metres. *Fixed:* it is 40.74, -73.95
everywhere. That moves rising-sign times by up to 2 seconds, so the 96 ascendant rows of the fixture were computed
again with Swiss Ephemeris (the same method first gave the old rows back exactly).

## 6. Not done

- Years before 1900 or after 2050, and anything near the 1583 or 2999 limits.
- The natal strip's intervals against Swiss (the points were checked; the strip reuses the aspect code that
  was).
- `voidBy=orb` and `voidBy=30`, `boundsMode=own`, and non-default orbs against my reference (the builder's
  second reading covers them; I only ran the defaults plus every rule switched on).
- The README text against behaviour, and loading the engine in a real browser.
- A real planet stationing within arcseconds of a sign line (tested with a made-up sky only).
