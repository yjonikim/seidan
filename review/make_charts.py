"""review/make_charts.py -- builds review/charts.json: the owner's public test chart plus synthetic
edge-case charts. Every synthetic birth is invented; places are just coordinates. Event instants
(solar terms, nakshatra/pada edges, sign ingresses, stations) are located with pyswisseph and the
birth minute is then set a little before / after the event."""
import json, math
import swisseph as swe
from astro_ref import *

charts = []
def add(id_, y, m, d, hh, mm, clockoff, stdoff, lat, lon_, gender, note):
    charts.append(dict(id=id_, date="%04d-%02d-%02d" % (y, m, d), time="%02d:%02d" % (hh, mm),
                       clockoff=clockoff, stdoff=stdoff, lat=lat, lon=lon_, gender=gender, note=note))
def add_jd(id_, jd, clockoff, stdoff, lat, lon_, gender, note):
    """wall clock for instant jd(UT) at clock offset, rounded DOWN to the minute"""
    y, m, d, h = revjul(jd + clockoff / 24.0 + 1e-9)
    tot = int(math.floor(h * 60 + 1e-6)); add(id_, y, m, d, tot // 60, tot % 60, clockoff, stdoff, lat, lon_, gender, note)

MIN = 1 / 1440.0
# 0. the owner's chart, public in the repo's own tests
add("owner", 1988, 8, 18, 20, 44, 10, 9, 37.5665, 126.978, "female", "owner's public test chart (Seoul, DST)")

# 1. either side of a 節, far from 120E
places = [("nyc", -5, -5, 40.71, -74.0), ("la", -8, -8, 34.05, -118.24), ("lon", 0, 0, 51.5, -0.12),
          ("ktm", 5.75, 5.75, 27.7, 85.32), ("bom", 5.5, 5.5, 19.08, 72.88), ("hnl", -10, -10, 21.31, -157.86),
          ("bue", -3, -3, -34.6, -58.38), ("akl", 13, 12, -36.85, 174.76), ("rey", 0, 0, 64.15, -21.94)]
terms = [(1984, 2, 4, 315), (1996, 3, 5, 345), (2003, 4, 5, 15), (1975, 8, 8, 135), (2011, 12, 7, 255),
         (1967, 1, 6, 285), (2024, 2, 4, 315), (1990, 5, 6, 45), (2058, 11, 7, 225)]
for i, ((pn, co, so, la, lo), (ty, tm_, td, tl)) in enumerate(zip(places, terms)):
    t = sun_term(swe.julday(ty, tm_, td, 12.0), tl)
    add_jd("jie-%s-before" % pn, t - (12 + 7 * i) * MIN, co, so, la, lo, "male" if i % 2 else "female", "%d min before Sun=%d" % (12 + 7 * i, tl))
    add_jd("jie-%s-after" % pn, t + (9 + 5 * i) * MIN, co, so, la, lo, "female" if i % 2 else "male", "%d min after Sun=%d" % (9 + 5 * i, tl))

# 2. midnight and the 子-hour boundary (clock vs true solar time pull apart)
add("zi-urumqi-2301", 1993, 11, 3, 1, 5, 8, 8, 43.83, 87.62, "male", "Beijing clock at 87.6E: TST about 23:10 the previous day")
add("zi-urumqi-2258", 1993, 11, 3, 0, 40, 8, 8, 43.83, 87.62, "female", "TST just before 23:00")
add("zi-vigo-0002", 2007, 7, 14, 1, 43, 2, 1, 42.24, -8.72, "male", "CEST at 8.7W: TST near midnight")
add("zi-vigo-2357", 2007, 7, 14, 1, 33, 2, 1, 42.24, -8.72, "female", "TST just before midnight")
add("mid-clock-2359", 1971, 12, 31, 23, 59, 9, 9, 35.68, 139.69, "female", "clock 23:59 on New Year's Eve")
add("mid-clock-0001", 1972, 1, 1, 0, 1, 9, 9, 35.68, 139.69, "male", "clock 00:01")
add("hour-edge-0059", 2015, 6, 10, 1, 3, 8, 8, 31.23, 121.47, "male", "TST near 01:00 (子/丑 edge)")
add("hour-edge-1300", 1962, 2, 20, 13, 14, 8, 8, 39.9, 116.4, "female", "TST near 13:00 with EoT -14 min")

# 3. southern hemisphere, odd zones, far west
add("south-syd-dst", 1999, 1, 15, 14, 20, 11, 10, -33.87, 151.21, "female", "Sydney, DST")
add("south-cpt", 1978, 6, 21, 6, 5, 2, 2, -33.92, 18.42, "male", "Cape Town, winter solstice dawn")
add("south-punta", 2019, 12, 26, 3, 30, -3, -3, -53.16, -70.91, "female", "53S")
add("zone-0530", 1947, 8, 15, 0, 1, 5.5, 5.5, 28.61, 77.21, "male", "+5:30")
add("zone-0545", 2001, 4, 14, 5, 45, 5.75, 5.75, 27.7, 85.32, "female", "+5:45")
add("zone-chatham", 2010, 10, 10, 10, 10, 13.75, 12.75, -43.95, -176.56, "male", "+12:45 std, +13:45 DST, lon 176.6W")
add("west-samoa", 1985, 3, 3, 22, 22, -11, -11, -14.27, -170.7, "female", "UTC-11")
add("west-adak", 2020, 9, 9, 9, 9, -9, -10, 51.88, -176.66, "male", "176.7W, DST")

# 4. high latitudes
add("polar-tromso-sum", 1991, 6, 15, 12, 30, 2, 1, 69.65, 18.96, "female", "inside the circle, midnight sun")
add("polar-longyear-win", 2004, 12, 20, 3, 15, 1, 1, 78.22, 15.65, "male", "78N polar night")
add("polar-mcmurdo", 1998, 7, 1, 18, 0, 12, 12, -77.85, 166.67, "female", "78S")
add("polar-murmansk", 1969, 3, 21, 23, 50, 3, 3, 68.97, 33.08, "male", "69N at the equinox")
add("high-6600", 1983, 10, 5, 16, 40, 2, 2, 66.0, 25.7, "female", "66.0N, just outside the circle")
add("high-6650", 2031, 5, 5, 7, 7, 3, 2, 66.5, 25.7, "male", "66.5N, about 4 arcmin outside the circle")
add("high-6660", 1957, 9, 9, 21, 9, 2, 2, 66.6, 25.7, "female", "66.6N, just inside the circle")
add("high-anchorage", 1964, 3, 27, 17, 36, -10, -10, 61.22, -149.9, "male", "61N")

# 5. calendar edges
add("old-1583", 1583, 3, 1, 9, 30, 1, 1, 41.9, 12.5, "male", "first supported year")
add("old-1583-dec", 1583, 12, 31, 23, 30, 0, 0, 51.5, -0.12, "female", "1583, year end")
add("old-1600-leap", 1600, 2, 29, 12, 0, 1, 1, 48.85, 2.35, "female", "1600-02-29 (leap in Gregorian)")
add("old-1700", 1700, 3, 1, 4, 4, 8, 8, 39.9, 116.4, "male", "1700 (not a leap year)")
add("new-2099", 2099, 12, 31, 23, 45, -5, -5, 40.71, -74.0, "male", "last night of 2099")
add("new-2100-feb", 2100, 2, 28, 23, 30, 9, 9, 35.68, 139.69, "female", "2100-02-28 (2100 is not leap)")
add("new-2100-mar", 2100, 3, 1, 0, 30, 9, 9, 35.68, 139.69, "male", "2100-03-01")
add("new-2150", 2150, 7, 7, 7, 7, 8, 8, 22.3, 114.17, "female", "2150")

# 6. Moon on a nakshatra / pada edge (sidereal, Lahiri)
def moon_sid(jd): return lon(jd, swe.MOON, FL | swe.FLG_SIDEREAL)[0]
seeds = [(1986, 5, 5, 13 + 1/3.0 * 0 + 13.333333333 * 7, "nak"), (2012, 9, 9, 13.333333333 * 19, "nak"), (1955, 1, 20, 0.0, "nak0"),
         (1979, 11, 11, 13.333333333 * 3 + 3.333333333, "pada"), (2033, 2, 2, 13.333333333 * 11 + 6.666666667, "pada")]
for i, (y, m, d, target, kind) in enumerate(seeds):
    j0 = swe.julday(y, m, d, 0.0)
    dd = n360(target - moon_sid(j0)) / 13.2
    t = cross(moon_sid, n360(target), j0 + dd - 1.5, j0 + dd + 1.5)
    add_jd("moon-%s%d-before" % (kind, i), t - 3 * MIN, [5.5, -6, 9, 1, -3][i], [5.5, -6, 9, 1, -3][i], [13.08, 41.88, 35.18, 52.52, -23.55][i], [80.27, -87.63, 129.08, 13.4, -46.63][i], "female", "Moon ~1.5' before sidereal %.4f" % target)
    add_jd("moon-%s%d-after" % (kind, i), t + 2 * MIN, [5.5, -6, 9, 1, -3][i], [5.5, -6, 9, 1, -3][i], [13.08, 41.88, 35.18, 52.52, -23.55][i], [80.27, -87.63, 129.08, 13.4, -46.63][i], "male", "Moon ~1' after sidereal %.4f" % target)

# 7. a planet within arcminutes of a sign boundary (tropical)
def ingress(body, y, m, d, target, span):
    j0 = swe.julday(y, m, d, 0.0)
    return cross(lambda t: lon(t, body)[0], target, j0, j0 + span)
t = ingress(swe.SUN, 2016, 3, 18, 0.0, 5);   add_jd("sign-sun-before", t - 40 * MIN, 1, 1, 52.37, 4.9, "female", "Sun ~1.6' before 0 Aries"); add_jd("sign-sun-after", t + 30 * MIN, 1, 1, 52.37, 4.9, "male", "Sun ~1.2' after 0 Aries")
t = ingress(swe.MARS, 1994, 1, 20, 300.0, 20); add_jd("sign-mars-before", t - 90 * MIN, -6, -6, 19.43, -99.13, "male", "Mars ~3' before 0 Aquarius"); add_jd("sign-mars-after", t + 60 * MIN, -6, -6, 19.43, -99.13, "female", "Mars ~2' after 0 Aquarius")
t = ingress(swe.SATURN, 2023, 3, 1, 330.0, 20); add_jd("sign-saturn-before", t - 600 * MIN, 3, 2, 60.17, 24.94, "female", "Saturn ~3' before 0 Pisces")
_j0 = swe.julday(1960, 6, 6, 0.0); _dd = n360(180.0 - lon(_j0, swe.MOON)[0]) / 13.2
t = cross(lambda x: lon(x, swe.MOON)[0], 180.0, _j0 + _dd - 1.5, _j0 + _dd + 1.5);  add_jd("sign-moon-before", t - 2 * MIN, 10, 10, -37.81, 144.96, "male", "Moon ~1' before 0 Libra"); add_jd("sign-moon-after", t + 2 * MIN, 10, 10, -37.81, 144.96, "female", "Moon ~1' after 0 Libra")

# 8. station days
def station(body, y, m, d, span):
    j0 = swe.julday(y, m, d, 0.0); f = lambda t: lon(t, body)[1]
    a, b = j0, j0 + span; fa = f(a)
    # coarse scan for a sign change of the speed, then bisection
    step = 0.25; t = a
    while t < b:
        if (f(t) > 0) != (f(t + step) > 0): a, b = t, t + step; break
        t += step
    else: raise SystemExit("no station found")
    while b - a > 1e-6:
        c = (a + b) / 2
        if (f(c) > 0) == (f(a) > 0): a = c
        else: b = c
    return (a + b) / 2
t = station(swe.MERCURY, 2021, 9, 20, 20); add_jd("stn-mercury-before", t - 3 / 24, -5, -5, 43.65, -79.38, "female", "3 h before Mercury stations retrograde"); add_jd("stn-mercury-after", t + 3 / 24, -5, -5, 43.65, -79.38, "male", "3 h after Mercury stations retrograde")
t = station(swe.VENUS, 2015, 9, 1, 20);   add_jd("stn-venus-direct", t + 5 / 24, 2, 2, 30.04, 31.24, "female", "5 h after Venus stations direct")
t = station(swe.JUPITER, 1980, 4, 10, 30); add_jd("stn-jupiter", t - 8 / 24, 7, 7, 13.75, 100.5, "male", "8 h before Jupiter stations direct")
t = station(swe.SATURN, 2008, 12, 20, 30); add_jd("stn-saturn", t + 12 / 24, -8, -8, 49.28, -123.12, "female", "12 h after Saturn stations retrograde")

# 9. sixty plain random births (seeded), 1900-2060, anywhere between 60S and 66N; the zone is simply the nearest
#    whole hour to the longitude, sometimes with an invented hour of DST
import random
rnd = random.Random(20261210)
for i in range(60):
    lo = round(rnd.uniform(-180, 180), 2); la = round(rnd.uniform(-60, 66), 2); so = round(lo / 15.0); co = so + (1 if rnd.random() < 0.25 else 0)
    add("rand-%02d" % i, rnd.randint(1900, 2060), rnd.randint(1, 12), rnd.randint(1, 28), rnd.randint(0, 23), rnd.randint(0, 59), co, so, la, lo, rnd.choice(["male", "female"]), "random")

# 10. twenty random births inside the polar circles (both hemispheres), to exercise the rising-point rule and Porphyry
for i in range(20):
    lo = round(rnd.uniform(-180, 180), 2); la = round(rnd.uniform(66.8, 89.0), 2) * (1 if i % 2 else -1); so = round(lo / 15.0)
    add("rpolar-%02d" % i, rnd.randint(1920, 2050), rnd.randint(1, 12), rnd.randint(1, 28), rnd.randint(0, 23), rnd.randint(0, 59), so, so, la, lo, rnd.choice(["male", "female"]), "random polar")
# 11. odd corners
add("corner-equator-180", 1977, 7, 7, 12, 0, 12, 12, 0.0, 180.0, "female", "equator, 180E")
add("corner-equator-m180", 1977, 7, 7, 12, 0, -12, -12, 0.0, -179.99, "male", "equator, 180W")
add("corner-greenwich-0", 2000, 1, 1, 0, 0, 0, 0, 0.0, 0.0, "female", "0N 0E at 2000-01-01 00:00")
add("corner-leap-sec", 2016, 12, 31, 23, 59, 0, 0, 51.5, -0.12, "male", "minute of the 2016 leap second")
add("far-2600", 2600, 6, 15, 12, 0, 1, 1, 48.2, 16.37, "female", "year 2600 (Delta-T is a guess this far out)")
add("far-2999", 2999, 12, 31, 12, 0, -5, -5, 40.71, -74.0, "male", "last supported year")

# 12. three minutes either side of twelve more 節 (all twelve month boundaries), random places and whole-hour zones
for i in range(12):
    yy = 1950 + 7 * i; target = (315 + 30 * i) % 360
    t = sun_term(swe.julday(yy, (1 + i) % 12 + 1, 6, 12.0), target)
    lo = round(rnd.uniform(-180, 180), 2); la = round(rnd.uniform(-55, 60), 2); so = round(lo / 15.0)
    add_jd("jie3-%02d-before" % i, t - 3 * MIN, so, so, la, lo, "male" if i % 2 else "female", "3 min before Sun=%d" % target)
    add_jd("jie3-%02d-after" % i, t + 3 * MIN, so, so, la, lo, "female" if i % 2 else "male", "3 min after Sun=%d" % target)

ids = [c["id"] for c in charts]; assert len(ids) == len(set(ids))
json.dump(charts, open("charts.json", "w"), indent=0, ensure_ascii=False)
print(len(charts), "charts")
