#!/usr/bin/env node
/* seidan tests-elect-review.js — checks written by an independent reviewer of the election strike calendar
   (core-elect.js, elect.js). See REVIEW-ELECT.md. Runs alone: node tests-elect-review.js   (~5 s)

   Two kinds of line:
     guard    something the review found sound and that should stay so
     finding  one of the seven defects the review found, F1 to F7. The check states what a person choosing a date
              would expect. All were open when the review was written and were fixed on branch elect-fix; the checks
              are the reviewer's, except that F3 now accepts two touching windows if both say so (the fix that was
              chosen), and F1, F3 and F6 also look at the opposite mistake.
   Exit code: 1 if any line fails. The Swiss Ephemeris comparison for other years is in review/elect_ref.py and
   review/elect_days_ref.py, the minute-by-minute check of the finder in review/elect_find_ref.py (Python,
   pyswisseph); they are not repeated here. Invented data only. */
"use strict";
const { A } = require("./libs.js");
const E = require("./core-elect.js"), EL = require("./elect.js");
const H = 36e5, DAY = 864e5, sum = (a) => a.reduce((x, y) => x + y, 0);
let guardsBad = 0, back = 0;
const guard = (name, pass, extra) => { console.log(`${pass ? "ok  " : "FAIL"} guard    ${name}${pass || extra === undefined ? "" : "  -> " + extra}`); if (!pass) guardsBad++; };
const finding = (id, name, pass, extra) => { console.log(`${pass ? "ok  " : "FAIL"} finding ${id}  ${name}${extra === undefined ? "" : "  -> " + extra}`); if (!pass) back++; };

const NY = E.zone("America/New_York"), st = (z, t) => z.wall(t).toISOString().slice(0, 16).replace("T", " ");
const money = ["Moon", "Venus", "Jupiter"], place = { lat: 40.74, lon: -73.95 };
const y27 = EL.run({ from: "2027-01-01", to: "2027-12-31", z: NY, rules: { ...E.DEFAULTS }, name: "x", pool: money, natal: null });
const six = EL.run({ from: "2026-01-01", to: "2031-12-31", z: NY, rules: { ...E.DEFAULTS }, name: "x", pool: money, natal: null });

