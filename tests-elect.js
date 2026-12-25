#!/usr/bin/env node
/* seidan tests-elect.js — checks for the election strike calendar (core-elect.js and elect.js).

   node tests-elect.js        prints one line per group, every failure, and a table of how far the computed
                              instants are from Swiss Ephemeris

   1  Accuracy. Every sign change, station, exact aspect, eclipse and rule edge of 2027 against the stored
      Swiss Ephemeris answers (fixtures-elect-swiss.json, which says how they were made). Nothing may be
      missing on either side, and each instant must fall inside two limits per body:
        ARC   how far apart the two ephemerides may put the body, in arcseconds, read at the reference instant
        CAP   how many seconds an edge on that body's strip may differ. A slow body turns the same few
              arcseconds into more time, so Saturn's cap is an hour and the Moon's a minute.
   2  Logic. Random moments, many rule settings: the stretches must say exactly what a plain reading of the
      rules says about that moment. This second reading is written out below and shares nothing with the engine.
   3  Options, sets, the measurements table, time zones, day letters, natal strip. The finder, against a sweep of
      the whole year five minutes at a time. The findings of REVIEW-ELECT.md (F1 to F7) are guarded here, and those
      of REVIEW-ELECT-2.md that concern the engine and the command (R1, R10, and its leftovers a and b).
   4  The command: output, files, bad input. Synthetic data only.
   5  The engine is pure and loads in a page. */
"use strict";
const fs = require("fs"), os = require("os"), path = require("path"), vm = require("vm");
const { spawnSync } = require("child_process");
const { A } = require("./libs.js");
const CW = require("./core-west.js"), X = require("./extras.js"), E = require("./core-elect.js"), CLI = require("./elect.js");
const F = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures-elect-swiss.json"), "utf8"));

const HOUR = 36e5, DAY = 864e5, Z = Date.UTC(2027, 0, 1);
let pass = 0, fail = 0;
function ok(name, cond, extra) { if (cond) { pass++; return true; } fail++; if (fail < 60) console.log(`FAIL ${name}${extra !== undefined ? "  " + (typeof extra === "string" ? extra : JSON.stringify(extra)).slice(0, 300) : ""}`); return false; }
let mark = 0; const group = (name) => { console.log(`${name}: ${pass + fail - mark} checks`); mark = pass + fail; };
const wrap = (x) => { const y = (((x + 180) % 360) + 360) % 360; return y - 180; }, n360 = (x) => ((x % 360) + 360) % 360, iso = (t) => new Date(t).toISOString().slice(0, 19);

/* ---------------- 1. against Swiss Ephemeris ---------------- */
const ARC = { Sun: 2, Moon: 7, Mercury: 9, Venus: 5, Mars: 5, Jupiter: 5, Saturn: 12 };
const CAP = { Moon: 60, Sun: 300, Mercury: 600, Venus: 300, Mars: 480, Jupiter: 420, Saturn: 3600 }, SLOW_CAP = 180;
const sky = E.skyOf(A), worst = {};
const seen = (kind, body, sec) => { const k = `${kind}|${body}`, w = worst[k] || (worst[k] = { n: 0, list: [] }); w.n++; w.list.push(Math.abs(sec)); };
{
  const from = Z, to = Date.UTC(2028, 0, 1), rules = { beams: "shade", mDetr: "shade", mVia: "strike", mSlow: "shade", encl: "strike", bounds: "shade", sup: "mark" };
  const res = E.build({ sky, from, to, rules }), res8 = E.build({ sky, from, to, rules: { orbIn: 8, orbOut: 8, wide: false } }), ev = res.events;
  /* events: each reference row takes the nearest computed one of the same description; none may be left over */
  const match = (kind, mine, rows, same, arc) => {
    const left = new Set(mine);
    for (const r of rows) { const t = Z + r[0] * 1000, c = [...left].filter((m) => same(m, r)).sort((a, b) => Math.abs(a.t - t) - Math.abs(b.t - t))[0];
      if (!ok(`swiss ${kind}: found`, c && Math.abs(c.t - t) < DAY, [iso(t), ...r])) continue;
      left.delete(c); const sec = (c.t - t) / 1000; seen(kind, r[1], sec);
      const body = r[1], lim = body === "Moon" || kind === "Moon aspects" ? CAP.Moon : CAP[kind === "eclipses" ? "Moon" : body];
      ok(`swiss ${kind}: within ${lim} s`, Math.abs(sec) <= lim, [iso(t), ...r, sec]);
      if (arc) { const [off, most] = arc(r, t); ok(`swiss ${kind}: within ${most}″ at the reference instant`, Math.abs(off) * 3600 <= most, [iso(t), ...r, off * 3600]); } }
    ok(`swiss ${kind}: nothing extra`, left.size === 0, [...left].slice(0, 3));
  };
  const L = (b, t) => sky.lon(b, t), pairOff = (p, q, a, t) => Math.abs(wrap(L(p, t) - L(q, t))) - a;
  match("sign changes", ev.signs, F.signs, (m, r) => m.body === r[1] && m.sign === r[2], (r, t) => { const d = n360(L(r[1], t)) % 30; return [Math.min(d, 30 - d), ARC[r[1]]]; });
  match("stations", ev.stations, F.stations, (m, r) => m.body === r[1] && m.turns === r[2]);
  match("exact malefic aspects", ev.malefic, F.malefic, (m, r) => m.body === r[1] && m.with === r[2] && m.angle === r[3], (r, t) => [pairOff(r[1], r[2], r[3], t), ARC[r[1]] + ARC[r[2]]]);
  match("Sun conjunctions", ev.sun, F.sun, (m, r) => m.body === r[1], (r, t) => [pairOff(r[1], "Sun", 0, t), ARC[r[1]] + ARC.Sun]);
  match("Moon aspects", ev.moon, F.moon, (m, r) => m.body === r[1] && m.angle === r[2], (r, t) => [pairOff("Moon", r[1], r[2], t), ARC.Moon + ARC[r[1]]]);
  match("eclipses", ev.eclipses, F.eclipses, (m, r) => m.body === r[1] && m.type === r[2]);
  group("1a events of 2027 against Swiss Ephemeris");

  /* rule edges: the fixture's short words for what holds */
  const S3 = ["Ari", "Tau", "Gem", "Can", "Leo", "Vir", "Lib", "Sco", "Sag", "Cap", "Aqu", "Pis"], ANG = { conjunction: 0, sextile: 60, square: 90, trine: 120, opposition: 180 };
  const WORD = { retrograde: "rx", "void of course": "void", "under the Sun's beams": "beams", "in Scorpio (fall)": "Sco", "in Capricorn (detriment)": "Cap", "in the via combusta": "via", "under the beams": "beams", "slower than 12.5° a day": "slow", "enclosed by Mars and Saturn": "besieged", "supported: enclosed by Venus and Jupiter": "embraced" };
  const word = (w) => { let m;
    if (w in WORD) return WORD[w];
    if ((m = /(applying to|separating from|moving away from) (\w+) with (\w+)/.exec(w))) return `${m[1].startsWith("app") ? "app" : "sep"} ${ANG[m[2]]} ${m[3]}`;      /* the fixture calls every growing orb "sep" */
    if ((m = /^next aspect is the (\w+) with (\w+)$/.exec(w))) return `${ANG[m[1]]} ${m[2]}`;
    if ((m = /^in (detriment|fall) \((\w+)\)(?:, received by (\w+))?$/.exec(w))) return `${m[1]} ${S3[CW.SIGNS.indexOf(m[2])]}${m[3] ? " rec " + m[3] : ""}`;
    if ((m = /^in the bounds of (\w+)$/.exec(w))) return m[1];
    return w; };
  const LIGHT = { cazimi: "light", combust: "light", beams: "light" };
  for (const s of E.STRIPS) {
    const mine = res.strips[s].map((x) => ({ ...x, r: LIGHT[x.rule] || x.rule })).concat(res8.strips[s].filter((x) => x.rule === "mal").map((x) => ({ ...x, r: "mal88" }))), left = new Set(mine);
    for (const [rule, kind, what, a, b] of F["strip " + s]) {
      const gapTo = (x) => Math.max(a === null ? 0 : Math.abs((x.start - Z) / 1000 - a), b === null ? 0 : Math.abs((x.end - Z) / 1000 - b));
      const c = [...left].filter((x) => x.r === rule && x.kind === kind && word(x.what) === what && x.open[0] === (a === null) && x.open[1] === (b === null)).sort((x, y) => gapTo(x) - gapTo(y))[0];
      if (!ok(`swiss ${s} ${rule}: the stretch exists`, c && gapTo(c) < DAY / 1000, [rule, kind, what, a, b])) continue;
      left.delete(c); const lim = rule === "mSlow" ? SLOW_CAP : CAP[s], name = rule === "light" ? "combust, cazimi, beams" : rule === "mal88" ? "mal" : rule;
      if (a !== null) { const d = (c.start - Z) / 1000 - a; seen(`${name} edges`, s, d); ok(`swiss ${s} ${rule}: start within ${lim} s`, Math.abs(d) <= lim, [what, iso(c.start), d]); }
      if (b !== null) { const d = (c.end - Z) / 1000 - b; seen(`${name} edges`, s, d); ok(`swiss ${s} ${rule}: end within ${lim} s`, Math.abs(d) <= lim, [what, iso(c.end), d]); }
    }
    ok(`swiss ${s}: no stretch the reference does not have`, left.size === 0, [...left].slice(0, 2));
  }
  /* the words for a growing orb: "separating" when Swiss Ephemeris has the aspect exact where the shrinking one ends, "moving away ... without reaching it" when it has not */
  let sep = 0, short = 0;
  for (const s of E.PLANETS) { const rows = F["strip " + s].filter((r) => r[0] === "mal88"), exact = F.malefic.flatMap(([t, a, b, angle]) => [[t, a, b, angle], [t, b, a, angle]]);
    for (const x of res8.strips[s].filter((y) => y.rule === "mal" && !y.what.startsWith("applying") && !y.open[0])) { const [, , angle, m] = /(\w+ \w+) (\w+) with (\w+)/.exec(x.what), t = (x.start - Z) / 1000;
      const came = exact.some((e) => e[1] === s && e[2] === m && e[3] === ANG[angle] && Math.abs(e[0] - t) < 900), turned = rows.some((r) => r[2] === `app ${ANG[angle]} ${m}` && Math.abs(r[4] - t) < 900); if (came) sep++; else short++;
      ok(`words, ${s}: ${x.what}`, turned && x.what === (came ? `separating from ${angle} with ${m}` : `moving away from ${angle} with ${m} without reaching it`), iso(x.start)); } }
  ok("words: 2027 has both kinds", sep > 20 && short === 2, [sep, short]);
  group("1b every rule edge of 2027 against Swiss Ephemeris");

  const place = { lat: 40.74, lon: -73.95 }; let w = 0;
  for (const q of [0, 3, 6, 9]) { const a = Date.UTC(2027, q, 1), segs = E.risingSigns(sky, a, a + 2 * DAY, place), rows = F.ascendant.filter(([t]) => Z + t * 1000 >= a && Z + t * 1000 < a + 2 * DAY);
    ok("swiss rising signs: as many changes", segs.length - 1 === rows.length || segs.length === rows.length, [segs.length, rows.length]);
    for (const [t, s] of rows) { const d = Math.min(...segs.filter((g) => g.sign === s).map((g) => Math.abs((g.start - Z) / 1000 - t))); w = Math.max(w, d); seen("rising sign changes", "Ascendant", d); ok("swiss rising signs: within 1 s", d <= 1, [t, s, d]); } }
  const e = E.build({ sky, from: Date.UTC(2024, 2, 1), to: Date.UTC(2026, 8, 1), rules: { encl: "strike", sup: "mark" } });
  const boxed = E.PLANETS.flatMap((p) => e.strips[p].filter((x) => /enclosed by/.test(x.what)).map((x) => [p, x.kind === "strike" ? "besieged" : "embraced", x.start, x.end]));
  ok("swiss enclosure 2024-2026: same number", boxed.length === F.enclosure.length, [boxed.length, F.enclosure.length]);
  for (const [p, n, a, b] of F.enclosure) { const d = Math.min(...boxed.filter((x) => x[0] === p && x[1] === n).map((x) => Math.max(a === null ? 0 : Math.abs((x[2] - Z) / 1000 - a), b === null ? 0 : Math.abs((x[3] - Z) / 1000 - b)))); seen("encl edges", p, d); ok("swiss enclosure: within 5 minutes", d <= 300, [p, n, a, b, d]); }
  for (const [n, d, L0] of F.stars) { const off = wrap(sky.star(n, Date.parse(d)) - L0) * 3600; ok(`star ${n} ${d}: within 0.2″ of the hand-made place`, Math.abs(off) <= 0.2, off); }
  group("1c rising signs, enclosure, stars");
}

