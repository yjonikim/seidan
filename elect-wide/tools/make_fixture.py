#!/usr/bin/env python3
"""make_fixture.py - writes fixtures-elect-swiss-wide.json, the stored answers tests-elect-wide.js compares against:
every edge of the election strike calendar in 2026-2031, from Swiss Ephemeris. The rules are in swiss_reference.py.

NEEDS   pip install pyswisseph==2.10.3.2 numpy     and the ephemeris files: sh fetch_ephemeris.sh DIR
RUN     python3 make_fixture.py DIR --out ../../fixtures-elect-swiss-wide.json      about 25 seconds
        python3 make_fixture.py DIR --check 20000     a second reading: random moments, each rule asked directly
        python3 make_fixture.py DIR --readings        what changes when a silent point of the header is read the other way
        python3 make_fixture.py DIR --compare FIXTURE [--moshier]   make it again and compare; with Moshier's formulas in place
                                                      of the JPL files, to see how firm the reference itself is
"""
import argparse, bisect, datetime, hashlib, json, math, os, random
from importlib import metadata
import swisseph as swe
from swiss_reference import *

# How far the repo's astronomy library is from Swiss Ephemeris: printed by measure_gap.py, measured on positions
# every 3 hours. Order: Sun, Moon, Mercury, Venus, Mars, Jupiter, Saturn. Arcseconds; arcseconds a day.
GAP = {
    "lon": {2026: [2.0, 5.5, 6.0, 21.0, 1.5, 3.5, 11.0], 2027: [1.5, 6.0, 8.0, 3.5, 3.5, 3.0, 11.0], 2028: [1.5, 6.5, 6.5, 5.0, 1.5, 4.5, 10.0],
            2029: [2.0, 6.5, 9.5, 5.0, 2.5, 2.0, 7.0], 2030: [1.5, 6.5, 8.5, 8.5, 1.5, 2.5, 2.5], 2031: [1.5, 6.0, 7.5, 3.5, 10.5, 2.5, 3.0]},
    "speed": {2026: [0.2, 1.4, 1.6, 0.8, 0.15, 0.1, 0.1], 2027: [0.15, 1.2, 1.85, 0.15, 0.25, 0.1, 0.1], 2028: [0.2, 1.9, 1.55, 0.45, 0.1, 0.1, 0.1],
              2029: [0.2, 2.35, 2.1, 0.65, 0.3, 0.1, 0.1], 2030: [0.2, 1.0, 2.3, 0.35, 0.1, 0.1, 0.1], 2031: [0.15, 1.25, 1.6, 0.5, 0.35, 0.1, 0.1]},
    "star": 0.5,
}
# An invented chart, the made-up example of the README: noon, 1 January 2000, 51.5 N, 0 E. NATAL_GAP: how far the engine's
# points of that chart are from Swiss Ephemeris, 4.0 arcseconds at most (its Jupiter), rounded up; the test measures it again.
CHART = {"date": "2000-01-01", "time": "12:00", "clockoff": 0, "lat": 51.5, "lon": 0}
NATAL_GAP = 4.5

# Every setting is written out for the engine, so that a change of its defaults cannot move the goalposts of this test.
OFF = dict.fromkeys(("retro", "station", "combust", "beams", "mal", "debil", "encl", "bounds", "star", "sup", "mVoid", "mBeams", "mHard", "mFall", "mDetr", "mVia", "mSlow", "mEcl", "nat"), "off")
DIALS = {"stationDays": 3, "combDeg": 8.5, "cazimi": True, "cazMin": 17, "beamsDeg": 15, "orbIn": 5, "orbOut": 1, "wide": True, "wideDeg": 8, "recep": True, "recepMal": True,
         "voidBy": "sign", "mBeamsDeg": 12, "viaFrom": 15, "viaTo": 15, "mSlowSpeed": 12.5, "eclDays": 3, "eclPen": True, "enclDeg": 30, "enclBen": False, "boundsMode": "mal",
         "starOrb": 1, **{"star" + s: True for s in STARS}, "natIn": 1, "natOut": 1, "supIn": 5, "supOut": 1, "supConj": True, "supEncl": True, "supStrong": True}
