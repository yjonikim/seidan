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
console.log(`synastry/tree tests: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
