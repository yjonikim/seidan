/* seidan core-board.js — the technique board's engine: every timing technique seidan knows, laid side by
   side over a span of years, and the sky searches megacal.js shares with it (daily crossings, stations,
   eclipses, the circumambulation of the Ascendant). One copy for board.js (Node), board.html (browser,
   global SeidanBoard) and megacal.js.

   Pure, like the other engines: plain inputs in, plain data out. No DOM, no console, no process, no clock:
   the span arrives as two years. The astronomy library is passed in as `A`; the other engines are looked up
   when build() runs (core-west.js, extras.js, core-jyotish.js, core-chinese.js).

   WHAT THE BOARD IS: FACTS ONLY. Periods, lords, handover dates, exact hits. It gives no verdict, no score
   and no reading; nothing here says whether a date is good or bad.

   build(A, person, o) -> { span, natal, rows, handovers, clusters }
     person  { date, time, clockoff, stdoff, lat, lon, gender } as cliargs.js parses them
     o       { from, to (calendar years, both included), rows (list of row keys, or null for all),
               firdOpt ({ subs, nodes } as chart.js), returnPlace ({ lat, lon } or null = birthplace),
               deep (Vimshottari sub-sub periods), circKey ("ptolemy" | "naibod"), useSolar (false = --std-time),
               gloss (English beside Chinese and Sanskrit terms), clusterDays (30), clusterMin (3),
               clusterYearly (count the once-a-year turnovers in the clusters too) }
     span    { from, to, t0, t1 }: t0 = 1 January of `from`, 00:00 UT, or the birth if that is later;
             t1 = 1 January after `to` (exclusive). Every instant is UT milliseconds; every date printed from one
             is its UT calendar day.
     rows    [{ key, title, note, yearly?, tracks: [{ name, continuous, yearly?, segs: [{ start, end, label, detail }] }],
                events: [{ t, label, detail }] }]
             A segment is a period: it holds from `start` up to `end` (exclusive). Segments are listed when they
             touch the span and keep their own dates, so the first may begin before the span and the last may
             end after it. A continuous track tiles the span with no gap and no overlap. An event is one instant;
             the transit row's events also say which planet's line they belong on (`group`), for the page.
             start or end is null only where the turn lies outside what was searched.
     handovers  every boundary of every row inside the span, in time order: [{ t, row, yearly, labels }].
             A boundary is a segment's start (when the segment before it ended there, so the first breath of a
             track at birth is not one) or an event. Boundaries of one row at the same instant are one entry.
     clusters   [{ start, end, rows: [key], members: [{ t, row }] }]: stretches of at most clusterDays days that
             hold boundaries of clusterMin or more different rows. Found from the earliest boundary on: the
             first boundary whose clusterDays hold enough rows opens a cluster, which runs to the last boundary
             inside those days; the search goes on after it. Dates and rows only.
             The once-a-year turnovers (profection and solar return at the birthday, the BaZi year at 立春, the
             ZWDS year at the lunar new year) come round for every chart every year, so they are listed in the
             handovers but not counted here unless clusterYearly is set.

   THE ROWS (key: what it lists; conventions are those of the engine named)
   prof      annual profections, whole-sign from the Ascendant, birthday to birthday; the lord of the year with
             its natal place, houses (Placidus first, whole-sign beside it), dignities and sect (core-west.js).
             A 29 February birthday turns on 1 March in common years.
   fird      firdaria majors and sub-periods (extras.js; firdOpt as chart.js; ages in 365.2422-day years, as
             chart.js prints them).
   return    solar returns, each holding to the next: the return Ascendant, its domicile ruler and that ruler's
             return house, and the ten bodies within 5 deg of the return Asc, MC, Dsc or IC. The moment is the one
             chart.js --return finds (extras.js solarReturnMoment); cast for the birthplace unless returnPlace.
   prog      secondary progressions, a day for a 365.2422-day year (the key of core-west.js timing): the
             progressed Moon's signs; progressed New and Full Moons; exact conjunctions, sextiles, squares, trines
             and oppositions of the progressed Sun, Mercury, Venus and Mars to the natal bodies, Asc and MC;
             progressed stations of Mercury to Pluto.
   transit   Jupiter, Saturn, Uranus, Neptune and Pluto exactly conjunct, square or opposite a natal body, the
             Asc or the MC: every pass, numbered within its loop (megacal's rule: passes more than 500 days
             apart are separate loops; the count looks three years either side), with the motion at the pass.
             A planet on its own natal place at the birth itself is not a pass to list, but counts in the numbering.
             Mars stations within 2.5 deg of a conjunction, square or opposition to a natal point.
   eclipse   solar and lunar eclipses within 3 deg of a conjunction, opposition or square to a natal body, the
             Asc or the MC; the eclipse's place is the Sun's (solar) or the Moon's (lunar) at greatest eclipse.
             Its kind is the library's, at the point of greatest eclipse: a hybrid one is called total (or annular),
             a total or annular one whose axis misses the Earth partial, and a lunar one that barely touches or
             barely misses the umbra may be called partial where other tables say penumbral, or the reverse.
   bounds    the Ascendant directed through the Egyptian bounds by oblique ascension (megacal's `circ` layer,
             the same function): the bound lord with its handover dates, and each natal planet's body or ray met.
             Key ptolemy (1 deg = 1 year of 365.2425 days) or naibod. Unavailable inside the polar circles.
   zr        zodiacal releasing from Fortune and from Spirit, levels 1 and 2 (extras.js).
   dasha     Vimshottari mahadashas and antardashas, pratyantardashas with deep (core-jyotish.js).
   jtransit  the sidereal (Lahiri) signs of Saturn, Jupiter and the mean nodes, counted from the natal Moon and
             from the Lagna, with every ingress; Sadhe Sati (Saturn 12th, 1st, 2nd from the Moon) and Saturn
             eighth from the Moon as spans.
   bazi      the luck pillar with its handover date (extras.js luckPillars: the library's day-count start,
             dates on the chart clock) and each year's pillar from 立春 to 立春, with their relations to the natal
             pillars (core-chinese.js baziSpan).
   zwds      the decade palace and the annual palace with their four transformations: which star, in which
             natal palace (core-chinese.js zwdsSpan). Dates are iztro's calendar days. */
