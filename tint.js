/* seidan tint.js — which word on the page gets which color. The site only: chart.js and the engines never load it.

   Text in, the same text out. tint(html, kind) takes finished markup and puts <span class="e-..."> round the terms it knows; it adds
   tags and nothing else, so what a reader sees, copies or searches is letter for letter what it was (tests-tint.js checks that).
   The colors themselves are CSS variables, defined once, at the top of index.html. User text (chart names) is never passed in here.

   kind "cn" (BaZi, and the pillars and bureau on the ZWDS tab): stems and branches, each by its own element, wherever a run of Chinese
     characters is made of nothing else (so 天乙 and 子女 stay plain); a na yin name (山头火) and a bureau (水二局) by the element in it; the
     English beside any of these; and the words wood, fire, earth, metal, water.
   kind "sign": the twelve signs in English and in Sanskrit, and the three-letter forms where a table cell holds one or the key explains it.
   aspect(name): the flowing aspects (sextile, trine) and the tense ones (square, opposition). Conjunctions stay plain.
   hua(html, key): the label for one of the four transformations, key 0-3 or the character. */
(function () {
"use strict";
const IS_NODE = typeof module !== "undefined" && !!module.exports;

const STEM = { "甲": "wood", "乙": "wood", "丙": "fire", "丁": "fire", "戊": "earth", "己": "earth", "庚": "metal", "辛": "metal", "壬": "water", "癸": "water" };
const BRANCH = { "寅": "wood", "卯": "wood", "巳": "fire", "午": "fire", "辰": "earth", "戌": "earth", "丑": "earth", "未": "earth", "申": "metal", "酉": "metal", "亥": "water", "子": "water" };
const PHASE = { "木": "wood", "火": "fire", "土": "earth", "金": "metal", "水": "water" };
const GZ = Object.assign({}, STEM, BRANCH);

const SIGNS = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"];
const RASI = ["Mesha", "Vrishabha", "Mithuna", "Karka", "Simha", "Kanya", "Tula", "Vrischika", "Dhanu", "Makara", "Kumbha", "Meena"];
const RASI3 = ["Mes", "Vrs", "Mit", "Kar", "Sim", "Kan", "Tul", "Vrc", "Dha", "Mak", "Kum", "Mee"];
const signElement = (i) => ["fire", "earth", "air", "water"][((i % 4) + 4) % 4];      /* 0 = Aries */
const signVar = (i) => `var(--${signElement(i)})`;
const BY_NAME = {};
for (const list of [SIGNS, RASI]) list.forEach((n, i) => { BY_NAME[n] = signElement(i); });
const SIGN_RE = new RegExp(`\\b(?:(?:${RASI3.join("|")}) (?=${SIGNS.join("|")}))?(${SIGNS.concat(RASI).join("|")})\\b`, "g");

const wrap = (t, e) => `<span class="e-${e}">${t}</span>`;

/* one run of Chinese characters -> its pieces [text, element], or null when it is not an element term */
function hanParts(run) {
  const c = [...run];
  if (c.every((x) => GZ[x])) return c.map((x) => [x, GZ[x]]);
  if (c.length === 3 && PHASE[c[2]]) return [[run, PHASE[c[2]]]];             /* na yin */
  if (c.length === 3 && PHASE[c[0]] && c[2] === "局") return [[run, PHASE[c[0]]]];   /* bureau */
  return null;
}
const words = (t) => t.replace(/\b(wood|fire|earth|metal|water)\b/gi, (w) => wrap(w, w.toLowerCase()));

function tint(html, kind) {
  let before = null, inGloss = false;      /* before: the pieces of the term the text just ended on; the gloss that follows is its English */
  return String(html).replace(/<[^>]*>|[^<]+/g, (tok) => {
    if (tok[0] === "<") { if (/^<span class="gl">/.test(tok)) inGloss = true; else { inGloss = false; before = null; } return tok; }
    if (kind === "sign") {
      const i = RASI3.indexOf(tok);
      return i >= 0 ? wrap(tok, signElement(i)) : tok.replace(SIGN_RE, (m, n) => wrap(m, BY_NAME[n]));
    }
    if (inGloss && before) {
      const p = before; before = null;
      if (p.length === 1) return wrap(tok, p[0][1]);                          /* 甲 yang wood */
      const en = tok.split(/([- ])/);                                         /* 丙辰 Bing-Dragon */
      return en.length === 2 * p.length - 1 ? en.map((w, i) => i % 2 ? w : wrap(w, p[i / 2][1])).join("") : tok;
    }
    before = null;
    return tok.split(/([\u3400-\u9fff]+)/).map((s, i, all) => {
      if (!s) return s;
      if (!(i % 2)) return words(s);
      const p = hanParts(s);
      if (p && i === all.length - 2 && !all[i + 1]) before = p;
      return p ? p.map(([t, e]) => wrap(t, e)).join("") : s;
    }).join("");
  });
}

const FLOW = /^(sextile|sext|trine)$/, TENSE = /^(square|opposite|opposition|opp)$/;
const aspectKind = (name) => FLOW.test(name) ? "flow" : TENSE.test(name) ? "tense" : "";
const aspect = (name) => { const k = aspectKind(name); return k ? `<span class="a-${k}">${name}</span>` : name; };

const HUA = ["lu", "quan", "ke", "ji"], HUA_OF = { "禄": 0, "祿": 0, "权": 1, "權": 1, "科": 2, "忌": 3 };
const huaKind = (k) => HUA[typeof k === "number" ? k : HUA_OF[k]] || "";
const hua = (html, k) => { const c = huaKind(k); return c ? `<span class="hua hua-${c}">${html}</span>` : html; };

const API = { STEM, BRANCH, PHASE, SIGNS, RASI, RASI3, signElement, signVar, tint, aspect, aspectKind, hua, huaKind };
if (IS_NODE) module.exports = API; else window.SeidanTint = API;
})();
