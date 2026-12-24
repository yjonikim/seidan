#!/usr/bin/env node
/* seidan elect.js — the election strike calendar: a year at a glance of when not to begin something, and
   what is left. Bad time is struck out, doubtful time is shaded, and the rest is the pool to search. It does
   not pick an election and knows nothing about the matter in hand, or about you (except with --natal).

   node elect.js [--from YYYY-MM-DD] [--to YYYY-MM-DD] [--tz ZONE] [--rules SET] [--set KEY=VALUE,...]
                 [--pool STRIPS] [--natal "DATE TIME CLOCK STD LAT LON male|female"] [--csv FILE] [--json FILE]
   node elect.js --find [--min HOURS] [--moon-to benefic [--moon-to-struck]] [--asc Leo,Libra] [--asc-ruler]
                 [--lat N --lon E] [--top N]   (and any of the above)
   node elect.js --help | --selftest

   The engine, and the definition of every rule with its accuracy, is in core-elect.js: read that header first.

   RANGE   --from, --to   whole local days, both included. Default: calendar year 2027; one of them alone runs
                          to the end, or from the start, of its own year. At most 10 years at a time.
           --tz           an IANA zone (default America/New_York, daylight saving followed) or a fixed offset (+5:30)
   RULES   --rules        common (default), strict, lenient, wide: the sets of the strike calendar page. Or a .json
                          file holding your own: an object of the keys below, or anything --json wrote
           --set          changes single keys on top of the set, e.g. --set station=shade,stationDays=5,orbOut=8
                          A rule takes off, shade, strike, or on (its usual mode). Keys, with the common defaults:
             planets      retro=strike   combust=strike combDeg=8.5 cazimi=on cazMin=17   beams=off beamsDeg=15
                          mal=strike orbIn=5 orbOut=1 wide=on wideDeg=8   debil=shade recep=on recepMal=on
                          station=off stationDays=3   encl=off enclDeg=30 enclBen=off   bounds=off boundsMode=mal|own
                          star=off starOrb=1 starAlgol starAlcyone starAntares starVindemiatrix starScheat
                          starUnukalhai=on   sup=off supIn=5 supOut=1 supConj=on supEncl=on supStrong=on
             the Moon     mVoid=strike voidBy=sign|orb|30   mBeams=strike mBeamsDeg=12   mHard=strike   mFall=shade
                          mDetr=off   mVia=off viaFrom=15 viaTo=15   mSlow=off mSlowSpeed=12.5
             both lights  mEcl=off eclDays=3 eclPen=on
             natal        nat=strike natIn=1 natOut=1   (only with --natal)
             the day      wakeFrom=8 wakeTo=24 clearH=8 cutH=4 partH=2 shadeInPool=on
           --help prints the same list with a line on each.
   POOL    --pool         which strips must be free: money (Moon, Venus, Jupiter: the default), writing (Moon,
                          Mercury), people (Moon, Venus), moon, all, or your own list, e.g. Moon,Venus,Mercury
   OUTPUT  text           per month: hours left on each strip, one letter per day, and the three longest windows of
                          the pool. Windows are printed rounded inward to the minute, so they are never too long.
                          A dot is an open day (clearH waking hours or more left). A slash is one with a hole in it:
                          as many hours left, but cutH waking hours or more struck. On the POOL row s is an open day
                          that is mostly shaded, and % one that is cut as well. Z and + need some of the cazimi, or of
                          the support, in waking hours. With --set shadeInPool=off shaded time is no pool: the POOL
                          row, the day counts and the windows then go by clear time alone, and s and % do not occur.
                          A day the zone skipped (Samoa, 2011-12-30) has no column; a date it had twice (Kwajalein,
                          1969-09-30) has one, with the waking hours of both rounds. A window that crosses into
                          another year names the years. An aspect that never became exact is not "separating": the
                          words are "moving away from ... without reaching it". The other letters are explained
                          under the calendar.
           --csv FILE     every stretch as a row. --json FILE: the same, plus the day letters, the exact events and
                          the raw measurements (positions and speeds) from which a page can redo every rule with
                          its own dials (skyOfTable and build in core-elect.js). FILE may be - for the screen.
   --find  lists concrete windows instead of months. A window is a stretch when no strip of the pool is struck;
           shaded ones are listed after clear ones (never, with --set shadeInPool=off). It may ask for
             --min HOURS   that many waking hours in one unbroken piece (default 1): an evening and the next
                           morning are not added up
             --moon-to     the Moon's next aspect, before she changes sign, is a conjunction, sextile or trine with
                           Venus or Jupiter (benefic = either; or name one), and that benefic is not itself struck
                           by the rules in force before the aspect is exact, whether or not it is in the pool
             --moon-to-struck   with --moon-to: list the ones with a struck benefic too
             --asc SIGNS   one of these signs rising at --lat --lon (default 40.74 -73.95)
             --asc-ruler   the ruler of the rising sign is not struck on its own strip under the rules in force
           Best first: clear before shaded, then the Moon applying to a benefic (one that is not struck, for at
           least --min), then the most waking time. A struck or shaded benefic is named as such on the Moon's line.
           Where unstruck time turns from clear to shaded it is listed as two windows, so that the clear part keeps
           its place at the top, and each says how it goes on ("continues shaded until ..."). Parts too short alone
           are listed together, as partly shaded, if they are long enough together. A window cut off by the range
           itself says so ("already open before these dates begin").
           The last two split windows at each change of rising sign and stop at 66° latitude.
   --natal adds a strip for one chart: Mars or Saturn, treated alike (no sect discount for Mars), in hard aspect
           to a natal planet, the Ascendant, the Midheaven or the Lot of Fortune. It counts in the pool. At the
           default 1° it strikes about a third of a typical year. The chart is only read: it is written nowhere but
           into a --json file you ask for.
   Bad input is one line on stderr and exit 1, as in the other commands. */
"use strict";
const fs = require("fs");
const { A } = require("./libs.js");
const CW = require("./core-west.js"), X = require("./extras.js"), CA = require("./cliargs.js"), E = require("./core-elect.js");

const MINUTE = 60e3, HOUR = 36e5, DAY = 864e5, PLACE = { lat: 40.74, lon: -73.95 };
const { stamp, fromTo } = E, MO = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const sum = (a) => a.reduce((x, y) => x + y, 0);

