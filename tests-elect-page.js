#!/usr/bin/env node
/* Checks of the strike calendar page without a browser. Run: node tests-elect-page.js (nothing to install)
   elect-app.js keeps everything that is not DOM in plain functions and exports them under Node. This file
   drives those the way the page does and compares them with elect.js for the same settings: every stretch,
   the CSV, the chips, the day letters and the finder's lines (against the printed output of the command).
   It also reads elect.html: the libraries it loads, and that it ships with no chart and no place.
   Not covered here: layout, taps and storage, which need a real browser. All data is invented. */
"use strict";
const fs = require("fs"), path = require("path");
const { execFileSync } = require("child_process");
const DIR = __dirname, { A, VERSIONS } = require("./libs.js");
const E = require("./core-elect.js"), X = require("./extras.js"), CLI = require("./elect.js"), P = require("./elect-app.js");

let pass = 0, fail = 0;
const ok = (label, cond, info) => { if (cond) { pass++; console.log("ok —", label); } else { fail++; console.log("FAIL —", label, info !== undefined ? "\n     " + JSON.stringify(info).slice(0, 600) : ""); } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const HTML = fs.readFileSync(path.join(DIR, "elect.html"), "utf8"), SRC = fs.readFileSync(path.join(DIR, "elect-app.js"), "utf8");

/* ---------- the page file ---------- */
{
  const tags = [...HTML.matchAll(/<script src="([^"?]+)(?:\?v=([^"]+))?"/g)].map((m) => [m[1], m[2]]), names = tags.map((t) => t[0]);
  ok("elect.html loads the vendored astronomy library, tagged with the version libs.js says", same(tags[0], ["astronomy.browser.min.js", VERSIONS["astronomy.browser.min.js"]]), tags[0]);
  ok("then extras.js, core-west.js, core-elect.js, elect-app.js, each with a ?v= number", same(names.slice(1), ["extras.js", "core-west.js", "core-elect.js", "elect-app.js"]) && tags.every((t) => t[1]), tags);
  ok("no script or style comes from another host except the font index.html also asks for", [...HTML.matchAll(/(?:src|href)="(https?:[^"]+)"/g)].every((m) => /^https:\/\/fonts\.googleapis\.com/.test(m[1])));
  const inputs = [...HTML.matchAll(/<input\b[^>]*>/g)].map((m) => m[0]);
  ok("the page ships with no chart, no place and no dates filled in", inputs.length > 15 && inputs.every((i) => !/\svalue=/.test(i)), inputs.filter((i) => /\svalue=/.test(i)));
  const keys = [...SRC.matchAll(/"(calculador\.[^"]+)"/g)].map((m) => m[1]);
  ok("storage keys are calculador.elect.*, plus the main site's charts", same([...new Set(keys)].sort(), ["calculador.elect.natal.v1", "calculador.elect.sets.v1", "calculador.elect.v1", "calculador.profiles.v1"]), keys);
  ok("the main site's saved charts are only read", !/write\(KEY_PROFILES/.test(SRC) && (SRC.match(/KEY_PROFILES/g) || []).length === 3 && (SRC.match(/localStorage\.(setItem|removeItem)/g) || []).length === 2);
}

/* ---------- the same run as elect.js, for three months and three sets of rules ---------- */
const NY = E.zone("America/New_York"), sky = E.skyOf(A), FROM = "2027-03-01", TO = "2027-05-31";
const made = { date: "2001-02-03", time: "04:05", clockoff: 0, stdoff: 0, lat: 10, lon: 20, gender: "female" }, natal = E.natalPoints(A, made);
const RUNS = [["common", {}, E.PURPOSES.money, null], ["strict", E.SETS.strict.set, E.PURPOSES.writing, null],
  ["everything on, with an invented natal chart", { station: "shade", beams: "shade", encl: "strike", enclBen: true, bounds: "shade", star: "shade", sup: "mark", mDetr: "shade", mVia: "strike", mSlow: "shade", mEcl: "strike", voidBy: "orb" }, ["Moon", "Venus", "Natal"], natal]];
const C = {};
for (const [name, set, pool, nat] of RUNS) {
  const rules = { ...E.DEFAULTS, ...set }, c = C[name] = P.compute({ sky, from: FROM, to: TO, tz: "America/New_York", rules, pool, natal: nat });
  const ref = CLI.run({ from: FROM, to: TO, z: NY, rules, name, pool, natal: nat });
  ok(`${name}: every stretch on every strip is the one elect.js has`, same(c.res.strips, ref.res.strips));
  ok(`${name}: the CSV is the file elect.js --csv writes`, P.toCsv(c) === CLI.toCsv(ref));
  ok(`${name}: the chips read as elect.js prints the rules`, same(P.chips(rules, nat).map((x) => x.text), CLI.chips(rules, nat)));
  const M = P.months(c), cells = (s) => M.flatMap((m) => m.rows.find((r) => r.strip === s).cells);
  ok(`${name}: three months, a cell for every day of every strip, with the letter days() gives`, M.length === 3 && [...Object.keys(c.res.strips), "Pool"].every((s) => cells(s).length === 92 && cells(s).every((x, i) => x.date === ref.dayList[i].date && x.code === ref.dayList[i].strips[s].code)));
  const T = c.T.Moon, day = c.dayList[20], segs = P.segments(T, day, {});
  ok(`${name}: the pieces under a cell cover the day exactly and follow the engine's tiers`, Math.abs(segs.reduce((s, x) => s + x[1] - x[0], 0) - 1) < 1e-9 && segs.every((x) => { const mid = day.start + (x[0] + x[1]) / 2 * (day.end - day.start); return T.find((t) => t.start <= mid && t.end > mid).tier === x[2]; }));
  const open = M.reduce((s, m) => s + m.counts.open, 0);
  ok(`${name}: the month counts add up to the pool letters`, open === ref.dayList.filter((d) => d.strips.Pool.code === ".").length);
}
{
  const c = C.common, part = P.months(c).flatMap((m) => m.rows[0].cells).find((x) => /var\(--b2\)/.test(x.bar) && /var\(--b0\)/.test(x.bar));
  ok("a day that is struck for part of it shows both parts in its strip", !!part, part);
  ok("a wholly clear day has no strip drawn, a 20-minute strike is still drawn 6% wide", P.barCss([[0, 1, 0]]) === "" && /var\(--b2\) 50\.0% 56\.0%/.test(P.barCss([[0, 0.5, 0], [0.5, 0.514, 2], [0.514, 1, 0]])));
}

/* ---------- one day ---------- */
{
  const c = C.common, d = P.detail(c, "2027-03-14"), mars = d.rows.find((r) => r.strip === "Mars"), jup = d.rows.find((r) => r.strip === "Jupiter");
  ok("2027-03-14 in New York is 23 hours long, and 12:00 sits past the middle of it", d.hoursLong === 23 && Math.abs(d.ticks[2].at - 11 / 23) < 1e-9 && d.ticks[4].at === 1);
  ok("its rows are the Pool and the seven strips, with night marked before 8:00", same(d.rows.map((r) => r.strip), ["Pool", ...E.STRIPS]) && Math.abs(d.wake[0] - 7 / 23) < 1e-9 && d.wake[1] === 1);
  ok("Mars is retrograde all that day: since before these three months, until he turns on April 1", mars.items.length === 1 && mars.items[0].when === "all day" && /^since before this calendar starts, until Thu Apr 1 \d\d:\d\d$/.test(mars.items[0].notes), mars.items);
  const m = jup.items.find((x) => x.rule === "mal");
  ok("Jupiter's conjunction with Mars carries its orb at both ends of the day", m && /^\d+°\d\d′ → \d+°\d\d′$/.test(m.spec) && /applying to conjunction with Mars/.test(m.what), m);
  const sun = P.detail(C.strict, "2027-04-07").rows.find((r) => r.strip === "Saturn").items.find((x) => x.rule === "combust" || x.rule === "cazimi");
  ok("Saturn at the Sun on 2027-04-07 says how far from the Sun", sun && / from the Sun$/.test(sun.spec), sun);
  ok("a day outside the range has no panel", P.detail(c, "2027-06-01") === null);
  const all = C[RUNS[2][0]], nat = all.dayList.map((x) => P.detail(all, x.date)).flatMap((x) => x.rows.find((r) => r.strip === "Natal").items).find((x) => x.spec);
  ok("a natal stretch names the malefic, the point and the orb", nat && /^(Mars|Saturn) (applying to|separating from) \w+ with natal /.test(nat.what) && /°/.test(nat.spec), nat);
}

/* ---------- the finder, against the printed output of the command ---------- */
for (const [label, args, o] of [
  ["money, one hour (stretches that go on)", ["--top", "60"], { pool: E.PURPOSES.money, min: 1, top: 60 }],
  ["Moon alone, to a benefic", ["--pool", "moon", "--moon-to", "benefic", "--top", "60"], { pool: ["Moon"], min: 1, moonTo: E.BENEFICS, top: 60 }],
  ["Moon alone, to a benefic, struck or not", ["--pool", "moon", "--moon-to", "benefic", "--moon-to-struck", "--top", "60"], { pool: ["Moon"], min: 1, moonTo: E.BENEFICS, moonToStruck: true, top: 60 }],
  ["Moon and Mercury, two hours, Moon to a benefic", ["--pool", "Moon,Mercury", "--min", "2", "--moon-to", "benefic", "--top", "40"], { pool: ["Moon", "Mercury"], min: 2, moonTo: E.BENEFICS, top: 40 }],
  ["Moon and Venus, Leo or Libra rising, ruler not struck, strict rules", ["--rules", "strict", "--pool", "Moon,Venus", "--asc", "Leo,Libra", "--asc-ruler", "--lat", "12.5", "--lon", "-45.25", "--top", "40"], { pool: ["Moon", "Venus"], min: 1, asc: [4, 6], ascRuler: true, place: { lat: 12.5, lon: -45.25 }, top: 40, strict: true }]]) {
  const text = execFileSync(process.execPath, [path.join(DIR, "elect.js"), "--find", "--from", FROM, "--to", TO, ...args], { encoding: "utf8" });
  const heads = text.split("\n").filter((l) => /^\s*\d+  /.test(l)).map((l) => l.replace(/^\s*\d+  /, "")), under = text.split("\n").filter((l) => /^ {5}\S/.test(l)).map((l) => l.trim());
  const c = P.compute({ sky, from: FROM, to: TO, tz: "America/New_York", rules: { ...E.DEFAULTS, ...(o.strict ? E.SETS.strict.set : {}) }, pool: o.pool, natal: null }), f = P.finder(c, o);
  ok(`finder, ${label}: the ${heads.length} windows read as node elect.js --find prints them`, heads.length > 3 && same(f.list.map((w) => w.head), heads), [f.list.slice(0, 2).map((w) => w.head), heads.slice(0, 2)]);
  ok(`finder, ${label}: and so do the lines under them`, same(f.list.flatMap((w) => w.lines), under));
  const more = /^(\d+) more would fit/m.exec(text); ok(`finder, ${label}: as many left out for a struck benefic as the command says (${f.leftOut})`, f.leftOut === (more ? +more[1] : 0));
  ok(`finder, ${label}: each window opens the day it starts on`, f.list.every((w) => w.date === E.zone("America/New_York").wall(w.s).toISOString().slice(0, 10)));
}

/* ---------- the findings of REVIEW-ELECT.md, as the page shows them ---------- */
{
  const c = C.common, M = P.months(c), row = (s) => M.flatMap((m) => m.rows.find((r) => r.strip === s).cells), cut = (s) => row(s).filter((x) => x.code === "/"), R = c.res.rules;
  ok("F4: a cut day has its own look on a row and in the pool, and an open day keeps the plain one", cut("Moon").length > 3 && cut("Moon").every((x) => x.cls === "o cut" && x.bar) && cut("Pool").length > 0 && cut("Pool").every((x) => x.cls === "in cut") && row("Moon").filter((x) => x.code === ".").every((x) => x.cls === "o") && /\n\.cut\{/.test(HTML));
  ok("F4: it is counted apart from the open days, and put in words", M.every((m) => m.counts.cut === m.days.filter((d) => d.strips.Pool.code === "/").length) && P.letterMeaning("Moon", "/", R) === "open but cut: 4 waking hours or more of it struck" && P.letterMeaning("Pool", "/", R) === P.letterMeaning("Moon", "/", R) && /open but cut, \$\{R\.cutH\} waking hours or more of it struck/.test(SRC));
  ok("F4: the strip under a cut day shows at least four hours of it struck", cut("Moon").every((x) => { const d = c.dayList.find((y) => y.date === x.date); return P.segments(c.T.Moon, d, {}).filter((s) => s[2] === 2).reduce((t, s) => t + s[1] - s[0], 0) * (d.end - d.start) >= 4 * 36e5 - 1; }));
  const night = P.compute({ sky, from: "2027-12-10", to: "2027-12-13", tz: "America/New_York", rules: { ...E.DEFAULTS }, pool: E.PURPOSES.money, natal: null }), dec = P.detail(night, "2027-12-12").rows.find((r) => r.strip === "Mercury");
  ok("F5: a cazimi that ends before waking hours makes no Z, but the day still lists it", dec.info.code === "N" && dec.items.some((x) => x.rule === "cazimi") && P.detail(night, "2027-12-11").rows.find((r) => r.strip === "Mercury").info.code === "Z");
  const jup = P.detail(c, "2027-04-10").rows.find((r) => r.strip === "Jupiter").items.find((x) => x.rule === "mal"), orb = (t) => X.fmtDegMin(Math.abs(((sky.lon("Jupiter", t) - sky.lon("Mars", t) + 540) % 360) - 180));
  ok("F6: an aspect that turned back says so, with its orb at both ends of the day", jup && jup.what === "moving away from conjunction with Mars without reaching it, wider zone" && jup.spec === `${orb(jup.a + 1)} → ${orb(jup.b - 1)}`, jup);
  const items = Object.values(C).flatMap((x) => x.dayList.flatMap((d) => P.detail(x, d.date).rows.flatMap((r) => r.items)));
  ok(`every aspect of the three runs has its orb (${items.filter((x) => / with /.test(x.what) && x.rule !== "mHard").length}), and nothing else pretends to one`, items.every((x) => / with /.test(x.what) && x.rule !== "mHard" || ["combust", "beams", "cazimi", "mBeams"].includes(x.rule) ? /\d°\d\d′/.test(x.spec) : x.spec === ""));
  ok("the page takes no words of the engine apart", !/\.what\)?\.(match|split|replace|slice|startsWith|endsWith|includes|test)\b|(exec|test|match)\([^()]*\.what\b/.test(SRC.replace(/x\.name\.toLowerCase\(\) === x\.what/, "")));
  const apia = P.compute({ sky, from: "2011-12-01", to: "2011-12-31", tz: "Pacific/Apia", rules: { ...E.DEFAULTS }, pool: E.PURPOSES.money, natal: null }), dm = P.months(apia)[0];
  ok("F7: Samoa's December 2011 has thirty columns, the 29th next to the 31st, and no panel for the 30th", dm.lead === 0 && dm.rows.every((r) => r.cells.length === 30 && r.cells[28].date === "2011-12-29" && r.cells[29].date === "2011-12-31") && P.detail(apia, "2011-12-30") === null);
  ok("F7: a view that starts on the 31st leaves twenty-nine columns empty before it", P.months(P.compute({ sky, from: "2011-12-31", to: "2011-12-31", tz: "Pacific/Apia", rules: { ...E.DEFAULTS }, pool: [], natal: null }))[0].lead === 29);
  ok("the finder has a box for struck benefics, unticked", /<input type="checkbox" id="fStruck">/.test(HTML));
}

/* ---------- rules, sets, input ---------- */
{
  ok("stored rules: rubbish gives the defaults", same(P.cleanRules(null), E.DEFAULTS) && same(P.cleanRules({ retro: "maybe", orbIn: "5", cazimi: 1, voidBy: "x", nope: 3 }), E.DEFAULTS));
  const r = P.cleanRules({ orbIn: 99, mVia: "strike", wakeFrom: 20, wakeTo: 6, sup: "strike" });
  ok("stored rules: numbers are kept in range, waking hours kept in order, Supported can only mark", r.orbIn === 15 && r.mVia === "strike" && r.wakeTo === 21 && r.sup === "off");
  ok("each of the four sets is recognised by name, whatever the waking hours", Object.keys(E.SETS).every((k) => P.setName(P.builtIn(k, { ...E.DEFAULTS, wakeFrom: 6, clearH: 4, wakeTo: 22, partH: 1, shadeInPool: false }), {}) === k));
  ok("a saved set is recognised, anything else is custom", P.setName({ ...E.DEFAULTS, orbIn: 4 }, { mine: { ...E.DEFAULTS, orbIn: 4 } }) === "own:mine" && P.setName({ ...E.DEFAULTS, orbIn: 4 }, {}) === "custom");
  ok("every rule has a line in plain words, and every dial of the engine is a dial here", E.RULES.every((x) => P.DESC[x.k]) && Object.keys(E.DEFAULTS).every((k) => P.DIAL[k]));
  ok("Supported is the word, and it is off by default with enclosure, bounds, stars and eclipses", P.ruleName("sup") === "Supported" && ["sup", "encl", "bounds", "star", "mEcl"].every((k) => E.DEFAULTS[k] === "off" && !P.MAIN.includes(k)));
  ok("view: a year, a custom span, and what is refused", same(P.rangeOf({ mode: "year", year: 2027 }), { from: "2027-01-01", to: "2027-12-31" }) && !P.rangeOf({ mode: "custom", from: "2027-02-01", to: "2027-02-28" }).error
    && [{ mode: "year", year: 1500 }, { mode: "custom", from: "2027-02-30", to: "2027-03-01" }, { mode: "custom", from: "2027-03-01", to: "2027-02-01" }, { mode: "custom", from: "2027-01-01", to: "2031-01-01" }].every((v) => P.rangeOf(v).error));
  ok("natal form: an invented chart passes, bad fields are named", P.natalOf({ date: "2001-02-03", time: "04:05", clockoff: "0", lat: "10", lon: "20" }).person.lat === 10
    && [{ date: "2001-02-30" }, { date: "2001-02-03", time: "25:00" }, { date: "2001-02-03", time: "04:05", clockoff: "" }, { date: "2001-02-03", time: "04:05", clockoff: "0", lat: "90", lon: "0" }, { date: "2001-02-03", time: "04:05", clockoff: "0", lat: "10", lon: "181" }].every((f) => P.natalOf(f).error));
  ok("names are escaped before they reach the page", P.esc(`<img src=x onerror="1">&'`) === "&lt;img src=x onerror=&quot;1&quot;&gt;&amp;&#39;");
}

/* ---------- calendar file ---------- */
{
  const c = C.common, ics = P.toIcs(c), W = P.poolWindows(c), n = (ics.match(/BEGIN:VEVENT/g) || []).length;
  ok(`ics: one event for each of the ${W.length} pool windows of an hour or more awake`, W.length > 3 && n === W.length && ics.startsWith("BEGIN:VCALENDAR\r\n") && ics.endsWith("END:VCALENDAR\r\n"));
  const first = /DTSTART:(\d{8}T\d{6}Z)\r\nDTEND:(\d{8}T\d{6}Z)/.exec(ics), iso = (s) => Date.parse(s.replace(/(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z/, "$1-$2-$3T$4:$5:$6Z"));
  ok("ics: an event lies inside its window, to the minute", first && iso(first[1]) >= W[0].start && iso(first[2]) <= W[0].end && iso(first[1]) - W[0].start < 60e3);
}

console.log(`\nelection page tests: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
