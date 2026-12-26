#!/usr/bin/env node
/* seidan review/board_ref2_dump.js: the technique board of the invented charts in board_ref2_charts.json, as JSON, for
   board_ref2.py and board_cn_ref.py to check.   node review/board_ref2_dump.js > /tmp/boards.json */
"use strict";
const B = require("../core-board.js"), CA = require("../cliargs.js"), { A } = require("../libs.js"), out = [];
for (const [name, args, from, to] of require("./board_ref2_charts.json")) {
  const person = CA.parsePerson(args.split(" ")).person;
  out.push({ name, args, person, from, to, res: B.build(A, person, { from, to, deep: true }) });
}
process.stdout.write(JSON.stringify(out));
