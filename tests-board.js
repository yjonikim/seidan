/* seidan tests-board.js — the technique board (board.js, core-board.js).
   Run: node tests-board.js [--quick] [--fuzz N] [--seed S]
     --quick   leaves out the random charts (run-tests.js runs it this way)
     --fuzz N  how many random charts (default 120); --seed S repeats a run

   1. Against the Swiss Ephemeris: fixtures-board-swiss.json, printed by review/board_ref.py (pyswisseph, nothing of
      seidan's in it). Transit passes, Mars stations, eclipses, solar returns, progressions, sidereal ingresses and
      Vimshottari turns of two charts over 2027-2036, one to one. The gaps are printed at the end of the section.
   2. Against what chart.js and megacal.js already print for the same chart: firdaria, Vimshottari, zodiacal releasing,
      profections, the solar return, BaZi years and luck pillars, the ZWDS layers, Sadhe Sati, the bounds, the loops.
   3. What must always hold: continuous tracks tile the span, the handover list is the union of the rows' boundaries,
      a cluster is what the header of core-board.js says it is, the printout carries no verdict.
   4. The command line: flags, the CSV, one-line errors.
   5. Random charts: no crash, no NaN or undefined, and section 3 again on each.
   Charts: the repo's standing fixture and made-up ones. */
"use strict";
const { execFileSync, spawnSync } = require("child_process");
const fs = require("fs"), os = require("os"), path = require("path");
const { A } = require("./libs.js");
const B = require("./core-board.js"), CA = require("./cliargs.js"), CW = require("./core-west.js"), CN = require("./core-chinese.js"), J = require("./core-jyotish.js"), X = require("./extras.js");
const REF = require("./fixtures-board-swiss.json");

const argv = process.argv.slice(2), QUICK = argv.includes("--quick");
const argNum = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? +argv[i + 1] : d; };
const FUZZ = argNum("--fuzz", 120), SEED = argNum("--seed", 20261225);

let pass = 0, fail = 0;
function ok(label, cond, extra) { if (cond) pass++; else { fail++; console.log("FAIL —", label, extra === undefined ? "" : extra); } }
const DAY = 864e5, ymd = (t) => new Date(t).toISOString().slice(0, 10), ym = (t) => { const d = new Date(t); return `${d.getUTCFullYear()}.${String(d.getUTCMonth() + 1).padStart(2, "0")}`; };
const personOf = (s) => CA.parsePerson(s.split(" ")).person;
const run = (file, args) => execFileSync("node", [file, ...args.split(" ")], { encoding: "utf8", cwd: __dirname });
const rowOf = (res, key) => res.rows.find((r) => r.key === key);
const trackOf = (res, key, name) => rowOf(res, key).tracks.find((t) => t.name === name);
const BASE = { clusterDays: 30, clusterMin: 3, clusterYearly: false };

