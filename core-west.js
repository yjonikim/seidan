/* seidan core-west.js — the Western core and the timing layer, one copy for chart.js (Node), the site
   (browser, global SeidanWest), synastry.js and tree.js.

   Every function is pure: plain inputs in, plain data out (numbers, strings, arrays, objects). No DOM,
   no console, no process. The astronomy library is passed in as `A` (astronomy-engine in Node,
   window.Astronomy in the browser); extras.js is looked up when a function that needs it is called, so
   script order in the page does not matter. Callers keep argument parsing, text layout and rendering.

   CONVENTIONS (unchanged from the two copies this file replaces)
   - Positions: geocentric apparent ecliptic longitude of date. Retrograde = longitude an hour later is
     smaller (never for the Sun and Moon).
   - Angles: RAMC from apparent sidereal time, true obliquity of date (mean + nutation). The Ascendant
     is the rising point, always 0-180 deg ahead of the MC, also inside the polar circles.
   - Houses: whole sign from the Ascendant's sign; Placidus by semi-arc iteration; inside the polar
     circles Placidus is undefined (null) and Porphyry cusps (extras.js) stand in.
   - Sect: diurnal when the Sun's ecliptic point is above the horizon (geometric test).
   - Dignities: domicile, exaltation, Dorothean triplicities, Egyptian bounds, Chaldean faces.
   - Natal aspects: Ptolemaic, per-planet orbs (ORB), in aspect within the mean of the two orbs; angles
     take half the planet's orb and no applying/separating tag; outer x outer skipped.
   - Solar phase: cazimi within 17', combust within 8 deg 30', under the beams within 15 deg. Hermetic
     lots follow Paulus and reverse by night. Planetary hours are unequal hours from true sunrise and
     sunset at the birthplace, the day counted from the last sunrise at or before birth.
   - Transits: positions at 12:00 UT of the date, 3 deg orb to the natal planets.
   - Timing: age in 365.2422-day years; secondary progressions day-for-year; solar arc = progressed Sun
     minus natal Sun, applied to planets and (extras.js) to the angles; directed hits within 1 deg.
     Firdaria and the progressed angles come from extras.js. */
