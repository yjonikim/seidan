"""golden/tools/ref_west.py: the Western half of the answer key. Positions, angles, cusps, sunrise, fixed stars and
crossings come from the Swiss Ephemeris; rulers, exaltations, triplicities, Egyptian bounds and faces from flatlib's
tables; the rest is plain arithmetic on those, written from the conventions seidan documents in its file headers.

Needs:  pip install pyswisseph        pip install --no-deps flatlib"""
import swisseph as swe
from flatlib.dignities import tables as FT

import ref_astro as RA
from ref_astro import BODIES, cal, crossing, hours, iso, lon, n360, sdiff, ymd

NAMES = [n for n, _ in BODIES]
SEVEN = NAMES[:7]
SIGNS = FT.SIGN_LIST
CHALDEAN = ["Saturn", "Jupiter", "Mars", "Sun", "Venus", "Mercury", "Moon"]
WEEKDAY = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn"]
ORB = dict(Sun=15, Moon=12, Mercury=7, Venus=7, Mars=8, Jupiter=9, Saturn=9, Uranus=5, Neptune=5, Pluto=5)
ASPECT = [(0, "conjunct"), (60, "sextile"), (90, "square"), (120, "trine"), (180, "opposite")]
STARS = [("Algol", "Algol"), ("Alcyone (Pleiades)", "Alcyone"), ("Aldebaran", "Aldebaran"), ("Capella", "Capella"), ("Sirius", "Sirius"),
         ("Procyon", "Procyon"), ("Regulus", "Regulus"), ("Alkaid", "Alkaid"), ("Algorab", "Algorab"), ("Spica", "Spica"), ("Arcturus", "Arcturus"),
         ("Alphecca", "Alphecca"), ("Antares", "Antares"), ("Vega", "Vega"), ("Deneb Algedi", "Deneb Algedi")]
