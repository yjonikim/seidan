#!/usr/bin/env python3
"""review/extra.py -- second batch of independent checks, printed as disagreements only:
  1. dlr.py: true solar time, hour branch, day pillar, yue jiang (from the Sun's longitude at the zhongqi),
     against review/cn_ref.py + pyswisseph, on every chart of review/charts.json
  2. chart.js --transit: the ten positions at 12:00 UT of a date
  3. chart.js --return: the solar-return instant (Sun back on its natal longitude) and the return Asc / MC"""
import json, os, re, subprocess, sys, math
from concurrent.futures import ThreadPoolExecutor
import swisseph as swe
from astro_ref import *
import cn_ref
from harness import SIGNS, DM, dm_to_lon, BODIES, fmt_lon

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
charts = json.load(open(os.path.join(HERE, "charts.json")))
off = lambda x: "%+g" % x
n = {"dlr": 0, "transit": 0, "return": 0}; diffs = []
import collections; stat = collections.defaultdict(list)

def jd_of(c):
    y, m, d = (int(x) for x in c["date"].split("-")); hh, mm = (int(x) for x in c["time"].split(":"))
    return jd_ut(y, m, d, hh, mm, c["clockoff"])

def dlr(c):
    r = subprocess.run(["python3", os.path.join(ROOT, "dlr.py"), c["date"], c["time"], off(c["clockoff"]), str(c["lat"]), str(c["lon"])], capture_output=True, text=True)
    return r.stdout, r.stderr
def cli(c, extra):
    r = subprocess.run(["node", os.path.join(ROOT, "chart.js"), c["date"], c["time"], off(c["clockoff"]), off(c["stdoff"]), str(c["lat"]), str(c["lon"]), c["gender"], "--only", "west", "--asof", "2026-12-10"] + extra, capture_output=True, text=True, cwd=ROOT)
    return r.stdout

with ThreadPoolExecutor(8) as ex: D = list(ex.map(dlr, charts))
for c, (txt, err) in zip(charts, D):
    jd = jd_of(c); B = cn_ref.ref_bazi(c, jd)
    m1 = re.search(r"true solar\s+(\d+)-(\d+)-(\d+) (\d+):(\d+)", txt); m2 = re.search(r"yue jiang 月将 = (\S)", txt)
    m3 = re.search(r"day pillar\s+(\S\S)", txt); m4 = re.search(r"hour 时: (\S)", txt)
    if not (m1 and m2 and m3 and m4): diffs.append(("dlr", c["id"], "no parse", (err or txt)[:120].replace("\n", " "), "")); continue
    n["dlr"] += 4
    tst = int(m1.group(4)) * 60 + int(m1.group(5)); d = (tst - B["tst_min"] + 720) % 1440 - 720
    stat["dlr true solar time, dlr (printed minute) minus reference, minutes"].append(d)
    if abs(d) > 2.0: diffs.append(("dlr", c["id"], "true solar time", m1.group(0), "%02d:%05.2f" % (B["tst_min"] // 60, B["tst_min"] % 60)))
    hh = int(B["tst_min"] // 60); hb = cn_ref.BRANCHES[((hh + 1) // 2) % 12]
    if m4.group(1) != hb and B["hour_edge_min"] > 1.0: diffs.append(("dlr", c["id"], "hour branch", m4.group(1), hb))
    yj = cn_ref.BRANCHES[(10 - int(sun_lon(jd) // 30)) % 12]
    if m2.group(1) != yj and min(sun_lon(jd) % 30, 30 - sun_lon(jd) % 30) * 3600 > 10: diffs.append(("dlr", c["id"], "yue jiang", m2.group(1), yj))
    if m3.group(1) != B["pillars"][2] and B["hour_edge_min"] > 1.0:
        nxt = cn_ref.gz(next(i for i in range(60) if cn_ref.gz(i) == B["pillars"][2]) + 1)
        note = "(dlr rolls the day at 23:00; chart.js keeps it: both documented)" if hh == 23 and m3.group(1) == nxt else ""
        diffs.append(("dlr" if not note else "dlr-convention", c["id"], "day pillar", m3.group(1), B["pillars"][2] + " " + note))

sub = charts[:1] + charts[1::6]
def tr_ret(c):
    return cli(c, ["--transit", "2031-05-17", "--return", "2033"])
with ThreadPoolExecutor(8) as ex: T = list(ex.map(tr_ret, sub))
jt = swe.julday(2031, 5, 17, 12.0)
for c, txt in zip(sub, T):
    for name, b in BODIES:
        m = re.search(r"t%s\s+%s" % (name, DM), txt); n["transit"] += 1
        if not m: diffs.append(("transit", c["id"], name, "missing", "")); continue
        got = dm_to_lon(*m.group(1, 2, 3)); ref = lon(jt, b)[0]
        if abs(sdiff(got, ref)) * 60 > 1.0: diffs.append(("transit", c["id"], name, fmt_lon(got), fmt_lon(ref)))
    m = re.search(r"Solar return 2033: (\d+)-(\d+)-(\d+) (\d+):(\d+) UT", txt); n["return"] += 3
    if not m: diffs.append(("return", c["id"], "instant", "missing", txt[-200:])); continue
    jd = jd_of(c); natal = sun_lon(jd)
    g = [int(x) for x in m.groups()]; jr = swe.julday(g[0], g[1], g[2], g[3] + g[4] / 60.0)
    ref = sun_term(swe.julday(2033, int(c["date"][5:7]), min(28, int(c["date"][8:10])), 12.0), natal)
    stat["solar return instant, seidan (printed minute) minus reference, minutes"].append((jr - ref) * 1440)
    if abs(jr - ref) * 1440 > 1.5: diffs.append(("return", c["id"], "instant (min)", "%s" % m.group(0), "ref %+.1f min" % ((ref - jr) * 1440)))
    m2 = re.search(r"Return Asc " + DM + r".*?MC " + DM, txt)
    cusps, ascmc = swe.houses_ex(ref, c["lat"], c["lon"], b"O", EPH)
    if m2:
        # the Asc moves about 1 arcmin in 4 s of time, and the printed instant is rounded to the minute: compare at the reference instant with a matching allowance
        for lab, got, r in [("Asc", dm_to_lon(*m2.group(1, 2, 3)), ascmc[0]), ("MC", dm_to_lon(*m2.group(4, 5, 6)), ascmc[1])]:
            stat["solar return %s, seidan minus reference at the reference's own instant, arcmin%s" % (lab, " (|lat| < 60)" if abs(c["lat"]) < 60 else " (|lat| >= 60)")].append(sdiff(got, r) * 60)
            # 1 arcsec of Sun = 24 s of time = 6 arcmin of MC: the two Suns differ by 1-2 arcsec, so the angles may differ by about 15 arcmin
            if abs(sdiff(got, r)) * 60 > (20.0 if abs(c["lat"]) < 60 else 90.0) and "2100" not in c["date"] and c["date"] < "2101": diffs.append(("return", c["id"], "return " + lab, fmt_lon(got), fmt_lon(r)))
    else: diffs.append(("return", c["id"], "angles", "missing", ""))

print("compared:", n, " charts: dlr %d, transit/return %d" % (len(charts), len(sub)))
for d in diffs: print("DIFF %-15s %-20s %-18s seidan=%s | ref=%s" % d)
if not diffs: print("no disagreements")
for k, v in sorted(stat.items()): print("  %-90s n=%3d  min %+7.2f  max %+7.2f" % (k, len(v), min(v), max(v)))
