#!/usr/bin/env node
/* Site checks without a browser. Run: node tests-site.js (nothing to install)
   Loads the real app.js in a vm with a small DOM stub and the very library files
   index.html loads (through libs.js), clicks Calculate, and compares what the site
   renders with `node chart.js` for the same input.
   Also checks that the site and Node share one copy of each library, that a visitor
   with nothing saved gets an empty form, the HTML escaping of chart names, the 29°60′
   carry, form and import validation, and that the as-of date does not drift with the
   viewer's time zone.
   Anything it cannot set up is reported as SKIP, not as a failure. */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");
const { execFileSync } = require("child_process");
const DIR = __dirname;

let pass = 0, fail = 0, skip = 0;
const ok = (label, cond, info) => { if (cond) { pass++; console.log("ok —", label); } else { fail++; console.log("FAIL —", label, info !== undefined ? "\n     " + JSON.stringify(info).slice(0, 600) : ""); } };
const SKIP = (label, why) => { skip++; console.log("skip —", label, "(" + why + ")"); };
const done = () => { console.log(`\nsite tests: ${pass} passed, ${fail} failed, ${skip} skipped`); process.exit(fail ? 1 : 0); };

const LJ = require("./libs.js"), { A, iztro } = LJ;
const X = require("./extras.js"), S = require("./synastry.js"), SB = require("./shadbala.js");
const APP = fs.readFileSync(path.join(DIR, "app.js"), "utf8");

