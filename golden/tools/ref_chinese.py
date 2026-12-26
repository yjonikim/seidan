"""golden/tools/ref_chinese.py: BaZi and the Chinese lunar date from first principles, on ref_astro.py only.
No lunar-javascript, lunar-python, sxtwl or iztro here. (sxtwl looks independent but is not: it and
lunar-javascript are both ports of the same almanac program, down to the same number tables.)

Rules, stated once
  True solar time   hour angle of the real Sun at the birthplace. Its calendar day is the civil day of the birth,
                    moved by one only when the solar clock and the zone's standard clock straddle midnight.
  Year, month       by the birth instant: the year turns when the Sun reaches 315 deg (立春), the month at every
                    30 deg from there (the twelve 節). Month stem from the year stem by 五虎遁.
  Day               60-day count from the Julian day number, (JDN + 49) mod 60 with 甲子 = 0. The day turns at
                    midnight; a 23:xx birth keeps its day but takes the next day's 子-hour stem (seidan's documented rule).
  Hour              double hours of true solar time, stem by 五鼠遁.
  Luck pillars      forward for yang-year men and yin-year women, else backward, counted from the month pillar.
  Luck start        two versions. "days": the settled rule, calendar days to the 節 x 4 months plus double hours x 10
                    days, both read on the chart's own clock. "exact": three days of real time to a year.
  As-of pillars     the pillars of a calendar date, almanac style: the day a 節 falls on already carries the new month.
  Lunar date        a month starts on the day of the new moon; the month holding the winter solstice is the 11th; in a
                    13-month year the first month without a 中氣 is the leap month. Days are counted at Beijing:
                    local mean time (UTC+7:45:40) before 1929, UTC+8 since. Before 1645 the calendar in force was
                    worked out differently and can number a month otherwise: G02 takes its date from a history source."""
import math

import swisseph as swe

from ref_astro import (altitude, cal, crossing, hours, iso, jdn, lon, moon_phase_at, n360, sdiff, sun_at, ymd)  # noqa: F401
import ref_astro as RA

SKY = "Swiss Ephemeris, true solar time"
HEAD = {
    "tool2": "",
    "sources": {
        "tst": SKY, "standard": "the birth's clock less daylight saving, sexagenary arithmetic", "pillars": "Swiss Ephemeris solar terms and solar time, sexagenary arithmetic", "gods": "the written rule", "hidden": "the written rule",
        "hiddenGods": "the written rule", "void": "the written rule", "direction": "the written rule", "start": "Swiss Ephemeris solar terms, the settled day-count rule",
        "exact": "Swiss Ephemeris solar terms, three days to a year", "luck": "Swiss Ephemeris solar terms, the settled day-count rule",
        "current": "Swiss Ephemeris solar terms, the settled day-count rule", "asof": "Swiss Ephemeris solar terms, sexagenary arithmetic",
        "lunar": "Swiss Ephemeris new moons and solar terms, calendar rule", "nayin": "the thirty names in order", "stages": "the written rule",
        "taiyuan": "the written rule", "ming": "the written rule", "shen": "the written rule", "mansion": "day count, fixed by weekday and 甲子 day",
        "stars": "the written rule", "relations": "the written rule; luck pillars and 立春 from the Swiss Ephemeris"},
}
STEMS, BRANCHES = "甲乙丙丁戊己庚辛壬癸", "子丑寅卯辰巳午未申酉戌亥"


def gz(i):
    return STEMS[i % 10] + BRANCHES[i % 12]


def gz_index(s):
    """'甲子' -> 0 ... '癸亥' -> 59"""
    a, b = STEMS.index(s[0]), BRANCHES.index(s[1])
    return next(i for i in range(a, 60, 10) if i % 12 == b)


# ---------------------------------------------------------------- clocks
def true_solar(jd, lng, std):
    """-> (year, month, day, minutes) of true solar time; std = the zone's standard offset in hours"""
    ra = swe.calc_ut(jd, swe.SUN, RA.EPH | swe.FLG_EQUATORIAL)[0][0]
    ha = sdiff(swe.sidtime(jd) * 15.0 + lng, ra)
    minutes = (ha / 15.0 + 12.0) * 60.0                         # 0..1440, noon = 720
    y, m, d, civil = cal(jd + std / 24.0)                        # the zone's standard clock
    day = jdn(y, m, d)
    if minutes - civil > 720.0:                                  # solar clock still on the evening before
        day -= 1
    elif civil - minutes > 720.0:                                # solar clock already past midnight
        day += 1
    y, m, d, _ = cal(day)
    return y, m, d, minutes