/* ---------------- 2. a plain second reading of the rules, one moment at a time ---------------- */
const RULER = ["Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Saturn", "Jupiter"], HIGH = { Sun: 0, Moon: 1, Mercury: 5, Venus: 11, Mars: 9, Jupiter: 3, Saturn: 6 };
const EGYPT = "J6V12Y20M25S30 V8Y14J22S27M30 Y6J12V17M24S30 M7V13Y19J26S30 J6V11S18Y24M30 Y7V17J21M28S30 S6Y14J21V28M30 M7V11Y19J24S30 J12V17Y21S26M30 Y7J14V22S26M30 Y7V13J20M25S30 V12J16Y19M28S30".split(" ").map((r) => [...r.matchAll(/([A-Z])(\d+)/g)].map((m) => [{ J: "Jupiter", V: "Venus", Y: "Mercury", M: "Mars", S: "Saturn" }[m[1]], +m[2]]));
const NAME = { 0: "conjunction", 60: "sextile", 90: "square", 120: "trine", 180: "opposition" }, ORBS = { Sun: 15, Moon: 12, Mercury: 7, Venus: 7, Mars: 8, Jupiter: 9, Saturn: 9 };
function reading(sk, R, t, natal, ecl) {                       /* -> { strip: sorted ["kind: what", ...] } */
  const out = {}, say = (s, mode, what) => { if (mode !== "off") out[s].push(`${mode}: ${what}`); }, TEN = 6e5;
  for (const s of E.STRIPS) out[s] = []; if (natal) out.Natal = [];
  const L = {}, V = {}; for (const b of E.STRIPS) { L[b] = n360(sk.lon(b, t)); V[b] = wrap(sk.lon(b, t + TEN) - sk.lon(b, t - TEN)) * DAY / (2 * TEN); }
  const far = (a, b) => Math.abs(wrap(L[a] - L[b])), sg = (b) => Math.floor(L[b] / 30);
  const low = (b) => RULER[(sg(b) + 6) % 12] === b ? "detriment" : HIGH[b] === (sg(b) + 6) % 12 ? "fall" : "";
  const fit = (b) => b === "Sun" || b === "Moon" || (V[b] >= 0 && far(b, "Sun") >= R.combDeg);
  /* nearest of the angles; is the orb growing? moved a little by both speeds */
  const asp = (l1, v1, l2, v2, angles) => { const d = Math.abs(wrap(l1 - l2)), a = angles.reduce((x, y) => Math.abs(d - y) < Math.abs(d - x) ? y : x), later = Math.abs(wrap(l1 + v1 * 1e-5 - l2 - v2 * 1e-5)); return { a, orb: Math.abs(d - a), app: Math.abs(later - a) < Math.abs(d - a) }; };
  /* in words. A growing orb: go back half a day at a time (in the library, a table has too little past) until the aspect was exact, or the orb was wider than at the step before: then they had turned short of it */
  const words = (x, p, other, name) => { const goal = `${NAME[x.a]} with ${name}`; if (x.app) return `applying to ${goal}`;
    const from = (u) => { const d = wrap(sky.lon(p, u) - (typeof other === "number" ? other : sky.lon(other, u))); return (d < 0 ? -1 : 1) * (Math.abs(d) - x.a); }, H = DAY / 2; let was = from(t);
    for (let u = Math.ceil(t / H - 1) * H; ; u -= H) { const now = from(u); if (now * was <= 0) return `separating from ${goal}`; if (Math.abs(now) > Math.abs(was)) return `moving away from ${goal} without reaching it`; was = now; } };
  const round = (p) => { const others = E.STRIPS.filter((q) => q !== p), up = others.map((q) => [n360(L[q] - L[p]), q]).sort((x, y) => x[0] - y[0]); return [up[0], [360 - up[up.length - 1][0], up[up.length - 1][1]]]; };
  const boxed = (p, two) => { const [a, b] = round(p); return a[1] !== b[1] && two.includes(a[1]) && two.includes(b[1]) && a[0] <= R.enclDeg && b[0] <= R.enclDeg; };
  for (const p of E.PLANETS) {
    if (p !== "Sun") {
      if (V[p] < 0) say(p, R.retro, "retrograde");
      const e = far(p, "Sun"), any = R.combust !== "off" || R.beams !== "off";
      if (R.cazimi && any && e < R.cazMin / 60) say(p, "good", "cazimi"); else if (R.combust !== "off" && e < R.combDeg) say(p, R.combust, "combust"); else if (e < R.beamsDeg) say(p, R.beams, "under the beams");
    }
    if (R.mal !== "off") for (const m of ["Mars", "Saturn"]) if (m !== p) { const x = asp(L[p], V[p], L[m], V[m], [0, 90, 180]);
      if (x.orb < (x.app ? R.orbIn : R.orbOut)) say(p, R.mal, words(x, p, m, m)); else if (R.wide && x.orb < R.wideDeg) say(p, "shade", words(x, p, m, m) + ", wider zone"); }
    if (low(p) && R.debil !== "off") { const r = RULER[sg(p)], text = `in ${low(p)} (${CW.SIGNS[sg(p)]})`;
      const freed = R.recep && (R.recepMal || !["Mars", "Saturn"].includes(r)) && fit(r) && !low(r) && ![1, 5, 7, 11].includes((sg(r) - sg(p) + 12) % 12); if (freed) say(p, "note", `${text}, received by ${r}`); else say(p, R.debil, text); }
    if (!["Mars", "Saturn"].includes(p) && boxed(p, ["Mars", "Saturn"])) say(p, R.encl, "enclosed by Mars and Saturn");
    if (R.encl !== "off" && R.enclBen && !["Venus", "Jupiter"].includes(p) && boxed(p, ["Venus", "Jupiter"])) say(p, "note", "enclosed by Venus and Jupiter");
    const bound = EGYPT[sg(p)].find((x) => L[p] % 30 < x[1])[0]; if (bound !== p && (R.boundsMode === "own" ? p !== "Sun" : ["Mars", "Saturn"].includes(bound))) say(p, R.bounds, `in the bounds of ${bound}`);
    if (R.star !== "off") for (const n of E.STARS) if (R["star" + n] && Math.abs(wrap(L[p] - sk.star(n, t))) <= R.starOrb) say(p, R.star, `conjunct ${n}`);
    if (R.sup !== "off") { for (const b of ["Venus", "Jupiter"]) if (b !== p && (!R.supStrong || fit(b))) { const x = asp(L[p], V[p], L[b], V[b], R.supConj ? [0, 60, 120] : [60, 120]); if (x.orb < (x.app ? R.supIn : R.supOut)) say(p, "good", `supported: ${words(x, p, b, b)}`); }
      if (R.supEncl && !["Venus", "Jupiter"].includes(p) && boxed(p, ["Venus", "Jupiter"])) say(p, "good", "supported: enclosed by Venus and Jupiter"); }
  }
  /* the Moon: which exact aspects lie between now and a later moment? */
  const until = (deg) => { let a = t, b = t + 4 * DAY; const goal = L.Moon + deg; while (b - a > 1) { const c = (a + b) / 2; if (wrap(sk.lon("Moon", c) - goal) < 0) a = c; else b = c; } return b; };
  const ahead = (end) => { const hits = []; for (const q of E.PLANETS) for (const a of [0, 60, 90, 120, 180, 240, 270, 300]) { const go = n360(a - (L.Moon - L[q])), rel = (u) => wrap(sk.lon("Moon", u) - sk.lon(q, u) - (L.Moon - L[q])); if (go > rel(end)) continue;
    let x = t, y = end; while (y - x > 1) { const c = (x + y) / 2; if (rel(c) < go) x = c; else y = c; } hits.push({ t: y, q, a: a > 180 ? 360 - a : a }); } return hits.sort((x, y) => x.t - y.t); };
  const door = until(30 - L.Moon % 30), road = ahead(door);
  const empty = R.voidBy === "orb" ? !E.PLANETS.some((q) => [0, 60, 90, 120, 180, 240, 270, 300].some((a) => n360(a - (L.Moon - L[q])) <= (ORBS.Moon + ORBS[q]) / 2)) : R.voidBy === "30" ? !ahead(until(30)).length : !road.length;
  if (empty) say("Moon", R.mVoid, "void of course");
  if (road.length && ["Mars", "Saturn"].includes(road[0].q) && [0, 90, 180].includes(road[0].a)) say("Moon", R.mHard, `next aspect is the ${NAME[road[0].a]} with ${road[0].q}`);
  if (far("Moon", "Sun") < R.mBeamsDeg) say("Moon", R.mBeams, "under the Sun's beams"); if (sg("Moon") === 7) say("Moon", R.mFall, "in Scorpio (fall)"); if (sg("Moon") === 9) say("Moon", R.mDetr, "in Capricorn (detriment)");
  if (L.Moon >= 180 + R.viaFrom && L.Moon < 210 + R.viaTo) say("Moon", R.mVia, "in the via combusta"); if (V.Moon < R.mSlowSpeed) say("Moon", R.mSlow, `slower than ${R.mSlowSpeed}° a day`);
  for (const e of ecl) if (Math.abs(e.t - t) < R.eclDays * DAY && (R.eclPen || e.type !== "penumbral")) for (const s of ["Moon", "Sun"]) say(s, R.mEcl, `near ${e.type === "annular" ? "an" : "a"} ${e.type} ${e.body === "Sun" ? "solar" : "lunar"} eclipse`);
  if (natal && R.nat !== "off") for (const m of ["Mars", "Saturn"]) for (const p of natal) { const x = asp(L[m], V[m], p.lon, 0, [0, 90, 180]); if (x.orb < (x.app ? R.natIn : R.natOut)) say("Natal", R.nat, `${m} ${words(x, m, p.lon, `natal ${p.name}`)}`); }
  for (const s in out) out[s].sort(); return out;
}
{
  let a = 20270101; const rnd = () => { a = (a * 48271) % 2147483647; return a / 2147483647; };       /* the same moments every run */
  const every = Object.fromEntries(E.RULES.filter((r) => r.on).map((r) => [r.k, r.on])), spans = [[2027, 0, 2028, 0], [2024, 2, 2024, 8], [2026, 2, 2026, 8], [2029, 5, 2030, 1]];
  const natal = E.natalPoints(A, { date: "1999-09-09", time: "09:09", clockoff: 0, stdoff: 0, lat: 20, lon: 30, gender: "female" });
  const settings = [["common", {}], ["strict", E.SETS.strict.set], ["lenient", E.SETS.lenient.set], ["wide", E.SETS.wide.set], ["everything on", every],
    ["everything, turned round", { ...every, retro: "shade", combust: "shade", cazimi: false, beams: "strike", beamsDeg: 17, combDeg: 6, orbIn: 0, orbOut: 6, wideDeg: 3, debil: "strike", recepMal: false, boundsMode: "own", enclDeg: 55, enclBen: true, starOrb: 3, starAlgol: false, supConj: false, supStrong: false, supIn: 2, supOut: 7, voidBy: "orb", mBeamsDeg: 18, viaFrom: 4, viaTo: 27, mSlowSpeed: 13.2, eclDays: 9, eclPen: false, natIn: 4, natOut: 0 }],
    ["beams without combustion", { combust: "off", beams: "shade", cazMin: 45, recep: false, orbIn: 15, orbOut: 15, wideDeg: 15, voidBy: "30", mSlow: "strike", mSlowSpeed: 11.9, supEncl: false, sup: "mark", stationDays: 14 }], ["nothing on", Object.fromEntries(E.RULES.filter((r) => r.on).map((r) => [r.k, "off"]))]];
  for (const [y0, m0, y1, m1] of spans) {
    const from = Date.UTC(y0, m0, 1), to = Date.UTC(y1, m1, 1), table = E.skyOfTable(E.tableOf(sky, from, to)), ecl = table.eclipses(from - 20 * DAY, to + 20 * DAY);   /* the table is quick, and both readings use it */
    for (const [name, set] of settings) {
      const R = { ...E.DEFAULTS, ...set }, res = E.build({ sky: table, from, to, rules: R, natal }); let bad = 0, n = 0;
      const edges = {}; for (const s in res.strips) edges[s] = res.strips[s].flatMap((x) => [x.start, x.end]).sort((x, y) => x - y);
      for (let k = 0; k < 250; k++) {
        const t = Math.round(from + rnd() * (to - from)), want = reading(table, R, t, natal, ecl);
        for (const s in want) { if (edges[s].some((x) => Math.abs(x - t) < 5000)) continue;                     /* five seconds from an edge the two may round apart */
          const got = res.strips[s].filter((x) => x.start <= t && x.end > t && x.rule !== "station").map((x) => `${x.kind}: ${x.what}`).sort(); n++;
          if (got.join("|") !== want[s].join("|")) { bad++; if (bad < 4) console.log(`  ${name} ${iso(t)} ${s}\n    engine  ${got.join(" | ")}\n    reading ${want[s].join(" | ")}`); } }
      }
      ok(`logic ${y0}, ${name}: ${n} strip moments agree`, !bad && n > 1500, `${bad} differ`);
    }
  }
  group("2 a second reading of the rules at 8000 random moments");
}

