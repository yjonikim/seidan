#!/usr/bin/env node
/* Scores every month of a life with 36 scorers (12 techniques x 3) + the board's clusters, as PROTOCOL.md section 4 defines them.
   node score.js ENGINE_DIR IN.jsonl OUT.bin [--plain]
   ENGINE_DIR: a checkout of the branch that has core-board.js. The engines are not changed: only their planet positions are read
   from a table interpolated from the same library (--plain: no table, to check the two agree).
   IN: one object a line { id, date, time, clockoff, stdoff, lat, lon, gender, m0, m1 }; m0..m1 = first and last month as year*12+month(0-11).
   OUT: Float32, for each line in turn: 37 rows of (m1-m0+1) months. */
"use strict";
const path = require("path"), fs = require("fs");
const [dir, inp, out] = process.argv.slice(2), plain = process.argv.includes("--plain");
const E = (f) => require(path.join(path.resolve(dir), f));
const { A } = E("libs.js"), B = E("core-board.js"), CW = E("core-west.js"), J = E("core-jyotish.js"), CN = E("core-chinese.js");
const DAY = 864e5, TRAD = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn"];
let AA = A;
if (!plain) {
  /* four-point interpolation in a table; steps chosen so that the error stays far below an arcminute */
  const T0 = Date.UTC(1838, 0, 1), T1 = Date.UTC(2042, 0, 1), tab = {}, real = CW.bodyLon;
  const H = { Moon: 0.25, Sun: 1, Mercury: 1, Venus: 1, Mars: 1, Jupiter: 2, Saturn: 2, Uranus: 4, Neptune: 4, Pluto: 8 };
  const wrap = (x) => ((x + 540) % 360) - 180, n360 = (x) => ((x % 360) + 360) % 360;
  const interp = (get, h) => { const memo = new Map(); const at = (i) => { let v = memo.get(i); if (v === undefined) { v = get(new Date(T0 + i * h)); memo.set(i, v); } return v; };
    return (t) => { const x = (+t - T0) / h, i = Math.floor(x), u = x - i, a = at(i), d = [-1, 1, 2].map((k) => wrap(at(i + k) - a + 360));
      const [m, p, q] = d; return n360(a + -u * (u - 1) * (u - 2) / 6 * m + (u + 1) * u * (u - 2) / -2 * p + (u + 1) * u * (u - 1) / 6 * q); }; };
  for (const b in H) tab[b] = interp((d) => real(A, b, d), H[b] * DAY);
  CW.bodyLon = (_, b, t) => (+t > T0 + 9 * DAY && +t < T1 - 9 * DAY && tab[b]) ? tab[b](t) : real(A, b, t);
  const lah = J.lahiri, lt = interp((d) => lah(A, d), DAY); J.lahiri = (_, d) => lt(d);
  /* Zi Wei: iztro works out a whole forecast for every date asked. The year's stem and branch depend on the date only and the
     transformations on the stem only, so both are asked of iztro once and kept; the palaces are the chart's own. */
  const yr = new Map(), mut = new Map(), span0 = CN.zwdsSpan, BR = "子丑寅卯辰巳午未申酉戌亥";
  CN.zwdsSpan = (chart, o) => {
    const by = chart.rawDates.lunarDate.lunarYear, idx = (b) => chart.palaces.findIndex((p) => p.earthlyBranch === b);
    const layer = (i, st, b, real) => { if (!mut.has(st)) mut.set(st, real().mutagen.slice()); return { index: i, heavenlyStem: st, earthlyBranch: b, mutagen: mut.get(st) }; };
    return span0({ palaces: chart.palaces, horoscope(ymd) {
      let y = yr.get(ymd), h = null; const full = () => h || (h = chart.horoscope(ymd));
      if (!y) { const f = full(), g = Math.floor((Date.parse(ymd) - Date.UTC(1984, 1, 2)) / (365.2425 * DAY)); let ly = 1984 + g - 1;
        while (BR[((ly - 4) % 12 + 12) % 12] !== f.yearly.earthlyBranch) ly++; y = { st: f.yearly.heavenlyStem, b: f.yearly.earthlyBranch, ly }; yr.set(ymd, y); }
      const age = y.ly - by + 1, d = chart.palaces.findIndex((p) => age >= p.decadal.range[0] && age <= p.decadal.range[1]);
      if (d < 0) return full();                      /* the childhood limit */
      const P = chart.palaces[d];
      return { yearly: layer(idx(y.b), y.st, y.b, () => full().yearly), decadal: layer(d, P.heavenlyStem, P.earthlyBranch, () => full().decadal), age: { nominalAge: age } };
    } }, o);
  };
  /* eclipses: the library's own list, found once */
  const list = (first, next) => { const L = []; for (let e = first(new Date(T0)); e.peak.date.getTime() < T1; e = next(e.peak)) L.push(e); return L; };
  const S = list(A.SearchGlobalSolarEclipse, A.NextGlobalSolarEclipse), M = list(A.SearchLunarEclipse, A.NextLunarEclipse);
  const find = (L) => { let k = 0; return [(d) => { let lo = 0, hi = L.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (L[m].peak.date >= d) hi = m; else lo = m + 1; } k = lo; return L[k]; }, () => L[++k]]; };
  const [s1, s2] = find(S), [m1, m2] = find(M);
  AA = Object.assign(Object.create(A), { SearchGlobalSolarEclipse: s1, NextGlobalSolarEclipse: s2, SearchLunarEclipse: m1, NextLunarEclipse: m2 });
}
const HARD_L = ["Mars", "Saturn"], KEY5 = ["命宫", "财帛", "官禄", "迁移", "夫妻"], KEY4 = KEY5.slice(0, 4);
const sgn = (L) => Math.floor((((L % 360) + 360) % 360) / 30);
const ang = (h) => [1, 0, -1][(h - 1) % 3], hs = (L, asc) => ((sgn(L) - sgn(asc) + 12) % 12) + 1;
const NAMES = []; for (const k of B.ROW_KEYS) for (const v of "abc") NAMES.push(k + "." + v); NAMES.push("cluster");

