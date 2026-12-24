#!/usr/bin/env node
/* seidan tests-elect-wide.js — every edge of the election strike calendar from 2026 to 2031 against Swiss Ephemeris.

   node tests-elect-wide.js             prints three tables and every failure; exit 1 if there is one
   node tests-elect-wide.js --tight N   also lists the N instants that use up most of their tolerance

   tests-elect.js checks 2027. This asks the same of six years, against a second reference, written on its own from the
   definitions in the header of core-elect.js and kept in fixtures-elect-swiss-wide.json. elect-wide/README.md says what
   is covered and how to make the reference again.

   1  The gap: how far the repo's astronomy library is from Swiss Ephemeris, per body and year, on stored positions. It
      must stay inside the table the tolerances were worked out from, and that table may not be padded.
   2  Events: every change of sign, station, exact aspect and eclipse, and the Moon's next aspect at every moment.
   3  Stretches: every rule switched on, one calendar per year, the way a user runs it; then the variants, and the other
      numbers of the four named sets, over the six years at once. Every reference stretch must have a computed one of its
      own that says the same, and no computed one may be left over.
   4  One invented chart: Mars and Saturn on its points.
   5  The command for one year, and the same year rebuilt from the measurements in its --json.

   An instant may be off by its own TOLERANCE, stored next to it: the time in which whatever decides that edge moves by the
   gap between the two ephemerides, at the speed it has just then (and a second for rounding). So the Moon gets about 15
   seconds, and Saturn an hour where he is nearly standing still. */
"use strict";
const fs = require("fs"), path = require("path"), { spawnSync } = require("child_process");
const { A } = require("./libs.js"), E = require("./core-elect.js");
const F = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures-elect-swiss-wide.json"), "utf8"));

const args = process.argv.slice(2), tight = args[0] === "--tight" && args.length === 2 ? Number(args[1]) : 0;
if (args.length && !(tight > 0)) { console.error("usage: node tests-elect-wide.js [--tight N]"); process.exit(1); }

