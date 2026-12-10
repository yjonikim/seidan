#!/usr/bin/env node
/* seidan chart.js — CLI twin of the deployed site. Same engines, same math.
   Usage:
     npm install lunar-javascript iztro astronomy-engine
     node chart.js DATE TIME CLOCK_UTC_OFFSET STD_OFFSET LAT LON GENDER [--std-time] [--full] [--gloss] [--fly [YYYY-MM-DD]] [--transit YYYY-MM-DD] [--only LIST] [--asof YYYY-MM-DD] [--return YEAR] [--mansion N [--days D] [--tz OFFSET]] [--firdaria equal|proportional] [--firdaria-nodes middle|end]
   Example (Joni):
     node chart.js 1988-08-18 20:44 +10 +9 37.566 126.978 female
   Notes: CLOCK offset includes DST if in effect; STD is the zone's normal
   offset (decimal hours or H:MM, e.g. +5.5 or +5:30). Arguments are checked by
   cliargs.js: dates 1583-2999, unknown or repeated options and bad values stop
   with a one-line error. A bare --fly means the --asof date, else today. BaZi/ZWDS hour uses true solar time unless --std-time is passed.
   Jyotish (Lahiri sidereal) prints by default; --full also expands all
   vimshottari antardashas (not just the current mahadasha's).
   --gloss — print an English gloss beside every Chinese term in the BaZi and ZWDS sections
   (pillars, ten gods, hidden stems, 神煞, luck pillars, palaces, stars, 四化, flying table), from the
   same dictionary the site's "EN glosses" toggle uses (extras.js GLOSS). Off by default; without
   it the output is unchanged. The ZWDS board marks the Life palace ◀◀ and the Body palace ◀身.
   --only west,bazi,zwds,jyotish,timing — print only the listed disciplines
   (comma-separated, any subset; aliases: western=west, vedic=jyotish).
   Omit --only to print everything, as before. --fly implies zwds;
   --transit always prints when given. All math still runs identically —
   --only gates output only, never computation.
   --asof YYYY-MM-DD — compute the "today" layers (profection age, BaZi
   today's pillars, Sadhe Sati, vimshottari current-markers, firdaria/
   progressions/solar arc) at that date instead of now. Natal math is
   unaffected; omit --asof for identical output to previous builds.
   Western also lists natal aspects (traditional per-planet orbs, applying/
   separating); Jyotish also prints a varga table (D1 D2 D3 D4 D7 D9 D10 D12 D30; --full adds D16 D20 D24 D27 D40 D45 D60
   and the Shodashavarga Vimsopaka bala).
   --karakas 7|8 — chara karaka scheme: 7 (default, Sun..Saturn) or 8 (adds Rahu and Pitrikaraka).
   --av jhora|alt — which printing of the Moon/Venus ashtakavarga tables to use
   (default jhora, the Jagannatha Hora set; see the extras.js header).
   Jyotish also prints Shadbala (shadbala.js, validated against onlinejyotish.com);
   --full adds the sub-parts. --sb a,b,... switches conventions: double, raman-values,
   modern-mean, declination, raman-war, degree-moola, equal-hora (see the shadbala.js header).
   --firdaria equal|proportional — firdaria sub-periods: proportional (default, major x sub-lord's
   years / 70) or equal (seven equal parts, the medieval standard).
   --firdaria-nodes middle|end — night charts only: the node periods after Mars (middle, default)
   or closing the cycle at ages 70-75 (end). See the extras.js header for both.
   The timing section also prints the progressed MC and Ascendant (solar arc in longitude, with
   Naibod in right ascension as a labelled alternative) and directs the angles by solar arc.
   Inside the polar circles Placidus is undefined; Porphyry cusps and house numbers ("Po") print instead.
   --mansion N — when the Moon is in Arabic mansion N (tropical, 28 equal parts)
   over the next --days (default 60) from today or --asof; times in UT unless
   --tz OFFSET (hours, e.g. --tz -5) is given. Always prints when given.
   --return YEAR — solar return for that year, cast for the birthplace; always
   prints when given. extras.js (shared with the site) supplies zodiacal
   releasing and the profection table (timing section), the BaZi extras, the
   chara karakas and the solar return; its header documents the conventions. */
"use strict";
const X = require("./extras.js");
const A = require("astronomy-engine");
const { Solar } = require("lunar-javascript");
const { astro } = require("iztro");

/* ---- argument parsing: every bad input ends in one line on stderr and exit 1, before any output ---- */
const USAGE = "Usage: node chart.js DATE TIME CLOCK_OFF STD_OFF LAT LON male|female [--std-time] [--full] [--gloss] [--fly [YYYY-MM-DD]] [--transit YYYY-MM-DD] [--only west,bazi,zwds,jyotish,timing] [--asof YYYY-MM-DD] [--return YEAR] [--mansion N [--days D] [--tz OFFSET]] [--av jhora|alt] [--sb double,raman-values,...] [--firdaria equal|proportional] [--firdaria-nodes middle|end] [--karakas 7|8]";
const die = (msg) => { console.error(msg); process.exit(1); };
const KNOWN_SB = { double: ["double", true], "raman-values": ["sapta", "raman"], "modern-mean": ["mean", "modern"], declination: ["ayana", "declination"],
                   "raman-war": ["yuddha", "raman"], "degree-moola": ["moola", "degrees"], "equal-hora": ["hora", "equal"] };
const NEEDS = {                       /* option -> message when its value is missing or bad */
  "--fly": "--fly takes an optional date, e.g. --fly 2026-12-25 (bare --fly = today, or the --asof date)",
  "--return": "--return needs a year, e.g. --return 2027",
  "--mansion": "--mansion needs a number 1-28, e.g. --mansion 3",
  "--days": "--days needs a number of days from 1 to 3660, e.g. --days 90",
  "--tz": "--tz needs a UTC offset in hours from -12 to +14, e.g. --tz -5 or --tz +5:30",
  "--transit": "--transit needs a date, e.g. --transit 2026-12-25",
  "--asof": "--asof needs a date, e.g. --asof 2020-12-21",
  "--only": "--only needs a comma-separated list, e.g. --only bazi,zwds",
  "--av": "--av takes jhora (default) or alt",
  "--firdaria": "--firdaria takes proportional (default) or equal",
  "--firdaria-nodes": "--firdaria-nodes takes middle (default: by night the nodes follow Mars) or end (the nodes close the cycle)",
  "--karakas": "--karakas takes 7 (default) or 8",
  "--sb": `--sb takes a comma list of: ${Object.keys(KNOWN_SB).join(", ")}`,
};
const CA = require("./cliargs.js"), { YEAR_MIN, YEAR_MAX, NUM_RE, parseYmd, dateErr, parseOffset } = CA;
const P = CA.parseArgv(process.argv.slice(2), { valued: NEEDS, bool: ["--std-time", "--full", "--gloss"], optional: ["--fly"] }, "chart.js");
if (P.error) die(P.error);
const opt = P.opt, posArgs = P.pos;
if (posArgs.length < 7) die(USAGE);
if (posArgs.length > 7) die(`Unexpected extra argument "${posArgs[7]}". ${USAGE}`);
const PP = CA.parsePerson(posArgs);
if (PP.error) die(PP.error);
const { date, time, clockoff, stdoff, lat, lon, gender } = PP.person;

const useSolar = !opt["--std-time"];
const full = !!opt["--full"];
/* --gloss: "term" -> "term English" from the dictionary shared with the site; off = the term untouched */
const gloss = !!opt["--gloss"];
const gl = (t) => { if (!gloss) return t; const en = X.glossOf(t); return en ? `${t} ${en}` : t; };
const returnYear = "--return" in opt ? parseInt(opt["--return"], 10) : null;
if ("--return" in opt && !(/^\d{4}$/.test(opt["--return"]) && returnYear >= YEAR_MIN && returnYear <= YEAR_MAX)) die(NEEDS["--return"] + ` (${YEAR_MIN}-${YEAR_MAX})`);
const mansionN = "--mansion" in opt ? parseInt(opt["--mansion"], 10) : null;
if ("--mansion" in opt && !(/^\d{1,2}$/.test(opt["--mansion"]) && mansionN >= 1 && mansionN <= 28)) die(NEEDS["--mansion"]);
if (("--days" in opt || "--tz" in opt) && !("--mansion" in opt)) die("--days and --tz only apply to --mansion N");
const mansionDays = "--days" in opt ? (NUM_RE.test(opt["--days"]) ? parseFloat(opt["--days"]) : NaN) : 60;
if (!(mansionDays >= 1 && mansionDays <= 3660)) die(NEEDS["--days"]);
const mansionTz = "--tz" in opt ? parseOffset(opt["--tz"]) : 0;
if (!(mansionTz >= -12 && mansionTz <= 14)) die(NEEDS["--tz"]);
const transitDate = "--transit" in opt ? opt["--transit"] : null;
if (transitDate !== null && !parseYmd(transitDate)) die(dateErr(transitDate, "--transit"));
const avVariant = "--av" in opt ? opt["--av"] : "jhora";
if (!["jhora", "alt"].includes(avVariant)) die(NEEDS["--av"]);
const firdOpt = { subs: "--firdaria" in opt ? opt["--firdaria"] : "proportional", nodes: "--firdaria-nodes" in opt ? opt["--firdaria-nodes"] : "middle" };
if (!["proportional", "equal"].includes(firdOpt.subs)) die(NEEDS["--firdaria"]);
if (!["middle", "end"].includes(firdOpt.nodes)) die(NEEDS["--firdaria-nodes"]);
const karakaScheme = "--karakas" in opt ? opt["--karakas"] : "7";
if (!["7", "8"].includes(karakaScheme)) die(NEEDS["--karakas"]);
const sbOpts = {};
if ("--sb" in opt) for (const k of opt["--sb"].split(",")) { if (!KNOWN_SB[k]) die(NEEDS["--sb"]); sbOpts[KNOWN_SB[k][0]] = KNOWN_SB[k][1]; }

