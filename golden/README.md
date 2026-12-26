# The golden charts

An answer key: about fifty invented charts, each with its right answers for Western, BaZi, Zi Wei Dou Shu and Jyotish,
nearly all worked out without seidan. One command compares seidan with the key. If a change breaks something by accident,
say a dasha date, or a star one palace off, the command fails and says which chart, which value, what it should be, and
who says so.

No chart belongs to a real person. Each was made up to stress something: a birth two minutes from a solar term, a leap
month, double summer time, the midnight sun. `charts.json` says what each one is there for.

## Run it

```
node tests-golden.js                    everything, about 10 seconds, nothing to install
node tests-golden.js --system zwds      one part: west, jyotish, bazi, zwds, snapshot, tables or cli
node tests-golden.js --chart G07        one chart
node tests-golden.js --verbose          list every check, and the largest differences found
```

It ends with "golden tests passed", or with FAIL lines and exit code 1.

## Two kinds of answer

Every value has a label, and the label is printed with any failure.

- **independent** (97 checks in 100): worked out by something that shares nothing with seidan. A failure means seidan and
  the outside answer now disagree.
- **snapshot** (the other 3): seidan's own output, frozen, because no outside answer could be found. A failure only means
  "this moved". It says nothing about which version is right.

"Independent" covers two things, and the source printed with the value tells them apart. Some answers are another
program's own output: every position, cusp and angle, the ZWDS boards, the dignity tables. The others are a written rule
(lots, yogas, ten gods, strengths) programmed a second time from its text and fed with the other program's positions.
Those catch slips. They cannot catch a rule that was understood the same wrong way twice. Of every five independent
checks, about two are of the first sort and three of the second.

## Where the answers come from

| Part | Source |
|---|---|
| Western and Jyotish positions, houses, sunrises, star places | Swiss Ephemeris 2.10.03 (pyswisseph 2.10.3.2) with its JPL-based data files |
| Dignities | tables from flatlib 0.2.3 |
| Ashtakavarga places; the names of nakshatras, tithis, karanas and yogas in order | jyotishganit 0.1.7; for the printing seidan uses by default, the four entries where PyJHora 5.0.8.5 differs from it |
| BaZi | solar terms, new moons and true solar time from the Swiss Ephemeris, then calendar arithmetic and the written rules |
| ZWDS | fortel-ziweidoushu 1.3.4, a separate program by another author. The palaces, the bureau and the 14 main stars are also worked out from the written rule, and nothing is written unless both agree. Brightness from the text of 紫微斗數全書 |
| Everything built on those (aspects, dashas, vargas, yogas, shadbala parts and so on) | the written rules, in `golden/tools` |

lunar-python and sxtwl were not used: both share their almanac with the library seidan runs on, so agreeing with them
would prove nothing.

