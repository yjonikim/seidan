#!/usr/bin/env python3
"""The statistics of PROTOCOL.md.
python3 analyze.py OUTDIR EVENTS.jsonl check            false alarms and planted signals (decoys stand in for the real charts; the real ones are not read)
python3 analyze.py OUTDIR EVENTS.jsonl dev              tunes on the development half, writes OUTDIR/frozen.json
python3 analyze.py OUTDIR EVENTS.jsonl held             the held-out half, once: refuses a second time
python3 analyze.py OUTDIR EVENTS.jsonl both             both halves, partly tuned; only after held
python3 analyze.py DEATHDIR MAINDIR/frozen.json death   the month of death in the last ten years of life (decoys.py --death); only after held
EVENTS: { id, kind, date "YYYY[-MM[-DD]]", hard } a line."""
import sys, json, os, random, zlib
import numpy as np
TECH = ["prof", "fird", "return", "prog", "transit", "eclipse", "bounds", "zr", "dasha", "jtransit", "bazi", "zwds"]
SYS = {"Western": range(8), "Jyotish": (8, 9), "BaZi": (10,), "Zi Wei": (11,)}
NK, SEED = 37, 20261226
out, evf, mode = sys.argv[1:4]
index = json.load(open(f"{out}/index.json")); rng = np.random.default_rng(SEED)

def events():
    ev = {}
    for l in open(evf):
        if l.strip(): e = json.loads(l); ev.setdefault(e["id"], []).append(e)
    res = {}
    for p in index:
        seen = {}
        for e in ev.get(p["id"], []):
            q = [int(x) for x in e["date"].split("-")]
            ms = [q[0] * 12 + q[1] - 1] if len(q) > 1 else list(range(q[0] * 12, q[0] * 12 + 12))
            ms = [m - p["m0"] for m in ms if p["m0"] <= m <= p["m1"]]
            if not ms: continue
            s = seen.setdefault(tuple(ms), {"ms": ms, "hard": False, "exact": len(q) > 1}); s["hard"] |= bool(e.get("hard"))
        L = [seen[k] for k in sorted(seen)]
        if len(L) > 15: L = random.Random(f"{SEED}:cap:{p['id']}").sample(L, 15)
        res[p["id"]] = L
    return res

if mode == "death":
    events = lambda: {p["id"]: [{"ms": [p["m1"] - p["m0"]], "hard": True, "exact": True}] for p in index}

def halves():
    ids = sorted(p["id"] for p in index); random.Random(SEED).shuffle(ids); h = (len(ids) + 1) // 2
    return {"dev": set(ids[:h]), "held": set(ids[h:])}

def offsets():
    off = [0] * 99
    for p in index: n = p["m1"] - p["m0"] + 1; p["n"] = n; p["off"] = off[p["shard"]]; off[p["shard"]] += n * NK * p["charts"]
offsets(); MM = {}
def raw(p, real=True):
    k = p["shard"]
    if k not in MM: MM[k] = np.memmap(f"{out}/shard_{k}.bin", "f4", "r")
    x = np.array(MM[k][p["off"] + (0 if real else p["n"] * NK):p["off"] + p["n"] * NK * p["charts"]]).reshape(-1, NK, p["n"])
    return x if real else np.concatenate([np.full_like(x[:1], np.nan), x])
def zed(x):
    m, s = x.mean(-1, keepdims=True), x.std(-1, keepdims=True); return np.where(s > 1e-9, (x - m) / np.where(s > 1e-9, s, 1), 0)
def top(z):   # share of a tie that belongs in the top fifth, so that the expected share is a fifth whatever the ties
    s = -np.sort(-z, -1); k = max(1, round(z.shape[-1] / 5)); cut = s[..., k - 1:k]; a = (z > cut + 1e-9); t = np.abs(z - cut) <= 1e-9
    return a + t * (k - a.sum(-1, keepdims=True)) / np.maximum(1, t.sum(-1, keepdims=True))
