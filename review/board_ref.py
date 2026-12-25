#!/usr/bin/env python3
"""seidan review/board_ref.py: an independent reference for the technique board (board.js), from the Swiss Ephemeris.

    pip install pyswisseph          (no data files needed: the built-in Moshier ephemeris is used)
    python3 review/board_ref.py > fixtures-board-swiss.json

Nothing here is taken from seidan: positions, angles, the Lahiri ayanamsa, eclipses and every search are
pyswisseph's or written out below. tests-board.js compares the board with the file this prints. The two
charts are the repo's standing fixture and a made-up one. Never edit the JSON by hand: run this again.
"""
import json, sys
import swisseph as swe

FLG = swe.FLG_MOSEPH | swe.FLG_SPEED
YEAR = 365.2422
SPAN = (2027, 2036)
CHARTS = {
    "fixture": dict(args="1988-08-18 20:44 +10 +9 37.5665 126.978 female", y=1988, m=8, d=18, hh=20, mi=44, off=10, lat=37.5665, lon=126.978),
    "madeup":  dict(args="2000-01-01 12:00 +0 +0 51.5 0 female", y=2000, m=1, d=1, hh=12, mi=0, off=0, lat=51.5, lon=0.0),
}
BODY = {"Sun": swe.SUN, "Moon": swe.MOON, "Mercury": swe.MERCURY, "Venus": swe.VENUS, "Mars": swe.MARS, "Jupiter": swe.JUPITER,
        "Saturn": swe.SATURN, "Uranus": swe.URANUS, "Neptune": swe.NEPTUNE, "Pluto": swe.PLUTO}
ASPECT = {0: "conjunct", 60: "sextile", 90: "square", 120: "trine", 180: "opposite"}

