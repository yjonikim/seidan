#!/usr/bin/env node
"use strict";
/* tests-guide.js: fails when seidan prints a term that guide.html does not explain.
     node tests-guide.js            the whole check, ~10 s (runs every command on invented charts, guide/samples.js)
     node tests-guide.js --list     the terms and words seidan prints, and where the guide has them
   What is checked
   1  guide.html is what guide/build.js makes of guide/text, one file, no outside script, style, font or picture; every link
      inside it leads somewhere; no id twice
   2  every Chinese character run in the output, and in the engines' own tables, is a term of the guide
   3  every English or Sanskrit word in the output is either part of a term of the guide (a headword, a table term, a printed form
      listed with an entry) or on the reviewed list guide/plain-words.txt of ordinary words that need no explaining.
      A NEW WORD IN A PRINTOUT FAILS HERE: explain it in guide/text, or add it to that list if it is everyday English
   4  the names in the engines' tables that sample charts may not reach: nakshatras, yogas, tithis, karanas, mansions, stars,
      the shadbala rows, dlr.py's courses and generals, the election rules, the words on the three web pages
   5  the English beside each Chinese or Sanskrit term is the program's own (GLOSS in extras.js, glossLine in core-jyotish.js)
   6  every example in the guide is a line seidan really prints
   7  the entries are complete, and no real person's chart is in the guide */
const fs = require("fs"), path = require("path");
const B = require("./guide/build.js"), S = require("./guide/samples.js"), X = require("./extras.js"), J = require("./core-jyotish.js"), E = require("./core-elect.js");
const LISTING = process.argv.includes("--list");
let pass = 0, fail = 0;
const ok = (name, bad) => { const l = bad === true ? [] : bad === false ? [""] : [...bad]; if (!l.length) pass++; else { fail++; console.log(`FAIL: ${name}${l[0] ? ` (${l.length}):\n     ` + l.slice(0, 1000).join("\n     ") : ""}`); } };
const read = (f) => fs.readFileSync(path.join(__dirname, f), "utf8");
const HAN = /[\u3007\u3400-\u9fff\uf900-\ufaff]+/g, STEMBRANCH = /^[甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥]+$/, LUNAR = /^[〇一二三四五六七八九十]{4}年闰?[正一二三四五六七八九十冬腊]+月[初十廿三一二四五六七八九卅]+$/;
const squash = (s) => s.replace(/\s+/g, " ").trim();