YEAR = 365.2422
HEAD = {
    "tool2": "flatlib 0.2.3 (dignity tables, star catalogue)",
    "sources": {
        "lon": "Swiss Ephemeris", "rx": "Swiss Ephemeris, motion over the hour around the birth", "eps": "Swiss Ephemeris", "armc": "Swiss Ephemeris",
        "asc": "Swiss Ephemeris", "mc": "Swiss Ephemeris", "system": "Swiss Ephemeris (it refuses Placidus where that is undefined)",
        "cusps": "Swiss Ephemeris", "whole": "counted from Swiss Ephemeris positions", "quadrant": "Swiss Ephemeris positions between Swiss Ephemeris cusps",
        "day": "Swiss Ephemeris, true altitude of the Sun", "lots": "Swiss Ephemeris positions, lots as in Paulus",
        "dignity": "Swiss Ephemeris positions, flatlib dignity tables", "phase": "Swiss Ephemeris positions, seidan's stated limits (17', 8d30', 15d)",
        "aspects": "Swiss Ephemeris positions, seidan's stated orbs",
        "wheel": "Swiss Ephemeris positions, seidan's stated drawing orbs", "hour": "Swiss Ephemeris sunrise and sunset, Chaldean order",
        "syzygy": "Swiss Ephemeris", "mansion": "Swiss Ephemeris Moon, 28 equal parts", "stars": "Swiss Ephemeris fixed stars (sefstars.txt)",
        "starHits": "Swiss Ephemeris positions, 1 degree",
        "transits": "Swiss Ephemeris", "transitHits": "Swiss Ephemeris positions, 3 degrees", "age": "arithmetic, 365.2422 days",
        "arc": "Swiss Ephemeris", "progressed": "Swiss Ephemeris", "progressedAngles": "Swiss Ephemeris houses from the progressed sidereal time",
        "progressedHits": "Swiss Ephemeris positions, 1 degree", "arcHits": "Swiss Ephemeris positions, 1 degree",
        "firdaria": "the written rule (day from the Sun, night from the Moon, 75 years)", "profection": "the written rule", "profections": "the written rule",
        "releasing": "Swiss Ephemeris lots, Valens' years of the signs", "return": "Swiss Ephemeris"},
}
R = lambda x, k=6: round(x, k)
gap = lambda a, b: abs(sdiff(a, b))
sign = lambda x: int(n360(x) // 30)


def ruler(s):
    return FT.ESSENTIAL_DIGNITIES[SIGNS[s]]["ruler"]


def house_of(cusps, x):
    for h in range(12):
        if n360(x - cusps[h]) < n360(cusps[(h + 1) % 12] - cusps[h]):
            return h + 1


def stretch(armc, lat, eps, system):
    """degrees the Ascendant and the most mobile cusp move per degree of sidereal time: near the polar circles a tiny
    clock difference swings them, so the allowed difference has to be scaled by this"""
    code = b"P" if system == "Placidus" else b"O"
    (c0, a0), (c1, a1) = swe.houses_armc(armc, lat, eps, code), swe.houses_armc(n360(armc + 0.001), lat, eps, code)
    return [R(max(1.0, gap(a1[0], a0[0]) * 1000), 2), R(max([1.0] + [gap(x, y) * 1000 for x, y in zip(c0[:12], c1[:12])]), 2)]


def dignity(name, x, day):
    t, s, deg = FT.ESSENTIAL_DIGNITIES[SIGNS[sign(x)]], SIGNS[sign(x)], n360(x) % 30
    tags = [tag for tag, who in (("domicile", t["ruler"]), ("exaltation", t["exalt"][0]), ("detriment", t["exile"]), ("fall", t["fall"][0])) if who == name]
    lord = t["trip"][0 if day else 1]
    if lord == name:
        tags.append("triplicity")
    elif t["trip"][2] == name:
        tags.append("triplicity(part)")
    bound = next(p for p, a, b in FT.EGYPTIAN_TERMS[s] if a <= deg < b)
    face = FT.CHALDEAN_FACES[s][int(deg // 10)]
    if bound == name:
        tags.append("own bound")
    if face == name:
        tags.append("own face")
    sect = "" if name == "Mercury" else "of sect" if (name in ("Sun", "Jupiter", "Saturn")) == day else "out of sect"
    return [", ".join(tags), bound, face, sect]


def aspects(now, later, asc, mc, notes):
    """natal aspects by planet orbs: within the mean of the two orbs, angles half the planet's orb"""
    pts = [(n, now[n], later[n]) for n in NAMES] + [("Asc", asc, None), ("MC", mc, None)]
    out, unsure, outer = [], [], NAMES[7:]
    for i in range(12):
        for k in range(i + 1, 12):
            (a, la, la2), (b, lb, lb2) = pts[i], pts[k]
            if (a in outer and b in outer) or a == "Asc":
                continue
            allow = ORB[a] / 2 if b in ("Asc", "MC") else (ORB[a] + ORB[b]) / 2
            sep = gap(la, lb)
            for ang, name in ASPECT:
                orb = abs(sep - ang)
                if abs(orb - allow) < 0.012:
                    unsure.append("%s %s %s" % (a, name, b))
                    continue
                if orb > allow:
                    continue
                motion = ""
                if lb2 is not None:
                    hour = 1 / 1000.0                            # direction of the gap right now, from an hour's motion
                    a1, b1 = la + sdiff(la2, la) * hour, lb + sdiff(lb2, lb) * hour
                    motion = "applying" if abs(gap(a1, b1) - ang) < orb else "separating"
                    if orb < 0.012 or abs(abs(gap(a1, b1) - ang) - orb) < 1e-7:
                        unsure.append("%s %s %s" % (a, name, b))
                steps = (sign(lb) - sign(la)) % 12
                whole = steps in (ang // 30, (12 - ang // 30) % 12)
                out.append([a, name, b, R(orb, 4), motion, "" if whole else "out of sign"])
    return sorted(out, key=lambda x: x[3]), unsure


def hits(movers, targets, limit):
    """Ptolemaic contacts within limit degrees -> (['Mars square Sun', orb] ..., those too close to the limit to call)"""
    out, unsure = [], []
    for a, la in movers:
        for b, lb in targets:
            for ang, name in ((0, "conj"), (60, "sextile"), (90, "square"), (120, "trine"), (180, "opposition")):
                orb = abs(gap(la, lb) - ang)
                label = "%s %s %s" % (a, name, b)
                if abs(orb - limit) < 0.013:
                    unsure.append(label)
                elif orb < limit:
                    out.append([label, R(orb, 4)])
    return sorted(out), sorted(unsure)


def planetary_hour(c, jd, notes):
    """-> [ruler of the day, ruler of the hour, hour 0-23 from sunrise, length in minutes], or None without sunrise and sunset"""
    if RA.grazes(jd, c["lat"], c["lon"]):
        notes.append("the Sun only grazes the horizon around the birth: sunrise and sunset cannot be called")
    rise = RA.last_sunrise(jd, c["lat"], c["lon"])
    if rise is None:
        return None
    sset = RA.rise_set(rise + 0.001, c["lat"], c["lon"], "set")
    if sset is None:
        return None
    if jd < sset:
        length = (sset - rise) / 12
        k, off = divmod(jd - rise, length)
        idx = int(k)
    else:
        nxt = RA.rise_set(sset + 0.001, c["lat"], c["lon"], "rise")
        if nxt is None or nxt <= jd:
            return None
        length = (nxt - sset) / 12
        k, off = divmod(jd - sset, length)
        idx = 12 + int(k)
    if min(off, length - off) * 1440 < 1.0:
        notes.append("birth is %.2f min from a planetary-hour edge" % (min(off, length - off) * 1440))
    day = WEEKDAY[int((RA.jdn(*cal(rise + hours(c["clock"]) / 24.0)[:3]) + 1) % 7)]
    lord = CHALDEAN[(CHALDEAN.index(day) + idx) % 7]
    return [day, lord, idx, R(length * 1440, 2)]


# ---------------------------------------------------------------- time lords
FIRD = dict(Sun=10, Venus=8, Mercury=13, Moon=9, Saturn=11, Jupiter=12, Mars=7, NNode=3, SNode=2)
FIRD_DAY = ["Sun", "Venus", "Mercury", "Moon", "Saturn", "Jupiter", "Mars"]


def firdaria(age, day, subs, nodes):
    """75-year round. Day births start from the Sun, night births from the Moon.
    -> [major, sub, age the major starts, age it ends, the same for the sub]; the Nodes have no subs"""
    if day:
        order = FIRD_DAY + ["NNode", "SNode"]
    else:
        seven = FIRD_DAY[3:] + FIRD_DAY[:3]                      # Moon Saturn Jupiter Mars Sun Venus Mercury
        order = seven[:4] + ["NNode", "SNode"] + seven[4:] if nodes == "middle" else seven + ["NNode", "SNode"]
    start = age // 75 * 75
    for lord in order:
        if age < start + FIRD[lord]:
            break
        start += FIRD[lord]
    span = [int(start), int(start) + FIRD[lord]]
    if lord.endswith("Node"):
        return [lord, None] + span
    i = FIRD_DAY.index(lord)
    for k in range(7):
        sub = FIRD_DAY[(i + k) % 7]
        length = FIRD[lord] / 7 if subs == "equal" else FIRD[lord] * FIRD[sub] / 70
        if age < start + length or k == 6:
            return [lord, sub] + span + [R(start, 3), R(start + length, 3)]
        start += length


VALENS = [15, 8, 20, 25, 19, 20, 8, 15, 12, 27, 30, 12]           # years of the signs, Aries to Pisces


def releasing(lot, jd, asof, fortune, notes):
    """zodiacal releasing from a lot: Level 1 periods to the one in force (360-day years) and that one's Level 2 (30-day
    months), which after twelve signs jumps to the sign opposite where it began: the loosing of the bond. "now": the Level 2 in
    force and the four after it, each with its place from Fortune where that is the 1st, 4th, 7th or 10th, else 0"""
    s, t, l1 = sign(lot), jd, []
    while True:
        end = t + VALENS[s] * 360
        l1.append([s, ymd(t)])
        if end > asof:
            break
        s, t = (s + 1) % 12, end
    first, u, l2, k, begins = s, t, [], 0, []
    while u < end - 1e-6:
        if k == 12:
            s = (first + 6) % 12
        l2.append([s, ymd(u)] + (["LB"] if k == 12 else []))
        begins.append(u)
        u += VALENS[s] * 30
        s, k = (s + 1) % 12, k + 1
    if min(abs(asof - u) for u in begins + [end]) < 0.01:
        notes.append("the as-of moment is a few minutes from a change in zodiacal releasing")
    i = max(k for k, u in enumerate(begins) if u <= asof)
    place = lambda s: (s - sign(fortune)) % 12 + 1
    return {"L1": l1, "L2": l2, "now": [x[:2] + [place(x[0]) if place(x[0]) in (1, 4, 7, 10) else 0] for x in l2[i:i + 5]]}


def solar_return(c, jd, natal_sun, natal_asc, year):
    """-> ([instant, Ascendant, MC], how fast that Ascendant moves, {planet: [longitude, house of the return, natal house]},
    planets whose house cannot be called: the two programs may put the instant this many minutes apart)"""
    from edges import room
    late = 2.5 if c["date"] < "1700" else 1.5
    by, bm, bd = map(int, c["date"].split("-"))
    t = RA.sun_at(natal_sun, swe.julday(year, bm, min(bd, 28), 12.0))
    system, _, asc, mc, armc = RA.houses(t, c["lat"], c["lon"])
    fast, chart, unsure = stretch(armc, c["lat"], RA.obliquity(t), system)[0], {}, []
    edge = lambda x: min(x % 30, 30 - x % 30)
    for n in SEVEN:
        x = lon(t, n)
        chart[n] = [R(x, 4), (sign(x) - sign(asc)) % 12 + 1, (sign(x) - sign(natal_asc)) % 12 + 1]
        if edge(x) < abs(sdiff(lon(t + 0.01, n), x)) / 14.4 * late + room(t, n) / 3600 or edge(asc) < late * 0.28 * max(1, fast):
            unsure.append(n)
    return [iso(t), R(asc, 4), R(mc, 4)], fast, chart, unsure


# ---------------------------------------------------------------- one chart
def west(c, jd, notes):
    from edges import room
    lat, lng = c["lat"], c["lon"]
    now, later = {n: lon(jd, n) for n in NAMES}, {n: lon(jd + 1 / 24.0, n) for n in NAMES}
    motion = {n: sdiff(lon(jd + 1 / 48.0, n), lon(jd - 1 / 48.0, n)) for n in NAMES}
    rx = [n for n in NAMES[2:] if motion[n] < 0]
    for n in NAMES[2:]:
        if abs(motion[n]) * 3600 < 0.02:
            notes.append("%s is stationary to within 0.02 arcsec an hour" % n)
    system, cusps, asc, mc, armc = RA.houses(jd, lat, lng)
    eps = RA.obliquity(jd)
    alt = RA.altitude(jd, lat, lng, now["Sun"])
    day = alt > 0
    if abs(alt) < 0.02:
        notes.append("Sun %.3f deg from the horizon" % alt)
    fwd = 1 if day else -1
    fortune, spirit = n360(asc + fwd * (now["Moon"] - now["Sun"])), n360(asc - fwd * (now["Moon"] - now["Sun"]))
    lot = lambda a, b: R(n360(asc + fwd * (a - b)))               # from b to a, cast from the Ascendant, reversed by night
    lots = {"Fortune": R(fortune), "Spirit": R(spirit), "Eros": lot(now["Venus"], spirit), "Necessity": lot(fortune, now["Mercury"]),
            "Courage": lot(fortune, now["Mars"]), "Victory": lot(now["Jupiter"], spirit), "Nemesis": lot(fortune, now["Saturn"])}
    phase = {}
    for n in NAMES[1:7]:
        e = gap(now[n], now["Sun"])
        tag = "cazimi" if e <= 17 / 60 else "combust" if e <= 8.5 else "under the beams" if e <= 15 else "free of the beams"
        behind = n360(now["Sun"] - now[n]) < 180                  # behind the Sun in the zodiac = rises before it
        phase[n] = [tag, ("waning" if behind else "waxing") if n == "Moon" else ("oriental" if behind else "occidental"), R(e, 4)]
        if min(abs(e - k) for k in (17 / 60, 8.5, 15)) < 0.006 or min(e, 180 - e) < 0.006:
            notes.append("%s is on the edge of a solar phase" % n)
    asp, asp_unsure = aspects(now, later, asc, mc, notes)
    wheel, wheel_unsure = [], []                                 # the lines drawn across the site's wheel
    for i, a in enumerate(NAMES):
        for b in NAMES[i + 1:]:
            for angle, orb in ((60, 4), (90, 7), (120, 7), (180, 7)):
                off = abs(gap(now[a], now[b]) - angle)
                if abs(off - orb) * 3600 < room(jd, a) + room(jd, b):
                    wheel_unsure.append("%s %d %s" % (a, angle, b))
                if off <= orb:
                    wheel.append("%s %d %s" % (a, angle, b))
    new, syz = RA.last_syzygy(jd)

    # the as-of layers
    ay, am, ad = map(int, c["asof"].split("-"))
    noon = swe.julday(ay, am, ad, 12.0)
    age = (noon - jd) / YEAR
    tr = {n: lon(noon, n) for n in NAMES}
    natal = [(n, now[n]) for n in NAMES]
    tr_hits, tr_unsure = hits(list(tr.items()), natal, 3.0)
    pj = jd + age                                                # secondary progression: a day for a year
    prog = {n: lon(pj, n) for n in SEVEN}
    arc = n360(prog["Sun"] - now["Sun"])
    pmc = n360(mc + arc)
    ra_mc = n360(swe.cotrans((pmc, 0.0, 1.0), -eps)[0])          # right ascension of the progressed MC
    nb = n360(armc + (59 + 8.33 / 60) / 60 * age)                # Naibod key in right ascension
    angles = [pmc, RA.angles_from_armc(ra_mc, lat, eps)[0], RA.angles_from_armc(nb, lat, eps)[1], RA.angles_from_armc(nb, lat, eps)[0]]
    targets = natal + [("Asc", asc), ("MC", mc)]
    directed = [(n, n360(x + arc)) for n, x in targets]
    p_hits, p_unsure = hits(list(prog.items()), targets, 1.0)
    s_hits, s_unsure = hits(directed, targets, 1.0)
    by, bm, bd = map(int, c["date"].split("-"))
    years = ay - by - ((am, ad) < (bm, bd))
    ps = (sign(asc) + years) % 12
    turns = lambda y: ymd(swe.julday(y, bm, bd, 0.0))            # the day the age changes; 29 February gives 1 March in a common year
    rd = c["asof"] >= c["date"]
    assert rd and age > 0, "as-of date before the birth"
    ret, ret_stretch, ret_chart, ret_unsure = solar_return(c, jd, now["Sun"], asc, ay)
    rel = {}
    for name, x in (("Spirit", spirit), ("Fortune", fortune)):
        rel[name] = releasing(x, jd, noon, fortune, notes)
        if min(x % 30, 30 - x % 30) < 0.03:
            notes.append("the lot of %s is on a sign edge" % name)

    # whatever stands too close to a sign or cusp for the engine's documented error
    for n in NAMES:
        if min(now[n] % 30, 30 - now[n] % 30) * 3600 < room(jd, n):
            notes.append("%s is %.0f arcsec from a sign edge" % (n, min(now[n] % 30, 30 - now[n] % 30) * 3600))
        q = min(gap(now[n], k) for k in cusps) * 3600
        if q < room(jd, n) + 5:
            notes.append("%s is %.0f arcsec from a house cusp" % (n, q))
    for n, x in (("Asc", asc), ("MC", mc)):
        if min(x % 30, 30 - x % 30) * 3600 < 6:
            notes.append(n + " is on a sign edge")
    if min(now["Moon"] % (360 / 28), 360 / 28 - now["Moon"] % (360 / 28)) * 3600 < room(jd, "Moon"):
        notes.append("the Moon is on the edge of an Arabic mansion")
    for n in SEVEN:
        deg = now[n] % 30
        cuts = [b for _, _, b in FT.EGYPTIAN_TERMS[SIGNS[sign(now[n])]]] + [10, 20]
        if min(abs(deg - k) for k in cuts) * 3600 < room(jd, n):
            notes.append("%s is on the edge of a bound or face" % n)
    stars = {}
    for label, swiss in STARS:
        stars[label] = R(swe.fixstar2_ut(swiss, jd, RA.EPH)[0][0], 5)
    moves, star_hits, star_unsure = stretch(armc, lat, eps, system), [], []
    for label, x in stars.items():                               # planets and angles within one degree of a star
        for n, p in list(now.items()) + [("Asc", asc), ("MC", mc)]:
            slack = room(jd, n) if n in now else room(jd, "angle") * (moves[0] if n == "Asc" else 1.1)
            if gap(x, p) <= 1:
                star_hits.append("%s with %s" % (n, label))
            if abs(gap(x, p) - 1) * 3600 < slack + 2:
                star_unsure.append("%s with %s" % (n, label))
    return {
        "lon": [R(now[n]) for n in NAMES], "rx": rx, "eps": R(eps), "armc": R(armc), "asc": R(asc), "mc": R(mc),
        "system": system, "cusps": [R(x) for x in cusps], "stretch": moves, "whole": [(sign(now[n]) - sign(asc)) % 12 + 1 for n in NAMES],
        "quadrant": [house_of(cusps, now[n]) for n in NAMES], "day": day, "sunAltitude": R(alt, 3), "lots": lots,
        "dignity": {n: dignity(n, now[n], day) for n in SEVEN}, "phase": phase, "aspects": asp, "aspectsUnsure": asp_unsure,
        "wheel": wheel, "wheelUnsure": wheel_unsure,
        "hour": planetary_hour(c, jd, notes), "syzygy": ["new" if new else "full", R(lon(syz, "Moon"), 5), R(jd - syz, 4)],
        "mansion": int(now["Moon"] // (360 / 28)) + 1, "stars": stars, "starHits": star_hits, "starUnsure": star_unsure,
        "transits": [R(tr[n], 5) for n in NAMES], "transitHits": tr_hits, "transitUnsure": tr_unsure,
        "age": R(age, 5), "arc": R(arc, 5), "progressed": [R(prog[n], 5) for n in SEVEN], "progressedAngles": [R(x, 5) for x in angles],
        "progressedStretch": [stretch(ra_mc, lat, eps, "Porphyry")[0], stretch(nb, lat, eps, "Porphyry")[0]],
        "progressedHits": p_hits, "progressedUnsure": p_unsure, "arcHits": s_hits, "arcUnsure": s_unsure,
        "firdaria": {"proportional": firdaria(age, day, "proportional", "middle"), "equal": firdaria(age, day, "equal", "middle"),
                     "nodes at the end": firdaria(age, day, "proportional", "end")},
        "profection": [years, ps, ruler(ps)], "releasing": rel,
        "profections": [[years + k, turns(by + years + k), (years + k) % 12 + 1, (ps + k) % 12, ruler((ps + k) % 12)] for k in range(6)],
        "return": ret, "returnStretch": ret_stretch, "returnChart": ret_chart, "returnUnsure": ret_unsure,
    }
