"""swiss_reference.py - the election strike calendar's rules, worked out from Swiss Ephemeris positions alone.

Used by make_fixture.py. It shares no code with the engine: the rules were written from the DEFINITIONS in the
header of core-elect.js, before the code below that header was read. Where the header is silent, or can be read two
ways, the choice made here is a named switch in READINGS, never a silent one.

METHOD  1  Longitude and speed of the seven bodies every hour (apparent, geocentric, of date).
        2  Every edge is a moment when some QUANTITY passes zero: a longitude minus a sign border, the distance of
           two bodies minus an orb, a speed. Each change of sign between two hours is halved down to a thousandth of
           a second. Each turning point between two hours is looked at too, so that a quantity which only just
           crosses zero and comes back within the hour still gives its two instants.
        3  Between two such moments nothing can change, so the rule is read once inside each piece, from its plain
           definition, on fresh positions. Neighbours that read the same are joined.
        4  Each edge gets its own TOLERANCE: how long, around that moment, the quantity that decides it stays within
           the known gap between the two ephemerides (the sum of the gaps of the bodies in it). The gap is measured
           on positions (measure_gap.py), not on edges. A fast quantity leaves the gap in seconds, one that is
           nearly standing still takes hours: that is the whole difference between a tight and a wide tolerance.
"""
import bisect
import numpy as np
import swisseph as swe

NAMES = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn"]      # also Swiss Ephemeris numbers 0 to 6
SUN, MOON, MERCURY, VENUS, MARS, JUPITER, SATURN = ALL = range(7)
SIGNS = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"]
ASPECT = {0: "conjunction", 60: "sextile", 90: "square", 120: "trine", 180: "opposition"}
HARD, SOFT = (0, 90, 180), (0, 60, 120)
STARS = ["Algol", "Alcyone", "Antares", "Vindemiatrix", "Scheat", "Unukalhai"]
YEARS = range(2026, 2032)
DAY = 86400.0
JD0 = swe.julday(2026, 1, 1, 0.0)             # every time below is in seconds from 2026-01-01T00:00:00Z
END = (swe.julday(2032, 1, 1, 0.0) - JD0) * DAY
SPARE = 40 * DAY                              # worked out beyond the range, at both ends
T0, T1 = -SPARE, END + SPARE
GRID = np.arange(T0, T1 + 1, 3600.0)

# The points on which the header of core-elect.js is silent or can be read two ways. The values are what the engine does,
# found by trying both readings against it. `make_fixture.py DIR --readings` counts what the other reading would change.
READINGS = {
    # Cazimi is "cut out of combustion"; a sign ruler that receives, or a benefic that supports, must be "not combust".
    # False: within 8.5 degrees of the Sun it is combust, cazimi or not. True: at cazimi it is free, and can do both.
    "cazimi_frees": False,
    # The ruler must be "not combust", and "the Moon has her own limit, 12". None: the Moon as ruler is never asked.
    # A number: she is combust within that many degrees.
    "moon_ruler_limit": None,
    # Cazimi is cut out "of the beams", and the Moon's rule is called her beams. False: they run on through the new moon.
    "moon_cazimi_frees": False,
    # The beams run "from there [combustion] out to 15". True: with combustion switched off they reach in to cazimi.
    # False: they still begin at 8.5 degrees.
    "beams_reach_in": True,
    # "In malefic bounds" (help text). False: Mars in a bound of Mars, or Saturn in one of Saturn, is left out.
    "own_malefic_bound": False,
    # "Not in its own" bounds, asked of the Sun, who has none. False: he is left out.
    "sun_own_bounds": False,
    # Supported: an aspect with Venus or Jupiter "or enclosed by the two. The benefic must be direct and not combust."
    # False: that is asked of a benefic in aspect, not of the two that enclose.
    "enclosure_needs_strong": False,
    # Enclosure is "not asked of Mars, Saturn or the Moon". True: that is said of enclosure by the malefics; Mars and
    # Saturn can still be enclosed by Venus and Jupiter. (No case in 2026-2031.)
    "benefics_enclose_malefics": True,
}