(async () => {
  const P = B.page(), html = P.html, fold = B.fold;
  /* ---- 1 the page ---- */
  ok("guide.html is what guide/build.js makes (run: node guide/build.js)", fs.existsSync(B.OUT) && fs.readFileSync(B.OUT, "utf8") === html);
  ok("nothing is fetched from outside", [...html.matchAll(/<(?:script|img|iframe|link|source|video|audio|embed|object)\b[^>]*(?:src|href|data)\s*=[^>]*>|@import[^;]*|url\([^)]*\)|\b(?:fetch|XMLHttpRequest|importScripts)\b|https?:\/\/[^\s"<]*/g)].map((m) => m[0]));
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]), idSet = new Set(ids);
  ok("no id twice", ids.filter((x, i) => ids.indexOf(x) !== i));
  ok("every link leads somewhere", [...html.matchAll(/href="([^"]*)"/g)].map((m) => m[1]).filter((h) => h[0] !== "#" || !idSet.has(h.slice(1))));
  ok("every term of the search has a place on the page", P.terms.filter((t) => !idSet.has(t.id)).map((t) => t.id));

  /* ---- what the guide explains ---- */
  const forms = new Set(), words = new Set();
  const wordsOf = (s) => (fold(s).replace(/[’‘]/g, "'").match(/[a-z][a-z']+/g) || []).map((w) => w.replace(/'s?$/, ""));
  for (const t of P.terms) for (const f of t.forms.concat(t.say || [])) { forms.add(fold(f)); for (const h of f.match(HAN) || []) forms.add(h); for (const w of wordsOf(f)) words.add(w); }
  const everyday = new Set(read("guide/plain-words.txt").split("\n").filter((l) => l && l[0] !== "#").flatMap((l) => l.split(/\s+/)));
  const knownHan = (run) => { if (forms.has(run) || STEMBRANCH.test(run) || LUNAR.test(run)) return true;      /* a run may be several terms on end */
    for (let n = run.length - 1; n > 0; n--) if ((forms.has(run.slice(0, n)) || STEMBRANCH.test(run.slice(0, n))) && knownHan(run.slice(n))) return true; return false; };

  /* ---- 2, 3 the real output ---- */
  const outs = await S.runAll(), text = outs.map((o) => o.out).join("\n");
  const pages = ["index.html", "board.html", "elect.html"].map((f) => read(f).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/g, " ").replace(/<[^>]+>/g, " ").replace(/&[a-z]+;/g, " ")).join("\n");
  const han = new Map(), wd = new Map(), note = (m, k, line) => { if (!m.has(k)) m.set(k, squash(line).slice(0, 110)); };
  for (const line of (text + "\n" + pages).split("\n")) { for (const h of line.match(HAN) || []) note(han, h, line);
    if (/^[A-Z][a-z]+ \*? +\d* *\d+ h|^(Moon|Sun|Mercury|Venus|Mars|Jupiter|Saturn|Natal|POOL) .* h /.test(line)) continue;      /* the strips of the election calendar: letters, one a day */
    for (const w of wordsOf(line)) note(wd, w, line); }
  ok("every Chinese term printed is in the guide", [...han].filter(([h]) => !knownHan(h)).map(([h, l]) => `${h}   in: ${l}`));
  ok("every word printed is explained in the guide or listed as everyday English", [...wd].filter(([w]) => !words.has(w) && !everyday.has(w)).map(([w, l]) => `${w}   in: ${l}`));
  ok("the list of everyday words has nothing that seidan no longer prints", LISTING ? [] : [...everyday].filter((w) => !wd.has(w)));

  /* ---- 4 the engines' own tables ---- */
  /* here a term needs a place of its own (a table row, or the headword of an entry): a mention among an entry's other printed forms is not enough */
  const own = new Set(P.terms.flatMap((t) => (t.top ? [t.main, t.han || ""] : t.forms.concat(t.main.replace(/^[A-Z+] /, ""))).map(fold)));
  const missing = (list) => list.filter((t) => !own.has(fold(t)));
  const plain = J.namesOf("plain"), iast = J.namesOf("iast");
  for (const [nm, N] of [["plain", plain], ["iast", iast]]) {
    const y = Object.entries(N.Y).filter(([k]) => !/Note$|^dilutes$|^kemaNone$|^bhanga$|^Dainya$|^Khala$|^Maha$/.test(k)).map(([, v]) => v).concat(["Dainya", "Khala", "Maha"].map((k) => `${N.Y[k]} Parivartana`));
    ok(`Jyotish names, ${nm} spelling`, missing([...N.TITHI, N.PURNIMA, N.AMAVASYA, ...N.NITYA, ...N.KARM, N.KIMSTUGHNA, ...N.KAR_FIXED, ...N.VARA, ...y]));
  }
  ok("signs, nakshatras, divisions, planets", missing([...J.RASI, ...J.RASI3, ...J.NAKS, ...J.VARGA_ORDER, ...X.HIGHER_VARGAS.map((d) => "D" + d), ...Object.values(X.VARGA_NAMES), "Rahu", "Ketu"].map((t) => t)).filter((t) => !J.RASI3.includes(t)));
  ok("three-letter signs", J.RASI3.filter((t) => !html.includes(`>${t}</td>`)));
  ok("Arabic mansions and Behenian stars", missing([...X.MANZIL, ...[...read("extras.js").match(/const BEHENIAN = \[([\s\S]*?)\n\];/)[1].matchAll(/^\s+\["([^"]+)"/gm)].map((m) => m[1])]));
  ok("shadbala rows", missing([...read("core-jyotish.js").match(/const ROW_EN = \{([\s\S]*?)\};/)[1].matchAll(/(\w+): "/g)].map((m) => m[1])).filter((r) => r !== "SAV"));   /* SAV, a row of the ashtakavarga, is explained there */
  ok("election rules", E.RULES ? missing(E.RULES.map((r) => r.name)).filter((n) => n !== "Waking hours") : ["core-elect.js no longer exports RULES"]);
  ok("Chinese terms in the dictionary that can print", (() => {
    const src = read("extras.js"), cut = (from, to) => [...src.slice(src.indexOf(from), src.indexOf(to)).matchAll(/"([\u3400-\u9fff]+)":"/g)].map((m) => m[1]);
    /* the dictionary also keeps names that no printout uses: the twelve-star rings 歲前 and 將前 and the 中州 setting of iztro */
    const unused = new Set([...cut("... and the ones it places only under its 中州", "博士 twelve spirits"), ...cut("歲前 twelve", "na yin 納音, the thirty")]);
    /* and labels that are words of a line, not things to look up: these may stand among the printed forms of an entry */
    const label = /^(年|月|日|時|从年|从日|日干|年干|吉|凶|歲|藏|身|命宮|大限|神煞|十神|杂曜|四化|日主|身宫)$/;
    return Object.keys(X.GLOSS).filter((t) => !unused.has(t) && !(label.test(t) ? knownHan(t) : own.has(t))); })());
  const dlr = read("dlr.py"), dlrBody = dlr.slice(dlr.indexOf("# ---------------------------------------------------------------- tables")), code = dlrBody.slice(0, dlrBody.indexOf("def selftest")) || dlrBody;
  ok("dlr.py: every Chinese term in a printed string", [...new Set([...code.replace(/"""[\s\S]*?"""/g, "").replace(/(^|\s)#.*$/gm, "").matchAll(/"[^"\n]*"/g)].flatMap((m) => m[0].match(HAN) || []))].filter((h) => !knownHan(h)));

  /* ---- 5 the same English as the program ---- */
  const row = (id) => html.slice(html.indexOf(`id="${id}"`), html.indexOf("</tr>", html.indexOf(`id="${id}"`)));
  ok("English of the table terms", P.terms.filter((t) => !t.top && ((t.han && X.glossOf(t.han) && !row(t.id).includes(`>${X.glossOf(t.han)}<`)) || (t.english && !row(t.id).includes(t.english.replace(/'/g, "'"))))).map((t) => t.id));

  /* ---- 6 the examples ---- */
  const all = squash(text), ex = P.sections.flatMap((s) => s.entries.flatMap((e) => e.blocks.filter((b) => b.type === "ex").map((b) => [e.id, b.text])));
  ok("every example is printed by seidan", ex.filter(([, t]) => !all.includes(squash(t))).map(([id, t]) => `${id}: ${t}`));

  /* ---- 7 complete, and nobody real ---- */
  const LABELS = ["What it is", "On the page", "Tradition says", "Weight", "Schools", "Birth time"];
  ok("every entry answers the six questions", P.sections.flatMap((s) => s.entries).filter((e) => { const a = html.slice(html.indexOf(`<article id="${e.id}"`), html.indexOf("</article>", html.indexOf(`<article id="${e.id}"`))); return LABELS.some((l) => !a.includes(`<span class="lb">${l}</span>`)); }).map((e) => e.id));
  { const self = require("./synastry.js").DEFAULT_SELF, src = html + read("guide/samples.js");
    ok("no real person's name or birth data", [self.name, self.date, String(self.lat), String(self.lon)].some((x) => src.includes(x)) ? ["the default chart of synastry.js is in the guide"] : []); }
  ok("the index lists every term", P.terms.filter((t) => !html.slice(html.indexOf('id="az"')).includes(`href="#${t.id}"`) && /[A-Za-z]{2}/.test(t.main)).map((t) => t.id + " " + t.main));

  if (LISTING) { const where = (f) => { const t = P.terms.find((x) => x.forms.some((y) => fold(y) === fold(f))); return t ? "#" + t.id : ""; };
    console.log("\nCHINESE"); for (const h of [...han.keys()].sort()) console.log(`  ${h}\t${where(h) || (knownHan(h) ? "(made of known parts)" : "MISSING")}`);
    console.log("\nWORDS"); for (const w of [...wd.keys()].sort()) console.log(`  ${w}\t${where(w) || (words.has(w) ? "(inside a term)" : everyday.has(w) ? "everyday" : "MISSING")}`); }
  console.log(`${fail ? "FAILED" : "PASSED"}: ${pass} checks passed, ${fail} failed; ${han.size} Chinese terms and ${wd.size} words printed, ${P.terms.length} terms in the guide, ${ex.length} examples`);
  process.exitCode = fail ? 1 : 0;
})().catch((e) => { console.error(e); process.exitCode = 1; });
