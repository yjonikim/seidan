#!/usr/bin/env node
/* review/probe.js — dumps seidan's own numbers at full precision (no rounding to the arcminute),
   straight from the shared core-*.js functions, as JSON. Used by review/harness.py next to the
   parsed CLI text, so that agreement can be judged in arcseconds instead of printed minutes.
   Usage: node review/probe.js review/charts.json > out.json */
"use strict";
const path = require("path"), fs = require("fs");
const root = path.join(__dirname, "..");
const { A } = require(path.join(root, "libs.js"));
const CW = require(path.join(root, "core-west.js")), CN = require(path.join(root, "core-chinese.js")),
      J = require(path.join(root, "core-jyotish.js")), X = require(path.join(root, "extras.js"));
const charts = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const out = [];
for (const c of charts) {
  const ut = CW.utDate({ date: c.date, time: c.time, clockoff: c.clockoff });
  const n = CW.natal(A, { ut, lat: c.lat, lon: c.lon, noPlacidus: "?" });
  const ct = CN.chineseTime({ ut, lat: c.lat, lon: c.lon, clockoff: c.clockoff, stdoff: c.stdoff, useSolar: true });
  const asof = new Date("2026-12-10T12:00:00Z");
  let bz = null, bzErr = null;
  try { bz = CN.bazi({ ct, utMs: ut.getTime(), gender: c.gender, asofYmd: "2026-12-10" }); } catch (e) { bzErr = String(e); }
  let j = null, jErr = null;
  try { j = J.compute(A, { ut, rows: n.rows, asc: n.asc, mc: n.mc, lat: c.lat, lon: c.lon, clockoff: c.clockoff, date: c.date, asof, unborn: asof < ut, satNow: CW.bodyLon(A, "Saturn", asof) }, "plain"); } catch (e) { jErr = String(e); }
  out.push({ id: c.id, utMs: ut.getTime(), rows: n.rows.map(r => ({ body: r.body, lon: r.lon, rx: r.rx, house: r.house, ph: r.ph, po: r.po })),
    asc: n.asc, mc: n.mc, ramc: n.ramc, epsDeg: n.eps * 180 / Math.PI, cusps: n.cusps, porphyry: n.porphyry, isDay: n.isDay, ct,
    bazi: bz && { pillars: bz.pillars.map(p => p.gz), dir: bz.luck.direction, sy: bz.luck.startYears, sm: bz.luck.startMonths, sd: bz.luck.startDays,
                  luck: bz.luck.pillars.map(p => ({ gz: p.gz, start: p.start, age: p.age, year: p.year })), lunar: bz.lunarStr }, bzErr,
    jy: j && { ayan: j.ayan, grahas: j.grahas.map(g => ({ body: g.body, lon: g.lon, nak: g.nak.i, pada: g.nak.pada, nav: g.nav })),
               mds: j.mds.map(m => ({ lord: m.lord, start: m.start })), panch: j.panch, balance: j.balance }, jErr });
}
process.stdout.write(JSON.stringify(out));
