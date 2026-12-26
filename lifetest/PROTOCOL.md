# Do seidan's timing techniques find the big years of real lives? Protocol, version 1

Written before any person was chosen, any event collected and any real chart computed. The commit that adds this file is
its timestamp. Later changes are only ever added at the bottom, dated, with the reason and with what had been seen by then.
No person's name, birth data or events are in this repository: they stay outside it.

## 1. Question

Given a correct birth time, do the months that a technique marks as eventful hold more of a person's documented major
events than the same technique marks when it is given a wrong chart of the same age and generation?

## 2. People

A person qualifies if ALL of these hold:

1. dead, a public figure with their own Wikipedia article, born 1850-1950;
2. birth time from a birth certificate or birth record (Rodden AA), with the source noted;
3. the place is known, and the clock in use can be settled: the offset stated by the birth-data source and the one from the
   IANA time zone history (or local mean time from the longitude, where standard time was not yet in use) agree within
   5 minutes. If they do not agree and the reason is not plain from a published source, the person is left out;
4. at least 5 qualifying events (section 3) between the 16th birthday and one year before death.

Order: the candidates are put in the order of the SHA-256 of "20261226:" + their identifier in a public catalogue, and
visited in that order until 100 qualify or the candidates or sources run out. Quotas, applied on the way by skipping: at
most 30 born in any one country, at most 30 from any one field, at least 35 women (men are skipped once 65 are in).
Nobody is added, dropped or swapped because of a chart. People whose birth data are already in this repository, and living or private people,
are not used.

## 3. Events

Collected from the biography before any chart is computed, by someone (or an agent) who is not shown the birth date's time, the
chart or any score. Only these kinds, each with at least a year:

| code | what counts | tone |
|---|---|---|
| marriage | each wedding | - |
| divorce | divorce, or a separation the biography dates | hard |
| child | birth or adoption of a child | - |
| bereavement | death of a parent, spouse or partner, or child | hard |
| fall | dismissal, defeat from top office, bankruptcy, ban, public disgrace, forced end of a career | hard |
| rise | first major breakthrough; first taking of the highest office held; a top international prize (Nobel, Oscar, Olympic gold or the like). At most 3 a person | - |
| illness | serious illness, breakdown, suicide attempt or injury | hard |
| prison | start of imprisonment, internment or captivity; and release | start hard |
| move | emigration, exile, or lasting return from it | - |

Not counted: ordinary works, tours, elections as a matter of course, wars as such, honours other than the above. Each event has its date to the
day, month or year as the source gives it. Several events in one month count once. More than 15 for one person: 15 are drawn at random by the seed.
The person's own death is kept apart (section 8).

## 4. How a technique scores a month

The engines are those of branch `stitch2` (`core-board.js` and what it calls), unchanged, with their defaults, cast for the birthplace. Every
person's life from the 16th birthday to one year before death (80 at most) is cut into calendar months. "Near" means within six months either side of the middle of
the month, so a hit-type score is the score of the twelve months around it. A score is about HOW EVENTFUL a month should be, higher = more.
Each technique has three scorers, fixed here:

| technique | a | b | c |
|---|---|---|---|
| prof (annual profections) | the lord of the year is natally angular (+1), succedent (0), cadent (-1), whole-sign | the lord is Mars or Saturn | number of the ten natal bodies in the profected sign |
| fird (firdaria) | a major period turns near (2), a sub-period turns near (1 each) | number of Mars, Saturn, South Node among major and sub lord | sub lord (major lord where there is none) natally angular / succedent / cadent |
| return (solar return) | bodies within 5 degrees of the return angles | the same, Mars, Saturn, Uranus, Neptune, Pluto only | ruler of the return Ascendant angular / succedent / cadent in the return, whole-sign |
| prog (secondary progressions) | all exact hits, lunations, stations and Moon sign changes near | progressed lunations, and conjunctions, squares and oppositions by the progressed Sun, near | hits to natal Sun, Moon, Asc, MC near |
| transit (outer transits) | passes of Saturn, Uranus, Neptune, Pluto near | the same, to Sun, Moon, Asc, MC only | passes of all five and Mars stations near |
| eclipse | eclipses on natal points near | the same, on Sun, Moon, Asc, MC only | as a, each weighted by 3 degrees minus its orb |
| bounds (Ascendant through the bounds) | bound changes and planets met near | the bound lord is Mars or Saturn | met near: bodies, squares and oppositions only |
| zr (zodiacal releasing, Fortune and Spirit) | level 1 changes near (2 each), level 2 changes near (1 each) | how many of the four running signs are angular from Fortune | loosing of the bond starts near |
| dasha (Vimshottari) | mahadasha change near (2), antardasha change near (1 each) | number of Sun, Mars, Saturn, Rahu, Ketu among the two lords | number of the two lords (not the nodes) in a kendra from the Lagna |
| jtransit (Jyotish transits) | Sadhe Sati or Saturn 8th from the Moon running | Saturn 1st, 4th, 7th, 8th or 10th from the Moon, plus Rahu or Ketu on the Moon's sign | Saturn, Jupiter or node sign changes near that put the planet in the Moon's or the Lagna's sign |
| bazi | clashes of the running year and luck pillars with the natal pillars | all relations of the two with the natal pillars | luck pillar change near (2) plus clashes of the year pillar |
| zwds | decade change near | how many of the decade's and the year's 忌 fall in 命宫, 财帛, 官禄, 迁移, 夫妻 | how many of all eight transformations fall in 命宫, 财帛, 官禄, 迁移 |