/* times below are seconds from 2026-01-01T00:00:00Z, as in the fixture */
const Z = Date.parse(F.range[0]), YEARS = [2026, 2027, 2028, 2029, 2030, 2031], B = F.bodies, DAY = 86400;
const sec = (ms) => (ms - Z) / 1000, ms = (s) => Z + s * 1000, startOf = (y) => sec(Date.UTC(y, 0, 1)), yearOf = (s) => new Date(ms(s)).getUTCFullYear(), WHOLE = startOf(2032);
const wrap = (x) => { const y = (((x + 180) % 360) + 360) % 360; return y - 180; }, arcsec = (a, b) => Math.abs(wrap(a - b)) * 3600;
const iso = (s) => new Date(ms(Math.round(s))).toISOString().slice(0, 19).replace("T", " "), two = (n) => String(n).padStart(2, "0");
const clock = (x) => { const s = Math.round(x), m = Math.round(s / 60); return s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s / 60)}m${two(s % 60)}` : `${Math.floor(m / 60)}h${two(m % 60)}`; };

let pass = 0, fail = 0;
function ok(cond, message) { if (cond) pass++; else if (++fail <= 60) console.log("FAIL " + message); return !!cond; }

/* The book: one entry for each instant compared, however many stretches begin or end there. */
const book = new Map();
function close(kind, body, what, ref, mine, tol) {
  const key = `${kind}|${body}|${ref}`, off = Math.abs(mine - ref), old = book.get(key);
  if (!old || off > old.off) book.set(key, { kind, body, what, ref, mine, off, tol });
  return ok(off <= tol + 1, `${what}: ${apart(ref, mine, tol)}`);
}
const apart = (ref, mine, tol) => `Swiss ${iso(ref)}, engine ${iso(mine)}: ${clock(Math.abs(mine - ref))} ${mine < ref ? "early" : "late"}, ${clock(tol)} allowed`;

/* ---------------- 1. the gap ---------------- */
const sky = E.skyOf(A), seen = {};
for (const y of YEARS) B.forEach((b, i) => {
  const places = F.positions.lon[i].map((L, k) => [k * F.positions.everyDays * DAY, L]).filter(([s]) => yearOf(s) === y);
  const most = seen[`${b} ${y}`] = Math.max(...places.map(([s, L]) => arcsec(sky.lon(b, ms(s)), L))), allowed = F.gap.lon[y][i];
  ok(most <= allowed, `gap: ${b} is ${most.toFixed(2)}″ from Swiss Ephemeris in ${y}, and the tolerances assume ${allowed}″`);
  ok(allowed <= 1.6 * most + 1, `gap: the tolerances assume ${allowed}″ for ${b} in ${y}, and the most seen is ${most.toFixed(2)}″`);
});

/* ---------------- 2. events ---------------- */
/* theirs: [{ t, tol, id }], mine: [{ t, id }]. Each takes the nearest one of the same description; none may be left. */
function compareEvents(what, theirs, mine, kindOf) {
  const left = {}; for (const x of mine) (left[x.id] = left[x.id] || []).push(x);
  for (const r of theirs) {
    const pool = left[r.id] || [], x = pool.sort((a, b) => Math.abs(a.t - r.t) - Math.abs(b.t - r.t))[0];
    if (!ok(x && Math.abs(x.t - r.t) < DAY, `MISSING ${what} ${r.id}: Swiss has ${iso(r.t)}, the engine nothing`)) continue;
    pool.splice(pool.indexOf(x), 1); close(kindOf(r.id), r.id.split(" ")[0], `${what} ${r.id}`, r.t, x.t, r.tol);
  }
  for (const pool of Object.values(left)) for (const x of pool) ok(false, `EXTRA ${what} ${x.id}: the engine has ${iso(x.t)}, Swiss nothing`);
}
/* Swiss Ephemeris knows one more kind of solar eclipse than the library: hybrid, annular along part of the path and total
   along the rest. At its greatest it is total, and that is what the library calls it. (2031-11-14) */
const eclipseKind = (w) => w.replace("hybrid", "total");

/* the Moon's road, from the stored events: [start, end, tolerance, tolerance, "Venus 120" or "none"] from each exact aspect,
   or from entering a sign, to the next exact aspect, or to leaving it. What is stored begins with her first new sign of 2026. */
const ROAD = [];
{ const signs = F.events.signs.filter((r) => B[r[2]] === "Moon"), hits = F.events.moon; let h = 0;
  signs.forEach(([s, tol], i) => { const out = signs[i + 1] || [Infinity];
    while (h < hits.length && hits[h][0] <= s) h++;
    for (; h < hits.length && hits[h][0] < out[0]; h++) { ROAD.push([s, hits[h][0], tol, hits[h][1], `${B[hits[h][2]]} ${hits[h][3]}`]); [s, tol] = hits[h]; }
    if (signs[i + 1]) ROAD.push([s, out[0], tol, out[1], "none"]); }); }

function events(res, from, to) {
  const ev = res.events, inside = (r) => r[0] >= from && r[0] < to, theirs = (k, id) => F.events[k].filter(inside).map((r) => ({ t: r[0], tol: r[1], id: id(r) })), mine = (k, id) => ev[k].map((x) => ({ t: sec(x.t), id: id(x) }));
  compareEvents("sign change", theirs("signs", (r) => `${B[r[2]]} ${r[4] ? "back into" : "into"} ${F.signs[r[3]]}`), mine("signs", (x) => `${x.body} ${x.back ? "back into" : "into"} ${F.signs[x.sign]}`), (id) => id.startsWith("Moon") ? "sign changes, Moon" : "sign changes, Sun and planets");
  compareEvents("station", theirs("stations", (r) => `${B[r[2]]} turns ${r[3]}`), mine("stations", (x) => `${x.body} turns ${x.turns}`), () => "stations");
  compareEvents("exact aspect", theirs("hard", (r) => `${B[r[2]]} ${r[4]}° ${B[r[3]]}`), mine("malefic", (x) => `${x.body} ${x.angle}° ${x.with}`), () => "exact hard aspects with Mars, Saturn");
  compareEvents("conjunction", theirs("sun", (r) => `${B[r[2]]} with the Sun`), mine("sun", (x) => `${x.body} with the Sun`), () => "conjunctions with the Sun");
  compareEvents("exact aspect", theirs("moon", (r) => `Moon ${r[3]}° ${B[r[2]]}`), mine("moon", (x) => `Moon ${x.angle}° ${x.body}`), () => "exact aspects of the Moon");
  compareEvents("eclipse", theirs("eclipses", (r) => `${r[2]} ${eclipseKind(r[3])}`), mine("eclipses", (x) => `${x.body} ${x.type}`), () => "eclipses");
  /* the longitude the engine gives with a station or an eclipse; at an eclipse the body also moves while the two instants differ */
  for (const [k, bodyOf] of [["stations", (r) => B[r[2]]], ["eclipses", (r) => r[2]]]) for (const r of F.events[k].filter(inside)) {
    const b = bodyOf(r), x = ev[k].find((y) => y.body === b && Math.abs(sec(y.t) - r[0]) < DAY), room = F.gap.lon[yearOf(r[0])][B.indexOf(b)] + (k === "eclipses" ? 0.6 * (r[1] + 1) : 0.4);
    if (x) ok(arcsec(x.lon, r[4]) <= room, `${b} at ${x.lon.toFixed(4)}° at ${iso(r[0])}, Swiss ${r[4]}°`);
  }
  const road = ROAD.filter((r) => r[0] >= from && r[1] <= to), next = res.next.map((x) => [sec(x.start), sec(x.end), x.body ? `${x.body} ${x.angle}` : "none"]).filter((x) => x[0] >= Math.max(from, road[0][0] - road[0][2] - 1) && x[1] <= to);
  for (const r of road) ok(next.some((x) => x[2] === r[4] && Math.abs(x[0] - r[0]) <= r[2] + 1 && Math.abs(x[1] - r[1]) <= r[3] + 1), `MISSING the Moon's next aspect (${r[4]}): Swiss has it from ${iso(r[0])} to ${iso(r[1])}`);
  ok(next.length === road.length, `the Moon's next aspects of ${yearOf(from)}: ${next.length} from the engine, ${road.length} from Swiss`);
}