/* ================= 1. the Swiss Ephemeris reference ================= */
const gaps = {};
const note = (k, v) => { gaps[k] = Math.max(gaps[k] || 0, v); };
const built = {};
for (const [name, c] of Object.entries(REF.charts)) {
  const person = personOf(c.args), res = B.build(A, person, { from: c.span[0], to: c.span[1] });
  built[name] = { person, res };
  const tag = `swiss ${name}:`;
  /* nearest unused board event with this label; -> gap in ms, or null */
  const matcher = (events) => { const used = new Set(); return (label, t) => { let best = null;
    events.forEach((e, i) => { if (used.has(i) || e.label !== label && !e.label.startsWith(label)) return; const d = Math.abs(e.t - t); if (!best || d < best.d) best = { i, d }; });
    if (!best) return null; used.add(best.i); return best.d; }; };
  const arcsec = (ms, degPerDay) => ms / DAY * Math.abs(degPerDay) * 3600;

  /* outer transits: every pass, one to one; a pass is as far off in time as 20″ of the mover's motion at most (half an hour for the quick ones) */
  { const ev = rowOf(res, "transit").events.filter((e) => !e.label.startsWith("Mars")), m = matcher(ev); let bad = 0;
    for (const x of c.transits) { const d = m(`${x.mover} ${x.aspect} natal ${x.natal},`, Date.parse(x.t));
      if (d === null || !(d <= 30 * 60e3 || arcsec(d, x.speed) <= 20)) { bad++; continue; }
      note("transit pass, arcseconds of the mover", arcsec(d, x.speed)); if (Math.abs(x.speed) > 0.05) note("transit pass of a planet moving over 3′ a day, minutes", d / 60e3); }
    ok(`${tag} ${c.transits.length} transit passes each have their pass on the board`, bad === 0, bad);
    ok(`${tag} the board lists no pass the reference lacks`, ev.length === c.transits.length, `${ev.length} vs ${c.transits.length}`);
    /* direct / retrograde as the reference's speed says (not within a day of a station) */
    const wrong = c.transits.filter((x) => Math.abs(x.speed) > 0.002 && !ev.some((e) => e.label.startsWith(`${x.mover} ${x.aspect} natal ${x.natal},`) && Math.abs(e.t - Date.parse(x.t)) < 2 * DAY && e.label.includes(x.speed < 0 ? "(retrograde)" : "(direct)")));
    ok(`${tag} each pass is marked direct or retrograde as the reference's speed says`, wrong.length === 0, wrong.length); }

  /* Mars stations: the ones within 2°30′ of a hard aspect to a natal point, by the reference's own positions */
  { const ev = rowOf(res, "transit").events.filter((e) => e.label.startsWith("Mars stations")), want = [];
    for (const s of c.mars_stations) { let orb = 99; for (const L of Object.values(c.natal)) for (const ang of [0, 90, 180]) orb = Math.min(orb, Math.abs(Math.abs(((s.lon - L + 540) % 360) - 180) - ang));
      if (Math.abs(orb - 2.5) < 0.02) continue; if (orb < 2.5) want.push(s); }
    let bad = 0; for (const s of want) { const e = ev.find((x) => Math.abs(x.t - Date.parse(s.t)) < 6 * 3600e3 && x.label.includes(s.retro ? "retrograde" : "direct")); if (!e) bad++; else note("Mars station, minutes", Math.abs(e.t - Date.parse(s.t)) / 60e3); }
    ok(`${tag} ${want.length} Mars stations near a natal point are on the board, turning the right way`, bad === 0 && want.length > 0, bad);
    ok(`${tag} no other Mars station is listed`, ev.length <= want.length + 1, `${ev.length} vs ${want.length}`); }

  /* eclipses: every one in the span, its kind and place; then the ones the board lists */
  { const E = B.eclipsesBetween(A, res.span.t0, res.span.t1 - 1).sort((a, b) => a.t - b.t);
    ok(`${tag} ${c.eclipses.length} eclipses in the span, the same number as the reference`, E.length === c.eclipses.length, E.length);
    let bad = 0; c.eclipses.forEach((x, i) => { const e = E[i]; if (!e) { bad++; return; }
      const dt = Math.abs(e.t - Date.parse(x.t)) / 60e3, dl = Math.abs(((e.lon - x.lon + 540) % 360) - 180);
      const kind = x.type === "hybrid" ? ["total", "annular"].includes(e.type) : e.type === x.type;   /* astronomy-engine has no hybrid: it names the kind at the point of greatest eclipse */
      if (e.body !== x.body || !kind || dt > 3 || dl > 0.01) bad++; note("eclipse maximum, minutes", dt); note("eclipse longitude, arcseconds", dl * 3600); });
    ok(`${tag} each eclipse has the reference's kind, instant (3 min) and longitude (0.01°)`, bad === 0, bad);
    const ev = rowOf(res, "eclipse").events; let miss = 0, extra = 0;
    for (const x of c.eclipses) { let orb = 99, hit = ""; for (const [n, L] of Object.entries(c.natal)) for (const ang of [0, 90, 180]) { const o = Math.abs(Math.abs(((x.lon - L + 540) % 360) - 180) - ang); if (o < orb) { orb = o; hit = n; } }
      const e = ev.find((q) => Math.abs(q.t - Date.parse(x.t)) < 3600e3);
      if (Math.abs(orb - 3) < 0.02) continue; if (orb < 3 && !(e && e.label.includes(`natal ${hit} (`) && e.label.includes(`${x.body} eclipse`))) miss++; if (orb > 3 && e) extra++; }
    ok(`${tag} the board lists exactly the eclipses within 3° of a natal point, naming the closest contact`, miss === 0 && extra === 0, `${miss} missing, ${extra} extra`); }

  /* solar returns */
  { const segs = trackOf(res, "return", "return").segs; let bad = 0;
    for (const x of c.returns) { const s = segs.find((q) => Math.abs(q.start - Date.parse(x.t)) < DAY); if (!s) { bad++; continue; }
      const dt = Math.abs(s.start - Date.parse(x.t)) / 1000; note("solar return, seconds", dt);
      const m = /Asc (\d+)°(\d+)′ (\w+), MC (\d+)°(\d+)′ (\w+)/.exec(s.label), asc = CW.SIGNS.indexOf(m[3]) * 30 + +m[1] + +m[2] / 60, mc = CW.SIGNS.indexOf(m[6]) * 30 + +m[4] + +m[5] / 60;
      const da = Math.abs(((asc - x.asc + 540) % 360) - 180), dm = Math.abs(((mc - x.mc + 540) % 360) - 180); note("return Ascendant, degrees", da);
      if (dt > 120 || da > 0.5 || dm > 0.4) bad++; }
    ok(`${tag} ${c.returns.length} solar returns within 2 minutes, their Asc within 0.5° and MC within 0.4°`, bad === 0, bad); }

  /* progressions */
  { const P = rowOf(res, "prog"), m = matcher(P.events), moon = P.tracks[0].segs; let bad = 0, n = 0;
    for (const x of c.progressions) { const t = Date.parse(x.t); let d, lim = 2 * DAY;
      if (x.what === "moon_sign") { const s = moon.find((q) => q.start !== null && Math.abs(q.start - t) < 5 * DAY && q.label.endsWith(CW.SIGNS[x.sign])); d = s ? Math.abs(s.start - t) : null; if (d !== null) note("progressed Moon's sign change, days", d / DAY); }
      else if (x.what === "aspect") { d = m(`progressed ${x.mover} ${x.aspect} natal ${x.natal}`, t); n++; if (d !== null) { note("progressed aspect, arcseconds of the mover", arcsec(d / 365.2422, x.speed)); if (arcsec(d / 365.2422, x.speed) <= 20) lim = Infinity; } }
      else if (x.what === "station") { d = m(`progressed ${x.mover} stations ${x.retro ? "retrograde" : "direct"}`, t); n++; lim = (["Mercury", "Venus", "Mars"].includes(x.mover) ? 10 : 200) * DAY; if (d !== null) note("progressed station, days", d / DAY); }
      else { d = m(`progressed ${x.what === "new_moon" ? "New" : "Full"} Moon`, t); n++; if (d !== null) note("progressed New or Full Moon, days", d / DAY); }
      if (d === null || d > lim) bad++; }
    ok(`${tag} ${c.progressions.length} progressed sign changes, lunations, aspects and stations each on the board`, bad === 0, bad);
    ok(`${tag} the board lists no progressed event the reference lacks`, P.events.length === n, `${P.events.length} vs ${n}`); }

  /* sidereal ingresses, and the signs the houses are counted from */
  { const jt = rowOf(res, "jtransit"); let bad = 0, count = 0;
    for (const x of c.sidereal_ingresses) { const tr = jt.tracks.find((q) => q.name === (x.body === "Rahu" ? "nodes" : x.body)), t = Date.parse(x.t);
      const s = tr.segs.find((q) => Math.abs(q.start - t) < 3 * DAY && q.label.startsWith(`${x.body} in ${J.RASI[x.sign]}:`));
      if (!s || !(Math.abs(s.start - t) <= 30 * 60e3 || arcsec(Math.abs(s.start - t), x.speed) <= 20)) bad++; else note("sidereal ingress, minutes", Math.abs(s.start - t) / 60e3); }
    for (const tr of jt.tracks.slice(0, 3)) count += tr.segs.filter((s) => s.start >= res.span.t0 && s.start < res.span.t1).length;
    ok(`${tag} ${c.sidereal_ingresses.length} Lahiri sign changes of Saturn, Jupiter and the node, into the right sign`, bad === 0 && count === c.sidereal_ingresses.length, `${bad} bad, ${count} listed`);
    ok(`${tag} natal Moon and Lagna signs are the reference's`, jt.note.includes(`natal Moon in ${J.RASI[c.moon_sign_sidereal]}, Lagna ${J.RASI[c.lagna_sign_sidereal]}`), jt.note); }

  /* Vimshottari */
  { const ad = trackOf(res, "dasha", "antardasha").segs; let bad = 0;
    for (const x of c.vimshottari) { const s = ad.find((q) => q.label === `${x.maha} / ${x.antar}`); if (!s || Math.abs(s.start - Date.parse(x.t)) > 12 * 3600e3) bad++; else note("Vimshottari sub-period turn, hours", Math.abs(s.start - Date.parse(x.t)) / 3600e3); }
    ok(`${tag} ${c.vimshottari.length} antardasha turns within half a day`, bad === 0 && c.vimshottari.length > 0, bad);
    ok(`${tag} and no other turn in the span`, ad.filter((s) => s.start >= res.span.t0 && s.start < res.span.t1).length === c.vimshottari.length); }
}
console.log("Largest gaps from the Swiss Ephemeris reference (two charts, 2027-2036):");
for (const [k, v] of Object.entries(gaps)) console.log(`  ${k.padEnd(52)} ${v < 10 ? v.toFixed(2) : v.toFixed(0)}`);

