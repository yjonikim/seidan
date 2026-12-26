#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
tests-dlr.py — standalone audit tests for dlr.py (stdlib only).

    python3 tests-dlr.py          # exit 0 = all pass, 1 = failures

Sections
  1. calendar: day pillar vs an independent JDN formula; hour branch incl.
     子-hour / midnight / zishi handling; true solar time vs an independent
     equation-of-time approximation; xun voids.
  2. sun / yue jiang: engine solar longitude vs an independent low-precision
     formula, and yue jiang at 中气 boundary dates.
  3. exhaustive sweep: 60 days x 12 hour branches x 12 yue jiang = 8640
     boards (720 day x plate-offset structures) against an independent
     re-implementation of the header's conventions (nine course methods,
     generals, voids) plus structural invariants.
  4. hand-derived boards (derivations written out in comments).
  5. argument handling: every bad-argument path = one-line error on stderr,
     nonzero exit, no traceback; --birth accepts YYYY or YYYY-MM-DD.
  6. date line: places whose clock keeps the other side's date, the 20-hour
     edge, clocks of some other zone, and a sweep against a reference that
     finds the date without the engine's rule.
  7. golden/dlr.json: transmissions and solar instants from outside.
"""

import sys, os, json, math, datetime, subprocess, collections

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import dlr  # noqa: E402

FAILS = []
TIES = collections.Counter()   # 涉害 tie shapes seen by the reference
NCHECK = [0]

def check(name, cond, detail=""):
    NCHECK[0] += 1
    if not cond:
        FAILS.append("%s %s" % (name, detail))
        if len(FAILS) <= 40:
            print("  FAIL", name, detail)

# ---------------------------------------------------------------- refs ---

WOOD, FIRE, EARTH, METAL, WATER = range(5)
STEM_E = [WOOD, WOOD, FIRE, FIRE, EARTH, EARTH, METAL, METAL, WATER, WATER]
BR_E = [WATER, EARTH, WOOD, WOOD, EARTH, FIRE, FIRE, EARTH, METAL, METAL, EARTH, WATER]
# a controls b (written out, not via modular arithmetic)
CONTROLS = {(WOOD, EARTH), (EARTH, WATER), (WATER, FIRE), (FIRE, METAL), (METAL, WOOD)}
def strikes(a, b): return (a, b) in CONTROLS

# 寄宫: 甲寅 乙辰 丙戊巳 丁己未 庚申 辛戌 壬亥 癸丑
LODGE = [2, 4, 5, 7, 5, 7, 8, 10, 11, 1]
# 刑: 子卯 / 寅巳申 / 丑戌未 / 辰午酉亥 self
XING_R = {0: 3, 3: 0, 2: 5, 5: 8, 8: 2, 1: 10, 10: 7, 7: 1, 4: 4, 6: 6, 9: 9, 11: 11}
# 驿马: 申子辰→寅, 寅午戌→申, 巳酉丑→亥, 亥卯未→巳
YIMA_R = {}
for grp, horse in (((8, 0, 4), 2), ((2, 6, 10), 8), ((5, 9, 1), 11), ((11, 3, 7), 5)):
    for g in grp: YIMA_R[g] = horse
# 五合: 甲己 乙庚 丙辛 丁壬 戊癸
COMB_R = {0: 5, 5: 0, 1: 6, 6: 1, 2: 7, 7: 2, 3: 8, 8: 3, 4: 9, 9: 4}
MENG_R, ZHONG_R = {2, 5, 8, 11}, {0, 3, 6, 9}
GUI_B_DAY = [7, 8, 9, 11, 1, 0, 1, 2, 3, 5]   # header scheme b
GUI_A_DAY = [1, 0, 11, 11, 1, 0, 1, 6, 5, 5]  # header scheme a
# night = mirror pair: 子↔申? no — the classical pairing 丑↔未, 子↔申, 亥↔酉, 寅↔午, 卯↔巳
MIRROR = {1: 7, 7: 1, 0: 8, 8: 0, 11: 9, 9: 11, 2: 6, 6: 2, 3: 5, 5: 3}

def jdn(y, m, d):
    """Fliegel & Van Flandern (proleptic Gregorian)."""
    a = (14 - m) // 12
    yy = y + 4800 - a
    mm = m + 12 * a - 3
    return d + (153 * mm + 2) // 5 + 365 * yy + yy // 4 - yy // 100 + yy // 400 - 32045

def ref_day_index(dt):
    # 1949-10-01 (JDN 2433191) is 甲子 → index = (JDN + 49) mod 60
    return (jdn(dt.year, dt.month, dt.day) + 49) % 60

def ref_sun_lon(dt_utc):
    """Astronomical Almanac low-precision formula (~0.01° 1950-2050)."""
    j = jdn(dt_utc.year, dt_utc.month, dt_utc.day) - 0.5 + \
        (dt_utc.hour + dt_utc.minute / 60 + dt_utc.second / 3600) / 24
    n = j - 2451545.0
    L = (280.460 + 0.9856474 * n) % 360
    g = math.radians((357.528 + 0.9856003 * n) % 360)
    return (L + 1.915 * math.sin(g) + 0.020 * math.sin(2 * g)) % 360

def ref_eot(dt_utc):
    """Crude textbook equation of time (minutes), good to ~1 min."""
    N = dt_utc.timetuple().tm_yday
    B = math.radians(360.0 * (N - 81) / 365.0)
    return 9.87 * math.sin(2 * B) - 7.53 * math.cos(B) - 1.5 * math.sin(B)

def ref_hour(h, m):
    # 子 = 23:00-00:59, 丑 = 01:00-02:59 ...
    return ((h * 60 + m + 60) // 120) % 12

def ref_board(di, shift, hour, scheme="b"):
    """Independent re-implementation of the header's conventions.
    Returns dict(initial, middle, final, method, gen_at_earth)."""
    s, d = di % 10, di % 12
    yang = s % 2 == 0
    jg = LODGE[s]
    H = lambda e: (e + shift) % 12
    seat = lambda x: (x - shift) % 12
    t1 = H(jg); t2 = H(t1); t3 = H(d); t4 = H(t3)
    # lesson = (top, bottom-key, bottom element, palace)
    L = [(t1, "stem", STEM_E[s], jg), (t2, t1, BR_E[t1], t1),
         (t3, d, BR_E[d], d), (t4, t3, BR_E[t3], t3)]
    uniq = []
    for l in L:                         # header: identical lessons count once
        if (l[0], l[1]) not in [(u[0], u[1]) for u in uniq]:
            uniq.append(l)
    zei = [l for l in uniq if strikes(l[2], BR_E[l[0]])]
    ke = [l for l in uniq if strikes(BR_E[l[0]], l[2])]

    def depth(x, received):
        n = 0
        p = seat(x)
        steps = (x - p) % 12
        for k in range(steps + 1):      # both ends inclusive, forward
            q = (p + k) % 12
            els = [BR_E[q]] + [STEM_E[st] for st in range(10) if LODGE[st] == q]
            for e in els:
                if received and strikes(e, BR_E[x]): n += 1
                if not received and strikes(BR_E[x], e): n += 1
        return n

    def choose(cands, received):
        tops = sorted({l[0] for l in cands})
        if len(tops) == 1:
            return tops[0], "single"
        bi = sorted({t for t in tops if t % 2 == s % 2})
        if len(bi) == 1:
            return bi[0], "biyong"
        pool = bi if bi else tops
        ds = {t: depth(t, received) for t in pool}
        mx = max(ds.values())
        tied = [t for t in pool if ds[t] == mx]
        if len(tied) == 1:
            return tied[0], "shehai"
        m = [t for t in tied if seat(t) in MENG_R]
        TIES["tied=%d meng=%d zhong=%d" % (len(tied), len(m),
             len([t for t in tied if seat(t) in ZHONG_R]))] += 1
        if len(m) == 1:
            return m[0], "shehai-meng"
        if not m:
            z = [t for t in tied if seat(t) in ZHONG_R]
            if len(z) == 1:
                return z[0], "shehai-zhong"
        return (t1 if yang else t3), "shehai-fallback"

    ini = mid = fin = None
    if shift == 0:
        method = "fuyin"
        if zei: ini = choose(zei, True)[0]
        elif ke: ini = choose(ke, False)[0]
        else: ini = t1 if yang else t3
        if XING_R[ini] == ini:
            mid = t3 if ini == t1 else (t1 if ini == t3 else (t3 if yang else t1))
        else:
            mid = XING_R[ini]
        if XING_R[mid] == mid:
            fin = (mid + 6) % 12
        else:
            fin = XING_R[mid]
            if fin == ini: fin = (mid + 6) % 12
    elif shift == 6 and not zei and not ke:
        method = "fanyin-nostrike"
        ini, mid, fin = YIMA_R[d], t3, t1
    else:
        if zei:
            ini, sub = choose(zei, True)
            method = {"single": "zhongshen", "biyong": "biyong"}.get(sub, "shehai")
        elif ke:
            ini, sub = choose(ke, False)
            method = {"single": "yuanshou", "biyong": "biyong"}.get(sub, "shehai")
        else:
            tops = []
            for t in (t2, t3, t4):
                if t not in tops: tops.append(t)
            sin = [t for t in tops if strikes(BR_E[t], STEM_E[s])]
            sout = [t for t in tops if strikes(STEM_E[s], BR_E[t])]
            if (sin or sout) and jg != d:   # 八专 days never take 遥克
                method = "yaoke"
                c = sin or sout
                b = [t for t in c if t % 2 == s % 2] or c
                if len(b) > 1:   # engine's undocumented yaoke tiebreak
                    b = [t for t in b if seat(t) in MENG_R] or \
                        [t for t in b if seat(t) in ZHONG_R] or b
                ini = b[0]
            elif jg == d:
                method = "bazhuan"
                ini = (t1 + 2) % 12 if yang else (t4 - 2) % 12
                mid = fin = t1
            elif t1 == d or t3 == jg:   # 不备: 干上神=支 or 支上神=干寄宫
                method = "bieze"
                ini = H(LODGE[COMB_R[s]]) if yang else (d + 4) % 12
                mid = fin = t1
            else:
                method = "maoxing"
                if yang: ini, mid, fin = H(9), t3, t1
                else:    ini, mid, fin = seat(9), t1, t3
        if mid is None:
            mid = H(ini); fin = H(mid)
        if shift == 6: method = "fanyin+" + method
    # generals
    day = 3 <= hour <= 8
    tbl = GUI_B_DAY if scheme == "b" else GUI_A_DAY
    gui = tbl[s] if day else MIRROR[tbl[s]]
    gs = seat(gui)
    fwd = gs in (11, 0, 1, 2, 3, 4)
    gae = {}
    for k in range(12):
        gae[(gs + (k if fwd else -k)) % 12] = k
    return dict(initial=ini, middle=mid, final=fin, method=method,
                gen_at_earth=gae, gui=gui, day=day, fwd=fwd)

METHOD_TAG = [  # engine course text → method
    ("返吟 Fanyin (Returning Hum) · 无克", "fanyin-nostrike"),
    ("伏吟", "fuyin"), ("重审", "zhongshen"), ("元首", "yuanshou"),
    ("知一", "biyong"), ("涉害", "shehai"), ("遥克", "yaoke"),
    ("昴星", "maoxing"), ("别责", "bieze"), ("八专", "bazhuan"),
]
def engine_method(course):
    pre = ""
    c = course
    if c.startswith("返吟 Fanyin (Returning Hum) · ") and "无克" not in c:
        pre = "fanyin+"; c = c[len("返吟 Fanyin (Returning Hum) · "):]
    hits = [m for tag, m in METHOD_TAG if tag in c]
    return pre + hits[0] if len(hits) == 1 else "AMBIGUOUS:%r" % course

# --------------------------------------------------------- board driver ---

BASE = datetime.date(2026, 10, 18)   # 乙丑 (index 1)
_real_sun = dlr.sun_longitude

def engine_board(di, hour, yj, scheme="b"):
    d = BASE + datetime.timedelta(days=(di - 1) % 60)
    lam = ((10 - yj) % 12) * 30 + 15.0
    dlr.sun_longitude = lambda jd: lam
    try:
        return dlr.cast(d, ((hour * 2) % 24, 30), 0.0, 0.0,
                        use_solar=False, guiren_scheme=scheme)
    finally:
        dlr.sun_longitude = _real_sun

# ============================================================ 1. calendar ===

def test_calendar():
    print("[1] calendar / hour / solar time")
    d0 = datetime.date(1700, 1, 1)
    for k in range(0, 200000, 7):
        d = d0 + datetime.timedelta(days=k)
        if dlr.day_index(d) != ref_day_index(d):
            check("day pillar", False, str(d)); break
    else:
        check("day pillar 1700-2247 (every 7th day)", True)
    # well-known anchors
    check("1949-10-01 甲子", dlr.day_index(datetime.date(1949, 10, 1)) == 0)
    check("2000-01-01 戊午", dlr.day_index(datetime.date(2000, 1, 1)) == 54)
    check("2026-10-18 乙丑", dlr.day_index(datetime.date(2026, 10, 18)) == 1)
    # hour branch, clock time, every minute of a day
    bad = 0
    for mins in range(0, 1440):
        h, m = divmod(mins, 60)
        bd = dlr.cast(datetime.date(2026, 3, 1), (h, m), 0.0, 0.0, use_solar=False)
        if bd.hour != ref_hour(h, m): bad += 1
    check("hour branch every minute (clock)", bad == 0, "%d bad" % bad)
    # 子 hour / day boundary
    a = dlr.cast(datetime.date(2026, 3, 1), (23, 30), 0.0, 0.0, use_solar=False)
    b = dlr.cast(datetime.date(2026, 3, 1), (23, 30), 0.0, 0.0, use_solar=False,
                 day_boundary="zishi")
    c = dlr.cast(datetime.date(2026, 3, 2), (0, 30), 0.0, 0.0, use_solar=False)
    di = ref_day_index(datetime.date(2026, 3, 1))
    check("23:30 is 子", a.hour == 0 and b.hour == 0 and c.hour == 0)
    check("midnight boundary keeps date at 23:30", a.di == di)
    check("zishi boundary flips at 23:00", b.di == (di + 1) % 60)
    check("00:30 next day", c.di == (di + 1) % 60)
    z = dlr.cast(datetime.date(2026, 3, 1), (22, 59), 0.0, 0.0, use_solar=False,
                 day_boundary="zishi")
    check("zishi boundary not before 23:00", z.di == di and z.hour == 11)
    # true solar time vs independent EoT (~1 min), LIC / Thousand Oaks / Seoul
    worst = 0
    for (off, lon) in ((-5, -73.94), (-8, -118.84), (9, 126.98), (0, 0.0)):
        for doy in range(0, 365, 5):
            dd = datetime.date(2026, 1, 1) + datetime.timedelta(days=doy)
            bd = dlr.cast(dd, (12, 0), float(off), lon)
            utc = datetime.datetime(dd.year, dd.month, dd.day, 12) - datetime.timedelta(hours=off)
            exp = utc + datetime.timedelta(hours=lon / 15.0, minutes=ref_eot(utc))
            worst = max(worst, abs((bd.solar - exp).total_seconds()) / 60)
    check("true solar time within 1.5 min of crude EoT", worst < 1.5, "worst %.2f min" % worst)
    # solar time drives the hour branch: Thousand Oaks 01:20 PDT → solar ≈ 00:0x → 子
    bd = dlr.cast(datetime.date(2026, 10, 18), (1, 20), -7.0, -118.8376)
    check("solar time hour branch (Thousand Oaks 01:20 PDT → 子)", bd.hour == 0
          and bd.solar.hour == 0, str(bd.solar))
    # solar date before clock date → day pillar of the solar date (midnight default)
    bd = dlr.cast(datetime.date(2026, 10, 18), (0, 30), -7.0, -118.8376)
    check("solar date rolls back across midnight", bd.solar.date() == datetime.date(2026, 10, 17)
          and bd.di == ref_day_index(datetime.date(2026, 10, 17)))
    # xun voids for all 60
    for di in range(60):
        start = di - (di % 10)          # 甲 of this xun
        v = {(start % 12 + 10) % 12, (start % 12 + 11) % 12}
        hid, voids = dlr.xun_info(di)
        if set(voids) != v or len(hid) != 10 or any(b in hid for b in v):
            check("xun voids", False, "di=%d" % di); break
    else:
        check("xun voids all 60 days", True)

# ======================================================== 2. sun / yj ===

def test_sun():
    print("[2] sun longitude / yue jiang")
    worst = 0
    t0 = datetime.datetime(1960, 1, 1)
    for k in range(0, 90 * 365, 3):
        dt = t0 + datetime.timedelta(days=k, hours=(k * 7) % 24)
        e = dlr.sun_longitude(dlr.jd_from_utc(dt))
        r = ref_sun_lon(dt)
        worst = max(worst, abs((e - r + 180) % 360 - 180))
    check("sun λ vs AA low-precision 1960-2050 < 0.03°", worst < 0.03, "worst %.4f°" % worst)
    # yue jiang by sign: Aries→戌 ... Libra→辰
    for sign in range(12):
        lam = sign * 30 + 15
        exp = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0, 11][sign]
        check("yj for sign %d" % sign, (10 - int(lam // 30)) % 12 == exp)
    # 中气 boundaries (UTC): engine yj flips between the day before and after
    cases = [  # (date of zhongqi in UTC, yj before, yj after)
        (datetime.date(2026, 3, 20), 11, 10),   # 春分 亥→戌
        (datetime.date(2026, 6, 21), 8, 7),     # 夏至 申→未
        (datetime.date(2026, 9, 23), 5, 4),     # 秋分 巳→辰
        (datetime.date(2026, 12, 21), 2, 1),    # 冬至 寅→丑
        (datetime.date(2027, 1, 20), 1, 0),     # 大寒 丑→子
    ]
    for d, before, after in cases:
        b = dlr.cast(d - datetime.timedelta(days=1), (12, 0), 0.0, 0.0, use_solar=False)
        a = dlr.cast(d + datetime.timedelta(days=1), (12, 0), 0.0, 0.0, use_solar=False)
        check("yj flip at %s" % d, (b.yj, a.yj) == (before, after), str((b.yj, a.yj)))
    # yj agrees with the reference formula on a dense grid away from boundaries
    bad = 0
    for k in range(0, 365 * 30, 1):
        dt = datetime.datetime(2000, 1, 1, 6) + datetime.timedelta(days=k)
        r = ref_sun_lon(dt)
        if abs((r % 30) - 15) > 14.9: continue
        bd = dlr.cast(dt.date(), (6, 0), 0.0, 0.0, use_solar=False)
        if bd.yj != (10 - int(r // 30)) % 12: bad += 1
    check("yj vs reference 2000-2029 daily", bad == 0, "%d bad" % bad)

# ==================================================== 3. exhaustive sweep ===

def test_sweep():
    print("[3] exhaustive sweep 60 x 12 x 12 (x2 noble schemes)")
    structures = {}
    methods = collections.Counter()
    n = 0
    for scheme in ("b", "a"):
        for di in range(60):
            for hour in range(12):
                for yj in range(12):
                    n += 1
                    try:
                        bd = engine_board(di, hour, yj, scheme)
                    except Exception as e:   # noqa
                        check("no exception", False, "%d/%d/%d %r" % (di, hour, yj, e))
                        continue
                    tag = "di=%d hour=%d yj=%d %s" % (di, hour, yj, scheme)
                    if (bd.di, bd.hour, bd.yj) != (di, hour, yj):
                        check("driver", False, tag); continue
                    shift = (yj - hour) % 12
                    tr = (bd.initial, bd.middle, bd.final)
                    if not all(isinstance(x, int) and 0 <= x < 12 for x in tr):
                        check("three transmissions", False, tag); continue
                    m = engine_method(bd.course)
                    if m.startswith("AMBIGUOUS"):
                        check("exactly one method", False, tag + " " + m)
                    key = (di, shift)
                    if key in structures and structures[key] != (tr, m):
                        check("structure determined by (day, offset)", False, tag)
                    structures[key] = (tr, m)
                    ref = ref_board(di, shift, hour, scheme)
                    if (ref["initial"], ref["middle"], ref["final"]) != tr:
                        check("transmissions vs reference", False,
                              "%s eng=%s ref=%s %s / %s" % (tag, tr, (ref["initial"],
                              ref["middle"], ref["final"]), m, ref["method"]))
                    if ref["method"] != m:
                        check("method vs reference", False,
                              "%s eng=%s ref=%s" % (tag, m, ref["method"]))
                    # generals
                    if bd.gen_at_earth != ref["gen_at_earth"] or bd.gui != ref["gui"]:
                        check("generals vs reference", False, tag)
                    if sorted(bd.gen_at_earth.values()) != list(range(12)) or \
                            bd.gen_at_earth[bd.gseat] != 0 or bd.heaven(bd.gseat) != bd.gui:
                        check("generals permutation / noble seat", False, tag)
                    if bd.gen_on(bd.gui) != 0:
                        check("noble rides its branch", False, tag)
                    # plates are a rotation
                    if sorted(bd.heaven(e) for e in range(12)) != list(range(12)) or \
                            any(bd.seat(bd.heaven(e)) != e for e in range(12)):
                        check("plate rotation", False, tag)
                    if scheme == "b":
                        methods[m] += 1
    check("8640 x2 boards swept", n == 2 * 8640, str(n))
    check("720 distinct day x offset structures", len(structures) == 720, str(len(structures)))
    per = collections.Counter()
    for (di, sh), (tr, m) in structures.items():
        per[m] += 1
    print("    method counts over 720 structures:")
    for k, v in sorted(per.items(), key=lambda kv: -kv[1]):
        print("      %4d  %s" % (v, k))
    for must in ("zhongshen", "yuanshou", "biyong", "shehai", "yaoke", "maoxing",
                 "bieze", "bazhuan", "fuyin", "fanyin-nostrike"):
        check("method reachable: " + must, per[must] > 0)
    check("fuyin = 60 structures", per["fuyin"] == 60)
    fan = sum(v for k, v in per.items() if k.startswith("fanyin"))
    check("fanyin = 60 structures", fan == 60, str(fan))
    check("fanyin without strike = 6 (丁己辛 x 丑未)", per["fanyin-nostrike"] == 6)
    # 八专 only on the five same-palace days
    for (di, sh), (tr, m) in structures.items():
        if m.endswith("bazhuan") and dlr.JIGONG[di % 10] != di % 12:
            check("bazhuan only on 八专 days", False, str(di))

# ===================================================== 4. hand-derived ===

def test_hand():
    print("[4] hand-derived boards")
    # (A) inaugural Oct 18, 2026: 乙丑 day, 未 hour, 辰 general.
    #   shift = 辰(4) - 未(7) = -3 ≡ 9.  乙 lodges 辰 → K1 = 辰+9 = 丑 over 乙:
    #   乙 wood strikes 丑 earth = lower strikes upper (贼). K2 = 丑+9 = 戌 over 丑
    #   (earth/earth). K3 = 丑+9 = 戌 over 丑 (dup of K2). K4 = 戌+9 = 未 over 戌.
    #   One 贼 → 重审, initial 丑, middle 戌 (丑+9), final 未 (戌+9).
    bd = engine_board(1, 7, 4, "a")
    check("A inaugural 丑戌未 重审", (bd.initial, bd.middle, bd.final) == (1, 10, 7)
          and "重审" in bd.course)
    # (B) 甲子 day, 子 hour, 子 general → 伏吟. 甲 lodges 寅: K1 寅/甲, K2 寅/寅,
    #   K3 子/子, K4 子/子; no strike. Yang day → 自任: initial 干上 寅;
    #   寅 刑 巳 → middle 巳; 巳 刑 申 → final 申.
    bd = engine_board(0, 0, 0)
    check("B 甲子 伏吟 寅巳申", (bd.initial, bd.middle, bd.final) == (2, 5, 8)
          and "伏吟" in bd.course)
    # (C) 乙丑 伏吟: K1 辰/乙 — 乙 wood strikes 辰 = 贼 → initial 辰 (self-刑)
    #   → middle = 支上 丑; 丑 刑 戌 → final 戌.
    bd = engine_board(1, 0, 0)
    check("C 乙丑 伏吟 辰丑戌", (bd.initial, bd.middle, bd.final) == (4, 1, 10))
    # (D) 甲子 伏吟 variant: 癸卯 day (di 39) 伏吟. 癸 lodges 丑: K1 丑/癸 —
    #   丑 earth strikes 癸 water = 克 → initial 丑; 丑刑戌 → 戌; 戌刑未 → 未.
    bd = engine_board(39, 0, 0)
    check("D 癸卯 伏吟 丑戌未", (bd.initial, bd.middle, bd.final) == (1, 10, 7))
    # (E) 丁丑 返吟 (shift 6) no strike: 丁 lodges 未 → K1 丑/丁 (fire→earth,
    #   generates), K2 未/丑, K3 未/丑, K4 丑/未 — earth over earth, no strike.
    #   井栏射: initial = 丑's 驿马 亥, middle = 支上 未, final = 干上 丑.
    bd = engine_board(13, 0, 6)
    check("E 丁丑 返吟 亥未丑", (bd.initial, bd.middle, bd.final) == (11, 7, 1)
          and "无克" in bd.course)
    # (F) 丁未 day (di 43), shift 3 (e.g. 子 hour, 卯 general): 丁 lodges 未 = 支
    #   → 八专 day. K1 戌/丁 (fire gen earth), K2 丑/戌, K3 戌/未, K4 丑/戌 —
    #   no strike; tops 戌丑 earth vs 丁 fire: no distant strike either.
    #   Yin day: count back three from K4 top 丑: 丑,子,亥 → initial 亥;
    #   middle = final = 干上 戌.
    bd = engine_board(43, 0, 3)
    check("F 丁未 八专 亥戌戌", (bd.initial, bd.middle, bd.final) == (11, 10, 10)
          and "八专" in bd.course, bd.course)
    # (G) 庚申 day (di 56), shift 1 (子 hour, 丑 general): 庚 lodges 申 = 支
    #   → 八专 day. K1 = 酉 over 庚 (metal peer), K2 = 戌 over 酉 (earth gen
    #   metal), K3 = 酉 over 申, K4 = 戌 over 酉 — no strike; tops 酉/戌 vs 庚
    #   metal: no distant strike. Yang day: count forward three from 干上 酉:
    #   酉,戌,亥 → initial 亥; middle = final = 干上 酉.
    bd = engine_board(56, 0, 1)
    check("G 庚申 八专 亥酉酉", (bd.initial, bd.middle, bd.final) == (11, 9, 9)
          and "八专" in bd.course, bd.course)
    # (G2) 庚申 day (di 56), shift 3 (亥 over the stem; the Dec 12, 2026
    #   9:06 PM board). K1 亥/庚, K2 寅/亥, K3 亥/申, K4 寅/亥 — no direct
    #   strike. 庚 metal strikes 寅 wood from afar, but 八专 days do not take
    #   遥克: yang day, count forward three from 干上 亥: 亥,子,丑 → initial 丑;
    #   middle = final = 干上 亥. (The engine used to give 遥克 寅巳申 here.)
    bd = engine_board(56, 0, 3)
    check("G2 庚申 八专 丑亥亥 (not 遥克)", (bd.initial, bd.middle, bd.final) == (1, 11, 11)
          and "八专" in bd.course and "遥克" not in bd.course, bd.course)
    # (L) 别责 via 支上神 = 干寄宫 (the K1 == K4 form of 不备): 戊辰 (di 4),
    #   shift 1. 戊 lodges 巳. K1 = 午 over 戊 (fire gen earth), K2 = 未 over 午,
    #   K3 = 巳 over 辰, K4 = 午 over 巳 — K4 is K1 again (午 over the 巳 palace)
    #   → three lessons. No strike; tops 未/巳/午 vs 戊 earth: no distant
    #   strike. Yang 别责: 戊 combines 癸, 癸 lodges 丑, heaven over 丑 = 寅 →
    #   initial 寅; middle = final = 干上 午.  (Pre-audit engine: 昴星 戌巳午.)
    bd = engine_board(4, 0, 1)
    check("L 戊辰 别责 寅午午", (bd.initial, bd.middle, bd.final) == (2, 6, 6)
          and "别责" in bd.course, bd.course)
    # (M) 涉害 with the depth winner appearing in two lessons: 己卯 (di 15),
    #   shift 4. 己 lodges 未. K1 = 亥 over 己 (earth strikes water = 贼),
    #   K2 = 卯 over 亥, K3 = 未 over 卯 (贼), K4 = 亥 over 未 (贼). Candidates
    #   亥, 未 — both yin = both 比 → 涉害. 亥 seat 未, walk 未→亥 (未申酉戌亥):
    #   earth 未 (+己丁 lodged: 己 earth strikes 亥, 丁 fire does not),
    #   申 metal no, 酉 no, 戌 earth yes (+辛 no), 亥 no → depth 3.
    #   未 seat 卯, walk 卯→未 (卯辰巳午未): wood strikes earth: 卯 yes, 辰
    #   (乙 lodged: wood yes), 巳 (丙戊) no, 午 no, 未 (丁己) no → depth 2
    #   (卯, 乙). 亥 wins outright → initial 亥, middle 卯, final 未.
    #   (Pre-audit engine saw 亥 twice as a "tie" and fell back to 支上 未.)
    bd = engine_board(15, 0, 4)
    check("M 己卯 涉害 亥卯未", (bd.initial, bd.middle, bd.final) == (11, 3, 7)
          and "depth" in " ".join(bd.notes), bd.course)
    # (H) 别责 yang: 丙辰 day? Use 不备 via 干上神 = 支.  甲午 (di 30), 甲 lodges
    #   寅; shift 4 puts 午 over 寅 (K1 = 午, = 支) → K2 = 戌 over 午, K3 = 戌
    #   over 午 (dup), K4 = 寅 over 戌.  午 fire over 甲 wood: wood gen fire, no
    #   strike. 戌 over 午: fire gen earth, no. 寅 over 戌: wood strikes earth =
    #   上克下 → 元首 (not 别责). Check the engine agrees: initial 寅.
    bd = engine_board(30, 0, 4)
    check("H 甲午 shift4 元首 寅", bd.initial == 2 and "元首" in bd.course, bd.course)
    # (I) 昴星 yang: 甲子 shift 1 (子 hour, 丑 general).  K1 = 卯 over 甲 (peer),
    #   K2 = 辰 over 卯 — wood strikes earth = 贼!  Not 昴星.  Instead search the
    #   engine for a 昴星 yang board and verify the rule mechanically:
    #   initial = heaven over earth 酉, middle = 支上, final = 干上.
    found = 0
    for di in range(0, 60, 2):
        for sh in range(1, 12):
            bd = engine_board(di, 0, sh)
            if "昴星" in bd.course:
                found += 1
                check("I 昴星 yang rule", (bd.initial, bd.middle, bd.final) ==
                      (bd.heaven(9), bd.heaven(di % 12), bd.heaven(dlr.JIGONG[di % 10])))
    check("I some yang 昴星 boards exist", found > 0)
    # (J) 遥克 蒿矢: 戊辰 day (di 4) 子 hour 午 general? shift 6 = 返吟 — skip.
    #   壬申 day (di 8), shift 2: 壬 lodges 亥 → K1 = 丑 over 壬: earth strikes
    #   water = 克 → 元首 unless a 贼 exists.  K2 = 卯 over 丑: wood strikes earth
    #   = 克 too. K3 = 戌 over 申 (earth gen metal), K4 = 子 over 戌: 戌 strikes 子
    #   = 贼 → single 贼 → 重审 initial 子, middle 寅, final 辰.
    bd = engine_board(8, 0, 2)
    check("J 壬申 shift2 重审 子寅辰", (bd.initial, bd.middle, bd.final) == (0, 2, 4)
          and "重审" in bd.course, bd.course)
    # (K) generals: inaugural, scheme a, 乙 day noble 子, 未 hour = day.
    #   子 sits over earth 子-9 = 卯 (亥..辰 → forward): 卯 贵, 辰 蛇, 巳 雀, 午 合,
    #   未 勾, 申 龙 ... so 蛇 rides heaven(辰) = 丑 ✓ (selftest).
    bd = engine_board(1, 7, 4, "a")
    check("K inaugural noble 子 on 卯 forward", bd.gui == 0 and bd.gseat == 3 and bd.gfwd
          and bd.gen_at_earth[8] == 5)

# ==================================================== 5. argument handling ===

def run(args, env=None):
    e = dict(os.environ)
    if env: e.update(env)
    p = subprocess.run([sys.executable, os.path.join(HERE, "dlr.py")] + args,
                       capture_output=True, env=e)
    return p.returncode, p.stdout.decode("utf-8", "replace"), p.stderr.decode("utf-8", "replace")

def test_args():
    print("[5] argument handling")
    good = ["2026-10-18", "14:17", "-7", "34.17", "-118.8376"]
    bad_cases = [
        [], ["2026-10-18"], good[:4],
        ["2026-13-01"] + good[1:], ["2026-02-30"] + good[1:], ["garbage"] + good[1:],
        good[:1] + ["25:00"] + good[2:], good[:1] + ["12:61"] + good[2:],
        good[:1] + ["noon"] + good[2:], good[:2] + ["x"] + good[3:],
        good[:2] + ["-30"] + good[3:], good[:3] + ["north"] + good[4:],
        good[:4] + ["west"], good[:4] + ["-500"], good + ["extra"],
        good + ["--birth"], good + ["--birth", "abc"], good + ["--birth", "1988-02-30"],
        good + ["--birth", "1988-8"], good + ["--birth", "0"],
        good + ["--birth", "1988", "--gender", "x"],
        good + ["--gender", "f"],
        good + ["--guiren", "c"], good + ["--guiren"],
        good + ["--day-boundary", "noon"], good + ["--bogus"], good + ["--question"],
        ["0001-01-01", "00:00", "14", "0", "0"],
    ]
    for args in bad_cases:
        rc, out, err = run(args)
        lines = [l for l in err.strip().splitlines() if l.strip()]
        ok = rc != 0 and "Traceback" not in err and "Traceback" not in out and len(lines) >= 1
        if args:   # no-args prints a short usage block; others: exactly one line
            ok = ok and len(lines) == 1 and err.startswith("dlr.py: error:")
        check("bad args %r" % (args,), ok, "rc=%d err=%r" % (rc, err[:200]))
    # no args under an ASCII-only locale must not traceback either
    rc, out, err = run([], env={"PYTHONIOENCODING": "ascii", "LC_ALL": "C"})
    check("no args ASCII locale", rc != 0 and "Traceback" not in err, err[:200])
    rc, out, err = run(good, env={"PYTHONIOENCODING": "ascii", "LC_ALL": "C"})
    check("board under ASCII locale no traceback", rc == 0 and "Traceback" not in err, err[:200])
    rc, out, err = run(["--help"])
    check("--help exit 0", rc == 0 and "USAGE" in out)
    # valid: --birth year and date
    rc, out_y, err = run(good + ["--birth", "1988", "--gender", "f"])
    check("--birth YYYY ok", rc == 0 and "benming 本命 辰" in out_y and "xu-age 39" in out_y, err)
    rc, out_d, err = run(good + ["--birth", "1988-08-18", "--gender", "f"])
    check("--birth YYYY-MM-DD ok", rc == 0 and "benming 本命 辰" in out_d and "xu-age 39" in out_d, err)
    # before 立春 → previous solar year (1989-01-15 → 1988 辰)
    rc, out, err = run(good + ["--birth", "1989-01-15", "--gender", "m"])
    check("--birth before 立春 → prior year", rc == 0 and "benming 本命 辰" in out
          and "立春" in out, out[-600:] + err)
    rc, out, err = run(good + ["--birth", "1989-02-20"])
    check("--birth after 立春 → same year", rc == 0 and "benming 本命 巳" in out, err)
    # 立春 1989 fell 1989-02-04 04:27 Beijing (02-03 20:27 UTC): date is flagged
    rc, out, err = run(good + ["--birth", "1989-02-04"])
    check("--birth on 立春 date flagged", rc == 0 and "立春" in out, out[-600:])
    # byte-identical default output (golden: pre-audit engine)
    rc, out, err = run(good + ["--birth", "1988", "--gender", "f", "--guiren", "a",
                               "--question", "q"])
    check("valid run ok", rc == 0 and "Q: q" in out)
    # byte-identical output vs the pre-audit engine (sha256 prefixes recorded
    # from the original dlr.py; these boards are not touched by any fix)
    import hashlib
    golden = [
        ("2026-10-18 14:17 -7 34.17 -118.8376 --guiren a --birth 1988 --gender f", "49afa54db55e998d"),
        ("2026-11-04 23:16 -5 40.75 -73.94", "b1f39c47f7383392"),
        ("2026-11-05 01:21 -5 40.75 -73.94", "c42f49c602975161"),
        ("2026-11-07 12:54 -5 40.75 -73.94 --question q", "e06a78c2537c2db4"),
        ("2026-12-09 09:30 -5 40.75 -73.94 --no-solar --day-boundary zishi", "6539314107029c07"),
    ]
    for args, h in golden:
        p = subprocess.run([sys.executable, os.path.join(HERE, "dlr.py")] + args.split(),
                           capture_output=True)
        check("byte-identical: " + args, p.returncode == 0 and
              hashlib.sha256(p.stdout).hexdigest()[:16] == h)
    # deterministic fuzz: random argv never raises
    import random, io, contextlib
    rnd = random.Random(7)
    toks = ["2026-10-18", "14:17", "-7", "34", "-118", "--birth", "--gender", "--guiren",
            "--day-boundary", "--question", "--no-solar", "f", "m", "a", "b", "zishi",
            "1988", "1988-08-18", "nan", "inf", "9999-12-31", "23:59", "+14", "-14",
            "180", "--birth=1988", "x", "", "--", "-", "1e309", "0001-01-01", "24:00"]
    raised = 0
    for _ in range(3000):
        argv = [rnd.choice(toks) for _ in range(rnd.randint(0, 9))]
        if rnd.random() < 0.5:
            argv = ["2026-10-18", "14:17", "-7", "34", "-118"] + argv[:3]
        f = io.StringIO()
        try:
            with contextlib.redirect_stdout(f), contextlib.redirect_stderr(f):
                dlr.main(argv)
        except Exception:
            raised += 1
    check("fuzz 3000 argv: no exceptions", raised == 0, str(raised))
    rc, out, _ = run(["--selftest"])
    check("selftest passes", rc == 0 and "ALL PASS" in out)

# ========================================================= 6. date line ===

# Which calendar is the solar clock on?  Invented casts.  The expected values
# are not the engine's: solar clock by Swiss Ephemeris, day pillar by counting
# days; chart.js, given the offset twice, has the same day and hour in every row.
DATE_LINE = [  # place, date, time, UTC offset, lon, true solar, day, hour
    # west longitude on the Asian date (before the fix: a day early)
    ("Samoa", "2015-05-10", "10:00", 13, -171.76, "2015-05-10 09:36", "丙戌", "巳"),
    ("Samoa, first day on the Asian side", "2011-12-31", "10:00", 14, -171.76, "2011-12-31 08:30", "庚申", "辰"),
    ("Kiritimati", "2006-04-18", "12:00", 14, -157.4, "2006-04-18 11:30", "丁丑", "午"),
    ("Kiritimati, solar 23:xx keeps its day", "2013-02-09", "23:57", 14, -157.4, "2013-02-09 23:13", "丙午", "子"),
    ("Tonga, new year's eve", "2000-12-31", "23:50", 14, -175.2, "2000-12-31 22:06", "癸亥", "亥"),
    ("Chukotka on +11", "2011-01-15", "13:00", 11, -170.5, "2011-01-15 14:28", "庚午", "未"),
    ("Fiji, a step east of 180", "1983-05-09", "05:30", 12, -179.95, "1983-05-09 05:33", "丁酉", "卯"),
    ("Chathams, solar midnight not yet passed", "1998-12-28", "00:10", 13.75, -176.5, "1998-12-27 22:38", "戊申", "亥"),
    ("Wallis, solar midnight already passed", "2007-10-30", "23:50", 12, -176.2, "2007-10-31 00:21", "戊戌", "子"),
    # east longitude on the American date (before the fix: a day late)
    ("western Aleutians", "1990-07-08", "09:40", -9, 173.1, "1990-07-08 06:07", "甲戌", "卯"),
    ("western Aleutians, solar midnight not yet passed", "1987-07-19", "00:50", -9, 173.1, "1987-07-18 21:16", "戊辰", "亥"),
    ("Kwajalein until 1993", "1975-10-13", "12:25", -12, 167.7, "1975-10-13 11:49", "壬辰", "午"),
    ("Attu's west end, 20.5 h, the nearest real one", "2004-08-01", "12:00", -9, 172.44, "2004-08-01 08:23", "壬子", "辰"),
    # the longitude's own date: places beside the line, clocks of another zone
    ("Samoa, last day on the American side", "2011-12-29", "10:00", -10, -171.76, "2011-12-29 08:30", "戊午", "辰"),
    ("Fiji, a step west of 180", "1983-05-09", "05:30", 12, 179.95, "1983-05-09 05:33", "丁酉", "卯"),
    ("Midway", "1999-11-04", "10:30", -11, -177.4, "1999-11-04 09:56", "庚申", "巳"),
    ("Midway typed in UT", "1999-11-04", "21:30", 0, -177.4, "1999-11-04 09:56", "庚申", "巳"),
    ("Seoul typed in New York time", "1994-11-23", "19:30", -5, 127.0, "1994-11-24 09:11", "甲寅", "巳"),
    ("Sydney typed in Pacific time, 18.1 h", "2003-12-05", "17:40", -8, 151.2, "2003-12-06 11:54", "癸丑", "午"),
    ("Hawaii typed in Korean time, 19.5 h", "1997-04-10", "13:15", 9, -157.8, "1997-04-09 17:42", "辛巳", "酉"),
    # the edge: exactly 20 hours is not yet "more than 20"
    ("just under 20 h ahead", "2020-03-15", "12:00", 13, -104.9, "2020-03-14 15:51", "丙辰", "申"),
    ("20 h ahead", "2020-03-15", "12:00", 13, -105.0, "2020-03-14 15:51", "丙辰", "申"),
    ("just over 20 h ahead", "2020-03-15", "12:00", 13, -105.1, "2020-03-15 15:50", "丁巳", "申"),
    ("just under 20 h behind", "2020-03-15", "12:00", -9, 164.9, "2020-03-16 07:50", "戊午", "辰"),
    ("20 h behind", "2020-03-15", "12:00", -9, 165.0, "2020-03-16 07:51", "戊午", "辰"),
    ("just over 20 h behind", "2020-03-15", "12:00", -9, 165.1, "2020-03-15 07:51", "丁巳", "辰"),
    # the known limit (dlr.py header): the wrong day, because the offset is not the place's own
    ("limit: Los Angeles typed in New Zealand summer time, a day late", "2019-01-16", "09:00", 13, -118.25, "2019-01-16 11:57", "癸丑", "午"),
    ("limit: Samoa typed in UT, a day early", "2015-05-09", "21:00", 0, -171.76, "2015-05-09 09:36", "乙酉", "巳"),
]

def test_date_line():
    print("[6] date line")
    for name, d, t, off, lon, solar, day, hour in DATE_LINE:
        bd = dlr.cast(datetime.date(*map(int, d.split("-"))), tuple(map(int, t.split(":"))), float(off), lon)
        got = (bd.solar.strftime("%Y-%m-%d %H:%M"), dlr.STEMS[bd.dstem] + dlr.BRANCHES[bd.dbranch],
               dlr.BRANCHES[bd.hour])
        check("date line: " + name, got == (solar, day, hour), " ".join(got))
    # the command line: the solar date, the day, the noble man of that day (丙 → 酉,
    # not 乙 → 申), and the same day as the plain clock when no midnight lies between
    samoa = ["2015-05-10", "10:00", "+13", "-13.83", "-171.76"]
    rc, out, err = run(samoa)
    check("date line: Samoa printed", rc == 0 and "true solar  2015-05-10 09:36" in out
          and "day pillar  丙戌" in out and "贵人 酉 you" in out, out[:500] + err)
    rc, clock, err = run(samoa + ["--no-solar"])
    check("date line: --no-solar has the same day and prints the same solar clock",
          rc == 0 and "day pillar  丙戌" in clock and "true solar  2015-05-10 09:36" in clock, clock[:500] + err)
    # --birth counts years to the typed date's year; the day now stands in that year too
    # (new year's day on Kiritimati: 1980 → 申, xu-age 31; the solar date used to print 2009)
    rc, out, err = run(["2010-01-01", "09:00", "+14", "1.9", "-157.4", "--birth", "1980", "--gender", "f"])
    check("date line: new year's day with --birth", rc == 0 and "true solar  2010-01-01 08:27" in out
          and "day pillar  辛亥" in out and "benming 本命 申" in out and "xu-age 31" in out, out[:500] + err)
    # sweep.  The reference knows nothing of 20 hours: on the right calendar the
    # Sun's clock and the typed one are never 12 hours apart, so it takes the
    # solar time of day (crude EoT) and the date that brings the two closest.
    import random
    rnd = random.Random(1224)
    bad, n = collections.Counter(), collections.Counter()
    for k in range(6000):
        side = (1, -1, 0)[k % 3]        # Asian date in the west, American in the east, ordinary
        if side == 1:    off, lon = rnd.choice([11, 12, 12.75, 13, 13.75, 14]), rnd.uniform(-180, -157)
        elif side == -1: off, lon = rnd.choice([-12, -11, -10]), rnd.uniform(166, 180)
        else:
            lon = rnd.uniform(-180, 180)
            off = max(-12, min(14, round(lon / 15) + rnd.choice([0, 0, 1, 2, 3])))
        d = datetime.date(1900, 1, 1) + datetime.timedelta(days=rnd.randrange(55000))
        hm = (rnd.randrange(24), rnd.randrange(60))
        kw = dict(use_solar=rnd.random() < 0.8, guiren_scheme=rnd.choice("ab"),
                  day_boundary=rnd.choice(["midnight", "zishi"]))
        bd = dlr.cast(d, hm, float(off), lon, **kw)
        utc = datetime.datetime(d.year, d.month, d.day, *hm) - datetime.timedelta(hours=off)
        typed = hm[0] * 60 + hm[1]
        t = typed + ((lon / 15.0 - off) * 60 + ref_eot(utc) + 720) % 1440 - 720
        if min(t % 60, 60 - t % 60) < 3: continue      # crude EoT: stay clear of the full hour
        solar_date = d + datetime.timedelta(days=t // 1440)
        n[side] += 1; n["crossing"] += solar_date != d and side != 0
        if bd.solar.date() != solar_date: bad["date"] += 1
        on, hour = (solar_date, t % 1440 // 60) if kw["use_solar"] else (d, hm[0])
        if kw["day_boundary"] == "zishi" and hour == 23: on += datetime.timedelta(days=1)
        di = ref_day_index(on)
        if bd.di != di: bad["day"] += 1
        ref = ref_board(di, (bd.yj - bd.hour) % 12, bd.hour, kw["guiren_scheme"])
        xun = (di - di % 10) % 12
        if (bd.initial, bd.middle, bd.final) != (ref["initial"], ref["middle"], ref["final"]) or \
                bd.gen_at_earth != ref["gen_at_earth"] or bd.gui != ref["gui"] or \
                set(bd.voids) != {(xun + 10) % 12, (xun + 11) % 12}: bad["board"] += 1
        # the same instant typed in UT: the longitude's date, everything else alike
        ut = dlr.cast(utc.date(), (utc.hour, utc.minute), 0.0, lon, **kw)
        if bd.solar - ut.solar != datetime.timedelta(days=side) or (bd.yj, bd.lam) != (ut.yj, ut.lam) or \
                (kw["use_solar"] and bd.hour != ut.hour): bad["clock"] += 1
    check("date line sweep: solar date", bad["date"] == 0, "%d bad" % bad["date"])
    check("date line sweep: day pillar", bad["day"] == 0, "%d bad" % bad["day"])
    check("date line sweep: transmissions, generals, voids follow the day", bad["board"] == 0, "%d bad" % bad["board"])
    check("date line sweep: only the date moves (hour, yue jiang, solar clock as typed in UT)",
          bad["clock"] == 0, "%d bad" % bad["clock"])
    check("date line sweep covers all three kinds and midnight crossings",
          min(n[1], n[-1], n[0]) > 1500 and n["crossing"] > 100, str(dict(n)))

# ================================================= 7. golden/dlr.json ===

# Outside answers, made by golden/tools/make_dlr.py (Swiss Ephemeris instants; the
# transmissions worked a second time from the rule texts).  Never edit by hand.

def test_golden():
    print("[7] golden/dlr.json")
    with open(os.path.join(HERE, "golden", "dlr.json"), encoding="utf8") as f:
        key = json.load(f)
    bad = []
    for day, row in key["boards"].items():
        di = next(i for i in range(60) if dlr.STEMS[i % 10] + dlr.BRANCHES[i % 12] == day)
        for r, want in enumerate(row.split()):
            bd = engine_board(di, 0, r)
            got = "".join(dlr.BRANCHES[x] for x in (bd.initial, bd.middle, bd.final))
            if got != want: bad.append("%s turn %d: %s, key %s" % (day, r, got, want))
    check("720 boards: transmissions as in the key", len(key["boards"]) == 60 and not bad, "; ".join(bad[:5]))
    # the month general has not turned 3 minutes before the zhongqi and has 3 minutes after (casts are to the minute)
    bad, n = [], 0
    for y, instants in key["zhongqi"].items():
        for k, iso in enumerate(instants):
            t = datetime.datetime.strptime(iso, "%Y-%m-%dT%H:%M:%SZ")
            for mins, sign in ((-10, k - 1), (-3, k - 1), (3, k), (10, k)):
                u = t + datetime.timedelta(minutes=mins)
                n += 1
                if dlr.cast(u.date(), (u.hour, u.minute), 0.0, 0.0).yj != (10 - sign) % 12:
                    bad.append("%s %+d min" % (iso, mins))
    check("month general 3 and 10 minutes each side of %d zhongqi" % (n // 4), n > 600 and not bad,
          "%d of %d wrong: %s" % (len(bad), n, ", ".join(bad[:5])))
    off = {y: abs((dlr.lichun_utc(int(y)) - datetime.datetime.strptime(t, "%Y-%m-%dT%H:%M:%SZ")).total_seconds()) for y, t in key["lichun"].items()}
    check("立春 within 2 minutes of the Swiss Ephemeris", max(off.values()) < 120, str(off))
    rc, out, err = run(["2026-10-18", "\u00b2:17", "-7", "34", "-118"])
    check("superscript digits: one-line error", rc == 2 and "Traceback" not in err, err[:200])

# ================================================================= main ===

if __name__ == "__main__":
    test_calendar()
    test_sun()
    test_sweep()
    test_hand()
    test_args()
    test_date_line()
    test_golden()
    print()
    if FAILS:
        print("FAILED %d of %d checks" % (len(FAILS), NCHECK[0]))
        sys.exit(1)
    print("tests-dlr: ALL %d CHECKS PASS" % NCHECK[0])
    sys.exit(0)
