"""review/cn_ref.py -- from-scratch BaZi, Chinese lunisolar date and Zi Wei placement, on pyswisseph only.
No lunar-javascript / lunar-python / iztro code or tables are used here.

BaZi   year pillar turns at 立春 (Sun 315), month pillar at each 節 (Sun 315 + 30k), both tested on the birth
       INSTANT, so no clock is involved. Day and hour pillars from true solar time at the birthplace
       (hour angle of the apparent Sun). Late 子 hour (23:xx): the day pillar stays, the hour stem is taken
       from the next day (the convention seidan documents: lunar-javascript's default).
Luck   forward when (yang year stem) == (male). Start = time to the next (forward) or previous 節,
       three days to a year, computed exactly from the instants (no rounding to double hours).
Lunar  months start on the UTC+8 calendar day of the astronomical new moon; the month holding the winter
       solstice is month 11; in a 13-month sui the first month without a zhongqi is the leap month.
       (The modern rule. Before 1645 and at a few historical dates the calendar actually in force differed.)
ZWDS   Life palace: from 寅 forward by the lunar month, back by the hour; Body palace: forward by both.
       Bureau from the na yin element of the Life palace's stem-branch. Zi Wei from lunar day and bureau
       (smallest x with (day + x) divisible by the bureau; quotient counted from 寅; x odd goes back, even forward).
       Tian Fu mirrors Zi Wei across the 寅-申 axis."""
import math
import swisseph as swe
from astro_ref import *

STEMS = "甲乙丙丁戊己庚辛壬癸"; BRANCHES = "子丑寅卯辰巳午未申酉戌亥"
def gz(i): return STEMS[i % 10] + BRANCHES[i % 12]

HIDDEN = {"子": "癸", "丑": "己癸辛", "寅": "甲丙戊", "卯": "乙", "辰": "戊乙癸", "巳": "丙庚戊", "午": "丁己", "未": "己丁乙",
          "申": "庚壬戊", "酉": "辛", "戌": "戊辛丁", "亥": "壬甲"}
def ten_god(dm, other):
    """ten god of stem index `other` seen from day-master stem index `dm` (elements 木火土金水 = index // 2)"""
    ed, eo = dm // 2, other // 2; same = (dm % 2) == (other % 2)
    if eo == ed: return "比肩" if same else "劫财"
    if eo == (ed + 1) % 5: return "食神" if same else "伤官"       # the day master produces it
    if eo == (ed + 2) % 5: return "偏财" if same else "正财"       # the day master controls it
    if eo == (ed + 3) % 5: return "七杀" if same else "正官"       # it controls the day master
    return "偏印" if same else "正印"                              # it produces the day master

def true_solar(jd, lon_east, std):
    """-> (y, m, d, minutes after local apparent midnight) of true solar time; std = the zone's standard offset, hours"""
    ra = swe.calc_ut(jd, swe.SUN, EPH | swe.FLG_EQUATORIAL)[0][0]
    gast = swe.sidtime(jd) * 15.0                      # apparent sidereal time at Greenwich, degrees
    ha = sdiff(gast + lon_east, ra)                    # hour angle of the apparent Sun, -180..180
    lmt = jd + lon_east / 360.0                        # local mean time as a JD
    lmt_h = ((lmt + 0.5) % 1.0) * 24.0
    eot_h = ((ha / 15.0 + 12.0) - lmt_h + 12.0) % 24.0 - 12.0
    t = lmt + eot_h / 24.0
    t += round(jd + std / 24.0 - t)                    # beside the date line, whole days: the calendar is the zone's, not the longitude's
    y, m, d, h = swe.revjul(t, swe.GREG_CAL)
    return y, m, d, h * 60.0

