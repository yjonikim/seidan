"""golden/tools/ref_strength.py: Jyotish strengths for the answer key, worked from Swiss Ephemeris positions by the rules in
the Brihat Parashara Hora Shastra, with seidan's stated choices where the text leaves room (shadbala.js header).

  Ashtakavarga   the places from jyotishganit 0.1.7, an unrelated package. Its printing is the one seidan calls "alt". The one
                 seidan calls "jhora" differs from it in four entries, read off the table of PyJHora 5.0.8.5 (const.py).
  Shadbala       every part except Cheshta (it needs B.V. Raman's private table of mean motions), planetary war, and the
                 total, which contains both. Those three are in the snapshot file.
  Vimsopaka      the sixteen-varga score.

Needs:  pip install pyswisseph        pip install --no-deps flatlib jyotishganit"""
import ast
import importlib.util
import math
import os

import ref_astro as RA
from ref_astro import cal, hours, n360, sdiff

SEVEN = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn"]
RULER = ["Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Saturn", "Jupiter"]
ROOT = dict(Sun=4, Moon=1, Mars=0, Mercury=5, Jupiter=8, Venus=6, Saturn=10)                        # moolatrikona signs
PEAK = dict(Sun=10, Moon=33, Mars=298, Mercury=165, Jupiter=95, Venus=357, Saturn=200)              # deepest exaltation, degrees
WEEK = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn"]
fold = lambda a, b: abs(sdiff(a, b))
R = lambda x: round(x, 4)