**No outside source was to be had for:** Cheshta bala (it rests on one author's private table of mean motions), planetary
war, the shadbala totals (they contain those two), and the brightness of a ZWDS main star in 22 of its 168 possible
places. These are the snapshots.

**Where schools differ, the key follows the one seidan uses.** A change of school will therefore fail here, as it should.
The four transformations are the [table in common use](https://xingge.tw/zh-hant/sihua) (科 goes to 右弼, 太阴 and 左辅 in
戊, 庚 and 壬 years); 天伤 and 天使 [stay in 仆役 and 疾厄](https://edu.zwchenlong.com/archives/5618); the years before the first
decade follow the [childhood verse](https://www.shenpowang.com/ziwei/rumen/d148549.html); luck pillars start by the
day-count rule the owner settled on, with the minute-exact start checked beside it.

**What the key does not cover:** synastry, the tree screen, the blind test, the loud-days calendar, how the
site looks, the wording of the printout, the optional Shadbala switches (`--sb`), charts read on a date before the birth,
and years after 2050. The other test files look after most of those.

## Reading a failure

```
FAIL [G01] jyotish ayanamsa.true: expected 18.043577, got 18.043857 (off by 1.01″, allowed 0.40″)   {independent: Swiss Ephemeris, SIDM_LAHIRI}
```

Chart G01, Jyotish part, the value called ayanamsa.true. The key says 18.043577, seidan now says 18.043857. That is 1.01
seconds of arc off where 0.40 is allowed. The answer is an outside one, from the Swiss Ephemeris.

- **You did not mean to change that value.** The change broke something. CLAUDE.md, "Which piece is it?", says where to look.
- **You did mean to.** Change the rule in `golden/tools`, make the key again (below), and check that only what you meant
  to change has changed.

Never type a new answer into the key by hand, and never widen a number in `tolerances.json` to make a chart pass.

## Known disagreements

`known-disagreements.json` lists the places where seidan and the outside answer differ and the owner has yet to decide.
They are printed on every run without failing it. Once one is settled in seidan, the run fails and asks for the entry to be
deleted, so the list cannot go stale.

The key found two mistakes this way when it was first made, and both have been put right (24 December 2026): births beside the
date line were dated a day off (G29, G34, G42 to G45 now watch over that), and planetary hours went wrong next to very short
polar days and nights (G41, G46 to G48).

## Add a chart

1. Make one up. Never use a real person's birth. Add it to `charts.json`:

   ```
   {"id":"G49","date":"1988-03-20","time":"14:20","clock":"+1","std":"+1","lat":47.1,"lon":9.5,"gender":"female","asof":"2024-06-01","place":"Alps","why":"what it is there to test"}
   ```

   `date` to `gender` are what you would type after `node chart.js`, in the same order: the clock's offset, daylight saving
   included, then the standard offset. `asof` is the day on which "now" falls. `"cli": true` also runs the chart through
   chart.js itself. `"skip": {"west": "why", ...}` leaves the chart out of a part it was not made for.
2. Make the key again, as below.
3. If a tool prints `NOTE`, the chart stands so close to an edge that two good programs could fall on either side of it.
   Nothing is written. Move the birth by a minute or two. (Small things, such as a D60 sign or an aspect right at its orb
   limit, are marked in the key instead. Either answer then passes, and the run counts them as "on an edge".)
4. Run the tests. Commit `charts.json` together with the key files.

Before 1900 the Chinese calendar was not always what today's rule gives: by other rules before 1645, by the odd day or leap
month since. If a chart that old fails on its lunar date alone, look the date up in a history source and give it as `lunar`
and `lunarSource`, as G02 does.

## Make the key again

Only needed after adding a chart or changing a rule. The tools never run seidan's code, except for the snapshot.

```
pip install pyswisseph==2.10.3.2
pip install --no-deps flatlib==0.2.3 jyotishganit==0.1.7
npm install --prefix /tmp/golden-npm --ignore-scripts fortel-ziweidoushu@1.3.4

python3 golden/tools/make_refs.py --fortel /tmp/golden-npm
node golden/tools/make_snapshot.js
python3 golden/tools/make_dlr.py        # only after a change to the Da Liu Ren rules; needs no chart
node tests-golden.js
```

Add `--check` to either tool to compare with the stored key and write nothing. Do not add any of these programs to the repo.

## Files

| File | What it holds |
|---|---|
| `charts.json` | the charts, and why each is there |
| `west.json`, `jyotish.json`, `bazi.json`, `zwds.json` | the answers, one chart per line, with a source for every field at the top |
| `tables.json` | the lookup tables, since fifty charts cannot visit every cell: dignities, orbs and other limits, lists of names, and 156 more ZWDS boards that between them use every cell of every star table |
| `snapshot.json` | the frozen values |
| `tolerances.json` | how far off a number may be, by century, and how that was measured |
| `dlr.json` | Da Liu Ren: 720 boards and the solar instants they turn on. Made by `tools/make_dlr.py`, read by tests-dlr.py, not by tests-golden.js |
| `known-disagreements.json` | differences that are known and explained |
| `tools/` | the scripts that make the key |
