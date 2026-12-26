# Jyotish stress test, round two (26 December 2026)

The question: what do the existing tests not look at on the Jyotish (Vedic) side, and does it break?

**Short answer.** The mathematics held. 1,000 random invented charts, about 376,000 comparisons with the Swiss Ephemeris, and no wrong sign, nakshatra (lunar mansion), varga (divisional chart), dasha (planetary period) lord or yoga (planetary combination) between 1600 and 2050 outside the documented edges. What broke was around it: seven faults in printed text and in rare situations, all fixed (J1 to J7). Eleven questions are left for the owner. None of the settled choices (Lahiri, mean node, whole-sign houses, 365.25-day year) was touched.

## 1. What the answer key covers

| Output | Before this test | This test |
|---|---|---|
| Ayanamsa, positions, houses, nakshatra and pada (quarter) | independent, 48 charts | 1,000 charts; ayanamsa and node every year 1583-2999 |
| Vargas D1-D60, vargottama (same sign in D1 and D9) | independent signs; the vargottama mark not checked | all charts, and every division edge ± 0.0036″ |
| Vimshottari great periods and sub-periods | independent | all charts, plus 40 people aged 98 to 125. Third-level periods are not printed by seidan |
| Panchanga (five limbs of the day) | independent, few charts near a change | 120 charts within 2 minutes of a change |
| Sunrise weekday | independent; **no chart in the first days of the midnight sun** | swept: **J3** |
| Yogas | names only. **The rule text, houses, lords and cancellation notes were not checked, and no chart had Adhi yoga** | every line of 20,000 made-up charts, 197,766 lines |
| Sadhe Sati (Saturn over the Moon) | one date per chart, not the wording | Saturn's sign every day 1900-2050: **J1** in the wording |
| Ashtakavarga (support points), both `--av` tables | independent | all charts; every total is 337 |
| Chara karakas (movable significators), 7 and 8 | order independent, printed degree not checked | order on all charts: **J7** in the printing |
| Shadbala (six-fold strength), default | parts independent; **Cheshta, planetary war and totals snapshot only** | all of them worked out a second time |
| Shadbala, the seven `--sb` switches | **not covered** | all seven, about 50,000 values each |
| Synastry: the 36-point Moon matching | **one published example** | all 11,664 pairs of quarters against PyJHora; charts with no birth time: **J4, J5** |
| English under `--gloss` | **Jyotish had none** | **J6** |
| Ishta and Kashta phala, ashtakavarga reductions, Bhava bala | seidan does not compute them | nothing to test |

## 2. What was run

References: pyswisseph 2.10.3.2 with the data files the golden tools use; the golden tools themselves, run on new charts; second derivations written for this test; PyJHora 5.0.8.5; the source text of jyotishganit 0.1.7. The scripts were scratch work and are not in the repo.

**1,000 random charts, seed 20261226:** 300 from 1900-2050 at any latitude to 89°; 100 from 1600-1899; 100 from 2051-2350; 120 births at sunrise ± 2 minutes; 140 with the Moon ± 2 minutes of time (about 1′) from a nakshatra edge; 80 inside the polar circles; 120 beside a karana (half lunar day) or yoga change; 40 very old people.

| Check | Result |
|---|---|
| Positions 1900-2050 | largest gaps: Sun 1.8″, Moon 12.3″ (in 2050), Venus 18.4″, Saturn 12.8″, node 0.3″, ayanamsa 0.23″ |
| Signs, nakshatras, vargas, periods, panchanga, yogas, karakas | none wrong away from an edge. 133 values stood closer to an edge than the two ephemerides agree, and were not judged |
| Period dates | the whole difference is the Moon's few arcseconds: up to 35 hours in 1900-2050 (a 19-year Saturn period). With the same Moon, no difference |
| Births at sunrise | two charts differ, D062 and D071: the birth is 2 seconds before the Swiss sunrise and 1 second after seidan's. Not a fault |
| 1600-1899 | one Drekkana value turned, on a Moon 7″ from the edge (Moon up to 51″ off; documented) |
| 2051-2350 | 22 small differences, nearly all from the Moon, up to 314″ off by 2347. CLAUDE.md calls these years indicative |
| Shadbala variants | everything within 0.25 virupa except those two sunrise charts; 53 planetary wars |
| Saturn's sign changes 1900-2050 | 128 in seidan, 128 in Swiss, all on the same day, retrograde returns included |
| Command line | 1,300 runs with random options: no crash, no "undefined", no NaN; positions, karakas, support tables, period line and totals read back and equal |