# name, and what is switched on or changed. The test builds the first one year by year, the others over the six years at once.
RUNS = [(name, {**OFF, **DIALS, **given}) for name, given in [
    ("every rule on, default numbers", dict(retro="strike", station="shade", combust="strike", beams="shade", mal="strike", debil="shade", encl="strike", enclBen=True, bounds="shade", star="shade", sup="mark",
                                            mVoid="strike", mBeams="strike", mHard="strike", mFall="shade", mDetr="shade", mVia="strike", mSlow="shade", mEcl="strike")),
    ("hard aspects 8 in, 8 out, no wider zone (sets Strict and Wide)", dict(mal="strike", orbIn=8, orbOut=8, wide=False)),
    ("hard aspects 3 in, 0.5 out, Moon's beams 8 (set Lenient)", dict(mal="strike", orbIn=3, orbOut=0.5, wide=False, mBeams="strike", mBeamsDeg=8)),
    ("detriment and fall, reception not asked (set Strict)", dict(debil="strike", recep=False)),
    ("detriment and fall, Mars and Saturn cannot clear", dict(debil="shade", recepMal=False)),
    ("5 days either side of a station (set Strict)", dict(station="shade", stationDays=5)),
    ("combust and beams, cazimi no exception", dict(combust="strike", beams="shade", cazimi=False)),
    ("beams with combustion off", dict(beams="shade")),
    ("not in its own bounds", dict(bounds="shade", boundsMode="own")),
    ("support from a benefic in any state, enclosure not counted", dict(sup="mark", supStrong=False, supEncl=False)),
    ("void Moon by orb", dict(mVoid="strike", voidBy="orb")),
    ("void Moon by the next 30 degrees", dict(mVoid="strike", voidBy="30")),
    ("eclipses, penumbral ones left out", dict(mEcl="strike", eclPen=False)),
    ("one invented chart", dict(nat="strike")),
]]


def rules_of(rules, given, natal=()):
    """every rule a run switches on: (strip, rule, kind of each reading, the rule as a (quantities, read) pair, or its rows)"""
    d, on = given, lambda k: given[k] != "off"
    for x in ALL:
        if x == MOON: continue
        n, sun, r = NAMES[x], x == SUN, rules
        if on("retro") and not sun: yield n, "retro", lambda w: d["retro"], r.retro(x, d)
        if on("station") and not sun: yield n, "station", lambda w: d["station"], r.around([(t, tol, turns) for t, tol, turns, _ in r.stations(x)], d["stationDays"])
        if (on("combust") or on("beams")) and not sun:
            yield n, "light", lambda w: {"cazimi": "good", "combust": d["combust"], "beams": d["beams"]}[w], r.light(x, {**d, "combust": on("combust"), "beams": on("beams")})
        for by in (MARS, SATURN):
            if on("mal") and x != by: yield n, "mal", lambda w: "shade" if w.endswith("wider") else d["mal"], r.mal(x, by, d)
        if on("debil"): yield n, "debil", lambda w: "note" if "received" in w else d["debil"], r.debil(x, d)
        if on("encl"):
            if x not in (MARS, SATURN): yield n, "encl", lambda w: d["encl"], r.encl(x, (MARS, SATURN), d)
            if d["enclBen"] and x not in (VENUS, JUPITER) and (x not in (MARS, SATURN) or r.how["benefics_enclose_malefics"]): yield n, "encl", lambda w: "note", r.encl(x, (VENUS, JUPITER), d)
        if on("bounds"): yield n, "bounds", lambda w: d["bounds"], r.bounds(x, d)
        if on("star"):
            for s in STARS: yield n, "star", lambda w: d["star"], r.star(x, s, d)
        if on("sup"):
            for by in (VENUS, JUPITER):
                if x != by: yield n, "sup", lambda w: "good", r.sup(x, by, d)
            if d["supEncl"] and x not in (VENUS, JUPITER) and (x not in (MARS, SATURN) or r.how["benefics_enclose_malefics"]): yield n, "sup", lambda w: "good", r.sup_enclosed(x, d)
    one = lambda k: lambda w: d[k]
    if on("mVoid"): yield "Moon", "mVoid", one("mVoid"), {"sign": rules.void_sign, "orb": rules.void_orb, "30": rules.void_30}[d["voidBy"]]()
    if on("mHard"): yield "Moon", "mHard", one("mHard"), rules.hard_next()
    if on("mBeams"): yield "Moon", "mBeams", one("mBeams"), rules.beams(d)
    if on("mFall"): yield "Moon", "mFall", one("mFall"), rules.arc(210, 240, "")
    if on("mDetr"): yield "Moon", "mDetr", one("mDetr"), rules.arc(270, 300, "")
    if on("mVia"): yield "Moon", "mVia", one("mVia"), rules.arc(180 + d["viaFrom"], 210 + d["viaTo"], "")
    if on("mSlow"): yield "Moon", "mSlow", one("mSlow"), rules.slow(d)
    if on("mEcl"):
        rows = [(t, tol, f"{kind} {'solar' if body == 'Sun' else 'lunar'}") for t, tol, body, kind, _ in rules.eclipses() if d["eclPen"] or kind != "penumbral"]
        for strip in ("Moon", "Sun"): yield strip, "mEcl", one("mEcl"), rules.around(rows, d["eclDays"])
    if on("nat"):
        for by in (MARS, SATURN):
            for name, at in natal: yield "Natal", "nat", one("nat"), (*rules.nat(by, name, at, d), NATAL_GAP / 3600)