/* ---------------- 3. stretches ---------------- */
/* What a stretch says: its kind, then the bodies, signs, aspects and so on that it names, in order. The rest of the wording
   may change without breaking this test. "Applying" and "separating" are checked apart, where they are used. */
const NAMED = new Set([...B, ...F.signs, ...E.STARS, "conjunction", "sextile", "square", "trine", "opposition", "wider", "detriment", "fall", "received", "enclosed",
  "retrograde", "direct", "partial", "total", "annular", "penumbral", "solar", "lunar", "Ascendant", "Midheaven", "Fortune"]);
const ONE_THING = new Set(["retro", "combust", "beams", "cazimi", "mVoid", "mBeams", "mFall", "mDetr", "mVia", "mSlow"]);   /* these have nothing to name */
const words = (rule, text) => ONE_THING.has(rule) ? "" : eclipseKind(text).match(/[A-Za-z]+/g).filter((w) => NAMED.has(w)).join(" "), phase = (text) => (text.match(/applying|separating/) || [null])[0];
const KIND = { mal: "zones of Mars and Saturn", combust: "combust, beams, cazimi", beams: "combust, beams, cazimi", cazimi: "combust, beams, cazimi", retro: "retrograde", station: "station windows", debil: "detriment, fall, reception", encl: "enclosure",
  bounds: "bounds", star: "fixed stars", sup: "support", mHard: "Moon applying to a malefic", mBeams: "Moon under the beams", mFall: "Moon in Scorpio, Capricorn", mDetr: "Moon in Scorpio, Capricorn", mVia: "via combusta", mSlow: "slow Moon", mEcl: "eclipse windows", nat: "natal strip" };

