# The strike calendar against Swiss Ephemeris, 2026 to 2031

`tests-elect.js` checks the election strike calendar (core-elect.js) for 2027. The files here ask the same question of
every year from 2026 to 2031, against a second reference that was written on its own.

| File | What it is |
|---|---|
| `tests-elect-wide.js` (repo folder) | The test. `node tests-elect-wide.js`, about 8 seconds, exit 1 if anything is off. Prints a table per year and kind of edge, one per strip, one of the tolerances' basis |
| `fixtures-elect-swiss-wide.json` (repo folder) | The stored answers, with a tolerance for every instant |
| `elect-wide/tools/` | How the answers were made. Needs Python and pip; the test itself does not |

## What is checked

Nothing is missing, nothing is left over, and nothing is off by more than its tolerance: 11,311 different moments, for
the engine as it stood on 2026-12-24 (branch `elect`, 3194987).

- **Events:** every change of sign, station, exact aspect of the Moon, hard aspect with Mars or Saturn, soft aspect with
  Venus or Jupiter, conjunction with the Sun, and eclipse (time and kind). Also the Moon's next aspect, for `--moon-to`.
- **Every rule**, one calendar per year with all of them switched on at their default numbers.
- **The variants:** void Moon by orb and by 30°, own-bounds mode, no reception, Mars and Saturn unable to clear, no
  cazimi, beams without combustion, support from a benefic in any state, penumbral eclipses left out.
- **The numbers of the four named sets:** orbs 8 and 8, 3 and 0.5, Moon's beams 8, 5 days around a station.
- **One invented chart** (`--natal`): its ten points, and every hard aspect of Mars and Saturn to them.
- **One year (2029) through the command**, and rebuilt from the measurements in its `--json`.

## How close

The two sides differ because their positions differ, by a few arcseconds. A fast body covers that in seconds. A slow one,
or one about to turn, needs much longer.

| Strip | Typically off by | Worst | Where the worst is |
|---|---|---|---|
| Moon | 7 s | 44 s; 93 s for the edges of a slow Moon | aspects with Venus, October 2026 |
| Sun | 21 s | 8 min | square with Mars, August 2031 |
| Mercury | 42 s | 15 min | turning near Jupiter's sextile, December 2029 |
| Venus | 35 s | 24 min | a bound, October 2026 |
| Mars | 34 s | 37 min | turning beside Unukalhai, March and April 2031 |
| Jupiter | 1.3 min | 56 min | opposite Saturn, January and February 2029 |
| Saturn | 3.3 min | 54 min | his own bounds, 2026 to 2028 |
| Natal strip | 1.1 min | 1 h 26 | Saturn on one point, September 2027 |

**The tolerance** of an instant is the time in which whatever decides it moves by the known gap between the two
ephemerides, at the speed it has just then. The gap is a table per body and year, measured on positions every 3 hours,
never on edges: 1.5 to 2″ for the Sun, 5.5 to 6.5″ for the Moon, 6 to 9.5″ for Mercury, 21″ for Venus in 2026 and 3.5 to
8.5″ after, 1.5 to 10.5″ for Mars, 2 to 4.5″ for Jupiter, 11″ for Saturn falling to 3″. An edge between two bodies gets
both gaps. The test measures these again on stored positions and fails if the table is too small, or padded. Stations, the
slow Moon and a planet that turns back inside an orb are decided by speed, and have a table of their own.

## What is not checked here

- Any year outside 2026 to 2031, and dials set to other numbers than those above.
- The day letters, hour counts, pool, finder, rising signs and time zones. Other tests look at those.
- Whether a rule is the right one. Where the header of core-elect.js is silent, this test holds the engine to what it does
  today. Those points are the switches in `READINGS`, at the top of `tools/swiss_reference.py`. If one of them is changed in
  the engine on purpose, flip the switch and make the answers again.
- The hybrid solar eclipse of 2031-11-14 is called total by the engine's library. The test accepts that.

## Making the answers again

Needed when a rule changes on purpose, or for other years or numbers (`RUNS` in `make_fixture.py`).

```
pip install pyswisseph==2.10.3.2 numpy
sh elect-wide/tools/fetch_ephemeris.sh /tmp/ephe            # the JPL DE441 files, from two pip packages; stay out of the repo
python3 elect-wide/tools/make_fixture.py /tmp/ephe --out fixtures-elect-swiss-wide.json
node tests-elect-wide.js
```

If the astronomy library was updated, run `python3 elect-wide/tools/measure_gap.py /tmp/ephe` first and put the table it
prints into `make_fixture.py`. Two ways to check the reference itself: `make_fixture.py /tmp/ephe --check 20000` asks every
rule again at random moments, and `--compare fixtures-elect-swiss-wide.json --moshier` makes everything from Moshier's formulas
in place of the JPL files. On 2026-12-24 the first found no difference in 3.7 million questions, and the second gave the same
events, the Moon's within 4 seconds.

## For CLAUDE.md

One row for the file table, one line for the list of tests:

```
| tests-elect-wide.js | Every edge of the strike calendar 2026-2031, all rules and variants, against a second Swiss Ephemeris reference; elect-wide/README.md says how it is made | "the wide election tests" |
node tests-elect-wide.js     # 61199, ~8 s (tables per year and per strip; after a deliberate rule change see elect-wide/README.md)
```
