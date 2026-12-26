"""golden/tools/make_dlr.py: writes golden/dlr.json, the outside answers for dlr.py (Da Liu Ren). dlr.py is never run here.

    pip install pyswisseph==2.10.3.2 ; pip install --no-deps flatlib==0.2.3
    python3 golden/tools/make_dlr.py            write the key
    python3 golden/tools/make_dlr.py --check    work it out again and compare, write nothing

  zhongqi  Swiss Ephemeris: the instants (UT) at which the Sun reaches 0, 30 ... 330 degrees. The month general (月将) changes there.
  lichun   Swiss Ephemeris: the Sun at 315 degrees, where --birth turns the year.
  boards   the three transmissions (三传) of all 60 days x 12 plate turns, worked here from the text of the nine methods (九宗门)
           in terms of branch letters. One string per day: turn 0 to 11 (heaven plate ahead of the earth plate), three letters each."""
import json
import os
import sys

import swisseph as swe

import ref_astro as RA

STEMS, BRANCHES = "甲乙丙丁戊己庚辛壬癸", "子丑寅卯辰巳午未申酉戌亥"
ELEMENT = dict(zip(STEMS + BRANCHES, "木木火火土土金金水水" + "水土木木土火火土金金土水"))
LODGE = dict(zip(STEMS, "寅辰巳未巳未申戌亥丑"))
YANG = set("甲丙戊庚壬子寅辰午申戌")
PUNISH = dict(zip("寅巳申丑戌未子卯辰午酉亥", "巳申寅戌未丑卯子辰午酉亥"))
YEARS = [1650, 1750, 1850, 1901, 1924, 1955, 1984, 2000, 2017, 2024, 2026, 2027, 2040, 2050]


def strikes(a, b):
    return ELEMENT[a] + ELEMENT[b] in ("木土", "土水", "水火", "火金", "金木")


def turn(z, k):
    return BRANCHES[(BRANCHES.index(z) + k) % 12]


def transmissions(day, r):
    s, b = day
    yang = s in YANG
    up, under, once = (lambda e: turn(e, r)), (lambda h: turn(h, -r)), (lambda x: list(dict.fromkeys(x)))
    k1 = up(LODGE[s])
    k2, k3 = up(k1), up(b)
    k4 = up(k3)
    four = [(k1, s), (k2, k1), (k3, b), (k4, k3)]
    low, high = once(t for t, u in four if strikes(u, t)), once(t for t, u in four if strikes(t, u))

    def depth(t):                                                # 涉害: everything met on the way home from its seat
        n, p = 0, under(t)
        while True:
            for q in [p] + [g for g in STEMS if LODGE[g] == p]:
                n += strikes(q, t) if low else strikes(t, q)
            if p == t:
                return n
            p = turn(p, 1)

    def choose(tops):
        tops = [t for t in tops if (t in YANG) == yang] or tops  # 比用
        most = max(map(depth, tops))
        tops = [t for t in tops if len(tops) == 1 or depth(t) == most]
        for seats in ("寅申巳亥", "子午卯酉"):                    # 见机, 察微
            hit = [t for t in tops if under(t) in seats]
            if len(tops) > 1 and hit:
                tops = hit
                break
        return tops[0] if len(tops) == 1 else (k1 if yang else k3)   # 复等

    if r == 0:                                                   # 伏吟
        i = choose(low or high) if low or high else (k1 if yang else k3)
        m = PUNISH[i] if PUNISH[i] != i else (k3 if i == k1 else k1)
        return i + m + (turn(m, 6) if PUNISH[m] in (m, i) else PUNISH[m])
    if low or high:                                              # 贼克, 比用, 涉害
        i = choose(low or high)
        return i + up(i) + up(up(i))
    if r == 6:                                                   # 返吟 without a strike
        return {"丑": "亥", "未": "巳"}[b] + k3 + k1
    if LODGE[s] == b:                                            # 八专
        return (turn(k1, 2) if yang else turn(k4, -2)) + k1 + k1
    far = once(t for t in (k2, k3, k4) if strikes(t, s)) or once(t for t in (k2, k3, k4) if strikes(s, t))
    if far:                                                      # 遥克
        far = [t for t in far if (t in YANG) == yang] or far
        if len(far) != 1:
            raise SystemExit("遥克 with two candidates: no written rule used here covers it")
        return far[0] + up(far[0]) + up(up(far[0]))
    if k1 != b and k3 != LODGE[s]:                               # 昴星
        return up("酉") + k3 + k1 if yang else under("酉") + k1 + k3
    return (up(LODGE[STEMS[(STEMS.index(s) + 5) % 10]]) if yang else turn(b, 4)) + k1 + k1       # 别责


def main():
    tool, path = RA.setup(), os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "dlr.json")
    key = {"label": "independent", "tool": tool,
           "zhongqi": {str(y): [RA.iso(RA.sun_at(30.0 * k, swe.julday(y, 3, 21, 0.0) + 30.44 * k)) for k in range(12)] for y in YEARS},
           "lichun": {str(y): RA.iso(RA.sun_at(315.0, swe.julday(y, 2, 4, 0.0))) for y in YEARS},
           "boards": {d: " ".join(transmissions(d, r) for r in range(12)) for d in (STEMS[i % 10] + BRANCHES[i % 12] for i in range(60))}}
    if "--check" in sys.argv[1:]:
        same = json.load(open(path, encoding="utf8")) == key
        print("dlr: identical to the stored key" if same else "dlr: DIFFERS from the stored key")
        sys.exit(0 if same else 1)
    with open(path, "w", encoding="utf8") as f:
        f.write(json.dumps(key, ensure_ascii=False, indent=1) + "\n")
    print("wrote golden/dlr.json: %d boards, %d instants" % (720, 13 * len(YEARS)))


if __name__ == "__main__":
    main()