/* ---------- rules from the command line ---------- */
const DIAL = {}; for (const r of E.RULES) { if (!r.plain) DIAL[r.k] = { mode: r }; for (const d of r.dials) DIAL[d.k] = d; }
/* set one key on R; returns an error line, or nothing */
function turn(R, key, value, where) {
  const k = Object.keys(DIAL).find((x) => x.toLowerCase() === String(key).trim().toLowerCase()), v = String(value).trim().toLowerCase(), d = DIAL[k];
  const takes = (what) => `${where}: ${k} takes ${what}, not "${value}"`;
  if (!d) return `${where}: "${key}" is not a rule or a dial (node elect.js --help lists them)`;
  if (d.mode) { const words = k === "sup" ? ["off", "on", "mark"] : ["off", "on", "shade", "strike"]; if (!words.includes(v)) return takes(words.join(", ")); R[k] = v === "on" ? d.mode.on : v; return null; }
  if (d.yes) { if (!["on", "off", "yes", "no", "true", "false"].includes(v)) return takes("on or off"); R[k] = ["on", "yes", "true"].includes(v); return null; }
  if (d.pick) { if (!d.pick.includes(v)) return takes(d.pick.join(", ")); R[k] = v; return null; }
  const n = CA.num(v); if (!(n >= d.min && n <= d.max)) return takes(`a number from ${d.min} to ${d.max}`);
  R[k] = n; return null;
}
/* --rules and --set -> { R, name } or { error } */
function readRules(set, changes) {
  const R = { ...E.DEFAULTS }; let name;
  if (/\.json$/i.test(set)) {
    let own; try { own = JSON.parse(fs.readFileSync(set, "utf8")); } catch (e) { return { error: `--rules: cannot read rules from "${set}" (${e.code || "not valid JSON"})` }; }
    own = own && own.rules || own; if (!own || typeof own !== "object" || Array.isArray(own)) return { error: `--rules: "${set}" does not hold an object of rules` };
    for (const [k, v] of Object.entries(own)) { const bad = turn(R, k, v, "--rules"); if (bad) return { error: bad }; }
    name = `your set (${set})`;
  } else { const hit = E.SETS[String(set).toLowerCase()]; if (!hit || !Object.keys(E.SETS).includes(String(set).toLowerCase())) return { error: `--rules: "${set}" is not one of ${Object.keys(E.SETS).join(", ")}, or a .json file` }; Object.assign(R, hit.set); name = hit.name; }
  const done = [];
  if (changes !== undefined) for (const part of changes.split(",")) {
    const at = part.indexOf("="); if (at < 1) return { error: `--set: "${part.trim()}" is not KEY=VALUE, e.g. --set station=shade,orbOut=8` };
    const key = part.slice(0, at).trim(); if (done.some((x) => x.toLowerCase() === key.toLowerCase())) return { error: `--set: ${key} was given more than once` };
    const bad = turn(R, key, part.slice(at + 1), "--set"); if (bad) return { error: bad };
    done.push(key);
  }
  if (R.wakeTo <= R.wakeFrom) return { error: `--set: wakeTo (${R.wakeTo}) must be later than wakeFrom (${R.wakeFrom})` };
  return { R, name: name + (done.length ? `, with ${changes.split(",").map((x) => x.trim()).join(", ")}` : "") };
}
/* the rules in force, in the words of the strike calendar page */
function chips(R, natal) {
  const c = [], on = (k) => R[k] !== "off", md = (k) => R[k] === "shade" ? " (shades)" : "", stars = E.STARS.filter((n) => R["star" + n]);
  if (on("retro")) c.push("Retrograde" + md("retro")); if (on("station")) c.push(`Station ±${R.stationDays} days${md("station")}`);
  if (on("combust")) c.push(`Combust ${R.combDeg}°${md("combust")}`); if (on("beams")) c.push(`Beams ${R.beamsDeg}°${md("beams")}`); if (R.cazimi && (on("combust") || on("beams"))) c.push(`Cazimi ${R.cazMin}′ is good`);
  if (on("mal")) c.push(`Malefic aspects ${R.orbIn}° in, ${R.orbOut}° out${R.wide ? `, shaded to ${R.wideDeg}°` : ""}${md("mal")}`);
  if (on("debil")) c.push(`Detriment and fall${md("debil")}${R.recep ? ", reception clears" : ""}`); if (on("encl")) c.push(`Enclosure ${R.enclDeg}°${md("encl")}`);
  if (on("bounds")) c.push((R.boundsMode === "own" ? "Not in own bounds" : "Malefic bounds") + md("bounds")); if (on("star")) c.push(`Fixed stars ${R.starOrb}° (${stars.join(", ") || "none"})${md("star")}`);
  if (on("mVoid")) c.push(`Void Moon${R.voidBy === "sign" ? "" : R.voidBy === "orb" ? " by orb" : " by 30°"}${md("mVoid")}`); if (on("mBeams")) c.push(`Moon beams ${R.mBeamsDeg}°${md("mBeams")}`); if (on("mHard")) c.push("Moon to malefic" + md("mHard"));
  if (on("mFall")) c.push("Scorpio" + md("mFall")); if (on("mDetr")) c.push("Capricorn" + md("mDetr")); if (on("mVia")) c.push("Via combusta" + md("mVia")); if (on("mSlow")) c.push(`Slow Moon under ${R.mSlowSpeed}°${md("mSlow")}`);
  if (on("mEcl")) c.push(`Eclipses ±${R.eclDays} days${R.eclPen ? "" : ", not penumbral"}${md("mEcl")}`); if (natal && on("nat")) c.push(`Natal points ${R.natIn}° in, ${R.natOut}° out${md("nat")}`);
  if (on("sup")) c.push(`Supported marks ${R.supIn}° in, ${R.supOut}° out`); c.push(`Waking ${R.wakeFrom} to ${R.wakeTo}`); return c;
}