SINGLE = {"retro", "cazimi", "combust", "beams", "mVoid", "mBeams", "mFall", "mDetr", "mVia", "mSlow"}      # these say only one thing: the kind is label enough


def work_out(rules, spec):
    """a rule as handed out by rules_of -> its rows"""
    return spec if isinstance(spec, list) else rules.stretches(spec[:2], *spec[2:])


def run_all(rules, natal, only=None):
    """{ run: { strip: { rule: { label: rows } } } }, rows inside or reaching into the range"""
    out = {}
    for name, given in RUNS:
        if only and name not in only: continue
        strips = out[name] = {}
        for strip, rule, kind, spec in rules_of(rules, given, natal):
            for row in work_out(rules, spec):
                if row[1] <= 0 or row[0] >= END: continue
                words = row[4]; r = words if rule == "light" else rule
                label = kind(words) if r in SINGLE else f"{kind(words)} {words}"
                strips.setdefault(strip, {}).setdefault(r, {}).setdefault(label, []).append(row)
    for strips in out.values():
        for by_rule in strips.values():
            for labels in by_rule.values():
                for rows in labels.values(): rows.sort(key=lambda r: r[:2])
    return out


def events_of(rules):
    inside = lambda rows: [r for r in rows if 0 <= r[0] < END]
    bodies = [b for b in ALL if b != MOON]
    return {
        "signs": inside(sorted([t, tol, b, s, int(back)] for b in ALL for t, tol, s, back in rules.ingresses(b))),
        "stations": inside(sorted([t, tol, b, turns, lon] for b in bodies if b != SUN for t, tol, turns, lon in rules.stations(b))),
        "hard": inside(sorted([t, tol, x, m, a] for x in bodies for m in (MARS, SATURN) if x != m and (x, m) != (SATURN, MARS) for t, tol, a in rules.exact(x, m, HARD))),
        "soft": inside(sorted([t, tol, x, b, a] for x in bodies for b in (VENUS, JUPITER) if x != b and (x, b) != (JUPITER, VENUS) for t, tol, a in rules.exact(x, b, SOFT))),
        "sun": inside(sorted([t, tol, x] for x in bodies if x != SUN for t, tol, _ in rules.exact(x, SUN, (0,)))),
        "moon": inside(rules.road()[1]),
        "eclipses": inside(rules.eclipses()),
    }