def at(z, ev): return np.stack([z[..., e["ms"]].mean(-1) for e in ev], -1).sum(-1) if ev else np.zeros(z.shape[:-1])

def table(people, ev, pick=None, real=True, fn=None, want=lambda e: True):
    """M[i, chart, column] = sum over the person's events; columns: 37 scorers, or (with pick) 12 techniques + 4 systems"""
    M, T, N, ids = [], [], [], []
    for p in people:
        E = [e for e in ev[p["id"]] if want(e)]
        if not E: continue
        z = zed(raw(p, real))
        if pick is not None:
            t = z[:, pick]; z = np.concatenate([t, np.stack([t[:, list(range(8))].mean(1), t[:, [8, 9]].mean(1), z[:, 30:33].mean(1), z[:, 33:36].mean(1)], 1)], 1)
        M.append(at(z, E)); T.append(at(top(z), E)); N.append(len(E)); ids.append(p["id"])
    return np.array(M), np.array(T), np.array(N), ids

def test(M, N, B=10000, r=None, obs=None):
    """observed (chart 0) against B draws of one decoy a person; familywise p by the largest z"""
    r = r or rng; P, C, K = M.shape; tot = N.sum()
    obs = M[:, 0].sum(0) / tot if obs is None else obs
    D = np.zeros((B, K))
    for i in range(P): D += M[i, r.integers(1, C, B)]
    D /= tot; mu, sd = D.mean(0), D.std(0); sd = np.where(sd > 1e-12, sd, np.inf)
    zo, Z = (obs - mu) / sd, (D - mu) / sd; mx = Z.max(1)
    return dict(obs=obs, mu=mu, sd=sd, z=zo, p=(1 + (Z >= zo - 1e-12).sum(0)) / (B + 1), pfw=np.array([(1 + (mx >= v - 1e-12).sum()) / (B + 1) for v in zo]))
def boot(M, N, B=4000):
    d = M[:, 0] - M[:, 1:].mean(1); w = rng.multinomial(len(N), np.ones(len(N)) / len(N), B); x = w @ d / (w @ N)[:, None]
    return np.percentile(x, [2.5, 97.5], 0)
def choose(z): return [3 * t + int(np.argmax(z[3 * t:3 * t + 3])) for t in range(12)]
SCN = [t + "." + v for t in TECH for v in "abc"]; NAMES16 = TECH + list(SYS)

def report(M, T, N, title):
    r = test(M, N); lo, hi = boot(M, N); tt = test(T, N)
    print(f"\n{title}: {len(N)} people, {N.sum()} event months"); print(f"{'':10s} effect   95% interval     p      p(16)   top fifth: real / decoy")
    rows = []
    for k, n in enumerate(NAMES16):
        e = r["obs"][k] - r["mu"][k]; rows.append(dict(name=n, effect=e, lo=lo[k], hi=hi[k], p=r["p"][k], pfw=r["pfw"][k], top=tt["obs"][k], base=tt["mu"][k]))
        print(f"{n:10s} {e:+.3f}  {lo[k]:+.3f} {hi[k]:+.3f}  {r['p'][k]:.4f}  {r['pfw'][k]:.4f}   {100*tt['obs'][k]:.1f}% / {100*tt['mu'][k]:.1f}%")
    return rows