/* ---------- text ---------- */
/* c: { res, z, pool, dayList, natal, name, from, to } throughout */
const inward = (w) => [Math.ceil(w.start / MINUTE) * MINUTE, Math.floor(w.end / MINUTE) * MINUTE];
/* "2 h 31 m"; from ten hours up whole hours, from two days up days and hours */
const span = (ms) => { const m = Math.floor(ms / MINUTE), h = Math.floor(m / 60); return h >= 48 ? `${Math.floor(h / 24)} d${h % 24 ? ` ${h % 24} h` : ""}` : h >= 10 ? `${h} h` : h ? `${h} h${m % 60 ? ` ${m % 60} m` : ""}` : `${m} m`; };
const hours = (ms) => `${Math.floor(ms / HOUR + 1e-6)} h`, awake = (ms) => (ms >= 10 * HOUR ? hours(ms) : span(ms)) + " awake";
/* what keeps an hour out of the pool: a strike, and shade too when shaded time does not count */
const barred = (R) => R.shadeInPool ? "struck" : "struck or shaded";
const moonSigns = (c, a, b) => { const s = [...new Set(c.res.next.filter((x) => x.end > a && x.start < b).map((x) => CW.SIGNS[x.sign]))]; return s.length > 2 ? "" : `Moon in ${s.join(", then ")}`; };
const marks = (c, strips, kinds, a, b) => [...new Set(strips.flatMap((s) => c.res.strips[s].filter((x) => kinds.includes(x.kind) && x.end > a && x.start < b).map((x) => (s === "Natal" ? "" : s + " ") + x.what)))];
/* the lines under a window: why it is shaded, and what is good about it */
function because(c, strips, w, a, b) {
  const L = [], shade = w.tier ? marks(c, strips, ["shade"], a, b) : [], good = marks(c, strips, ["good"], a, b);
  if (shade.length) L.push("shaded: " + shade.join("; ")); if (good.length) L.push("good: " + good.join("; ")); return L;
}
function head(c, what) {
  const z = c.z, L = [`elect · ${what} · ${c.from} to ${c.to} · times in ${z.name.replace(/_/g, " ")}`, `Rules: ${c.name}`];
  let line = " ";                                                                         /* the rules in force, wrapped */
  for (const x of chips(c.res.rules, c.natal)) { if (line.length + x.length > 112) { L.push(line); line = " "; } line += (line.length > 1 ? " · " : " ") + x; } L.push(line);
  if (c.natal) L.push(`Natal strip: Lot of Fortune at ${X.fmtSignDegMin(c.natal.find((p) => p.name === "Lot of Fortune").lon)}. Mars and Saturn count alike.`);
  return L;
}
function toText(c) {
  const { res, z, pool, dayList } = c, R = res.rules, names = Object.keys(res.strips), L = head(c, "election strike calendar"), year = [];
  /* the kinds of pool day that get a column of their own. With shaded time out of the pool there are no shaded ones */
  const KINDS = [["open", "."], ["cut", "/"], ...(R.shadeInPool ? [["shaded", "s"], ["both", "%"]] : []), ["part", "P"]];
  L.push(`Pool: ${pool.join(", ")} (marked *). It is what is left when none of them is ${barred(R)}.`, "");
  const row = (a, b, d, e, f) => a.padEnd(10) + b.padStart(8) + d.padStart(8) + e.padStart(8) + "   " + f;
  for (let i = 0; i < dayList.length;) {
    let j = i; const key = dayList[i].date.slice(0, 7); while (j < dayList.length && dayList[j].date.startsWith(key)) j++;
    const D = dayList.slice(i, j), before = E.daysBefore(z, D[0].date), lead = " ".repeat(before.length), title = `${MO[+key.slice(5) - 1]} ${key.slice(0, 4)}`, cols = [...before, ...D.map((d) => +d.date.slice(8))]; i = j;
    const ten = (n) => Math.floor(n / 10), tens = cols.map((n, k) => ten(n) > ten(cols[k - 1] || 0) ? ten(n) : " ").join(""), ones = cols.map((n) => n % 10).join("");
    L.push((title.toUpperCase().padEnd(37) + tens).trimEnd(), row("", "clear", "awake", "shaded", ones));
    const total = (s, ...k) => sum(D.map((d) => sum(k.map((x) => d.strips[s][x]))));
    for (const s of [...names, "Pool"]) L.push(row(s === "Pool" ? "POOL" : s + (pool.includes(s) ? " *" : ""), hours(total(s, "clear", "clearNight")), hours(total(s, "clear")), hours(total(s, "shaded", "shadedNight")),
      lead + D.map((d) => { const x = d.strips[s]; return x.code === "." && x.supported ? "+" : x.code; }).join("")).trimEnd());
    const a = D[0].start, b = D[D.length - 1].end, codes = D.map((d) => d.strips.Pool.code), n = (x) => codes.filter((y) => y === x).length;
    const W = E.pieces(res, pool).filter((x) => x.end > a && x.start < b).map((x) => ({ ...x, start: Math.max(x.start, a), end: Math.min(x.end, b), more: [x.start < a || x.start <= res.from, x.end > b || x.end >= res.to] }))
      .map((x) => ({ ...x, awake: E.awake(D, x.start, x.end) })).sort((p, q) => p.tier - q.tier || q.awake - p.awake || p.start - q.start).filter((x) => E.awakePiece(D, x.start, x.end) >= Math.min(1, R.partH) * HOUR);
    if (!W.length) L.push("  Nothing left in the pool for an hour or more of waking time.");
    else { L.push(`  Longest in the pool${W.length > 3 ? ` (of ${W.length})` : ""}:`);
      for (const w of W.slice(0, 3)) { const [s, e] = inward(w);
        L.push(`    ${[fromTo(z, s, e) + (w.more[0] ? ", open since before" : "") + (w.more[1] ? ", and on" : ""), awake(w.awake), [E.tierName(w), ...E.joins(z, w)].join(", "), moonSigns(c, s, e)].filter(Boolean).join(" · ")}`); } }
    L.push(""); year.push([title, hours(total("Pool", "clear", "clearNight")), hours(total("Pool", "clear")), hours(total("Pool", "shaded", "shadedNight")), ...KINDS.map(([, x]) => n(x)), W.length && !W[0].tier ? `${awake(W[0].awake)}, from ${stamp(z, inward(W[0])[0])}` : "none"]);
  }
  const line = (r) => r[0].padEnd(16) + r.slice(1, -1).map((x) => String(x).padStart(8)).join("") + "   " + r[r.length - 1];
  L.push("THE POOL, MONTH BY MONTH", `${"".padEnd(16)}${"hours".padStart(16)}${"days".padStart(29)}`, line(["", "clear", "awake", "shaded", ...KINDS.map(([x]) => x), "longest clear window"]), ...year.map(line));
  const t = (k) => dayList.filter((d) => d.strips.Pool.code === k).length, H = (...k) => hours(sum(dayList.map((d) => sum(k.map((x) => d.strips.Pool[x])))));
  L.push(line(["All", H("clear", "clearNight"), H("clear"), H("shaded", "shadedNight"), ...KINDS.map(([, x]) => t(x)), ""]).trimEnd(), "", ...legend(res));
  return L.join("\n");
}
function legend(res) {
  const R = res.rules, letters = (of) => E.RULES.filter((r) => r.code && r.code !== "+" && of.includes(r.of) && R[r.k] !== "off").map((r) => `${r.code} ${r.name.toLowerCase().replace("mars", "Mars").replace("saturn", "Saturn").replace("moon", "Moon").replace("scorpio", "Scorpio").replace("capricorn", "Capricorn").replace("sun", "Sun")}`);
  const cuts = R.cutH < 24 && R.cutH <= R.wakeTo - R.wakeFrom, L = [`Letters: . open, ${R.clearH} waking hours or more left${R.sup !== "off" ? " (+ and supported in waking hours)" : ""}${cuts ? ` · / open but cut: ${R.cutH} waking hours or more of it struck` : ""}`,
    `  small letter: open but mostly shaded${cuts ? ", whatever is struck besides" : ""} · P part, ${R.partH} h or more · N only overnight`,
    `  planets: ${[...letters(["planets"]), ...(R.cazimi ? ["Z a cazimi in its waking hours"] : [])].join(" · ")}`, `  Moon: ${letters(["Moon", "Moon and Sun"]).join(" · ")}${R.mEcl !== "off" ? " (the Sun too)" : ""}`];
  if (res.strips.Natal) L.push(`  Natal: ${letters(["natal points"]).join("") || "off"}`);
  L.push(R.shadeInPool ? `  POOL: s mostly shaded${cuts ? " · % both: mostly shaded, and cut" : ""} · - nothing worth having left`
    : `  POOL: only clear time counts (shadeInPool=off)${cuts ? `: / is ${R.cutH} waking hours or more struck or shaded` : ""} · - nothing worth having left`);
  return L.concat(`  Hours: clear in all, clear while awake, shaded in all${R.shadeInPool ? "" : " (shaded time is not in the pool)"}.`);
}
/* which strip of the pool is in the way most */
function inTheWay(c) {
  const { from, to, strips, rules } = c.res, [s, x] = c.pool.map((p) => [p, sum(E.tiers(strips[p], from, to).filter((t) => t.tier > (rules.shadeInPool ? 1 : 0)).map((t) => t.end - t.start)) / (to - from)]).sort((a, b) => b[1] - a[1])[0];
  return `Of the pool, ${s === "Moon" || s === "Sun" ? "the " : ""}${s === "Natal" ? "the natal strip" : s} is ${barred(rules)} most: ${Math.round(x * 100)}% of the time.`;
}
/* the windows for o (see find in core-elect.js), and how many more there would be if a struck benefic counted -> [found, { ...o, leftOut }] */
function search(c, o) {
  const ask = { ...o, pool: c.pool, dayList: c.dayList }, found = E.find(c.res, c.sky, ask);
  return [found, { ...o, leftOut: o.moonTo && !o.moonToStruck ? E.find(c.res, c.sky, { ...ask, moonToStruck: true }).filter((w) => !w.toBenefic).length : 0 }];
}
function toFindText(c, found, o) {
  const { z } = c, L = head(c, "windows"), no = barred(c.res.rules), asked = [`${c.pool.join(", ")} not ${no}`, `${o.min} h or more awake in one piece`];
  if (o.moonTo) asked.push(`Moon applying to ${o.moonTo.join(" or ")}, ${o.moonToStruck ? "struck or not" : "itself not struck"}`);
  if (o.asc) asked.push(`${o.asc.map((s) => CW.SIGNS[s]).join(" or ")} rising`); if (o.ascRuler) asked.push(`ruler of the Ascendant not ${no}`);
  if (o.asc || o.ascRuler) asked.push(`at ${o.place.lat}, ${o.place.lon}`);
  L.push(`Asked: ${asked.join(" · ")}`, found.length ? `${found.length} window${found.length === 1 ? "" : "s"}${found.length > o.top ? `, best ${o.top}` : ", best first"} (clear, then Moon to a benefic that is not struck, then waking time)` : `No window fits. ${inTheWay(c)}`);
  if (o.leftOut) L.push(`${o.leftOut}${found.length ? " more" : ""} would fit, but the benefic is itself struck (--moon-to-struck lists ${o.leftOut === 1 ? "it" : "them"} too)`); L.push("");
  found.slice(0, o.top).forEach((w, i) => { const [s, e] = inward(w), years = c.from.slice(0, 4) !== c.to.slice(0, 4);
    L.push(`${String(i + 1).padStart(3)}  ${fromTo(z, s, e, years)} · ${span(e - s)}${w.awake < e - s ? `, ${awake(w.awake)}` : ""} · ${E.tierName(w)}${w.asc != null ? ` · ${CW.SIGNS[w.asc]} rising, ruler ${w.ruler}` : ""}`);
    for (const x of [...E.joins(z, w), ...E.beyond(c.res, w), E.moonLine(c.res, z, s, e), ...because(c, [...new Set([...c.pool, ...(o.ascRuler ? [w.ruler] : [])])], w, s, e)]) if (x) L.push("     " + x); });
  return L.join("\n");
}

