#!/usr/bin/env node
/* tests-tint.js — the page's color code: tint.js and the palette at the top of index.html. Run: node tests-tint.js
   1. each stem, branch, na yin, bureau, sign, aspect and transformation gets its own class, and look-alikes get none
   2. coloring never changes a letter of the text
   3. every color reads at 4.5:1 or better on the ground it stands on, and the palette is defined once
   That the whole page reads the same with and without color is checked in tests-site.js, which runs app.js. */
"use strict";
const fs = require("fs"), path = require("path"), T = require("./tint.js"), X = require("./extras.js"), J = require("./core-jyotish.js"), W = require("./core-west.js");
let pass = 0, fail = 0;
const ok = (label, cond, info) => { if (cond) { pass++; console.log("ok —", label); } else { fail++; console.log("FAIL —", label, info === undefined ? "" : "\n     " + JSON.stringify(info).slice(0, 600)); } };
const strip = (h) => h.replace(/<[^>]*>/g, "");
const g = (zh) => `${zh}<span class="gl">${X.glossOf(zh)}</span>`;      /* as app.js writes a term */
const e = (t, c) => `<span class="e-${c}">${t}</span>`;

/* ---------- 1. the right element ---------- */
/* written out here a second time on purpose, and compared for the stems with the English the engines print */
const STEMS = { 甲: "wood", 乙: "wood", 丙: "fire", 丁: "fire", 戊: "earth", 己: "earth", 庚: "metal", 辛: "metal", 壬: "water", 癸: "water" };
const BRANCHES = { 子: "water", 丑: "earth", 寅: "wood", 卯: "wood", 辰: "earth", 巳: "fire", 午: "fire", 未: "earth", 申: "metal", 酉: "metal", 戌: "earth", 亥: "water" };
for (const [z, el] of Object.entries({ ...STEMS, ...BRANCHES })) ok(`${z} ${X.glossOf(z)} is ${el}, with its English`, T.tint(g(z), "cn") === `${e(z, el)}<span class="gl">${e(X.glossOf(z), el)}</span>`, T.tint(g(z), "cn"));
ok("the ten stems agree with the dictionary's own words (yang wood and so on)", Object.keys(STEMS).every((z) => X.glossOf(z).endsWith(" " + STEMS[z])));
{
  const S = Object.keys(STEMS), B = Object.keys(BRANCHES), bad = [];
  for (let i = 0; i < 60; i++) { const z = S[i % 10] + B[i % 12], [a, b] = X.glossOf(z).split("-");
    if (T.tint(g(z), "cn") !== e(z[0], STEMS[z[0]]) + e(z[1], BRANCHES[z[1]]) + `<span class="gl">${e(a, STEMS[z[0]])}-${e(b, BRANCHES[z[1]])}</span>`) bad.push(z); }
  ok("all sixty pillars: each half in its own color, in Chinese and in English", !bad.length, bad);
}
{
  const nayin = Object.keys(X.GLOSS).filter((k) => /^..[木火土金水]$/.test(k)), EN = { 木: "wood", 火: "fire", 土: "earth", 金: "metal", 水: "water" };
  ok("the thirty na yin names go by the element they end in", nayin.length === 30 && nayin.every((n) => T.tint(g(n), "cn") === `${e(n, EN[n[2]])}<span class="gl">${e(X.glossOf(n), EN[n[2]])}</span>`));
  ok("the five bureaus go by their element", ["水二局", "木三局", "金四局", "土五局", "火六局"].every((n) => T.tint(g(n), "cn") === `${e(n, EN[n[0]])}<span class="gl">${e(X.glossOf(n), EN[n[0]])}</span>`));
}
ok("a pair of branches and a run of stems (午未 Horse Goat, 甲戊庚)", T.tint(g("午未"), "cn").includes(`${e("Horse", "fire")} ${e("Goat", "earth")}`) && T.tint("甲戊庚", "cn") === e("甲", "wood") + e("戊", "earth") + e("庚", "metal"));
ok("the element words of a relation line", T.tint("stems clash (Geng Metal vs Jia Wood → fire)", "cn") === `stems clash (Geng ${e("Metal", "metal")} vs Jia ${e("Wood", "wood")} → ${e("fire", "fire")})`);
for (const z of ["天乙", "子女", "太乙", "天乙貴人", "日干", "戌時", "火星", "金匮", "劫财"]) ok(`${z} is a name, not a stem, branch or element: plain`, T.tint(g(z), "cn").startsWith(z), T.tint(g(z), "cn"));
const SIGN_EL = { fire: ["Aries", "Leo", "Sagittarius"], earth: ["Taurus", "Virgo", "Capricorn"], air: ["Gemini", "Libra", "Aquarius"], water: ["Cancer", "Scorpio", "Pisces"] };
for (const [el, list] of Object.entries(SIGN_EL)) for (const n of list) {
  const i = T.SIGNS.indexOf(n), r = J.RASI[i], r3 = J.RASI3[i];
  ok(`${n} / ${r} / ${r3} is ${el}`, T.signElement(i) === el && T.signVar(i) === `var(--${el})` && T.tint(`12°03′ ${n}`, "sign") === `12°03′ ${e(n, el)}` && T.tint(`<td>1°00′ ${r}<span class="gl">${n}</span></td>`, "sign") === `<td>1°00′ ${e(r, el)}<span class="gl">${e(n, el)}</span></td>` &&
    T.tint(`<td>${r3}</td>`, "sign") === `<td>${e(r3, el)}</td>` && T.tint(`key: ${r3} ${n} · x`, "sign") === `key: ${e(`${r3} ${n}`, el)} · x`);
}
ok("tint.js spells the Sanskrit signs as the engine does", String(T.RASI) === String(J.RASI) && String(T.RASI3) === String(J.RASI3));
ok("sign names inside other words, and planets, stay plain", ["Leonard", "Kanyakumari", "Mars / Mercury", "Karaka"].every((t) => T.tint(t, "sign") === t));
{
  const rows = [0, 60, 90, 120, 180].map((lon, i) => ({ body: ["Sun", "Moon", "Mercury", "Venus", "Mars"][i], lon, speed: 1, rx: false })), names = new Set();
  for (const r of rows.slice(1)) for (const x of W.natalAspects([rows[0], r], 45, 315)) if ([x.a, x.b].includes("Sun") && x.b === r.body) names.add(x.name);
  for (const x of W.natalAspects([rows[0], { ...rows[1], lon: 1 }], 45, 315)) if (x.b === "Moon") names.add(x.name);
  ok("aspects: every name the engine prints is flowing, tense or (conjunct) neutral", [...names].sort().join() === "conjunct,opposite,sextile,square,trine" && [...names].filter((n) => !T.aspectKind(n)).join() === "conjunct", [...names]);
  ok("aspects: sextile and trine flow, square and opposition are tense, the short forms too", ["sextile", "sext", "trine"].every((n) => T.aspectKind(n) === "flow") && ["square", "opposite", "opposition", "opp"].every((n) => T.aspectKind(n) === "tense") && ["conj", "conjunct", "conjunction"].every((n) => T.aspect(n) === n));
}
ok("the four transformations, old and new characters and by order", [["祿", "禄", 0, "lu"], ["權", "权", 1, "quan"], ["科", "科", 2, "ke"], ["忌", "忌", 3, "ji"]].every(([a, b, i, k]) => [a, b, i].every((x) => T.huaKind(x) === k)) && T.hua("x", undefined) === "x");