(function () {
"use strict";
const IS_NODE = typeof module !== "undefined" && !!module.exports;
const XB = () => IS_NODE ? require("./extras.js") : window.SeidanExtras;   /* resolved at call time */

const D2R = Math.PI / 180, R2D = 180 / Math.PI;
const SIGNS = ["Aries","Taurus","Gemini","Cancer","Leo","Virgo",
               "Libra","Scorpio","Sagittarius","Capricorn","Aquarius","Pisces"];
const BODIES = ["Sun","Moon","Mercury","Venus","Mars","Jupiter","Saturn","Uranus","Neptune","Pluto"];
const PLANETS7 = ["Sun","Moon","Mercury","Venus","Mars","Jupiter","Saturn"];

/* ---- time ---- */
function utDate(p) {                /* p: { date "YYYY-MM-DD", time "HH:MM", clockoff hours } -> Date (the birth instant) */
  const [y, m, d] = p.date.split("-").map(Number);
  const [hh, mm] = p.time.split(":").map(Number);
  return new Date(Date.UTC(y, m - 1, d, hh, mm) - p.clockoff * 3600e3);
}

/* ---- positions and angles ---- */
function bodyLon(A, name, t) {
  if (name === "Sun") return A.SunPosition(t).elon;
  if (name === "Moon") return A.EclipticGeoMoon(t).lon;
  return A.Ecliptic(A.GeoVector(A.Body[name], t, true)).elon;
}
/* true obliquity of the ecliptic of date (mean + nutation), radians, as the Swiss Ephemeris uses for the angles */
const obliquity = (A, t) => A.e_tilt(A.MakeTime(t)).tobl * D2R;
function anglesFrom(ramc, lat, eps) {   /* ramc, lat in degrees, eps in radians -> { asc, mc } in degrees */
  const mc = ((Math.atan2(Math.sin(ramc * D2R), Math.cos(ramc * D2R) * Math.cos(eps)) * R2D) + 360) % 360;
  let asc = ((Math.atan2(Math.cos(ramc * D2R),
    -(Math.sin(ramc * D2R) * Math.cos(eps) + Math.tan(lat * D2R) * Math.sin(eps))) * R2D) + 360) % 360;
  /* Inside the polar circles the formula above returns the setting (western) point for part of
     the day; the Ascendant is the rising one, which always lies 0-180 deg ahead of the MC (the
     Swiss Ephemeris rule). Never triggers below the polar circle. */
  if ((asc - mc + 360) % 360 > 180) asc = (asc + 180) % 360;
  return { asc, mc };
}
function angles(A, ut, lat, lon) {      /* -> { gast (hours), ramc (deg), eps (rad), asc, mc } */
  const gast = A.SiderealTime(ut);
  const ramc = (((gast + lon / 15) * 15) % 360 + 360) % 360;
  const eps = obliquity(A, ut);
  const { asc, mc } = anglesFrom(ramc, lat, eps);
  return { gast, ramc, eps, asc, mc };
}

/* ---- Placidus cusps (iterative semi-arc); eps in radians; -> array index 1..12, or null ---- */
function placidusCusps(ramc, lat, eps, asc, mc) {
  /* inside the polar circle the semi-arc iteration does not converge (and some degrees never
     rise), so Placidus is undefined there, as in the Swiss Ephemeris */
  if (Math.abs(lat) >= 90 - eps * R2D) return null;
  const raToEcl = (ra) => ((Math.atan2(Math.sin(ra * D2R), Math.cos(ra * D2R) * Math.cos(eps)) * R2D) + 360) % 360;
  function iter(offset, diurnal, frac) {
    let ra = ramc + offset;
    for (let i = 0; i < 40; i++) {
      const dec = Math.atan(Math.tan(eps) * Math.sin(ra * D2R));
      const x = Math.tan(lat * D2R) * Math.tan(dec);
      if (Math.abs(x) > 1) return null;
      const ad = Math.asin(x) * R2D;
      const sa = diurnal ? 90 + ad : 90 - ad;
      ra = diurnal ? ramc + sa * frac : ramc + 180 - sa * frac;
    }
    return raToEcl(ra);
  }
  const c11 = iter(30, true, 1 / 3), c12 = iter(60, true, 2 / 3);
  const c2 = iter(120, false, 2 / 3), c3 = iter(150, false, 1 / 3);
  if ([c11, c12, c2, c3].some(c => c === null)) return null;
  const cusps = new Array(13);
  cusps[1] = asc; cusps[2] = c2; cusps[3] = c3; cusps[4] = (mc + 180) % 360;
  cusps[5] = (c11 + 180) % 360; cusps[6] = (c12 + 180) % 360;
  cusps[7] = (asc + 180) % 360; cusps[8] = (c2 + 180) % 360;
  cusps[9] = (c3 + 180) % 360; cusps[10] = mc; cusps[11] = c11; cusps[12] = c12;
  return cusps;
}
function placidusHouse(cusps, L) {
  for (let h = 1; h <= 12; h++) {
    const a = cusps[h], b = cusps[h === 12 ? 1 : h + 1];
    const span = (b - a + 360) % 360, off = (L - a + 360) % 360;
    if (off < span) return h;
  }
  return 0;
}
const wholeSignHouse = (L, asc) => ((Math.floor(L / 30) - Math.floor(asc / 30) + 12) % 12) + 1;

/* Sect: is the Sun's ecliptic point above the horizon? (Same answer as "Sun in the half from the
   Descendant through the MC to the Ascendant" everywhere below the polar circles, but that
   half-circle test breaks inside them, where the ecliptic's rising point can move backwards.) */
function isDayChart(sunLon, ramc, lat, eps) {
  const l = sunLon * D2R, ra = Math.atan2(Math.sin(l) * Math.cos(eps), Math.cos(l)) * R2D,
    dec = Math.asin(Math.sin(eps) * Math.sin(l)), H = (ramc - ra) * D2R;
  return Math.sin(lat * D2R) * Math.sin(dec) + Math.cos(lat * D2R) * Math.cos(dec) * Math.cos(H) > 0;
}

/* one planet row: longitude now and an hour on (for applying and separating), and the retrograde flag: which way the planet moves
   at the moment itself, taken over the hour around it (until 2026-12-26 over the hour to come: half an hour early at a station) */
function bodyRow(A, b, ut) {
  const L = bodyLon(A, b, ut);
  const L2 = bodyLon(A, b, new Date(ut.getTime() + 3600e3));
  const near = (dt) => bodyLon(A, b, new Date(ut.getTime() + dt));
  const rx = b !== "Sun" && b !== "Moon" && (((near(1800e3) - near(-1800e3) + 540) % 360) - 180) < 0;
  return { body: b, lon: L, lon2: L2, rx };
}

/* The natal figure. o: { ut (Date), lat, lon, noPlacidus? } -> { rows, asc, mc, gast, ramc, eps (radians),
   ascSign, cusps (Placidus, or null), porphyry (cusps when Placidus is null, else null), isDay }.
   rows: [{ body, lon, lon2, rx, house (whole sign), ph (Placidus house, or o.noPlacidus when undefined),
   po (Porphyry house, or null) }] in BODIES order. */
function natal(A, o) {
  const X = XB(), { gast, ramc, eps, asc, mc } = angles(A, o.ut, o.lat, o.lon);
  const ascSign = Math.floor(asc / 30);
  const cusps = placidusCusps(ramc, o.lat, eps, asc, mc);
  /* Placidus undefined (polar circles only): Porphyry cusps stand in as the quadrant system (extras.js) */
  const porphyry = cusps ? null : X.porphyryCusps(asc, mc);
  const none = "noPlacidus" in o ? o.noPlacidus : null;
  const rows = BODIES.map((b) => {
    const r = bodyRow(A, b, o.ut);
    r.house = ((Math.floor(r.lon / 30) - ascSign + 12) % 12) + 1;
    r.ph = cusps ? placidusHouse(cusps, r.lon) : none;
    r.po = porphyry ? X.cuspHouse(porphyry, r.lon) : null;
    return r;
  });
  const isDay = isDayChart(rows[0].lon, ramc, o.lat, eps);
  return { rows, asc, mc, gast, ramc, eps, ascSign, cusps, porphyry, isDay };
}

/* ---- dignities / sect / lots / profection ---- */
const DOMICILE = ["Mars","Venus","Mercury","Moon","Sun","Mercury","Venus","Mars","Jupiter","Saturn","Saturn","Jupiter"];
const EXALT = { Sun:0, Moon:1, Mercury:5, Venus:11, Mars:9, Jupiter:3, Saturn:6 };
const TRIP = { /* element: [day, night, participating] (Dorothean) */
  fire:["Sun","Jupiter","Saturn"], earth:["Venus","Moon","Mars"],
  air:["Saturn","Mercury","Jupiter"], water:["Venus","Mars","Moon"] };
const ELEM = ["fire","earth","air","water"];
const BOUNDS = [ /* Egyptian: [planet, endDeg] per sign */
  [["Jupiter",6],["Venus",12],["Mercury",20],["Mars",25],["Saturn",30]],
  [["Venus",8],["Mercury",14],["Jupiter",22],["Saturn",27],["Mars",30]],
  [["Mercury",6],["Jupiter",12],["Venus",17],["Mars",24],["Saturn",30]],
  [["Mars",7],["Venus",13],["Mercury",19],["Jupiter",26],["Saturn",30]],
  [["Jupiter",6],["Venus",11],["Saturn",18],["Mercury",24],["Mars",30]],
  [["Mercury",7],["Venus",17],["Jupiter",21],["Mars",28],["Saturn",30]],
  [["Saturn",6],["Mercury",14],["Jupiter",21],["Venus",28],["Mars",30]],
  [["Mars",7],["Venus",11],["Mercury",19],["Jupiter",24],["Saturn",30]],
  [["Jupiter",12],["Venus",17],["Mercury",21],["Saturn",26],["Mars",30]],
  [["Mercury",7],["Jupiter",14],["Venus",22],["Saturn",26],["Mars",30]],
  [["Mercury",7],["Venus",13],["Jupiter",20],["Mars",25],["Saturn",30]],
  [["Venus",12],["Jupiter",16],["Mercury",19],["Mars",28],["Saturn",30]],
];
const CHALDEAN = ["Mars","Sun","Venus","Mercury","Moon","Saturn","Jupiter"];
const boundLord = (L) => { const s = Math.floor(L/30), dg = L - s*30;
  for (const [pl, end] of BOUNDS[s]) if (dg < end) return pl; return BOUNDS[s][4][0]; };
const faceLord = (L) => CHALDEAN[(Math.floor(L/30)*3 + Math.floor((L%30)/10)) % 7];

/* -> one entry per classical planet in rows order: { body, tags (dignity names, possibly empty =
   peregrine; the participating triplicity lord is tagged "triplicity(part)"), bound, face, sect } */
function dignities(rows, isDay) {
  const out = [];
  for (const r of rows) {
    if (!(r.body in EXALT) && DOMICILE.indexOf(r.body) < 0) continue;
    const sign = Math.floor(r.lon / 30), dl = [];
    if (DOMICILE[sign] === r.body) dl.push("domicile");
    if (EXALT[r.body] === sign) dl.push("exaltation");
    if (DOMICILE[(sign+6)%12] === r.body) dl.push("detriment");
    if (EXALT[r.body] === (sign+6)%12) dl.push("fall");
    const t = TRIP[ELEM[sign % 4]];
    if ((isDay ? t[0] : t[1]) === r.body) dl.push("triplicity");
    else if (t[2] === r.body) dl.push("triplicity(part)");
    const bl = boundLord(r.lon), fl = faceLord(r.lon);
    if (bl === r.body) dl.push("own bound");
    if (fl === r.body) dl.push("own face");
    let sect = "";
    if (["Sun","Jupiter","Saturn"].includes(r.body)) sect = isDay ? "of sect" : "out of sect";
    if (["Moon","Venus","Mars"].includes(r.body)) sect = isDay ? "out of sect" : "of sect";
    out.push({ body: r.body, tags: dl, bound: bl, face: fl, sect });
  }
  return out;
}
function lots(asc, sunLon, moonLon, isDay) {   /* -> { fortune, spirit } */
  const fortune = ((isDay ? asc + moonLon - sunLon : asc + sunLon - moonLon) % 360 + 360) % 360;
  const spirit = ((isDay ? asc + sunLon - moonLon : asc + moonLon - sunLon) % 360 + 360) % 360;
  return { fortune, spirit };
}
/* Annual profection from the Ascendant. birth, asof: { y, m, d } calendar dates (the caller decides
   which calendar day "as of" is). A chart not yet born gets the first year: age 0, unborn true. */
function profection(asc, birth, asof) {
  let age = asof.y - birth.y;
  if (asof.m < birth.m || (asof.m === birth.m && asof.d < birth.d)) age--;
  const unborn = age < 0;
  if (unborn) age = 0;
  const profSign = (Math.floor(asc/30) + (age % 12)) % 12;
  return { age, unborn, profSign, lord: DOMICILE[profSign] };
}

/* ---- natal aspects: Ptolemaic, traditional orbs, applying/separating ----
   Each planet carries its own orb; two planets are in aspect when the distance
   from exact is within the mean of their two orbs (the sum of the moieties).
   Angles take half the planet's orb and get no applying/separating tag (they
   move by the day's rotation, not along the zodiac). Outer×outer is skipped. */
const ORB = { Sun: 15, Moon: 12, Mercury: 7, Venus: 7, Mars: 8, Jupiter: 9, Saturn: 9, Uranus: 5, Neptune: 5, Pluto: 5 };
function natalAspects(rows, asc, mc) {
  const ASPS = [[0, "conjunct"], [60, "sextile"], [90, "square"], [120, "trine"], [180, "opposite"]];
  const OUT = ["Uranus", "Neptune", "Pluto"], sepOf = (a, b) => Math.abs(((a - b + 540) % 360) - 180), res = [];
  const pts = rows.concat([{ body: "Asc", lon: asc, angle: true }, { body: "MC", lon: mc, angle: true }]);
  for (let i = 0; i < pts.length; i++) for (let k = i + 1; k < pts.length; k++) {
    const a = pts[i], b = pts[k];
    if ((a.angle && b.angle) || (OUT.includes(a.body) && OUT.includes(b.body))) continue;
    const allow = a.angle ? ORB[b.body] / 2 : b.angle ? ORB[a.body] / 2 : (ORB[a.body] + ORB[b.body]) / 2;
    const s = sepOf(a.lon, b.lon);
    for (const [ang, name] of ASPS) {
      const o = Math.abs(s - ang); if (o > allow) continue;
      let motion = "";
      /* direction of the orb's change right now, from each body's speed (an hour's motion). Comparing
         the orb an hour later called a Moon aspect "separating" when it perfects within the hour. */
      if (!a.angle && !b.angle) {
        const w = (x) => ((x + 540) % 360) - 180, rel = w(a.lon - b.lon);
        const dOrb = Math.sign(rel) * (w(a.lon2 - a.lon) - w(b.lon2 - b.lon)) * Math.sign(s - ang);
        motion = dOrb < 0 ? "applying" : "separating";
      }
      const signGap = (Math.floor(b.lon / 30) - Math.floor(a.lon / 30) + 12) % 12;
      const inSign = [ang / 30, 12 - ang / 30].includes(signGap) || (ang === 0 && signGap === 0);
      res.push({ a: a.body, b: b.body, name, orb: o, allow, motion, outOfSign: !inSign });
      break;
    }
  }
  return res.sort((x, y) => x.orb - y.orb);
}
/* the wheel's aspect lines: planet pairs (row indices i < j) within the drawing orbs, sextile 4, others 7 */
function wheelAspects(rows) {
  const WHEEL = [[60, 4], [90, 7], [120, 7], [180, 7]], res = [];
  for (let i = 0; i < rows.length; i++) for (let j = i + 1; j < rows.length; j++) {
    const d = Math.abs(((rows[i].lon - rows[j].lon + 540) % 360) - 180);
    for (const [ang, orb] of WHEEL) if (Math.abs(d - ang) <= orb) res.push({ i, j, ang });
  }
  return res;
}

/* an orb as degrees and whole minutes, minutes truncated: 2.999 -> 2°59′ */
const orbDegMin = (x) => XB().fmtDegMin(x);   /* the shared truncating formatter in extras.js */

/* ---- traditional extras: solar phase, Hermetic lots, planetary day/hour, prenatal syzygy, Behenian stars ----
   Solar phase: cazimi within 17′ of the Sun, combust within 8°30′, under the beams within 15°;
   oriental = rises before the Sun. Lots follow Paulus (reversed by night). Planetary hours are
   unequal hours from true sunrise/sunset at the birthplace. Stars and the Arabic mansion come
   from extras.js (stars computed for the date, 1° orb). */
function solarPhases(rows) {        /* -> [{ body, tag, side, elong }] for Moon..Saturn */
  const n360 = (x) => ((x % 360) + 360) % 360, sepOf = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
  const lon = {}; for (const r of rows) lon[r.body] = r.lon;
  const ph = [];
  for (const b of ["Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn"]) {
    const e = sepOf(lon[b], lon.Sun);
    const tag = e <= 17 / 60 ? "CAZIMI" : e <= 8.5 ? "combust" : e <= 15 ? "under the beams" : "free of the beams";
    const side = b === "Moon" ? (n360(lon.Moon - lon.Sun) < 180 ? "waxing" : "waning") : (n360(lon.Sun - lon[b]) < 180 ? "oriental" : "occidental");
    ph.push({ body: b, tag, side, elong: e });
  }
  return ph;
}
function hermeticLots(o) {          /* o: { rows, asc, isDay, fortune, spirit } -> [[name, longitude]] (Paulus) */
  const n360 = (x) => ((x % 360) + 360) % 360;
  const lon = {}; for (const r of o.rows) lon[r.body] = r.lon;
  const lot = (plus, minus) => n360(o.isDay ? o.asc + plus - minus : o.asc + minus - plus);
  return [["Eros", lot(lon.Venus, o.spirit)], ["Necessity", lot(o.fortune, lon.Mercury)], ["Courage", lot(o.fortune, lon.Mars)],
          ["Victory", lot(lon.Jupiter, o.spirit)], ["Nemesis", lot(o.fortune, lon.Saturn)]];
}
/* o: { ut, lat, lon, clockoff } -> { day, hour (rulers), idx (0-23 from sunrise), isDayHour, number (1-12), minutes },
   or null where no sunrise/sunset brackets the birth */
function planetaryHour(A, o) {
  try {
    const obs = new A.Observer(o.lat, o.lon, 0), t = o.ut.getTime();
    /* the last sunrise at or before birth (searching backward). Searching forward from t - 24h
       missed it when sunrise drifts earlier day to day (birth in the first minute or two after
       sunrise got the previous day's ruler) and near the polar day/night (sunrise after birth). */
    const rise = A.SearchRiseSet(A.Body.Sun, obs, +1, o.ut, -2).date;
    const set = XB().nextSunCrossing(A, obs, -1, rise).date;   /* extras.js: right for the shortest polar days and nights too */
    let idx, len;
    if (t < set.getTime()) { len = (set - rise) / 12; idx = Math.floor((t - rise) / len); }
    else { const next = XB().nextSunCrossing(A, obs, +1, set).date; len = (next - set) / 12; idx = 12 + Math.floor((t - set) / len); }
    /* near the polar circles the "last sunrise" can fall after the birth or the day can be zero-length: no hour to give */
    if (!(len > 0) || !(idx >= 0 && idx < 24)) throw new Error("no sunrise/sunset bracketing the birth");
    const wd = new Date(rise.getTime() + o.clockoff * 3600e3).getUTCDay();
    const DAYR = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn"], CH = ["Saturn", "Jupiter", "Mars", "Sun", "Venus", "Mercury", "Moon"];
    const hourR = CH[(CH.indexOf(DAYR[wd]) + idx) % 7];
    return { day: DAYR[wd], hour: hourR, idx, isDayHour: idx < 12, number: (idx % 12) + 1, minutes: Math.round(len / 60000) };
  } catch (e) { return null; }
}
/* the last instant at which the Sun and Moon this file prints stood 0 or 180 degrees apart. Not the library's own phase search:
   it leaves the aberration of light out of the Sun's place and lands about 40 seconds late (TORTURE-WEST.md, W3). */
function prenatalSyzygy(A, ut) {    /* -> { isNew, moonLon, daysBefore }, or null when the search fails */
  try {
    const n360 = (x) => ((x % 360) + 360) % 360, RATE = 12.19 / 864e5, el = (t) => n360(bodyLon(A, "Moon", new Date(t)) - bodyLon(A, "Sun", new Date(t)));   /* degrees a ms the Moon gains on the Sun, on average */
    const gone = el(ut.getTime()), isNew = gone < 180, target = isNew ? 0 : 180;
    let t = ut.getTime() - (gone - target) / RATE;
    for (let i = 0; i < 12; i++) { const step = (((el(t) - target + 540) % 360) - 180) / RATE; t -= step; if (Math.abs(step) < 5) break; }
    t = Math.min(t, ut.getTime());
    return { isNew, moonLon: bodyLon(A, "Moon", new Date(t)), daysBefore: (ut.getTime() - t) / 864e5 };
  } catch (e) { return null; }
}
/* o: { rows, asc, mc, isDay, fortune, spirit, ut, lat, lon, clockoff } -> the data behind the block */
function tradData(A, o) {
  const X = XB(), moon = o.rows.find(r => r.body === "Moon").lon;
  return { phases: solarPhases(o.rows), lots: hermeticLots(o), hour: planetaryHour(A, o), syzygy: prenatalSyzygy(A, o.ut),
    /* Behenian stars and the Arabic mansion of the Moon (extras.js, already text lines) */
    stars: X.behenian(A, { ut: o.ut, pts: o.rows.map(r => [r.body, r.lon]).concat([["Asc", o.asc], ["MC", o.mc]]) }),
    mansion: X.mansionLine(moon) };
}
/* the block as text lines, worded identically for the CLI and the site; fmt: longitude -> text (the caller's) */
function tradLines(d, fmt) {
  const L = [];
  L.push("Solar phase: " + d.phases.map(p => `${p.body} ${p.tag}, ${p.side} (${orbDegMin(p.elong)} from Sun)`).join("; "));
  L.push("Hermetic lots (Paulus): " + d.lots.map(([n, x]) => `${n} ${fmt(x)}`).join(" · "));
  const h = d.hour;
  if (h) L.push(`Planetary day: ${h.day} · planetary hour: ${h.hour} (${h.isDayHour ? "day" : "night"} hour ${h.number} of 12, each ${h.minutes} min; day counted from sunrise)`);
  else L.push("Planetary hour: unavailable at this latitude/date (no sunrise or sunset)");
  const s = d.syzygy;
  if (s) L.push(`Prenatal syzygy: ${s.isNew ? "New Moon (conjunction)" : "Full Moon (opposition)"} with the Moon at ${fmt(s.moonLon)}, ${s.daysBefore.toFixed(1)} days before birth`);
  L.push(...d.stars);
  L.push(...d.mansion);
  return L;
}
const tradExtras = (A, o) => tradLines(tradData(A, o), o.fmt);

/* ---- transits and directions ---- */
const ASPECTS5 = [[0,"conj"],[60,"sextile"],[90,"square"],[120,"trine"],[180,"opposition"]];
/* every mover x target pair within orb of a Ptolemaic aspect -> [{ t, n, ang, nm, orb }] (unsorted) */
function aspectHits(movers, targets, orb) {
  const hits = [];
  for (const t of movers) for (const n of targets) {
    const dd = Math.abs(((t.lon - n.lon + 540) % 360) - 180);
    for (const [ang, nm] of ASPECTS5) if (Math.abs(dd - ang) <= orb)
      hits.push({ t: t.body, n: n.body, ang, nm, orb: Math.abs(dd - ang) });
  }
  return hits;
}
/* transits at 12:00 UT of dateStr ("YYYY-MM-DD") to the natal rows, 3° orb, tightest first */
function transits(A, dateStr, natalRows) {
  const td = new Date(dateStr + "T12:00:00Z");
  const rows = BODIES.map(b => ({ body: b, lon: bodyLon(A, b, td) }));
  const hits = aspectHits(rows, natalRows, 3);
  hits.sort((a, b) => a.orb - b.orb);
  return { rows, hits, dateStr };
}

/* ---- timing: firdaria / progressions / solar arc ----
   o: { ut, asof (Dates), rows, asc, mc, ramc, lat, eps (radians), isDay, firdOpt }
   -> { ageY, unborn: true } for a chart born after the as-of date (nothing to direct yet), else
      { ageY, unborn: false, f (extras.firdariaAt), fLabel, prog, arc, pAngles, sa, hits: [{ tag, t, n, ang, nm, orb }] } */
const ageYears = (ut, asof) => (asof - ut) / (365.2422 * 864e5);
function timing(A, o) {
  const X = XB(), ageY = ageYears(o.ut, o.asof);
  if (ageY < 0) return { ageY, unborn: true };
  const f = X.firdariaAt(o.isDay, ageY, o.firdOpt);   /* extras.js */
  const pd = new Date(o.ut.getTime() + ageY * 864e5);
  const prog = PLANETS7.map(b => ({ body: b, lon: bodyLon(A, b, pd) }));
  const arc = ((prog[0].lon - o.rows[0].lon) % 360 + 360) % 360;
  /* progressed angles (extras.js): solar-arc MC with the Ascendant rising under it, then Naibod in RA as the alternative */
  const pAngles = X.progressedAngleRows({ mc: o.mc, ramc: o.ramc, lat: o.lat, eps: o.eps * R2D, arc, years: ageY });
  const targets = o.rows.concat([{ body: "Asc", lon: o.asc }, { body: "MC", lon: o.mc }]);
  const sa = o.rows.map(r => ({ body: r.body, lon: (r.lon + arc) % 360 })).concat(X.directedAngles({ asc: o.asc, mc: o.mc, arc }));   /* the angles are directed too */
  const tagged = (movers, tag) => aspectHits(movers, targets, 1).map(h => Object.assign({ tag }, h));
  const hits = tagged(prog, "prog").concat(tagged(sa, "SA"));
  hits.sort((x, y) => x.orb - y.orb);
  return { ageY, unborn: false, f, fLabel: X.firdariaLabel(o.isDay, o.firdOpt), prog, arc, pAngles, sa, hits };
}
/* the calendar month an age falls in, "YYYY.MM" (firdaria period boundaries) */
function ageYm(ut, years) {
  const dd = new Date(ut.getTime() + years * 365.2422 * 864e5);
  return `${dd.getUTCFullYear()}.${String(dd.getUTCMonth() + 1).padStart(2, "0")}`;
}

const API = { SIGNS, BODIES, PLANETS7, D2R, R2D,
  utDate, bodyLon, obliquity, anglesFrom, angles, placidusCusps, placidusHouse, wholeSignHouse, isDayChart, bodyRow, natal,
  DOMICILE, EXALT, TRIP, ELEM, BOUNDS, CHALDEAN, boundLord, faceLord, dignities, lots, profection,
  ORB, natalAspects, wheelAspects, orbDegMin,
  solarPhases, hermeticLots, planetaryHour, prenatalSyzygy, tradData, tradLines, tradExtras,
  ASPECTS5, aspectHits, transits, ageYears, timing, ageYm };
if (IS_NODE) module.exports = API; else window.SeidanWest = API;
})();
