#!/usr/bin/env python3
"""Independent check of the hour finder (node elect.js --find), by brute force. It reads the printed list and
goes through the whole range minute by minute: which strips are struck comes from the intervals of a --json
file (review/elect_ref.py checks those against Swiss Ephemeris), local hours from Python's zoneinfo, the
rising sign from pyswisseph. Nothing here is taken from find() in core-elect.js.

  node elect.js --find --from 2027-01-01 --to 2027-12-31 --pool moon --moon-to benefic --min 2 --top 1000 > w.txt
  node elect.js --from 2027-01-01 --to 2028-01-05 --pool moon --json y.json > /dev/null
  python3 -I review/elect_find_ref.py y.json w.txt

The json must use the same rules, zone and pool, and should run a few days past the list, because the Moon may
reach a benefic after the last day asked for. What was asked is read from the list itself ("Asked: ...").

What must hold
  1  every window is unstruck for its whole length, on the pool and on every other thing asked
  2  it holds the hours asked for in one unbroken piece of waking time (F2)
  3  clear, shaded and partly shaded are what the strips say; partly shaded only when no part is long enough alone
  4  no stretch that is long enough is missing, and a window with the lines under it ("continues ...",
     "follows ...") spans its whole stretch, so nothing is listed as if it stood alone (F3)
  5  every aspect to Venus or Jupiter that would count says so when that benefic is struck or shaded, in the
     words of its strip, and says nothing when it is free; none is struck when --moon-to was asked plainly (F1)
  6  the order is the one promised, with a struck benefic earning no place
"""
import json, re, sys, datetime as dt
from zoneinfo import ZoneInfo
import numpy as np

SIGNS = "Aries Taurus Gemini Cancer Leo Virgo Libra Scorpio Sagittarius Capricorn Aquarius Pisces".split()
RULER = "Mars Venus Mercury Moon Sun Mercury Venus Mars Jupiter Saturn Saturn Jupiter".split()
SOFT = ("conjunction", "sextile", "trine"); BENEFICS = ("Venus", "Jupiter")
MON = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(); U = dt.timezone.utc
bad = 0
def wrong(msg):
    global bad
    bad += 1
    if bad <= 25: print("  WRONG", msg)

J = json.load(open(sys.argv[1])); text = open(sys.argv[2]).read().split("\n"); R = J["rules"]
def sec(iso): return int(dt.datetime.strptime(iso, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=U).timestamp())
name = J["range"]["tz"]; m = re.match(r"UTC([+-])(\d+)(?::(\d+))?$", name)
tz = dt.timezone((1 if m[1] == "+" else -1) * dt.timedelta(hours=int(m[2]), minutes=int(m[3] or 0))) if m else ZoneInfo(name)

# ---- the list: range, what was asked, the windows with the lines under them
head = re.search(r"windows · (\d{4}-\d\d-\d\d) to (\d{4}-\d\d-\d\d) · times in (.+)$", text[0]); first, last = head[1], head[2]
if head[3].replace(" ", "_") != name.replace(" ", "_"): sys.exit("the two files are not in the same zone")
asked = next(l for l in text if l.startswith("Asked: "))[7:].split(" · ")
pool = asked[0].replace(" not struck", "").split(", "); need = float(asked[1].split(" ")[0]) * 60
if not asked[1].endswith("in one piece"): sys.exit("the list does not say the hours are in one piece")
moon_to, struck_too, asc, place, by_ruler = None, False, None, None, False
for a in asked[2:]:
    if a.startswith("Moon applying to "): t = a[17:].split(", "); moon_to = t[0].split(" or "); struck_too = t[1] == "struck or not"
    elif a.endswith(" rising"): asc = [SIGNS.index(s) for s in a[:-7].split(" or ")]
    elif a.startswith("ruler of"): by_ruler = True
    elif a.startswith("at "): place = [float(x) for x in a[3:].split(", ")]
