#!/usr/bin/env node
/* tests-torture-jyotish.js: the checks left behind by the second Jyotish stress test (TORTURE-JYOTISH.md, findings J1 to J7).
   Run: node tests-torture-jyotish.js      (nothing to install; exits 1 on any failure). All births are invented. */
"use strict";
const { execFileSync } = require("child_process"), path = require("path");
const { A } = require("./libs.js"), J = require("./core-jyotish.js"), X = require("./extras.js"), SB = require("./shadbala.js"), SY = require("./synastry.js");
let n = 0, failed = 0;
const ok = (label, cond, extra) => { n++; if (!cond) failed++; console.log(`${cond ? "ok   " : "FAIL "}${label}${cond || extra === undefined ? "" : "\n     " + extra}`); };
const run = (file, args) => execFileSync(process.execPath, [path.join(__dirname, file), ...args], { encoding: "utf8" });
const chart = (birth, ...flags) => run("chart.js", [...birth.split(" "), "--only", "jyotish", ...flags]);

/* J1: ordinals in the Sadhe Sati line */
{ const seen = new Set(), bad = [];
  for (let y = 2000; y < 2030; y += 2) { const m = chart("1990-01-01 12:00 +0 +0 51.5 0 female", "--asof", `${y}-06-01`).match(/, (\d+)(\w\w) from natal Moon/);
    seen.add(+m[1]); if (m[2] !== (["", "st", "nd", "rd"][+m[1]] || "th")) bad.push(m[0]); }
  ok(`J1 Sadhe Sati ordinals are English (houses ${[...seen].sort((a, b) => a - b).join(" ")})`, !bad.length && [1, 2, 3, 11, 12].every((h) => seen.has(h)), bad.join("; ")); }

/* J2: a person who outlives the nine periods */
{ const d = (year) => { const ut = Date.UTC(1905, 2, 2, 10); return J.vimshottari(278, ut, Date.UTC(year, 0, 1), false); };      /* a Moon late in a Sun nakshatra: the round began in 1900 or so */
  const live = d(2010), over = d(2030);
  ok("J2 inside the round: one period marked, no end reported", live.mds.filter((m) => m.current).length === 1 && live.ended === null);
  ok("J2 past the round: nothing marked, the end reported", !over.mds.some((m) => m.current) && over.ended === over.mds[8].end);
  ok("J2 unborn is not past the round", J.vimshottari(278, Date.UTC(1905, 2, 2), Date.UTC(2100, 0, 1), true).ended === null);
  const said = (y) => /the 120-year round ended 2020\.10, so no period is marked/.test(chart("1905-03-02 10:00 +0 +0 20 30 female", "--asof", y + "-01-01"));
  ok("J2 chart.js says so at 117, not at 100", said(2023) && !said(2005)); }

/* J3: beside the midnight sun and the polar night the sunrise weekday and Shadbala's Vara stand or fall together */
{ const bad = []; let none = 0, some = 0;
  for (const [y, m, from, lat] of [[1990, 4, 14, 70], [1990, 6, 24, 70], [1990, 10, 22, 70], [1991, 0, 13, 70], [1990, 10, 10, -70], [1990, 4, 18, -70]])
    for (let h = 0; h < 14 * 24; h += 5) { const ut = new Date(Date.UTC(y, m, from, h)), wd = X.sunriseWeekday(A, ut, lat, 20, 1), v = SB.compute(A, SB.inputsFor(A, ut, lat, 20, 1)).lords.vara;
      wd === null ? none++ : some++; if ((wd === null ? null : SB.PLANETS[[0, 1, 2, 3, 4, 5, 6][wd]]) !== v) bad.push(`${ut.toISOString()} ${lat}: ${wd} / ${v}`); }
  ok(`J3 sunrise weekday = lord of the weekday in Shadbala on ${none + some} births (${none} without a running Vedic day)`, !bad.length && none > 50 && some > 50, bad.slice(0, 4).join("; ")); }