/* a run of the fixture against what the engine made of the same settings, for the seconds from..to */
function stretches(run, res, from, to) {
  const theirs = {}, mine = {}, add = (o, k, x) => (o[k] = o[k] || []).push(x);
  for (const [strip, rules] of Object.entries(run.strips)) for (const [rule, labels] of Object.entries(rules)) for (const [label, rows] of Object.entries(labels)) {
    const [kind] = label.split(" "); for (const [s, e, ts, te] of rows) if (e > from && s < to) add(theirs, `${strip}|${rule}|${kind} ${words(rule, label)}`.trim(), { s, e, ts, te, phase: phase(label) });
  }
  for (const [strip, list] of Object.entries(res.strips)) for (const x of list) add(mine, `${strip}|${x.rule}|${x.kind} ${words(x.rule, x.what)}`.trim(), { s: sec(x.start), e: sec(x.end), open: x.open, phase: phase(x.what) });
  for (const key of new Set([...Object.keys(theirs), ...Object.keys(mine)])) {
    const [strip, rule, says] = key.split("|"), title = `${strip} ${rule} (${says})`, left = mine[key] || [], kind = rule === "mVoid" ? `void Moon, by ${run.set.voidBy}` : KIND[rule] || rule;
    for (const r of (theirs[key] || []).sort((a, b) => a.s - b.s)) {
      const s = Math.max(r.s, from), e = Math.min(r.e, to), far = (x) => Math.abs(x.s - s) + Math.abs(x.e - e);
      const x = left.filter((y) => y.s < e + r.te + 1 && y.e > s - r.ts - 1).sort((a, b) => far(a) - far(b))[0];
      if (!ok(x, `MISSING ${title}: Swiss has ${iso(s)} to ${iso(e)}, the engine nothing`)) continue;
      left.splice(left.indexOf(x), 1);
      if (r.s > from) close(kind, strip, `start of ${title}`, s, x.s, r.ts); else ok(x.s === from, `start of ${title}: on already at ${iso(from)}, but the engine starts it at ${iso(x.s)}`);
      if (r.e < to) close(kind, strip, `end of ${title}`, e, x.e, r.te); else ok(x.e === to, `end of ${title}: still on at ${iso(to)}, but the engine ends it at ${iso(x.e)}`);
      ok(x.open[0] === r.s < from && x.open[1] === r.e > to, `${title} ${iso(s)}: wrongly marked as running, or not running, past the range`);
      ok(!x.phase || x.phase === r.phase, `${title} ${iso(s)}: the engine says ${x.phase}, Swiss ${r.phase}`);
    }
    for (const x of left) ok(false, `EXTRA ${title}: the engine has ${iso(x.s)} to ${iso(x.e)}, Swiss nothing`);
  }
}

const main = F.runs[0], build = (rules, from, to, natal, from_ = sky) => E.build({ sky: from_, from: ms(from), to: ms(to), rules, natal });
for (const y of YEARS) { const from = startOf(y), to = startOf(y + 1), res = build(main.set, from, to); stretches(main, res, from, to); events(res, from, to); }

for (const run of F.runs.slice(1)) {
  /* ---------------- 4. one invented chart ---------------- */
  const natal = run.set.nat === "off" ? null : E.natalPoints(A, F.chart);
  if (natal) for (const [i, [name, L]] of F.chart.points.entries()) ok(natal[i] && natal[i].name.endsWith(name) && arcsec(natal[i].lon, L) <= F.natalGap, `natal point ${name}: ${natal[i] && natal[i].lon.toFixed(4)}°, Swiss ${L}°`);
  stretches(run, build(run.set, 0, WHOLE, natal), 0, WHOLE);
}

/* Exact soft aspects with Venus and Jupiter. The engine keeps no list of them, but with a benefic in any state its support
   strip has an edge at each one, compared above: there "applying" ends. */
for (const r of F.events.soft) {
  const x = book.get(`support|${B[r[2]]}|${r[0]}`), kind = "exact soft aspects with Venus, Jupiter";
  if (ok(x, `MISSING exact aspect ${B[r[2]]} ${r[4]}° ${B[r[3]]}: Swiss has ${iso(r[0])}, the engine no edge there`)) book.set(`${kind}|${x.body}|${x.ref}`, { ...x, kind });
}