(function () {
"use strict";
const IS_NODE = typeof module !== "undefined" && !!module.exports;
const CWB = () => IS_NODE ? require("./core-west.js") : window.SeidanWest;
const XB = () => IS_NODE ? require("./extras.js") : window.SeidanExtras;
const JB = () => IS_NODE ? require("./core-jyotish.js") : window.SeidanJyotish;
const CNB = () => IS_NODE ? require("./core-chinese.js") : window.SeidanChinese;

const DAY = 864e5, D2R = Math.PI / 180, R2D = 180 / Math.PI;
const YEAR = 365.2425 * DAY;        /* megacal's year (circumambulation) */
const TROP = 365.2422 * DAY;        /* the year of core-west.js timing (firdaria ages, progressions) */
const n360 = (x) => ((x % 360) + 360) % 360;
const sep = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
const signed = (a, b) => ((a - b + 540) % 360) - 180;
const ord = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? "th" : n % 10 === 1 ? "st" : n % 10 === 2 ? "nd" : n % 10 === 3 ? "rd" : "th");
const ymd = (ms) => new Date(ms).toISOString().slice(0, 10);
const dayMs = (s) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));

/* ================= sky searches shared with megacal.js ================= */
/* tables of longitudes: P[body][i] = longitude at e0 + i steps, i = 0..N-1 (megacal: one day, from a noon) */
function dailyLons(A, bodies, e0, N, step) {
  const CW = CWB(), P = {}, h = step || DAY;
  for (const b of bodies) { P[b] = new Float64Array(N); for (let i = 0; i < N; i++) P[b][i] = CW.bodyLon(A, b, new Date(e0 + i * h)); }
  return P;
}
/* instants (ms) at which a body's table crosses the ecliptic point pt, by straight-line interpolation inside the step */
function dailyCrossings(Pb, e0, pt, step) {
  const xs = [], h = step || DAY;
  for (let i = 1; i < Pb.length; i++) {
    const d0 = signed(Pb[i - 1], pt), d1 = signed(Pb[i], pt);
    if (Math.abs(d0) < 5 && Math.abs(d1) < 5 && d0 * d1 <= 0 && d0 !== d1) xs.push(e0 + (i - 1) * h + h * Math.abs(d0) / (Math.abs(d0) + Math.abs(d1)));
  }
  return xs;
}
/* consecutive instants cut into groups wherever two are more than gap apart (the passes of one loop) */
function groupByGap(xs, gap) {
  const out = []; let grp = [];
  for (const t of xs) { if (grp.length && t - grp[grp.length - 1] > gap) { out.push(grp); grp = []; } grp.push(t); }
  if (grp.length) out.push(grp);
  return out;
}
/* samples at which a body's motion from one sample to the next changes direction -> [{ i, t (that sample), lon, retro (true = turning retrograde) }] */
function dailyStations(Pb, e0, step) {
  const out = [], h = step || DAY;
  for (let i = 2; i < Pb.length; i++) {
    const v0 = signed(Pb[i - 1], Pb[i - 2]), v1 = signed(Pb[i], Pb[i - 1]);
    if (v0 * v1 >= 0) continue;
    out.push({ i: i - 1, t: e0 + (i - 1) * h, lon: Pb[i - 1], retro: v1 < 0 });
  }
  return out;
}
/* solar (global) and lunar eclipses with greatest eclipse in [fromMs, toMs]: solar ones first, then lunar, each in time order
   -> [{ t, body ("solar" | "lunar"), type (the library's kind), lon (the Sun's or the Moon's longitude at greatest eclipse) }] */
function eclipsesBetween(A, fromMs, toMs) {
  const CW = CWB(), out = [];
  for (let e = A.SearchGlobalSolarEclipse(new Date(fromMs)); e.peak.date.getTime() <= toMs; e = A.NextGlobalSolarEclipse(e.peak)) out.push({ t: e.peak.date.getTime(), body: "solar", type: e.kind, lon: CW.bodyLon(A, "Sun", e.peak.date) });
  for (let e = A.SearchLunarEclipse(new Date(fromMs)); e.peak.date.getTime() <= toMs; e = A.NextLunarEclipse(e.peak)) out.push({ t: e.peak.date.getTime(), body: "lunar", type: e.kind, lon: CW.bodyLon(A, "Moon", e.peak.date) });
  return out;
}

/* ---------- circumambulation: the Ascendant directed through the bounds ---------- */
/* oblique ascension of ecliptic longitude L (no latitude) at geographic latitude lat; eps in degrees. NaN where the point never rises */
function obliqueAscension(L, lat, eps) {
  const l = L * D2R, e = eps * D2R, dec = Math.asin(Math.sin(e) * Math.sin(l));
  return n360((Math.atan2(Math.sin(l) * Math.cos(e), Math.cos(l)) - Math.asin(Math.tan(dec) * Math.tan(lat * D2R))) * R2D);
}
const PARTNER_ASPECTS = [[0, "body"], [60, "sextile"], [90, "square"], [120, "trine"], [180, "opposition"]];
/* o: { asc, lat, eps (degrees), planets: [{ body, lon }], maxArc } -> events in arc order, or null inside the polar circles.
   event: { arc, kind: "bound"|"partner", lon, lord (bound) | body + aspect (partner) } */
function circumambulation(o) {
  const CW = CWB(), oa0 = obliqueAscension(o.asc, o.lat, o.eps); if (!isFinite(oa0)) return null;
  const arcTo = (L) => n360(obliqueAscension(L, o.lat, o.eps) - oa0), ev = [];
  const push = (L, e) => { const arc = arcTo(L); if (!isFinite(arc)) return false; if (arc > 1e-9 && arc <= o.maxArc && n360(L - o.asc) < 180) ev.push({ arc, lon: n360(L), ...e }); return true; };
  for (let s = 0; s < 12; s++) { let start = 0;
    for (const [lord, end] of CW.BOUNDS[s]) { if (!push(s * 30 + start, { kind: "bound", lord })) return null; start = end; } }
  for (const p of o.planets) for (const [ang, name] of PARTNER_ASPECTS) for (const sgn of ang === 0 || ang === 180 ? [1] : [1, -1])
    if (!push(p.lon + sgn * ang, { kind: "partner", body: p.body, aspect: name })) return null;
  return ev.sort((a, b) => a.arc - b.arc);
}
/* the directed Ascendant's stay in each bound, from the birth on. o: circumambulation's, plus birth (ms) and key (degrees of arc to a year)
   -> { segs: [{ lord, t, end, lon }] (the last bound reached is left out: its end is not known), partners: [{ t, lon, body, aspect }] }, or null */
