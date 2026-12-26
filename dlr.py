#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
dlr.py — Da Liu Ren (大六壬) board caster · seidan toolkit
===========================================================

Casts a full DLR board from a moment: day pillar + xun voids, hour branch
(true solar time by default), yue jiang (月将) from solar longitude,
heaven/earth plates, four lessons (四课), course-type cascade (课体),
three transmissions (三传) with hidden stems (遁干) and the twelve
generals (十二天将), plus optional benming/xingnian (本命/行年) overlays.

Pure Python 3, stdlib only. No ephemeris files needed: the built-in solar
longitude is good to ~0.01°, and beside a 30° edge, where the yue jiang
changes, a finer one takes over (the instant is then right to a minute or so).

USAGE
    python3 dlr.py YYYY-MM-DD HH:MM UTC_OFFSET LAT LON [options]

    UTC_OFFSET = the CLOCK offset in effect (PDT = -7, EDT = -4, KST = +9)
                 at the place itself: beside the date line it also tells the
                 date (see "Date line" below)
    LAT        = accepted for signature parity with chart.js (unused)
    LON        = east-positive degrees (LIC ≈ -73.95, Thousand Oaks ≈ -118.84)

OPTIONS
    --birth YYYY        birth year → benming (本命, birth-year branch);
    --birth YYYY-MM-DD  a full date is moved to the previous year if it falls
                        before 立春 (taken as midday at the cast's clock
                        offset; dates within ~1.5 days of 立春 are flagged)
    --gender f|m        with --birth, computes xingnian (行年):
                        m: starts 寅 at xu-age 1, counts forward
                        f: starts 申 at xu-age 1, counts backward
    --no-solar          use clock time for the hour branch (default: true
                        solar time = clock + longitude offset + equation
                        of time; both times are always printed)
    --guiren a|b        noble-man day/night table (default b):
                        b: day 甲未 乙申 丙酉 丁亥 戊丑 己子 庚丑 辛寅 壬卯 癸巳
                           (house table since the Nov 7, 2026 ruling;
                           night = mirror pair)
                        a: day 甲丑 乙子 丙亥 丁亥 戊丑 己子 庚丑 辛午 壬巳 癸巳
                           (the other school; used by the inaugural
                           Oct 18, 2026 cast, kept for replaying it)
    --day-boundary midnight|zishi
                        when the day pillar flips (default midnight;
                        zishi flips at 23:00 local)
    --question "..."    echo the question onto the printout
    --selftest          validate the engine against the Oct 18, 2026
                        inaugural board and exit
    --help              print this text
    Bad arguments → one-line "dlr.py: error: ..." on stderr, exit 2.