def solar_shift(jd, tst):
    """days to add to a UT instant near the birth to read it on the birth's (minute-floored) true solar clock"""
    y, m, d, minutes = tst
    return swe.julday(y, m, d, 0.0) + math.floor(minutes) / 1440.0 - jd


# ---------------------------------------------------------------- solar terms
def jie_around(jd):
    """the 節 before and after an instant -> (instant, instant)"""
    k = math.floor(n360(lon(jd, "Sun") - 315.0) / 30.0)
    return sun_at(n360(315.0 + 30.0 * k), jd), sun_at(n360(345.0 + 30.0 * k), jd)


def year_month(jd):
    """year and month pillar indexes (0-59) of an instant"""
    y = cal(jd + 8 / 24.0)[0]
    by = y if jd >= sun_at(315.0, swe.julday(y, 2, 4, 12.0)) else y - 1
    yi = (by - 4) % 60
    k = int(n360(lon(jd, "Sun") - 315.0) // 30)                  # 0 = the 寅 month
    stem = (yi % 5 * 2 + 2 + k) % 10
    return yi, gz_index(STEMS[stem] + BRANCHES[(2 + k) % 12])


def day_index(y, m, d):
    return (jdn(y, m, d) + 49) % 60


# ---------------------------------------------------------------- lunar calendar
def _tz(jd):
    return 8.0 if jd >= swe.julday(1929, 1, 1, 0.0) - 8 / 24.0 else 7.0 + 45.0 / 60 + 40.0 / 3600


def _day(jd):
    """JDN of the Beijing day an instant falls on"""
    return int(math.floor(jd + 0.5 + _tz(jd) / 24.0))


_SUI = {}


def sui(year):
    """lunar months from the 11th month of year-1 up to, not including, the 11th month of year
    -> [(first day, length, month number, leap?, lunar year)]"""
    if year in _SUI:
        return _SUI[year]
    s0, s1 = sun_at(270.0, swe.julday(year - 1, 12, 21, 12.0)), sun_at(270.0, swe.julday(year, 12, 21, 12.0))
    nm = [moon_phase_at(0.0, s0 - 30.0)]
    while nm[-1] < s1 + 32:
        nm.append(moon_phase_at(0.0, nm[-1] + 29.53))
    first = [_day(t) for t in nm]
    a = max(i for i, x in enumerate(first) if x <= _day(s0))
    b = max(i for i, x in enumerate(first) if x <= _day(s1))
    zhongqi = [_day(sun_at(n360(270.0 + 30 * k), s0 + 30.437 * k)) for k in range(14)]
    out, num, leap_done, ly = [], 11, False, year - 1
    for i in range(a, b):
        has = any(first[i] <= z < first[i + 1] for z in zhongqi)
        if i > a and b - a == 13 and not has and not leap_done:
            leap_done = True
            out.append((first[i], first[i + 1] - first[i], num, True, ly))
            continue
        if i > a:
            num = num % 12 + 1
            if num == 1:
                ly = year
        out.append((first[i], first[i + 1] - first[i], num, False, ly))
    _SUI[year] = out
    return out


def lunar_date(y, m, d):
    """civil date -> (lunar year, month, day, leap?, days in that month)"""
    day = jdn(y, m, d)
    for yr in (y, y + 1):
        for start, length, num, leap, ly in sui(yr):
            if start <= day < start + length:
                return ly, num, day - start + 1, leap, length
    raise ValueError((y, m, d))


# ---------------------------------------------------------------- tables, each from its rule
HIDDEN = {"子": "癸", "丑": "己癸辛", "寅": "甲丙戊", "卯": "乙", "辰": "戊乙癸", "巳": "丙庚戊",
          "午": "丁己", "未": "己丁乙", "申": "庚壬戊", "酉": "辛", "戌": "戊辛丁", "亥": "壬甲"}
NAYIN = ("海中金 炉中火 大林木 路旁土 剑锋金 山头火 涧下水 城头土 白蜡金 杨柳木 泉中水 屋上土 霹雳火 松柏木 长流水 "
         "沙中金 山下火 平地木 壁上土 金箔金 覆灯火 天河水 大驿土 钗钏金 桑柘木 大溪水 沙中土 天上火 石榴木 大海水").split()
STAGES = "长生 沐浴 冠带 临官 帝旺 衰 病 死 墓 绝 胎 养".split()
MANSIONS = "角亢氐房心尾箕斗牛女虚危室壁奎娄胃昴毕觜参井鬼柳星张翼轸"


def ten_god(dm, other):
    """how stem `other` stands to the day master: by element (木火土金水 in turn) and polarity"""
    a, b = STEMS.index(dm), STEMS.index(other)
    step, same = (b // 2 - a // 2) % 5, a % 2 == b % 2
    return [("比肩", "劫财"), ("食神", "伤官"), ("偏财", "正财"), ("七杀", "正官"), ("偏印", "正印")][step][0 if same else 1]


def life_stage(dm, branch):
    """twelve stages: a yang stem counts forward, a yin stem backward, from where its element is born"""
    i = STEMS.index(dm)
    birth = {"甲": "亥", "丙": "寅", "戊": "寅", "庚": "巳", "壬": "申", "乙": "午", "丁": "酉", "己": "酉", "辛": "子", "癸": "卯"}[dm]
    k = BRANCHES.index(branch) - BRANCHES.index(birth)
    return STAGES[(k if i % 2 == 0 else -k) % 12]


def void_branches(i):
    """空亡: the two branches the ten-day run containing pillar i never reaches"""
    start = i - i % 10
    return BRANCHES[(start + 10) % 12] + BRANCHES[(start + 11) % 12]


def day_mansion(day):
    """the almanac's 28-mansion day count. Fixed by two facts: 房虚昴星 fall on Sundays, and the seven 甲子 days of
    the 420-day cycle carry 虚 奎 毕 鬼 翼 氐 箕. JDN 2440314 (17 March 1969... any 甲子 Sunday) is therefore 虚."""
    anchor = next(j for j in range(2440000, 2440500) if (j + 49) % 60 == 0 and (j + 1) % 7 == 0)   # 甲子 and Sunday
    return MANSIONS[(MANSIONS.index("虚") + day - anchor) % 28]


def ties(a, b):
    """what two pillars do to each other. Stems: five apart combine, six apart clash. Branches, with 子 = 0: a sum of 1 is 六合, of 7 害;
    opposite is 冲; two of a trine are half a 三合; 刑 by the lists"""
    s, t, x, z = STEMS.index(a[0]), STEMS.index(b[0]), BRANCHES.index(a[1]), BRANCHES.index(b[1])
    lists = any(x != z and a[1] in g and b[1] in g for g in ("寅巳申", "丑戌未", "子卯")) or (x == z and a[1] in "辰午酉亥")
    found = {"stems combine": abs(s - t) == 5, "stems clash": abs(s - t) == 6, "六合": (x + z) % 12 == 1, "害": (x + z) % 12 == 7,
             "冲": abs(x - z) == 6, "三合": x != z and x % 4 == z % 4, "刑": lists}
    return " ".join(sorted(k for k, yes in found.items() if yes))


def shen_sha(p, xun):
    """神煞 the engine lists -> sorted ['star@position from source']. Trine groups are worked from their three members:
    birth, peak and tomb of the group's element: 將星 is the peak, 華蓋 the tomb, 桃花 the step after birth, 驛馬 the
    branch opposite birth."""
    out = set()
    pos = dict(zip("年月日時", (x[1] for x in p)))

    def put(star, targets, src):
        for k, b in pos.items():
            if b in targets:
                out.add("%s@%s%s" % (star, k, src))
    for ref, src in ((p[0][1], "/年"), (p[2][1], "/日")):
        i = BRANCHES.index(ref)
        birth = {0: 8, 2: 2, 1: 5, 3: 11}[i % 4]                 # 申子辰 -> 申, 寅午戌 -> 寅, 巳酉丑 -> 巳, 亥卯未 -> 亥
        for star, b in (("桃花", birth + 1), ("驛馬", birth + 6), ("華蓋", birth + 8), ("將星", birth + 4)):
            put(star, BRANCHES[b % 12], src)
    noble = {"甲": "丑未", "戊": "丑未", "庚": "丑未", "乙": "子申", "己": "子申", "丙": "亥酉", "丁": "亥酉", "壬": "卯巳", "癸": "卯巳", "辛": "午寅"}
    put("天乙貴人", noble[p[2][0]], "/日干")
    if p[0][0] != p[2][0]:
        put("天乙貴人", noble[p[0][0]], "/年干")
    # 文昌 by its verse (甲乙巳午 丙戊申 丁己酉 庚亥 辛子 壬寅 癸卯); 羊刃: the 帝旺 of a yang stem
    dm = p[2][0]
    put("文昌", dict(zip(STEMS, "巳午申酉申酉亥子寅卯"))[dm], "")
    if STEMS.index(dm) % 2 == 0:
        put("羊刃", next(b for b in BRANCHES if life_stage(dm, b) == "帝旺"), "")
    luan = (3 - BRANCHES.index(p[0][1])) % 12                    # 紅鸞: from 卯 backward by the year branch; 天喜 opposite
    put("紅鸞", BRANCHES[luan], "")
    put("天喜", BRANCHES[(luan + 6) % 12], "")
    put("空亡", xun, "")
    return sorted(out)


# ---------------------------------------------------------------- one chart
def add_ymd(day, yy, mm, dd):
    """civil date + years, months, days, each step clipped to the length of the month it lands in"""
    y, m, d, _ = cal(day)
    leap = lambda q: q % 4 == 0 and (q % 100 != 0 or q % 400 == 0)
    dim = lambda q, k: [31, 29 if leap(q) else 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][k - 1]
    y += yy
    d = min(d, dim(y, m))
    y, m = y + (m - 1 + mm) // 12, (m - 1 + mm) % 12 + 1
    d = min(d, dim(y, m))
    return jdn(y, m, d) + dd


def bazi(c, jd, notes):
    """the whole BaZi block of the key for one chart; notes collects anything too close to an edge to call"""
    std = hours(c["std"])
    y, m, d, minutes = true_solar(jd, c["lon"], std)
    hh = int(minutes // 60)
    edge = min((minutes - 60) % 120, 120 - (minutes - 60) % 120, minutes, 1440 - minutes)
    if edge < 0.05:
        notes.append("true solar time is %.3f min from a double-hour edge" % edge)
    yi, mi = year_month(jd)

    def day_and_hour(y, m, d, hh):
        i, b = day_index(y, m, d), (hh + 1) // 2 % 12
        return i, gz(i), STEMS[((i + (1 if hh == 23 else 0)) % 5 * 2 + b) % 10] + BRANCHES[b]      # 甲 day -> 甲子 hour; 23:xx borrows the next day's stem
    di, day, hour = day_and_hour(y, m, d, hh)
    hb = (hh + 1) // 2 % 12
    p = [gz(yi), gz(mi), day, hour]
    ys, ms, ds, plain = cal(jd + std / 24.0 + 1e-7)              # with the solar clock switched off (--std-time)
    plain = int(plain + 0.01)
    dm = p[2][0]
    prev, nxt = jie_around(jd)
    near = min(jd - prev, nxt - jd) * 1440
    if near < 1.6:
        notes.append("birth is %.2f min from a 節" % near)
    forward = (yi % 2 == 0) == (c["gender"] == "male")
    term = nxt if forward else prev

    # luck start, exact: 3 days = 1 year (4320 min), so 360 min = 1 month, 12 min = 1 day
    mins = abs(term - jd) * 1440
    exact = [int(mins // 4320), int(mins % 4320 // 360), int(mins % 360 // 12)]
    # luck start by whole calendar days and double hours on the chart's own clock
    shift = solar_shift(jd, (y, m, d, minutes))
    a, b = sorted((jd, term))

    def clock(t):
        Y, M, D, mn = cal(t + shift + 1e-9)
        return jdn(Y, M, D), mn
    (d0, m0), (d1, m1) = clock(a), clock(b)
    # double hours 子..亥 run 0..11; the calendar day ends at midnight, so 23:xx counts as the twelfth slot, 11
    slot = lambda mn: 11 if mn >= 1380 else int((mn + 60) // 120)
    days, hrs = d1 - d0, slot(m1) - slot(m0)
    if hrs < 0:
        days, hrs = days - 1, hrs + 12
    t = m1 if forward else m0                                    # the 節 end: two programs may put it 1.5 minutes apart
    e = min((t - 60) % 120, 120 - (t - 60) % 120, t, 1440 - t)   # midnight counts too: 23:xx and 00:xx are different slots here
    if e < 1.6:
        notes.append("the 節 falls %.2f min from a double-hour edge on the birth's clock, where the luck start jumps ten days" % e)
    total = days * 120 + hrs * 10                                # in days of life, 30 to a month
    start = [total // 360, total % 360 // 30, total % 30]

    s0 = add_ymd(jdn(y, m, d), *start)
    sy, sm, sd, _ = cal(s0)
    asof, begins = c["asof"], lambda k: ymd(add_ymd(s0, 10 * k, 0, 0) - 0.5)
    now = next((k for k in range(16) if begins(k) <= asof < begins(k + 1)), -1)      # the pillar in force on the as-of date
    luck = []
    for i in range(max(9, now + 1)):                             # nine, or as many as it takes to reach that one
        g = gz(mi + (i + 1) * (1 if forward else -1))
        luck.append([g, ten_god(dm, g[0]), sy + 10 * i - y + 1, sy + 10 * i, begins(i)])

    # pillars of the as-of calendar day: those of a birth at the same place at that date's noon by true solar time
    ay, am, ad = map(int, asof.split("-"))
    noon = swe.julday(ay, am, ad, 12.0)
    at_noon = noon - std / 24.0
    for _ in range(4):
        qy, qm, qd, qmin = true_solar(at_noon, c["lon"], std)
        at_noon += noon - swe.julday(qy, qm, qd, 0.0) - qmin / 1440.0
    ya, ma = year_month(at_noon)
    if min(abs(at_noon - t) for t in jie_around(at_noon)) * 1440 < 2.6:
        notes.append("a 節 falls within 2.6 min of noon on the as-of date")

    # what the pillars do to each other, and what the luck pillar and year now in force and the next five years do to them. Each
    # coming year carries the luck pillar in force on its 立春, and the one that takes over before the next 立春
    names, four_ties = ["year", "month", "day", "hour"], lambda g: ["%s %s" % (n, t) for n, x in zip(names, p) for t in [ties(g, x)] if t]
    luck_gz = lambda k: gz(mi + (k + 1) * (1 if forward else -1)) if k is not None else ""
    lichun = lambda q: ymd(sun_at(315.0, swe.julday(q, 2, 4, 12.0)) + 8 / 24.0)
    ahead = []
    for q in range(ay + 1, ay + 6):
        at, after = lichun(q), lichun(q + 1)
        k = next((k for k in range(16) if begins(k) <= at < begins(k + 1)), None)
        new = next((k for k in range(16) if at < begins(k) < after), None)
        g = gz(q - 4)
        ahead.append([q, g, ten_god(dm, g[0]), luck_gz(k), luck_gz(new), begins(new)[:7] if new is not None else "", four_ties(g)])
    asof_year, luck_now = gz(ya), luck_gz(now if now >= 0 else None)
    relations = {"inside": ["%s %s %s" % (names[i], names[k], t) for i in range(4) for k in range(i + 1, 4) for t in [ties(p[i], p[k])] if t],
                 "luck": [luck_now, ten_god(dm, luck_now[0]), four_ties(luck_now)] if luck_now else None,
                 "year": [asof_year, ten_god(dm, asof_year[0]), four_ties(asof_year)], "ahead": ahead}

    # 胎元, 命宮, 身宮. 胎元: month stem + 1, branch + 3. 命宮: from 子 back by the month, then forward by the hour to 卯;
    # 身宮: from 子 forward by the month, then back by the hour to 酉. Stems by 五虎遁 from the year.
    mb, ystem = (mi % 12 - 2) % 12, yi % 10                      # month number from 寅 = 0
    ming = (0 - mb + (3 - hb)) % 12
    shen = (0 + mb - (9 - hb)) % 12
    palace = lambda z: STEMS[(ystem % 5 * 2 + 2 + (z - 2) % 12) % 10] + BRANCHES[z]
    ld = c.get("lunar") or lunar_date(y, m, d)                   # charts.json may carry a date from a history source instead
    xun = void_branches(di)
    return {
        "tst": ["%04d-%02d-%02d" % (y, m, d), round(minutes, 3)],
        "standard": ["%04d-%02d-%02d" % (ys, ms, ds), plain] + p[:2] + list(day_and_hour(ys, ms, ds, plain // 60)[1:]),
        "pillars": p, "gods": [ten_god(dm, p[0][0]), ten_god(dm, p[1][0]), "日主", ten_god(dm, p[3][0])],
        "hidden": ["".join(HIDDEN[x[1]]) for x in p],
        "hiddenGods": [" ".join(ten_god(dm, s) for s in HIDDEN[x[1]]) for x in p],
        "void": xun, "direction": "forward" if forward else "backward",
        "start": start, "exact": exact, "luck": luck, "current": now,
        "asof": [gz(ya), gz(ma), gz(day_index(ay, am, ad))],
        "lunar": [ld[0], ld[1], ld[2], ld[3]],
        "nayin": [NAYIN[gz_index(x) // 2] for x in p], "stages": [life_stage(dm, x[1]) for x in p],
        "taiyuan": STEMS[(mi % 10 + 1) % 10] + BRANCHES[(mi % 12 + 3) % 12], "ming": palace(ming), "shen": palace(shen),
        "mansion": day_mansion(jdn(y, m, d)), "stars": shen_sha(p, xun), "relations": relations,
        "jie": iso(term), "jieMinutes": round(near, 2),
    }