ev = events(); H = halves(); by = {p["id"]: p for p in index}
grp = lambda h: [p for p in index if p["id"] in H[h]]
if mode == "check":
    MD, _, ND, _ = table(grp("dev"), ev, real=False); held = grp("held"); Z = []
    for p in held: Z.append(zed(raw(p, False)))
    r = np.random.default_rng(1); S, fire, nom = 300, 0, np.zeros(16)
    from functools import lru_cache
    E = [ev[p["id"]] for p in held]; NH = np.array([len(e) for e in E])
    A36 = [np.stack([at(z, e)]) [0] for z, e in zip(Z, E)]
    def cols(A, pick): t = A[..., pick]; return np.concatenate([t, t[..., :8].mean(-1, keepdims=True), t[..., 8:10].mean(-1, keepdims=True), A[..., 30:33].mean(-1, keepdims=True), A[..., 33:36].mean(-1, keepdims=True)], -1)
    def tuned():
        c = r.integers(1, MD.shape[1], len(ND)); obs = MD[np.arange(len(ND)), c].sum(0) / ND.sum(); return choose(test(MD, ND, 1000, r, obs)["z"])
    for s in range(S):
        A = cols(np.array(A36), tuned()); c = r.integers(1, A.shape[1], len(NH)); q = test(A, NH, 1000, r, A[np.arange(len(NH)), c].sum(0) / NH.sum()); fire += q["pfw"].min() < .05; nom += q["p"] < .05
    print(f"false alarms: corrected test fired in {fire}/{S} = {100*fire/S:.1f}% of worlds without a signal (should be about 5%)"); print("  single tests at 5%:", " ".join(f"{n} {100*v/S:.0f}" for n, v in zip(NAMES16, nom)))
    for share in (.05, .1, .15, .2, .3):   # planted: that share of the events moved to a month of the technique's top fifth
        hit = np.zeros(12); size = np.zeros(12); S2 = 20
        for t in range(12):
            k = 3 * t
            for s in range(S2):
                A = np.array(A36).copy(); obs = []
                for i, z in enumerate(Z):
                    c = r.integers(1, z.shape[0]); w = top(z[c, k][None])[0]; pool = np.flatnonzero(w > 0); x = np.zeros((z.shape[0], NK)); 
                    for e in E[i]: x += z[:, :, r.choice(pool, p=w[pool] / w[pool].sum())] if r.random() < share else z[:, :, e["ms"]].mean(-1)
                    A[i] = x; obs.append(x[c])
                pick = [3 * u for u in range(12)]; C = cols(A, pick); q = test(C, NH, 1000, r, cols(np.array(obs), pick).sum(0) / NH.sum()); hit[t] += q["pfw"][t] < .05; size[t] += (q["obs"] - q["mu"])[t]
        print(f"planted {100*share:.0f}% of events: found " + " ".join(f"{n} {100*h/S2:.0f}%({z/S2:+.2f})" for n, h, z in zip(TECH, hit, size)), flush=True)
    sys.exit()
if mode == "dev":
    M, T, N, _ = table(grp("dev"), ev); r = test(M, N); pick = choose(r["z"])
    print("all scorers on the development half (z against decoys):"); [print("  " + "  ".join(f"{SCN[3*t+v]} {r['z'][3*t+v]:+.2f}{'*' if 3*t+v in pick else ' '}" for v in range(3))) for t in range(12)]
    d = (M[:, 0] - M[:, 1:].mean(1))[:, :36].sum(0) / N.sum(); X = np.concatenate([M[i, 1:, :36] - M[i, 1:, :36].mean(0) for i in range(len(N))]) ; C = X.T @ X / len(X) / N.mean()
    w = np.linalg.solve(C + np.eye(36) * np.trace(C) / 36, d); w /= np.abs(w).sum()
    json.dump({"pick": pick, "ridge": w.tolist(), "events_crc": zlib.crc32(open(evf, "rb").read())}, open(f"{out}/frozen.json", "w")); people = grp("dev")
else:
    if mode == "death":
        assert os.path.exists(os.path.join(os.path.dirname(evf), "held.done")), "held first"
        M, T, N, _ = table(index, ev, json.load(open(evf))["pick"]); json.dump(report(M, T, N, "OWN DEATH, last ten years of life"), open(f"{out}/result_death.json", "w")); sys.exit()
    fz = json.load(open(f"{out}/frozen.json")); pick = fz["pick"]; assert fz["events_crc"] == zlib.crc32(open(evf, "rb").read()), "the events changed after tuning"
    lock = f"{out}/held.done"
    if mode == "held": assert not os.path.exists(lock), "the held-out half has been run"; open(lock, "w").write("1")
    else: assert os.path.exists(lock), "held first"
    people = grp("held") if mode == "held" else index