/* ---------- findings, all fixed ---------- */
{ /* F1  --moon-to accepted a benefic that the calendar's own rules strike */
  const W = E.find(six.res, six.sky, { pool: ["Moon"], min: 1, moonTo: E.BENEFICS, asc: null, ascRuler: false, place, dayList: six.dayList });
  const bad = W.filter((w) => { const b = w.moonTo[0]; return b && six.res.strips[b.body].some((x) => x.kind === "strike" && x.start <= b.end && x.end >= b.end); });
  const w = bad[0], b = w && w.moonTo[0], why = w && six.res.strips[b.body].find((x) => x.kind === "strike" && x.start <= b.end && x.end >= b.end).what;
  finding("F1", "--find --moon-to: the benefic the Moon applies to is not itself struck (retrograde, combust, hit by a malefic) when the aspect perfects",
    bad.length === 0 && W.length > 300, `${bad.length} of ${W.length} windows in 2026-2031 (--pool moon)${w ? `; e.g. ${st(NY, w.start)} Moon to ${E.ASPECT[b.angle]} ${b.body}, which is ${why}` : ""}`);
  /* asked for on purpose, or met in a plain list, a struck benefic is there and is named as struck, and earns no place above the others */
  const ask = { pool: ["Moon"], min: 1, asc: null, ascRuler: false, place, dayList: six.dayList }, struck = (v, b) => six.res.strips[b.body].some((x) => x.kind === "strike" && x.start < b.end && x.end > Math.max(b.start, v.start));
  for (const [name, L] of [["--moon-to-struck", E.find(six.res, six.sky, { ...ask, moonTo: E.BENEFICS, moonToStruck: true })], ["no --moon-to", E.find(six.res, six.sky, { ...ask, moonTo: null })]]) {
    const hit = L.filter((v) => v.moonTo.some((b) => struck(v, b))), mute = hit.filter((v) => !/, but (Venus|Jupiter) is (?!shaded: )/.test(E.moonLine(six.res, NY, v.start, v.end))), high = hit.filter((v) => v.toBenefic && v.moonTo.every((b) => struck(v, b) && b.marks.some((x) => x.kind === "strike" && x.end >= b.end)));
    finding("F1", `--find, ${name}: every window that points at a struck benefic says what strikes it, and does not rank as "Moon to a benefic" for it`, hit.length > 100 && !mute.length && !high.length, `${hit.length} such windows, ${mute.length} silent, ${high.length} ranked for it`);
  }
}
{ /* F2  --min was met by adding waking time from two different days */
  const min = 3, W = E.find(y27.res, y27.sky, { pool: money, min, moonTo: null, asc: null, ascRuler: false, place, dayList: y27.dayList });
  const bad = W.filter((w) => Math.max(...y27.dayList.map((d) => E.overlap(w.start, w.end, ...d.wake))) < min * H);
  finding("F2", "--find --min 3: every window holds 3 waking hours in one piece", bad.length === 0 && W.length > 50,
    `${bad.length} of ${W.length} in 2027 do not${bad[0] ? `; e.g. ${st(NY, bad[0].start)} to ${st(NY, bad[0].end)}: evening and next morning added up to ${(bad[0].awake / H).toFixed(2)} h` : ""}`);
}
{ /* F3  one unstruck stretch was listed as two unrelated windows where it turns from shaded to clear */
  const W = E.find(y27.res, y27.sky, { pool: money, min: 1, moonTo: null, asc: null, ascRuler: false, place, dayList: y27.dayList });
  const touching = W.filter((w) => W.some((v) => v !== w && v.start === w.end)), text = EL.toFindText(y27, W, { min: 1, top: 1000 });
  const mute = touching.filter((w) => { const v = W.find((x) => x.start === w.end), lines = (x) => E.joins(NY, x).join("\n"); return !(/^continues /m.test(lines(w)) && /^follows /m.test(lines(v)) && text.includes(lines(w)) && text.includes(lines(v))); });
  finding("F3", "--find: where two listed windows are really one stretch cut by shading, both say so", touching.length > 0 && mute.length === 0, `${touching.length} pairs in 2027, ${mute.length} silent`);
  /* the part the review only suspected: with 3 h asked for, July 2030 under the strict rules has a stretch long enough only as a whole */
  const c = EL.run({ from: "2030-07-01", to: "2030-07-31", z: NY, rules: { ...E.DEFAULTS, ...E.SETS.strict.set }, name: "x", pool: money, natal: null }), at = NY.at(2030, 7, 19, 20);
  const hit = E.find(c.res, c.sky, { pool: money, min: 3, moonTo: null, asc: null, ascRuler: false, place, dayList: c.dayList }).filter((x) => x.start < at && x.end > at);
  finding("F3", "--find: a stretch that is long enough only as clear and shaded together is still listed", hit.length === 1 && hit[0].parts.length === 2 && E.tierName(hit[0]) === "partly shaded", hit.map((x) => `${st(NY, x.start)} to ${st(NY, x.end)}, ${E.joins(NY, x).join()}`).join());
}
{ /* F4  a day printed "." (open) could have most of its waking hours struck */
  const T = E.tiers(y27.res.strips.Moon, y27.res.from, y27.res.to); let dots = 0, bad = 0, eg = "";
  for (const d of y27.dayList) if (d.strips.Moon.code === ".") { dots++; const struck = sum(T.filter((x) => x.tier === 2).map((x) => E.overlap(x.start, x.end, ...d.wake))); if (struck >= 4 * H) { bad++; eg = eg || `${d.date}: ${(struck / H).toFixed(1)} h struck`; } }
  finding("F4", "calendar: a Moon day shown '.' has under 4 of its 16 waking hours struck", bad === 0 && dots > 100, `${bad} of ${dots} '.' days in 2027 have 4 h or more struck${eg && ` (${eg})`}; ${y27.dayList.filter((d) => d.strips.Moon.code === "/").length} days are shown '/' instead`);
}
{ /* F5  Z was printed for a cazimi that falls wholly in the night */
  let z = 0, bad = 0, eg = "";
  for (const d of six.dayList) for (const s of E.PLANETS) if (d.strips[s].code === "Z") { z++; if (!sum(six.res.strips[s].filter((x) => x.rule === "cazimi").map((x) => E.overlap(x.start, x.end, ...d.wake)))) { bad++; eg = eg || `${d.date} ${s}`; } }
  finding("F5", "calendar: a day lettered Z has some of the cazimi in waking hours", bad === 0 && z > 40, `${bad} of ${z} Z days in 2026-2031 have it all between midnight and 08:00${eg && ` (${eg})`}`);
}
{ /* F6  "separating from" was printed for an aspect that never perfected */
  const out = [], wrong = []; let away = 0;
  for (const s of E.PLANETS) { const L = six.res.strips[s].filter((x) => x.rule === "mal");
    for (const x of L) { const m = /^separating from (\w+) with (\w+)/.exec(x.what); if (!m || x.open[0]) continue;
      if (L.some((y) => Math.abs(y.end - x.start) < 1000 && y.what.startsWith(`applying to ${m[1]} with ${m[2]}`)) && !six.res.events.malefic.some((e) => Math.abs(e.t - x.start) < 60e3)) out.push(`${s} "${x.what}" from ${st(NY, x.start)}`); }
    for (const x of L) { const m = /^moving away from (\w+) with (\w+) without reaching it/.exec(x.what); if (!m) continue; away++;
      if (six.res.events.malefic.some((e) => Math.abs(e.t - x.start) < 60e3 && [e.body, e.with].includes(s) && [e.body, e.with].includes(m[2]))) wrong.push(`${s} "${x.what}" from ${st(NY, x.start)}`); } }
  finding("F6", "a stretch is called 'separating' only after the aspect was exact, and 'moving away ... without reaching it' only when it was not", out.length === 0 && wrong.length === 0 && away === 11, `${out.length} and ${wrong.length} wrong in 2026-2031; ${away} stretches where the two turned back before reaching it${out[0] || wrong[0] ? `; e.g. ${out[0] || wrong[0]}` : ""}`);
}
{ /* F7  a calendar day the clocks skip altogether still got a column */
  const z = E.zone("Pacific/Apia"), c = EL.run({ from: "2011-12-29", to: "2011-12-31", z, rules: { ...E.DEFAULTS }, name: "x", pool: money, natal: null });
  const ghost = c.dayList.filter((d) => d.end === d.start), moon = EL.toText(c).split("\n").find((l) => l.startsWith("Moon "));
  finding("F7", "no day of zero length is listed (Pacific/Apia skipped 2011-12-30), and the text has no column for it", ghost.length === 0 && c.dayList.length === 2 && moon.slice(37).length === 30 && moon.slice(37).trim().length === 2, ghost.map((d) => `${d.date} is listed with letter ${d.strips.Moon.code}`).join() || c.dayList.map((d) => d.date).join(", "));
}