def natural():
    """friendship from Parashara's rule: a planet is friendly to the lords of the 2nd, 4th, 5th, 8th, 9th and 12th signs from its
    moolatrikona sign and to the lord of its exaltation sign. Lord of two signs: both count = friend, one = neutral, none = enemy"""
    out = {}
    for p in SEVEN:
        good = {(ROOT[p] + k - 1) % 12 for k in (2, 4, 5, 8, 9, 12)} | {PEAK[p] // 30}
        for q in SEVEN:
            if q != p:
                own = [s for s in range(12) if RULER[s] == q]
                n = sum(s in good for s in own)
                out[p, q] = 1 if n == len(own) else 0 if n else -1
    return out


NATURAL = natural()


def jyotishganit(folder, file, name):
    """one table out of that package, read from its source text: the package itself is never run"""
    spec = importlib.util.find_spec("jyotishganit")
    if spec is None:
        raise SystemExit("Run: pip install --no-deps jyotishganit==0.1.7")
    src = open(os.path.join(os.path.dirname(spec.origin), folder, file), encoding="utf8").read()
    return next(ast.literal_eval(n.value) for n in ast.parse(src).body if isinstance(n, ast.Assign) and getattr(n.targets[0], "id", "") == name)


JHORA = {("Moon", "Moon"): [1, 3, 6, 7, 9, 10, 11], ("Moon", "Mars"): [2, 3, 5, 6, 10, 11],           # PyJHora's four entries that differ
         ("Moon", "Jupiter"): [1, 2, 4, 7, 8, 10, 11], ("Venus", "Mars"): [3, 4, 6, 9, 11, 12]}


def bindus(sign, jhora=False):
    """one row of twelve per planet: how many of the eight reference points favour it in each sign"""
    table, rows = jyotishganit("components", "ashtakavarga.py", "BENEFIC_HOUSES"), []
    for p in SEVEN:
        row = [0] * 12
        for ref, places in table[p].items():
            for k in JHORA.get((p, ref), places) if jhora else places:
                row[(sign[ref] + k - 1) % 12] += 1
        rows.append(row)
    return rows


def glance(who, a):
    """strength (0-60) of a planet's look at a point `a` degrees ahead: sputa drishti, with the special looks of Saturn, Mars, Jupiter"""
    special = {"Saturn": [(30, 0, 60, 60), (60, 60, 90, 45), (240, 30, 270, 60), (270, 60, 300, 0)],
               "Mars": [(60, 15, 90, 60), (90, 60, 120, 30), (180, 60, 210, 60), (210, 60, 240, 30)],
               "Jupiter": [(90, 45, 120, 60), (120, 60, 150, 0), (210, 45, 240, 60), (240, 60, 270, 15)]}
    common = [(0, 0, 30, 0), (30, 0, 60, 15), (60, 15, 90, 45), (90, 45, 120, 30), (120, 30, 150, 0), (150, 0, 180, 60), (180, 60, 300, 0), (300, 0, 360, 0)]
    for x0, y0, x1, y1 in special.get(who, []) + common:
        if x0 <= a < x1:
            return y0 + (y1 - y0) * (a - x0) / (x1 - x0)


def strengths(c, jd, L, trop, asc, mc, armc, eps, varga, notes):
    """L sidereal and trop tropical longitudes by name, varga(longitude, division) -> sign"""
    sign, lagna = {p: int(L[p] // 30) for p in SEVEN}, int(L["Lagna"] // 30)

    def tie(p, q):
        near = (sign[q] - sign[p]) % 12 in (1, 2, 3, 9, 10, 11)                                       # 2nd-4th and 10th-12th: friend for now
        return NATURAL[p, q] + (1 if near else -1)
    S = {k: [] for k in ("uchcha", "saptavargaja", "ojayugma", "kendradi", "drekkana", "sthana", "dig", "nathonnatha", "paksha", "tribhaga", "abda", "masa",
                         "vara", "hora", "ayana", "naisargika", "drik")}
    ra = math.degrees(math.atan2(math.sin(math.radians(trop["Sun"])) * math.cos(math.radians(eps)), math.cos(math.radians(trop["Sun"]))))
    noon = fold(armc, ra)                                                                            # Sun's distance from the meridian
    elong = n360(trop["Moon"] - trop["Sun"])
    light = min(elong, 360 - elong) / 3

    # the running day: sunrise to sunrise
    rise = RA.last_sunrise(jd, c["lat"], c["lon"])
    sset = rise and RA.rise_set(rise + 0.001, c["lat"], c["lon"], "set")
    third = day_lord = hour_lord = None
    if sset:
        nxt = RA.rise_set(sset + 0.001, c["lat"], c["lon"], "rise")
        by_day = jd < sset
        a, b = (rise, sset) if by_day else (sset, nxt)
        if b and b > jd:
            f = (jd - a) / (b - a)
            third = (["Mercury", "Sun", "Saturn"] if by_day else ["Moon", "Venus", "Mars"])[int(f * 3)]
            wd = (RA.jdn(*cal(rise + hours(c["clock"]) / 24.0)[:3]) + 1) % 7
            day_lord = WEEK[wd]
            order = ["Saturn", "Jupiter", "Mars", "Sun", "Venus", "Mercury", "Moon"]
            hour_lord = order[(order.index(day_lord) + int(f * 12) + (0 if by_day else 12)) % 7]
    # year and month lords: days since creation, 452.75 great ages of 1,577,917,828 days to the start of the Kali age
    # (JDN 588466), in years of 360 and months of 30 days; creation fell on a Sunday
    def starts(day):
        since = 452.75 * 1577917828 + day - 588466
        return WEEK[int(since // 360 * 360) % 7], WEEK[int(since // 30 * 30) % 7]
    abda, masa = starts(RA.jdn(*map(int, c["date"].split("-"))))
    if starts(RA.jdn(*cal(jd + c["lon"] / 360.0)[:3])) != (abda, masa):
        notes.append("the year and month lords change with the date, and the calendar and the birthplace's own mean time give two dates")

    rahu = int(L["Rahu"] // 30)
    bad = {"Sun", "Mars", "Saturn"} | ({"Moon"} if elong > 180 else set())
    if any(sign[q] == sign["Mercury"] for q in bad) or sign["Mercury"] in (rahu, (rahu + 6) % 12):
        bad.add("Mercury")
    for p in SEVEN:
        x, odd = L[p], sign[p] % 2 == 0
        S["uchcha"].append(fold(x, PEAK[p] + 180) / 3)
        total = 0
        for d in (1, 2, 3, 7, 9, 12, 30):
            s = varga(x, d)
            total += 45 if d == 1 and s == ROOT[p] else 30 if RULER[s] == p else {2: 20, 1: 15, 0: 10, -1: 4, -2: 2}[tie(p, RULER[s])]
        S["saptavargaja"].append(total)
        likes_even = p in ("Moon", "Venus")
        S["ojayugma"].append(15 * (odd != likes_even) + 15 * ((varga(x, 9) % 2 == 0) != likes_even))
        S["kendradi"].append([60, 30, 15][(sign[p] - lagna) % 3])
        S["drekkana"].append(15 if int(x % 30 // 10) == dict(Sun=0, Mars=0, Jupiter=0, Mercury=1, Saturn=1, Moon=2, Venus=2)[p] else 0)
        S["sthana"].append(sum(S[k][-1] for k in ("uchcha", "saptavargaja", "ojayugma", "kendradi", "drekkana")))
        empty = {"Sun": mc + 180, "Mars": mc + 180, "Jupiter": asc + 180, "Mercury": asc + 180, "Moon": mc, "Venus": mc, "Saturn": asc}[p]
        S["dig"].append(fold(trop[p], empty) / 3)
        S["nathonnatha"].append(60 if p == "Mercury" else (180 - noon) / 3 if p in ("Sun", "Jupiter", "Venus") else noon / 3)
        S["paksha"].append(60 - light if p in ("Sun", "Mars", "Saturn") else light)
        S["tribhaga"].append(60 if p in ("Jupiter", third) else 0)
        S["abda"].append(15 if p == abda else 0)
        S["masa"].append(30 if p == masa else 0)
        S["vara"].append(45 if p == day_lord else 0)
        S["hora"].append(60 if p == hour_lord else 0)
        arc = min(trop[p] % 180, 180 - trop[p] % 180)                                                # to the nearer equinox point
        rung = sum(size * min(max(arc - k * 30, 0), 30) / 30 for k, size in enumerate((45, 33, 12)))
        north = trop[p] < 180
        S["ayana"].append(30 + (1 if p == "Mercury" or north != (p in ("Moon", "Saturn")) else -1) * rung / 3)
        S["naisargika"].append(60 * dict(Sun=7, Moon=6, Venus=5, Jupiter=4, Mercury=3, Mars=2, Saturn=1)[p] / 7)
        looks = {q: glance(q, n360(x - L[q])) for q in SEVEN if q != p}
        S["drik"].append(sum((-1 if q in bad else 1) * v / 4 for q, v in looks.items()) + looks.get("Jupiter", 0) + looks.get("Mercury", 0))
    weight = {1: 3.5, 2: 1, 3: 1, 4: .5, 7: .5, 9: 3, 10: .5, 12: .5, 16: 2, 20: .5, 24: .5, 27: .5, 30: 1, 40: .5, 45: .5, 60: 4}
    vims = []
    for p in SEVEN:
        pts = lambda s: 20 if RULER[s] == p else {2: 18, 1: 15, 0: 10, -1: 7, -2: 5}[tie(p, RULER[s])]
        vims.append(R(sum(w * pts(varga(L[p], d)) / 20 for d, w in weight.items())))
    sign["Lagna"] = lagna
    return {"shadbala": {k: [R(v) for v in row] for k, row in S.items()}, "lords": [abda, masa, day_lord, hour_lord, third],
            "vimsopaka": vims, "ashtakavarga": ["".join(map(str, row)) for row in bindus(sign)],
            "ashtakavargaJhora": ["".join(map(str, row)) for row in bindus(sign, True)]}