/* ================= 2. what chart.js and megacal.js already print ================= */
for (const [name, c] of Object.entries(REF.charts)) {
  const { person, res } = built[name], tag = `chart.js ${name}:`;
  for (const asof of ["2028-03-15", "2033-10-02"]) {
    const out = run("chart.js", `${c.args} --asof ${asof} --only timing,jyotish --full`), t = Date.parse(asof + "T12:00:00Z");
    const at = (key, tr) => trackOf(res, key, tr).segs.find((s) => s.start <= t && t < s.end);
    /* firdaria: the period, its lords and its months */
    { const m = /Firdaria: (\w+)(?: \/ (\w+))? — major (\d{4}\.\d\d)–(\d{4}\.\d\d)(?:, sub until (\d{4}\.\d\d))?/.exec(out), mj = at("fird", "major"), sb = at("fird", "sub"), nm = (l) => ({ NNode: "North Node", SNode: "South Node" })[l] || l;
      ok(`${tag} firdaria major on ${asof} is chart.js's, month for month`, m && mj.label.startsWith(nm(m[1]) + " (") && ym(mj.start) === m[3] && ym(mj.end) === m[4], m && m[0]);
      ok(`${tag} firdaria sub on ${asof} is chart.js's`, m && (m[2] ? sb.label === `${nm(m[1])} / ${nm(m[2])}` && ym(sb.end) === m[5] : sb.label.endsWith("(no sub-periods)")), sb.label); }
    /* Vimshottari: the running mahadasha and antardasha and their start months */
    { const md = /(\w\w)@(\d{4}\.\d\d)◀/.exec(out), adm = /(\w\w)\/(\w\w)@(\d{4}\.\d\d)◀/.exec(out), M = at("dasha", "mahadasha"), Ad = at("dasha", "antardasha");
      ok(`${tag} mahadasha on ${asof} is chart.js's`, md && J.GRAHA_AB[M.label] === md[1] && ym(M.start) === md[2], md && md[0]);
      ok(`${tag} antardasha on ${asof} is chart.js's`, adm && Ad.label.split(" / ").map((l) => J.GRAHA_AB[l]).join("/") === `${adm[1]}/${adm[2]}` && ym(Ad.start) === adm[3], adm && adm[0]); }
    /* zodiacal releasing: every level 2 line chart.js prints that touches the span */
    { let lot = "", n = 0, bad = 0;
      for (const line of out.split("\n")) { const f = /From (Spirit|Fortune)/.exec(line); if (f) lot = f[1];
        const m = /L2: (\w+) \/ (\w+)\s+(\d{4}-\d\d-\d\d) → (\d{4}-\d\d-\d\d)(.*)$/.exec(line); if (!m || m[4] <= ymd(res.span.t0) || m[3] >= ymd(res.span.t1)) continue; n++;
        const s = trackOf(res, "zr", `${lot} L2`).segs.find((q) => ymd(q.start) === m[3] && ymd(q.end) === m[4]);
        if (!s || !s.label.startsWith(`${m[1]} / ${m[2]} (`) || /LB/.test(m[5]) !== s.label.includes("loosing of the bond")) bad++; }
      ok(`${tag} ${n} releasing periods printed for ${asof} are on the board, date for date`, n >= 4 && bad === 0, `${bad} of ${n}`); }
    /* profections */
    { let n = 0, bad = 0;
      for (const m of out.matchAll(/age\s+(\d+) \(from (\d{4}-\d\d-\d\d)\): (\w+) house, (\w+) — lord of the year (\w+)/g)) { if (m[2] < ymd(res.span.t0) || m[2] >= ymd(res.span.t1)) continue; n++;
        const s = trackOf(res, "prof", "year").segs.find((q) => ymd(q.start) === m[2]); if (!s || s.label !== `age ${m[1]}: ${m[3]} house, ${m[4]}, lord of the year ${m[5]}`) bad++; }
      ok(`${tag} ${n} profection years printed for ${asof} are on the board`, n >= 3 && bad === 0, bad); }
    /* Sadhe Sati: Saturn's place from the Moon on that day */
    { const m = /Sadhe Sati as of [\d-]+: transit Saturn (\w+), (\d+)\w\w from natal Moon/.exec(out), s = at("jtransit", "Saturn"), span = trackOf(res, "jtransit", "Saturn spans").segs.find((q) => q.start <= t && t < q.end);
      ok(`${tag} Saturn's sign and place from the Moon on ${asof} are chart.js's`, m && s.label.startsWith(`Saturn in ${m[1]}: ${m[2]}`), m && m[0]);
      ok(`${tag} a Sadhe Sati or eighth-house span covers ${asof} exactly when chart.js says so`, m && !!span === ["12", "1", "2", "8"].includes(m[2]) && (!span || /ACTIVE/.test(out.match(/Sadhe Sati.*/)[0]) === span.label.startsWith("Sadhe Sati"))); }
  }
  /* the solar return of one year, as chart.js --return prints it */
  { const out = run("chart.js", `${c.args} --return 2031 --only west --asof 2027-01-01`), m = /Solar return 2031: ([\d-]+ [\d:]+) UT[\s\S]*?Return Asc (\S+ \w+) .*MC (\S+ \w+) · ruler of the return Asc: (\w+)/.exec(out);
    const s = trackOf(res, "return", "return").segs.find((q) => q.label.includes("return 2031-") || q.label.includes("return 2030-12"));
    ok(`${tag} the 2031 return has chart.js's minute, Ascendant, MC and ruler`, m && s && s.label.includes(`return ${m[1]} UT: Asc ${m[2]}, MC ${m[3]}; ruler of the Asc ${m[4]} at`), m && m[0]);
    const ruler = out.slice(out.indexOf("Solar return 2031")).split("\n").find((l) => l.trim().startsWith(m[4] + " ")), h = ruler && /(\d+) \/ \d+\s*$/.exec(ruler);
    ok(`${tag} the ruler's whole-sign return house is chart.js's`, CW.PLANETS7.includes(m[4]) ? h && s.label.includes(`(WS${h[1]})`) : true, ruler); }
  /* BaZi: the years ahead and the luck pillars */
  { const out = run("chart.js", `${c.args} --asof 2029-06-01 --only bazi`), years = trackOf(res, "bazi", "year").segs; let n = 0, bad = 0;
    for (const m of out.matchAll(/^  (\d{4}) (\S\S) (\S+) (?:\(.*?\))?: (.*)$/gm)) { n++; const s = years.find((q) => q.label.startsWith(`${m[1]} ${m[2]} · ${m[3]}`));
      const want = m[4] === "quiet against the natal pillars" ? [] : m[4].split(" | ").map((x) => "natal " + x.replace(/; /g, ` | natal ${x.split(":")[0]}: `));
      if (!s || want.some((w) => !w.split(" | ").every((piece) => s.detail.includes(piece)))) bad++; }
    ok(`${tag} ${n} years ahead carry chart.js's pillar, ten god and relations`, n === 5 && bad === 0, bad);
    const ct = CN.chineseTime({ ut: CW.utDate(person), lat: person.lat, lon: person.lon, clockoff: person.clockoff, stdoff: person.stdoff, useSolar: true });
    const bz = CN.bazi({ ct, utMs: CW.utDate(person).getTime(), gender: person.gender, asofYmd: "2029-06-01" }), luck = trackOf(res, "bazi", "luck pillar").segs;
    ok(`${tag} luck pillars and handover dates are the Chinese engine's`, luck.length >= 1 && luck.every((s) => bz.luck.pillars.some((p) => s.label.startsWith(`luck pillar ${p.gz} ·`) && p.start === ymd(s.start) && p.end === ymd(s.end))), luck.map((s) => s.label + ymd(s.start)).join());
    const li = years.map((s) => ymd(s.start)).filter((d) => d >= "2027");
    ok(`${tag} the year pillar turns on 3, 4 or 5 February every year`, li.length === 10 && li.every((d) => /-02-0[345]$/.test(d)), li.join()); }
  /* ZWDS: the layers of chart.js --fly, read in the middle of each year and on both sides of each turn */
  { const ct = CN.chineseTime({ ut: CW.utDate(person), lat: person.lat, lon: person.lon, clockoff: person.clockoff, stdoff: person.stdoff, useSolar: true });
    const chart = CN.zwdsChart({ ct, gender: person.gender }), yrs = trackOf(res, "zwds", "year").segs, dec = trackOf(res, "zwds", "decade").segs; let bad = 0, n = 0;
    const days = []; for (const s of yrs) { if (s.start >= res.span.t0) days.push(ymd(s.start - DAY), ymd(s.start)); days.push(ymd((Math.max(s.start, res.span.t0) + Math.min(s.end, res.span.t1)) / 2)); }
    for (const d of days) { if (d < ymd(res.span.t0) || d >= ymd(res.span.t1)) continue; n++;
      const fly = CN.zwdsFly(chart, d, person.date), t = Date.parse(d + "T00:00:00Z"), y = yrs.find((s) => s.start <= t && t < s.end), k = dec.find((s) => s.start <= t && t < s.end);
      const same = (seg, ly, word) => seg && seg.label.startsWith(`${word} ${ly.gz}: its Life palace on natal ${ly.palace}`) && ly.mutagen.every((star) => seg.detail.includes(`: ${star}`));
      if (!same(y, fly.layers[1], "year") || !same(k, fly.layers[0], "decade")) bad++; }
    ok(`${tag} ${n} readings of the flying layers (mid-year and both sides of every turn) are what the board lists`, n >= 20 && bad === 0, bad); }
  /* megacal: the bounds layer and the loops come from the same functions */
  { const MC = require("./megacal.js"), mres = MC.build(person, { from: "2027-01-01", to: "2036-12-31", orb: 2.5, top: 10, stationOrb: 1, eclipseOrb: 3, dial: null, watch: [], layers: ["circ"], circKey: "ptolemy" });
    const enters = mres.rows.filter((r) => r.type === "circ" && /enters the bound of/.test(r.summary)), bs = trackOf(res, "bounds", "bound lord").segs;
    ok(`${tag} megacal's ${enters.length} bound changes are the board's, lord and day`, enters.length > 0 && enters.every((r) => bs.some((s) => ymd(s.start) === ymd(r.t) && r.summary.includes(`bound of ${s.label.split(" ")[2].replace(",", "")}`))), enters.map((r) => r.summary).join());
    const meets = mres.rows.filter((r) => r.type === "circ" && /meets/.test(r.summary)), ev = rowOf(res, "bounds").events;
    ok(`${tag} megacal's ${meets.length} partners on the way are the board's`, meets.length === ev.length && meets.every((r) => ev.some((e) => ymd(e.t) === ymd(r.t) && r.summary.startsWith(e.label))), `${meets.length} vs ${ev.length}`);
    const loops = mres.rows.filter((r) => r.type === "loop" && !r.summary.startsWith("Mars")), tev = rowOf(res, "transit").events, word = { conj: "conjunct", sq: "square", opp: "opposite" }; let bad = 0;
    for (const r of loops) { const m = /^(\w+) (\w+) natal (\w+), pass (\d+) of (\d+)$/.exec(r.summary); if (!tev.some((e) => e.label.startsWith(`${m[1]} ${word[m[2]]} natal ${m[3]}, pass ${m[4]} of ${m[5]} (`) && Math.abs(e.t - r.t) < 2.5 * DAY)) bad++; }
    ok(`${tag} megacal's ${loops.length} loop passes carry the same pass numbers on the board, within two days`, loops.length > 20 && bad <= 2, bad); }
}
/* the options chart.js shares */
{ const p = personOf(REF.charts.fixture.args), d = B.build(A, p, { from: 2030, to: 2036, rows: ["fird"] });
  const e = B.build(A, p, { from: 2030, to: 2036, rows: ["fird"], firdOpt: { subs: "equal", nodes: "end" } });
  const out = run("chart.js", `${REF.charts.fixture.args} --asof 2035-06-01 --only timing --firdaria equal --firdaria-nodes end`), m = /Firdaria: (\w+) \/ (\w+) — major (\S+)–(\S+), sub until (\S+)/.exec(out);
  const t = Date.parse("2035-06-01T12:00:00Z"), mj = e.rows[0].tracks[0].segs.find((s) => s.start <= t && t < s.end), sb = e.rows[0].tracks[1].segs.find((s) => s.start <= t && t < s.end);
  ok("--firdaria equal --firdaria-nodes end: the board follows chart.js", m && mj.label.startsWith(m[1]) && sb.label === `${m[1]} / ${m[2]}` && ym(sb.end) === m[5] && ym(mj.start) === m[3], m && m[0]);
  ok("the firdaria options change the row", JSON.stringify(d.rows[0].tracks) !== JSON.stringify(e.rows[0].tracks));
  const deep = B.build(A, p, { from: 2027, to: 2036, rows: ["dasha"], deep: true }), pd = deep.rows[0].tracks[2].segs, ad = deep.rows[0].tracks[1].segs;
  ok("--deep: nine sub-sub periods fill each sub-period, in Vimshottari order from its own lord", ad.filter((a) => a.start >= deep.span.t0 && a.end <= deep.span.t1).every((a) => { const mine = pd.filter((q) => q.label.startsWith(a.label + " / ")); return mine.length === 9 && mine[0].start === a.start && mine[8].end === a.end && mine[0].label.endsWith(" / " + a.label.split(" / ")[1]); }) && pd.length > 9);
  const std = B.build(A, p, { from: 2030, to: 2030, rows: ["bazi"], useSolar: false });
  ok("--std-time: the BaZi row says which clock the hour is from", /standard time/.test(std.rows[0].note) && /true solar time/.test(B.build(A, p, { from: 2030, to: 2030, rows: ["bazi"] }).rows[0].note));
  const nb = B.build(A, p, { from: 2027, to: 2036, rows: ["bounds"], circKey: "naibod" }), pt = B.build(A, p, { from: 2027, to: 2036, rows: ["bounds"] });
  ok("--circ-key naibod: every bound comes later than under Ptolemy's key", nb.rows[0].tracks[0].segs.every((s, i) => s.start > pt.rows[0].tracks[0].segs[i].start) && /Naibod/.test(nb.rows[0].note));
  const far = B.build(A, p, { from: 2030, to: 2030, rows: ["return"], returnPlace: { lat: -33.9, lon: 151.2 } }), near = B.build(A, p, { from: 2030, to: 2030, rows: ["return"] });
  ok("--return-place: same moment, another Ascendant", far.rows[0].tracks[0].segs[0].start === near.rows[0].tracks[0].segs[0].start && far.rows[0].tracks[0].segs[0].label !== near.rows[0].tracks[0].segs[0].label && /cast for -33.90, 151.20/.test(far.rows[0].note)); }
