#!/usr/bin/env python3
"""review/calendar_sweep.py -- how good are the calendar libraries under seidan's BaZi and ZWDS?
  1. solar-term instants: lunar-javascript against pyswisseph (Sun's apparent longitude at multiples of 15 deg).
     A birth closer to a 節 than this difference can get a different month (or year) pillar.
  2. lunar dates: lunar-javascript and iztro against review/cn_ref.py's from-scratch calendar (true new moons and
     zhongqi, UTC+8 days), on random civil dates."""
import json, os, random, subprocess, sys, collections
import swisseph as swe
from astro_ref import *
import cn_ref
HERE = os.path.dirname(os.path.abspath(__file__))
years = list(range(1583, 1900, 13)) + list(range(1900, 2101, 3)) + list(range(2110, 3000, 37))
rnd = random.Random(7)
dates = [[rnd.randint(1900, 2100), rnd.randint(1, 12), rnd.randint(1, 28)] for _ in range(4000)] + [[rnd.randint(1583, 1899), rnd.randint(1, 12), rnd.randint(1, 28)] for _ in range(1500)] + [[rnd.randint(2101, 2999), rnd.randint(1, 12), rnd.randint(1, 28)] for _ in range(500)]
r = subprocess.run(["node", os.path.join(HERE, "calendar_sweep.js"), json.dumps(years)], input=json.dumps(dates), capture_output=True, text=True)
if r.returncode: sys.exit(r.stderr[-800:])
out = json.loads(r.stdout)
NAMES = ["春分","清明","谷雨","立夏","小满","芒种","夏至","小暑","大暑","立秋","处暑","白露","秋分","寒露","霜降","立冬","小雪","大雪","冬至","小寒","大寒","立春","雨水","惊蛰"]
ALIAS = {"DONG_ZHI": "冬至", "XIAO_HAN": "小寒", "DA_HAN": "大寒", "LI_CHUN": "立春", "YU_SHUI": "雨水", "JING_ZHE": "惊蛰", "DA_XUE": "大雪"}
era = lambda y: "1583-1899" if y < 1900 else "1900-2100" if y <= 2100 else "2101-2999"
stats = collections.defaultdict(list)
for y, name, Y, M, D, h, mi, s in out["terms"]:
    nm = ALIAS.get(name, name)
    if nm not in NAMES: continue
    target = NAMES.index(nm) * 15.0
    jd_lib = swe.julday(Y, M, D, h + mi / 60.0 + s / 3600.0) - 8 / 24.0
    jd_ref = sun_term(jd_lib, target)
    stats[era(Y)].append(((jd_lib - jd_ref) * 1440, Y, nm))
print("1. solar-term instants, lunar-javascript minus pyswisseph (minutes)")
for e in sorted(stats):
    v = stats[e]; a = sorted(abs(x[0]) for x in v); w = max(v, key=lambda x: abs(x[0]))
    print("   %-10s n=%4d  median |d| %6.2f   95%% %6.2f   max %+7.2f (%d %s)" % (e, len(v), a[len(a) // 2], a[int(len(a) * .95)], w[0], w[1], w[2]))
print("2. lunar dates on random civil dates: library vs from-scratch astronomical calendar")
bad = collections.defaultdict(list); n = collections.Counter(); izbad = []
for (y, m, d), (lj, iz) in zip(dates, out["lun"]):
    ref = list(cn_ref.lunar_date(y, m, d)[:4]); n[era(y)] += 1
    if lj != ref: bad[era(y)].append(((y, m, d), lj, ref))
    if iz != lj: izbad.append(((y, m, d), iz, lj))
for e in sorted(n):
    print("   %-10s %4d dates, lunar-javascript differs on %d" % (e, n[e], len(bad[e])))
    for b in bad[e][:6]: print("        %s  library %s | astronomical %s" % b)
print("   iztro vs lunar-javascript: %d differences" % len(izbad))
for b in izbad[:5]: print("        %s iztro %s | lunar-javascript %s" % b)