def packed(events, runs):
    """whole seconds, tolerances rounded up"""
    row = lambda r: [round(r[0]), math.ceil(r[1])] + [round(x, 4) if isinstance(x, float) else x for x in r[2:]]
    return ({k: [row(r) for r in v] for k, v in events.items()},
            {n: {s: {r: {w: [[round(a[0]), round(a[1]), math.ceil(a[2]), math.ceil(a[3])] for a in rows] for w, rows in labels.items()} for r, labels in by_rule.items()} for s, by_rule in strips.items()} for n, strips in runs.items()})


def write(path, sky, rules, folder, events, runs, natal):
    ev, rn = packed(events, runs); every = 5
    files = {f: hashlib.sha256(open(os.path.join(folder, f), "rb").read()).hexdigest() for f in ("sepl_18.se1", "semo_18.se1", "sefstars.txt")}
    head = {
        "about": "Reference instants for tests-elect-wide.js: every edge of the election strike calendar in 2026-2031, worked out from Swiss Ephemeris by code that shares nothing with the engine. Made by elect-wide/tools/make_fixture.py; elect-wide/README.md says how.",
        "tool": f"pyswisseph {metadata.version('pyswisseph')} (Swiss Ephemeris {swe.version})",
        "ephemeris": f"JPL DE{' and DE'.join(sorted({str(swe.get_current_file_data(i)[3]) for i in (0, 1)}))}, through the Swiss Ephemeris files sepl_18.se1 (planets) and semo_18.se1 (Moon) carried by the pip package immanuel 1.9.0; stars from sefstars.txt in stellium 0.22.0",
        "files": files,
        "made": str(datetime.date.today()),
        "times": "seconds from 2026-01-01T00:00:00Z. Stretches are [start, end, tolerance of the start, tolerance of the end]; a start below 0 or an end past the range means it was on already, or still is",
        "range": ["2026-01-01T00:00:00Z", "2032-01-01T00:00:00Z"],
        "bodies": NAMES, "signs": SIGNS,
        "tolerances": "Seconds, one per edge: the time in which the quantity that decides the edge moves by the known gap between the two ephemerides, at the speed it has there. The gap is in `gap`, per year and body: arcseconds of longitude and, for edges decided by speed, arcseconds a day; an edge between two bodies gets the sum of both",
        "gap": GAP, "natalGap": NATAL_GAP,
        "readings": {k: v for k, v in rules.how.items()},
        "chart": {**CHART, "points": [[n, round(x, 6)] for n, x in natal]},
        "positions": {"everyDays": every, "lon": [[round(sky.at(b, t * DAY)[0], 5) for t in range(0, round(END / DAY) + 1, every)] for b in ALL]},
    }
    dump = lambda x: json.dumps(x, separators=(",", ":"), ensure_ascii=False)
    with open(path, "w") as f:
        f.write("{\n" + ",\n".join(f'"{k}":{dump(v)}' for k, v in head.items()) + ',\n"events":{\n' + ",\n".join(f'"{k}":{dump(v)}' for k, v in ev.items()) + '\n},\n"runs":[\n')
        f.write(",\n".join('{"name":%s,"set":%s,"strips":{\n%s\n}}' % (dump(n), dump(given), ",\n".join(f'"{s}":{{\n' + ",\n".join(f'"{r}":{dump(labels)}' for r, labels in by_rule.items()) + "}" for s, by_rule in rn[n].items())) for n, given in RUNS))
        f.write("\n]\n}\n")
    json.load(open(path))


# ---------------------------------------------------------------- looking twice

def walk(sky, t, by):
    """the Moon's next exact aspect, found by walking forward from t in steps of 20 minutes: (body, angle), or None when
       she first leaves the sign (by "sign") or first covers 30 degrees (by "30")"""
    a = Moment(sky, t); left = 30 - a.lon[MOON] % 30 if by == "sign" else 30.0
    while True:
        b = Moment(sky, a.t + 1200); step = wrap(b.lon[MOON] - a.lon[MOON]); hits = []
        for p in ALL:
            if p == MOON: continue
            for x in (0, 60, 90, 120, 180, 240, 270, 300):
                u, v = wrap(a.lon[MOON] - a.lon[p] - x), wrap(b.lon[MOON] - b.lon[p] - x)
                if u < 0 <= v and v - u < 90: hits.append((u / (u - v), p, min(x, 360 - x)))
        if hits and min(hits)[0] * step < left: return min(hits)[1:]
        if step >= left: return None
        left -= step; a = b