function score(p) {
  const n = p.m1 - p.m0 + 1, y0 = Math.floor(p.m0 / 12) - 1, by = +p.date.slice(0, 4), to = Math.floor(p.m1 / 12) + 1;
  const res = B.build(AA, p, { from: Math.max(by, y0), to });
  const mid = [], edge = (m) => Date.UTC(Math.floor(m / 12), m % 12, 1);
  for (let m = p.m0; m <= p.m1; m++) mid.push((edge(m) + edge(m + 1)) / 2);
  const R = Object.fromEntries(res.rows.map((r) => [r.key, r])), O = {}; for (const k of NAMES) O[k] = new Float32Array(n);
  const NEAR = 365.25 / 2 * DAY;
  /* a hit counts in every month whose middle is within half a year of it */
  const hit = (k, t, w) => { if (t === null) return; const a = O[k]; for (let i = Math.max(0, Math.floor((t - NEAR - mid[0]) / (31 * DAY)) - 1); i < n && mid[i] <= t + NEAR; i++) if (mid[i] >= t - NEAR) a[i] += w; };
  const span = (k, s, v) => { if (!v) return; const a = O[k]; for (let i = 0; i < n; i++) if ((s.start === null || mid[i] >= s.start) && (s.end === null || mid[i] < s.end)) a[i] += v; };
  const tr = (row, name) => { const t = row.tracks.find((x) => x.name === name); return t ? t.segs : []; };
  const starts = (segs) => segs.filter((s) => s.start !== null && s.start !== res.birth).map((s) => s.start);
  const P = Object.fromEntries(res.natal.points.map((x) => [x.body, x.lon])), asc = P.Asc, house = (b) => hs(P[b], asc);
  const bodies = res.natal.points.filter((x) => x.body !== "Asc" && x.body !== "MC");
  const must = (m, s) => { if (!m) throw new Error("cannot read: " + s); return m; };

  for (const s of R.prof.tracks[0].segs) {
    const m = must(/^age (\d+): .* lord of the year (\w+)$/.exec(s.label), s.label), sign = (sgn(asc) + +m[1]) % 12;
    span("prof.a", s, ang(house(m[2]))); span("prof.b", s, HARD_L.includes(m[2]) ? 1 : 0); span("prof.c", s, bodies.filter((b) => sgn(b.lon) === sign).length);
  }
  for (const t of starts(tr(R.fird, "major"))) hit("fird.a", t, 2);
  { const maj = new Set(starts(tr(R.fird, "major")).map((t) => Math.round(t / DAY)));
    for (const s of tr(R.fird, "sub")) { if (s.start !== res.birth && !maj.has(Math.round(s.start / DAY))) hit("fird.a", s.start, 1);
      const l = s.label.replace(/ \(no sub-periods\)$/, "").split(" / "), bad = ["Mars", "Saturn", "South Node"];
      span("fird.b", s, l.filter((x) => bad.includes(x)).length);
      const lord = l[l.length - 1]; if (P[lord] !== undefined) span("fird.c", s, ang(house(lord))); } }
  for (const s of R.return.tracks[0].segs) {
    const near = s.detail.startsWith("within") ? s.detail.split(": ")[1].split("; ").map((x) => x.split(" ")[0]) : [];
    span("return.a", s, near.length); span("return.b", s, near.filter((b) => ["Mars", "Saturn", "Uranus", "Neptune", "Pluto"].includes(b)).length);
    span("return.c", s, ang(+must(/WS(\d+)/.exec(s.label), s.label)[1]));
  }
  const four = (l) => /natal (Sun|Moon|Asc|MC)\b/.test(l);
  for (const t of starts(R.prog.tracks[0].segs)) hit("prog.a", t, 1);
  for (const e of R.prog.events) { hit("prog.a", e.t, 1); if (/^progressed (New|Full) Moon|^progressed Sun (conjunct|square|opposite)/.test(e.label)) hit("prog.b", e.t, 1); if (four(e.label)) hit("prog.c", e.t, 1); }
  for (const e of R.transit.events) { hit("transit.c", e.t, 1); if (["Saturn", "Uranus", "Neptune", "Pluto"].includes(e.group)) { hit("transit.a", e.t, 1); if (four(e.label)) hit("transit.b", e.t, 1); } }
  for (const e of R.eclipse.events) for (const h of e.label.split(": ")[1].split(", ")) {
    const m = must(/\((\d+)°(\d+)′\)/.exec(h), h); hit("eclipse.a", e.t, 1); if (four(h)) hit("eclipse.b", e.t, 1); hit("eclipse.c", e.t, 3 - m[1] - m[2] / 60); }
  if (R.bounds.tracks.length) {
    for (const s of R.bounds.tracks[0].segs) { if (s.start !== res.birth) hit("bounds.a", s.start, 1); span("bounds.b", s, HARD_L.includes(must(/^bound of (\w+)/.exec(s.label), s.label)[1]) ? 1 : 0); }
    for (const e of R.bounds.events) { hit("bounds.a", e.t, 1); if (!/sextile|trine/.test(e.label)) hit("bounds.c", e.t, 1); }
  }
  for (const w of ["Fortune", "Spirit"]) {
    const l1 = tr(R.zr, w + " L1"), set = new Set(starts(l1).map((t) => Math.round(t / DAY)));
    for (const s of l1) { if (s.start !== res.birth) hit("zr.a", s.start, 2); if (s.detail) span("zr.b", s, 1); }
    for (const s of tr(R.zr, w + " L2")) { if (s.start !== res.birth && !set.has(Math.round(s.start / DAY))) hit("zr.a", s.start, 1); if (s.detail) span("zr.b", s, 1); if (/loosing/.test(s.label)) hit("zr.c", s.start, 1); }
  }
  { const mds = tr(R.dasha, "mahadasha"), set = new Set(starts(mds).map((t) => Math.round(t / DAY))), ay = J.lahiri(A, new Date(res.birth)), la = asc - ay;
    for (const t of starts(mds)) hit("dasha.a", t, 2);
    for (const s of tr(R.dasha, "antardasha")) { if (s.start !== res.birth && !set.has(Math.round(s.start / DAY))) hit("dasha.a", s.start, 1);
      const l = s.label.split(" / "); span("dasha.b", s, l.filter((x) => ["Sun", "Mars", "Saturn", "Rahu", "Ketu"].includes(x)).length);
      span("dasha.c", s, l.filter((x) => P[x] !== undefined && ang(hs(P[x] - ay, la)) === 1).length); } }
  { const mh = (s) => +must(/: (\d+)\w\w from the Moon/.exec(s), s)[1], lh = (s) => +must(/(\d+)\w\w from the Lagna/.exec(s), s)[1];
    for (const s of tr(R.jtransit, "Saturn spans")) span("jtransit.a", s, 1);
    for (const s of tr(R.jtransit, "Saturn")) span("jtransit.b", s, [1, 4, 7, 8, 10].includes(mh(s.label)) ? 1 : 0);
    for (const s of tr(R.jtransit, "nodes")) span("jtransit.b", s, [1, 7].includes(mh(s.label)) ? 1 : 0);
    for (const w of ["Saturn", "Jupiter", "nodes"]) for (const s of tr(R.jtransit, w)) if (s.start !== res.birth) hit("jtransit.c", s.start, (mh(s.label) === 1 ? 1 : 0) + (lh(s.label) === 1 ? 1 : 0)); }
  { const rel = (d) => /^natal/.test(d) ? d.split(" | ") : [];
    for (const [w, s] of [...tr(R.bazi, "luck pillar").map((s) => ["l", s]), ...tr(R.bazi, "year").map((s) => ["y", s])]) {
      const r = rel(s.detail), c = r.filter((x) => /clash/.test(x)).length; span("bazi.a", s, c); span("bazi.b", s, r.length); if (w === "y") span("bazi.c", s, c); else if (s.start !== res.birth) hit("bazi.c", s.start, 2); } }
  if (R.zwds.tracks.length) {
    for (const t of starts(tr(R.zwds, "decade"))) hit("zwds.a", t, 1);
    for (const w of ["decade", "year"]) for (const s of tr(R.zwds, w)) for (const x of s.detail ? s.detail.split("; ") : []) {
      const [kind, r] = x.split(": "), pal = r.split(" in ")[1]; if (!pal) continue;
      if (kind === "忌" && KEY5.includes(pal)) span("zwds.b", s, 1); if (KEY4.includes(pal)) span("zwds.c", s, 1); } }
  for (const c of res.clusters) span("cluster", { start: c.start - 30.4 * DAY, end: c.end + 30.4 * DAY }, 1);
  return NAMES.map((k) => O[k]);
}
if (require.main === module) {
  const fd = fs.openSync(out, "w");
  for (const l of fs.readFileSync(inp, "utf8").split("\n").filter(Boolean)) { const p = JSON.parse(l); let r; try { r = score(p); } catch (e) { throw new Error("line " + p.id + ": " + e.stack); } for (const a of r) fs.writeSync(fd, Buffer.from(a.buffer, a.byteOffset, a.byteLength)); }
  fs.closeSync(fd);
}
module.exports = { NAMES, score };
