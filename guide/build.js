#!/usr/bin/env node
"use strict";
/* guide/build.js: makes ../guide.html from guide/text/*.txt.    node guide/build.js   (--check only compares)
   The page is one file: no outside script, style, font or picture. English for a Chinese term is taken from the GLOSS
   dictionary in extras.js, and for a Sanskrit term from core-jyotish.js, so the guide always says what the printouts say.

   THE TEXT FILES
   #! id | Title                                  a section; paragraphs until the next mark, "1. " and "- " lists allowed
   ## id | English | term | how to say | aliases  an entry. A term in characters takes pinyin with tone marks (syllables
                                                  apart); anything else a rough sound. Aliases (; between) are the other
                                                  forms seidan prints: they feed the search, the index and the test
   what: read: trad: weight: schools: time:       all six are required. src: keys of sources.txt
   ex:                                            a line copied from real output (tests-guide.js looks for it)
   table: / en: / cn: / sk: / sk(word): heads     a table, then rows "- a | b | c". en, cn and sk rows are index terms, with
                                                  "=" between spellings; cn and sk get their English column by themselves
   [[id]] or [[id|words]] link, **bold**, `code`. */
const fs = require("fs"), path = require("path");
const X = require("../extras.js"), J = require("../core-jyotish.js");
const DIR = path.join(__dirname, "text"), OUT = path.join(__dirname, "..", "guide.html");
const HAN = /[\u3400-\u9fff\uf900-\ufaff]/, TONE = /[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/;
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const fold = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/* ---- pinyin -> a rough English sound ---- */
const INIT = { zh: "j", ch: "ch", sh: "sh", q: "ch", x: "sh", z: "dz", c: "ts" };
const FIN = { a: "ah", ai: "ye", an: "ahn", ang: "ahng", ao: "ow", e: "uh", ei: "ay", en: "un", eng: "ung", er: "ar", i: "ee", ia: "yah", ian: "yen", iang: "yahng", iao: "yow", ie: "yeh",
  in: "in", ing: "ing", iong: "yoong", iu: "yoh", o: "waw", ong: "oong", ou: "oh", u: "oo", ua: "wah", uai: "wye", uan: "wahn", uang: "wahng", ue: "weh", ui: "way", un: "wun", uo: "waw", "ü": "yü", "üe": "yweh" };
const WHOLE = { a: "ah", e: "uh", an: "ahn", ou: "oh", yi: "yee", ya: "yah", yan: "yen", yang: "yahng", yao: "yow", ye: "yeh", yin: "yin", ying: "ying", yong: "yoong", you: "yoh", yu: "yü", yuan: "ywen", yue: "yweh", yun: "yün",
  wu: "woo", wa: "wah", wai: "why", wan: "wahn", wang: "wahng", wei: "way", wen: "wun", wo: "waw", er: "ar", zhi: "jir", chi: "chir", shi: "shir", ri: "rir", zi: "dzuh", ci: "tsuh", si: "suh", en: "un" };
function sound(py) {
  return py.split(/\s+/).map((syl) => {
    const s = syl.toLowerCase().replace(/[ǖǘǚǜ]/g, "ü").normalize("NFD").replace(/u\u0308/g, "ü").replace(/[\u0300\u0301\u0304\u030c]/g, "").normalize("NFC");
    if (WHOLE[s]) return WHOLE[s];
    const m = s.match(/^(zh|ch|sh|[bpmfdtnlgkhjqxrzcs])(.+)$/); if (!m) throw new Error("pinyin: " + syl);
    let f = m[2]; if (/[jqx]/.test(m[1]) && f[0] === "u") f = { u: "ü", ue: "üe", uan: "ian", un: "ü" }[f];
    if (!FIN[f]) throw new Error("pinyin: " + syl);
    return (INIT[m[1]] || m[1]) + FIN[f] + (/^[jqx]$/.test(m[1]) && m[2] === "un" ? "n" : "");
  }).join(" ");
}
/* ---- the program's own English ---- */
const hanGloss = (t) => X.glossOf(t);
function sktGloss(t, tail) {   /* through core-jyotish.js glossLine, the function that prints them */
  const w = t + (tail ? " " + tail : ""), m = J.glossLine(w).match(/‹([^›]*)›/); return m ? m[1] : "";
}

/* ---- reading the text files ---- */
const FIELDS = ["what", "read", "trad", "weight", "schools", "time"];
function load() {
  const sections = []; let sec = null, ent = null, tab = null;
  const sources = Object.fromEntries(fs.readFileSync(path.join(DIR, "sources.txt"), "utf8").trim().split("\n").map((l) => l.split(" | ")));
  for (const file of fs.readdirSync(DIR).filter((f) => /^\d.*\.txt$/.test(f)).sort())
    fs.readFileSync(path.join(DIR, file), "utf8").split("\n").forEach((line, i) => {
      const bad = (why) => { throw new Error(`${file}:${i + 1}: ${why}\n  ${line}`); };
      const cells = (s) => s.split(/\|(?![^\[\]]*\]\])/).map((x) => x.trim());   /* not the bar inside a [[link|words]] */
      if (line.startsWith("#! ")) { const [id, title] = cells(line.slice(3)); sec = { id, title, text: [], entries: [] }; sections.push(sec); ent = tab = null; return; }
      if (line.startsWith("## ")) { const [id, head, term = "", say = "", al = ""] = cells(line.slice(3));
        ent = { id, head, term, say, aliases: al.split(";").map((s) => s.trim()).filter(Boolean), blocks: [], src: [] }; sec.entries.push(ent); tab = null; return; }
      if (!ent) { if (sec) sec.text.push(line); else if (line.trim()) bad("text before the first section"); return; }
      if (!line.trim()) { tab = null; return; }
      if (tab && line.startsWith("- ")) { const c = cells(line.slice(2)); const want = tab.heads.length + (tab.kind === "cn" || tab.kind === "sk" ? 2 : 0); if (c.length !== want) bad(`${c.length} cells where ${want} are wanted`); tab.rows.push(c); return; }
      const m = line.match(/^(what|read|ex|trad|weight|schools|time|src|table|en|cn|sk)(?:\((\w+)\))?: ?(.*)$/); if (!m) bad("not understood");
      const [, k, tail, rest] = m; tab = null;
      if (k === "src") { ent.src = rest.split(",").map((s) => s.trim()); for (const s of ent.src) if (!sources[s]) bad("unknown source " + s); }
      else if (["table", "en", "cn", "sk"].includes(k)) { tab = { type: "table", kind: k, tail, heads: cells(rest), rows: [] }; ent.blocks.push(tab); }
      else ent.blocks.push({ type: k, text: rest });
    });
  for (const s of sections) for (const e of s.entries) for (const f of FIELDS) if (e.blocks.filter((b) => b.type === f).length !== 1) throw new Error(`${e.id}: needs exactly one "${f}:"`);
  return { sections, sources };
}

