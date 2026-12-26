/* Glosses, the Body palace mark and the luck-pillar start date.
   (a) every term iztro and lunar-javascript can emit, of the kinds the site and the CLI show, has an
       entry in the one shared dictionary (extras.js GLOSS);
   (b) without --gloss the CLI prints exactly what it printed before, apart from the one ◀身 line;
   (c) with --gloss every Chinese term in the BaZi and ZWDS sections of the fixture has its English;
   (d) the ◀身 mark sits on the palace the textbook rule gives;
   (e) the current luck pillar changes on its real start date, not on 1 January.
   Synthetic charts only, plus the fixture from run-tests.js. No network. Run: node tests-gloss.js */
"use strict";
const X = require("./extras.js");
const { Solar, LunarUtil, astro } = require("./libs.js");
const { execFileSync, spawnSync } = require("child_process");
const crypto = require("crypto"), fs = require("fs"), path = require("path");
let pass = 0, fail = 0;
const ok = (name, cond, detail) => { if (cond) pass++; else { fail++; console.log("FAIL — " + name + (detail !== undefined ? "\n     " + JSON.stringify(detail) : "")); } };
const cli = (args) => execFileSync("node", ["chart.js", ...args], { cwd: __dirname, encoding: "utf8" });
const FIX = ["1988-08-18", "20:44", "+10", "+9", "37.5665", "126.978", "female"];
const HZ = /[㐀-鿿〇]+/g;
const STEMS = "甲乙丙丁戊己庚辛壬癸", BR = "子丑寅卯辰巳午未申酉戌亥";
let seed = 424242;
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, ri = (n) => Math.floor(rnd() * n);

