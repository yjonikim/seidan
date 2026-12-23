#!/usr/bin/env node
/* seidan tests-cli.js — command-line robustness tests for chart.js, synastry.js,
   tree.js and blind.js (argument parsing, bad input, garbage in output).
   Standalone; run-tests.js covers the astrological known answers.

   node tests-cli.js                          regression assertions + seeded mini-fuzz (fast)
   node tests-cli.js --fuzz N [--seed S]      N random valid runs and N malformed runs per tool, with a report

   Synthetic birth data only. A run counts as clean when
     valid input   -> exit 0, nothing on stderr, output with no NaN / undefined / null /
                      [object Object] / Invalid Date / Infinity / 60-minute degrees
     invalid input -> exit nonzero, exactly one line on stderr, no stack trace, nothing on stdout */
"use strict";
const { spawn } = require("child_process");
const path = require("path");
const fs = require("fs");
const os = require("os");
const crypto = require("crypto");

const DIR = __dirname;
const TRACE = /^\s+at .+[(:]|node:internal|\b(Type|Reference|Range|Syntax)Error\b|Uncaught|Error: /m;
const GARBAGE = /\bNaN\b|undefined|\[object Object\]|Invalid Date|\bnull\b|Infinity|°60′|°60′/;

/* ---------------- process runner with a small pool ---------------- */
function run(args, opts) {
  return new Promise((resolve) => {
    const p = spawn(process.execPath, args, { cwd: (opts && opts.cwd) || DIR });
    let out = "", err = "";
    p.stdout.on("data", (d) => { out += d; });
    p.stderr.on("data", (d) => { err += d; });
    const timer = setTimeout(() => p.kill("SIGKILL"), 60e3);
    p.on("close", (code, sig) => { clearTimeout(timer); resolve({ code: sig ? 128 : code, out, err, args }); });
  });
}
async function pool(jobs, n) {
  const res = new Array(jobs.length); let next = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (next < jobs.length) { const i = next++; res[i] = await jobs[i](); } }));
  return res;
}
function judge(r, valid) {
  if (valid) {
    if (r.code !== 0) return `exit ${r.code} on valid input: ${r.err.trim().split("\n")[0]}`;
    if (r.err.trim()) return `stderr on valid input: ${r.err.trim().split("\n")[0]}`;
    if (!r.out.trim()) return "no output on valid input";
    const body = r.out.replace(/Placidus undefined at this latitude/g, "");   /* the polar note, not garbage */
    const g = GARBAGE.exec(body);
    if (g) { const line = body.split("\n").find(l => GARBAGE.test(l)); return `garbage "${g[0]}" in output: ${line.trim().slice(0, 160)}`; }
    return null;
  }
  if (r.code === 0) return "exit 0 on invalid input";
  if (TRACE.test(r.err)) return `stack trace on invalid input: ${r.err.trim().split("\n").slice(0, 3).join(" / ")}`;
  const lines = r.err.trim().split("\n");
  if (!r.err.trim() || lines.length !== 1) return `stderr is ${lines.length} lines, wanted one`;
  if (r.out.trim()) return "stdout not empty on invalid input";
  return null;
}

