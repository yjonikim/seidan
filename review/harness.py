#!/usr/bin/env python3
"""review/harness.py -- fresh-eyes comparison of seidan against references that share no code with it.

  python3 review/make_charts.py        # writes review/charts.json (owner's public chart + synthetic edge cases)
  python3 review/harness.py [-v]       # runs chart.js on every chart, prints ONLY disagreements + a summary

What is compared (seidan side = text printed by `node chart.js ... --full --asof 2026-12-10`, plus the
same quantities unrounded from review/probe.js; reference side = pyswisseph in Moshier mode and
from-scratch code in this file):
  WEST   10 longitudes, Rx flags, Asc, MC, 12 cusps (Placidus; Porphyry inside the polar circles),
         whole-sign and quadrant house numbers, sect, Fortune and Spirit, true obliquity, RAMC
  JYOT   Lahiri ayanamsa, sidereal longitudes of Lagna + 7 grahas + mean Rahu/Ketu, sign, house, nakshatra,
         pada, 16 vargas (D1..D60), tithi / nitya yoga / karana / civil vara, vimshottari balance, lords and
         start dates
  BAZI   true solar time, four pillars from solar-term instants, luck direction, start offset, luck pillars
  ZWDS   lunar date (own lunisolar calendar from new moons and zhongqi), Life and Body palace, bureau,
         Zi Wei and Tian Fu positions from first principles
  TIMING progressed Sun..Saturn (day for a year, 365.2422-day year) and the solar arc
Tolerances: 1.0' on printed longitudes/cusps (the print is rounded to the minute, so a real 0.5' can show
as 1'), exact for signs / pillars / nakshatra / pada, 1 day for dasha dates. Unrounded values are also
compared and the largest differences are reported in the summary so the size of the agreement is visible.
Categorical mismatches that happen only because a body sits within BOUNDARY_ARCSEC of a boundary on the
reference side are listed separately as "edge" (they cannot be settled at arcsecond level)."""
import json, math, os, re, subprocess, sys, collections
from concurrent.futures import ThreadPoolExecutor
import swisseph as swe
from astro_ref import *
import cn_ref

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
ASOF = "2026-12-10"; ASOF_JD = swe.julday(2026, 12, 10, 12.0)
VERBOSE = "-v" in sys.argv
TOL_MIN = 1.0            # arcminutes, printed longitudes
BOUNDARY_ARCSEC = 1.0    # slack added to the measured longitude difference when deciding whether a categorical
                         # mismatch is fully explained by it ("edge": the two engines put the body on opposite
                         # sides of a boundary that is closer than their own measured difference)

SIGNS = ["Aries","Taurus","Gemini","Cancer","Leo","Virgo","Libra","Scorpio","Sagittarius","Capricorn","Aquarius","Pisces"]
RASI = ["Mesha","Vrishabha","Mithuna","Karka","Simha","Kanya","Tula","Vrischika","Dhanu","Makara","Kumbha","Meena"]
RASI3 = ["Mes","Vrs","Mit","Kar","Sim","Kan","Tul","Vrc","Dha","Mak","Kum","Mee"]
NAKS = ["Ashwini","Bharani","Krittika","Rohini","Mrigashira","Ardra","Punarvasu","Pushya","Ashlesha","Magha","P.Phalguni","U.Phalguni",
        "Hasta","Chitra","Swati","Vishakha","Anuradha","Jyeshtha","Mula","P.Ashadha","U.Ashadha","Shravana","Dhanishta","Shatabhisha",
        "P.Bhadrapada","U.Bhadrapada","Revati"]
DASHA = [("Ketu",7),("Venus",20),("Sun",6),("Moon",10),("Mars",7),("Rahu",18),("Jupiter",16),("Saturn",19),("Mercury",17)]
AB = {"Ketu":"Ke","Venus":"Ve","Sun":"Su","Moon":"Mo","Mars":"Ma","Rahu":"Ra","Jupiter":"Ju","Saturn":"Sa","Mercury":"Me"}
TITHI = ["Pratipada","Dvitiya","Tritiya","Chaturthi","Panchami","Shashthi","Saptami","Ashtami","Navami","Dashami","Ekadashi","Dvadashi","Trayodashi","Chaturdashi"]
NITYA = ["Vishkambha","Priti","Ayushman","Saubhagya","Shobhana","Atiganda","Sukarma","Dhriti","Shula","Ganda","Vriddhi","Dhruva","Vyaghata","Harshana",
         "Vajra","Siddhi","Vyatipata","Variyan","Parigha","Shiva","Siddha","Sadhya","Shubha","Shukla","Brahma","Indra","Vaidhriti"]
KARANA7 = ["Bava","Balava","Kaulava","Taitila","Gara","Vanija","Vishti"]
VARA = ["Ravivara","Somavara","Mangalavara","Budhavara","Guruvara","Shukravara","Shanivara"]
BODIES = [("Sun", swe.SUN), ("Moon", swe.MOON), ("Mercury", swe.MERCURY), ("Venus", swe.VENUS), ("Mars", swe.MARS), ("Jupiter", swe.JUPITER),
          ("Saturn", swe.SATURN), ("Uranus", swe.URANUS), ("Neptune", swe.NEPTUNE), ("Pluto", swe.PLUTO)]

# ------------------------------------------------------------------ parsing seidan's printed text
DM = r"(\d+)°(\d+)′ ([A-Za-z]+)"
def dm_to_lon(d, m, sign, table=SIGNS): return table.index(sign) * 30 + int(d) + int(m) / 60.0