def second_reading(rules, natal, n):
    """ask every rule directly at random moments and compare with the rows: a missed edge would show here"""
    rnd, sky, wrong, asked = random.Random(20261224), rules.sky, 0, 0
    moments = sorted(rnd.uniform(0, END) for _ in range(n)); states = [Moment(sky, t) for t in moments]
    slow = [i for i in range(0, n, 12)]; ahead = {by: {i: walk(sky, moments[i], by) for i in slow} for by in ("sign", "30")}
    for name, d in RUNS:
        count = 0
        for strip, rule, kind, spec in rules_of(rules, d, natal):
            rows = sorted(work_out(rules, spec), key=lambda r: r[0]); starts = [r[0] for r in rows]
            if rule == "mEcl": continue                                       # windows around instants Swiss Ephemeris gives itself
            which = slow if rule == "mHard" or (rule == "mVoid" and d["voidBy"] != "orb") else range(n)
            for i in which:
                t, m = moments[i], states[i]; k = bisect.bisect_right(starts, t) - 1; said = rows[k][4] if k >= 0 and t < rows[k][1] else None
                if rule == "mVoid" and d["voidBy"] != "orb": plain = "void" if ahead[d["voidBy"]][i] is None else None
                elif rule == "mHard": hit = ahead["sign"][i]; plain = f"{ASPECT[hit[1]]} {NAMES[hit[0]]}" if hit and hit[0] in (MARS, SATURN) and hit[1] in HARD else None
                elif rule == "station":                                       # a change of direction inside the window around t
                    b, w = NAMES.index(strip), d["stationDays"] * DAY; before, after = sky.at(b, t - w)[1] < 0, sky.at(b, t + w)[1] < 0
                    plain = None if before == after else "retrograde" if after else "direct"
                else: plain = spec[1](m)
                asked += 1; count += 1
                if plain != said:
                    wrong += 1
                    if wrong <= 20: print("  DIFFERS", name, strip, rule, swe.revjul(JD0 + t / DAY), "rows say", said, "- asked directly", plain)
        print(f"  {name}: {count} questions")
    print(f"second reading: {asked} questions at {n} random moments, {wrong} answers differ")
    return wrong


def when(t):
    y, mo, d, h = swe.revjul(JD0 + round(t / 60) * 60 / DAY + 1e-7); return f"{y}-{mo:02d}-{d:02d} {int(h):02d}:{int(h % 1 * 60):02d}"


def other_readings(edges, natal):
    base = Rules(edges)
    for key, value, names in (("cazimi_frees", True, [0]), ("moon_ruler_limit", 12.0, [0]), ("moon_ruler_limit", 8.5, [0]), ("moon_cazimi_frees", True, [0]), ("beams_reach_in", False, [7]), ("own_malefic_bound", True, [0]), ("sun_own_bounds", True, [8]),
                              ("enclosure_needs_strong", True, [0]), ("benefics_enclose_malefics", False, [0])):
        other = Rules(edges, {key: value}); names = [RUNS[i][0] for i in names]; a, b = (run_all(r, natal, names) for r in (base, other))
        print(f"\n{key} = {value} instead of {READINGS[key]}")
        for name in names:
            for strip in NAMES:
                for rule in sorted(set(a[name].get(strip, {})) | set(b[name].get(strip, {}))):
                    flat = lambda x: sorted((r[0], r[1], w) for w, rows in x[name].get(strip, {}).get(rule, {}).items() for r in rows)
                    p, q = flat(a), flat(b)
                    if [(round(x), round(y), w) for x, y, w in p] == [(round(x), round(y), w) for x, y, w in q]: continue
                    gone, new = [x for x in p if x not in q], [x for x in q if x not in p]
                    print(f"  {strip} {rule}: {len(gone)} stretches of now would become {len(new)}")
                    for x in new[:8]: print(f"      {when(x[0])} to {when(x[1])}  {x[2]}")