function boundStays(o) {
  const CW = CWB(), ev = circumambulation(o); if (!ev) return null;
  const when = (arc) => o.birth + (arc / o.key) * YEAR;
  let cur = { lord: CW.boundLord(o.asc), t: o.birth, lon: o.asc };
  const segs = [];
  for (const b of ev) if (b.kind === "bound") { segs.push({ ...cur, end: when(b.arc) }); cur = { lord: b.lord, t: when(b.arc), lon: b.lon }; }
  return { segs, partners: ev.filter((e) => e.kind === "partner").map((e) => ({ t: when(e.arc), lon: e.lon, body: e.body, aspect: e.aspect })) };
}

/* ================= exact instants ================= */
/* the instant in [a, b] where f changes sign (f(a) and f(b) on opposite sides), to a fifth of a second */
function bisect(f, a, b) {
  const neg = f(a) < 0;
  for (let k = 0; k < 44 && b - a > 200; k++) { const m = (a + b) / 2; if ((f(m) < 0) === neg) a = m; else b = m; }
  return (a + b) / 2;
}
/* stays of a moving point in the signs. lonFn(ms) -> longitude. Looks back from a and on from b, at most maxPad each way,
   until the stay that holds a has its start and the one that holds b its end -> [{ sign, start, end }] (null = not found) */
function signStays(lonFn, a, b, step, maxPad) {
  const sg = (t) => Math.floor(n360(lonFn(t)) / 30) % 12;
  const cut = (lo, hi, sLo) => { for (let k = 0; k < 44 && hi - lo > 200; k++) { const m = (lo + hi) / 2; if (sg(m) === sLo) lo = m; else hi = m; } return hi; };
  const s0 = sg(a); let start = null;
  for (let u = a - step; u >= a - maxPad; u -= step) { const su = sg(u); if (su !== s0) { start = cut(u, u + step, su); break; } }
  const out = []; let cur = { sign: s0, start, end: null };
  for (let u = a + step; ; u += step) {
    const su = sg(u);
    if (su !== cur.sign) { const c = cut(u - step, u, cur.sign); cur.end = c; out.push(cur); if (c >= b) return out; cur = { sign: su, start: c, end: null }; }
    if (u > b + maxPad) { out.push(cur); return out; }
  }
}

/* ================= the rows ================= */
const ROWS = [
  ["prof", "PROFECTIONS", "annual, whole-sign from the Ascendant, birthday to birthday"],
  ["fird", "FIRDARIA", ""],
  ["return", "SOLAR RETURNS", ""],
  ["prog", "SECONDARY PROGRESSIONS", "a day for a year; exact hits of the progressed Sun, Mercury, Venus and Mars to natal points"],
  ["transit", "OUTER TRANSITS", "Jupiter to Pluto exactly conjunct, square or opposite a natal point, every pass; Mars stations within 2°30′"],
  ["eclipse", "ECLIPSES", "within 3° of a conjunction, opposition or square to a natal point"],
  ["bounds", "BOUNDS", ""],
  ["zr", "ZODIACAL RELEASING", "from Fortune and from Spirit, levels 1 and 2; 360-day years"],
  ["dasha", "VIMSHOTTARI", ""],
  ["jtransit", "JYOTISH TRANSITS", "sidereal (Lahiri) signs of Saturn, Jupiter and the mean nodes, counted from the natal Moon and from the Lagna"],
  ["bazi", "BAZI", ""],
  ["zwds", "ZI WEI DOU SHU", ""],
];
const ROW_KEYS = ROWS.map((r) => r[0]);
const ROW_ALIAS = { profection: "prof", profections: "prof", firdaria: "fird", sr: "return", returns: "return", progressions: "prog", progression: "prog",
  transits: "transit", eclipses: "eclipse", circ: "bounds", distributions: "bounds", releasing: "zr", vimshottari: "dasha", dashas: "dasha",
  gochara: "jtransit", jyotish: "jtransit", "luck": "bazi", ziwei: "zwds" };
const ASPECT_WORD = { 0: "conjunct", 60: "sextile", 90: "square", 120: "trine", 180: "opposite" };
const NODE_NAME = { NNode: "North Node", SNode: "South Node" };

