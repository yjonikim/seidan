"""golden/tools/ref_astro.py: the astronomy behind the answer key. Everything here comes from the Swiss
Ephemeris (pyswisseph) and nothing from seidan or the libraries seidan uses.

Needs:  pip install pyswisseph
        pip install --no-deps flatlib      (for the Swiss Ephemeris data files and dignity tables it carries)

Two ways of getting positions out of the Swiss Ephemeris:
  files    the compressed JPL planetary ephemeris (sepl_*.se1, semo_*.se1). The stored key was made this way.
  moshier  another theory, built into the program. It is up to 1" off the files for the planets, 3" for the Moon and 8"
           for Pluto: good for a second opinion on the key, not for making it again to the last digit."""
import importlib.util
import math
import os

import swisseph as swe

BODIES = [("Sun", swe.SUN), ("Moon", swe.MOON), ("Mercury", swe.MERCURY), ("Venus", swe.VENUS), ("Mars", swe.MARS),
          ("Jupiter", swe.JUPITER), ("Saturn", swe.SATURN), ("Uranus", swe.URANUS), ("Neptune", swe.NEPTUNE), ("Pluto", swe.PLUTO)]
ID = dict(BODIES)
EPH = swe.FLG_SWIEPH


def setup(moshier=False, ephe=None):
    """choose the ephemeris; returns a one-line description that is stored in the key"""
    global EPH
    swe.set_sid_mode(swe.SIDM_LAHIRI)
    version = "pyswisseph %s (Swiss Ephemeris %s)" % (dist_version("pyswisseph"), swe.version)
    if ephe is None:
        spec = importlib.util.find_spec("flatlib")
        if spec is None:
            raise SystemExit("No ephemeris files. Run: pip install --no-deps flatlib   (or pass --ephe DIR)")
        ephe = os.path.join(os.path.dirname(spec.origin), "resources", "swefiles")
    swe.set_ephe_path(ephe)                                      # the fixed stars are read from here either way
    if moshier:
        EPH = swe.FLG_MOSEPH
        return version + ", built-in Moshier ephemeris"
    EPH = swe.FLG_SWIEPH
    _, used = swe.calc_ut(swe.julday(1700, 1, 1, 0.0), swe.MOON, EPH)
    if not used & swe.FLG_SWIEPH:
        raise SystemExit("No Swiss Ephemeris data files (sepl_12, sepl_18, semo_12, semo_18) in " + ephe)
    return version + ", JPL-based data files sepl/semo_12 and _18 (as shipped in flatlib %s)" % dist_version("flatlib")


def dist_version(name):
    from importlib import metadata
    try:
        return metadata.version(name)
    except metadata.PackageNotFoundError:
        return "?"


# ---------------------------------------------------------------- small helpers
def n360(x):
    x = math.fmod(x, 360.0)
    return x + 360.0 if x < 0 else x


def sdiff(a, b):
    """a - b as a signed angle, -180..180"""
    return (a - b + 180.0) % 360.0 - 180.0


def hours(s):
    """'+5:45' / '-3.5' -> hours"""
    if isinstance(s, (int, float)):
        return float(s)
    sign = -1.0 if s.strip().startswith("-") else 1.0
    t = s.strip().lstrip("+-")
    if ":" in t:
        h, m = t.split(":")
        return sign * (int(h) + int(m) / 60.0)
    return sign * float(t)


def jd_of(date, time, clock):
    """Julian day (UT) of a wall-clock moment, Gregorian calendar throughout"""
    y, m, d = map(int, date.split("-"))
    hh, mm = map(int, time.split(":"))
    return swe.julday(y, m, d, hh + mm / 60.0, swe.GREG_CAL) - hours(clock) / 24.0


def cal(jd):
    """-> (year, month, day, minutes since midnight)"""
    y, m, d, h = swe.revjul(jd, swe.GREG_CAL)
    return y, m, d, h * 60.0


def jdn(y, m, d):
    """Julian day number of a civil date (the integer that starts at noon)"""
    return int(swe.julday(y, m, d, 12.0, swe.GREG_CAL) + 0.5)


def ymd(jd):
    y, m, d, _ = cal(jd + 1e-6)                                  # a tenth of a second, so 00:00 is not read as the day before
    return "%04d-%02d-%02d" % (y, m, d)


