#!/usr/bin/env python3
"""measure_gap.py - how far the repo's astronomy library is from Swiss Ephemeris, body by body and year by year.

NEEDS   pip install pyswisseph==2.10.3.2 numpy, node, and the ephemeris files (sh fetch_ephemeris.sh DIR)
RUN     python3 measure_gap.py DIR

Prints the GAP table of make_fixture.py. Every tolerance of tests-elect-wide.js rests on it, so it is measured on
positions every 3 hours, never on edges. Each number is the largest difference of that year, rounded up to the next
half arcsecond (longitude) or the next twentieth of an arcsecond a day (speed).
Speeds are compared only further than 10 degrees from the Sun. Closer in, his gravity bends the light of a planet that
passes behind him; Swiss Ephemeris counts that, the library does not, and the speed jumps for a day.
"""
import math, os, subprocess, sys
import numpy as np
import swisseph as swe

NAMES = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn"]
STARS = ["Algol", "Alcyone", "Antares", "Vindemiatrix", "Scheat", "Unukalhai"]
wrap = lambda x: (x + 180) % 360 - 180
up = lambda x, step: round(math.ceil((x + step / 20) / step) * step, 2)


def engine(what):
    here = os.path.dirname(os.path.abspath(__file__))
    out = subprocess.run(["node", os.path.join(here, "engine_positions.js"), what], capture_output=True, text=True, check=True).stdout
    return np.array([[float(x) for x in line.split()] for line in out.splitlines()])


def main(folder):
    swe.set_ephe_path(folder)
    rows = engine("3"); jd = rows[:, 0] / 864e5 + 2440587.5
    ref = np.array([[swe.calc_ut(t, b, swe.FLG_SWIEPH | swe.FLG_SPEED) for b in range(7)] for t in jd], dtype=object)
    lon = np.array([[x[0][0] for x in r] for r in ref]); speed = np.array([[x[0][3] for x in r] for r in ref])
    assert all(x[1] & swe.FLG_SWIEPH for r in ref for x in r), "ephemeris files not found"
    gap, slip = wrap(rows[:, 1:8] - lon) * 3600, (rows[:, 8:15] - speed) * 3600
    clear = np.abs(wrap(lon - lon[:, :1])) > 10; clear[:, :2] = True
    year = np.array([swe.revjul(t)[0] for t in jd])
    print("longitude, arcseconds: smallest and largest difference (library minus Swiss Ephemeris)")
    for b, n in enumerate(NAMES): print(f"  {n:8}", "  ".join(f"{y} {gap[year == y, b].min():6.2f} {gap[year == y, b].max():6.2f}" for y in range(2026, 2032)))
    table = lambda g, step, mask: "{" + ", ".join(f"{y}: [{', '.join(str(up(np.abs(g[(year == y) & mask[:, b], b]).max(), step)) for b in range(7))}]" for y in range(2026, 2032)) + "}"
    print('GAP = {\n    "lon":', table(gap, 0.5, np.ones_like(clear)) + ',\n    "speed":', table(slip, 0.05, clear) + ",")
    rows = engine("stars"); worst = max(abs(wrap(r[1 + i] - swe.fixstar2_ut(s, r[0] / 864e5 + 2440587.5, swe.FLG_SWIEPH)[0][0])) * 3600 for r in rows for i, s in enumerate(STARS))
    print(f'    "star": {up(worst, 0.5)},\n}}   # largest star difference {worst:.3f}"')
    dt = lambda y: swe.deltat(swe.julday(y, 1, 1, 0)) * 86400
    print("Swiss Ephemeris Delta-T, seconds:", ", ".join(f"{y} {dt(y):.1f}" for y in range(2026, 2033)))


if __name__ == "__main__":
    if len(sys.argv) != 2: raise SystemExit(__doc__)
    main(sys.argv[1])