A score is turned into standard units (z) over that person's own months; a constant one is 0. An event dated to the day or month takes its
month's score; one dated to the year takes the mean of that year's twelve months.

Tuning, on the development half only: for each technique the scorer with the largest z (section 6) on the primary baseline is kept. Directions are fixed
above and are not flipped.

System scores: Western = mean of the z of its eight kept scorers; Jyotish = mean of its two; BaZi and Zi Wei Dou Shu, one technique each,
= mean of all three of their scorers. So 12 techniques + 4 systems = 16 tests.

## 5. Halves

The people who qualify are shuffled with seed 20261226 and cut into a development and a held-out half. The held-out half is run once, after
everything else is fixed and the checks in section 7 have passed.

## 6. Main measure and baseline

Effect = mean, over all event months of the group, of the score in z, minus the mean of the same quantity under the baseline.

Primary baseline ("wrong chart, same age, same generation"): 400 decoys a person, born at the same place, same sex, at a moment drawn evenly
from the 183 days either side of the real birth, with a clock time drawn from the other people's birth times. Each decoy is scored on the real person's own event months. So age,
calendar year, wars, the length of life and the kinds of events are all the same, and only what is personal to the chart differs. 10,000 draws of
one decoy a person give the chance distribution; the same decoys serve all techniques, so their correlation is kept.

p is one-sided (higher than chance). Correction for the 16 tests: step-free max-T over the same draws (familywise). **A technique beats chance if its corrected p on the
held-out half is below 0.05.** Everything is reported with a 95% interval from a bootstrap over people.

For plain reading, also: of the event months, how many fall in the technique's top fifth of that person's months, against the same number under the decoys.

Two further baselines, for the same kept scorers: (i) other people's charts at the same ages; (ii) the person's own events moved together round their own
life by a random number of months. A result that holds only against (ii) is an effect of age, not of the chart.

## 7. Checks before the held-out half

- False alarm: put decoys in the place of the real charts, many times; the corrected test must fire about 5% of the time.
- Planted signal: move a share of the events to months in a technique's own top fifth, and confirm it is found, and at what size.
- The fast scoring must agree with `core-board.js` run plainly.

## 8. Secondary, reported as such

- Hard events only (table above), same scorers and baselines.
- Events dated to the day or month only.
- A learned mixture: ridge regression over all 36 scorers fitted on the development half, tested on the held-out half.
- The board's own clusters: is the event month inside or within a month of one.
- Own death: does the death month score high, against decoys, over the last ten years of life.
- Both halves together, marked as partly tuned.

Anything else is exploratory and will be called that. If the main result is null, it is reported as null.
Protocol v1 saved 2026-12-26T20:55:42Z

## Amendment 1 (2026-12-26T21:20Z); seen so far: counts of candidates by country, sex and occupation. No events, no charts

- **Birth data source.** Astro-Databank, the source of Rodden ratings, bars automated agents (this one by name) and is not used, nor are copies of it. In its place: the
  Open Gauquelin Database (opengauquelin.org, CC-BY-SA), only its records published by the Gauquelins' laboratory, which collected them from birth registries
  (the equivalent of AA). Records known only from Müller's lists are left out: their source codes could not be verified. Consequence: people are from
  France, Italy, Germany, Belgium, the Netherlands, Algeria under France and the United States.
