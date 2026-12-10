# Fresh-eyes review of seidan (work in progress)

Independent check of seidan's numbers against references that share no code with it
(pyswisseph, from-scratch BaZi / lunar calendar / Zi Wei placement). Base: main at fd05676.

Status: harness and chart set committed; findings are being settled and written up.
Run: `python3 review/make_charts.py && python3 review/harness.py`

First pass (73 charts, about 25,000 quantities): no wrong pillars, signs, nakshatras, padas or cusps
found so far. Open items being settled: luck-pillar start offset (rounding convention), Moon
position for dates before 1800 and after 2050 (Delta-T model and lunar theory), one lunar date in 1600.