/* ---------- csv and json ---------- */
const utc = (t) => new Date(Math.round(t / 1000) * 1000).toISOString().replace(".000Z", "Z");
const cell = (s) => /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
function toCsv(c) {
  const at = (t) => { const s = Math.round(t / 1000) * 1000; return c.z.wall(s).toISOString().slice(0, 19).replace("T", " "); }, L = ["strip,kind,rule,letter,start_utc,end_utc,start_local,end_local,hours,began_before,runs_past,what"];
  for (const s in c.res.strips) for (const x of c.res.strips[s]) L.push([s, x.kind, x.rule, x.code, utc(x.start), utc(x.end), at(x.start), at(x.end), ((x.end - x.start) / HOUR).toFixed(2), x.open[0] ? "yes" : "", x.open[1] ? "yes" : "", cell(x.what)].join(","));
  return L.join("\n") + "\n";
}
function toJson(c, sky) {
  const { res, z, pool, dayList } = c, hr = (ms) => Math.round(ms / HOUR * 100) / 100, keys = [...Object.keys(res.strips), "Pool"], by = (f) => Object.fromEntries(keys.map((s) => [s, f(s)]));
  const when = (list) => list.map((e) => ({ ...e, t: utc(e.t) })), T = E.tableOf(sky, res.from, res.to);
  const out = {
    tool: "seidan elect.js", version: 1, note: "Times are UTC. kind: strike, shade, good (a mark), note (changes nothing). open: [began before the range, runs past it]. sky: raw positions; feed it to skyOfTable in core-elect.js and call build again with other rules.",
    range: { from: c.from, to: c.to, start: utc(res.from), end: utc(res.to), tz: z.name }, ruleSet: c.name, rules: res.rules, pool, ...(c.natal ? { natal: c.natal } : {}),
    strips: Object.fromEntries(Object.entries(res.strips).map(([s, list]) => [s, list.map((x) => ({ start: utc(x.start), end: utc(x.end), rule: x.rule, kind: x.kind, what: x.what, ...(x.open[0] || x.open[1] ? { open: x.open } : {}) }))])),
    poolTime: E.poolTiers(res, pool).map((x) => ({ start: utc(x.start), end: utc(x.end), state: ["clear", "shaded", "struck"][x.tier] })),
    days: { dates: dayList.map((d) => d.date), letters: by((s) => dayList.map((d) => d.strips[s].code).join("")), clearAwake: by((s) => dayList.map((d) => hr(d.strips[s].clear))), shadedAwake: by((s) => dayList.map((d) => hr(d.strips[s].shaded))), clearNight: by((s) => dayList.map((d) => hr(d.strips[s].clearNight))) },
    moonNext: res.next.map((x) => ({ start: utc(x.start), end: utc(x.end), sign: CW.SIGNS[x.sign], ...(x.body ? { body: x.body, aspect: E.ASPECT[x.angle] } : { void: true }) })),
    events: { signs: when(res.events.signs).map((e) => ({ ...e, sign: CW.SIGNS[e.sign] })), stations: when(res.events.stations), malefic: when(res.events.malefic), sun: when(res.events.sun), moon: when(res.events.moon), eclipses: when(res.events.eclipses) },
    sky: { ...T, start: utc(T.start), end: utc(T.end), eclipses: when(T.eclipses) },
  };
  return JSON.stringify(out) + "\n";
}