function build(A, person, o) {
  const CW = CWB(), X = XB(), J = JB(), CN = CNB();
  const opt = Object.assign({ rows: null, firdOpt: {}, returnPlace: null, deep: false, circKey: "ptolemy", useSolar: true, gloss: false,
    clusterDays: 30, clusterMin: 3, clusterYearly: false }, o || {});
  const want = (k) => !opt.rows || opt.rows.includes(k);
  const ut = CW.utDate(person), birth = ut.getTime();
  const jan1 = (y) => Date.UTC(y, 0, 1);
  const t1 = jan1(opt.to + 1), t0 = Math.max(jan1(opt.from), birth);
  if (!(t1 > t0)) throw new Error("the span ends before the birth");
  const inSpan = (t) => t >= t0 && t < t1;
  const nat = CW.natal(A, { ut, lat: person.lat, lon: person.lon });
  const targets = nat.rows.map((r) => ({ body: r.body, lon: r.lon })).concat([{ body: "Asc", lon: nat.asc }, { body: "MC", lon: nat.mc }]);
  const SIGNS = CW.SIGNS, fmt = X.fmtSignDegMin, orbTxt = X.fmtDegMin;
  const lonAt = (b, t) => CW.bodyLon(A, b, new Date(t));
  const gl = (t) => { if (!opt.gloss) return t; const en = X.glossOf(t); return en ? `${t} ${en}` : t; };   /* chart.js's --gloss rule */
  const [by, bm, bd] = person.date.split("-").map(Number);
  /* house of a longitude in a figure: Placidus first with whole-sign beside it; Porphyry stands in inside the polar circles */
  const houseTxt = (fig, L) => {
    const ws = CW.wholeSignHouse(L, fig.asc);
    return fig.cusps ? `P${CW.placidusHouse(fig.cusps, L)} (WS${ws})` : `Po${X.cuspHouse(fig.porphyry, L)} (WS${ws}; Porphyry: no Placidus at this latitude)`;
  };
  const rows = [];
  const add = (key, parts) => { const meta = ROWS.find((r) => r[0] === key); rows.push(Object.assign({ key, title: meta[1], note: meta[2], tracks: [], events: [] }, parts)); };
  /* a first period dated by calendar day (profections, ZWDS) can seem to start some hours after a birth whose UT day is the
     day before (east of Greenwich): it holds from the birth itself */
  const fromBirth = (segs) => { const f = segs[0]; if (f && f.start > birth && f.start - birth < DAY) f.start = birth; return segs; };
  const touching = (segs) => segs.filter((s) => (s.end === null || s.end > t0) && (s.start === null || s.start < t1));

  /* ---- 1. annual profections ---- */
  if (want("prof")) {
    const dig = CW.dignities(nat.rows, nat.isDay), ascS = Math.floor(nat.asc / 30), segs = [];
    const bday = (y) => Date.UTC(y, bm - 1, bd);          /* 29 February in a common year: 1 March */
    for (let age = Math.max(0, new Date(t0).getUTCFullYear() - by - 1); bday(by + age) < t1; age++) {
      const s = (ascS + (age % 12)) % 12, lord = CW.DOMICILE[s], r = nat.rows.find((x) => x.body === lord), g = dig.find((x) => x.body === lord);
      segs.push({ start: bday(by + age), end: bday(by + age + 1), label: `age ${age}: ${ord((age % 12) + 1)} house, ${SIGNS[s]}, lord of the year ${lord}`,
        detail: `natal ${lord} ${fmt(r.lon)}, ${houseTxt(nat, r.lon)}${r.rx ? ", retrograde" : ""}; ${g.tags.join(", ") || "peregrine"}; bound of ${g.bound}, face of ${g.face}${g.sect ? "; " + g.sect : ""}` });
    }
    add("prof", { yearly: true, tracks: [{ name: "year", continuous: true, yearly: true, segs: touching(fromBirth(segs)) }] });
  }

  /* ---- 2. firdaria ---- */
  if (want("fird")) {
    const at = (age) => birth + age * TROP, nm = (l) => NODE_NAME[l] || l, majors = [], subs = [];
    /* the 75-year cycle repeats without end, as in firdariaAt (extras.js): the cycles the span touches */
    const cycle = (t) => Math.max(0, Math.floor((t - birth) / TROP / 75));
    for (let c = cycle(t0); c <= cycle(t1); c++) for (const p of X.firdariaPeriods(nat.isDay, opt.firdOpt)) {
      majors.push({ start: at(75 * c + p.start), end: at(75 * c + p.end), label: `${nm(p.lord)} (${p.years} years)`, detail: "" });
      if (!p.subs.length) subs.push({ start: at(75 * c + p.start), end: at(75 * c + p.end), label: `${nm(p.lord)} (no sub-periods)`, detail: "" });
      for (const s of p.subs) subs.push({ start: at(75 * c + s.start), end: at(75 * c + s.end), label: `${nm(p.lord)} / ${nm(s.lord)}`, detail: "" });
    }
    add("fird", { note: `${nat.isDay ? "day" : "night"} chart; ${X.firdariaLabel(nat.isDay, opt.firdOpt)}`,
      tracks: [{ name: "major", say: true, continuous: true, segs: touching(majors) }, { name: "sub", say: true, continuous: true, segs: touching(subs) }] });
  }

  /* ---- 3. solar returns ---- */
  if (want("return")) {
    const place = opt.returnPlace || { lat: person.lat, lon: person.lon }, natalSun = nat.rows[0].lon;
    const moment = (y) => { const h = X.solarReturnMoment(A, { natalSun, year: y, ut, birth: person.date }); return h ? h.date.getTime() : null; };
    const segs = [];
    for (let y = Math.max(by, new Date(t0).getUTCFullYear() - 2); y <= opt.to + 1; y++) {      /* a 1 January birthday can have its return on 31 December, a 31 December one on 1 January: a year more at each end, cut below */
      const t = y === by ? birth : moment(y), end = moment(y + 1);
      if (t === null || t >= t1) continue;
      const when = new Date(t), g = CW.angles(A, when, place.lat, place.lon);
      const fig = { asc: g.asc, cusps: CW.placidusCusps(g.ramc, place.lat, g.eps, g.asc, g.mc) }; if (!fig.cusps) fig.porphyry = X.porphyryCusps(g.asc, g.mc);
      const ruler = CW.DOMICILE[Math.floor(g.asc / 30)], rl = lonAt(ruler, t), near = [];
      for (const b of CW.BODIES) { const L = lonAt(b, t);
        for (const [name, pt] of [["Asc", g.asc], ["MC", g.mc], ["Dsc", g.asc + 180], ["IC", g.mc + 180]]) { const d = sep(L, pt); if (d <= 5) near.push({ d, txt: `${b} ${orbTxt(d)} from the ${name}` }); } }
      near.sort((a, b) => a.d - b.d);
      const stamp = new Date(Math.round(t / 60e3) * 60e3).toISOString().slice(0, 16).replace("T", " ");   /* the minute, as chart.js --return prints it */
      segs.push({ start: t, end, label: `${y === by ? "birth" : "return"} ${stamp} UT: Asc ${fmt(g.asc)}, MC ${fmt(g.mc)}; ruler of the Asc ${ruler} at ${fmt(rl)}, return ${houseTxt(fig, rl)}`,
        detail: near.length ? `within 5° of the return angles: ${near.map((n) => n.txt).join("; ")}` : "no body within 5° of the return angles" });
    }
    add("return", { yearly: true, note: `each return holds to the next; cast for ${place.lat.toFixed(2)}, ${place.lon.toFixed(2)}${opt.returnPlace ? "" : " (the birthplace)"}`,
      tracks: [{ name: "return", continuous: true, yearly: true, segs: touching(segs) }] });
  }

  /* ---- 4. secondary progressions ---- */
  if (want("prog")) {
    const tp = (t) => birth + (t - birth) / (TROP / DAY);                 /* the progressed instant for a real one */
    const pl = (b) => (t) => lonAt(b, tp(t)), events = [];
    const STEP = 5 * DAY, N = Math.ceil((t1 - t0) / STEP) + 1, grid = (k) => t0 + k * STEP;
    const tables = {}, table = (b) => { if (!tables[b]) { const f = pl(b), a = new Float64Array(N + 1); for (let k = 0; k <= N; k++) a[k] = f(grid(k)); tables[b] = a; } return tables[b]; };
    const speed = (b, t) => signed(lonAt(b, tp(t) + 1800e3), lonAt(b, tp(t) - 1800e3));
    /* the progressed Moon's signs */
    const moonSegs = signStays(pl("Moon"), t0, t1, 7 * DAY, 3.2 * TROP).map((s) => ({ start: s.start !== null && s.start < birth ? birth : s.start, end: s.end, label: `progressed Moon in ${SIGNS[s.sign]}`, detail: "" }));
    /* progressed New and Full Moons */
    { const S = table("Sun"), M = table("Moon");
      for (const [ang, name] of [[0, "New"], [180, "Full"]]) for (let k = 1; k <= N; k++) {
        const d0 = signed(M[k - 1] - S[k - 1], ang), d1 = signed(M[k] - S[k], ang);
        if (Math.abs(d0) < 30 && Math.abs(d1) < 30 && d0 < 0 && d1 >= 0) {
          const t = bisect((u) => signed(pl("Moon")(u) - pl("Sun")(u), ang), grid(k - 1), grid(k));
          if (inSpan(t)) events.push({ t, label: `progressed ${name} Moon`, detail: `Moon at ${fmt(pl("Moon")(t))}` });
        }
      } }
    /* exact aspects of the progressed Sun, Mercury, Venus and Mars to the natal points */
    for (const b of ["Sun", "Mercury", "Venus", "Mars"]) {
      const T = table(b), f = pl(b);
      for (const n of targets) for (const ang of [0, 60, 90, 120, 180]) for (const sgn of ang === 0 || ang === 180 ? [1] : [1, -1]) {
        const pt = n360(n.lon + sgn * ang);
        for (let k = 1; k <= N; k++) {
          const d0 = signed(T[k - 1], pt), d1 = signed(T[k], pt);
          if (!(Math.abs(d0) < 5 && Math.abs(d1) < 5 && d0 * d1 <= 0 && d0 !== d1)) continue;
          const t = bisect((u) => signed(f(u), pt), grid(k - 1), grid(k));
          if (!inSpan(t) || (b === n.body && ang === 0 && t - birth < TROP / 12)) continue;      /* not the planet on its own natal place at the birth itself */
          events.push({ t, label: `progressed ${b} ${ASPECT_WORD[ang]} natal ${n.body}`, detail: `at ${fmt(pt)}${b !== "Sun" && speed(b, t) < 0 ? ", progressed " + b + " retrograde" : ""}` });
        }
      }
    }
    /* progressed stations */
    for (const b of ["Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto"]) {
      const T = table(b);
      for (let k = 2; k <= N; k++) {
        const v0 = signed(T[k - 1], T[k - 2]), v1 = signed(T[k], T[k - 1]);
        if (v0 * v1 >= 0) continue;
        const a = grid(k - 2), c = grid(k), t = (speed(b, a) < 0) !== (speed(b, c) < 0) ? bisect((u) => speed(b, u), a, c) : grid(k - 1);
        if (inSpan(t)) events.push({ t, label: `progressed ${b} stations ${v1 < 0 ? "retrograde" : "direct"}`, detail: `at ${fmt(pl(b)(t))}` });
      }
    }
    add("prog", { tracks: [{ name: "Moon", continuous: true, segs: touching(moonSegs) }], events });
  }

  /* ---- 5. outer transits, 6. eclipses ---- */
  if (want("transit")) {
    /* megacal's table search, on a step that suits each body (Pluto is slow to compute and slow to move), every crossing then cut to its instant */
    const STEPS = { Jupiter: 1, Saturn: 2, Uranus: 4, Neptune: 4, Pluto: 8 }, PAD = 3 * 365 * DAY, events = [];
    const e0 = Date.UTC(new Date(t0).getUTCFullYear(), 0, 1, 12) - PAD;
    const speedOf = (b) => (u) => signed(lonAt(b, u + 1800e3), lonAt(b, u - 1800e3));
    const turn = (b, s, h) => { const sp = speedOf(b), a = s.t - h, c = s.t + h; return (sp(a) < 0) !== (sp(c) < 0) ? bisect(sp, a, c) : s.t; };   /* a table station cut to its instant */
    for (const m of Object.keys(STEPS)) {
      const h = STEPS[m] * DAY, T = dailyLons(A, [m], e0, Math.round((t1 + PAD - e0) / h) + 2, h)[m];
      const stations = dailyStations(T, e0, h).map((s) => { const t = turn(m, s, h); return { t, lon: lonAt(m, t) }; });
      for (const n of targets) for (const ang of [0, 90, 180]) for (const sgn of ang === 90 ? [1, -1] : [1]) {
        const pt = n360(n.lon + sgn * ang), f = (u) => signed(lonAt(m, u), pt);
        const exact = (x) => { const a = e0 + Math.floor((x - e0) / h) * h; return f(a) * f(a + h) <= 0 ? bisect(f, a, a + h) : x; };
        const xs = dailyCrossings(T, e0, pt, h);
        /* a station that reaches just past the point crosses it twice inside one step, which the table cannot see */
        for (const st of stations) {
          const d = signed(st.lon, pt); if (Math.abs(d) > 0.5 || d === 0) continue;
          const a = st.t - h, c = st.t + h, fa = f(a), fc = f(c);
          if (fa * d < 0 && fc * d < 0 && !xs.some((x) => x >= a && x <= c)) xs.push(bisect(f, a, st.t), bisect(f, st.t, c));
        }
        xs.sort((x, y) => x - y);
        for (const raw of groupByGap(xs, 500 * DAY)) {
          if (!raw.some((x) => x > t0 - 2 * h && x < t1 + 2 * h)) continue;        /* only loops that reach the span are cut to the instant */
          const grp = raw.map(exact);
          grp.forEach((t, k) => {
          if (!inSpan(t) || (m === n.body && ang === 0 && Math.abs(t - birth) < 600e3)) return;      /* not the planet on its own natal place at the birth itself */
          events.push({ t, group: m, label: `${m} ${ASPECT_WORD[ang]} natal ${n.body}, pass ${k + 1} of ${grp.length} (${speedOf(m)(t) < 0 ? "retrograde" : "direct"})`,
            detail: `${m} at ${fmt(pt)}${grp.length > 1 ? "; passes " + grp.map(ymd).join(", ") : ""}` });
          });
        }
      }
    }
    { const M = dailyLons(A, ["Mars"], t0 - 3 * DAY, Math.round((t1 - t0) / DAY) + 7).Mars;
      for (const s of dailyStations(M, t0 - 3 * DAY)) {
        const t = turn("Mars", s, DAY), L = lonAt("Mars", t);
        if (!inSpan(t)) continue;
        const hits = [];
        for (const n of targets) for (const ang of [0, 90, 180]) { const orb = Math.abs(sep(L, n.lon) - ang); if (orb <= 2.5) hits.push({ orb, txt: `${ASPECT_WORD[ang]} natal ${n.body} (${orbTxt(orb)})` }); }
        if (!hits.length) continue;
        hits.sort((x, y) => x.orb - y.orb);
        events.push({ t, group: "Mars stations", label: `Mars stations ${s.retro ? "retrograde" : "direct"} at ${fmt(L)}: ${hits.map((h) => h.txt).join(", ")}`, detail: "" });
      } }
    add("transit", { events });
  }
  if (want("eclipse")) {
    const events = [];
    for (const e of eclipsesBetween(A, t0 - DAY, t1 + DAY)) {
      if (!inSpan(e.t)) continue;
      const hits = [];
      for (const n of targets) for (const ang of [0, 180, 90]) { const orb = Math.abs(sep(e.lon, n.lon) - ang); if (orb <= 3) hits.push({ orb, txt: `${ASPECT_WORD[ang]} natal ${n.body} (${orbTxt(orb)})` }); }
      if (!hits.length) continue;
      hits.sort((x, y) => x.orb - y.orb);
      events.push({ t: e.t, label: `${e.type} ${e.body} eclipse at ${fmt(e.lon)}: ${hits.map((h) => h.txt).join(", ")}`, detail: "" });
    }
    add("eclipse", { events });
  }

  /* ---- 7. bounds: the Ascendant directed through the Egyptian bounds ---- */
  if (want("bounds")) {
    const key = opt.circKey === "naibod" ? X.NAIBOD : 1, keyTxt = opt.circKey === "naibod" ? "Naibod key, 0°59′08″ = 1 year" : "Ptolemy's key, 1° = 1 year";
    const st = boundStays({ asc: nat.asc, lat: person.lat, eps: nat.eps * R2D, planets: nat.rows.filter((r) => CW.PLANETS7.includes(r.body)),
      maxArc: Math.min(179, ((t1 - birth) / YEAR + 40) * key), birth, key });
    const note = `circumambulation of the Ascendant through the Egyptian bounds by oblique ascension; ${keyTxt}; four minutes of birth time move every date by about a year`;
    if (!st) add("bounds", { note: note + ". Unavailable at this latitude (part of the zodiac never rises)." });
    else {
      const pName = (e) => e.aspect === "body" ? `natal ${e.body}` : `the ${e.aspect} of ${e.body}`;
      const segs = st.segs.map((g) => ({ start: g.t, end: g.end, label: `bound of ${g.lord}, from ${fmt(g.lon)}`, detail: "" }));
      const last = st.segs[st.segs.length - 1];
      const over = last && last.end < t1 ? `; the last bound this row can date ends on ${ymd(last.end)}, nothing is listed after that` : "";
      add("bounds", { note: note + over, tracks: [{ name: "bound lord", continuous: !!last && last.end >= t1, segs: touching(segs) }],
        events: st.partners.filter((e) => inSpan(e.t)).map((e) => ({ t: e.t, label: `directed Asc meets ${pName(e)}`, detail: `at ${fmt(e.lon)}` })) });
    }
  }

  /* ---- 8. zodiacal releasing ---- */
  if (want("zr")) {
    const lots = CW.lots(nat.asc, nat.rows[0].lon, nat.rows[1].lon, nat.isDay), fS = Math.floor(lots.fortune / 30), tracks = [];
    const ang = (s) => { const h = ((s - fS + 12) % 12) + 1; return [1, 4, 7, 10].includes(h) ? `${ord(h)} sign from Fortune` : ""; };
    for (const [name, lot] of [["Fortune", lots.fortune], ["Spirit", lots.spirit]]) {
      const l1 = X.zrLevel1(Math.floor(lot / 30), birth, t1 + DAY), s1 = [], s2 = [];
      for (const p of l1) {
        s1.push({ start: p.start, end: p.end, label: `${SIGNS[p.sign]} (lord ${CW.DOMICILE[p.sign]})`, detail: ang(p.sign) });
        if (p.end > t0 && p.start < t1) for (const q of X.zrLevel2(p))
          s2.push({ start: q.start, end: q.end, label: `${SIGNS[p.sign]} / ${SIGNS[q.sign]} (lord ${CW.DOMICILE[q.sign]})${q.lb ? ", loosing of the bond" : ""}`, detail: ang(q.sign) });
      }
      tracks.push({ name: `${name} L1`, say: true, continuous: true, segs: touching(s1) }, { name: `${name} L2`, say: true, continuous: true, segs: touching(s2) });
    }
    add("zr", { note: `from Fortune (${fmt(lots.fortune)}) and from Spirit (${fmt(lots.spirit)}), levels 1 and 2; 360-day years`, tracks });
  }

  /* ---- 9. Vimshottari ---- */
  const ayan0 = J.lahiri(A, ut), moonSid = J.sidereal(nat.rows[1].lon, ayan0), moonSign = Math.floor(moonSid / 30), lagnaSign = Math.floor(J.sidereal(nat.asc, ayan0) / 30);
  const rasi = (s) => opt.gloss ? `${J.RASI[s]} (${SIGNS[s]})` : J.RASI[s];
  if (want("dasha")) {
    const v = J.vimshottari(moonSid, birth, birth, true), md = [], ad = [], pd = [];
    for (const m of v.mds) {
      md.push({ start: Math.max(m.start, birth), end: m.end, label: m.lord, detail: "" });
      for (const a of m.ads) {
        if (a.end <= birth) continue;
        ad.push({ start: Math.max(a.start, birth), end: a.end, label: `${m.lord} / ${a.lord}`, detail: "" });
        if (opt.deep && a.end > t0 && a.start < t1) for (const p of J.pratyantardashas(a)) if (p.end > birth)
          pd.push({ start: Math.max(p.start, birth), end: p.end, label: `${m.lord} / ${a.lord} / ${p.lord}`, detail: "" });
      }
    }
    const whole = md.length && md[md.length - 1].end >= t1;      /* the nine mahadashas cover 120 years from the first one's start */
    const tracks = [{ name: "mahadasha", say: true, continuous: whole, segs: touching(md) }, { name: "antardasha", say: true, continuous: whole, segs: touching(ad) }];
    if (opt.deep) tracks.push({ name: "pratyantardasha", say: true, continuous: whole, segs: touching(pd) });
    const over = whole ? "" : `; the nine mahadashas (120 years) end on ${ymd(md[md.length - 1].end)}, nothing is listed after that`;
    add("dasha", { note: `from the Moon's nakshatra (${J.nakOf(moonSid).name}); dasha year 365.25 days; balance at birth ${v.balance.lord} ${v.balance.years.toFixed(2)}y; ${opt.gloss ? "mahadasha = major period, antardasha = sub-period, pratyantardasha = sub-sub-period" : "major / sub" + (opt.deep ? " / sub-sub" : "") + " lords"}${over}`, tracks });
  }

  /* ---- 10. Jyotish transits ---- */
  if (want("jtransit")) {
    const sid = (b) => (t) => n360(lonAt(b, t) - J.lahiri(A, new Date(t)));
    const rahu = (t) => n360(J.meanNode(new Date(t)) - J.lahiriMean(new Date(t)));
    const from = (s) => `${ord(((s - moonSign + 12) % 12) + 1)} from the Moon, ${ord(((s - lagnaSign + 12) % 12) + 1)} from the Lagna`;
    const clip = (s) => s.start !== null && s.start < birth ? birth : s.start;
    const sat = signStays(sid("Saturn"), t0, t1, DAY, 5 * YEAR), jup = signStays(sid("Jupiter"), t0, t1, DAY, 3 * YEAR), nod = signStays(rahu, t0, t1, DAY, 3 * YEAR);
    const tracks = [
      { name: "Saturn", continuous: true, segs: sat.map((s) => ({ start: clip(s), end: s.end, label: `Saturn in ${rasi(s.sign)}: ${from(s.sign)}`, detail: "" })) },
      { name: "Jupiter", continuous: true, segs: jup.map((s) => ({ start: clip(s), end: s.end, label: `Jupiter in ${rasi(s.sign)}: ${from(s.sign)}`, detail: "" })) },
      { name: "nodes", continuous: true, segs: nod.map((s) => ({ start: clip(s), end: s.end, label: `Rahu in ${rasi(s.sign)}: ${from(s.sign)}`, detail: `Ketu in ${rasi((s.sign + 6) % 12)}: ${from((s.sign + 6) % 12)}` })) },
    ];
    const PHASE = { 12: "Sadhe Sati, first phase: Saturn 12th from the Moon", 1: "Sadhe Sati, second phase: Saturn in the Moon's sign", 2: "Sadhe Sati, third phase: Saturn 2nd from the Moon", 8: "Saturn 8th from the Moon" };
    const spans = sat.map((s) => ({ s, h: ((s.sign - moonSign + 12) % 12) + 1 })).filter((x) => PHASE[x.h]).map((x) => ({ start: clip(x.s), end: x.s.end, label: PHASE[x.h], detail: `Saturn in ${rasi(x.s.sign)}` }));
    tracks.push({ name: "Saturn spans", continuous: false, segs: spans });
    add("jtransit", { note: `sidereal (Lahiri) signs of Saturn, Jupiter and the mean nodes; natal Moon in ${rasi(moonSign)}, Lagna ${rasi(lagnaSign)}`, tracks });
  }

  /* ---- 11. BaZi, 12. Zi Wei Dou Shu ---- */
  if (want("bazi") || want("zwds")) {
    const ct = CN.chineseTime({ ut, lat: person.lat, lon: person.lon, clockoff: person.clockoff, stdoff: person.stdoff, useSolar: opt.useSolar });
    const clock = CN.timeLabel(ct, opt.useSolar);
    if (want("bazi")) {
      const b = CN.baziSpan({ ct, utMs: birth, gender: person.gender, fromMs: t0, toMs: t1 });
      const rel = (r) => r.length ? r.map((x) => (x.pillar ? `natal ${x.pillar}: ` : "") + x.text).join(" | ") : "no combination, clash, harm or punishment with the natal pillars";
      const luck = b.luck.map((x) => x.gz ? { start: x.startMs, end: x.endMs, label: `luck pillar ${gl(x.gz)} · ${gl(x.god)}`, detail: rel(x.relations) }
                                          : { start: x.startMs, end: x.endMs, label: "before the first luck pillar", detail: "" });
      const years = b.years.map((x) => ({ start: Math.max(x.startMs, birth), end: x.endMs, label: `${x.year} ${gl(x.gz)} · ${gl(x.god)}`, detail: rel(x.relations) }));
      const lastLuck = b.luck[b.luck.length - 1];
      add("bazi", { note: `hour from ${clock} time; natal pillars ${["year", "month", "day", "hour"].map((k, i) => `${k} ${gl(b.natal[i])}`).join(opt.gloss ? " · " : "  ")}; luck pillars turn on their own start date, year pillars at 立春${opt.gloss ? " (Start of Spring)" : ""}; after each pillar the ten god of its stem`,
        tracks: [{ name: "luck pillar", continuous: !!lastLuck && lastLuck.endMs >= t1, segs: luck }, { name: "year", continuous: true, yearly: true, segs: years }] });
    }
    if (want("zwds")) {
      let z = null, err = "";
      try { z = CN.zwdsSpan(CN.zwdsChart({ ct, gender: person.gender }), { fromYmd: ymd(t0), toYmd: ymd(t1), birthDate: person.date }); } catch (e) { err = e.message; }
      const note = `hour from ${clock} time; the decade and the year both turn at the lunar new year; four transformations in the order ${["祿", "權", "科", "忌"].map(gl).join(" ")}: which star, in which natal palace`;
      if (!z) add("zwds", { note: `${note}. Unavailable for this chart and span (${err}).` });
      else {
        const hua = (m) => m.map((x) => `${gl(x.kind)}: ${gl(x.star)}${x.palace ? " in " + gl(x.palace) : ""}`).join("; ");
        const end = (s) => s === null ? null : dayMs(s);
        const dec = z.decades.map((d) => d.gz ? { start: Math.max(dayMs(d.start), Math.min(birth, t0)), end: end(d.end), label: d.child ? `childhood limit before the first decade, nominal age ${d.age}, ${gl(d.gz)}: on natal ${gl(d.palace)}` : `decade ${gl(d.gz)}: its Life palace on natal ${gl(d.palace)}`, detail: hua(d.mutagen) }
                                              : { start: Math.max(dayMs(d.start), Math.min(birth, t0)), end: end(d.end), label: "no decade in effect", detail: "" });
        const yrs = z.years.map((y) => ({ start: Math.max(dayMs(y.start), Math.min(birth, t0)), end: end(y.end), label: `year ${gl(y.gz)}: its Life palace on natal ${gl(y.palace)}`, detail: hua(y.mutagen) }));
        add("zwds", { note, tracks: [{ name: "decade", continuous: true, segs: fromBirth(dec) }, { name: "year", continuous: true, yearly: true, segs: fromBirth(yrs) }] });
      }
    }
  }
  rows.sort((a, b) => ROW_KEYS.indexOf(a.key) - ROW_KEYS.indexOf(b.key));

  /* ---- handovers and clusters ---- */
  const handovers = handoversOf(rows, t0, t1, birth), clusters = clustersOf(handovers, opt);
  return { span: { from: opt.from, to: opt.to, t0, t1 }, birth,
    natal: { isDay: nat.isDay, asc: nat.asc, mc: nat.mc, points: targets, polar: !nat.cusps }, rows, handovers, clusters };
}

