"use strict";
/* guide/samples.js: the commands whose real output the guide is written from and checked against.
   Every chart here is invented; no date, time or place belongs to anyone. Fixed as-of dates, so the text never changes.
   SAMPLE  the one chart the guide's examples use (chart "Ann"), with "Bo" as the second person
   ROSTER  more invented charts, chosen to reach the rarer wording: polar births, no birth time, an unborn chart, all kinds of yoga */
const { execFile } = require("child_process"), path = require("path"), os = require("os");
const ROOT = path.join(__dirname, "..");
const ANN = "2000-01-01 12:00 +0 +0 51.5 0 female", BO = "2001-05-05 06:30 +0 +0 40 10 male";
const N = (s) => ["node", ...s], w = (s) => s.split(" ");
const SAMPLE = {
  west: N(["chart.js", ...w(ANN), ..."--only west,timing --asof 2027-03-01 --transit 2027-03-01 --return 2027 --mansion 3 --days 30".split(" ")]),
  chinese: N(["chart.js", ...w(ANN), ..."--only bazi,zwds --full --gloss --asof 2027-03-01 --fly 2027-03-01 --daily 45".split(" ")]),
  jyotish: N(["chart.js", ...w(ANN), ..."--only jyotish --full --gloss --asof 2027-03-01".split(" ")]),
  synastry: N(["synastry.js", ...w(BO), "--name", "Bo", "--self", ANN, "--selfname", "Ann"]),
  tree: N(["tree.js", ...w(BO), "--name", "Bo", "--self", ANN]),
  megacal: N(["megacal.js", ...w(ANN), ..."--from 2027-01-01 --to 2027-12-31 --dial Sun/Moon --watch Moon,Jupiter --layers profection,zr,firdaria,circ".split(" ")]),
  elect: N(["elect.js", "--natal", ANN, "--from", "2027-05-01", "--to", "2027-06-30", "--set", "beams=shade,station=shade,encl=strike,bounds=shade,star=shade,sup=on,mDetr=shade,mVia=strike,mSlow=shade,mEcl=strike"]),
  finder: N(["elect.js", ..."--find --from 2027-05-01 --to 2027-06-30 --pool Moon,Venus --min 2 --moon-to benefic --asc Leo --asc-ruler".split(" ")]),
  electhelp: N(["elect.js", "--help"]),
  board: N(["board.js", ...w(ANN), ..."--from 2027 --to 2028 --gloss --deep".split(" ")]),
  dlr: ["python3", "dlr.py", ..."2026-10-18 14:30 +0 51.5 0 --birth 2000-01-01 --gender f --question".split(" "), "Will the kettle boil?"],
};
const CHARTS = ["1950-07-07 23:30 +1 +1 69.6 18.9 male", "1964-02-04 03:10 -5 -5 40 -75 female", "1977-08-14 18:45 +2 +1 48 11 male", "1983-06-11 05:05 +5.5 +5.5 13 80 female",
  "1991-01-15 21:20 +9 +9 35 139 male", "1996-10-12 09:40 -3 -3 -23 -46 female", "2008-02-29 15:15 +10 +10 -33 151 male", "1945-11-30 11:11 +0 +0 5 -1 female",
  "1972-12-20 00:20 +8 +8 31 121 male", "1989-04-06 13:35 +3 +2 30 31 female", "2012-05-20 06:50 -7 -8 37 -122 male", "1958-09-23 17:25 +1 +1 -26 28 female"];
const ROSTER = [];
CHARTS.forEach((c, i) => {
  ROSTER.push(N(["chart.js", ...w(c), ..."--full --gloss --asof 2027-06-15 --fly 2027-06-15 --daily 60 --transit 2027-06-15 --return 2027".split(" ")]));
  const d = CHARTS[(i + 5) % CHARTS.length];
  ROSTER.push(N(["synastry.js", ...w(i % 4 === 3 ? d.replace(/ \d\d:\d\d /, " - ") : d), "--name", "Bo", "--self", c, "--selfname", "Ann"]));
  ROSTER.push(N(["tree.js", ...w(d), "--name", "Bo", "--self", c]));
  ROSTER.push(["python3", "dlr.py", ...c.split(" ").slice(0, 3), ...c.split(" ").slice(4, 6), "--birth", "1930-02-04", "--gender", i % 2 ? "m" : "f", "--guiren", i % 2 ? "a" : "b"]);
});
ROSTER.push(N(["chart.js", ...w(CHARTS[2]), ..."--asof 1970-01-01 --fly 1970-01-01 --karakas 8 --av alt --firdaria equal --firdaria-nodes end".split(" ")]),
  N(["chart.js", ...w(CHARTS[3]), ..."--only bazi,zwds,jyotish --full --asof 2027-06-15 --std-time".split(" ")]),
  N(["megacal.js", ...w(CHARTS[4]), ..."--from 2027-01-01 --to 2030-12-31 --layers profection,zr,firdaria,circ".split(" ")]),
  N(["board.js", ...w(CHARTS[5]), ..."--from 1996 --to 2030 --gloss --deep".split(" ")]),
  N(["board.js", ...w(CHARTS[0]), ..."--from 1950 --to 1980 --gloss".split(" ")]),
  N(["elect.js", ..."--from 2027-01-01 --to 2028-12-31 --rules strict".split(" ")]),
  N(["elect.js", ..."--find --from 2027-01-01 --to 2027-12-31 --pool Moon --moon-to benefic --moon-to-struck --top 200".split(" ")]),
  N(["elect.js", "--find", "--from", "2027-01-01", "--to", "2027-12-31", "--pool", "Moon", "--top", "300", "--set", "retro=shade,combust=shade,beams=shade,station=shade,encl=shade,bounds=shade,star=shade,sup=on,mDetr=shade,mVia=shade,mSlow=shade,mEcl=shade,mVoid=shade,mBeams=shade,mHard=shade"]));
/* the course names of dlr.py need particular boards: a spread of days and hours */
for (let k = 0; k < 48; k++) ROSTER.push(["python3", "dlr.py", `2026-${String(1 + (k % 12)).padStart(2, "0")}-${String(1 + (k * 7) % 28).padStart(2, "0")}`, `${String((k * 5) % 24).padStart(2, "0")}:30`, "+0", "51.5", "0"]);
const LIST = Object.values(SAMPLE).concat(ROSTER);
/* run every command, a few side by side (never more than the machine has cores) -> array of { cmd, out }, SAMPLE's first */
async function runAll(list = LIST) {
  const res = new Array(list.length); let next = 0;
  const one = (cmd) => new Promise((yes, no) => execFile(cmd[0] === "node" ? process.execPath : cmd[0], cmd.slice(1), { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28 },
    (err, out, se) => err ? no(new Error(cmd.join(" ") + "\n" + se)) : yes({ cmd: cmd.join(" "), out })));
  const worker = async () => { while (next < list.length) { const i = next++; res[i] = await one(list[i]); } };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(8, os.cpus().length)) }, worker));
  return res;
}
module.exports = { SAMPLE, ROSTER, runAll, ROOT };
