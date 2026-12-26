#!/usr/bin/env node
/* seidan tests-board-review.js — checks written by an independent reviewer of the technique board (core-board.js,
   board.js, board.html, board-app.js). See REVIEW-BOARD.md. Runs alone: node tests-board-review.js   (~20 s)

   Two kinds of line:
     finding  one of the defects the review found and fixed, B1 to B8; each failed when it was written.
              B7 (a piece reached by keyboard lay under the detail box) can only be seen in a real browser: the line
              here only makes sure the code for it is still there, review/board_page_check.py is the real check.
     guard    something the review found sound and that should stay so
   Exit code: 1 if any line fails. The Swiss Ephemeris reference of the review is review/board_ref2.py and
   review/board_cn_ref.py (Python). Invented data only. */
"use strict";
const { spawnSync } = require("child_process"), fs = require("fs"), path = require("path");
const { A, Lunar } = require("./libs.js");
const B = require("./core-board.js"), CA = require("./cliargs.js");
const DAY = 864e5, iso = (t) => t == null ? String(t) : new Date(t).toISOString().slice(0, 16);
let bad = 0;
const line = (kind, name, pass, extra) => { console.log(`${pass ? "ok  " : "FAIL"} ${kind}  ${name}${pass || extra === undefined ? "" : "  -> " + extra}`); if (!pass) bad++; };
const finding = (id, name, pass, extra) => line(`finding ${id}`, name, pass, extra), guard = (name, pass, extra) => line("guard     ", name, pass, extra);
const board = (args, o) => B.build(A, CA.parsePerson(args.split(" ")).person, o);
const seg = (res, key, i) => res.rows.find((r) => r.key === key).tracks[i || 0].segs;
const cli = (args) => spawnSync("node", ["board.js", ...args.split(" ")], { encoding: "utf8", cwd: __dirname });

