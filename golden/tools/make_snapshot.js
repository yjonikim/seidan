/* golden/tools/make_snapshot.js: freezes the few values that have no outside source, as seidan gives them today, into
   golden/snapshot.json. A snapshot proves nothing about being right; it only shows when something moved.

     node golden/tools/make_snapshot.js            write it (after adding a chart, or after a change you meant to make)
     node golden/tools/make_snapshot.js --check    compare only

   Run it after make_refs.py: it leaves out whatever golden/zwds.json already has an outside answer for. */
"use strict";
const fs = require("fs"), path = require("path"), { READ } = require("../../tests-golden.js");
const dir = path.join(__dirname, ".."), file = path.join(dir, "snapshot.json"), load = (f) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
const zwds = load("zwds.json").charts, rows = [];
for (const c of load("charts.json").charts) if (!(c.skip && c.skip.jyotish) && !(c.only && c.only.jyotish)) rows.push(`${JSON.stringify(c.id)}: ${JSON.stringify(READ.snapshot(c, zwds[c.id]))}`);
const head = {
  label: "snapshot", made: new Date().toISOString().slice(0, 10), tool: "seidan itself",
  sources: {
    brightness: "seidan's own output: ZWDS main stars standing where the 紫微斗數全書 text is silent or gives another level than the seven-level table seidan's library uses",
    cheshta: "seidan's own output: it rests on B.V. Raman's private table of mean motions (checked against onlinejyotish.com on four charts, fixtures-shadbala.json)",
    yuddha: "seidan's own output: planetary war uses the total of the other strengths, Cheshta included", shadbalaTotal: "seidan's own output: contains Cheshta and planetary war",
    shadbalaRupas: "seidan's own output: the total in rupas", shadbalaRatio: "seidan's own output: the total against the strength each planet needs", shadbalaRank: "seidan's own output: the planets in the order of that ratio" } };
const text = "{\n" + Object.entries(head).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(",\n") + ',\n"charts": {\n' + rows.join(",\n") + "\n}\n}\n";
if (process.argv[2] === "--check") {
  const strip = (s) => s.replace(/"made": "[^"]*"/, ""), same = fs.existsSync(file) && strip(fs.readFileSync(file, "utf8")) === strip(text);
  console.log(same ? "snapshot.json matches what seidan gives now" : "snapshot.json differs from what seidan gives now (node tests-golden.js --system snapshot shows where)"); process.exitCode = same ? 0 : 1;
} else { fs.writeFileSync(file, text); console.log(`wrote ${path.normalize(file)}: ${rows.length} charts`); }
