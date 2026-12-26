#!/usr/bin/env python3
"""Real chart + decoys for each person (PROTOCOL.md section 6), as input for score.js.
python3 decoys.py PEOPLE.jsonl OUTDIR [--n 400] [--shards 4] [--death]
--death: the window is the last ten years of life up to the month of death, for the separate death analysis.
PEOPLE: { id, date, time, clockoff, stdoff, lat, lon, gender, death "YYYY-MM" } a line. Keep it outside the repository.
Writes shard_K.jsonl (person by person, the real chart first), ages_K.jsonl (every real chart from 16 to 80, for the age swap), index.json."""
import sys, json, random, datetime as dt
a = sys.argv; ppl = [json.loads(l) for l in open(a[1]) if l.strip()]; out = a[2]
n = int(a[a.index("--n") + 1]) if "--n" in a else 400
K = int(a[a.index("--shards") + 1]) if "--shards" in a else 4
def window(p):
    y, m, _ = map(int, p["date"].split("-")); dy, dm = map(int, p["death"].split("-")[:2])
    if "--death" in a: return dy * 12 + dm - 120, dy * 12 + dm - 1
    return (y + 16) * 12 + m - 1 + 1, min((y + 80) * 12 + m - 1, dy * 12 + dm - 1 - 12)
F = [open(f"{out}/shard_{k}.jsonl", "w") for k in range(K)]; G = [open(f"{out}/ages_{k}.jsonl", "w") for k in range(K)]; index = []
keys = ("clockoff", "stdoff", "lat", "lon", "gender")
for i, p in enumerate(ppl):
    r = random.Random(f"20261226:decoy:{p['id']}"); m0, m1 = window(p); base = {k: p[k] for k in keys}; k = i % K
    times = [q["time"] for q in ppl if q["id"] != p["id"]]; d0 = dt.date.fromisoformat(p["date"])
    rows = [(p["date"], p["time"])] + [((d0 + dt.timedelta(days=r.randint(-183, 183))).isoformat(), r.choice(times)) for _ in range(n)]
    for c, (d, t) in enumerate(rows): F[k].write(json.dumps({"id": f"{p['id']}/{c}", "date": d, "time": t, **base, "m0": m0, "m1": m1}) + "\n")
    y, m = map(int, p["date"].split("-")[:2]); G[k].write(json.dumps({"id": p["id"], "date": p["date"], "time": p["time"], **base, "m0": (y + 16) * 12 + m, "m1": (y + 80) * 12 + m - 1}) + "\n")
    index.append({"id": p["id"], "shard": k, "m0": m0, "m1": m1, "charts": n + 1, "birth": y * 12 + m - 1})
json.dump(index, open(f"{out}/index.json", "w"))