/* ---- the index of terms: { id, main, han, english, forms: [every printed form], first: one sentence } ---- */
/* "狼 Wolf" in the day mansion table: the animal is a printed term too */
function animal(r) { const a = r[2].match(/^(\S+) (.+)$/); if (hanGloss(a[1]) !== a[2]) throw new Error(`${a[1]} is "${hanGloss(a[1])}" in extras.js, not "${a[2]}"`); return [a[1], a[2]]; }
function collect(sections) {
  const terms = [], ids = new Set(), claim = (id) => { if (ids.has(id)) throw new Error("id used twice: " + id); ids.add(id); return id; };
  for (const s of sections) { claim(s.id);
    for (const e of s.entries) { claim(e.id); const what = e.blocks.find((b) => b.type === "what").text;
      if (e.term && HAN.test(e.term)) { const g = hanGloss(e.term); if (g && !fold(e.head).includes(fold(g)) && e.id !== "daymansion") throw new Error(`${e.id}: seidan's English for ${e.term} is "${g}"`); }
      terms.push({ id: e.id, main: e.head, han: e.term, say: e.say, forms: [e.head, e.term].concat(e.aliases).filter(Boolean), aliases: e.aliases, first: what, top: true });
      e.blocks.filter((b) => b.type === "table" && b.kind !== "table").forEach((t, ti) => t.rows.forEach((r, i) => {
        const forms = r[0].split("=").map((x) => x.trim()), id = claim(`${e.id}-${ti ? ti + "-" : ""}${i + 1}`); r.id = id;
        const last = r[r.length - 1];
        if (t.kind === "cn") { const en = hanGloss(forms[0]); if (!en && !["伏吟", "反吟"].includes(forms[0])) throw new Error(`${e.id}: no English in extras.js for ${forms[0]}`);
          for (const f of forms.slice(1)) { const g = hanGloss(f); if (g && g !== en && f !== "天乙" && f !== "命宮") throw new Error(`${f} is "${g}", ${forms[0]} is "${en}"`); }
          r.en = en || (forms[0] === "伏吟" ? "the mirror" : "heaven-clash-earth-clash"); terms.push({ id, main: r.en, han: forms[0], say: r[1], forms: forms.concat(r.en, e.id === "daymansion" ? animal(r) : []), aliases: [], first: r[2 + (t.heads.length > 2 && ["tengods"].includes(e.id) ? 1 : 0)], under: e.head }); }
        else if (t.kind === "sk") { const en = sktGloss(forms[0], t.tail); if (!en) throw new Error(`${e.id}: no English in core-jyotish.js for ${forms[0]}`); r.en = en;
          terms.push({ id, main: forms[0], han: "", say: r[1], english: en, forms: forms.concat(en), aliases: forms.slice(1), first: last, under: e.head }); }
        else terms.push({ id, main: forms[0], han: "", say: "", forms, aliases: forms.slice(1), first: r[1] && r[1].length > 12 ? r[1] : last, under: e.head });
      })); } }
  return { terms, ids };
}

