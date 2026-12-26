/* seidan tests-board-page.js — the technique board's page (board.html, board-app.js) without a browser.
   Run: node tests-board-page.js (nothing to install)
   board-app.js keeps what is not DOM in plain functions and exports them under Node. This file checks those against
   the engine (core-board.js): every period and event of every row is on a strip, at the right place on the shared
   axis, with the engine's own words; the cluster marks are the engine's clusters. It also reads board.html and
   index.html: the scripts loaded, the form fields, that no chart ships with the page, the storage keys.
   Not covered here: layout, taps and scrolling, which need a real browser (review/board_page_check.py). Made-up charts. */
"use strict";
const fs = require("fs"), path = require("path");
const { A, VERSIONS } = require("./libs.js");
const B = require("./core-board.js"), P = require("./board-app.js");
let pass = 0, fail = 0;
const ok = (label, cond, info) => { if (cond) pass++; else { fail++; console.log("FAIL —", label, info === undefined ? "" : JSON.stringify(info).slice(0, 500)); } };
const HTML = fs.readFileSync(path.join(__dirname, "board.html"), "utf8"), SRC = fs.readFileSync(path.join(__dirname, "board-app.js"), "utf8"), INDEX = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
const ymd = (t) => new Date(t).toISOString().slice(0, 10);