def lon(body, jd): return swe.calc_ut(jd, BODY[body], FLG)[0][0]
def speed(body, jd): return swe.calc_ut(jd, BODY[body], FLG)[0][3]
def signed(a, b): return ((a - b + 540.0) % 360.0) - 180.0
def iso(jd):
    y, m, d, h = swe.revjul(jd)
    s = int(round(h * 3600))
    if s >= 86400: return iso(jd + 0.5 / 86400)
    return "%04d-%02d-%02dT%02d:%02d:%02dZ" % (y, m, d, s // 3600, s % 3600 // 60, s % 60)
def bisect(f, a, b):
    fa = f(a)
    for _ in range(60):
        mid = (a + b) / 2
        if (f(mid) < 0) == (fa < 0): a = mid
        else: b = mid
    return (a + b) / 2
def crossings(f, a, b, step):
    """instants in [a, b) where f passes through zero (f is a signed angle, so jumps at +-180 are skipped)"""
    out, t, f0 = [], a, f(a)
    while t < b:
        t1 = t + step; f1 = f(t1)
        if abs(f0) < 20 and abs(f1) < 20 and (f0 < 0) != (f1 < 0): out.append(bisect(f, t, t1))
        t, f0 = t1, f1
    return [x for x in out if a <= x < b]

def one(c):
    jd0 = swe.julday(c["y"], c["m"], c["d"], c["hh"] + c["mi"] / 60.0 - c["off"])
    a0, a1 = swe.julday(SPAN[0], 1, 1, 0.0), swe.julday(SPAN[1] + 1, 1, 1, 0.0)
    natal = {b: lon(b, jd0) for b in BODY}
    cusps, ascmc = swe.houses(jd0, c["lat"], c["lon"], b"P")
    natal["Asc"], natal["MC"] = ascmc[0], ascmc[1]
    out = {"args": c["args"], "span": list(SPAN), "natal": natal}

    # outer transits: every exact conjunction, square and opposition
    tr = []
    for m in ["Jupiter", "Saturn", "Uranus", "Neptune", "Pluto"]:
        for n, L in natal.items():
            for ang in (0, 90, 180):
                for sgn in ((1, -1) if ang == 90 else (1,)):
                    pt = (L + sgn * ang) % 360
                    for x in crossings(lambda t: signed(lon(m, t), pt), a0, a1, 0.5):
                        tr.append({"t": iso(x), "mover": m, "aspect": ASPECT[ang], "natal": n, "speed": speed(m, x)})
    out["transits"] = sorted(tr, key=lambda r: r["t"])

    # Mars stations
    st = []
    for x in crossings(lambda t: speed("Mars", t) * 100, a0, a1, 1.0):
        st.append({"t": iso(x), "lon": lon("Mars", x), "retro": speed("Mars", x + 1) < 0})
    out["mars_stations"] = st

    # eclipses, all of them, with the longitude of the Sun (solar) or the Moon (lunar) at maximum
    ecl, t = [], a0 - 1
    while True:
        ret, tret = swe.sol_eclipse_when_glob(t, swe.FLG_MOSEPH, 0)
        if tret[0] >= a1: break
        kind = "hybrid" if ret & swe.ECL_ANNULAR_TOTAL else "total" if ret & swe.ECL_TOTAL else "annular" if ret & swe.ECL_ANNULAR else "partial"
        if tret[0] >= a0: ecl.append({"t": iso(tret[0]), "body": "solar", "type": kind, "lon": lon("Sun", tret[0])})
        t = tret[0] + 10
    t = a0 - 1
    while True:
        ret, tret = swe.lun_eclipse_when(t, swe.FLG_MOSEPH, 0)
        if tret[0] >= a1: break
        kind = "total" if ret & swe.ECL_TOTAL else "partial" if ret & swe.ECL_PARTIAL else "penumbral"
        if tret[0] >= a0: ecl.append({"t": iso(tret[0]), "body": "lunar", "type": kind, "lon": lon("Moon", tret[0])})
        t = tret[0] + 10
    out["eclipses"] = sorted(ecl, key=lambda r: r["t"])

    # solar returns: the Sun back on its natal longitude, and the Ascendant and MC of that moment at the birthplace
    sr = []
    for y in range(SPAN[0], SPAN[1] + 1):
        mid = swe.julday(y, c["m"], c["d"], 12.0)
        x = bisect(lambda t: signed(lon("Sun", t), natal["Sun"]), mid - 4, mid + 4)
        am = swe.houses(x, c["lat"], c["lon"], b"P")[1]
        sr.append({"year": y, "t": iso(x), "asc": am[0], "mc": am[1]})
    out["returns"] = sr

    # secondary progressions, a day for a year of 365.2422 days
    real = lambda p: jd0 + (p - jd0) * YEAR
    p0, p1 = jd0 + (a0 - jd0) / YEAR, jd0 + (a1 - jd0) / YEAR
    pr = []
    for x in crossings(lambda t: signed((lon("Moon", t) % 30) * 12, 0), p0, p1, 0.01):
        pr.append({"t": iso(real(x)), "what": "moon_sign", "sign": int(round(lon("Moon", x) / 30)) % 12})
    for ang, name in ((0, "new"), (180, "full")):
        for x in crossings(lambda t: signed(lon("Moon", t) - lon("Sun", t), ang), p0, p1, 0.05):
            pr.append({"t": iso(real(x)), "what": name + "_moon"})
    for b in ["Sun", "Mercury", "Venus", "Mars"]:
        for n, L in natal.items():
            for ang in (0, 60, 90, 120, 180):
                for sgn in ((1,) if ang in (0, 180) else (1, -1)):
                    pt = (L + sgn * ang) % 360
                    for x in crossings(lambda t: signed(lon(b, t), pt), p0, p1, 0.02):
                        pr.append({"t": iso(real(x)), "what": "aspect", "mover": b, "aspect": ASPECT[ang], "natal": n, "speed": speed(b, x)})
    for b in ["Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto"]:
        for x in crossings(lambda t: speed(b, t) * 100, p0, p1, 0.05):
            pr.append({"t": iso(real(x)), "what": "station", "mover": b, "retro": speed(b, x + 0.01) < 0})
    out["progressions"] = sorted(pr, key=lambda r: r["t"])

    # sidereal (Lahiri) sign changes of Saturn, Jupiter and the mean node
    swe.set_sid_mode(swe.SIDM_LAHIRI)
    sid = lambda body, t: swe.calc_ut(t, body, FLG | swe.FLG_SIDEREAL)[0][0]
    ing = []
    for name, body in (("Saturn", swe.SATURN), ("Jupiter", swe.JUPITER), ("Rahu", swe.MEAN_NODE)):
        for x in crossings(lambda t: signed((sid(body, t) % 30) * 12, 0), a0, a1, 0.25):
            ing.append({"t": iso(x), "body": name, "sign": int(sid(body, x + 0.01) // 30), "speed": swe.calc_ut(x, body, FLG)[0][3]})
    out["sidereal_ingresses"] = sorted(ing, key=lambda r: r["t"])
    moon_sid, asc_sid = sid(swe.MOON, jd0), (natal["Asc"] - swe.get_ayanamsa_ut(jd0)) % 360
    out["moon_sign_sidereal"], out["lagna_sign_sidereal"] = int(moon_sid // 30), int(asc_sid // 30)

    # Vimshottari: mahadashas and antardashas from the Moon's nakshatra, 365.25-day years
    lords = [("Ketu", 7), ("Venus", 20), ("Sun", 6), ("Moon", 10), ("Mars", 7), ("Rahu", 18), ("Jupiter", 16), ("Saturn", 19), ("Mercury", 17)]
    w = 360.0 / 27; i = int(moon_sid // w); frac = (moon_sid % w) / w
    t, dash = jd0 - frac * lords[i % 9][1] * 365.25, []
    for k in range(9):
        L, yrs = lords[(i + k) % 9]; u = t
        for j in range(9):
            sl, sy = lords[(i + k + j) % 9]; ln = yrs * sy / 120.0 * 365.25
            if a0 <= u < a1: dash.append({"t": iso(u), "maha": L, "antar": sl})
            u += ln
        t += yrs * 365.25
    out["vimshottari"] = dash
    return out

if __name__ == "__main__":
    json.dump({"made_by": "review/board_ref.py", "swisseph": swe.version, "ephemeris": "Moshier", "charts": {k: one(c) for k, c in CHARTS.items()}}, sys.stdout, indent=1)
    sys.stdout.write("\n")
