/* seidan core-chinese.js — the Chinese systems (true solar time, BaZi, Zi Wei Dou Shu), one copy
   for chart.js (Node), the site (app.js) and the build() of synastry.js / tree.js.

   Every function here is pure: plain inputs in, plain data out. Nothing touches the DOM, the
   console, process or argv, and nothing reads the clock: "today" always arrives as an argument.
   The callers keep what is theirs: chart.js parses arguments and formats text (including --gloss),
   app.js builds the DOM (including the gloss spans), storage and wiring.

   Libraries are resolved the way extras.js / synastry.js do it, at call time: libs.js under
   Node, the vendored globals in the browser (window.Astronomy, window.Solar / Lunar / LunarUtil,
   window.iztro, window.SeidanExtras, window.SeidanSynastry). use({ ... }) swaps any of them in.

   CONVENTIONS (unchanged from chart.js)
   Chart clock        True solar time at the birthplace (longitude correction + equation of time,
                      with the calendar day rolled when the two clocks straddle midnight), or the
                      zone's standard time when useSolar is false (--std-time).
   BaZi               Pillars from extras.baziLunar(): day and hour from the chart clock, year and
                      month from the birth instant against 節 in one clock. The day stays the same
                      at 23:00 (lunar-javascript's default sect).
   Luck pillars       The first nine; each with its real start date (extras.luckPillars).
   神煞               Group stars (桃花 驛馬 華蓋 將星) from the year branch and from the day branch;
                      天乙貴人 by day stem and by year stem (甲戊庚 -> 丑未); 文昌, 羊刃 by day stem;
                      紅鸞 / 天喜 by year branch; 空亡 from the day pillar's 旬.
   ZWDS               iztro board for the chart-clock date; time index 0-11 by double hour, 12 for
                      the late 子 hour (23:xx), so ZWDS rolls the day at 23:00 where BaZi does not.
   Flying 四化        iztro horoscope layers for a date. A layer is "in effect" only if iztro gives
                      it a palace (index >= 0) and a 四化 list; no 大限 runs before birth. */