## 3. Findings, all fixed

| | What was wrong | See it (on the version before) |
|---|---|---|
| **J1** low | "Saturn Kumbha, 1th from natal Moon", also 2th and 3th. Command line and site | `node chart.js 1990-01-01 12:00 +0 +0 51.5 0 female --only jyotish --asof 2024-01-01` |
| **J2** medium | The nine periods last 120 years counted from the start of the first, which can lie 20 years before the birth. Someone past 100 can outlive them. seidan then marked nothing and showed the sub-periods of the *first* period without a word. It now says when the round ended | `node chart.js 1905-03-02 10:00 +0 +0 20 30 female --only jyotish --asof 2023-01-01` |
| **J3** low | In the first two days of the midnight sun or the polar night the panchanga line named a "sunrise-based vara" (weekday) while Shadbala, in the same printout, said there was none. Both now say there is none. Shadbala's "third of the night ?" now reads "day or night" there | `node chart.js 1990-05-17 12:00 +1 +1 70 20 female --only jyotish` |
| **J4** medium | Synastry without a birth time: Vashya (who sways whom, 2 points) splits Sagittarius and Capricorn at 15°, and the Moon can cross that point while staying in one nakshatra. The noon value was printed as certain. It now prints both, and the range of the total if they differ. 12 of the 107 usable no-time days in ten years | `node tests-torture-jyotish.js` |
| **J5** low | Synastry without a birth time called a person "clear" of Mangal dosha (Mars affliction) and the pair "one-sided", having looked from the Moon only | `node tests-torture-jyotish.js` |
| **J6** medium | `--gloss` left the whole Jyotish section in Sanskrit. All 163 terms now carry English in ‹ ›, with a key for the short forms. Without `--gloss` nothing changed | `node chart.js 1990-01-01 12:00 +0 +0 51.5 0 female --only jyotish --full --gloss` |
| **J7** low | A planet in the last 18″ of a sign was listed at "30.00°" in the karaka line, which no sign has. Now 29.99° | `node chart.js 1955-12-16 00:00 +0 +0 40 10 female --only jyotish` |

J3 needed the same rule in `golden/tools/ref_jyotish.py`; no stored answer moved. The key gained two charts, made by the tools: GJ1 (midnight sun) and GJ2 (Adhi yoga, with Papa Kartari). `tests-torture-jyotish.js` holds a check for each finding.

Four existing tests were edited. Two patterns that expected "1th" now accept proper ordinals; the synastry test skips key charts that have no pillars; and the check that `--gloss` changes nothing outside the Chinese sections now covers the Western and timing sections only, because of J6. No tolerance was changed.

## 4. Where the programs disagree with each other

Nothing in seidan was changed for these.

**Shadbala, 120 charts, seidan against PyJHora** (same value within 0.3). seidan's defaults follow onlinejyotish.com, which it matches on four charts.

| Part | Agree | Why not |
|---|---|---|
| Uchcha, Ojayugma, Kendradi, Drekkana, Tribhaga, Abda, Vara, Naisargika | all | |
| Masa (month lord) | 97% | the day is counted by local mean time in seidan, by the clock in PyJHora |
| Dig (direction) | 76% | PyJHora does not fold arcs over 180° |
| Nathonnatha (day or night) | 68% | seidan uses true solar time |
| Paksha (Moon phase) | 57% | PyJHora doubles the Moon, does not fold, and sorts benefics otherwise |
| Ayana (declination) | 53% | table of steps in seidan, true declination in PyJHora (`--sb declination`); the Sun doubled |
| Hora (hour lord) | 13% | about what chance gives, under either of seidan's hour rules (15%); seidan's rule, first hour to the lord of the day, agrees with the second derivation |
| Drik (aspects) | 10% | different sums |
| Saptavargaja (dignity) | 1% | different point scale |
| Cheshta (motion) | not compared | PyJHora's own routine stops with an error |