/* ---- html ---- */
function inline(s, ids) {
  return esc(s).replace(/\[\[([\w-]+)(?:\|([^\]]+))?\]\]/g, (_, id, words) => { if (!ids.has(id)) throw new Error("link to nowhere: " + id); return `<a href="#${id}">${words || TITLES[id] || id}</a>`; })
    .replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>").replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\(([^()]+)\)/g, (all, p) => TONE.test(p) && !HAN.test(p) && /^[a-zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜü ]+$/.test(p) ? `(${p}, “${sound(p)}”)` : all);
}
let TITLES = {};
const plain = (s) => s.replace(/\[\[[\w-]+\|([^\]]+)\]\]/g, "$1").replace(/\[\[([\w-]+)\]\]/g, (_, id) => TITLES[id] || id).replace(/\*\*|`/g, "");
function prose(lines, ids) {
  const out = []; let list = null;
  const flush = () => { if (list) { out.push(`<${list.tag}>${list.items.map((x) => `<li>${inline(x, ids)}</li>`).join("")}</${list.tag}>`); list = null; } };
  for (const l of lines) { const n = l.match(/^\d+\. (.*)/), b = l.match(/^- (.*)/);
    if (n || b) { const tag = n ? "ol" : "ul"; if (!list || list.tag !== tag) { flush(); list = { tag, items: [] }; } list.items.push((n || b)[1]); }
    else if (l.trim()) { flush(); out.push(l.trim() === "{{SOURCES}}" ? l : `<p>${inline(l, ids)}</p>`); } }
  flush(); return out.join("\n");
}
const LABEL = { what: "What it is", read: "On the page", trad: "Tradition says", weight: "Weight", schools: "Schools", time: "Birth time" };
function tableHtml(t, ids) {
  const heads = t.kind === "cn" ? ["Term", "Say", "seidan's English", ...t.heads] : t.kind === "sk" ? ["Term", "Say", "seidan's English", ...t.heads] : t.heads;
  const row = (r) => { const f = r[0].split("=").map((x) => x.trim()); let c;
    if (t.kind === "cn") c = [`<span class="h" lang="zh">${esc(f[0])}</span>${f.length > 1 && f[1].length === f[0].length && f[1] !== f[0] ? ` <span class="h2" lang="zh">${esc(f[1])}</span>` : ""}`, `${esc(r[1])}<br><i>${esc(sound(r[1]))}</i>`, esc(r.en), ...r.slice(2).map((x) => inline(x, ids))];
    else if (t.kind === "sk") c = [esc(f[0]) + (f[1] && fold(f[1]) !== fold(f[0]) && /^(Pur|Utt)/.test(f[1]) ? `<br><i>${esc(f[1])}</i>` : ""), `<i>${esc(r[1])}</i>`, esc(r.en), ...r.slice(2).map((x) => inline(x, ids))];
    else c = [inline(t.kind === "en" ? f[0] : r[0], ids), ...r.slice(1).map((x) => inline(x, ids))];
    return `<tr${r.id ? ` id="${r.id}"` : ""}>${c.map((x, i) => i ? `<td data-h="${esc(heads[i])}">${x}</td>` : `<th scope="row">${x}</th>`).join("")}</tr>`; };
  return `<div class="tw"><table><thead><tr>${heads.map((h) => `<th scope="col">${esc(h)}</th>`).join("")}</tr></thead><tbody>${t.rows.map(row).join("\n")}</tbody></table></div>`;
}
function entryHtml(e, ids, sources) {
  const out = [`<article id="${e.id}"><h3>${esc(e.head)}${e.term ? ` <span class="h" lang="${HAN.test(e.term) ? "zh" : "sa"}">${esc(e.term)}</span>` : ""}</h3>`];
  if (e.say) out.push(`<p class="say">${HAN.test(e.term) ? `${esc(e.say)} · sounds like “${esc(sound(e.say))}”` : `sounds like “${esc(e.say)}”`}</p>`);
  let open = "";
  const order = ["what", "read", "trad", "weight", "schools", "time"], B = e.blocks;
  for (const k of order) { const i = B.findIndex((b) => b.type === k), bits = [`<p><span class="lb">${LABEL[k]}</span> ${inline(B[i].text, ids)}</p>`];
    for (let j = i + 1; j < B.length && ["ex", "table"].includes(B[j].type); j++) bits.push(B[j].type === "ex" ? `<pre>${esc(B[j].text)}</pre>` : tableHtml(B[j], ids));
    open += bits.join("\n") + "\n"; }
  out.push(open.trimEnd()); if (e.src.length) out.push(`<p class="src">See: ${e.src.map((s) => esc(sources[s].split(/, | \(/)[0])).join("; ")}</p>`);
  out.push("</article>"); return out.join("\n");
}
/* A-Z: every head word, table term, English meaning, pinyin and printed form that starts with a letter; a sign or character is filed under its Latin name */
function indexHtml(terms) {
  const m = new Map(), add = (word, t, note) => { const w = word.replace(/^[^A-Za-zÀ-ſḀ-ỿ]+/, "").replace(/^(?:[A-Z] (?=[A-Z])|(?:an?|the) (?=[a-z]))/, "").trim(); if (!w || w.length < 2) return; const k = fold(w); if (!m.has(k)) m.set(k, { w, to: [] }); const x = m.get(k); if (x.to.some((y) => y.t.id === t.id || y.t.under === t.main)) return;   /* a row says more than the entry it stands in */
    x.to = x.to.filter((y) => y.t.main !== t.under); x.to.push({ t, note }); };
  for (const t of terms) { const h = t.han && HAN.test(t.han) ? t.han : "";
    add(t.main, t, h); if (h && t.say) add(t.say, t, `${h} ${t.main}`); if (t.english) add(t.english.replace(/^the /, ""), t, t.main);
    for (const a of t.aliases) if (!HAN.test(a) && a.length > 2 && !/^--/.test(a)) add(a, t, ""); }
  const keys = [...m.keys()].sort((a, b) => a.localeCompare(b, "en")), by = {};
  for (const k of keys) { const L = k[0].toUpperCase(); if (/[A-Z]/.test(L)) (by[L] = by[L] || []).push(m.get(k)); }
  const li = (x) => `<li>${x.to.length === 1 ? `<a href="#${x.to[0].t.id}">${esc(x.w)}</a>${x.to[0].note ? ` <span class="nt">${esc(x.to[0].note)}</span>` : ""}`
    : `${esc(x.w)}: ${x.to.map((y) => `<a href="#${y.t.id}">${esc(y.t.under || y.t.main)}</a>`).join(", ")}`}</li>`;
  return { html: `<p class="az">${Object.keys(by).map((L) => `<a href="#az-${L}">${L}</a>`).join(" ")}</p>` + Object.entries(by).map(([L, xs]) => `<h3 id="az-${L}">${L}</h3><ul class="ix">${xs.map(li).join("")}</ul>`).join("\n"), words: keys };
}
const GROUPS = [["Start here", ["begin"]], ["Your first chart", ["firstwest", "firstbazi", "firstzwds", "firstjyotish"]], ["Reference", null], ["At the back", ["names", "sources"]]];
function page() {
  const { sections, sources } = load(); TITLES = {}; for (const s of sections) { TITLES[s.id] = s.title; for (const e of s.entries) TITLES[e.id] = e.head; }
  const { terms, ids } = collect(sections); ids.add("az");
  const put = new Set(GROUPS.flatMap((g) => g[1] || []));
  const srcList = `<ul>${Object.values(sources).map((s) => `<li>${esc(s)}</li>`).join("")}</ul>`;
  const body = sections.map((s) => `<details class="box" id="${s.id}"${s.id === "begin" ? " open" : ""}><summary><h2>${esc(s.title)}</h2></summary>\n${prose(s.text, ids).replace("{{SOURCES}}", srcList)}\n${s.entries.map((e) => entryHtml(e, ids, sources)).join("\n")}\n</details>`);
  const at = Object.fromEntries(sections.map((s, i) => [s.id, body[i]])), refs = sections.filter((s) => !put.has(s.id));
  const toc = GROUPS.map(([name, list]) => `<h3>${name}</h3><ul>${(list ? list.map((id) => sections.find((s) => s.id === id)) : refs).map((s) => `<li><a href="#${s.id}">${esc(s.title)}</a></li>`).join("")}${name === "At the back" ? '<li><a href="#az">A–Z index</a></li>' : ""}</ul>`).join("\n");
  const ix = indexHtml(terms);
  /* what the search box looks through: [id, words shown, other forms, one sentence, where] */
  const data = terms.map((t) => [t.id, t.main + (t.han ? " " + t.han : "") + (t.english ? " · " + t.english : ""), t.forms.concat(t.say || []).join(" ; "), plain(t.first || ""), t.under || ""]);
  const html = fs.readFileSync(path.join(__dirname, "template.html"), "utf8")
    .replace("<!--TOC-->", () => toc).replace("<!--BODY-->", () => sections.filter((s) => s.id !== "sources").map((s) => at[s.id]).join("\n") + `\n<details class="box" id="az"><summary><h2>A–Z index</h2></summary>\n${ix.html}\n</details>\n` + at.sources)
    .replace("/*DATA*/", () => JSON.stringify(data).replace(/</g, "\\u003c"));
  return { html, sections, sources, terms, ids, index: ix.words };
}
module.exports = { page, load, collect, sound, OUT, HAN, fold, hanGloss, sktGloss };
if (require.main === module) {
  const p = page();
  if (process.argv.includes("--check")) { const same = fs.existsSync(OUT) && fs.readFileSync(OUT, "utf8") === p.html; console.log(same ? "guide.html is up to date" : "guide.html is NOT what guide/build.js makes"); process.exit(same ? 0 : 1); }
  fs.writeFileSync(OUT, p.html); console.log(`guide.html: ${(p.html.length / 1024).toFixed(0)} KB, ${p.sections.reduce((n, s) => n + s.entries.length, 0)} entries, ${p.terms.length} terms, ${p.index.length} index words`);
}