res = {}
M, T, N, _ = table(people, ev, pick); res["main"] = report(M, T, N, f"MAIN ({mode})")
if mode == "dev": json.dump(res, open(f"{out}/result_dev.json", "w")); sys.exit()
M, T, N, _ = table(people, ev, pick, want=lambda e: e["hard"]); res["hard"] = report(M, T, N, "HARD EVENTS ONLY")
M, T, N, _ = table(people, ev, pick, want=lambda e: e["exact"]); res["exact"] = report(M, T, N, "DATED TO THE MONTH OR DAY")
M, T, N, _ = table(people, ev); w = np.array(fz["ridge"]); R = np.stack([M[..., :36] @ w, M[..., 36]], -1); q = test(R, N); lo, hi = boot(R, N)
for k, n in enumerate(("learned mixture", "board clusters")): print(f"\n{n}: effect {q['obs'][k]-q['mu'][k]:+.4f} [{lo[k]:+.4f} {hi[k]:+.4f}] p {q['p'][k]:.4f}")
def series(z): t = z[..., pick, :]; return np.concatenate([t, np.stack([t[..., :8, :].mean(-2), t[..., 8:10, :].mean(-2), z[..., 30:33, :].mean(-2), z[..., 33:36, :].mean(-2)], -2)], -2)
# (ii) the person's own events moved together round their own life
def rot(p):
    z = series(zed(raw(p)[0])); f = np.zeros(p["n"]); 
    for e in ev[p["id"]]: f[e["ms"]] += 1 / len(e["ms"])
    return np.stack([z @ np.roll(f, s) for s in range(p["n"])])
RT = [rot(p) for p in people]; tot = sum(len(ev[p["id"]]) for p in people); obs = sum(x[0] for x in RT) / tot
D = sum(x[rng.integers(0, len(x), 10000)] for x in RT) / tot; mx = ((D - D.mean(0)) / D.std(0)).max(1)
print("\nown events moved round the life: effect, p, p(16)"); print("  " + "\n  ".join(f"{n:10s} {o-m:+.3f} {(1+(d>=o).sum())/10001:.4f} {(1+(mx>=(o-m)/s).sum())/10001:.4f}" for n, o, m, s, d in zip(NAMES16, obs, D.mean(0), D.std(0), D.T)))
# (i) other people's charts at the same ages
AG = {}; pos = {}
for p in index: pos.setdefault(p["shard"], []).append(p["id"])
for k, L in pos.items(): x = np.fromfile(f"{out}/ages_{k}.bin", "f4").reshape(len(L), NK, 768); AG.update(zip(L, x))
S = np.zeros((len(people), len(people), 16))
for i, p in enumerate(people):
    s = p["m0"] - p["birth"] - 16 * 12 - 1; z = series(zed(np.stack([AG[q["id"]][:, s:s + p["n"]] for q in people]))); S[i] = at(z, ev[p["id"]])
I = np.arange(len(people)); obs = S[I, I].sum(0) / tot; D = np.stack([S[I, rng.permutation(len(people))].sum(0) for _ in range(10000)]) / tot; mx = ((D - D.mean(0)) / D.std(0)).max(1)
print("\nother people's charts at the same ages: effect, p, p(16)"); print("  " + "\n  ".join(f"{n:10s} {o-m:+.3f} {(1+(d>=o-1e-12).sum())/10001:.4f} {(1+(mx>=(o-m)/s).sum())/10001:.4f}" for n, o, m, s, d in zip(NAMES16, obs, D.mean(0), D.std(0), D.T)))
json.dump(res, open(f"{out}/result_{mode}.json", "w"))