**Yogas, 1,000 charts, seidan against PyJHora**

| Yoga | Same | Reason for the rest |
|---|---|---|
| The five great-person yogas, Budha-Aditya, Chandra-Mangala | all | |
| Raja (royal) pairs | all, by conjunction or exchange | PyJHora misses mutual aspects: it compares a number with a text. Compared with the co-rulers of Scorpio and Aquarius switched off |
| Adhi 988, Lakshmi 943, Kala Sarpa 930, Amala 911, Sunapha/Anapha/Vesi/Vasi 822-894, Gajakesari 838, Viparita about 831, Vasumati 764, Kemadruma 680 | | definitions differ: questions 2 to 5 |

**Moon matching, 11,664 pairs, seidan against PyJHora**

| Koota (point group) | Same | Reason for the rest |
|---|---|---|
| Graha Maitri (friendship of the sign lords), Nadi (constitution) | all | |
| Bhakoot (sign distance) | all but Cancer with Aquarius | a slip in PyJHora: 6/8 is bad everywhere else in its table |
| Yoni (animal) | all but horse with deer | 3 points in seidan, 1 in PyJHora |
| Varna, Vashya, Gana | 87%, 45%, 78% | question 8 |
| Tara (star count) | 67% | PyJHora gives 0 even for two people with the same star |

## 5. Questions for the owner

1. **Whose flag?** "Jupiter + Saturn mutual aspect [combust]" does not say which planet is combust (too near the Sun). It happens often. Say "[Saturn combust]"? That changes what your charts print.
2. **Kemadruma (lonely Moon).** It turned up in 321 of 1,000 charts, 306 of them with a cancellation. PyJHora lists it only if, besides, no planet but the Moon is in an angle from the Ascendant. Keep listing cancelled ones?
3. **Gajakesari (elephant and lion).** seidan asks only for Jupiter in an angle from the Moon. The stricter form also wants a benefic with or looking at Jupiter, and Jupiter neither fallen, combust nor in an enemy's sign: 162 fewer in 1,000.
4. **Viparita (gain out of trouble).** seidan accepts the lord of the 6th, 8th or 12th in any of the three. PyJHora wants it in its own house.
5. **Smaller definitions.** Should the lunar nodes count for the yogas of planets beside the Moon and the Sun? Kala Sarpa (serpent of time) by degree, as now, or by sign? Vasumati (wealth) from the Ascendant only, or the Moon too? Lakshmi (fortune) without a strong Ascendant lord?
6. **Planetary war.** Who wins? Four rules are in use: the planet earlier in the zodiac (seidan, after onlinejyotish.com), the later one ([Saravali](https://saravali.github.io/astrology/bala_kala.html)), the northern one (`--sb raman-war`), the stronger one (jyotishganit). Also, `raman-war` compares strengths with Ayana (declination) included, while a note in PyJHora says to stop at Hora (hour lord). I had no copy of Raman's book to check.
7. **Mercury, two rules in one printout.** For yogas Mercury turns malefic beside Mars, Saturn or a node. For Shadbala's aspects the Sun and a waning Moon spoil it too. Make them one?
8. **Matching tables.** *Varna* (temperament): earth signs Vaishya (merchant) and air signs Shudra (servant), as now, or the reverse? *Gana* (nature): a Manushya (human) bride with a Deva (divine) groom gets 6 and the reverse 5; PyJHora has these swapped. *Vashya* has at least three published tables.
9. **Mangal dosha (Mars affliction).** chart.js counts from the Ascendant, Moon and Venus; synastry from the Ascendant and Moon. Should they match?
10. **English elsewhere.** The synastry printout and the site's Jyotish tab still show Sanskrit terms without English.
11. **After the 120-year round.** seidan now says the round is over. Some would simply start it again.