/* BaZi relations: a three-harmony is completed only when the natal chart holds the other two branches */
{ const r = CN.pillarRelations("甲子", ["戊辰", "庚申", "乙巳", "丙戌"]);
  ok("pillarRelations: 子 with natal 申 and 辰 completes the water trine, and says where", r.some((x) => x.kind === "completion" && /Monkey–Rat–Dragon → water/.test(x.text) && /natal month and year/.test(x.text)));
  ok("pillarRelations: clash, harm, punishment and combination carry their kind", CN.pillarRelations("壬戌", ["戊辰", "庚申", "乙酉", "丙卯".replace("卯", "戌")]).some((x) => x.kind === "clash" && x.pillar === "year") && CN.pillarRelations("辛亥", ["戊辰", "庚申", "乙巳", "丙戌"]).map((x) => x.kind).join() === "harm,stem-clash,clash,stem-combination");
  ok("pillarRelations: no completion with only one of the other two", !CN.pillarRelations("甲子", ["戊辰", "庚午", "乙巳", "丙戌"]).some((x) => x.kind === "completion")); }

/* ================= 3. what must always hold ================= */
const VERDICT = /\b(good|bad|lucky|unlucky|favou?rable|unfavou?rable|auspicious|inauspicious|benefic|malefic|fortunate|unfortunate|danger\w*|warning|best|worst|peak|score[d]?|beware|should|easy|hard|difficult)\b/i;
/* -> list of what is wrong (empty = all holds) */
function invariants(res, o) {
  const bad = [], { t0, t1 } = res.span, keys = new Set();
  for (const r of res.rows) {
    for (const tr of r.tracks) {
      for (const s of tr.segs) { if (s.start !== null && s.end !== null && !(s.end > s.start)) bad.push(`${r.key}/${tr.name}: a period ends before it starts`);
        if ((s.end !== null && s.end <= t0) || (s.start !== null && s.start >= t1)) bad.push(`${r.key}/${tr.name}: a period outside the span is listed`); }
      for (let i = 1; i < tr.segs.length; i++) { const a = tr.segs[i - 1], b = tr.segs[i];
        if (a.end !== null && b.start !== null && a.end - b.start > 1) bad.push(`${r.key}/${tr.name}: periods overlap at ${ymd(b.start)}`);
        if (tr.continuous && !(a.end !== null && b.start !== null && Math.abs(a.end - b.start) <= 1)) bad.push(`${r.key}/${tr.name}: gap after ${a.label}`); }
      if (tr.continuous) { const f = tr.segs[0], l = tr.segs[tr.segs.length - 1];
        if (!f || f.start === null || f.start > t0) bad.push(`${r.key}/${tr.name}: does not reach the start of the span`);
        if (!l || l.end === null || l.end < t1) bad.push(`${r.key}/${tr.name}: does not reach the end of the span`); }
      tr.segs.forEach((s) => { if (s.start === null || s.start === res.birth || s.start < t0 || s.start >= t1) return; keys.add(r.key + "|" + Math.round(s.start / 1000)); });
    }
    for (const e of r.events) { if (!(e.t >= t0 && e.t < t1)) bad.push(`${r.key}: an event outside the span`); keys.add(r.key + "|" + Math.round(e.t / 1000)); }
  }
  /* the handover list is the union of the rows' boundaries, once each, in time order */
  const hk = res.handovers.map((h) => h.row + "|" + Math.round(h.t / 1000));
  if (new Set(hk).size !== hk.length) bad.push("handovers: an entry twice");
  if (hk.length !== keys.size || hk.some((k) => !keys.has(k))) bad.push(`handovers: ${hk.length} listed, ${keys.size} boundaries in the rows`);
  if (res.handovers.some((h, i) => i && h.t < res.handovers[i - 1].t)) bad.push("handovers: out of order");
  /* clusters, by the definition in the header */
  const H = res.handovers.filter((h) => o.clusterYearly || !h.yearly), W = o.clusterDays * DAY, inC = new Set();
  let last = -Infinity;
  for (const c of res.clusters) {
    const mem = H.filter((h) => h.t >= c.start && h.t <= c.end), rows = new Set(mem.map((h) => h.row));
    if (c.end - c.start > W) bad.push("cluster: longer than the window");
    if (rows.size < o.clusterMin || rows.size !== c.rows.length || c.rows.some((k) => !rows.has(k))) bad.push("cluster: rows do not match its boundaries");
    if (mem.length !== c.members.length) bad.push("cluster: members are not the boundaries between its dates");
    if (c.start <= last) bad.push("cluster: overlaps the one before"); last = c.end;
    for (const h of mem) inC.add(h);
  }
  for (const h of H) if (!inC.has(h) && new Set(H.filter((x) => x.t >= h.t && x.t <= h.t + W).map((x) => x.row)).size >= o.clusterMin) { bad.push(`cluster: missed one opening at ${ymd(h.t)}`); break; }
  return bad;
}
for (const [name, c] of Object.entries(REF.charts)) {
  const { person, res } = built[name], o = Object.assign({ from: 2027, to: 2036 }, BASE), tag = `invariants ${name}:`;
  ok(`${tag} continuous tracks tile 2027-2036, handovers are the union of the rows, clusters keep their definition`, invariants(res, o).length === 0, invariants(res, o).slice(0, 3).join("; "));
  ok(`${tag} all twelve rows, in order`, res.rows.map((r) => r.key).join() === B.ROW_KEYS.join());
  ok(`${tag} every continuous technique is marked so`, ["prof/year", "fird/major", "fird/sub", "return/return", "prog/Moon", "bounds/bound lord", "zr/Fortune L1", "zr/Fortune L2", "zr/Spirit L1", "zr/Spirit L2", "dasha/mahadasha", "dasha/antardasha", "jtransit/Saturn", "jtransit/Jupiter", "jtransit/nodes", "bazi/luck pillar", "bazi/year", "zwds/decade", "zwds/year"].every((k) => { const [r, t] = k.split("/"); return trackOf(res, r, t).continuous; }));
  const text = B.toText(res, o, "x"), body = text.split("\n").slice(2).join("\n");
  ok(`${tag} the printout carries no verdict word`, !VERDICT.test(body.replace(/Lot of Fortune|from Fortune|Fortune L\d|\[Fortune/g, "")), (VERDICT.exec(body) || [])[0]);
  ok(`${tag} no NaN, undefined or null in text or CSV`, !/NaN|undefined|Invalid|null|\[object/.test(text + B.toCsv(res)));
  ok(`${tag} the once-a-year turnovers are in the handovers but open no cluster`, res.handovers.some((h) => h.yearly) && res.clusters.every((k) => k.members.every((m) => !res.handovers.find((h) => h.t === m.t && h.row === m.row).yearly)));
  const yearly = B.build(A, person, Object.assign({}, o, { clusterYearly: true })), oy = Object.assign({}, o, { clusterYearly: true });
  ok(`${tag} with the yearly turnovers counted the clusters still keep their definition, and every birthday has one row more`, invariants(yearly, oy).length === 0 && JSON.stringify(yearly.handovers) === JSON.stringify(res.handovers) && yearly.clusters.some((k) => k.rows.includes("prof")));
  for (const [days, min] of [[10, 2], [60, 5], [366, 12]]) { const r2 = { ...res, clusters: B.clustersOf(res.handovers, { clusterDays: days, clusterMin: min, clusterYearly: false }) };
    ok(`${tag} clusters of ${min}+ rows in ${days} days keep their definition`, invariants(r2, { clusterDays: days, clusterMin: min, clusterYearly: false }).length === 0); }
  /* a row asked for alone is the row of the full board */
  const some = B.build(A, person, { from: 2027, to: 2036, rows: ["zr", "prof", "eclipse"] });
  ok(`${tag} --only gives the same rows as the full board, in board order`, some.rows.map((r) => r.key).join() === "prof,eclipse,zr" && some.rows.every((r) => JSON.stringify(r) === JSON.stringify(rowOf(res, r.key))));
  ok(`${tag} and its handovers are those rows' share of the full list`, JSON.stringify(some.handovers) === JSON.stringify(res.handovers.filter((h) => ["zr", "prof", "eclipse"].includes(h.row))));
  /* the CSV is the rows, line for line, then the clusters */
  const csv = B.toCsv(res).trim().split("\n"), items = res.rows.reduce((n, r) => n + B.itemsOf(r).length, 0);
  ok(`${tag} the CSV has a header, one line per period or event and one per cluster`, csv[0] === "row,start,end,label,detail" && csv.length === 1 + items + res.clusters.length && csv.filter((l) => l.startsWith("cluster,")).length === res.clusters.length);
  ok(`${tag} every period has both dates in the CSV, every event one`, csv.slice(1).every((l) => /^[a-z]+,\d{4}-\d\d-\d\d,(\d{4}-\d\d-\d\d)?,/.test(l)));
}
/* degrees are cut to the arcminute by the helper in extras.js, never rounded up */
{ const p = personOf(REF.charts.madeup.args), res = built.madeup.res, nat = CW.natal(A, { ut: CW.utDate(p), lat: p.lat, lon: p.lon });
  const text = B.toText(res, BASE, "");
  ok("natal points print through the truncating helper", nat.rows.every((r) => text.includes(`${r.body} ${X.fmtSignDegMin(r.lon)}`)) && text.includes(`Asc ${X.fmtSignDegMin(nat.asc)}`));
  ok("houses print Placidus first with whole-sign beside it", /, P\d+ \(WS\d+\)/.test(text));
  const polar = B.build(A, personOf("1990-02-02 03:00 +2 +2 69.6 18.9 male"), { from: 2027, to: 2029 });
  ok("inside the polar circle: Porphyry houses stand in, the bounds row says it is unavailable, the rest holds", /Po\d+ \(WS\d+; Porphyry/.test(B.toText(polar, BASE, "")) && /Unavailable at this latitude/.test(rowOf(polar, "bounds").note) && invariants(polar, BASE).length === 0, invariants(polar, BASE).join("; "));
  /* born inside the span: every track starts at the birth, which is not a handover */
  const baby = B.build(A, personOf("2027-06-15 23:30 +13 +13 -13.8 -171.8 female"), { from: 2027, to: 2030 });
  ok("born inside the span: the span starts at the birth and nothing is listed before it", baby.span.t0 === baby.birth && invariants(baby, BASE).length === 0 && baby.handovers.every((h) => h.t > baby.birth), invariants(baby, BASE).join("; "));
  ok("born inside the span: first profection year, the birth as the first 'return', the childhood limit before the first ZWDS decade", /age 0: 1st house/.test(trackOf(baby, "prof", "year").segs[0].label) && trackOf(baby, "return", "return").segs[0].label.startsWith("birth ") && /childhood limit/.test(trackOf(baby, "zwds", "decade").segs[0].label) && trackOf(baby, "bazi", "luck pillar").segs[0].label === "before the first luck pillar");
  const old = B.build(A, personOf("1890-05-05 05:05 +1 +1 48 11 female"), { from: 2027, to: 2028, rows: ["dasha"] });
  ok("past the 120 years of Vimshottari the row says when it ended", /120 years\) end on \d{4}-\d\d-\d\d/.test(old.rows[0].note) && !old.rows[0].tracks[0].continuous && old.rows[0].tracks[0].segs.length === 0, old.rows[0].note);
  const leap = B.build(A, personOf("1996-02-29 12:00 +5:30 +5:30 28.6 77.2 male"), { from: 2027, to: 2028, rows: ["prof"] });
  ok("a 29 February birthday turns on 1 March in common years and on the 29th in leap years", leap.rows[0].tracks[0].segs.map((s) => ymd(s.start)).join() === "2026-03-01,2027-03-01,2028-02-29");
  { const birth = "1996-02-29 12:00 +5:30 +5:30 28.6 77.2 male", said = run("chart.js", birth + " --only timing --asof 2026-06-01").split("\n").map((l) => l.match(/age +(\d+) \(from (\S+)\): (\w+) house, (\w+)/)).filter(Boolean).slice(0, 3).map((m) => m.slice(1).join(" "));
    ok("and chart.js prints the same dates, houses and signs for them (TORTURE-WEST.md W1)", said.length === 3 && leap.rows[0].tracks[0].segs.map((s) => { const m = s.label.match(/^age (\d+): (\w+) house, (\w+)/); return `${m[1]} ${ymd(s.start)} ${m[2]} ${m[3]}`; }).join() === said.join(), said.join()); }
  const far = B.build(A, personOf("2339-06-30 00:00 +14 +14 0 -160 male"), { from: 2892, to: 2893, rows: ["return"] });
  ok("a return five centuries after the birth is found, as in chart.js, and the strip has no gap (W2)", far.rows[0].tracks[0].segs.map((s) => ymd(s.start)).join() === "2891-06-27,2892-06-26,2893-06-27" && invariants(far, BASE).length === 0, far.rows[0].tracks[0].segs.map((s) => ymd(s.start)).join());
  let threw = ""; try { B.build(A, p, { from: 1990, to: 1995 }); } catch (e) { threw = e.message; }
  ok("a span that ends before the birth is refused", /before the birth/.test(threw)); }
/* gloss: nothing changes outside the Chinese and Sanskrit terms */
{ const p = personOf(REF.charts.madeup.args), plain = built.madeup.res, g = B.build(A, p, { from: 2027, to: 2036, gloss: true });
  const same = ["prof", "fird", "return", "prog", "transit", "eclipse", "bounds", "zr"];
  ok("--gloss leaves the Western rows untouched", same.every((k) => JSON.stringify(rowOf(plain, k)) === JSON.stringify(rowOf(g, k))));
  ok("--gloss puts English beside pillars, ten gods, palaces, stars and transformations", /丁未 Ding-Goat · \S+ [A-Z]/.test(trackOf(g, "bazi", "year").segs[1].label) && /祿 Lu: \S+ [A-Z][\w /]+ in \S+ [A-Z]/.test(trackOf(g, "zwds", "year").segs[0].detail) && /pillars year \S\S [A-Z]/.test(rowOf(g, "bazi").note));
  ok("--gloss puts English beside the Sanskrit sign names", /Saturn in \w+ \((Aries|Taurus|Gemini|Cancer|Leo|Virgo|Libra|Scorpio|Sagittarius|Capricorn|Aquarius|Pisces)\)/.test(trackOf(g, "jtransit", "Saturn").segs[0].label) && !/\(/.test(trackOf(plain, "jtransit", "Saturn").segs[0].label));
  ok("--gloss moves no date", JSON.stringify(g.handovers.map((h) => [h.t, h.row])) === JSON.stringify(plain.handovers.map((h) => [h.t, h.row])) && JSON.stringify(g.clusters) === JSON.stringify(plain.clusters));
  const hanzi = /[\u3400-\u9fff]+/g, bare = [];
  for (const k of ["bazi", "zwds"]) for (const x of B.itemsOf(rowOf(g, k))) for (const m of (x.label + " — " + x.detail).matchAll(/([\u3400-\u9fff]+)(.?.?)/g)) if (!/^ [A-Za-z(]/.test(m[2])) bare.push(m[0]);   /* "clash 冲 (Dragon–Dog)": the relation lines carry their English around the character, as in chart.js */
  ok("with --gloss every Chinese term in the BaZi and ZWDS rows is followed by English", bare.length === 0, [...new Set(bare)].slice(0, 6).join(" | ")); void hanzi; }
/* megacal still prints what it printed: its frozen self-test */
ok("megacal's own self-test still passes on the shared searches", spawnSync("node", ["megacal.js", "--selftest"], { cwd: __dirname }).status === 0);

/* ================= 4. the command line ================= */
{ const base = "2000-01-01 12:00 +0 +0 51.5 0 female";
  const cli = (args) => spawnSync("node", ["board.js", ...args.split(" ").filter(Boolean)], { encoding: "utf8", cwd: __dirname });
  const full = cli(`${base} --from 2027 --to 2028`);
  ok("board.js prints the engine's text for the chart", full.status === 0 && full.stdout.trimEnd() === B.toText(B.build(A, personOf(base), { from: 2027, to: 2028 }), BASE, "chart 2000-01-01 12:00 (clock +0, standard +0) at 51.5, 0, female"));
  ok("the printout has a block per row, then HANDOVERS, then CLUSTERS", B.ROW_KEYS.every((k) => full.stdout.includes(`(${k})`)) && full.stdout.indexOf("=== HANDOVERS") > full.stdout.indexOf("(zwds)") && full.stdout.indexOf("=== CLUSTERS") > full.stdout.indexOf("=== HANDOVERS"));
  const dflt = cli(`${base} --only prof`), ny = new Date().getFullYear() + 1;
  ok("the default span is next year and the nine after it", dflt.status === 0 && dflt.stdout.startsWith(`seidan technique board · ${ny} to ${ny + 9} ·`), dflt.stdout.split("\n")[0]);
  ok("--from alone runs ten years", cli(`${base} --from 2040 --only prof`).stdout.startsWith("seidan technique board · 2040 to 2049 ·"));
  const only = cli(`${base} --from 2027 --to 2027 --only zr,profection,sr`);
  ok("--only picks rows by short name or alias", only.status === 0 && ["(prof)", "(return)", "(zr)"].every((k) => only.stdout.includes(k)) && !only.stdout.includes("(fird)"));
  const csv = cli(`${base} --from 2027 --to 2027 --only prof,eclipse --csv`);
  ok("--csv prints the flat table and nothing else", csv.status === 0 && csv.stdout.startsWith("row,start,end,label,detail\nprof,2027-01-01,2028-01-01,") && csv.stdout === B.toCsv(B.build(A, personOf(base), { from: 2027, to: 2027, rows: ["prof", "eclipse"] })));
  const tmp = path.join(os.tmpdir(), `board-test-${process.pid}.csv`), toFile = cli(`${base} --from 2027 --to 2027 --only prof --csv ${tmp}`);
  ok("--csv FILE writes the table to the file", toFile.status === 0 && /csv written/.test(toFile.stdout) && fs.readFileSync(tmp, "utf8").startsWith("row,start,end,label,detail\nprof,")); try { fs.unlinkSync(tmp); } catch (e) { /* nothing to clean */ }
  ok("--gloss, --deep, --std-time, --cluster-yearly and the firdaria flags are accepted together", cli(`${base} --from 2027 --to 2027 --gloss --deep --std-time --cluster-yearly --firdaria equal --firdaria-nodes end --circ-key naibod --cluster-days 45 --cluster-min 2 --return-place 40.7 -74`).status === 0);
  ok("--cluster-days and --cluster-min reach the clusters", /2 or more different rows within 45 days/.test(cli(`${base} --from 2027 --to 2027 --only zr,dasha --cluster-days 45 --cluster-min 2`).stdout));
  const errs = [["", /^Usage: node board\.js/], ["2000-01-01 12:00 +0 +0 51.5 0", /^Usage/], [`${base} extra`, /Unexpected extra argument/], ["2000-13-01 12:00 +0 +0 51.5 0 female", /DATE/], ["2000-01-01 - +0 +0 51.5 0 female", /TIME/],
    ["2000-01-01 12:00 +0 +0 95 0 female", /LAT/], [`${base} --bogus`, /Unknown option --bogus/], [`${base} --from`, /--from needs a year/], [`${base} --from 27`, /--from needs a year/], [`${base} --from 2030 --to 2029`, /--to is before --from/],
    [`${base} --from 2027 --to 2090`, /at most 40/], [`${base} --from 1990`, /before the birth year/], [`${base} --to 1990`, /before the birth year/], [`${base} --only prof,nope`, /Unknown --only row "nope"/], [`${base} --only ,`, /--only needs/],
    [`${base} --firdaria odd`, /--firdaria takes/], [`${base} --firdaria-nodes odd`, /--firdaria-nodes takes/], [`${base} --return-place 40`, /--return-place needs/], [`${base} --return-place 95 10`, /--return-place needs/],
    [`${base} --circ-key x`, /--circ-key takes/], [`${base} --cluster-days 0`, /--cluster-days needs/], [`${base} --cluster-min 1`, /--cluster-min needs/], [`${base} --gloss --gloss`, /more than once/], [`${base} --to 3000`, /--to needs a year/]];
  for (const [args, re] of errs) { const r = cli(args); ok(`bad input "${args || "(none)"}" is one line on stderr, exit 1, nothing printed`, r.status === 1 && r.stdout === "" && re.test(r.stderr) && r.stderr.trim().split("\n").length === 1, r.stderr); }
  /* board.js itself holds no rule: it never touches the sky or a calendar */
  const src = fs.readFileSync(path.join(__dirname, "board.js"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  ok("board.js only parses and prints: no astronomy call, no engine but core-board.js", !/\bA\.\w+\(|bodyLon|core-west|core-chinese|core-jyotish|extras\.js/.test(src)); }

/* ================= 5. random charts ================= */
if (!QUICK) {
  let s = SEED >>> 0; const rnd = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const int = (a, b) => a + Math.floor(rnd() * (b - a + 1)), pick = (a) => a[int(0, a.length - 1)], p2 = (n) => String(n).padStart(2, "0");
  let crashed = 0, dirty = 0, broken = 0; const first = [];
  for (let i = 0; i < FUZZ; i++) {
    const y = rnd() < 0.1 ? int(1600, 2900) : int(1925, 2032), lon = +(rnd() * 360 - 180).toFixed(3), lat = +(rnd() < 0.12 ? pick([-1, 1]) * (66.6 + rnd() * 23) : rnd() * 130 - 65).toFixed(3);
    const std = Math.max(-12, Math.min(14, Math.round(lon / 15) + pick([0, 0, 0, 1, -1]))), clock = Math.min(14, std + pick([0, 0, 1]));
    const person = { date: `${y}-${p2(int(1, 12))}-${p2(int(1, 28))}`, time: `${p2(int(0, 23))}:${p2(int(0, 59))}`, clockoff: clock, stdoff: std, lat, lon, gender: pick(["male", "female"]) };
    const from = Math.min(2990, Math.max(y, rnd() < 0.25 ? y + int(0, 2) : y + int(0, 110))), to = from + (rnd() < 0.08 ? 9 : int(0, 2));
    const o = { from, to, rows: rnd() < 0.5 ? null : B.ROW_KEYS.filter(() => rnd() < 0.4), firdOpt: { subs: pick(["proportional", "equal"]), nodes: pick(["middle", "end"]) }, deep: rnd() < 0.3, circKey: pick(["ptolemy", "naibod"]),
      useSolar: rnd() < 0.8, gloss: rnd() < 0.5, clusterDays: pick([30, 30, 7, 90]), clusterMin: pick([3, 3, 2, 4]), clusterYearly: rnd() < 0.3, returnPlace: rnd() < 0.2 ? { lat: +(rnd() * 120 - 60).toFixed(2), lon: +(rnd() * 360 - 180).toFixed(2) } : null };
    if (o.rows && !o.rows.length) o.rows = [pick(B.ROW_KEYS)];
    const what = `${person.date} ${person.time} ${clock} ${std} ${lat} ${lon} ${person.gender} ${from}-${to} ${JSON.stringify(o.rows)}`;
    try {
      const res = B.build(A, person, o), out = B.toText(res, o, "fuzz") + "\n" + B.toCsv(res);
      if (/NaN|undefined|Invalid|\bnull\b|\[object/.test(out)) { dirty++; if (first.length < 4) first.push("dirty: " + what + " :: " + out.split("\n").find((l) => /NaN|undefined|Invalid|\bnull\b|\[object/.test(l)).slice(0, 160)); }
      const inv = invariants(res, o); if (inv.length) { broken++; if (first.length < 4) first.push("invariant: " + what + " :: " + inv.slice(0, 2).join("; ")); }
    } catch (e) { crashed++; if (first.length < 4) first.push("crash: " + what + " :: " + (e.stack || e.message).split("\n").slice(0, 3).join(" | ")); }
  }
  ok(`fuzz: ${FUZZ} random charts and spans (seed ${SEED}) build and print without a crash`, crashed === 0, first.join("\n"));
  ok(`fuzz: no NaN, undefined, null or Invalid Date in any text or CSV`, dirty === 0, first.join("\n"));
  ok(`fuzz: tiling, handover union and cluster definition hold on every one`, broken === 0, first.join("\n"));
}

console.log(`${pass} passed, ${fail} failed${QUICK ? " (quick: random charts left out)" : ""}`);
process.exit(fail ? 1 : 0);