/* ---------------- 3. options, sets, table, time, finder, natal ---------------- */
const from = Date.UTC(2027, 0, 1, 5), to = Date.UTC(2028, 0, 1, 5), base = E.build({ sky, from, to }), S = base.strips;
const total = (list, tier) => E.tiers(list, from, to).filter((x) => x.tier === tier).reduce((s, x) => s + x.end - x.start, 0) / HOUR;
const n0 = E.build({ sky, from, to, rules: { sup: "mark" }, natal: E.natalPoints(A, { date: "2001-02-03", time: "04:05", clockoff: 0, stdoff: 0, lat: 10, lon: 20, gender: "female" }) });
{
  const D = E.DEFAULTS, P = { retro: "strike", station: "off", stationDays: 3, combust: "strike", combDeg: 8.5, cazimi: true, cazMin: 17, beams: "off", beamsDeg: 15, mal: "strike", orbIn: 5, orbOut: 1, wide: true, wideDeg: 8, debil: "shade", recep: true, recepMal: true, mVoid: "strike", mBeams: "strike", mBeamsDeg: 12, mHard: "strike", mFall: "shade", mDetr: "off", mVia: "off", mSlow: "off", mSlowSpeed: 12.5, mEcl: "off", eclDays: 3, encl: "off", enclDeg: 30, enclBen: false, bounds: "off", boundsMode: "mal", star: "off", starOrb: 1, wakeFrom: 8, wakeTo: 24, clearH: 8, partH: 2, shadeInPool: true, sup: "off", supIn: 5, supOut: 1, supConj: true, supEncl: true, supStrong: true };
  ok("defaults are the strike calendar page's", Object.entries(P).every(([k, v]) => D[k] === v), Object.entries(P).filter(([k, v]) => D[k] !== v));
  const keys = E.RULES.flatMap((r) => [...(r.plain ? [] : [r.k]), ...r.dials.map((d) => d.k)]); ok("every default has a rule or a dial, and the other way round", keys.slice().sort().join() === Object.keys(D).sort().join());
  ok("the four sets only touch keys that exist", Object.values(E.SETS).every((s) => Object.keys(s.set).every((k) => k in D)) && Object.keys(E.SETS).join() === "common,strict,lenient,wide");
  for (const r of E.RULES) if (r.on && r.k !== "nat") {
    const off = E.build({ sky, from, to: from + 60 * DAY, rules: { [r.k]: "off" } }), all = (res) => Object.values(res.strips).flat().filter((x) => x.rule === r.k || (r.k === "combust" && x.rule === "cazimi"));
    ok(`${r.k}=off leaves nothing of it`, all(off).length === 0);
  }
  for (const k of ["retro", "mal", "mVoid", "mHard", "debil"]) { const sh = E.build({ sky, from, to, rules: { [k]: "shade" } }); ok(`${k}=shade never strikes`, !Object.values(sh.strips).flat().some((x) => x.rule === k && x.kind === "strike") && Object.values(sh.strips).flat().some((x) => x.rule === k && x.kind === "shade")); }
  const st = E.build({ sky, from, to, rules: { station: "shade", stationDays: 5 } }); ok("station windows are 5 days each side of the instant", st.events.stations.every((e) => st.strips[e.body].some((x) => x.rule === "station" && (x.open[0] || Math.abs(e.t - x.start - 5 * DAY) < 5) && (x.open[1] || Math.abs(x.end - e.t - 5 * DAY) < 5) && x.what.endsWith(e.turns))));
  const ec = E.build({ sky, from, to, rules: { mEcl: "strike", eclDays: 2, eclPen: false } }).strips; ok("eclipse windows: two solar ones without the penumbral three, on the Sun and the Moon alike", ["Sun", "Moon"].every((s) => { const x = ec[s].filter((y) => y.rule === "mEcl"); return x.length === 2 && x.every((y) => Math.abs(y.end - y.start - 4 * DAY) < 5); }));
  ok("a retrograde planet at cazimi is good and struck at once", S.Mercury.some((x) => x.rule === "cazimi" && S.Mercury.some((y) => y.rule === "retro" && y.start < x.start && y.end > x.end)));
  ok("stretches are clipped to the range and say so", Object.values(S).flat().every((x) => x.start >= from && x.end <= to && x.end > x.start && (!x.open[0] || x.start === from) && (!x.open[1] || x.end === to)) && S.Jupiter.some((x) => x.rule === "retro" && x.open[0]));
  const half = E.build({ sky, from: Date.UTC(2027, 5, 10, 3), to: Date.UTC(2027, 6, 20, 7) }); let same = true;
  for (const s of E.STRIPS) { const A1 = half.strips[s], B1 = S[s].filter((x) => x.end > half.from && x.start < half.to); if (A1.length !== B1.length || A1.some((x, i) => x.what !== B1[i].what || Math.abs(x.start - Math.max(B1[i].start, half.from)) > 20 || Math.abs(x.end - Math.min(B1[i].end, half.to)) > 20)) same = false; }
  ok("a short range gives the same edges as the whole year", same);
  /* a made-up sky: every body at an even pace, but Mercury steps 0.0005° over the edge of Sagittarius and turns back, all between two of the engine's 12-hour looks */
  const top = from + 10.25 * DAY, pace = { Sun: [100, 0.98], Moon: [10, 13.2], Venus: [60, 1.2], Mars: [150, 0.5], Jupiter: [130, 0.08], Saturn: [20, 0.03] };
  const made = { lon: (b, t) => b === "Mercury" ? 240.0005 - 0.1 * ((t - top) / DAY) ** 2 : n360(pace[b][0] + pace[b][1] * (t - from) / DAY), star: () => 0, eclipses: () => [], sidereal: () => ({ ramc: 0, eps: 0.409 }) };
  const step = E.build({ sky: made, from, to: from + 20 * DAY, rules: { recep: false } }), brief = step.strips.Mercury.filter((x) => x.rule === "debil"), half3 = Math.sqrt(0.0005 / 0.1) * DAY;
  ok("a planet that steps over a line for three hours and turns back is seen, to the second", brief.length === 1 && Math.abs(brief[0].start - (top - half3)) < 1000 && Math.abs(brief[0].end - (top + half3)) < 1000 && step.events.signs.filter((e) => e.body === "Mercury").map((e) => e.sign).join() === "8,7" && step.events.stations.length === 1, brief);
  const strike = (r) => ({ ...E.DEFAULTS, ...E.SETS[r].set }), T = (r, s) => total(E.build({ sky, from, to, rules: strike(r) }).strips[s], 2);
  ok("lenient strikes no more than common, and strict no less, on any strip", E.STRIPS.every((s) => T("lenient", s) <= total(S[s], 2) + 1e-6 && T("strict", s) >= total(S[s], 2) - 1e-6));
  const json = JSON.parse(JSON.stringify(E.tableOf(sky, from, to))), back = E.build({ sky: E.skyOfTable(json), from, to, rules: E.SETS.strict.set }), direct = E.build({ sky, from, to, rules: E.SETS.strict.set }); let far = 0, count = true;
  for (const s of E.STRIPS) { if (back.strips[s].length !== direct.strips[s].length) { count = false; continue; } direct.strips[s].forEach((x, i) => { far = Math.max(far, Math.abs(x.start - back.strips[s][i].start), Math.abs(x.end - back.strips[s][i].end)); }); }
  ok("the measurements table gives back every edge of another rule set within a minute", count && far < 6e4, far);
  let arc = 0; const tb = E.skyOfTable(json); for (let k = 0; k < 3000; k++) { const t = from + (k + 0.37) * (to - from) / 3000, b = E.STRIPS[k % 7]; arc = Math.max(arc, Math.abs(wrap(tb.lon(b, t) - sky.lon(b, t))) * 3600); } ok("the table stays within 0.02″ of the library between its rows", arc < 0.02, arc);
  const place = { lat: -33.4, lon: -70.6 }; let r = 0; for (let k = 0; k < 300; k++) { const t = from + k * 1.2 * DAY; r = Math.max(r, Math.abs(wrap(E.risingLon(tb, t, place) - E.risingLon(sky, t, place))) * 3600, Math.abs(wrap(E.risingLon(sky, t, place) - CW.angles(A, new Date(Math.round(t)), place.lat, place.lon).asc)) * 3600); } ok("the Ascendant from the table is within 30″, and from the library equals core-west.js", r < 30, r);
  /* F6: Jupiter and Mars turn from each other on 2027-03-28, 3.7° short of the conjunction, and stay within 8° for a month. A range that starts long after the turn, or a table that does, still knows */
  const late = [Date.UTC(2027, 3, 29), Date.UTC(2027, 3, 30)], tail = (sk) => E.build({ sky: sk, from: late[0], to: late[1] }).strips.Jupiter.find((x) => x.rule === "mal"), old = E.tableOf(sky, ...late); delete old.before;
  ok("F6: the words are the same however late the range starts, and from a table too", [sky, E.skyOfTable(JSON.parse(JSON.stringify(E.tableOf(sky, ...late))))].every((k) => tail(k).what === "moving away from conjunction with Mars without reaching it, wider zone"), tail(sky));
  ok("a table written before `before` was added still reads", tail(E.skyOfTable(old)).what === "separating from conjunction with Mars, wider zone");
  ok("every aspect carries its numbers: body, other body, angle", Object.entries(n0.strips).every(([k, list]) => list.every((x) => / with /.test(x.what) && x.rule !== "mHard" ? x.asp.body === (k === "Natal" ? x.what.split(" ")[0] : k) && x.what.includes(`${NAME[x.asp.angle]} with ${k === "Natal" ? "natal " : ""}${x.asp.to}`) && (k === "Natal") === (typeof x.asp.lon === "number") : !x.asp)));
  group("3a rules, sets, measurements table");

  /* time zones */
  const z = E.zone("America/New_York"), wallIs = (zz, t, text) => zz.wall(t).toISOString().slice(0, 16) === text;
  ok("New York, summer and winter", wallIs(z, Date.UTC(2027, 6, 1, 12), "2027-07-01T08:00") && wallIs(z, Date.UTC(2027, 0, 1, 12), "2027-01-01T07:00"));
  ok("02:30 on the morning the clocks go forward is the instant they jump", z.at(2027, 3, 14, 2.5) === Date.UTC(2027, 2, 14, 7)); ok("01:30 on the morning they go back is the first of the two", z.at(2027, 11, 7, 1.5) === Date.UTC(2027, 10, 7, 5, 30));
  ok("fixed offsets", E.zone(5.5).name === "UTC+5:30" && E.zone(5.5).at(2027, 1, 1) === Date.UTC(2026, 11, 31, 18, 30) && E.zone(-5).name === "UTC-5" && E.zone(0).name === "UTC+0");
  for (const [n, y] of [["Europe/London", 2027], ["Asia/Kathmandu", 2027], ["Australia/Lord_Howe", 2027], ["Pacific/Apia", 2011], ["America/Sao_Paulo", 2017]]) { const zz = E.zone(n); let good = true, prev = null;
    for (let d = 0; d < 365; d++) { const t = zz.at(y, 1, 1 + d), key = zz.wall(t).toISOString().slice(0, 10), was = zz.wall(t - 1000).toISOString().slice(0, 10); if (prev !== null && t < prev) good = false; if (!(key > was)) good = false; prev = t; } ok(`${n} ${y}: every day starts on a new date`, good); }
  const D1 = E.days(base, z, E.PURPOSES.money); ok("a year of New York days", D1.length === 365 && D1[0].start === from && D1[364].end === to && D1.every((d, i) => !i || d.start === D1[i - 1].end));
  ok("waking hours follow the clock through the change", D1.every((d) => wallIs(z, d.wake[0], d.date + "T08:00") && d.wake[1] === d.end));
  ok("the hours of each day and strip fit inside it", D1.every((d) => Object.values(d.strips).every((x) => x.clear + x.shaded <= d.wake[1] - d.wake[0] + 1 && x.clear + x.shaded + x.clearNight + x.shadedNight <= d.end - d.start + 1)));
  ok("day hours add up to the strip", ["Moon", "Venus", "Saturn"].every((s) => Math.abs(D1.reduce((t, d) => t + d.strips[s].clear + d.strips[s].clearNight, 0) / HOUR - total(S[s], 0)) < 0.01));
  ok("letters: V for a void day, R for a retrograde month, Z for cazimi", D1.find((d) => d.date === "2027-02-15").strips.Mercury.code === "R" && D1.find((d) => d.date === "2027-08-11").strips.Venus.code === "Z" && D1.some((d) => d.strips.Moon.code === "V"));
  ok("2027-01-10: Mars is only clear until he turns at 08:01", D1.find((d) => d.date === "2027-01-10").strips.Mars.code === "N");
  /* F4, F5: what a letter promises, counted again from the tiers */
  const TT = { ...S, Pool: E.PURPOSES.money.flatMap((s) => S[s]) }; for (const s in TT) TT[s] = E.tiers(TT[s], from, to);
  const waking = (s, d, tier) => TT[s].reduce((t, x) => t + (x.tier === tier ? E.overlap(x.start, x.end, ...d.wake) : 0), 0) / HOUR, cells = (list, f) => list.flatMap((d) => Object.keys(TT).filter((s) => f(d.strips[s].code)).map((s) => [d, s]));
  ok("F4: a dot has 8 waking hours or more left and under 4 struck", cells(D1, (c) => c === ".").every(([d, s]) => waking(s, d, 0) + waking(s, d, 1) >= 8 - 1e-9 && waking(s, d, 2) < 4) && cells(D1, (c) => c === ".").length > 1000);
  ok("F4: a slash has 8 or more left and 4 or more struck; the Moon has 54 of them in 2027, the pool 5", cells(D1, (c) => c === "/").every(([d, s]) => waking(s, d, 0) + waking(s, d, 1) >= 8 - 1e-9 && waking(s, d, 2) >= 4) && ["Moon", "Pool"].map((s) => cells(D1, (c) => c === "/").filter((x) => x[1] === s).length).join() === "54,5");
  ok("F4: struck, clear and shaded waking hours fill the waking day", D1.every((d) => Object.values(d.strips).every((x) => Math.abs(x.clear + x.shaded + x.struck - (d.wake[1] - d.wake[0])) < 1)));
  const dial = (cutH) => E.days({ ...base, rules: { ...base.rules, cutH } }, z, E.PURPOSES.money); ok("F4: cutH moves the line, and 24 switches the mark off without touching another letter", cells(dial(2), (c) => c === "/").length > cells(D1, (c) => c === "/").length && dial(24).every((d, i) => Object.keys(d.strips).every((s) => d.strips[s].code === D1[i].strips[s].code.replace("/", ".").replace("%", "s"))));
  const lit = (d, s) => S[s].filter((x) => x.rule === "cazimi").reduce((t, x) => t + E.overlap(x.start, x.end, ...d.wake), 0), dec12 = D1.find((d) => d.date === "2027-12-12");
  ok("F5: every Z has some of the cazimi in waking hours", cells(D1, (c) => c === "Z").length > 5 && cells(D1, (c) => c === "Z").every(([d, s]) => lit(d, s) > 0));
  ok("F5: 2027-12-12, when Mercury's cazimi ends before eight, is not a Z, but the stretch is still there", dec12.strips.Mercury.code === "N" && !lit(dec12, "Mercury") && S.Mercury.some((x) => x.rule === "cazimi" && x.start < dec12.wake[0] && x.end > dec12.start));
  /* F7: Samoa went from the 29th to the 31st of December 2011 */
  const ap = E.zone("Pacific/Apia"), ar = E.build({ sky, from: ap.at(2011, 12, 1), to: ap.at(2012, 1, 1) }), AD = E.days(ar, ap, E.PURPOSES.money);
  ok("F7: a day the zone skipped is no day: 30 in that December, none empty, none missing", AD.length === 30 && !AD.some((d) => d.date === "2011-12-30") && AD.every((d, i) => d.end > d.start && (!i || d.start === AD[i - 1].end)) && AD[29].end === ar.to);
  ok("F7: the columns before a date leave it out too", E.daysBefore(ap, "2011-12-31").join() === Array.from({ length: 29 }, (_, i) => i + 1).join() && E.daysBefore(z, "2027-05-04").join() === "1,2,3");
  /* R1, and the leftovers (a) and (b) of the second review. A second reading of the pool's day: the hours of each day added up here from the strikes and shades of
     the strips themselves, once with shaded time as pool and once without; then every letter, cut mark and plus of whole years has to follow from them */
  const union = (list, a, b) => { let t = a, sum = 0; for (const [x, y] of list.slice().sort((p, q) => p[0] - q[0])) { const s = Math.max(x, t), e = Math.min(y, b); if (e > s) { sum += e - s; t = e; } } return sum; };      /* how much of [a, b] the stretches cover, overlaps once */
  const recount = (res, pool, days) => { const R = res.rules, of = (kinds) => pool.flatMap((s) => res.strips[s].filter((x) => kinds.includes(x.kind)).map((x) => [x.start, x.end])), hard = of(["strike"]), any = of(["strike", "shade"]), sup = pool.flatMap((s) => res.strips[s].filter((x) => x.rule === "sup")), wrong = []; let marks = 0;
    for (const d of days) { const near = (list) => list.filter(([a, b]) => b > d.start && a < d.end), H = near(hard), N = near(any), [u, v] = d.wake, W = v - u, struck = union(H, u, v), clear = W - union(N, u, v), shaded = W - struck - clear, nClear = (d.end - d.start - W) - union(N, d.start, u) - union(N, v, d.end), nFree = (d.end - d.start - W) - union(H, d.start, u) - union(H, v, d.end);
      const left = R.shadeInPool ? clear + shaded : clear, night = R.shadeInPool ? nFree : nClear, cut = R.cutH < 24 && W - left >= R.cutH * HOUR, dim = R.shadeInPool && shaded > left / 2, bar = R.shadeInPool ? H : N;
      const want = left >= Math.min(R.clearH, R.wakeTo - R.wakeFrom) * HOUR ? (dim ? (cut ? "%" : "s") : cut ? "/" : ".") : left >= R.partH * HOUR ? "P" : night >= R.partH * HOUR ? "N" : "-", x = d.strips.Pool, plus = sup.some((g) => { const a = Math.max(g.start, u), b = Math.min(g.end, v); return b > a && b - a - union(bar, a, b) > 0; }); if (/[/%]/.test(want)) marks++;
      if (x.code !== want || x.cut !== /[/%]/.test(want) || x.supported !== plus || Math.abs(x.clear - clear) > 1 || Math.abs(x.shaded - shaded) > 1 || Math.abs(x.struck - struck) > 1) wrong.push([d.date, x.code, want, x.cut, x.supported, plus]); }
    return { wrong, marks }; };
  { let days = 0, marks = 0; const wrong = [], count = {}, YEARS2 = [2026, 2027, 2028, 2031];
    for (const y of YEARS2) { const a = z.at(y, 1, 1), b = z.at(y + 1, 1, 1), built = E.build({ sky, from: a, to: b, rules: { sup: "mark" } });
      for (const [name, pool] of Object.entries(E.PURPOSES)) for (const shadeInPool of [true, false]) for (const day of [{}, { cutH: 2, clearH: 6, wakeFrom: 6, wakeTo: 22 }]) { const res = { ...built, rules: { ...built.rules, shadeInPool, ...day } }, D = E.days(res, z, pool), r = recount(res, pool, D); days += D.length; marks += r.marks; wrong.push(...r.wrong.map((w) => [name, shadeInPool, ...w]));
        if (y === 2027 && name === "money" && !day.cutH) count[shadeInPool] = [".", "/", "s", "%", "P", "N", "-"].map((c) => D.filter((d) => d.strips.Pool.code === c).length).join(); } }
    ok(`R1: ${days} pool days of four years, shaded time counted and not: every letter, cut mark, plus and hour as counted here from the strips`, days === 29220 && marks > 3000 && !wrong.length, wrong.slice(0, 4));
    ok("R1: 2027, money: 17 open, 5 cut, 69 shaded, 17 shaded and cut, 20 part; without shaded time 17, 5 and 7 part, none shaded", count.true === "17,5,69,17,20,16,221" && count.false === "17,5,0,0,7,8,328", count);
    const off = { ...base, rules: { ...base.rules, shadeInPool: false } }, DO = E.days(off, z, E.PURPOSES.money), clearH = (d) => d.strips.Pool.clear / HOUR, P0 = E.pieces(off, E.PURPOSES.money);
    ok("R1: without shaded time an open pool day has a clear window in it, a day that is none has less than two clear hours", DO.every((d) => /[./]/.test(d.strips.Pool.code) === clearH(d) >= 8 && (d.strips.Pool.code !== "-" || clearH(d) < 2) && (clearH(d) < 1 || P0.some((w) => !w.tier && w.end > d.wake[0] && w.start < d.wake[1]))));
    ok("R1: the other rows do not change with the switch", DO.every((d, i) => E.STRIPS.every((s) => JSON.stringify(d.strips[s]) === JSON.stringify(D1[i].strips[s]))));
    ok("leftover (a): a strip's small letter carries the cut mark too, for the page: on every such day with 4 h or more struck, and on no other", (() => { const L = D1.flatMap((d) => E.STRIPS.map((s) => d.strips[s])).filter((x) => /[a-z]/.test(x.code)); return L.length > 400 && L.some((x) => x.cut) && L.every((x) => x.cut === (x.struck >= 4 * HOUR)); })());
    const M = E.build({ sky, from, to, rules: { sup: "mark" } }), DM = E.days(M, z, []), lit = (d, s, a, b) => M.strips[s].some((x) => x.rule === "sup" && E.overlap(x.start, x.end, a, b) > 0), night = DM.flatMap((d) => E.PLANETS.filter((s) => lit(d, s, d.start, d.end) && !lit(d, s, ...d.wake)).map((s) => d.strips[s]));
    ok(`leftover (b): the plus needs its support in waking hours (${night.length} strip days of 2027 have it at night only, none is marked)`, night.length > 5 && night.every((x) => !x.supported) && DM.every((d) => E.PLANETS.every((s) => !d.strips[s].supported || lit(d, s, ...d.wake)))); }
  /* R10: the date Kwajalein had twice, 24 hours of it at +11 and then 23 more at -12 */
  { const kw = E.zone("Pacific/Kwajalein"), kr = E.build({ sky, from: kw.at(1969, 9, 1), to: kw.at(1969, 11, 1) }), KD = E.days(kr, kw, E.PURPOSES.moon), d = KD.find((x) => x.date === "1969-09-30"), hr = (t) => new Date(t).toISOString().slice(5, 13);
    ok("R10: 1969-09-30 in Kwajalein is one day of 47 hours with the waking hours of both rounds, and the night between them is night", KD.length === 61 && d.end - d.start === 47 * HOUR && d.wakes.length === 2 && d.wakes.map((w) => w.map(hr).join("-")).join() === "09-29T21-09-30T13,09-30T20-10-01T12" && d.wake === d.wakes[0] && KD.filter((x) => x !== d).every((x) => x.wakes.length === 1), d.wakes.map((w) => w.map(iso)));
    ok("R10: its hours add up: 32 awake, 15 at night, and no unbroken piece is longer than 16", Object.values(d.strips).every((x) => Math.abs(x.clear + x.shaded + x.struck - 32 * HOUR) < 1) && E.awake(KD, d.start, d.end) === 32 * HOUR && E.awakePiece(KD, d.start, d.end) === 16 * HOUR);
    const round = E.days({ ...kr, rules: { ...kr.rules, wakeFrom: 0 } }, kw, []).find((x) => x.date === "1969-09-30"); ok("R10: awake round the clock it is one piece of 47", E.awake([round], round.start, round.end) === 47 * HOUR && E.awakePiece([round], round.start, round.end) === 47 * HOUR); }
  ok("R10: a window names its years when it crosses from one into another, and only then", E.fromTo(z, Date.UTC(2027, 11, 30, 15), Date.UTC(2028, 0, 1, 5)) === "Thu Dec 30 2027 10:00 to Sat Jan 1 2028 00:00" && E.fromTo(z, Date.UTC(2027, 4, 12, 14), Date.UTC(2027, 4, 13, 14)) === "Wed May 12 10:00 to Thu May 13 10:00" && E.fromTo(z, Date.UTC(2027, 4, 12, 14), Date.UTC(2027, 4, 12, 16), true) === "Wed May 12 2027 10:00 to 12:00");
  ok("R10: so do the lines on how it goes on", E.joins(z, { start: Date.UTC(2027, 11, 30, 15), end: Date.UTC(2027, 11, 31, 15), parts: [1], before: [], after: [{ tier: 1, start: Date.UTC(2027, 11, 31, 15), end: Date.UTC(2028, 0, 2, 15) }] }).join() === "continues shaded until Sun Jan 2 2028 10:00");
  ok("a window that is part of a stretch the range cuts off says so, any other does not", (() => { const say = ["already open before these dates begin", "still open when these dates end"], W = ["Sun", "Moon"].flatMap((s) => E.pieces(base, [s])), cutoff = (w) => say.filter((_, i) => i ? [w, ...w.after].pop().end === to : [...w.before, w][0].start === from), all = E.pieces(base, [])[0]; return W.length > 100 && W.every((w) => E.beyond(base, w).join() === cutoff(w).join()) && W.filter((w) => cutoff(w).length).length >= 5 && E.beyond(base, all).join() === say.join(); })());
  const pt = E.poolTiers(base, E.PURPOSES.money); ok("the pool is what no counted strip strikes", pt.every((x) => { const t = (x.start + x.end) / 2, k = Math.max(...E.PURPOSES.money.map((s) => Math.max(0, ...S[s].filter((y) => y.start <= t && y.end > t).map((y) => ({ strike: 2, shade: 1 }[y.kind] || 0))))); return k === x.tier; }));
  group("3b time zones, days, pool");

  /* the finder: every window must keep every promise at moments inside it, and nothing that fits may be left out */
  const ask = { pool: ["Moon", "Venus"], min: 1.5, moonTo: E.BENEFICS, asc: [1, 4], ascRuler: true, place: { lat: 40.74, lon: -73.95 }, dayList: D1 }, W = E.find(base, sky, ask);
  const struck = (s, t, u) => S[s].some((x) => x.kind === "strike" && x.start <= (u || t) && x.end > t), toBenefic = (t) => { const n = base.next.find((x) => x.start <= t && x.end > t); return !!n && E.BENEFICS.includes(n.body) && [0, 60, 120].includes(n.angle) && !struck(n.body, t, n.end); };
  const fits = (t) => { const s = Math.floor(E.risingLon(sky, t, ask.place) / 30); return !struck("Moon", t) && !struck("Venus", t) && toBenefic(t) && ask.asc.includes(s) && !struck(CW.DOMICILE[s], t); };
  ok("finder: there are windows, each long enough", W.length > 5 && W.every((w) => w.awake >= 1.5 * HOUR && w.end > w.start), W.length); ok("finder: every promise holds at both ends and inside", W.every((w) => [0.002, 0.25, 0.5, 0.75, 0.998].every((k) => fits(w.start + k * (w.end - w.start)))));
  ok("finder: it does not hold just outside", W.every((w) => !fits(w.start - 3e4) || !fits(w.end + 3e4) || w.tier < 2)); let missed = 0; for (let t = from; t < to; t += 17 * 6e4) if (fits(t) && !W.some((w) => w.start <= t + 1000 && w.end >= t - 1000)) { let a = t, b = t; while (fits(a - 6e4)) a -= 6e4; while (fits(b + 6e4)) b += 6e4; if (E.awake(D1, a, b) >= 1.6 * HOUR && !W.some((w) => w.start < b && w.end > a)) missed++; } ok("finder: nothing that fits is left out", missed === 0, missed);
  ok("finder: best first", W.every((w, i) => !i || W[i - 1].tier < w.tier || (W[i - 1].tier === w.tier && W[i - 1].awake >= w.awake)));
  const noShade = E.find({ ...base, rules: { ...base.rules, shadeInPool: false } }, sky, { pool: ["Moon", "Venus"], min: 1, dayList: D1 }); ok("finder: shaded windows drop out when shaded time does not count", noShade.length > 5 && noShade.every((w) => w.tier === 0));
  for (const lat of [0, 51.5, -45, 65.9, -65.9]) { const p = { lat, lon: 10 }, G = E.risingSigns(sky, from, from + 3 * DAY, p); ok(`rising signs at latitude ${lat}: in order, no gaps`, G.length >= 36 && G.every((g, i) => (!i || (g.start === G[i - 1].end && g.sign === (G[i - 1].sign + 1) % 12)) && Math.floor(E.risingLon(sky, (g.start + g.end) / 2, p) / 30) === g.sign), G.length); }

  /* F1, F2, F3 by brute force: the range five minutes at a time, from the strips alone. A stretch is a run of moments that keep every promise. The list
     must hold the stretches with the hours asked for in one piece of waking time, all of them and no other, each window with its neighbours covering its
     stretch, and say truly what is clear, what is shaded and whether the Moon goes to a benefic that nothing strikes */
  const STEP = 3e5, sweep = (R, a, b, days, ask) => {
    const res = E.build({ sky, from: a, to: b, rules: R }), far = E.build({ sky, from: a, to: b + 5 * DAY, rules: R }), W = E.find(res, sky, { ...ask, dayList: days }), n = Math.round((b - a) / STEP), T = (i) => a + (i + 0.5) * STEP, at = (t) => Math.min(n, Math.max(0, Math.ceil((t - a) / STEP - 0.5))), wrong = [];
    const fill = (list) => { const g = new Uint8Array(n); for (const [s, e, v] of list) for (let i = at(s); i < at(e); i++) g[i] = Math.max(g[i], v); return g; };
    const tier = (strips) => fill(strips.flatMap((s) => res.strips[s].map((x) => [x.start, x.end, { strike: 2, shade: 1 }[x.kind] || 0]))), up = fill(days.map((d) => [...d.wake, 1]));
    const going = (who, any) => fill(far.next.filter((x) => who.includes(x.body) && [0, 60, 120].includes(x.angle)).map((x) => [Math.max(x.start, ...(any ? [] : far.strips[x.body].filter((y) => y.kind === "strike" && y.start < x.end && y.end > x.start).map((y) => y.end))), x.end, 1]));
    const free = going(E.BENEFICS), aim = ask.moonTo && going(ask.moonTo, ask.moonToStruck), rise = ask.asc || ask.ascRuler ? Array.from({ length: n }, (_, i) => Math.floor(E.risingLon(sky, T(i), ask.place) / 30)) : null;
    const level = tier(ask.pool), rul = ask.ascRuler ? Object.fromEntries(E.STRIPS.map((s) => [s, tier([s])])) : null; if (rul) for (let i = 0; i < n; i++) level[i] = Math.max(level[i], rul[CW.DOMICILE[rise[i]]][i]);
    const good = (i) => level[i] < 2 && (!aim || aim[i]) && (!ask.asc || ask.asc.includes(rise[i])), once = (i, j, g) => { let best = 0, c = 0; for (; i < j; i++) { c = up[i] && (!g || g[i]) ? c + 1 : 0; best = Math.max(best, c); } return best * STEP / HOUR; };
    const runs = []; for (let i = 0; i < n; i++) if (good(i)) { const r = runs[runs.length - 1]; if (r && r[1] === i && (!rise || rise[i] === rise[i - 1])) r[1]++; else runs.push([i, i + 1]); }
    const lone = 2 * STEP / HOUR, near = (x, y) => Math.abs(x - y) <= 1; let fits = 0;                     /* the grid may miss an edge by one step at each end */
    for (const [i, j] of runs) { const mine = W.filter((w) => at(w.start) < j && at(w.end) > i), hours = once(i, j); if (hours >= ask.min + lone) { fits++; if (!mine.length) wrong.push(["missing", iso(T(i))]); } else if (hours < ask.min - lone && mine.length) wrong.push(["too short", iso(T(i))]);
      for (const w of mine) if (!near(at((w.before[0] || w).start), i) || !near(at((w.after[w.after.length - 1] || w).end), j)) wrong.push(["does not span its stretch", iso(w.start)]); }
    for (const w of W) { const i = at(w.start), j = at(w.end), L = level.slice(i, j); if (once(i, j) < ask.min - lone) wrong.push(["not in one piece", iso(w.start)]);
      for (let k = i + 1; k < j - 1; k++) if (!good(k)) { wrong.push(["not free all through", iso(w.start)]); break; }
      if (L.length > 2 && (w.tier ? w.parts.length === 1 && L.slice(1, -1).some((v) => v !== 1) : L.slice(1, -1).some((v) => v)) || (w.parts.length > 1 && w.parts.some((x) => E.awakePiece(days, x.start, x.end) >= ask.min * HOUR))) wrong.push(["tier", iso(w.start)]);
      const g = once(i, j, free); if (Math.abs(g - ask.min) > lone && w.toBenefic !== g > ask.min) wrong.push(["toBenefic", iso(w.start)]); }
    if (W.some((w, i) => i && (W[i - 1].tier - w.tier || w.toBenefic - W[i - 1].toBenefic || w.awake - W[i - 1].awake) > 0)) wrong.push(["order"]);
    return { W, wrong, fits };
  };
  const POOLS = E.PURPOSES, D3 = (a, b, R) => E.days({ from: a, to: b, strips: {}, rules: { ...E.DEFAULTS, ...R } }, z, []), y30 = [Date.UTC(2030, 0, 1, 5), Date.UTC(2031, 0, 1, 5)], spring = [from, from + 75 * DAY], home = { lat: 40.74, lon: -73.95 };
  const SWEEPS = [["money, 3 h", {}, from, to, { pool: POOLS.money, min: 3 }], ["Moon alone to a benefic, 1 h", {}, from, to, { pool: POOLS.moon, min: 1, moonTo: E.BENEFICS }], ["Moon and Venus, to Jupiter, 2 h", {}, from, to, { pool: POOLS.people, min: 2, moonTo: ["Jupiter"] }],
    ["Moon alone to a benefic, struck or not, 2 h", {}, from, to, { pool: POOLS.moon, min: 2, moonTo: E.BENEFICS, moonToStruck: true }], ["writing, 12 h", {}, from, to, { pool: POOLS.writing, min: 12 }], ["strict, money, 3 h, 2030", E.SETS.strict.set, ...y30, { pool: POOLS.money, min: 3 }],
    ["Moon and Venus, Taurus or Leo rising, ruler free, 1 h", {}, ...spring, { pool: POOLS.people, min: 1, asc: [1, 4], ascRuler: true, place: home }], ["round the clock, 20 h", { wakeFrom: 0 }, from, to, { pool: POOLS.money, min: 20 }]], found = {};
  for (const [name, R, a, b, ask] of SWEEPS) { const x = found[name] = sweep({ ...E.DEFAULTS, ...R }, a, b, D3(a, b, R), ask); ok(`F1-F3 swept: ${name}: ${x.W.length} windows, ${x.fits} stretches`, !x.wrong.length && x.fits > 3 && x.W.length >= x.fits, x.wrong.slice(0, 4)); }
  ok("F2: with 3 h asked for, every window has them on one day", found["money, 3 h"].W.every((w) => Math.max(...D1.map((d) => E.overlap(w.start, w.end, ...d.wake))) >= 3 * HOUR));
  ok("F3: a stretch in 2030 that is long enough only whole is listed, as partly shaded and after every clear one", (() => { const { W } = found["strict, money, 3 h, 2030"], i = W.findIndex((w) => w.parts.length > 1); return i > 0 && E.tierName(W[i]) === "partly shaded" && /^(clear|shaded) until .+, then (clear|shaded) until /.test(E.joins(z, W[i])[0]) && W.slice(i).every((w) => w.tier); })());
  ok("F3: the clear hours of 2027-09-27 say what they run on into, and the shaded ones what they follow", (() => { const { W } = found["money, 3 h"], a = W.find((w) => w.after.length && !w.tier), b = W.find((w) => w.start === a.end); return E.joins(z, a).join() === "continues shaded until Tue Sep 28 15:48" && E.joins(z, b).join() === "follows clear time from Mon Sep 27 10:29"; })());
  /* F1 over six years, whatever the pool: no window found for a benefic points at a struck one, and the Moon's line names the state of every benefic she heads for */
  const six = [from - 365 * DAY, Date.UTC(2032, 0, 1, 5)], far6 = E.build({ sky, from: six[0], to: six[1] + 5 * DAY }), res6 = E.build({ sky, from: six[0], to: six[1] }), D6 = E.days(res6, z, POOLS.money), against = (x, t, kind) => far6.strips[x.body].filter((y) => y.kind === kind && y.start < x.end && y.end > Math.max(t, x.start));
  for (const pool of [POOLS.moon, POOLS.people, POOLS.money]) { const W6 = E.find(res6, sky, { pool, min: 1, moonTo: E.BENEFICS, dayList: D6 }), all = E.find(res6, sky, { pool, min: 1, dayList: D6 });
    ok(`F1: 2026-2031, ${pool.join(", ")}: ${W6.length} windows to a benefic, none of them struck before the aspect`, W6.length > 100 && W6.every((w) => w.toBenefic && w.moonTo.length && w.moonTo.every((x) => !against(x, w.start, "strike").length)));
    ok(`F1: 2026-2031, ${pool.join(", ")}: ${all.length} windows in all, and each says so where the benefic is struck or shaded`, all.every((w) => { const line = E.moonLine(res6, z, w.start, w.end); return w.moonTo.every((x) => { const h = against(x, w.start, "strike"), sh = against(x, w.start, "shade"), name = `${NAME[x.angle]} ${x.body} (${E.wday(z, x.end)} ${E.clock(z, x.end)})`, i = line.indexOf(name), note = line.slice(i + name.length).split("; ")[0];
      return i < 0 ? !h.length && !sh.length && / more$/.test(line) : (h.length ? note.startsWith(`, but ${x.body} is ${h[0].what}`) : sh.length ? note.startsWith(`, but ${x.body} is shaded: ${sh[0].what}`) : !note.startsWith(", but")); }); })); }
  group("3c finder");

  /* natal */
  const people = [["2001-02-03", "04:05", 10, 20], ["1977-07-07", "17:07", -30.5, 120.25], ["2010-10-10", "10:10", 55, -3]]; for (const [date, time, lat, lon] of people) {
    const pts = E.natalPoints(A, { date, time, clockoff: 0, stdoff: 0, lat, lon, gender: "male" }), out = spawnSync(process.execPath, ["chart.js", date, time, "+0", "+0", String(lat), String(lon), "male", "--only", "west"], { cwd: __dirname, encoding: "utf8" }).stdout, f = /Fortune\s+(\d+°\d+′ \w+)/.exec(out);
    ok(`natal ${date}: the Lot of Fortune is the one chart.js prints`, f && X.fmtSignDegMin(pts.find((p) => p.name === "Lot of Fortune").lon) === f[1], f && f[1]); ok(`natal ${date}: ten points`, pts.length === 10 && pts.every((p) => p.lon >= 0 && p.lon < 360)); }
  const night = E.natalPoints(A, { date: "2001-02-03", time: "04:05", clockoff: 0, stdoff: 0, lat: 10, lon: 20, gender: "male" }), n1 = E.build({ sky, from, to, natal: night, rules: { natIn: 2, natOut: 2 } });
  const reach = (m) => n1.strips.Natal.filter((x) => x.what.startsWith(m)); ok("natal: Mars gets no discount in a night chart: same orbs, same mode as Saturn", ["Mars", "Saturn"].every((m) => reach(m).length && reach(m).every((x) => x.kind === "strike" && x.rule === "nat")) && reach("Mars").every((x) => { const pt2 = night.find((p) => x.what.endsWith("natal " + p.name)), o = (t) => { const d = Math.abs(wrap(sky.lon("Mars", t) - pt2.lon)); return Math.min(d, Math.abs(d - 90), Math.abs(d - 180)); }; return o(x.start) < 2.001 && o(x.end) < 2.001; }));
  ok("natal: without a chart there is no Natal strip", !("Natal" in base.strips));
  group("3d natal strip");
}

