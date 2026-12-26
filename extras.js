/* seidan extras.js — second-tier techniques shared by chart.js (Node) and the site (browser).
   Every function is pure and returns an array of text lines; engines are passed in, so the
   same code runs in both places and the two cannot drift apart.

   CONVENTIONS
   Zodiacal releasing  Valens' minor years: Aries 15, Taurus 8, Gemini 20, Cancer 25, Leo 19,
                       Virgo 20, Libra 8, Scorpio 15, Sagittarius 12, Capricorn 27, Aquarius 30,
                       Pisces 12. Years of 360 days, months of 30. Level 2 starts in the Level 1
                       sign; after a full circuit (211 months) it jumps to the opposite sign
                       ("loosing of the bond", marked LB). Angular = 1st/4th/7th/10th sign from
                       the Lot of Fortune; the 10th is the usual "peak".
   Profections         Whole-sign from the Ascendant, one sign a year from each birthday.
   Solar return        Moment the Sun returns to its natal longitude, cast for the birthplace
                       unless another place is given. Whole-sign houses.
   BaZi extras         Na yin, the day master's twelve life stages, conception pillar and the
                       two palaces come straight from lunar-javascript. Relations use the same
                       tables as synastry.js. "Now" = the as-of date.
   Chara karakas       Seven-karaka scheme (Sun..Saturn), ranked by degree within the sign;
                       eight-karaka scheme (with Rahu and Pitrikaraka) on request.
   Higher vargas       D16 D20 D24 D27 D40 D45 D60 by the traditional Parashara rules (vargaSign).
   Vimsopaka bala      Shodashavarga weights; own sign 20, else compound relationship with the lord.
   Progressed angles   Default: progressed MC = natal MC + solar arc in longitude (progressed Sun
                       minus natal Sun; "solar arc MC", the Solar Fire default); the progressed
                       Ascendant is the degree rising under that MC at the birth latitude.
                       Alternative, labelled "alt": Naibod in right ascension, RAMC + 0°59′08.33″
                       for each year of life, MC and Ascendant both taken from that RAMC.
   Directed angles     Solar arc: natal Asc and natal MC plus the arc, like every other point.
   Firdaria            Years: Sun 10, Venus 8, Mercury 13, Moon 9, Saturn 11, Jupiter 12, Mars 7,
                       North Node 3, South Node 2 (75). Day order starts from the Sun, night
                       order from the Moon; the node periods have no sub-periods.
                       subs "proportional" (default, as before): major x sub-lord's years / 70.
                       subs "equal": seven equal parts, the medieval standard. Both start with
                       the major lord and run in Chaldean order.
                       nodes "middle" (default, as before): by night the nodes follow Mars
                       (Moon Saturn Jupiter Mars NN SN Sun Venus Mercury; Bonatti as Zoller
                       reads him). nodes "end": the nodes close the cycle at ages 70-75 by
                       night as well (Moon Saturn Jupiter Mars Sun Venus Mercury NN SN; Abu
                       Ma'shar, al-Biruni). By day the two are the same.
   Porphyry cusps      Each quadrant between the angles cut in three equal parts of longitude.
                       Used only where Placidus is undefined (inside the polar circles).
   Angles and obliquity  The functions below take asc, mc, ramc, latitude and obliquity (all in
                       degrees) as arguments; nothing here fixes the obliquity. */