/* ---------------- seeded random generators (synthetic data) ---------------- */
function rng(seed) {
  let a = seed >>> 0;
  const f = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { f, int: (lo, hi) => lo + Math.floor(f() * (hi - lo + 1)), p: (x) => f() < x, pick: (arr) => arr[Math.floor(f() * arr.length)],
           shuffle: (arr) => { const b = arr.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(f() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; } };
}
const pad = (n) => String(n).padStart(2, "0");
const dim = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const OFFS = [-12, -11, -10, -9.5, -9, -8, -7, -6, -5, -4, -3.5, -3, -2, -1, 0, 1, 2, 3, 3.5, 4, 4.5, 5, 5.5, 5.75, 6, 6.5, 7, 8, 8.75, 9, 9.5, 10, 10.5, 11, 12, 12.75, 13, 14];
function fmtOff(R, h) {
  const sign = h < 0 ? "-" : R.p(0.8) ? "+" : "";
  const a = Math.abs(h);
  if (R.p(0.3)) return `${sign}${Math.floor(a)}:${pad(Math.round((a % 1) * 60))}`;
  return `${sign}${a}`;
}
function genDate(R, y0, y1) { const y = R.int(y0, y1), m = R.int(1, 12); return `${y}-${pad(m)}-${pad(R.int(1, dim(y, m)))}`; }
function genPerson(R, allowNoTime) {
  const date = genDate(R, 1900, 2035);
  const time = allowNoTime && R.p(0.2) ? "-" : `${pad(R.int(0, 23))}:${pad(R.int(0, 59))}`;
  const clock = R.pick(OFFS), std = Math.max(-12, R.pick([clock, clock, clock - 1, clock - 0.5]));
  const polar = R.p(0.3);
  let lat = (polar ? (R.p(0.5) ? 1 : -1) * (60 + R.f() * 29.99) : -89.99 + R.f() * 179.98).toFixed(R.int(0, 4));
  if (Math.abs(parseFloat(lat)) >= 90) lat = (parseFloat(lat) < 0 ? "-" : "") + "89.9";
  const lon = (-180 + R.f() * 360).toFixed(R.int(0, 4));
  return [date, time, fmtOff(R, clock), fmtOff(R, std), lat, lon, R.pick(["male", "female", "female", "male", "Female", "MALE"])];
}
const sub = (R, arr) => { const s = R.shuffle(arr).slice(0, R.int(1, arr.length)); return s; };

/* valid flag sets */
function chartValid(R) {
  const units = [];
  if (R.p(0.4)) units.push(["--only", sub(R, ["west", "bazi", "zwds", "jyotish", "timing", "western", "vedic"]).join(",")]);
  if (R.p(0.4)) units.push(["--asof", genDate(R, 1850, 2150)]);
  if (R.p(0.25)) units.push(["--transit", genDate(R, 1850, 2150)]);
  if (R.p(0.2)) units.push(["--return", String(R.int(1900, 2100))]);
  if (R.p(0.3)) units.push(R.p(0.4) ? ["--fly"] : ["--fly", genDate(R, 1850, 2150)]);
  if (R.p(0.3)) units.push(["--full"]);
  if (R.p(0.2)) units.push(["--std-time"]);
  if (R.p(0.15)) { units.push(["--mansion", String(R.int(1, 28))]); if (R.p(0.5)) units.push(["--days", String(R.int(1, 40))]); if (R.p(0.5)) units.push(["--tz", fmtOff(R, R.pick(OFFS))]); }
  if (R.p(0.15)) units.push(R.p(0.4) ? ["--daily"] : ["--daily", String(R.int(1, 40))]);
  if (R.p(0.15)) units.push(["--av", R.pick(["jhora", "alt"])]);
  if (R.p(0.15)) units.push(["--sb", sub(R, ["double", "raman-values", "modern-mean", "declination", "raman-war", "degree-moola", "equal-hora"]).join(",")]);
  return R.shuffle(units).flat();
}
const NAMES = ["P1", "Q2", "R3", "S4", "T5", "U6", "V7"];
function synValid(R) {
  const f = [];
  let nb = R.pick(NAMES);
  if (R.p(0.5)) { const na = R.pick(NAMES.filter(n => n !== nb)); f.push(["--self", genPerson(R, true).join(" ")]); if (R.p(0.7)) f.push(["--selfname", na]); else if (nb === "A") nb = "B"; }
  if (R.p(0.6)) f.push(["--name", nb]);
  if (R.p(0.4)) f.push(["--only", sub(R, ["west", "bazi", "zwds", "jyotish", "western", "vedic"]).join(",")]);
  return R.shuffle(f).flat();
}
function treeValid(R) {
  const f = [];
  if (R.p(0.5)) f.push(["--self", genPerson(R, false).join(" ")]);
  if (R.p(0.5)) f.push(["--name", R.pick(NAMES)]);
  if (R.p(0.4)) f.push(["--line"]);
  return R.shuffle(f).flat();
}

/* malformed inputs */
const BAD = {
  date: ["2023-02-30", "2021-02-29", "0000-01-01", "0099-06-15", "9999-12-31", "3000-01-01", "0999-12-31", "1582-10-10", "1500-06-15", "1900-13-01", "1900-00-10", "19000-01-01", "1988/08/18", "2026-1-5", "banana", ""],
  time: ["25:00", "12:60", "noon", "12", "-1:00", "", "12:00:00", "7:5"],
  off: ["abc", "+15", "-13", "+5:75", "5h", "", "++5", "NaN", "Infinity", "1e1", "+14.5"],
  lat: ["91", "-90", "90", "abc", "", "1e2", "NaN", "Infinity", "45N", "--5"],
  lon: ["181", "-180.5", "abc", "", "0x10", "1,5"],
  gender: ["m", "x", "", "femal", "other"],
};
function mutatePerson(R, p, allowNoTime) {
  const q = p.slice(), which = R.int(0, 6);
  const key = ["date", "time", "off", "off", "lat", "lon", "gender"][which];
  let pool = BAD[key];
  if (!allowNoTime && key === "time") pool = pool.concat(["-"]);
  q[which] = R.pick(pool);
  return q;
}
function chartBad(R) {
  const p = genPerson(R, false), f = chartValid(R);
  const m = R.int(0, 9);
  if (m <= 2) return mutatePerson(R, p, false).concat(f);
  if (m === 3) { const q = p.slice(); q.splice(R.int(0, 6), 1); return q.concat(f); }          /* missing positional */
  if (m === 4) return p.concat(["extra"], f);                                                   /* extra positional */
  if (m === 5) return p.concat(f, [R.pick(["--bogus", "--Full", "--only-west", "--", "--fly=2020-01-01"])]);
  if (m === 6) { const d = R.pick([["--full", "--full"], ["--asof", "2020-01-01", "--asof", "2020-01-02"], ["--fly", "--fly"], ["--only", "west", "--only", "bazi"]]); return p.concat(d); }
  if (m === 7) return p.concat(f.filter(x => !["--asof", "--transit", "--return", "--mansion", "--only", "--av", "--sb", "--days", "--tz"].includes(x) && !/^\d|^[a-z]/.test(x)), [R.pick(["--asof", "--transit", "--return", "--mansion", "--only", "--av", "--sb"])]);
  if (m === 8) return p.concat(R.pick([["--asof", "banana"], ["--asof", "2026-13-45"], ["--transit", "1-1-1"], ["--fly", "2026-02-30"], ["--return", "20x7"], ["--return", "0"],
    ["--return", "99999"], ["--mansion", "0"], ["--mansion", "29"], ["--mansion", "3", "--days", "-3"], ["--mansion", "3", "--days", "99999"], ["--mansion", "3", "--tz", "15"],
    ["--days", "5"], ["--tz", "+1"], ["--only", "foo"], ["--only", ","], ["--av", "x"], ["--sb", "x"], ["--sb", "double,"], ["--asof", "0000-01-01"], ["--fly", "nope"]]));
  return [];
}
function synBad(R) {
  const p = genPerson(R, true), m = R.int(0, 8);
  if (m <= 2) return mutatePerson(R, p, true).concat(synValid(R));
  if (m === 3) { const q = p.slice(); q.splice(R.int(0, 6), 1); return q; }
  if (m === 4) return p.concat(["--self", mutatePerson(R, genPerson(R, true), true).join(" ")]);
  if (m === 5) return p.concat(R.pick([["--self", "1990-01-01 12:00 0 0 10 10"], ["--name"], ["--only", "foo"], ["--selfname", "X"], ["--bogus"], ["--name", "X", "--name", "Y"], ["--self"], ["extra"]]));
  if (m === 6) return p.concat(["--name", "Z9", "--self", genPerson(R, true).join(" "), "--selfname", "Z9"]);
  if (m === 7) return p.concat(["--only"]);
  return [];
}
function treeBad(R) {
  const p = genPerson(R, true), m = R.int(0, 6);
  if (m <= 2) return mutatePerson(R, p, true).concat(treeValid(R));
  if (m === 3) { const q = p.slice(); q.splice(R.int(0, 6), 1); return q; }
  if (m === 4) return p.concat(["--self", mutatePerson(R, genPerson(R, false), false).join(" ")]);
  if (m === 5) { const s = genPerson(R, false); s[1] = "-"; return p.concat(["--self", s.join(" ")]); }
  return p.concat(R.pick([["--name"], ["--bogus"], ["--line", "--line"], ["--self"], ["extra"], ["--self", "1990-01-01"]]));
}
function keyLine(R, n) {
  const names = R.shuffle(["Ana", "Bo", "Cy", "Di", "Ed", "Fy", "Gu", "Hal", "Io", "Jo"]).slice(0, n);
  return "seidan-blind|" + names.map((nm, i) => `${String.fromCharCode(65 + i)}=${nm}`).join("|") + `|salt=${crypto.randomBytes(4).toString("hex")}`;
}
let TMP = null;
const tmp = () => TMP || (TMP = fs.mkdtempSync(path.join(os.tmpdir(), "seidan-cli-")));
function rosterFile(R, entries) { const f = path.join(tmp(), `roster-${R.int(0, 1e9)}.json`); fs.writeFileSync(f, JSON.stringify(entries)); return f; }
function rosterEntry(R, i) { const p = genPerson(R, false); return { name: `Chart${i}`, date: p[0], time: p[1], clockoff: parseFloat(p[2].replace(/:(\d+)/, (_, mm) => "." + String(mm / 60).slice(2))), stdoff: 0, lat: +p[4], lon: +p[5], gender: p[6].toLowerCase() }; }
function blindValid(R, allowPack) {
  const m = R.int(0, allowPack ? 3 : 2);
  if (m === 0) return ["odds", String(R.int(1, 26))];
  if (m === 1) { const n = R.int(1, 8), line = keyLine(R, n), names = line.split("|").slice(1, -1).map(x => x.split("=")[1]);
    const g = R.shuffle(names).map((nm, i) => `${String.fromCharCode(65 + i)}=${R.p(0.2) ? "nobody" : nm}`).join(",");
    return ["score", line, g].concat(R.p(0.4) ? ["--commit", crypto.createHash("sha256").update(line).digest("hex")] : []); }
  if (m === 2) { const line = keyLine(R, R.int(1, 6)); return ["verify", line, crypto.createHash("sha256").update(line).digest("hex")]; }
  const n = R.int(3, 4), f = rosterFile(R, Array.from({ length: n }, (_, i) => rosterEntry(R, i)));
  return ["pack", f, "--out", path.join(tmp(), `out-${R.int(0, 1e9)}`)];
}
function blindBad(R) {
  const line = keyLine(R, 3), h = crypto.createHash("sha256").update(line).digest("hex");
  const notJson = path.join(tmp(), "not.json"); fs.writeFileSync(notJson, "{nope");
  return R.pick([[], ["frobnicate"], ["odds"], ["odds", "0"], ["odds", "27"], ["odds", "5x"], ["odds", "5", "6"], ["score"], ["score", "notakey"],
    ["score", "seidan-blind|salt=1"], ["score", "seidan-blind|A=|salt=1"], ["score", "seidan-blind|B=x|salt=1"], ["score", "seidan-blind|A=x|A=y|salt=1"],
    ["score", line, "A=Ana", "--commit"], ["score", line, "A=Ana", "--commit", "xyz"], ["score", notJson, "A=x"], ["verify", line], ["verify", line, "nothex"],
    ["verify", "notreveal", h], ["verify", line, h, "extra"], ["pack"], ["pack", path.join(tmp(), "missing.json")], ["pack", notJson],
    ["pack", rosterFile(R, [rosterEntry(R, 1), rosterEntry(R, 2)])], ["pack", rosterFile(R, [rosterEntry(R, 1), rosterEntry(R, 2), Object.assign(rosterEntry(R, 3), { date: "2023-02-30" })])],
    ["pack", rosterFile(R, [rosterEntry(R, 1), rosterEntry(R, 1), rosterEntry(R, 2)])], ["pack", rosterFile(R, { a: 1 })], ["pack", rosterFile(R, [rosterEntry(R, 1), rosterEntry(R, 2), rosterEntry(R, 3)]), "--out"],
    ["--selftest", "extra"], ["odds", "3", "--bogus"]]);
}
const TOOLS = {
  "chart.js": { valid: (R) => genPerson(R, false).concat(chartValid(R)), bad: chartBad },
  "synastry.js": { valid: (R) => genPerson(R, true).concat(synValid(R)), bad: synBad },
  "tree.js": { valid: (R) => genPerson(R, true).concat(treeValid(R)), bad: treeBad },
  "blind.js": { valid: (R, i) => blindValid(R, i % 15 === 0), bad: blindBad },
};
async function fuzz(nPerTool, seed, verbose) {
  const R = rng(seed), jobs = [], meta = [];
  for (const [tool, g] of Object.entries(TOOLS)) for (let i = 0; i < nPerTool; i++) for (const valid of [true, false]) {
    const args = valid ? g.valid(R, i) : g.bad(R);
    meta.push({ tool, valid, args });
    jobs.push(() => run([path.join(DIR, tool), ...args]));
  }
  const res = await pool(jobs, Math.max(2, os.cpus().length));
  const stats = {}, fails = [];
  res.forEach((r, i) => { const m = meta[i], s = stats[m.tool] || (stats[m.tool] = { valid: 0, invalid: 0, fail: 0 });
    s[m.valid ? "valid" : "invalid"]++;
    const why = judge(r, m.valid); if (why) { s.fail++; fails.push({ ...m, why }); } });
  if (verbose) {
    for (const [t, s] of Object.entries(stats)) console.log(`fuzz ${t.padEnd(12)} valid ${s.valid}  malformed ${s.invalid}  failures ${s.fail}`);
    for (const f of fails.slice(0, 60)) console.log(`FAIL ${f.tool} ${f.valid ? "valid" : "malformed"}: ${f.why}\n     node ${f.tool} ${f.args.map(a => /[\s|"]|^$/.test(a) ? JSON.stringify(a) : a).join(" ")}`);
  }
  return { stats, fails };
}

/* ---------------- deterministic regressions ---------------- */
let pass = 0, failed = 0;
function ok(label, cond, extra) { if (cond) { pass++; console.log("ok —", label); } else { failed++; console.log("FAIL —", label + (extra ? `\n   ${extra}` : "")); } }
const C = ["1991-05-07", "06:30", "+2", "+1", "48.5", "9.1", "female"];          /* synthetic charts */
const C2 = ["1979-11-23", "23:10", "-5", "-5", "41.2", "-80.4", "male"];
const FUT = ["2030-03-14", "12:00", "0", "0", "51.5", "-0.1", "male"];
async function regressions() {
  const chart = (...a) => run([path.join(DIR, "chart.js"), ...a]);
  const bad = async (label, p) => { const r = await p; ok(label, !judge(r, false), judge(r, false) || ""); return r; };
  const good = async (label, p) => { const r = await p; ok(label, !judge(r, true), judge(r, true) || ""); return r; };

  /* bug 1: --fly swallowed the next token */
  let r = await good("1 --fly --full: bare --fly is not given --full as its date", chart(...C, "--fly", "--full", "--asof", "2024-06-01"));
  ok("1 bare --fly uses the --asof date", /FLYING 四化 for 2024-06-01/.test(r.out) && /杂曜/.test(r.out));
  r = await good("1 bare --fly at the end of the arguments", chart(...C, "--only", "west", "--asof", "2024-06-01", "--fly"));
  ok("1 bare --fly adds zwds under --only", /=== ZWDS/.test(r.out) && /FLYING 四化 for 2024-06-01/.test(r.out));
  r = await good("1 bare --fly with no --asof = today", chart(...C, "--only", "zwds", "--fly"));
  { const t = new Date(); const s = `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`;
    ok("1 bare --fly prints today's local date", r.out.includes(`FLYING 四化 for ${s}`), r.out.split("\n").find(l => /FLYING/.test(l))); }
  r = await chart(...C, "--fly", "2024-06-01", "--only", "zwds");
  ok("1 --fly DATE still works", r.code === 0 && /FLYING 四化 for 2024-06-01/.test(r.out) && /^Daily 流日 /m.test(r.out));
  await bad("1 --fly banana: one-line error", chart(...C, "--fly", "banana"));
  await bad("1 --fly 2026-02-30: one-line error", chart(...C, "--fly", "2026-02-30"));

  /* bug 2: flying 四化 outside the chart's lifetime */
  r = await good("2 --fly before birth does not crash", chart(...C, "--only", "zwds", "--fly", "1950-01-01"));
  ok("2 before birth: decadal row says none in effect", /^Decadal 大限: none in effect \(1950-01-01 is before birth\)/m.test(r.out) && /^Yearly 流年 /m.test(r.out));
  r = await good("2 --fly past the last 大限 does not crash", chart(...C, "--only", "zwds", "--fly", "2200-01-01"));
  ok("2 past the last 大限: decadal row says none in effect", /^Decadal 大限: none in effect \(2200-01-01 is past the last 大限\)/m.test(r.out));
  r = await good("2 --fly the day before birth", chart(...C, "--only", "zwds", "--fly", "1991-05-06"));
  ok("2 day before birth: decadal none in effect", /^Decadal 大限: none in effect/m.test(r.out));

  /* bug 3: --asof / --transit with missing or fake dates */
  for (const a of [["--asof", "banana"], ["--asof", "2026-13-45"], ["--asof"], ["--transit"], ["--transit", "banana"], ["--transit", "2025-02-29"],
                   ["--asof", "--full"], ["--transit", "--only", "west"], ["--asof", "0000-01-01"]])
    await bad(`3 ${a.join(" ")}: one-line error, nonzero exit`, chart(...C, ...a));
  r = await chart(...C, "--asof", "banana");
  ok("3 error message names --asof", /^--asof/.test(r.err));
  await good("3 valid --asof and --transit still run", chart(...C, "--asof", "2024-02-29", "--transit", "2024-02-29", "--only", "west"));

  /* bug 4: born after today / after --asof */
  r = await good("4 chart born after today runs clean", chart(...FUT, "--only", "west,timing"));
  ok("4 west: not born yet, profection from birth", /^Profection age 0 from birth \(not born yet as of today\): /m.test(r.out) && !/Profection age -/.test(r.out));
  ok("4 timing: not born yet header and no firdaria", /=== TIMING \(today, not born yet\) ===/.test(r.out) && /Firdaria, progressions, solar arc: not born yet/.test(r.out));
  ok("4 profections listed from birth with no current mark", /listed from birth\):\n  age  0 \(from 2030-03-14\): 1st house/.test(r.out) && !/age -\d/.test(r.out) && !/◀/.test(r.out.split("Annual profections")[1]));
  r = await good("4 --asof before birth", chart(...C, "--asof", "1980-01-01"));
  ok("4 --asof before birth: not born yet", /not born yet as of 1980-01-01/.test(r.out) && !/age -\d/.test(r.out));
  r = await good("4 --asof on the birthday is age 0, not unborn", chart(...C, "--asof", "1991-05-07", "--only", "west"));
  ok("4 --asof on the birthday prints age 0", /^Profection age 0: /m.test(r.out));

  /* further chart.js parsing bugs found by the fuzzer */
  await bad("5 unknown option is an error, not ignored", chart(...C, "--bogus"));
  await bad("5 repeated option is an error", chart(...C, "--full", "--full"));
  await bad("5 extra positional argument is an error", chart(...C, "extra"));
  await bad("6 --av bad value errors even when jyotish is not printed", chart(...C, "--only", "west", "--av", "nope"));
  r = await chart(...C, "--sb", "nope");
  ok("6 --sb bad value errors before any output", r.code !== 0 && r.out === "" && r.err.trim().split("\n").length === 1);
  await bad("7 --mansion 3x is rejected (parseInt accepted it)", chart(...C, "--mansion", "3x"));
  await bad("7 --return 2027abc is rejected", chart(...C, "--return", "2027abc"));
  await bad("7 --days without --mansion is an error", chart(...C, "--days", "5"));
  await bad("7 --days abc is rejected (was silently 60)", chart(...C, "--mansion", "3", "--days", "abc"));
  await bad("7 --days 1e9 is rejected (would hang)", chart(...C, "--mansion", "3", "--days", "1000000000"));
  await bad("7 --tz abc is rejected (was silently UT)", chart(...C, "--mansion", "3", "--tz", "abc"));
  /* --daily [N]: BaZi day by day (known answers by hand: 2026-12-22 is a 庚午 day in a 庚子 month of a 丙午 year) */
  await bad("9 --daily 0 is rejected", chart(...C, "--daily", "0"));
  await bad("9 --daily 367 is rejected", chart(...C, "--daily", "367"));
  await bad("9 --daily abc is rejected", chart(...C, "--daily", "abc"));
  r = await good("9 bare --daily runs", chart(...C, "--only", "west", "--asof", "2026-12-22", "--daily"));
  ok("9 bare --daily prints 14 days even under --only west", (r.out.match(/^\d{4}-\d\d-\d\d [A-Z][a-z]{2}  /gm) || []).length === 14 && /BAZI DAY BY DAY \(14 days from 2026-12-22/.test(r.out));
  ok("9 --daily first day is 庚午 Tue, a month-breaker (午 clashes 子)", /^2026-12-22 Tue  庚午 /m.test(r.out) && /2026-12-22 Tue[^]*?month 庚子: branches clash[^]*?月破[^]*?2026-12-23 Wed  辛未/.test(r.out));
  ok("9 --daily 2026-12-28 丙子 is a year-breaker (子 clashes 午), 12-24 is not", /2026-12-28 Mon  丙子[^]*?歲破[^]*?2026-12-29/.test(r.out) && !/2026-12-24 Thu[^]*?歲破[^]*?2026-12-25 Fri/.test(r.out));
  ok("9 --daily month line changes at 小寒 (2027-01-05 → 辛丑)", /Month 辛丑 [^\n]*\n2027-01-0[56] /.test((await chart(...C, "--only", "bazi", "--asof", "2027-01-03", "--daily", "5")).out));
  r = await good("9 --daily 1 with --gloss runs", chart(...C, "--only", "bazi", "--asof", "2026-12-22", "--daily", "1", "--gloss"));
  ok("9 --daily 1 prints one day, glossed", (r.out.match(/^\d{4}-\d\d-\d\d [A-Z][a-z]{2}  /gm) || []).length === 1 && /庚午 Geng-Horse/.test(r.out) && /\(1 day from/.test(r.out));
  /* --daily and the natal chart must name the same day and month. The row of a date is what a chart cast at that place, on that date, at noon on
     the chart clock prints; a birth shortly before midnight belongs to its chart-clock date. Invented charts; the day pillars named in the table are
     also what sxtwl and a plain day count give. */
  { const ROW = /^(\d{4}-\d\d-\d\d) [A-Z][a-z]{2}  (\S\S)/;
    const daily = async (c, from, n, ...more) => {
      const q = await good(`9 --daily ${n || "bare"} from ${from}, birth ${c[0]} ${c[1]} at ${c[5]}${more.length ? " " + more.join(" ") : ""} runs`, chart(...c, "--only", "bazi", "--asof", from, "--daily", ...(n ? [String(n)] : []), ...more));
      const rows = []; let f = null;
      for (const l of q.out.split("=== BAZI DAY BY DAY")[1].split("\n")) { const m = l.match(/^Month (\S\S) \u00B7 Year (\S\S)/), d = l.match(ROW); if (m) f = m; if (d) rows.push({ ymd: d[1], day: d[2], month: f[1], year: f[2] }); }
      return { rows, natal: (q.out.match(/^Year (\S\S)  Month (\S\S)  Day (\S\S)  Hour (\S\S)/m) || []).slice(1) };
    };
    const CNE = require("./core-chinese.js"), CWE = require("./core-west.js");
    const hours = (x) => /:/.test(x) ? Math.sign(parseFloat(x) || 1) * (Math.abs(parseInt(x, 10)) + x.split(":")[1] / 60) : parseFloat(x);
    /* what a natal chart says at a wall-clock time and place, by the natal engine */
    const natalAt = (c, date, time, useSolar) => {
      const place = { lat: +c[4], lon: +c[5], clockoff: hours(c[2]), stdoff: hours(c[3]), useSolar }, ut = CWE.utDate({ date, time, clockoff: hours(c[2]) });
      const ct = CNE.chineseTime(Object.assign({ ut }, place)); return { ct, p: CNE.pillars({ ct, utMs: ut.getTime() }) };
    };
    const ymdOf = (ct) => `${ct.y}-${String(ct.m).padStart(2, "0")}-${String(ct.d).padStart(2, "0")}`;
    const PLACES = [
      ["ordinary, London", ["1995-06-14", "10:00", "+1", "+0", "51.5", "0", "female"], "1995-06-14", "丙子"],
      ["23:30, New York (solar 23:23)", ["1990-03-10", "23:30", "-5", "-5", "40.7", "-74", "female"], "1990-03-10", "甲戌"],
      ["23:50 by the clock, past solar midnight, Tokyo", ["1992-11-03", "23:50", "+9", "+9", "35.7", "139.7", "male"], "1992-11-04", "甲申"],
      ["00:20 by the clock, before solar midnight, Apia", ["2015-05-10", "00:20", "+13", "+13", "-13.8", "-171.9", "female"], "2015-05-09", "乙酉"],
      ["noon, Apia", ["2015-05-10", "12:00", "+13", "+13", "-13.8", "-171.9", "female"], "2015-05-10", "丙戌"],
      ["23:55, Kiritimati (solar 23:26)", ["2006-04-18", "23:55", "+14", "+14", "1.9", "-157.4", "male"], "2006-04-18", "丁丑"],
    ];
    for (const [what, c, own, day] of PLACES) {
      const { rows, natal } = await daily(c, own, 1);
      ok(`9 --daily 1, ${what}: the row of ${own} and the natal day are both ${day}`, rows.length === 1 && rows[0].ymd === own && rows[0].day === day && natal[2] === day, JSON.stringify([rows, natal]));
      ok(`9 --daily, ${what}: the chart clock's date is ${own}`, ymdOf(natalAt(c, c[0], c[1], true).ct) === own);
    }
    /* each row against natal charts cast there that day. Wall-clock noon is within about an hour and a half of solar noon at these places, so a term in between would show; none falls there in these spans */
    for (const [what, c, from, n, solar] of [["London", PLACES[0][1], "2027-01-01", 90, true], ["New York", PLACES[1][1], "2027-01-01", 90, true], ["Apia", PLACES[3][1], "2027-01-01", 90, true],
      ["Kiritimati", PLACES[5][1], "2027-01-01", 90, true], ["New York, --std-time", PLACES[1][1], "2027-01-01", 90, false]]) {
      const { rows } = await daily(c, from, n, ...(solar ? [] : ["--std-time"]));
      const off = rows.filter((x) => { const { ct, p } = natalAt(c, x.ymd, "12:00", solar); return ymdOf(ct) !== x.ymd || p.day !== x.day || p.month !== x.month || p.year !== x.year; });
      ok(`9 --daily ${n}, ${what}: every row has the day, month and year of a birth there at noon`, rows.length === n && !off.length, JSON.stringify(off.slice(0, 3)));
    }
    /* 立春 2027 is 2027-02-04 01:46 UT (Swiss Ephemeris): noon of 4 February is after it in London, New York and Apia (noon there = 23:27 UT of the 3rd) is before it */
    const turn = (rows, k) => rows.filter((x, i) => i && x[k] !== rows[i - 1][k]).map((x) => `${x.ymd} ${rows[rows.indexOf(x) - 1][k]}>${x[k]}`).join();
    for (const [what, c, date] of [["London", PLACES[0][1], "2027-02-04"], ["New York", PLACES[1][1], "2027-02-04"], ["Apia", PLACES[3][1], "2027-02-05"]]) {
      const { rows } = await daily(c, "2027-02-01", 14);
      ok(`9 --daily across 立春, ${what}: year and month turn together on ${date}`, turn(rows, "year") === `${date} 丙午>丁未` && turn(rows, "month") === `${date} 辛丑>壬寅`, turn(rows, "year") + " / " + turn(rows, "month"));
      ok(`9 --daily across the lunar new year (6 February 2027), ${what}: nothing turns there`, rows.find((x) => x.ymd === "2027-02-06").year === "丁未" && rows.find((x) => x.ymd === "2027-02-06").month === rows.find((x) => x.ymd === "2027-02-05").month);
    }
    { const { rows } = await daily(PLACES[0][1], "2026-11-01", 45);   /* lunar months begin on 9 November and 9 December 2026; the terms are 立冬 7 November and 大雪 7 December */
      ok("9 --daily across two lunar-month starts: the month turns at the solar terms only", turn(rows, "month") === "2026-11-07 戊戌>己亥,2026-12-07 己亥>庚子", turn(rows, "month")); }
    { const { rows } = await daily(PLACES[1][1], "2027-06-01", 366), S10 = "甲乙丙丁戊己庚辛壬癸", B12 = "子丑寅卯辰巳午未申酉戌亥";
      const seq = rows.every((x, i) => !i || (S10[(S10.indexOf(rows[i - 1].day[0]) + 1) % 10] + B12[(B12.indexOf(rows[i - 1].day[1]) + 1) % 12] === x.day && Date.parse(x.ymd) - Date.parse(rows[i - 1].ymd) === 864e5));
      ok("9 --daily 366: 366 days on end, over 29 February, the sixty-day cycle unbroken", rows.length === 366 && rows[365].ymd === "2028-05-31" && rows.some((x) => x.ymd === "2028-02-29") && seq, rows.length + " " + (rows[365] || {}).ymd); }
    for (const v of ["-1", "3.5", "1e2", "14x", "", "9999"]) await bad(`9 --daily "${v}" is rejected`, chart(...C, "--daily", v));
    ok("9 without --daily nothing of it prints", !/DAY BY DAY/.test((await chart(...C, "--only", "bazi")).out));
  }
  await bad("8 DATE year 0001 is rejected (Date.UTC read it as 1901)", chart("0001-05-07", ...C.slice(1)));
  await bad("8 DATE 1582-10-10 is rejected (lunar-javascript threw: not a day in its calendar)", chart("1582-10-10", ...C.slice(1)));
  await bad("8 DATE 1500-06-15 is rejected (BaZi read it as Julian, Western as Gregorian)", chart("1500-06-15", ...C.slice(1)));
  await bad("8 --asof 1582-10-10 is rejected (crashed in Lunar.fromDate)", chart(...C, "--asof", "1582-10-10"));
  await good("8 DATE 1583-01-01 (first supported day) runs", chart("1583-01-01", "00:05", "+12", "+12", "45", "179", "female", "--only", "bazi,zwds"));
  await bad("8 DATE Feb 30 is rejected (rolled into March)", chart("1991-02-30", ...C.slice(1)));
  await bad("8 TIME 25:00 is rejected (rolled into the next day)", chart(C[0], "25:00", ...C.slice(2)));
  await bad("8 LAT 95 is rejected (crashed in astronomy-engine after partial output)", chart(...C.slice(0, 4), "95", ...C.slice(5)));
  await bad("8 LAT 90 is rejected (Ascendant undefined at the pole)", chart(...C.slice(0, 4), "90", ...C.slice(5)));
  await bad("8 LON abc is rejected (crashed in astronomy-engine after partial output)", chart(...C.slice(0, 5), "abc", C[6]));
  await bad("8 CLOCK_OFF +15 is rejected", chart(C[0], C[1], "+15", ...C.slice(3)));
  await bad("8 GENDER other than male/female is rejected", chart(...C.slice(0, 6), "x"));
  await bad("8 missing positional gives usage on one line", chart(...C.slice(0, 6)));
  { const a = await chart("1991-05-07", "06:30", "+5:30", "+5:30", "48.5", "9.1", "female", "--only", "west");
    const b = await chart("1991-05-07", "06:30", "+5.5", "+5.5", "48.5", "9.1", "female", "--only", "west");
    ok("9 offset +5:30 means +5.5 (parseFloat read it as +5)", a.code === 0 && a.out === b.out); }
  r = await good("10 polar latitude: Placidus degrades with a note", chart("1985-12-21", "12:00", "+1", "+1", "78.2", "15.6", "male", "--only", "west"));
  ok("10 polar note printed", /Placidus undefined at this latitude/.test(r.out) && /P\?/.test(r.out));
  r = await good("10 near-polar sunrise after birth: planetary hour degrades (was 'undefined', '0 min')", chart("1921-12-14", "02:36", "+5", "4.5", "67.6", "-151.4", "female", "--only", "west"));
  ok("10 planetary hour: a real hour (backward sunrise search) or the unavailable note", /^Planetary hour: unavailable at this latitude\/date/m.test(r.out) || /planetary hour: \w+ \((day|night) hour ([1-9]|1[0-2]) of 12, each [1-9]\d* min/.test(r.out));
  r = await good("11 minutes never print as 60′ (was 'Nemesis 27°60′ Aquarius')", chart("2030-01-01", "12:00", "0", "0", "50.45", "0", "male", "--only", "west", "--asof", "2031-01-01"));
  /* latitude moved from 51.5 to 50.45 when the angles went to the true obliquity of date: the lot is 25°59.54′ here (was 27°59.6′ at 51.5 with the J2000 value) */
  ok("11 25°59.54′ truncates to 25°59′ (never 25°60′, never carried to 26°00′)", /Nemesis 25°59′ Aquarius/.test(r.out));

  /* synastry.js */
  const syn = (...a) => run([path.join(DIR, "synastry.js"), ...a]);
  const S = ["--self", C.join(" "), "--selfname", "P1"];
  await good("12 synastry valid run with --self", syn(...C2, "--name", "Q2", ...S));
  await good("12 synastry unknown birth time", syn(C2[0], "-", ...C2.slice(2), "--name", "Q2", ...S));
  await bad("12 synastry unknown option was read as a positional", syn(...C2, "--bogus", ...S));
  await bad("12 synastry --self with six fields", syn(...C2, "--self", C.slice(0, 6).join(" ")));
  await bad("12 synastry --self with a bad latitude", syn(...C2, "--self", [...C.slice(0, 4), "123", ...C.slice(5)].join(" ")));
  await bad("12 synastry --name with no value", syn(...C2, ...S, "--name"));
  await bad("12 synastry LON abc", syn(...C2.slice(0, 5), "abc", C2[6], ...S));
  await bad("13 synastry same name on both charts (jyotish table collided)", syn(...C2, "--name", "Z9", "--self", C.join(" "), "--selfname", "Z9"));
  await bad("13 synastry --selfname without --self", syn(...C2, "--selfname", "X"));

  /* tree.js */
  const tree = (...a) => run([path.join(DIR, "tree.js"), ...a]);
  await good("14 tree valid run with --self", tree(...C2, "--name", "Q2", "--self", C.join(" ")));
  r = await good("14 tree polar subject: no 'nullth' houses", tree(...C2, "--self", "1985-12-21 12:00 +1 +1 78.2 15.6 female"));
  ok("14 tree polar subject prints a Porphyry house, not n/a", /\d(st|nd|rd|th) Porphyry/.test(r.out) && !/n\/a/.test(r.out));
  await bad("14 tree --self with unknown time (screen needs her houses)", tree(...C2, "--self", [C[0], "-", ...C.slice(2)].join(" ")));
  await bad("14 tree bad --self crashed before the usage check", tree(...C2, "--self", "garbage"));
  await bad("14 tree unknown option", tree(...C2, "--bogus"));
  await bad("14 tree TIME 7pm", tree(C2[0], "7pm", ...C2.slice(2)));

  /* blind.js */
  const blind = (...a) => run([path.join(DIR, "blind.js"), ...a]);
  const line = "seidan-blind|A=Ana|B=Bo|C=Cy|salt=00ff", h = crypto.createHash("sha256").update(line).digest("hex");
  await good("15 blind score", blind("score", line, "A=Ana,B=Cy,C=Bo", "--commit", h));
  await bad("15 blind verify with no hash is a usage error (was a MISMATCH verdict)", blind("verify", line));
  await bad("15 blind odds 5x was read as 5", blind("odds", "5x"));
  await bad("15 blind score with an empty key", blind("score", "seidan-blind|salt=1", "A=x"));
  await bad("15 blind score with a bare --commit", blind("score", line, "A=Ana", "--commit"));
  { const f = path.join(tmp(), "bad-roster.json");
    fs.writeFileSync(f, JSON.stringify([{ name: "One", date: "1990-01-01", time: "10:00", clockoff: 1, stdoff: 1, lat: 50, lon: 10, gender: "male" },
      { name: "Two", date: "1990-02-30", time: "10:00", clockoff: 1, stdoff: 1, lat: 50, lon: 10, gender: "male" },
      { name: "Three", date: "1990-03-01", time: "10:00", clockoff: 1, stdoff: 1, lat: 50, lon: 10, gender: "female" }]));
    r = await bad("16 blind pack with a bad roster entry: one line, names the entry", blind("pack", f, "--out", path.join(tmp(), "o1")));
    ok("16 message names the entry", /roster entry "Two"/.test(r.err)); }
  { const f = path.join(tmp(), "str-roster.json");
    fs.writeFileSync(f, JSON.stringify([{ name: "One", date: "1990-01-01", time: "10:00", clockoff: "+9", stdoff: "9", lat: "35", lon: "139", gender: "male" },
      { name: "Two", date: "1991-01-01", time: "11:00", clockoff: -5, stdoff: -5, lat: 40, lon: -74, gender: "female" },
      { name: "Three", date: "1992-03-01", time: "12:00", clockoff: "+5:30", stdoff: 5.5, lat: 19, lon: 72.8, gender: "female" }]));
    r = await good("16 blind pack accepts offsets written as strings (\"+9\" became \"++9\")", blind("pack", f, "--out", path.join(tmp(), "o2")));
    ok("16 packet written", fs.existsSync(path.join(tmp(), "o2", "blind-packet.txt"))); }
}

(async () => {
  const argv = process.argv.slice(2), fi = argv.indexOf("--fuzz");
  if (fi > -1) {
    const n = parseInt(argv[fi + 1], 10) || 200, si = argv.indexOf("--seed"), seed = si > -1 ? parseInt(argv[si + 1], 10) : Date.now() % 1e9;
    console.log(`fuzz: ${n} valid + ${n} malformed runs per tool, seed ${seed}`);
    const { fails } = await fuzz(n, seed, true);
    if (TMP) fs.rmSync(TMP, { recursive: true, force: true });
    process.exit(fails.length ? 1 : 0);
  }
  await regressions();
  const { stats, fails } = await fuzz(8, 20261209, false);    /* 8 valid + 8 malformed per tool = 64 runs, fixed seed */
  const total = Object.values(stats).reduce((a, s) => a + s.valid + s.invalid, 0);
  ok(`seeded mini-fuzz: ${total} runs, no crashes or garbage`, !fails.length, fails.slice(0, 5).map(f => `${f.tool} ${f.valid ? "valid" : "malformed"}: ${f.why} :: ${f.args.join(" ")}`).join("\n   "));
  if (TMP) fs.rmSync(TMP, { recursive: true, force: true });
  console.log(`\n${pass} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