def iso(jd):
    """UT to the second"""
    y, m, d, _ = cal(jd + 0.5 / 86400)
    s = int(((jd + 0.5 / 86400 + 0.5) % 1.0) * 86400)
    return "%04d-%02d-%02dT%02d:%02d:%02dZ" % (y, m, d, s // 3600, s // 60 % 60, s % 60)


# ---------------------------------------------------------------- positions
def lon(jd, name):
    """apparent geocentric ecliptic longitude of date"""
    r, used = swe.calc_ut(jd, ID[name], EPH)
    if not used & EPH:
        raise RuntimeError("the ephemeris asked for was not used for %s at %s" % (name, jd))
    return r[0]


def sidereal_lon(jd, body):
    return swe.calc_ut(jd, body, EPH | swe.FLG_SIDEREAL)[0][0]


def obliquity(jd):
    return swe.calc_ut(jd, swe.ECL_NUT, EPH)[0][0]


def ayanamsa(jd):
    """Lahiri -> (true, i.e. with nutation; mean)"""
    return swe.get_ayanamsa_ex_ut(jd, EPH)[1], swe.get_ayanamsa_ex_ut(jd, EPH | swe.FLG_NONUT)[1]


def houses(jd, lat, lng):
    """-> (system, [12 cusps], asc, mc, armc). Placidus, or Porphyry where the Swiss Ephemeris says Placidus fails"""
    try:
        cusps, am = swe.houses_ex(jd, lat, lng, b"P", EPH)
        system = "Placidus"
    except swe.Error:
        cusps, am = swe.houses_ex(jd, lat, lng, b"O", EPH)
        system = "Porphyry"
    return system, list(cusps[:12]), am[0], am[1], am[2]


def angles_from_armc(armc, lat, eps):
    """Ascendant and MC of a given sidereal time (degrees), from the Swiss house routine"""
    _, am = swe.houses_armc(armc, lat, eps, b"O")
    return am[0], am[1]


def altitude(jd, lat, lng, ecl_lon):
    """height of an ecliptic point above the true horizon, degrees, no refraction"""
    return swe.azalt(jd, swe.ECL2HOR, (lng, lat, 0.0), 0.0, 0.0, (ecl_lon, 0.0, 1.0))[1]


# ---------------------------------------------------------------- searches
def crossing(f, target, a, b, eps=1e-9):
    """instant in [a, b] at which the increasing angle f(jd) passes target"""
    ga, gb = sdiff(f(a), target), sdiff(f(b), target)
    if not ga <= 0 <= gb:
        raise ValueError("no crossing of %s between %s and %s" % (target, a, b))
    while b - a > eps:
        c = (a + b) / 2
        if sdiff(f(c), target) <= 0:
            a = c
        else:
            b = c
    return (a + b) / 2


def sun_at(target, near):
    """instant nearest `near` at which the Sun stands at a longitude"""
    f = lambda t: lon(t, "Sun")
    g = near + sdiff(target, f(near)) / 0.98565
    return crossing(f, target, g - 3, g + 3)


def elongation(jd):
    return n360(lon(jd, "Moon") - lon(jd, "Sun"))


def moon_phase_at(target, near):
    """instant nearest `near` at which Moon minus Sun equals target degrees"""
    g = near + sdiff(target, elongation(near)) / 12.19
    return crossing(elongation, target, g - 1.6, g + 1.6)


def last_syzygy(jd):
    """the last new or full moon at or before jd -> (is new moon, instant)"""
    e = elongation(jd)
    target, gone = (0.0, e) if e < 180 else (180.0, e - 180.0)
    t = crossing(elongation, target, jd - gone / 11.6 - 0.3, jd) if gone < 1 else crossing(elongation, target, jd - gone / 11.6 - 0.5, jd - gone / 15.6)
    return target == 0.0, t


def rise_set(jd, lat, lng, what):
    """next sunrise ('rise') or sunset ('set') within two days after jd: upper limb, standard refraction, sea level.
    None if there is none. (The Swiss routine only looks about a day ahead, so near the polar night it is asked again.)"""
    flag = swe.CALC_RISE if what == "rise" else swe.CALC_SET
    for k in range(5):
        res, t = swe.rise_trans(jd + 0.5 * k, swe.SUN, flag, (lng, lat, 0.0), 1013.25, 15.0, EPH)
        if res == 0:
            return t[0] if t[0] <= jd + 2 else None
    return None


def grazes(jd, lat, lng):
    """does the Sun touch the horizon without clearly crossing it within a day and a half? Then no two programs agree"""
    if abs(lat) < 60:
        return False
    h = [altitude(jd + k / 144.0, lat, lng, lon(jd + k / 144.0, "Sun")) for k in range(-216, 217)]
    return any(abs(b + 0.833) < 0.15 and (b - a) * (c - b) <= 0 for a, b, c in zip(h, h[1:], h[2:]))


def last_sunrise(jd, lat, lng):
    """the last sunrise at or before jd, looking back at most two days"""
    t, best = jd - 2.0, None
    while True:
        r = rise_set(t, lat, lng, "rise")
        if r is None or r > jd:
            return best
        best, t = r, r + 0.01