def compare(path, events, runs):
    """this ephemeris against a stored fixture: rows missing on either side, and the largest difference in seconds per strip"""
    F = json.load(open(path)); ev, rn = packed(events, runs); worst, odd = {}, 0
    def note(k, x): worst[k] = max(worst.get(k, 0), abs(x))
    for k, rows in F["events"].items():
        if len(rows) != len(ev[k]): odd += 1; print("  different number of", k, len(rows), len(ev[k]))
        for a, b in zip(rows, ev[k]):
            if a[2:4] != b[2:4]: odd += 1; print("  event", a, b)
            note(("event", k, NAMES[a[2]] if isinstance(a[2], int) else a[2]), a[0] - b[0])
    for run in F["runs"]:
        for strip in set(run["strips"]) | set(rn[run["name"]]):
            for rule in set(run["strips"].get(strip, {})) | set(rn[run["name"]].get(strip, {})):
                x, y = run["strips"].get(strip, {}).get(rule, {}), rn[run["name"]].get(strip, {}).get(rule, {})
                for w in set(x) | set(y):
                    if len(x.get(w, [])) != len(y.get(w, [])): odd += 1; print("  ", run["name"], strip, rule, w, len(x.get(w, [])), len(y.get(w, [])))
                    for a, b in zip(x.get(w, []), y.get(w, [])):
                        for i in (0, 1):
                            if 0 < a[i] < END: note(("edge", strip), a[i] - b[i])
    print(f"rows on one side only: {odd}")
    for k in sorted(worst): print("  ", *k, f"{worst[k]} s")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("folder", help="holds sepl_18.se1, semo_18.se1 and sefstars.txt")
    p.add_argument("--out"); p.add_argument("--check", type=int); p.add_argument("--readings", action="store_true"); p.add_argument("--compare"); p.add_argument("--moshier", action="store_true")
    a = p.parse_args(); folder = a.folder
    if a.moshier and (a.out or not a.compare): raise SystemExit("--moshier is for --compare only: the fixture is made from the JPL files")
    sky = Sky(folder, a.moshier); edges = Edges(sky, GAP); rules = Rules(edges)
    natal = rules.natal_points(JD0 - (swe.julday(2026, 1, 1, 0) - swe.julday(2000, 1, 1, 12)), CHART["lat"], CHART["lon"])
    natal = [(n.replace("Lot of ", ""), x) for n, x in natal]
    if a.check: raise SystemExit(1 if second_reading(rules, natal, a.check) else 0)
    if a.readings: return other_readings(edges, natal)
    events, runs = events_of(rules), run_all(rules, natal)
    print("events:", {k: len(v) for k, v in events.items()})
    for name, _ in RUNS: print(f"  {sum(len(rows) for s in runs[name].values() for l in s.values() for rows in l.values()):5d} stretches  {name}")
    print("turning points closer to a limit than the gap, where one ephemeris may see two edges and the other none:", sum(len(v) for v in edges.grazes.values()) or "none")
    for q, v in edges.grazes.items(): print("  ", q, [when(t) for t, _ in v])
    short = [(n, s, r, w, when(x[0]), round(x[1] - x[0]), round(x[2] + x[3])) for n, strips in runs.items() for s, by in strips.items() for r, ls in by.items() for w, rows in ls.items() for x in rows if x[1] - x[0] < x[2] + x[3]]
    print("stretches shorter than their own tolerance:", len(short) or "none"); [print("  ", *x) for x in short]
    if a.compare: compare(a.compare, events, runs)
    if a.out: write(a.out, sky, rules, folder, events, runs, natal); print("written:", a.out, os.path.getsize(a.out), "bytes")


if __name__ == "__main__": main()