/* ---------------- 4. the command ---------------- */
{
  const run = (...args) => { const r = spawnSync(process.execPath, ["elect.js", ...args], { cwd: __dirname, encoding: "utf8", maxBuffer: 1 << 26 }); return { code: r.status, out: r.stdout, err: r.stderr }; };
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "elect-")), file = (n) => path.join(tmp, n), JUNK = /\bNaN\b|undefined|\[object Object\]|Invalid Date|\bnull\b|Infinity/;
  const good = (name, args, test) => { const r = run(...args); ok(`runs: ${name}`, r.code === 0 && !r.err && !JUNK.test(r.out) && (!test || test(r.out)), r.err || r.out.slice(0, 200)); return r; };
  const year = good("no arguments: 2027, New York, the money pool", [], (o) => /2027-01-01 to 2027-12-31 · times in America\/New York/.test(o) && /Pool: Moon, Venus, Jupiter/.test(o) && (o.match(/^POOL /gm) || []).length === 12 && /THE POOL, MONTH BY MONTH/.test(o));
  ok("text: one letter per day in every month", year.out.split("\n").filter((l) => /^(Moon|POOL|Saturn) /.test(l)).every((l, i) => l.slice(37).length === [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][Math.floor(i / 3)]));
  ok("text: no line is wider than 130", year.out.split("\n").every((l) => l.length <= 130), year.out.split("\n").filter((l) => l.length > 130)[0]);
  good("--from alone runs to the end of its year", ["--from", "2028-11-20"], (o) => /2028-11-20 to 2028-12-31/.test(o) && /^Moon \* .{29}\s+/m.test(o)); good("--to alone starts at the first of its year", ["--to", "2026-01-31"], (o) => /2026-01-01 to 2026-01-31/.test(o)); good("one single day", ["--from", "2027-06-05", "--to", "2027-06-05", "--tz", "+5:30"], (o) => /times in UTC\+5:30/.test(o));
  for (const s of ["strict", "lenient", "Wide"]) good(`--rules ${s}`, ["--rules", s, "--to", "2027-02-28"], (o) => o.includes(`Rules: ${E.SETS[s.toLowerCase()].name}`)); good("everything on at once", ["--to", "2027-03-31", "--set", E.RULES.filter((r) => r.on).map((r) => `${r.k}=on`).join(","), "--pool", "all", "--natal", "2001-02-03 04:05 +0 +0 10 20 female"], (o) => /Lot of Fortune at 9°04′ Libra/.test(o) && /^Natal \*/m.test(o));
  good("--set changes one number", ["--to", "2027-01-31", "--set", "orbOut=8, station = shade"], (o) => /Malefic aspects 5° in, 8° out/.test(o) && /Station ±3 days \(shades\)/.test(o)); good("--help names every key", ["--help"], (o) => Object.keys(E.DEFAULTS).every((k) => o.includes(`${k}=`)));
  const head = fs.readFileSync(path.join(__dirname, "elect.js"), "utf8").split("*/")[0]; ok("the header names every key", Object.keys(E.DEFAULTS).every((k) => new RegExp(`\\b${k}\\b`).test(head)), Object.keys(E.DEFAULTS).filter((k) => !new RegExp(`\\b${k}\\b`).test(head)));
  const f = good("--find with everything asked", ["--find", "--from", "2027-05-01", "--to", "2027-07-31", "--pool", "Moon,Venus", "--moon-to", "benefic", "--asc", "leo,Tau", "--asc-ruler", "--lat", "51.5", "--lon", "-0.12", "--tz", "Europe/London", "--min", "1", "--top", "4"], (o) => /Leo or Taurus rising|Taurus or Leo rising/.test(o) && /at 51.5, -0.12/.test(o)); ok("--find prints no more than --top", (f.out.match(/^ +\d+ {2}\w{3} /gm) || []).length <= 4 && (f.out.match(/^ +\d+ {2}\w{3} /gm) || []).length > 0);
  good("--find across a new year prints years", ["--find", "--from", "2027-12-20", "--to", "2028-01-20", "--pool", "moon"], (o) => /20(27|28) \d\d:\d\d to /.test(o)); good("F1: --moon-to leaves a retrograde Jupiter out, and says it did", ["--find", "--pool", "moon", "--moon-to", "Jupiter", "--from", "2028-04-14", "--to", "2028-04-14"], (o) => /No window fits/.test(o) && /^1 would fit, but the benefic is itself struck \(--moon-to-struck lists it too\)$/m.test(o) && !/trine Jupiter/.test(o));
  good("F1: --moon-to-struck lists it and says why", ["--find", "--pool", "moon", "--moon-to", "Jupiter", "--moon-to-struck", "--from", "2028-04-14", "--to", "2028-04-14"], (o) => /^1 window,/m.test(o) && /trine Jupiter \(Sat 19:46\), but Jupiter is retrograde$/m.test(o) && !/would fit/.test(o));
  good("F1: and so does a plain list", ["--find", "--pool", "moon", "--from", "2028-04-14", "--to", "2028-04-14"], (o) => /trine Jupiter \(Sat 19:46\), but Jupiter is retrograde$/m.test(o));
  good("F2: three hours made of an evening and a morning are not three hours", ["--find", "--min", "3", "--top", "200"], (o) => /3 h or more awake in one piece/.test(o) && !/Fri May 14 21:26 to Sat May 15 08:47/.test(o));
  good("F3: both halves of a stretch say so", ["--find", "--top", "200"], (o) => /Mon Sep 27 10:29 to Tue Sep 28 06:35 .* clear\n {5}continues shaded until Tue Sep 28 15:48\n/.test(o) && /Tue Sep 28 06:36 to 15:48 .* shaded\n {5}follows clear time from Mon Sep 27 10:29\n/.test(o));
  good("F3: a stretch that is long enough only whole is listed", ["--find", "--from", "2030-07-01", "--to", "2030-07-31", "--rules", "strict", "--min", "3"], (o) => / · partly shaded\n {5}(clear|shaded) until Fri Jul 19 .+, then (clear|shaded) until /.test(o));
  ok("F4: the calendar prints the slash, counts it apart and explains it", (() => { const n = (re) => year.out.split("\n").filter((l) => re.test(l)).join("").split("/").length - 1, all = /^All +\d+ h +\d+ h +\d+ h +(\d+) +(\d+) +(\d+) +(\d+) +(\d+)$/m.exec(year.out); return n(/^Moon /) === 54 && n(/^POOL /) === 5 && all && all.slice(1).join() === "17,5,69,17,20" && /\/ open but cut: 4 waking hours or more of it struck/.test(year.out); })());
  good("F4: cutH=24 prints none, and does not explain it", ["--set", "cutH=24"], (o) => !/^(Moon|POOL).*\/|open but cut/m.test(o));
  ok("leftover (a): a shaded pool day that is cut as well is a letter and a column of its own, explained below", (() => { const pool = year.out.split("\n").filter((l) => /^POOL /.test(l)).join(""); return pool.split("%").length - 1 === 17 && /^ +clear +awake +shaded +open +cut +shaded +both +part /m.test(year.out) && /POOL: s mostly shaded · % both: mostly shaded, and cut/.test(year.out); })());
  good("R1: with shadeInPool=off no pool day is called shaded, no column counts them, and the words say what counts", ["--set", "shadeInPool=off"], (o) => { const L = o.split("\n"); return !L.some((l) => /^POOL .*[s%]/.test(l.slice(0, 5) + l.slice(37))) && /^All +358 h|^All +\d+ h +355 h +\d+ h +17 +5 +7$/m.test(o) && /^ +clear +awake +shaded +open +cut +part +longest/m.test(o) && /when none of them is struck or shaded\./.test(o) && /POOL: only clear time counts \(shadeInPool=off\): \/ is 4 waking hours or more struck or shaded/.test(o) && !/s mostly shaded|% both/.test(o); });
  const most = (on) => ["--find", "--set", `shadeInPool=${on}`, "--from", "2027-06-01", "--to", "2027-06-30", "--pool", "Moon,Saturn", "--min", "17"]; good("R1: --find says the same: not struck or shaded, and in the way is Saturn, shaded all June", most("off"), (o) => /Asked: Moon, Saturn not struck or shaded/.test(o) && /Of the pool, Saturn is struck or shaded most: 100% of the time/.test(o)); good("... while with shaded time counted it is the Moon, who is struck", most("on"), (o) => /Asked: Moon, Saturn not struck ·/.test(o) && /Of the pool, the Moon is struck most: \d+% of the time/.test(o));
  good("R10: a window over New Year names both years, in the months and in the finder", ["--from", "2027-12-22", "--to", "2027-12-31", "--pool", "Venus"], (o) => /Wed Dec 22 2027 00:00 to Sat Jan 1 2028 00:00, open since before, and on · /.test(o)); good("R10: also a whole year", ["--find", "--pool", "Moon", "--set", "mVoid=off,mBeams=off,mHard=off,mFall=off"], (o) => /1 {2}Fri Jan 1 2027 00:00 to Sat Jan 1 2028 00:00 · 365 d/.test(o) && /\n {5}already open before these dates begin\n {5}still open when these dates end\n/.test(o));
  good("the months say where the range itself cuts a window off", ["--from", "2027-05-26", "--to", "2027-05-26"], (o) => /Wed May 26 00:00 to Thu May 27 00:00, open since before, and on · /.test(o));
  good("R10: the date a zone had twice has one column", ["--from", "1969-09-28", "--to", "1969-10-02", "--tz", "Pacific/Kwajalein", "--pool", "moon"], (o) => { const L = o.split("\n"), i = L.findIndex((l) => l.startsWith("SEPTEMBER 1969")); return L[i + 2].slice(37).length === 30 && L[i + 2].slice(37).trim().length === 3; });
  good("F7: no column for a day the zone skipped", ["--from", "2011-12-28", "--to", "2012-01-02", "--tz", "Pacific/Apia"], (o) => { const L = o.split("\n"), i = L.findIndex((l) => l.startsWith("DECEMBER 2011")); return L[i].slice(37) === "         1         2         3" && L[i + 1].slice(37) === "123456789012345678901234567891" && L[i + 2].length === 37 + 30 && L[i + 2].slice(37, 64).trim() === ""; });
  good("--find that finds nothing says so", ["--find", "--to", "2027-01-31"], (o) => /No window fits\. Of the pool, Jupiter is struck most: 100% of the time/.test(o));

  /* files */
  good("--csv and --json", ["--to", "2027-03-31", "--csv", file("a.csv"), "--json", file("a.json"), "--natal", "2001-02-03 04:05 +0 +0 10 20 female"], (o) => /csv written/.test(o) && /json written/.test(o));
  const csv = fs.readFileSync(file("a.csv"), "utf8").trim().split("\n"), js = JSON.parse(fs.readFileSync(file("a.json"), "utf8"));
  ok("csv: twelve columns in every row", csv[0].split(",").length === 12 && csv.slice(1).every((l) => l.replace(/"[^"]*"/g, "x").split(",").length === 12)); ok("csv: says when a stretch began before the range or runs past it", csv.some((l) => /^Jupiter,strike,retro,R,.*,yes,yes,retrograde$/.test(l)) && csv.some((l) => /^Mars,strike,retro,R,.*,,yes,retrograde$/.test(l)));
  ok("csv and json hold the same stretches", csv.length - 1 === Object.values(js.strips).flat().length);
  ok("json: times are whole seconds UTC, kinds are known", Object.values(js.strips).flat().every((x) => /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(x.start) && /Z$/.test(x.end) && ["strike", "shade", "good", "note"].includes(x.kind) && x.rule in E.CODE)); ok("json: a letter for each day and strip", js.days.dates.length === 90 && Object.values(js.days.letters).every((l) => l.length === 90) && Object.keys(js.days.letters).join() === [...E.STRIPS, "Natal", "Pool"].join());
  const again = E.build({ sky: E.skyOfTable(js.sky), from: Date.parse(js.range.start), to: Date.parse(js.range.end), rules: js.rules, natal: js.natal }); ok("json: a page can rebuild it from the file alone", Object.keys(js.strips).every((s) => again.strips[s].length === js.strips[s].length && again.strips[s].every((x, i) => x.what === js.strips[s][i].what && Math.abs(x.start - Date.parse(js.strips[s][i].start)) < 6e4)));
  ok("json: the rules block works as a rule set", (() => { fs.writeFileSync(file("mine.json"), JSON.stringify({ orbOut: 8, station: "shade", cazimi: false })); const a = run("--rules", file("mine.json"), "--to", "2027-01-31"), b = run("--rules", file("a.json"), "--to", "2027-01-31"); return a.code === 0 && /5° in, 8° out/.test(a.out) && !/Cazimi/.test(a.out.split("\n").slice(0, 6).join()) && b.code === 0; })());
  const screen = run("--to", "2027-01-31", "--json", "-"); ok("--json - prints only json", screen.code === 0 && JSON.parse(screen.out).range.to === "2027-01-31"); ok("--csv - prints only csv", run("--to", "2027-01-31", "--csv", "-").out.startsWith("strip,kind,rule"));

  /* bad input: one line on stderr, nothing on stdout, exit 1 */
  for (const [args, re] of [[["--nope"], /Unknown option --nope \(run node elect.js --help/], [["2027"], /Unexpected argument "2027"/], [["--from"], /--from needs a date/], [["--from", "2027-02-30"], /not a real date/], [["--from", "2027-05-01", "--to", "2027-04-01"], /before/], [["--from", "2020-01-01", "--to", "2040-01-01"], /span too long/], [["--tz", "Mars/Olympus"], /--tz/], [["--tz", "+15"], /--tz/],
    [["--rules", "constructor"], /not one of/], [["--rules", "nothere.json"], /cannot read/], [["--set", "retro"], /not KEY=VALUE/], [["--set", "retro=maybe"], /retro takes/], [["--set", "retros=off"], /not a rule or a dial/], [["--set", "orbIn=99"], /0 to 15/], [["--set", "orbIn=1,orbin=2"], /more than once/], [["--set", "cazimi=17"], /on or off/], [["--set", "voidBy=moon"], /sign, orb, 30/], [["--set", "wakeFrom=20,wakeTo=9"], /later than/], [["--set", "__proto__=1"], /not a rule/],
    [["--pool", "Moon,Pluto"], /"Pluto" is not a strip/], [["--min", "2"], /only applies to --find/], [["--asc-ruler"], /only applies to --find/], [["--moon-to-struck"], /only applies to --find/], [["--find", "--moon-to-struck"], /only applies to --moon-to/], [["--from", "2011-12-30", "--to", "2011-12-30", "--tz", "Pacific/Apia"], /2011-12-30 does not exist in Pacific\/Apia/], [["--set", "cutH=0"], /0.5 to 24/], [["--find", "--min", "0"], /--min needs/], [["--find", "--top", "1.5"], /--top/], [["--find", "--asc", "Ophiuchus"], /not a sign/], [["--find", "--asc", "le"], /not a sign/], [["--find", "--moon-to", "Mars"], /--moon-to/], [["--find", "--lat", "70", "--asc-ruler"], /-66 to 66/], [["--find", "--lon", "east"], /--lon/],
    [["--natal", "2000-01-01 12:00"], /--natal: needs 7 fields/], [["--natal", "2000-01-01 - +0 +0 51.5 0 female"], /needs a birth time/], [["--from", "2027-01-01", "--from", "2027-01-02"], /more than once/], [["--csv", "-", "--json", "-"], /only one/], [["--to", "2027-01-05", "--csv", file("no/such/dir.csv")], /cannot write/]]) {
    const r = run(...args); ok(`refuses: ${args.join(" ").slice(0, 60)}`, r.code === 1 && !r.out && r.err.trim().split("\n").length === 1 && re.test(r.err) && !/\bat .*:\d+/.test(r.err), r.err || r.out.slice(0, 100)); }
  fs.rmSync(tmp, { recursive: true, force: true }); group("4 the command");
}

/* ---------------- 5. purity, and the page ---------------- */
{
  const src = fs.readFileSync(path.join(__dirname, "core-elect.js"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  ok("engine: no console, process, DOM, clock or chance", !/\bconsole\b|\bprocess\b|\bdocument\b|localStorage|Date\.now|new Date\(\)|Math\.random/.test(src)); ok("engine: asks only for core-west.js and extras.js", [...src.matchAll(/require\(([^)]*)\)/g)].every((m) => ['"./core-west.js"', '"./extras.js"'].includes(m[1])));
  const ctx = { Intl, Date, Math }; ctx.window = ctx; vm.createContext(ctx); for (const f of ["extras.js", "core-west.js", "core-elect.js"]) vm.runInContext(fs.readFileSync(path.join(__dirname, f), "utf8"), ctx, { filename: f });
  const P = ctx.SeidanElect, a = P.build({ sky: P.skyOf(A), from, to: from + 40 * DAY }), b = E.build({ sky, from, to: from + 40 * DAY }); ok("engine: loaded as a page would, it gives the same calendar", JSON.stringify(a.strips) === JSON.stringify(b.strips) && a.strips.Moon.length > 10);
  const R = { ...E.DEFAULTS }; ok("command: turn() sets one key, or says why not", CLI.turn(R, "STATIONdays", "5", "--set") === null && R.stationDays === 5 && /takes a number/.test(CLI.turn(R, "stationDays", "many", "--set")));
  group("5 purity and page loading");
}

const med = (l) => l.slice().sort((x, y) => x - y)[l.length >> 1], T = (s) => s < 100 ? `${s.toFixed(s < 10 ? 1 : 0)} s` : `${(s / 60).toFixed(1)} min`;
console.log("\nHow far from Swiss Ephemeris (instants compared, median, worst):");
for (const k of Object.keys(worst).sort((a, b) => a.split("|")[0].localeCompare(b.split("|")[0]) || E.STRIPS.indexOf(a.split("|")[1]) - E.STRIPS.indexOf(b.split("|")[1]))) { const w = worst[k], [kind, body] = k.split("|"); console.log(`  ${kind.padEnd(30)}${body.padEnd(10)}${String(w.n).padStart(4)}${T(med(w.list)).padStart(10)}${T(Math.max(...w.list)).padStart(10)}`); }
console.log(`\n${pass} passed, ${fail} failed`);
process.exitCode = fail ? 1 : 0;
