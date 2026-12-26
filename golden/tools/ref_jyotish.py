"""golden/tools/ref_jyotish.py: the Jyotish half of the answer key. Sidereal longitudes, the Lahiri ayanamsa, the mean
node, sunrise and the Lagna come from the Swiss Ephemeris in its own sidereal mode; everything after that is counting,
written here from the rules (Brihat Parashara Hora Shastra) and the conventions seidan documents.

Needs:  pip install pyswisseph        pip install --no-deps flatlib jyotishganit"""
import swisseph as swe
from flatlib.dignities import tables as FT

import ref_astro as RA
from ref_astro import cal, hours, iso, n360, sdiff
from edges import room, TOL
from ref_strength import strengths
from ref_west import stretch
from ref_yogas import yogas

HEAD = {
    "tool2": "flatlib 0.2.3 (rulers and exaltations), jyotishganit 0.1.7 and PyJHora 5.0.8.5 (ashtakavarga places)",
    "sources": {
        "ayanamsa": "Swiss Ephemeris, SIDM_LAHIRI", "lon": "Swiss Ephemeris, sidereal mode", "sign": "Swiss Ephemeris, sidereal mode",
        "house": "counted from Swiss Ephemeris positions", "drawn": "counted from Swiss Ephemeris positions", "rx": "Swiss Ephemeris, motion over the hour around the birth; the mean nodes always run back", "nakshatra": "Swiss Ephemeris, sidereal mode", "varga": "Swiss Ephemeris positions, Parashara's rules",
        "dignity": "Swiss Ephemeris positions, flatlib tables", "combust": "Swiss Ephemeris positions, classical orbs", "waxing": "Swiss Ephemeris",
        "benefics": "Swiss Ephemeris positions, seidan's stated rule", "drishti": "Swiss Ephemeris positions, Parashara's rules",
        "panchanga": "Swiss Ephemeris positions and sunrise", "balance": "Swiss Ephemeris Moon, 365.25-day years", "mahadasha": "Swiss Ephemeris Moon, 365.25-day years",
        "antardasha": "Swiss Ephemeris Moon, 365.25-day years", "currentMahadasha": "Swiss Ephemeris Moon, 365.25-day years",
        "currentAntardasha": "Swiss Ephemeris Moon, 365.25-day years", "sadheSati": "Swiss Ephemeris", "karaka7": "Swiss Ephemeris positions", "karaka8": "Swiss Ephemeris positions",
        "shadbala": "Swiss Ephemeris positions, Parashara's rules (ref_strength.py)", "lords": "Swiss Ephemeris sunrise, day count of the Surya Siddhanta",
        "yogas": "Swiss Ephemeris positions, textbook definitions (ref_yogas.py)", "vimsopaka": "Swiss Ephemeris positions, Parashara's rules (ref_strength.py)", "ashtakavarga": "Swiss Ephemeris positions, places from jyotishganit 0.1.7",
        "ashtakavargaJhora": "Swiss Ephemeris positions, places from PyJHora 5.0.8.5"},
}
ORDER = ["Lagna", "Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu"]
SEVEN = ORDER[1:8]
LORDS = [("Ketu", 7), ("Venus", 20), ("Sun", 6), ("Moon", 10), ("Mars", 7), ("Rahu", 18), ("Jupiter", 16), ("Saturn", 19), ("Mercury", 17)]
COMBUST = {"Moon": 12, "Mars": 17, "Mercury": [14, 12], "Jupiter": 11, "Venus": [10, 8], "Saturn": 15}      # degrees from the Sun; [direct, retrograde]
DIVISIONS = [1, 2, 3, 4, 7, 9, 10, 12, 16, 20, 24, 27, 30, 40, 45, 60]
MOVABLE, FIXED, DUAL = 0, 1, 2
RULER = [FT.ESSENTIAL_DIGNITIES[s]["ruler"] for s in FT.SIGN_LIST]
EXALT = {FT.ESSENTIAL_DIGNITIES[s]["exalt"][0]: i for i, s in enumerate(FT.SIGN_LIST) if FT.ESSENTIAL_DIGNITIES[s]["exalt"][0]}
R = lambda x, k=6: round(x, k)