/* every boundary of every row in [t0, t1): a segment that takes over from the one before it, or an event.
   One entry per row and instant (to the second); the entries of one instant keep the order of the rows. */
function handoversOf(rows, t0, t1, birth) {
  const map = new Map(), order = rows.map((r) => r.key);
  const put = (row, t, label, yearly) => {
    if (!(t >= t0 && t < t1)) return;
    const k = row + "|" + Math.round(t / 1000);
    if (!map.has(k)) map.set(k, { t, row, yearly: true, labels: [] });
    const h = map.get(k); h.labels.push(label); if (!yearly) h.yearly = false;
  };
  for (const r of rows) {
    for (const tr of r.tracks) tr.segs.forEach((s) => {
      /* every start inside the span counts, also one on its very first instant (a 1 January birthday); the birth itself is no handover */
      if (s.start === null || s.start === birth) return;
      put(r.key, s.start, (tr.say ? tr.name + ": " : "") + s.label, !!(tr.yearly || r.yearly));
    });
    for (const e of r.events) put(r.key, e.t, e.label, !!r.yearly);
  }
  return [...map.values()].sort((a, b) => a.t - b.t || order.indexOf(a.row) - order.indexOf(b.row));
}
/* o: { clusterDays, clusterMin, clusterYearly } -> [{ start, end, rows, members }] (see the header) */
function clustersOf(handovers, o) {
  const H = handovers.filter((h) => o.clusterYearly || !h.yearly), W = o.clusterDays * DAY, out = [];
  for (let i = 0; i < H.length; ) {
    let j = i; while (j + 1 < H.length && H[j + 1].t - H[i].t <= W) j++;
    const rows = []; for (let k = i; k <= j; k++) if (!rows.includes(H[k].row)) rows.push(H[k].row);
    if (rows.length >= o.clusterMin) { out.push({ start: H[i].t, end: H[j].t, rows, members: H.slice(i, j + 1).map((h) => ({ t: h.t, row: h.row })) }); i = j + 1; }
    else i++;
  }
  return out;
}