/* ---------- the files ---------- */
{ const tags = (h) => [...h.matchAll(/<script src="([^"?]+)(?:\?v=([^"]+))?"/g)].map((m) => [m[1], m[2]]), mine = tags(HTML), main = Object.fromEntries(tags(INDEX));
  ok("board.html loads the three vendored libraries with the versions libs.js names", ["astronomy.browser.min.js", "lunar.js", "iztro.min.js"].every((f, i) => mine[i][0] === f && mine[i][1] === VERSIONS[f]), mine.slice(0, 3));
  ok("then synastry, extras, the three engines, core-board.js and board-app.js, in an order that works", mine.slice(3).map((t) => t[0]).join() === "synastry.js,extras.js,core-west.js,core-chinese.js,core-jyotish.js,core-board.js,board-app.js" && mine.every((t) => t[1]));
  ok("every script it shares with index.html carries the same ?v= number", mine.filter((t) => t[0] in main).every((t) => main[t[0]] === t[1]), mine.filter((t) => t[0] in main && main[t[0]] !== t[1]));
  ok("elect.html asks for the same extras.js as index.html", new RegExp(`extras\\.js\\?v=${main["extras.js"]}"`).test(fs.readFileSync(path.join(__dirname, "elect.html"), "utf8")));
  ok("no script or style comes from another host except the font the other pages ask for", [...HTML.matchAll(/(?:src|href)="(https?:[^"]+)"/g)].every((m) => /^https:\/\/fonts\.googleapis\.com/.test(m[1])));
  const ids = (h) => new Set([...h.matchAll(/<(?:input|select)\b[^>]*\bid="([^"]+)"/g)].map((m) => m[1]));
  ok("the birth form has the main page's fields, under the same ids", ["pname", "bdate", "btime", "clockoff", "stdoff", "lat", "lon", "gender", "solartime", "profileSel"].every((id) => ids(HTML).has(id) && ids(INDEX).has(id)));
  const inputs = [...HTML.matchAll(/<input\b[^>]*>/g)].map((m) => m[0]);
  ok("the page ships with no chart, no place and no dates filled in", inputs.length >= 12 && inputs.every((i) => !/\svalue=/.test(i)), inputs.filter((i) => /\svalue=/.test(i)));
  ok("no name, date or place of anyone stands in the page or its code", !/\b(19|20)\d\d-\d\d-\d\d\b/.test(HTML + SRC.replace(/\/\*[\s\S]*?\*\//g, "")));
  const keys = [...new Set([...SRC.matchAll(/"(calculador\.[^"]+)"/g)].map((m) => m[1]))].sort();
  ok("storage: its own key, and the main page's charts and toggles", keys.join() === "calculador.board.v1,calculador.firdnodes,calculador.firdsubs,calculador.gloss,calculador.profiles.v1", keys);
  ok("only its own key is ever written", (SRC.match(/localStorage\.setItem/g) || []).length === 1 && /write\(KEY, S\)/.test(SRC) && !/write\(KEY_PROFILES|removeItem/.test(SRC));
  ok("index.html links the board once, beside the strike calendar", (INDEX.match(/href="board\.html"/g) || []).length === 1 && /elect\.html"[^<]*>election strike calendar<\/a> · <a href="board\.html"/.test(INDEX));
  ok("the page says what it is: facts only, no colour with a meaning", /Facts only/.test(HTML) && /no colour stands for anything/.test(HTML));
  ok("board-app.js builds nothing itself: every period comes from SeidanBoard.build", /BD\.build\(A, p\.person/.test(SRC) && !/bodyLon|SearchSunLongitude|firdariaPeriods|zrLevel|vimshottari\(/.test(SRC)); }

/* ---------- state and input ---------- */
{ const d = P.cleanState(null, 2027, true);
  ok("with nothing stored: next year and the nine after it, glosses on (as on the main page), nothing else switched", JSON.stringify(d) === JSON.stringify({ from: 2027, to: 2036, gloss: true, deep: false, yearly: false, circKey: "ptolemy", clusterDays: 30, clusterMin: 3 }), d);
  ok("glosses follow the main page's toggle until this page's own is used", P.cleanState({}, 2027, false).gloss === false && P.cleanState({ gloss: true }, 2027, false).gloss === true);
  for (const junk of ["x", 7, [], { from: "2030", to: 1 }, { from: 2030, to: 2100 }, { from: 99999 }, { clusterDays: 0, clusterMin: 99, circKey: 5, deep: "yes" }, { from: 2030.5 }]) {
    const s = P.cleanState(junk, 2027, true);
    ok(`whatever storage holds (${JSON.stringify(junk)}) comes out as a span and switches that can be used`, Number.isInteger(s.from) && Number.isInteger(s.to) && s.to >= s.from && s.to - s.from < 40 && s.clusterDays >= 1 && s.clusterDays <= 366 && s.clusterMin >= 2 && s.clusterMin <= 12 && ["ptolemy", "naibod"].includes(s.circKey) && s.deep === false, s); }
  ok("a span: years, in order, at most 40, not before the birth", !P.spanOf("2027", "2036", 2000).error && /years between/.test(P.spanOf("", "2030").error) && /before From/.test(P.spanOf("2030", "2029").error) && /At most 40/.test(P.spanOf("2027", "2067").error) && /birth year/.test(P.spanOf("1990", "1995", 2000).error));
  const form = { date: "2000-01-01", time: "12:00", clockoff: "0", stdoff: "0", lat: "51.5", lon: "0", gender: "female" };
  ok("the form gives the person the command line would", JSON.stringify(P.personOf(form).person) === JSON.stringify(require("./cliargs.js").parsePerson("2000-01-01 12:00 +0 +0 51.5 0 female".split(" ")).person));
  ok("an empty standard offset means the clock's", P.personOf({ ...form, clockoff: "5.5", stdoff: "" }).person.stdoff === 5.5);
  for (const [bad, re] of [[{ date: "" }, /Date/], [{ date: "2001-02-29" }, /Date/], [{ date: "1500-01-01" }, /Date/], [{ time: "" }, /Clock time/], [{ clockoff: "" }, /Clock UTC offset/], [{ clockoff: "15" }, /Clock UTC offset/], [{ stdoff: "-13" }, /Standard offset/], [{ lat: "90" }, /Latitude/], [{ lat: "" }, /Latitude/], [{ lon: "181" }, /Longitude/], [{ gender: "" }, /Gender/]])
    ok(`bad form ${JSON.stringify(bad)} is one plain sentence`, re.test(P.personOf({ ...form, ...bad }).error || ""), P.personOf({ ...form, ...bad })); }

{ const good = { date: "2000-01-01", time: "12:00", clockoff: 0, stdoff: 0, lat: 51.5, lon: 0, gender: "female" }, blank = { date: "", time: "", clockoff: null, stdoff: null, lat: null, lon: null, gender: "female" };
  ok("the page opens on the first saved chart it can use: a blank or broken one is passed over", P.firstUsable({ Bb: good, Aa: blank, A0: null, A1: 5, A2: { ...good, lat: 95 } }) === "Bb" && P.firstUsable({ Zz: good, Bb: good }) === "Bb");
  ok("with no usable chart it opens on the empty form", P.firstUsable({}) === null && P.firstUsable({ Aa: blank }) === null); }

{ const m = SRC.match(/for \(const id of \[([^\]]*)\]\)\s*for \(const type of \["input", "change"\]\)[^\n]*blank\(/), ids = m ? m[1].replace(/["\s]/g, "").split(",") : [];
  ok("a change of any birth field, of the years or of the cluster numbers takes the board away (REVIEW-BOARD.md Q8)", ["bdate", "btime", "clockoff", "stdoff", "lat", "lon", "gender", "solartime", "from", "to", "clusterDays", "clusterMin"].every((id) => ids.includes(id)), ids); }

/* ---------- the strips against the engine ---------- */
for (const [args, o] of [["2000-01-01 12:00 0 0 51.5 0 female", { from: 2027, to: 2036, gloss: true }], ["1975-06-10 03:15 -4 -5 40.7 -74 male", { from: 2030, to: 2032, deep: true, clusterYearly: true }], ["2029-03-03 22:10 9 9 35 139 female", { from: 2029, to: 2031 }], ["1990-02-02 03:00 2 2 69.6 18.9 male", { from: 2027, to: 2028 }]]) {
  const a = args.split(" "), person = { date: a[0], time: a[1], clockoff: +a[2], stdoff: +a[3], lat: +a[4], lon: +a[5], gender: a[6] };
  const opt = { clusterDays: 30, clusterMin: 3, ...o }, res = B.build(A, person, opt), L = P.layout(res), tag = `${a[0]} ${o.from}-${o.to}:`, { t0, t1 } = res.span;
  const want = res.rows.reduce((n, r) => n + r.tracks.reduce((m, t) => m + t.segs.length, 0) + r.events.length, 0), got = L.strips.reduce((n, s) => n + s.items.length, 0);
  ok(`${tag} every period and event of the engine is on a strip, once`, want === got && want > 50, `${got} of ${want}`);
  ok(`${tag} a strip a track, in the engine's order; the transit events on one strip a planet`, L.strips.filter((s) => s.kind === "periods").map((s) => s.row + "/" + s.name).join() === res.rows.flatMap((r) => r.tracks.map((t) => r.key + "/" + t.name)).join() && L.strips.filter((s) => s.row === "transit").every((s) => s.items.every((x) => x.label.startsWith(s.name.split(" ")[0]))));
  let bad = 0;
  for (const s of L.strips) for (const x of s.items) {
    const at = (t) => (Math.min(Math.max(t, t0), t1) - t0) / (t1 - t0) * 100, a0 = x.start === null ? 0 : at(x.start), a1 = x.end === null ? (s.kind === "events" ? a0 : 100) : at(x.end);
    if (Math.abs(x.left - a0) > 1e-6 || Math.abs(x.left + x.width - a1) > 1e-6 || x.left < 0 || x.left + x.width > 100 + 1e-9) bad++;
    if (s.kind === "periods" && (x.cutL !== (x.start === null || x.start < t0) || x.cutR !== (x.end === null || x.end > t1))) bad++;
  }
  ok(`${tag} each stands where its dates put it on the shared axis, and says when it runs past an edge`, bad === 0, bad);
  ok(`${tag} continuous tracks fill their strip from edge to edge`, res.rows.every((r) => r.tracks.every((t) => { if (!t.continuous) return true; const st = L.strips.find((s) => s.row === r.key && s.name === t.name && s.kind === "periods"); return Math.abs(st.items.reduce((n, x) => n + x.width, 0) - 100) < 1e-6 && st.items[0].left === 0; })));
  ok(`${tag} the year marks are 1 January of each year of the span`, L.years.length === o.to - o.from + 1 && L.years.every((y, i) => y.year === o.from + i && Math.abs(y.left - Math.max(0, (Date.UTC(y.year, 0, 1) - t0) / (t1 - t0) * 100)) < 1e-9));
  ok(`${tag} the cluster marks are the engine's clusters, date for date and row for row`, L.clusters.length === res.clusters.length && L.clusters.every((c, k) => c.start === res.clusters[k].start && c.end === res.clusters[k].end && c.rows.join() === res.clusters[k].rows.join() && c.left >= 0 && c.left + c.width <= 100 + 1e-9));
  /* the words: what a tap shows is the engine's label and detail, and the dates the command prints */
  const text = B.toText(res, { clusterDays: 30, clusterMin: 3, clusterYearly: !!o.clusterYearly }, ""); let miss = 0, n = 0;
  L.strips.forEach((s, si) => s.items.forEach((x, i) => { n++; const d = P.detailOf(L, si, i);
    if (s.kind === "periods") { if (d[0] !== `${s.title} · ${s.name}` || d[1] !== `${x.start === null ? "…" : ymd(x.start)} → ${x.end === null ? "…" : ymd(x.end)}` || d[2] !== x.label || (x.detail && d[3] !== x.detail) || !text.includes(`${d[1]}  `) || !text.includes(x.label)) miss++; }
    else if (!d.includes(`${ymd(x.start)}  ${x.label}${x.detail ? " — " + x.detail : ""}`) || !text.includes(x.label)) miss++; }));
  ok(`${tag} a tap on any of the ${n} pieces shows the engine's own words and dates, as the command prints them`, miss === 0, miss);
  const html = P.boardHtml(L);
  ok(`${tag} the drawn board has a button for every piece and every cluster, one Tab stop a strip`, (html.match(/class="sg/g) || []).length + (html.match(/class="ev"/g) || []).length === got && (html.match(/class="cm"/g) || []).length === res.clusters.length && (html.match(/class="ln (pe|es)"/g) || []).length === L.strips.length && (html.match(/data-s="\d+" data-i="\d+" tabindex="0"/g) || []).length === L.strips.filter((s) => s.items.length).length);
  ok(`${tag} nothing unescaped, no NaN or undefined in the drawing`, !/NaN|undefined|null/.test(html) && !/<(?!\/?(div|span|button|i)\b)/.test(html));
  ok(`${tag} the cluster list and the handover list are the command's lines`, res.clusters.every((c) => P.clusterListHtml(res).includes(P.esc(B.clusterLine(c))) && text.includes(B.clusterLine(c))) && P.handoverText(res).split("\n").filter(Boolean).every((l) => text.includes(l)) && P.handoverText(res).split("\n").filter(Boolean).length === res.handovers.length);
  if (res.clusters.length) { const d = P.clusterDetail(res, 0, !!o.clusterYearly); ok(`${tag} a tap on a cluster lists its line and the boundaries that make it`, d[0] === B.clusterLine(res.clusters[0]) && d.length - 1 === res.clusters[0].members.length, d.length); }
}
ok("an angle bracket in a label would be escaped", P.esc(`<b a="1">&'`) === "&lt;b a=&quot;1&quot;&gt;&amp;&#39;");

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
