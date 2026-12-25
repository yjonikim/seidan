#!/usr/bin/env node
/* Second independent review of the election strike calendar (page and fixes), 2026-12-24.
   Run: node tests-elect-review2.js        (nothing to install, ~15 s)
   Every check below reproduces one finding of REVIEW-ELECT-2.md. All failed when the review was written and were fixed on
   branch elect-fix2; the checks are the reviewer's. A FAIL now means that a finding is back.
   The findings that need a real browser are in review/elect_page_review2.js. All data is invented. */
"use strict";
const E = require("./core-elect.js"), CLI = require("./elect.js"), P = require("./elect-app.js"), { A } = require("./libs.js");
let pass = 0, fail = 0;
const ok = (label, cond, info) => { if (cond) { pass++; console.log("ok —", label); } else { fail++; console.log("FAIL —", label, info !== undefined ? "\n     " + JSON.stringify(info).slice(0, 500) : ""); } };
const NY = E.zone("America/New_York"), HOUR = 36e5;
const run = (from, to, set, pool) => CLI.run({ from, to, z: NY, rules: { ...E.DEFAULTS, ...set }, name: "x", pool, natal: null });

/* R1. shadeInPool=off: shaded time is not pool, yet the POOL letters and day counts still count it as left */
{
  const r = run("2027-01-01", "2027-12-31", { shadeInPool: false }, E.PURPOSES.money), pool = (d) => d.strips.Pool;
  const s = r.dayList.filter((d) => pool(d).code === "s"), empty = s.filter((d) => pool(d).clear < 6e4);
  ok("R1a: with shadeInPool=off no day with zero clear time is lettered s, \"open, mostly shaded\" (2027, money pool)", empty.length === 0, { daysLetteredS: s.length, withNoPoolTimeAtAll: empty.length, first: empty[0] && empty[0].date });
  const w = run("2031-05-23", "2031-05-23", { shadeInPool: false }, E.PURPOSES.writing).dayList[0];
  ok("R1b: with shadeInPool=off a day lettered open has clearH (8) clear waking hours (2031-05-23, writing pool)", !"./".includes(pool(w).code) || pool(w).clear >= 8 * HOUR, { letter: pool(w).code, clearHours: +(pool(w).clear / HOUR).toFixed(1), shadedHours: +(pool(w).shaded / HOUR).toFixed(1) });
  const c = P.compute({ sky: E.skyOf(A), from: "2027-06-01", to: "2027-06-30", tz: "America/New_York", rules: { ...E.DEFAULTS, shadeInPool: false }, pool: E.PURPOSES.money, natal: null }), m = P.months(c)[0];
  ok("R1c: the page's month tile counts no \"shaded\" pool days when shaded time is not counted (June 2027)", m.counts.shaded === 0, m.counts);
}

/* R2. an own rule set that differs from a built-in one only in the day's hours is never shown as chosen (so it cannot be deleted) */
{
  const mine = { ...E.DEFAULTS, wakeFrom: 6 };
  ok("R2: a saved set \"Early bird\" (Common defaults, waking from 6) is recognised as the set in force", P.setName(mine, { "Early bird": mine }) === "own:Early bird", P.setName(mine, { "Early bird": mine }));
}

/* R3. the calendar download */
{
  const c = P.compute({ sky: E.skyOf(A), from: "2027-01-01", to: "2027-12-31", tz: "America/New_York", rules: { ...E.DEFAULTS }, pool: E.PURPOSES.money, natal: null });
  const lines = P.toIcs(c).split("\r\n"), long = lines.filter((l) => Buffer.byteLength(l) > 75);
  ok("R3a: no line of the .ics is longer than 75 octets (RFC 5545 3.1: longer lines are folded)", long.length === 0, { linesTooLong: long.length, longest: Math.max(...lines.map((l) => Buffer.byteLength(l))) });
  const stamps = lines.filter((l) => l.startsWith("DTSTAMP:")), starts = lines.filter((l) => l.startsWith("DTSTART:"));
  ok("R3b: DTSTAMP is when the file was made, not a copy of each event's start", stamps.some((s, i) => s.slice(8) !== starts[i].slice(8)), stamps[0]);
}

/* R4. a window that runs to the first midnight of the next year reads as ending the day it began */
{
  const c = P.compute({ sky: E.skyOf(A), from: "2027-01-01", to: "2027-12-31", tz: "America/New_York", rules: { ...E.DEFAULTS }, pool: [], natal: null });
  const f = P.finder(c, { pool: [], min: 1, place: { lat: 0, lon: 0 }, top: 5 });
  ok("R4: a window from Jan 1 2027 to Jan 1 2028 names the years (page finder and --find alike)", /2028/.test(f.list[0].head), f.list[0].head);
}

/* R5. a calendar day the zone had twice (Kwajalein, 1969-09-30) is one 47-hour day whose "waking hours" include the night in the middle */
{
  const z = E.zone("Pacific/Kwajalein"), r = CLI.run({ from: "1969-09-29", to: "1969-10-01", z, rules: { ...E.DEFAULTS }, name: "x", pool: ["Moon"], natal: null }), d = r.dayList.find((x) => x.date === "1969-09-30");
  ok("R5: no day has more waking hours than wakeTo - wakeFrom per time the date occurs (16, or 32 for a date lived twice)", (d.wake[1] - d.wake[0]) / HOUR <= 32, { hoursLong: (d.end - d.start) / HOUR, wakingHours: (d.wake[1] - d.wake[0]) / HOUR });
}

console.log(`\nsecond review: ${pass} fixed, ${fail} findings still open`);
process.exit(fail ? 1 : 0);