/* ---- as-of date (--asof) ---- */
const asofDate = "--asof" in opt ? opt["--asof"] : null;
if (asofDate !== null && !parseYmd(asofDate)) die(dateErr(asofDate, "--asof"));
const asofD = asofDate ? new Date(asofDate + "T12:00:00Z") : new Date();
const asofMs = asofD.getTime();
const asofTag = asofDate ? `as of ${asofDate}` : "today";

/* ---- flying 四化 date (--fly [DATE]); bare --fly = the as-of date, else today (local calendar day) ---- */
const localYmd = (t) => `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
const flyDate = !("--fly" in opt) ? null : opt["--fly"] !== true ? opt["--fly"] : (asofDate || localYmd(new Date()));
if (flyDate !== null && !parseYmd(flyDate)) die(dateErr(flyDate, "--fly"));

/* ---- discipline selection (--only) ---- */
const ALIAS = { western: "west", vedic: "jyotish" };
const KNOWN = ["west", "bazi", "zwds", "jyotish", "timing"];
let only = null;
if ("--only" in opt) {
  const raw = opt["--only"];
  only = new Set(raw.split(",").map(s => s.trim().toLowerCase()).filter(Boolean).map(s => ALIAS[s] || s));
  for (const k of only) if (!KNOWN.includes(k)) die(`Unknown --only section "${k}". Known: ${KNOWN.join(", ")} (aliases: western, vedic)`);
  if (!only.size) die(NEEDS["--only"]);
  if (flyDate) only.add("zwds");
}
const want = (k) => !only || only.has(k);
const SIGNS = ["Aries","Taurus","Gemini","Cancer","Leo","Virgo",
               "Libra","Scorpio","Sagittarius","Capricorn","Aquarius","Pisces"];
const D2R = Math.PI / 180, R2D = 180 / Math.PI;

const [y, m, d] = date.split("-").map(Number);
const [hh, mm] = time.split(":").map(Number);
const ut = new Date(Date.UTC(y, m - 1, d, hh, mm) - clockoff * 3600e3);
const unborn = asofMs < ut.getTime();                          /* born after the as-of date: no "current" layer applies */
const unbornNote = `not born yet as of ${asofD.toISOString().slice(0, 10)}`;

/* degrees and minutes, minutes rounded; a minute that rounds up to 60 carries into the degree (and sign) */
const degMin = (x) => { let dg = Math.floor(x), mn = Math.round((x % 1) * 60); if (mn === 60) { mn = 0; dg++; } return [dg, mn]; };
const signDegMin = (L) => { let s = Math.floor(L / 30), [dg, mn] = degMin(L - s * 30); if (dg === 30) { dg = 0; s = (s + 1) % 12; } return [s, dg, mn]; };
const fmt = (L) => {
  /* round to the arcminute, carrying into the degree (no "15°60′"); never carry past 29°59′,
     so the printed sign is always the body's real sign */
  const s = Math.floor(L / 30), m = Math.min(1799, Math.round((L - s * 30) * 60));
  return `${String(Math.floor(m / 60)).padStart(2)}°${String(m % 60).padStart(2, "0")}′ ${SIGNS[s]}`;
};

/* ---- Western ---- */
function bodyLon(name, t) {
  if (name === "Sun") return A.SunPosition(t).elon;
  if (name === "Moon") return A.EclipticGeoMoon(t).lon;
  return A.Ecliptic(A.GeoVector(A.Body[name], t, true)).elon;
}
const gast = A.SiderealTime(ut);
const ramc = (((gast + lon / 15) * 15) % 360 + 360) % 360;
/* true obliquity of the ecliptic of date (mean + nutation), as the Swiss Ephemeris uses for the angles */
const eps = A.e_tilt(A.MakeTime(ut)).tobl * D2R;
const mc = ((Math.atan2(Math.sin(ramc * D2R), Math.cos(ramc * D2R) * Math.cos(eps)) * R2D) + 360) % 360;
let asc = ((Math.atan2(Math.cos(ramc * D2R),
  -(Math.sin(ramc * D2R) * Math.cos(eps) + Math.tan(lat * D2R) * Math.sin(eps))) * R2D) + 360) % 360;
/* Inside the polar circles the formula above returns the setting (western) point for part of
   the day; the Ascendant is the rising one, which always lies 0-180 deg ahead of the MC (the
   Swiss Ephemeris rule). Never triggers below the polar circle. */
if ((asc - mc + 360) % 360 > 180) asc = (asc + 180) % 360;
const ascSign = Math.floor(asc / 30);


/* ---- Placidus cusps (iterative semi-arc) ---- */
function placidusCusps() {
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
const cusps = placidusCusps();
/* Placidus undefined (polar circles only): Porphyry cusps stand in as the quadrant system (extras.js) */
const porphyry = cusps ? null : X.porphyryCusps(asc, mc);

if (want("west")) console.log("=== WESTERN (tropical) ===");
const rows = [];
for (const b of ["Sun","Moon","Mercury","Venus","Mars","Jupiter","Saturn","Uranus","Neptune","Pluto"]) {
  const L = bodyLon(b, ut);
  const L2 = bodyLon(b, new Date(ut.getTime() + 3600e3));
  const rx = b !== "Sun" && b !== "Moon" && (((L2 - L + 540) % 360) - 180) < 0;
  const house = ((Math.floor(L / 30) - ascSign + 12) % 12) + 1;
  const ph = cusps ? placidusHouse(cusps, L) : "?";
  const po = porphyry ? X.cuspHouse(porphyry, L) : null;
  rows.push({ body: b, lon: L, lon2: L2, rx, house, ph, po });
  if (want("west")) console.log(`${b.padEnd(8)} ${fmt(L)}  WS${house} P${ph}${porphyry ? " Po" + po : ""}${rx ? "  Rx" : ""}`);
}
if (want("west")) {
  console.log(`Asc      ${fmt(asc)}`);
  console.log(`MC       ${fmt(mc)}`);
  if (cusps) {
    console.log("Placidus cusps:");
    for (let h = 1; h <= 12; h++) console.log(`  ${String(h).padStart(2)}: ${fmt(cusps[h])}`);
  } else {
    console.log(`${X.PORPHYRY_NOTE} (polar circle; Po = Porphyry house, each quadrant between the angles cut in three).`);
    console.log("Porphyry cusps:");
    for (let h = 1; h <= 12; h++) console.log(`  ${String(h).padStart(2)}: ${fmt(porphyry[h])}`);
  }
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

/* ---- traditional extras: solar phase, Hermetic lots, planetary day/hour, prenatal syzygy, Behenian stars ----
   Solar phase: cazimi within 17′ of the Sun, combust within 8°30′, under the beams within 15°;
   oriental = rises before the Sun. Lots follow Paulus (reversed by night). Planetary hours are
   unequal hours from true sunrise/sunset at the birthplace. Stars and the Arabic mansion come
   from extras.js (stars computed for the date, 1° orb). Returns text lines. */
function tradExtras(A, o) {
  const L = [], n360 = (x) => ((x % 360) + 360) % 360, sepOf = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
  const lon = {}; for (const r of o.rows) lon[r.body] = r.lon;
  const dmo = (x) => `${Math.floor(x)}\u00B0${String(Math.floor((x % 1) * 60 + 1e-9)).padStart(2, "0")}\u2032`;
  /* solar phase */
  const ph = [];
  for (const b of ["Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn"]) {
    const e = sepOf(lon[b], lon.Sun);
    const tag = e <= 17 / 60 ? "CAZIMI" : e <= 8.5 ? "combust" : e <= 15 ? "under the beams" : "free of the beams";
    const side = b === "Moon" ? (n360(lon.Moon - lon.Sun) < 180 ? "waxing" : "waning") : (n360(lon.Sun - lon[b]) < 180 ? "oriental" : "occidental");
    ph.push(`${b} ${tag}, ${side} (${dmo(e)} from Sun)`);
  }
  L.push("Solar phase: " + ph.join("; "));
  /* Hermetic lots (Paulus) */
  const lot = (plus, minus) => n360(o.isDay ? o.asc + plus - minus : o.asc + minus - plus);
  const lots = [["Eros", lot(lon.Venus, o.spirit)], ["Necessity", lot(o.fortune, lon.Mercury)], ["Courage", lot(o.fortune, lon.Mars)],
                ["Victory", lot(lon.Jupiter, o.spirit)], ["Nemesis", lot(o.fortune, lon.Saturn)]];
  L.push("Hermetic lots (Paulus): " + lots.map(([n, x]) => `${n} ${o.fmt(x)}`).join(" \u00B7 "));
  /* planetary day and hour */
  try {
    const obs = new A.Observer(o.lat, o.lon, 0), t = o.ut.getTime();
    /* the last sunrise at or before birth (searching backward). Searching forward from t - 24h
       missed it when sunrise drifts earlier day to day (birth in the first minute or two after
       sunrise got the previous day's ruler) and near the polar day/night (sunrise after birth). */
    const rise = A.SearchRiseSet(A.Body.Sun, obs, +1, o.ut, -2).date;
    const set = A.SearchRiseSet(A.Body.Sun, obs, -1, rise, 2).date;
    let idx, len;
    if (t < set.getTime()) { len = (set - rise) / 12; idx = Math.floor((t - rise) / len); }
    else { const next = A.SearchRiseSet(A.Body.Sun, obs, +1, set, 2).date; len = (next - set) / 12; idx = 12 + Math.floor((t - set) / len); }
    /* near the polar circles the "last sunrise" can fall after the birth or the day can be zero-length: no hour to give */
    if (!(len > 0) || !(idx >= 0 && idx < 24)) throw new Error("no sunrise/sunset bracketing the birth");
    const wd = new Date(rise.getTime() + o.clockoff * 3600e3).getUTCDay();
    const DAYR = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn"], CH = ["Saturn", "Jupiter", "Mars", "Sun", "Venus", "Mercury", "Moon"];
    const hourR = CH[(CH.indexOf(DAYR[wd]) + idx) % 7];
    L.push(`Planetary day: ${DAYR[wd]} \u00B7 planetary hour: ${hourR} (${idx < 12 ? "day" : "night"} hour ${(idx % 12) + 1} of 12, each ${Math.round(len / 60000)} min; day counted from sunrise)`);
  } catch (e) { L.push("Planetary hour: unavailable at this latitude/date (no sunrise or sunset)"); }
  /* prenatal syzygy */
  try {
    const phase = A.MoonPhase(o.ut), isNew = phase < 180, back = (isNew ? phase : phase - 180) / 12.19 + 1.5;
    const syz = A.SearchMoonPhase(isNew ? 0 : 180, new Date(o.ut.getTime() - back * 864e5), 4).date;
    const ml = A.EclipticGeoMoon(syz).lon;
    L.push(`Prenatal syzygy: ${isNew ? "New Moon (conjunction)" : "Full Moon (opposition)"} with the Moon at ${o.fmt(ml)}, ${((o.ut - syz) / 864e5).toFixed(1)} days before birth`);
  } catch (e) { /* search failed: omit the line */ }
  /* Behenian stars and the Arabic mansion of the Moon (extras.js) */
  L.push(...X.behenian(A, { ut: o.ut, pts: o.rows.map(r => [r.body, r.lon]).concat([["Asc", o.asc], ["MC", o.mc]]) }));
  L.push(...X.mansionLine(lon.Moon));
  return L;
}

/* ---- dignities / sect / lots / profection ---- */
const DOMICILE = ["Mars","Venus","Mercury","Moon","Sun","Mercury","Venus","Mars","Jupiter","Saturn","Saturn","Jupiter"];
const EXALT = { Sun:0, Moon:1, Mercury:5, Venus:11, Mars:9, Jupiter:3, Saturn:6 };
const TRIP = { fire:["Sun","Jupiter","Saturn"], earth:["Venus","Moon","Mars"],
               air:["Saturn","Mercury","Jupiter"], water:["Venus","Mars","Moon"] };
const ELEM = ["fire","earth","air","water"];
const BOUNDS = [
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
const sunLon = rows[0].lon, moonLon = rows[1].lon;
/* Sect: is the Sun's ecliptic point above the horizon? (Same answer as "Sun in the half from the
   Descendant through the MC to the Ascendant" everywhere below the polar circles, but that
   half-circle test breaks inside them, where the ecliptic's rising point can move backwards.) */
const isDay = (() => { const l = sunLon * D2R, ra = Math.atan2(Math.sin(l) * Math.cos(eps), Math.cos(l)) * R2D,
  dec = Math.asin(Math.sin(eps) * Math.sin(l)), H = (ramc - ra) * D2R;
  return Math.sin(lat * D2R) * Math.sin(dec) + Math.cos(lat * D2R) * Math.cos(dec) * Math.cos(H) > 0; })();
if (want("west")) {
console.log(`\n${isDay ? "Diurnal" : "Nocturnal"} chart.`);
const fortune = ((isDay ? asc + moonLon - sunLon : asc + sunLon - moonLon) % 360 + 360) % 360;
const spirit = ((isDay ? asc + sunLon - moonLon : asc + moonLon - sunLon) % 360 + 360) % 360;
console.log(`Fortune ${fmt(fortune)}   Spirit ${fmt(spirit)}`);
const nowD = asofD;
/* UTC calendar fields, as in X.profections — local getters made the age depend on the host's time zone */
let age = nowD.getUTCFullYear() - y;
if (nowD.getUTCMonth() + 1 < m || (nowD.getUTCMonth() + 1 === m && nowD.getUTCDate() < d)) age--;
const profSign = (Math.floor(asc/30) + (age % 12)) % 12;
if (age < 0) console.log(`Profection age 0 from birth (not born yet ${asofDate ? asofTag : "as of today"}): ${SIGNS[ascSign]} (${DOMICILE[ascSign]} lord of the year)`);
else console.log(`Profection age ${age}: ${SIGNS[profSign]} (${DOMICILE[profSign]} lord of the year)`);
console.log("Dignities:");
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
  console.log(`  ${r.body.padEnd(8)} ${(dl.join(", ") || "peregrine").padEnd(38)} bound:${bl.padEnd(8)} face:${fl.padEnd(8)} ${sect}`);
}
console.log("Aspects (traditional orbs, tightest first):");
const dmo = (x) => `${Math.floor(x)}\u00B0${String(Math.floor((x % 1) * 60 + 1e-9)).padStart(2, "0")}\u2032`;
for (const x of natalAspects(rows, asc, mc))
  console.log(`  ${x.a.padEnd(8)} ${x.name.padEnd(9)} ${x.b.padEnd(8)} ${dmo(x.orb).padStart(6)}  ${x.motion.padEnd(10)}${x.outOfSign ? " out of sign" : ""}`);
for (const line of tradExtras(A, { rows, asc, mc, isDay, fortune, spirit, ut, lat, lon, clockoff, fmt: (x) => fmt(x).trim() })) console.log(line);
}


/* ---- time for Chinese systems ---- */
function trueSolarLocal() {
  const obs = new A.Observer(lat, lon, 0);
  const ra = A.Equator(A.Body.Sun, ut, obs, true, true).ra;
  const ha = ((gast * 15 + lon - ra * 15) % 360 + 360) % 360;
  const tst = (ha / 15 + 12) % 24;
  const lmt = new Date(ut.getTime() + (lon / 15) * 3600e3);
  let day = new Date(Date.UTC(lmt.getUTCFullYear(), lmt.getUTCMonth(), lmt.getUTCDate()));
  const lmtH = lmt.getUTCHours() + lmt.getUTCMinutes() / 60;
  if (tst - lmtH > 12) day = new Date(day.getTime() - 864e5);
  if (lmtH - tst > 12) day = new Date(day.getTime() + 864e5);
  return { y: day.getUTCFullYear(), m: day.getUTCMonth() + 1, d: day.getUTCDate(),
           hh: Math.floor(tst), mm: Math.floor((tst % 1) * 60) };
}
function standardLocal() {
  const t = new Date(ut.getTime() + stdoff * 3600e3);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate(),
           hh: t.getUTCHours(), mm: t.getUTCMinutes() };
}
const ct = useSolar ? trueSolarLocal() : standardLocal();
const tstr = `${ct.hh}:${String(ct.mm).padStart(2, "0")} ${useSolar ? "true solar" : "standard"}`;

/* ---- BaZi ---- */
if (want("bazi")) {
const lunar = X.baziLunar({ Solar }, ct, ut.getTime());   /* 節 compared in the chart's own clock (extras.js) */
const ec = lunar.getEightChar();
console.log(`\n=== BAZI (hour from ${tstr} time) ===`);
console.log(`Year ${gl(ec.getYear())}  Month ${gl(ec.getMonth())}  Day ${gl(ec.getDay())}  Hour ${gl(ec.getTime())}`);
if (gloss) console.log(`${gl("十神")}: ${gl(ec.getYearShiShenGan())} (${gl("年")}) · ${gl(ec.getMonthShiShenGan())} (${gl("月")}) · ${gl("日主")} · ${gl(ec.getTimeShiShenGan())} (${gl("時")})`);
else console.log(`十神: ${ec.getYearShiShenGan()}(年) ${ec.getMonthShiShenGan()}(月) 日主 ${ec.getTimeShiShenGan()}(時)`);
const zg = (h, g) => gloss ? h.map((x, i) => `${gl(x)} \u00B7 ${gl(g[i])}`).join("; ") : h.map((x, i) => x + "\u00B7" + g[i]).join(" ");
console.log(`Hidden stems: Y[${zg(ec.getYearHideGan(), ec.getYearShiShenZhi())}] M[${zg(ec.getMonthHideGan(), ec.getMonthShiShenZhi())}] D[${zg(ec.getDayHideGan(), ec.getDayShiShenZhi())}] H[${zg(ec.getTimeHideGan(), ec.getTimeShiShenZhi())}]`);
console.log(`Lunar date: ${lunar.toString()}${gloss ? ` (${X.lunarDateGloss(lunar.getYear(), lunar.getMonth(), lunar.getDay(), lunar.getMonth() < 0)})` : ""}`);
const yun = ec.getYun(gender === "male" ? 1 : 0);
console.log(`Luck pillars (${yun.isForward() ? "forward" : "backward"}, start ${yun.getStartYear()}y ${yun.getStartMonth()}m ${yun.getStartDay()}d after birth):`);
const dy = yun.getDaYun().filter(p => p.getGanZhi());
const { LunarUtil } = require("lunar-javascript");
const dmStem = ec.getDay()[0];
if (gloss) console.log(dy.slice(0, 9).map(p =>
  `${gl(p.getGanZhi())} \u00B7 ${gl(LunarUtil.SHI_SHEN[dmStem + p.getGanZhi()[0]] || "?")} @${p.getStartAge()} (${p.getStartYear()})`).join("; "));
else console.log(dy.slice(0, 9).map(p =>
  `${p.getGanZhi()}\u00B7${LunarUtil.SHI_SHEN[dmStem + p.getGanZhi()[0]] || "?"}@${p.getStartAge()}(${p.getStartYear()})`).join("  "));
const { Lunar } = require("lunar-javascript");
/* --asof is a calendar date: take its noon directly (Lunar.fromDate would read the machine's time
   zone, which moves 12:00Z to the next day east of UTC+12). Year from 立春 so it matches the month
   pillar (by 節) and the "Year ... (as of)" line; getYearInGanZhi() turns at lunar new year. */
const nowL = asofDate ? Solar.fromYmdHms(+asofDate.slice(0, 4), +asofDate.slice(5, 7), +asofDate.slice(8, 10), 12, 0, 0).getLunar() : Lunar.fromDate(asofD);
console.log(`${asofDate ? `Pillars for ${asofDate}` : "Today's pillars"}: ${[nowL.getYearInGanZhiByLiChun(), nowL.getMonthInGanZhi(), nowL.getDayInGanZhi()].map(gl).join(gloss ? " · " : " ")}`);
{
  const GROUP = { "申":"a","子":"a","辰":"a","寅":"b","午":"b","戌":"b","巳":"c","酉":"c","丑":"c","亥":"d","卯":"d","未":"d" };
  const T = { taohua:{a:"酉",b:"卯",c:"午",d:"子"}, yima:{a:"寅",b:"申",c:"亥",d:"巳"},
              huagai:{a:"辰",b:"戌",c:"丑",d:"未"}, jiang:{a:"子",b:"午",c:"酉",d:"卯"} };
  const NAMES = { taohua:"桃花", yima:"驛馬", huagai:"華蓋", jiang:"將星" };
  const TIANYI = { "甲":"丑未","戊":"丑未","庚":"丑未","乙":"子申","己":"子申","丙":"亥酉","丁":"亥酉","壬":"卯巳","癸":"卯巳","辛":"午寅" };
  const WEN = { "甲":"巳","乙":"午","丙":"申","丁":"酉","戊":"申","己":"酉","庚":"亥","辛":"子","壬":"寅","癸":"卯" };
  const REN = { "甲":"卯","丙":"午","戊":"午","庚":"酉","壬":"子" };
  const HL = { "子":"卯","丑":"寅","寅":"丑","卯":"子","辰":"亥","巳":"戌","午":"酉","未":"申","申":"未","酉":"午","戌":"巳","亥":"辰" };
  const B12 = "子丑寅卯辰巳午未申酉戌亥";
  const slots = [["年", ec.getYear()[1]], ["月", ec.getMonth()[1]], ["日", ec.getDay()[1]], ["時", ec.getTime()[1]]];
  const yB = slots[0][1], dB = slots[2][1], dS = ec.getDay()[0], yS = ec.getYear()[0];
  const found = [];
  const scan = (star, targets, tag) => { for (const [pos, br] of slots)
    if (targets && targets.includes(br)) found.push(gloss ? `${gl(star)} @ ${gl(pos)} (${gl(br)})${tag ? ` [${gl(tag.replace(/[()]/g, ""))}]` : ""}` : `${star}@${pos}(${br})${tag}`); };
  for (const [br, tag] of [[yB, "从年"], [dB, "从日"]])
    for (const k of Object.keys(T)) scan(NAMES[k], T[k][GROUP[br]], tag);
  scan("天乙貴人", TIANYI[dS], "(日干)");
  if (yS !== dS) scan("天乙貴人", TIANYI[yS], "(年干)");
  scan("文昌", WEN[dS], ""); if (REN[dS]) scan("羊刃", REN[dS], "");
  scan("紅鸞", HL[yB], ""); scan("天喜", B12[(B12.indexOf(HL[yB]) + 6) % 12], "");
  const xk = lunar.getDayXunKong();
  scan("空亡", xk, "");
  if (gloss) console.log(`${gl("神煞")}: ` + ([...new Set(found)].join("; ") || "—") +
    `\n${gl("空亡")} (day ${gl(xk)}) — ${gl("天乙")} convention: ${gl("甲戊庚")} → ${gl("丑未")}; group stars from year & day branch`);
  else console.log("神煞: " + ([...new Set(found)].join("  ") || "—") +
    `\n空亡 (day ${xk})` + " — 天乙 convention: 甲戊庚→丑未; group stars from year & day branch");
}
{ const S = require("./synastry.js");
  for (const line of X.baziExtras({ Solar, Lunar, LunarUtil }, { ct, utMs: ut.getTime(), gender, asof: asofD, rel: { stemRel: S.stemRel, branchRel: S.branchRel }, gl: gloss ? gl : null })) console.log(line); }
}

/* ---- ZWDS ---- */
if (want("zwds")) {
const timeIndex = ct.hh === 23 ? 12 : Math.floor((ct.hh + 1) / 2);
const chart = astro.bySolar(`${ct.y}-${ct.m}-${ct.d}`, timeIndex, gender, true, "zh-CN");
{ const ld = chart.rawDates && chart.rawDates.lunarDate;
  console.log(`\n=== ZWDS (${gl(chart.fiveElementsClass)}, lunar ${chart.lunarDate}${gloss && ld ? ` = ${X.lunarDateGloss(ld.lunarYear, ld.lunarMonth, ld.lunarDay, ld.isLeap)}` : ""}) ===`); }
for (const p of chart.palaces) {
  const majors = p.majorStars.map(s =>
    s.name + (s.brightness ? "(" + s.brightness + ")" : "") + (s.mutagen ? "·" + s.mutagen : "")).join(" ") || "—";
  const minors = p.minorStars.map(s => s.name + (s.mutagen ? "\u00B7" + s.mutagen : "")).join(" ");   /* 左辅 右弼 文昌 文曲 carry 科/忌 too */
  /* ◀◀ = Life palace 命宫, ◀身 = Body palace 身宫 (iztro's isBodyPalace); one palace can be both (子 and 午 hour births) */
  const tag = (p.name === "命宫" ? " ◀◀" : "") + (p.isBodyPalace ? " ◀" + gl("身") : "");
  if (gloss) {
    const gm = p.majorStars.map(s => gl(s.name) + (s.brightness ? " (" + gl(s.brightness) + ")" : "") + (s.mutagen ? " ·" + gl(s.mutagen) : "")).join(", ") || "—";
    const gn = p.minorStars.map(s => gl(s.name) + (s.mutagen ? " \u00B7" + gl(s.mutagen) : "")).join(", ");
    console.log(`${gl(p.heavenlyStem + p.earthlyBranch).padEnd(15)} ${gl(p.name).padEnd(13)} ${gm}${gn ? "  (" + gn + ")" : ""}${tag}`);
  } else
  console.log(`${p.heavenlyStem}${p.earthlyBranch} ${p.name.padEnd(4)} ${majors}${minors ? "  (" + minors + ")" : ""}${tag}`);
  if (full) {
    const adj = p.adjectiveStars.map(s => gl(s.name)).join(gloss ? ", " : " ");
    if (gloss) console.log(`   ${gl("杂曜")}: ${adj || "—"}  |  life stage ${gl(p.changsheng12)}, spirit ${gl(p.boshi12)}  |  ${gl("大限")} ${p.decadal.range[0]}–${p.decadal.range[1]}`);
    else console.log(`   杂曜: ${adj || "—"}  |  長生:${p.changsheng12} 博士:${p.boshi12}  |  大限 ${p.decadal.range[0]}–${p.decadal.range[1]}`);
  }
}
if (flyDate) {
  console.log(`\n=== FLYING 四化 for ${flyDate} (order: ${["祿", "權", "科", "忌"].map(gl).join(" ")}) ===`);
  let h = null;
  try { h = chart.horoscope(flyDate); } catch (e) { console.log(`Flying 四化 unavailable for ${flyDate} (iztro: ${e.message})`); }
  /* outside the chart's lifetime (before birth, or past the last 大限) iztro returns index -1: no period is in effect */
  const beforeBirth = flyDate < date;
  if (h) for (const [label, sc] of [["Decadal 大限", h.decadal], ["Yearly 流年", h.yearly],
                             ["Monthly 流月", h.monthly], ["Daily 流日", h.daily]]) {
    const pal = sc && sc.index >= 0 ? chart.palaces[sc.index] : null;
    if (!pal || !Array.isArray(sc.mutagen) || (beforeBirth && label.startsWith("Decadal")))
      console.log(`${label}: none in effect (${beforeBirth ? `${flyDate} is before birth` : `${flyDate} is past the last 大限`})`);
    else console.log(`${label} ${gl(sc.heavenlyStem + sc.earthlyBranch)}: ${sc.mutagen.map(gl).join(gloss ? ", " : " ")}  (命宮→natal ${gl(pal.name)})`);
  }
}
}

/* ---- Jyotish (sidereal, Lahiri) ---- */
if (want("jyotish")) {
  const RASI = ["Mesha","Vrishabha","Mithuna","Karka","Simha","Kanya",
                "Tula","Vrischika","Dhanu","Makara","Kumbha","Meena"];
  const NAKS = ["Ashwini","Bharani","Krittika","Rohini","Mrigashira","Ardra","Punarvasu","Pushya","Ashlesha",
                "Magha","P.Phalguni","U.Phalguni","Hasta","Chitra","Swati","Vishakha","Anuradha","Jyeshtha",
                "Mula","P.Ashadha","U.Ashadha","Shravana","Dhanishta","Shatabhisha","P.Bhadrapada","U.Bhadrapada","Revati"];
  const DASHA = [["Ketu",7],["Venus",20],["Sun",6],["Moon",10],["Mars",7],["Rahu",18],["Jupiter",16],["Saturn",19],["Mercury",17]];
  const AB = { Lagna:"As", Sun:"Su", Moon:"Mo", Mars:"Ma", Mercury:"Me",
               Jupiter:"Ju", Venus:"Ve", Saturn:"Sa", Rahu:"Ra", Ketu:"Ke" };
  const jt = (ut.getTime() / 864e5 + 2440587.5 - 2451545) / 36525;
  /* Lahiri: mean ayanamsa (Swiss Ephemeris SIDM_LAHIRI, 23.8570924 at J2000) plus nutation in longitude, so it
     can be taken off true-of-date tropical longitudes. The mean node is a mean-equinox point: mean ayanamsa only. */
  const ayanMean = 23.8570924 + (5028.796195 * jt + 1.1054348 * jt * jt) / 3600;
  const ayan = ayanMean + A.e_tilt(A.MakeTime(ut)).dpsi / 3600;
  const mnode = ((125.04452 - 1934.136261 * jt + 0.0020708 * jt * jt) % 360 + 360) % 360;
  const sid = (L) => ((L - ayan) % 360 + 360) % 360;
  const rahuL = ((mnode - ayanMean) % 360 + 360) % 360;
  const fmtS = (L) => { const s = Math.floor(L / 30), tm = Math.min(Math.round((L - s * 30) * 60), 1799);  /* whole minutes; never 60′, never 30° */
    return `${String(Math.floor(tm / 60)).padStart(2)}\u00B0${String(tm % 60).padStart(2, "0")}\u2032 ${RASI[s]}`; };
  const nakOf = (L) => { const w = 360 / 27, i = Math.floor(L / w);
    return { i, name: NAKS[i], pada: Math.floor((L % w) / (w / 4)) + 1,
             lord: DASHA[i % 9][0], frac: (L % w) / w }; };
  const nav9 = (L) => Math.floor(L / (10 / 3)) % 12;
  const lagna = sid(asc), lagnaS = Math.floor(lagna / 30);
  const gs = [{ body: "Lagna", lon: lagna }];
  for (const b of ["Sun","Moon","Mars","Mercury","Jupiter","Venus","Saturn"]) {
    const r = rows.find(x => x.body === b);
    gs.push({ body: b, lon: sid(r.lon), rx: r.rx });
  }
  gs.push({ body: "Rahu", lon: rahuL, rx: true },
          { body: "Ketu", lon: (rahuL + 180) % 360, rx: true });
  const atm = Math.round(ayan * 60), am = Math.floor(atm / 60), amin = atm % 60;
  console.log(`\n=== JYOTISH (Lahiri ayanamsa ${am}\u00B0${String(amin).padStart(2,"0")}\u2032, mean-node Rahu, whole-sign) ===`);
  for (const g of gs) {
    const s = Math.floor(g.lon / 30), h = ((s - lagnaS + 12) % 12) + 1;
    const n = nakOf(g.lon);
    console.log(`${g.body.padEnd(8)} ${fmtS(g.lon)}  H${String(h).padEnd(3)} ${n.name} (${n.pada}) [${n.lord}]  D9 ${RASI[nav9(g.lon)]}${g.rx && g.body !== "Lagna" ? "  Rx" : ""}`);
  }
  {
    /* ---- vargas (Parashara): sign index per division for a sidereal longitude ---- */
    const VARGA_ORDER = ["D1", "D2", "D3", "D4", "D7", "D9", "D10", "D12", "D30"];
    const RASI3 = ["Mes", "Vrs", "Mit", "Kar", "Sim", "Kan", "Tul", "Vrc", "Dha", "Mak", "Kum", "Mee"];
    function vargaSigns(L) {
      const s = Math.floor(L / 30), d = L - s * 30, odd = s % 2 === 0;        /* Aries (index 0) is an odd sign */
      const part = (n) => Math.min(n - 1, Math.floor(d / (30 / n) + 1e-9));
      return {
        D1: s,
        D2: (d < 15) === odd ? 4 : 3,                                         /* hora: Sun's = Leo, Moon's = Cancer */
        D3: (s + 4 * part(3)) % 12,                                           /* drekkana: 1st, 5th, 9th */
        D4: (s + 3 * part(4)) % 12,                                           /* chaturthamsa: 1st, 4th, 7th, 10th */
        D7: (s + (odd ? 0 : 6) + part(7)) % 12,                               /* saptamsa: odd from itself, even from the 7th */
        D9: Math.floor(L / (10 / 3)) % 12,                                    /* navamsa */
        D10: (s + (odd ? 0 : 8) + part(10)) % 12,                             /* dasamsa: odd from itself, even from the 9th */
        D12: (s + part(12)) % 12,                                             /* dwadasamsa: from itself */
        D30: (odd ? [0, 10, 8, 2, 6] : [1, 5, 11, 9, 7])[[5, 10, 18, 25, 30].findIndex((e, i) => d < (odd ? e : [5, 12, 20, 25, 30][i]))],  /* trimsamsa: unequal parts ruled by Ma Sa Ju Me Ve (odd) / Ve Me Ju Sa Ma (even) */
      };
    }
    console.log(`Vargas (Parashara):  ${VARGA_ORDER.map(v => v.padEnd(4)).join(" ")}`);
    for (const g of gs) { const v = vargaSigns(g.lon);
      console.log(`  ${g.body.padEnd(18)} ${VARGA_ORDER.map(k => RASI3[v[k]].padEnd(4)).join(" ")}${v.D1 === v.D9 ? " vargottama" : ""}`); }
    if (full) { for (const line of X.higherVargaLines(gs, RASI3)) console.log(line);   /* D16-D60, shared with the site (extras.js vargaSign) */
      console.log(X.vimsopakaLine(gs)); }
  }
  for (const line of X.charaKarakas(gs, karakaScheme === "8" ? 8 : 7)) console.log(line);   /* --karakas 8 adds Rahu and Pitrikaraka */
  for (const line of X.ashtakavarga(gs, avVariant)) console.log(line);   /* --av, validated with the other options */
  { /* shadbala (shadbala.js). --sb takes a comma list of convention switches; --full adds the sub-parts */
    const SB = require("./shadbala.js");   /* sbOpts parsed and validated with the other options */
    const trop = {}; for (const b of SB.PLANETS) trop[b] = rows.find(x => x.body === b).lon;
    for (const line of SB.report(A, { ut, lat, lon, clockoff, ayan, trop, asc, mc }, sbOpts, full)) console.log(line); }
  /* panchanga + sadhe sati */
  {
    const TITHI = ["Pratipada","Dvitiya","Tritiya","Chaturthi","Panchami","Shashthi","Saptami","Ashtami","Navami","Dashami","Ekadashi","Dvadashi","Trayodashi","Chaturdashi"];
    const NITYA = ["Vishkambha","Priti","Ayushman","Saubhagya","Shobhana","Atiganda","Sukarma","Dhriti","Shula","Ganda","Vriddhi","Dhruva","Vyaghata","Harshana","Vajra","Siddhi","Vyatipata","Variyan","Parigha","Shiva","Siddha","Sadhya","Shubha","Shukla","Brahma","Indra","Vaidhriti"];
    const KARM = ["Bava","Balava","Kaulava","Taitila","Gara","Vanija","Vishti"];
    const VARA = ["Ravivara","Somavara","Mangalavara","Budhavara","Guruvara","Shukravara","Shanivara"];
    const sunL = gs.find(g => g.body === "Sun").lon, moonL = gs.find(g => g.body === "Moon").lon;
    const el = (moonL - sunL + 360) % 360, ti = Math.floor(el / 12);
    const tname = ti === 14 ? "Purnima" : ti === 29 ? "Amavasya" : TITHI[ti % 15];
    const kk = Math.floor(el / 6);
    const kar = kk === 0 ? "Kimstughna" : kk >= 57 ? ["Shakuni","Chatushpada","Naga"][kk - 57] : KARM[(kk - 1) % 7];
    /* sunrise-based vara, shown only when it differs from the civil one (same backward sunrise search as shadbala.js) */
    const civilWd = new Date(date + "T12:00:00Z").getUTCDay(), riseWd = X.sunriseWeekday(A, ut, lat, lon, clockoff);
    const riseNote = riseWd !== null && riseWd !== civilWd ? `; sunrise-based vara: ${VARA[riseWd]}` : "";
    console.log(`Panchanga: ${VARA[new Date(date + "T12:00:00Z").getUTCDay()]} \u00B7 ${ti < 15 ? "Shukla" : "Krishna"} ${tname} \u00B7 ${NITYA[Math.floor(((sunL + moonL) % 360) / (360 / 27))]} yoga \u00B7 ${kar} karana  [vara from civil date; Vedic day is sunrise\u2192sunrise${riseNote}]`);
    const nowD2 = asofD;
    const jt2 = (nowD2.getTime() / 864e5 + 2440587.5 - 2451545) / 36525;
    const ayanNow = 23.8570924 + (5028.796195 * jt2 + 1.1054348 * jt2 * jt2) / 3600 + A.e_tilt(A.MakeTime(nowD2)).dpsi / 3600;
    const satNow = ((bodyLon("Saturn", nowD2) - ayanNow) % 360 + 360) % 360;
    const moonSg = Math.floor(moonL / 30);
    const sh = ((Math.floor(satNow / 30) - moonSg + 12) % 12) + 1;
    const ph = sh === 12 ? "ACTIVE \u2014 first (rising) phase" : sh === 1 ? "ACTIVE \u2014 second (peak) phase"
      : sh === 2 ? "ACTIVE \u2014 third (setting) phase" : sh === 4 || sh === 8 ? `dhaiyya/panoti (Saturn ${sh}th from Moon)` : "not active";
    /* an unborn chart has no phase to be in: the geometry is still printed, the verdict is not */
    console.log(`Sadhe Sati ${asofTag}: transit Saturn ${RASI[Math.floor(satNow / 30)]}, ${sh}th from natal Moon \u2192 ${unborn ? unbornNote + ", no phase applies" : ph}`);
  }
  /* vimshottari */
  const moonS = gs.find(x => x.body === "Moon");
  const mn = nakOf(moonS.lon);
  const YRms = 365.25 * 864e5, nowMs = asofMs;
  const li = mn.i % 9;
  let t0 = ut.getTime() - mn.frac * DASHA[li][1] * YRms;
  const fY = (ms) => { const d = new Date(ms);
    return `${d.getUTCFullYear()}.${String(d.getUTCMonth() + 1).padStart(2, "0")}`; };
  const mds = [];
  for (let k = 0; k < 9; k++) {
    const [lord, yrs] = DASHA[(li + k) % 9];
    mds.push({ lord, yrs, start: t0, end: t0 + yrs * YRms, idx: (li + k) % 9,
               current: !unborn && nowMs >= t0 && nowMs < t0 + yrs * YRms });
    t0 += yrs * YRms;
  }
  console.log(`Vimshottari (dasha year 365.25d; balance at birth: ${DASHA[li][0]} ${((1 - mn.frac) * DASHA[li][1]).toFixed(2)}y${unborn ? `; ${unbornNote}, listed from birth` : ""}):`);
  console.log(mds.map(m => `${AB[m.lord]}@${fY(m.start)}${m.current ? "\u25C0" : ""}`).join("  "));
  const printAds = (md) => {
    const ads = []; let a0 = md.start;
    for (let k = 0; k < 9; k++) {
      const [lord, yrs] = DASHA[(md.idx + k) % 9], len = md.yrs * yrs / 120 * YRms;
      ads.push(`${AB[md.lord]}/${AB[lord]}@${fY(a0)}${!unborn && nowMs >= a0 && nowMs < a0 + len ? "\u25C0" : ""}`);
      a0 += len;
    }
    console.log("  " + ads.join("  "));
  };
  if (full) { for (const md of mds) printAds(md); }
  else printAds(mds.find(m => m.current) || mds[0]);
  /* drishti */
  const DR = { Mars: [4, 8], Jupiter: [5, 9], Saturn: [3, 10] };
  const dr = [];
  for (const g of gs) {
    if (["Lagna","Rahu","Ketu"].includes(g.body)) continue;
    const h = ((Math.floor(g.lon / 30) - lagnaS + 12) % 12) + 1;
    const hs = [7, ...(DR[g.body] || [])].map(n => ((h - 1 + n - 1) % 12) + 1).sort((a, b) => a - b);
    dr.push(`${AB[g.body]} H${h}\u2192${hs.join(",")}`);
  }
  console.log(`Drishti (sign-based, nodal omitted): ${dr.join("  ")}`);
  /* yogas */
  {
    const J_EXALT = { Sun:0, Moon:1, Mars:9, Mercury:5, Jupiter:3, Venus:11, Saturn:6 };
    const J_LORD = ["Mars","Venus","Mercury","Moon","Sun","Mercury","Venus","Mars","Jupiter","Saturn","Saturn","Jupiter"];
    const CORB = { Moon:12, Mars:17, Mercury:[14,12], Jupiter:11, Venus:[10,8], Saturn:15 };
    const KEN = [1,4,7,10], TRI = [1,5,9], DUS = [6,8,12], UPA = [3,6,10,11];
    const G = {}; for (const g of gs) { G[g.body] = g; g.sign = Math.floor(g.lon / 30);
      g.house = ((g.sign - lagnaS + 12) % 12) + 1; }
    for (const g of gs) {
      if (g.body === "Lagna") continue;
      if (g.body in J_EXALT) {
        if (g.sign === J_EXALT[g.body]) g.dig = "exalted";
        else if (g.sign === (J_EXALT[g.body] + 6) % 12) g.dig = "debilitated";
        else if (J_LORD[g.sign] === g.body) g.dig = "own";
      }
      const co = CORB[g.body];
      if (co !== undefined) {
        const orb = Array.isArray(co) ? co[g.rx ? 1 : 0] : co;
        if (Math.abs(((g.lon - G.Sun.lon + 540) % 360) - 180) <= orb) g.combust = true;
      }
    }
    const waxing = ((G.Moon.lon - G.Sun.lon + 360) % 360) < 180;
    const mercAff = ["Mars","Saturn","Rahu","Ketu"].some(b => G[b].sign === G.Mercury.sign);
    const BEN = ["Jupiter","Venus"].concat(mercAff ? [] : ["Mercury"]).concat(waxing ? ["Moon"] : []);
    const P7 = ["Sun","Moon","Mars","Mercury","Jupiter","Venus","Saturn"];
    const P9 = P7.concat(["Rahu","Ketu"]);
    const hf = (ref, s) => ((s - ref + 12) % 12) + 1;
    const moonS = G.Moon.sign, sunS = G.Sun.sign;
    const Y = [];
    const flag = (g) => { const f = [];
      if (g.combust) f.push("combust");
      if (g.dig === "debilitated") f.push("debilitated");
      return f.length ? ` [${f.join(", ")}]` : ""; };
    const MAHA = { Mars:"Ruchaka", Mercury:"Bhadra", Jupiter:"Hamsa", Venus:"Malavya", Saturn:"Sasa" };
    for (const b in MAHA) { const g = G[b];
      if ((g.dig === "own" || g.dig === "exalted") && KEN.includes(g.house))
        Y.push({ n: MAHA[b], r: `${b} ${g.dig} in kendra H${g.house}${flag(g)}` }); }
    const jh = hf(moonS, G.Jupiter.sign);
    if (KEN.includes(jh)) Y.push({ n: "Gajakesari", r: `Jupiter in kendra (${jh}) from Moon${flag(G.Jupiter)}` });
    const at = (ref, off, pool) => pool.filter(b => G[b].sign === (ref + off) % 12);
    const oth = P7.filter(b => b !== "Moon" && b !== "Sun");
    const m2 = at(moonS, 1, oth), m12 = at(moonS, 11, oth);
    if (m2.length && m12.length) Y.push({ n: "Durudhara", r: `${m2.join("+")} 2nd & ${m12.join("+")} 12th from Moon` });
    else if (m2.length) Y.push({ n: "Sunapha", r: `${m2.join("+")} in 2nd from Moon` });
    else if (m12.length) Y.push({ n: "Anapha", r: `${m12.join("+")} in 12th from Moon` });
    const s2 = at(sunS, 1, oth), s12 = at(sunS, 11, oth);
    if (s2.length && s12.length) Y.push({ n: "Ubhayachari", r: `${s2.join("+")} 2nd & ${s12.join("+")} 12th from Sun` });
    else if (s2.length) Y.push({ n: "Vesi", r: `${s2.join("+")} in 2nd from Sun` });
    else if (s12.length) Y.push({ n: "Vasi", r: `${s12.join("+")} in 12th from Sun` });
    if (sunS === G.Mercury.sign)
      Y.push({ n: "Budha-Aditya", r: `Sun+Mercury in ${RASI[sunS]}${G.Mercury.combust ? " [Mercury combust \u2014 closeness matters]" : ""}` });
    if (moonS === G.Mars.sign) Y.push({ n: "Chandra-Mangala", r: `Moon+Mars in ${RASI[moonS]}` });
    if (G.Jupiter.sign === G.Rahu.sign)
      Y.push({ n: "Guru-Chandala", r: `Jupiter+Rahu in ${RASI[G.Jupiter.sign]} (Ketu variant not checked)`, bad: 1 });
    for (const [ref, label] of [[lagnaS, "lagna"], [moonS, "Moon"]]) {
      const occ = P7.filter(b => G[b].sign === (ref + 9) % 12);
      if (occ.length && occ.every(b => BEN.includes(b)))
        Y.push({ n: "Amala", r: `only benefic(s) ${occ.join("+")} in 10th from ${label}` }); }
    const h2 = P9.filter(b => G[b].sign === (lagnaS + 1) % 12);
    const h12 = P9.filter(b => G[b].sign === (lagnaS + 11) % 12);
    if (h2.length && h12.length) {
      const all = h2.concat(h12);
      if (all.every(b => BEN.includes(b)))
        Y.push({ n: "Subha Kartari", r: `lagna hemmed by benefics ${h12.join("+")}(12th) & ${h2.join("+")}(2nd)` });
      else if (all.every(b => !BEN.includes(b)))
        Y.push({ n: "Papa Kartari", r: `lagna hemmed by malefics ${h12.join("+")}(12th) & ${h2.join("+")}(2nd)`, bad: 1,
                 note: "softened if hemming planets dignified or lagna lord strong" });
    }
    if (["Mercury","Jupiter","Venus"].every(b => [6,7,8].includes(hf(moonS, G[b].sign))))
      Y.push({ n: "Adhi", r: "Me/Ju/Ve all in 6th\u20138th from Moon" });
    if (BEN.length >= 2 && BEN.every(b => UPA.includes(G[b].house)))
      Y.push({ n: "Vasumati", r: `all benefics (${BEN.join("+")}) in upachayas from lagna (simplified)` });
    const lordsOf = {}; for (const b of P7) lordsOf[b] = [];
    for (let h = 1; h <= 12; h++) lordsOf[J_LORD[(lagnaS + h - 1) % 12]].push(h);
    for (const b of P7) { const l = lordsOf[b];
      if (l.some(h => [4,7,10].includes(h)) && l.some(h => [5,9].includes(h)))
        Y.push({ n: "Yogakaraka", r: `${b} lords kendra & trikona (H${l.join(", H")})${flag(G[b])}` }); }
    const aspS = (b, from, to) => { const n = ((to - from + 12) % 12) + 1;
      return n === 7 || (DR[b] || []).includes(n); };
    const samb = (a, b) => {
      if (G[a].sign === G[b].sign) return "conjunction";
      if (J_LORD[G[a].sign] === b && J_LORD[G[b].sign] === a) return "parivartana";
      if (aspS(a, G[a].sign, G[b].sign) && aspS(b, G[b].sign, G[a].sign)) return "mutual aspect";
      return null; };
    const lordName = (b) => `${b} (L${lordsOf[b].join(",L")})`;
    const seen = new Set();
    const pairYoga = (a, b, nm, bad) => {
      if (a === b) return; const key = (/Dhana/.test(nm) ? "dhana:" : "raja:") + [a, b].sort().join();   /* dedupe within a family only: a pair that forms a Raja yoga can also form a Dhana yoga */
      if (seen.has(key)) return;
      const s = samb(a, b);
      if (s) { seen.add(key);
        Y.push({ n: nm, r: `${lordName(a)} + ${lordName(b)} ${s}${flag(G[a])}${flag(G[b])}`, bad }); } };
    const L = (h) => J_LORD[(lagnaS + h - 1) % 12];
    pairYoga(L(9), L(10), "Dharma-Karmadhipati Raja");
    for (const a of new Set(KEN.map(L))) for (const b of new Set(TRI.map(L))) pairYoga(a, b, "Raja");
    for (const b of [L(5), L(9), L(1), L(11)]) pairYoga(L(2), b, "Dhana");
    for (const b of [L(5), L(9), L(1)]) pairYoga(L(11), b, "Dhana");
    const VIP = { 6: "Harsha", 8: "Sarala", 12: "Vimala" };
    for (const h of DUS) { const lord = L(h), g = G[lord], lh = hf(lagnaS, g.sign);
      if (DUS.includes(lh))
        Y.push({ n: `Viparita (${VIP[h]})`, r: `L${h} ${lord} in dusthana H${lh}` +
          (lordsOf[lord].length > 1 ? ` \u2014 also L${lordsOf[lord].filter(x => x !== h).join(",L")}, dilutes per some texts` : "") }); }
    const ex = new Set();
    for (const a of P7) { const D = J_LORD[G[a].sign];
      if (D === a) continue;
      if (J_LORD[G[D].sign] === a) { const key = [a, D].sort().join();
        if (ex.has(key)) continue; ex.add(key);
        const ha = hf(lagnaS, G[a].sign), hd = hf(lagnaS, G[D].sign);
        const cls = (DUS.includes(ha) || DUS.includes(hd)) ? "Dainya" : (ha === 3 || hd === 3) ? "Khala" : "Maha";
        Y.push({ n: `${cls} Parivartana`, r: `${a}(H${ha}) \u21C4 ${D}(H${hd})`, bad: cls !== "Maha" ? 1 : 0 }); } }
    { const l9 = L(9), g = G[l9];
      if ((g.dig === "own" || g.dig === "exalted") && (KEN.includes(g.house) || TRI.includes(g.house)))
        Y.push({ n: "Lakshmi", r: `L9 ${l9} ${g.dig} in H${g.house} (simplified: lagna-lord strength not scored)` }); }
    for (const b of P7) { const g = G[b];
      if (g.dig !== "debilitated") continue;
      const conds = [], disp = J_LORD[g.sign];
      const inKen = (x) => KEN.includes(hf(lagnaS, G[x].sign)) || KEN.includes(hf(moonS, G[x].sign));
      if (inKen(disp)) conds.push(`dispositor ${disp} in kendra from lagna/Moon`);
      const exalter = Object.keys(J_EXALT).find(e => J_EXALT[e] === g.sign);
      if (exalter && exalter !== b && inKen(exalter)) conds.push(`${exalter} (exalted in ${RASI[g.sign]}) in kendra`);
      if (J_LORD[G[disp].sign] === b) conds.push(`exchange with dispositor ${disp}`);
      if (conds.length) Y.push({ n: "Nicha Bhanga", r: `${b} debilitated in ${RASI[g.sign]}; ${conds.join("; ")}` });
      else Y.push({ n: "(debilitation)", r: `${b} debilitated in ${RASI[g.sign]}, no bhanga condition met`, bad: 1 }); }
    { const r0 = G.Rahu.lon, k0 = G.Ketu.lon;
      const inArc = (x, a, b) => ((x - a + 360) % 360) < ((b - a + 360) % 360);
      const s1 = P7.every(b => inArc(G[b].lon, r0, k0)), s2b = P7.every(b => inArc(G[b].lon, k0, r0));
      if (s1 || s2b) Y.push({ n: "Kala Sarpa", r: `all seven grahas within the ${s1 ? "Rahu\u2192Ketu" : "Ketu\u2192Rahu"} arc`, bad: 1,
        note: "softens/breaks if any planet degree-conjunct a node; many lineages skip this yoga" }); }
    { const pool = ["Mars","Mercury","Jupiter","Venus","Saturn"];
      const near = pool.some(b => [0,1,11].includes((G[b].sign - moonS + 12) % 12));
      if (!near) {
        const canc = [];
        if (pool.concat(["Sun"]).some(b => KEN.includes(hf(moonS, G[b].sign)))) canc.push("planet in kendra from Moon");
        if (KEN.includes(hf(lagnaS, moonS))) canc.push("Moon in kendra from lagna");
        if (aspS("Jupiter", G.Jupiter.sign, moonS)) canc.push("Jupiter aspects Moon");
        Y.push({ n: "Kemadruma", r: "no planet conjunct or 2nd/12th from Moon (Sun & nodes excluded)", bad: 1,
          note: canc.length ? `cancelled/softened: ${canc.join("; ")}` : "no standard cancellation found (classical lists have more)" }); } }
    { const refs = [["lagna", lagnaS], ["Moon", moonS], ["Venus", G.Venus.sign]];
      const hits = refs.map(([l, s]) => [l, hf(s, G.Mars.sign)]).filter(([, h]) => [1,2,4,7,8,12].includes(h));
      if (hits.length) { const soft = G.Mars.dig === "own" || G.Mars.dig === "exalted";
        Y.push({ n: "Mangal (Kuja) dosha", r: `Mars in H${hits.map(([l, h]) => `${h} from ${l}`).join(", H")}`, bad: 1,
          note: (soft ? `softened: Mars ${G.Mars.dig}; ` : "") + "2nd-house count is South convention; matching folklore" }); } }
    console.log(`Yogas (mechanical; Moon ${waxing ? "waxing" : "waning"}; benefics ${BEN.join(",")}${mercAff ? "; Mercury counted malefic" : ""}):`);
    if (!Y.length) console.log("  \u2014 none of the tracked set forms");
    for (const yg of Y)
      console.log(`  ${yg.bad ? "\u26A0 " : ""}${yg.n} \u2014 ${yg.r}${yg.note ? ` (${yg.note})` : ""}`);
    /* combustion/dignity tags on the position table are in the site build; CLI shows them here */
    const tags = gs.filter(g => g.dig || g.combust)
      .map(g => `${AB[g.body]}:${[g.dig, g.combust ? "combust" : ""].filter(Boolean).join("+")}`);
    if (tags.length) console.log(`Dignity/combustion: ${tags.join("  ")}`);
  }
}

/* ---- transits ---- */
if (transitDate) {
  const td = new Date(transitDate + "T12:00:00Z");
  console.log(`\n=== TRANSITS ${transitDate} (12:00 UT; Moon moves \u00B16\u00B0/half-day) ===`);
  const trows = ["Sun","Moon","Mercury","Venus","Mars","Jupiter","Saturn","Uranus","Neptune","Pluto"]
    .map(b => ({ body: b, lon: bodyLon(b, td) }));
  for (const t of trows) console.log(`  t${t.body.padEnd(8)} ${fmt(t.lon)}`);
  const ASP = [[0,"conj"],[60,"sextile"],[90,"square"],[120,"trine"],[180,"opposition"]];
  const hits = [];
  for (const t of trows) for (const n of rows) {
    const dd = Math.abs(((t.lon - n.lon + 540) % 360) - 180);
    for (const [ang, nm] of ASP) if (Math.abs(dd - ang) <= 3)
      hits.push({ t: t.body, n: n.body, nm, orb: Math.abs(dd - ang) });
  }
  hits.sort((a, b) => a.orb - b.orb);
  console.log("Hits (3\u00B0 orb, tightest first):");
  for (const h of hits) console.log(`  t${h.t} ${h.nm} n${h.n}  orb ${degMin(h.orb)[0]}\u00B0${String(degMin(h.orb)[1]).padStart(2,"0")}\u2032`);
}

/* ---- timing: firdaria / progressions / solar arc (today) ---- */
if (want("timing")) {
  const nowD = asofD;
  const ageY = (nowD - ut) / (365.2422 * 864e5);
  if (ageY < 0) {      /* born after the as-of date: nothing to direct yet; releasing and profections list from birth */
    console.log(`\n=== TIMING (${asofTag}, not born yet) ===`);
    console.log("Firdaria, progressions, solar arc: not born yet \u2014 nothing in effect");
  } else {
  const f = X.firdariaAt(isDay, ageY, firdOpt);   /* extras.js: shared with the site */
  const fA = (yy) => { const dd = new Date(ut.getTime() + yy * 365.2422 * 864e5);
    return `${dd.getUTCFullYear()}.${String(dd.getUTCMonth() + 1).padStart(2, "0")}`; };
  console.log(`\n=== TIMING (${asofTag}, age ${ageY.toFixed(2)}) ===`);
  console.log(`Firdaria: ${f.major}${f.sub ? " / " + f.sub : ""} — major ${fA(f.mStart)}\u2013${fA(f.mEnd)}` +
    (f.sub ? `, sub until ${fA(f.subEnd)}` : "") + `  [${X.firdariaLabel(isDay, firdOpt)}]`);
  const pd = new Date(ut.getTime() + ageY * 864e5);
  const pl7 = ["Sun","Moon","Mercury","Venus","Mars","Jupiter","Saturn"];
  const prog = pl7.map(b => ({ body: b, lon: bodyLon(b, pd) }));
  const arc = ((prog[0].lon - rows[0].lon) % 360 + 360) % 360;
  console.log(`Solar arc: ${arc.toFixed(2)}\u00B0`);
  for (const pr of prog) console.log(`  p${pr.body.padEnd(8)} ${fmt(pr.lon)}`);
  /* progressed angles (extras.js): solar-arc MC with the Ascendant rising under it, then Naibod in RA as the alternative */
  for (const r of X.progressedAngleRows({ mc, ramc, lat, eps: eps * R2D, arc, years: ageY })) console.log(`  ${r.label.padEnd(9)} ${fmt(r.lon)}  ${r.note}`);
  const targets = rows.concat([{ body: "Asc", lon: asc }, { body: "MC", lon: mc }]);
  const sa = rows.map(r => ({ body: r.body, lon: (r.lon + arc) % 360 })).concat(X.directedAngles({ asc, mc, arc }));   /* the angles are directed too */
  const ASP2 = [[0,"conj"],[60,"sextile"],[90,"square"],[120,"trine"],[180,"opposition"]];
  const th = [];
  const scan2 = (movers, tag) => { for (const t of movers) for (const n of targets) {
    const dd = Math.abs(((t.lon - n.lon + 540) % 360) - 180);
    for (const [ang, nm] of ASP2) if (Math.abs(dd - ang) <= 1) th.push({ tag, t: t.body, nm, n: n.body, o: Math.abs(dd - ang) }); } };
  scan2(prog, "prog"); scan2(sa, "SA");
  th.sort((x, y) => x.o - y.o);
  console.log("Directed hits (1\u00B0 orb):");
  for (const x of th) console.log(`  ${x.tag} ${x.t} ${x.nm} n${x.n}  ${x.o.toFixed(2)}\u00B0`);
  }
  const lotF = ((isDay ? asc + moonLon - sunLon : asc + sunLon - moonLon) % 360 + 360) % 360;
  const lotS = ((isDay ? asc + sunLon - moonLon : asc + moonLon - sunLon) % 360 + 360) % 360;
  for (const line of X.zodiacalReleasing({ fortune: lotF, spirit: lotS, ut, asof: asofD })) console.log(line);
  for (const line of X.profections({ asc, birth: date, asof: asofD })) console.log(line);
}

/* ---- Arabic lunar mansion finder (--mansion N [--days D] [--tz OFFSET]) ---- */
if (mansionN) {
  console.log("");
  for (const line of X.mansionReport(A, { n: mansionN, from: asofDate ? new Date(asofDate + "T00:00:00Z") : new Date(), days: mansionDays, tzHours: mansionTz })) console.log(line);
}

/* ---- solar return (--return YEAR) ---- */
if (returnYear) {
  console.log("");
  for (const line of X.solarReturn(A, { rows, asc, ut, year: returnYear, lat, lon, birth: date })) console.log(line);
}