RULER = [MARS, VENUS, MERCURY, MOON, SUN, MERCURY, VENUS, MARS, JUPITER, SATURN, SATURN, JUPITER]
FALL = {SUN: 6, MOON: 7, MERCURY: 11, VENUS: 5, MARS: 3, JUPITER: 9, SATURN: 0}
SEES = {0, 2, 3, 4, 6, 8, 9, 10}              # the same sign, the 3rd, 4th, 5th, 7th, 9th, 10th and 11th from it
ORB = {SUN: 15, MOON: 12, MERCURY: 7, VENUS: 7, MARS: 8, JUPITER: 9, SATURN: 9}
EGYPTIAN = [                                  # the lord of each bound and the degree where it ends, sign by sign
    [(JUPITER, 6), (VENUS, 12), (MERCURY, 20), (MARS, 25), (SATURN, 30)],
    [(VENUS, 8), (MERCURY, 14), (JUPITER, 22), (SATURN, 27), (MARS, 30)],
    [(MERCURY, 6), (JUPITER, 12), (VENUS, 17), (MARS, 24), (SATURN, 30)],
    [(MARS, 7), (VENUS, 13), (MERCURY, 19), (JUPITER, 26), (SATURN, 30)],
    [(JUPITER, 6), (VENUS, 11), (SATURN, 18), (MERCURY, 24), (MARS, 30)],
    [(MERCURY, 7), (VENUS, 17), (JUPITER, 21), (MARS, 28), (SATURN, 30)],
    [(SATURN, 6), (MERCURY, 14), (JUPITER, 21), (VENUS, 28), (MARS, 30)],
    [(MARS, 7), (VENUS, 11), (MERCURY, 19), (JUPITER, 24), (SATURN, 30)],
    [(JUPITER, 12), (VENUS, 17), (MERCURY, 21), (SATURN, 26), (MARS, 30)],
    [(MERCURY, 7), (JUPITER, 14), (VENUS, 22), (SATURN, 26), (MARS, 30)],
    [(MERCURY, 7), (VENUS, 13), (JUPITER, 20), (MARS, 25), (SATURN, 30)],
    [(VENUS, 12), (JUPITER, 16), (MERCURY, 19), (MARS, 28), (SATURN, 30)]]