- **Candidates.** A record is tied to a Wikidata entry by the exact birth date and the family name; entries with several birth dates, or several records, are left
  out; so are entries with fewer than 20 Wikipedia language versions (too thinly documented). The identifier hashed for the order is the Wikidata one.
- **Clock.** The offset is worked out from the source (its local time against its universal time) and compared with the IANA history of the birthplace, found from its
  coordinates: local mean time from the longitude while that history says "LMT", the zone's own offset after. Allowed difference 5 minutes. Where the source gives universal time only,
  the history's offset must turn it into a clock time within a minute of a multiple of five, as registries write them; otherwise the person is left out. The Netherlands (missing from the
  packaged history): local mean time to April 1909, Amsterdam time after, October to March only.
- **Fields** for the quota: stage and screen (music included), sport, politics and military and business, letters, science and medicine, visual arts.
- **Biography** used for events: the person's Wikipedia articles, English and that of the country. The events are drawn up by readers (AI agents) who are given only the articles.
- **Learned mixture**: fitted by contrast between real charts and decoys (a ridge-regularised discriminant), so that it cannot learn age.

## Amendment 2 (2026-12-26T21:21Z); seen so far: counts of candidates with a settled clock (1084). No events, no charts

- **Order.** Women are few in this source and would be shut out by the country quotas, so the women's list is worked through first (35, at most 18 from stage and screen), then the men's (65), each in the
  hash order, under the same overall quotas. It goes in waves: a wave is everyone the rule would take if all qualified; those with too few events are replaced by the next in order.
- **Material.** Beside the articles the readers get the dated family facts of Wikidata (marriages, children's births, deaths of parents, spouses and children). Every event must
  carry a word-for-word quotation, which a program looks up in the material; an event whose quotation or year is not there is thrown out.
- About ten people are read twice, independently, to measure how far two readers agree.

## Amendment 3 (2026-12-26T21:48Z); seen so far: event lists of the first wave (100 people, 55 with enough events). No charts

- Ten people read twice: 73 events by each reader, 70 of them the same (kind and year).
- Later waves fetch more people than needed, always the next in order; the sample is then what the rule gives when applied strictly in order to those with enough events.
- A person whose biography states a birth time that contradicts the registry one by more than 15 minutes is left out (found in one case; the biographies are not otherwise searched for it, and readers do not see it).

## Data locked (2026-12-26T22:07Z), before any real chart is computed

99 people (35 women, 64 men; the list read so far ran out one short of 100, and it was left there): France 30, United States 28, Germany 18, Italy 14, Belgium 4, Netherlands 4, Algeria 1.
922 events, 473 of them dated to the month or day; 412 hard. Fingerprints (SHA-256) of the two files, which stay outside the repository:
people 3b5a793bcc6dce13ec7723e3888131c7fbc89fe4206d057cfa331239310a341b
events 19d0a635b3ff185cf81f44fd0f5e6336d87379ca4c21d364b20eb0d4d8c72ae7

## Checks passed, scorers frozen (2026-12-26T23:29Z), before the held-out half is run

- False alarms (decoys in the place of the real charts): the corrected test fired in 12 of 300 = 4.0%; single tests at 5% in 2 to 8%.
- Planted signal, share of events moved to a month of the technique's top fifth, and how often the corrected test finds it on the held-out half:
  5%: 5-25% by technique (effect about +0.06); 10%: 20-75% (+0.12); 15%: 85-100% (+0.20); 20% and more: always. So an effect of about +0.20 would
  hardly be missed, one below +0.10 mostly would.
- Fast against plain scoring: 9 of about 324,000 cells differ.
- Development half: 50 people, 435 event months. Kept: prof b, fird c, return b, prog a, transit a, eclipse a, bounds a, zr a, dasha c, jtransit a, bazi c, zwds a.
  Nothing there passes the corrected test (smallest corrected p 0.36). SHA-256 of the frozen file (picks and mixture weights):
  813f41e90fa55c7f0e857bd2c18f3f4714e52ed1cca666382b1afdce14a8f9fe
- "Step-free max-T" in section 6 is a slip for single-step max-T, which is what the code has done from the start.
