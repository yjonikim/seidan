#!/usr/bin/env node
/* seidan board.js — the technique board: every timing technique seidan knows, side by side over a span of years.
   Usage:
     node board.js DATE TIME CLOCK_UTC_OFFSET STD_OFFSET LAT LON GENDER [--from YEAR] [--to YEAR] [--only LIST]
          [--csv [FILE]] [--gloss] [--deep] [--std-time] [--firdaria equal|proportional] [--firdaria-nodes middle|end]
          [--return-place LAT LON] [--circ-key ptolemy|naibod] [--cluster-days N] [--cluster-min K] [--cluster-yearly]
   Example (made-up chart):
     node board.js 2000-01-01 12:00 +0 +0 51.5 0 female --from 2027 --to 2030 --only fird,zr,dasha

   FACTS ONLY: periods, lords, handover dates, exact hits. The board gives no verdict, no score and no reading.
   This file only checks the arguments and prints; every rule is in core-board.js, whose header defines each row.

   The birth arguments are chart.js's, checked by cliargs.js; bad input is one line on stderr, exit 1.
   --from, --to   calendar years, both included. Default: next year and the nine after it. --from alone runs ten
                  years; at most 40 years a run; not before the birth year.
   --only LIST    rows to print, comma-separated: prof (annual profections), fird (firdaria), return (solar returns),
                  prog (secondary progressions), transit (outer transits, Mars stations), eclipse, bounds (the
                  Ascendant through the bounds), zr (zodiacal releasing), dasha (Vimshottari), jtransit (Jyotish
                  transits, Sadhe Sati), bazi, zwds. The handovers and clusters are those of the rows printed.
   --csv [FILE]   one flat table instead of the text: row,start,end,label,detail (to FILE, or printed when no FILE or "-").
                  Events have no end; the clusters close the table as row "cluster".
   --gloss        English beside every Chinese term (the dictionary chart.js --gloss uses) and beside the Sanskrit
                  sign and period names. Off by default, as in chart.js.
   --deep         Vimshottari sub-sub-periods (pratyantardashas) too.
   --std-time, --firdaria, --firdaria-nodes   as in chart.js.
   --return-place LAT LON   cast the solar returns for another place (default: the birthplace).
   --circ-key     the key of the bounds row: ptolemy (1° = 1 year, default) or naibod, as megacal's circ layer.
   --cluster-days N (30), --cluster-min K (3)   a cluster is K or more different rows with a boundary inside N days.
   --cluster-yearly   also count the once-a-year turnovers (birthday, 立春, lunar new year), which every chart has
                  every year and which are otherwise left out of the clusters (they are always in the handovers).
   Dates are UT calendar days. */
"use strict";
const fs = require("fs");
const { A } = require("./libs.js");
const CA = require("./cliargs.js"), B = require("./core-board.js");

const USAGE = "Usage: node board.js DATE TIME CLOCK_OFF STD_OFF LAT LON male|female [--from YEAR] [--to YEAR] [--only " + B.ROW_KEYS.join(",") + "] [--csv [FILE]] [--gloss] [--deep] [--std-time] [--firdaria equal|proportional] [--firdaria-nodes middle|end] [--return-place LAT LON] [--circ-key ptolemy|naibod] [--cluster-days N] [--cluster-min K] [--cluster-yearly]";
const die = (msg) => { console.error(msg); process.exit(1); };
const NEEDS = {
  "--from": "--from needs a year, e.g. --from 2027",
  "--to": "--to needs a year, e.g. --to 2036",
  "--only": `--only needs a comma-separated list of rows, e.g. --only fird,zr (rows: ${B.ROW_KEYS.join(", ")})`,
  "--csv": "--csv takes an optional file name",
  "--firdaria": "--firdaria takes proportional (default) or equal",
  "--firdaria-nodes": "--firdaria-nodes takes middle (default: by night the nodes follow Mars) or end (the nodes close the cycle)",
  "--return-place": "--return-place needs a latitude and a longitude, e.g. --return-place 40.71 -74.01",
  "--circ-key": "--circ-key takes ptolemy (default) or naibod",
  "--cluster-days": "--cluster-days needs a whole number of days from 1 to 366, e.g. --cluster-days 30",
  "--cluster-min": "--cluster-min needs a whole number of rows from 2 to 12, e.g. --cluster-min 3",
};