/* ---------- (a) coverage ---------- */
{
  const seen = new Map();                       /* term -> kind, for anything without a gloss */
  const kinds = {};
  const need = (kind, t) => { if (t === undefined || t === null || t === "") return; (kinds[kind] = kinds[kind] || new Set()).add(t); if (!X.glossOf(t)) seen.set(t, kind); };
  let charts = 0;
  for (let i = 0; i < 2400; i++) {
    const y = 1900 + ri(200), m = 1 + ri(12), d = 1 + ri(28), ti = ri(13), gender = rnd() < 0.5 ? "male" : "female";
    /* iztro, with the language the site and the CLI pass */
    const c = astro.bySolar(`${y}-${m}-${d}`, ti, gender, true, "zh-CN"); charts++;
    need("bureau", c.fiveElementsClass);
    for (const p of c.palaces) {
      need("palace", p.name); need("stem", p.heavenlyStem); need("branch", p.earthlyBranch); need("stem-branch pair", p.heavenlyStem + p.earthlyBranch);
      for (const s of p.majorStars) { need("major star", s.name); need("brightness", s.brightness); need("四化", s.mutagen); }
      for (const s of p.minorStars) { need("minor star", s.name); need("brightness", s.brightness); need("四化", s.mutagen); }
      for (const s of p.adjectiveStars) { need("adjective star", s.name); need("brightness", s.brightness); need("四化", s.mutagen); }
      need("長生 12", p.changsheng12); need("博士 12", p.boshi12); need("歲前 12", p.suiqian12); need("將前 12", p.jiangqian12);
    }
    for (const pair of String(c.chineseDate).split(" ")) need("stem-branch pair", pair);
    if (i % 8 === 0) { const h = c.horoscope(`${y + 1 + ri(80)}-${1 + ri(12)}-${1 + ri(28)}`);
      for (const sc of [h.decadal, h.yearly, h.monthly, h.daily]) if (sc && Array.isArray(sc.mutagen)) { for (const s of sc.mutagen) need("flying 四化 star", s); need("stem-branch pair", sc.heavenlyStem + sc.earthlyBranch); } }
    /* lunar-javascript */
    const lunar = Solar.fromYmdHms(y, m, d, ri(24), ri(60), 0).getLunar(), ec = lunar.getEightChar();
    for (const gz of [ec.getYear(), ec.getMonth(), ec.getDay(), ec.getTime(), ec.getTaiYuan(), ec.getMingGong(), ec.getShenGong(), lunar.getYearInGanZhiByLiChun(), lunar.getMonthInGanZhi(), lunar.getDayInGanZhi()]) {
      need("stem-branch pair", gz); need("stem", gz[0]); need("branch", gz[1]); }
    for (const t of [ec.getYearShiShenGan(), ec.getMonthShiShenGan(), ec.getTimeShiShenGan(), ...ec.getYearShiShenZhi(), ...ec.getMonthShiShenZhi(), ...ec.getDayShiShenZhi(), ...ec.getTimeShiShenZhi()]) need("ten god", t);
    for (const t of [...ec.getYearHideGan(), ...ec.getMonthHideGan(), ...ec.getDayHideGan(), ...ec.getTimeHideGan()]) need("hidden stem", t);
    for (const t of [ec.getYearNaYin(), ec.getMonthNaYin(), ec.getDayNaYin(), ec.getTimeNaYin()]) need("na yin", t);
    for (const t of [ec.getYearDiShi(), ec.getMonthDiShi(), ec.getDayDiShi(), ec.getTimeDiShi()]) need("life stage", t);
    need("day mansion", lunar.getXiu()); need("mansion animal", lunar.getAnimal()); need("mansion luck", lunar.getXiuLuck());
    need("void branches", lunar.getDayXunKong());
    for (const p of ec.getYun(gender === "male" ? 1 : 0).getDaYun().filter(q => q.getGanZhi())) { need("stem-branch pair", p.getGanZhi()); need("ten god", LunarUtil.SHI_SHEN[ec.getDay()[0] + p.getGanZhi()[0]]); }
  }
  /* the in-house 神煞 names and the labels both front ends print */
  for (const t of ["桃花", "驛馬", "華蓋", "將星", "天乙貴人", "文昌", "羊刃", "紅鸞", "天喜", "空亡", "日主", "年", "月", "日", "時", "从年", "从日", "日干", "年干", "天乙", "神煞", "十神", "藏", "歲", "身", "杂曜", "大限", "祿", "權", "科", "忌", "甲戊庚", "丑未"]) need("in-house term", t);
  ok(`(a) ${charts} charts: every emitted term has a gloss`, charts >= 2000 && seen.size === 0, [...seen].map(([t, k]) => `${k}:${t}`));
  /* the sweep really reached the full sets */
  const size = (k) => (kinds[k] ? kinds[k].size : 0);
  ok("(a) sweep saw 38 adjective stars, 12+12+12+12 cycle names, 30 na yin, 28 mansions, 10 ten gods, 60 pairs",
    size("adjective star") === 38 && size("長生 12") === 12 && size("博士 12") === 12 && size("歲前 12") === 12 && size("將前 12") === 12 && size("na yin") === 30 &&
    size("day mansion") === 28 && size("mansion animal") === 28 && size("ten god") === 10 && size("major star") === 14 && size("minor star") === 14 && size("stem-branch pair") === 60,
    Object.fromEntries(Object.entries(kinds).map(([k, v]) => [k, v.size])));
  /* iztro's own data: every natal-scope name in its zh-CN star table (so also the ones only its 中州 setting places).
     The tables are read out of iztro.min.js itself, the file the site and the CLI run: each is one flat {key:"value"} object,
     found by its first entry. Where several languages share that entry, zh-CN comes first in the file. */
  const SRC = fs.readFileSync(path.join(__dirname, "iztro.min.js"), "utf8");
  const table = (first) => { const i = SRC.indexOf("{" + first), body = i < 0 ? "" : SRC.slice(i + 1, SRC.indexOf("}", i));
    return Object.fromEntries([...body.matchAll(/([A-Za-z0-9_$]+):"([^"]*)"/g)].map(m => [m[1], m[2]])); };
  const loc = table('ziweiMaj:"紫微",tianjiMaj:"天机"');
  const flow = /^(yun|liu|yue|ri|shi)(kui|yue|chang|qu|luan|xi|lu|yang|tuo|ma)$/;      /* 运/流/月/日/时 copies used only by horoscope layers, never shown */
  const natal = Object.entries(loc).filter(([k]) => !flow.test(k));
  ok(`(a) all ${natal.length} natal names in iztro's zh-CN star table have a gloss`, natal.length > 100 && natal.every(([, v]) => X.glossOf(v)), natal.filter(([, v]) => !X.glossOf(v)));
  for (const [f, first, size] of [["palace", 'soulPalace:"命宫"', 14], ["brightness", 'miao:"庙"', 7], ["mutagen", 'sihuaLu:"禄",sihuaQuan:"权"', 4],
    ["fiveElementsClass", 'water2nd:"水二局"', 5], ["heavenlyStem", 'jiaHeavenly:"甲"', 10], ["earthlyBranch", 'ziEarthly:"子"', 12]]) {
    const tbl = table(first);
    ok(`(a) iztro zh-CN ${f} table found, ${size} entries`, Object.keys(tbl).length === size, tbl);
    const vals = Object.entries(tbl).filter(([k]) => f !== "palace" || /Palace$/.test(k)).map(([, v]) => v).filter(v => f !== "palace" || v !== "来因");
    const miss = vals.filter(v => !X.glossOf(v) && !X.glossOf(v + "宫") && !X.glossOf(v.replace(/^化/, "")));
    ok(`(a) iztro zh-CN ${f} table is covered`, miss.length === 0, miss);
  }
  /* lunar-javascript's own tables */
  ok("(a) lunar-javascript tables: na yin, ten gods, life stages, mansions, animals",
    [...Object.values(LunarUtil.NAYIN), ...Object.values(LunarUtil.SHI_SHEN), ...LunarUtil.CHANG_SHENG, ...Object.keys(LunarUtil.ANIMAL), ...Object.values(LunarUtil.ANIMAL), ...Object.values(LunarUtil.XIU_LUCK)]
      .filter(t => !/[{}]/.test(t)).every(t => X.glossOf(t)));
  /* spot checks on wording, and old entries left as they were */
  const want = { "红鸾": "Red Phoenix", "紅鸞": "Red Phoenix", "天喜": "Sky Happiness", "孤辰": "Lone Star", "寡宿": "Widow Star", "天刑": "Heavenly Punishment", "天姚": "Heavenly Beauty",
    "华盖": "Canopy", "華蓋": "Canopy", "长生": "Birth", "沐浴": "Bath", "冠带": "Capping", "临官": "Office", "帝旺": "Peak", "衰": "Decline", "病": "Sickness", "死": "Death", "墓": "Tomb", "绝": "Extinction", "胎": "Embryo", "养": "Nurture",
    "博士": "Scholar", "力士": "Strongman", "青龙": "Azure Dragon", "小耗": "Minor Loss", "将军": "General", "奏书": "Memorial", "飞廉": "Fei Lian (gossip)", "蜚廉": "Fei Lian (slander)", "旬空": "Xun Void", "旬中": "Mid-Xun", "指背": "Backbiting", "喜神": "Joy Spirit", "病符": "Sickness Charm", "大耗": "Major Loss", "伏兵": "Ambush", "官府": "Court",
    "七杀": "Qi Sha / 7 Killings", "命宫": "Life", "紫微": "Zi Wei", "庙": "exalted", "甲": "yang wood", "辰": "Dragon", "丙辰": "Bing-Dragon", "寅卯": "Tiger Rabbit" };
  ok("(a) wording of key entries", Object.entries(want).every(([k, v]) => X.glossOf(k) === v), Object.entries(want).filter(([k, v]) => X.glossOf(k) !== v).map(([k]) => `${k}=${X.glossOf(k)}`));
  ok("(a) unknown text has no gloss", X.glossOf("龘") === "" && X.glossOf("toString") === "" && X.glossOf("") === "" && X.glossOf("甲龘") === "");
  /* one dictionary: app.js must not carry its own copy */
  const app = fs.readFileSync(path.join(__dirname, "app.js"), "utf8");
  ok("(a) app.js uses the shared dictionary", !/const GLOSS\s*=\s*\{/.test(app) && /SeidanExtras\.glossOf/.test(app));
}

/* ---------- (b) --gloss off: byte-identical to the build before this change, bar the ◀身 line ---------- */
{
  const BEFORE = [   /* sha256 of chart.js --only bazi,zwds output at commit 8502c8a (before --gloss and the Body mark), with the
                         "(luck ...)" tag cut from the Years ahead lines (that label now follows the luck pillar's real start date) */
    [[...FIX, "--asof", "2026-12-09"], "4c596fa1151773da41dbed2084b2be4e06a443fe66888da75d995822b8afd516"],
    [[...FIX, "--asof", "2026-12-09", "--full", "--fly", "2026-12-09"], "1722ec421690a7bc87f916cc9c18dc304a682036c5dfdef471c10b4c2cefe1af"],
    [["1975-03-21", "06:30", "-5", "-5", "40.7128", "-74.006", "male", "--asof", "2026-12-09"], "60ce020cafdeca66281fc18841204eadfb4743c2102c8420f9b06c21014467b0"],
    [["2001-11-05", "23:40", "+1", "+1", "48.8566", "2.3522", "female", "--asof", "2030-06-01", "--full"], "9c624d3f020f37fa992cd2052349e9ca88a9766430ccb08ff2ff86ff1cbec7b1"],
    [["1962-02-04", "12:10", "+8", "+8", "22.3193", "114.1694", "male", "--asof", "2026-12-09", "--fly", "2027-03-01"], "bb7b6376788f32de7295148a55fceb89560c426e1fcc36e0fb4e25a16e5ba41d"],
  ];
  for (const [args, sha] of BEFORE) {
    /* hashed over the BaZi and ZWDS sections only (--only bazi,zwds): the Western, timing and Jyotish sections changed for other reasons in the same release */
    const out = cli([...args, "--only", "bazi,zwds"]), marked = out.split("\n").filter(l => l.includes("◀身"));
    ok(`(b) ${args.slice(0, 2).join(" ")} ${args.slice(7).join(" ")}: exactly one ◀身 line, at the end of a palace line`, marked.length === 1 && /^\S\S \S+\s.* ◀身$/.test(marked[0]), marked);
    const restored = out.replace(" ◀身\n", "\n").replace(/^(  \d{4} \S+ \S+) \(luck [^)]*\):/gm, "$1:")
      .replace(/^  \(start by the library's day-count rule; [^\n]*\n/m, "");   /* the luck-start note, added 2026-12-20 */
    if (args[0] === FIX[0]) ok(`(b) ${args.slice(0, 2).join(" ")} ${args.slice(7).join(" ")}: the luck-start note gives the minute-exact offset`, /^  \(start by the library's day-count rule; the minute-exact rule gives \d+y \d+m \d+d\./m.test(out));
    ok(`(b) ${args.slice(0, 2).join(" ")} ${args.slice(7).join(" ")}: otherwise byte-identical to before`, crypto.createHash("sha256").update(restored).digest("hex") === sha);
  }
  const fx = cli([...FIX, "--only", "zwds"]).split("\n");
  ok("(b) fixture: Body palace is 午 财帛, Life palace still 戌 命宫", fx.includes("戊午 财帛   七杀(旺)  (擎羊) ◀身") && fx.includes("壬戌 命宫   破军(旺)  (左辅) ◀◀"), fx.filter(l => l.includes("◀")));
  let r = spawnSync("node", ["chart.js", ...FIX, "--gloss", "--gloss"], { cwd: __dirname, encoding: "utf8" });
  ok("(b) --gloss twice is a one-line error", r.status === 1 && r.stdout === "" && /--gloss was given more than once/.test(r.stderr));
  r = spawnSync("node", ["chart.js"], { cwd: __dirname, encoding: "utf8" });
  ok("(b) usage lists --gloss", /\[--gloss\]/.test(r.stderr));
  /* --gloss leaves the other sections alone */
  const strip = (s) => s.replace(/\n=== BAZI[\s\S]*?(?=\n=== TIMING)/, "");      /* the Jyotish section has English of its own since 2026-12-26: tests-torture-jyotish.js */
  ok("(b) --gloss changes nothing in the Western and timing sections", strip(cli([...FIX, "--asof", "2026-12-09", "--gloss"])) === strip(cli([...FIX, "--asof", "2026-12-09"])));
}

/* ---------- (c) --gloss on: every Chinese term in the BaZi and ZWDS sections carries its English ---------- */
{
  /* labels the CLI already prints with their English in front of them */
  const LABEL = { "納音": /Na yin $/, "宿": /day mansion $/, "胎元": /Conception pillar $/, "命宮": /Life palace $/, "身宮": /Body palace $/, "三合": /three-harmony $/, "六合": /branches combine $/,
    "冲": /branches clash $/, "刑": /branches punish $/, "害": /branches harm $/, "大限": /Decadal $/, "流年": /Yearly $/, "流月": /Monthly $/, "流日": /Daily $/ };
  const check = (tag, args) => {
    const out = cli(args), sec = out.slice(out.indexOf("=== BAZI"), out.includes("=== JYOTISH") ? out.indexOf("=== JYOTISH") : undefined) + (out.includes("=== FLYING") ? out.slice(out.indexOf("=== FLYING")) : "");
    const bad = []; let n = 0;
    for (const line of sec.split("\n")) { let m; HZ.lastIndex = 0;
      while ((m = HZ.exec(line))) { n++;
        const run = m[0], before = line.slice(0, m.index), after = line.slice(m.index + run.length), en = X.glossOf(run);
        const glossed = en && (after.startsWith(" " + en) && !/^[A-Za-z]/.test(after.slice(en.length + 1)));
        const dated = /^[〇一二三四五六七八九十年月初廿卅闰正冬腊]+$/.test(run) && /^ (\(|= )lunar \d{4}, (leap )?month \d+, day \d+/.test(after);
        const label = LABEL[run] && LABEL[run].test(before);
        if (!(glossed || dated || label)) bad.push(`${run} in: ${line.slice(0, 70)}`);
        if (glossed && after.startsWith(` ${en} ${en}`)) bad.push(`${run} glossed twice`);
      } }
    ok(`(c) ${tag}: all ${n} Chinese terms glossed`, n > 100 && bad.length === 0, bad.slice(0, 8));
    return out;
  };
  const out = check("fixture --gloss --full --fly", [...FIX, "--asof", "2026-12-09", "--gloss", "--full", "--fly", "2026-12-09", "--only", "bazi,zwds"]);
  check("fixture --gloss", [...FIX, "--asof", "2026-12-09", "--gloss"]);
  check("synthetic leap-month chart --gloss --full", ["1990-07-01", "05:20", "+8", "+8", "31.23", "121.47", "male", "--asof", "2031-03-03", "--gloss", "--full", "--fly", "--std-time"]);
  for (const s of ["Year 戊辰 Wu-Dragon  Month 庚申 Geng-Monkey  Day 乙巳 Yi-Snake  Hour 丙戌 Bing-Dog", "正财 Direct Wealth (年 year)", "戊 yang earth · 正财 Direct Wealth", "華蓋 Canopy @ 年 year (辰 Dragon) [从年 from year branch]",
    "己未 Ji-Goat · 偏财 Indirect Wealth @5 (1992)", "官禄 Career", "贪狼 Tan Lang (平 neutral) ·禄 Lu", "(右弼 You Bi ·科 Ke, 陀罗 Tuo Luo)", "◀身 Body", "天喜 Sky Happiness", "life stage 临官 Office, spirit 博士 Scholar",
    "(order: 祿 Lu 權 Quan 科 Ke 忌 Ji)", "Decadal 大限 己未 Ji-Goat: 武曲 Wu Qu, 贪狼 Tan Lang, 天梁 Tian Liang, 文曲 Wen Qu  (命宮 Life palace→natal 子女 Children)", "大林木 Great Forest Wood", "(lunar 1988, month 7, day 7)"])
    ok(`(c) fixture --gloss prints "${s}"`, out.includes(s));
  /* --daily with --gloss: the same rule for every day line, the relation lines and the marks (whose English follows the term in its own words) */
  {
    const MARKS = { "月破": /^ month-breaker/, "歲破": /^ year-breaker/, "天乙貴人": /^ Heavenly Noble/, "祿": /^ Lu/, "空亡": /^ natal void branch/ }, bad = []; let n = 0;
    const list = (...more) => { const o = cli(["1992-02-29", "23:30", "+8", "+8", "31.2", "121.4", "female", "--only", "bazi", "--asof", "2027-01-28", "--daily", "60", ...more]); return o.slice(o.indexOf("=== BAZI DAY BY DAY")); };
    for (const line of list("--gloss").split("\n")) { let m; HZ.lastIndex = 0;
      while ((m = HZ.exec(line))) { n++; const run = m[0], before = line.slice(0, m.index), after = line.slice(m.index + run.length), en = X.glossOf(run);
        const trine = run.length === 3 && after.startsWith(" " + [...run].map((b) => X.glossOf(b)).join("-") + " \u2192");
        if (!((en && after.startsWith(" " + en)) || (LABEL[run] && LABEL[run].test(before)) || (MARKS[run] && MARKS[run].test(after)) || trine)) bad.push(`${run} in: ${line.slice(0, 90)}`); } }
    ok(`(c) --daily 60 --gloss: all ${n} Chinese terms glossed`, n > 300 && !bad.length, bad.slice(0, 6));
    ok("(c) --daily without --gloss: the pillars and the three-harmony stand bare", /^    month 辛丑: /m.test(list()) && /三合 寅午戌 \u2192 fire/.test(list()));
  }
  /* synastry has no flag: English stands beside every Chinese term, always (the bureau and the natal marks used to be bare) */
  {
    const bad = []; let n = 0, marks = 0;
    for (const [b, a] of [["1966-01-20 23:08 +8 +8 31.1 121.4 male", "1984-06-05 09:20 +1 +1 48.1 11.5 female"], ["1975-10-02 03:30 -5 -5 40 -75 female", "1991-04-18 12:00 +0 +0 51 0 male"], ["2001-07-21 - +2 +1 45 9 male", "1958-12-09 17:45 +9 +9 35 139 female"]]) {
      const o = execFileSync("node", ["synastry.js", ...b.split(" "), "--name", "B", "--self", a, "--only", "bazi,zwds"], { cwd: __dirname, encoding: "utf8" });
      marks += (o.match(/natal (prosperity|authority|recognition|obstruction) [禄权科忌]/g) || []).length;
      for (const line of o.split("\n")) { let m; HZ.lastIndex = 0;
        while ((m = HZ.exec(line))) { n++; const before = line.slice(0, m.index), after = line.slice(m.index + m[0].length);
          if (!(/^ \u2014 [A-Z]/.test(after) || (/[A-Za-z0-9)] $/.test(before) && !/(natal|is) $/.test(before)))) bad.push(`${m[0]} in: ${line.slice(0, 90)}`); } } }
    ok(`(c) synastry: all ${n} Chinese terms carry their English, ${marks} natal marks among them`, n > 100 && marks > 0 && !bad.length, bad.slice(0, 6));
  }
  ok("(c) leap month reads as a leap month", cli(["1990-07-01", "05:20", "+8", "+8", "31.23", "121.47", "male", "--gloss", "--only", "bazi", "--std-time"]).includes("(lunar 1990, leap month 5, day 9)"));
}

/* ---------- (d) the Body palace mark ---------- */
{
  /* textbook rule: from 寅 count forward to the birth month, then forward by the birth hour (子 = 0) for 身宫,
     backward by it for 命宫; so the two coincide at 子 and 午 hours. Charts here avoid leap months and the
     23:00 hour, where schools differ. */
  const cases = [FIX.slice(0, 2).concat(["+9", "+9", "37.5665", "126.978", "female"])];
  for (let i = 0; i < 40; i++) cases.push([`${1930 + ri(110)}-${String(1 + ri(12)).padStart(2, "0")}-${String(1 + ri(28)).padStart(2, "0")}`, `${String(ri(23)).padStart(2, "0")}:${String(ri(60)).padStart(2, "0")}`, "+8", "+8", "30", "120", i % 2 ? "male" : "female"]);
  for (const hh of ["00:30", "11:15", "12:59", "23:10"]) cases.push(["1984-03-10", hh, "+8", "+8", "30", "120", "male"]);
  let checked = 0, both = 0;
  for (const c of cases) {
    const [y, mo, d] = c[0].split("-").map(Number), hh = +c[1].slice(0, 2);
    const lm = Solar.fromYmd(y, mo, d).getLunar().getMonth();
    if (lm < 0 || hh === 23) {       /* out of the rule's plain scope: still exactly one mark */
      ok(`(d) ${c[0]} ${c[1]}: one ◀身`, cli([...c, "--std-time", "--only", "zwds"]).split("◀身").length === 2); continue; }
    const hi = Math.floor((hh + 1) / 2) % 12, body = BR[(2 + (lm - 1) + hi) % 12], life = BR[(((2 + (lm - 1) - hi) % 12) + 12) % 12];
    const lines = cli([...c, "--std-time", "--only", "zwds"]).split("\n"), b = lines.filter(l => l.includes("◀身")), l = lines.filter(x => x.includes("◀◀"));
    const good = b.length === 1 && l.length === 1 && b[0][1] === body && l[0][1] === life && (body === life) === (b[0] === l[0]) && ((hi % 6 === 0) === (body === life));
    ok(`(d) ${c[0]} ${c[1]} (lunar month ${lm}, hour ${BR[hi]}): 身宫 at ${body}, 命宫 at ${life}`, good, { body: b, life: l });
    checked++; if (body === life) { both++; ok(`(d) ${c[0]} ${c[1]}: shared palace carries both marks`, / ◀◀ ◀身$/.test(b[0]), b[0]); }
  }
  ok("(d) rule checked on 30+ charts, with 子/午-hour charts among them", checked >= 30 && both >= 2, { checked, both });
  /* the mark is iztro's isBodyPalace, same palace as its earthlyBranchOfBodyPalace */
  const c = astro.bySolar("1988-8-18", 10, "female", true, "zh-CN");
  ok("(d) fixture: iztro's Body palace is 午", c.earthlyBranchOfBodyPalace === "午" && c.palaces.filter(p => p.isBodyPalace).map(p => p.earthlyBranch + p.name).join() === "午财帛");
}

/* ---------- (e) the current luck pillar turns on its real start date ---------- */
{
  /* fixture: luck starts 3y 8m 20d after 1988-08-18 = 1992-05-08; 乙卯 starts 2032-05-08 */
  const luck = (asof, base) => { const m = cli([...(base || FIX), "--asof", asof, "--only", "bazi"]).match(/^Luck pillar (\S\S) \(from (\d+), age (\d+)\)/m); return m ? `${m[1]} ${m[2]}` : null; };
  ok("(e) fixture, 2032-01-15 (start year, before the start date): still 丙辰", luck("2032-01-15") === "丙辰 2022", luck("2032-01-15"));
  ok("(e) fixture, 2032-05-07 (the day before): still 丙辰", luck("2032-05-07") === "丙辰 2022", luck("2032-05-07"));
  ok("(e) fixture, 2032-05-08 (the start date): 乙卯", luck("2032-05-08") === "乙卯 2032", luck("2032-05-08"));
  ok("(e) fixture, 2032-06-15 (after it): 乙卯", luck("2032-06-15") === "乙卯 2032", luck("2032-06-15"));
  ok("(e) fixture, 2026-12-09: 丙辰, as before", luck("2026-12-09") === "丙辰 2022");
  ok("(e) fixture, 1992-01-15 (before the first pillar starts): no current pillar", luck("1992-01-15") === null, luck("1992-01-15"));
  ok("(e) fixture, 1992-05-08: first pillar 己未", luck("1992-05-08") === "己未 1992", luck("1992-05-08"));
  /* the "Years ahead" lines name the luck pillar in effect at that year's 立春, and the handover when another starts before the next 立春.
     Fixture: 丙辰 2022-05-08 to 2032-05-08, then 乙卯; the first pillar 己未 starts 1992-05-08 (立春 falls on 3-5 February) */
  const ahead = (asof, extra) => cli([...FIX, "--asof", asof, "--only", "bazi", ...(extra || [])]).split("\n").filter(l => /^  \d{4} /.test(l)).map(l => l.split(":")[0]);
  const a31 = ahead("2031-06-01");
  ok("(e) Years ahead from 2031-06-01: 2032 starts in 丙辰 and hands over to 乙卯 in 2032-05; 2033-2036 are 乙卯",
    a31.join("|") === "  2032 壬子 正印 (luck 丙辰, then 乙卯 from 2032-05)|  2033 癸丑 偏印 (luck 乙卯)|  2034 甲寅 劫财 (luck 乙卯)|  2035 乙卯 比肩 (luck 乙卯)|  2036 丙辰 伤官 (luck 乙卯)", a31);
  ok("(e) Years ahead with --gloss: the pillars glossed as elsewhere", ahead("2031-06-01", ["--gloss"])[0] === "  2032 壬子 Ren-Rat 正印 Direct Resource (luck 丙辰 Bing-Dragon, then 乙卯 Yi-Rabbit from 2032-05)", ahead("2031-06-01", ["--gloss"])[0]);
  const a90 = ahead("1990-06-01");
  ok("(e) Years ahead before the first pillar: no label, then the first pillar from its start month, then that pillar",
    a90.map(l => l.replace(/^  (\d{4}) \S+ \S+ ?/, "$1")).join("|") === "1991|1992(luck 己未 from 1992-05)|1993(luck 己未)|1994(luck 己未)|1995(luck 己未)", a90);
  /* the year line follows the pillar at 立春, not the calendar year: 2022 (丙辰 from 2022-05-08) opens in 丁巳 */
  ok("(e) Years ahead, 2022: opens in 丁巳 and hands over to 丙辰 (the old label credited 丙辰 with all of 2022)", ahead("2021-06-01")[0].endsWith("(luck 丁巳, then 丙辰 from 2022-05)"), ahead("2021-06-01")[0]);
  /* synthetic charts: each handover month is a real luck start date, and falls between that year's 立春 and the next */
  {
    let checked = 0, bad = [];
    for (let i = 0; i < 40; i++) {
      const y = 1930 + ri(90), mo = 1 + ri(12), d = 1 + ri(28), hh = ri(24), mm = ri(60), off = ri(25) - 12, so = (off >= 0 ? "+" : "") + off;
      const args = [`${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`, `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`, so, so, (ri(120) - 60).toFixed(2), (off * 15).toFixed(2), i % 2 ? "male" : "female"];
      const out = cli([...args, "--asof", `${y + 3 + ri(60)}-06-01`, "--only", "bazi"]);
      for (const l of out.split("\n").filter(l => /^  \d{4} .*\(luck /.test(l))) {
        const m = l.match(/^  (\d{4}) \S+ \S+ \(luck (?:(\S\S), then )?(\S\S)(?: from (\d{4})-(\d\d))?\)/); if (!m || (m[2] && !m[4])) { bad.push(l); continue; }
        if (m[4]) { checked++; const yr = +m[4], mon = +m[5]; if (!((yr === +m[1] && mon >= 2) || (yr === +m[1] + 1 && mon <= 2)) || m[2] === m[3]) bad.push(l); }
      }
    }
    ok(`(e) Years ahead handovers on 40 synthetic charts fall inside their 立春 year (${checked} handovers)`, bad.length === 0 && checked > 0, bad.slice(0, 3));
  }
  /* the helper itself, against lunar-javascript's own start date, on synthetic charts */
  let n = 0, good = 0, janFlips = 0;
  for (let i = 0; i < 300; i++) {
    const ct = { y: 1930 + ri(100), m: 1 + ri(12), d: 1 + ri(28), hh: ri(24), mm: ri(60) }, off = ri(25) - 12;
    const utMs = Date.UTC(ct.y, ct.m - 1, ct.d, ct.hh, ct.mm) - off * 3600e3;
    const yun = X.baziLunar({ Solar }, ct, utMs).getEightChar().getYun(i % 2), L = X.luckPillars(yun), s0 = yun.getStartSolar();
    const dayBefore = (ymd) => new Date(Date.parse(ymd + "T00:00:00Z") - 864e5).toISOString().slice(0, 10);
    n++;
    const k = 1 + ri(7), st = L[k].start;
    const a = X.currentLuck(yun, st), b = X.currentLuck(yun, dayBefore(st)), jan = X.currentLuck(yun, `${st.slice(0, 4)}-01-01`);
    const fine = L.length === 16 && L[0].start === s0.toYmd() && st === s0.nextYear(10 * k).toYmd() && +st.slice(0, 4) === L[k].pillar.getStartYear() &&
      a && a.pillar.getGanZhi() === L[k].pillar.getGanZhi() && b && b.pillar.getGanZhi() === L[k - 1].pillar.getGanZhi() &&
      X.currentLuck(yun, dayBefore(L[0].start)) === null && X.currentLuck(yun, L[15].end) === null && X.currentLuck(yun, dayBefore(L[15].end)).pillar.getGanZhi() === L[15].pillar.getGanZhi() && X.currentLuck(yun, L[8].end).pillar.getGanZhi() === L[9].pillar.getGanZhi();
    if (fine) good++;
    if (st.slice(5) !== "01-01" && jan && jan.pillar.getGanZhi() === L[k - 1].pillar.getGanZhi()) janFlips++;
  }
  ok(`(e) luckPillars/currentLuck on ${n} synthetic charts: start = birth + offset + 10y steps; day before = previous pillar; none before the first or after the sixteenth; the tenth follows the ninth`, good === n, { good, n });
  ok("(e) on 1 January of a start year the previous pillar is still current", janFlips >= n - 2, janFlips);
  /* site and CLI share the helper */
  /* the luck-pillar list now lives in core-chinese.js (one copy for the site and the CLI), which calls the helper */
  const app = fs.readFileSync(path.join(__dirname, "app.js"), "utf8"), core = fs.readFileSync(path.join(__dirname, "core-chinese.js"), "utf8");
  ok("(e) app.js marks the current luck pillar with the same helper", /X\.luckPillars\(yun\)/.test(core) && /SeidanChinese\.bazi\(/.test(app) && !/nowY >= x\.getStartYear\(\)/.test(app));
  /* baziExtras without the gloss hook is unchanged; with it, terms are wrapped by the hook */
  const o = { ct: { y: 1988, m: 8, d: 18, hh: 19, mm: 8 }, utMs: Date.UTC(1988, 7, 18, 10, 44), gender: "female", asof: new Date("2026-12-09T12:00:00Z"), rel: require("./synastry.js") };
  const plain = X.baziExtras({ Solar, LunarUtil }, o), marked = X.baziExtras({ Solar, LunarUtil }, Object.assign({ gl: (t) => `<${t}>` }, o));
  ok("(e) baziExtras: the gloss hook only wraps terms", marked.length === plain.length && marked.every((l, i) => l.replace(/[<>]/g, "") === plain[i]) && marked[0].includes("<大林木>"));
}

/* ---------- a centenarian still has a current luck pillar, a handover, and a row that reaches it ---------- */
{
  const old = ["1850-03-10", "09:00", "0", "0", "51.5", "-0.1", "male", "--only", "bazi"];
  const o = cli([...old, "--asof", "1955-06-01"]).split("\n");
  ok("(f) age 105: the current luck pillar line is printed", o.some(l => /^Luck pillar 己丑 \(from 1948, age 99\)/.test(l)));
  ok("(f) age 105: the handover to the eleventh pillar shows in its year", o.some(l => /^  1958 .*\(luck 己丑, then 庚寅 from 1958-10\)/.test(l)));
  const row = o[o.findIndex(l => l.startsWith("Luck pillars")) + 1] || "";
  ok("(f) age 105: the pillar row reaches the pillar in effect (ten shown)", (row.match(/@/g) || []).length === 10 && row.includes("己丑"));
  const young = cli([...old, "--asof", "1900-06-01"]).split("\n"), rowY = young[young.findIndex(l => l.startsWith("Luck pillars")) + 1] || "";
  ok("(f) age 50: the row still shows nine", (rowY.match(/@/g) || []).length === 9);
}
console.log(`gloss tests: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