def utc(y, mo, d, h=0, mi=0):
    """the first instant with this wall time, in whole minutes since 1970; a skipped one: the instant the clocks jump"""
    base = dt.datetime(y, mo, d) + dt.timedelta(hours=h, minutes=mi); c = []
    for fold in (0, 1):
        x = base.replace(tzinfo=tz, fold=fold).astimezone(U)
        if x.astimezone(tz).replace(tzinfo=None) == base: c.append(x.timestamp())
    if c: return int(min(c) // 60)
    lo = base.replace(tzinfo=U).timestamp() - 2 * 86400; hi = lo + 4 * 86400; o = dt.datetime.fromtimestamp(lo, tz).utcoffset()
    while hi - lo > 1:
        mid = (lo + hi) // 2; lo, hi = (mid, hi) if dt.datetime.fromtimestamp(mid, tz).utcoffset() == o else (lo, mid)
    return int(hi // 60)
Y = lambda s: [int(x) for x in s.split("-")]
nxt = dt.date(*Y(last)) + dt.timedelta(days=1); T0, T1 = utc(*Y(first)), utc(nxt.year, nxt.month, nxt.day); N = T1 - T0
if sec(J["range"]["start"]) > T0 * 60 or sec(J["range"]["end"]) < T1 * 60: sys.exit("the json does not cover the list")
STAMP = r"(?:Sun|Mon|Tue|Wed|Thu|Fri|Sat) (\w{3}) (\d+)(?: (\d{4}))? (\d\d):(\d\d)"
def stamp(m, near):
    """a printed "Tue Sep 28 21:14" -> minutes; the year, when it is not printed, is the one that puts it nearest to `near`"""
    mo, d, h, mi = MON.index(m[0]) + 1, int(m[1]), int(m[3]), int(m[4]); ys = [int(m[2])] if m[2] else range(int(first[:4]) - 1, int(last[:4]) + 2)
    got = []
    for y in ys:
        try: got.append(utc(y, mo, d, h, mi))
        except ValueError: pass
    return min(got, key=lambda t: abs(t - near))
wins = []
for l in text:
    m = re.match(r"^\s*(\d+)  (" + STAMP + r") to (?:(" + STAMP + r")|(\d\d):(\d\d)) · (.+)$", l)
    if m:
        a = stamp(m.groups()[2:7], (T0 + T1) / 2); b = m.groups()[8:13] if m[8] else m.groups()[2:5] + (m[14], m[15]); parts = m[16].split(" · ")
        state = next(p for p in parts if p in ("clear", "shaded", "partly shaded")); up = next((p for p in parts[0].split(", ") if p.endswith(" awake")), None)
        wins.append(dict(n=int(m[1]), a=a, b=stamp(b, a), state=state, up=up, asc=next((SIGNS.index(p.split(" rising")[0]) for p in parts if " rising, ruler " in p), None), ruler=next((p.split("ruler ")[1] for p in parts if " rising, ruler " in p), None), lines=[], raw=l.strip()))
    elif wins and re.match(r"^ {5}\S", l): wins[-1]["lines"].append(l.strip())
total = re.search(r"^(\d+) windows?", "\n".join(text), re.M); total = int(total[1]) if total else 0
if total != len(wins): sys.exit(f"{total} windows announced, {len(wins)} printed: use a larger --top")

# ---- minute by minute: tier of each strip needed, waking, rising sign, the Moon's aim. grid[i] is the instant T0 + i minutes
at = lambda s: int(np.ceil((s - T0 * 60) / 60))                                     # first grid minute not before a second
def tier(strip):
    g = np.zeros(N + 1, np.int8)
    for kind, v in (("shade", 1), ("strike", 2)):
        for x in J["strips"][strip]:
            if x["kind"] == kind: g[max(0, at(sec(x["start"]))):max(0, at(sec(x["end"])))] = v
    return g
P = np.max([tier(s) for s in pool], axis=0); ok = P <= (1 if R["shadeInPool"] else 0); T = P.copy()
wake = np.zeros(N + 1, bool); d = dt.date(*Y(first))
while d <= dt.date(*Y(last)):
    n = d + dt.timedelta(days=1); b = utc(n.year, n.month, n.day) if R["wakeTo"] == 24 else utc(d.year, d.month, d.day, R["wakeTo"]); wake[max(0, utc(d.year, d.month, d.day, R["wakeFrom"]) - T0):max(0, b - T0)] = True; d = n
hard = {b: [(sec(x["start"]), sec(x["end"]), x["what"]) for x in J["strips"][b] if x["kind"] == "strike"] for b in BENEFICS}
soft = {b: [(sec(x["start"]), sec(x["end"]), x["what"]) for x in J["strips"][b] if x["kind"] == "shade"] for b in BENEFICS}
aims = [(sec(x["start"]), sec(x["end"]), x["body"], x["aspect"]) for x in J["moonNext"] if x.get("body") in BENEFICS and x["aspect"] in SOFT]
def going(who, any_):
    g = np.zeros(N + 1, bool)
    for a, b, body, _ in aims:
        if body in who: g[max(0, at(max([a] + ([] if any_ else [e for s, e, _ in hard[body] if s < b and e > a])))):max(0, at(b))] = True
    return g
free = going(BENEFICS, False); aim = going(moon_to, struck_too) if moon_to else None
if moon_to: ok &= aim
sign = np.zeros(N + 1, np.int8)
if asc or by_ruler:
    import swisseph as swe
    step = 4; k = np.arange(0, N + 1 + step, step); s = np.array([int(swe.houses(2440587.5 + (T0 + int(i)) / 1440, place[0], place[1], b"P")[1][0] // 30) for i in k]); sign = np.repeat(s, step)[:N + 1].astype(np.int8)
    for i in np.where(s[:-1] != s[1:])[0]:                                             # the change itself, to the minute
        for j in range(1, step): sign[min(N, k[i] + j)] = int(swe.houses(2440587.5 + (T0 + int(k[i]) + j) / 1440, place[0], place[1], b"P")[1][0] // 30)
    if asc: ok &= np.isin(sign, asc)
    if by_ruler:
        rt = {p: tier(p) for p in set(RULER)}; r = np.choose(sign, [rt[RULER[i]] for i in range(12)]); ok &= r <= (1 if R["shadeInPool"] else 0); T = np.maximum(T, r)
ok[N] = False
def longest(mask, a, b):
    best = run = 0
    for v in mask[a:b]: run = run + 1 if v else 0; best = max(best, run)
    return best
def cuts(a, b, key):
    e = [a] + [i for i in range(a + 1, b) if key[i] != key[i - 1]] + [b]; return list(zip(e, e[1:]))

# ---- the stretches there are, and the parts each one has
edge = np.flatnonzero(np.diff(np.concatenate(([0], ok.astype(np.int8), [0])))); runs = [r for a, b in zip(edge[::2], edge[1::2]) for r in cuts(a, b, sign)]
TOL = 2                                                                                # minutes: the list is rounded inward, the grid is whole minutes, the json whole seconds
for w in wins: w["i"], w["j"] = w["a"] - T0, w["b"] - T0
found = 0
for a, b in runs:
    mine = [w for w in wins if w["i"] >= a - TOL and w["j"] <= b + TOL and (w["asc"] is None or w["asc"] == sign[(a + b) // 2])]; up = longest(wake, a, b)
    if up < need - TOL:
        if mine: wrong(f"listed though only {up} minutes awake in one piece: {mine[0]['raw']}")
        continue
    if up < need + TOL and not mine: continue                                          # on the line, to the minute
    found += 1; here = f"{dt.datetime.fromtimestamp((T0 + a) * 60, tz):%Y-%m-%d %H:%M} to {dt.datetime.fromtimestamp((T0 + b) * 60, tz):%m-%d %H:%M}"
    if not mine: wrong(f"missing: the stretch {here}, {up} minutes awake in one piece"); continue
    parts = [(x, y, T[x]) for x, y in cuts(a, b, T)]; fit = lambda x, y: longest(wake, x, y)
    for x, y, t in parts:
        f = fit(x, y)
        if f >= need + TOL and not any(abs(w["i"] - x) <= TOL and abs(w["j"] - y) <= TOL and w["state"] == ("shaded" if t else "clear") for w in mine): wrong(f"missing: the {'shaded' if t else 'clear'} part {x}..{y} of {here}")
    for w in mine:
        w["seen"] = True; inside = [p for p in parts if min(p[1], w["j"]) - max(p[0], w["i"]) > TOL]
        if w["state"] == "partly shaded":
            if len(inside) < 2: wrong(f"partly shaded but one part: {w['raw']}")
            if any(fit(x, y) >= need + TOL for x, y, _ in inside): wrong(f"partly shaded though a part is long enough alone: {w['raw']}")
            if not any(l.startswith(("clear until ", "shaded until ")) for l in w["lines"]): wrong(f"does not say which part is clear: {w['raw']}")
        elif len(inside) != 1 or inside[0][2] != (1 if w["state"] == "shaded" else 0): wrong(f"{w['state']} is not what the strips say: {w['raw']}")
        # with its "continues" and "follows" lines it must span the stretch
        lo, hi = w["i"], w["j"]
        for l in w["lines"]:
            ts = [stamp(m, w["a"]) - T0 for m in re.findall(STAMP, l)]
            if l.startswith("continues "): hi = ts[-1]
            if l.startswith("follows "): lo = ts[-1]
        if abs(lo - a) > TOL or abs(hi - b) > TOL: wrong(f"spans {lo}..{hi} with its lines, the stretch is {a}..{b}: {w['raw']}")
        if len(parts) == 1 and any(l.startswith(("continues ", "follows ")) for l in w["lines"]): wrong(f"says it goes on, but nothing touches it: {w['raw']}")
for w in wins:
    if "seen" not in w: wrong(f"not inside any stretch that fits: {w['raw']}")
    s = slice(w["i"], w["j"])
    if not ok[s].all(): wrong(f"not free for its whole length: {w['raw']}")
    if longest(wake, w["i"], w["j"]) < need - TOL: wrong(f"does not hold {need:g} waking minutes in one piece: {w['raw']}")
    if w["asc"] is not None and RULER[w["asc"]] != w["ruler"]: wrong(f"ruler: {w['raw']}")

# ---- the Moon's line: is the state of each benefic she heads for told as it is?
told = plain = 0; moon_sign = [(sec(x["start"]), sec(x["end"]), x["sign"]) for x in J["moonNext"]]
for w in wins:
    line = next((l for l in w["lines"] if l.startswith("Moon")), ""); lo, hi = w["a"] * 60, w["b"] * 60; weeks = len({s for a, b, s in moon_sign if b > lo and a < hi}) > 2; shades = 0
    for a, b, body, asp in aims:
        if b <= lo or a >= hi: continue
        when = "|".join(re.sub(r" 0(\d) ", r" \1 ", dt.datetime.fromtimestamp(x, tz).strftime("%a %b %d %H:%M" if weeks else "%a %H:%M")) for x in (b, b - 1))       # the json rounds to the second, the list cuts to the minute
        here = max(lo, a); m = re.search(f"{asp} {body} \\((?:{when})\\)" + r"(, but " + body + r" is [^;]*)?", line); H = [x for x in hard[body] if x[1] > here and x[0] < b]; S = [x for x in soft[body] if x[1] > here and x[0] < b]
        if weeks and S and not H: shades += 1; told += 1; continue                          # through three signs or more the shaded ones are only counted
        if not m:
            if H or S: wrong(f"does not name the {asp} with {body}, which is {(H + S)[0][2]}: {w['raw']}")
            continue
        note = m[1] or ""
        if H and (f", but {body} is " not in note or "shaded: " in note or not all(x[2] in note for x in H)): wrong(f"{body} is {H[0][2]}, the line says: {line}")
        if S and not H and (f", but {body} is shaded: " not in note or not all(x[2] in note for x in S)): wrong(f"{body} is only shaded ({S[0][2]}), the line says: {line}")
        if not H and not S and note: wrong(f"{body} is free, the line says: {line}")
        if H and moon_to and not struck_too: wrong(f"asked for a benefic that is not struck, but {body} is {H[0][2]}: {w['raw']}")
        told += bool(note); plain += not note
    if weeks and shades and f"{shades} aspect{'s' if shades > 1 else ''} to a shaded Venus or Jupiter" not in line: wrong(f"{shades} aspects to a shaded benefic, the line says: {line}")

# ---- the order: clear, then an unstruck benefic for the hours asked, then waking time
rank = []
for w in wins: rank.append((0 if w["state"] == "clear" else 1, longest(wake & free, w["i"], w["j"]), int(wake[w["i"]:w["j"]].sum())))
for (t1, g1, u1), (t2, g2, u2), w in zip(rank, rank[1:], wins[1:]):
    if t1 > t2: wrong(f"a clear window after a shaded one: {w['raw']}")
    if t1 != t2 or abs(g1 - need) <= TOL or abs(g2 - need) <= TOL: continue
    k1, k2 = g1 >= need, g2 >= need
    if k2 > k1: wrong(f"goes to a free benefic but stands after one that does not: {w['raw']}")
    if k1 == k2 and u2 > u1 + 2 * TOL: wrong(f"more waking time than the one before it: {w['raw']}")

part = sum(w["state"] == "partly shaded" for w in wins); joined = sum(any(l.startswith(("continues ", "follows ")) for l in w["lines"]) for w in wins)
print(f"{sys.argv[2]}: {first}..{last} {name}, {' · '.join(asked)}\n  {len(wins)} windows against {found} stretches that fit; {joined} say how they go on, {part} partly shaded; {told} aspects to a struck or shaded benefic told, {plain} to a free one; wrong: {bad}")
sys.exit(1 if bad else 0)