def varga(x, d):
    """sign (0-11) of a sidereal longitude in division d, traditional Parashara"""
    s, deg = int(x // 30), x % 30
    odd, kind = s % 2 == 0, s % 3                                # Aries is the 1st sign, so index 0 is odd
    part = min(d - 1, int(deg * d / 30))                         # which of the d equal parts
    if d == 1:
        return s
    if d == 2:                                                   # odd: Sun's half (Leo) then Moon's (Cancer); even the other way
        return 4 if (part == 0) == odd else 3
    if d == 30:                                                  # unequal parts under Mars Saturn Jupiter Mercury Venus
        rows = [(5, 0), (5, 10), (8, 8), (7, 2), (5, 6)] if odd else [(5, 1), (7, 5), (8, 11), (5, 9), (5, 7)]
        for size, sg in rows:
            if deg < size:
                return sg
            deg -= size
    start = {3: None, 4: None,
             7: s if odd else s + 6,
             9: {MOVABLE: s, FIXED: s + 8, DUAL: s + 4}[kind],
             10: s if odd else s + 8,
             12: s,
             16: {MOVABLE: 0, FIXED: 4, DUAL: 8}[kind],
             20: {MOVABLE: 0, FIXED: 8, DUAL: 4}[kind],
             24: 4 if odd else 3,
             27: [0, 3, 6, 9][s % 4],                            # fire Aries, earth Cancer, air Libra, water Capricorn
             40: 0 if odd else 6,
             45: {MOVABLE: 0, FIXED: 4, DUAL: 8}[kind],
             60: s}[d]
    if d == 3:
        return (s + 4 * part) % 12
    if d == 4:
        return (s + 3 * part) % 12
    return (start + part) % 12


def cuts(d, s):
    """degrees inside sign s at which division d changes"""
    if d == 30:
        return [5, 10, 18, 25] if s % 2 == 0 else [5, 12, 20, 25]
    return [30.0 * k / d for k in range(1, d)]


def vimshottari(moon, jd):
    """nine great periods from the Moon's nakshatra, 365.25-day years -> [(lord, start, years, [(sub-lord, start) x9])]"""
    nak = moon * 27 / 360
    i, gone = int(nak) % 9, nak % 1
    t, out = jd - gone * LORDS[i][1] * 365.25, []
    for k in range(9):
        lord, years = LORDS[(i + k) % 9]
        subs, u = [], t
        for m in range(9):
            sub, sy = LORDS[(i + k + m) % 9]
            subs.append((sub, u))
            u += years * sy / 120 * 365.25
        out.append((lord, t, years, subs))
        t += years * 365.25
    return out, (LORDS[i][0], (1 - gone) * LORDS[i][1])


def jyotish(c, jd, notes):
    lat, lng = c["lat"], c["lon"]
    true, mean = RA.ayanamsa(jd)
    L = {n: RA.sidereal_lon(jd, RA.ID[n]) for n in SEVEN}
    L["Rahu"] = RA.sidereal_lon(jd, swe.MEAN_NODE)
    L["Ketu"] = n360(L["Rahu"] + 180)
    system, _, asc, mc, armc = RA.houses(jd, lat, lng)
    L["Lagna"] = n360(asc - true)
    lagna_stretch = stretch(armc, lat, RA.obliquity(jd), system)[0]
    speed = {n: swe.calc_ut(jd, RA.ID[n], RA.EPH | swe.FLG_SPEED)[0][3] for n in SEVEN}
    allow = {n: room(jd, n) for n in SEVEN}
    allow.update(Lagna=room(jd, "angle") * lagna_stretch + 0.5, Rahu=TOL["node"], Ketu=TOL["node"])

    def near(x, width):
        """arcseconds from the nearest multiple of width"""
        return min(x % width, width - x % width) * 3600
    sign = {n: int(L[n] // 30) for n in ORDER}
    house = {n: (sign[n] - sign["Lagna"]) % 12 + 1 for n in ORDER}
    for n in ORDER:
        for width, what in ((30, "sign"), (360 / 27, "nakshatra"), (360 / 108, "pada or navamsa")):
            if near(L[n], width) < allow[n]:
                notes.append("%s is %.0f arcsec from a %s edge" % (n, near(L[n], width), what))
                break
    vargas, edge = {}, []
    for n in ORDER:
        vargas[n] = "".join("%x" % varga(L[n], d) for d in DIVISIONS)
        for d in DIVISIONS:
            for e in cuts(d, sign[n]):
                if abs(L[n] % 30 - e) * 3600 < allow[n]:         # undecidable at the engine's precision: either side passes
                    other = varga(n360(L[n] + 2 * (sign[n] * 30 + e - L[n])), d)
                    edge.append([n, d, other])

    dignity, combust = {}, []
    for n in SEVEN:
        if sign[n] == EXALT[n]:
            dignity[n] = "exalted"
        elif sign[n] == (EXALT[n] + 6) % 12:
            dignity[n] = "debilitated"
        elif RULER[sign[n]] == n:
            dignity[n] = "own"
    limit = {p: x if isinstance(x, int) else x[speed[p] < 0] for p, x in COMBUST.items()}
    for n in SEVEN[1:]:
        g = abs(sdiff(L[n], L["Sun"]))
        if g < limit[n]:
            combust.append(n)
        if abs(g - limit[n]) < 0.02:
            notes.append("%s is on the edge of combustion" % n)
    elong = n360(L["Moon"] - L["Sun"])
    waxing = elong < 180
    spoiled = any(sign[x] == sign["Mercury"] for x in ("Mars", "Saturn", "Rahu", "Ketu"))
    benefics = ["Jupiter", "Venus"] + ([] if spoiled else ["Mercury"]) + (["Moon"] if waxing else [])
    looks = {n: sorted((house[n] - 1 + k - 1) % 12 + 1 for k in [7] + {"Mars": [4, 8], "Jupiter": [5, 9], "Saturn": [3, 10]}.get(n, [])) for n in SEVEN}

    # panchanga as numbers: tithi 0-29 (14 full, 29 new), yoga 0-26, weekdays 0 = Sunday
    total, half = n360(L["Sun"] + L["Moon"]), int(elong // 6)
    karana = 7 if half == 0 else 8 + half - 57 if half >= 57 else (half - 1) % 7     # 0-6 Bava to Vishti, 7 Kimstughna, 8-10 the last three
    pair = allow["Sun"] + allow["Moon"]
    for x, w, what in ((elong, 6, "karana"), (total, 360 / 27, "yoga")):
        if near(x, w) < pair:
            notes.append("the %s changes %.0f arcsec away" % (what, near(x, w)))
    y, m, d = map(int, c["date"].split("-"))
    rise = RA.last_sunrise(jd, lat, lng)
    nxt = RA.rise_set(jd, lat, lng, "rise")
    if rise is not None and min(jd - rise, (nxt or jd + 9) - jd) * 1440 < 1.0:
        notes.append("birth within a minute of sunrise")
    vara = (RA.jdn(y, m, d) + 1) % 7
    # a Vedic day has to be running: up to the sunset, or from it to the next sunrise, each within two days (as for the lords in ref_strength.py)
    sset = rise and RA.rise_set(rise + 0.001, lat, lng, "set")
    running = sset and (jd < sset or RA.rise_set(sset + 0.001, lat, lng, "rise"))
    rise_vara = None if not running else (RA.jdn(*cal(rise + hours(c["clock"]) / 24.0)[:3]) + 1) % 7

    dashas, balance = vimshottari(L["Moon"], jd)
    ay, am, ad = map(int, c["asof"].split("-"))
    noon = swe.julday(ay, am, ad, 12.0)
    cur = next((k for k, x in enumerate(dashas) if x[1] <= noon < x[1] + x[2] * 365.25), -1)      # -1: past the 120-year round
    subs = dashas[max(cur, 0)][3]
    sub = max(k for k in range(9) if subs[k][1] <= noon) if cur >= 0 else -1
    slack = allow["Moon"] / 48000 * dict(LORDS)[balance[0]] * 365.25 + 0.01         # days the Moon's allowance is worth
    if min(abs(noon - u) for x in dashas for _, u in x[3]) < slack:
        notes.append("the as-of date is within %.2f days of a sub-period edge" % slack)
    saturn = RA.sidereal_lon(noon, swe.SATURN)
    if near(saturn, 30) < room(noon, "Saturn"):
        notes.append("transiting Saturn is on a sidereal sign edge")

    # chara karakas: by degree inside the sign, highest first; with Rahu (counted backward) in the eight-karaka scheme
    deg = {n: L[n] % 30 for n in SEVEN}
    k7 = sorted(SEVEN, key=lambda n: -deg[n])
    deg["Rahu"] = 30 - L["Rahu"] % 30
    k8 = sorted(deg, key=lambda n: -deg[n])
    ranked = sorted(deg.items(), key=lambda q: -q[1])
    for (a, da), (b, db) in zip(ranked, ranked[1:]):
        if (da - db) * 3600 < allow[a] + allow[b]:
            notes.append("karakas %s and %s are too close to rank" % (a, b))
    strong = strengths(c, jd, L, {n: RA.lon(jd, n) for n in SEVEN}, asc, mc, armc, RA.obliquity(jd), varga, notes)
    out = {
        "ayanamsa": [R(true), R(mean)], "lon": [R(L[n], 7) for n in ORDER], "lagnaStretch": lagna_stretch, "sign": [sign[n] for n in ORDER], "house": [house[n] for n in ORDER],
        "nakshatra": [[int(L[n] * 27 // 360), int(L[n] * 108 // 360) % 4 + 1] for n in ORDER],
        "varga": [vargas[n] for n in ORDER], "vargaEdge": edge, "rx": [n for n in SEVEN if sdiff(RA.lon(jd + 1 / 48.0, n), RA.lon(jd - 1 / 48.0, n)) < 0] + ["Rahu", "Ketu"],
        "dignity": dignity, "combust": combust, "waxing": waxing, "benefics": sorted(benefics), "drishti": looks,
        "panchanga": {"vara": vara, "sunriseVara": rise_vara, "tithi": int(elong // 12), "karana": karana, "yoga": int(total * 27 // 360)},
        "balance": [balance[0], R(balance[1], 5)], "mahadasha": [[x[0], iso(x[1])] for x in dashas], "currentMahadasha": cur,
        "antardasha": [[x[0], iso(x[1])] for x in subs], "currentAntardasha": sub,
        "sadheSati": [int(saturn // 30), (int(saturn // 30) - sign["Moon"]) % 12 + 1],
        "karaka7": k7, "karaka8": k8,
    }
    out["yogas"] = yogas(L, benefics)
    for n in SEVEN:
        if min(abs(sdiff(L[n], L[k])) for k in ("Rahu", "Ketu")) * 3600 < allow[n]:
            notes.append("%s is on a node, where Kala Sarpa turns" % n)
    out.update(strong)
    return out