def ref_bazi(c, jd):
    B = {}
    y, m, d, tmin = true_solar(jd, c["lon"], c["stdoff"])
    B["tst_date"] = (y, m, d); B["tst_min"] = tmin
    hh = int(tmin // 60)
    x = (tmin - 60) % 120
    B["hour_edge_min"] = min(x, 120 - x, tmin, 1440 - tmin)       # minutes from a double-hour edge or from midnight
    # year and month from the instant
    L = sun_lon(jd)
    cy = swe.revjul(jd + 8 / 24.0, swe.GREG_CAL)[0]
    lichun = sun_term(swe.julday(cy, 2, 4, 12.0), 315.0)
    by = cy if jd >= lichun else cy - 1
    yi = (by - 4) % 60
    k = int(n360(L - 315.0) // 30)                     # 0 = 寅 month
    mstem = ((yi % 10) % 5 * 2 + 2 + k) % 10
    month = STEMS[mstem] + BRANCHES[(2 + k) % 12]
    jp, lp, jn, ln = prev_next_jie(jd)
    B["jie_edge_min"] = min(jd - jp, jn - jd) * 1440
    # day and hour from true solar time
    jdn = int(swe.julday(y, m, d, 12.0) + 0.5)
    di = (jdn + 49) % 60
    hb = ((hh + 1) // 2) % 12
    dstem_for_hour = (di + (1 if hh == 23 else 0)) % 10
    hstem = (dstem_for_hour % 5 * 2 + hb) % 10
    B["pillars"] = [gz(yi), month, gz(di), STEMS[hstem] + BRANCHES[hb]]
    B["note"] = "TST %02d:%05.2f on %d-%02d-%02d; %.1f min from the nearest 節" % (hh, tmin % 60, y, m, d, B["jie_edge_min"])
    # luck
    male = c["gender"] == "male"; yang = (yi % 10) % 2 == 0
    fwd = (yang == male); B["dir"] = "forward" if fwd else "backward"
    days = (jn - jd) if fwd else (jd - jp)
    B["jie_days"] = days; B["start_years"] = days / 3.0
    mins = days * 1440.0
    yy = int(mins // 4320); r = mins - yy * 4320; mo = int(r // 360); r -= mo * 360; dd = int(r // 12)
    B["start_ymd"] = (yy, mo, dd)
    # the same offset by the double-hour rule seidan documents (lunar-javascript's default "sect 1"): whole calendar
    # days x 4 months + whole double hours x 10 days, both clocks being the chart clock (true solar, minute floored)
    shift = (swe.julday(y, m, d, 0.0) + (hh * 60 + int(tmin % 60)) / 1440.0) - jd
    def clock(t):
        Y, M, D, H = swe.revjul(t + shift + 1e-9, swe.GREG_CAL); return int(swe.julday(Y, M, D, 12.0) + 0.5), H
    def zhi(H): return 11 if int(H) == 23 else ((int(H) + 1) // 2) % 12
    (d0, h0), (d1, h1) = (clock(jd), clock(jn)) if fwd else (clock(jp), clock(jd))
    hd = zhi(h1) - zhi(h0); ddif = d1 - d0
    if hd < 0: hd += 12; ddif -= 1
    md = (hd * 10) // 30; mon = ddif * 4 + md
    B["start_sect1"] = (mon // 12, mon % 12, hd * 10 - md * 30)
    hj = (clock(jn)[1] if fwd else clock(jp)[1]) * 60.0; xj = (hj - 60) % 120
    B["sect1_edge_min"] = min(xj, 120 - xj, B["hour_edge_min"])          # the 節 or the birth close to a double-hour edge
    # month pillar index in the 60-cycle
    mi = next(i for i in range(60) if gz(i) == month)
    B["luck"] = [gz(mi + (i + 1) * (1 if fwd else -1)) for i in range(10)]
    B["yi"] = yi
    B["lunar"] = lunar_date(y, m, d)[:4]
    return B

# ---------------------------------------------------------------- lunisolar calendar
def _day8(jd): return int(math.floor(jd + 0.5 + 8 / 24.0))          # UTC+8 calendar day number (JDN)
def _elong(jd): return n360(lon(jd, swe.MOON)[0] - sun_lon(jd))
def new_moon_near(jd):
    e = sdiff(_elong(jd), 0.0); g = jd - e / 12.19
    return cross(_elong, 0.0, g - 1.5, g + 1.5)
def new_moons(jd_from, n):
    out = []; t = new_moon_near(jd_from)
    while len(out) < n:
        if not out or t - out[-1] > 20: out.append(t)
        t = new_moon_near(out[-1] + 29.53)
    return out

_SUI = {}
def _sui(year):
    """lunar months of the sui running from month 11 of `year`-1... -> list of (start_day, month_no, is_leap, lunar_year)"""
    if year in _SUI: return _SUI[year]
    ws0 = sun_term(swe.julday(year - 1, 12, 21, 12.0), 270.0); ws1 = sun_term(swe.julday(year, 12, 21, 12.0), 270.0)
    nm = new_moons(ws0 - 45, 18); starts = [_day8(t) for t in nm]
    i0 = max(i for i, s in enumerate(starts) if s <= _day8(ws0)); i1 = max(i for i, s in enumerate(starts) if s <= _day8(ws1))
    n = i1 - i0                                                       # 12 or 13 months from month 11 to the next month 11
    zq = [_day8(sun_term(ws0 + 30.4368 * k, n360(270.0 + 30 * k))) for k in range(0, 14)]
    months = []; num = 11; leap_used = False; ly = year - 1
    for i in range(i0, i1):
        s, e = starts[i], starts[i + 1]
        has_zq = any(s <= z < e for z in zq)
        if i == i0: months.append((s, 11, False, ly)); continue
        if n == 13 and not leap_used and not has_zq:
            months.append((s, num, True, ly)); leap_used = True; continue
        num = num % 12 + 1
        if num == 1: ly = year
        months.append((s, num, False, ly))
    months.append((starts[i1], None, None, None))                     # sentinel: next sui's month 11
    _SUI[year] = months; return months

def lunar_date(y, m, d):
    """Gregorian civil date -> (lunar_year, month, day, is_leap, days_in_month)"""
    day = int(swe.julday(y, m, d, 12.0) + 0.5)
    for yr in (y, y + 1):
        ms = _sui(yr)
        if ms[0][0] <= day < ms[-1][0]:
            for i in range(len(ms) - 1):
                if ms[i][0] <= day < ms[i + 1][0]:
                    return (ms[i][3], ms[i][1], day - ms[i][0] + 1, ms[i][2], ms[i + 1][0] - ms[i][0])
    raise ValueError((y, m, d))

CN_DIG = "〇一二三四五六七八九"
CN_MONTH = {"正": 1, "一": 1, "二": 2, "三": 3, "四": 4, "五": 5, "六": 6, "七": 7, "八": 8, "九": 9, "十": 10, "冬": 11, "十一": 11, "腊": 12, "臘": 12, "十二": 12}
def parse_cn_date(s):
    """'一九八八年七月初七' / '二〇二〇年闰四月廿三' -> (year, month, day, is_leap)"""
    ys, rest = s.split("年"); year = int("".join(str(CN_DIG.index("〇" if ch in "零○" else ch)) for ch in ys))
    ms, ds = rest.split("月"); leap = ms.startswith("闰") or ms.startswith("閏"); ms = ms.lstrip("闰閏")
    month = CN_MONTH[ms]
    one = {ch: i for i, ch in enumerate("一二三四五六七八九", 1)}
    if ds in ("初十",): day = 10
    elif ds == "二十": day = 20
    elif ds == "三十": day = 30
    elif ds[0] == "初": day = one[ds[1]]
    elif ds[0] == "十": day = 10 + one[ds[1]]
    elif ds[0] == "廿": day = 20 + one[ds[1]]
    elif ds[0] == "二" and ds[1] == "十": day = 20 + one[ds[2]]
    else: raise ValueError(s)
    return (year, month, day, leap)

NAYIN = "金火木土金火水土金木水土火木水金火木土金火水土金木水土火木水"    # element of each pair of the 60 cycle (甲子乙丑 = 金 ...)
BUREAU = {"水": ("水二局", 2), "木": ("木三局", 3), "金": ("金四局", 4), "土": ("土五局", 5), "火": ("火六局", 6)}
def ref_zwds(c, B):
    """Zi Wei basics for the true-solar date/hour in B. iztro conventions applied and stated in `note`:
    late 子 (23:xx) is counted to the next day; a leap month counts as the same month up to day 15 and as
    the next month after; the year stem is the lunar year's."""
    Z = {}
    y, m, d = B["tst_date"]; hh = int(B["tst_min"] // 60)
    note = []
    if hh == 23:
        j = swe.julday(y, m, d, 12.0) + 1; y, m, d, _ = swe.revjul(j, swe.GREG_CAL); note.append("late 子: next day")
    ly, lm, ld, leap, _ = lunar_date(y, m, d)
    Z["lunar"] = (ly, lm, ld, leap)
    mm = lm
    if leap and ld > 15: mm = lm % 12 + 1; note.append("leap month, second half: counted as the next month")
    elif leap: note.append("leap month, first half: counted as the same month")
    hb = ((hh + 1) // 2) % 12                                       # 子 = 0
    life = (2 + (mm - 1) - hb) % 12; body = (2 + (mm - 1) + hb) % 12  # branch index, 子 = 0
    ystem = (ly - 4) % 10
    yin_stem = (ystem % 5 * 2 + 2) % 10                             # stem of the 寅 palace (five tigers)
    lstem = (yin_stem + (life - 2) % 12) % 10
    Z["life"] = STEMS[lstem] + BRANCHES[life]; Z["body"] = BRANCHES[body]
    idx60 = next(i for i in range(60) if gz(i) == Z["life"])
    name, n = BUREAU[NAYIN[idx60 // 2]]; Z["bureau"] = name
    x = (-ld) % n; q = (ld + x) // n
    pos = (2 + q - 1 + (x if x % 2 == 0 else -x)) % 12
    Z["ziwei"] = BRANCHES[pos]; Z["tianfu"] = BRANCHES[(4 - pos) % 12]
    Z["note"] = "; ".join(note)
    return Z
