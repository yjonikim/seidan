#!/usr/bin/env node
/* tests-golden.js: the golden charts. One key for all four systems, seidan checked against answers other programs gave.
   Run: node tests-golden.js      (nothing to install, no network; exits 1 on any failure)

     --system west|jyotish|bazi|zwds|snapshot|tables|cli    one part only
     --chart G07                            one chart only
     --verbose                              list every check, not just the failures
     --key DIR                              another folder with its own charts.json and key files

   golden/README.md explains the key in plain words: what each file holds, how to add a chart, how to make it again.
   Every value carries a label, printed with any failure:
     independent   worked out without seidan or its libraries (Swiss Ephemeris, an unrelated Zi Wei program, the written
                   rules). A failure means seidan and the outside answer now disagree.
     snapshot      seidan's own output, frozen, because no outside source was to be had. A failure means "this changed";
                   it says nothing about which version is right.
   Values are read from the engine functions, so rewording chart.js or the site does not trip this file. Six things the engine
   itself gives only as lines of text: the solar return, stars within a degree, the releasing periods from now on, the table of
   profections, the relations between pillars, and the lunar date in English. Reword those in the engine and the reader here
   (readWest, readRelations, inFigures) has to follow.
   Allowed differences are in golden/tolerances.json. Disagreements already looked into and left for the owner are in
   golden/known-disagreements.json: they are listed on every run, do not fail it, and must be removed once they are gone. */
"use strict";
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
const { A, Solar } = require("./libs.js");
const W = require("./core-west.js"), C = require("./core-chinese.js"), J = require("./core-jyotish.js"), X = require("./extras.js"), SB = require("./shadbala.js");

const BODIES = W.BODIES, GRAHAS = ["Lagna", "Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu"];
const DIVISIONS = [1, 2, 3, 4, 7, 9, 10, 12, 16, 20, 24, 27, 30, 40, 45, 60], BRANCHES = [..."子丑寅卯辰巳午未申酉戌亥"];
const LORDS = ["abda", "masa", "vara", "hora", "tribhaga"];      /* rulers of the year, month, day, hour and third of the day or night */
const DAY = 864e5, pad = (n) => String(n).padStart(2, "0"), ymd = (ms) => new Date(ms).toISOString().slice(0, 10);
const gap = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
/* "+5:45" or "-3.5" -> hours, read here rather than through cliargs.js so a fault there cannot hide one here */
const hours = (s) => (/^\s*-/.test(s) ? -1 : 1) * String(s).replace(/^\s*[+-]/, "").split(":").reduce((h, x, i) => h + Number(x) / (i ? 60 : 1), 0);

/* ================= reading seidan: each function returns one chart in the shape of the key ================= */
function moment(c) {
  const ut = W.utDate({ date: c.date, time: c.time, clockoff: hours(c.clock) });
  return { ut, asof: new Date(c.asof + "T12:00:00Z"), natal: W.natal(A, { ut, lat: c.lat, lon: c.lon }) };
}
/* a position out of a line of text */
const readLon = (text, tag) => { const m = text.match(new RegExp(tag + " (\\d+)°(\\d+)′ (\\w+)")); return m ? W.SIGNS.indexOf(m[3]) * 30 + +m[1] + m[2] / 60 : NaN; };

