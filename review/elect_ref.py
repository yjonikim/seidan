#!/usr/bin/env python3
"""Independent reference for elect.js, written from the rule definitions (not from the engine's code paths
or fixtures). pyswisseph, Moshier mode. It does not solve edges: it evaluates every rule's state on a
5-minute grid straight from Swiss Ephemeris positions and speeds, then compares that with the intervals in
an `elect.js --json` file. A disagreement that lasts longer than the known ephemeris fuzz is printed.

  python3 -I review/elect_ref.py out.json [--tol-min 15] [--slow-tol-min 90] [--verbose]

The json must have been made with (all rules on):
  --pool all --set station=shade,beams=shade,encl=strike,enclBen=on,bounds=shade,star=shade,sup=mark,mDetr=shade,mVia=strike,mSlow=shade,mEcl=strike
"""
import json, sys, math, datetime as dt
import numpy as np
import swisseph as swe

FLG = swe.FLG_MOSEPH | swe.FLG_SPEED
BOD = {"Moon": swe.MOON, "Sun": swe.SUN, "Mercury": swe.MERCURY, "Venus": swe.VENUS, "Mars": swe.MARS, "Jupiter": swe.JUPITER, "Saturn": swe.SATURN}
STRIPS = list(BOD); PLANETS = STRIPS[1:]; MAL = ["Mars", "Saturn"]; BEN = ["Venus", "Jupiter"]
SIGNS = "Aries Taurus Gemini Cancer Leo Virgo Libra Scorpio Sagittarius Capricorn Aquarius Pisces".split()
DOM = ["Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Saturn", "Jupiter"]
EXALT = {"Sun": 0, "Moon": 1, "Mercury": 5, "Venus": 11, "Mars": 9, "Jupiter": 3, "Saturn": 6}
ASP = {0: "conjunction", 60: "sextile", 90: "square", 120: "trine", 180: "opposition"}
# Egyptian bounds, typed from the table in Ptolemy/Valens as usually printed
EGY = ["J6 V12 Me20 Ma25 S30", "V8 Me14 J22 S27 Ma30", "Me6 J12 V17 Ma24 S30", "Ma7 V13 Me19 J26 S30", "J6 V11 S18 Me24 Ma30", "Me7 V17 J21 Ma28 S30",
       "S6 Me14 J21 V28 Ma30", "Ma7 V11 Me19 J24 S30", "J12 V17 Me21 S26 Ma30", "Me7 J14 V22 S26 Ma30", "Me7 V13 J20 Ma25 S30", "V12 J16 Me19 Ma28 S30"]
AB = {"J": "Jupiter", "V": "Venus", "Me": "Mercury", "Ma": "Mars", "S": "Saturn"}
BOUNDS = [[(AB[x.rstrip("0123456789")], int(x[len(x.rstrip("0123456789")):])) for x in row.split()] for row in EGY]
# J2000 ICRS places and proper motions (mas/yr; RA one already times cos dec), from SIMBAD/Hipparcos as I know them
STARS = {"Algol": (3 + 8/60 + 10.13/3600, 40 + 57/60 + 20.3/3600, 2.99, -1.66), "Alcyone": (3 + 47/60 + 29.08/3600, 24 + 6/60 + 18.5/3600, 19.34, -43.67),
         "Antares": (16 + 29/60 + 24.46/3600, -(26 + 25/60 + 55.2/3600), -12.11, -23.30), "Vindemiatrix": (13 + 2/60 + 10.60/3600, 10 + 57/60 + 32.9/3600, -273.80, 19.96),
         "Scheat": (23 + 3/60 + 46.46/3600, 28 + 4/60 + 58.0/3600, 187.65, 136.93), "Unukalhai": (15 + 44/60 + 16.07/3600, 6 + 25/60 + 32.3/3600, 133.84, 44.81)}

def wrap(x): return (x + 180.0) % 360.0 - 180.0
def jd_of(ms): return 2440587.5 + ms / 86400000.0
def ms_of(iso): return int(dt.datetime.strptime(iso, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=dt.timezone.utc).timestamp() * 1000)
def iso(ms): return dt.datetime.fromtimestamp(ms / 1000, dt.timezone.utc).strftime("%Y-%m-%d %H:%M")

