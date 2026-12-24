"""golden/tools/ref_tables.py: the lookup tables themselves, because forty charts cannot visit every cell of them.
  dignities   rulers, exaltations, triplicities, Egyptian bounds and faces, from flatlib
  limits      the numbers the rules turn on (orbs, years, limits), so that a changed one shows even where no chart stands near it
  names       signs, nakshatras, tithis, karanas, yogas and so on in their order: a right number under a wrong name is wrong
  boards      a spread of Zi Wei boards from fortel-ziweidoushu, picked so that every table cell is used at least once:
              every bureau with every lunar day, every year branch with every hour, every month with every hour, every year
              stem with both sexes and with every Life palace, both halves of leap months, and late 子 hours.
A board is one string: a letter for each star in the order of STARS (0-9, a, b = 子 to 亥), after the bureau's number and the
Life and Body palaces, then the first two of the 長生 and 博士 rings (which give their start and direction) and the four
transformed stars by their place in the list."""
import json
import os
import random
import subprocess

from flatlib.dignities import tables as FT

import ref_astro as RA
from ref_astro import cal, jdn
from ref_chinese import BRANCHES, STEMS, lunar_date
from ref_jyotish import COMBUST
from ref_strength import jyotishganit
from ref_west import FIRD, ORB, VALENS
from ref_zwds import FOUR, MAJORS, MINORS, SMALL, changes, skeleton

HEAD = {"tool2": "", "sources": {"dignities": "flatlib 0.2.3 dignity tables", "boards": "fortel-ziweidoushu; 科 of 戊 庚 壬 years by the published 通行 table",
                    "limits": "jyotishganit 0.1.7 (dasha years, Vimsopaka weights, strength required); the rest as seidan states them: orbs, solar phases, combustion, Valens' years, firdaria",
                    "names": "flatlib (signs), jyotishganit 0.1.7 (nakshatra, tithi, karana, yoga), the usual Sanskrit names (rasi, vara), en.wikipedia.org/wiki/Lunar_station (mansion)",
                    "panchanga": "the written rule", "stems": "the written rule", "branches": "the written rule", "stars": "the written rule"}}
STARS = MAJORS + MINORS + [SMALL[k] for k in SMALL]
NUMBER = {"水": 2, "木": 3, "金": 4, "土": 5, "火": 6}


def dignities():
    signs = [FT.ESSENTIAL_DIGNITIES[s] for s in FT.SIGN_LIST]
    return {"rulers": [s["ruler"] for s in signs], "exaltations": {s["exalt"][0]: i for i, s in enumerate(signs) if s["exalt"][0]},
            "triplicities": [s["trip"] for s in signs[:4]], "faces": [FT.CHALDEAN_FACES[s] for s in FT.SIGN_LIST],
            "bounds": [[[p, b] for p, _, b in FT.EGYPTIAN_TERMS[s]] for s in FT.SIGN_LIST]}


const = lambda name: jyotishganit("core", "constants.py", name)


def limits():
    return {"orb": ORB, "phase": [17 / 60, 8.5, 15], "firdaria": FIRD, "releasing": VALENS, "combust": COMBUST,
            "dasha": [[p, const("VIMSHOTTARI_DASHA_DURATIONS")[p]] for p in const("VIMSHOTTARI_ADHIPATI_LIST")],
            "vimsopaka": {k[1:]: v for k, v in const("VIMSHOPAKA_DIVISION_STRENGTHS")["shodashavarga"].items()},
            "required": {p: int(60 * v) for p, v in const("MIN_REQUIRED_SHADBALA").items()}}


def names():
    tithi = [t.replace("Shukla ", "") for t in const("TITHI_NAMES")[:15]] + const("TITHI_NAMES")[29:]
    return {"sign": FT.SIGN_LIST, "rasi": "Mesha Vrishabha Mithuna Karka Simha Kanya Tula Vrischika Dhanu Makara Kumbha Meena".split(),
            "nakshatra": [n.replace("Purva ", "P").replace("Uttara ", "U") for n in const("NAKSHATRAS")], "tithi": tithi,
            "karana": const("MOVABLE_KARANAS") + const("FIXED_KARANAS"), "yoga": const("YOGA_NAMES"),
            "vara": "Ravivara Somavara Mangalavara Budhavara Guruvara Shukravara Shanivara".split(),
            # the 28 Arabic stations: a piece of each name that every spelling of it shares
            "mansion": ("shara buta thura dabar haq han dhira nath tarf jab zub?ra sarf aw+a sima ghaf zuban ikl qalb sha.la na.*[ai]m bald dhab bul su.ud "
                        "akhb fargh fargh.*th hut").split()}