/* ---------- 2. not a letter changes ---------- */
{
  const terms = Object.keys(X.GLOSS), bad = [];
  for (const z of terms) for (const k of ["cn", "sign"]) for (const h of [g(z), `<p title="x">${z}@32 (${g(z)}) &amp; ${z}·fire</p>`]) if (strip(T.tint(h, k)) !== strip(h)) bad.push(z);
  ok(`text in, the same text out, for all ${terms.length} dictionary terms`, !bad.length, bad);
  ok("escaped markup stays escaped and tags stay as they are", T.tint('&lt;b&gt;x&lt;/b&gt; <i data-x="Leo 甲">y</i>', "cn") === '&lt;b&gt;x&lt;/b&gt; <i data-x="Leo 甲">y</i>' && T.tint('<i title="Leo">y</i>', "sign") === '<i title="Leo">y</i>');
}

/* ---------- 3. the palette ---------- */
{
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8"), app = fs.readFileSync(path.join(__dirname, "app.js"), "utf8"), v = Object.fromEntries([...html.matchAll(/--([\w-]+):(#[0-9A-Fa-f]{6})/g)].map((m) => [m[1], m[2]]));
  const lum = (h) => { const [r, gr, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * gr + 0.0722 * b; };
  const cr = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const ON = [...["wood", "fire", "earth", "metal", "water", "air", "flow", "tense", "lu", "quan", "ke", "ji"].map((c) => [c, "paper"]), ["metal", "metal-bg"], ...["lu", "quan", "ke", "ji"].map((c) => [c, c + "-bg"])];
  for (const [c, bg] of ON) ok(`--${c} on --${bg}: ${cr(v[c], v[bg]).toFixed(2)}:1`, cr(v[c], v[bg]) >= 4.5);
  const names = [...new Set(ON.flat())].filter((n) => n !== "paper");
  ok("each color is defined once, in index.html, and neither script writes one out", names.every((n) => html.split(`--${n}:`).length === 2) && !/#[0-9A-Fa-f]{6}\b/.test(app + fs.readFileSync(path.join(__dirname, "tint.js"), "utf8")));
  ok("no two colors are the same", new Set(names.map((n) => v[n])).size === names.length);
  ok("every class tint.js hands out has a style", ["e-wood", "e-fire", "e-earth", "e-metal", "e-water", "e-air", "a-flow", "a-tense", "hua-lu", "hua-quan", "hua-ke", "hua-ji"].every((c) => html.includes(`.${c}{color:var(--`)));
  ok("the keys are drawn by the style sheet: no words in the page's text", [...html.matchAll(/<p class="colorkey"[\s\S]*?<\/p>/g)].length === 3 && [...html.matchAll(/<p class="colorkey"[\s\S]*?<\/p>/g)].every((m) => strip(m[0]) === ""));
  ok("index.html loads tint.js before app.js", /tint\.js\?v=\d+"><\/script>\s*<script src="app\.js/.test(html));
}
console.log(`\ntint tests: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