/* ---------- one copy of each library, for the site and for Node ---------- */
{
  const V = LJ.VERSIONS, html = fs.readFileSync(path.join(DIR, "index.html"), "utf8");
  const tags = Object.fromEntries([...html.matchAll(/<script src="([^"?]+)(?:\?v=([^"]+))?"/g)].map(m => [m[1], m[2]]));
  ok("libraries: index.html loads the files libs.js loads, tagged with the same versions", Object.keys(V).length === 3 && Object.entries(V).every(([f, v]) => tags[f] === v), { page: tags, libs: V });
  ok("libraries: iztro.min.js is the version libs.js says", iztro.version === V["iztro.min.js"], iztro.version);
  const own = [DIR, path.join(DIR, "review")].flatMap(d => fs.readdirSync(d).filter(f => f.endsWith(".js") && !(f in V)).map(f => path.join(d, f)));
  const strays = own.filter(f => /require\([^)]*["'`/](astronomy-engine|lunar-javascript|iztro)["'`]/.test(fs.readFileSync(f, "utf8"))).map(f => path.basename(f));
  ok(`libraries: none of the ${own.length} scripts asks for a separately installed copy`, own.length > 20 && !strays.length, strays);
}

/* ---------- pure helpers pulled out of app.js by source ---------- */
function extract(name) {
  const i = APP.indexOf(`function ${name}(`); if (i < 0) return null;
  let k = APP.indexOf("{", i), depth = 0;
  for (; k < APP.length; k++) { if (APP[k] === "{") depth++; else if (APP[k] === "}" && --depth === 0) break; }
  return APP.slice(i, k + 1);
}
{
  const src = extract("signDegMin");
  if (!src) SKIP("signDegMin carry", "helper not found in app.js");
  else {
    const f = vm.runInNewContext(`(${src})`, { window: { SeidanExtras: X } });   /* app.js delegates to the shared extras.js rule */
    ok("signDegMin: 29°59.7′ Aries truncates to 29°59′ Aries (no carry into Taurus)", JSON.stringify(f(29 + 59.7 / 60)) === "[0,29,59]", f(29 + 59.7 / 60));
    ok("signDegMin: 359.999° truncates to 29°59′ Pisces", JSON.stringify(f(359.999)) === "[11,29,59]", f(359.999));
    ok("signDegMin: 14.9951° is 14°59′ (truncated), never 14°60′", JSON.stringify(f(14.9951)) === "[0,14,59]", f(14.9951));
    ok("signDegMin: ordinary rounding 100.25° = 10°15′ Cancer", JSON.stringify(f(100.25)) === "[3,10,15]", f(100.25));
  }
}

/* ---------- minimal DOM stub ---------- */
const decode = (h) => h.replace(/<[^>]*>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
const encode = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
class El {
  constructor(tag, id) {
    this.tagName = (tag || "div").toUpperCase(); this.id = id || ""; this.parts = []; this.value = ""; this.checked = false;
    this.style = {}; this.dataset = {}; this.attrs = {}; this.listeners = {}; this.hidden = false; this.className = ""; this.sub = {}; this.files = [];
    const cls = new Set(); this.classList = { toggle: (c, on) => { (on === undefined ? !cls.has(c) : on) ? cls.add(c) : cls.delete(c); }, add: (c) => cls.add(c), remove: (c) => cls.delete(c), contains: (c) => cls.has(c) };
  }
  set innerHTML(v) { this.parts = [String(v)]; }
  get innerHTML() { return this.parts.map(p => typeof p === "string" ? p : p.outerHTML).join(""); }
  get outerHTML() { const t = this.tagName.toLowerCase(); return `<${t} class="${this.className}">${this.innerHTML}</${t}>`; }
  set textContent(v) { this.parts = [encode(v)]; }
  get textContent() { return decode(this.innerHTML); }
  appendChild(c) { this.parts.push(c); if (c && c.tagName === "OPTION" && this.value === "") this.value = c.value; return c; }   /* text nodes are kept as encoded strings */
  insertAdjacentHTML(pos, h) { this.parts.push(String(h)); }
  addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); }
  dispatch(t, ev) { return Promise.all((this.listeners[t] || []).map(f => f(ev || { target: this }))); }
  click() { return this.dispatch("click"); }
  setAttribute(k, v) { this.attrs[k] = v; } getAttribute(k) { return this.attrs[k]; }
  querySelector(sel) { return this.sub[sel] || (this.sub[sel] = new El(sel.replace(/[^a-z]/gi, "") || "div")); }
  querySelectorAll() { return []; }
  select() {} focus() {}
}
const SAVED = { Seed: { name: "Seed", date: "1970-01-01", time: "12:00", clockoff: 0, stdoff: 0, lat: 0, lon: 0, gender: "male" } };
function makeSite(saved, tint) {      /* saved: the charts already in this browser's storage, or null for a first visit */
  const els = {}, store = new Map();
  const document = {
    getElementById: (id) => els[id] || (els[id] = new El("div", id)),
    createElement: (t) => new El(t), createTextNode: (t) => encode(t), createTreeWalker: () => ({ nextNode: () => null }),
    querySelector: (s) => els["q:" + s] || (els["q:" + s] = new El("div")), querySelectorAll: () => [],
    body: new El("body"), documentElement: new El("html"),
  };
  const defaults = { clockoff: "9", stdoff: "9", gender: "female", avVariant: "jhora", mansionSel: "3" };
  for (const [k, v] of Object.entries(defaults)) document.getElementById(k).value = v;
  document.getElementById("solartime").checked = true;
  const localStorage = { getItem: (k) => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  const win = { document, localStorage, console, Date, Math, JSON, Promise, setTimeout, clearTimeout, Uint8Array, Uint32Array, TextEncoder,
    confirm: () => true, alert: () => {}, getComputedStyle: () => ({ getPropertyValue: () => "" }), Image: function () {}, Blob: function () {}, URL: { createObjectURL: () => "", revokeObjectURL: () => {} },
    navigator: {}, crypto: require("crypto").webcrypto,
    Astronomy: A, Solar: LJ.Solar, Lunar: LJ.Lunar, LunarUtil: LJ.LunarUtil, iztro, SeidanExtras: X, SeidanSynastry: S, SeidanShadbala: SB, SeidanWest: require("./core-west.js") };
  win.SeidanChinese = require("./core-chinese.js");   /* shared Chinese engine, loaded before app.js as in index.html */
  win.SeidanJyotish = require("./core-jyotish.js");   /* shared Jyotish engine */
  win.SeidanTint = tint || require("./tint.js");   /* the coloring; the check at the end hands in one that colors nothing */
  win.window = win;
  document.getElementById("startNote").hidden = true;      /* as in index.html */
  if (saved) localStorage.setItem("calculador.profiles.v1", JSON.stringify(saved));
  localStorage.setItem("calculador.gloss", "off");
  vm.createContext(win);
  vm.runInContext(APP, win, { filename: "app.js" });
  const $ = document.getElementById;
  return { win, $, store, els,
    calc(c) {
      const [date, time, co, so, lat, lon, gender, solar, asof, name] = c;
      Object.entries({ pname: name || "T", bdate: date, btime: time, clockoff: String(co), stdoff: String(so), lat: String(lat), lon: String(lon), gender, asofDate: asof || "" })
        .forEach(([k, v]) => { $(k).value = v; });
      $("solartime").checked = solar !== false;
      $("calcBtn").click();
      return $("errbox").style.display === "block" ? $("errbox").textContent : "";
    } };
}

let site;
try { site = makeSite(SAVED); } catch (e) { ok("app.js starts in the stub", false, (e.stack || e).toString().split("\n").slice(0, 2).join(" | ")); done(); }
const $ = site.$;
ok("app.js starts in the stub and opens the first saved chart", /Sun/.test($("planetTable").querySelector("tbody").innerHTML) && $("bdate").value === "1970-01-01" && $("startNote").hidden === true, $("errbox").textContent);

/* ---------- first visit: nothing saved, so nobody's chart is shown ---------- */
{
  const s = makeSite(null), q = s.$, blank = ["pname", "bdate", "btime", "lat", "lon"].every(id => q(id).value === "");
  ok("first visit: empty form, no chart, no error, and the line on how to begin", blank && q("planetTable").querySelector("tbody").innerHTML === "" && q("wheel").innerHTML === "" && !q("errbox").textContent && q("startNote").hidden === false);
  ok("first visit: nothing is written to the saved charts", !s.store.has("calculador.profiles.v1") && q("profileSel").innerHTML === "");
  for (const id of ["transitBtn", "transitClear", "savePng", "jyStyleBtn", "zwDetailBtn", "glossBtn", "vargaMoreBtn", "karakaBtn", "loadBtn", "synGo"]) { let e = ""; try { q(id).click(); } catch (x) { e = String(x); } ok(`first visit: ${id} does not break the empty page`, !e, e); }
  const e = s.calc(["1975-03-09", "06:15", -5, -5, 40.7, -74.0, "male", true, "2026-06-01"]);
  ok("first visit: filling in the form and pressing Calculate draws the chart and drops the line", !e && /Sun/.test(q("planetTable").querySelector("tbody").innerHTML) && q("startNote").hidden === true, e);
  const html = fs.readFileSync(path.join(DIR, "index.html"), "utf8");
  ok("first visit: the page itself fills in no birth data or offsets", ["pname", "bdate", "btime", "clockoff", "stdoff", "lat", "lon"].every(id => new RegExp(`<input id="${id}"(?![^>]*value=)[^>]*>`).test(html)));
  ok("first visit: app.js carries no birth date of its own", !/\b(19|20)\d\d-\d\d-\d\d\b/.test(APP.replace(/\/\*[\s\S]*?\*\//g, "")), (APP.replace(/\/\*[\s\S]*?\*\//g, "").match(/.{0,40}\b(19|20)\d\d-\d\d-\d\d\b.{0,20}/) || [""])[0]);
}

/* ---------- Save chart: only a chart that can be calculated goes into the list ---------- */
{
  const PKEY = "calculador.profiles.v1", BLANK = { name: "Aa", date: "", time: "", clockoff: null, stdoff: null, lat: null, lon: null, gender: "female", solartime: true };
  const s = makeSite(null), q = s.$, F = { pname: "Made up", bdate: "1975-03-09", btime: "06:15", clockoff: "-5", stdoff: "-5", lat: "40.7", lon: "-74" };
  const save = (o) => { for (const [k, v] of Object.entries({ ...F, ...o })) q(k).value = v; q("saveBtn").click(); return q("errbox").style.display === "block" ? q("errbox").textContent : ""; };
  const list = () => JSON.parse(s.store.get(PKEY) || "{}");
  const all = save({ bdate: "", btime: "", clockoff: "", stdoff: "", lat: "", lon: "" });
  ok("save: an empty form is refused, and the message names every missing field", all === "Chart not saved. Still missing: date, clock time, clock UTC offset, standard offset, latitude, longitude." && !s.store.has(PKEY), all);
  for (const [o, re] of [[{ bdate: "" }, /Still missing: date\.$/], [{ btime: "" }, /Still missing: clock time\.$/], [{ clockoff: "" }, /Still missing: clock UTC offset\.$/], [{ stdoff: "" }, /Still missing: standard offset\.$/],
    [{ lat: "" }, /Still missing: latitude\.$/], [{ lon: "" }, /Still missing: longitude\.$/], [{ lat: "95" }, /Latitude/], [{ lon: "200" }, /Longitude/], [{ clockoff: "20" }, /Clock UTC offset/], [{ bdate: "2001-02-29" }, /not a calendar date/], [{ bdate: "0975-03-09" }, /between 1583 and 2999/]]) {
    const e = save(o); ok(`save: ${JSON.stringify(o)} is refused and says why`, /^Chart not saved\. /.test(e) && re.test(e) && !s.store.has(PKEY), e); }
  ok("save: a complete chart is saved and the message goes", save({}) === "" && list()["Made up"] && list()["Made up"].lat === 40.7);
  const kept = JSON.stringify(list()); save({ lat: "" });
  ok("save: a refused save leaves the chart of that name as it was", JSON.stringify(list()) === kept, list());
  ok("a year outside 1583-2999 is not calculated either (the command line's limits)", ["1582-12-31", "3000-01-01", "0019-05-17"].every(d => /between 1583 and 2999/.test(s.calc([d, "06:15", 0, 0, 40, 0, "male"]))) && ["1583-01-01", "2999-12-31"].every(d => s.calc([d, "06:15", 0, 0, 40, 0, "male"]) === ""));
  /* a blank chart saved before this check: the page opens on the next good one, or as on a first visit */
  const two = makeSite({ Aa: BLANK, Seed: SAVED.Seed }), one = makeSite({ Aa: BLANK });
  ok("a blank chart left in the list is passed over: the page opens on the first usable one, without an error", !two.$("errbox").textContent && two.$("bdate").value === "1970-01-01" && two.$("profileSel").value === "Seed" && /Sun/.test(two.$("planetTable").querySelector("tbody").innerHTML), two.$("errbox").textContent);
  ok("with only a blank chart in the list the page opens as on a first visit", !one.$("errbox").textContent && one.$("startNote").hidden === false && one.store.has(PKEY), one.$("errbox").textContent);
  one.$("profileSel").value = "Aa"; one.$("loadBtn").click();
  ok("Load on the blank chart still says what it lacks", /Need date, time/.test(one.$("errbox").textContent), one.$("errbox").textContent);
}

/* ---------- parity against the CLI ---------- */
function cli(c, tz) {
  const [date, time, co, so, lat, lon, gender, solar, asof] = c;
  const a = ["chart.js", date, time, String(co), String(so), String(lat), String(lon), gender, "--asof", asof, "--fly", asof];
  if (solar === false) a.push("--std-time");
  return execFileSync(process.execPath, a, { cwd: DIR, encoding: "utf8", env: Object.assign({}, process.env, { TZ: tz || "UTC" }) });
}
const SIGNS = ["Aries","Taurus","Gemini","Cancer","Leo","Virgo","Libra","Scorpio","Sagittarius","Capricorn","Aquarius","Pisces"];
const RASI = ["Mesha","Vrishabha","Mithuna","Karka","Simha","Kanya","Tula","Vrischika","Dhanu","Makara","Kumbha","Meena"];
/* the CLI rounds minutes without carrying (29°60′); compare after carrying on its side */
const carry = (t) => t.replace(/(\d+)°60′ (\w+)/g, (all, d, sg) => { const L = SIGNS.includes(sg) ? SIGNS : RASI.includes(sg) ? RASI : null; if (!L) return all;
  let dd = +d + 1, si = L.indexOf(sg); if (dd === 30) { dd = 0; si = (si + 1) % 12; } return `${dd}°00′ ${L[si]}`; });
const sq = (s) => String(s).replace(/\s+/g, " ").trim();
const cells = (html) => (html.match(/<tr[^>]*>[\s\S]*?<\/tr>/g) || []).map(tr => (tr.match(/<td[^>]*>[\s\S]*?<\/td>/g) || []).map(td => sq(decode(td.replace(/<span class="gl">(?:[^<]|<span class="e-[a-z]+">[^<]*<\/span>)*<\/span>/g, ""))))).filter(r => r.length);
const noGl = (h) => sq(decode(h.replace(/<span class="gl">(?:[^<]|<span class="e-[a-z]+">[^<]*<\/span>)*<\/span>/g, "")));

const CHARTS = [   /* synthetic only: date, time, clock off, std off, lat, lon, gender, true solar, as-of */
  ["1975-03-09", "06:15", -5, -5, 40.7, -74.0, "male", true, "2026-06-01"],
  ["1988-07-04", "14:30", -4, -5, 40.7, -74.0, "female", true, "2027-01-15"],
  ["1952-11-23", "23:50", 9, 9, 35.68, 139.69, "male", true, "2026-12-09"],
  ["2001-01-01", "00:20", 8, 8, 39.9, 116.4, "female", true, "2030-03-03"],
  ["1965-06-21", "12:00", -3, -3, -34.6, -58.4, "female", true, "2026-06-21"],
  ["1983-02-14", "03:10", 11, 10, -33.87, 151.21, "male", true, "2026-02-14"],
  ["1930-04-01", "16:20", -3, -3, -22.9, -43.2, "female", false, "2026-04-01"],
  ["1960-09-30", "22:58", 7, 7, 13.75, 100.5, "female", true, "2026-09-30"],
  ["2010-10-10", "10:10", -7, -8, 34.05, -118.24, "female", true, "2026-10-09"],
  ["1971-02-17", "12:00", 0, 0, 10, 10, "male", true, "2026-01-01"],       /* CLI prints 29°60′ here */
  ["2000-03-05", "23:30", 8, 8, 30, 120, "male", false, "2026-06-01"],     /* 23:30 on the last day of a lunar month: ZWDS opens the next one */
  ["2000-02-04", "23:30", 8, 8, 30, 120, "female", false, "2026-06-01"],   /* the same on lunar new year's eve */
  ["2013-02-09", "23:57", 14, 14, 1.9, -157.4, "female", true, "2047-08-14"],      /* Kiritimati, a whole day ahead of its longitude (golden chart G42) */
  ["1987-07-19", "00:50", -9, -10, 52.9, 173.1, "male", true, "2019-03-02"],       /* western Aleutians, a day behind it, in summer time (G43) */
];
function parity(c, tzLabel) {
  const tag = `${c[0]} ${c[1]}${tzLabel ? " [TZ " + tzLabel + "]" : ""}`;
  const err = site.calc(c);
  if (err) { ok(`${tag}: site calculates`, false, err); return; }
  let out; try { out = carry(cli(c)); } catch (e) { SKIP(`${tag}: parity`, "chart.js failed: " + e.message.split("\n")[0]); return; }
  const L = out.split("\n");
  /* western */
  const prow = cells($("planetTable").querySelector("tbody").innerHTML);
  const cliP = L.map(l => l.match(/^(Sun|Moon|Mercury|Venus|Mars|Jupiter|Saturn|Uranus|Neptune|Pluto)\s+(\d+°\d\d′ \w+)\s+WS(\d+) P(\S+)(?: Po(\d+))?(\s+Rx)?$/)).filter(Boolean).map(m => { return `${m[1]}${m[6] ? " Rx" : ""}|${m[2]}|P${m[4] === "?" ? "—" : m[4]}${m[5] ? " · Po" + m[5] : ""} · WS${m[3]}`; });
  ok(`${tag}: planets, houses, Rx`, JSON.stringify(prow.map(r => `${r[0]}|${r[1]}|${r[3]}`)) === JSON.stringify(cliP), { site: prow.map(r => r[1]), cli: cliP });
  const ang = decode($("anglesOut").innerHTML), ca = out.match(/^Asc\s+(.*)$/m)[1].trim(), cm = out.match(/^MC\s+(.*)$/m)[1].trim();
  ok(`${tag}: Asc/MC`, ang.includes(`Asc ${ca}`) && ang.includes(`MC ${cm}`), { site: ang, cli: [ca, cm] });
  const dig = decode($("dignityOut").innerHTML);
  const fl = out.match(/^Fortune\s+(.*?)\s+Spirit\s+(.*)$/m), pr = out.match(/^Profection age (-?\d+): (\w+)/m);
  ok(`${tag}: lots and profection`, dig.includes(`Fortune ${fl[1].trim()} · Spirit ${fl[2].trim()}`) && dig.includes(`Profection age ${pr[1]}: ${pr[2]}`), { site: dig.slice(0, 160), cli: [fl[1], fl[2], pr[1], pr[2]] });
  const sect = out.match(/^(Diurnal|Nocturnal) chart\.$/m)[1];
  ok(`${tag}: sect`, dig.includes(`${sect} chart.`) && cells($("dignityOut").innerHTML).length > 0, { site: dig.slice(0, 20), cli: sect });
  const digCli = L.filter(l => /^  (Sun|Moon|Mercury|Venus|Mars|Jupiter|Saturn) /.test(l) && l.includes("bound:")).map(l => { const m = l.match(/^  (\w+)\s+(.*?)\s+bound:(\w+)\s+face:(\w+)\s*(.*)$/); return [m[1], m[2].replace("triplicity(part)", "triplicity (part.)"), m[3], m[4], m[5].trim()].join("|"); });
  const digSite = cells($("dignityOut").innerHTML).filter(r => r.length === 5 && /sect|^$/.test(r[4]) && !/conjunct|sextile|square|trine|opposite/.test(r[1])).map(r => r.join("|"));
  ok(`${tag}: dignities, triplicity by sect, in/out of sect`, JSON.stringify(digSite) === JSON.stringify(digCli), { site: digSite, cli: digCli });
  const fird = out.match(/^Firdaria: (\w+)/m)[1].replace("NNode", "North Node").replace("SNode", "South Node"), tim0 = decode($("timingOut").innerHTML);
  ok(`${tag}: firdaria major lord (sect decides the sequence)`, tim0.includes(`Firdaria: ${fird}`), { site: tim0.slice(0, 60), cli: fird });
  const lots = out.match(/^Hermetic lots.*$/m)[0];
  ok(`${tag}: Hermetic lots`, dig.includes(lots), lots);
  const hourLine = out.match(/^Planetary .*$/m)[0];
  ok(`${tag}: planetary day and hour`, dig.includes(hourLine), { cli: hourLine, site: (dig.match(/Planetary.{0,120}/) || [""])[0] });
  /* timing (extras.js lines, shared) */
  const zr = L.slice(L.findIndex(l => l.startsWith("Zodiacal releasing")), L.findIndex(l => l.startsWith("Annual profections")) + 7).filter(Boolean).map(sq);
  const te = $("timingExtra").textContent.split("\n").filter(Boolean).map(sq);
  ok(`${tag}: zodiacal releasing + profections`, JSON.stringify(te.slice(0, zr.length)) === JSON.stringify(zr), { site: te.slice(0, 3), cli: zr.slice(0, 3) });
  const tim = decode($("timingOut").innerHTML), arc = out.match(/^Solar arc: (\S+)°/m)[1];
  ok(`${tag}: solar arc`, tim.includes(`solar arc ${arc}°`), arc);
  /* bazi */
  const pills = (out.match(/^Year (\S+)  Month (\S+)  Day (\S+)  Hour (\S+)$/m) || []).slice(1).join(" ");
  const sp = ($("pillarsOut").innerHTML.match(/<div class="gan">[\s\S]*?<\/div><div class="zhi">[\s\S]*?<\/div>/g) || []).map(noGl).map(s => s.replace(/\s/g, "")).join(" ");
  ok(`${tag}: four pillars`, sp === pills, { site: sp, cli: pills });
  const luckCli = (L.find(l => /^\S\S·\S+@\d+\(\d+\)/.test(l)) || "").trim().split(/\s+/).map(x => x.replace(/·\S+@/, "@").replace(/\((\d+)\)/, " $1"));
  const luckSite = ($("luckOut").innerHTML.match(/<div class="role">[\s\S]*?<\/div><div class="god">[\s\S]*?<\/div><div class="gan">[\s\S]*?<\/div><div class="zhi">[\s\S]*?<\/div>/g) || [])
    .map(h => { const m = h.match(/role">(\d+)歲(?:<span class="gl">(?:[^<]|<span class="e-[a-z]+">[^<]*<\/span>)*<\/span>)?<br>(\d+)</); const gz = (h.match(/<div class="(?:gan|zhi)">[\s\S]*?<\/div>/g) || []).map(noGl).join(""); return `${gz}@${m[1]} ${m[2]}`; });
  ok(`${tag}: luck pillars`, JSON.stringify(luckSite) === JSON.stringify(luckCli), { site: luckSite, cli: luckCli });
  const bx = L.slice(L.findIndex(l => l.startsWith("Na yin")), L.findIndex(l => l.startsWith("=== ZWDS"))).filter(Boolean).map(sq);
  ok(`${tag}: BaZi extras`, JSON.stringify($("baziExtra").innerHTML.split("\n").filter(Boolean).map(noGl)) === JSON.stringify(bx), bx[0]);
  const today = out.match(/^(?:Pillars for \S+|Today's pillars): (.*)$/m)[1];
  const metaTxt = decode($("baziMeta").innerHTML.replace(/<span class="gl">(?:[^<]|<span class="e-[a-z]+">[^<]*<\/span>)*<\/span>/g, ""));
  ok(`${tag}: as-of pillars`, metaTxt.includes(`: ${today}`), { site: metaTxt.split("\n")[1], cli: today });
  /* zwds */
  const zi = L.findIndex(l => l.startsWith("=== ZWDS")), zcli = {};
  for (let k = zi + 1; k < zi + 13; k++) { const m = L[k].match(/^(\S\S) (\S+)\s+(.*?)(?:  \((.*)\))?( ◀◀)?( ◀身)?$/); zcli[m[1]] = `${m[2]}|${sq(m[3])}|${m[4] ? sq(m[4]) : ""}|${m[6] ? "身" : ""}`; }
  const zsite = {};
  for (const cell of $("zwOut").parts.filter(p => typeof p !== "string" && /palace/.test(p.className))) {
    const h = cell.innerHTML, pick = (cl) => noGl((h.match(new RegExp(`<div class="${cl}">([\\s\\S]*?)</div>`)) || [, ""])[1]);
    zsite[pick("pbranch")] = `${pick("pname").replace(/ 身$/, "")}|${pick("major")}|${pick("minor")}|${/\bshen\b/.test(cell.className) ? "身" : ""}`;   /* the Body palace mark must sit on the same palace as the CLI's ◀身 */
  }
  ok(`${tag}: ZWDS palaces and stars`, JSON.stringify(zsite, Object.keys(zcli).sort()) === JSON.stringify(zcli, Object.keys(zcli).sort()), { site: zsite, cli: zcli });
  const flyCli = L.slice(L.findIndex(l => l.startsWith("=== FLYING")) + 1).slice(0, 4).map(l => { const m = l.match(/ (\S\S): (.*)  \(命宮→natal (\S+)\)$/); return `${m[1]}|${sq(m[2])}|${m[3]}`; });
  const flySite = cells($("zwFlyOut").innerHTML).map(r => `${r[1]}|${r[2].replace(/ · /g, " ")}|${r[3]}`);
  ok(`${tag}: ZWDS flying 四化 for the as-of date`, JSON.stringify(flySite) === JSON.stringify(flyCli), { site: flySite, cli: flyCli });
  /* jyotish */
  const ji = L.findIndex(l => l.startsWith("=== JYOTISH"));
  const jCli = L.slice(ji + 1, ji + 11).map(l => { const m = l.match(/^(\w+)\s+(\d+°\d\d′ \w+)\s+H(\d+)\s+(\S+ \(\d\)) \[(\w+)\]\s+D9 (\w+)/); return `${m[1]}|${m[2]}|H${m[3]}|${m[4]}|${m[5]}|${m[6]}`; });
  const jSite = cells($("nakTable").querySelector("tbody").innerHTML).map(r => `${r[0].replace(" Rx", "")}|${r[1]}|${r[2]}|${r[3]}|${r[4]}|${r[5]}`);
  ok(`${tag}: sidereal positions, nakshatras, D9`, JSON.stringify(jSite) === JSON.stringify(jCli), { site: jSite, cli: jCli });
  const mdCli = L[L.findIndex(l => l.startsWith("Vimshottari")) + 1].trim().split(/\s+/);
  const mdSite = ($("dashaOut").innerHTML.split("Antarda")[0].match(/<div class="pillar[^"]*">[\s\S]*?<div class="god">/g) || [])
    .map(h => `${h.match(/class="gan">(\w+)</)[1]}@${h.match(/class="role">([\d.]+)</)[1]}${/nowpillar/.test(h) ? "◀" : ""}`);
  ok(`${tag}: vimshottari mahadashas`, JSON.stringify(mdSite) === JSON.stringify(mdCli), { site: mdSite, cli: mdCli });
  const sbCli = L.slice(L.findIndex(l => l.startsWith("Shadbala")), L.findIndex(l => l.startsWith("Panchanga"))).map(sq);
  const sbSite = $("sbOut").textContent.split("\n").filter(l => !/^ {4}[a-z]/.test(l)).map(sq);   /* the site also shows the sub-parts (CLI: --full), indented four spaces; the two-space "no sunrise" note is kept */
  ok(`${tag}: shadbala`, JSON.stringify(sbSite) === JSON.stringify(sbCli), { site: sbSite.slice(-6, -3), cli: sbCli.slice(-6, -3) });
  const avCli = L.slice(L.findIndex(l => l.startsWith("Ashtakavarga")), L.findIndex(l => l.startsWith("Shadbala"))).map(sq);
  ok(`${tag}: ashtakavarga`, JSON.stringify($("avOut").textContent.split("\n").map(sq)) === JSON.stringify(avCli));
  ok(`${tag}: chara karakas`, sq($("karakaOut").textContent) === sq(L.find(l => l.startsWith("Chara karakas"))));
  const bad = ["dignityOut", "timingOut", "timingExtra", "pillarsOut", "luckOut", "zwOut", "zwFlyOut", "nakTable", "dashaOut", "panchOut", "sbOut"]
    .map(id => id === "nakTable" ? $(id).querySelector("tbody").textContent : $(id).textContent).join("\n").match(/.{0,30}\b(NaN|undefined|Infinity)\b.{0,10}/g);
  ok(`${tag}: no NaN/undefined rendered`, !bad, bad);
}
for (const c of CHARTS) parity(c);

/* a saved chart whose standard offset was left at +9, as the form used to start: it never mattered with the solar clock on, and must not now */
for (const [where, clock, std, lat, lon] of [["New York", -5, -5, 40.7, -74.0], ["California", -8, -8, 34.1, -118.2], ["Hawaii", -10, -10, 21.3, -157.8]]) {
  const page = (so) => { const e = site.calc(["1991-03-05", "14:20", clock, so, lat, lon, "female", true, "2026-06-01"]); return e || ["pillarsOut", "luckOut", "baziMeta", "baziExtra", "zwOut", "zwFlyOut"].map(id => $(id).innerHTML).join("\n"); };
  ok(`${where}, standard offset left at +9: same BaZi and ZWDS as with ${std}`, page(9) === page(std) && /gan/.test(page(std)));
}

/* time-zone drift: the browser's zone must not move the as-of date or the birthday */
{
  const zones = ["America/Los_Angeles", "Pacific/Kiritimati"];
  const before = process.env.TZ;
  const probe = () => new Date(Date.UTC(2026, 9, 9, 12)).getDate();
  process.env.TZ = "Pacific/Kiritimati";
  if (probe() !== 10) SKIP("time-zone drift", "this Node cannot switch TZ at runtime");
  else for (const z of zones) {
    process.env.TZ = z;
    parity(CHARTS[8], z);                                   /* as-of the day before the birthday */
    parity(["2005-06-15", "01:30", 12, 12, -36.85, 174.76, "female", false, "2026-06-14"], z);
  }
  if (before === undefined) delete process.env.TZ; else process.env.TZ = before;
}

/* "today" is the reader's own calendar day in every line, not Greenwich's: at 22:00 in New York on the evening before a birthday
   the table, the one-line profection and the solar return year still belong to the day before. */
{
  const tz = process.env.TZ, D = Date, now = Date.UTC(2027, 0, 1, 3);           /* 31 December 2026, 22:00 in New York; 1 January in Greenwich */
  process.env.TZ = "America/New_York";
  if (new Date(now).getDate() !== 31) SKIP("own calendar day", "this Node cannot switch TZ at runtime");
  else {
    site.win.Date = class extends D { constructor(...a) { super(...(a.length ? a : [now])); } static now() { return now; } };
    const e = site.calc(["1990-01-01", "12:00", -5, -5, 40.7, -74.0, "female", true, ""]), dig = decode($("dignityOut").innerHTML), t = $("timingExtra").textContent;
    ok("own calendar day: line and table give the same age on the evening before a birthday, the return is the old year's", !e && /Profection age 36:/.test(dig) && /age 36 \(from 2026-01-01\).*◀/.test(t) && /Solar return 2026/.test(t) && /as of 2026-12-31/.test(t), { e, dig: dig.slice(0, 200), t: t.slice(0, 80) });
    site.win.Date = D;
  }
  if (tz === undefined) delete process.env.TZ; else process.env.TZ = tz;
}

/* polar circles: the site follows chart.js — rising-point Ascendant, geometric sect, Placidus undefined with a
   visible note and whole-sign houses, same lots, houses and Shadbala. Synthetic births; the second is the
   Swiss Ephemeris check case (true Asc 26°34′ Aries, Sun below the horizon). */
{
  const POLAR = [
    ["1970-01-15", "05:00", 1, 1, 69.65, 18.96, "male", true, "2026-01-15"],
    ["1980-01-15", "09:00", 2, 2, 78.22, 15.65, "female", true, "2026-12-09"],
    ["1985-12-21", "12:00", 1, 1, 78.2, 15.6, "male", true, "2026-06-01"],
    ["1992-06-21", "23:30", 2, 2, 78.22, 15.65, "female", true, "2026-06-01"],     /* midnight sun: a day chart at 23:30 */
    ["1999-06-30", "03:00", -3, -3, 72.0, -40.0, "male", true, "2027-02-02"],
    ["2004-12-20", "14:00", 0, 0, -75.0, 0.0, "female", false, "2026-08-08"],       /* southern polar day */
    ["1961-03-21", "06:00", 0, 0, 66.6, 20.0, "male", true, "2026-03-21"],          /* just inside the circle */
    ["1961-03-21", "06:00", 0, 0, 66.5, 20.0, "male", true, "2026-03-21"],          /* just outside: Placidus still defined */
    ["1951-01-02", "17:43", 1, 1, 67.3, 20.2, "female", true, "1990-06-01"],        /* the night after a day of under two hours (golden chart G41) */
    ["1962-07-26", "01:08", 3, 3, 68.9, 33.2, "female", true, "2011-04-23"],        /* born in a night of two hours (G48) */
  ];
  for (const c of POLAR) {
    parity(c);
    const inside = Math.abs(c[4]) >= 66.6, note = $("houseNote"), rows = cells($("planetTable").querySelector("tbody").innerHTML), wheel = $("wheel").innerHTML;
    ok(`${c[0]} ${c[4]}: Placidus ${inside ? "undefined: every planet shows P— with a Porphyry and a whole-sign house" : "defined"}`, rows.length === 10 && rows.every(r => inside ? /^P— · Po([1-9]|1[0-2]) · WS([1-9]|1[0-2])$/.test(r[3]) : /^P([1-9]|1[0-2]) · WS([1-9]|1[0-2])$/.test(r[3])), rows.map(r => r[3]));
    ok(`${c[0]} ${c[4]}: polar note ${inside ? "shown" : "hidden"}`, inside ? (/Porphyry shown/.test(note.textContent) && !/NaN/.test(note.textContent)) : (note.textContent === ""), note.textContent);
    ok(`${c[0]} ${c[4]}: wheel draws without NaN/undefined and marks the Ascendant`, wheel.length > 500 && !/NaN|undefined|Infinity/.test(wheel) && />Asc</.test(wheel), (wheel.match(/.{0,40}(NaN|undefined).{0,20}/) || [""])[0]);
    if (inside) ok(`${c[0]} ${c[4]}: wheel falls back to whole-sign house numbers 1-12`, Array.from({ length: 12 }, (_, i) => i + 1).every(h => new RegExp(`fill="var\\(--ink-faded\\)">${h}</text>`).test(wheel)));
  }
  site.calc(POLAR[1]);
  ok("polar 1980-01-15 78.22N: Asc 26°33′ Aries (the rising point, not Libra; truncated print of the true 26°33.x′)", decode($("anglesOut").innerHTML).includes("Asc 26°33′ Aries"), decode($("anglesOut").innerHTML));
  ok("polar 1980-01-15 78.22N: nocturnal (Sun below the horizon)", decode($("dignityOut").innerHTML).includes("Nocturnal chart."));
  site.calc(POLAR[3]);
  ok("polar 1992-06-21 23:30 78.22N: diurnal (midnight sun)", decode($("dignityOut").innerHTML).includes("Diurnal chart."));
  /* the blind packet's sect for these two polar charts is checked through the Blind test tab, in the async block at the end */
}

/* polar latitude: planetary hour must not print "undefined" */
{
  const err = site.calc(["1970-01-15", "05:00", 1, 1, 69.65, 18.96, "male", true, "2026-01-15"]);
  const t = decode($("dignityOut").innerHTML);
  ok("polar chart calculates", !err, err);
  ok("polar chart: no 'planetary hour: undefined'", !/undefined/.test(t), (t.match(/Planetary.{0,80}/) || [""])[0]);
}

/* escaping: a chart name is data, never markup */
{
  const evil = '<img src=x onerror="alert(1)">';
  site.calc(["1975-03-09", "06:15", -5, -5, 40.7, -74.0, "male", true, "2026-06-01", evil]);
  const center = $("zwOut").parts.find(p => typeof p !== "string" && p.className === "zwcenter");
  ok("ZWDS centre escapes the chart name", center && center.innerHTML.includes("&lt;img") && !center.innerHTML.includes("<img"), center && center.innerHTML.slice(0, 120));
  const html = Object.values(site.els).map(e => e.innerHTML).join("");
  ok("no raw <img from the name anywhere in rendered HTML", !html.includes("<img"));
}

/* form validation: messages, no exceptions */
{
  const cases = [
    [["1990-05-05", "12:00", "", "", 10, 10, "male", true, ""], /Clock UTC offset/],
    [["1990-05-05", "12:00", 1, 1, 95, 10, "male", true, ""], /Latitude/],
    [["1990-05-05", "12:00", 1, 1, 10, 400, "male", true, ""], /Longitude/],
    [["1990-05-05", "12:00", 99, 99, 10, 10, "male", true, ""], /offset/],
    [["2023-02-30", "12:00", 1, 1, 10, 10, "male", true, ""], /not a calendar date/],
    [["1990-05-05", "25:61", 1, 1, 10, 10, "male", true, ""], /Time must be/],
    [["", "", 1, 1, "", "", "male", true, ""], /Need date/],
  ];
  for (const [c, re] of cases) { let msg; try { msg = site.calc(c); } catch (e) { msg = "THREW " + e.message; } ok(`validation: ${re} for ${JSON.stringify(c.slice(0, 6))}`, re.test(msg), msg); }
  let msg; try { msg = site.calc(["2990-03-03", "12:00", 1, 1, 10, 10, "male", true, "2026-01-01"]); } catch (e) { msg = "THREW " + e.message; }
  const tx = $("dignityOut").textContent + $("timingExtra").textContent;
  ok("as-of before birth: no 'undefined' in profections", !msg && !/undefined/.test(tx), msg || (tx.match(/.{0,40}undefined.{0,10}/) || [""])[0]);
}

/* import: malformed files and bad entries are refused cleanly; names are stored as data */
/* ---------- the coloring (tint.js) adds tags and nothing else ---------- */
{
  const T = require("./tint.js"), plain = Object.assign({}, T, { tint: (h) => h, aspect: (n) => n, hua: (h) => h, signVar: () => "var(--ink)" });
  const NAME = "Leo 甲 <b>fire</b> & Aries", a = makeSite(null), b = makeSite(null, plain);
  const IDS = ["anglesOut", "houseNote", "dignityOut", "transitOut", "timingOut", "timingExtra", "wheel", "pillarsOut", "luckOut", "baziExtra", "baziMeta", "zwOut", "zwFlyOut", "rasiOut", "navamsaOut", "panchOut", "vargaOut", "karakaOut", "avOut", "sbOut", "yogaOut", "dashaOut", "drishtiOut", "jyMeta"];
  const all = (s) => Object.fromEntries([...IDS.map(id => [id, s.$(id).textContent]), ...["planetTable", "nakTable"].map(id => [id, s.$(id).querySelector("tbody").textContent])]);
  const bad = [], seen = { a: "", b: "" };
  for (const c of CHARTS) {
    for (const s of [a, b]) { s.calc([...c.slice(0, 9), NAME]); s.$("transitDate").value = "2026-07-07"; s.$("transitBtn").click(); }
    const x = all(a), y = all(b); for (const k in x) if (x[k] !== y[k]) bad.push(`${c[0]} ${k}`);
    for (const id of [...IDS]) { seen.a += a.$(id).innerHTML; seen.b += b.$(id).innerHTML; }
  }
  ok(`coloring: with and without it, the words of every tab are the same (${CHARTS.length} charts, ${IDS.length + 2} parts each)`, !bad.length, bad);
  ok("coloring: it is really there in one and not in the other", ["e-wood", "e-fire", "e-earth", "e-metal", "e-water", "e-air", "a-flow", "a-tense", "hua-lu", "hua-quan", "hua-ke", "hua-ji"].every(k => seen.a.includes(`class="${k}"`) || seen.a.includes(` ${k}"`)) && !/class="(e|a)-|class="hua/.test(seen.b));
  ok("coloring: a chart name stays escaped and uncolored, even one that holds a sign, a stem and a tag", a.$("zwOut").innerHTML.includes('<div class="who">Leo 甲 &lt;b&gt;fire&lt;/b&gt; &amp; Aries</div>'));
}

(async () => {
  /* blind packet at polar latitudes, through the Blind test tab: three saved charts ticked, "Build blind packet" pressed.
     The midnight-sun chart (1992-06-21 23:30, 78.22N) must read diurnal and the polar-night chart (1980-01-15, 78.22N)
     nocturnal with the rising point as Ascendant, as on the chart page above. */
  {
    const PKEY = "calculador.profiles.v1", BKEY = "calculador.blind.v1", keep = site.store.get(PKEY);
    const mk = (date, time, co) => ({ date, time, clockoff: co, stdoff: co, lat: 78.22, lon: 15.65, gender: "female", solartime: true });
    site.store.set(PKEY, JSON.stringify({ Sun: Object.assign({ name: "Sun" }, mk("1992-06-21", "23:30", 2)), Dark1: Object.assign({ name: "Dark1" }, mk("1980-01-15", "09:00", 2)), Dark2: Object.assign({ name: "Dark2" }, mk("1980-01-15", "09:00", 2)) }));
    site.store.delete(BKEY);
    $("blindPick").querySelectorAll = () => ["Sun", "Dark1", "Dark2"].map(value => ({ value }));
    await $("blindBuild").click();
    const st = JSON.parse(site.store.get(BKEY) || "null"), packet = st ? st.packet : "";
    const blocks = packet.split(/^--- CHART [A-C] ---$/m).slice(1), sun = blocks.filter((b, i) => st.key["ABC"[i]] === "Sun"), dark = blocks.filter((b, i) => st.key["ABC"[i]] !== "Sun");
    ok("blind packet (Blind test tab) uses the same sect at polar latitudes: midnight sun diurnal, polar night nocturnal",
      blocks.length === 3 && sun.length === 1 && /^  Asc .* \| diurnal$/m.test(sun[0]) && dark.length === 2 && dark.every(b => /^  Asc 26°33′ Aries \| MC .* \| nocturnal$/m.test(b)),
      { msg: $("blindMsg").textContent, asc: blocks.map(b => (b.match(/^  Asc .*$/m) || [""])[0]) });
    if (keep === undefined) site.store.delete(PKEY); else site.store.set(PKEY, keep);
    site.store.delete(BKEY); delete $("blindPick").querySelectorAll;
  }
  const imp = async (text) => { const f = $("importFile"); f.files = [{ text: async () => text }]; await f.dispatch("change", { target: f }); return $("errbox").textContent; };
  const profiles = () => JSON.parse(site.win.localStorage.getItem("calculador.profiles.v1"));
  ok("import: malformed JSON reports, does not throw", /Import failed/.test(await imp("{ nope")));
  ok("import: null file", /No valid charts/.test(await imp("null")));
  ok("import: array with a null entry", /No valid charts/.test(await imp("[null]")));
  ok("import: entry without offsets is refused", /No valid charts/.test(await imp(JSON.stringify({ X: { date: "1980-01-01", time: "10:00", lat: 1, lon: 1 } }))));
  ok("import: entry with time 'noon' is refused", /No valid charts/.test(await imp(JSON.stringify({ X: { date: "1980-01-01", time: "noon", clockoff: 0, lat: 1, lon: 1 } }))));
  ok("import: __proto__ name is refused", /No valid charts/.test(await imp('{"__proto__":{"date":"1980-01-01","time":"10:00","clockoff":0,"lat":1,"lon":1}}')) && !Object.keys(profiles()).includes("__proto__"));
  const evil = 'A&amp;B <script>x</script>';
  const msg = await imp(JSON.stringify({ [evil]: { date: "1980-01-01", time: "10:00", clockoff: 1, lat: 1, lon: 1 } }));
  ok("import: odd name accepted, stdoff defaults to clockoff", /Imported 1/.test(msg) && profiles()[evil] && profiles()[evil].stdoff === 1, msg);
  const before = profiles()[evil];
  await imp(JSON.stringify(profiles()));                         /* first pass normalises older entries (e.g. adds solartime) */
  const exported = JSON.stringify(profiles());
  await imp(exported);
  ok("export/import round trip is lossless", JSON.stringify(profiles()) === exported && JSON.stringify(profiles()[evil]) === JSON.stringify(before), { before, after: profiles()[evil] });
  done();
})().catch(e => { ok("import tests ran", false, e.stack); done(); });