def pick():
    """moments (solar date, hour, sex) covering every feature, chosen the same way every time"""
    rnd, need, out = random.Random(1), None, []
    want = {("day", b, d) for b in NUMBER for d in range(1, 31)} | {("year-hour", z, h) for z in range(12) for h in range(12)} | \
           {("month-hour", m, h) for m in range(1, 13) for h in range(12)} | {("sex", s, g) for s in range(10) for g in (0, 1)} | \
           {("life", s, z) for s in range(10) for z in range(12)} | {("leap", 0), ("leap", 1), ("late", 0), ("late", 1)}
    pool = []
    for _ in range(9000):
        day = jdn(1912, 1, 1) + rnd.randrange(50000)             # 1912 to 2048, where no calendar disputes a month
        y, m, d, _ = cal(day)
        hh, male = rnd.randrange(24), rnd.random() < 0.5
        ly, lm, ld, leap, _ = lunar_date(*cal(day + (1 if hh == 23 else 0))[:3])
        h = 0 if hh == 23 else (hh + 1) // 2
        life, _, _, bureau, _ = skeleton(ly, lm, ld, leap, h)
        s, z = (ly - 4) % 10, (ly - 4) % 12
        f = {("day", bureau[0], ld), ("year-hour", z, h), ("month-hour", lm, h), ("sex", s, int(male)), ("life", s, BRANCHES.index(life))}
        f |= {("leap", int(ld > 15))} if leap else set()
        f |= {("late", int(male))} if hh == 23 else set()
        pool.append((f, dict(id="%04d-%02d-%02d %02d %s" % (y, m, d, hh, "m" if male else "f"), year=ly, month=lm, day=ld, leap=leap, hour=h, male=male)))
    while want:
        f, a = max(pool, key=lambda q: len(q[0] & want))
        if not f & want:
            raise SystemExit("cannot cover %s" % sorted(want, key=str)[:5])
        want -= f
        out.append(a)
    return sorted(out, key=lambda a: a["id"])


def boards(fortel):
    ask = pick()
    here = os.path.dirname(os.path.abspath(__file__))
    r = subprocess.run(["node", os.path.join(here, "zwds_fortel.js"), fortel], input=json.dumps(ask), capture_output=True, text=True)
    if r.returncode:
        raise SystemExit("zwds_fortel.js failed:\n" + r.stderr)
    reply, out = json.loads(r.stdout), {}
    answer = reply["boards"]
    HEAD["tool2"] = "flatlib %s (dignity tables), fortel-ziweidoushu %s (boards; the lunar dates are from the Swiss Ephemeris)" % (RA.dist_version("flatlib"), reply["version"])
    hexa = lambda z: "%x" % BRANCHES.index(z)
    for a in ask:
        f = answer[a["id"]]
        life, body, _, bureau, fourteen = skeleton(a["year"], a["month"], a["day"], a["leap"], a["hour"])
        if (bureau, body) != (f["bureau"], f["body"]) or any(f["stars"][k] != z for k, z in fourteen.items()):
            raise SystemExit(a["id"] + ": the written rule and fortel disagree")
        place = dict(f["stars"], **{name: f["small"][k] for k, name in SMALL.items()})
        ring = lambda names, first: hexa(next(z for z, x in names.items() if x == first))
        four = changes(STEMS[(a["year"] - 4) % 10], f["changes"])
        out[a["id"]] = "%d%s%s %s %s %s" % (NUMBER[bureau[0]], hexa(life), hexa(body), "".join(hexa(place[k]) for k in STARS),
                                            ring(f["stages"], "长生") + ring(f["stages"], "沐浴") + ring(f["scholars"], "博士") + ring(f["scholars"], "力士"),
                                            " ".join(str(STARS.index(k)) for k in four))
    return out


def tables(fortel):
    return {"dignities": dignities(), "limits": limits(), "names": names(), "stars": STARS, "boards": boards(fortel)}
