# Results: none of the techniques beat chance

The plan is in PROTOCOL.md, fixed before any person was chosen. Only group figures are here; no person's name, birth data or events are in this repository.

**Tested:** 99 deceased public figures with birth times from registries, 922 dated major events (860 event months after same-month doubles and the cap of 15 a person).
12 timing techniques and 4 combined system scores, each with the real chart against 400 wrong charts of the same place, sex, age and generation.
Tuned on 50 people, then run once on the other 49 (425 event months).

**Main result, held-out half:** no technique and no system beat chance. The smallest corrected p is 0.93; below 0.05 was needed.

"In top fifth" is the share of real events that fell in the fifth of months the technique marks as most eventful. Effect is in standard units of the
person's own months, with a 95% interval. The last column is the half used for tuning, and is not evidence.

| Technique | In top fifth, real chart | wrong charts | Effect (95% interval) | p | p corrected for 16 tests | Effect, tuning half |
|---|---|---|---|---|---|---|
| Annual profections | 19.8% | 20.0% | -0.008 (-0.099 to +0.083) | 0.57 | 1.00 | +0.068 |
| Firdaria | 21.1% | 20.3% | +0.039 (-0.043 to +0.126) | 0.19 | 0.93 | +0.022 |
| Solar return | 18.8% | 20.0% | -0.038 (-0.105 to +0.033) | 0.80 | 1.00 | +0.065 |
| Secondary progressions | 17.3% | 19.5% | -0.035 (-0.117 to +0.048) | 0.79 | 1.00 | -0.003 |
| Outer-planet transits | 19.0% | 18.9% | -0.021 (-0.091 to +0.051) | 0.70 | 1.00 | +0.010 |
| Eclipses on natal points | 17.4% | 19.8% | -0.091 (-0.151 to -0.035) | 0.99 | 1.00 | +0.070 |
| Ascendant through the bounds | 20.4% | 20.1% | +0.011 (-0.059 to +0.079) | 0.39 | 1.00 | -0.003 |
| Zodiacal releasing | 17.7% | 20.2% | -0.072 (-0.147 to +0.003) | 0.96 | 1.00 | -0.019 |
| Vimshottari dasha | 19.6% | 19.9% | -0.022 (-0.106 to +0.066) | 0.67 | 1.00 | +0.063 |
| Jyotish transits (Sadhe Sati and others) | 19.0% | 20.1% | -0.039 (-0.121 to +0.048) | 0.77 | 1.00 | +0.027 |
| BaZi (luck and year pillars) | 19.2% | 20.0% | -0.034 (-0.112 to +0.041) | 0.79 | 1.00 | -0.008 |
| Zi Wei Dou Shu | 20.8% | 20.7% | +0.003 (-0.063 to +0.068) | 0.47 | 1.00 | +0.022 |
| **Western, combined** | 18.7% | 19.6% | -0.027 (-0.050 to -0.003) | 0.97 | 1.00 | +0.026 |
| **Jyotish, combined** | 19.1% | 20.0% | -0.030 (-0.082 to +0.026) | 0.81 | 1.00 | +0.045 |
| **BaZi, combined** | 18.1% | 19.6% | -0.038 (-0.105 to +0.034) | 0.86 | 1.00 | -0.033 |
| **Zi Wei Dou Shu, combined** | 20.5% | 20.4% | -0.006 (-0.066 to +0.054) | 0.58 | 1.00 | -0.017 |

## Secondary analyses (declared beforehand)

- Hard events only, and events dated to the month or day only (held-out half): nothing; smallest corrected p 0.96 and above 0.99.
- Learned mixture of all 36 scorers, held-out half: effect +0.004 (-0.015 to +0.021), p 0.34. Nothing.
- The board's own clusters, held-out half: effect -0.010 (-0.059 to +0.041), p 0.62. Nothing.
- Against other people's charts at the same ages, and against the person's own events moved round their life: nothing; smallest corrected p 0.95 and 0.93.
- Both halves together (99 people, partly tuned), all events: nothing; smallest corrected p 0.91. The program also prints the learned mixture for
  both halves, with p 0.0001: that is the mixture recognising the people it was fitted on, not evidence.
- Own death: does the month of death score high within the last ten years of life (all 99 people, partly tuned scorers): nothing; smallest corrected p 0.78.
  With one event a person this is a weak test.

A few scores came out below chance (eclipses in the held-out half; BaZi for closely dated events). The test looks one way only, the protocol fixed the directions, and
eclipses leaned the other way in the tuning half, so they are most simply read as noise among many numbers.

## Checks

- Decoys in the place of the real charts: the corrected test fired in 4.0% of 300 tries (5% expected).
- Planted signal, same people and events: with 15% of the events moved to a technique's marked months, it was found 85-100% of the time; with 10%, 20-75%; with 5%, 5-25%.
- Fast scoring against the engines run plainly: 9 of about 324,000 cells differ.
- Months of charts and events line up: profection scores change only at the birthday (or the month after, by the mid-month rule), Chinese year scores in February.

## What this does and does not show

It rules out, for this way of scoring, a clear effect: about 15% of events drawn to the marked months would very probably have been seen. A weak effect (5 to 10%) could be missed.
It tests how EVENTFUL a month is said to be, by fixed counting rules written for this test. It does not test a reader's judgement, or a match between the topic of a period and the kind of event.
Other limits: 52 of the 99 birth times are on the full hour, so many are rounded; about half the events are dated to the year only; events come from
Wikipedia and Wikidata, read by AI readers with checked quotations, not from full biographies; people are from Europe and the United States only, and all are famous.
The wrong charts are born within half a year of the real one, so slow transits to slow planets are nearly the same in both and can hardly tell them apart.

Birth data: Open Gauquelin Database (opengauquelin.org), CC-BY-SA, records of the Gauquelin laboratory. Events: Wikipedia and Wikidata.
