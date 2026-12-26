/* synastry.js / tree.js share chart.js's fixes: solar terms on one clock, Lahiri with nutation, polar Ascendant.
   Synthetic charts only. Run: node tests-synastry-tree.js */
const S = require("./synastry.js"), X = require("./extras.js");
const { execFileSync } = require("child_process");
let pass = 0, fail = 0;
const ok = (name, cond) => { if (cond) pass++; else { fail++; console.log("FAIL — " + name); } };
const mk = (date, time, off, lat, lon, gender) => S.build({ name: "t", date, time, clockoff: off, stdoff: off, lat, lon, gender });

/* New York, hours after 立春 2024: year and month pillars follow the birth instant */
let c = mk("2024-02-04", "05:00", -5, 40.71, -74.0, "male");
ok("立春 2024 in New York is 甲辰 丙寅", c.pillars[0] === "甲辰" && c.pillars[1] === "丙寅");
/* same pillars as chart.js prints */
const cli = execFileSync("node", ["chart.js", "2024-02-04", "05:00", "-5", "-5", "40.71", "-74.0", "male", "--only", "bazi"], { cwd: __dirname, encoding: "utf8" });
ok("synastry pillars match chart.js", c.pillars.every(p => cli.includes(p)));
/* untimed chart still builds, with three pillars */
c = mk("1990-06-15", "-", 0, 51.5, 0, "female");
ok("untimed chart: three pillars, no hour", c.pillars.slice(0, 3).every(Boolean) && c.pillars[3] === null);
/* inside the polar circle the Ascendant is the rising point (Swiss Ephemeris: 26.57 Aries) and it is night */
c = mk("1980-01-15", "09:00", 2, 78.22, 15.65, "female");
ok("polar Ascendant is the rising point", Math.abs(c.asc - 26.57) < 0.05);
ok("polar night is nocturnal", c.isDay === false);
/* inside the polar circle Porphyry cusps stand in for the house overlays, as in chart.js */
ok("polar chart carries Porphyry cusps", Array.isArray(c.porphyry) && c.porphyry.length === 13 && c.cusps === null);
ok("polar Porphyry house agrees with extras.cuspHouse", X.cuspHouse(c.porphyry, c.asc + 1) === 1 && X.cuspHouse(c.porphyry, c.mc + 1) === 10);
ok("non-polar chart has no Porphyry stand-in", mk("1995-07-01", "12:00", 0, 40, 0, "male").porphyry === null);
{
  const kir = ["1980-01-15", "09:00", "2", "2", "78.22", "15.65", "female"];
  const syn = execFileSync("node", ["synastry.js", ...kir, "--self", "1990-06-15 10:00 0 0 51.5 0 male"], { cwd: __dirname, encoding: "utf8" });
  ok("synastry.js names Porphyry for the polar chart and prints no ? house", /Porphyry for/.test(syn) && !/\d+\/\?/.test(syn));
  const tr = execFileSync("node", ["tree.js", ...kir], { cwd: __dirname, encoding: "utf8" });
  ok("tree.js runs on a polar chart", tr.length > 200 && !/undefined|NaN/.test(tr));
}
/* below the polar circle sect is unchanged: Sun above the horizon at local noon */
ok("noon chart is diurnal", mk("1995-07-01", "12:00", 0, 40, 0, "male").isDay === true);
ok("midnight chart is nocturnal", mk("1995-07-01", "00:00", 0, 40, 0, "male").isDay === false);
/* ayanamsa: Swiss Ephemeris true Lahiri at J2000.0 is 23.85306 (mean 23.85709 plus nutation) */
c = mk("2000-01-01", "12:00", 0, 0, 0, "male");
ok("Lahiri ayanamsa at J2000 within 1 arcsecond of 23.85306", Math.abs(c.sid.ayan - 23.85306) < 1 / 3600);
/* every golden chart: the same four pillars and lunar date as the answer key. build() hands the solar clock both offsets of the
   birth, without which it cannot tell on which side of the date line the place keeps its calendar (golden/README.md) */
{
  const { charts } = require("./golden/charts.json"), bazi = require("./golden/bazi.json").charts, zwds = require("./golden/zwds.json").charts, { hours } = require("./tests-golden.js");
  for (const g of charts) {
    if (g.skip && g.skip.bazi) continue;                 /* kept for another system: the key has no pillars for it */
    c = S.build({ name: "t", date: g.date, time: g.time, clockoff: hours(g.clock), stdoff: hours(g.std), lat: g.lat, lon: g.lon, gender: g.gender });
    ok(`${g.id}: synastry pillars are the answer key's`, c.pillars.join(" ") === bazi[g.id].pillars.join(" "));
    const l = c.zwds.rawDates.lunarDate; ok(`${g.id}: synastry lunar date is the answer key's`, JSON.stringify([l.lunarYear, l.lunarMonth, l.lunarDay, l.isLeap]) === JSON.stringify(zwds[g.id].lunar));
  }
  const pillars = (id) => { const g = charts.find((x) => x.id === id); return execFileSync("node", ["tree.js", g.date, g.time, g.clock, g.std, String(g.lat), String(g.lon), g.gender], { cwd: __dirname, encoding: "utf8" }); };
  ok("tree.js: Samoa keeps the Asian date (G34: day Bing-Dog, hour Gui-Snake)", pillars("G34").includes("Bing-Dog | Gui-Snake"));
  ok("tree.js: the western Aleutians keep the American one (G43: day Wu-Dragon, hour Gui-Pig)", pillars("G43").includes("Wu-Dragon | Gui-Pig"));
}
/* 23:xx on lunar new year's eve (golden G20, G42; G19 is six minutes before 23:00): the year sent into the other board is the new one, as on the person's own board */
{
  const charts = JSON.parse(require("fs").readFileSync(require("path").join(__dirname, "golden", "charts.json"), "utf8")).charts;
  const out = (id, prog) => { const g = charts.find((x) => x.id === id); return execFileSync("node", [prog, g.date, g.time, g.clock, g.std, String(g.lat), String(g.lon), g.gender], { cwd: __dirname, encoding: "utf8" }); };
  for (const [id, year] of [["G19", "Yi-Snake 乙巳"], ["G20", "Bing-Horse 丙午"], ["G42", "Gui-Snake 癸巳"]]) {
    ok(`synastry.js: ${id} enters the other board with ${year}`, out(id, "synastry.js").includes(`B (year ${year}) inside`));
    ok(`tree.js: ${id} has the same year stem`, out(id, "tree.js").includes(`year stem ${year.split("-")[0]} |`));
  }
  const z = out("G20", "synastry.js");
  ok("synastry.js: the bureau and the natal marks carry their English", /B: \w+-\d [水木金土火][二三四五六]局, Life palace/.test(z) && !/natal [禄权科忌]/.test(z));
}
/* tree.js runs on the 立春 chart without error */
const tree = execFileSync("node", ["tree.js", "2024-02-04", "05:00", "-5", "-5", "40.71", "-74.0", "male"], { cwd: __dirname, encoding: "utf8" });
ok("tree.js shows Jia-Dragon | Bing-Tiger for the 立春 chart", tree.includes("Jia-Dragon | Bing-Tiger"));
/* angles use the true obliquity of date in both files. Swiss Ephemeris (Moshier) gives Asc 70.88869 = 10°53.3′ Gemini
   for this synthetic chart at 66 S; the fixed J2000 obliquity printed 10°54′. */
{
  const args = ["1937-11-28", "05:15", "+0", "+0", "-66", "-100.45", "male"];
  c = mk("1937-11-28", "05:15", 0, -66, -100.45, "male");
  ok("synastry.js Asc within 1 arcsecond of Swiss at 66 S", Math.abs(c.asc - 70.88869) < 1 / 3600);
  ok("synastry.js Placidus cusp 2 within 3 arcseconds of Swiss at 66 S", !!c.cusps && Math.abs(c.cusps[2] - 135.18438) < 3 / 3600);
  ok("tree.js prints the same rising degree (10°53′ Gem)", execFileSync("node", ["tree.js", ...args], { cwd: __dirname, encoding: "utf8" }).includes("Their rising sign: 10°53′ Gem"));
  ok("synastry.js CLI prints Asc 10°53′ Gemini", execFileSync("node", ["synastry.js", ...args], { cwd: __dirname, encoding: "utf8" }).includes("Asc 10°53′ Gemini"));
  /* inside the polar circle Placidus is undefined in both, as in chart.js */
  ok("synastry.js: no Placidus cusps inside the polar circle", mk("1980-01-15", "09:00", 2, 78.22, 15.65, "female").cusps === null);
}
/* no birth time, on a day the month (and year) pillar turns: both are printed, with the clock time of the turn */
{
  const { A } = require("./libs.js"), CN = require("./core-chinese.js"), at = (d, t) => mk(d, t, 0, 51, 0, "male");
  let turns = 0, bad = 0;
  for (let k = 0; k < 365; k++) { const d = new Date(Date.UTC(1991, 0, 1 + k)).toISOString().slice(0, 10), u = at(d, "-"), a = at(d, "00:00").pillars, b = at(d, "23:59").pillars;
    if (u.open) { turns++; const [h, m] = u.open.clock.split(":").map(Number), t = (x) => `${String(Math.floor(x / 60)).padStart(2, "0")}:${String(x % 60).padStart(2, "0")}`, mid = h * 60 + m;
      if (u.open.month.join() !== [a[1], b[1]].join() || !!u.open.year !== (a[0] !== b[0]) || at(d, t(mid - 2)).pillars[1] !== a[1] || at(d, t(mid + 2)).pillars[1] !== b[1]) bad++; }
    else if (a[1] !== b[1] || a[0] !== b[0]) bad++; }
  ok(`open pillars: ${turns} days of 1991 on which the month turns, each with the right pair and time, no others`, turns === 12 && bad === 0);
  const line = (d, self) => execFileSync("node", ["synastry.js", d, "-", "+0", "+0", "51", "0", "male", "--name", "T", "--self", self || "1991-04-18 12:00 +0 +0 51 0 female", "--only", "bazi"], { cwd: __dirname, encoding: "utf8" });
  const o = line("1991-04-05"), y = line("1991-02-04");
  ok("synastry prints both months, the time, and the relations of each", /month Xin-Rabbit 辛卯 or Ren-Dragon 壬辰/.test(o) && /month pillar turns that day at about 07:0\d/.test(o) && /T month \(if Xin-Rabbit 辛卯\)/.test(o) && /T month \(if Ren-Dragon 壬辰\)/.test(o) && /pillars of noon: T month Ren-Dragon/.test(o));
  ok("synastry prints both years at 立春", /year Geng-Horse 庚午 or Xin-Goat 辛未 \| month Ji-Ox 己丑 or Geng-Tiger 庚寅/.test(y));
  ok("nothing of the kind on an ordinary day", !/ or |if |of noon/.test(line("1991-04-15").split("BAZI")[1].split("Day masters")[0]));
  ok("tree prints both too", /Geng-Horse or Xin-Goat \| Ji-Ox or Geng-Tiger/.test(execFileSync("node", ["tree.js", "1991-02-04", "-", "+0", "+0", "51", "0", "male", "--name", "T"], { cwd: __dirname, encoding: "utf8" })));
}
/* fan yin: synastry and tree by one rule, over every pair of day pillars; and Mars counted from three places, as in the chart */
{
  const LU = require("./libs.js").LunarUtil, ST = "甲乙丙丁戊己庚辛壬癸", BR = "子丑寅卯辰巳午未申酉戌亥", all = Array.from({ length: 60 }, (_, i) => ST[i % 10] + BR[i % 12]);
  let clash = 0, n = 0, wrong = 0;
  for (const x of all) for (const y of all) { const c = Math.abs(BR.indexOf(x[1]) - BR.indexOf(y[1])) === 6, el = (s) => Math.floor(ST.indexOf(s) / 2), cuts = (p, q) => (el(q) - el(p) + 5) % 5 === 2 && (ST.indexOf(p) - ST.indexOf(q)) % 2 === 0;
    const f = S.fanYin(x, y); clash += c; if (f) n++;
    if (!!f !== (c && (cuts(x[0], y[0]) || cuts(y[0], x[0]))) || (f && !cuts(f[0][0], f[1][0]))) wrong++; }
  ok(`fan yin: ${n} of ${clash} branch-clashing pairs, wherever one stem controls the other, and it names the one that cuts`, wrong === 0 && n === 120 && clash === 300);
  const two = ["1991-04-24", "12:00", "+0", "+0", "51", "0", "male", "--name", "T", "--self", "1991-04-18 12:00 +0 +0 51 0 female"], run = (f, ...x) => execFileSync("node", [f, ...two, ...x], { cwd: __dirname, encoding: "utf8" });
  ok("fan yin: synastry and tree say the same of Wu-Horse and Jia-Rat", /FAN YIN.*Jia Wood cuts Wu Earth, Rat clashes Horse/.test(run("synastry.js", "--only", "bazi")) && /FAN YIN.*Jia Wood cuts Wu Earth/.test(run("tree.js")));
  let same = 0, off = 0;
  for (let k = 0; k < 24; k++) { const b = [`19${60 + k}-0${1 + k % 9}-1${k % 9}`, `${String(k).padStart(2, "0")}:20`, "+0", "+0", "40", "10", "female"];
    const ch = (execFileSync("node", ["chart.js", ...b, "--only", "jyotish"], { cwd: __dirname, encoding: "utf8" }).match(/dosha — Mars in (.*?)(?: \(| —|$)/m) || ["", ""])[1];
    const sy = S.jyotish(S.build({ name: "B", date: b[0], time: b[1], clockoff: 0, stdoff: 0, lat: 40, lon: 10, gender: "female" }), mk("1990-01-01", "12:00", 0, 40, 10, "male")).lines.find((l) => l.startsWith("Mangal")).match(/B: (?:Mars in )?(.*?);/)[1];
    if (sy === (ch || "clear")) same++; else { off++; console.log(b.join(" "), "|", ch, "|", sy); } }
  ok(`Mangal dosha: synastry counts what chart.js counts (${same} charts)`, off === 0 && same === 24);
  const J = require("./core-jyotish.js"), js = S.jyotish(mk("1990-06-15", "10:00", 0, 51, 0, "male"), Object.assign(mk("1991-04-18", "12:00", 0, 51, 0, "female"), { name: "u" })).lines.join("\n");
  ok("synastry's Jyotish part has English beside its Sanskrit", ["Varna", "Vashya", "Tara", "Yoni", "Graha Maitri", "Gana", "Bhakoot", "Nadi", "pada", "gana", "nadi", "Ashtakoota"].concat(J.RASI.filter((r) => js.includes(r))).every((w) => js.includes(`${w} ‹`)) && !/‹[^›]*‹/.test(js));
}
console.log(`synastry/tree tests: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
