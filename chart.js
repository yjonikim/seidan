#!/usr/bin/env node
/* seidan chart.js — CLI twin of the deployed site. Same engines, same math.
   Usage:
     node chart.js DATE TIME CLOCK_UTC_OFFSET STD_OFFSET LAT LON GENDER [--std-time] [--full] [--gloss] [--fly [YYYY-MM-DD]] [--transit YYYY-MM-DD] [--only LIST] [--asof YYYY-MM-DD] [--return YEAR] [--mansion N [--days D] [--tz OFFSET]] [--daily [N]] [--firdaria equal|proportional] [--firdaria-nodes middle|end]
   Example (Joni):
     node chart.js 1988-08-18 20:44 +10 +9 37.566 126.978 female
   Notes: CLOCK offset includes DST if in effect; STD is the zone's normal
   offset (decimal hours or H:MM, e.g. +5.5 or +5:30). Arguments are checked by
   cliargs.js: dates 1583-2999, unknown or repeated options and bad values stop
   with a one-line error. A bare --fly means the --asof date, else today. BaZi/ZWDS hour uses true solar time unless --std-time is passed.
   Jyotish (Lahiri sidereal) prints by default; --full also expands all
   vimshottari antardashas (not just the current mahadasha's).
   --gloss — print an English gloss beside every Chinese term in the BaZi and ZWDS sections, and in
   ‹ › after every Sanskrit term in the Jyotish section (core-jyotish.js glossLine). For the Chinese
   terms (pillars, ten gods, hidden stems, 神煞, luck pillars, palaces, stars, 四化, flying table), from the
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
   --daily [N] — BaZi day by day: each of the next N days (default 14, 1-366) from today or --asof,
   with the day's pillar against that day's month and year pillars, the luck pillar in effect and the
   four natal pillars (combinations, clashes, harms, punishments, a completed three-harmony), plus
   month-breaker / year-breaker days, the day master's Heavenly Noble and 祿 branches and the natal
   void branches. Relations only, no score; --gloss puts English beside each pillar here too. Dates are the birthplace's on the chart clock (true solar, or
   standard with --std-time) and each row is read at its noon. Always prints when given.
   --return YEAR — solar return for that year, cast for the birthplace; always
   prints when given. extras.js (shared with the site) supplies zodiacal
   releasing and the profection table (timing section), the BaZi extras, the
   chara karakas and the solar return; its header documents the conventions. */
"use strict";
const X = require("./extras.js");
const { A } = require("./libs.js");   /* the same library files the site loads; nothing to install */

/* ---- argument parsing: every bad input ends in one line on stderr and exit 1, before any output ---- */
const USAGE = "Usage: node chart.js DATE TIME CLOCK_OFF STD_OFF LAT LON male|female [--std-time] [--full] [--gloss] [--fly [YYYY-MM-DD]] [--transit YYYY-MM-DD] [--only west,bazi,zwds,jyotish,timing] [--asof YYYY-MM-DD] [--return YEAR] [--mansion N [--days D] [--tz OFFSET]] [--daily [N]] [--av jhora|alt] [--sb double,raman-values,...] [--firdaria equal|proportional] [--firdaria-nodes middle|end] [--karakas 7|8]";
const die = (msg) => { console.error(msg); process.exit(1); };
const KNOWN_SB = { double: ["double", true], "raman-values": ["sapta", "raman"], "modern-mean": ["mean", "modern"], declination: ["ayana", "declination"],
                   "raman-war": ["yuddha", "raman"], "degree-moola": ["moola", "degrees"], "equal-hora": ["hora", "equal"] };