def star_lon(name, jd):
    """mean ecliptic longitude of date + nutation; no aberration (so within ~25 arcsec of apparent)"""
    ra, dec, pma, pmd = STARS[name]; yrs = (jd - 2451545.0) / 365.25
    dec2 = dec + pmd * yrs / 3.6e6; ra2 = ra * 15 + pma * yrs / 3.6e6 / math.cos(math.radians(dec))
    e = math.radians(23.4392911); a, d = math.radians(ra2), math.radians(dec2)
    lon = math.atan2(math.sin(a) * math.cos(e) + math.tan(d) * math.sin(e), math.cos(a)); lat = math.asin(math.sin(d) * math.cos(e) - math.cos(d) * math.sin(e) * math.sin(a))
    T = yrs / 100
    # precession in longitude from J2000 (IAU 2006 general precession), with the small ecliptic-rotation term
    p = (5028.796195 * T + 1.1054348 * T * T) / 3600
    pi_A = math.radians((46.998973 * T - 0.0334926 * T * T) / 3600); Pi_A = math.radians(174.874109 + (-867.95758 * T) / 3600)   # ecliptic tilt and its node
    lon_d = math.degrees(lon) + p + math.degrees(pi_A * math.tan(lat) * math.cos(Pi_A - lon)) * -1.0
    nut = swe.calc_ut(jd, swe.ECL_NUT)[0][2]
    return (lon_d + nut) % 360

def runs(mask):
    """[(i0, i1)) runs of True"""
    d = np.diff(np.concatenate(([0], mask.astype(np.int8), [0]))); return list(zip(np.where(d == 1)[0], np.where(d == -1)[0]))

def crossings(t, y):
    """times where y (an angle already wrapped to -180..180) passes through zero, not through the 180 seam"""
    out = []; s = np.sign(y); idx = np.where((s[:-1] * s[1:] < 0) & (np.abs(y[:-1] - y[1:]) < 90))[0]
    for i in idx: out.append(t[i] + (t[i + 1] - t[i]) * y[i] / (y[i] - y[i + 1]))
    return out