/* one whole run. o: { from, to ("YYYY-MM-DD"), z (zone), rules, name, pool, natal (points or null) } -> c, plus sky */
function run(o) {
  const ymd = (s) => s.split("-").map(Number), [y, m, d] = ymd(o.to), sky = E.skyOf(A), res = E.build({ sky, from: o.z.at(...ymd(o.from)), to: o.z.at(y, m, d + 1), rules: o.rules, natal: o.natal });
  return { ...o, sky, res, dayList: E.days(res, o.z, o.pool) };
}

/* ---------- selftest ---------- */
function selftest() {
  const NY = E.zone("America/New_York"), near = (t, iso, sec) => Math.abs(t - Date.parse(iso)) <= sec * 1000, checks = [], ok = (name, pass) => checks.push([name, !!pass]);
  const c = run({ from: "2027-01-01", to: "2027-12-31", z: NY, rules: { ...E.DEFAULTS }, name: "Common defaults", pool: E.PURPOSES.money, natal: null }), { res } = c, S = res.strips, ev = res.events;
  /* instants from Swiss Ephemeris (tests-elect.js holds the full comparison) */
  ok("Mars turns retrograde 2027-01-10 12:59 UTC", near(ev.stations.find((x) => x.body === "Mars").t, "2027-01-10T12:59:27Z", 300));
  ok("Venus at cazimi from 2027-08-10 23:43 to 08-13 00:59 UTC", S.Venus.some((x) => x.rule === "cazimi" && near(x.start, "2027-08-10T23:43:06Z", 300) && near(x.end, "2027-08-13T00:58:46Z", 300)));
  ok("Saturn conjoins the Sun 2027-04-07 17:18 UTC", near(ev.sun.find((x) => x.body === "Saturn").t, "2027-04-07T17:18:18Z", 420));
  ok("solar eclipses on 2027-02-06 and 2027-08-02", ["2027-02-06T15:59:40Z", "2027-08-02T10:06:39Z"].every((t) => ev.eclipses.some((e) => e.body === "Sun" && near(e.t, t, 60))));
  ok("combustion stops where cazimi starts, to the instant", S.Mercury.filter((x) => x.rule === "cazimi").every((x) => S.Mercury.some((y) => y.rule === "combust" && y.start === x.end)));
  ok("every void stretch ends as the Moon changes sign", S.Moon.filter((x) => x.rule === "mVoid" && !x.open[1]).every((x) => ev.signs.some((e) => e.body === "Moon" && e.t === x.end)));
  ok("applying and separating meet at the exact aspect", S.Venus.filter((x) => /^applying to/.test(x.what) && x.kind === "strike").every((x) => ev.malefic.some((e) => e.body === "Venus" && Math.abs(e.t - x.end) < 100)));
  ok("the hours of every strip add up to the year", Object.values(S).every((list) => Math.abs(sum(E.tiers(list, res.from, res.to).map((x) => x.end - x.start)) - 365 * DAY) < 1));
  const wide = E.build({ sky: c.sky, from: res.from, to: res.to, rules: { ...E.DEFAULTS, ...E.SETS.wide.set } }), struck = (r, s) => sum(E.tiers(r.strips[s], r.from, r.to).filter((x) => x.tier === 2).map((x) => x.end - x.start));
  ok("8° both ways strikes more of Venus than 5° in and 1° out", struck(wide, "Venus") > struck(res, "Venus"));
  const again = E.build({ sky: E.skyOfTable(JSON.parse(toJson(c, c.sky)).sky), from: res.from, to: res.to, rules: res.rules });
  ok("the measurements in --json give every edge back within a minute", Object.keys(S).every((s) => again.strips[s].length === S[s].length && again.strips[s].every((x, i) => x.what === S[s][i].what && Math.abs(x.start - S[s][i].start) < MINUTE && Math.abs(x.end - S[s][i].end) < MINUTE)));
  ok("csv has a line for every stretch and a header", toCsv(c).trim().split("\n").length === sum(Object.values(S).map((x) => x.length)) + 1);
  ok("clocks: 2027-03-14 has 23 hours in New York and 2027-11-07 has 25", ["2027-03-14", "2027-11-07"].map((d) => c.dayList.find((x) => x.date === d)).map((d) => (d.end - d.start) / HOUR).join() === "23,25");
  ok("a skipped midnight starts the day when the clocks jump (São Paulo, 2017-10-15)", E.zone("America/Sao_Paulo").at(2017, 10, 15) === Date.parse("2017-10-15T03:00:00Z"));
  const f = { pool: ["Moon", "Mercury"], min: 1, moonTo: E.BENEFICS, asc: [4], ascRuler: true, place: PLACE, dayList: c.dayList }, W = E.find(res, c.sky, f), mid = (w) => (w.start + w.end) / 2;
  ok(`finder: Leo rises in the middle of each of its ${W.length} windows`, W.length > 5 && W.every((w) => Math.floor(E.risingLon(c.sky, mid(w), PLACE) / 30) === 4));
  ok("finder: nothing struck, an hour awake, Moon heading for Venus or Jupiter", W.every((w) => w.awake >= HOUR && ["Moon", "Mercury", "Sun"].every((s) => !S[s].some((x) => x.kind === "strike" && E.overlap(x.start, x.end, w.start, w.end) > 0)) && res.next.some((x) => E.BENEFICS.includes(x.body) && x.start <= mid(w) && x.end > mid(w))));
  const made = { date: "2001-02-03", time: "04:05", clockoff: 0, stdoff: 0, lat: 10, lon: 20, gender: "female" }, natal = E.natalPoints(A, made), n = E.build({ sky: c.sky, from: res.from, to: res.to, natal });
  ok("natal: Fortune of an invented chart is 9°04′ Libra, as chart.js prints it", X.fmtSignDegMin(natal.find((p) => p.name === "Lot of Fortune").lon) === "9°04′ Libra");
  ok("natal: Mars and Saturn both strike, and only the Natal strip changes", ["Mars", "Saturn"].every((m) => n.strips.Natal.some((x) => x.kind === "strike" && x.what.startsWith(m))) && JSON.stringify({ ...n.strips, Natal: 0 }) === JSON.stringify({ ...S, Natal: 0 }));
  /* the findings of REVIEW-ELECT.md, one line each; tests-elect.js goes through whole years for them */
  const ask = (x) => E.find(res, c.sky, { pool: ["Moon"], min: 1, dayList: c.dayList, ...x }), hit = (w) => w.moonTo.some((b) => S[b.body].some((x) => x.kind === "strike" && x.start < b.end && x.end > Math.max(w.start, b.start))), say = (w) => E.moonLine(res, NY, w.start, w.end);
  const plain = ask({ moonTo: E.BENEFICS }), any = ask({ moonTo: E.BENEFICS, moonToStruck: true }), three = ask({ pool: E.PURPOSES.money, min: 3 });
  ok("F1: --moon-to offers no benefic that is struck; --moon-to-struck does, and says what strikes it", plain.length > 50 && !plain.some(hit) && any.some(hit) && any.filter(hit).every((w) => /, but (Venus|Jupiter) is (?!shaded: )/.test(say(w))));
  ok("F2: three waking hours are three hours of one day, not an evening and the next morning", three.length > 50 && three.every((w) => c.dayList.some((d) => E.overlap(w.start, w.end, ...d.wake) >= 3 * HOUR)));
  ok("F3: two windows that touch both say so", three.some((w) => w.after.length) && three.every((w) => three.every((v) => v.start !== w.end || (/^continues /.test(E.joins(NY, w).join()) && /^follows /.test(E.joins(NY, v).join())))));
  const struckH = (d) => (d.wake[1] - d.wake[0] - d.strips.Moon.clear - d.strips.Moon.shaded) / HOUR, day = (d) => c.dayList.find((x) => x.date === d);
  ok("F4: a dot has under 4 waking hours struck, a slash 4 or more", c.dayList.every((d) => d.strips.Moon.code !== "." || struckH(d) < 4) && c.dayList.filter((d) => d.strips.Moon.code === "/").length > 20 && c.dayList.every((d) => d.strips.Moon.code !== "/" || struckH(d) >= 4));
  ok("F5: a cazimi that ends before eight in the morning makes no Z (Mercury, 2027-12-12), one in the daytime does", day("2027-12-12").strips.Mercury.code !== "Z" && day("2027-12-11").strips.Mercury.code === "Z");
  ok("F6: Jupiter and Mars turn from each other on 2027-03-28 before they meet, so nothing separates", S.Jupiter.some((x) => x.what.startsWith("moving away from conjunction with Mars without reaching it")) && !S.Jupiter.some((x) => x.what.startsWith("separating from conjunction with Mars")));
  const apia = run({ from: "2011-12-01", to: "2011-12-31", z: E.zone("Pacific/Apia"), rules: { ...E.DEFAULTS }, name: "Common defaults", pool: E.PURPOSES.money, natal: null }), rows = toText(apia).split("\n").filter((l) => /^(Moon|POOL) /.test(l));
  ok("F7: December 2011 in Samoa, which skipped the 30th, has thirty days and thirty columns", apia.dayList.length === 30 && rows.every((l) => l.slice(37).length === 30));
  /* and those of REVIEW-ELECT-2.md that the engine had a part in */
  const bare = run({ from: "2027-01-01", to: "2027-12-31", z: NY, rules: { ...E.DEFAULTS, shadeInPool: false }, name: "x", pool: E.PURPOSES.money, natal: null }), pools = bare.dayList.map((d) => d.strips.Pool), left = (x) => x.clear / HOUR;
  ok("R1: with shadeInPool=off every open pool day has 8 clear waking hours, a part day 2, and none is lettered as shaded", pools.every((x) => (left(x) >= 8) === (x.code === "." || x.code === "/") && (left(x) >= 2 && left(x) < 8) === (x.code === "P") && !/[s%]/.test(x.code)) && pools.some((x) => x.code === "."));
  ok("a shaded pool day with 4 waking hours or more struck is %, not s", c.dayList.every((d) => { const x = d.strips.Pool; return x.code === "s" ? x.struck < 4 * HOUR : x.code !== "%" || x.struck >= 4 * HOUR; }) && c.dayList.some((d) => d.strips.Pool.code === "%"));
  const twice = E.days({ from: E.zone("Pacific/Kwajalein").at(1969, 9, 29), to: E.zone("Pacific/Kwajalein").at(1969, 10, 2), strips: {}, rules: E.DEFAULTS }, E.zone("Pacific/Kwajalein"), []);
  ok("R10: 1969-09-30, which Kwajalein had twice, is 47 hours with 32 waking ones, and no 16 of them run into the next", twice.length === 3 && (twice[1].end - twice[1].start) / HOUR === 47 && twice[1].strips.Pool.clear === 32 * HOUR && E.awakePiece(twice, twice[1].start, twice[1].end) === 16 * HOUR);
  ok("R10: a window from one year into another names both", fromTo(NY, Date.parse("2027-12-30T15:00:00Z"), Date.parse("2028-01-01T05:00:00Z")) === "Thu Dec 30 2027 10:00 to Sat Jan 1 2028 00:00" && fromTo(NY, res.from, res.from + HOUR) === "Fri Jan 1 00:00 to 01:00");
  let bad = 0; for (const [name, pass] of checks) { console.log(`${pass ? "ok  " : "FAIL"} ${name}`); if (!pass) bad++; }
  console.log(`${checks.length - bad}/${checks.length} checks pass`);
  process.exitCode = bad ? 1 : 0;
}