const NEEDS = {                       /* option -> message when its value is missing or bad */
  "--fly": "--fly takes an optional date, e.g. --fly 2026-12-25 (bare --fly = today, or the --asof date)",
  "--return": "--return needs a year, e.g. --return 2027",
  "--mansion": "--mansion needs a number 1-28, e.g. --mansion 3",
  "--days": "--days needs a number of days from 1 to 3660, e.g. --days 90",
  "--tz": "--tz needs a UTC offset in hours from -12 to +14, e.g. --tz -5 or --tz +5:30",
  "--daily": "--daily takes an optional number of days from 1 to 366, e.g. --daily 30 (bare --daily = 14)",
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
const P = CA.parseArgv(process.argv.slice(2), { valued: NEEDS, bool: ["--std-time", "--full", "--gloss"], optional: ["--fly", "--daily"] }, "chart.js");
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
const dailyN = !("--daily" in opt) ? null : opt["--daily"] === true ? 14 : (/^\d{1,3}$/.test(opt["--daily"]) ? parseInt(opt["--daily"], 10) : NaN);
if (dailyN !== null && !(dailyN >= 1 && dailyN <= 366)) die(NEEDS["--daily"]);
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
const localYmd = (t) => `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
const asofYmd = asofDate || localYmd(asofD);                  /* the as-of calendar day: "today" is this computer's own day, not Greenwich's */
const asofTag = asofDate ? `as of ${asofDate}` : "today";

/* ---- flying 四化 date (--fly [DATE]); bare --fly = the as-of date, else today (local calendar day) ---- */
const flyDate = !("--fly" in opt) ? null : opt["--fly"] !== true ? opt["--fly"] : asofYmd;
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

const CW = require("./core-west.js");   /* the Western core and timing math, shared with the site */
const [y, m, d] = date.split("-").map(Number);
const [hh, mm] = time.split(":").map(Number);
const ut = CW.utDate({ date, time, clockoff });
const unborn = asofMs < ut.getTime();                          /* born after the as-of date: no "current" layer applies */
const unbornNote = `not born yet as of ${asofYmd}`;

/* transit orbs only (not positions): degrees and minutes, minutes rounded with carry; matches the site's transit table */
const degMin = (x) => { let dg = Math.floor(x), mn = Math.round((x % 1) * 60); if (mn === 60) { mn = 0; dg++; } return [dg, mn]; };
/* positions: the shared truncating rule (extras.js signDegMin): 29°59′59″ prints 29°59′, never the next sign */
const fmt = (L) => { const [s, d, m] = X.signDegMin(L); return `${String(d).padStart(2)}°${String(m).padStart(2, "0")}′ ${SIGNS[s]}`; };

/* ---- Western ---- */
/* positions, retrograde flags, Asc/MC/RAMC, true obliquity, Placidus (or Porphyry) cusps and sect all come
   from core-west.js; this file only prints them. Inside the polar circles Placidus is undefined (cusps is
   null) and Porphyry cusps stand in. */
const bodyLon = (name, t) => CW.bodyLon(A, name, t);
const natal = CW.natal(A, { ut, lat, lon, noPlacidus: "?" });
const { ramc, eps, mc, asc, cusps, porphyry, rows } = natal;
const { placidusHouse, natalAspects, boundLord, faceLord } = CW;   /* engine functions under the names tests-west.js evaluates in this file's scope */

if (want("west")) console.log("=== WESTERN (tropical) ===");
if (want("west")) {
  for (const r of rows) console.log(`${r.body.padEnd(8)} ${fmt(r.lon)}  WS${r.house} P${r.ph}${porphyry ? " Po" + r.po : ""}${r.rx ? "  Rx" : ""}`);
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

/* ---- dignities / sect / lots / profection, natal aspects, traditional extras ----
   (solar phase, Hermetic lots, planetary day/hour, prenatal syzygy, Behenian stars)
   All computed in core-west.js, whose header lists the conventions; printed here. */
const sunLon = rows[0].lon, moonLon = rows[1].lon;
const isDay = natal.isDay;
const westLots = CW.lots(asc, sunLon, moonLon, isDay);
if (want("west")) {
console.log(`\n${isDay ? "Diurnal" : "Nocturnal"} chart.`);
const { fortune, spirit } = westLots;
console.log(`Fortune ${fmt(fortune)}   Spirit ${fmt(spirit)}`);
/* UTC calendar fields, as in X.profections — local getters made the age depend on the host's time zone */
const prof = CW.profection(asc, { y, m, d }, (([y, m, d]) => ({ y, m, d }))(asofYmd.split("-").map(Number)));
if (prof.unborn) console.log(`Profection age 0 from birth (not born yet ${asofDate ? asofTag : "as of today"}): ${SIGNS[prof.profSign]} (${prof.lord} lord of the year)`);
else console.log(`Profection age ${prof.age}: ${SIGNS[prof.profSign]} (${prof.lord} lord of the year)`);
console.log("Dignities:");
for (const g of CW.dignities(rows, isDay))
  console.log(`  ${g.body.padEnd(8)} ${(g.tags.join(", ") || "peregrine").padEnd(38)} bound:${g.bound.padEnd(8)} face:${g.face.padEnd(8)} ${g.sect}`);
console.log("Aspects (traditional orbs, tightest first):");
for (const x of natalAspects(rows, asc, mc))
  console.log(`  ${x.a.padEnd(8)} ${x.name.padEnd(9)} ${x.b.padEnd(8)} ${CW.orbDegMin(x.orb).padStart(6)}  ${x.motion.padEnd(10)}${x.outOfSign ? " out of sign" : ""}`);
for (const line of CW.tradExtras(A, { rows, asc, mc, isDay, fortune, spirit, ut, lat, lon, clockoff, fmt: (x) => fmt(x).trim() })) console.log(line);
}


/* ---- time for Chinese systems ---- */
const CN = require("./core-chinese.js");   /* the Chinese engine, shared with the site: true solar time, BaZi, ZWDS */
const ct = CN.chineseTime({ ut, lat, lon, clockoff, stdoff, useSolar });
const tstr = CN.timeLabel(ct, useSolar);

/* ---- BaZi ---- */
if (want("bazi")) {
/* pillars, ten gods, hidden stems, luck pillars, 神煞 and the as-of pillars all come from core-chinese.js; this block only formats.
   --asof is a calendar date; without it the as-of day is the machine's local today. */
const place = { lat, lon, clockoff, stdoff, useSolar };
const bz = CN.bazi({ ct, utMs: ut.getTime(), gender, asofYmd, place });
const [pY, pM, pD, pH] = bz.pillars;
console.log(`\n=== BAZI (hour from ${tstr} time) ===`);
console.log(`Year ${gl(pY.gz)}  Month ${gl(pM.gz)}  Day ${gl(pD.gz)}  Hour ${gl(pH.gz)}`);
if (gloss) console.log(`${gl("十神")}: ${gl(pY.god)} (${gl("年")}) · ${gl(pM.god)} (${gl("月")}) · ${gl(pD.god)} · ${gl(pH.god)} (${gl("時")})`);
else console.log(`十神: ${pY.god}(年) ${pM.god}(月) ${pD.god} ${pH.god}(時)`);
const zg = (p) => gloss ? p.hide.map((x, i) => `${gl(x)} \u00B7 ${gl(p.zgods[i])}`).join("; ") : p.hide.map((x, i) => x + "\u00B7" + p.zgods[i]).join(" ");
console.log(`Hidden stems: Y[${zg(pY)}] M[${zg(pM)}] D[${zg(pD)}] H[${zg(pH)}]`);
console.log(`Lunar date: ${bz.lunarStr}${gloss ? ` (${bz.lunarEn})` : ""}`);
console.log(`Luck pillars (${bz.luck.direction}, start ${bz.luck.startYears}y ${bz.luck.startMonths}m ${bz.luck.startDays}d after birth):`);
if (gloss) console.log(bz.luck.pillars.map(p => `${gl(p.gz)} \u00B7 ${gl(p.god)} @${p.age} (${p.year})`).join("; "));
else console.log(bz.luck.pillars.map(p => `${p.gz}\u00B7${p.god}@${p.age}(${p.year})`).join("  "));
{ const ex = bz.luck.exact; if (ex && (ex.years !== bz.luck.startYears || ex.months !== bz.luck.startMonths || ex.days !== bz.luck.startDays))
  console.log(`  (start by the library's day-count rule; the minute-exact rule gives ${ex.years}y ${ex.months}m ${ex.days}d. Check this gap when a date falls near a luck-pillar border.)`); }
console.log(`${asofDate ? `Pillars for ${asofDate}` : "Today's pillars"}: ${bz.asofPillars.map(gl).join(gloss ? " · " : " ")}`);
{
  const found = bz.stars.map(({ star, pos, branch, tag }) =>
    gloss ? `${gl(star)} @ ${gl(pos)} (${gl(branch)})${tag ? ` [${gl(tag.replace(/[()]/g, ""))}]` : ""}` : `${star}@${pos}(${branch})${tag}`);
  const xk = bz.xunKong;
  if (gloss) console.log(`${gl("神煞")}: ` + (found.join("; ") || "—") +
    `\n${gl("空亡")} (day ${gl(xk)}) — ${gl("天乙")} convention: ${gl("甲戊庚")} → ${gl("丑未")}; group stars from year & day branch`);
  else console.log("神煞: " + (found.join("  ") || "—") +
    `\n空亡 (day ${xk})` + " — 天乙 convention: 甲戊庚→丑未; group stars from year & day branch");
}
for (const line of CN.baziExtras({ ct, utMs: ut.getTime(), gender, asof: asofD, asofYmd, place, gl: gloss ? gl : null })) console.log(line);
}

/* ---- BaZi day by day (--daily [N]); always prints when given. core-chinese.js baziDays does the work; this block only formats ---- */
if (dailyN) {
  const from = asofYmd, dd = CN.baziDays({ ct, utMs: ut.getTime(), gender, fromYmd: from, days: dailyN, place: { lat, lon, clockoff, stdoff, useSolar } });
  const MARK = { yuepo: "月破 month-breaker (day branch clashes the month branch)", suipo: "歲破 year-breaker (day branch clashes the year branch)",
                 noble: "天乙貴人 Heavenly Noble of the day master", lu: "祿 Lu, the day master's own root", void: "空亡 natal void branch" };
  console.log(`\n=== BAZI DAY BY DAY (${dailyN} day${dailyN === 1 ? "" : "s"} from ${from}; natal ${dd.natal.map(gl).join(gloss ? " \u00B7 " : " ")}) ===`);
  console.log("Each day's pillar against the month, year and luck pillars in effect and the natal pillars. Relations only, no score.");
  console.log("Dates are the birthplace's on the chart clock, pillars as a birth at its noon would have them; month and year turn at the solar term, not at the lunar month.");
  let frame = "";
  for (const r of dd.rows) {
    const f = `Month ${gl(r.month)} \u00B7 Year ${gl(r.year)}${r.luck ? ` \u00B7 Luck ${gl(r.luck)}` : ""}`;
    if (f !== frame) { console.log(f); frame = f; }
    console.log(`${r.ymd} ${r.weekday}  ${gl(r.day)} \u00B7 ${gl(r.god)}`);
    for (const x of r.rel) console.log(`    ${x.against} ${gl(x.gz)}: ${x.hits.join("; ")}`);
    for (const t of r.trines) console.log(`    full three-harmony \u4E09\u5408 ${gloss ? `${t.branches} ${[...t.branches].map(b => X.glossOf(b)).join("-")}` : t.branches} \u2192 ${t.element} (${t.from.map(b => `${gl(b.branch)} at ${b.at.join(", ")}`).join("; ")})`);
    if (r.marks.length) console.log(`    marks: ${r.marks.map(m => MARK[m]).join("; ")}`);
    if (!r.rel.length && !r.trines.length && !r.marks.length) console.log("    quiet: no relation with any of those pillars");
  }
}

/* ---- ZWDS ---- */
if (want("zwds")) {
/* board, 四化 on the stars, Life/Body marks and the flying layers come from core-chinese.js; this block only formats */
const chart = CN.zwdsChart({ ct, gender }), zb = CN.zwdsBoard(chart);
console.log(`\n=== ZWDS (${gl(zb.bureau)}, lunar ${zb.lunarDate}${gloss && zb.lunarEn ? ` = ${zb.lunarEn}` : ""}) ===`);
for (const p of zb.palaces) {
  /* ◀◀ = Life palace 命宫, ◀身 = Body palace 身宫; one palace can be both (子 and 午 hour births) */
  const tag = (p.isLife ? " ◀◀" : "") + (p.isBody ? " ◀" + gl("身") : "");
  if (gloss) {
    const gm = p.majors.map(s => gl(s.name) + (s.brightness ? " (" + gl(s.brightness) + ")" : "") + (s.mutagen ? " ·" + gl(s.mutagen) : "")).join(", ") || "—";
    const gn = p.minors.map(s => gl(s.name) + (s.mutagen ? " \u00B7" + gl(s.mutagen) : "")).join(", ");
    console.log(`${gl(p.stem + p.branch).padEnd(15)} ${gl(p.name).padEnd(13)} ${gm}${gn ? "  (" + gn + ")" : ""}${tag}`);
  } else
  console.log(`${p.stem}${p.branch} ${p.name.padEnd(4)} ${CN.palaceStarsText(p)}${tag}`);
  if (full) {
    const adj = p.adjectives.map(gl).join(gloss ? ", " : " ");
    if (gloss) console.log(`   ${gl("杂曜")}: ${adj || "—"}  |  life stage ${gl(p.changsheng12)}, spirit ${gl(p.boshi12)}  |  ${gl("大限")} ${p.decadal[0]}–${p.decadal[1]}`);
    else console.log(`   杂曜: ${adj || "—"}  |  長生:${p.changsheng12} 博士:${p.boshi12}  |  大限 ${p.decadal[0]}–${p.decadal[1]}`);
  }
}
if (flyDate) {
  console.log(`\n=== FLYING ${gl("四化")} for ${flyDate} (order: ${["祿", "權", "科", "忌"].map(gl).join(" ")}) ===`);
  const fly = CN.zwdsFly(chart, flyDate, date), LABEL = { decadal: "Decadal 大限", yearly: "Yearly 流年", monthly: "Monthly 流月", daily: "Daily 流日" };
  if (!fly.ok) console.log(`Flying ${gl("四化")} unavailable for ${flyDate} (iztro: ${fly.error})`);
  for (const ly of fly.layers) {
    if (!ly.inEffect) console.log(`${LABEL[ly.key]}: none in effect (${fly.beforeBirth ? `${flyDate} is before birth` : `${flyDate} is past the last ${gl("大限")}`})`);
    else console.log(`${LABEL[ly.key]} ${gl(ly.gz)}: ${ly.mutagen.map(gl).join(gloss ? ", " : " ")}  (${gl("命宮")}→natal ${gl(ly.palace)})`);
  }
}
}

/* ---- Jyotish (sidereal, Lahiri) ---- */
if (want("jyotish")) {
  /* every formula and rule of this section is in core-jyotish.js, shared with the site; this block only formats */
  const J = require("./core-jyotish.js");
  /* --gloss: everything this block prints goes through glossLine, which puts the English after each Sanskrit term */
  const console = gloss ? { log: (text) => globalThis.console.log(text.split("\n").map((l) => J.glossLine(l)).join("\n")) } : globalThis.console;
  const j = J.compute(A, { ut, rows, asc, mc, lat, lon, clockoff, date, asof: asofD, unborn, satNow: bodyLon("Saturn", asofD) }, "plain");
  const RASI = J.RASI, RASI3 = J.RASI3, AB = J.GRAHA_AB, gs = j.grahas;
  const fmtS = (L) => { const q = J.sidDegMin(L);   /* whole minutes; never 60′, never 30° */
    return `${String(q.deg).padStart(2)}°${String(q.min).padStart(2, "0")}′ ${RASI[q.sign]}`; };
  const [am, amin] = J.ayanDegMin(j.ayan);
  console.log(`\n=== JYOTISH (Lahiri ayanamsa ${am}°${String(amin).padStart(2,"0")}′, mean-node Rahu, whole-sign) ===`);
  if (gloss) for (const line of J.GLOSS_KEY) process.stdout.write(line + "\n");
  for (const g of gs)
    console.log(`${g.body.padEnd(8)} ${fmtS(g.lon)}  H${String(g.house).padEnd(3)} ${g.nak.name} (${g.nak.pada}) [${g.nak.lord}]  D9 ${RASI[g.nav]}${g.rx && g.body !== "Lagna" ? "  Rx" : ""}`);
  /* vargas (Parashara): the D1-D30 table, then D16-D60 and Vimsopaka with --full; one set of rules (core-jyotish.js vargaSignAt) */
  console.log(`Vargas (Parashara):  ${J.VARGA_ORDER.map(v => v.padEnd(4)).join(" ")}`);
  for (const v of j.vargas)
    console.log(`  ${v.body.padEnd(18)} ${J.VARGA_ORDER.map(k => RASI3[v.signs[k]].padEnd(4)).join(" ")}${v.vargottama ? " vargottama" : ""}`);
  if (full) { for (const line of X.higherVargaLines(gs, RASI3)) console.log(line);   /* D16-D60, shared with the site (extras.js vargaSign) */
    console.log(X.vimsopakaLine(gs)); }
  for (const line of X.charaKarakas(gs, karakaScheme === "8" ? 8 : 7)) console.log(line);   /* --karakas 8 adds Rahu and Pitrikaraka */
  for (const line of X.ashtakavarga(gs, avVariant)) console.log(line);   /* --av, validated with the other options */
  { /* shadbala (shadbala.js). --sb takes a comma list of convention switches; --full adds the sub-parts */
    const SB = require("./shadbala.js");   /* sbOpts parsed and validated with the other options */
    for (const line of SB.report(A, j.sbIn, sbOpts, full)) console.log(line); }
  /* panchanga + sadhe sati */
  {
    /* sunrise-based vara, shown only when it differs from the civil one (same backward sunrise search as shadbala.js) */
    const riseNote = j.panch.riseVara ? `; sunrise-based vara: ${j.panch.riseVara}` : "";
    console.log(`Panchanga: ${j.panch.vara} · ${j.panch.paksha} ${j.panch.tithi} · ${j.panch.ny} yoga · ${j.panch.kar} karana  [vara from civil date; Vedic day is sunrise→sunrise${riseNote}]`);
    /* an unborn chart has no phase to be in: the geometry is still printed, the verdict is not */
    console.log(`Sadhe Sati ${asofTag}: transit Saturn ${RASI[j.sadhe.satSign]}, ${X.ord(j.sadhe.h)} from natal Moon → ${unborn ? unbornNote + ", no phase applies" : j.sadhe.phase}`);
  }
  /* vimshottari: the current mahadasha's antardashas, or every mahadasha's with --full */
  console.log(`Vimshottari (dasha year 365.25d; balance at birth: ${j.balance.lord} ${j.balance.years.toFixed(2)}y${unborn ? `; ${unbornNote}, listed from birth` : j.dashaEnded ? `; the 120-year round ended ${J.fmtYM(j.dashaEnded)}, so no period is marked` : ""}):`);
  console.log(j.mds.map(m => `${AB[m.lord]}@${J.fmtYM(m.start)}${m.current ? "◀" : ""}`).join("  "));
  for (const md of (full ? j.mds : [j.curMd]))
    console.log("  " + md.ads.map(a => `${AB[md.lord]}/${AB[a.lord]}@${J.fmtYM(a.start)}${a.current ? "◀" : ""}`).join("  "));
  /* drishti */
  console.log(`Drishti (sign-based, nodal omitted): ${j.asp.map(a => `${AB[a.body]} H${a.house}→${a.hits.join(",")}`).join("  ")}`);
  /* yogas */
  {
    console.log(`Yogas (mechanical; Moon ${j.waxing ? "waxing" : "waning"}; benefics ${j.benefics.join(",")}${j.mercAfflicted ? "; Mercury counted malefic" : ""}):`);
    if (!j.yogas.length) console.log("  — none of the tracked set forms");
    for (const yg of j.yogas)
      console.log(`  ${yg.bad ? "⚠ " : ""}${yg.name} — ${yg.rule}${yg.note ? ` (${yg.note})` : ""}`);
    /* combustion/dignity tags on the position table are in the site build; CLI shows them here */
    const tags = gs.filter(g => g.dig || g.combust)
      .map(g => `${AB[g.body]}:${[g.dig, g.combust ? "combust" : ""].filter(Boolean).join("+")}`);
    if (tags.length) console.log(`Dignity/combustion: ${tags.join("  ")}`);
  }
}

/* ---- transits (core-west.js: 12:00 UT positions, 3° orb to the natal planets) ---- */
if (transitDate) {
  const tr = CW.transits(A, transitDate, rows);
  console.log(`\n=== TRANSITS ${transitDate} (12:00 UT; Moon moves \u00B16\u00B0/half-day) ===`);
  for (const t of tr.rows) console.log(`  t${t.body.padEnd(8)} ${fmt(t.lon)}`);
  console.log("Hits (3\u00B0 orb, tightest first):");
  for (const h of tr.hits) console.log(`  t${h.t} ${h.nm} n${h.n}  orb ${degMin(h.orb)[0]}\u00B0${String(degMin(h.orb)[1]).padStart(2,"0")}\u2032`);
}

/* ---- timing: firdaria / progressions / solar arc (today) ---- */
if (want("timing")) {
  /* core-west.js: age, firdaria period (extras.js), progressed planets and angles, solar arc, directed hits */
  const tm = CW.timing(A, { ut, asof: asofD, rows, asc, mc, ramc, lat, eps, isDay, firdOpt });
  if (tm.unborn) {      /* born after the as-of date: nothing to direct yet; releasing and profections list from birth */
    console.log(`\n=== TIMING (${asofTag}, not born yet) ===`);
    console.log("Firdaria, progressions, solar arc: not born yet \u2014 nothing in effect");
  } else {
  const f = tm.f, fA = (yy) => CW.ageYm(ut, yy);
  console.log(`\n=== TIMING (${asofTag}, age ${tm.ageY.toFixed(2)}) ===`);
  console.log(`Firdaria: ${f.major}${f.sub ? " / " + f.sub : ""} — major ${fA(f.mStart)}\u2013${fA(f.mEnd)}` +
    (f.sub ? `, sub until ${fA(f.subEnd)}` : "") + `  [${tm.fLabel}]`);
  console.log(`Solar arc: ${tm.arc.toFixed(2)}\u00B0`);
  for (const pr of tm.prog) console.log(`  p${pr.body.padEnd(8)} ${fmt(pr.lon)}`);
  /* progressed angles: solar-arc MC with the Ascendant rising under it, then Naibod in RA as the alternative */
  for (const r of tm.pAngles) console.log(`  ${r.label.padEnd(9)} ${fmt(r.lon)}  ${r.note}`);
  console.log("Directed hits (1\u00B0 orb):");
  for (const x of tm.hits) console.log(`  ${x.tag} ${x.t} ${x.nm} n${x.n}  ${x.orb.toFixed(2)}\u00B0`);
  }
  for (const line of X.zodiacalReleasing({ fortune: westLots.fortune, spirit: westLots.spirit, ut, asof: asofD, asofYmd })) console.log(line);
  for (const line of X.profections({ asc, birth: date, asof: asofD, asofYmd })) console.log(line);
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
