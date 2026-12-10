"""review/astro_ref.py -- small independent astronomy helpers on top of pyswisseph (Moshier mode,
no data files). Shares no code with seidan (which uses astronomy-engine, lunar-javascript, iztro)."""
import math, os
import swisseph as swe

# Default: the built-in Moshier ephemeris (no files). With SE_EPHE_PATH pointing at a folder holding the Swiss
# Ephemeris data files (sepl_*.se1, semo_*.se1: JPL DE431 compressed), those are used for the planets instead.
if os.environ.get("SE_EPHE_PATH"):
    swe.set_ephe_path(os.environ["SE_EPHE_PATH"]); FL = swe.FLG_SWIEPH | swe.FLG_SPEED
else:
    FL = swe.FLG_MOSEPH | swe.FLG_SPEED
swe.set_sid_mode(swe.SIDM_LAHIRI)

def jd_ut(y, m, d, hh, mm, clockoff):
    """JD(UT) of a wall-clock moment (proleptic Gregorian)."""
    return swe.julday(y, m, d, hh + mm / 60.0, swe.GREG_CAL) - clockoff / 24.0

def n360(x): return x % 360.0
def sdiff(a, b): return (a - b + 180.0) % 360.0 - 180.0   # signed a-b in (-180,180]

def lon(jd, body, flags=FL):
    r, _ = swe.calc_ut(jd, body, flags)
    return r[0], r[3]

def sun_lon(jd): return lon(jd, swe.SUN)[0]

def cross(f, target, jd0, jd1, tol=1e-7):
    """bisection: instant in [jd0, jd1] where f(jd) crosses target going forward (f increasing mod 360)."""
    g = lambda t: sdiff(f(t), target)
    a, b = jd0, jd1
    ga, gb = g(a), g(b)
    assert ga <= 0 <= gb, (ga, gb)
    while b - a > tol:
        c = (a + b) / 2
        if g(c) <= 0: a = c
        else: b = c
    return (a + b) / 2

def sun_term(jd_near, target):
    """instant nearest jd_near (within ~20 days) at which the Sun's apparent longitude = target."""
    d = sdiff(target, sun_lon(jd_near))            # degrees still to go (signed)
    g = jd_near + d / 0.9856
    return cross(sun_lon, target, g - 2, g + 2)

def prev_next_jie(jd):
    """the 節 (Sun at 315+30k degrees) before and after jd -> (jd_prev, lon_prev, jd_next, lon_next)."""
    L = sun_lon(jd)
    k = math.floor(n360(L - 315.0) / 30.0)
    lp = n360(315.0 + 30.0 * k); ln = n360(lp + 30.0)
    return sun_term(jd, lp), lp, sun_term(jd, ln), ln

def revjul(jd):
    y, m, d, h = swe.revjul(jd, swe.GREG_CAL)
    return y, m, d, h