/* ---------- CLI ---------- */
const USAGE = `usage: node elect.js [--from YYYY-MM-DD] [--to YYYY-MM-DD] [--tz America/New_York | -5] [--rules common|strict|lenient|wide|FILE.json]
       [--set KEY=VALUE,...] [--pool money|writing|people|moon|all|Moon,Venus,...] [--natal "DATE TIME CLOCK STD LAT LON male|female"]
       [--csv FILE|-] [--json FILE|-]
       [--find [--min HOURS] [--moon-to benefic|Venus|Jupiter [--moon-to-struck]] [--asc Leo,Libra] [--asc-ruler] [--lat N --lon E] [--top N]]
   |   node elect.js --help   |   node elect.js --selftest`;
const NEEDS = {
  "--from": "--from needs a date, e.g. --from 2027-03-01", "--to": "--to needs a date, e.g. --to 2027-05-31",
  "--tz": "--tz needs a zone or an offset from -12 to +14, e.g. --tz America/New_York or --tz +5:30",
  "--rules": "--rules takes common, strict, lenient, wide, or a .json file", "--set": "--set needs KEY=VALUE pairs, e.g. --set station=shade,orbOut=8",
  "--pool": "--pool takes money, writing, people, moon, all, or a list, e.g. --pool Moon,Venus,Mercury",
  "--natal": '--natal needs seven fields in quotes, as chart.js takes them, e.g. --natal "2000-01-01 12:00 +0 +0 51.5 0 female"',
  "--csv": "--csv needs a file name, or - for the screen", "--json": "--json needs a file name, or - for the screen",
  "--min": "--min needs hours from 0.1 to 1000, e.g. --min 2", "--moon-to": "--moon-to takes benefic, Venus or Jupiter",
  "--asc": "--asc needs rising signs, e.g. --asc Leo,Libra", "--lat": "--lat needs degrees from -66 to 66, north positive", "--lon": "--lon needs degrees from -180 to 180, east positive",
  "--top": "--top needs a whole number from 1 to 1000, e.g. --top 20",
};
function help() {
  const D = E.DEFAULTS, val = (v) => v === true ? "on" : v === false ? "off" : String(v), L = [USAGE, "", "Rules and dials for --set, with the common defaults. A rule takes off, shade, strike, or on (its usual mode; shown in brackets)."];
  for (const of of ["planets", "Moon", "Moon and Sun", "natal points", "days"]) { L.push("", { planets: "PLANETS (and the Sun, where it can apply)", Moon: "THE MOON", "Moon and Sun": "THE MOON AND THE SUN", "natal points": "THE NATAL STRIP (with --natal)", days: "THE DAY" }[of]);
    for (const r of E.RULES.filter((x) => x.of === of)) { L.push(r.plain ? `  ${r.name}` : `  ${`${r.k}=${D[r.k]}`.padEnd(24)}${r.code}  ${r.name} (${r.on})`);
      for (const d of r.dials) L.push(`    ${`${d.k}=${val(D[d.k])}`.padEnd(22)}   ${d.help}${d.yes ? "" : d.pick ? ` (${d.pick.join(", ")})` : ` (${d.min} to ${d.max}${d.unit})`}`); } }
  L.push("", "SETS"); for (const k in E.SETS) L.push(`  ${k.padEnd(9)} ${E.SETS[k].name}${Object.keys(E.SETS[k].set).length ? ": " + Object.entries(E.SETS[k].set).map(([a, b]) => `${a}=${val(b)}`).join(" ") : ""}`);
  L.push("", "THE CALENDAR", "  .  open: clearH waking hours or more left. /  open but cut: as many left, yet cutH waking hours or more struck (cutH=24: never marked)",
    "  s  (POOL) open, but mostly shaded. %  the same, and cut as well: cutH waking hours or more struck",
    "  Z  a cazimi, if some of it falls in waking hours; otherwise the day has the letter it would have without. + needs its support in waking hours too",
    "  shadeInPool=off: shaded time is no pool, so the POOL row, the day counts and the windows go by clear time alone; no day is s or %,",
    "  and / counts shaded hours with the struck ones. The other rows stay as they are: they say how each body stands",
    "  A day the zone skipped whole has no column; a date it had twice has one, with the waking hours of both rounds. A window from one year",
    "  into another names the years. An aspect that never became exact reads \"moving away from ... without reaching it\".",
    "", "THE WINDOWS OF --find", "  --min            that many waking hours in one unbroken piece; an evening and the next morning are not added up",
    "  --moon-to        the Moon's next aspect is a conjunction, sextile or trine with Venus or Jupiter, and nothing strikes that benefic", "                   before the aspect is exact, whether or not it is in the pool. Only shaded is enough, and is said",
    "  --moon-to-struck lists the ones with a struck benefic too, and says what strikes it", "  Unstruck time that turns from clear to shaded is two windows, each saying how it goes on; parts too short alone are listed",
    "  together as partly shaded when they are long enough together. A window the range itself cuts off says that it began before or goes on.",
    "", "What each rule means exactly is in the header of core-elect.js; ranges, pool, output and --find in the header of elect.js."); return L.join("\n");
}
function main() {
  const fail = (m) => { console.error(m); process.exit(1); };
  const pa = CA.parseArgv(process.argv.slice(2), { valued: NEEDS, bool: ["--find", "--moon-to-struck", "--asc-ruler", "--help", "--selftest"] }, "elect.js");
  if (pa.error) fail(pa.error.replace("with no arguments", "--help"));
  const opt = pa.opt, has = (k) => k in opt;
  if (pa.pos.length) fail(`Unexpected argument "${pa.pos[0]}" (run node elect.js --help for usage)`);
  if (has("--help")) return console.log(help());
  if (has("--selftest")) return selftest();
  for (const k of ["--min", "--moon-to", "--moon-to-struck", "--asc", "--asc-ruler", "--lat", "--lon", "--top"]) if (has(k) && !has("--find")) fail(`${k} only applies to --find`);
  if (has("--moon-to-struck") && !has("--moon-to")) fail("--moon-to-struck only applies to --moon-to");
  for (const k of ["--from", "--to"]) if (has(k) && !CA.parseYmd(opt[k])) fail(CA.dateErr(opt[k], k));
  const from = opt["--from"] || (has("--to") ? `${opt["--to"].slice(0, 4)}-01-01` : "2027-01-01"), to = opt["--to"] || `${from.slice(0, 4)}-12-31`;
  if (to < from) fail("--to is before --from"); if (Date.parse(to) - Date.parse(from) > 3653 * DAY) fail("span too long: at most 10 years per run");
  let z = null; const tz = has("--tz") ? opt["--tz"] : "America/New_York", off = CA.parseOffset(tz);
  if (isNaN(off)) { try { z = E.zone(tz); } catch (e) { /* not a zone this system knows */ } } else if (CA.okOffset(off)) z = E.zone(off);
  if (!z) fail(`--tz: "${tz}" is not a time zone name like America/New_York, or an offset from -12 to +14`);
  const day = (s, n) => { const [y, m, d] = s.split("-").map(Number); return z.at(y, m, d + n); }; if (day(from, 0) >= day(to, 1)) fail(`${from} does not exist in ${z.name}: the clocks skipped that day`);
  const rr = readRules(has("--rules") ? opt["--rules"] : "common", opt["--set"]); if (rr.error) fail(rr.error);
  const list = (k, allowed, what, pick) => [...new Set(opt[k].split(",").map((s) => { const hit = allowed.find((x) => pick(x, s.trim().toLowerCase())); if (hit === undefined) fail(`${k}: "${s.trim()}" is not ${what}`); return hit; }))];
  const same = (x, s) => x.toLowerCase() === s, group = has("--pool") ? Object.keys(E.PURPOSES).find((x) => same(x, opt["--pool"].trim().toLowerCase())) : "money";
  const pool = group ? E.PURPOSES[group].slice() : list("--pool", E.STRIPS, `a strip (${E.STRIPS.join(", ")}) or one of ${Object.keys(E.PURPOSES).join(", ")}`, same);
  let natal = null;
  if (has("--natal")) { const pp = CA.parsePerson(opt["--natal"].trim().split(/\s+/), { label: "--natal" }); if (pp.error) fail(pp.error); natal = E.natalPoints(A, pp.person); if (rr.R.nat !== "off") pool.push("Natal"); }
  const numOpt = (k, def, lo, hi) => { if (!has(k)) return def; const v = CA.num(opt[k]); if (!(v >= lo && v <= hi)) fail(`${NEEDS[k]}; got "${opt[k]}"`); return v; };
  const o = { min: numOpt("--min", 1, 0.1, 1000), top: numOpt("--top", 10, 1, 1000), place: { lat: numOpt("--lat", PLACE.lat, -66, 66), lon: numOpt("--lon", PLACE.lon, -180, 180) }, ascRuler: has("--asc-ruler"), asc: null, moonTo: null, moonToStruck: has("--moon-to-struck") };
  if (o.top % 1) fail(`${NEEDS["--top"]}; got "${opt["--top"]}"`);
  if (has("--asc")) o.asc = list("--asc", CW.SIGNS, "a sign, e.g. Leo or Sag", (x, s) => s.length >= 3 && x.toLowerCase().startsWith(s)).map((s) => CW.SIGNS.indexOf(s));
  if (has("--moon-to")) o.moonTo = opt["--moon-to"].trim().toLowerCase() === "benefic" ? E.BENEFICS : list("--moon-to", E.BENEFICS, "benefic, Venus or Jupiter", same);
  if (opt["--csv"] === "-" && opt["--json"] === "-") fail("only one of --csv and --json can go to the screen");

  const c = run({ from, to, z, rules: rr.R, name: rr.name, pool, natal }), made = [];
  for (const [k, make] of [["--csv", () => toCsv(c)], ["--json", () => toJson(c, c.sky)]]) if (has(k)) {
    if (opt[k] === "-") { process.stdout.write(make()); return; }
    try { fs.writeFileSync(opt[k], make()); } catch (e) { fail(`${k}: cannot write "${opt[k]}" (${e.code})`); } made.push(`${k.slice(2)} written: ${opt[k]}`); }
  console.log(has("--find") ? toFindText(c, ...search(c, o)) : toText(c));
  for (const m of made) console.log(m);
}
if (require.main === module) main();
module.exports = { run, readRules, turn, chips, toText, search, toFindText, toCsv, toJson, help };