/* J4: no birth time */
{ const p = (name, date, time, gender) => SY.build({ name, date, time, clockoff: 0, stdoff: 0, lat: 40, lon: 10, gender });
  let open = null, none = null;                      /* a day on which the Moon stays in P.Ashadha or Shravana, and one on which it stays elsewhere */
  for (let k = 0; k < 4000 && !(open && none); k++) { const date = new Date(Date.UTC(1990, 0, 1 + k)).toISOString().slice(0, 10), c = p("B", date, "-", "male");
    if (c.sid.moonStable) { const [a, b] = c.sid.moonRange; if (Math.floor(a / 30) === 8 && a % 30 < 15 && b % 30 >= 15) open = open || c; else if (![8, 9].includes(Math.floor(a / 30))) none = none || c; } }
  const a = p("A", "1985-05-05", "10:00", "female"), r = SY.jyotish(a, open), f = r.F.B, text = r.lines.join("\n");
  const both = [f, f.alt].map((x) => SY.ashtakoota(r.F.A, x).total);
  ok("J4 Vashya that turns at 15 degrees during the day is printed both ways", /vashya .* or .*it turns at 15°/.test(text) && f.vashya !== f.alt.vashya);
  ok("J4 and the total is given as a range", r.res.range[0] === Math.min(...both) && r.res.range[1] === Math.max(...both) && (both[0] === both[1] || text.includes(`between ${r.res.range[0]} and ${r.res.range[1]}`)));
  const q = SY.jyotish(a, none); ok("J4 no such note when the Moon keeps to one half", !/turns at 15°|between/.test(q.lines.join("\n")) && q.res.range[0] === q.res.range[1]);
  const bad = []; let partial = 0;
  for (let k = 0; k < 4000; k += 7) { const c = p("B", new Date(Date.UTC(1990, 0, 1 + k)).toISOString().slice(0, 10), "-", "male"), line = SY.jyotish(a, c).lines.find((l) => l.startsWith("Mangal"));
    if (/B: clear from (Moon and )?Venus, lagna( and Moon)? unknown/.test(line)) partial++; if (/B: clear(?! from (Moon and )?Venus, lagna)/.test(line) || (/one-sided/.test(line) && !/B: Mars in H/.test(line))) bad.push(line); }
  ok(`J5 without a birth time Mars is never called clear outright, nor the pair one-sided on that ground (${partial} such days)`, !bad.length && partial > 5, bad[0]); }

/* J6: --gloss puts English after every Sanskrit term, and changes nothing else */
{ const N = J.namesOf("plain"), Y = N.Y, words = new Set([...J.RASI, ...J.NAKS, ...N.TITHI, N.PURNIMA, N.AMAVASYA, ...N.VARA, "Rahu", "Ketu", "Lagna", "lagna", "kendra", "trikona", "dusthana", "upachayas", "parivartana", "dispositor", "bindus", "virupas",
    "Panchanga", "Sadhe Sati", "Vimshottari", "Drishti", "Yogas", "Ashtakavarga", "Shadbala", "Vimsopaka bala", "Chara karakas", "Vargas", "vargottama", "ayanamsa", "Tribhaga", "Vara", ...N.NITYA.map((x) => x + " yoga"), ...N.KARM.concat(N.KAR_FIXED, N.KIMSTUGHNA).map((x) => x + " karana"),
    ...Object.keys(Y).filter((k) => !["papaNote", "dilutes", "kalaNote", "kemaNone", "mangalNote", "Maha", "Khala", "Dainya"].includes(k)).map((k) => Y[k]), ...["Maha", "Khala", "Dainya"].map((k) => Y[k] + " Parivartana")]);
  const list = [...words].sort((a, b) => b.length - a.length), esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), re = new RegExp("(?<![\\w.])(" + list.map(esc).join("|") + ")(?!\\w)( ‹[^›]+›)?", "g");
  const row = /^ +\S+(?: +[A-Z][a-z]{2}){7,}/, met = new Set(), bad = [];
  for (const w of list) { const g = J.glossLine(`  x ${w} x`); if (!g.includes(`${w} ‹`)) bad.push("no English: " + w); }
  ok(`J6 all ${list.length} terms of the engine's lists have an English gloss`, !bad.length, bad.join("; ")); bad.length = 0;
  for (let k = 0; k < 24; k++) {
    const b = `${1910 + k * 6}-${String(1 + (k * 5) % 12).padStart(2, "0")}-${String(1 + (k * 11) % 28).padStart(2, "0")} ${String((k * 7) % 24).padStart(2, "0")}:15 +2 +2 ${k % 6 === 5 ? 71 : 35} 28 ${k % 2 ? "male" : "female"}`;
    const plain = chart(b, "--full", "--asof", "2040-01-01"), g = chart(b, "--full", "--asof", "2040-01-01", "--gloss");
    const back = g.split("\n").filter((l) => !J.GLOSS_KEY.includes(l)).map((l) => l.replace(/ ‹[^›]*›/g, "").replace(/ {3}= [A-Za-z0-9 ]+$/, "")).join("\n");
    if (back !== plain) bad.push(`${b}: more than the English changed`);
    for (const l of g.split("\n")) { if (row.test(l) || J.GLOSS_KEY.includes(l)) continue; const first = new Set(), bare = l.replace(/‹[^›]*›/g, (m) => m.replace(/\w/g, "_"));
      for (const m of bare.matchAll(re)) { met.add(m[1]); if (!first.has(m[1]) && !m[2] && !/^ +\S+ +[\d-]/.test(l)) bad.push(`${m[1]} in: ${l}`); first.add(m[1]); } } }
  ok(`J6 24 full charts with --gloss: every term (${met.size} different ones met) is followed by its English, the rest of the text is unchanged`, !bad.length, bad.slice(0, 4).join("\n     ")); }

