/* golden/tools/zwds_fortel.js: asks an unrelated Zi Wei Dou Shu program, fortel-ziweidoushu (airicyu, MIT licence),
   for a board. Called by ref_zwds.py; it is never part of the normal test run and is not in this repo.

     npm install --prefix /tmp/golden-npm --ignore-scripts fortel-ziweidoushu@1.3.4
     node golden/tools/zwds_fortel.js /tmp/golden-npm < boards.json > answers.json

   It is given the lunar date (worked out from the Swiss Ephemeris by ref_chinese.py), so neither its own calendar nor
   seidan's libraries take part. Each board in: { id, year, month, day, leap, hour (0 子 .. 11 亥), male,
   now: { year, month, day, leap, dayPillar } }. Names come back in simplified characters, as seidan prints them. */
"use strict";
const path = require("path"), fs = require("fs");
const root = path.join(process.argv[2], "node_modules", "fortel-ziweidoushu");
const F = require(root), version = require(path.join(root, "package.json")).version;

const SIMPLE = { 機: "机", 陽: "阳", 貞: "贞", 陰: "阴", 貪: "贪", 門: "门", 殺: "杀", 軍: "军", 輔: "辅", 鉞: "钺", 祿: "禄", 羅: "罗", 馬: "马", 鈴: "铃", 廚: "厨",
  虛: "虚", 龍: "龙", 鳳: "凤", 閣: "阁", 鸞: "鸾", 壽: "寿", 誥: "诰", 貴: "贵", 傷: "伤", 蓋: "盖", 長: "长", 帶: "带", 臨: "临", 絕: "绝", 養: "养",
  將: "将", 書: "书", 權: "权", 飛: "飞", 財: "财", 遷: "迁", 業: "业", 宮: "宫", 華: "华" };
const s = (x) => [...String(x)].map((c) => SIMPLE[c] || c).join("");
const STEM = "甲乙丙丁戊己庚辛壬癸", BRANCH = "子丑寅卯辰巳午未申酉戌亥";
/* the same palace under the name seidan uses */
const PALACE = { 交友: "仆役", 事业: "官禄" };
const sky = (y) => F.Sky.get((((y - 4) % 10) + 10) % 10), ground = (y) => F.Ground.get((((y - 4) % 12) + 12) % 12);

const out = {};
for (const b of JSON.parse(fs.readFileSync(0, "utf8"))) {
  const none = F.Sky.get(0), zi = F.Ground.get(0);
  const board = new F.DestinyBoard(new F.DestinyConfig({
    year: b.year, month: b.month, day: b.day, isLeapMonth: b.leap, yearSky: sky(b.year), yearGround: ground(b.year),
    monthSky: none, monthGround: zi, daySky: none, dayGround: zi,             /* carried by the package but not used to place anything */
    bornTimeGround: F.DayTimeGround.get(b.hour), configType: F.ConfigType.SKY, gender: b.male ? F.Gender.M : F.Gender.F }));
  const r = { bureau: s(board.element), palaces: {}, stars: {}, small: {}, changes: {}, stages: {}, scholars: {}, decades: {} };
  for (const c of board.cells) {
    const z = String(c.ground), names = c.temples.map(s);
    const name = names.find((n) => n !== "身宫");
    r.palaces[z] = [String(c.sky), PALACE[name] || name];
    if (names.includes("身宫")) r.body = z;
    for (const x of c.majorStars.concat(c.minorStars)) r.stars[s(x)] = z;
    for (const x of c.miniStars) r.small[x.getKey().replace("MINI_STAR_", "")] = z;
    if (s(c.yearGodStar) === "天德") r.small.GOD_LUCK = z;
    if (s(c.leaderStar) === "华盖") r.small.MYSTIC = z;
    r.stages[z] = s(c.lifeStage);
    r.scholars[z] = s(c.scholarStar).replace("蜚廉", "飞廉");                   /* one spirit, two spellings: seidan keeps 飞廉 for this ring */
    r.decades[z] = [c.ageStart, c.ageEnd];
  }
  for (const [k, v] of board.bornStarDerivativeMap) r.changes[s(k)] = s(v);
  if (b.now) {                                                               /* the decade, year, month and day in force */
    const n = b.now, dp = n.dayPillar;
    const calendar = { lunarSkyGround: () => ({ yearSky: sky(n.year), yearGround: ground(n.year), monthSky: none, monthGround: zi,
      daySky: F.Sky.get(STEM.indexOf(dp[0])), dayGround: F.Ground.get(BRANCH.indexOf(dp[1])) }), lunarMonthDays: () => n.monthDays };
    const t = board.getRuntimContext({ lunarYear: n.year, lunarMonth: n.month, lunarDay: n.day, leap: n.leap, calendar });
    const layer = (st, g, x) => [String(st) + String(g), String(x.cellGround), [...x.starDerivativeMap].map(([star, k]) => s(k) + s(star))];
    r.fly = { age: t.age, decadal: layer(t.tenYearSky, t.tenYearGround, t.tenYear), yearly: layer(t.yearSky, t.yearGround, t.year),
      monthly: layer(t.monthSky, t.monthGround, t.month), daily: layer(t.daySky, t.dayGround, t.day) };
  }
  out[b.id] = r;
}
process.stdout.write(JSON.stringify({ version, boards: out }));