def wrap(x): return (x + 180.0) % 360.0 - 180.0
def sign(lon): return int(lon % 360 // 30)
def bound_lord(lon): return next(b for b, end in EGYPTIAN[sign(lon)] if lon % 30 < end)
def weak(b, s): return "detriment" if RULER[(s + 6) % 12] == b else "fall" if FALL[b] == s else None


class Sky:
    """positions from Swiss Ephemeris, and never silently from another ephemeris than the one asked for"""
    def __init__(self, folder, moshier=False):
        self.source = swe.FLG_MOSEPH if moshier else swe.FLG_SWIEPH           # Moshier's formulas, or the JPL files in the folder
        swe.set_ephe_path(folder)
        self.lon, self.speed = np.zeros((7, len(GRID))), np.zeros((7, len(GRID)))
        for b in ALL:
            for i, t in enumerate(GRID): self.lon[b, i], self.speed[b, i] = self.at(b, t)

    def at(self, b, t):
        """longitude in degrees, speed in degrees a day"""
        x, used = swe.calc_ut(JD0 + t / DAY, b, self.source | swe.FLG_SPEED)
        if not used & self.source: raise SystemExit("Swiss Ephemeris could not read its files and fell back to another ephemeris")
        return x[0], x[3]

    def star(self, name, t): return swe.fixstar2_ut(name, JD0 + t / DAY, self.source)[0][0]


class Moment:
    """the seven longitudes and speeds at one moment"""
    def __init__(self, sky, t):
        self.t, both = t, [sky.at(b, t) for b in ALL]
        self.lon, self.speed = [x[0] for x in both], [x[1] for x in both]


class Edges:
    """When does a quantity pass zero, and how sure is that? A quantity is one of
         ("lon", a, x)       longitude of a, minus x
         ("rel", a, b, x)    longitude of a, minus that of b, minus x
         ("star", a, s, x)   longitude of a, minus that of star s, minus x
         ("speed", a, x)     speed of a, minus x
         ("rspeed", a, b)    speed of a, minus that of b
       gap: { "lon": { year: seven numbers in arcseconds }, "speed": { year: seven, in arcseconds a day }, "star": arcseconds }"""

    def __init__(self, sky, gap):
        self.sky, self.gap, self.found, self.grazes, self._stars = sky, gap, {}, {}, {}

    def value(self, q, t):
        at, kind = self.sky.at, q[0]
        if kind == "lon": return wrap(at(q[1], t)[0] - q[2])
        if kind == "rel": return wrap(at(q[1], t)[0] - at(q[2], t)[0] - q[3])
        if kind == "star": return wrap(at(q[1], t)[0] - self.sky.star(q[2], t) - q[3])
        if kind == "speed": return at(q[1], t)[1] - q[2]
        return at(q[1], t)[1] - at(q[2], t)[1]

    def on_grid(self, q):
        lon, speed, kind = self.sky.lon, self.sky.speed, q[0]
        if kind == "lon": return wrap(lon[q[1]] - q[2])
        if kind == "rel": return wrap(lon[q[1]] - lon[q[2]] - q[3])
        if kind == "speed": return speed[q[1]] - q[2]
        if kind == "rspeed": return speed[q[1]] - speed[q[2]]
        if q[2] not in self._stars:                                           # a star needs no hourly places
            days = np.arange(T0, T1 + 2 * DAY, DAY)
            self._stars[q[2]] = np.interp(GRID, days, [self.sky.star(q[2], t) for t in days])
        return wrap(lon[q[1]] - self._stars[q[2]] - q[3])

    def allowed(self, q, t):
        """the known gap for this quantity at that date: the bodies' gaps of that year, added up (within two hours of New Year,
           the larger of the two years')"""
        years = {min(max(swe.revjul(JD0 + t / DAY + d)[0], YEARS[0]), YEARS[-1]) for d in (-1 / 12, 1 / 12)}
        table = self.gap["speed" if "speed" in q[0] else "lon"]
        of = lambda b: max(table[y][b] for y in years)
        return (of(q[1]) + (of(q[2]) if q[0] in ("rel", "rspeed") else self.gap["star"] if q[0] == "star" else 0)) / 3600

    def halve(self, q, a, b):
        below = self.value(q, a) < 0
        while b - a > 1e-3:
            m = (a + b) / 2
            if (self.value(q, m) < 0) == below: a = m
            else: b = m
        return (a + b) / 2

    def zeros(self, q):
        if q in self.found: return self.found[q]
        g = self.on_grid(q); size = np.abs(g); below = g < 0
        jump = np.abs(np.diff(g)) > 180                                       # the seam at 180 degrees is not a zero
        out = [self.halve(q, GRID[i], GRID[i + 1]) for i in np.where((below[:-1] != below[1:]) & ~jump)[0]]
        near = 0.002 if "speed" in q[0] else 0.02                             # far more than any of them can move and undo in an hour
        turns = np.where((size[1:-1] <= size[:-2]) & (size[1:-1] <= size[2:]) & (size[1:-1] < near) & (below[1:-1] == below[:-2]) & (below[1:-1] == below[2:]))[0] + 1
        for i in turns:
            a, b, side = GRID[i - 1], GRID[i + 1], -1 if below[i] else 1
            while b - a > 5:                                                  # closest approach to zero, by thirds
                m, n = a + (b - a) / 3, b - (b - a) / 3
                if side * self.value(q, m) < side * self.value(q, n): b = n
                else: a = m
            t = (a + b) / 2
            if side * self.value(q, t) < 0: out += [self.halve(q, GRID[i - 1], t), self.halve(q, t, GRID[i + 1])]
        # A turning point closer to zero than the gap: one ephemeris may see two edges there and the other none.
        d = np.where(jump, 0, np.diff(g))
        for i in np.where((d[:-1] * d[1:] < 0) & (size[1:-1] < near))[0] + 1:
            if size[i] <= self.allowed(q, GRID[i]): self.grazes.setdefault(q, []).append((GRID[i], g[i]))
        self.found[q] = sorted(out)
        return self.found[q]

    def tolerance(self, q, t, extra=0.0):
        """the longest time the quantity stays within the allowed gap of zero, going back or forward from its zero at t.
           extra: degrees more, for a quantity measured from a point that is itself uncertain. It has no bearing on a speed."""
        room, worst = self.allowed(q, t) + (0.0 if "speed" in q[0] else extra), 0.0
        for way in (-1, 1):
            far = 1.0
            while abs(self.value(q, t + way * far)) <= room and far < 30 * DAY: far *= 2
            near = far / 2 if far > 1 else 0.0
            while far - near > max(0.05, far / 200):
                m = (near + far) / 2
                if abs(self.value(q, t + way * m)) <= room: near = m
                else: far = m
            worst = max(worst, far)
        return worst


class Rules:
    """A rule with dials d is a pair: the quantities that can change it, and how to read it at one moment (words, or
       None). stretches() turns the pair into rows [start, end, tolerance of start, tolerance of end, words, quantity
       that decides the start, the end], not clipped to the range."""

    def __init__(self, edges, readings=None):
        self.edges, self.sky, self.how, self._moon = edges, edges.sky, {**READINGS, **(readings or {})}, None

    def stretches(self, rule, extra=0.0):
        """extra: see Edges.tolerance (a natal point has a gap of its own)"""
        quantities, read = rule
        self.extra = extra
        cuts = [(T0, None)] + sorted((t, q) for q in set(quantities) for t in self.edges.zeros(q)) + [(T1, None)]
        out, words, start = [], None, None
        for here, after in zip(cuts, cuts[1:]):
            if after[0] - here[0] < 3e-3: continue                            # one moment, met by two quantities
            now = read(Moment(self.sky, (here[0] + after[0]) / 2))
            if now == words: continue
            if words is not None: out.append(self.row(start, here, words))
            words, start = now, here
        if words is not None: out.append(self.row(start, cuts[-1], words))
        return out

    def row(self, a, b, words):
        tol = lambda e: self.edges.tolerance(e[1], e[0], self.extra) if e[1] else 0.0
        return [a[0], b[0], tol(a), tol(b), words, a[1], b[1]]

    # ---- shared readings of a moment
    @staticmethod
    def from_sun(m, b): return abs(wrap(m.lon[b] - m.lon[SUN]))

    @staticmethod
    def aspect(m, a, b, angles):
        """the angle nearest to the distance of a and b, the orb, and whether the orb is shrinking right now"""
        d = wrap(m.lon[a] - m.lon[b]); angle = min(angles, key=lambda x: abs(abs(d) - x))
        grows = (m.speed[a] - m.speed[b]) * (1 if d > 0 else -1) * (1 if abs(d) > angle else -1)
        return angle, abs(abs(d) - angle), grows < 0

    @staticmethod
    def aspect_cuts(a, b, angles, orbs):
        return [("rel", a, b, s * x + e * o) for x in angles for s in (-1, 1) for o in (0, *orbs) for e in (-1, 1)] + [("rspeed", a, b)]

    def strong(self, m, b, d):
        """direct and not combust, asked of a sign ruler that receives and of a benefic that supports"""
        if b == SUN: return True
        if b == MOON: limit = self.how["moon_ruler_limit"]; return limit is None or self.from_sun(m, b) > limit
        cazimi = d["cazimi"] and self.how["cazimi_frees"] and self.from_sun(m, b) <= d["cazMin"] / 60
        return m.speed[b] >= 0 and (self.from_sun(m, b) > d["combDeg"] or cazimi)

    def strong_cuts(self, b, d):
        if b == SUN: return []
        limits = [self.how["moon_ruler_limit"] or 0] if b == MOON else [d["combDeg"], d["cazMin"] / 60]
        return [("rel", b, SUN, s * x) for x in limits for s in (-1, 1)] + ([("speed", b, 0)] if b != MOON else [])

    def between(self, m, x, pair, within):
        """going round the zodiac from x, are the next body one way and the next body the other way these two, both within so many degrees?"""
        ahead = min(((m.lon[b] - m.lon[x]) % 360, b) for b in ALL if b != x)
        behind = min(((m.lon[x] - m.lon[b]) % 360, b) for b in ALL if b != x)
        return {ahead[1], behind[1]} == set(pair) and ahead[0] <= within and behind[0] <= within

    @staticmethod
    def between_cuts(x, pair, within):
        return [("rel", x, b, s * within) for b in pair for s in (-1, 1)] + [("rel", a, b, 0) for a in ALL for b in range(a) if x in (a, b) or a in pair or b in pair]

    # ---- the planets and the Sun
    def retro(self, x, d): return [("speed", x, 0)], lambda m: "retrograde" if m.speed[x] < 0 else None

    def light(self, x, d):
        """cazimi, combust, under the beams: at most one of them"""
        inner = [] if d["combust"] or self.how["beams_reach_in"] else [(d["combDeg"], None)]
        zones = [(d["cazMin"] / 60, "cazimi")] * d["cazimi"] + [(d["combDeg"], "combust")] * d["combust"] + inner + [(d["beamsDeg"], "beams")] * d["beams"]
        return [("rel", x, SUN, s * o) for o, _ in zones for s in (-1, 1)], lambda m: next((w for o, w in zones if self.from_sun(m, x) <= o), None)

    def mal(self, x, by, d):
        wide = d["wideDeg"] if d["wide"] else 0
        def read(m):
            angle, orb, closing = self.aspect(m, x, by, HARD)
            zone = "" if orb <= (d["orbIn"] if closing else d["orbOut"]) else " wider" if orb <= wide else None
            return None if zone is None else f"{'applying' if closing else 'separating'} {ASPECT[angle]} {NAMES[by]}{zone}"
        return self.aspect_cuts(x, by, HARD, [d["orbIn"], d["orbOut"], wide]), read

    def debil(self, x, d):
        def read(m):
            s = sign(m.lon[x]); state = weak(x, s); r = RULER[s]; its = sign(m.lon[r])
            if not state: return None
            received = d["recep"] and (d["recepMal"] or r not in (MARS, SATURN)) and self.strong(m, r, d) and not weak(r, its) and (its - s) % 12 in SEES
            return f"{state} {SIGNS[s]}" + (f" received {NAMES[r]}" if received else "")
        rulers = {RULER[s] for s in range(12) if weak(x, s)}
        return [("lon", b, 30 * s) for b in {x} | rulers for s in range(12)] + [q for r in rulers for q in self.strong_cuts(r, d)], read

    def encl(self, x, pair, d):
        return self.between_cuts(x, pair, d["enclDeg"]), lambda m: f"enclosed {NAMES[pair[0]]} {NAMES[pair[1]]}" if self.between(m, x, pair, d["enclDeg"]) else None

    def bounds(self, x, d):
        def read(m):
            lord = bound_lord(m.lon[x])
            if d["boundsMode"] == "own": return NAMES[lord] if lord != x and (x != SUN or self.how["sun_own_bounds"]) else None
            return NAMES[lord] if lord in (MARS, SATURN) and (lord != x or self.how["own_malefic_bound"]) else None
        return [("lon", x, (30 * s + end) % 360) for s in range(12) for _, end in EGYPTIAN[s]], read

    def star(self, x, name, d):
        return [("star", x, name, s * d["starOrb"]) for s in (-1, 1)], lambda m: name if abs(wrap(m.lon[x] - self.sky.star(name, m.t))) <= d["starOrb"] else None

    def sup(self, x, by, d):
        angles = SOFT if d["supConj"] else SOFT[1:]
        def read(m):
            angle, orb, closing = self.aspect(m, x, by, angles)
            if orb > (d["supIn"] if closing else d["supOut"]) or (d["supStrong"] and not self.strong(m, by, d)): return None
            return f"{'applying' if closing else 'separating'} {ASPECT[angle]} {NAMES[by]}"
        return self.aspect_cuts(x, by, angles, [d["supIn"], d["supOut"]]) + self.strong_cuts(by, d) * d["supStrong"], read

    def sup_enclosed(self, x, d):
        ask = d["supStrong"] and self.how["enclosure_needs_strong"]; cuts, read = self.encl(x, (VENUS, JUPITER), d)
        return (cuts + self.strong_cuts(VENUS, d) + self.strong_cuts(JUPITER, d),
                lambda m: None if ask and not (self.strong(m, VENUS, d) and self.strong(m, JUPITER, d)) else read(m))

    # ---- single events
    def ingresses(self, b):
        """changes of sign: [moment, tolerance, sign entered, whether backwards]"""
        rows = [(t, q, s) for s in range(12) for q in [("lon", b, 30 * s)] for t in self.edges.zeros(q)]
        back = lambda t: self.sky.at(b, t)[1] < 0
        return sorted([t, self.edges.tolerance(q, t), (s - 1) % 12 if back(t) else s, back(t)] for t, q, s in rows)

    def stations(self, b):
        """[moment, tolerance, what it turns, longitude]"""
        q = ("speed", b, 0)
        return [[t, self.edges.tolerance(q, t), "retrograde" if self.sky.at(b, t + 3600)[1] < 0 else "direct", self.sky.at(b, t)[0]] for t in self.edges.zeros(q)]

    def exact(self, a, b, angles):
        """exact aspects of a and b: [moment, tolerance, angle]"""
        qs = {("rel", a, b, s * x % 360): x for x in angles for s in (-1, 1)}
        return sorted([t, self.edges.tolerance(q, t), x] for q, x in qs.items() for t in self.edges.zeros(q))

    def eclipses(self):
        """[moment of greatest eclipse, tolerance, "Sun" or "Moon", kind, longitude of that body]. The tolerance is the time
           the Moon needs, on the Sun or on the point facing him, to cover the gap of the two."""
        KIND = ((swe.ECL_ANNULAR_TOTAL, "hybrid"), (swe.ECL_TOTAL, "total"), (swe.ECL_ANNULAR, "annular"), (swe.ECL_PENUMBRAL, "penumbral"), (swe.ECL_PARTIAL, "partial"))
        out = []
        for body, find in ((SUN, swe.sol_eclipse_when_glob), (MOON, swe.lun_eclipse_when)):
            jd = JD0 + T0 / DAY
            while True:
                kind, when = find(jd, self.sky.source); t = (when[0] - JD0) * DAY; jd = when[0] + 10
                if t > T1: break
                pace = self.sky.at(MOON, t)[1] - self.sky.at(SUN, t)[1]
                out.append([t, self.edges.allowed(("rel", MOON, SUN, 0), t) / pace * DAY, NAMES[body], next(w for f, w in KIND if kind & f), self.sky.at(body, t)[0]])
        return sorted(out)

    @staticmethod
    def around(events, days):
        """so many days of 24 hours either side of each event [moment, tolerance, words]"""
        return [[t - days * DAY, t + days * DAY, tol, tol, words, None, None] for t, tol, words in events]

    # ---- the Moon
    def road(self):
        """her changes of sign, and every exact aspect she makes: [moment, tolerance, other body, angle]"""
        if not self._moon:
            hits = [[t, tol, b, x] for b in ALL if b != MOON for t, tol, x in self.exact(MOON, b, tuple(ASPECT))]
            self._moon = self.ingresses(MOON), sorted(hits)
        return self._moon

    def next_aspects(self):
        """one row for every exact aspect: from her last one, or from entering the sign, to this one. words: (body, angle)"""
        signs, hits = self.road(); entered = [e[0] for e in signs]; out = []
        for last, (t, tol, b, x) in zip(hits, hits[1:]):
            i = bisect.bisect_right(entered, t) - 1
            if i < 0: continue
            start = last if last[0] > entered[i] else signs[i]
            out.append([start[0], t, start[1], tol, (b, x), None, None])
        return out

    def hard_next(self):
        return [[*r[:4], f"{ASPECT[r[4][1]]} {NAMES[r[4][0]]}", None, None] for r in self.next_aspects() if r[4][0] in (MARS, SATURN) and r[4][1] in HARD]

    def void_sign(self):
        """from her last exact aspect in a sign, or from entering it when she makes none, to leaving it"""
        signs, hits = self.road(); times = [h[0] for h in hits]; out = []
        for entry, leave in zip(signs, signs[1:]):
            i = bisect.bisect_left(times, leave[0]) - 1
            start = hits[i] if i >= 0 and times[i] > entry[0] else entry
            out.append([start[0], leave[0], start[1], leave[1], "void", None, None])
        return out

    def to_go(self, t, end):
        """degrees the Moon travels from t to end"""
        total, a = 0.0, self.sky.at(MOON, t)[0]
        while t < end:
            t = min(t + DAY / 2, end); b = self.sky.at(MOON, t)[0]; total += (b - a) % 360; a = b
        return total

    def void_30(self):
        """from an exact aspect until she is 30 degrees of travel short of the next one, when they are further apart than that"""
        out, hits = [], self.road()[1]
        for last, this in zip(hits, hits[1:]):
            if self.to_go(last[0], this[0]) <= 30: continue
            a, b = last[0], this[0]
            while b - a > 1e-3:
                m = (a + b) / 2
                if self.to_go(m, this[0]) > 30: a = m
                else: b = m
            lon, speed = self.sky.at(MOON, this[0])                           # an error in the next aspect moves this end as well
            out.append([last[0], a, last[1], self.edges.tolerance(("lon", MOON, (lon - 30) % 360), a, extra=this[1] * speed / DAY), "void", None, None])
        return out

    def void_orb(self):
        """not inside the orb (the mean of the two bodies' orbs) of any applying aspect; signs ignored"""
        half = {b: (ORB[MOON] + ORB[b]) / 2 for b in ALL if b != MOON}
        def read(m):
            for b, limit in half.items():
                for x in ASPECT:
                    _, orb, closing = self.aspect(m, MOON, b, (x,))
                    if closing and orb <= limit: return None
            return "void"
        return [("rel", MOON, b, s * x + o) for b, limit in half.items() for x in ASPECT for s in (-1, 1) for o in (0, limit, -limit)], read

    def beams(self, d):
        cazimi = d["cazMin"] / 60 if self.how["moon_cazimi_frees"] else -1
        return [("rel", MOON, SUN, s * o) for o in (d["mBeamsDeg"], abs(cazimi)) for s in (-1, 1)], lambda m: "beams" if cazimi < self.from_sun(m, MOON) <= d["mBeamsDeg"] else None

    def arc(self, a, b, words): return [("lon", MOON, a % 360), ("lon", MOON, b % 360)], lambda m: words if a <= m.lon[MOON] < b else None

    def slow(self, d): return [("speed", MOON, d["mSlowSpeed"])], lambda m: "slow" if m.speed[MOON] < d["mSlowSpeed"] else None

    # ---- one chart
    def natal_points(self, jd, lat, lon):
        """the seven bodies, both angles and the Lot of Fortune (Ascendant plus Moon minus Sun by day, the reverse by night)"""
        out = [(NAMES[b], swe.calc_ut(jd, b, self.sky.source)[0][0]) for b in ALL]
        asc, mc = swe.houses(jd, lat, lon, b"P")[1][:2]; arc = out[MOON][1] - out[SUN][1]
        day = (out[SUN][1] - asc) % 360 > 180
        return out + [("Ascendant", asc), ("Midheaven", mc), ("Lot of Fortune", (asc + (arc if day else -arc)) % 360)]

    def nat(self, by, name, at, d):
        """hard aspect of the passing malefic `by` to a natal point"""
        def read(m):
            off = wrap(m.lon[by] - at); angle = min(HARD, key=lambda x: abs(abs(off) - x)); orb = abs(abs(off) - angle)
            closing = m.speed[by] * (1 if off > 0 else -1) * (1 if abs(off) > angle else -1) < 0
            return f"{NAMES[by]} {'applying' if closing else 'separating'} {ASPECT[angle]} {name}" if orb <= (d["natIn"] if closing else d["natOut"]) else None
        return [("lon", by, (at + s * x + e * o) % 360) for x in HARD for s in (-1, 1) for o in (0, d["natIn"], d["natOut"]) for e in (-1, 1)] + [("speed", by, 0)], read