CONVENTIONS / SCHOOLS (documented so future instances don't re-litigate)
    · Day pillar: the date of the true solar clock (of the plain clock under
      --no-solar). It turns when that clock passes midnight: 00:20 by the wall
      clock can still be the evening before, and 23:xx keeps its day, as in
      seidan's BaZi. --day-boundary zishi turns it at 23:00, as its ZWDS does.
    · Date line: a longitude tells the solar time of day but not the date.
      The date is the longitude's own, UNLESS UTC_OFFSET is more than 20 hours
      from the longitude's own time (LON/15): then it is the date on the other
      side of the line, the one the place's clock keeps. In west longitude on
      the Asian date: Samoa since the end of 2011, Tonga, Kiritimati, the
      Chathams, eastern Chukotka, Fiji's islands east of 180°. In east
      longitude on the American one: the western Aleutians, Kwajalein from
      1969 to 1993. Their clocks are 20.5 to 26 hours off, all others about 4
      at most (tz database). Only the date moves; solar clock time, hour
      branch and yue jiang do not. Same rule as dateLineDays in
      core-chinese.js, which has two offsets and wants both to show the gap.
      (Fixed Dec 24, 2026; before that those places were cast on the day
      before, the Aleutians and Kwajalein on the day after.)
    · Its limit: the one offset is all there is to go by, so type the one in
      force at the place. In a clock more than 20 hours away any place is read
      as a date-line place (Los Angeles in New Zealand summer time, +13, lands
      a day late); in a nearer clock a date-line place is dated by longitude
      (Samoa in UT, a day early).
    · Yue jiang by solar longitude (zhongqi boundaries): sun-in-Libra → 辰, etc.
      It turns at the zhongqi instant itself, to about a minute. (Fixed Dec 26,
      2026; before that the change could come up to 13 minutes early or late.)
    · Day/night for the noble man: hour branch 卯–申 = day, 酉–寅 = night.
    · Guiren rotation: seat on earth plate 亥..辰 → forward, 巳..戌 → reverse.
    · Duplicate lessons are deduped before strike-counting (不备 counts once);
      striking lessons that share a top branch count as one candidate.
    · No-strike cascade counts lessons by palace (the day stem sits in its
      lodging branch): stem & branch share a palace → 八专; 干上神 = 支 or
      支上神 = 干寄宫 → 不备 → 别责; otherwise 昴星.
    · 八专 days skip 遥克: on 甲寅 丁未 己未 庚申 癸丑 a board with no direct
      strike is 八专 even if a distant strike exists (fixed Dec 12, 2026;
      before that the engine wrongly tried 遥克 first on those days).
    · She-hai depth: from the candidate's earth-plate seat, step FORWARD to
      its home branch (both ends inclusive), counting branch qi + lodged
      stems (寄宫干) that strike it (for zei) / that it strikes (for ke).
      Ties → seat on a meng branch (寅申巳亥) wins, then zhong (子午卯酉),
      then yang-day takes the stem-top lesson / yin-day the branch-top.
    · Fuyin: strike if present, else yang-day stem-top / yin-day branch-top;
      middle = xing of initial (self-xing → other top), final = xing of middle
      (self-xing → chong).
    · Fanyin with no strike: initial = day branch's yi-ma (驿马),
      middle = branch-top, final = stem-top.
    · Timing frame (the convention delivered with the first cast): the board
      answers ~90 days from the asking; the three transmissions are ordinal
      phases (not equal thirds); triggers tend to land on days matching the
      transmission branches; voids fill when the xun turns.

Reading rules live in the reader's head, not here — this prints the board
and the derivation, with EN glosses throughout (no hanzi literacy assumed).
"""

import sys, math, datetime

# ---------------------------------------------------------------- tables ---

STEMS    = "甲乙丙丁戊己庚辛壬癸"
BRANCHES = "子丑寅卯辰巳午未申酉戌亥"

STEM_PY   = ["jia","yi","bing","ding","wu","ji","geng","xin","ren","gui"]
BRANCH_PY = ["zi","chou","yin","mao","chen","si","wu","wei","shen","you","xu","hai"]
BRANCH_AN = ["Rat","Ox","Tiger","Rabbit","Dragon","Snake","Horse","Goat",
             "Monkey","Rooster","Dog","Pig"]

ELEMS = ["wood","fire","earth","metal","water"]
STEM_ELEM   = [0,0,1,1,2,2,3,3,4,4]            # by stem index
BRANCH_ELEM = [4,2,0,0,2,1,1,2,3,3,2,4]        # by branch index

def kes(a, b):      # element a strikes element b?  wood>earth>water>fire>metal>wood
    return (a - b) % 5 == 3
def gens(a, b):     # element a generates element b?
    return (b - a) % 5 == 1

JIGONG = {0:2, 1:4, 2:5, 3:7, 4:5, 5:7, 6:8, 7:10, 8:11, 9:1}   # stem → lodged branch
LODGED = {}                                                      # branch → [stems]
for s, b in JIGONG.items():
    LODGED.setdefault(b, []).append(s)

COMBINE = {0:5, 5:0, 1:6, 6:1, 2:7, 7:2, 3:8, 8:3, 4:9, 9:4}    # stem five-combines

XING  = {0:3, 3:0, 2:5, 5:8, 8:2, 1:10, 10:7, 7:1, 4:4, 6:6, 9:9, 11:11}
SELF_XING = {4, 6, 9, 11}
def chong(b): return (b + 6) % 12
YIMA = {0:2, 4:2, 8:2,  1:11, 5:11, 9:11,  2:8, 6:8, 10:8,  3:5, 7:5, 11:5}

MENG  = {2, 8, 5, 11}   # 寅申巳亥
ZHONG = {0, 6, 3, 9}    # 子午卯酉

YJ_NAME = {0:"神后 Shenhou", 1:"大吉 Daji", 2:"功曹 Gongcao", 3:"太冲 Taichong",
           4:"天罡 Tiangang", 5:"太乙 Taiyi", 6:"胜光 Shengguang", 7:"小吉 Xiaoji",
           8:"传送 Chuansong", 9:"从魁 Congkui", 10:"河魁 Hekui", 11:"登明 Dengming"}

GENERALS = [
    ("贵人","Guiren","Noble Man"),       ("螣蛇","Tengshe","Coiling Snake"),
    ("朱雀","Zhuque","Vermilion Bird"),  ("六合","Liuhe","Harmony"),
    ("勾陈","Gouchen","Hooked Array"),   ("青龙","Qinglong","Azure Dragon"),
    ("天空","Tiankong","Empty Sky"),     ("白虎","Baihu","White Tiger"),
    ("太常","Taichang","Constancy"),     ("玄武","Xuanwu","Dark Warrior"),
    ("太陰","Taiyin","Great Yin"),       ("天后","Tianhou","Celestial Empress"),
]

# guiren day/night tables, by stem index                      (see header)
GUIREN = {
    "a": {"day":   [1,0,11,11,1,0,1,6,5,5],
          "night": [7,8,9,9,7,8,7,2,3,3]},
    "b": {"day":   [7,8,9,11,1,0,1,2,3,5],
          "night": [1,0,11,9,7,8,7,6,5,3]},
}

SIX_REL = {  # relation of a branch's element to the day stem's element
    "peer":     "兄弟 Peers (same element)",
    "resource": "父母 Resource (generates the day stem)",
    "output":   "子孙 Output (the day stem generates it)",
    "wealth":   "妻财 Wealth (the day stem strikes it)",
    "officer":  "官鬼 Officer/Ghost (it strikes the day stem)",
}
def six_rel(branch, stem):
    be, se = BRANCH_ELEM[branch], STEM_ELEM[stem]
    if be == se:        return SIX_REL["peer"]
    if gens(be, se):    return SIX_REL["resource"]
    if gens(se, be):    return SIX_REL["output"]
    if kes(se, be):     return SIX_REL["wealth"]
    return SIX_REL["officer"]

def S(i):  return "%s %s" % (STEMS[i], STEM_PY[i])
def B(i):  return "%s %s (%s, %s)" % (BRANCHES[i], BRANCH_PY[i], BRANCH_AN[i], ELEMS[BRANCH_ELEM[i]])
def Bs(i): return "%s %s" % (BRANCHES[i], BRANCH_PY[i])

# ------------------------------------------------------- astronomy (sun) ---

def jd_from_utc(dt):
    y, m = dt.year, dt.month
    d = dt.day + (dt.hour + dt.minute/60 + dt.second/3600) / 24
    if m <= 2: y -= 1; m += 12
    a = y // 100
    b = 2 - a + a // 4
    return int(365.25*(y+4716)) + int(30.6001*(m+1)) + d + b - 1524.5

def sun_longitude(jd):
    T  = (jd - 2451545.0) / 36525.0
    L0 = 280.46646 + 36000.76983*T + 0.0003032*T*T
    M  = math.radians(357.52911 + 35999.05029*T - 0.0001537*T*T)
    C  = ((1.914602 - 0.004817*T - 0.000014*T*T)*math.sin(M)
          + (0.019993 - 0.000101*T)*math.sin(2*M)
          + 0.000289*math.sin(3*M))
    lam = L0 + C - 0.00569 - 0.00478*math.sin(math.radians(125.04 - 1934.136*T))
    return lam % 360.0

# Earth's heliocentric longitude, VSOP87B (Bretagnon & Francou 1988), the terms above 0.25": amplitude, phase, rate
EARTH_L0 = (
    (1.75347045673, 0, 0), (0.03341656453, 4.66925680415, 6283.0758499914), (0.00034894275, 4.62610242189, 12566.1516999828),
    (0.00003417572, 2.82886579754, 3.523118349), (0.00003497056, 2.74411783405, 5753.3848848968),
    (0.00003135899, 3.62767041756, 77713.7714681205), (0.00002676218, 4.41808345438, 7860.4193924392),
    (0.00002342691, 6.13516214446, 3930.2096962196), (0.00001273165, 2.03709657878, 529.6909650946),
    (0.00001324294, 0.74246341673, 11506.7697697936), (0.00000901854, 2.04505446477, 26.2983197998),
    (0.00001199167, 1.10962946234, 1577.3435424478), (0.00000857223, 3.50849152283, 398.1490034082),
    (0.00000779786, 1.17882681962, 5223.6939198022), (0.0000099025, 5.23268072088, 5884.9268465832),
    (0.00000753141, 2.53339052847, 5507.5532386674), (0.00000505267, 4.58292599973, 18849.2275499742),
    (0.00000492392, 4.20505711826, 775.522611324), (0.00000356672, 2.91954114478, 0.0673103028),
    (0.00000284125, 1.89869240932, 796.2980068164), (0.00000242879, 0.34481445893, 5486.777843175),
    (0.00000317087, 5.84901948512, 11790.6290886588), (0.00000271112, 0.31486255375, 10977.078804699),
    (0.00000206217, 4.80646631478, 2544.3144198834), (0.00000205478, 1.86953770281, 5573.1428014331),
    (0.00000202318, 2.45767790232, 6069.7767545534), (0.00000126225, 1.08295459501, 20.7753954924),
    (0.00000155516, 0.83306084617, 213.299095438))
EARTH_L1 = ((6283.0758499914, 0, 0), (0.00206058863, 2.67823455808, 6283.0758499914), (0.00004303419, 2.63512233481, 12566.1516999828))
# clock drift TT - UT in seconds; between the years a straight line (after about 2030 a forecast)
DELTA_T = ((1583, 115), (1600, 89), (1650, 44), (1700, 14), (1800, 19), (1870, 2), (1900, -2), (1920, 22), (1940, 24), (1960, 33),
           (1980, 51), (2000, 64), (2020, 69), (2050, 75), (2100, 93), (2200, 163), (2400, 520))

def sun_longitude_fine(jd):
    """The same longitude to about 2" (a minute or so of time, against up to a quarter of an hour for
    sun_longitude). Used where that decides something: beside a zhongqi, and for 立春."""
    y = 2000 + (jd - 2451545.0) / 365.25
    y = min(max(y, DELTA_T[0][0]), DELTA_T[-1][0])
    (y0, a), (y1, b) = next(p for p in zip(DELTA_T, DELTA_T[1:]) if y <= p[1][0])
    T = (jd - 2451545.0 + (a + (b - a) * (y - y0) / (y1 - y0)) / 86400.0) / 36525.0
    t = T / 10.0
    L = sum(A * math.cos(p + w * t) for A, p, w in EARTH_L0) + t * sum(A * math.cos(p + w * t) for A, p, w in EARTH_L1) \
        + t * t * 0.00008721859 * math.cos(1.07253635559 + 6283.0758499914 * t)
    M  = math.radians(357.52911 + 35999.05029 * T)
    om = math.radians(125.04452 - 1934.136261 * T)
    l2 = math.radians(2 * (280.4665 + 36000.7698 * T))
    m2 = math.radians(2 * (218.3165 + 481267.8813 * T))
    sec = (5029.0966 * T + 1.11161 * T * T                                       # precession to the date
           - 17.20 * math.sin(om) - 1.32 * math.sin(l2) - 0.23 * math.sin(m2) + 0.21 * math.sin(2 * om)   # nutation
           - 20.4955 * (1 + 0.0167 * math.cos(M)) - 0.09)                        # aberration; FK5 frame
    return (math.degrees(L) + 180.0 + sec / 3600.0) % 360.0

def sun_for_plate(jd):
    """sun_longitude, or beside a 30° edge (where the yue jiang changes) the fine one"""
    lam = sun_longitude(jd)
    return sun_longitude_fine(jd) if abs((lam + 15.0) % 30.0 - 15.0) < 0.02 else lam

def equation_of_time_min(jd):
    T  = (jd - 2451545.0) / 36525.0
    L0 = math.radians((280.46646 + 36000.76983*T) % 360)
    M  = math.radians(357.52911 + 35999.05029*T)
    e  = 0.016708634 - 0.000042037*T
    eps = math.radians(23.439291 - 0.0130042*T)
    y  = math.tan(eps/2)**2
    E  = (y*math.sin(2*L0) - 2*e*math.sin(M) + 4*e*y*math.sin(M)*math.cos(2*L0)
          - 0.5*y*y*math.sin(4*L0) - 1.25*e*e*math.sin(2*M))
    return math.degrees(E) * 4.0

# -------------------------------------------------------------- calendar ---

ANCHOR = (datetime.date(2026, 10, 18), 1)   # 乙丑, validated vs the Oct 18 cast

def day_index(d):
    return (ANCHOR[1] + (d - ANCHOR[0]).days) % 60

DATE_LINE_GAP = 20      # hours; real date-line clocks are 20.5-26 off, others ~4 at most

def date_line_days(utc_off, lon):
    """Days to add to the longitude's date: 1, -1 or 0 (header, "Date line")."""
    gap = utc_off - lon/15.0
    return 1 if gap > DATE_LINE_GAP else -1 if gap < -DATE_LINE_GAP else 0

