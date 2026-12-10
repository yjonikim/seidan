#!/usr/bin/env node
/* review/calendar_sweep.js — dumps what seidan's calendar libraries say, for review/calendar_sweep.py:
   1. every 節氣 instant lunar-javascript computes for the sampled years (Beijing clock, to the second)
   2. the lunar date lunar-javascript and iztro give for a list of civil dates (stdin: JSON [[y,m,d],...]) */
"use strict";
const path = require("path"), root = path.join(__dirname, "..");
const { Solar, Lunar } = require(path.join(root, "node_modules/lunar-javascript"));
const { astro } = require(path.join(root, "node_modules/iztro"));
const dates = JSON.parse(require("fs").readFileSync(0, "utf8"));
const years = JSON.parse(process.argv[2]);
const terms = [];
for (const y of years) {
  const t = Lunar.fromYmd(y, 6, 1).getJieQiTable();
  for (const name of Object.keys(t)) { const s = t[name]; terms.push([y, name, s.getYear(), s.getMonth(), s.getDay(), s.getHour(), s.getMinute(), s.getSecond()]); }
}
const lun = dates.map(([y, m, d]) => {
  const L = Solar.fromYmd(y, m, d).getLunar();
  let iz = null; try { const a = astro.bySolar(`${y}-${m}-${d}`, 6, "female", true, "zh-CN"); const r = a.rawDates.lunarDate; iz = [r.lunarYear, r.lunarMonth, r.lunarDay, !!r.isLeap]; } catch (e) { iz = String(e.message).slice(0, 60); }
  return [[L.getYear(), Math.abs(L.getMonth()), L.getDay(), L.getMonth() < 0], iz];
});
process.stdout.write(JSON.stringify({ terms, lun }));