def parse_cli(txt):
    o = {"west": {}, "cusps": {}, "jy": {}, "prog": {}, "vargas": {}, "zw": {}}
    sec = None; lines = txt.split("\n")
    for i, ln in enumerate(lines):
        if ln.startswith("=== "):
            sec = ln.split()[1]
            if sec == "BAZI": o["tst"] = re.search(r"hour from (\d+):(\d+) true solar", ln).groups()
            if sec == "ZWDS": m = re.search(r"\((.+?), lunar (.+?)\)", ln); o["zw"]["bureau"], o["zw"]["lunar"] = m.group(1), m.group(2); o["zw"]["pal"] = []
            if sec == "JYOTISH": m = re.search(r"ayanamsa (\d+)°(\d+)′", ln); o["ayan"] = int(m.group(1)) + int(m.group(2)) / 60.0
            continue
        if sec == "WESTERN":
            m = re.match(r"(\w+)\s+" + DM + r"\s+WS(\d+) P(\S+)(?: Po(\d+))?(\s+Rx)?", ln)
            if m: o["west"][m.group(1)] = dict(lon=dm_to_lon(*m.group(2, 3, 4)), ws=int(m.group(5)), ph=m.group(6), po=m.group(7), rx=bool(m.group(8))); continue
            m = re.match(r"(Asc|MC)\s+" + DM + r"$", ln)
            if m: o[m.group(1).lower()] = dm_to_lon(*m.group(2, 3, 4)); continue
            if ln.startswith("Placidus cusps:"): o["cusp_sys"] = "P"
            if ln.startswith("Porphyry cusps:"): o["cusp_sys"] = "O"
            m = re.match(r"\s+(\d+):\s+" + DM + r"$", ln)
            if m: o["cusps"][int(m.group(1))] = dm_to_lon(*m.group(2, 3, 4)); continue
            if ln.endswith(" chart.") and ln.split()[0] in ("Diurnal", "Nocturnal"): o["day"] = ln.startswith("Diurnal")
            m = re.match(r"Fortune\s+" + DM + r"\s+Spirit\s+" + DM, ln)
            if m: o["fortune"] = dm_to_lon(*m.group(1, 2, 3)); o["spirit"] = dm_to_lon(*m.group(4, 5, 6))
            m = re.match(r"\s+(\w+)\s+(conjunct|sextile|square|trine|opposite)\s+(\w+)\s+(\d+)°(\d+)′\s*(applying|separating)?\s*(out of sign)?", ln)
            if m: o.setdefault("asp", {})[(m.group(1), m.group(3))] = (m.group(2), int(m.group(4)) + int(m.group(5)) / 60.0, m.group(6) or "", bool(m.group(7)))
            m = re.match(r"\s+(Sun|Moon|Mercury|Venus|Mars|Jupiter|Saturn)\s+(.*?)\s+bound:(\w+)\s+face:(\w+)\s*(of sect|out of sect)?\s*$", ln)
            if m: o.setdefault("dig", {})[m.group(1)] = (set(x.strip() for x in m.group(2).split(",")), m.group(3), m.group(4), m.group(5) or "")
            if ln.startswith("Solar phase:"): o["phase"] = {mm_.group(1): (mm_.group(2).lower(), mm_.group(3)) for mm_ in re.finditer(r"(\w+) (CAZIMI|combust|under the beams|free of the beams), (\w+)", ln)}
            m = re.match(r"Planetary day: (\w+) · planetary hour: (\w+) \((day|night) hour (\d+) of 12", ln)
            if m: o["phour"] = m.groups()
            if ln.startswith("Planetary hour: unavailable"): o["phour"] = None
            m = re.match(r"Prenatal syzygy: (New|Full) Moon .* at " + DM + r", ([\d.]+) days before birth", ln)
            if m: o["syz"] = (m.group(1), dm_to_lon(*m.group(2, 3, 4)), float(m.group(5)))
        elif sec == "BAZI":
            m = re.match(r"Year (\S+)\s+Month (\S+)\s+Day (\S+)\s+Hour (\S+)", ln)
            if m: o["pillars"] = list(m.groups())
            m = re.match(r"十神: (\S+)\(年\) (\S+)\(月\) (\S+) (\S+)\(時\)", ln)
            if m: o["gods"] = list(m.groups())
            if ln.startswith("Hidden stems:"): o["hidden"] = [re.findall(r"(\S)·(\S+?)(?=[ \]])", seg) for seg in re.findall(r"\[(.*?\])", ln.replace("]", "]]"))]
            m = re.match(r"空亡 \(day (\S\S)\)", ln)
            if m: o["void"] = m.group(1)
            m = re.search(r"Conception pillar 胎元 (\S\S)", ln)
            if m: o["taiyuan"] = m.group(1)
            m = re.match(r"Lunar date: (\S+)", ln)
            if m: o["bz_lunar"] = m.group(1)
            m = re.match(r"Luck pillars \((\w+), start (\d+)y (\d+)m (\d+)d after birth\)", ln)
            if m:
                o["luck_dir"] = m.group(1); o["luck_off"] = tuple(int(x) for x in m.group(2, 3, 4))
                o["luck"] = re.findall(r"(\S\S)·\S+?@(\d+)\((\d+)\)", lines[i + 1])
                o["luck_gods"] = re.findall(r"\S\S·(\S+?)@", lines[i + 1])
        elif sec == "ZWDS":
            m = re.match(r"(\S)(\S) (\S+)\s+(.*)$", ln)
            if m and not ln.startswith("   "): o["zw"]["pal"].append(dict(stem=m.group(1), branch=m.group(2), name=m.group(3), rest=m.group(4)))
        elif sec == "JYOTISH":
            m = re.match(r"(\w+)\s+" + DM + r"\s+H(\d+)\s+(\S+) \((\d)\) \[(\w+)\]\s+D9 (\w+)(\s+Rx)?", ln)
            if m: o["jy"][m.group(1)] = dict(lon=dm_to_lon(m.group(2), m.group(3), m.group(4), RASI), sign=m.group(4), house=int(m.group(5)), nak=m.group(6),
                                             pada=int(m.group(7)), lord=m.group(8), d9=m.group(9)); continue
            m = re.match(r"Vargas \(Parashara\):\s+(.*)$", ln) or re.match(r"Vargas D16-D60 \(Parashara\):\s+(.*)$", ln)
            if m:
                cols = m.group(1).split()
                for k in range(1, 11):
                    p = lines[i + k].split()
                    o["vargas"].setdefault(p[0], {}).update(dict(zip(cols, p[1:1 + len(cols)])))
            m = re.match(r"Panchanga: (\w+) · (\w+) (\w+) · (\w+) yoga · (\w+) karana", ln)
            if m: o["panch"] = m.groups(); mm_ = re.search(r"sunrise-based vara: (\w+)", ln); o["risevara"] = mm_.group(1) if mm_ else None
            m = re.match(r"Sadhe Sati .*: transit Saturn (\w+), (\d+)th from natal Moon", ln)
            if m: o["sadhe"] = (m.group(1), int(m.group(2)))
            for a_, b_, yy_, mm2 in re.findall(r"(\w\w)/(\w\w)@(\d+)\.(\d+)", ln): o.setdefault("ads", []).append((a_, b_, int(yy_), int(mm2)))
            m = re.match(r"Vimshottari .*balance at birth: (\w+) ([\d.]+)y", ln)
            if m:
                o["bal"] = (m.group(1), float(m.group(2)))
                o["mds"] = re.findall(r"(\w\w)@(\d+)\.(\d+)", lines[i + 1])
        elif sec == "TIMING":
            m = re.match(r"Solar arc: ([\d.]+)°", ln)
            if m: o["arc"] = float(m.group(1))
            m = re.match(r"\s+p(Sun|Moon|Mercury|Venus|Mars|Jupiter|Saturn)\s+" + DM, ln)
            if m: o["prog"][m.group(1)] = dm_to_lon(*m.group(2, 3, 4))
            m = re.match(r"\s+(pMC alt|pAsc alt|pMC|pAsc)\s+" + DM, ln)
            if m: o.setdefault("pang", {})[m.group(1)] = dm_to_lon(*m.group(2, 3, 4))
    return o

def run_cli(c):
    off = lambda x: ("%+g" % x)
    cmd = ["node", os.path.join(ROOT, "chart.js"), c["date"], c["time"], off(c["clockoff"]), off(c["stdoff"]), str(c["lat"]), str(c["lon"]), c["gender"], "--full", "--asof", ASOF]
    r = subprocess.run(cmd, capture_output=True, text=True, cwd=ROOT)
    return r.stdout, r.stderr, r.returncode