/* ---------------- 5. the command, and its measurements ---------------- */
{
  const y = 2029, from = startOf(y), to = startOf(y + 1), res = build(main.set, from, to), set = Object.entries(main.set).map(([k, v]) => `${k}=${v}`).join(",");
  const run = spawnSync(process.execPath, [path.join(__dirname, "elect.js"), "--from", `${y}-01-01`, "--to", `${y}-12-31`, "--tz", "+0", "--set", set, "--json", "-"], { encoding: "utf8", maxBuffer: 1 << 28 });
  let out = null; try { out = JSON.parse(run.stdout); } catch (e) { /* said below */ }
  if (ok(out && run.status === 0, `elect.js --json for ${y}: no answer. ${run.stderr.slice(0, 200)}`)) {
    const same = (a, b) => a.length === b.length && a.every((x, i) => x.rule === b[i].rule && x.kind === b[i].kind && x.what === b[i].what && Math.abs(Date.parse(b[i].start) - x.start) <= 1000 && Math.abs(Date.parse(b[i].end) - x.end) <= 1000);
    for (const s in res.strips) ok(same(res.strips[s], out.strips[s] || []), `elect.js --json for ${y}: its ${s} strip is not the engine's`);
    const keep = new Map(book); stretches(main, build(main.set, from, to, null, E.skyOfTable(out.sky)), from, to); book.clear(); for (const [k, x] of keep) book.set(k, x);   /* checked, not entered twice */
  }
}

/* ---------------- the tables ---------------- */
const all = [...book.values()], worst = (list) => Math.max(...list.map((x) => x.off)), cell = (list) => list.length ? `${list.length} ${clock(worst(list))}` : "-", share = (x) => x.off / (x.tol + 1);
const table = (title, heads, rows) => { const W = heads.map((h, i) => Math.max(h.length, ...rows.map((r) => r[i].length))); console.log(`\n${title}`); for (const r of [heads, ...rows]) console.log("  " + r.map((x, i) => i ? x.padStart(W[i]) : x.padEnd(W[0])).join("  ")); };
const perYear = (list) => YEARS.map((y) => cell(list.filter((x) => yearOf(x.ref) === y))), FIRST = ["sign changes, Moon", "sign changes, Sun and planets", "stations", "exact aspects of the Moon", "exact hard aspects with Mars, Saturn", "exact soft aspects with Venus, Jupiter", "conjunctions with the Sun", "eclipses"];
table("INSTANTS COMPARED, and the largest difference from Swiss Ephemeris. Last: the most that any one uses of its own tolerance", ["", ...YEARS.map(String), "all years", "of tolerance"],
  [...new Set([...FIRST, ...all.map((x) => x.kind)])].map((k) => [k, all.filter((x) => x.kind === k)]).filter(([, l]) => l.length).map(([k, l]) => [k, ...perYear(l), cell(l), `${Math.round(100 * Math.max(...l.map(share)))}%`]));
table("THE SAME, STRIP BY STRIP", ["", ...YEARS.map(String), "all years"], [...B, "Natal"].map((b) => { const l = all.filter((x) => x.body === b); return [b, ...perYear(l), cell(l)]; }));
table("THE GAP between the library and Swiss Ephemeris, arcseconds: the most seen (every 5 days), and what the tolerances assume", ["", ...YEARS.map(String)], B.map((b, i) => [b, ...YEARS.map((y) => `${seen[`${b} ${y}`].toFixed(1)} of ${F.gap.lon[y][i]}`)]));
if (tight) { console.log(`\nTHE ${tight} THAT USE MOST OF THEIR TOLERANCE`); for (const x of all.sort((a, b) => share(b) - share(a)).slice(0, tight)) console.log(`  ${Math.round(100 * share(x))}%  ${x.what}: ${apart(x.ref, x.mine, x.tol)}`); }

/* The settings are written out in the fixture, so a new default does not fail this test. It would leave the new number unchecked, though. */
const ofTheDay = new Set(E.RULES.filter((r) => r.of === "days").flatMap((r) => r.dials.map((d) => d.k))), has = (k, v) => typeof v === "string" || ofTheDay.has(k) || F.runs.some((r) => r.set[k] === v);
for (const [name, set] of [["the defaults", E.DEFAULTS], ...Object.values(E.SETS).map((s) => [`the set ${s.name}`, s.set])]) for (const [k, v] of Object.entries(set)) if (!has(k, v)) console.log(`NOTE ${k}=${v}, now in ${name}, is not covered here: add it to RUNS in elect-wide/tools/make_fixture.py`);

console.log(`\n${all.length} instants compared (${new Set(all.map((x) => `${x.body} ${x.ref}`)).size} different ones: an instant counts once for each kind of edge it decides). ${pass} checks passed, ${fail} failed.`);
process.exit(fail ? 1 : 0);