/* --return-place takes two values; they are joined into one before the shared parser sees them */
const argv = process.argv.slice(2), rp = argv.indexOf("--return-place");
if (rp >= 0) {
  const a = argv[rp + 1], b = argv[rp + 2];
  if (a !== undefined && !a.includes(",") && b !== undefined && CA.NUM_RE.test(a) && CA.NUM_RE.test(b)) argv.splice(rp + 1, 2, `${a},${b}`);
}
const P = CA.parseArgv(argv, { valued: NEEDS, bool: ["--gloss", "--deep", "--std-time", "--cluster-yearly"], optional: ["--csv"] }, "board.js");
if (P.error) die(P.error);
const opt = P.opt;
if (P.pos.length < 7) die(USAGE);
if (P.pos.length > 7) die(`Unexpected extra argument "${P.pos[7]}". ${USAGE}`);
const PP = CA.parsePerson(P.pos);
if (PP.error) die(PP.error);
const person = PP.person, birthYear = +person.date.slice(0, 4);

const year = (k) => { const s = opt[k]; if (!/^\d{4}$/.test(s) || +s < CA.YEAR_MIN || +s > CA.YEAR_MAX) die(`${NEEDS[k]} (${CA.YEAR_MIN}-${CA.YEAR_MAX})`); return +s; };
const nextYear = new Date().getFullYear() + 1;
const from = "--from" in opt ? year("--from") : "--to" in opt ? Math.min(nextYear, year("--to")) : nextYear;
const to = "--to" in opt ? year("--to") : Math.min(from + 9, CA.YEAR_MAX);
if (to < from) die("--to is before --from");
if (to - from > 39) die("span too long: at most 40 calendar years per run");
if (to < birthYear) die(`the span ends before the birth year (${birthYear}); nothing to list`);
if (from < birthYear) die(`--from is before the birth year (${birthYear}); start at ${birthYear} or later`);

let rows = null;
if ("--only" in opt) {
  rows = [...new Set(opt["--only"].split(",").map((s) => s.trim().toLowerCase()).filter(Boolean).map((s) => B.ROW_ALIAS[s] || s))];
  for (const k of rows) if (!B.ROW_KEYS.includes(k)) die(`Unknown --only row "${k}". Known: ${B.ROW_KEYS.join(", ")}`);
  if (!rows.length) die(NEEDS["--only"]);
}
const firdOpt = { subs: "--firdaria" in opt ? opt["--firdaria"] : "proportional", nodes: "--firdaria-nodes" in opt ? opt["--firdaria-nodes"] : "middle" };
if (!["proportional", "equal"].includes(firdOpt.subs)) die(NEEDS["--firdaria"]);
if (!["middle", "end"].includes(firdOpt.nodes)) die(NEEDS["--firdaria-nodes"]);
let returnPlace = null;
if ("--return-place" in opt) {
  const parts = opt["--return-place"].split(","), lat = CA.num(parts[0]), lon = CA.num(parts[1]);
  if (parts.length !== 2 || !(lat > -90 && lat < 90) || !(lon >= -180 && lon <= 180)) die(NEEDS["--return-place"] + " (latitude strictly between -90 and 90, longitude -180 to 180)");
  returnPlace = { lat, lon };
}
const circKey = "--circ-key" in opt ? opt["--circ-key"].toLowerCase() : "ptolemy";
if (!["ptolemy", "naibod"].includes(circKey)) die(NEEDS["--circ-key"]);
const clusterDays = "--cluster-days" in opt ? (/^\d{1,3}$/.test(opt["--cluster-days"]) ? +opt["--cluster-days"] : NaN) : 30;
if (!(clusterDays >= 1 && clusterDays <= 366)) die(NEEDS["--cluster-days"]);
const clusterMin = "--cluster-min" in opt ? (/^\d{1,2}$/.test(opt["--cluster-min"]) ? +opt["--cluster-min"] : NaN) : 3;
if (!(clusterMin >= 2 && clusterMin <= 12)) die(NEEDS["--cluster-min"]);

const o = { from, to, rows, firdOpt, returnPlace, deep: !!opt["--deep"], circKey, useSolar: !opt["--std-time"], gloss: !!opt["--gloss"],
  clusterDays, clusterMin, clusterYearly: !!opt["--cluster-yearly"] };
let res;
try { res = B.build(A, person, o); } catch (e) { die(`board.js: ${e.message}`); }

if ("--csv" in opt) {
  const csv = B.toCsv(res);
  if (opt["--csv"] === true || opt["--csv"] === "-") process.stdout.write(csv);
  else { try { fs.writeFileSync(opt["--csv"], csv); } catch (e) { die(`--csv: cannot write ${opt["--csv"]} (${e.code || e.message})`); } console.log(`csv written: ${opt["--csv"]}`); }
} else {
  const P7 = P.pos;
  console.log(B.toText(res, o, `chart ${P7[0]} ${P7[1]} (clock ${P7[2]}, standard ${P7[3]}) at ${P7[4]}, ${P7[5]}, ${person.gender}`));
}