/* ---------- guards: found sound, keep it so ---------- */
{ /* edges do not depend on where the range starts (the 12-hour sampling grid moves with --from and --tz) */
  const sky = E.skyOf(A), ALL = { station: "shade", beams: "shade", encl: "strike", enclBen: true, bounds: "shade", star: "shade", sup: "mark", mDetr: "shade", mVia: "strike", mSlow: "shade", mEcl: "strike" };
  const big = E.build({ sky, from: Date.UTC(2028, 0, 1), to: Date.UTC(2029, 0, 1), rules: ALL }); let seed = 7, worst = 0, wrong = 0, n = 0;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648, key = (x) => `${x.rule}|${x.kind}|${x.what}`, order = (p, q) => (key(p) < key(q) ? -1 : key(p) > key(q) ? 1 : p.start - q.start);
  for (let k = 0; k < 24; k++) {
    const from = Date.UTC(2028, 0, 5) + Math.floor(rnd() * 300 * DAY / 1000) * 1000 + 137, to = from + [0.5, 1, 3, 17, 40][k % 5] * DAY, sub = E.build({ sky, from, to, rules: ALL });
    for (const s in sub.strips) {
      const a = sub.strips[s].filter((x) => x.end - x.start > 2000).sort(order), b = big.strips[s].filter((x) => x.end > from && x.start < to).map((x) => ({ ...x, start: Math.max(x.start, from), end: Math.min(x.end, to) })).filter((x) => x.end - x.start > 2000).sort(order);
      if (a.length !== b.length) { wrong++; continue; }
      a.forEach((x, i) => { n++; if (key(x) !== key(b[i])) wrong++; worst = Math.max(worst, Math.abs(x.start - b[i].start), Math.abs(x.end - b[i].end)); });
    }
  }
  guard(`24 random sub-ranges of 2028 (half a day to 40 days, all rules) give the year's own stretches, edges within 1 s (${n} compared, worst ${Math.round(worst)} ms)`, wrong === 0 && worst < 1000, `${wrong} structural, worst ${worst} ms`);
}
{ /* a planet that steps over a sign line for under an hour between two samples and turns back */
  let bad = 0;
  for (const shift of [0, 0.13, 0.5, 0.77]) for (const peak of [0.00002, 0.0002, 0.002]) {
    const tc = Date.UTC(2030, 0, 10) + shift * DAY, d = (t) => (t - tc) / DAY, n360 = (x) => ((x % 360) + 360) % 360;
    const lon = (b, t) => n360({ Moon: 100 + 13.2 * d(t), Sun: 280 + 0.98 * d(t), Mercury: 300 + peak - 0.05 * d(t) * d(t), Venus: peak - 0.05 * d(t) * d(t), Mars: 140 + 0.5 * d(t), Jupiter: 200 + 0.08 * d(t), Saturn: 240 + 0.03 * d(t) }[b]);
    const res = E.build({ sky: { lon, star: () => 10, sidereal: () => ({ ramc: 0, eps: 0.409 }), eclipses: () => [] }, from: tc - 5 * DAY, to: tc + 6 * DAY, rules: { mal: "off", combust: "off", mVoid: "off", mHard: "off", mBeams: "off" } });
    const want = Math.sqrt(peak / 0.05) * 2 * DAY, got = sum(res.strips.Venus.filter((x) => x.rule === "debil").map((x) => x.end - x.start)), rx = res.strips.Mercury.find((x) => x.rule === "retro");
    if (Math.abs(got - want) > 2000 || !rx || Math.abs(rx.start - tc) > 2000 || res.events.signs.filter((e) => e.body === "Mercury").length !== 2) bad++;
  }
  guard("a made-up planet that peeks 0.07″ to 7″ over a sign line and turns back: both crossings, the station and the short debility are found", bad === 0, `${bad} of 12 cases`);
}
{ /* the measurements in --json rebuild another year */
  const c = EL.run({ from: "2045-01-01", to: "2045-12-31", z: E.zone(5.75), rules: { ...E.DEFAULTS, station: "shade", star: "shade", mEcl: "strike" }, name: "x", pool: money, natal: null });
  const J = JSON.parse(EL.toJson(c, c.sky)), again = E.build({ sky: E.skyOfTable(J.sky), from: Date.parse(J.range.start), to: Date.parse(J.range.end), rules: J.rules }); let worst = 0, wrong = 0, moon = 0;
  for (const s in J.strips) { if (again.strips[s].length !== J.strips[s].length) { wrong++; continue; }
    again.strips[s].forEach((x, i) => { const b = J.strips[s][i], d = Math.max(Math.abs(x.start - Date.parse(b.start)), Math.abs(x.end - Date.parse(b.end))); if (x.what !== b.what || x.kind !== b.kind) wrong++; worst = Math.max(worst, d); if (s === "Moon") moon = Math.max(moon, d); }); }
  guard(`--json of 2045 at UTC+5:45 rebuilds from its own sky table: same stretches, Moon within 2 s, all within 2 min (Moon ${(moon / 1000).toFixed(1)} s, worst ${(worst / 1000).toFixed(0)} s: Saturn's stations)`, wrong === 0 && moon < 2000 && worst < 120e3, `${wrong} structural, worst ${worst / 1000} s`);
}
{ /* days in a zone with a half-hour clock change and a skipped midnight */
  const lh = EL.run({ from: "2026-01-01", to: "2026-12-31", z: E.zone("Australia/Lord_Howe"), rules: { ...E.DEFAULTS }, name: "x", pool: money, natal: null });
  const lens = [...new Set(lh.dayList.map((d) => (d.end - d.start) / H))].sort().join();
  const whole = lh.dayList.every((d, i) => !i || d.start === lh.dayList[i - 1].end) && lh.dayList[0].start === lh.res.from && lh.dayList[lh.dayList.length - 1].end === lh.res.to;
  const T = E.poolTiers(lh.res, money), adds = lh.dayList.every((d) => { const x = d.strips.Pool, struck = sum(T.filter((t) => t.tier === 2).map((t) => E.overlap(t.start, t.end, d.start, d.end))); return Math.abs(x.clear + x.shaded + x.clearNight + x.shadedNight + struck - (d.end - d.start)) < 2; });
  guard(`Lord Howe 2026: days of 23.5, 24 and 24.5 hours, no gap between them, and clear + shaded + struck fills each day (${lens})`, lens === "23.5,24,24.5" && whole && adds);
}

console.log(`\n${back} findings back, ${guardsBad} guards failing`);
process.exitCode = guardsBad || back ? 1 : 0;
