"""golden/tools/ref_yogas.py: which yogas a Jyotish chart holds, from the textbook definitions, with the scope seidan states
(whole signs; presence only, not strength; no looks from the nodes). Returns names, one per occurrence, sorted.
A yoga that has several qualifying pairs counts once for each pair."""
from itertools import combinations

from ref_strength import PEAK, RULER, SEVEN

KENDRA, TRIKONA, DUSTHANA, UPACHAYA = {1, 4, 7, 10}, {1, 5, 9}, {6, 8, 12}, {3, 6, 10, 11}
FIVE = ["Mars", "Mercury", "Jupiter", "Venus", "Saturn"]                  # neither light


def yogas(L, benefics):
    """L: sidereal longitudes of Lagna, the seven, Rahu and Ketu; benefics: names"""
    s = {p: int(x // 30) for p, x in L.items()}
    place = lambda p, ref: (s[p] - ref) % 12 + 1                         # inclusive count from a sign
    asc, moon, sun = s["Lagna"], s["Moon"], s["Sun"]
    lord = lambda h: RULER[(asc + h - 1) % 12]
    exalted, fallen = lambda p: s[p] == PEAK[p] // 30, lambda p: s[p] == (PEAK[p] // 30 + 6) % 12
    strong = lambda p: exalted(p) or RULER[s[p]] == p
    looks = lambda a, b: (s[b] - s[a]) % 12 + 1 in {7} | {"Mars": {4, 8}, "Jupiter": {5, 9}, "Saturn": {3, 10}}.get(a, set())
    joined = lambda a, b: a != b and (s[a] == s[b] or (RULER[s[a]] == b and RULER[s[b]] == a) or (looks(a, b) and looks(b, a)))
    out = []
    add = lambda name, when=True: out.append(name) if when else None

    for p, name in zip(FIVE, ("Ruchaka", "Bhadra", "Hamsa", "Malavya", "Sasa")):
        add(name, strong(p) and place(p, asc) in KENDRA)
    add("Gajakesari", place("Jupiter", moon) in KENDRA)
    for ref, after, before, both in ((moon, "Sunapha", "Anapha", "Durudhara"), (sun, "Vesi", "Vasi", "Ubhayachari")):
        second, twelfth = any(place(p, ref) == 2 for p in FIVE), any(place(p, ref) == 12 for p in FIVE)
        add(both if second and twelfth else after if second else before, second or twelfth)
    add("BudhaAditya", s["Mercury"] == sun)
    add("ChandraMangala", s["Mars"] == moon)
    add("GuruChandala", s["Jupiter"] == s["Rahu"])
    for ref in (asc, moon):
        tenth = [p for p in SEVEN if place(p, ref) == 10]
        add("Amala", tenth and all(p in benefics for p in tenth))
    nine = SEVEN + ["Rahu", "Ketu"]
    ahead, behind = [p for p in nine if place(p, asc) == 2], [p for p in nine if place(p, asc) == 12]
    if ahead and behind:
        kind = {p in benefics for p in ahead + behind}
        add("SubhaKartari", kind == {True})
        add("PapaKartari", kind == {False})
    add("Adhi", all(place(p, moon) in (6, 7, 8) for p in ("Mercury", "Jupiter", "Venus")))
    add("Vasumati", len(benefics) > 1 and all(place(p, asc) in UPACHAYA for p in benefics))
    for p in SEVEN:
        rules = {h for h in range(1, 13) if lord(h) == p}
        add("Yogakaraka", rules & {4, 7, 10} and rules & {5, 9})
    pairs = lambda left, right: {frozenset((lord(a), lord(b))) for a in left for b in right if lord(a) != lord(b)}
    top = frozenset((lord(9), lord(10)))
    for pair in pairs(KENDRA, TRIKONA) | ({top} if len(top) == 2 else set()):
        if joined(*pair):
            add("DharmaKarma" if pair == top else "Raja")
    for pair in pairs([2], [1, 5, 9, 11]) | pairs([11], [1, 5, 9]):
        add("Dhana", joined(*pair))
    for h, name in ((6, "Harsha"), (8, "Sarala"), (12, "Vimala")):
        add("Viparita " + name, place(lord(h), asc) in DUSTHANA)
    for a, b in combinations(SEVEN, 2):
        if RULER[s[a]] == b and RULER[s[b]] == a:
            where = {place(a, asc), place(b, asc)}
            add(("Dainya" if where & DUSTHANA else "Khala" if 3 in where else "Maha") + " Parivartana")
    add("Lakshmi", strong(lord(9)) and place(lord(9), asc) in KENDRA | TRIKONA)
    for p in SEVEN:
        if fallen(p):
            host = RULER[s[p]]
            guest = [q for q in SEVEN if q != p and exalted_in(q) == s[p]]
            kendra = lambda q: place(q, asc) in KENDRA or place(q, moon) in KENDRA
            add("NichaBhanga" if kendra(host) or any(kendra(q) for q in guest) or RULER[s[host]] == p else "debilitation")
    side = {(L[p] - L["Rahu"]) % 360 < 180 for p in SEVEN}
    add("KalaSarpa", len(side) == 1)
    add("Kemadruma", not any(place(p, moon) in (12, 1, 2) for p in FIVE))
    add("Mangal", any(place("Mars", ref) in (1, 2, 4, 7, 8, 12) for ref in (asc, moon, s["Venus"])))
    return sorted(out)


def exalted_in(p):
    return PEAK[p] // 30