{ /* B1  a 31 December birthday whose return falls on 1 January: the return in force on the span's first day was missing */
  const r = board("1965-12-31 18:17 -6 -6 -33 -95 female", { from: 1992, to: 1993, rows: ["return"] }), s = seg(r, "return");
  finding("B1", "solar returns: the return in force on 1 January is listed when the birthday is 31 December", s[0].start <= r.span.t0, `first return listed starts ${iso(s[0].start)}`);
  finding("B1", "and the return of 1 January 1992 is a handover", r.handovers.some((h) => h.row === "return" && iso(h.t).startsWith("1992-01-01")));
}
{ /* B2  a handover on the very first instant of the span was left out */
  const r = board("1988-01-01 13:55 +0 +0 -7 7 male", { from: 2040, to: 2041, rows: ["prof"] });
  finding("B2", "handovers: a 1 January birthday that opens the span is in the list", r.handovers.length === 2 && iso(r.handovers[0].t) === "2040-01-01T00:00", r.handovers.map((h) => iso(h.t)).join());
  const b = board("2000-01-01 00:05 +9 +9 35 135 female", { from: 2000, to: 2000, rows: ["prof", "zwds"] });
  finding("B2", "and the birth itself still is not one", b.handovers.every((h) => h.t > b.span.t0 + DAY), b.handovers.map((h) => h.row + iso(h.t)).join());
}
{ /* B3  east of Greenwich the first profection year, and for a birth on lunar new year's day the first ZWDS periods, began hours after the birth */
  const p = board("1941-02-28 08:18 +9 +9 25 129 female", { from: 1941, to: 1942, rows: ["prof"] });
  finding("B3", "profections: age 0 holds from the birth", seg(p, "prof")[0].start <= p.birth, `${iso(seg(p, "prof")[0].start)}, birth ${iso(p.birth)}`);
  const day = Lunar.fromYmd(1938, 1, 1).getSolar().toYmd(), z = board(`${day} 06:30 +9 +9 35 135 male`, { from: 1938, to: 1939, rows: ["zwds"] });
  finding("B3", "ZWDS: born on lunar new year's day, the first decade line and the first year hold from the birth", [0, 1].every((i) => seg(z, "zwds", i)[0].start === z.birth), iso(seg(z, "zwds")[0].start));
}
{ /* B4  "Pluto conjunct natal Pluto" at the birth itself, for some planets and not others, by rounding */
  let n = 0;
  for (const a of ["1931-05-17 04:12 +1 +1 48.2 16.37 female", "1996-06-15 05:30 +10 +10 -27.5 153 male"]) { const r = board(a, { from: +a.slice(0, 4), to: +a.slice(0, 4), rows: ["transit"] }); n += r.rows[0].events.filter((e) => Math.abs(e.t - r.birth) < 60e3).length; }
  finding("B4", "transits: a planet on its own natal place at the birth is not listed as a transit", n === 0, `${n} listed in two charts`);
}
{ /* B5  firdaria stopped after four cycles, 300 years, where chart.js goes on */
  const a = "1650-03-03 10:00 +0 +0 45 10 male", r = board(a, { from: 2027, to: 2028, rows: ["fird"] }), t = Date.parse("2027-06-01T12:00:00Z"), at = (i) => seg(r, "fird", i).find((s) => s.start <= t && t < s.end);
  const out = spawnSync("node", ["chart.js", ...a.split(" "), "--asof", "2027-06-01", "--only", "timing"], { encoding: "utf8", cwd: __dirname }).stdout, m = /Firdaria: (\w+) \/ (\w+)/.exec(out);
  finding("B5", "firdaria 377 years on are chart.js's", !!m && !!at(1) && at(1).label === `${m[1]} / ${m[2]}`, at(1) && at(1).label);
}
{ /* B6  the bounds row fell silent without a word */
  const r = board("1840-03-03 10:00 +0 +0 45 10 male", { from: 2027, to: 2030, rows: ["bounds"] });
  finding("B6", "bounds: a row that has run out says on which day", /nothing is listed after that/.test(r.rows[0].note), r.rows[0].note.slice(-60));
  guard("bounds: a row that reaches the end of the span says no such thing", !/nothing is listed/.test(board("1990-03-03 10:00 +0 +0 45 10 male", { from: 2027, to: 2030, rows: ["bounds"] }).rows[0].note));
}
{ const src = fs.readFileSync(path.join(__dirname, "board-app.js"), "utf8");
  finding("B7", "page: a piece reached by keyboard is scrolled clear of the detail box (the code is there; see review/board_page_check.py)", /:focus-visible/.test(src) && /scrollBy/.test(src)); }
{ /* B8  the command took a fraction of a day the page refuses */
  const r = cli("2000-01-01 12:00 +0 +0 51.5 0 female --from 2027 --to 2027 --only prof --cluster-days 1.5");
  finding("B8", "--cluster-days takes whole days only, as the page does", r.status === 1 && !r.stdout && /whole number of days/.test(r.stderr), r.status);
}
{ /* the board against its own promises on births at the edges of the year, by a second reading of the header */
  let wrong = [], seed = 20261226; const rnd = (n) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n, p2 = (n) => String(n).padStart(2, "0");
  for (let k = 0; k < 120; k++) {
    const y = 1930 + rnd(90), [m, d] = [[1, 1], [12, 31], [2, 28], [1 + rnd(12), 1 + rnd(28)]][k % 4], off = rnd(25) - 11, from = k % 3 ? y + rnd(70) : y;
    const a = `${y}-${p2(m)}-${p2(d)} ${p2(rnd(24))}:${p2(rnd(60))} ${off} ${off} ${rnd(121) - 60} ${Math.min(180, off * 15)} ${k % 2 ? "male" : "female"}`;
    let r; try { r = board(a, { from, to: from + 3, rows: B.ROW_KEYS.filter((x) => x !== "transit" && x !== "prog"), clusterDays: 30, clusterMin: 3 }); } catch (e) { if (!/before the birth/.test(e.message)) wrong.push(a + e.message); continue; }
    const { t0, t1 } = r.span, want = new Map(), W = 30 * DAY;
    for (const row of r.rows) {
      const put = (t, yearly) => { if (t < t0 || t >= t1 || t === r.birth) return; const key = row.key + Math.round(t / 1000), h = want.get(key) || { t, row: row.key, yearly: true }; h.yearly = h.yearly && yearly; want.set(key, h); };
      for (const tr of row.tracks) { const s = tr.segs;
        if (tr.continuous && (!s.length || !(s[0].start <= t0) || !(s[s.length - 1].end >= t1) || s.some((q, i) => i && q.start !== s[i - 1].end))) wrong.push(`${a} from ${from}: ${row.key}/${tr.name} does not fill the span`);
        for (const q of s) if (q.start !== null) put(q.start, !!(tr.yearly || row.yearly)); }
      for (const e of row.events) put(e.t, false);
    }
    const H = [...want.values()].sort((x, z) => x.t - z.t), got = r.handovers;
    if (got.length !== H.length || got.some((h) => { const q = want.get(h.row + Math.round(h.t / 1000)); return !q || q.yearly !== h.yearly; })) wrong.push(`${a} from ${from}: handovers`);
    const C = []; let after = -Infinity; const L = H.filter((h) => !h.yearly);
    for (const h of L) { if (h.t <= after) continue; const mem = L.filter((q) => q.t >= h.t && q.t <= h.t + W); if (new Set(mem.map((q) => q.row)).size >= 3) { after = Math.max(...mem.map((q) => q.t)); C.push(h.t + " " + after); } }
    if (C.join() !== r.clusters.map((c) => c.start + " " + c.end).join()) wrong.push(`${a} from ${from}: clusters`);
  }
  guard("120 invented births at the edges of the year: tracks fill the span, handovers and clusters are what the rows say", !wrong.length, `${wrong.length}: ${wrong.slice(0, 3).join(" | ")}`);
}
console.log(bad ? `${bad} line(s) FAILED` : "all lines passed");
process.exit(bad ? 1 : 0);
