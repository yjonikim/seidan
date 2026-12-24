#!/usr/bin/env python3
"""Independent check of the day and month hour counts of elect.js: recomputes, with Python's zoneinfo, the
clear / shaded hours of every local day from the raw intervals in a --json file, and the month totals printed
in the text. python3 -I review/elect_days_ref.py out.json out.txt"""
import json, sys, re, datetime as dt
from zoneinfo import ZoneInfo
J = json.load(open(sys.argv[1])); txt = open(sys.argv[2]).read() if len(sys.argv) > 2 else ""
R = J["rules"]; tzname = J["range"]["tz"]
if tzname.startswith("UTC"):
    m = re.match(r"UTC([+-])(\d+)(?::(\d+))?", tzname); tz = dt.timezone((1 if m[1] == "+" else -1) * dt.timedelta(hours=int(m[2]), minutes=int(m[3] or 0)))
else: tz = ZoneInfo(tzname)
U = dt.timezone.utc
def p(s): return dt.datetime.strptime(s, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=U).timestamp()
def local(y, mo, d, h=0):
    """first instant whose wall clock reads this, or the instant the clocks jump over it"""
    base = dt.datetime(y, mo, d) + dt.timedelta(hours=h); c = []
    for fold in (0, 1):
        x = base.replace(tzinfo=tz, fold=fold); u = x.astimezone(U)
        if u.astimezone(tz).replace(tzinfo=None) == base: c.append(u.timestamp())
    if c: return min(c)
    a = base.replace(tzinfo=tz, fold=0).astimezone(U).timestamp(); b = base.replace(tzinfo=tz, fold=1).astimezone(U).timestamp(); lo, hi = min(a, b) - 86400, max(a, b) + 86400
    off = lambda t: dt.datetime.fromtimestamp(t, tz).utcoffset()
    o = off(lo)
    while hi - lo > 1:
        mid = (lo + hi) // 2
        if off(mid) == o: lo = mid
        else: hi = mid
    return hi
def ov(a, b, c, d): return max(0, min(b, d) - max(a, c))
def tiers(items, t0, t1):
    ev = sorted({t0, t1, *[min(max(p(x["start"]), t0), t1) for x in items], *[min(max(p(x["end"]), t0), t1) for x in items]})
    S = [(p(x["start"]), p(x["end"])) for x in items if x["kind"] == "strike"]; H = [(p(x["start"]), p(x["end"])) for x in items if x["kind"] == "shade"]
    out = []
    for a, b in zip(ev, ev[1:]):
        m = (a + b) / 2; out.append((a, b, 2 if any(s <= m < e for s, e in S) else 1 if any(s <= m < e for s, e in H) else 0))
    return out
t0, t1 = p(J["range"]["start"]), p(J["range"]["end"]); bad = 0; n = 0
lists = dict(J["strips"]); lists["Pool"] = [x for s in J["pool"] for x in J["strips"].get(s, [])]
month = {}
for s, items in lists.items():
    T = tiers(items, t0, t1)
    for i, date in enumerate(J["days"]["dates"]):
        y, mo, d = map(int, date.split("-")); nx = dt.date(y, mo, d) + dt.timedelta(days=1)
        a, b = local(y, mo, d), local(nx.year, nx.month, nx.day)
        w0 = local(y, mo, d, R["wakeFrom"]); w1 = local(nx.year, nx.month, nx.day) if R["wakeTo"] == 24 else local(y, mo, d, R["wakeTo"])
        ca = sum(ov(x, y_, w0, w1) for x, y_, k in T if k == 0); sa = sum(ov(x, y_, w0, w1) for x, y_, k in T if k == 1)
        cn = sum(ov(x, y_, a, b) for x, y_, k in T if k == 0) - ca; sn = sum(ov(x, y_, a, b) for x, y_, k in T if k == 1) - sa
        M = month.setdefault((s, date[:7]), [0, 0, 0]); M[0] += ca + cn; M[1] += ca; M[2] += sa + sn
        for name, mine in (("clearAwake", ca), ("shadedAwake", sa), ("clearNight", cn)):
            got = J["days"][name][s][i]; n += 1
            if abs(got - mine / 3600) > 0.011:
                bad += 1
                if bad < 12: print(f"DAY DIFF {s} {date} {name}: json {got} mine {mine/3600:.2f}  (day is {(b-a)/3600:g} h, waking {(w1-w0)/3600:g} h)")
# month rows of the text
MO = "January February March April May June July August September October November December".split(); cur = None; rows = 0
for line in txt.split("\n"):
    m = re.match(r"^([A-Z]+) (\d{4})\s", line)
    if m and m[1].title() in MO: cur = f"{m[2]}-{MO.index(m[1].title())+1:02d}"; continue
    m = re.match(r"^(\S+)(?: \*)?\s+(\d+) h\s+(\d+) h\s+(\d+) h", line)
    if m and cur:
        s = "Pool" if m[1] == "POOL" else m[1]
        if (s, cur) in month:
            rows += 1; mine = [int(x / 3600 + 1e-6) for x in month[(s, cur)]]; got = [int(m[2]), int(m[3]), int(m[4])]
            if mine != got: bad += 1; print(f"MONTH DIFF {cur} {s}: text {got} mine {mine}")
print(f"{sys.argv[1]} [{tzname}]: {n} day figures, {rows} month rows checked, {bad} differ")
sys.exit(1 if bad else 0)