# ------------------------------------------------------------------ reference side
def eps_true(jd): return swe.calc_ut(jd, swe.ECL_NUT, EPH)[0][0]

def ref_west(c, jd):
    R = {"lon": {}, "spd": {}}
    for name, b in BODIES: R["lon"][name], R["spd"][name] = lon(jd, b)
    polar = abs(c["lat"]) >= 90.0 - eps_true(jd)
    R["sys"] = "O" if polar else "P"
    cusps, ascmc = swe.houses_ex(jd, c["lat"], c["lon"], b"O" if polar else b"P", EPH)
    R["cusps"] = list(cusps); R["asc"], R["mc"], R["armc"] = ascmc[0], ascmc[1], ascmc[2]
    R["eps"] = eps_true(jd)
    # sect, from the defining geometry: altitude of the Sun's ecliptic point (latitude 0), own formula
    e = math.radians(R["eps"]); l = math.radians(R["lon"]["Sun"])
    ra = math.atan2(math.sin(l) * math.cos(e), math.cos(l)); dec = math.asin(math.sin(e) * math.sin(l))
    H = math.radians(R["armc"]) - ra; ph = math.radians(c["lat"])
    R["sun_alt"] = math.degrees(math.asin(math.sin(ph) * math.sin(dec) + math.cos(ph) * math.cos(dec) * math.cos(H)))
    R["day"] = R["sun_alt"] > 0
    s, m_, a = R["lon"]["Sun"], R["lon"]["Moon"], R["asc"]
    R["fortune"] = n360(a + m_ - s) if R["day"] else n360(a + s - m_)
    R["spirit"] = n360(a + s - m_) if R["day"] else n360(a + m_ - s)
    return R

CHALDEAN = ["Saturn", "Jupiter", "Mars", "Sun", "Venus", "Mercury", "Moon"]
DAYRULER = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn"]
def ref_rise(c, jd):
    """-> (day ruler, hour ruler, 'day'|'night', hour number, minutes from the nearest edge, weekday of the last sunrise
    on the birth clock (0 = Sunday), minutes from that sunrise) or None where the Sun does not rise or set"""
    geo = (c["lon"], c["lat"], 0.0)
    def ev(t, kind):
        try:
            res, tr = swe.rise_trans(t, swe.SUN, kind, geo, 1013.25, 10.0, EPH)
            return tr[0] if res == 0 else None
        except Exception: return None
    rise = None; t = jd - 1.6
    for _ in range(6):                                   # last sunrise at or before birth
        r = ev(t, swe.CALC_RISE)
        if r is None: return None
        if r > jd: break
        rise = r; t = r + 0.01
    if rise is None or jd - rise > 1.5: return None
    sset = ev(rise, swe.CALC_SET); nrise = ev(rise + 0.01, swe.CALC_RISE)
    if sset is None or nrise is None or nrise - rise > 1.5: return None
    wd = (int(math.floor(rise + c["clockoff"] / 24.0 + 0.5)) + 1) % 7          # 0 = Sunday
    if jd < sset: n = int((jd - rise) / (sset - rise) * 12); kind = "day"; ln_ = (sset - rise) / 12; edge = min((jd - rise) % ln_, ln_ - (jd - rise) % ln_)
    else: n = int((jd - sset) / (nrise - sset) * 12); kind = "night"; ln_ = (nrise - sset) / 12; edge = min((jd - sset) % ln_, ln_ - (jd - sset) % ln_)
    k = n + (12 if kind == "night" else 0)
    hr = CHALDEAN[(CHALDEAN.index(DAYRULER[wd]) + k) % 7]
    return (DAYRULER[wd], hr, kind, n + 1, edge * 1440, wd, (jd - rise) * 1440)

def house_of(cusps, L):
    for h in range(12):
        a, b = cusps[h], cusps[(h + 1) % 12]
        if n360(L - a) < n360(b - a): return h + 1
    return 0