/* the site's spelling: every term of the engine's lists has English there too, once a line, in whatever form the page asks for */
{ const N = J.namesOf("iast"), Y = N.Y, skip = ["papaNote", "dilutes", "kalaNote", "kemaNone", "mangalNote", "Maha", "Khala", "Dainya"], words = [...J.RASI, ...J.NAKS, ...N.TITHI, N.PURNIMA, N.AMAVASYA, N.SHUKLA, N.KRISHNA, N.DHAIYYA, ...N.VARA, ...N.NITYA.map((x) => x + " yoga"),
    ...N.KARM.concat(N.KAR_FIXED, N.KIMSTUGHNA).map((x) => x + " kara\u1E47a"), ...Object.keys(Y).filter((k) => !skip.includes(k)).map((k) => Y[k])], mark = (t, en) => `[${t}|${en}]`;
  const bad = words.filter((w) => !J.glossLine(`x ${w} y ${w}`, mark).startsWith(`x [${w}|`) || J.glossLine(`x ${w} y ${w}`, mark).split("[").length !== 2);
  ok(`the site's spelling: all ${words.length} terms have English, the first time in a line`, !bad.length, bad.join("; "));
  ok("a term inside a longer word is left alone", J.glossLine("Mah\u0101r\u0101ja Meshan", mark) === "Mah\u0101r\u0101ja Meshan"); }
/* two planets in one line: the flag names its planet */
{ const lines = []; for (let y = 1950; y < 1990; y++) lines.push(...chart(`${y}-07-10 12:00 +0 +0 45 0 female`).split("\n").filter((l) => /mutual aspect|conjunction|exchange/.test(l) && /\[/.test(l)).map((l) => [y, l]));
  const bad = lines.filter(([, l]) => (l.match(/\[[^\]]*\]/g) || []).some((f) => { const m = f.match(/^\[(\w+) (combust|debilitated|combust, debilitated)\]$/); return !m || !l.split("[")[0].includes(m[1]); }));
  ok(`${lines.length} yoga lines of two planets: each flag says whose it is`, lines.length > 20 && !bad.length, bad.slice(0, 3).join("\n     ")); }

/* J7: a planet in the last 18 seconds of a sign */
{ const o = chart("1955-12-16 00:00 +0 +0 40 10 female", "--asof", "2000-01-01");      /* Sun at 29 deg 59.9 min of Vrischika */
  ok("J7 a planet still inside its sign is never at 30.00 degrees in the karaka list", /^Sun +29°59′ Vrischika/m.test(o) && /Atmakaraka \(self\) Sun 29\.99°/.test(o), o.match(/^Chara.*$/m)[0]); }

console.log(failed ? `\n${failed} of ${n} FAILED` : `\n${n} torture checks passed`);
process.exit(failed ? 1 : 0);
