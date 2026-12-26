#!/usr/bin/env node
/* tests-bazi-zwds.js — BaZi / Zi Wei Dou Shu audit tests for chart.js + extras.js.
   Run: node tests-bazi-zwds.js   (no network, no python; exits nonzero on failure)

   The REF / REF_STD / ZREF tables below were generated once from an independent reference that
   does not use lunar-javascript or iztro for the quantities checked:
     - true solar time = UT + longitude/15 h + NOAA (Spencer) equation of time
     - day pillar = (JDN of the true-solar civil date + 49) mod 60 (甲子 = 0); the day turns at 00:00
     - hour branch from the true solar hour; hour stem by 五鼠遁 from the day stem, using the NEXT
       day's stem from 23:00 (夜子時: lunar-javascript's default sect 2, which chart.js uses)
     - month = which 節 (Sun at 315° + 30°k, astronomy-engine SearchSunLongitude) precedes the
       birth INSTANT; year turns at the 立春 instant; month stem by 五虎遁
     - luck direction: yang year stem + male or yin + female = forward; start = days to the
       next (forward) / since the previous (backward) 節 ÷ 3 years
   Cases within 3 minutes of a 節 or 1.5 minutes of an hour-branch edge were left out (NOAA EoT
   and lunar-javascript's own term times are only good to well under a minute).
   ZREF: 命宮 = 寅 + (month−1) − hour, 身宮 = 寅 + (month−1) + hour, 命宮 stem by 五虎遁 from the
   lunar-year stem, 五行局 from the 命宮 na yin; leap month past day 15 counts as the next month
   (iztro fixLeap). Lunar dates were cross-checked between iztro and lunar-javascript and the
   lunar day against astronomy-engine new moons (Chinese calendar, UTC+8; pre-1929 Beijing LMT).
   Rows tagged * were WRONG before the 節-clock fix (see FINDINGS-bazi-zwds.md). */
"use strict";
const { execFileSync } = require("child_process");
const path = require("path");
const CHART = path.join(__dirname, "chart.js");
let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; return; }
  fail++; console.log("FAIL: " + name + (extra ? "  — " + extra : ""));
}
const run = (args, env) => execFileSync("node", [CHART, ...args], { encoding: "utf8", env: Object.assign({}, process.env, env || {}) });
const FIX = ["1988-08-18", "20:44", "+10", "+9", "37.5665", "126.978", "female"];


/* ================= 1. static tables (lunar-javascript) against hand-written rules ================= */
const { Solar, LunarUtil } = require("./libs.js");
const X = require("./extras.js");
const G = "甲乙丙丁戊己庚辛壬癸", Z = "子丑寅卯辰巳午未申酉戌亥";
{
  const HIDE = { 子:"癸", 丑:"己癸辛", 寅:"甲丙戊", 卯:"乙", 辰:"戊乙癸", 巳:"丙庚戊", 午:"丁己", 未:"己丁乙", 申:"庚壬戊", 酉:"辛", 戌:"戊辛丁", 亥:"壬甲" };
  ok("hidden stems: all 12 branches (main, middle, residual qi)", Object.keys(HIDE).every(b => LunarUtil.ZHI_HIDE_GAN[b].join("") === HIDE[b]));
  const TG = [["比肩","劫财"],["食神","伤官"],["偏财","正财"],["七杀","正官"],["偏印","正印"]];
  let bad = 0;
  for (let d = 0; d < 10; d++) for (let o = 0; o < 10; o++) {
    const rel = ((Math.floor(o / 2) - Math.floor(d / 2)) % 5 + 5) % 5, same = (d % 2) === (o % 2);
    if (LunarUtil.SHI_SHEN[G[d] + G[o]] !== TG[rel][same ? 0 : 1]) bad++;
  }
  ok("ten gods: all 100 day-master × stem pairs follow element + polarity", bad === 0, bad + " wrong");
  const NAYIN_EL = "金火木土金火水土金木水土火木水金火木土金火水土金木水土火木水";
  bad = 0;
  for (let i = 0; i < 60; i++) { const gz = G[i % 10] + Z[i % 12]; if (!LunarUtil.NAYIN[gz].endsWith(NAYIN_EL[Math.floor(i / 2)])) bad++; }
  ok("na yin: element of all 60 pillars", bad === 0, bad + " wrong");
  // twelve life stages: 長生 at 甲亥 乙午 丙寅 丁酉 戊寅 己酉 庚巳 辛子 壬申 癸卯; yang forward, yin backward
  const START = "亥午寅酉寅酉巳子申卯", ST = ["长生","沐浴","冠带","临官","帝旺","衰","病","死","墓","绝","胎","养"];
  bad = 0; let n = 0;
  for (let k = 0; k < 60; k++) for (let h = 1; h < 23; h += 2) {
    const ec = Solar.fromYmdHms(2001, 1, 1, h, 30, 0).next(k).getLunar().getEightChar();
    const d = G.indexOf(ec.getDayGan()), b = Z.indexOf(ec.getTimeZhi()), s0 = Z.indexOf(START[d]);
    const step = d % 2 === 0 ? (b - s0 + 12) % 12 : (s0 - b + 12) % 12; n++;
    if (ec.getTimeDiShi() !== ST[step]) bad++;
  }
  ok(`life stages: ${n} day-stem × branch combinations`, bad === 0, bad + " wrong");
}