/* ================= one wording for the command line and the page ================= */
/* every period and event of a row in one time-ordered list: [{ row, track, start, end (null for an event), event, label, detail }] */
function itemsOf(row) {
  const out = [];
  row.tracks.forEach((tr, ti) => { for (const s of tr.segs) out.push({ row: row.key, track: tr.name, order: ti, start: s.start, end: s.end, event: false, label: s.label, detail: s.detail }); });
  for (const e of row.events) out.push({ row: row.key, track: "", order: 99, start: e.t, end: null, event: true, label: e.label, detail: e.detail });
  const at = (x) => x.start === null ? -Infinity : x.start;
  return out.sort((a, b) => at(a) - at(b) || a.order - b.order || (a.label < b.label ? -1 : a.label > b.label ? 1 : 0));
}
const dateOf = (t) => t === null ? "…" : ymd(t);
const many = (row) => row.tracks.length + (row.events.length ? 1 : 0) > 1;
function rowLines(row) {
  const L = [`=== ${row.title} (${row.key})${row.note ? " — " + row.note : ""} ===`], tag = many(row);
  const items = itemsOf(row);
  if (!items.length) L.push("  nothing in this span");
  for (const x of items)
    L.push(`${x.event ? dateOf(x.start) + " ".repeat(13) : dateOf(x.start) + " → " + dateOf(x.end)}  ${tag && x.track ? "[" + x.track + "] " : ""}${x.label}${x.detail ? " — " + x.detail : ""}`);
  return L;
}
function clusterLine(c) {
  const by = c.rows.map((k) => `${k} ${c.members.filter((m) => m.row === k).map((m) => ymd(m.t).slice(5)).filter((d, i, a) => a.indexOf(d) === i).join(" ")}`);
  return `${ymd(c.start)} → ${ymd(c.end)}  ${c.rows.length} rows: ${by.join(", ")}`;
}
/* the whole printout. res: build()'s; o: the options it was built with; head: the command's own first line (the chart as typed) */
function toText(res, o, head) {
  const X = XB(), fmt = X.fmtSignDegMin, L = [];
  L.push(`seidan technique board · ${res.span.from} to ${res.span.to}${head ? " · " + head : ""}`);
  L.push("Facts only: periods, lords, handover dates, exact hits. No verdicts, no scores. Dates are UT calendar days; a period runs from its first date up to its second.");
  L.push(`Natal points (${res.natal.isDay ? "diurnal" : "nocturnal"} chart): ${res.natal.points.map((p) => `${p.body} ${fmt(p.lon)}`).join(" · ")}`);
  for (const r of res.rows) { L.push(""); L.push(...rowLines(r)); }
  L.push("", `=== HANDOVERS — every boundary date of every row, ${res.handovers.length} in all ===`);
  for (const h of res.handovers) L.push(`${ymd(h.t)}  ${h.row.padEnd(8)} ${h.labels.join("; ")}`);
  L.push("", `=== CLUSTERS — boundaries of ${o.clusterMin} or more different rows within ${o.clusterDays} days${o.clusterYearly ? "" : "; the once-a-year turnovers (birthday, 立春, lunar new year) are not counted"} ===`);
  if (!res.clusters.length) L.push("  none");
  for (const c of res.clusters) L.push(clusterLine(c));
  return L.join("\n");
}
const csvCell = (s) => /[",\n]/.test(String(s)) ? `"${String(s).replace(/"/g, '""')}"` : String(s);
/* one flat table: row,start,end,label,detail. Events have no end; clusters close the table as row "cluster". */
function toCsv(res) {
  const L = ["row,start,end,label,detail"];
  for (const r of res.rows) for (const x of itemsOf(r))
    L.push([r.key, x.start === null ? "" : ymd(x.start), x.end === null ? "" : ymd(x.end), csvCell((x.track && many(r) ? `[${x.track}] ` : "") + x.label), csvCell(x.detail)].join(","));
  for (const c of res.clusters) L.push(["cluster", ymd(c.start), ymd(c.end), csvCell(c.rows.join(" ")), csvCell(c.members.map((m) => `${ymd(m.t)} ${m.row}`).join("; "))].join(","));
  return L.join("\n") + "\n";
}

const API = { DAY, YEAR, TROP, ROWS, ROW_KEYS, ROW_ALIAS, dailyLons, dailyCrossings, groupByGap, dailyStations, eclipsesBetween,
  obliqueAscension, circumambulation, boundStays, bisect, signStays, build, handoversOf, clustersOf, itemsOf, rowLines, clusterLine, toText, toCsv };
if (IS_NODE) module.exports = API; else window.SeidanBoard = API;
})();