function readWest(c) {
  const { ut, asof, natal: n } = moment(c), lon = n.rows.map((r) => r.lon), [y, m, d] = c.date.split("-").map(Number), [ay, am, ad] = c.asof.split("-").map(Number);
  const { fortune, spirit } = W.lots(n.asc, lon[0], lon[1], n.isDay), lots = { Fortune: fortune, Spirit: spirit };
  for (const [k, x] of W.hermeticLots({ rows: n.rows, asc: n.asc, isDay: n.isDay, fortune, spirit })) lots[k] = x;
  const hour = W.planetaryHour(A, { ut, lat: c.lat, lon: c.lon, clockoff: hours(c.clock) }), syz = W.prenatalSyzygy(A, ut);
  const tr = W.transits(A, c.asof, n.rows), age = W.ageYears(ut, asof), pf = W.profection(n.asc, { y, m, d }, { y: ay, m: am, d: ad });
  const tm = W.timing(A, { ut, asof, rows: n.rows, asc: n.asc, mc: n.mc, ramc: n.ramc, lat: c.lat, eps: n.eps, isDay: n.isDay, firdOpt: { subs: "proportional", nodes: "middle" } });
  const lord = (subs, nodes) => { const f = X.firdariaAt(n.isDay, age, { subs, nodes }); return [f.major, f.sub, f.mStart, f.mEnd].concat(f.sub ? [+f.subStart.toFixed(3), +f.subEnd.toFixed(3)] : []); };
  /* read out of text: the releasing periods from now on, and six years of profections */
  const said = X.zodiacalReleasing({ fortune, spirit, ut, asof }), signAt = (name) => W.SIGNS.indexOf(name), soon = (lot) => {
    const at = said.findIndex((l) => l.includes(`From ${lot}`)), rest = said.slice(at + 2), l2 = rest.slice(0, rest.concat("").findIndex((l) => !l.includes("L2:")));
    return [signAt((said[at + 1].match(/(\w+) \S+ ◀/) || [])[1]), l2.map((l) => { const m = l.match(/ \/ (\w+) +(\S+)/) || []; return [signAt(m[1]), m[2], +(l.match(/\[(\d+)\w\w from Fortune/) || [0, 0])[1]]; }), l2.findIndex((l) => l.includes("◀"))]; };
  const yearly = X.profections({ asc: n.asc, birth: c.date, asof }).map((l) => l.match(/age +(\d+) \(from (\S+)\): (\d+)\w\w house, (\w+) .* (\w+?)( +◀)?$/)).filter(Boolean);
  const release = (lot) => { const l1 = X.zrLevel1(Math.floor(lot / 30), ut.getTime(), asof.getTime() + 1);
    return { L1: l1.map((p) => [p.sign, ymd(p.start)]), L2: X.zrLevel2(l1[l1.length - 1]).map((p) => [p.sign, ymd(p.start)].concat(p.lb ? ["LB"] : [])) }; };
  const ret = X.solarReturn(A, { rows: n.rows, asc: n.asc, ut, year: ay, lat: c.lat, lon: c.lon, birth: c.date }).join("\n"), at = ret.match(/(\d{4}-\d\d-\d\d) (\d\d:\d\d)/);
  const TAG = { CAZIMI: "cazimi" };
  return {
    lon, rx: n.rows.filter((r) => r.rx).map((r) => r.body), eps: n.eps * W.R2D, armc: n.ramc, asc: n.asc, mc: n.mc,
    system: n.cusps ? "Placidus" : n.porphyry ? "Porphyry" : "none", cusps: (n.cusps || n.porphyry || []).slice(1),
    whole: n.rows.map((r) => r.house), quadrant: n.rows.map((r) => (n.cusps ? r.ph : r.po)), day: n.isDay, lots,
    dignity: Object.fromEntries(W.dignities(n.rows, n.isDay).map((g) => [g.body, [g.tags.join(", "), g.bound, g.face, g.sect]])),
    phase: Object.fromEntries(W.solarPhases(n.rows).map((p) => [p.body, [TAG[p.tag] || p.tag, p.side, p.elong]])),
    aspects: W.natalAspects(n.rows, n.asc, n.mc).map((a) => [a.a, a.name, a.b, a.orb, a.motion, a.outOfSign ? "out of sign" : ""]),
    wheel: W.wheelAspects(n.rows).map((a) => `${n.rows[a.i].body} ${a.ang} ${n.rows[a.j].body}`),
    hour: hour && [hour.day, hour.hour, hour.idx, hour.minutes, hour.number, hour.isDayHour], syzygy: syz && [syz.isNew ? "new" : "full", syz.moonLon, syz.daysBefore],
    mansion: X.manzilOf(lon[1]), stars: Object.fromEntries(X.starLongitudes(A, ut)),
    starHits: [...X.behenian(A, { ut, pts: n.rows.map((r) => [r.body, r.lon]).concat([["Asc", n.asc], ["MC", n.mc]]) }).join(" ").matchAll(/(\w+ with [^;]+?) \(\d+°/g)].map((m) => m[1]),
    transits: tr.rows.map((r) => r.lon), transitHits: tr.hits.map((h) => [`${h.t} ${h.nm} ${h.n}`, h.orb]),
    age: tm.ageY, arc: tm.arc, progressed: tm.prog.map((p) => p.lon), progressedAngles: tm.pAngles.map((p) => p.lon),
    progressedHits: tm.hits.filter((h) => h.tag === "prog").map((h) => [`${h.t} ${h.nm} ${h.n}`, h.orb]),
    arcHits: tm.hits.filter((h) => h.tag === "SA").map((h) => [`${h.t} ${h.nm} ${h.n}`, h.orb]),
    firdaria: { proportional: lord("proportional", "middle"), equal: lord("equal", "middle"), "nodes at the end": lord("proportional", "end") },
    profections: yearly.map((m) => [+m[1], m[2], +m[3], signAt(m[4]), m[5]]), profectionMark: yearly.findIndex((m) => m[6]), releasingNow: { Spirit: soon("Spirit"), Fortune: soon("Fortune") },
    profection: [pf.age, pf.profSign, pf.lord], releasing: { Spirit: release(spirit), Fortune: release(fortune) },
    return: [at ? `${at[1]}T${at[2]}:00Z` : ret.slice(0, 80), readLon(ret, "Return Asc"), readLon(ret, "MC")],
    returnChart: Object.fromEntries(W.PLANETS7.map((b) => { const m = ret.match(new RegExp(`^ *${b} .* (\\d+) / (\\d+)$`, "m")) || []; return [b, [readLon(ret, "\n *" + b + " +").toFixed(4), +m[1], +m[2]]]; })),
  };
}

/* a yoga by its key in the engine's own name list, so a change of spelling does not count as a change of yoga */
function yogaKey(name, Y) {
  for (const k of ["Harsha", "Sarala", "Vimala"]) if (name === `${Y.Viparita} (${Y[k]})`) return "Viparita " + k;
  for (const k of ["Dainya", "Khala", "Maha"]) if (name === `${Y[k]} Parivartana`) return k + " Parivartana";
  return name === "(debilitation)" ? "debilitation" : Object.keys(Y).find((k) => Y[k] === name) || name;
}

/* the five limbs as numbers: weekday 0 = Sunday; tithi 0-29, 14 full and 29 new; karana 0-6 the movable ones, 7 Kimstughna, 8-10 the last three; yoga 0-26 */
function limbs(p, N) {
  return { vara: N.VARA.indexOf(p.vara), sunriseVara: p.riseVara ? N.VARA.indexOf(p.riseVara) : null, yoga: N.NITYA.indexOf(p.ny),
    tithi: p.tithi === N.PURNIMA ? 14 : p.tithi === N.AMAVASYA ? 29 : N.TITHI.indexOf(p.tithi) + (p.paksha === N.KRISHNA ? 15 : 0),
    karana: N.KARM.includes(p.kar) ? N.KARM.indexOf(p.kar) : p.kar === N.KIMSTUGHNA ? 7 : 8 + N.KAR_FIXED.indexOf(p.kar) };
}
function readJyotish(c) {
  const { ut, asof, natal: n } = moment(c);
  const j = J.compute(A, { ut, rows: n.rows, asc: n.asc, mc: n.mc, lat: c.lat, lon: c.lon, clockoff: hours(c.clock), date: c.date, asof, unborn: asof < ut, satNow: W.bodyLon(A, "Saturn", asof) }, "plain");
  const N = J.namesOf("plain"), G = GRAHAS.map((b) => j.grahas.find((g) => g.body === b)), seven = G.slice(1, 8);
  const cur = j.mds.findIndex((m) => m.current);
  return {
    drawn: [false, true].map((nav) => { const d = J.chartLayout(j, nav); return GRAHAS.map((b) => d.bySign.findIndex((list) => list.some((x) => x.body === b))).concat(d.houseSigns); }),
    ayanamsa: [j.ayan, j.ayanMean], lon: G.map((g) => g.lon), sign: G.map((g) => g.sign), house: G.map((g) => g.house), nakshatra: G.map((g) => [g.nak.i, g.nak.pada]),
    navamsa: G.map((g) => g.nav), varga: G.map((g) => DIVISIONS.map((D) => X.vargaSign(g.lon, D).toString(16)).join("")),
    table: j.vargas.map((v) => J.VARGA_ORDER.map((k) => v.signs[k].toString(16)).join("")),
    dignity: Object.fromEntries(seven.filter((g) => g.dig).map((g) => [g.body, g.dig])), combust: seven.filter((g) => g.combust).map((g) => g.body),
    waxing: j.waxing, benefics: j.benefics.slice().sort(), drishti: Object.fromEntries(j.asp.map((a) => [a.body, a.hits])),
    panchanga: limbs(j.panch, N), rx: G.filter((g) => g.rx).map((g) => g.body), marks: [false, true].map((nav) => { const all = J.chartLayout(j, nav).bySign.flat(); return GRAHAS.map((b) => all.find((x) => x.body === b)); }),
    balance: [j.balance.lord, j.balance.years], mahadasha: j.mds.map((m) => [m.lord, m.start]), currentMahadasha: cur,
    antardasha: j.curMd.ads.map((a) => [a.lord, a.start]), currentAntardasha: j.curMd.ads.findIndex((a) => a.current),
    sadheSati: [j.sadhe.satSign, j.sadhe.h], sadheActive: /ACTIVE/.test(j.sadhe.phase),
    karaka7: X.charaKarakaOrder(j.grahas, 7).map((k) => k.body), karaka8: X.charaKarakaOrder(j.grahas, 8).map((k) => k.body),
    grahas: j.grahas, yogas: j.yogas.map((y) => yogaKey(y.name, N.Y)).sort(), shadbala: SB.compute(A, j.sbIn),
  };
}

/* what two pillars do to each other: the engine says it in a line of text, of which only the signs and "combine" or "clash" count */
const tie = (text) => [/stems combine/, /stems clash/, /六合/, /三合/, /冲/, /害/, /刑/].filter((r) => r.test(text)).map((r) => r.source).sort().join(" ");
function readRelations(lines) {
  const parts = (text) => text.split(" | ").map((x) => x.match(/(year|month|day|hour): (.*)/)).filter(Boolean).map((m) => `${m[1]} ${tie(m[2])}`), r = { inside: [], luck: null, year: null, ahead: [] };
  for (const l of lines) {
    let m = l.match(/^\s+(\w+) × (\w+): (.*)/); if (m) r.inside.push(`${m[1]} ${m[2]} ${tie(m[3])}`);
    m = l.match(/^(Luck pillar|Year) (\S\S) .*? (\S\S) to the day master(.*)/); if (m) r[m[1] === "Year" ? "year" : "luck"] = [m[2], m[3], parts(m[4])];
    m = l.match(/^\s+(\d{4}) (\S\S) (\S\S)(?: \((luck [^)]*)\))?: (.*)/); if (!m) continue;
    const t = (m[4] || "").match(/^luck (\S\S)(?:, then (\S\S))?(?: from (\S+))?$/) || [], only = t[3] && !t[2];      /* "luck A", "luck A, then B from 2032-05" or, before the first pillar, "luck B from 2032-05" */
    r.ahead.push([+m[1], m[2], m[3], only ? "" : t[1] || "", (only ? t[1] : t[2]) || "", t[3] || "", parts(m[5])]);
  }
  return r;
}
const chineseClock = (c, ut, useSolar = true) => C.chineseTime({ ut, lat: c.lat, lon: c.lon, clockoff: hours(c.clock), stdoff: hours(c.std), useSolar });
const inFigures = (text) => (String(text).match(/\d+/g) || []).map(Number).concat(/leap/.test(text));      /* "lunar 1990, leap month 5, day 19" */
const reading = (t) => [`${t.y}-${pad(t.m)}-${pad(t.d)}`, t.hh * 60 + t.mm];
function readBazi(c) {
  const { ut, asof } = moment(c), ct = chineseClock(c, ut), plain = chineseClock(c, ut, false), pp = C.pillars({ ct: plain, utMs: ut.getTime() });
  const place = { lat: c.lat, lon: c.lon, clockoff: hours(c.clock), stdoff: hours(c.std), useSolar: true }, b = C.bazi({ ct, utMs: ut.getTime(), gender: c.gender, asofYmd: c.asof, place, unborn: asof < ut });
  const L = X.baziLunar({ Solar }, ct, ut.getTime()), e = L.getEightChar(), S = { "从年": "/年", "从日": "/日", "(日干)": "/日干", "(年干)": "/年干", "": "" }, k = b.luck;
  return {
    tst: reading(ct), standard: reading(plain).concat(pp.year, pp.month, pp.day, pp.hour), pillars: b.pillars.map((p) => p.gz), gods: b.pillars.map((p) => p.god),
    hidden: b.pillars.map((p) => p.hide.join("")), hiddenGods: b.pillars.map((p) => p.zgods.join(" ")), void: b.xunKong, direction: k.direction,
    start: [k.startYears, k.startMonths, k.startDays], exact: k.exact && [k.exact.years, k.exact.months, k.exact.days],
    luck: k.pillars.map((p) => [p.gz, p.god, p.age, p.year, p.start]), current: k.pillars.findIndex((p) => p.current), asof: b.asofPillars,
    lunar: [L.getYear(), Math.abs(L.getMonth()), L.getDay(), L.getMonth() < 0], lunarText: inFigures(b.lunarEn), nayin: [e.getYearNaYin(), e.getMonthNaYin(), e.getDayNaYin(), e.getTimeNaYin()],
    stages: [e.getYearDiShi(), e.getMonthDiShi(), e.getDayDiShi(), e.getTimeDiShi()], taiyuan: e.getTaiYuan(), ming: e.getMingGong(), shen: e.getShenGong(),
    mansion: L.getXiu(), relations: readRelations(C.baziExtras({ ct, utMs: ut.getTime(), gender: c.gender, asof, asofYmd: c.asof, place })), stars: b.stars.map((s) => `${s.star}@${s.pos}${S[s.tag]}`).sort(),
  };
}

function readZwds(c) {
  const { ut } = moment(c), ct = chineseClock(c, ut), chart = C.zwdsChart({ ct, gender: c.gender }), b = C.zwdsBoard(chart), fly = C.zwdsFly(chart, c.asof, c.date);
  const at = (z) => b.palaces.find((p) => p.branch === z), all = (f) => { const o = {}; for (const p of b.palaces) for (const s of f(p)) o[s.name || s] = (o[s.name || s] || "") + p.branch; return o; };
  const small = all((p) => p.adjectives), changed = Object.fromEntries(b.palaces.flatMap((p) => p.majors.concat(p.minors)).filter((s) => s.mutagen).map((s) => [s.mutagen, s.name])), ld = chart.rawDates.lunarDate;
  small["截路 空亡"] = [small["截路"], small["空亡"]].sort((x, y) => BRANCHES.indexOf(x) - BRANCHES.indexOf(y)).join(""); delete small["截路"]; delete small["空亡"];
  return {
    lunar: [ld.lunarYear, ld.lunarMonth, ld.lunarDay, ld.isLeap], lunarText: inFigures(b.lunarEn), hourIndex: C.zwdsTimeIndex(ct.hh), centre: b.chineseDate, sentYear: ((p) => p.lunarYearStem + p.lunarYearBranch)(C.pillars({ ct, utMs: ut.getTime() })), bureau: b.bureau, body: b.palaces.filter((p) => p.isBody).map((p) => p.branch).join(""),
    palaces: Object.fromEntries(BRANCHES.map((z) => [z, at(z).stem + at(z).name])), life: b.palaces.filter((p) => p.isLife).map((p) => p.branch).join(""),
    majors: all((p) => p.majors), minors: all((p) => p.minors), small, changes: ["禄", "权", "科", "忌"].map((k) => changed[k]),
    stages: BRANCHES.map((z) => z + at(z).changsheng12).join(" "), scholars: BRANCHES.map((z) => z + at(z).boshi12).join(" "),
    decades: BRANCHES.map((z) => z + at(z).decadal.join("-")).join(" "), fly: Object.fromEntries(fly.layers.map((l) => [l.key, [l.gz, l.palace, l.mutagen]])),
    brightness: Object.fromEntries(b.palaces.flatMap((p) => p.majors.map((s) => [s.name, s.brightness || "-"]))),
  };
}

/* the values with no outside source: read here, frozen by golden/tools/make_snapshot.js. `zwds` is the chart's ZWDS key, if it has one */
function readSnapshot(c, zwds) {
  const s = readJyotish(c).shadbala, two = (k) => SB.PLANETS.map((p) => Math.round(s.parts[k][p] * 100) / 100);
  const r = { cheshta: two("cheshta"), yuddha: two("yuddha"), shadbalaTotal: two("total"), shadbalaRupas: two("rupas"), shadbalaRatio: two("ratio"), shadbalaRank: s.rank.join(" ") };
  if (zwds) { const b = readZwds(c).brightness; r.brightness = Object.keys(b).filter((k) => !(k in zwds.brightness)).sort().map((k) => k + b[k]).join(" "); }
  return r;
}
const READ = { west: readWest, jyotish: readJyotish, bazi: readBazi, zwds: readZwds, snapshot: readSnapshot };

/* ================= checking ================= */
function main(argv) {
  const opt = { key: path.join(__dirname, "golden") };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i].replace(/^--/, "");
    if (k === "verbose") opt.verbose = true;
    else if (["system", "chart", "key"].includes(k) && argv[i + 1]) opt[k] = argv[++i];
    else { console.error(`tests-golden.js: unknown or incomplete option "${argv[i]}". Options: --system NAME, --chart ID, --verbose, --key DIR`); process.exit(2); }
  }
  const own = path.resolve(opt.key) === path.join(__dirname, "golden"), load = (f) => JSON.parse(fs.readFileSync(path.join(opt.key, f), "utf8"));
  const has = (f) => own || fs.existsSync(path.join(opt.key, f));     /* the shipped key must be complete: a lost file is an error, not a shorter run */
  const TOL = JSON.parse(fs.readFileSync(path.join(__dirname, "golden", "tolerances.json"), "utf8")), charts = load("charts.json").charts;
  const book = has("known-disagreements.json") ? load("known-disagreements.json") : { issues: {}, entries: [] }, known = book.entries.map((e) => Object.assign({ hit: false }, e));
  const SYSTEMS = ["west", "jyotish", "bazi", "zwds", "snapshot"].filter((s) => has(s + ".json"));
  const KEY = Object.fromEntries(SYSTEMS.map((s) => [s, load(s + ".json")]));
  if (opt.chart && !charts.some((c) => c.id === opt.chart)) { console.error(`tests-golden.js: no chart "${opt.chart}" in ${path.join(opt.key, "charts.json")}`); process.exit(2); }

  const tally = {}, fails = [], seen = new Set();
  let cur = null;                                       /* { id, system, label, sources } of the chart being checked */
  const show = (v) => (typeof v === "string" ? v : v === undefined ? "nothing" : JSON.stringify(v));
  function record(field, ok, want, got, extra) {
    const t = (tally[cur.system] = tally[cur.system] || { independent: 0, snapshot: 0, edge: 0, known: 0, failed: 0 }), src = cur.sources[field.split(/[ .]/)[0]] || "";
    const e = known.find((q) => q.chart === cur.id && q.system === cur.system && q.field === field);
    t[cur.label]++; seen.add(cur.id); if (e) e.met = true;
    if (ok && !src) { ok = false; extra = "the key does not say where this answer came from: add it to \"sources\""; }
    if (e && !ok) {
      e.hit = true;
      if (JSON.stringify(e.seidan) === JSON.stringify(got) && JSON.stringify(e.reference) === JSON.stringify(want)) { t.known++; return; }
      extra = `${extra ? extra + "; " : ""}a known disagreement, but no longer the one written down (seidan ${show(e.seidan)}, reference ${show(e.reference)})`;
    }
    const line = `[${cur.id}] ${cur.system} ${field}: expected ${show(want)}, got ${show(got)}${extra ? ` (${extra})` : ""}   {${cur.label}: ${src}}`;
    if (ok) { if (opt.verbose) console.log("ok   " + line); return; }
    t.failed++; fails.push({ system: cur.system, field: field.split(/[ .]/)[0], line });
  }
  const same = (field, want, got) => record(field, JSON.stringify(want) === JSON.stringify(got), want, got);
  /* numbers: d is the difference in the unit named, allowed the most it may be */
  function near(field, want, got, d, allowed, unit, digits) {
    const sys = known.find((q) => q.chart === "*" && q.system === cur.system && q.field === field);
    if (sys) {                                          /* a steady offset already looked into: seidan must sit at that offset, no looser than anything else */
      const left = d - sys.shift; sys.hit = sys.hit || Math.abs(d) > allowed; sys.count = (sys.count || 0) + 1;
      if (Math.abs(left) <= allowed) { const t = tally[cur.system]; t[cur.label]++; t.known++; return; }
      record(field, false, want, typeof got === "number" ? +got.toFixed(6) : got, `off by ${d.toFixed(digits === undefined ? 2 : digits)}${unit}; the known offset is ${sys.shift}${unit}, give or take ${allowed.toFixed(digits === undefined ? 2 : digits)}${unit}`); return;
    }
    const ok = Math.abs(d) <= allowed, f = (x) => x.toFixed(digits === undefined ? 2 : digits);
    const [head, body] = field.split("."), kind = `${cur.system} ${/^(lon|transits|progressed)$/.test(head) ? `${head} ${body}` : head} (${unit.trim() || "-"})`, g = cur.gaps[kind];   /* for the table --verbose prints */
    if (!g || Math.abs(d) > g[0]) cur.gaps[kind] = [Math.abs(d), cur.id];
    record(field, ok, want, typeof got === "number" ? +got.toFixed(6) : got, `off by ${Number.isFinite(d) ? f(Math.abs(d)) : "?"}${unit}, allowed ${f(allowed)}${unit}`);
  }
  const turn = (want, got) => (((got - want + 540) % 360) - 180) * 3600;             /* got minus want, signed, arcseconds */
  const arc = (field, want, got, allowed) => { near(field, want, got, got >= 0 && got < 360 ? turn(want, got) : Infinity, allowed, "″"); return Math.abs(turn(want, got)); };      /* -10° for 350° is a fault too */
  const room = (year) => { const e = TOL.longitude.find((q) => year >= q.from && year <= q.to); if (!e) throw new Error(`no tolerance for the year ${year}`); return e; };
  const edge = (n) => { (tally[cur.system] = tally[cur.system] || { independent: 0, snapshot: 0, edge: 0, known: 0, failed: 0 }).edge += n; };

  /* lists of contacts: the same ones, each orb within the two bodies' room; `unsure` ones sit on the orb limit and may go either way */
  function contacts(field, want, got, unsure, allowed) {
    const skip = new Set(unsure), w = new Map(want), g = new Map(got); edge(skip.size);
    const missing = [...w.keys()].filter((k) => !g.has(k) && !skip.has(k)), extra = [...g.keys()].filter((k) => !w.has(k) && !skip.has(k));
    same(field, [], missing.map((k) => "missing " + k).concat(extra.map((k) => "extra " + k)));
    for (const [k, orb] of w) if (g.has(k)) arc(`${field}.${k}`, orb, g.get(k), allowed(k));
  }

  const CHECK = {
    /* charts kept for one awkward point: the values the key holds, as they are (times to the minute) */
    few(c, k, g) {
      if (k.tst) { same("tst date", k.tst[0], g.tst[0]); near("tst minutes", k.tst[1], g.tst[1], g.tst[1] + 0.5 - k.tst[1], 0.52, " min"); }
      if (k.standard) same("standard", k.standard, g.standard);
      if (k.pillars) ["year", "month", "day", "hour"].forEach((p, i) => same(`pillars.${p}`, k.pillars[i], g.pillars[i]));
      if ("hour" in k) same("hour", k.hour && k.hour.slice(0, 3), g.hour && g.hour.slice(0, 3));
      if (k.lords) same("lords", k.lords, LORDS.map((x) => g.shadbala.lords[x]));
    },
    /* Every body, angle and cusp is judged once against its own allowance. Whatever is built from them (lots, orbs, dasha
       dates) is then held to exactly the difference those already have, plus rounding: tight, and one bad value does not
       set off fifty alarms. */
    west(c, k, g) {
      const year = +c.date.slice(0, 4), r = room(year), now = room(+c.asof.slice(0, 4)), a = r.angle, D = {}, T = {}, P = {}, ROUND = 0.4;
      BODIES.forEach((b, i) => { D[b] = arc(`lon.${b}`, k.lon[i], g.lon[i], r[b]); });
      same("rx", k.rx, g.rx); const sky = arc("eps", k.eps, g.eps, TOL.obliquity) + arc("armc", k.armc, g.armc, a);   /* what the angles are made of */
      D.Asc = arc("asc", k.asc, g.asc, a * k.stretch[0]); D.MC = arc("mc", k.mc, g.mc, a * 1.1); same("system", k.system, g.system); same("day", k.day, g.day);
      for (let h = 0; h < 12; h++) arc(`cusps.${h + 1}`, k.cusps[h], g.cusps[h], a * k.stretch[1] + 0.1);
      BODIES.forEach((b, i) => { same(`whole.${b}`, k.whole[i], g.whole[i]); same(`quadrant.${b}`, k.quadrant[i], g.quadrant[i]); });
      const via = { Eros: "Venus", Necessity: "Mercury", Courage: "Mars", Victory: "Jupiter", Nemesis: "Saturn" };
      for (const l of Object.keys(k.lots)) arc(`lots.${l}`, k.lots[l], g.lots[l], D.Sun + D.Moon + (via[l] ? 2 * D.Asc + D[via[l]] : D.Asc) + 0.05);
      const tags = (s) => s.split(", ").sort().join(", ");
      for (const b of Object.keys(k.dignity)) { const [t, bd, f, s] = k.dignity[b], q = g.dignity[b]; same(`dignity.${b}`, [tags(t), bd, f, s], [tags(q[0]), q[1], q[2], q[3]]); }
      for (const b of Object.keys(k.phase)) { same(`phase.${b}`, k.phase[b].slice(0, 2), g.phase[b].slice(0, 2)); arc(`phase.${b} distance`, k.phase[b][2], g.phase[b][2], D[b] + D.Sun + ROUND); }
      const key = (x) => `${x[0]} ${x[1]} ${x[2]}`, ends = (s, A1, B1) => { const w = s.split(" "); return A1[w[0]] + B1[w[2]] + ROUND; };
      contacts("aspects", k.aspects.map((x) => [key(x), x[3]]), g.aspects.map((x) => [key(x), x[3]]), k.aspectsUnsure, (s) => ends(s, D, D));
      const mine = new Map(g.aspects.map((x) => [key(x), x])); for (const x of k.aspects) if (mine.has(key(x)) && !k.aspectsUnsure.includes(key(x))) same(`aspects.${key(x)} motion`, [x[4], x[5]], mine.get(key(x)).slice(4));
      for (const f of ["wheel", "star"]) {                                               /* the wheel's lines, and stars within a degree: which ones, no orbs */
        const list = f === "star" ? "starHits" : f, unsure = k[f + "Unsure"], clear = (x) => x.filter((y) => !unsure.includes(y)).sort(); same(list, clear(k[list]), clear(g[list])); edge(unsure.length);
      }
      same("hour", k.hour && k.hour.slice(0, 3), g.hour && g.hour.slice(0, 3)); if (k.hour && g.hour) { near("hour length", k.hour[3], g.hour[3], g.hour[3] - k.hour[3], 1, " min"); same("hour of the day or night", [k.hour[2] % 12 + 1, k.hour[2] < 12], g.hour.slice(4)); }
      same("syzygy", k.syzygy[0], g.syzygy && g.syzygy[0]); arc("syzygy Moon", k.syzygy[1], g.syzygy[1], r.Moon);
      near("syzygy days", k.syzygy[2], g.syzygy[2], g.syzygy[2] - k.syzygy[2], (r.Moon + r.Sun) / 42000 + 1e-4, " d", 5);   /* the Moon gains 42,000″ or more a day on the Sun */
      same("mansion", k.mansion, g.mansion); for (const s of Object.keys(k.stars)) arc(`stars.${s}`, k.stars[s], g.stars[s], TOL.star);
      BODIES.forEach((b, i) => { T[b] = arc(`transits.${b}`, k.transits[i], g.transits[i], now[b]); });
      contacts("transitHits", k.transitHits, g.transitHits, k.transitUnsure, (s) => ends(s, T, D));
      near("age", k.age, g.age, g.age - k.age, 2e-5, " y", 6);
      W.PLANETS7.forEach((b, i) => { P[b] = arc(`progressed.${b}`, k.progressed[i], g.progressed[i], r[b]); });   /* a day for a year: still within months of the birth */
      const turned = arc("arc", k.arc, g.arc, P.Sun + D.Sun + 0.1), S = Object.fromEntries(Object.entries(D).map(([b, d]) => [b, d + turned]));
      ["MC", "Asc", "MC, Naibod", "Asc, Naibod"].forEach((n, i) => arc(`progressedAngles.${n}`, k.progressedAngles[i], g.progressedAngles[i],
        [D.MC + turned, (sky + 1.1 * turned) * k.progressedStretch[0] * 1.1, sky * 1.1, sky * k.progressedStretch[1] * 1.1][i] + 0.4));
      contacts("progressedHits", k.progressedHits, g.progressedHits, k.progressedUnsure, (s) => ends(s, P, D));
      contacts("arcHits", k.arcHits, g.arcHits, k.arcUnsure, (s) => ends(s, S, D));
      for (const f of Object.keys(k.firdaria)) same(`firdaria.${f}`, k.firdaria[f], g.firdaria[f]);
      same("profection", k.profection, g.profection); for (const l of ["Spirit", "Fortune"]) for (const n of ["L1", "L2"]) same(`releasing.${l} ${n}`, k.releasing[l][n], g.releasing[l][n]);
      for (const l of ["Spirit", "Fortune"]) same(`releasing.${l}, from now on`, [k.releasing[l].L1.at(-1)[0], k.releasing[l].now, 0], g.releasingNow[l]);      /* the 0: "now" stands on the first line listed */
      same("profections", k.profections, g.profections); same("profections mark", 0, g.profectionMark);
      /* the Sun covers 1″ in 24 seconds, so its own allowance is worth a minute or two here (1.5, as in tests-west.js; 2.5 before 1700),
         and the angles turn 15′ in each of those minutes */
      const late = year < 1700 ? 2.5 : 1.5, off = (Date.parse(g.return[0]) - Date.parse(k.return[0])) / 6e4;
      near("return time", k.return[0], g.return[0], off, late, " min"); near("return MC", k.return[2], g.return[2], gap(k.return[2], g.return[2]) * 60, late * 15.04 * 1.1, "′");
      for (const b of W.PLANETS7) {                        /* printed to the arcminute, cut off; in the time allowed the Moon covers 0.64′ a minute, the others 0.1′ at most */
        const x = +g.returnChart[b][0] + 0.5 / 60, d = gap(k.returnChart[b][0], x) * 60; near(`return ${b}`, k.returnChart[b][0], +x.toFixed(4), d, 0.52 + late * (b === "Moon" ? 0.64 : 0.1) + r[b] / 60, "′");
        if (k.returnUnsure.includes(b)) edge(1); else same(`return ${b} houses`, k.returnChart[b].slice(1), g.returnChart[b].slice(1));
      }
      near("return Asc", k.return[1], g.return[1], gap(k.return[1], g.return[1]) * 60, late * 15.04 * Math.max(1, k.returnStretch), "′");
    },
    jyotish(c, k, g) {
      const r = room(+c.date.slice(0, 4)), D = {}, tol = (b) => (b === "Lagna" ? r.angle * k.lagnaStretch : b === "Rahu" || b === "Ketu" ? TOL.node : r[b]) + (b === "Rahu" || b === "Ketu" ? 0 : TOL.ayanamsa);
      arc("ayanamsa.true", k.ayanamsa[0], g.ayanamsa[0], TOL.ayanamsa); arc("ayanamsa.mean", k.ayanamsa[1], g.ayanamsa[1], TOL.meanAyanamsa);
      GRAHAS.forEach((b, i) => { D[b] = arc(`lon.${b}`, k.lon[i], g.lon[i], tol(b)); same(`sign.${b}`, k.sign[i], g.sign[i]); same(`house.${b}`, k.house[i], g.house[i]); same(`nakshatra.${b}`, k.nakshatra[i], g.nakshatra[i]); });
      const either = new Map(k.vargaEdge.map(([b, d, s]) => [b + d, s.toString(16)])); edge(either.size);
      GRAHAS.forEach((b, i) => {
        /* three places hold a varga sign: the shared function, the printed D1-D30 table, and the D9 beside each position */
        const at = J.VARGA_ORDER.indexOf.bind(J.VARGA_ORDER), sign = (what, d, w, q) => { if (!(either.has(b + d) && either.get(b + d) === q)) same(`varga.${b} D${d}${what}`, w, q); };
        DIVISIONS.forEach((d, n) => { sign("", d, k.varga[i][n], g.varga[i][n]); if (at("D" + d) >= 0) sign(" in the table", d, k.varga[i][n], g.table[i][at("D" + d)]); });
        sign(" beside the position", 9, k.varga[i][DIVISIONS.indexOf(9)], g.navamsa[i].toString(16));
        /* the rule alone, fed the reference's own longitude: exact, no edges */
        same(`varga.${b} rule`, k.varga[i], DIVISIONS.map((d) => J.vargaSignAt(k.lon[i], d).toString(16)).join(""));
        const nk = J.nakOf(k.lon[i]); same(`nakshatra.${b} rule`, k.nakshatra[i], [nk.i, nk.pada]);
      });
      /* the squares the site draws from: which sign holds which graha, and the sign of each house, in the birth chart and the D9 */
      const nine = GRAHAS.map((b, i) => parseInt(k.varga[i][DIVISIONS.indexOf(9)], 16)), round = (s) => BRANCHES.map((_, h) => (s + h) % 12);
      same("sign drawn", k.sign.concat(round(k.sign[0])), g.drawn[0]); if (!k.vargaEdge.some((e) => e[1] === 9)) same("varga.D9 drawn", nine.concat(round(nine[0])), g.drawn[1]);
      GRAHAS.forEach((b, i) => { for (const [n, chart] of [[0, "birth chart"], [1, "D9"]]) { const m = g.marks[n][i], deg = k.lon[i] % 30;       /* beside each graha: its two letters, whole degrees, and R */
        near(`drawn.${b}, ${chart}`, deg, m.deg, m.deg + 0.5 - deg, 0.5 + D[b] / 3600, "°", 4); same(`drawn.${b}, ${chart}, mark`, [J.GRAHA_AB[b], k.rx.includes(b)], [m.ab, m.rx]); } });
      for (const f of ["rx", "dignity", "combust", "waxing", "benefics", "drishti"]) same(f, k[f], g[f]);
      const p = k.panchanga, q = g.panchanga; for (const f of ["vara", "tithi", "karana", "yoga"]) same(`panchanga.${f}`, p[f], q[f]);
      same("panchanga.sunriseVara", p.sunriseVara === p.vara ? null : p.sunriseVara, q.sunriseVara);
      /* a difference in the Moon moves every dasha date alike, 13°20′ of Moon being the whole first period: the dates must differ by that and no more */
      const first = J.DASHA.find((x) => x[0] === k.balance[0])[1], moved = (turn(k.lon[2], g.lon[2]) / 48000) * first * 365.25, slack = 0.01;
      same("balance.lord", k.balance[0], g.balance[0]); near("balance.years", k.balance[1], g.balance[1], (g.balance[1] - k.balance[1]) * 365.25 + moved, slack, " d", 4);
      const ut = moment(c).ut.getTime(), pure = J.vimshottari(k.lon[2], ut, Date.parse(c.asof + "T12:00:00Z"), false), when = (ms) => new Date(ms).toISOString().slice(0, 19) + "Z";
      for (const [f, now, rule] of [["mahadasha", g.mahadasha, pure.mds], ["antardasha", g.antardasha, pure.ads]])
        k[f].forEach(([lord, start], i) => { same(`${f}.${i + 1} lord`, lord, now[i][0]); near(`${f}.${i + 1} ${lord}`, start, when(now[i][1]), (now[i][1] - Date.parse(start)) / DAY + moved, slack, " d", 4);
          near(`${f}.${i + 1} ${lord} rule`, start, when(rule[i].start), (rule[i].start - Date.parse(start)) / 6e4, 2, " min"); });
      same("currentMahadasha", k.currentMahadasha, g.currentMahadasha); same("currentAntardasha", k.currentAntardasha, g.currentAntardasha);
      same("sadheSati", k.sadheSati, g.sadheSati); same("sadheSati active", [12, 1, 2].includes(k.sadheSati[1]), g.sadheActive);
      same("karaka7", k.karaka7, g.karaka7); same("karaka8", k.karaka8, g.karaka8); same("yogas", k.yogas, g.yogas);
      const worstBody = Math.max(...Object.values(D)) / 3600, SP = SB.PLANETS;               /* the steepest strength curve: Jupiter's look, counted 1¼ times, at 2 virupas a degree, on two bodies */
      const onEdge = (b) => k.vargaEdge.some((e) => e[0] === b && [2, 3, 7, 9, 12, 30].includes(e[1]));   /* a varga that may go either way takes its strength points with it */
      for (const part of Object.keys(k.shadbala)) SP.forEach((b, i) => { if (onEdge(b) && ["saptavargaja", "ojayugma", "sthana"].includes(part)) edge(1); else near(`shadbala.${part} ${b}`, k.shadbala[part][i], g.shadbala.parts[part][b], g.shadbala.parts[part][b] - k.shadbala[part][i], 6 * worstBody + 0.001, " virupas", 4); });
      same("lords", k.lords, LORDS.map((x) => g.shadbala.lords[x]));
      const v = X.vimsopaka(g.grahas); SP.forEach((b, i) => { if (!k.vargaEdge.some((e) => e[0] === b)) near(`vimsopaka.${b}`, k.vimsopaka[i], v[b], v[b] - k.vimsopaka[i], 1e-4, " points", 4); });
      const signs = Object.fromEntries(GRAHAS.slice(0, 8).map((b, i) => [b, k.sign[i]])), column = (rows) => BRANCHES.map((_, i) => rows.reduce((n, row) => n + +row[i], 0));
      for (const [f, table] of [["ashtakavarga", X.ashtakavargaTable(signs, "alt")], ["ashtakavargaJhora", X.ashtakavargaTable(signs)]]) {       /* the second is the printing seidan uses unless told otherwise */
        SP.forEach((b, i) => same(`${f}.${b}`, k[f][i], table.bav[b].join(""))); same(`${f} sum`, column(k[f]), table.sav);
      }
    },
    bazi(c, k, g) {
      const [d, m] = k.tst; same("tst date", d, g.tst[0]); near("tst minutes", m, g.tst[1], g.tst[1] + 0.5 - m, 0.52, " min");   /* seidan floors to the minute */
      const four = (f) => ["year", "month", "day", "hour"].forEach((p, i) => same(`${f}.${p}`, k[f][i], g[f][i]));
      for (const f of ["pillars", "gods", "hidden", "hiddenGods", "nayin", "stages"]) four(f);
      for (const f of ["standard", "void", "direction", "start", "current", "asof", "lunar", "taiyuan", "ming", "shen", "mansion", "stars"]) same(f, k[f], g[f]);
      for (const f of ["inside", "luck", "year"]) same(`relations.${f}`, k.relations[f], g.relations[f]); same("relations.years ahead", k.relations.ahead.length, g.relations.ahead.length); k.relations.ahead.forEach((y, i) => same(`relations.${y[0]}`, y, g.relations.ahead[i]));
      same("lunar in English", k.lunar, g.lunarText);
      const span = (t) => t[0] * 360 + t[1] * 30 + t[2]; near("exact", k.exact, g.exact, g.exact ? span(g.exact) - span(k.exact) : Infinity, 1, " d", 0);
      same("luck count", k.luck.length, g.luck.length); k.luck.forEach((p, i) => same(`luck.${i + 1}`, p, g.luck[i]));
    },
    zwds(c, k, g) {
      for (const f of ["lunar", "hourIndex", "centre", "bureau", "body", "changes", "stages", "scholars", "decades"]) same(f, k[f], g[f]); same("lunar in English", k.lunar, g.lunarText); same("centre year, sent into another board", k.centre.split(" ")[0], g.sentYear);   /* 太歲入卦 in synastry.js and tree.js */
      for (const z of BRANCHES) same(`palaces.${z}`, k.palaces[z], g.palaces[z]);
      same("palaces marked Life", BRANCHES.find((z) => k.palaces[z].slice(1) === "命宫"), g.life);
      for (const f of ["majors", "minors", "small"]) { for (const s of Object.keys(k[f])) same(`${f}.${s}`, k[f][s], g[f][s]); same(`${f} and nothing else`, [], Object.keys(g[f]).filter((s) => !(s in k[f]))); }
      for (const s of Object.keys(k.brightness)) same(`brightness.${s}`, k.brightness[s], g.brightness[s]);
      for (const l of Object.keys(k.fly)) same(`fly.${l}`, k.fly[l], g.fly[l]);
    },
    snapshot(c, k, g) {
      if ("brightness" in k) same("brightness", k.brightness, g.brightness);
      same("shadbalaRank", k.shadbalaRank, g.shadbalaRank);
      for (const f of ["cheshta", "yuddha", "shadbalaTotal", "shadbalaRupas", "shadbalaRatio"]) SB.PLANETS.forEach((b, i) => near(`${f}.${b}`, k[f][i], g[f][i], g[f][i] - k[f][i], 0.0101, " virupa", 3));
    },
  };

  const t0 = Date.now(), gaps = {};
  for (const system of SYSTEMS) {
    if (opt.system && opt.system !== system) continue;
    for (const id of Object.keys(KEY[system].charts)) if (!charts.some((c) => c.id === id)) { cur = { id, system, label: KEY[system].label, sources: {}, gaps }; record("chart", false, "a chart of that name in charts.json", undefined, `golden/${system}.json still has answers for it`); }
    for (const c of charts) {
      const k = KEY[system].charts[c.id]; if (opt.chart && opt.chart !== c.id) continue;
      if (!k) { if (!(c.skip && c.skip[system]) && !(system === "snapshot" && c.only && c.only.jyotish)) { cur = { id: c.id, system, label: KEY[system].label, sources: {}, gaps }; record("chart", false, "an entry in the key", undefined, `golden/${system}.json has none: run the tools in golden/tools`); } continue; }
      cur = { id: c.id, system, label: KEY[system].label, sources: KEY[system].sources, gaps };
      let g; try { g = READ[system](c, KEY.zwds && KEY.zwds.charts[c.id]); (c.only && c.only[system] ? CHECK.few : CHECK[system])(c, k, g); } catch (e) { record("engine", false, "a result", String(e.stack || e).split("\n").slice(0, 2).join(" ")); }
    }
  }
  if ((!opt.system || opt.system === "tables") && !opt.chart && has("tables.json")) {
    const T = load("tables.json"); cur = { id: "tables", system: "tables", label: T.label, sources: T.sources, gaps };
    relationTables(same); starTables(same); dignityTables(same, T.tables.dignities); limitTables(same, T.tables.limits); nameTables(same, T.tables.names); panchangaTables(same); boardTables(same, T.tables.stars, T.tables.boards);
  }
  if ((!opt.system || opt.system === "cli") && KEY.bazi && KEY.zwds) commandLine({ charts: charts.filter((c) => c.cli && (!opt.chart || opt.chart === c.id)), KEY, set: (q) => { cur = Object.assign({ gaps }, q); }, same });

  for (const [name, issue] of Object.entries(book.issues)) {
    const mine = known.filter((e) => e.issue === name && (!opt.chart || opt.chart === e.chart || (e.chart === "*" && e.hit)) && (!opt.system || opt.system === e.system)), hit = mine.filter((e) => e.hit);
    if (hit.length) console.log(`known disagreement, "${name}" (${hit.some((e) => e.chart === "*") ? "every chart" : [...new Set(hit.map((e) => e.chart))].join(", ")}): ${issue.short}.${opt.verbose ? " " + issue.verdict : ""}`);
    for (const e of mine) if (!e.hit) fails.push({ system: e.system, field: e.field, line: `[${e.chart}] ${e.system} ${e.field}: listed in golden/known-disagreements.json under "${name}", but ${e.met || e.count ? "seidan now agrees with the reference. If that was meant, good news: delete the entry." : "no such check was made. Correct the entry's chart, system or field, or delete it."}` });
  }
  if (!Object.keys(tally).length) fails.push({ system: "-", field: "-", line: `nothing was checked: ${opt.system ? `no part called "${opt.system}", or no values in it` : `no key files in ${opt.key}`}${opt.chart ? ` for ${opt.chart}` : ""}` });
  if (known.length && !opt.verbose && known.some((e) => e.hit)) console.log("(why, and which side looks wrong: golden/known-disagreements.json)");
  const LIMIT = opt.verbose ? Infinity : 40;
  for (const f of fails.slice(0, LIMIT)) console.log("FAIL " + f.line);
  if (fails.length > LIMIT) { const by = {}; for (const f of fails) by[`${f.system} ${f.field}`] = (by[`${f.system} ${f.field}`] || 0) + 1;
    console.log(`... and ${fails.length - LIMIT} more (--verbose lists all). By field: ${Object.entries(by).map(([k, n]) => `${k} ${n}`).join(", ")}`); }
  const sum = (k) => Object.values(tally).reduce((a, t) => a + t[k], 0);
  console.log(`\n${"part".padEnd(10)}${["independent", "snapshot", "on an edge", "known", "failed"].map((h) => h.padStart(12)).join("")}`);
  for (const [s, t] of Object.entries(tally)) console.log(s.padEnd(10) + [t.independent, t.snapshot, t.edge, t.known, t.failed].map((x) => String(x).padStart(12)).join(""));
  if (opt.verbose) { console.log("\nlargest difference seen, by field:"); for (const [f, [d, id]] of Object.entries(gaps)) console.log(`  ${f.padEnd(40)} ${d.toFixed(4)}  ${id}`); }
  console.log(fails.length ? `\n${fails.length} FAILED of ${sum("independent") + sum("snapshot")} golden checks` : `\ngolden tests passed: ${sum("independent") + sum("snapshot")} checks on ${charts.filter((c) => seen.has(c.id)).length} chart(s) (${sum("independent")} independent, ${sum("snapshot")} snapshot), ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exitCode = fails.length ? 1 : 0;               /* not process.exit(): that can cut off output still on its way down a pipe */
}

/* ================= the lookup tables, cell by cell: fifty charts cannot visit them all ================= */
function dignityTables(same, T) {
  same("dignities.rulers", T.rulers, W.DOMICILE); same("dignities.rulers, Jyotish", T.rulers, J.J_LORD);
  for (const p of Object.keys(T.exaltations)) { same(`dignities.exaltation of ${p}`, T.exaltations[p], W.EXALT[p]); same(`dignities.exaltation of ${p}, Jyotish`, T.exaltations[p], J.J_EXALT[p]); }
  W.ELEM.forEach((e, i) => same(`dignities.triplicity of ${e}`, T.triplicities[i], W.TRIP[e]));
  T.bounds.forEach((row, s) => { for (let half = 0; half < 60; half++) { const d = half / 2 + 0.25; same(`dignities.bound at ${d}° ${W.SIGNS[s]}`, row.find((x) => d < x[1])[0], W.boundLord(s * 30 + d)); } });
  T.faces.forEach((row, s) => row.forEach((p, k) => { for (const d of [0, 9.99]) same(`dignities.face at ${10 * k + d}° ${W.SIGNS[s]}`, p, W.faceLord(s * 30 + 10 * k + d)); }));
}
/* the numbers the rules turn on, so that a changed one shows even where no chart stands near it */
function limitTables(same, T) {
  const rows = (x) => Object.entries(x).map(([k, v]) => `${k} ${v}`).sort();
  for (const [f, got] of [["orb", W.ORB], ["firdaria", X.FIRD_YEARS], ["combust", J.COMBUST_ORB], ["vimsopaka", X.VIMSOPAKA_W], ["required", SB.REQUIRED]]) same(`limits.${f}`, rows(T[f]), rows(got));
  same("limits.releasing", T.releasing, X.ZR_YEARS); same("limits.dasha", T.dasha, J.DASHA);
  const tags = ["CAZIMI", "combust", "under the beams", "free of the beams"], at = (d) => W.solarPhases(BODIES.slice(0, 7).map((body, i) => ({ body, lon: i ? 1 + d : 1 }))).map((p) => p.tag);
  T.phase.forEach((e, i) => { for (const [d, k] of [[e - 1e-4, i], [e + 1e-4, i + 1]]) for (const side of [1, -1]) same(`limits.phase at ${(side * d).toFixed(4)}°`, Array(6).fill(tags[k]), at(side * d)); });
}
/* the names, in order: the checks above go by number, and a right number under a wrong name is a wrong answer. Compared without
   accents, h, doubled letters and the like, so another spelling passes and another name does not */
function nameTables(same, T) {
  const plainly = (s) => s.normalize("NFD").replace(/[^a-z]/gi, "").toLowerCase().replace(/h/g, "").replace(/w/g, "v").replace(/ri/g, "r").replace(/(.)\1/g, "$1").replace(/a$/, "");
  const list = (what, want, got) => want.forEach((n, i) => same(`names.${what} ${i + 1}`, n, plainly(got[i]) === plainly(n) ? n : got[i]));
  const inside = (what, letters, name) => same(`names.${what}`, letters, new RegExp([...letters].join(".*"), "i").test(name) ? letters : name);      /* an abbreviation: its letters, in order */
  list("sign", T.sign, W.SIGNS); list("rasi", T.rasi, J.RASI); list("nakshatra", T.nakshatra, J.NAKS);
  J.RASI3.forEach((x, i) => inside(`rasi ${i + 1} abbreviated`, x, T.rasi[i])); for (const b of GRAHAS) inside(`${b} abbreviated`, J.GRAHA_AB[b], b === "Lagna" ? "Ascendant" : b);
  T.mansion.forEach((p, i) => same(`names.mansion ${i + 1}`, p, new RegExp(p, "i").test(X.MANZIL[i]) ? p : X.MANZIL[i]));
  for (const style of ["plain", "iast"]) {
    const N = J.namesOf(style); list(`tithi (${style})`, T.tithi, N.TITHI.concat(N.PURNIMA, N.AMAVASYA)); list(`karana (${style})`, T.karana, N.KARM.concat(N.KAR_FIXED, N.KIMSTUGHNA));
    list(`yoga (${style})`, T.yoga, N.NITYA); list(`vara (${style})`, T.vara, N.VARA); list(`fortnight (${style})`, ["Shukla", "Krishna"], [N.SHUKLA, N.KRISHNA]);
    for (const [k, name] of Object.entries(N.Y)) if (!/Note$|None$|^dilutes$|^bhanga$/.test(k)) same(`names.${k} (${style})`, k, plainly(name).startsWith(plainly(k)) ? k : name);
  }
}
/* every half-tithi, yoga, weekday and nakshatra quarter, and Saturn in every place from the Moon */
function panchangaTables(same) {
  const N = J.namesOf("plain"), ut = new Date("2001-01-01T12:00:00Z"), at = (sunL, moonL, date) => limbs(J.panchanga(A, { sunL, moonL, date: date || "2001-01-01", ut, lat: 0, lon: 0, clockoff: 0 }, "plain"), N);
  for (let k = 0; k < 60; k++) { const p = at(100, (103 + 6 * k) % 360); same(`panchanga.half-tithi ${k + 1}`, [k >> 1, k === 0 ? 7 : k > 56 ? k - 49 : (k - 1) % 7], [p.tithi, p.karana]); }
  for (let y = 0; y < 27; y++) same(`panchanga.yoga ${y + 1}`, y, at(200, ((y + 0.5) * 360 / 27 + 160) % 360).yoga);
  for (let d = 0; d < 7; d++) same(`panchanga.weekday of 2001-01-0${d + 1}`, (d + 1) % 7, at(0, 9, `2001-01-0${d + 1}`).vara);         /* 1 January 2001 was a Monday */
  for (let q = 0; q < 108; q++) { const n = J.nakOf((q + 0.5) / 0.3), i = q >> 2; same(`panchanga.nakshatra quarter ${q + 1}`, [i, J.NAKS[i], q % 4 + 1, J.DASHA[i % 9][0]], [n.i, n.name, n.pada, n.lord]); }
  const satNow = W.bodyLon(A, "Saturn", ut), sat = Math.floor(J.sidereal(satNow, J.lahiri(A, ut)) / 30);
  for (let h = 1; h <= 12; h++) {
    const s = J.sadheSati(A, { moonSign: (sat - h + 13) % 12, satNow, asof: ut }, "plain"), said = (s.phase.match(/first|second|third/) || [s.phase.startsWith(N.DHAIYYA) ? "dhaiyya" : ""])[0];
    same(`panchanga.Saturn in place ${h} from the Moon`, [h, { 12: "first", 1: "second", 2: "third", 4: "dhaiyya", 8: "dhaiyya" }[h] || ""], [s.h, said]);
  }
}
/* Zi Wei boards that between them use every cell of every placement table; how a board is packed: golden/tools/ref_tables.py */
function boardTables(same, stars, boards) {
  const hex = (z) => BRANCHES[parseInt(z, 16)];
  for (const [id, packed] of Object.entries(boards)) {
    const [date, hh, sex] = id.split(" "), [y, m, d] = date.split("-").map(Number), [frame, places, rings, ...four] = packed.split(" ");
    const b = C.zwdsBoard(C.zwdsChart({ ct: { y, m, d, hh: +hh, mm: 30 }, gender: sex === "m" ? "male" : "female" })), at = {}, changed = {}, who = (f) => b.palaces.filter(f).map((p) => p.branch).join("");
    for (const p of b.palaces) { for (const s of p.majors.concat(p.minors)) { at[s.name] = p.branch; if (s.mutagen) changed[s.mutagen] = s.name; } for (const s of p.adjectives) at[s] = p.branch; }
    const pair = (what, w, g) => same(`boards.${id} ${what}`, w, g);
    pair("bureau", "水木金土火"[frame[0] - 2], b.bureau[0]); pair("Life", hex(frame[1]), who((p) => p.isLife)); pair("Body", hex(frame[2]), who((p) => p.isBody));
    stars.forEach((s, i) => pair(s, hex(places[i]), at[s]));
    ["长生", "沐浴"].forEach((s, i) => pair(s, hex(rings[i]), who((p) => p.changsheng12 === s))); ["博士", "力士"].forEach((s, i) => pair(s, hex(rings[i + 2]), who((p) => p.boshi12 === s)));
    ["禄", "权", "科", "忌"].forEach((k, i) => pair("化" + k, stars[four[i]], changed[k]));
  }
}
/* 神煞 by the rules, for every year pillar with every day pillar. Trine groups by arithmetic (申子辰 etc. are four apart; the
   group's birth branch, then: next one 桃花, opposite 驛馬, four on 將星, eight on 華蓋); the stem stars by their verses. */
function starTables(same) {
  const S = [..."甲乙丙丁戊己庚辛壬癸"], pillar = (i) => S[i % 10] + BRANCHES[i % 12], NOBLE = { 甲戊庚: "丑未", 乙己: "子申", 丙丁: "亥酉", 壬癸: "卯巳", 辛: "午寅" };
  const noble = (s) => NOBLE[Object.keys(NOBLE).find((k) => k.includes(s))], WEN = [..."巳午申酉申酉亥子寅卯"], BLADE = { 甲: "卯", 丙: "午", 戊: "午", 庚: "酉", 壬: "子" };
  for (let y = 0; y < 60; y++) for (let d = 0; d < 60; d++) {
    const four = [pillar(y), "甲" + BRANCHES[(y * 7 + d) % 12], pillar(d), "甲" + BRANCHES[(y + d * 5 + 3) % 12]], start = d - (d % 10), empty = BRANCHES[(start + 10) % 12] + BRANCHES[(start + 11) % 12], want = [];
    const put = (star, targets, tag) => four.forEach((p, i) => { if (targets && targets.includes(p[1])) want.push(`${star}@${"年月日時"[i]}${tag}`); });
    for (const [z, tag] of [[y % 12, "从年"], [d % 12, "从日"]]) { const birth = [8, 5, 2, 11][z % 4]; [["桃花", 1], ["驛馬", 6], ["將星", 4], ["華蓋", 8]].forEach(([s, k]) => put(s, BRANCHES[(birth + k) % 12], tag)); }
    put("天乙貴人", noble(S[d % 10]), "(日干)"); if (y % 10 !== d % 10) put("天乙貴人", noble(S[y % 10]), "(年干)");
    put("文昌", WEN[d % 10], ""); put("羊刃", BLADE[S[d % 10]], ""); const luan = (15 - (y % 12)) % 12; put("紅鸞", BRANCHES[luan], ""); put("天喜", BRANCHES[(luan + 6) % 12], ""); put("空亡", empty, "");
    same(`stars.year ${four[0]}, day ${four[2]}`, want.sort().join(" "), C.shenSha(four, empty).map((s) => `${s.star}@${s.pos}${s.tag}`).sort().join(" "));
  }
}
/* the BaZi relation tables (synastry.js, read by the BaZi panel, synastry and the tree screen): every pair, against the arithmetic
   behind them, with 子 = 0 and 甲 = 0 */
function relationTables(same) {
  const { stemRel, branchRel } = require("./synastry.js"), S = [..."甲乙丙丁戊己庚辛壬癸"], turned = ["earth", "metal", "water", "wood", "fire"];
  for (let i = 0; i < 10; i++) for (let k = 0; k < 10; k++) {                  /* five apart combine (甲己 to earth and on in this order); 甲庚 乙辛 丙壬 丁癸 clash */
    const lo = Math.min(i, k), d = Math.abs(i - k), want = d === 5 ? turned[lo] : d === 6 && lo < 4 ? "clash" : "nothing", got = String(stemRel(S[i], S[k]) || "nothing").toLowerCase();
    same(`stems.${S[i]}${S[k]}`, want, got.includes(want) && (want !== "clash" || !got.includes("combine")) ? want : got);
  }
  const punish = (i, k) => [[2, 5, 8], [1, 10, 7], [0, 3]].some((g) => i !== k && g.includes(i) && g.includes(k)) || (i === k && [4, 6, 9, 11].includes(i));   /* 寅巳申, 丑戌未, 子卯; 辰午酉亥 by themselves */
  for (let i = 0; i < 12; i++) for (let k = 0; k < 12; k++) {
    const want = [(i + k) % 12 === 1 && "六合", Math.abs(i - k) === 6 && "冲", (i + k) % 12 === 7 && "害", punish(i, k) && "刑", i !== k && i % 4 === k % 4 && "三合"].filter(Boolean);
    same(`branches.${BRANCHES[i]}${BRANCHES[k]}`, want, branchRel(BRANCHES[i], BRANCHES[k]).map((t) => (t.match(/六合|三合|冲|害|刑/) || [t])[0]));
  }
}

/* ================= end to end: a few charts through chart.js itself, looking only for the values ================= */
function commandLine({ charts, KEY, set, same }) {
  const SOURCES = { cli: "the same key, read from what chart.js prints" };
  for (const c of charts) {
    set({ id: c.id, system: "cli", label: "independent", sources: SOURCES });
    const out = execFileSync(process.execPath, [path.join(__dirname, "chart.js"), c.date, c.time, c.clock, c.std, String(c.lat), String(c.lon), c.gender, "--asof", c.asof, "--full"], { encoding: "utf8" });
    const b = KEY.bazi.charts[c.id], z = KEY.zwds.charts[c.id], w = KEY.west.charts[c.id], j = KEY.jyotish.charts[c.id], squeeze = out.replace(/\s+/g, " ");
    same("cli.four pillars in order", true, new RegExp(b.pillars.join("\\D*?")).test(squeeze));
    for (const [branch, name] of Object.entries(z.palaces)) {
      const line = out.split("\n").find((l) => l.startsWith(name[0] + branch + " " + name.slice(1))) || "";
      const here = (group) => Object.keys(z[group]).filter((s) => z[group][s] === branch), change = (s) => "禄权科忌"[z.changes.indexOf(s)] || "";     /* star, brightness, 四化, in that order; any brackets or dots between */
      const stars = here("majors").map((s) => [s, z.brightness[s] || "[庙旺得利平不陷]?", change(s)]).concat(here("minors").map((s) => [s, change(s)]));
      same(`cli.palace ${branch}`, [], line ? stars.filter((x) => !new RegExp(x.filter(Boolean).join("[^\u4e00-\u9fff]*")).test(line)).map((x) => x.join("")) : ["no line for " + name]);
    }
    const printed = (label, x) => { const m = out.match(new RegExp(`^${label}\\s+(\\d+)°(\\d+)′ (\\w+)`, "m")); return m ? gap(W.SIGNS.indexOf(m[3]) * 30 + +m[1] + (+m[2] + 0.5) / 60, x) * 60 < 1.1 : false; };
    BODIES.forEach((n, i) => same(`cli.${n} within a minute of arc`, true, printed(n, w.lon[i]))); same("cli.Asc within a minute of arc", true, printed("Asc", w.asc));
    same("cli.first nakshatra lord", true, new RegExp(`balance at birth: ${j.balance[0]} `).test(out));
  }
}

module.exports = { READ, hours };
if (require.main === module) main(process.argv.slice(2));