def main():
    args = sys.argv[1:]; path = args[0]
    tol = float(args[args.index("--tol-min") + 1]) if "--tol-min" in args else 15
    slow_tol = float(args[args.index("--slow-tol-min") + 1]) if "--slow-tol-min" in args else 90
    verbose = "--verbose" in args
    J = json.load(open(path)); R = J["rules"]; t_from, t_to = ms_of(J["range"]["start"]), ms_of(J["range"]["end"])
    STEP = 300000; PADN = 20 * 288
    t = np.arange(t_from - PADN * STEP, t_to + PADN * STEP + 1, STEP, dtype=np.int64); n = len(t)
    L = {b: np.empty(n) for b in STRIPS}; V = {b: np.empty(n) for b in STRIPS}
    for i, ms in enumerate(t):
        jd = jd_of(int(ms))
        for b, code in BOD.items():
            x = swe.calc_ut(jd, code, FLG)[0]; L[b][i] = x[0]; V[b][i] = x[3]
    sign = {b: np.floor(L[b] / 30).astype(int) % 12 for b in STRIPS}
    sep = lambda p, q: np.abs(wrap(L[p] - L[q]))
    ref = {}
    def put(strip, rule, kind, what, mask):
        if mask.any(): k = (strip, rule, kind, what); ref[k] = ref.get(k, np.zeros(n, bool)) | mask

    # stations
    stations = []
    for p in PLANETS[1:]:
        put(p, "retro", R["retro"], "retrograde", V[p] < 0)
        for i in np.where(np.sign(V[p][:-1]) * np.sign(V[p][1:]) < 0)[0]:
            ts = t[i] + STEP * V[p][i] / (V[p][i] - V[p][i + 1]); kind = "direct" if V[p][i] < 0 else "retrograde"; stations.append((ts, p, kind))
            d = R["stationDays"]; put(p, "station", R["station"], f"within {d:g} day{'' if d == 1 else 's'} of turning {kind}", np.abs(t - ts) < d * 864e5)
    # sun's light
    caz = R["cazMin"] / 60 if R["cazimi"] else 0
    for p in PLANETS[1:]:
        e = sep(p, "Sun")
        put(p, "cazimi", "good", "cazimi", e < caz); put(p, "combust", R["combust"], "combust", (e >= caz) & (e < R["combDeg"]))
        put(p, "beams", R["beams"], "under the beams", (e >= R["combDeg"]) & (e < R["beamsDeg"]))
    # aspects with separate applying / separating orbs. A growing orb that began on the side it is on now never was exact: the two turned back short of it
    def aspects(p, q, angles):
        d = wrap(L[p] - L[q]); s = np.abs(d); A = np.array(angles); a = A[np.argmin(np.abs(s[:, None] - A[None, :]), axis=1)]; orb = np.abs(s - a)
        side = np.sign(d) * np.sign(s - a); closing = side * (V[p] - V[q]) < 0; short = np.zeros(n, bool)
        for i0, i1 in runs(~closing):
            if i0 > 0: short[i0:i1] = side[i0 - 1] == side[i0]
            elif orb[0] < 16:                                                            # under way when the grid starts: walk back a day at a time
                k, was = 1, orb[0]
                while True:
                    jd = jd_of(int(t[0])) - k; x = wrap(swe.calc_ut(jd, BOD[p], FLG)[0][0] - swe.calc_ut(jd, BOD[q], FLG)[0][0]); o = (abs(x) - a[0]) * np.sign(x)
                    if np.sign(o) != side[0]: break
                    if abs(o) > was: short[i0:i1] = True; break
                    was, k = abs(o), k + 1
        return a, orb, closing, short
    PHASES = (("applying to", "", lambda c, h: c), ("separating from", "", lambda c, h: ~c & ~h), ("moving away from", " without reaching it", lambda c, h: ~c & h))
    for p in PLANETS:
        for m in MAL:
            if m == p: continue
            a, orb, closing, short = aspects(p, m, [0, 90, 180])
            for ang in (0, 90, 180):
                for word, tail, phase in PHASES:
                    sel = (a == ang) & phase(closing, short); lim = R["orbIn"] if word == "applying to" else R["orbOut"]; what = f"{word} {ASP[ang]} with {m}{tail}"
                    put(p, "mal", R["mal"], what, sel & (orb < lim))
                    if R["wide"]: put(p, "mal", "shade", what + ", wider zone", sel & (orb >= lim) & (orb < R["wideDeg"]))
    # debility with reception
    def weak(p, s): return np.where(np.array(DOM)[(s + 6) % 12] == p, 1, np.where((s + 6) % 12 == EXALT[p], 2, 0))
    def strong(b): return np.ones(n, bool) if b in ("Sun", "Moon") else (V[b] >= 0) & (sep(b, "Sun") >= R["combDeg"])
    SEES = [0, 2, 3, 4, 6, 8, 9, 10]
    for p in PLANETS:
        w = weak(p, sign[p])
        for s in range(12):
            here = (sign[p] == s) & (w > 0)
            if not here.any(): continue
            name = f"in {'detriment' if DOM[(s + 6) % 12] == p else 'fall'} ({SIGNS[s]})"; ruler = DOM[s]
            rec = strong(ruler) & (weak(ruler, sign[ruler]) == 0) & np.isin((sign[ruler] - s) % 12, SEES)
            if not R["recep"] or (not R["recepMal"] and ruler in MAL): rec = np.zeros(n, bool)
            put(p, "debil", "note", f"{name}, received by {ruler}", here & rec); put(p, "debil", R["debil"], name, here & ~rec)
    # enclosure by body
    def enclosed(p, pair):
        others = [q for q in STRIPS if q != p]; fwd = np.array([(L[q] - L[p]) % 360 for q in others]); ia = np.argmin(fwd, axis=0); ib = np.argmax(fwd, axis=0)
        names = np.array(others); a, b = names[ia], names[ib]; da = fwd[ia, np.arange(n)]; db = 360 - fwd[ib, np.arange(n)]
        return (a != b) & np.isin(a, pair) & np.isin(b, pair) & (da <= R["enclDeg"]) & (db <= R["enclDeg"])
    for p in PLANETS:
        if p not in MAL: put(p, "encl", R["encl"], "enclosed by Mars and Saturn", enclosed(p, MAL))
        if p not in BEN:
            if R["enclBen"]: put(p, "encl", "note", "enclosed by Venus and Jupiter", enclosed(p, BEN))
            if R["supEncl"]: put(p, "sup", "good", "supported: enclosed by Venus and Jupiter", enclosed(p, BEN))
    # bounds (malefic bounds)
    for p in PLANETS:
        deg = L[p] % 30; lord = np.empty(n, dtype=object)
        for s in range(12):
            lo = 0
            for who, hi in BOUNDS[s]: lord[(sign[p] == s) & (deg >= lo) & (deg < hi)] = who; lo = hi
        for m in MAL:
            if m != p: put(p, "bounds", R["bounds"], f"in the bounds of {m}", lord == m)
    # fixed stars
    star_at = {nm: np.array([star_lon(nm, jd_of(int(ms))) for ms in t[::288]]) for nm in STARS}
    for nm in STARS:
        sl = np.interp(np.arange(n), np.arange(0, n, 288), np.unwrap(star_at[nm], period=360))
        for p in PLANETS: put(p, "star", R["star"], f"conjunct {nm}", np.abs(wrap(L[p] - sl)) <= R["starOrb"])
    # supported
    for p in PLANETS:
        for b in BEN:
            if b == p: continue
            a, orb, closing, short = aspects(p, b, [0, 60, 120]); ok = strong(b) if R["supStrong"] else np.ones(n, bool)
            for ang in (0, 60, 120):
                for word, tail, phase in PHASES:
                    put(p, "sup", "good", f"supported: {word} {ASP[ang]} with {b}{tail}", ok & (a == ang) & phase(closing, short) & (orb < (R["supIn"] if word == "applying to" else R["supOut"])))
    # the Moon
    M = L["Moon"]; ms_ = sign["Moon"]
    ing = np.where(ms_[:-1] != ms_[1:])[0]
    ing_t = [t[i] + STEP * ((30 - M[i] % 30) / (((M[i + 1] - M[i]) % 360))) for i in ing]
    hits = []
    for q in PLANETS:
        g = (M - L[q]) % 360
        for a in (0, 60, 90, 120, 180, 240, 270, 300):
            for x in crossings(t.astype(float), wrap(g - a)): hits.append((x, q, a if a <= 180 else 360 - a))
    hits.sort(); ht = np.array([h[0] for h in hits]); it = np.array(ing_t)
    tf = t.astype(float); nh = np.searchsorted(ht, tf, side="right"); ni = np.searchsorted(it, tf, side="right")
    nh_ok = nh < len(ht); ni_ok = ni < len(it)
    next_hit_t = np.where(nh_ok, ht[np.minimum(nh, len(ht) - 1)], np.inf); next_ing_t = np.where(ni_ok, it[np.minimum(ni, len(it) - 1)], np.inf)
    void = next_hit_t > next_ing_t
    put("Moon", "mVoid", R["mVoid"], "void of course", void)
    for q in MAL:
        for a in (0, 90, 180):
            is_ = np.array([(h[1] == q and h[2] == a) for h in hits] + [False])
            put("Moon", "mHard", R["mHard"], f"next aspect is the {ASP[a]} with {q}", ~void & is_[np.minimum(nh, len(ht))])
    put("Moon", "mBeams", R["mBeams"], "under the Sun's beams", sep("Moon", "Sun") < R["mBeamsDeg"])
    put("Moon", "mFall", R["mFall"], "in Scorpio (fall)", ms_ == 7); put("Moon", "mDetr", R["mDetr"], "in Capricorn (detriment)", ms_ == 9)
    put("Moon", "mVia", R["mVia"], "in the via combusta", (M >= 180 + R["viaFrom"]) & (M < 210 + R["viaTo"]))
    put("Moon", "mSlow", R["mSlow"], f"slower than {R['mSlowSpeed']:g}° a day", V["Moon"] < R["mSlowSpeed"])
    # eclipses, compared apart
    ecl = []; jd = jd_of(int(t[0]))
    while True:
        r, tr = swe.sol_eclipse_when_glob(jd, swe.FLG_MOSEPH);
        if (tr[0] - 2440587.5) * 864e5 > t[-1]: break
        ecl.append(((tr[0] - 2440587.5) * 864e5, "Sun", "total" if r & swe.ECL_TOTAL else "annular" if r & swe.ECL_ANNULAR else "hybrid" if r & swe.ECL_ANNULAR_TOTAL else "partial")); jd = tr[0] + 10
    jd = jd_of(int(t[0]))
    while True:
        r, tr = swe.lun_eclipse_when(jd, swe.FLG_MOSEPH)
        if (tr[0] - 2440587.5) * 864e5 > t[-1]: break
        ecl.append(((tr[0] - 2440587.5) * 864e5, "Moon", "total" if r & swe.ECL_TOTAL else "partial" if r & swe.ECL_PARTIAL else "penumbral")); jd = tr[0] + 10
    for te, body, typ in ecl:
        if typ == "penumbral" and not R["eclPen"]: continue
        for s in ("Moon", "Sun"): put(s, "mEcl", R["mEcl"], "eclipse", np.abs(t - te) < R["eclDays"] * 864e5)

    # the engine's side, on the same grid
    eng = {}
    for strip, items in J["strips"].items():
        if strip == "Natal": continue
        for x in items:
            what = "eclipse" if x["rule"] == "mEcl" else x["what"]; k = (strip, x["rule"], x["kind"], what)
            m = eng.setdefault(k, np.zeros(n, bool)); a, b = ms_of(x["start"]), ms_of(x["end"]); m[(t >= a) & (t < b)] = True
    inr = (t >= t_from) & (t < t_to); bad = 0; worst = {}
    for k in sorted(set(ref) | set(eng)):
        if k[2] == "off": continue
        a = ref.get(k, np.zeros(n, bool)) & inr; b = eng.get(k, np.zeros(n, bool)) & inr
        slow = k[0] in ("Saturn", "Jupiter") or "Saturn" in k[3] or "Jupiter" in k[3] or k[1] in ("station",) or (k[1] == "star") or (k[0] == "Mars" and k[1] in ("bounds", "debil"))
        lim = slow_tol if slow else tol
        for i0, i1 in runs(a ^ b):
            mins = (i1 - i0) * 5; worst[k[1]] = max(worst.get(k[1], 0), mins)
            if mins > lim:
                bad += 1; print(f"DIFF {mins:6d} min  {iso(t[i0])} .. {iso(t[i1 - 1])} UTC  {k[0]:8s} {k[1]:8s} {k[2]:6s} {k[3]}   ref={'yes' if a[i0] else 'no'} engine={'yes' if b[i0] else 'no'}")
    # eclipses
    got = [(ms_of(e["t"]), e["body"], e["type"]) for e in J["events"]["eclipses"]]; want = [e for e in ecl if t_from <= e[0] < t_to]
    if len(got) != len(want): bad += 1; print("DIFF eclipses: engine", [(iso(g[0]), g[1], g[2]) for g in got], "ref", [(iso(w[0]), w[1], w[2]) for w in want])
    else:
        for g, w in zip(sorted(got), sorted(want)):
            if abs(g[0] - w[0]) > 120000 or g[1] != w[1] or (g[2] != w[2] and w[2] != "hybrid"): bad += 1; print("DIFF eclipse", iso(g[0]), g[1], g[2], "ref", iso(w[0]), w[1], w[2])
    # stations
    gs = [(ms_of(e["t"]), e["body"], e["turns"]) for e in J["events"]["stations"]]; ws = sorted(s for s in stations if t_from <= s[0] < t_to)
    if len(gs) != len(ws): bad += 1; print("DIFF stations count", len(gs), len(ws))
    else:
        for g, w in zip(sorted(gs), ws):
            if g[1:] != w[1:] or abs(g[0] - w[0]) > 40 * 60000: bad += 1; print("DIFF station", iso(g[0]), g[1:], iso(w[0]), w[1:])
    print(f"{path}: {J['range']['from']}..{J['range']['to']}  labels ref {len(ref)} engine {len(eng)}  eclipses {len(want)} stations {len(ws)}  differences beyond tolerance: {bad}")
    if verbose: print("  worst disagreement by rule (minutes, 5-minute grid):", dict(sorted(worst.items())))
    sys.exit(1 if bad else 0)

main()