def year_pillar(y):
    i = (y - 4) % 60
    return i % 10, i % 12

def xun_info(di):
    start = (di // 10) * 10
    sb = start % 12
    hidden = {}
    for i in range(10):
        hidden[(sb + i) % 12] = (start + i) % 10
    voids = ((sb + 10) % 12, (sb + 11) % 12)
    return hidden, voids

# ------------------------------------------------------------ the engine ---

class Board:
    pass

def cast(date, clock_hm, utc_off, lon, use_solar=True,
         guiren_scheme="b", day_boundary="midnight"):
    bd = Board()
    hh, mm = clock_hm
    local = datetime.datetime(date.year, date.month, date.day, hh, mm)
    utc = local - datetime.timedelta(hours=utc_off)
    jd  = jd_from_utc(utc)

    lam = sun_for_plate(jd)
    eot = equation_of_time_min(jd)
    solar = utc + datetime.timedelta(days=date_line_days(utc_off, lon),
                                     hours=lon/15.0, minutes=eot)
    used = solar if use_solar else local

    bd.local, bd.solar, bd.used, bd.eot, bd.lam = local, solar, used, eot, lam
    bd.use_solar = use_solar

    # hour branch
    h = used.hour + used.minute/60.0
    bd.hour = int(((h + 1) % 24) // 2)

    # day pillar date (23:00+ rolls forward under zishi boundary)
    pd = used.date()
    if day_boundary == "zishi" and used.hour >= 23:
        pd = pd + datetime.timedelta(days=1)
    bd.di = day_index(pd)
    bd.dstem, bd.dbranch = bd.di % 10, bd.di % 12
    bd.hidden, bd.voids = xun_info(bd.di)
    bd.yang_day = (bd.dstem % 2 == 0)

    # yue jiang & plates
    bd.yj = (10 - int(lam // 30)) % 12
    bd.shift = (bd.yj - bd.hour) % 12
    heaven = lambda e: (e + bd.shift) % 12          # heaven branch over earth e
    seat   = lambda x: (x - bd.shift) % 12          # earth seat of heaven branch x
    bd.heaven, bd.seat = heaven, seat

    # four lessons: (top heaven branch, bottom label, bottom element)
    jg = JIGONG[bd.dstem]
    k1 = (heaven(jg),        None)          # bottom = day stem
    k2 = (heaven(k1[0]),     k1[0])
    k3 = (heaven(bd.dbranch), bd.dbranch)
    k4 = (heaven(k3[0]),     k3[0])
    bd.lessons = [k1, k2, k3, k4]

    def bottom_elem(l):
        return STEM_ELEM[bd.dstem] if l[1] is None else BRANCH_ELEM[l[1]]

    # dedupe identical lessons for strike counting (不备)
    uniq, seen = [], set()
    for l in bd.lessons:
        key = (l[0], "stem" if l[1] is None else l[1])
        if key not in seen:
            seen.add(key); uniq.append(l)

    zei = [l for l in uniq if kes(bottom_elem(l), BRANCH_ELEM[l[0]])]
    ke  = [l for l in uniq if kes(BRANCH_ELEM[l[0]], bottom_elem(l))]

    bd.notes = []
    stem_parity = bd.dstem % 2

    def parity_filter(cands):
        hit = [l for l in cands if l[0] % 2 == stem_parity]
        return hit if len(hit) >= 1 else cands

    def shehai_depth(l, received):
        x = l[0]; s0 = seat(x); depth = 0; p = s0
        while True:
            victims = [("branch", BRANCH_ELEM[p])] + \
                      [("stem", STEM_ELEM[st]) for st in LODGED.get(p, [])]
            for _, e in victims:
                if received and kes(e, BRANCH_ELEM[x]): depth += 1
                if (not received) and kes(BRANCH_ELEM[x], e): depth += 1
            if p == x: break
            p = (p + 1) % 12
        return depth

    def shehai_pick(cands, received):
        depths = [(shehai_depth(l, received), l) for l in cands]
        mx = max(d for d, _ in depths)
        top = [l for d, l in depths if d == mx]
        if len(top) == 1:
            bd.notes.append("she-hai depth decided (depth %d)" % mx)
            return top[0], "涉害 Shehai (Wading Through Harm)"
        m = [l for l in top if seat(l[0]) in MENG]
        if len(m) == 1:
            bd.notes.append("she-hai tie → meng seat (见机 seeing the chance: seated on Tiger, Snake, Monkey or Pig)")
            return m[0], "涉害 Shehai · 见机 (meng-seat tiebreak)"
        # several meng seats tie → meng still outranks zhong: go to 复等
        z = [l for l in top if seat(l[0]) in ZHONG] if not m else []
        if len(z) == 1:
            bd.notes.append("she-hai tie → zhong seat (察微 noticing the small: seated on Rat, Horse, Rabbit or Rooster)")
            return z[0], "涉害 Shehai · 察微 (zhong-seat tiebreak)"
        pick = k1 if bd.yang_day else k3
        bd.notes.append("she-hai unresolved → 复等 (still equal): %s-day takes %s top"
                        % ("yang" if bd.yang_day else "yin",
                           "stem" if bd.yang_day else "branch"))
        return pick, "涉害 Shehai · 复等 (fallback)"

    def pick_from(cands, received, single_name):
        # two striking lessons with the same top branch are one candidate
        # (otherwise a depth winner appearing twice looks like a tie)
        byt = []
        for l in cands:
            if l[0] not in [c[0] for c in byt]:
                byt.append(l)
        cands = byt
        if len(cands) == 1:
            return cands[0], single_name
        filt = parity_filter(cands)
        if len(filt) == 1:
            return filt[0], "知一 Zhiyi (Knowing the One — parity pick)"
        return shehai_pick(filt, received)

    fuyin  = (bd.shift == 0)
    fanyin = (bd.shift == 6)
    initial = middle = final = None
    course = ""

    if fuyin:
        course = "伏吟 Fuyin (Hidden Hum — heaven plate sits on earth plate)"
        if zei:
            l, nm = pick_from(zei, True, "伏吟·有克 (strike present)")
            initial = l[0]
        elif ke:
            l, nm = pick_from(ke, False, "伏吟·有克 (strike present)")
            initial = l[0]
        else:
            initial = k1[0] if bd.yang_day else k3[0]
            course += " · 无克 (no strike): " + ("自任 yang-day stem-top" if bd.yang_day
                                     else "自信 yin-day branch-top")
        if initial in SELF_XING:
            if initial == k1[0]:
                middle = k3[0]
            elif initial == k3[0]:
                middle = k1[0]
            else:
                middle = k3[0] if bd.yang_day else k1[0]
            bd.notes.append("fuyin: initial self-xing → middle takes the other lesson-top")
        else:
            middle = XING[initial]
        if middle in SELF_XING or XING.get(middle) == middle:
            final = chong(middle)
            bd.notes.append("fuyin: middle self-xing → final takes its chong")
        else:
            final = XING[middle]
            if final == initial:
                final = chong(middle)
                bd.notes.append("fuyin: xing loops back → final takes chong of middle")
    elif fanyin and not zei and not ke:
        course = "返吟 Fanyin (Returning Hum) · 无克 — initial = day branch's yi-ma"
        initial = YIMA[bd.dbranch]
        middle, final = k3[0], k1[0]
    else:
        if zei:
            l, course = pick_from(zei, True,
                                  "重审 Zhongshen (Re-examination — single lower-strikes-upper)")
            initial = l[0]
        elif ke:
            l, course = pick_from(ke, False,
                                  "元首 Yuanshou (Chief — single upper-strikes-lower)")
            initial = l[0]
        else:
            tops = []
            for l in (bd.lessons[1], bd.lessons[2], bd.lessons[3]):
                if l[0] not in [t[0] for t in tops]:
                    tops.append(l)
            shoot_in  = [l for l in tops if kes(BRANCH_ELEM[l[0]], STEM_ELEM[bd.dstem])]
            shoot_out = [l for l in tops if kes(STEM_ELEM[bd.dstem], BRANCH_ELEM[l[0]])]
            # 八专 days (甲寅 丁未 己未 庚申 癸丑: the stem lodges in the day
            # branch) never take 遥克: with no direct strike they go straight
            # to 八专, even when a top strikes or is struck by the stem from
            # afar. (Teaching texts + the 720-board manual, which files
            # 庚申 day / 亥 over the stem as 八专 丑亥亥, not 遥克 寅巳申.)
            if (shoot_in or shoot_out) and jg != bd.dbranch:
                cands = shoot_in if shoot_in else shoot_out
                kind = ("蒿矢 Haoshi (Arrow — top strikes the stem from afar)"
                        if shoot_in else
                        "弹射 Tanshe (Pellet — stem strikes a top from afar)")
                filt = parity_filter(cands)
                if len(filt) > 1:
                    m = [l for l in filt if seat(l[0]) in MENG] or \
                        [l for l in filt if seat(l[0]) in ZHONG] or filt
                    filt = m
                initial = filt[0][0]
                course = "遥克 Yaoke (Distant Strike) · " + kind
            else:
                # lesson count by palace: the day stem sits in its lodging
                # branch, so K1 == K3 on 八专 days and K1 == K4 when the
                # branch-top is the stem's lodging (不备, like K2 == K3)
                if jg == bd.dbranch:
                    distinct = 2
                elif k1[0] == bd.dbranch or k3[0] == jg:
                    distinct = 3
                else:
                    distinct = 4
                if distinct == 4:
                    course = "昴星 Maoxing (Pleiades — four full lessons, no strike)"
                    if bd.yang_day:
                        initial, middle, final = heaven(9), k3[0], k1[0]
                        course += " · 虎视 yang-day (heaven over earth 酉)"
                    else:
                        initial, middle, final = seat(9), k1[0], k3[0]
                        course += " · 冬蛇掩目 yin-day (earth under heaven 酉)"
                elif distinct == 3:
                    course = "别责 Biéze (Alternate Charge — three lessons, no strike)"
                    if bd.yang_day:
                        initial = heaven(JIGONG[COMBINE[bd.dstem]])
                        course += " · yang-day: top over combining stem's lodging"
                    else:
                        initial = (bd.dbranch + 4) % 12
                        course += " · yin-day: next branch of the day branch's trine"
                    middle = final = k1[0]
                else:
                    course = "八专 Bazhuan (Eight Concentrations — stem & branch share a palace)"
                    if bd.yang_day:
                        initial = (k1[0] + 2) % 12
                        course += " · yang-day: third forward from stem-top"
                    else:
                        initial = (k4[0] - 2) % 12
                        course += " · yin-day: third backward from fourth-lesson top"
                    middle = final = k1[0]
        if middle is None:
            middle = heaven(initial)
            final  = heaven(middle)
        if fanyin:
            course = "返吟 Fanyin (Returning Hum) · " + course

    bd.initial, bd.middle, bd.final, bd.course = initial, middle, final, course

    # twelve generals
    gday = "day" if 3 <= bd.hour <= 8 else "night"
    bd.gday = gday
    gui = GUIREN[guiren_scheme][gday][bd.dstem]
    gseat = seat(gui)
    fwd = gseat in (11, 0, 1, 2, 3, 4)
    bd.gui, bd.gseat, bd.gfwd, bd.gscheme = gui, gseat, fwd, guiren_scheme
    bd.gen_at_earth = {}
    for k in range(12):
        e = (gseat + k) % 12 if fwd else (gseat - k) % 12
        bd.gen_at_earth[e] = k
    bd.gen_on = lambda x: bd.gen_at_earth[seat(x)]
    return bd

# --------------------------------------------------------------- output ---

def fmt_general(k):
    g = GENERALS[k]
    return "%s %s (%s)" % (g[0], g[1], g[2])

def transmission_line(bd, label, x):
    hs = bd.hidden.get(x)
    hid = ("hidden stem %s" % S(hs)) if hs is not None else "VOID (空亡 — no hidden stem)"
    void = "  ◦VOID◦" if x in bd.voids else ""
    return "  %-7s %-28s %s · %s\n           %s%s" % (
        label, B(x), fmt_general(bd.gen_on(x)), six_rel(x, bd.dstem), hid, void)

def pattern_notes(bd):
    t = {bd.initial, bd.middle, bd.final}
    out = []
    if t == {1, 10, 7}: out.append("三传 form the 丑戌未 three-punishment (bullying xing)")
    if t == {2, 5, 8}:  out.append("三传 form the 寅巳申 three-punishment (ungrateful xing)")
    for trine, el in (({8,0,4},"water"), ({2,6,10},"fire"), ({11,3,7},"wood"), ({5,9,1},"metal")):
        if t == trine: out.append("三传 form the %s trine (三合局)" % el)
    elems = {BRANCH_ELEM[x] for x in (bd.initial, bd.middle, bd.final)}
    if len(elems) == 1:
        out.append("all three transmissions are %s" % ELEMS[elems.pop()])
    return out

def render(bd, question=None, benming=None, xingnian=None, xingnian_note="",
           benming_note=""):
    o = []
    A = o.append
    A("=" * 64)
    A("DA LIU REN 大六壬 · seidan toolkit")
    if question: A("Q: %s" % question)
    A("-" * 64)
    A("clock  %s   true solar  %s  (EoT %+0.1f min)" % (
        bd.local.strftime("%Y-%m-%d %H:%M"), bd.solar.strftime("%Y-%m-%d %H:%M"), bd.eot))
    A("hour branch from %s time" % ("TRUE SOLAR" if bd.use_solar else "CLOCK"))
    A("sun λ %.2f° → yue jiang 月将 = %s [%s]" % (bd.lam, B(bd.yj), YJ_NAME[bd.yj]))
    A("day pillar  %s%s (%s-%s) · %s day · xun voids 空亡: %s, %s" % (
        STEMS[bd.dstem], BRANCHES[bd.dbranch], STEM_PY[bd.dstem], BRANCH_PY[bd.dbranch],
        "yang" if bd.yang_day else "yin", Bs(bd.voids[0]), Bs(bd.voids[1])))
    A("hour 时: %s · noble man rotation: %s (%s hours, scheme %s, 贵人 %s on earth %s)" % (
        Bs(bd.hour), "forward" if bd.gfwd else "reverse", bd.gday,
        bd.gscheme.upper(), Bs(bd.gui), Bs(bd.gseat)))
    A("-" * 64)
    A("PLATES (earth → heaven above it → general riding there)")
    jg = JIGONG[bd.dstem]
    for e in range(12):
        h = bd.heaven(e)
        marks = []
        if e == jg:         marks.append("◄ day-stem lodging")
        if e == bd.dbranch: marks.append("◄ day branch")
        if h in bd.voids:   marks.append("void above")
        A("  %s │ %s │ %-24s %s" % (BRANCHES[e], BRANCHES[h],
                                     fmt_general(bd.gen_at_earth[e]),
                                     " ".join(marks)))
    A("-" * 64)
    A("FOUR LESSONS 四课 (top over bottom; K1 = over the day stem)")
    labels = ["K1", "K2", "K3", "K4"]
    for i, l in enumerate(bd.lessons):
        bot = S(bd.dstem) + " (day stem)" if l[1] is None else Bs(l[1])
        be  = STEM_ELEM[bd.dstem] if l[1] is None else BRANCH_ELEM[l[1]]
        te  = BRANCH_ELEM[l[0]]
        rel = ""
        if kes(be, te): rel = "  ◄ lower strikes upper (贼)"
        elif kes(te, be): rel = "  ◄ upper strikes lower (克)"
        A("  %s: %s over %s%s" % (labels[i], Bs(l[0]), bot, rel))
    A("-" * 64)
    A("COURSE 课体: %s" % bd.course)
    for n in bd.notes: A("  · %s" % n)
    A("")
    A("THREE TRANSMISSIONS 三传")
    A(transmission_line(bd, "initial", bd.initial))
    A(transmission_line(bd, "middle",  bd.middle))
    A(transmission_line(bd, "final",   bd.final))
    pats = pattern_notes(bd)
    for p in pats: A("  ★ %s" % p)
    if benming is not None or xingnian is not None:
        A("-" * 64)
        A("YEAR-FATE OVERLAYS 年命")
        if benming is not None:
            A("  benming 本命 %s%s → topped by %s · %s" % (
                Bs(benming), benming_note, Bs(bd.heaven(benming)), fmt_general(bd.gen_at_earth[benming])))
        if xingnian is not None:
            A("  xingnian 行年 %s%s → topped by %s · %s" % (
                Bs(xingnian), xingnian_note, Bs(bd.heaven(xingnian)),
                fmt_general(bd.gen_at_earth[xingnian])))
    A("-" * 64)
    A("frame: ~90 days from the asking · transmissions are ordinal phases ·")
    A("triggers favor days matching transmission branches · voids fill at xun turn")
    A("=" * 64)
    return "\n".join(o)

# -------------------------------------------------------------- selftest ---

def selftest():
    """Validate against the inaugural Oct 18, 2026 cast (Thousand Oaks)."""
    bd = cast(datetime.date(2026, 10, 18), (14, 17), -7.0, -118.8376,
              guiren_scheme="a")   # inaugural cast predates the house table
    checks = [
        ("day pillar 乙丑",   (bd.dstem, bd.dbranch) == (1, 1)),
        ("hour 未",           bd.hour == 7),
        ("yue jiang 辰",      bd.yj == 4),
        ("voids 戌亥",        set(bd.voids) == {10, 11}),
        ("course zhongshen",  "重审" in bd.course),
        ("三传 丑戌未",        (bd.initial, bd.middle, bd.final) == (1, 10, 7)),
        ("day guiren, fwd",   bd.gday == "day" and bd.gfwd),
        ("蛇 rides 丑",        bd.gen_on(1) == 1),
        ("白虎 rides 未",      bd.gen_on(7) == 7),
        ("青龙 rides 巳",      bd.gen_on(5) == 5),
        ("太陰 rides 戌",      bd.gen_on(10) == 10),
        ("benming 辰 top 丑",  bd.heaven(4) == 1 and bd.gen_at_earth[4] == 1),
        ("xingnian 午 top 卯·六合", bd.heaven(6) == 3 and bd.gen_at_earth[6] == 3),
        ("中传 戌 is void",     bd.middle in bd.voids),
        ("hidden stems 乙丑/—/辛未",
            bd.hidden.get(1) == 1 and bd.hidden.get(10) is None and bd.hidden.get(7) == 7),
    ]
    # default (house) noble table, against three recorded LIC casts
    lic = -73.94
    n4 = cast(datetime.date(2026, 11, 4), (23, 16), -5.0, lic)
    n5 = cast(datetime.date(2026, 11, 5), (1, 21), -5.0, lic)
    n7 = cast(datetime.date(2026, 11, 7), (12, 54), -5.0, lic)
    checks += [
        ("default scheme is b",          n7.gscheme == "b"),
        ("Nov 4 壬午 night noble 巳",     (n4.dstem, n4.dbranch, n4.gday, n4.gui) == (8, 6, "night", 5)),
        ("Nov 5 癸未 night noble 卯",     (n5.dstem, n5.dbranch, n5.gday, n5.gui) == (9, 7, "night", 3)),
        ("Nov 7 乙酉 day noble 申",       (n7.dstem, n7.dbranch, n7.gday, n7.gui) == (1, 9, "day", 8)),
    ]
    # beside the date line the day is the one the place's clock keeps (invented casts)
    samoa = cast(datetime.date(2015, 5, 10), (10, 0), 13.0, -171.76)
    aleut = cast(datetime.date(1990, 7, 8), (9, 40), -9.0, 173.1)
    checks += [
        ("date line: Samoa 丙戌 巳",      (samoa.dstem, samoa.dbranch, samoa.hour) == (2, 10, 5)),
        ("date line: Aleutians 甲戌 卯",  (aleut.dstem, aleut.dbranch, aleut.hour) == (0, 10, 3)),
    ]
    ok = True
    for name, passed in checks:
        print("  [%s] %s" % ("ok" if passed else "FAIL", name))
        ok = ok and passed
    print("selftest:", "ALL PASS" if ok else "FAILURES — do not trust output")
    return 0 if ok else 1

# ------------------------------------------------------------------ main ---

USAGE = """usage: python3 dlr.py YYYY-MM-DD HH:MM UTC_OFFSET LAT LON [options]
       options: --birth YYYY|YYYY-MM-DD  --gender f|m  --no-solar  --guiren a|b
                --day-boundary midnight|zishi  --question "..."
       python3 dlr.py --selftest | --help"""

VALUE_OPTS = ("birth", "gender", "guiren", "day-boundary", "question")
FLAG_OPTS  = ("no-solar",)

class ArgError(Exception):
    pass

def _num(s, what, lo, hi):
    try:
        v = float(s)
    except ValueError:
        raise ArgError("%s must be a number, got %r" % (what, s))
    if not (lo <= v <= hi):          # also rejects nan / inf
        raise ArgError("%s must be between %g and %g, got %r" % (what, lo, hi, s))
    return v

def _date(s, what):
    parts = s.split("-")
    try:
        if len(parts) != 3 or not all(p.isdecimal() for p in parts):
            raise ValueError
        return datetime.date(*map(int, parts))
    except ValueError:
        raise ArgError("%s must be a valid YYYY-MM-DD date, got %r" % (what, s))

def lichun_utc(year):
    """UTC moment of 立春 (sun at 315°) in the given year, by bisection."""
    lo = jd_from_utc(datetime.datetime(year, 1, 25))
    hi = jd_from_utc(datetime.datetime(year, 2, 15))
    for _ in range(50):
        mid = (lo + hi) / 2
        if (sun_longitude_fine(mid) - 315.0 + 180.0) % 360.0 - 180.0 < 0:
            lo = mid
        else:
            hi = mid
    base = datetime.datetime(2000, 1, 1, 12)          # JD 2451545.0
    return base + datetime.timedelta(days=lo - 2451545.0)

def birth_year(s, utc_off):
    """--birth value → (solar birth year, note).  A bare YYYY is used as the
    birth year as given (pre-audit behaviour).  A YYYY-MM-DD date is moved
    to the previous year when it falls before 立春 (the year branch turns at
    立春, as for the BaZi year pillar); with no birth time, the date is
    taken as midday at the cast's clock offset, and a date within a day and
    a half of the 立春 moment is flagged so the reader can force the year."""
    if s.isdecimal() and len(s) <= 4:
        y = int(s)
        if y < 1:
            raise ArgError("--birth year must be 1-9999, got %r" % s)
        return y, ""
    if "-" not in s:
        raise ArgError("--birth must be YYYY or YYYY-MM-DD, got %r" % s)
    d = _date(s, "--birth")
    if d.year < 2 or d.year > 9998:
        raise ArgError("--birth date out of supported range, got %r" % s)
    noon = datetime.datetime(d.year, d.month, d.day, 12) - datetime.timedelta(hours=utc_off)
    lc = lichun_utc(d.year)
    y = d.year if noon >= lc else d.year - 1
    note = ""
    if y != d.year:
        note = " (born before 立春 lichun → solar year %d)" % y
    if abs((noon - lc).total_seconds()) < 36 * 3600:
        note += (" (立春 lichun %s UTC is within a day of this date; assumed a"
                 " midday birth → %d — pass --birth YYYY to force)"
                 % (lc.strftime("%Y-%m-%d %H:%M"), y))
    return y, note

def _safe_stream(stream):
    enc = getattr(stream, "encoding", None) or "ascii"
    try:
        "大六壬—".encode(enc)
    except (LookupError, UnicodeEncodeError):
        try:
            stream.reconfigure(encoding="utf-8")
        except Exception:
            pass

def main(argv):
    _safe_stream(sys.stdout); _safe_stream(sys.stderr)
    if not argv:
        print(USAGE, file=sys.stderr)
        return 2
    try:
        return _main(argv)
    except ArgError as e:
        print("dlr.py: error: %s" % e, file=sys.stderr)
        return 2

def _main(argv):
    pos, opts = [], {}
    i = 0
    while i < len(argv):
        a = argv[i]
        if a == "--selftest":
            return selftest()
        if a in ("--help", "-h"):
            print(__doc__); return 0
        if a.startswith("--"):
            key, eq, val = a[2:].partition("=")
            if key in FLAG_OPTS and not eq:
                opts[key] = True; i += 1
            elif key in VALUE_OPTS:
                if not eq:
                    if i + 1 >= len(argv):
                        raise ArgError("option --%s needs a value" % key)
                    val = argv[i+1]; i += 1
                opts[key] = val; i += 1
            else:
                raise ArgError("unknown option %r (see --help)" % a)
        else:
            pos.append(a); i += 1
    if len(pos) != 5:
        raise ArgError("expected 5 positional arguments (YYYY-MM-DD HH:MM "
                       "UTC_OFFSET LAT LON), got %d" % len(pos))

    date = _date(pos[0], "date")
    tparts = pos[1].split(":")
    if len(tparts) != 2 or not all(p.isdecimal() for p in tparts) or \
            not (0 <= int(tparts[0]) <= 23 and 0 <= int(tparts[1]) <= 59):
        raise ArgError("time must be HH:MM (00:00-23:59), got %r" % pos[1])
    hh, mm = map(int, tparts)
    utc_off = _num(pos[2], "UTC_OFFSET", -14, 14)
    _num(pos[3], "LAT", -90, 90)                       # unused, but must parse
    lon = _num(pos[4], "LON", -180, 180)

    scheme = opts.get("guiren", "b").lower()
    if scheme not in GUIREN:
        raise ArgError("--guiren must be a or b, got %r" % opts["guiren"])
    boundary = opts.get("day-boundary", "midnight")
    if boundary not in ("midnight", "zishi"):
        raise ArgError("--day-boundary must be midnight or zishi, got %r" % boundary)
    g = opts.get("gender", "").lower()
    if "gender" in opts:
        if g not in ("f", "m"):
            raise ArgError("--gender must be f or m, got %r" % opts["gender"])
        if "birth" not in opts:
            raise ArgError("--gender needs --birth")

    try:
        bd = cast(date, (hh, mm), utc_off, lon,
                  use_solar=not opts.get("no-solar", False),
                  guiren_scheme=scheme, day_boundary=boundary)
    except OverflowError:
        raise ArgError("date/time out of supported range: %s %s" % (pos[0], pos[1]))

    benming = xingnian = None
    xn_note = bm_note = ""
    if "birth" in opts:
        by, bm_note = birth_year(opts["birth"], utc_off)
        benming = (by - 4) % 12
        if g in ("f", "m"):
            xu = date.year - by + 1
            if xu < 1:
                raise ArgError("--birth year %d is after the cast year %d" % (by, date.year))
            if g == "m":
                xingnian = (2 + (xu - 1)) % 12
                xn_note = " (male, forward from 寅, xu-age %d)" % xu
            else:
                xingnian = (8 - (xu - 1)) % 12
                xn_note = " (female, backward from 申, xu-age %d)" % xu

    print(render(bd, question=opts.get("question"),
                 benming=benming, xingnian=xingnian, xingnian_note=xn_note,
                 benming_note=bm_note))
    return 0

if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