(function () {
"use strict";
const IS_NODE = typeof module !== "undefined" && !!module.exports;
const SIGNS = ["Aries","Taurus","Gemini","Cancer","Leo","Virgo","Libra","Scorpio","Sagittarius","Capricorn","Aquarius","Pisces"];
const DOMICILE = ["Mars","Venus","Mercury","Moon","Sun","Mercury","Venus","Mars","Jupiter","Saturn","Saturn","Jupiter"];
const D2R = Math.PI / 180, R2D = 180 / Math.PI, DAY = 864e5;
/* true obliquity of the ecliptic at instant t, radians (mean + nutation, as the Swiss Ephemeris uses for the angles) */
const obliquity = (A, t) => A.e_tilt(A.MakeTime(t)).tobl * D2R;
const n360 = (x) => ((x % 360) + 360) % 360;
const ymd = (ms) => new Date(ms).toISOString().slice(0, 10);
const ym = (ms) => new Date(ms).toISOString().slice(0, 7);
/* THE display rule for printed degrees and minutes, shared by the CLI and the site: TRUNCATE to the
   arcminute (floor of the absolute value; the traditional convention). 29°59′59″ prints 29°59′, never 30°00′
   or 0°00′ of the next sign, so a printed sign is always the body's real sign. The 1e-9 only absorbs float
   noise (0.25*60 = 14.999999…); it is far below an arcsecond. Display only: no computed value goes through these. */
const degMin = (x) => { const t = Math.floor(Math.abs(x) * 60 + 1e-9); return [Math.floor(t / 60), t % 60]; };
const fmtDegMin = (x) => { const [d, m] = degMin(x); return `${d}°${String(m).padStart(2, "0")}′`; };
/* [sign 0..11, degree 0..29, minute 0..59] of an ecliptic longitude, truncated */
const signDegMin = (L) => { const x = n360(L), s = Math.min(11, Math.floor(x / 30)), t = Math.min(1799, Math.floor((x - s * 30) * 60 + 1e-9));
  return [s, Math.floor(t / 60), t % 60]; };
const fmt = (L) => { const [s, d, m] = signDegMin(L); return `${d}°${String(m).padStart(2, "0")}′ ${SIGNS[s]}`; };
const ord = (n) => n + (n === 1 ? "st" : n === 2 ? "nd" : n === 3 ? "rd" : "th");

/* ---------------- zodiacal releasing ---------------- */
const ZR_YEARS = [15, 8, 20, 25, 19, 20, 8, 15, 12, 27, 30, 12];
function zrLevel1(lotSign, birthMs, untilMs) {
  const out = []; let t = birthMs, s = lotSign;
  while (t < untilMs) { const end = t + ZR_YEARS[s] * 360 * DAY; out.push({ sign: s, start: t, end }); t = end; s = (s + 1) % 12; }
  return out;
}
function zrLevel2(l1) {
  const out = []; let t = l1.start, s = l1.sign, n = 0;
  while (t < l1.end) {
    const lb = n === 12;
    if (lb) s = (l1.sign + 6) % 12;                    /* loosing of the bond: jump to the opposite sign */
    const end = Math.min(t + ZR_YEARS[s] * 30 * DAY, l1.end);
    out.push({ sign: s, start: t, end, lb });
    t = end; s = (s + 1) % 12; n++;
  }
  return out;
}
function zodiacalReleasing(o) {     /* o: { fortune, spirit, ut:Date, asof:Date, asofYmd (optional: the day to print for it) } */
  const L = [], now = o.asof.getTime(), fSign = Math.floor(o.fortune / 30);
  const ang = (s) => { const h = ((s - fSign + 12) % 12) + 1; return [1, 4, 7, 10].includes(h) ? ` [${ord(h)} from Fortune${h === 10 ? ", peak" : ""}]` : ""; };
  L.push(`Zodiacal releasing (as of ${o.asofYmd || ymd(now)}${now < o.ut.getTime() ? ", not born yet: listed from birth" : ""}; 360-day years; LB = loosing of the bond):`);
  for (const [name, lot] of [["Spirit", o.spirit], ["Fortune", o.fortune]]) {
    const l1s = zrLevel1(Math.floor(lot / 30), o.ut.getTime(), Math.max(now, o.ut.getTime()) + 40 * 360 * DAY);
    const found = l1s.find(p => now >= p.start && now < p.end), cur = found || l1s[0];   /* none found = not born yet: list from birth, no "now" marks */
    L.push(`  From ${name} (${fmt(lot)}):`);
    L.push("    L1: " + l1s.map(p => `${SIGNS[p.sign]} ${ym(p.start)}${p === found ? " ◀" : ""}`).join("  "));
    const l2s = zrLevel2(cur), j = l2s.findIndex(p => now >= p.start && now < p.end), i = Math.max(0, j);
    for (const p of l2s.slice(i, i + 5))
      L.push(`    L2: ${SIGNS[cur.sign]} / ${SIGNS[p.sign].padEnd(11)} ${ymd(p.start)} → ${ymd(p.end)}${found && j >= 0 && p === l2s[i] ? "  ◀ now" : ""}${p.lb ? "  LB" : ""}${ang(p.sign)}`);
  }
  return L;
}

/* ---------------- profections ---------------- */
function profections(o) {           /* o: { asc, birth:"YYYY-MM-DD", asof:Date, asofYmd (the calendar day to go by, optional: without it the UT day of asof), years } */
  const [y, m, d] = o.birth.split("-").map(Number), day = o.asofYmd || ymd(o.asof.getTime()), [ay, am, ad] = day.split("-").map(Number);
  let age = ay - y;
  if (am < m || (am === m && ad < d)) age--;
  const unborn = age < 0, ascS = Math.floor(o.asc / 30);   /* born after the as-of date: list from birth, no current mark */
  const L = [`Annual profections (whole-sign from the Ascendant, changing at each birthday${unborn ? `; not born yet as of ${day}, listed from birth` : ""}):`];
  if (unborn) age = 0;
  /* born on 29 February: in a common year the age turns on 1 March (as in the count above), and that date is printed */
  const from = (Y) => new Date(Date.UTC(Y, m - 1, d)).toISOString().slice(0, 10);
  for (let k = 0; k < (o.years || 6); k++) { const ag = age + k, s = (ascS + (ag % 12)) % 12;
    L.push(`  age ${String(ag).padStart(2)} (from ${from(y + ag)}): ${ord((ag % 12) + 1)} house, ${SIGNS[s]} — lord of the year ${DOMICILE[s]}${k === 0 && !unborn ? "  ◀" : ""}`); }
  return L;
}

/* ---------------- solar return ---------------- */
/* the moment of the return in a year: o: { natalSun (longitude), year, ut (birth instant), birth? "YYYY-MM-DD" civil birth date }
   -> the library's time object (.date is the instant), or null. One copy for solarReturn below and core-board.js. */
function solarReturnMoment(A, o) {
  /* search around the civil birthday in YEAR when given: the UT date is a day off for births near
     local midnight, which picked the next year's return for a 1 January birth east of Greenwich */
  const [bm, bd] = o.birth ? o.birth.split("-").slice(1).map(Number) : [o.ut.getUTCMonth() + 1, o.ut.getUTCDate()];
  const start = new Date(Date.UTC(o.year, bm - 1, bd) - 3 * DAY);
  /* over five centuries or more the return drifts up to three days from the birthday: look wider when it is not there */
  return A.SearchSunLongitude(o.natalSun, start, 8) || A.SearchSunLongitude(o.natalSun, new Date(start.getTime() - 3 * DAY), 14);
}
function solarReturn(A, o) {        /* o: { rows (natal), asc (natal), ut, year, lat, lon, birth? "YYYY-MM-DD" civil birth date, asof? Date, asofYmd? its day (only the site passes them: its return is "for the as-of year", so an unborn chart has none) } */
  if (o.asof && o.asof.getTime() < o.ut.getTime()) return [`Solar return: not born yet as of ${o.asofYmd || ymd(o.asof.getTime())}`];
  /* an explicit year before the birth year (CLI --return) is still cast, and tagged */
  const preBirth = o.year < (o.birth ? +o.birth.slice(0, 4) : o.ut.getUTCFullYear()) ? ` \u2014 before birth (born ${o.birth || ymd(o.ut.getTime())})` : "";
  const bodyLon = (name, t) => name === "Sun" ? A.SunPosition(t).elon : name === "Moon" ? A.EclipticGeoMoon(t).lon : A.Ecliptic(A.GeoVector(A.Body[name], t, true)).elon;
  const natalSun = o.rows.find(r => r.body === "Sun").lon;
  const hit = solarReturnMoment(A, { natalSun, year: o.year, ut: o.ut, birth: o.birth });
  if (!hit) return [`Solar return ${o.year}: not found`];
  const t = hit.date, gast = A.SiderealTime(t), ramc = n360((gast + o.lon / 15) * 15), EPS = obliquity(A, t);
  const mc = n360(Math.atan2(Math.sin(ramc * D2R), Math.cos(ramc * D2R) * Math.cos(EPS)) * R2D);
  let asc = n360(Math.atan2(Math.cos(ramc * D2R), -(Math.sin(ramc * D2R) * Math.cos(EPS) + Math.tan(o.lat * D2R) * Math.sin(EPS))) * R2D);
  if (n360(asc - mc) > 180) asc = n360(asc + 180);   /* polar circle: take the rising point, not the setting one */
  const hs = (ref, L) => ((Math.floor(L / 30) - Math.floor(ref / 30) + 12) % 12) + 1;
  /* printed to the nearest minute (it used to be cut off); Date carries the hour and the day */
  const L = [`Solar return ${o.year}: ${new Date(Math.round(t.getTime() / 60e3) * 60e3).toISOString().slice(0, 16).replace("T", " ")} UT, cast for ${o.lat.toFixed(2)}, ${o.lon.toFixed(2)}${preBirth}`];
  L.push(`  Return Asc ${fmt(asc)} (natal ${ord(hs(o.asc, asc))} house) · MC ${fmt(mc)} · ruler of the return Asc: ${DOMICILE[Math.floor(asc / 30)]}`);
  L.push("  planet     position              return house / natal house");
  for (const b of ["Sun","Moon","Mercury","Venus","Mars","Jupiter","Saturn"]) { const x = bodyLon(b, t);
    L.push(`  ${b.padEnd(10)} ${fmt(x).padEnd(21)} ${String(hs(asc, x)).padStart(2)} / ${hs(o.asc, x)}`); }
  return L;
}

/* ---------------- angles from the RAMC (arguments in degrees, obliquity included) ---------------- */
function mcOfRamc(ramc, eps) { const r = ramc * D2R; return n360(Math.atan2(Math.sin(r), Math.cos(r) * Math.cos(eps * D2R)) * R2D); }
function ramcOfMc(mc, eps) { const l = mc * D2R; return n360(Math.atan2(Math.sin(l) * Math.cos(eps * D2R), Math.cos(l)) * R2D); }
function ascOfRamc(ramc, lat, eps) {
  const r = ramc * D2R, e = eps * D2R, mc = mcOfRamc(ramc, eps);
  let asc = n360(Math.atan2(Math.cos(r), -(Math.sin(r) * Math.cos(e) + Math.tan(lat * D2R) * Math.sin(e))) * R2D);
  if (n360(asc - mc) > 180) asc = n360(asc + 180);   /* polar circle: the rising point, 0-180 deg ahead of the MC */
  return asc;
}

/* ---------------- progressed and directed angles ---------------- */
const NAIBOD = 59 / 60 + 8.33 / 3600;   /* mean daily motion of the Sun, degrees: one year of life in the Naibod key */
function progressedAngles(o) {      /* o: { mc, ramc, lat, eps, arc (progressed Sun - natal Sun), years (age) } -> { sa:{mc,asc,ramc}, naibod:{mc,asc,ramc} } */
  const saMc = n360(o.mc + o.arc), saRamc = ramcOfMc(saMc, o.eps);
  const nbRamc = n360(o.ramc + NAIBOD * o.years);
  return { sa: { mc: saMc, ramc: saRamc, asc: ascOfRamc(saRamc, o.lat, o.eps) },
           naibod: { mc: mcOfRamc(nbRamc, o.eps), ramc: nbRamc, asc: ascOfRamc(nbRamc, o.lat, o.eps) } };
}
function progressedAngleRows(o) {   /* same o -> [{ label, lon, note }] in print order, for the CLI and the site alike */
  const p = progressedAngles(o);
  return [{ label: "pMC", lon: p.sa.mc, note: "solar arc in longitude (natal MC + arc)" },
          { label: "pAsc", lon: p.sa.asc, note: "rising under that MC at the birth latitude" },
          { label: "pMC alt", lon: p.naibod.mc, note: "Naibod in right ascension (RAMC + 0°59′08″ a year)" },
          { label: "pAsc alt", lon: p.naibod.asc, note: "rising under the Naibod MC" }];
}
function directedAngles(o) {        /* o: { asc, mc, arc } -> solar-arc directed angles, shaped like the directed planets */
  return [{ body: "Asc", lon: n360(o.asc + o.arc) }, { body: "MC", lon: n360(o.mc + o.arc) }];
}

/* ---------------- firdaria ---------------- */
const FIRD_YEARS = { Sun: 10, Venus: 8, Mercury: 13, Moon: 9, Saturn: 11, Jupiter: 12, Mars: 7, NNode: 3, SNode: 2 };
const FIRD_CHALDEAN = ["Sun", "Venus", "Mercury", "Moon", "Saturn", "Jupiter", "Mars"];
const isNode = (x) => x === "NNode" || x === "SNode";
function firdariaOrder(isDay, nodes) {
  if (isDay) return FIRD_CHALDEAN.concat(["NNode", "SNode"]);
  return nodes === "end" ? ["Moon", "Saturn", "Jupiter", "Mars", "Sun", "Venus", "Mercury", "NNode", "SNode"]
                         : ["Moon", "Saturn", "Jupiter", "Mars", "NNode", "SNode", "Sun", "Venus", "Mercury"];
}
function firdariaPeriods(isDay, opt) {   /* opt: { subs: "proportional"|"equal", nodes: "middle"|"end" } -> one 75-year cycle, ages in years */
  const o = opt || {}, out = []; let acc = 0;
  for (const lord of firdariaOrder(isDay, o.nodes)) {
    const years = FIRD_YEARS[lord], p = { lord, years, start: acc, end: acc + years, subs: [] };
    if (!isNode(lord)) {
      const si = FIRD_CHALDEAN.indexOf(lord); let sacc = acc;
      for (let k = 0; k < 7; k++) {
        const sl = FIRD_CHALDEAN[(si + k) % 7], len = o.subs === "equal" ? years / 7 : years * FIRD_YEARS[sl] / 70;
        p.subs.push({ lord: sl, start: sacc, end: k === 6 ? p.end : sacc + len }); sacc += len;   /* the last one ends with the major period, exactly */
      }
    }
    out.push(p); acc += years;
  }
  return out;
}
function firdariaAt(isDay, ageY, opt) {  /* -> { major, years, mStart, mEnd, sub (or null), subStart, subEnd, cycles }; ages from birth (cycle n starts at age 75n) */
  const a = ageY % 75, P = firdariaPeriods(isDay, opt), p = P.find(x => a < x.end) || P[P.length - 1];
  const s = p.subs.find(x => a < x.end) || null;
  const cycles = Math.round((ageY - a) / 75), c0 = 75 * cycles;   /* from the remainder itself, so cycle and period never disagree */
  return { major: p.lord, years: p.years, mStart: c0 + p.start, mEnd: c0 + p.end, sub: s ? s.lord : null, subStart: s ? c0 + s.start : 0, subEnd: s ? c0 + s.end : 0, cycles };
}
function firdariaLabel(isDay, opt) {     /* the convention tag printed with the firdaria line */
  const o = opt || {};
  return (o.nodes === "end" ? (isDay ? "nodes at the end (day chart: the same in both orders)" : "nodes at the end, after Mercury") : "nodes follow Mars") +
    "; " + (o.subs === "equal" ? "subs equal sevenths" : "subs ×yrs/70");
}

/* ---------------- Porphyry cusps ---------------- */
function porphyryCusps(asc, mc) {   /* -> array, index 1..12; always defined */
  const c = new Array(13), q1 = n360(asc - mc), q2 = n360(mc + 180 - asc);   /* MC -> Asc, Asc -> IC */
  c[10] = n360(mc); c[11] = n360(mc + q1 / 3); c[12] = n360(mc + 2 * q1 / 3);
  c[1] = n360(asc); c[2] = n360(asc + q2 / 3); c[3] = n360(asc + 2 * q2 / 3);
  for (let h = 4; h <= 9; h++) c[h] = n360(c[h > 6 ? h - 6 : h + 6] + 180);
  return c;
}
function cuspHouse(cusps, L) {      /* house (1-12) of longitude L in any quadrant system given as cusps[1..12] */
  for (let h = 1; h <= 12; h++) { const a = cusps[h], b = cusps[h === 12 ? 1 : h + 1]; if (n360(L - a) < n360(b - a)) return h; }
  return 0;
}
const PORPHYRY_NOTE = "Placidus undefined at this latitude; Porphyry shown";

/* ---------------- BaZi extras ---------------- */
const STAGE = { "长生":"Birth","長生":"Birth","沐浴":"Bath","冠带":"Capping","冠帶":"Capping","临官":"Office","臨官":"Office","帝旺":"Peak",
                "衰":"Decline","病":"Sickness","死":"Death","墓":"Tomb","绝":"Extinction","絕":"Extinction","胎":"Embryo","养":"Nurture","養":"Nurture" };
/* ---------------- shared English glosses (site toggle and chart.js --gloss) ----------------
   One dictionary for both. Keys are exactly the strings the engines emit: iztro in zh-CN gives
   simplified characters (红鸾, 华盖), the in-house 神煞 tables use traditional ones (紅鸞, 華蓋),
   so some concepts appear under both forms with the same wording. Style: the 14 major and 14
   minor Zi Wei stars are transliterated; everything else is a short translated name.
   A run of stems and branches that is not a key (丙辰, 寅卯, 甲戊庚) is glossed by parts with
   pinyin stems and animal branches, the way synastry.js names them: Bing-Dragon, Tiger Rabbit. */
const GLOSS = Object.assign({
  /* ZWDS palaces */
  "命宫":"Life","兄弟":"Siblings","夫妻":"Spouse","子女":"Children","财帛":"Wealth","疾厄":"Health",
  "迁移":"Travel","仆役":"Friends","官禄":"Career","田宅":"Property","福德":"Wellbeing","父母":"Parents",
  /* 14 major stars */
  "紫微":"Zi Wei","天机":"Tian Ji","太阳":"Sun","武曲":"Wu Qu","天同":"Tian Tong","廉贞":"Lian Zhen",
  "天府":"Tian Fu","太阴":"Moon","贪狼":"Tan Lang","巨门":"Ju Men","天相":"Tian Xiang","天梁":"Tian Liang",
  "七杀":"Qi Sha / 7 Killings","破军":"Po Jun",
  /* 14 minor stars */
  "左辅":"Zuo Fu","右弼":"You Bi","文昌":"Wen Chang","文曲":"Wen Qu","天魁":"Tian Kui","天钺":"Tian Yue",
  "禄存":"Lu Cun","天马":"Tian Ma","擎羊":"Qing Yang","陀罗":"Tuo Luo","火星":"Fire Star","铃星":"Bell Star",
  "地空":"Di Kong","地劫":"Di Jie",
  /* brightness, four transformations (simplified from iztro; traditional in the CLI's own header), bureaus */
  "庙":"exalted","旺":"strong","得":"good","利":"fair","平":"neutral","不":"weak","陷":"fallen",
  "禄":"Lu","权":"Quan","科":"Ke","忌":"Ji","祿":"Lu","權":"Quan",
  "水二局":"Water-2","木三局":"Wood-3","金四局":"Metal-4","土五局":"Earth-5","火六局":"Fire-6",
  /* stems and branches */
  "甲":"yang wood","乙":"yin wood","丙":"yang fire","丁":"yin fire","戊":"yang earth","己":"yin earth",
  "庚":"yang metal","辛":"yin metal","壬":"yang water","癸":"yin water",
  "子":"Rat","丑":"Ox","寅":"Tiger","卯":"Rabbit","辰":"Dragon","巳":"Snake","午":"Horse","未":"Goat",
  "申":"Monkey","酉":"Rooster","戌":"Dog","亥":"Pig",
  /* ten gods (lunar-javascript prints 七杀 for 偏官; it shares the star's entry above) */
  "比肩":"Friend","劫财":"Rob Wealth","食神":"Eating God","伤官":"Hurting Officer","正财":"Direct Wealth",
  "偏财":"Indirect Wealth","正官":"Direct Officer","正印":"Direct Resource","偏印":"Indirect Resource","日主":"Day Master",
  /* BaZi 神煞 (in-house tables, traditional characters) */
  "華蓋":"Canopy","天乙貴人":"Heavenly Noble","天喜":"Sky Happiness","桃花":"Peach Blossom","驛馬":"Travel Horse",
  "將星":"General Star","羊刃":"Yang Blade","紅鸞":"Red Phoenix","空亡":"Void",
  /* ZWDS adjective stars 杂曜: the 38 iztro places by default ... */
  "红鸾":"Red Phoenix","天姚":"Heavenly Beauty","咸池":"Salty Pool","解神":"Relief Spirit","年解":"Year Relief",
  "三台":"Three Terraces","八座":"Eight Seats","恩光":"Grace Light","天贵":"Heavenly Honour",
  "龙池":"Dragon Pool","凤阁":"Phoenix Pavilion","天才":"Heavenly Talent","天寿":"Heavenly Longevity",
  "台辅":"Terrace Aide","封诰":"Imperial Decree","天巫":"Heavenly Shaman","华盖":"Canopy",
  "天官":"Heavenly Official","天福":"Heavenly Fortune","天厨":"Heavenly Kitchen","天月":"Heavenly Moon",
  "天德":"Heavenly Virtue","月德":"Monthly Virtue","天空":"Sky Void","旬空":"Xun Void","截路":"Blocked Road",
  "孤辰":"Lone Star","寡宿":"Widow Star","蜚廉":"Fei Lian (slander)","破碎":"Shattered",
  "天刑":"Heavenly Punishment","阴煞":"Yin Sha","天哭":"Heavenly Weeping","天虚":"Heavenly Emptiness",
  "天使":"Heavenly Messenger","天伤":"Heavenly Injury",
  /* ... and the ones it places only under its 中州 setting (the site does not use it) */
  "龙德":"Dragon Virtue","截空":"Cut-off Void","劫杀":"Robbery Sha","旬中":"Mid-Xun",
  /* 博士 twelve spirits */
  "博士":"Scholar","力士":"Strongman","青龙":"Azure Dragon","小耗":"Minor Loss","将军":"General","奏书":"Memorial",
  "飞廉":"Fei Lian (gossip)","喜神":"Joy Spirit","病符":"Sickness Charm","大耗":"Major Loss","伏兵":"Ambush","官府":"Court",
  /* 歲前 twelve (not rendered at present) */
  "岁建":"Year Founder","晦气":"Gloom","丧门":"Mourning Gate","贯索":"Binding Rope","官符":"Lawsuit Charm",
  "岁破":"Year Breaker","白虎":"White Tiger","吊客":"Condoler",
  /* 將前 twelve (not rendered at present) */
  "将星":"General Star","攀鞍":"Mounting Saddle","岁驿":"Travel Horse","息神":"Resting Spirit","劫煞":"Robbery Sha",
  "灾煞":"Disaster Sha","天煞":"Heaven Sha","指背":"Backbiting","月煞":"Moon Sha","亡神":"Lost Spirit",
  /* na yin 納音, the thirty names lunar-javascript prints */
  "海中金":"Sea Metal","炉中火":"Furnace Fire","大林木":"Great Forest Wood","路旁土":"Roadside Earth",
  "剑锋金":"Sword-Edge Metal","山头火":"Mountain-Top Fire","涧下水":"Ravine Water","城头土":"City-Wall Earth",
  "白蜡金":"White Wax Metal","杨柳木":"Willow Wood","泉中水":"Spring Water","屋上土":"Rooftop Earth",
  "霹雳火":"Thunderbolt Fire","松柏木":"Pine-Cypress Wood","长流水":"Long River Water","沙中金":"Sand Metal",
  "山下火":"Foothill Fire","平地木":"Flatland Wood","壁上土":"Wall Earth","金箔金":"Gold-Foil Metal",
  "覆灯火":"Lamp Fire","天河水":"Heavenly River Water","大驿土":"Post-Road Earth","钗钏金":"Hairpin Metal",
  "桑柘木":"Mulberry Wood","大溪水":"Great Stream Water","沙中土":"Sand Earth","天上火":"Heavenly Fire",
  "石榴木":"Pomegranate Wood","大海水":"Ocean Water",
  /* the almanac's 28 day mansions 宿 ... */
  "角":"Horn","亢":"Neck","氐":"Root","房":"Room","心":"Heart","尾":"Tail","箕":"Winnowing Basket",
  "斗":"Dipper","牛":"Ox","女":"Girl","虚":"Emptiness","危":"Rooftop","室":"Encampment","壁":"Wall",
  "奎":"Legs","娄":"Bond","胃":"Stomach","昴":"Hairy Head","毕":"Net","觜":"Turtle Beak","参":"Three Stars",
  "井":"Well","鬼":"Ghost","柳":"Willow","星":"Star","张":"Extended Net","翼":"Wings","轸":"Chariot",
  /* ... their animals (牛 is shared with the mansion) and the day's verdict */
  "蛟":"Flood Dragon","龙":"Dragon","貉":"Raccoon Dog","兔":"Rabbit","狐":"Fox","虎":"Tiger","豹":"Leopard",
  "獬":"Xiezhi","蝠":"Bat","鼠":"Rat","燕":"Swallow","猪":"Pig","獝":"Porcupine","狼":"Wolf","狗":"Dog",
  "彘":"Pheasant","鸡":"Rooster","乌":"Crow","猴":"Monkey","猿":"Ape","犴":"Wild Dog","羊":"Goat",
  "獐":"River Deer","马":"Horse","鹿":"Deer","蛇":"Snake","蚓":"Earthworm",
  "吉":"auspicious","凶":"inauspicious",
  /* labels */
  "年":"year","月":"month","日":"day","時":"hour","从年":"from year branch","从日":"from day branch",
  "日干":"day stem","年干":"year stem","天乙":"Heavenly Noble","神煞":"symbolic stars","十神":"ten gods",
  "藏":"hidden","歲":"yrs","身":"Body","身宫":"Body palace","命宮":"Life palace","杂曜":"minor stars","大限":"decade","四化":"four transformations",
}, STAGE);   /* the twelve life stages, simplified and traditional, as already worded for the BaZi extras */
const STEM_PY = { "甲":"Jia","乙":"Yi","丙":"Bing","丁":"Ding","戊":"Wu","己":"Ji","庚":"Geng","辛":"Xin","壬":"Ren","癸":"Gui" };
const BRANCH_EN = { "子":"Rat","丑":"Ox","寅":"Tiger","卯":"Rabbit","辰":"Dragon","巳":"Snake","午":"Horse","未":"Goat","申":"Monkey","酉":"Rooster","戌":"Dog","亥":"Pig" };
/* a run of two or more stems/branches -> "Bing-Dragon" (a stem-branch pair) or "Tiger Rabbit" / "Jia Wu Geng"; "" if not such a run */
function glossParts(s) {
  if (typeof s !== "string" || s.length < 2) return "";
  const parts = [];
  for (const ch of s) { const en = STEM_PY[ch] || BRANCH_EN[ch]; if (!en) return ""; parts.push(en); }
  return s.length === 2 && STEM_PY[s[0]] && BRANCH_EN[s[1]] ? parts.join("-") : parts.join(" ");
}
/* the English gloss of one emitted term, or "" when there is none */
function glossOf(term) { return (typeof term === "string" && (Object.prototype.hasOwnProperty.call(GLOSS, term) ? GLOSS[term] : glossParts(term))) || ""; }
/* lunar date in figures, for the hanzi date strings: (1990, 5, 9, true) -> "lunar 1990, leap month 5, day 9" */
function lunarDateGloss(y, m, d, leap) { return `lunar ${y}, ${leap ? "leap " : ""}month ${Math.abs(m)}, day ${d}`; }

/* ---------------- luck pillars (大運) by their real start dates ----------------
   lunar-javascript's DaYun.getStartYear() is a calendar year, so "is this pillar current" tested by
   year flipped on 1 January. The first pillar really starts at yun.getStartSolar() (birth plus the
   start offset, in the same chart clock baziLunar() uses) and each later one ten years after.
   luckPillars -> [{ pillar (DaYun), start, end }] with dates as "YYYY-MM-DD" (end exclusive);
   currentLuck -> the entry in effect on the calendar date ymd, or null before the first pillar
   starts (童限) and after the last one listed ends. Sixteen are listed by default (about 150
   years), so a centenarian's current pillar and its handover are still found. */
function luckPillars(yun, n) {
  const s0 = yun.getStartSolar();
  return yun.getDaYun(n || 17).filter(p => p.getGanZhi()).map((p, i) => ({ pillar: p, start: s0.nextYear(10 * i).toYmd(), end: s0.nextYear(10 * (i + 1)).toYmd() }));
}
function currentLuck(yun, ymdStr, n) { return luckPillars(yun, n).find(x => ymdStr >= x.start && ymdStr < x.end) || null; }
/* ---------------- BaZi lunar object with solar terms in the chart's own clock ----------------
   lunar-javascript works out the solar terms (節) in Beijing time (UTC+8) and compares them with
   whatever clock time it is handed. The chart hands it true solar (or standard) local time, so
   away from 120°E the year and month pillars switched at the wrong instant (New York: 13 hours
   late) and the luck-pillar start age was measured across two clocks. Given the birth instant
   (utMs), this returns a lunar object whose day and hour still come from the local clock but
   whose exact year/month pillars come from the same instant in Beijing time, and whose previous/
   next 節 are moved into the local clock, so getEightChar() and getYun() are consistent.
   Without utMs it returns the plain lunar object (old behaviour). */
function baziLunar(lib, ct, utMs) {
  const lunar = lib.Solar.fromYmdHms(ct.y, ct.m, ct.d, ct.hh, ct.mm, 0).getLunar();
  if (utMs == null || !lunar._p) return lunar;
  const H8 = 8 * 3600e3, b = new Date(utMs + H8);
  const lb = lib.Solar.fromYmdHms(b.getUTCFullYear(), b.getUTCMonth() + 1, b.getUTCDate(), b.getUTCHours(), b.getUTCMinutes(), b.getUTCSeconds()).getLunar();
  const shift = Date.UTC(ct.y, ct.m - 1, ct.d, ct.hh, ct.mm) - (utMs + H8);   /* Beijing clock -> chart clock */
  const moveJie = (jq) => {
    const s = jq.getSolar(), t = new Date(Date.UTC(s.getYear(), s.getMonth() - 1, s.getDay(), s.getHour(), s.getMinute(), s.getSecond()) + shift);
    const solar = lib.Solar.fromYmdHms(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate(), t.getUTCHours(), t.getUTCMinutes(), t.getUTCSeconds());
    return { getName: () => jq.getName(), getSolar: () => solar, isJie: () => true, isQi: () => false, toString: () => jq.getName() };
  };
  const out = Object.create(lunar);
  out._p = Object.assign({}, lunar._p, {
    yearGanIndexExact: lb._p.yearGanIndexExact, yearZhiIndexExact: lb._p.yearZhiIndexExact,
    monthGanIndexExact: lb._p.monthGanIndexExact, monthZhiIndexExact: lb._p.monthZhiIndexExact, eightChar: null });
  out.getPrevJie = function (wholeDay) { return wholeDay ? lunar.getPrevJie(true) : moveJie(lb.getPrevJie()); };
  out.getNextJie = function (wholeDay) { return wholeDay ? lunar.getNextJie(true) : moveJie(lb.getNextJie()); };
  return out;
}

function baziExtras(lib, o) {       /* lib: { Solar, Lunar, LunarUtil }; o: { ct:{y,m,d,hh,mm}, utMs (birth instant, optional), gender, asof:Date, asofYmd (its calendar day, optional: else the UT day), asofYearGz (that day's year pillar, optional), rel:{stemRel,branchRel}, gl (optional: term -> term with its gloss) } */
  const lunar = baziLunar(lib, o.ct, o.utMs), ec = lunar.getEightChar();
  const gl = o.gl || ((t) => t);    /* without o.gl every line is exactly as before */
  const P = [["year", ec.getYear()], ["month", ec.getMonth()], ["day", ec.getDay()], ["hour", ec.getTime()]], L = [];
  L.push(`Na yin 納音: year ${gl(ec.getYearNaYin())} · month ${gl(ec.getMonthNaYin())} · day ${gl(ec.getDayNaYin())} · hour ${gl(ec.getTimeNaYin())}`);
  const st = [ec.getYearDiShi(), ec.getMonthDiShi(), ec.getDayDiShi(), ec.getTimeDiShi()];
  L.push("Day master's life stage in each branch: " + st.map((s, i) => `${P[i][0]} ${s} ${STAGE[s] || ""}`.trim()).join(" · "));   /* already carries its English: not passed through gl */
  try { L.push(`Chinese day mansion \u5BBF (almanac cycle, not a Moon position): ${gl(lunar.getXiu())} \u00B7 animal ${gl(lunar.getAnimal())} \u00B7 ${gl(lunar.getXiuLuck())}`); } catch (e) { /* older library build */ }
  L.push(`Conception pillar 胎元 ${gl(ec.getTaiYuan())} · Life palace 命宮 ${gl(ec.getMingGong())} · Body palace 身宮 ${gl(ec.getShenGong())}`);
  if (o.rel) {
    const pairRel = (x, y) => [o.rel.stemRel(x[0], y[0]), ...o.rel.branchRel(x[1], y[1])].filter(Boolean);
    const inner = [];
    for (let i = 0; i < 4; i++) for (let k = i + 1; k < 4; k++) { const r = pairRel(P[i][1], P[k][1]); if (r.length) inner.push(`  ${P[i][0]} × ${P[k][0]}: ${r.join("; ")}`); }
    L.push("Relations inside the chart:" + (inner.length ? "" : " none"));
    L.push(...inner);
    /* current luck pillar and current year, against the natal pillars */
    const yun = ec.getYun(o.gender === "male" ? 1 : 0), asofDay = o.asofYmd || ymd(o.asof.getTime()), asY = +asofDay.slice(0, 4), dm = ec.getDay()[0];
    /* born after the as-of date: no luck pillar or year is "current" for this chart yet */
    const unborn = o.utMs != null ? o.asof.getTime() < o.utMs : asofDay < `${o.ct.y}-${String(o.ct.m).padStart(2, "0")}-${String(o.ct.d).padStart(2, "0")}`;
    if (unborn) L.push(`Luck pillar and year against the natal pillars: not born yet as of ${asofDay}`);
    /* the pillar in effect on the as-of date by its real start date (birth + start offset, then every ten years), not from 1 January of its start year */
    const cur = currentLuck(yun, asofDay), luck = cur && cur.pillar;
    /* the year pillar comes with the caller's place (core-chinese.js pillarsOn); without it, by the whole day.
       Not Lunar.fromDate(asof): that reads local getters, so 12:00 UT is already the next day east of UTC+12 */
    const yearGz = o.asofYearGz || lib.Solar.fromYmdHms(asY, +asofDay.slice(5, 7), +asofDay.slice(8, 10), 12, 0, 0).getLunar().getYearInGanZhiByLiChun();
    if (!unborn) for (const [label, gz] of [[luck ? `Luck pillar ${gl(luck.getGanZhi())} (from ${luck.getStartYear()}, age ${luck.getStartAge()})` : null, luck && luck.getGanZhi()], [`Year ${gl(yearGz)} (as of ${asofDay})`, yearGz]]) {
      if (!label) continue;
      const god = lib.LunarUtil.SHI_SHEN[dm + gz[0]] || "";
      const hits = P.map(([n, p]) => [n, pairRel(gz, p)]).filter(([, r]) => r.length).map(([n, r]) => `natal ${n}: ${r.join("; ")}`);
      L.push(`${label} — stem is ${gl(god)} to the day master — ${hits.length ? hits.join(" | ") : "no combination, clash, harm or punishment with the natal pillars"}`);
    }
    /* the years ahead: each year pillar (from Li Chun) against the natal pillars */
    L.push(`Years ahead (year pillar from Li Chun, against the natal pillars${unborn ? "; listed from the birth year" : ""}):`);
    for (let k = 1; k <= 5; k++) {
      const yy = unborn ? o.ct.y + k - 1 : asY + k, gz = lib.Solar.fromYmd(yy, 6, 15).getLunar().getYearInGanZhiByLiChun(), god = lib.LunarUtil.SHI_SHEN[dm + gz[0]] || "";
      /* the luck pillar in effect at this year's 立春 (by its real start date), and the one that takes over before the next 立春, if any */
      const jq = lib.Solar.fromYmd(yy, 6, 15).getLunar().getJieQiTable(), lc = jq["立春"].toYmd(), lcNext = jq["LI_CHUN"].toYmd();
      const lk = currentLuck(yun, lc), nx = luckPillars(yun).find(x => x.start > lc && x.start < lcNext);
      const lkTag = lk ? `luck ${gl(lk.pillar.getGanZhi())}${nx ? `, then ${gl(nx.pillar.getGanZhi())} from ${nx.start.slice(0, 7)}` : ""}` : nx ? `luck ${gl(nx.pillar.getGanZhi())} from ${nx.start.slice(0, 7)}` : "";
      const hits = P.map(([n, p]) => [n, pairRel(gz, p)]).filter(([, r]) => r.length).map(([n, r]) => `${n}: ${r.join("; ")}`);
      L.push(`  ${yy} ${gl(gz)} ${gl(god)}${lkTag ? ` (${lkTag})` : ""}: ${hits.length ? hits.join(" | ") : "quiet against the natal pillars"}`);
    }
  }
  return L;
}

/* ---------------- Behenian stars, computed for the date ----------------
   Catalogue place (ICRS/J2000 right ascension and declination, Hipparcos) plus proper motion,
   handed to astronomy-engine as a user-defined star and converted to the true ecliptic of date
   — the same pipeline the planets go through, so precession is exact, not a linear rate.
   Columns: name, RA hours, Dec degrees, proper motion in RA (mas/yr, already times cos Dec),
   proper motion in Dec (mas/yr). Conjunction by longitude only (latitude ignored), as is usual. */
const BEHENIAN = [
  ["Algol",              3 +  8 / 60 + 10.13 / 3600,   40 + 57 / 60 + 20.3 / 3600,     2.99,    -1.66],
  ["Alcyone (Pleiades)", 3 + 47 / 60 + 29.08 / 3600,   24 +  6 / 60 + 18.5 / 3600,    19.34,   -43.67],
  ["Aldebaran",          4 + 35 / 60 + 55.24 / 3600,   16 + 30 / 60 + 33.5 / 3600,    63.45,  -188.94],
  ["Capella",            5 + 16 / 60 + 41.36 / 3600,   45 + 59 / 60 + 52.8 / 3600,    75.25,  -426.89],
  ["Sirius",             6 + 45 / 60 +  8.92 / 3600, -(16 + 42 / 60 + 58.0 / 3600), -546.01, -1223.07],
  ["Procyon",            7 + 39 / 60 + 18.12 / 3600,    5 + 13 / 60 + 30.0 / 3600,  -714.59, -1036.80],
  ["Regulus",           10 +  8 / 60 + 22.31 / 3600,   11 + 58 / 60 +  2.0 / 3600,  -248.73,     5.59],
  ["Alkaid",            13 + 47 / 60 + 32.44 / 3600,   49 + 18 / 60 + 48.0 / 3600,  -121.17,   -14.91],
  ["Algorab",           12 + 29 / 60 + 51.86 / 3600, -(16 + 30 / 60 + 55.6 / 3600), -210.49,  -138.74],
  ["Spica",             13 + 25 / 60 + 11.58 / 3600, -(11 +  9 / 60 + 40.8 / 3600),  -42.35,   -30.67],
  ["Arcturus",          14 + 15 / 60 + 39.67 / 3600,   19 + 10 / 60 + 56.7 / 3600, -1093.39, -2000.06],
  ["Alphecca",          15 + 34 / 60 + 41.27 / 3600,   26 + 42 / 60 + 52.9 / 3600,   120.27,   -89.58],
  ["Antares",           16 + 29 / 60 + 24.46 / 3600, -(26 + 25 / 60 + 55.2 / 3600),  -12.11,   -23.30],
  ["Vega",              18 + 36 / 60 + 56.34 / 3600,   38 + 47 / 60 +  1.3 / 3600,   200.94,   286.23],
  ["Deneb Algedi",      21 + 47 / 60 +  2.44 / 3600, -(16 +  7 / 60 + 38.2 / 3600),  263.26,  -296.23],
];
function starLongitudes(A, t) {     /* -> [[name, tropical longitude of date]] */
  const yrs = (t.getTime() - Date.UTC(2000, 0, 1, 12)) / (365.25 * DAY), out = [];
  for (const [name, ra0, dec0, pmRa, pmDec] of BEHENIAN) {
    const dec = dec0 + pmDec * yrs / 3.6e6;
    const ra = ra0 + (pmRa * yrs / 3.6e6) / Math.cos(dec0 * D2R) / 15;
    A.DefineStar(A.Body.Star1, ra, dec, 1000);                       /* distance set far: no parallax wanted */
    out.push([name, A.Ecliptic(A.GeoVector(A.Body.Star1, t, true)).elon]);
  }
  return out;
}
function behenian(A, o) {           /* o: { ut, pts: [[label, lon]], orb } */
  const hits = [], sepOf = (a, b) => Math.abs(((a - b + 540) % 360) - 180), orb = o.orb || 1;
  const dmo = fmtDegMin;
  for (const [star, sl] of starLongitudes(A, o.ut))
    for (const [b, bl] of o.pts) { const d = sepOf(sl, bl); if (d <= orb) hits.push(`${b} with ${star} (${fmt(sl)}, orb ${dmo(d)})`); }
  return [`Behenian stars within ${orb}° (positions computed for the birth date): ` + (hits.length ? hits.join("; ") : "none")];
}

/* ---------------- lunar mansions, each system on its own terms ----------------
   Arabic manazil: 28 equal parts of 12°51′26″ measured on the TROPICAL zodiac from 0° Aries
   (the form used in the Picatrix tradition and in electional practice; mansion 3 runs
   25°43′ Aries to 8°34′ Taurus). Nakshatras are sidereal and live in the Jyotish section.
   The Chinese 宿 here is the calendar's day mansion (the 28 xiu cycle through the days, as in
   the almanac), printed with the BaZi block — it is not a Moon-position reading. */
const MANZIL = ["Al Sharatain","Al Butain","Al Thurayya","Al Dabaran","Al Haq'a","Al Han'a","Al Dhira","Al Nathra","Al Tarf","Al Jabha",
  "Al Zubra","Al Sarfa","Al Awwa","Al Simak","Al Ghafr","Al Zubana","Al Iklil","Al Qalb","Al Shaula","Al Na'am","Al Balda",
  "Sa'd al-Dhabih","Sa'd Bula","Sa'd al-Su'ud","Sa'd al-Akhbiya","Al Fargh al-Mukdim","Al Fargh al-Thani","Batn al-Hut"];
const MW = 360 / 28;
const manzilOf = (L) => Math.floor(n360(L) / MW) + 1;
const manzilLabel = (n) => `${n} ${MANZIL[n - 1]} (${fmt((n - 1) * MW)} – ${fmt(n360(n * MW - 1e-9))})`;
function mansionLine(moonLon) { return [`Arabic lunar mansion (tropical, 28 equal parts from 0° Aries): Moon in mansion ${manzilLabel(manzilOf(moonLon))}`]; }
function mansionWindows(A, o) {     /* o: { n, from:Date, days } -> [{ enter:Date, exit:Date }] ; first window may already be open */
  const lonAt = (ms) => A.EclipticGeoMoon(new Date(ms)).lon, inside = (ms) => manzilOf(lonAt(ms)) === o.n;
  const edge = (a, b) => { const va = inside(a); while (b - a > 30e3) { const m = (a + b) / 2; if (inside(m) === va) a = m; else b = m; } return new Date(b); };
  const out = [], H = 3600e3, t0 = o.from.getTime(), t1 = t0 + (o.days || 60) * DAY;
  let cur = inside(t0) ? { enter: null } : null;
  for (let t = t0; t < t1; t += H) {
    const a = inside(t), b = inside(t + H);
    if (!a && b) cur = { enter: edge(t, t + H) };
    if (a && !b && cur) { cur.exit = edge(t, t + H); out.push(cur); cur = null; }
  }
  if (cur) out.push(cur);
  return out;
}
function mansionReport(A, o) {      /* o: { n, from, days, tzHours, tzLabel } */
  const off = (o.tzHours || 0) * 3600e3, lab = o.tzLabel || (o.tzHours ? `UTC${o.tzHours > 0 ? "+" : ""}${o.tzHours}` : "UT");
  const f = (d) => d ? new Date(d.getTime() + off).toISOString().slice(0, 16).replace("T", " ") : "already in it";
  const now = A.EclipticGeoMoon(o.from).lon;
  const L = [`Moon in Arabic mansion ${manzilLabel(o.n)} — next ${o.days || 60} days from ${ymd(o.from.getTime())}, times in ${lab}:`];
  for (const w of mansionWindows(A, o)) L.push(`  ${f(w.enter)}  →  ${w.exit ? f(w.exit) : "(past the window)"}`);
  L.push(`  (at the start date the Moon is at ${fmt(now)}, mansion ${manzilOf(now)} ${MANZIL[manzilOf(now) - 1]})`);
  return L;
}

/* ---------------- ashtakavarga (Parashara) ----------------
   Bhinnashtakavarga: for each of the seven planets, a sign gains one bindu from each of the
   eight reference points (seven planets + lagna) that counts it a benefic place. Places are
   counted inclusively from the reference point's own sign. Row totals are fixed by the tables
   (Sun 48, Moon 49, Mars 39, Mercury 54, Jupiter 56, Venus 52, Saturn 39 = 337); sarvashtakavarga
   is the seven rows summed (lagna contributes as a reference point but has no row here).
   TWO PRINTED VARIANTS exist for four entries in the Moon's and Venus's tables; the row totals
   are the same either way. "jhora" (default) is the set Jagannatha Hora and PyJHora use:
   Moon counts the 9th from itself and the 2nd from Jupiter, not the 9th from Mars or the 12th
   from Jupiter; Venus counts the 4th from Mars, not the 5th. "alt" is the other common
   printing, with each of those swapped. Both were checked cell for cell against PyJHora 5.0.5
   (its default, and its variant switches turned off) on both fixture charts. */
const AV_REF = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Lagna"];
const AV = {
  Sun:     [[1,2,4,7,8,9,10,11], [3,6,10,11], [1,2,4,7,8,9,10,11], [3,5,6,9,10,11,12], [5,6,9,11], [6,7,12], [1,2,4,7,8,9,10,11], [3,4,6,10,11,12]],
  Moon:    [[3,6,7,8,10,11], [1,3,6,7,9,10,11], [2,3,5,6,10,11], [1,3,4,5,7,8,10,11], [1,2,4,7,8,10,11], [3,4,5,7,9,10,11], [3,5,6,11], [3,6,10,11]],
  Mars:    [[3,5,6,10,11], [3,6,11], [1,2,4,7,8,10,11], [3,5,6,11], [6,10,11,12], [6,8,11,12], [1,4,7,8,9,10,11], [1,3,6,10,11]],
  Mercury: [[5,6,9,11,12], [2,4,6,8,10,11], [1,2,4,7,8,9,10,11], [1,3,5,6,9,10,11,12], [6,8,11,12], [1,2,3,4,5,8,9,11], [1,2,4,7,8,9,10,11], [1,2,4,6,8,10,11]],
  Jupiter: [[1,2,3,4,7,8,9,10,11], [2,5,7,9,11], [1,2,4,7,8,10,11], [1,2,4,5,6,9,10,11], [1,2,3,4,7,8,10,11], [2,5,6,9,10,11], [3,5,6,12], [1,2,4,5,6,7,9,10,11]],
  Venus:   [[8,11,12], [1,2,3,4,5,8,9,11,12], [3,4,6,9,11,12], [3,5,6,9,11], [5,8,9,10,11], [1,2,3,4,5,8,9,10,11], [3,4,5,8,9,10,11], [1,2,3,4,5,8,9,11]],
  Saturn:  [[1,2,4,7,8,10,11], [3,6,11], [3,5,6,10,11,12], [6,8,9,10,11,12], [5,6,11,12], [6,11,12], [3,5,6,11], [1,3,4,6,10,11]],
};
const AV_ALT = {            /* the four entries that differ in the other printing: [planet][reference index] */
  Moon:  { 1: [1,3,6,7,10,11], 2: [2,3,5,6,9,10,11], 4: [1,4,7,8,10,11,12] },
  Venus: { 2: [3,5,6,9,11,12] },
};
function ashtakavargaTable(signs, variant) { /* signs: { Sun..Saturn, Lagna } as 0-11 sidereal sign indexes */
  const bav = {}, sav = new Array(12).fill(0);
  for (const p of AV_REF.slice(0, 7)) {
    bav[p] = new Array(12).fill(0);
    AV_REF.forEach((ref, i) => { const places = (variant === "alt" && AV_ALT[p] && AV_ALT[p][i]) || AV[p][i];
      for (const place of places) bav[p][(signs[ref] + place - 1) % 12]++; });
    bav[p].forEach((v, i) => { sav[i] += v; });
  }
  return { bav, sav };
}
function ashtakavarga(grahas, variant) {     /* grahas: [{ body, lon (sidereal) }] incl. Lagna */
  const R3 = ["Mes","Vrs","Mit","Kar","Sim","Kan","Tul","Vrc","Dha","Mak","Kum","Mee"], signs = {};
  for (const g of grahas) signs[g.body] = Math.floor(g.lon / 30);
  const { bav, sav } = ashtakavargaTable(signs, variant), L = [];
  const row = (label, arr, mark) => `  ${label.padEnd(8)} ${arr.map((v, i) => (String(v) + (i === mark ? "*" : " ")).padStart(4)).join("")}  ${String(arr.reduce((a, b) => a + b, 0)).padStart(4)}`;
  L.push(`Ashtakavarga (bindus per sign; * = the sign that planet occupies; ${variant === "alt" ? "alternate Moon/Venus tables" : "Jagannatha Hora tables"}):`);
  L.push(`  ${"".padEnd(8)} ${R3.map(x => x.padStart(3) + " ").join("")}   sum`);
  for (const p of AV_REF.slice(0, 7)) L.push(row(p, bav[p], signs[p]));
  L.push(row("SAV", sav, signs.Lagna) + "   (* = lagna; 28 is the average sign)");
  return L;
}

/* ---------------- Jaimini chara karakas ----------------
   scheme 7 (default): Sun..Saturn ranked by degree within the sign, highest first:
     Atma, Amatya, Bhratri, Matri, Putra, Gnati, Dara.
   scheme 8: Rahu joins, measured backwards (30 minus its degree in the sign), and Pitrikaraka is
     inserted between Matri and Putra: Atma, Amatya, Bhratri, Matri, Pitri, Putra, Gnati, Dara
     (the Parashari eight-karaka order; PyJHora chara_karakas method 1). */
function charaKarakaOrder(grahas, scheme) {   /* -> [{ body, deg }] highest first; deg is the ranking measure */
  const seven = ["Sun","Moon","Mars","Mercury","Jupiter","Venus","Saturn"];
  return grahas.filter(g => seven.includes(g.body) || (scheme === 8 && g.body === "Rahu"))
    .map(g => ({ body: g.body, deg: g.body === "Rahu" ? 30 - (g.lon % 30) : g.lon % 30 })).sort((a, b) => b.deg - a.deg);
}
const inSign = (d) => d < 30 && d >= 29.995 ? "29.99" : d.toFixed(2);   /* two decimals, but a planet still inside its sign never prints 30.00 */
function charaKarakas(grahas, scheme) {     /* grahas: [{ body, lon (sidereal) }]; scheme 7 (default) or 8 */
  const K = ["Atmakaraka (self)", "Amatyakaraka (career)", "Bhratrikaraka (siblings)", "Matrikaraka (mother)", "Putrakaraka (children)", "Gnatikaraka (rivals)", "Darakaraka (partner)"];
  if (scheme === 8) {
    const K8 = K.slice(0, 4).concat("Pitrikaraka (father)", K.slice(4));
    return ["Chara karakas (8-karaka scheme, by degree within the sign; Rahu counted as 30° minus its degree): " +
      charaKarakaOrder(grahas, 8).map((g, i) => `${K8[i]} ${g.body} ${inSign(g.deg)}°`).join(" · ")];
  }
  const seven = grahas.filter(g => ["Sun","Moon","Mars","Mercury","Jupiter","Venus","Saturn"].includes(g.body))
    .map(g => ({ body: g.body, deg: g.lon % 30 })).sort((a, b) => b.deg - a.deg);
  return ["Chara karakas (7-karaka scheme, by degree within the sign): " + seven.map((g, i) => `${K[i]} ${g.body} ${inSign(g.deg)}°`).join(" · ")];
}

/* ---------------- higher vargas D16-D60 (traditional Parashara, BPHS ch. 6) ----------------
   vargaSign(L, D): sign index 0-11 of sidereal longitude L in division D (D1-D12, D16-D60). The rules are in
   core-jyotish.js (vargaSignAt): one copy behind this function, the printed D1-D30 table, Vimsopaka and
   shadbala.js. That file loads after this one, so it is looked up at call time. */
const HIGHER_VARGAS = [16, 20, 24, 27, 40, 45, 60];
const VARGA_NAMES = { 16: "Shodasamsa", 20: "Vimsamsa", 24: "Chaturvimsamsa", 27: "Bhamsa", 40: "Khavedamsa", 45: "Akshavedamsa", 60: "Shashtiamsa" };
let jyCore = null;
function vargaSign(L, D) {
  if (!jyCore) jyCore = IS_NODE ? require("./core-jyotish.js") : window.SeidanJyotish;
  return jyCore.vargaSignAt(n360(L), D);
}
/* text block for the CLI (--full) and the site: one row per graha, one column per higher varga */
function higherVargaLines(grahas, rasi3) {
  const L = [`Vargas D16-D60 (Parashara): ${HIGHER_VARGAS.map(D => ("D" + D).padEnd(4)).join(" ")}`];
  for (const g of grahas) L.push(`  ${g.body.padEnd(25)} ${HIGHER_VARGAS.map(D => rasi3[vargaSign(g.lon, D)].padEnd(4)).join(" ")}`.trimEnd());
  return L;
}

/* ---------------- Vimsopaka bala (Shodashavarga) ----------------
   BPHS 20-point dignity score over the sixteen vargas, weights D1 3.5, D2 1, D3 1, D4 0.5, D7 0.5, D9 3, D10 0.5,
   D12 0.5, D16 2, D20 0.5, D24 0.5, D27 0.5, D30 1, D40 0.5, D45 0.5, D60 4 (= 20). In each varga the planet
   scores 20 in its own sign, otherwise by its compound relationship with the sign's lord: great friend 18,
   friend 15, neutral 10, enemy 7, great enemy 5. Compound = natural friendship + temporary friendship, the
   temporary one read from the rasi chart (lord in the 2nd, 3rd, 4th, 10th, 11th or 12th sign from the planet
   = friend) and used for every varga. Exaltation and moolatrikona get no score of their own; Scorpio and
   Aquarius are lorded by Mars and Saturn only. This is PyJHora's vimsopaka_shodhasavarga_of_planets with the
   traditional hora for D2 and the node co-lords switched off. Sun..Saturn only. */
const VIMSOPAKA_W = { 1: 3.5, 2: 1, 3: 1, 4: 0.5, 7: 0.5, 9: 3, 10: 0.5, 12: 0.5, 16: 2, 20: 0.5, 24: 0.5, 27: 0.5, 30: 1, 40: 0.5, 45: 0.5, 60: 4 };
const NAT_FRIEND = { Sun: ["Moon", "Mars", "Jupiter"], Moon: ["Sun", "Mercury"], Mars: ["Sun", "Moon", "Jupiter"], Mercury: ["Sun", "Venus"],
                     Jupiter: ["Sun", "Moon", "Mars"], Venus: ["Mercury", "Saturn"], Saturn: ["Mercury", "Venus"] };
const NAT_ENEMY = { Sun: ["Venus", "Saturn"], Moon: [], Mars: ["Mercury"], Mercury: ["Moon"], Jupiter: ["Mercury", "Venus"],
                    Venus: ["Sun", "Moon"], Saturn: ["Sun", "Moon", "Mars"] };
function vimsopaka(grahas) {     /* grahas: [{ body, lon (sidereal) }] -> { Sun: score, ... } out of 20 */
  const P7 = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn"], lon = {}, out = {};
  for (const g of grahas) lon[g.body] = g.lon;
  const rasi = (b) => vargaSign(lon[b], 1);
  for (const p of P7) {
    let sum = 0;
    for (const D of Object.keys(VIMSOPAKA_W).map(Number)) {
      const lord = DOMICILE[vargaSign(lon[p], D)];
      let pts = 20;
      if (lord !== p) {
        const tempFriend = [1, 2, 3, 9, 10, 11].includes((rasi(lord) - rasi(p) + 12) % 12);
        const nat = NAT_FRIEND[p].includes(lord) ? 1 : NAT_ENEMY[p].includes(lord) ? -1 : 0;
        pts = { 2: 18, 1: 15, 0: 10, "-1": 7, "-2": 5 }[nat + (tempFriend ? 1 : -1)];
      }
      sum += VIMSOPAKA_W[D] * pts / 20;
    }
    out[p] = sum;
  }
  return out;
}
function vimsopakaLine(grahas) {
  const v = vimsopaka(grahas);
  return "Vimsopaka bala (Shodashavarga, out of 20): " + Object.keys(v).map(p => `${p} ${v[p].toFixed(2)}`).join(" \u00B7 ");
}

/* ---------------- the sunset after a sunrise, the sunrise after a sunset ----------------
   For the planetary hours of core-west.js and shadbala.js. dir: -1 the next sunset, +1 the next sunrise; from: the crossing
   just found, a Date. -> AstroTime, or null when there is none within two days (polar night, midnight sun).
   Beside the polar night the Sun is up for a few minutes to a few hours, beside the midnight sun it is down as briefly. When
   the two crossings are less than about two and a half hours apart, a search that starts on the first one can stop there and
   hand it back as the second. Then look backward from six hours later: by that time the Sun has long crossed, and the last
   crossing is the one wanted, however short the day or night. (Starting a minute later instead skips a day that lasts less.) */
function nextSunCrossing(A, obs, dir, from) {
  const next = A.SearchRiseSet(A.Body.Sun, obs, dir, from, 2);
  if (!next || next.date - from > 1000) return next;
  return A.SearchRiseSet(A.Body.Sun, obs, dir, new Date(from.getTime() + 6 * 3600e3), -0.25) || next;
}

/* ---------------- sunrise-based weekday (vara) ----------------
   The Vedic day runs sunrise to sunrise. Same search as shadbala.js: the last sunrise at or before the
   birth, and the weekday of that sunrise on the birth clock. Returns 0 (Sunday) .. 6, or null where no Vedic
   day is running: the Sun does not rise, or the day or night the birth falls in does not end within two days
   (the first days of the midnight sun and of the polar night). shadbala.js leaves Vara at zero in the same cases. */
function sunriseWeekday(A, ut, lat, lon, clockoff) {
  try {
    const obs = new A.Observer(lat, lon, 0), rise = A.SearchRiseSet(A.Body.Sun, obs, +1, ut, -2).date;
    const set = nextSunCrossing(A, obs, -1, rise).date;            /* null.date throws: no weekday */
    if (ut >= set && !nextSunCrossing(A, obs, +1, set)) return null;
    return new Date(rise.getTime() + clockoff * 3600e3).getUTCDay();
  } catch (e) { return null; }
}

const API = { ord, degMin, fmtDegMin, signDegMin, fmtSignDegMin: fmt, charaKarakaOrder, vargaSign, higherVargaLines, vimsopaka, vimsopakaLine, VIMSOPAKA_W, HIGHER_VARGAS, VARGA_NAMES, nextSunCrossing, sunriseWeekday, GLOSS, glossOf, glossParts, lunarDateGloss, luckPillars, currentLuck, mcOfRamc, ramcOfMc, ascOfRamc, progressedAngles, progressedAngleRows, directedAngles, NAIBOD, FIRD_YEARS, firdariaOrder, firdariaPeriods, firdariaAt, firdariaLabel, porphyryCusps, cuspHouse, PORPHYRY_NOTE, ashtakavarga, ashtakavargaTable, baziLunar, behenian, starLongitudes, mansionLine, mansionWindows, mansionReport, manzilOf, MANZIL, zodiacalReleasing, zrLevel1, zrLevel2, profections, solarReturn, solarReturnMoment, baziExtras, charaKarakas, ZR_YEARS };
if (IS_NODE) module.exports = API; else window.SeidanExtras = API;
})();