(function () {
"use strict";
const IS_NODE = typeof module !== "undefined" && !!module.exports;

/* ---------------- libraries ---------------- */
let injected = null;
const RESOLVE = IS_NODE
  ? { A: () => require("./libs.js").A, Solar: () => require("./libs.js").Solar, Lunar: () => require("./libs.js").Lunar,
      LunarUtil: () => require("./libs.js").LunarUtil, astro: () => require("./libs.js").astro,
      X: () => require("./extras.js"), rel: () => require("./synastry.js") }
  : { A: () => window.Astronomy, Solar: () => window.Solar, Lunar: () => window.Lunar, LunarUtil: () => window.LunarUtil,
      astro: () => window.iztro.astro, X: () => window.SeidanExtras, rel: () => window.SeidanSynastry };
const LIBS = {};   /* each library is looked up when first read in a call, so load order does not matter (synastry.js loads before this file on the site) */
for (const k of Object.keys(RESOLVE)) Object.defineProperty(LIBS, k, { get: () => (injected && injected[k] !== undefined ? injected[k] : RESOLVE[k]()) });
function lib() { return LIBS; }
/* use({ A, Solar, Lunar, LunarUtil, astro, X, rel }) — replace any library (tests, other hosts); use(null) resets */
function use(libs) { injected = libs ? Object.assign({}, injected, libs) : null; return API; }

const pad2 = (n) => String(n).padStart(2, "0");
const ms = (t) => (t instanceof Date ? t.getTime() : t);

/* ---------------- chart clock ---------------- */
/* o: { ut (Date or ms), lat, lon } -> { y, m, d, hh, mm } in true solar time at the birthplace */
function trueSolarLocal(o) {
  const A = lib().A, ut = new Date(ms(o.ut)), lon = o.lon;
  const obs = new A.Observer(o.lat, lon, 0);
  const ra = A.Equator(A.Body.Sun, ut, obs, true, true).ra;
  const gast = A.SiderealTime(ut);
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
/* o: { ut, stdoff } -> { y, m, d, hh, mm } in the zone's standard time */
function standardLocal(o) {
  const t = new Date(ms(o.ut) + o.stdoff * 3600e3);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate(),
           hh: t.getUTCHours(), mm: t.getUTCMinutes() };
}
/* o: { ut, lat, lon, stdoff, useSolar } -> the clock the Chinese systems read */
function chineseTime(o) { return o.useSolar ? trueSolarLocal(o) : standardLocal(o); }
/* "19:08 true solar" / "20:44 standard" */
function timeLabel(ct, useSolar) { return `${ct.hh}:${pad2(ct.mm)} ${useSolar ? "true solar" : "standard"}`; }

/* ---------------- BaZi ---------------- */
function lunarOf(ct, utMs) { const L = lib(); return L.X.baziLunar({ Solar: L.Solar }, ct, utMs); }   /* 節 compared in the chart's own clock (extras.js) */

/* the four pillars and what synastry.js / tree.js read from them.
   o: { ct, utMs } -> { year, month, day, hour, dayMaster, dayBranch, xunKong, lunarYearStem, lunarYearBranch } */
function pillars(o) {
  const lunar = lunarOf(o.ct, o.utMs), ec = lunar.getEightChar();
  return { year: ec.getYear(), month: ec.getMonth(), day: ec.getDay(), hour: ec.getTime(),
           dayMaster: ec.getDay()[0], dayBranch: ec.getDay()[1], xunKong: lunar.getDayXunKong(),
           lunarYearStem: lunar.getYearGan(), lunarYearBranch: lunar.getYearZhi() };   /* lunar-year stem/branch: the ZWDS convention, matches iztro */
}

/* 神煞 tables */
const SS_GROUP = { "申":"a","子":"a","辰":"a","寅":"b","午":"b","戌":"b","巳":"c","酉":"c","丑":"c","亥":"d","卯":"d","未":"d" };
const SS_GROUP_STARS = [["桃花", {a:"酉",b:"卯",c:"午",d:"子"}], ["驛馬", {a:"寅",b:"申",c:"亥",d:"巳"}],
                        ["華蓋", {a:"辰",b:"戌",c:"丑",d:"未"}], ["將星", {a:"子",b:"午",c:"酉",d:"卯"}]];
const SS_TIANYI = { "甲":"丑未","戊":"丑未","庚":"丑未","乙":"子申","己":"子申","丙":"亥酉","丁":"亥酉","壬":"卯巳","癸":"卯巳","辛":"午寅" };
const SS_WENCHANG = { "甲":"巳","乙":"午","丙":"申","丁":"酉","戊":"申","己":"酉","庚":"亥","辛":"子","壬":"寅","癸":"卯" };
const SS_YANGREN = { "甲":"卯","丙":"午","戊":"午","庚":"酉","壬":"子" };
const SS_HONGLUAN = { "子":"卯","丑":"寅","寅":"丑","卯":"子","辰":"亥","巳":"戌","午":"酉","未":"申","申":"未","酉":"午","戌":"巳","亥":"辰" };
const B12 = "子丑寅卯辰巳午未申酉戌亥";
/* gz: [year, month, day, hour] pillars ("甲子"), xunKong: the day's void branches ("戌亥")
   -> [{ star, pos ("年" "月" "日" "時"), branch, tag }] in scan order, each hit once.
   tag is the source as chart.js prints it: "从年" / "从日" (group stars), "(日干)" / "(年干)" (天乙貴人), or "". */
function shenSha(gz, xunKong) {
  const slots = [["年", gz[0][1]], ["月", gz[1][1]], ["日", gz[2][1]], ["時", gz[3][1]]];
  const yB = slots[0][1], dB = slots[2][1], dS = gz[2][0], yS = gz[0][0];
  const found = [], seen = new Set();
  const scan = (star, targets, tag) => { for (const [pos, br] of slots)
    if (targets && targets.includes(br)) { const key = `${star}@${pos}(${br})${tag}`;
      if (!seen.has(key)) { seen.add(key); found.push({ star, pos, branch: br, tag }); } } };
  for (const [br, tag] of [[yB, "从年"], [dB, "从日"]])
    for (const [star, table] of SS_GROUP_STARS) scan(star, table[SS_GROUP[br]], tag);
  scan("天乙貴人", SS_TIANYI[dS], "(日干)");
  if (yS !== dS) scan("天乙貴人", SS_TIANYI[yS], "(年干)");
  scan("文昌", SS_WENCHANG[dS], ""); if (SS_YANGREN[dS]) scan("羊刃", SS_YANGREN[dS], "");
  scan("紅鸞", SS_HONGLUAN[yB], ""); scan("天喜", B12[(B12.indexOf(SS_HONGLUAN[yB]) + 6) % 12], "");
  scan("空亡", xunKong, "");
  return found;
}

/* year / month / day pillars of a calendar date ("YYYY-MM-DD"), taken at its noon. The year turns at
   立春 so it matches the month pillar (by 節); getYearInGanZhi() would turn at lunar new year. */
function pillarsOn(ymd) {
  const n = lib().Solar.fromYmdHms(+ymd.slice(0, 4), +ymd.slice(5, 7), +ymd.slice(8, 10), 12, 0, 0).getLunar();
  return [n.getYearInGanZhiByLiChun(), n.getMonthInGanZhi(), n.getDayInGanZhi()];
}

/* the whole BaZi panel as data.
   o: { ct, utMs, gender, asofYmd ("YYYY-MM-DD", optional), unborn (optional: born after the as-of moment) }
   -> { pillars: [{ key, gz, god, hide: [stem], zgods: [ten god of each hidden stem] } x4 (year, month, day, hour; the day's god is "日主")],
        dayMaster, lunarStr, lunarEn, xunKong, stars (shenSha),
        luck: { direction ("forward" | "backward"), startYears, startMonths, startDays (offset after birth), exact ({years, months, days} by the minute-exact rule, or null),
                pillars: [{ gz, god, age, year, start, end ("YYYY-MM-DD", end exclusive), isVoid, current }] (first nine) },
        asofPillars: [year, month, day] or null }
   current = the as-of date falls inside the pillar's real dates (never for an unborn chart, or without asofYmd). */
function bazi(o) {
  const L = lib(), lunar = lunarOf(o.ct, o.utMs), ec = lunar.getEightChar();
  const yun = ec.getYun(o.gender === "male" ? 1 : 0);
  /* the same start offset by the library's minute-exact rule (sect 2). seidan keeps the default day-count rule (owner's call, 2026-12-20);
     this is carried only so the printout can show the gap, which matters when a date sits near a luck-pillar border. */
  let yunExact = null; try { const y2 = ec.getYun(o.gender === "male" ? 1 : 0, 2); yunExact = { years: y2.getStartYear(), months: y2.getStartMonth(), days: y2.getStartDay() }; } catch (e) {}
  const dm = ec.getDay()[0], xk = lunar.getDayXunKong();
  const P = [
    { key: "year", gz: ec.getYear(), god: ec.getYearShiShenGan(), hide: ec.getYearHideGan(), zgods: ec.getYearShiShenZhi() },
    { key: "month", gz: ec.getMonth(), god: ec.getMonthShiShenGan(), hide: ec.getMonthHideGan(), zgods: ec.getMonthShiShenZhi() },
    { key: "day", gz: ec.getDay(), god: "日主", hide: ec.getDayHideGan(), zgods: ec.getDayShiShenZhi() },
    { key: "hour", gz: ec.getTime(), god: ec.getTimeShiShenGan(), hide: ec.getTimeHideGan(), zgods: ec.getTimeShiShenZhi() },
  ];
  /* the row shows nine pillars (to about age 100), or as many as it takes to reach the one in effect on the as-of date */
  const allLuck = L.X.luckPillars(yun), curIdx = (o.asofYmd && !o.unborn) ? allLuck.findIndex(x => o.asofYmd >= x.start && o.asofYmd < x.end) : -1;
  const luckList = allLuck.slice(0, Math.max(9, curIdx + 1)).map(({ pillar: x, start, end }) => ({
    gz: x.getGanZhi(), god: L.LunarUtil.SHI_SHEN[dm + x.getGanZhi()[0]] || "?", age: x.getStartAge(), year: x.getStartYear(), start, end,
    isVoid: xk.includes(x.getGanZhi()[1]),
    current: !!o.asofYmd && !o.unborn && o.asofYmd >= start && o.asofYmd < end,
  }));
  return {
    pillars: P, dayMaster: dm, xunKong: xk,
    lunarStr: lunar.toString(), lunarEn: L.X.lunarDateGloss(lunar.getYear(), lunar.getMonth(), lunar.getDay(), lunar.getMonth() < 0),
    stars: shenSha(P.map(p => p.gz), xk),
    luck: { direction: yun.isForward() ? "forward" : "backward", startYears: yun.getStartYear(), startMonths: yun.getStartMonth(), startDays: yun.getStartDay(), exact: yunExact, pillars: luckList },
    asofPillars: o.asofYmd ? pillarsOn(o.asofYmd) : null,
  };
}

/* the second-tier BaZi lines (extras.baziExtras) with the libraries and the relation tables wired in.
   o: { ct, utMs, gender, asof (Date), gl (optional: term -> term with its gloss) } -> text lines */
function baziExtras(o) {
  const L = lib();
  return L.X.baziExtras({ Solar: L.Solar, Lunar: L.Lunar, LunarUtil: L.LunarUtil },
    { ct: o.ct, utMs: o.utMs, gender: o.gender, asof: o.asof, rel: { stemRel: L.rel.stemRel, branchRel: L.rel.branchRel }, gl: o.gl || null });
}

/* ---------------- BaZi day by day ---------------- */
const SS_LU = { "甲":"寅","乙":"卯","丙":"巳","丁":"午","戊":"巳","己":"午","庚":"申","辛":"酉","壬":"亥","癸":"子" };   /* 祿: the branch where a stem stands at its own root */
const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
/* each calendar day's pillar against that day's month and year pillars, the luck pillar in effect, and the four natal pillars.
   o: { ct, utMs, gender, fromYmd ("YYYY-MM-DD"), days (count) }
   -> { natal: [gz x4], dayMaster, xunKong,
        rows: [{ ymd, weekday, day, month, year (pillars, taken at the day's noon like pillarsOn), luck (gz or null before the first luck pillar),
                 god (ten god of the day's stem to the day master; "比肩" when it is the same stem),
                 rel: [{ against ("month" | "year" | "luck" | "natal year" | "natal month" | "natal day" | "natal hour"), gz, hits: [relation text from synastry.js] }],
                 trines: [{ branches ("申子辰"), element, from: [where the other two branches sit] }] (a full three-harmony the day's branch completes),
                 marks: ["yuepo" 月破 day branch clashes the month branch | "suipo" 歲破 clashes the year branch | "noble" 天乙貴人 by the natal day stem |
                         "lu" 祿 of the day master | "void" the day's branch is one of the natal void branches] }] }
   This lists relations only. It gives no score: how much each one weighs is the reader's judgement. */
function baziDays(o) {
  const L = lib(), n0 = bazi({ ct: o.ct, utMs: o.utMs, gender: o.gender });
  const natal = n0.pillars.map(p => p.gz), dm = n0.dayMaster, xk = n0.xunKong;
  const yun = lunarOf(o.ct, o.utMs).getEightChar().getYun(o.gender === "male" ? 1 : 0), allLuck = L.X.luckPillars(yun);
  const pairRel = (x, y) => [L.rel.stemRel(x[0], y[0]), ...L.rel.branchRel(x[1], y[1])].filter(Boolean);
  const t0 = Date.UTC(+o.fromYmd.slice(0, 4), +o.fromYmd.slice(5, 7) - 1, +o.fromYmd.slice(8, 10)), rows = [];
  for (let i = 0; i < o.days; i++) {
    const t = new Date(t0 + i * 864e5), ymd = `${t.getUTCFullYear()}-${pad2(t.getUTCMonth() + 1)}-${pad2(t.getUTCDate())}`;
    const [year, month, day] = pillarsOn(ymd), lk = allLuck.find(x => ymd >= x.start && ymd < x.end), luck = lk ? lk.pillar.getGanZhi() : null;
    const others = [["month", month], ["year", year], ["luck", luck], ["natal year", natal[0]], ["natal month", natal[1]], ["natal day", natal[2]], ["natal hour", natal[3]]].filter(x => x[1]);
    const rel = others.map(([against, gz]) => ({ against, gz, hits: pairRel(day, gz) })).filter(r => r.hits.length);
    const trines = [];
    for (const [grp, element] of L.rel.TRINES) if (grp.includes(day[1])) {
      const rest = [...grp].filter(b => b !== day[1]), from = rest.map(b => others.filter(x => x[1][1] === b).map(x => x[0]));
      if (from.every(f => f.length)) trines.push({ branches: grp, element, from: rest.map((b, k) => ({ branch: b, at: from[k] })) });
    }
    const marks = [];
    if (L.rel.B_CLASH[day[1]] === month[1]) marks.push("yuepo");
    if (L.rel.B_CLASH[day[1]] === year[1]) marks.push("suipo");
    if ((SS_TIANYI[dm] || "").includes(day[1])) marks.push("noble");
    if (SS_LU[dm] === day[1]) marks.push("lu");
    if (xk.includes(day[1])) marks.push("void");
    rows.push({ ymd, weekday: WEEKDAY[t.getUTCDay()], day, month, year, luck, god: L.LunarUtil.SHI_SHEN[dm + day[0]] || "?", rel, trines, marks });
  }
  return { natal, dayMaster: dm, xunKong: xk, rows };
}

/* ---------------- ZWDS ---------------- */
/* iztro's time index: 0 = early 子 (0:xx), 1-11 = 丑..亥 by double hour, 12 = late 子 (23:xx) */
function zwdsTimeIndex(hh) { return hh === 23 ? 12 : Math.floor((hh + 1) / 2); }
/* o: { ct, gender } -> the iztro astrolabe (library object; zwdsBoard / zwdsFly read it) */
function zwdsChart(o) {
  const ct = o.ct;
  return lib().astro.bySolar(`${ct.y}-${ct.m}-${ct.d}`, zwdsTimeIndex(ct.hh), o.gender, true, "zh-CN");
}
/* the board as data.
   -> { bureau, lunarDate, lunarEn (or null), chineseDate,
        palaces: [{ stem, branch, name, isLife (命宫), isBody (身宫),
                    majors: [{ name, brightness, mutagen }], minors: [{ name, mutagen }]   ("" when absent; 左辅 右弼 文昌 文曲 carry 科/忌 too)
                    adjectives: [name], changsheng12, boshi12, decadal: [fromAge, toAge] } x12, in iztro's order] } */
function zwdsBoard(chart) {
  const ld = chart.rawDates && chart.rawDates.lunarDate;
  return {
    bureau: chart.fiveElementsClass, lunarDate: chart.lunarDate, chineseDate: chart.chineseDate,
    lunarEn: ld ? lib().X.lunarDateGloss(ld.lunarYear, ld.lunarMonth, ld.lunarDay, ld.isLeap) : null,
    palaces: chart.palaces.map(p => ({
      stem: p.heavenlyStem, branch: p.earthlyBranch, name: p.name,
      isLife: p.name === "命宫", isBody: !!p.isBodyPalace,   /* one palace can be both (子 and 午 hour births) */
      majors: p.majorStars.map(s => ({ name: s.name, brightness: s.brightness || "", mutagen: s.mutagen || "" })),
      minors: p.minorStars.map(s => ({ name: s.name, mutagen: s.mutagen || "" })),
      adjectives: p.adjectiveStars.map(s => s.name),
      changsheng12: p.changsheng12, boshi12: p.boshi12, decadal: [p.decadal.range[0], p.decadal.range[1]],
    })),
  };
}
/* one palace's stars as the plain (hanzi-only) text chart.js and the blind packet print:
   "紫微(旺)·科 贪狼(利)  (禄存 火星)"; "—" when the palace has no major star */
function palaceStarsText(pal) {
  const majors = pal.majors.map(s => s.name + (s.brightness ? "(" + s.brightness + ")" : "") + (s.mutagen ? "·" + s.mutagen : "")).join(" ") || "—";
  const minors = pal.minors.map(s => s.name + (s.mutagen ? "·" + s.mutagen : "")).join(" ");
  return `${majors}${minors ? "  (" + minors + ")" : ""}`;
}
/* flying 四化 for a date. chart: zwdsChart(); ymd: "YYYY-MM-DD"; birthDate: the birth date as entered ("YYYY-MM-DD")
   -> { ok, error (iztro's message when it throws, else null), beforeBirth,
        layers: [{ key ("decadal" "yearly" "monthly" "daily"), inEffect, gz, mutagen: [祿 權 科 忌 stars], palace (natal palace the layer's 命宮 falls on) }] }
   Outside the chart's lifetime (before birth, or past the last 大限) iztro returns index -1: that layer
   is not in effect; no 大限 is in effect before birth whatever iztro returns. When iztro throws, ok is
   false and layers is empty. */
function zwdsFly(chart, ymd, birthDate) {
  const beforeBirth = ymd < birthDate;
  let h = null;
  try { h = chart.horoscope(ymd); } catch (e) { return { ok: false, error: e.message, beforeBirth, layers: [] }; }
  const layers = [["decadal", h.decadal], ["yearly", h.yearly], ["monthly", h.monthly], ["daily", h.daily]].map(([key, sc]) => {
    const pal = sc && sc.index >= 0 ? chart.palaces[sc.index] : null;
    if (!pal || !Array.isArray(sc.mutagen) || (beforeBirth && key === "decadal")) return { key, inEffect: false, gz: null, mutagen: [], palace: null };
    return { key, inEffect: true, gz: sc.heavenlyStem + sc.earthlyBranch, mutagen: sc.mutagen.slice(), palace: pal.name };
  });
  return { ok: true, error: null, beforeBirth, layers };
}

const API = { use, trueSolarLocal, standardLocal, chineseTime, timeLabel, pillars, shenSha, pillarsOn, bazi, baziExtras, baziDays,
              zwdsTimeIndex, zwdsChart, zwdsBoard, palaceStarsText, zwdsFly };
if (IS_NODE) module.exports = API; else window.SeidanChinese = API;
})();
