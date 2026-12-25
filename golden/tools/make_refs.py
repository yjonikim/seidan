"""golden/tools/make_refs.py: works out the independent part of the answer key and writes golden/west.json,
jyotish.json, bazi.json, zwds.json and tables.json from golden/charts.json. seidan's own code is never run here.

    pip install pyswisseph==2.10.3.2
    pip install --no-deps flatlib==0.2.3 jyotishganit==0.1.7
    npm install --prefix /tmp/golden-npm --ignore-scripts fortel-ziweidoushu@1.3.4
    python3 golden/tools/make_refs.py --fortel /tmp/golden-npm            write the key
    python3 golden/tools/make_refs.py --fortel /tmp/golden-npm --check    work it out again and compare, write nothing

Options: --key DIR     use another folder with its own charts.json (to try charts without touching the shipped key)
         --ephe DIR    Swiss Ephemeris data files from another folder than flatlib's
         --moshier     a second opinion: positions from another theory (see ref_astro.py); use it with --key, not on the shipped key
         --only a,b    some systems only: west, jyotish, bazi, zwds, tables
         --allow-notes write even when a value stands too close to an edge to be called (see golden/README.md)"""
import argparse
import datetime
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import ref_astro as RA                                           # noqa: E402

SWISS, RULE = "Swiss Ephemeris", "worked from Swiss Ephemeris positions by the written rule"


def dump(path, head, charts, name="charts"):
    """one chart per line, so a change to the key shows up as a readable diff"""
    with open(path, "w", encoding="utf8") as f:
        f.write("{\n" + ",\n".join("%s: %s" % (json.dumps(k), json.dumps(v, ensure_ascii=False)) for k, v in head.items()) + ',\n"%s": {\n' % name)
        f.write(",\n".join("%s: %s" % (json.dumps(k), json.dumps(v, ensure_ascii=False, separators=(",", ":"))) for k, v in charts.items()) + "\n}\n}\n")


def differences(a, b, path=""):
    if isinstance(a, dict) and isinstance(b, dict):
        for k in sorted(set(a) | set(b)):
            yield from differences(a.get(k), b.get(k), "%s.%s" % (path, k))
    elif isinstance(a, list) and isinstance(b, list) and len(a) == len(b):
        for i, (x, y) in enumerate(zip(a, b)):
            yield from differences(x, y, "%s[%d]" % (path, i))
    elif a != b:
        yield "%s: stored %s, now %s" % (path.lstrip("."), a, b)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--key", default=os.path.join(HERE, ".."))
    ap.add_argument("--fortel")
    ap.add_argument("--ephe")
    ap.add_argument("--moshier", action="store_true")
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--allow-notes", action="store_true")
    ap.add_argument("--only", default="west,jyotish,bazi,zwds,tables")
    o = ap.parse_args()
    tool = RA.setup(o.moshier, o.ephe)
    import ref_chinese
    import ref_jyotish
    import ref_west
    charts = json.load(open(os.path.join(o.key, "charts.json"), encoding="utf8"))["charts"]
    want = o.only.split(",")
    if {"zwds", "tables"} & set(want) and not o.fortel:
        raise SystemExit("--fortel DIR is needed for the ZWDS part (see the top of this file)")
    out, notes = {k: {} for k in want}, {}
    for c in charts:
        jd, mine = RA.jd_of(c["date"], c["time"], c["clock"]), []
        for system in want:
            if system in c.get("skip", {}):
                continue
            where = []
            if system == "west":
                out[system][c["id"]] = ref_west.west(c, jd, where)
            elif system == "jyotish":
                out[system][c["id"]] = ref_jyotish.jyotish(c, jd, where)
            elif system == "bazi":
                out[system][c["id"]] = ref_chinese.bazi(c, jd, where)
            if system in c.get("only", {}):                       # a chart kept for a few values of one system
                out[system][c["id"]] = {f: out[system][c["id"]][f] for f in c["only"][system]}
            mine += ["%s: %s" % (system, w) for w in where]
        if mine:
            notes[c["id"]] = mine
    if "zwds" in want:
        import ref_zwds
        out["zwds"] = ref_zwds.zwds([c for c in charts if "zwds" not in c.get("skip", {})], o.fortel, notes)
    for i, w in notes.items():
        for x in w:
            print("NOTE %s %s" % (i, x))
    if notes and not o.allow_notes and not o.check:
        raise SystemExit("Nothing written: move those charts a little (or pass --allow-notes).")
    if "tables" in want:
        import ref_tables
        out["tables"] = ref_tables.tables(o.fortel)
    today = datetime.date.today().isoformat()
    heads = {
        "west": ref_west.HEAD, "jyotish": ref_jyotish.HEAD, "bazi": ref_chinese.HEAD,
        "zwds": sys.modules["ref_zwds"].HEAD if "zwds" in want else None, "tables": sys.modules["ref_tables"].HEAD if "tables" in want else None}
    bad = 0
    for system in want:
        path = os.path.join(o.key, system + ".json")
        if o.check:
            old = json.load(open(path, encoding="utf8"))["tables" if system == "tables" else "charts"]
            d = list(differences(old, json.loads(json.dumps(out[system]))))
            bad += len(d)
            print("%s: %s, %s" % (system, "%d boards" % len(old["boards"]) if system == "tables" else "%d charts" % len(old), "%d differences" % len(d) if d else "identical to the stored key"))
            for x in d[:20]:
                print("   ", x)
        else:
            head = {"label": "independent", "made": today, "tool": tool}
            head.update(heads[system])
            dump(path, head, out[system], "tables" if system == "tables" else "charts")
            print("wrote %s: %s" % (os.path.normpath(path), "%d boards" % len(out[system]["boards"]) if system == "tables" else "%d charts" % len(out[system])))
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
