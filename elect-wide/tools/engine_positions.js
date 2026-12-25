#!/usr/bin/env node
/* engine_positions.js - where the repo's own astronomy library puts things, for measure_gap.py.
   node engine_positions.js HOURS     one line per moment from 2025-12-31 to 2032-01-02, every HOURS hours:
                                      milliseconds, then seven longitudes, then seven speeds (degrees, degrees a day)
   node engine_positions.js stars     one line per 30 days: milliseconds, then the six star longitudes */
"use strict";
const path = require("path"), root = path.join(__dirname, "..", "..");
const { A } = require(path.join(root, "libs.js")), E = require(path.join(root, "core-elect.js"));
const sky = E.skyOf(A), DAY = 864e5, stars = process.argv[2] === "stars", step = stars ? 30 * DAY : Number(process.argv[2]) * 36e5;
const wrap = (x) => { const y = (((x + 180) % 360) + 360) % 360; return y - 180; }, near = Math.round(0.02 * DAY);   /* the engine takes speeds over the same 29 minutes either side */
const out = [];
for (let t = Date.UTC(2025, 11, 31); t <= Date.UTC(2032, 0, 2); t += step)
  out.push([t, ...(stars ? E.STARS.map((s) => sky.star(s, t)) : ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn"].map((b) => sky.lon(b, t))),
    ...(stars ? [] : ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn"].map((b) => wrap(sky.lon(b, t + near) - sky.lon(b, t - near)) * DAY / (2 * near)))].join(" "));
process.stdout.write(out.join("\n") + "\n");