/* ================= 2. four pillars, luck direction/start, true solar time vs the reference ================= */
const REF = require_REF();
const REF_STD = require_REF_STD();
function checkPillars(rows, extraArgs, label) {
  let hit = { pillars: 0, tst: 0, luck: 0, extras: 0 }, n = 0, maxErr = 0;
  for (const r of rows) {
    const [tag, date, time, clock, std, lat, lon, gender, Y, M, D, H, dir, start, tstH] = r;
    const out = run([date, time, clock, std, String(lat), String(lon), gender, "--only", "bazi", "--asof", "2026-12-09", ...extraArgs]);
    const p = out.match(/Year (\S+)\s+Month (\S+)\s+Day (\S+)\s+Hour (\S+)/);
    const y = out.match(/Luck pillars \((forward|backward), start (\d+)y (\d+)m (\d+)d/);
    const id = `${label} ${tag} ${date} ${time} ${clock} ${lon} ${gender}`; n++;
    const pillarsOk = p && p[1] === Y && p[2] === M && p[3] === D && p[4] === H;
    if (!pillarsOk) hit.pillars++;
    ok(`${id}: pillars ${Y} ${M} ${D} ${H}`, pillarsOk, p ? p.slice(1).join(" ") : "no BaZi line");
    const got = y ? +y[2] + y[3] / 12 + y[4] / 360 : NaN;
    const luckOk = y && (y[1] === "forward") === (dir === "F") && Math.abs(got - start) <= 0.05;  /* lunar-javascript counts in 2-hour 時辰 (10-day steps) */
    if (luckOk) maxErr = Math.max(maxErr, Math.abs(got - start)); else hit.luck++;
    ok(`${id}: luck ${dir === "F" ? "forward" : "backward"} from ${start}y`, luckOk, y ? `${y[1]} ${got.toFixed(3)}y` : "no luck line");
    if (tstH != null) {
      const t = out.match(/hour from (\d+):(\d+) true solar/), v = t ? +t[1] + t[2] / 60 : NaN;
      let dv = (v - tstH) * 60; if (dv > 720) dv -= 1440; if (dv < -720) dv += 1440;
      const tOk = dv <= 1.0 && dv >= -2.0;          /* chart floors to the minute; NOAA EoT good to about ±1 min */
      if (!tOk) hit.tst++;
      ok(`${id}: true solar time ≈ ${tstH.toFixed(3)}h`, tOk, `${t && t[0]} (Δ ${dv.toFixed(2)} min)`);
    }
    // extras: 胎元 (month stem+1, branch+3) and 命宮 must follow the corrected month pillar
    const e = out.match(/胎元 (\S\S) · Life palace 命宮 (\S\S)/);
    const ms = G.indexOf(M[0]), mb = Z.indexOf(M[1]), hb = Z.indexOf(H[1]), ys = G.indexOf(Y[0]);
    const tai = G[(ms + 1) % 10] + Z[(mb + 3) % 12];
    const mnum = (mb - 2 + 12) % 12 + 1;                         /* 寅 month = 1 */
    const mgB = ((4 - mnum - hb) % 12 + 12) % 12;                /* 子上起正月逆數至生月, 加生時順數至卯 */
    const mgS = ((ys % 5) * 2 + 2 + (mgB - 2 + 12) % 12) % 10;
    const eOk = e && e[1] === tai && e[2] === G[mgS] + Z[mgB];
    if (!eOk) hit.extras++;
    ok(`${id}: 胎元 ${tai} 命宮 ${G[mgS] + Z[mgB]}`, eOk, e ? e[1] + " " + e[2] : "no extras line");
  }
  return { n, hit, maxErr };
}
const s1 = checkPillars(REF, [], "TST");
const s2 = checkPillars(REF_STD, ["--std-time"], "STD");

/* ================= 3. the 節-clock fix, directly ================= */
{
  // New York, 2024-02-04 05:00 EST = 10:00 UT, 1.5 h after 立春 (08:27 UT). Before the fix: 癸卯 乙丑, backward.
  const out = run(["2024-02-04", "05:00", "-5", "-5", "40.71", "-74.0", "male", "--only", "bazi", "--asof", "2026-12-09"]);
  ok("NYC just after 立春: year 甲辰 month 丙寅", /Year 甲辰  Month 丙寅  Day 戊戌  Hour 甲寅/.test(out));
  ok("NYC just after 立春: luck forward, first pillar 丁卯", /Luck pillars \(forward, start 9y 1[01]m/.test(out) && /^丁卯·/m.test(out));
  ok("NYC just after 立春: extras use the corrected month (胎元 丁巳, 命宮 丁丑)", /胎元 丁巳 · Life palace 命宮 丁丑/.test(out));
  // Tokyo, 40 min BEFORE 立春 1985 by the instant; Beijing clock vs Tokyo solar clock used to flip it the other way
  const o2 = run(["1985-02-04", "06:32", "+10", "+9", "35.7", "139.7", "male", "--only", "bazi", "--asof", "2026-12-09"]);
  ok("Tokyo 40 min before 立春: still 甲子 year, 丁丑 month, forward", /Year 甲子  Month 丁丑/.test(o2) && /Luck pillars \(forward/.test(o2));
  // library helper: without utMs, unchanged; with utMs, year/month by instant, day/hour by local clock
  const ct = { y: 2024, m: 2, d: 4, hh: 4, mm: 50 };
  const plain = X.baziLunar({ Solar }, ct).getEightChar(), fixed = X.baziLunar({ Solar }, ct, Date.UTC(2024, 1, 4, 10, 0)).getEightChar();
  ok("baziLunar without utMs = plain lunar-javascript", plain.getYear() === "癸卯" && plain.getMonth() === "乙丑");
  ok("baziLunar with utMs: 甲辰 丙寅 戊戌 甲寅, yun forward", fixed.getYear() === "甲辰" && fixed.getMonth() === "丙寅" && fixed.getDay() === "戊戌" && fixed.getTime() === "甲寅" && fixed.getYun(1).isForward());
  ok("baziLunar does not disturb the original lunar object", Solar.fromYmdHms(2024, 2, 4, 4, 50, 0).getLunar().getEightChar().getYear() === "癸卯");
}

/* ================= 4. 子 hour convention (documented, not changed) ================= */
{
  // Beijing 2024-01-01 23:40 clock ≈ 23:23 true solar
  const out = run(["2024-01-01", "23:40", "+8", "+8", "39.9", "116.4", "female", "--only", "bazi,zwds", "--asof", "2026-12-09"]);
  ok("夜子時: BaZi keeps the day (甲子) and takes the next day's 子 stem (丙子)", /Day 甲子  Hour 丙子/.test(out));
  ok("夜子時: BaZi lunar date stays 冬月二十", /Lunar date: 二〇二三年冬月二十/.test(out));
  ok("夜子時: ZWDS (iztro, time index 12) rolls to the next lunar day 冬月廿一", /=== ZWDS \(\S+, lunar 二〇二三年冬月廿一\)/.test(out));
  const o0 = run(["2024-01-02", "00:40", "+8", "+8", "39.9", "116.4", "female", "--only", "bazi", "--asof", "2026-12-09"]);
  ok("早子時 (00:xx): day 乙丑, hour 丙子", /Day 乙丑  Hour 丙子/.test(o0));
}

/* ================= 5. ZWDS: board fed the true-solar moment; hand formulas ================= */
const ZREF = require_ZREF();
let zbad = 0;
for (const r of ZREF) {
  const [tag, date, time, clock, std, lat, lon, gender, lunar, ming, shen, ju] = r;
  const out = run([date, time, clock, std, String(lat), String(lon), gender, "--only", "zwds"]);
  const hd = out.match(/=== ZWDS \((\S+), lunar (\S+)\) ===/), ml = out.match(/^(\S\S) 命宫/m);
  const good = hd && ml && hd[1] === ju && ml[1] === ming;
  if (!good) zbad++;
  ok(`ZWDS ${tag} ${date} ${time} ${clock} ${lon}: ${ju}, 命宮 ${ming} (lunar ${lunar})`, good, hd ? `${hd[1]} 命宮 ${ml && ml[1]}` : "no ZWDS header");
}
{
  const { astro } = require("./libs.js");
  // 身宮 is not printed by the CLI; check iztro directly for the leap-month and CNY-crossing rows
  const c1 = astro.bySolar("2023-4-10", 6, "male", true, "zh-CN");
  ok("iztro leap month day 20 counts as month 3 (命宮 戌, 身宮 戌 at 午 hour)", c1.earthlyBranchOfSoulPalace === "戌" && c1.earthlyBranchOfBodyPalace === "戌");
  const c2 = astro.bySolar("2023-3-30", 4, "female", true, "zh-CN");
  ok("iztro leap month day 9 stays month 2 (命宮 亥, 身宮 未 at 辰 hour)", c2.earthlyBranchOfSoulPalace === "亥" && c2.earthlyBranchOfBodyPalace === "未");
  const o = run(["2024-02-10", "01:30", "+8", "+8", "39.47", "75.99", "female", "--only", "bazi,zwds", "--asof", "2026-12-09"]);
  ok("Kashgar 01:30 on lunar new year's day = 22:19 true solar the day before: BaZi 癸卯 day, 癸亥 hour, ZWDS 腊月三十, 命宮 甲寅",
     /Day 癸卯  Hour 癸亥/.test(o) && /=== ZWDS \(水二局, lunar 二〇二三年腊月三十\)/.test(o) && /^甲寅 命宫/m.test(o));
}

/* ================= 5b. 23:00 to midnight on the last day of a lunar month =================
   ZWDS rolls the day at 23:00, so a 23:30 birth has the board of 00:30 the next morning, also when that
   morning opens a new lunar month or year. iztro before 2.7 rolled the day and kept the old month and year
   (SylarLong/iztro issue 314); the site still ran 2.6.1 on 2026-12-21, the CLI already 2.7.1. */
{
  const CN = require("./core-chinese.js");
  const board = (s, hh, gender) => JSON.stringify(CN.zwdsBoard(CN.zwdsChart({ ct: { y: s.getYear(), m: s.getMonth(), d: s.getDay(), hh, mm: 30 }, gender })));
  const off = []; let ends = 0, eves = 0, s = Solar.fromYmd(2000, 1, 1);
  while (s.getYear() < 2010) {
    const t = s.next(1), L = t.getLunar();
    if (L.getDay() === 1) { const g = ends++ % 2 ? "male" : "female"; if (L.getMonth() === 1) eves++; if (board(s, 23, g) !== board(t, 0, g)) off.push(s.toYmd()); }
    s = t;
  }
  ok(`ZWDS late 子: 23:30 on all ${ends} lunar month-ends of 2000-2009 (${eves} new year's eves) gives the next morning's board`, ends === 124 && eves === 10 && !off.length, `${off.length} differ: ${off.slice(0, 5).join(" ")}`);
  const z = (d) => run([d, "23:30", "+8", "+8", "30", "120", "male", "--only", "zwds"]);
  ok("ZWDS late 子, month-end 2000-03-05 23:30: lunar 二月初一, 命宮 己卯 with 太阳 天梁", /=== ZWDS \(土五局, lunar 二〇〇〇年二月初一\)/.test(z("2000-03-05")) && /^己卯 命宫   太阳\(庙\)·禄 天梁\(庙\)/m.test(z("2000-03-05")));
  ok("ZWDS late 子, new year's eve 2000-02-04 23:30: lunar 二〇〇〇年正月初一, 命宮 戊寅 with 武曲 天相", /=== ZWDS \(土五局, lunar 二〇〇〇年正月初一\)/.test(z("2000-02-04")) && /^戊寅 命宫   武曲\(得\)·权 天相\(庙\)/m.test(z("2000-02-04")));
}

/* ================= 6. ZWDS display: minor-star 四化; --fly edges ================= */
{
  const f = run([...FIX, "--only", "zwds"]);
  ok("fixture: 右弼 shows its 科 (戊 year: 贪狼祿 太阴權 右弼科 天机忌)", /\(右弼·科 陀罗\)/.test(f) && /贪狼\(平\)·禄/.test(f) && /太阴\(庙\)·权/.test(f) && /天机\(旺\)·忌/.test(f));
  const s = run(["1991-03-01", "06:30", "+8", "+8", "39.9", "116.4", "male", "--only", "zwds"]);
  ok("辛 year: 文昌·忌 and 文曲·科 are shown", /文昌·忌/.test(s) && /文曲·科/.test(s));
  const before = run([...FIX, "--only", "zwds", "--fly", "1980-01-01"]);
  ok("--fly before birth: no crash, says so", /Decadal 大限: none in effect \(1980-01-01 is before birth\)/.test(before));
  const late = run([...FIX, "--only", "zwds", "--fly", "2120-01-01"]);
  ok("--fly past the last decade: no crash; decadal flagged, yearly 己卯 still printed",
     /Decadal 大限: none in effect \(2120-01-01 is past the last 大限\)/.test(late) && /Yearly 流年 己卯/.test(late));
  const mid = run([...FIX, "--only", "zwds", "--fly", "2030-05-01"]);
  ok("--fly 2030-05-01: decade 戊午 (ages 42–51, 财帛) with 戊 四化 贪狼 太阴 右弼 天机", /Decadal 大限 戊午: 贪狼 太阴 右弼 天机  \(命宮→natal 财帛\)/.test(mid));
  ok("--fly 2030-05-01: 流年 庚戌 on the natal 命宫; 流日 丙申 (JDN day pillar)", /Yearly 流年 庚戌: \S+ \S+ \S+ \S+  \(命宮→natal 命宫\)/.test(mid) && /Daily 流日 丙申/.test(mid));
  const first = run([...FIX, "--only", "zwds", "--fly", "1988-08-18"]);
  ok("--fly on the birth date: decade 壬戌 = 命宮, 流日 乙巳", /Decadal 大限 壬戌/.test(first) && /Daily 流日 乙巳/.test(first));
}

/* ================= 7. "today's pillars" with --asof ================= */
{
  const t = (d, env) => (run([...FIX, "--only", "bazi", "--asof", d], env).match(/Pillars for \S+: (.+)/) || [])[1];
  ok("--asof 2026-02-10 (after 立春, before lunar new year): 丙午 庚寅 乙卯", t("2026-02-10") === "丙午 庚寅 乙卯", t("2026-02-10"));
  ok("--asof 2027-02-05 (after 立春, before lunar new year): 丁未 壬寅 乙卯", t("2027-02-05") === "丁未 壬寅 乙卯", t("2027-02-05"));
  ok("--asof 2026-02-03 (before 立春): 乙巳 己丑 戊申", t("2026-02-03") === "乙巳 己丑 戊申", t("2026-02-03"));
  ok("--asof 2020-12-21 with the machine at UTC+14: day still 戊戌", t("2020-12-21", { TZ: "Pacific/Kiritimati" }) === "庚子 戊子 戊戌", t("2020-12-21", { TZ: "Pacific/Kiritimati" }));
  ok("--asof 2020-12-21 with the machine at UTC−11: day still 戊戌", t("2020-12-21", { TZ: "Pacific/Pago_Pago" }) === "庚子 戊子 戊戌");
}

/* the day a 節 falls: the as-of line, the year line and the day-by-day list all go by the instant, at that date's noon at the birthplace */
{
  const at = (place, d) => { const o = run([...place, "--only", "bazi", "--asof", d, "--daily", "1"]), l = o.match(/Pillars for \S+: (\S+) (\S+) (\S+)/), f = o.match(/^Month (\S+) · Year (\S+)/m), y = o.match(/^Year (\S+) \(as of/m)[1];
    return l[1] === f[2] && l[2] === f[1] && l[1] === y && o.includes(`${d} `) ? l.slice(1).join(" ") : `they differ: ${l.slice(1)} / ${f.slice(1)} / ${y}`; };
  const shanghai = ["1988-06-11", "14:20", "+8", "+8", "31.2", "121.5", "female"], samoa = ["1995-06-11", "10:20", "-11", "-11", "-13.8", "-171.8", "female"];
  ok("2028-02-04, 立春 at 16:31 in Shanghai: at noon still 丁未 癸丑", at(shanghai, "2028-02-04") === "丁未 癸丑 己未", at(shanghai, "2028-02-04"));
  ok("2028-02-05 in Shanghai: 戊申 甲寅", at(shanghai, "2028-02-05") === "戊申 甲寅 庚申", at(shanghai, "2028-02-05"));
  ok("2028-02-04 in Samoa (UT-11) noon comes after it: 戊申 甲寅", at(samoa, "2028-02-04") === "戊申 甲寅 己未", at(samoa, "2028-02-04"));
}

/* ================= 8. fixture unchanged where nothing was wrong ================= */
{
  const f = run([...FIX, "--only", "bazi,zwds", "--full", "--asof", "2026-12-09"]);
  ok("fixture BaZi pillars/hour/luck unchanged", /hour from 19:08 true solar/.test(f) && /Year 戊辰  Month 庚申  Day 乙巳  Hour 丙戌/.test(f) && /Luck pillars \(backward, start 3y 8m 20d after birth\)/.test(f));
  ok("fixture extras unchanged: 胎元 辛亥 命宮 癸亥 身宮 己未", /胎元 辛亥 · Life palace 命宮 癸亥 · Body palace 身宮 己未/.test(f));
  ok("fixture ZWDS 水二局, 壬戌 命宫 破军(旺)", /=== ZWDS \(水二局, lunar 一九八八年七月初七\)/.test(f) && /^壬戌 命宫   破军\(旺\)/m.test(f));
}

/* ================= 9. which calendar: the date line, and offsets typed carelessly ================= */
/* day and hour pillars by golden/tools/ref_chinese.py (Swiss Ephemeris solar time, sexagenary count), worked from the standard
   offset the place really keeps. Beside the date line the calendar is the clock's, not the longitude's. Everywhere else an offset
   that belongs to some other zone moves nothing: it is still the same instant at the same place. */
{
  const ROWS = [
    ["Samoa", "2015-05-10", "10:00", "+13", "+13", -13.8, -171.9, "丙戌", "癸巳"],
    ["Kiritimati", "2006-04-18", "12:00", "+14", "+14", 1.9, -157.4, "丁丑", "丙午"],
    ["Tonga in summer time, ten to midnight on new year's eve", "2000-12-31", "23:50", "+14", "+13", -21.1, -175.2, "癸亥", "癸亥"],
    ["Chukotka on +11, the winter of 2010-11", "2011-01-15", "13:00", "+11", "+11", 66.0, -170.5, "庚午", "癸未"],
    ["western Aleutians in summer time", "1990-07-08", "09:40", "-9", "-10", 52.9, 173.1, "甲戌", "丁卯"],
    ["Fiji, a stone's throw west of the 180th meridian", "1983-05-09", "05:30", "+12", "+12", -16.8, 179.95, "丁酉", "癸卯"],
    ["Fiji, a stone's throw east of it", "1983-05-09", "05:30", "+12", "+12", -16.8, -179.95, "丁酉", "癸卯"],
    ["New York, standard offset left at +9", "1991-03-05", "14:20", "-5", "+9", 40.7, -74.0, "甲戌", "辛未"],
    ["California in summer time, standard offset left at +9", "1978-08-12", "03:10", "-7", "+9", 34.1, -118.2, "丙午", "己丑"],
    ["Hawaii, standard offset left at +9", "2003-06-02", "08:15", "-10", "+9", 21.3, -157.8, "丙午", "壬辰"],
    ["Seoul, typed in New York time", "1994-11-23", "19:30", "-5", "-5", 37.6, 127.0, "甲寅", "己巳"],
    ["Auckland, typed in New York time", "2011-02-14", "06:05", "-5", "-5", -36.8, 174.8, "庚子", "丁亥"],
    ["Sydney, typed in Pacific time", "2003-12-05", "17:40", "-8", "-8", -33.9, 151.2, "癸丑", "戊午"],
    ["Hawaii, typed in Korean time", "1997-04-10", "13:15", "+9", "+9", 21.3, -157.8, "辛巳", "丁酉"],
    ["Fiji in November, typed in UT", "1987-11-03", "10:00", "+0", "+0", -17.7, 178.2, "丙辰", "己亥"],
    ["Midway in November, typed in UT", "1999-11-04", "21:30", "+0", "+0", 28.2, -177.4, "庚申", "辛巳"],
  ];
  for (const [what, date, time, clock, std, lat, lon, D, H] of ROWS) {
    const m = run([date, time, clock, std, String(lat), String(lon), "female", "--only", "bazi", "--asof", "2026-12-24"]).match(/Day (\S\S)  Hour (\S\S)/) || [];
    ok(`calendar: ${what}: ${D} ${H}`, m[1] === D && m[2] === H, m.slice(1).join(" "));
  }
  const { dateLineDays, trueSolarLocal } = require("./core-chinese.js"), side = (lon, clockoff, stdoff) => dateLineDays({ lon, clockoff, stdoff });
  const OTHER = [["Wallis", -176.2, 12, 12, 1], ["Lau, Fiji", -178.8, 13, 12, 1], ["Chathams", -176.5, 13.75, 12.75, 1], ["Tokelau", -171.8, 13, 13, 1], ["Attu, its western end, in summer time", 172.44, -9, -10, -1], ["Kwajalein to 1993", 167.7, -12, -12, -1]];
  const OWN = [["Midway", -177.4, -11, -11], ["Baker Island", -176.5, -12, -12], ["Samoa to 2011", -171.9, -11, -11], ["Adak", -176.7, -9, -10], ["Chukotka, Anadyr", 177.5, 13, 12], ["New Zealand", 178.3, 13, 12], ["Xinjiang", 74, 9, 8], ["Spain", -9, 2, 1], ["Argentina, the Andes", -72.5, -2, -3], ["Auckland in Pacific time", 174.8, -8, -8], ["Honolulu in Korean time", -157.8, 9, 9], ["UT on the date line", 180, 0, 0]];
  for (const [n, lon, c, s, d] of OTHER) ok(`calendar: ${n} keeps the other side's date`, side(lon, c, s) === d, side(lon, c, s));
  for (const [n, lon, c, s] of OWN) ok(`calendar: ${n} keeps its own`, side(lon, c, s) === 0, side(lon, c, s));
  ok("calendar: either offset alone will do", side(-171.9, 13) === 1 && side(-171.9, undefined, 13) === 1 && side(127, 9) === 0);
  let said = ""; try { trueSolarLocal({ ut: 0, lat: 0, lon: 0 }); } catch (e) { said = e.message; }
  ok("calendar: with no offset at all it says so, it does not guess", /offset/.test(said), said);
}

console.log(`four pillars: ${s1.n} true-solar + ${s2.n} standard-time cases; pillar mismatches ${s1.hit.pillars + s2.hit.pillars}, luck ${s1.hit.luck + s2.hit.luck} (max start error ${Math.max(s1.maxErr, s2.maxErr).toFixed(3)} y), TST ${s1.hit.tst}, extras ${s1.hit.extras + s2.hit.extras}; ZWDS ${ZREF.length} cases, ${zbad} mismatches`);
console.log(fail ? `${fail} FAILED, ${pass} passed` : `bazi/zwds tests passed (${pass} assertions).`);
process.exit(fail ? 1 : 0);

/* ================= reference tables (generated; see header) ================= */
/* [tag, date, time, clock, std, lat, lon, gender, year, month, day, hour, F/B, start years, true-solar hour] */
function require_REF() { return [
  ["random", "1985-10-28", "22:01", "+10", "+10", 43.1, 131.9, "female", "乙丑", "丙戌", "庚子", "丁亥", "F", 3.326, 21.081],
  ["random", "1927-05-16", "22:17", "-10", "-10", 21.3, -157.8, "female", "丁卯", "乙巳", "庚戌", "丁亥", "F", 6.793, 21.828],
  ["random", "1920-09-27", "23:28", "+10", "+10", 43.1, 131.9, "female", "庚申", "乙酉", "戊子", "癸亥", "B", 6.528, 22.413],
  ["random", "1977-03-11", "10:51", "+8", "+8", 43.8, 87.6, "male", "丁巳", "癸卯", "丁卯", "甲辰", "B", 1.807, 8.51],
  ["random", "1937-07-02", "20:14", "+10", "+10", 43.1, 131.9, "male", "丁丑", "丙午", "庚寅", "乙酉", "B", 8.762, 18.966],
  ["random", "1985-01-03", "01:04", "-8", "-8", 34.05, -118.24, "female", "甲子", "丙子", "壬寅", "辛丑", "B", 9.147, 1.122],
  ["random", "1911-06-17", "19:53", "+9", "+9", 35.7, 139.7, "female", "辛亥", "甲午", "戊午", "壬戌", "F", 6.947, 20.189],
  ["random", "1977-06-28", "14:58", "-9", "-9", 61.2, -149.9, "male", "丁巳", "丙午", "丙辰", "乙未", "B", 7.728, 13.924],
  ["random", "1988-08-07", "19:29", "-8", "-8", 34.05, -118.24, "female", "戊辰", "庚申", "甲午", "甲戌", "B", 0.28, 19.501],
  ["random", "1945-03-05", "07:44", "+8", "+8", 39.9, 116.4, "male", "乙酉", "戊寅", "癸酉", "丙辰", "B", 9.603, 7.289],
  ["random", "1912-06-27", "06:46", "-9", "-9", 61.2, -149.9, "female", "壬子", "丙午", "甲戌", "丁卯", "B", 7.185, 5.727],
  ["random", "2000-10-17", "04:33", "+9", "+8", 39.9, 116.4, "male", "庚辰", "丙戌", "戊申", "甲寅", "F", 7.101, 3.555],
  ["random", "1980-07-17", "22:03", "-8", "-8", 34.05, -118.24, "male", "庚申", "癸未", "辛卯", "己亥", "F", 6.71, 22.065],
  ["random", "1994-01-04", "13:07", "-4", "-4", -33.4, -70.6, "male", "癸酉", "甲子", "庚寅", "壬午", "B", 9.535, 12.338],
  ["random", "1968-11-06", "06:39", "-9", "-9", 61.2, -149.9, "male", "戊申", "壬戌", "庚辰", "己卯", "F", 0.234, 5.927],
  ["random", "2000-03-23", "13:38", "+9", "+9", 35.7, 139.7, "male", "庚辰", "己卯", "庚辰", "癸未", "F", 4.096, 13.828],
  ["random", "1965-04-26", "16:17", "+5.5", "+5.5", 22.6, 88.4, "male", "乙巳", "庚辰", "庚戌", "甲申", "B", 7.148, 16.713],
  ["random", "2004-04-20", "08:51", "-10", "-10", 21.3, -157.8, "male", "甲申", "戊辰", "己巳", "戊辰", "F", 4.794, 8.35],
  ["random", "1937-08-28", "07:24", "+10", "+9", 35.7, 139.7, "male", "丁丑", "戊申", "丁亥", "癸卯", "B", 6.639, 6.683],
  ["near-jie*", "2026-11-07", "00:32", "-10", "-10", 21.3, -157.8, "female", "丙午", "己亥", "乙酉", "丙子", "B", 0.009, 0.283],
  ["near-jie*", "1987-03-05", "22:47", "-5", "-5", 40.7, -74, "male", "丁卯", "癸卯", "癸丑", "癸亥", "B", 0.012, 22.65],
  ["near-jie*", "2017-07-07", "07:27", "+11", "+10", -33.9, 151.2, "male", "丁酉", "丙午", "乙未", "己卯", "B", 10.456, 6.455],
  ["near-jie", "1981-01-05", "23:04", "+12", "+12", -36.8, 174.8, "male", "庚申", "己丑", "癸未", "癸亥", "F", 9.817, 22.642],
  ["near-jie*", "1985-02-04", "06:32", "+10", "+9", 35.7, 139.7, "male", "甲子", "丁丑", "甲戌", "丁卯", "F", 0.009, 5.621],
  ["near-jie*", "1913-05-06", "12:36", "+8", "+8", 43.8, 87.6, "female", "癸丑", "丁巳", "丁亥", "乙巳", "F", 10.384, 10.499],
  ["near-jie*", "1906-10-08", "22:48", "-7", "-8", 34.05, -118.24, "male", "丙午", "戊戌", "乙酉", "丁亥", "F", 10.028, 22.131],
  ["near-jie*", "1925-10-09", "02:15", "+5.5", "+5.5", 22.6, 88.4, "male", "乙丑", "丙戌", "丙寅", "己丑", "B", 0.013, 2.856],
  ["near-jie*", "1929-11-08", "05:00", "+9", "+9", 35.7, 139.7, "male", "己巳", "甲戌", "丁巳", "癸卯", "B", 10.017, 5.582],
  ["near-jie", "1967-01-06", "11:43", "+10", "+9", 37.57, 126.98, "male", "丙午", "辛丑", "庚午", "辛巳", "F", 9.817, 10.1],
  ["near-jie*", "1969-02-03", "15:10", "-9", "-9", 61.2, -149.9, "female", "己酉", "丙寅", "己酉", "辛未", "F", 9.917, 13.947],
  ["near-jie*", "1950-07-07", "18:11", "+0", "+0", 64.1, -21.9, "female", "庚寅", "癸未", "癸卯", "庚申", "B", 0.013, 16.646],
  ["near-jie", "2025-03-05", "18:24", "+10", "+10", -33.9, 151.2, "male", "乙巳", "己卯", "癸酉", "辛酉", "B", 0.004, 18.277],
  ["near-jie*", "1993-07-07", "08:46", "+5.5", "+5.5", 22.6, 88.4, "female", "癸酉", "己未", "己丑", "己巳", "F", 10.459, 9.084],
  ["near-jie*", "1999-05-06", "07:44", "+8", "+8", 43.8, 87.6, "male", "己卯", "己巳", "戊午", "乙卯", "B", 0.01, 5.632],
  ["near-jie*", "1957-02-04", "04:17", "+1", "+1", 40.4, -3.7, "female", "丁酉", "壬寅", "丁未", "辛丑", "F", 9.901, 2.811],
  ["near-jie", "1959-10-09", "09:24", "+8", "+8", 39.9, 116.4, "male", "己亥", "甲戌", "甲子", "己巳", "B", 0.003, 9.373],
  ["near-jie*", "1942-01-05", "14:18", "-9", "-9", 61.2, -149.9, "female", "辛巳", "辛丑", "戊午", "己未", "F", 9.827, 13.226],
  ["near-jie", "1909-11-07", "17:04", "-8", "-8", 34.05, -118.24, "female", "己酉", "甲戌", "辛未", "丁酉", "F", 0.002, 17.453],
  ["near-jie*", "1971-02-04", "20:54", "+10", "+10", 43.1, 131.9, "male", "庚戌", "己丑", "庚申", "丙戌", "F", 0.007, 19.466],
  ["near-jie*", "1923-08-08", "06:19", "-9", "-9", 61.2, -149.9, "female", "癸亥", "庚申", "癸丑", "乙卯", "F", 10.356, 5.224],
  ["near-jie*", "1974-06-06", "08:31", "+5.5", "+5.5", 22.6, 88.4, "female", "甲寅", "庚午", "戊寅", "丙辰", "B", 0.016, 8.94],
  ["near-jie*", "1936-12-06", "22:12", "-9", "-9", 61.2, -149.9, "male", "丙子", "庚子", "壬戌", "辛亥", "F", 9.813, 21.347],
  ["near-jie*", "1925-06-06", "02:08", "-5", "-5", 40.7, -74, "male", "乙丑", "壬午", "辛酉", "己丑", "B", 0.017, 2.23],
  ["near-jie*", "1936-09-07", "12:38", "-8", "-8", 34.05, -118.24, "male", "丙子", "丁酉", "壬辰", "丙午", "F", 10.207, 12.783],
  ["near-jie", "1935-05-07", "00:31", "+12", "+12", -36.8, 174.8, "male", "乙亥", "辛巳", "癸未", "壬子", "B", 0.018, 0.229],
  ["near-jie*", "1964-01-05", "22:34", "-10", "-10", 21.3, -157.8, "female", "癸卯", "乙丑", "癸丑", "癸亥", "F", 9.813, 21.963],
  ["near-jie*", "1960-07-07", "00:41", "-4", "-4", -33.4, -70.6, "male", "庚子", "癸未", "乙未", "戊子", "F", 10.449, 23.899],
  ["near-jie*", "2024-03-04", "16:51", "-10", "-10", 21.3, -157.8, "female", "甲辰", "丁卯", "丁卯", "戊申", "B", 0.007, 16.129],
  ["near-jie*", "1946-05-06", "10:15", "+5.5", "+5.5", 22.6, 88.4, "female", "丙戌", "癸巳", "庚辰", "辛巳", "B", 0.019, 10.702],
  ["near-jie*", "1926-06-06", "08:18", "-4", "-4", -33.4, -70.6, "male", "丙寅", "甲午", "丙寅", "壬辰", "F", 10.469, 7.622],
  ["near-jie*", "1935-08-08", "05:07", "-7", "-8", 34.05, -118.24, "female", "乙亥", "甲申", "丙辰", "庚寅", "F", 10.365, 4.135],
  ["near-jie", "1957-06-05", "23:32", "+1", "+1", 40.4, -3.7, "male", "丁酉", "乙巳", "戊申", "癸亥", "B", 10.383, 22.317],
  ["near-jie*", "1970-11-07", "16:05", "-4", "-4", -33.4, -70.6, "male", "庚戌", "丁亥", "辛卯", "丙申", "F", 9.896, 15.646],
  ["near-jie", "1931-03-06", "19:46", "+8", "+8", 39.47, 75.99, "male", "辛未", "庚寅", "庚申", "甲申", "B", 9.904, 16.634],
  ["lichun", "2003-02-03", "22:40", "-5", "-5", -12, -77, "female", "壬午", "癸丑", "丁未", "辛亥", "B", 9.794, 22.307],
  ["lichun*", "2013-02-03", "23:38", "+1", "+1", 40.4, -3.7, "female", "癸巳", "甲寅", "庚子", "丁亥", "F", 9.828, 22.161],
  ["lichun*", "1988-02-04", "17:02", "-5", "-5", -12, -77, "male", "戊辰", "甲寅", "己丑", "壬申", "F", 9.816, 16.672],
  ["lichun", "1950-02-03", "15:56", "-8", "-8", 34.05, -118.24, "female", "己丑", "丁丑", "己巳", "壬申", "F", 0.131, 15.825],
  ["lichun*", "1965-02-04", "06:53", "+1", "+1", 40.4, -3.7, "male", "乙巳", "戊寅", "己丑", "丁卯", "B", 0.071, 5.41],
  ["lichun*", "1932-02-05", "03:03", "+0", "+0", 64.1, -21.9, "male", "壬申", "壬寅", "丙申", "己丑", "F", 9.886, 1.362],
  ["lichun*", "1969-02-04", "09:48", "+8", "+8", 43.8, 87.6, "female", "己酉", "丙寅", "庚戌", "庚辰", "F", 9.894, 7.414],
  ["lichun", "1907-02-05", "17:36", "+8", "+8", 39.9, 116.4, "male", "丁未", "壬寅", "乙酉", "乙酉", "B", 0.148, 17.131],
  ["lichun*", "1922-02-04", "14:27", "-5", "-5", -12, -77, "male", "壬戌", "壬寅", "癸卯", "己未", "F", 9.849, 14.089],
  ["lichun", "1906-02-04", "03:40", "-9", "-9", 61.2, -149.9, "male", "乙巳", "己丑", "己卯", "乙丑", "B", 9.77, 2.446],
  ["lichun", "1961-02-04", "05:16", "+12", "+12", -36.8, 174.8, "male", "庚子", "己丑", "戊辰", "甲寅", "F", 0.113, 4.695],
  ["lichun*", "1955-02-04", "11:56", "-9", "-9", 61.2, -149.9, "male", "乙未", "戊寅", "丙申", "癸巳", "B", 0.092, 10.712],
  ["zi-hour", "1935-08-14", "23:02", "-5", "-5", -12, -77, "female", "乙亥", "甲申", "壬戌", "辛亥", "F", 8.144, 22.817],
  ["zi-hour", "1951-04-18", "23:48", "-4", "-4", -33.4, -70.6, "female", "辛卯", "壬辰", "戊子", "甲子", "F", 5.727, 23.104],
  ["zi-hour", "1984-06-18", "00:04", "-9", "-9", 61.2, -149.9, "female", "甲子", "庚午", "壬午", "壬子", "B", 4.291, 23.061],
  ["zi-hour", "1914-12-31", "00:09", "+9", "+8", 39.9, 116.4, "female", "甲寅", "丙子", "庚寅", "丁亥", "B", 7.563, 22.876],
  ["zi-hour", "2018-10-21", "02:19", "+0", "+0", 64.1, -21.9, "male", "戊戌", "壬戌", "丙戌", "己丑", "F", 5.795, 1.114],
  ["zi-hour", "2005-03-05", "00:47", "-4", "-4", -33.4, -70.6, "female", "乙酉", "戊寅", "丁亥", "壬子", "F", 0.097, 23.873],
  ["zi-hour", "1962-10-01", "01:30", "+6.5", "+5.5", 22.6, 88.4, "female", "壬寅", "己酉", "壬申", "辛丑", "B", 7.552, 1.064],
  ["zi-hour", "1953-01-05", "01:25", "+1", "+1", 40.4, -3.7, "female", "壬辰", "壬子", "丙辰", "戊子", "B", 9.618, 0.096],
  ["zi-hour", "2001-09-04", "01:22", "+1", "+0", 64.1, -21.9, "male", "辛巳", "丙申", "己巳", "乙亥", "B", 9.187, 22.914],
  ["zi-hour", "2012-03-10", "00:46", "+9", "+9", 37.57, 126.98, "male", "壬辰", "癸卯", "庚午", "丙子", "F", 8.574, 0.049],
  ["zi-hour", "1937-05-15", "01:07", "+12", "+12", -36.8, 174.8, "female", "丁丑", "乙巳", "壬寅", "庚子", "F", 7.531, 0.835],
  ["zi-hour", "1916-01-17", "00:46", "+9", "+9", 37.57, 126.98, "female", "乙卯", "己丑", "癸丑", "壬子", "F", 6.493, 0.081],
  ["far-lon*", "2026-02-04", "01:58", "+0", "+0", 64.1, -21.9, "male", "丙午", "庚寅", "己酉", "甲子", "F", 9.834, 0.281],
  ["far-lon", "2025-09-24", "00:29", "-10", "-10", 21.3, -157.8, "male", "乙巳", "乙酉", "丙申", "戊子", "B", 5.689, 0.096],
  ["far-lon", "2019-12-18", "07:14", "+10", "+10", 43.1, 131.9, "female", "己亥", "丙子", "己丑", "丁卯", "F", 6.337, 6.091],
  ["far-lon", "1918-09-20", "10:09", "+10", "+10", 43.1, 131.9, "female", "戊午", "辛酉", "庚午", "辛巳", "B", 3.841, 9.049],
  ["far-lon", "1970-09-23", "05:42", "+8", "+8", 43.8, 87.6, "male", "庚戌", "乙酉", "丙午", "庚寅", "F", 5.268, 3.664],
  ["far-lon", "1901-01-16", "10:15", "+8", "+8", 39.47, 75.99, "male", "庚子", "己丑", "甲午", "戊辰", "F", 6.464, 7.169],
  ["far-lon", "2020-08-04", "15:23", "+8", "+8", 39.47, 75.99, "male", "庚子", "癸未", "己卯", "庚午", "F", 0.913, 12.344],
  ["far-lon", "2019-07-04", "23:51", "-10", "-10", 21.3, -157.8, "male", "己亥", "庚午", "壬寅", "壬子", "B", 9.816, 23.259],
  ["dst*", "1984-09-07", "15:58", "+1", "+0", 64.1, -21.9, "male", "甲子", "癸酉", "甲辰", "辛未", "F", 10.163, 13.537],
  ["dst", "2024-12-06", "05:15", "+10", "+9", 35.7, 139.7, "female", "甲辰", "乙亥", "甲辰", "丙寅", "B", 9.624, 4.714],
  ["dst", "2000-06-05", "13:50", "+13", "+12", -36.8, 174.8, "male", "庚辰", "辛巳", "甲午", "庚午", "F", 0.113, 12.518],
  ["dst", "1965-03-24", "10:00", "+2", "+1", 40.4, -3.7, "female", "乙巳", "己卯", "丁丑", "甲辰", "F", 3.89, 7.637],
  ["dst", "1962-07-24", "01:55", "+2", "+1", 40.4, -3.7, "male", "壬寅", "丁未", "壬戌", "壬子", "F", 5.009, 23.562],
  ["cny", "1919-01-31", "09:17", "+5.5", "+5.5", 22.6, 88.4, "male", "戊午", "乙丑", "癸未", "丁巳", "F", 1.568, 9.461],
  ["cny", "1953-02-13", "14:46", "-8", "-8", 34.05, -118.24, "female", "癸巳", "甲寅", "乙未", "癸未", "F", 6.643, 14.646],
  ["cny", "2009-01-25", "04:48", "-9", "-9", 61.2, -149.9, "female", "戊子", "乙丑", "庚午", "戊寅", "B", 6.786, 3.611],
  ["cny", "1925-01-23", "19:58", "-5", "-5", -12, -77, "female", "甲子", "丁丑", "丁未", "庚戌", "B", 6.071, 19.645],
  ["cny", "1921-02-07", "23:00", "+0", "+0", 51.5, -0.13, "male", "辛酉", "庚寅", "辛丑", "己亥", "B", 1.204, 22.758]
]; }
/* --std-time rows: same columns minus true-solar hour */
function require_REF_STD() { return [
  ["near-jie", "2026-11-07", "00:32", "-10", "-10", 21.3, -157.8, "female", "丙午", "己亥", "乙酉", "丙子", "B", 0.009],
  ["near-jie", "1987-03-05", "22:47", "-5", "-5", 40.7, -74, "male", "丁卯", "癸卯", "癸丑", "癸亥", "B", 0.012],
  ["near-jie", "2017-07-07", "07:27", "+11", "+10", -33.9, 151.2, "male", "丁酉", "丙午", "乙未", "己卯", "B", 10.456],
  ["near-jie", "1981-01-05", "23:04", "+12", "+12", -36.8, 174.8, "male", "庚申", "己丑", "癸未", "甲子", "F", 9.817],
  ["near-jie", "1994-02-03", "15:06", "-9", "-9", 61.2, -149.9, "female", "癸酉", "乙丑", "庚申", "甲申", "F", 0.02],
  ["near-jie", "1985-02-04", "06:32", "+10", "+9", 35.7, 139.7, "male", "甲子", "丁丑", "甲戌", "丁卯", "F", 0.009],
  ["near-jie", "1906-10-08", "22:48", "-7", "-8", 34.05, -118.24, "male", "丙午", "戊戌", "乙酉", "丁亥", "F", 10.028],
  ["near-jie", "1925-10-09", "02:15", "+5.5", "+5.5", 22.6, 88.4, "male", "乙丑", "丙戌", "丙寅", "己丑", "B", 0.013],
  ["near-jie", "1967-01-06", "11:43", "+10", "+9", 37.57, 126.98, "male", "丙午", "辛丑", "庚午", "辛巳", "F", 9.817],
  ["near-jie", "2019-11-07", "12:58", "-4", "-4", -33.4, -70.6, "male", "己亥", "甲戌", "戊申", "戊午", "B", 10.04],
  ["near-jie", "1969-02-03", "15:10", "-9", "-9", 61.2, -149.9, "female", "己酉", "丙寅", "己酉", "壬申", "F", 9.917],
  ["near-jie", "1947-07-07", "23:52", "+1", "+1", 40.4, -3.7, "male", "丁亥", "丙午", "丁亥", "壬子", "B", 10.463],
  ["near-jie", "2004-07-06", "08:14", "-10", "-10", 21.3, -157.8, "male", "甲申", "庚午", "丙戌", "壬辰", "F", 0.004],
  ["near-jie", "1950-07-07", "18:11", "+0", "+0", 64.1, -21.9, "female", "庚寅", "癸未", "癸卯", "辛酉", "B", 0.013]
]; }
/* [tag, date, time, clock, std, lat, lon, gender, lunar y/m/d (L = leap), 命宮, 身宮, 五行局] */
function require_ZREF() { return [
  ["leap>15", "2023-04-10", "12:10", "+8", "+8", 39.9, 116.4, "male", "2023/L2/20", "壬戌", "戌", "水二局"],
  ["leap<=15", "2023-03-30", "08:20", "+8", "+8", 39.9, 116.4, "female", "2023/L2/9", "癸亥", "未", "水二局"],
  ["leap>15", "2020-06-12", "16:40", "+9", "+9", 37.57, 126.98, "female", "2020/L4/21", "丙戌", "寅", "土五局"],
  ["leap>15", "1995-10-20", "03:05", "-4", "-5", 40.7, -74, "male", "1995/L8/26", "乙酉", "亥", "水二局"],
  ["tst-crosses-into-prev-lunar-month", "2020-05-23", "01:30", "+8", "+8", 39.47, 75.99, "male", "2020/4/30", "壬午", "辰", "木三局"],
  ["tst-crosses-cny", "2024-02-10", "01:30", "+8", "+8", 39.47, 75.99, "female", "2023/12/30", "甲寅", "子", "水二局"],
  ["late-zi", "2024-01-01", "23:40", "+8", "+8", 39.9, 116.4, "female", "2023/11/21", "甲子", "子", "金四局"],
  ["random", "1985-10-28", "22:01", "+10", "+10", 43.1, 131.9, "female", "1985/9/15", "丁亥", "酉", "土五局"],
  ["random", "1936-08-04", "00:08", "-5", "-5", 40.7, -74, "female", "1936/6/18", "乙未", "未", "金四局"],
  ["random", "1977-03-11", "10:51", "+8", "+8", 43.8, 87.6, "male", "1977/1/22", "庚戌", "午", "金四局"],
  ["random", "1980-05-06", "01:25", "+11", "+10", -33.9, 151.2, "female", "1980/3/22", "庚辰", "辰", "金四局"],
  ["random", "1924-12-05", "23:14", "+0", "+0", 64.1, -21.9, "female", "1924/11/9", "丁丑", "亥", "水二局"],
  ["random", "1977-06-28", "14:58", "-9", "-9", 61.2, -149.9, "male", "1977/5/12", "辛亥", "丑", "金四局"],
  ["random", "1915-07-23", "06:59", "+1", "+1", 40.4, -3.7, "female", "1915/6/12", "庚辰", "戌", "金四局"],
  ["random", "1928-08-23", "19:30", "+0", "+0", 51.5, -0.13, "male", "1928/7/9", "壬戌", "午", "水二局"],
  ["near-jie", "1981-01-05", "23:04", "+12", "+12", -36.8, 174.8, "male", "1980/11/30", "己丑", "亥", "火六局"],
  ["near-jie", "1925-10-09", "02:15", "+5.5", "+5.5", 22.6, 88.4, "male", "1925/8/22", "甲申", "戌", "水二局"],
  ["near-jie", "1969-02-03", "15:10", "-9", "-9", 61.2, -149.9, "female", "1968/12/17", "戊午", "申", "火六局"],
  ["near-jie", "1921-02-04", "19:06", "+10", "+10", 43.1, 131.9, "male", "1920/12/27", "庚辰", "戌", "金四局"],
  ["near-jie", "1900-06-06", "12:18", "+8", "+8", 43.8, 87.6, "male", "1900/5/10", "己丑", "亥", "火六局"],
  ["near-jie", "1971-02-04", "20:54", "+10", "+10", 43.1, 131.9, "male", "1971/1/9", "壬辰", "子", "水二局"],
  ["near-jie", "1925-06-06", "02:08", "-5", "-5", 40.7, -74, "male", "1925/L4/16", "辛巳", "未", "金四局"],
  ["near-jie", "2024-03-04", "16:51", "-10", "-10", 21.3, -157.8, "female", "2024/1/24", "庚午", "戌", "土五局"],
  ["lichun", "1988-02-04", "17:02", "-5", "-5", -12, -77, "male", "1987/12/17", "乙巳", "酉", "火六局"],
  ["lichun", "1965-02-04", "06:53", "+1", "+1", 40.4, -3.7, "male", "1965/1/3", "丁亥", "巳", "土五局"],
  ["lichun", "1907-02-05", "17:36", "+8", "+8", 39.9, 116.4, "male", "1906/12/23", "壬辰", "戌", "水二局"],
  ["lichun", "1973-02-04", "15:19", "+10", "+10", -33.9, 151.2, "female", "1973/1/2", "戊午", "戌", "火六局"],
  ["lichun", "1988-02-04", "15:41", "+8", "+8", 43.8, 87.6, "female", "1987/12/17", "丙午", "申", "水二局"],
  ["zi-hour", "1935-08-14", "23:02", "-5", "-5", -12, -77, "female", "1935/7/16", "乙酉", "未", "水二局"],
  ["zi-hour", "1926-03-06", "00:16", "+0", "+0", 51.5, -0.13, "male", "1926/1/22", "庚寅", "寅", "木三局"],
  ["zi-hour", "1952-02-11", "01:51", "-3", "-4", -33.4, -70.6, "male", "1952/1/16", "壬寅", "寅", "金四局"],
  ["zi-hour", "1906-01-27", "01:22", "+0", "+0", 51.5, -0.13, "female", "1906/1/3", "辛丑", "卯", "土五局"],
  ["zi-hour", "1951-04-18", "23:48", "-4", "-4", -33.4, -70.6, "female", "1951/3/14", "壬辰", "辰", "水二局"],
  ["zi-hour", "1985-08-29", "23:01", "-5", "-5", 40.7, -74, "male", "1985/7/15", "甲申", "申", "水二局"],
  ["zi-hour", "1905-08-13", "00:33", "+9", "+9", 37.57, 126.98, "female", "1905/7/13", "甲申", "申", "水二局"],
  ["zi-hour", "1942-10-09", "22:46", "-5", "-5", -12, -77, "female", "1942/8/30", "庚戌", "申", "金四局"],
  ["zi-hour", "1984-06-18", "00:04", "-9", "-9", 61.2, -149.9, "female", "1984/5/19", "庚午", "午", "土五局"],
  ["zi-hour", "1902-07-31", "00:09", "+10", "+10", -33.9, 151.2, "male", "1902/6/27", "丁未", "未", "水二局"],
  ["zi-hour", "1937-06-25", "00:02", "-4", "-5", -12, -77, "female", "1937/5/16", "丁未", "巳", "水二局"],
  ["zi-hour", "1999-04-19", "03:06", "+8", "+8", 39.47, 75.99, "male", "1999/3/4", "戊辰", "辰", "木三局"],
  ["far-lon", "1972-06-14", "22:34", "+8", "+8", 43.8, 87.6, "male", "1972/5/4", "戊申", "辰", "土五局"],
  ["far-lon", "1926-03-04", "22:05", "+1", "+1", 40.4, -3.7, "female", "1926/1/20", "壬辰", "子", "水二局"],
  ["far-lon", "2026-02-04", "01:58", "+0", "+0", 64.1, -21.9, "male", "2025/12/17", "己丑", "丑", "火六局"],
  ["far-lon", "1939-10-05", "19:55", "+1", "+1", 40.4, -3.7, "male", "1939/8/23", "丙子", "午", "水二局"],
  ["far-lon", "2025-09-24", "00:29", "-10", "-10", 21.3, -157.8, "male", "2025/8/3", "乙酉", "酉", "水二局"],
  ["far-lon", "1957-04-23", "02:31", "+8", "+8", 39.47, 75.99, "male", "1957/3/24", "甲辰", "辰", "火六局"],
  ["dst", "2024-12-06", "05:15", "+10", "+9", 35.7, 139.7, "female", "2024/11/6", "甲戌", "寅", "火六局"],
  ["dst", "2020-04-21", "01:05", "-4", "-5", -12, -77, "female", "2020/3/29", "庚辰", "辰", "金四局"],
  ["dst", "1962-07-24", "01:55", "+2", "+1", 40.4, -3.7, "male", "1962/6/23", "丁未", "未", "水二局"],
  ["cny", "1919-01-31", "09:17", "+5.5", "+5.5", 22.6, 88.4, "male", "1918/12/30", "庚申", "午", "木三局"],
  ["cny", "1984-02-02", "01:58", "+8", "+8", 43.8, 87.6, "female", "1984/1/1", "丙寅", "寅", "火六局"],
  ["cny", "1905-02-04", "19:16", "+9", "+9", 37.57, 126.98, "male", "1905/1/1", "辛巳", "亥", "金四局"],
  ["cny", "2020-01-25", "22:23", "+10", "+10", -33.9, 151.2, "female", "2020/1/1", "己卯", "丑", "土五局"],
  ["cny", "1953-02-13", "14:46", "-8", "-8", 34.05, -118.24, "female", "1952/12/30", "丙午", "申", "水二局"],
  ["cny", "1902-02-08", "00:24", "+0", "+0", 51.5, -0.13, "male", "1902/1/1", "壬寅", "寅", "金四局"],
  ["cny", "1916-02-02", "23:27", "-5", "-5", 40.7, -74, "male", "1916/1/1", "庚寅", "寅", "木三局"],
  ["cny", "1925-01-24", "19:37", "+5.5", "+5.5", 22.6, 88.4, "male", "1925/1/1", "庚辰", "子", "金四局"],
  ["cny", "2009-01-25", "04:48", "-9", "-9", 61.2, -149.9, "female", "2008/12/30", "癸亥", "卯", "水二局"],
  ["cny", "1932-02-07", "13:49", "+10", "+10", 43.1, 131.9, "female", "1932/1/2", "戊申", "申", "土五局"]
]; }