def varga(L, D):
    """Parashara divisional sign (0 = Aries) of sidereal longitude L, written from the BPHS rules."""
    s = int(L // 30) % 12; d = L - 30 * int(L // 30); odd = (s % 2 == 0); mode = s % 3   # 0 movable 1 fixed 2 dual
    k = min(D - 1, int(d * D / 30.0))
    if D == 1: return s
    if D == 2: return (4 if d < 15 else 3) if odd else (3 if d < 15 else 4)
    if D == 3: return (s + [0, 4, 8][k]) % 12
    if D == 4: return (s + [0, 3, 6, 9][k]) % 12
    if D == 7: return ((s if odd else s + 6) + k) % 12
    if D == 9: return ((s + [0, 8, 4][mode]) + k) % 12          # movable: itself, fixed: 9th, dual: 5th
    if D == 10: return ((s if odd else s + 8) + k) % 12
    if D == 12: return (s + k) % 12
    if D == 16: return ([0, 4, 8][mode] + k) % 12
    if D == 20: return ([0, 8, 4][mode] + k) % 12
    if D == 24: return ((4 if odd else 3) + k) % 12
    if D == 27: return ([0, 3, 6, 9][s % 4] + k) % 12
    if D == 30:
        if odd: return 0 if d < 5 else 10 if d < 10 else 8 if d < 18 else 2 if d < 25 else 6
        return 1 if d < 5 else 5 if d < 12 else 11 if d < 20 else 9 if d < 25 else 7
    if D == 40: return ((0 if odd else 6) + k) % 12
    if D == 45: return ([0, 4, 8][mode] + k) % 12
    if D == 60: return (s + k) % 12
    raise ValueError(D)
VARGAS = [1, 2, 3, 4, 7, 9, 10, 12, 30, 16, 20, 24, 27, 40, 45, 60]
def near_edge(L, width):
    """arcseconds from L to the nearest multiple of width (degrees)"""
    r = L % width; return min(r, width - r) * 3600

def ref_jyotish(c, jd, W):
    SF = FL | swe.FLG_SIDEREAL
    J = {"ayan": swe.get_ayanamsa_ex_ut(jd, EPH)[1], "lon": {}}
    J["ayan_mean"] = swe.get_ayanamsa_ex_ut(jd, EPH | swe.FLG_NONUT)[1]
    for name, b in BODIES[:7]: J["lon"][name] = lon(jd, b, SF)[0]
    J["lon"]["Rahu"] = lon(jd, swe.MEAN_NODE, SF)[0]; J["lon"]["Ketu"] = n360(J["lon"]["Rahu"] + 180)
    J["lon"]["Lagna"] = n360(W["asc"] - J["ayan"])
    mo, su = J["lon"]["Moon"], J["lon"]["Sun"]
    w = 360.0 / 27; ni = int(mo // w); frac = (mo % w) / w; li = ni % 9
    J["bal"] = (DASHA[li][0], (1 - frac) * DASHA[li][1])
    t0 = jd - frac * DASHA[li][1] * 365.25; J["mds"] = []
    for k in range(9):
        lord, yrs = DASHA[(li + k) % 9]; J["mds"].append((lord, t0)); t0 += yrs * 365.25
    el = n360(mo - su); ti = int(el // 12); kk = int(el // 6)
    J["tithi"] = "Purnima" if ti == 14 else "Amavasya" if ti == 29 else TITHI[ti % 15]
    J["paksha"] = "Shukla" if ti < 15 else "Krishna"
    J["yoga"] = NITYA[int(n360(su + mo) // w)]
    J["karana"] = "Kimstughna" if kk == 0 else ["Shakuni", "Chatushpada", "Naga"][kk - 57] if kk >= 57 else KARANA7[(kk - 1) % 7]
    J["el"] = el; J["sum"] = n360(su + mo)
    y, m, d = (int(x) for x in c["date"].split("-"))
    J["vara"] = VARA[(int(swe.julday(y, m, d, 12.0) + 0.5) + 1) % 7]       # JDN % 7: 0 = Monday
    return J

# ------------------------------------------------------------------ comparison
class Log:
    def __init__(self): self.rows = []; self.n = collections.Counter(); self.maxd = collections.defaultdict(lambda: (0.0, "")); self.conv = []
    def count(self, group, k=1): self.n[group] += k
    def diff(self, cid, group, what, seidan, ref, note=""): self.rows.append(("DIFF", cid, group, what, seidan, ref, note))
    def edge(self, cid, group, what, seidan, ref, note=""): self.rows.append(("edge", cid, group, what, seidan, ref, note))
    def track(self, key, val, cid):
        if abs(val) > abs(self.maxd[key][0]): self.maxd[key] = (val, cid)

def fmt_lon(L, table=SIGNS):
    s = int(L // 30) % 12; d = L - 30 * int(L // 30); return "%d°%05.2f′ %s" % (int(d), (d % 1) * 60, table[s])

def cmp_lon(log, cid, group, what, printed, ref, table=SIGNS, tol=TOL_MIN):
    log.count(group)
    dmin = sdiff(printed, ref) * 60
    if abs(dmin) > tol: log.diff(cid, group, what, fmt_lon(printed, table), fmt_lon(ref, table), "%+.2f′" % dmin)

def compare(c, txt, P, log):
    cid = c["id"]; S = parse_cli(txt)
    y, m, d = (int(x) for x in c["date"].split("-")); hh, mm = (int(x) for x in c["time"].split(":"))
    jd = jd_ut(y, m, d, hh, mm, c["clockoff"])
    # ---------------- WEST
    W = ref_west(c, jd)
    dW = {name: abs(sdiff(next(r for r in P["rows"] if r["body"] == name)["lon"], W["lon"][name])) * 3600 + BOUNDARY_ARCSEC for name, _ in BODIES}
    dW["Asc"] = abs(sdiff(P["asc"], W["asc"])) * 3600 + BOUNDARY_ARCSEC
    for name, _ in BODIES:
        s = S["west"][name]
        cmp_lon(log, cid, "west.lon", name, s["lon"], W["lon"][name])
        pr = next(r for r in P["rows"] if r["body"] == name)
        log.track("west.lon %s (arcsec, unrounded)" % ("Moon" if name == "Moon" else "Pluto" if name == "Pluto" else "others"), sdiff(pr["lon"], W["lon"][name]) * 3600, cid)
        log.count("west.sign")
        if int(pr["lon"] // 30) != int(W["lon"][name] // 30):
            (log.edge if near_edge(W["lon"][name], 30) < dW[name] else log.diff)(cid, "west.sign", name, fmt_lon(pr["lon"]), fmt_lon(W["lon"][name]))
        log.count("west.rx")
        ref_rx = W["spd"][name] < 0
        if s["rx"] != ref_rx:
            (log.edge if abs(W["spd"][name]) < 0.002 else log.diff)(cid, "west.rx", name, s["rx"], ref_rx, "ref speed %+.5f°/d" % W["spd"][name])
        log.count("west.wholesign")
        ws = (int(W["lon"][name] // 30) - int(W["asc"] // 30)) % 12 + 1
        if ws != s["ws"]:
            (log.edge if near_edge(W["lon"][name], 30) < dW[name] or near_edge(W["asc"], 30) < dW["Asc"] else log.diff)(cid, "west.wholesign", name, s["ws"], ws)
        log.count("west.quadrant-house")
        qh = house_of(W["cusps"], W["lon"][name]); got = s["po"] if W["sys"] == "O" else s["ph"]
        if str(qh) != str(got):
            dist = min(abs(sdiff(W["lon"][name], cu)) for cu in W["cusps"]) * 3600
            (log.edge if dist < dW[name] + 4 else log.diff)(cid, "west.quadrant-house", name, got, qh, "ref %.0f″ from a cusp" % dist)
    cmp_lon(log, cid, "west.angles", "Asc", S["asc"], W["asc"]); cmp_lon(log, cid, "west.angles", "MC", S["mc"], W["mc"])
    log.track("west.Asc (arcsec, unrounded)", sdiff(P["asc"], W["asc"]) * 3600, cid); log.track("west.MC (arcsec, unrounded)", sdiff(P["mc"], W["mc"]) * 3600, cid)
    log.track("west.obliquity (arcsec)", (P["epsDeg"] - W["eps"]) * 3600, cid); log.track("west.RAMC (arcsec)", sdiff(P["ramc"], W["armc"]) * 3600, cid)
    log.count("west.cusp-system")
    if S.get("cusp_sys") != W["sys"]: log.diff(cid, "west.cusp-system", "system", S.get("cusp_sys"), W["sys"], "lat %s, 90-eps = %.4f" % (c["lat"], 90 - W["eps"]))
    else:
        pc = P["cusps"] if W["sys"] == "P" else P["porphyry"]
        for h in range(1, 13):
            cmp_lon(log, cid, "west.cusps", "cusp %d (%s)" % (h, W["sys"]), S["cusps"][h], W["cusps"][h - 1])
            log.track("west.cusps %s (arcsec, unrounded)" % ("Placidus" if W["sys"] == "P" else "Porphyry"), sdiff(pc[h], W["cusps"][h - 1]) * 3600, cid)
    log.count("west.sect")
    if S["day"] != W["day"]: (log.edge if abs(W["sun_alt"]) < 0.01 else log.diff)(cid, "west.sect", "day chart", S["day"], W["day"], "Sun ecliptic point altitude %+.3f°" % W["sun_alt"])
    cmp_lon(log, cid, "west.lots", "Fortune", S["fortune"], W["fortune"]); cmp_lon(log, cid, "west.lots", "Spirit", S["spirit"], W["spirit"])
    # essential dignities (domicile, exaltation, detriment, fall, triplicity, face; bounds are read, not recomputed), sect
    DOM = ["Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Saturn", "Jupiter"]
    EX = {"Sun": 0, "Moon": 1, "Mercury": 5, "Venus": 11, "Mars": 9, "Jupiter": 3, "Saturn": 6}
    TRI = [("Sun", "Jupiter", "Saturn"), ("Venus", "Moon", "Mars"), ("Saturn", "Mercury", "Jupiter"), ("Venus", "Mars", "Moon")]   # fire earth air water: day, night, participating
    FACE = ["Mars", "Sun", "Venus", "Mercury", "Moon", "Saturn", "Jupiter"]
    BND = {0: [("Jupiter", 6), ("Venus", 12), ("Mercury", 20), ("Mars", 25), ("Saturn", 30)], 3: [("Mars", 7), ("Venus", 13), ("Mercury", 19), ("Jupiter", 26), ("Saturn", 30)],
           6: [("Saturn", 6), ("Mercury", 14), ("Jupiter", 21), ("Venus", 28), ("Mars", 30)], 9: [("Mercury", 7), ("Jupiter", 14), ("Venus", 22), ("Saturn", 26), ("Mars", 30)]}   # Egyptian bounds of the four cardinal signs only
    for name in ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn"]:
        if S["day"] != W["day"] or near_edge(W["lon"][name], 10) < dW[name] + 31: continue      # printed minute could sit across a decan / bound edge
        L = W["lon"][name]; sg = int(L // 30); tags, bound, face, sect = S["dig"][name]
        exp = set()
        if DOM[sg] == name: exp.add("domicile")
        if EX[name] == sg: exp.add("exaltation")
        if DOM[(sg + 6) % 12] == name: exp.add("detriment")
        if EX[name] == (sg + 6) % 12: exp.add("fall")
        t = TRI[sg % 4]
        if (t[0] if W["day"] else t[1]) == name: exp.add("triplicity")
        elif t[2] == name: exp.add("triplicity(part)")
        fl = FACE[(sg * 3 + int((L % 30) // 10)) % 7]
        if fl == name: exp.add("own face")
        got = set(tags) - {"own bound", "peregrine"}
        log.count("west.dignities", 2)
        if got != exp: log.diff(cid, "west.dignities", name, sorted(got), sorted(exp), fmt_lon(L))
        if face != fl: log.diff(cid, "west.dignities", name + " face", face, fl, fmt_lon(L))
        if sg in BND and min(abs(L % 30 - e_) for _, e_ in BND[sg]) * 3600 > dW[name] + 31:
            log.count("west.dignities"); bl = next(p_ for p_, e_ in BND[sg] if L % 30 < e_)
            if bound != bl: log.diff(cid, "west.dignities", name + " bound", bound, bl, fmt_lon(L))
        if name not in ("Mercury",):
            log.count("west.dignities"); diurnal = name in ("Sun", "Jupiter", "Saturn")
            if sect != ("of sect" if diurnal == W["day"] else "out of sect"): log.diff(cid, "west.dignities", name + " sect", sect, "of sect" if diurnal == W["day"] else "out of sect")
    # solar phase: cazimi 17', combust 8.5 deg, under the beams 15 deg; oriental = behind the Sun in longitude (rises first)
    for name in ["Mercury", "Venus", "Mars", "Jupiter", "Saturn"]:
        dsun = sdiff(W["lon"][name], W["lon"]["Sun"]); ad = abs(dsun)
        cls = "cazimi" if ad <= 17 / 60 else "combust" if ad <= 8.5 else "under the beams" if ad <= 15 else "free of the beams"
        log.count("west.solar-phase", 2)
        got = S.get("phase", {}).get(name)
        slack = (dW[name] + dW["Sun"]) / 3600
        if got is None: log.diff(cid, "west.solar-phase", name, None, cls)
        else:
            if got[0] != cls and min(abs(ad - x) for x in (17 / 60, 8.5, 15)) > slack: log.diff(cid, "west.solar-phase", name, got[0], cls, "%.3f° from the Sun" % ad)
            if got[1] != ("oriental" if dsun < 0 else "occidental") and min(ad, 180 - ad) > slack: log.diff(cid, "west.solar-phase", name + " side", got[1], "oriental" if dsun < 0 else "occidental", "%+.3f°" % dsun)
    # natal aspects: Ptolemaic, within the mean of the two planets' orbs (half the planet's orb to an angle), outer x outer skipped
    ORB = {"Sun": 15, "Moon": 12, "Mercury": 7, "Venus": 7, "Mars": 8, "Jupiter": 9, "Saturn": 9, "Uranus": 5, "Neptune": 5, "Pluto": 5}
    ASPN = {0: "conjunct", 60: "sextile", 90: "square", 120: "trine", 180: "opposite"}; OUT = ("Uranus", "Neptune", "Pluto")
    pts = [(nm, W["lon"][nm], W["spd"][nm]) for nm, _ in BODIES] + [("Asc", W["asc"], None), ("MC", W["mc"], None)]
    exp = {}
    for i in range(len(pts)):
        for j in range(i + 1, len(pts)):
            (a, la, va), (b, lb, vb) = pts[i], pts[j]
            if (a in OUT and b in OUT) or (va is None and vb is None): continue
            allow = ORB[a] / 2.0 if vb is None else (ORB[a] + ORB[b]) / 2.0
            sep = abs(sdiff(lb, la))
            for ang, nm in ASPN.items():
                orb = abs(sep - ang)
                if orb <= allow + 0.05:
                    mot = ""
                    if vb is not None:
                        orb2 = abs(abs(sdiff(lb + vb / 86400.0, la + va / 86400.0)) - ang); mot = "applying" if orb2 < orb else "separating"
                    insign = (int(lb // 30) - int(la // 30)) % 12 in ((ang // 30) % 12, (12 - ang // 30) % 12)
                    exp[(a, b)] = (nm, orb, mot, not insign, allow, abs(orb2 - orb) if vb is not None else 1)
    got = S.get("asp", {}); slackA = lambda a, b: (dW.get(a, 4) + dW.get(b, 4)) / 3600 + 1 / 60.0
    for key in set(exp) | set(got):
        log.count("west.aspects")
        e = exp.get(key); g = got.get(key)
        if e is None: log.diff(cid, "west.aspects", "%s-%s" % key, g, "no aspect")
        elif g is None:
            if e[1] < e[4] - slackA(*key): log.diff(cid, "west.aspects", "%s-%s" % key, "not listed", "%s orb %.2f° (allowed %.1f°)" % (e[0], e[1], e[4]))
        else:
            if g[0] != e[0] or abs(g[1] - e[1]) > slackA(*key): log.diff(cid, "west.aspects", "%s-%s" % key, "%s %.2f°" % g[:2], "%s %.2f°" % e[:2])
            elif g[2] != e[2]: (log.edge if e[5] < 2e-9 or e[1] < slackA(*key) - 1 / 60.0 else log.diff)(cid, "west.aspects", "%s-%s motion" % key, g[2], e[2], "orb %.3f°" % e[1])
            elif g[3] != e[3] and min(near_edge(W["lon"].get(key[0], W["asc"]), 30), near_edge(W["lon"].get(key[1], W["asc"] if key[1] == "Asc" else W["mc"]), 30)) > 20: log.diff(cid, "west.aspects", "%s-%s out of sign" % key, g[3], e[3])
    # prenatal syzygy: the last exact conjunction or opposition before birth
    el0 = n360(W["lon"]["Moon"] - W["lon"]["Sun"]); kind = "New" if el0 < 180 else "Full"
    tsz = cross(lambda t: n360(lon(t, swe.MOON)[0] - sun_lon(t)), 0.0 if kind == "New" else 180.0, jd - (el0 % 180) / 12.19 - 1.5, min(jd, jd - (el0 % 180) / 12.19 + 1.5)) if (el0 % 180) > 0.02 else None
    log.count("west.syzygy")
    if tsz is not None and "syz" in S:
        if S["syz"][0] != kind or abs(S["syz"][2] - (jd - tsz)) > 0.06 or abs(sdiff(S["syz"][1], lon(tsz, swe.MOON)[0])) * 60 > 1.6:
            log.diff(cid, "west.syzygy", "", "%s %s %.1fd" % (S["syz"][0], fmt_lon(S["syz"][1]), S["syz"][2]), "%s %s %.2fd" % (kind, fmt_lon(lon(tsz, swe.MOON)[0]), jd - tsz))
    elif "syz" not in S: log.diff(cid, "west.syzygy", "", "not printed", kind)
    # planetary day and hour from sunrise / sunset (Swiss Ephemeris rise_trans: upper limb, standard refraction)
    log.count("west.planetary-hour")
    R = ref_rise(c, jd)
    if R is None:
        if S.get("phour") is not None: log.edge(cid, "west.planetary-hour", "", S.get("phour"), "no sunrise/sunset found by the reference")
    elif S.get("phour") is None: log.diff(cid, "west.planetary-hour", "", "unavailable", R[:4])
    else:
        got = (S["phour"][0], S["phour"][1], S["phour"][2], int(S["phour"][3]))
        if got != R[:4]: (log.edge if R[4] < 2.5 else log.diff)(cid, "west.planetary-hour", "", got, R[:4], "birth %.1f min from sunrise/sunset/an hour edge" % R[4])
    # ---------------- JYOTISH
    J = ref_jyotish(c, jd, W)
    log.count("jy.ayanamsa")
    if abs(S["ayan"] - J["ayan"]) * 60 > TOL_MIN: log.diff(cid, "jy.ayanamsa", "Lahiri", S["ayan"], J["ayan"])
    log.track("jy.ayanamsa (arcsec, unrounded)", (P["jy"]["ayan"] - J["ayan"]) * 3600, cid)
    lag_sign = int(J["lon"]["Lagna"] // 30); dJ = {}
    for g in P["jy"]["grahas"]:
        name = g["body"]; s = S["jy"][name]; L = J["lon"][name]
        cmp_lon(log, cid, "jy.lon", name, s["lon"], L, RASI)
        key = "jy.lon %s (arcsec, unrounded)" % (name if name in ("Moon", "Lagna", "Rahu", "Ketu") else "planets")
        log.track(key, sdiff(g["lon"], L) * 3600, cid)
        dj = abs(sdiff(g["lon"], L)) * 3600 + BOUNDARY_ARCSEC; dJ[name] = dj
        w = 360.0 / 27
        for grp, got, ref, width in [("jy.sign", s["sign"], RASI[int(L // 30)], 30), ("jy.nakshatra", s["nak"], NAKS[int(L // w)], w),
                                     ("jy.pada", s["pada"], int((L % w) // (w / 4)) + 1, w / 4), ("jy.d9", s["d9"], RASI[varga(L, 9)], 30 / 9.0)]:
            log.count(grp)
            if got != ref: (log.edge if near_edge(L, width) < dj else log.diff)(cid, grp, name, got, ref, "ref %s, %.1f″ from the boundary; engines differ by %.1f″" % (fmt_lon(L, RASI), near_edge(L, width), dj - BOUNDARY_ARCSEC))
        log.count("jy.nak-lord")
        if s["lord"] != DASHA[int(L // w) % 9][0] and near_edge(L, w) >= dj: log.diff(cid, "jy.nak-lord", name, s["lord"], DASHA[int(L // w) % 9][0])
        log.count("jy.house")
        hs = (int(L // 30) - lag_sign) % 12 + 1
        if hs != s["house"]: (log.edge if near_edge(L, 30) < dj or near_edge(J["lon"]["Lagna"], 30) < dJ["Lagna"] else log.diff)(cid, "jy.house", name, s["house"], hs)
        for D in VARGAS:
            log.count("jy.vargas")
            got = S["vargas"][name].get("D%d" % D); ref = RASI3[varga(L, D)]
            if got != ref:
                width = 30.0 / D if D != 30 else 1.0
                (log.edge if near_edge(L, width) < dj else log.diff)(cid, "jy.vargas", "%s D%d" % (name, D), got, ref, "ref %s, %.1f″ from a D%d edge; engines differ by %.1f″" % (fmt_lon(L, RASI), near_edge(L, width), D, dj - BOUNDARY_ARCSEC))
    for grp, got, ref, val, width in [("jy.tithi", S["panch"][1] + " " + S["panch"][2], J["paksha"] + " " + J["tithi"], J["el"], 12), ("jy.nitya-yoga", S["panch"][3], J["yoga"], J["sum"], 360 / 27.0),
                                      ("jy.karana", S["panch"][4], J["karana"], J["el"], 6)]:
        log.count(grp)
        if got != ref: (log.edge if near_edge(val, width) < dJ["Sun"] + dJ["Moon"] else log.diff)(cid, grp, "", got, ref, "%.1f″ from the boundary" % near_edge(val, width))
    log.count("jy.vara")
    if S["panch"][0] != J["vara"]: log.diff(cid, "jy.vara", "civil weekday", S["panch"][0], J["vara"])
    if R is not None:
        log.count("jy.sunrise-vara")
        exp = VARA[R[5]] if VARA[R[5]] != J["vara"] else None
        if S.get("risevara") != exp: (log.edge if R[6] < 2.5 else log.diff)(cid, "jy.sunrise-vara", "", S.get("risevara"), exp, "birth %.1f min from sunrise" % R[6])
    log.count("jy.sadhe-sati")
    sat = lon(ASOF_JD, swe.SATURN, FL | swe.FLG_SIDEREAL)[0]; hs_ = (int(sat // 30) - int(J["lon"]["Moon"] // 30)) % 12 + 1
    if S["sadhe"] != (RASI[int(sat // 30)], hs_) and near_edge(J["lon"]["Moon"], 30) >= dJ["Moon"]: log.diff(cid, "jy.sadhe-sati", "", S["sadhe"], (RASI[int(sat // 30)], hs_))
    log.count("jy.dasha-balance")
    if S["bal"][0] != J["bal"][0] or abs(S["bal"][1] - J["bal"][1]) > 0.006:
        tol_y = dJ["Moon"] / 3600 / (360 / 27.0) * dict(DASHA)[J["bal"][0]] + 0.006     # what the Moon difference alone explains
        if S["bal"][0] == J["bal"][0] and abs(S["bal"][1] - J["bal"][1]) <= tol_y: log.edge(cid, "jy.dasha-balance", "", "%s %.2fy" % S["bal"], "%s %.3fy" % J["bal"], "Moon differs by %.1f″" % (dJ["Moon"] - BOUNDARY_ARCSEC))
        elif near_edge(J["lon"]["Moon"], 360 / 27.0) < dJ["Moon"]: log.edge(cid, "jy.dasha-balance", "", "%s %.2fy" % S["bal"], "%s %.3fy" % J["bal"], "Moon on a nakshatra edge")
        else: log.diff(cid, "jy.dasha-balance", "", "%s %.2fy" % S["bal"], "%s %.3fy" % J["bal"])
    if S["bal"][0] == J["bal"][0]:
        tol_d = dJ["Moon"] / 3600 / (360 / 27.0) * dict(DASHA)[J["bal"][0]] * 365.25 + 0.05
        for k, (lord, t0) in enumerate(J["mds"]):
            log.count("jy.dasha-start")
            pm = P["jy"]["mds"][k]; pj = pm["start"] / 86400000.0 + 2440587.5
            log.track("jy.dasha start (days, unrounded)", pj - t0, cid)
            yy, mo_, _, _ = revjul(t0); sy = S["mds"][k]
            if pm["lord"] == lord and sy[0] == AB[lord] and 1.0 < abs(pj - t0) <= tol_d:
                if k == 0: log.edge(cid, "jy.dasha-start", "MD %d" % (k + 1), "%s %s.%s" % sy, "%s %d.%02d" % (AB[lord], yy, mo_), "all nine MD starts %+.2f d, explained by the Moon differing %.1f″" % (pj - t0, dJ["Moon"] - BOUNDARY_ARCSEC))
            elif pm["lord"] != lord or sy[0] != AB[lord] or abs(pj - t0) > 1.0: log.diff(cid, "jy.dasha-start", "MD %d" % (k + 1), "%s %s.%s" % sy, "%s %d.%02d" % (AB[lord], yy, mo_), "%+.2f d" % (pj - t0))
            elif (int(sy[1]), int(sy[2])) != (yy, mo_) and revjul(t0 + (pj - t0) * 1.02)[:2] == (int(sy[1]), int(sy[2])): pass   # month edge inside the sub-day difference already tracked
            elif (int(sy[1]), int(sy[2])) != (yy, mo_): log.diff(cid, "jy.dasha-start", "MD %d printed month" % (k + 1), "%s.%s" % sy[1:], "%d.%02d" % (yy, mo_))
        # antardashas: sub-period = MD years x sub-lord years / 120, starting with the MD lord (81 printed start months)
        lords = [l for l, _ in DASHA]; i0 = lords.index(J["mds"][0][0]); k = 0
        for a in range(9):
            mdl, mdy = DASHA[(i0 + a) % 9]; t = J["mds"][a][1]
            for b in range(9):
                adl, ady = DASHA[(i0 + a + b) % 9]
                log.count("jy.antardasha")
                if k < len(S.get("ads", [])):
                    ga, gb, gy, gm = S["ads"][k]
                    if (ga, gb) != (AB[mdl], AB[adl]): log.diff(cid, "jy.antardasha", "#%d" % (k + 1), ga + "/" + gb, AB[mdl] + "/" + AB[adl])
                    else:
                        lo_, hi_ = revjul(t - tol_d - 0.5)[:2], revjul(t + tol_d + 0.5)[:2]; ok = lo_ <= (gy, gm) <= hi_
                        if not ok: log.diff(cid, "jy.antardasha", "%s/%s" % (ga, gb), "%d.%02d" % (gy, gm), "%d.%02d" % revjul(t)[:2])
                else: log.diff(cid, "jy.antardasha", "#%d" % (k + 1), "missing", AB[mdl] + "/" + AB[adl])
                t += mdy * ady / 120.0 * 365.25; k += 1
    # ---------------- BAZI + ZWDS
    B = cn_ref.ref_bazi(c, jd)
    log.count("bazi.true-solar-time")
    tst_s = int(S["tst"][0]) * 60 + int(S["tst"][1]); dmin = (tst_s - B["tst_min"] + 720) % 1440 - 720
    log.track("bazi.true solar time (minutes; seidan floors to the minute)", dmin, cid)
    if abs(dmin) > 1.0: log.diff(cid, "bazi.true-solar-time", "TST", "%s:%s" % S["tst"], "%02d:%05.2f" % (B["tst_min"] // 60, B["tst_min"] % 60))
    pct = P["ct"]; log.count("bazi.tst-date")
    if (pct["y"], pct["m"], pct["d"]) != B["tst_date"]: log.diff(cid, "bazi.tst-date", "true-solar calendar date", "%d-%02d-%02d" % (pct["y"], pct["m"], pct["d"]), "%d-%02d-%02d" % B["tst_date"])
    for k, nm in enumerate(["year", "month", "day", "hour"]):
        log.count("bazi.pillars")
        if S["pillars"][k] != B["pillars"][k]:
            f = log.edge if (nm in ("day", "hour") and B["hour_edge_min"] < 1.0) or (nm in ("year", "month") and B["jie_edge_min"] < 0.5) else log.diff
            f(cid, "bazi.pillars", nm, S["pillars"][k], B["pillars"][k], B["note"])
    # ten gods, hidden stems, void branches, conception pillar: own tables (cn_ref), applied to seidan's own printed pillars
    # so that this tests the tables and not the pillars a second time
    sp = S["pillars"]; dm = cn_ref.STEMS.index(sp[2][0])
    exp = [cn_ref.ten_god(dm, cn_ref.STEMS.index(sp[0][0])), cn_ref.ten_god(dm, cn_ref.STEMS.index(sp[1][0])), "日主", cn_ref.ten_god(dm, cn_ref.STEMS.index(sp[3][0]))]
    log.count("bazi.ten-gods", 4)
    if S.get("gods") != exp: log.diff(cid, "bazi.ten-gods", "", S.get("gods"), exp)
    for k in range(4):
        hid = cn_ref.HIDDEN[sp[k][1]]; exph = [(h, cn_ref.ten_god(dm, cn_ref.STEMS.index(h))) for h in hid]
        log.count("bazi.hidden-stems", len(hid))
        if [tuple(x) for x in S["hidden"][k]] != exph: log.diff(cid, "bazi.hidden-stems", "pillar %d" % (k + 1), S["hidden"][k], exph)
    log.count("bazi.void")
    di = next(i for i in range(60) if cn_ref.gz(i) == sp[2]); x0 = di - di % 10
    void = cn_ref.BRANCHES[(x0 + 10) % 12] + cn_ref.BRANCHES[(x0 + 11) % 12]
    if S.get("void") != void: log.diff(cid, "bazi.void", "空亡", S.get("void"), void)
    log.count("bazi.taiyuan")
    ty = cn_ref.STEMS[(cn_ref.STEMS.index(sp[1][0]) + 1) % 10] + cn_ref.BRANCHES[(cn_ref.BRANCHES.index(sp[1][1]) + 3) % 12]
    if S.get("taiyuan") != ty: log.diff(cid, "bazi.taiyuan", "胎元", S.get("taiyuan"), ty)
    for k, gz_ in enumerate(S["luck"][:8]):
        log.count("bazi.luck-gods")
        if S["luck_gods"][k] != cn_ref.ten_god(dm, cn_ref.STEMS.index(gz_[0][0])): log.diff(cid, "bazi.luck-gods", "pillar %d" % (k + 1), S["luck_gods"][k], cn_ref.ten_god(dm, cn_ref.STEMS.index(gz_[0][0])))
    log.count("bazi.luck-direction")
    if S["luck_dir"] != B["dir"]: log.diff(cid, "bazi.luck-direction", "", S["luck_dir"], B["dir"])
    else:
        log.count("bazi.luck-start")
        sy, sm, sd = S["luck_off"]; sdays = sy * 360 + sm * 30 + sd; ey, em, ed = B["start_ymd"]; rdays = ey * 360 + em * 30 + ed
        log.track("bazi.luck start offset: seidan (double-hour steps) minus minute-exact, in day units of the offset", sdays - rdays, cid)
        log.conv.append(sdays - rdays)
        if S["luck_off"] != B["start_sect1"]:
            (log.edge if B["sect1_edge_min"] < 3 else log.diff)(cid, "bazi.luck-start", "offset", "%dy %dm %dd" % S["luck_off"], "%dy %dm %dd by the double-hour rule; %dy %dm %dd minute-exact" % (B["start_sect1"] + B["start_ymd"]), "%.1f min from a double-hour edge" % B["sect1_edge_min"])
        for k, (gz, age, yr) in enumerate(S["luck"][:8]):
            log.count("bazi.luck-pillars")
            if gz != B["luck"][k]: log.diff(cid, "bazi.luck-pillars", "pillar %d" % (k + 1), gz, B["luck"][k])
    Z = cn_ref.ref_zwds(c, B)
    zp = S["zw"]["pal"]
    log.count("zwds.lunar-date")
    got = cn_ref.parse_cn_date(S["zw"]["lunar"])
    if got != Z["lunar"]: log.diff(cid, "zwds.lunar-date", "", "%s = %s" % (S["zw"]["lunar"], got), Z["lunar"], Z["note"])
    log.count("bazi.lunar-date")
    gotb = cn_ref.parse_cn_date(S["bz_lunar"])
    if gotb != B["lunar"]: log.diff(cid, "bazi.lunar-date", "", "%s = %s" % (S["bz_lunar"], gotb), B["lunar"])
    if got == Z["lunar"]:
        life = next((p for p in zp if "◀◀" in p["rest"]), None); body = next((p for p in zp if "◀身" in p["rest"]), None)
        zw = next((p for p in zp if "紫微" in p["rest"]), None); tf = next((p for p in zp if "天府" in p["rest"]), None)
        for grp, gotv, ref in [("zwds.life-palace", life and life["stem"] + life["branch"], Z["life"]), ("zwds.body-palace", body and body["branch"], Z["body"]),
                               ("zwds.bureau", S["zw"]["bureau"], Z["bureau"]), ("zwds.ziwei", zw and zw["branch"], Z["ziwei"]), ("zwds.tianfu", tf and tf["branch"], Z["tianfu"])]:
            log.count(grp)
            if gotv != ref: log.diff(cid, grp, "", gotv, ref, Z["note"])
    # ---------------- TIMING (progressions)
    if S["prog"]:
        age = (ASOF_JD - jd) / 365.2422; pj = jd + age
        ps = lon(pj, swe.SUN)[0]
        for name, b in BODIES[:7]:
            if name in S["prog"]: cmp_lon(log, cid, "timing.progressed", "p" + name, S["prog"][name], lon(pj, b)[0], tol=1.0 if name != "Moon" else 1.5)
        log.count("timing.solar-arc")
        arc = n360(ps - W["lon"]["Sun"])
        sysb = b"O" if W["sys"] == "O" else b"P"
        pmc = n360(W["mc"] + arc); e = math.radians(W["eps"])
        armc1 = n360(math.degrees(math.atan2(math.sin(math.radians(pmc)) * math.cos(e), math.cos(math.radians(pmc)))))
        a1 = swe.houses_armc(armc1, c["lat"], W["eps"], sysb)[1]
        a2 = swe.houses_armc(n360(W["armc"] + age * (59 + 8.33 / 60) / 60), c["lat"], W["eps"], sysb)[1]
        for lab, ref in [("pMC", pmc), ("pAsc", a1[0]), ("pMC alt", a2[1]), ("pAsc alt", a2[0])]:
            if lab in S.get("pang", {}): cmp_lon(log, cid, "timing.progressed-angles", lab, S["pang"][lab], ref, tol=2.0 if abs(c["lat"]) > 60 else 1.2)
        if abs(S["arc"] - arc) > 0.011: log.diff(cid, "timing.solar-arc", "", S["arc"], round(arc, 4))

def main():
    charts = json.load(open(os.path.join(HERE, "charts.json")))
    probe = {p["id"]: p for p in json.loads(subprocess.run(["node", os.path.join(HERE, "probe.js"), os.path.join(HERE, "charts.json")], capture_output=True, text=True, check=True).stdout)}
    with ThreadPoolExecutor(8) as ex: outs = list(ex.map(run_cli, charts))
    log = Log(); crashed = []
    for c, (txt, err, rc) in zip(charts, outs):
        if rc != 0 or not txt: crashed.append((c["id"], err.strip()[:200])); continue
        try: compare(c, txt, probe[c["id"]], log)
        except Exception as e:
            if VERBOSE: raise
            crashed.append((c["id"], "harness: %r" % e))
    print("charts: %d   quantities compared: %d" % (len(charts), sum(log.n.values())))
    for cid, e in crashed: print("CRASH %s: %s" % (cid, e))
    byg = collections.Counter((r[0], r[2]) for r in log.rows)
    print("\n-- disagreements (seidan | reference) --")
    for r in log.rows:
        if r[0] == "DIFF": print("DIFF %-22s %-20s %-18s seidan=%s | ref=%s  %s" % r[1:])
    print("\n-- edge cases: categorical mismatch fully explained by the measured difference between the two ephemerides --")
    for r in log.rows:
        if r[0] == "edge": print("edge %-22s %-20s %-18s seidan=%s | ref=%s  %s" % r[1:])
    print("\n-- per group: compared / DIFF / edge --")
    for g in sorted(log.n): print("  %-24s %5d  %4d  %4d" % (g, log.n[g], byg[("DIFF", g)], byg[("edge", g)]))
    if log.conv:
        a = sorted(abs(x) for x in log.conv)
        print("\n-- convention: luck-pillar start, seidan's double-hour rule vs minute-exact (3 days = 1 year): median |diff| %d, max %d day-units; %d of %d charts differ by more than 1 --" % (a[len(a) // 2], a[-1], sum(1 for x in a if x > 1), len(a)))
    print("\n-- largest unrounded differences (seidan minus reference) --")
    for k in sorted(log.maxd): print("  %-62s %+10.3f  (%s)" % (k, log.maxd[k][0], log.maxd[k][1]))

if __name__ == "__main__": main()
