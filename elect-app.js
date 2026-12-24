/* seidan elect-app.js — the page of the election strike calendar (elect.html).

   It only draws, stores and wires. Every instant comes from core-elect.js (global SeidanElect), driven the
   way elect.js drives it: skyOf(A) once, build() for the range, days() for the letters, find() for the hour
   finder. Nothing here decides when a rule holds.

   TWO HALVES
   The first half is plain functions with no DOM (state checks, the cells of the year view, the text of a
   day, the finder's lines, CSV and ICS). Under Node they are exported, and tests-elect-page.js compares
   them with elect.js. The second half (boot) runs only in a page.

   SPEED   One sky object is kept per range. It remembers every position it has read, so turning a dial
   re-solves only the edges that moved (about a tenth of a second); a new year reads the ephemeris afresh.

   STORAGE   Only this browser's localStorage:
     calculador.elect.v1         rules in force, pool, zone, view, place, finder choices, open folds
     calculador.elect.sets.v1    the visitor's own named rule sets
     calculador.elect.natal.v1   the optional natal chart typed into this page
   calculador.profiles.v1 (the main site's saved charts) is read to offer them in the natal box, never written.

   TEXT   The window lines (clock, span, "Wed May 12 10:31 to 13:02") are the same as elect.js prints, so a
   window found here reads the same as one found on the command line; the Moon's line and the lines on how a
   window goes on come from core-elect.js for both. Orbs print through fmtDegMin, from the numbers the engine
   gives with each aspect (asp); no text of the engine is taken apart here. */
(function () {
"use strict";
const IS_NODE = typeof module !== "undefined" && !!module.exports;
const E = IS_NODE ? require("./core-elect.js") : window.SeidanElect;
const CW = IS_NODE ? require("./core-west.js") : window.SeidanWest;
const X = IS_NODE ? require("./extras.js") : window.SeidanExtras;

const MINUTE = 60e3, HOUR = 36e5, DAY = 864e5, { clock, stamp } = E;
const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MO = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const sum = (a) => a.reduce((x, y) => x + y, 0);
const wrap = (x) => { const y = (x + 180) % 360; return y < 0 ? y + 180 : y - 180; };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/* ---------------- the rules as the page shows them ---------------- */
const MAIN = ["retro", "combust", "mal", "debil", "mVoid", "mBeams", "mHard", "mFall"];        /* up front; the rest is under More rules */
const DAYKEYS = ["wakeFrom", "wakeTo", "clearH", "cutH", "partH", "shadeInPool"];                         /* the visitor's day, kept when a named set is picked */
const LABEL = { sup: "Supported", mal: "Hard aspect from Mars or Saturn", nat: "Mars or Saturn hard on a natal point" };
const DESC = {
  retro: "The planet is moving backward, so what it promises stalls or reverses.",
  combust: "The planet is too close to the Sun to act for itself.",
  beams: "Past combustion but still near the Sun, and dimmed by it.",
  mal: "A conjunction, square or opposition with a malefic.",
  debil: "The planet is in a sign where it is weak.",
  station: "Within a few days of turning retrograde or direct.",
  encl: "Besiegement: Mars on one side and Saturn on the other, with no other planet's body between.",
  bounds: "The planet sits in a degree band (Egyptian bounds) ruled by Mars or Saturn, or one that is not its own.",
  star: "The planet is conjunct a difficult fixed star by longitude.",
  sup: "Marks a planet that has support: a conjunction, sextile or trine with Venus or Jupiter. A mark only: it never strikes, shades or rescues struck time.",
  mVoid: "The Moon makes no more aspects before she leaves her sign.",
  mBeams: "The Moon is too close to the Sun, around the new moon.",
  mHard: "The Moon's next aspect is a conjunction, square or opposition with a malefic.",
  mFall: "The sign of the Moon's fall.",
  mDetr: "The sign of the Moon's detriment.",
  mVia: "The Moon between 15° Libra and 15° Scorpio.",
  mSlow: "The Moon is moving slower than the speed you set.",
  mEcl: "Within a few days of a solar or lunar eclipse. Applies to the Sun and the Moon.",
  nat: "Either malefic in conjunction, square or opposition with a planet, angle or the Lot of Fortune of the chart below.",
  hours: "Which clock hours count as waking, and how many clear ones make a day open. Night is marked apart, never struck.",
};
const FAM = { R: "gray", S: "gray", V: "gray", L: "gray", E: "gray", C: "amber", U: "amber", B: "amber", M: "red", H: "red", K: "red", D: "violet", F: "violet", X: "violet", T: "violet", A: "amber" };
const STEP = { cazMin: 1, stationDays: 1, enclDeg: 1, starOrb: 0.1, mSlowSpeed: 0.1, wakeFrom: 1, wakeTo: 1, clearH: 1 };
const HELP = { supEncl: "Enclosure by Venus and Jupiter counts (within the degrees of the enclosure rule)", boundsMode: "Counts when the planet is", voidBy: "Void means" };
const PICK = { mal: "in the bounds of Mars or Saturn", own: "not in its own bounds", sign: "no aspect before she leaves the sign", orb: "not within orb of any applying aspect", 30: "no aspect within her next 30°" };
const DIAL = {}; for (const r of E.RULES) { if (!r.plain) DIAL[r.k] = { mode: r }; for (const d of r.dials) DIAL[d.k] = d; }
const RULE = {}; for (const r of E.RULES) RULE[r.k] = r; RULE.cazimi = { k: "cazimi", name: "Cazimi", code: "Z" };
const ruleName = (k) => LABEL[k] || (RULE[k] ? RULE[k].name : k);
const modesOf = (k) => k === "sup" ? ["off", "mark"] : ["off", "shade", "strike"];

/* anything read from storage -> a full, valid rule object (unknown keys dropped, numbers kept in range) */
function cleanRules(raw) {
  const R = { ...E.DEFAULTS }; if (!raw || typeof raw !== "object") return R;
  for (const k of Object.keys(E.DEFAULTS)) { if (!(k in raw)) continue; const d = DIAL[k], v = raw[k]; if (!d) continue;
    if (d.mode) { if (modesOf(k).includes(v)) R[k] = v; }
    else if (d.yes) { if (typeof v === "boolean") R[k] = v; }
    else if (d.pick) { if (d.pick.includes(v)) R[k] = v; }
    else if (typeof v === "number" && isFinite(v)) R[k] = Math.min(d.max, Math.max(d.min, v)); }
  if (R.wakeTo <= R.wakeFrom) R.wakeTo = Math.min(24, R.wakeFrom + 1);
  return R;
}
const builtIn = (k, R) => ({ ...E.DEFAULTS, ...E.SETS[k].set, ...Object.fromEntries(DAYKEYS.map((d) => [d, R[d]])) });
/* which set the rules in force are: "common" ... "wide", "own:NAME", or "custom" */
function setName(R, own) {
  const same = (o, keys) => keys.every((k) => R[k] === o[k]), rest = Object.keys(E.DEFAULTS).filter((k) => !DAYKEYS.includes(k));
  for (const k in E.SETS) if (same({ ...E.DEFAULTS, ...E.SETS[k].set }, rest)) return k;
  for (const n in own || {}) if (same(cleanRules(own[n]), Object.keys(E.DEFAULTS))) return "own:" + n;
  return "custom";
}
/* the rules in force, in the words elect.js prints, each with the key that switches it */
function chips(R, natal) {
  const c = [], on = (k) => R[k] !== "off", md = (k) => R[k] === "shade" ? " (shades)" : "", stars = E.STARS.filter((n) => R["star" + n]), put = (k, text) => c.push({ k, text });
  if (on("retro")) put("retro", "Retrograde" + md("retro")); if (on("station")) put("station", `Station ±${R.stationDays} days${md("station")}`);
  if (on("combust")) put("combust", `Combust ${R.combDeg}°${md("combust")}`); if (on("beams")) put("beams", `Beams ${R.beamsDeg}°${md("beams")}`); if (R.cazimi && (on("combust") || on("beams"))) put("cazimi", `Cazimi ${R.cazMin}′ is good`);
  if (on("mal")) put("mal", `Malefic aspects ${R.orbIn}° in, ${R.orbOut}° out${R.wide ? `, shaded to ${R.wideDeg}°` : ""}${md("mal")}`);
  if (on("debil")) put("debil", `Detriment and fall${md("debil")}${R.recep ? ", reception clears" : ""}`); if (on("encl")) put("encl", `Enclosure ${R.enclDeg}°${md("encl")}`);
  if (on("bounds")) put("bounds", (R.boundsMode === "own" ? "Not in own bounds" : "Malefic bounds") + md("bounds")); if (on("star")) put("star", `Fixed stars ${R.starOrb}° (${stars.join(", ") || "none"})${md("star")}`);
  if (on("mVoid")) put("mVoid", `Void Moon${R.voidBy === "sign" ? "" : R.voidBy === "orb" ? " by orb" : " by 30°"}${md("mVoid")}`); if (on("mBeams")) put("mBeams", `Moon beams ${R.mBeamsDeg}°${md("mBeams")}`); if (on("mHard")) put("mHard", "Moon to malefic" + md("mHard"));
  if (on("mFall")) put("mFall", "Scorpio" + md("mFall")); if (on("mDetr")) put("mDetr", "Capricorn" + md("mDetr")); if (on("mVia")) put("mVia", "Via combusta" + md("mVia")); if (on("mSlow")) put("mSlow", `Slow Moon under ${R.mSlowSpeed}°${md("mSlow")}`);
  if (on("mEcl")) put("mEcl", `Eclipses ±${R.eclDays} days${R.eclPen ? "" : ", not penumbral"}${md("mEcl")}`); if (natal && on("nat")) put("nat", `Natal points ${R.natIn}° in, ${R.natOut}° out${md("nat")}`);
  if (on("sup")) put("sup", `Supported marks ${R.supIn}° in, ${R.supOut}° out`); put("hours", `Waking ${R.wakeFrom} to ${R.wakeTo}`); return c;
}

/* ---------------- one whole run, as run() in elect.js ----------------
   o: { sky, from, to ("YYYY-MM-DD", both included), tz (zone name), rules, pool, natal (points or null) }
   -> c: o plus { z, res, dayList, T (tiers per strip and for Pool) } */
function compute(o) {
  const z = E.zone(o.tz), ymd = (s) => s.split("-").map(Number), [y, m, d] = ymd(o.to);
  const res = E.build({ sky: o.sky, from: z.at(...ymd(o.from)), to: z.at(y, m, d + 1), rules: o.rules, natal: o.natal || undefined });
  const pool = o.pool.filter((s) => res.strips[s]), T = {};
  for (const s in res.strips) T[s] = E.tiers(res.strips[s], res.from, res.to);
  T.Pool = E.poolTiers(res, pool);
  return { ...o, z, res, pool, T, dayList: E.days(res, z, pool) };
}

/* ---------------- text, as elect.js prints it ---------------- */
const inward = (w) => [Math.ceil(w.start / MINUTE) * MINUTE, Math.floor(w.end / MINUTE) * MINUTE];
const span = (ms) => { const m = Math.floor(ms / MINUTE), h = Math.floor(m / 60); return h >= 48 ? `${Math.floor(h / 24)} d${h % 24 ? ` ${h % 24} h` : ""}` : h >= 10 ? `${h} h` : h ? `${h} h${m % 60 ? ` ${m % 60} m` : ""}` : `${m} m`; };
const hours = (ms) => `${Math.floor(ms / HOUR + 1e-6)} h`, awakeText = (ms) => (ms >= 10 * HOUR ? hours(ms) : span(ms)) + " awake";
const fromTo = (z, s, e, year) => { const a = stamp(z, s), b = stamp(z, e), y = (t) => year ? ` ${z.wall(t).getUTCFullYear()}` : ""; return a.slice(0, -6) === b.slice(0, -6) && y(s) === y(e) ? `${a.slice(0, -6)}${y(s)} ${clock(z, s)} to ${clock(z, e)}` : `${a.slice(0, -6)}${y(s)} ${clock(z, s)} to ${b.slice(0, -6)}${y(e)} ${clock(z, e)}`; };
const dateOf = (z, t) => z.wall(t).toISOString().slice(0, 10);
const moonSigns = (c, a, b) => { const s = [...new Set(c.res.next.filter((x) => x.end > a && x.start < b).map((x) => CW.SIGNS[x.sign]))]; return s.length > 2 ? "" : `Moon in ${s.join(", then ")}`; };
const marks = (c, strips, kinds, a, b) => [...new Set(strips.flatMap((s) => (c.res.strips[s] || []).filter((x) => kinds.includes(x.kind) && x.end > a && x.start < b).map((x) => (s === "Natal" ? "" : s + " ") + x.what)))];
function because(c, strips, w, a, b) {
  const L = [], shade = w.tier ? marks(c, strips, ["shade"], a, b) : [], good = marks(c, strips, ["good"], a, b);
  if (shade.length) L.push("shaded: " + shade.join("; ")); if (good.length) L.push("good: " + good.join("; ")); return L;
}

/* ---------------- the year view ---------------- */
/* the pieces of one tier that fall in a day, as fractions of the day: [[from, to, tier]] */
function segments(T, day, at) {
  const out = [], len = day.end - day.start; let i = at.i || 0;
  while (i < T.length && T[i].end <= day.start) i++;
  at.i = i;
  for (; i < T.length && T[i].start < day.end; i++) out.push([(Math.max(T[i].start, day.start) - day.start) / len, (Math.min(T[i].end, day.end) - day.start) / len, T[i].tier]);
  return out;
}
/* the strip under a cell: a CSS gradient across the day, or "" when the whole day is clear. A struck or shaded
   piece is never drawn narrower than 6% of the cell, so a short one can still be seen. */
function barCss(segs) {
  if (segs.every((s) => s[2] === 0)) return "";
  const stops = []; let at = 0;
  for (const [a, b, tier] of segs) { const from = Math.max(a, at), to = Math.min(1, Math.max(b, from + (tier ? 0.06 : 0))); if (to <= from) continue;
    stops.push(`${["var(--b0)", "transparent", "var(--b2)"][tier]} ${(from * 100).toFixed(1)}% ${(to * 100).toFixed(1)}%`); at = to; }
  return `linear-gradient(90deg,${stops.join(",")})`;
}
/* what a day letter means, in words */
function letterMeaning(strip, code, R) {
  if (code === ".") return `open: ${R.clearH} waking hours or more left`;
  if (code === "/") return `open but cut: ${R.cutH} waking hours or more of it struck`;
  if (code === "P") return `part of the day: ${R.partH} waking hours or more left`;
  if (code === "N") return "only overnight hours left";
  if (code === "Z") return "a cazimi falls in its waking hours";
  if (strip === "Pool") return code === "s" ? "open, but shaded for more than half of it" : "nothing worth having left";
  const r = E.RULES.find((x) => x.code === code.toUpperCase() && (strip === "Natal" ? x.of === "natal points" : strip === "Moon" ? x.of !== "planets" && x.of !== "natal points" : x.of === "planets" || x.of === "Moon and Sun"));
  const name = r ? ruleName(r.k).toLowerCase().replace("mars", "Mars").replace("saturn", "Saturn").replace("moon", "Moon").replace("scorpio", "Scorpio").replace("capricorn", "Capricorn").replace("sun", "Sun").replace("venus", "Venus").replace("jupiter", "Jupiter") : code;
  return code === code.toUpperCase() ? `too little left; mostly ${name}` : `open, but mostly shaded: ${name}`;
}
const cellClass = (strip, code) => strip === "Pool" ? ({ ".": "in", "/": "in cut", s: "half", P: "p", N: "n", "-": "out" }[code] || "out")
  : code === "." ? "o" : code === "/" ? "o cut" : code === "Z" ? "z" : code === "P" ? "p" : code === "N" ? "n" : (code === code.toUpperCase() ? "st" : "sh") + " f-" + (FAM[code.toUpperCase()] || "gray");
/* months of the range: [{ key "2027-03", title, lead, days, rows: [{ strip, inPool, cells: [{ date, code, cls, bar, sup }] }], counts, longest }]
   lead: how many days of the month come before the first one shown. A day the zone skipped is in neither */
function months(c) {
  const names = [...Object.keys(c.res.strips), "Pool"], out = [], at = {}, P = E.pieces(c.res, c.pool); for (const s of names) at[s] = {};
  for (let i = 0; i < c.dayList.length;) {
    let j = i; const key = c.dayList[i].date.slice(0, 7); while (j < c.dayList.length && c.dayList[j].date.startsWith(key)) j++;
    const D = c.dayList.slice(i, j); i = j;
    const rows = names.map((s) => ({ strip: s, inPool: c.pool.includes(s), cells: D.map((d) => { const x = d.strips[s]; return { date: d.date, code: x.code, cls: cellClass(s, x.code), bar: barCss(segments(c.T[s], d, at[s])), sup: x.supported }; }) }));
    const codes = D.map((d) => d.strips.Pool.code), n = (x) => codes.filter((y) => y === x).length, a = D[0].start, b = D[D.length - 1].end;
    const W = P.filter((x) => x.end > a && x.start < b).map((x) => ({ ...x, start: Math.max(x.start, a), end: Math.min(x.end, b), more: [x.start < a, x.end > b] }))
      .map((x) => ({ ...x, awake: E.awake(D, x.start, x.end) })).sort((p, q) => p.tier - q.tier || q.awake - p.awake || p.start - q.start).filter((x) => E.awakePiece(D, x.start, x.end) >= Math.min(1, c.res.rules.partH) * HOUR);
    out.push({ key, title: `${MO[+key.slice(5) - 1]} ${key.slice(0, 4)}`, short: MO[+key.slice(5) - 1].slice(0, 3), lead: E.daysBefore(c.z, D[0].date).length, days: D, rows,
      counts: { open: n("."), cut: n("/"), shaded: n("s"), part: n("P"), night: n("N"), none: n("-"), clearAwake: sum(D.map((d) => d.strips.Pool.clear)), shadedAwake: sum(D.map((d) => d.strips.Pool.shaded)) },
      windows: W.length, longest: W.slice(0, 3).map((w) => { const [s, e] = inward(w); return { ...w, s, e, date: dateOf(c.z, s), text: [fromTo(c.z, s, e) + (w.more[0] ? ", open since before" : "") + (w.more[1] ? ", and on" : ""), awakeText(w.awake), [E.tierName(w), ...E.joins(c.z, w)].join(", "), moonSigns(c, s, e)].filter(Boolean).join(" · ") }; }) });
  }
  return out;
}

/* ---------------- one day ---------------- */
/* the number that goes with a stretch: how far from exact, or from the Sun, at the two ends of [a, b] */
function specific(c, strip, x, a, b) {
  const lon = c.sky.lon, f = (v) => X.fmtDegMin(Math.abs(v)), two = (g, tail) => { const p = f(g(a + 1)), q = f(g(b - 1)); return (p === q ? p : `${p} → ${q}`) + tail; };
  if (["combust", "beams", "cazimi", "mBeams"].includes(x.rule)) return two((t) => wrap(lon(strip, t) - lon("Sun", t)), " from the Sun");
  return x.asp ? two((t) => Math.abs(wrap(lon(x.asp.body, t) - (x.asp.lon === undefined ? lon(x.asp.to, t) : x.asp.lon))) - x.asp.angle, "") : "";
}
/* "08:14 to 13:02" inside the day, with where it really starts and ends when that is another day. Struck and
   shaded time is rounded outward to the minute and good time inward, so nothing looks better than it is. */
function whenText(c, day, x) {
  const out = x.kind === "strike" || x.kind === "shade", r = (t, up) => (up ? Math.ceil(t / MINUTE) : Math.floor(t / MINUTE)) * MINUTE;
  const s = r(x.start, !out), e = r(x.end, out), z = c.z, before = x.start < day.start, after = x.end > day.end;
  const a = before ? "00:00" : clock(z, s), b = after || x.end === day.end ? "24:00" : clock(z, e);
  const all = before && after ? "all day" : `${a} to ${b}`, notes = [];
  if (before) notes.push(x.open[0] && x.start <= c.res.from ? "since before this calendar starts" : `since ${stamp(z, s)}`);
  if (after) notes.push(x.open[1] && x.end >= c.res.to ? "runs past this calendar" : `until ${stamp(z, e)}`);
  return { all, notes: notes.join(", ") };
}
/* everything the panel of one day shows: { day, title, ticks, rows: [{ strip, info, meaning, segs, good, items }], moon, events } */
function detail(c, date) {
  const day = c.dayList.find((d) => d.date === date); if (!day) return null;
  const z = c.z, len = day.end - day.start, fr = (t) => (Math.min(Math.max(t, day.start), day.end) - day.start) / len, [y, m, d] = date.split("-").map(Number), R = c.res.rules;
  const rows = ["Pool", ...Object.keys(c.res.strips)].map((s) => {
    const list = s === "Pool" ? [] : c.res.strips[s].filter((x) => x.end > day.start && x.start < day.end), info = day.strips[s];
    return { strip: s, inPool: c.pool.includes(s), info, meaning: letterMeaning(s, info.code, R), segs: segments(c.T[s], day, {}),
      good: (s === "Pool" ? c.pool.flatMap((p) => c.res.strips[p]) : c.res.strips[s]).filter((x) => x.kind === "good" && x.end > day.start && x.start < day.end).map((x) => [fr(x.start), fr(x.end)]),
      items: list.map((x) => { const a = Math.max(x.start, day.start), b = Math.min(x.end, day.end), w = whenText(c, day, x); return { kind: x.kind, rule: x.rule, code: x.code, name: ruleName(x.rule), what: x.what, when: w.all, notes: w.notes, spec: specific(c, s, x, a, b), a, b }; }) };
  });
  const ev = c.res.events, inDay = (e) => e.t >= day.start && e.t < day.end, events = [];
  for (const e of ev.stations.filter(inDay)) events.push({ t: e.t, text: `${e.body} turns ${e.turns} at ${X.fmtSignDegMin(e.lon)}` });
  for (const e of ev.signs.filter(inDay)) if (e.body !== "Moon") events.push({ t: e.t, text: `${e.body} enters ${CW.SIGNS[e.sign]}${e.back ? " (moving backward)" : ""}` });
  for (const e of ev.eclipses.filter(inDay)) events.push({ t: e.t, text: `${e.type} ${e.body === "Sun" ? "solar" : "lunar"} eclipse, greatest` });
  for (const e of ev.sun.filter(inDay)) events.push({ t: e.t, text: `${e.body} conjoins the Sun exactly` });
  for (const e of ev.malefic.filter(inDay)) events.push({ t: e.t, text: `${e.body} ${E.ASPECT[e.angle]} ${e.with}, exact` });
  const w = z.wall(day.start);
  return { day, date, title: `${WD[w.getUTCDay()]} ${w.getUTCDate()} ${MO[w.getUTCMonth()]} ${w.getUTCFullYear()}`, hoursLong: len / HOUR,
    ticks: [0, 6, 12, 18, 24].map((h) => ({ h, at: fr(z.at(y, m, d, h)) })), wake: [fr(day.wake[0]), fr(day.wake[1])], rows,
    moon: c.res.next.filter((x) => x.end > day.start && x.start < day.end).map((x) => ({ sign: CW.SIGNS[x.sign], body: x.body, aspect: x.body ? E.ASPECT[x.angle] : null, at: x.end < day.end ? clock(z, x.end) : null, next: x.end >= day.end ? stamp(z, x.end) : null })),
    events: events.sort((p, q) => p.t - q.t).map((e) => `${clock(z, e.t)} ${e.text}`) };
}

/* ---------------- the hour finder ----------------
   o: { pool, min, moonTo, moonToStruck, asc, ascRuler, place, top } as find() in core-elect.js takes them
   -> { count, leftOut, list: [{ start, end, s, e (to the minute, inward), date, head, lines }] }, head and lines as elect.js
   --find prints them. leftOut: how many more there would be if a struck benefic counted */
function finder(c, o) {
  const ask = { pool: o.pool, min: o.min, moonTo: o.moonTo || null, moonToStruck: !!o.moonToStruck, asc: o.asc || null, ascRuler: !!o.ascRuler, place: o.place, dayList: c.dayList };
  const found = E.find(c.res, c.sky, ask), years = c.from.slice(0, 4) !== c.to.slice(0, 4);
  return { count: found.length, leftOut: ask.moonTo && !ask.moonToStruck ? E.find(c.res, c.sky, { ...ask, moonToStruck: true }).filter((w) => !w.toBenefic).length : 0, list: found.slice(0, o.top || found.length).map((w) => { const [s, e] = inward(w);
    return { ...w, s, e, date: dateOf(c.z, s), head: `${fromTo(c.z, s, e, years)} · ${span(e - s)}${w.awake < e - s ? `, ${awakeText(w.awake)}` : ""} · ${E.tierName(w)}${w.asc != null ? ` · ${CW.SIGNS[w.asc]} rising, ruler ${w.ruler}` : ""}`,
      lines: [...E.joins(c.z, w), E.moonLine(c.res, c.z, s, e), ...because(c, [...new Set([...o.pool, ...(o.ascRuler ? [w.ruler] : [])])], w, s, e)].filter(Boolean) }; }) };
}
/* which strip of the asked pool is struck most, for "nothing fits" */
function inTheWay(c, pool) {
  if (!pool.length) return "";
  const { from, to } = c.res, [s, x] = pool.map((p) => [p, sum(c.T[p].filter((t) => t.tier === 2).map((t) => t.end - t.start)) / (to - from)]).sort((a, b) => b[1] - a[1])[0];
  return `Of these, ${s === "Moon" || s === "Sun" ? "the " : ""}${s === "Natal" ? "the natal strip" : s} is struck most: ${Math.round(x * 100)}% of the time.`;
}

/* ---------------- files ---------------- */
const utc = (t) => new Date(Math.round(t / 1000) * 1000).toISOString().replace(".000Z", "Z");
const csvCell = (s) => /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
/* every stretch as a row: the same file as elect.js --csv */
function toCsv(c) {
  const at = (t) => { const s = Math.round(t / 1000) * 1000; return c.z.wall(s).toISOString().slice(0, 19).replace("T", " "); }, L = ["strip,kind,rule,letter,start_utc,end_utc,start_local,end_local,hours,began_before,runs_past,what"];
  for (const s in c.res.strips) for (const x of c.res.strips[s]) L.push([s, x.kind, x.rule, x.code, utc(x.start), utc(x.end), at(x.start), at(x.end), ((x.end - x.start) / HOUR).toFixed(2), x.open[0] ? "yes" : "", x.open[1] ? "yes" : "", csvCell(x.what)].join(","));
  return L.join("\n") + "\n";
}
/* the windows of the pool with an hour or more awake in one piece, as calendar events (UTC instants, rounded inward) */
const poolWindows = (c) => E.pieces(c.res, c.pool).filter((x) => E.awakePiece(c.dayList, x.start, x.end) >= Math.min(1, c.res.rules.partH) * HOUR).map((x) => ({ ...x, awake: E.awake(c.dayList, x.start, x.end) }));
function toIcs(c) {
  const t = (ms) => new Date(ms).toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z", text = (s) => s.replace(/([\\;,])/g, "\\$1");
  const L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//seidan//elect page v1//EN", "CALSCALE:GREGORIAN"];
  for (const w of poolWindows(c)) { const [s, e] = inward(w); if (e <= s) continue;
    L.push("BEGIN:VEVENT", `UID:elect-${t(s)}-${t(e)}@seidan`, `DTSTAMP:${t(s)}`, `DTSTART:${t(s)}`, `DTEND:${t(e)}`, `SUMMARY:${text(`Pool ${w.tier ? "shaded" : "clear"} (${c.pool.join(", ") || "no strips"})`)}`,
      `DESCRIPTION:${text([awakeText(w.awake), ...E.joins(c.z, w), moonSigns(c, s, e), ...because(c, c.pool, w, s, e)].filter(Boolean).join(". "))}`, "END:VEVENT"); }
  return L.concat("END:VCALENDAR").join("\r\n") + "\r\n";
}

/* ---------------- input checks ---------------- */
const okDate = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ""); if (!m) return false; const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])); return d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3]; };
const YEARS = [1900, 2100], MAXDAYS = 1100;
/* a view -> { from, to } or { error } */
function rangeOf(view) {
  if (view.mode !== "custom") { const y = Math.round(view.year); return y >= YEARS[0] && y <= YEARS[1] ? { from: `${y}-01-01`, to: `${y}-12-31` } : { error: `The year must be from ${YEARS[0]} to ${YEARS[1]}.` }; }
  if (!okDate(view.from) || !okDate(view.to)) return { error: "Both dates are needed." };
  if (view.to < view.from) return { error: "The second date is before the first." };
  if (+view.from.slice(0, 4) < YEARS[0] || +view.to.slice(0, 4) > YEARS[1]) return { error: `Dates must be from ${YEARS[0]} to ${YEARS[1]}.` };
  if (Date.parse(view.to) - Date.parse(view.from) > MAXDAYS * DAY) return { error: "At most three years at a time." };
  return { from: view.from, to: view.to };
}
/* the natal form -> { person } or { error }; fields as the main site's form */
function natalOf(f) {
  const num = (v) => (v === "" || v == null ? NaN : Number(v)), p = { name: String(f.name || "").slice(0, 80), date: f.date, time: f.time, clockoff: num(f.clockoff), lat: num(f.lat), lon: num(f.lon) };
  if (!okDate(p.date) || +p.date.slice(0, 4) < 1583 || +p.date.slice(0, 4) > 2999) return { error: "The date must be a real date from 1583 to 2999." };
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(p.time || "")) return { error: "The clock time must be HH:MM." };
  if (!isFinite(p.clockoff) || Math.abs(p.clockoff) > 14) return { error: "Clock UTC offset must be a number from -14 to +14." };
  if (!isFinite(p.lat) || Math.abs(p.lat) >= 90) return { error: "Latitude must be between -90 and 90." };
  if (!isFinite(p.lon) || Math.abs(p.lon) > 180) return { error: "Longitude must be between -180 and 180." };
  return { person: p };
}

const PAGE = { MAIN, DAYKEYS, DESC, FAM, STEP, DIAL, ruleName, modesOf, cleanRules, builtIn, setName, chips, compute, span, fromTo, inward, awakeText,
  segments, barCss, letterMeaning, cellClass, months, specific, detail, finder, inTheWay, toCsv, toIcs, poolWindows, rangeOf, natalOf, okDate, esc };
if (IS_NODE) { module.exports = PAGE; return; }
window.SeidanElectPage = PAGE;

/* =====================================================================================================
   The page
   ===================================================================================================== */
const $ = (id) => document.getElementById(id), A = window.Astronomy;
const KEY = "calculador.elect.v1", KEY_SETS = "calculador.elect.sets.v1", KEY_NATAL = "calculador.elect.natal.v1", KEY_PROFILES = "calculador.profiles.v1";
const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
const write = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
const SIGN3 = CW.SIGNS.map((s) => s.slice(0, 3));

/* ---------- state ---------- */
const now = new Date(), saved = read(KEY) || {};
let zones; try { zones = Intl.supportedValuesOf("timeZone"); } catch (e) { zones = ["America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles", "Pacific/Honolulu", "Europe/London", "Europe/Berlin", "Asia/Seoul", "Asia/Tokyo", "Australia/Sydney"]; }
const okZone = (tz) => { try { E.zone(tz); return typeof tz === "string" && !!tz; } catch (e) { return false; } };
let browserZone = "UTC"; try { const b = Intl.DateTimeFormat().resolvedOptions().timeZone; if (okZone(b)) browserZone = b; } catch (e) { /* stays UTC */ }
const S = {
  R: cleanRules(saved.rules),
  pool: Array.isArray(saved.pool) ? saved.pool.filter((s) => E.STRIPS.includes(s) || s === "Natal") : E.PURPOSES.money.slice(),
  tz: okZone(saved.tz) ? saved.tz : browserZone,
  view: saved.view && typeof saved.view === "object" && !rangeOf(saved.view).error ? { mode: saved.view.mode === "custom" ? "custom" : "year", year: saved.view.year, from: saved.view.from, to: saved.view.to } : { mode: "year", year: now.getFullYear() + (now.getMonth() === 11 ? 1 : 0) },
  place: saved.place && isFinite(saved.place.lat) && isFinite(saved.place.lon) ? { lat: +saved.place.lat, lon: +saved.place.lon } : null,
  showAll: !!saved.showAll, open: saved.open && typeof saved.open === "object" ? saved.open : {},
  finder: saved.finder && typeof saved.finder === "object" ? saved.finder : {},
  own: read(KEY_SETS) || {}, natal: null, natalPoints: null,
};
if (!S.view.year) S.view.year = now.getFullYear();
for (const z of [S.tz, browserZone, "UTC"]) if (!zones.includes(z)) zones = [z, ...zones];
{ const n = read(KEY_NATAL), r = n ? natalOf(n) : null; if (r && r.person) { S.natal = r.person; try { S.natalPoints = E.natalPoints(A, r.person); } catch (e) { S.natal = null; } } }
const last = {};                               /* the mode a rule had before it was switched off */
let C = null, MONTHS = [], sky = null, skyKey = "", openDate = null, pendingOpen = null, timer = 0, storeOk = true;
const persist = () => { storeOk = write(KEY, { rules: S.R, pool: S.pool, tz: S.tz, view: S.view, place: S.place, showAll: S.showAll, open: S.open, finder: S.finder }); };
const todayIn = (tz) => { try { return E.zone(tz).wall(Date.now()).toISOString().slice(0, 10); } catch (e) { return ""; } };

/* ---------- building the fixed parts ---------- */
function ruleRow(r) {
  const k = r.k, id = "rule-" + k, fields = [];
  if (!r.plain && k !== "sup") fields.push(`<label class="fld">When it holds, it <select data-mode="${k}"><option value="strike">strikes</option><option value="shade">shades</option></select></label>`);
  for (const d of r.dials) {
    const text = HELP[d.k] || d.help, help = esc(text.charAt(0).toUpperCase() + text.slice(1));
    if (d.yes) fields.push(`<label class="fld tick"><input type="checkbox" data-tog="${d.k}"> ${help}</label>`);
    else if (d.pick) fields.push(`<label class="fld">${help} <select data-pick="${d.k}">${d.pick.map((w) => `<option value="${w}">${esc(PICK[w] || w)}</option>`).join("")}</select></label>`);
    else fields.push(`<label class="fld">${help} <span class="nw"><input type="number" inputmode="decimal" data-key="${d.k}" min="${d.min}" max="${d.max}" step="${STEP[d.k] || 0.5}">${esc(d.unit)}</span></label>`);
  }
  return `<div class="rule" data-rule-row="${k}"><div class="top">${r.plain ? `<span class="lt" aria-hidden="true"></span><span class="rl">` : `<input type="checkbox" id="${id}" data-rule="${k}"><span class="lt" aria-hidden="true">${esc(r.code)}</span><label class="rl" for="${id}">`}${esc(ruleName(k))}<small>${esc(DESC[k] || "")}</small>${r.plain ? "</span>" : "</label>"}`
    + `<button type="button" class="adj" data-adj="${k}" aria-expanded="false" aria-controls="adv-${k}">Adjust</button></div><div class="adv" id="adv-${k}" hidden>${fields.join("")}</div></div>`;
}
function buildFixed() {
  const by = (f) => E.RULES.filter(f).map(ruleRow).join("");
  $("r-planet").innerHTML = by((r) => MAIN.includes(r.k) && r.of === "planets");
  $("r-moon").innerHTML = by((r) => MAIN.includes(r.k) && r.of === "Moon");
  $("r-more").innerHTML = by((r) => !MAIN.includes(r.k) && r.k !== "nat");
  $("r-natal").innerHTML = by((r) => r.k === "nat");
  $("tz").innerHTML = zones.map((z) => `<option value="${esc(z)}">${esc(z.replace(/_/g, " "))}</option>`).join("");
  $("purposes").innerHTML = [["money", "Money"], ["writing", "Writing"], ["people", "People"], ["moon", "Moon only"], ["all", "All seven"]].map(([k, n]) => `<button type="button" class="pre" data-pre="${k}" aria-pressed="false">${n}</button>`).join("");
  $("fAsc").innerHTML = CW.SIGNS.map((s, i) => `<label><input type="checkbox" value="${i}"> ${s}</label>`).join("");
  const F = S.finder; $("fMin").value = F.min > 0 ? F.min : 1; $("fMoon").value = ["", "benefic", "Venus", "Jupiter"].includes(F.moon) ? F.moon : ""; $("fStruck").checked = !!F.struck; $("fStruck").disabled = !$("fMoon").value; $("fRuler").checked = !!F.ruler;
  for (const i of $("fAsc").querySelectorAll("input")) i.checked = Array.isArray(F.asc) && F.asc.includes(+i.value);
  if (S.place) { $("lat").value = S.place.lat; $("lon").value = S.place.lon; }
  for (const d of document.querySelectorAll("details[data-fold]")) { const k = d.dataset.fold; if (k in S.open) d.open = !!S.open[k]; else if (k === "rules") d.open = window.innerWidth >= 700;
    d.addEventListener("toggle", () => { S.open[k] = d.open; persist(); }); }
  fillNatalForm(); fillProfiles();
}

/* ---------- keeping the controls in step with the state ---------- */
function sync() {
  const R = S.R, hasNatal = !!S.natalPoints;
  for (const i of document.querySelectorAll("input[data-rule]")) i.checked = R[i.dataset.rule] !== "off";
  for (const i of document.querySelectorAll("input[data-key]")) if (document.activeElement !== i) i.value = R[i.dataset.key];
  for (const i of document.querySelectorAll("input[data-tog]")) i.checked = !!R[i.dataset.tog];
  for (const s of document.querySelectorAll("select[data-pick]")) s.value = R[s.dataset.pick];
  for (const s of document.querySelectorAll("select[data-mode]")) { const v = R[s.dataset.mode] === "off" ? last[s.dataset.mode] || RULE[s.dataset.mode].on : R[s.dataset.mode]; s.value = v; }
  for (const row of document.querySelectorAll("[data-rule-row]")) { const k = row.dataset.ruleRow, adv = row.querySelector(".adv"), b = row.querySelector(".adj"), open = S.showAll || row.dataset.open === "1";
    adv.hidden = !open; b.hidden = S.showAll; b.setAttribute("aria-expanded", String(open)); b.textContent = open ? "Close" : "Adjust"; row.classList.toggle("off", !RULE[k].plain && R[k] === "off"); }
  $("showAll").checked = S.showAll; $("shadeInPool").checked = R.shadeInPool;
  /* pool */
  const strips = [...E.STRIPS, ...(hasNatal ? ["Natal"] : [])];
  $("poolChk").innerHTML = strips.map((s) => `<label><input type="checkbox" value="${s}"${S.pool.includes(s) ? " checked" : ""}> ${s}</label>`).join("");
  const mine = E.STRIPS.filter((s) => S.pool.includes(s)).join(",");
  for (const b of document.querySelectorAll(".pre[data-pre]")) b.setAttribute("aria-pressed", String(E.PURPOSES[b.dataset.pre].join(",") === mine));
  $("fPool").innerHTML = strips.map((s) => `<label><input type="checkbox" value="${s}"${(Array.isArray(S.finder.pool) ? S.finder.pool : S.pool).includes(s) ? " checked" : ""}> ${s}</label>`).join("");
  /* sets */
  const cur = setName(R, S.own), names = Object.keys(S.own);
  $("set").innerHTML = Object.keys(E.SETS).map((k) => `<option value="${k}">${esc(E.SETS[k].name)}</option>`).join("")
    + (names.length ? `<optgroup label="Your sets">${names.map((n) => `<option value="own:${esc(n)}">${esc(n)}</option>`).join("")}</optgroup>` : "") + (cur === "custom" ? `<option value="custom">Custom (not saved)</option>` : "");
  $("set").value = cur; $("delSet").hidden = !cur.startsWith("own:");
  /* view */
  $("tz").value = S.tz; $("year").value = S.view.year; $("custom").checked = S.view.mode === "custom"; $("yearBox").hidden = S.view.mode === "custom"; $("rangeBox").hidden = S.view.mode !== "custom";
  if (S.view.mode === "custom") { $("from").value = S.view.from || ""; $("to").value = S.view.to || ""; }
  /* chips */
  const list = chips(R, hasNatal);
  $("chips").innerHTML = list.map((c) => c.k === "hours" ? `<span class="chip">${esc(c.text)}</span>` : `<span class="chip">${esc(c.text)}<button type="button" data-chip="${c.k}" aria-label="Switch off: ${esc(c.text)}" title="Switch off">×</button></span>`).join("") || `<span class="chip">No rules switched on</span>`;
  $("natalRule").hidden = !hasNatal; $("natalOff").hidden = !S.natal;
  $("natalNote").textContent = hasNatal ? `Natal strip on${S.natal.name ? " for " + S.natal.name : ""}: Lot of Fortune at ${X.fmtSignDegMin(S.natalPoints.find((p) => p.name === "Lot of Fortune").lon)}. Mars and Saturn count alike.` : "";
  const needPlace = !S.place; $("placeNote").textContent = needPlace ? "Type a latitude and longitude to use the two rising-sign choices." : Math.abs(S.place.lat) > 66 ? "Rising signs are only worked out up to 66° of latitude." : "";
}

/* ---------- computing ---------- */
function setStatus(text, busy) { const s = $("status"); s.textContent = text; s.classList.toggle("busy", !!busy); document.body.classList.toggle("working", !!busy); }
/* run a change: show that the page is working, let the browser paint, then compute and draw */
function refresh(delay) {
  persist(); sync(); clearTimeout(timer);
  const r = rangeOf(S.view); if (r.error) { setStatus(r.error, false); return; }
  setStatus(skyKey === r.from + r.to ? "Working…" : "Working: reading the sky for the whole range…", true);
  timer = setTimeout(() => { try { run(r); } catch (e) { setStatus("Something went wrong: " + (e && e.message || e), false); if (window.console) console.error(e); } }, delay || 30);
}
const noDay = (date) => `${date} does not exist in ${S.tz.replace(/_/g, " ")}: the clocks skipped that day.`;      /* the dates asked for are only a day like that */
function run(r) {
  const t0 = performance.now();
  if (skyKey !== r.from + r.to) { sky = E.skyOf(A); skyKey = r.from + r.to; }
  C = compute({ sky, from: r.from, to: r.to, tz: S.tz, rules: S.R, pool: S.pool.filter((s) => s !== "Natal" || S.natalPoints), natal: S.natalPoints });
  if (!C.dayList.length) { MONTHS = []; setStatus(noDay(r.from), false); $("sum").innerHTML = $("jump").innerHTML = $("cal").innerHTML = ""; $("detail").hidden = true; return; }
  MONTHS = months(C); drawCalendar();
  const ms = Math.round(performance.now() - t0);
  setStatus(`${C.dayList.length} days, ${C.from} to ${C.to}. Times in ${C.z.name.replace(/_/g, " ")}.${storeOk ? "" : " This browser would not save your settings, so they last only until you close the page."}`, false);
  $("status").dataset.ms = ms; document.body.dataset.ready = String(+(document.body.dataset.ready || 0) + 1);
  if (pendingOpen) { const d = pendingOpen; pendingOpen = null; showDay(d, true); } else if (openDate && C.dayList.some((d) => d.date === openDate)) showDay(openDate, false); else { openDate = null; $("detail").hidden = true; }
}

/* ---------- drawing ---------- */
function drawCalendar() {
  const R = C.res.rules, tot = (k) => sum(MONTHS.map((m) => m.counts[k])), today = todayIn(S.tz);
  $("sum").innerHTML = `<div><b>${tot("open")}</b> <span>open pool days</span></div><div><b>${tot("cut")}</b> <span>open but cut</span></div><div><b>${tot("shaded")}</b> <span>open, mostly shaded</span></div><div><b>${tot("part")}</b> <span>part days</span></div>`
    + `<div><b>${Math.floor(tot("clearAwake") / HOUR)}</b> <span>clear waking hours</span></div><p>${C.pool.length ? `The pool is what is left when none of ${esc(C.pool.join(", "))} is struck.` : "No strip is in the pool, so every hour is in it."}${R.shadeInPool ? "" : " Shaded time is not counted."}</p>`;
  $("jump").innerHTML = MONTHS.map((m) => { const n = m.days.length, w = (x) => (100 * x / n).toFixed(1);
    return `<a href="#m-${m.key}" class="mb" title="${esc(m.title)}: ${m.counts.open} open, ${m.counts.cut} open but cut, ${m.counts.shaded} mostly shaded, ${m.counts.part} part days"><span>${m.short}${MONTHS.length > 12 ? " ’" + m.key.slice(2, 4) : ""}</span><b>${m.counts.open}</b><small>${m.counts.cut ? `+${m.counts.cut} cut` : "&nbsp;"}</small><small>${m.counts.shaded ? `+${m.counts.shaded} shaded` : "&nbsp;"}</small><i class="mbar"><i class="mo1" style="width:${w(m.counts.open)}%"></i><i class="mo4" style="width:${w(m.counts.cut)}%"></i><i class="mo2" style="width:${w(m.counts.shaded)}%"></i><i class="mo3" style="width:${w(m.counts.part)}%"></i></i></a>`; }).join("");
  drawLegend();
  const html = [];
  for (const m of MONTHS) {
    const blanks = `<span></span>`.repeat(m.lead), tail = `<span></span>`.repeat(31 - m.lead - m.days.length);
    const head = m.days.map((d) => { const w = new Date(d.date + "T00:00:00Z").getUTCDay(); return `<span class="dn${w === 0 || w === 6 ? " we" : ""}${d.date === today ? " today" : ""}" title="${WD[w]}">${+d.date.slice(8)}<br>${WD[w][0]}</span>`; }).join("");
    const rows = m.rows.map((r) => `<div class="row${r.strip === "Pool" ? " pool" : ""}"><div class="lab">${r.strip === "Pool" ? "POOL" : esc(r.strip)}${r.inPool ? `<abbr title="counts in the pool">*</abbr>` : ""}</div>${blanks}${r.cells.map((x) => {
      const day = +x.date.slice(8), text = x.code === "." || x.code === "/" || (r.strip === "Pool" && x.code === "s") ? day : r.strip === "Pool" && x.code === "-" ? "" : x.code;
      return `<button type="button" class="cell ${x.cls}${x.sup ? " sup" : ""}" data-d="${x.date}" aria-label="${esc(r.strip)} ${day} ${m.title}: ${esc(letterMeaning(r.strip, x.code, R))}${x.sup ? ", supported" : ""}">${text}${x.bar ? `<i class="bar" style="--g:${x.bar}"></i>` : `<i class="bar none"></i>`}</button>`; }).join("")}${tail}</div>`).join("");
    const c = m.counts, longest = m.longest.length ? `<p class="win">Longest in the pool${m.windows > 3 ? ` (of ${m.windows})` : ""}:${m.longest.map((w) => ` <button type="button" class="lnk" data-go="${w.date}">${esc(w.text)}</button>`).join("")}</p>` : `<p class="win">Nothing left in the pool for an hour or more of waking time.</p>`;
    html.push(`<section class="mo" id="m-${m.key}" data-month="${m.key}"><div class="mh"><h2>${esc(m.title)}</h2><span>${c.open} open${c.cut ? `, ${c.cut} cut` : ""}${c.shaded ? `, ${c.shaded} shaded` : ""}${c.part ? `, ${c.part} part` : ""}${c.night ? `, ${c.night} overnight` : ""} · ${Math.floor(c.clearAwake / HOUR)} h clear awake</span></div>`
      + `<div class="scroll"><div class="grid"><div class="row head"><div class="lab"></div>${blanks}${head}${tail}</div>${rows}</div></div>${longest}<div class="slot"></div></section>`);
  }
  $("cal").after($("detail")); $("cal").innerHTML = html.join("");
}
function drawLegend() {
  const R = C.res.rules, on = (of) => E.RULES.filter((r) => r.code && r.code !== "+" && of.includes(r.of) && R[r.k] !== "off").map((r) => `<b>${r.code}</b> ${esc(ruleName(r.k).toLowerCase().replace("mars", "Mars").replace("saturn", "Saturn").replace("moon", "Moon").replace("scorpio", "Scorpio").replace("capricorn", "Capricorn").replace("sun", "Sun"))}`);
  const planets = [...on(["planets"]), ...(R.cazimi && (R.combust !== "off" || R.beams !== "off") ? ["<b>Z</b> a cazimi in its waking hours"] : [])], moon = on(["Moon", "Moon and Sun"]), nat = C.res.strips.Natal ? on(["natal points"]) : [];
  $("legend").innerHTML = `<p class="lg"><span><i class="sw st f-gray">R</i> solid, capital: too little of the day is left; the letter is the rule that strikes most of it</span>`
    + `<span><i class="sw sh f-violet">d</i> dashed, small letter: open, but shaded for more than half</span><span><i class="sw o">7</i> a plain day number: open, ${R.clearH} waking hours or more left</span>`
    + (R.cutH <= R.wakeTo - R.wakeFrom ? `<span><i class="sw o cut">7</i> with a dark corner: open but cut, ${R.cutH} waking hours or more of it struck</span>` : "")
    + `<span><i class="sw p">P</i> part of the day, ${R.partH} h or more</span><span><i class="sw n">N</i> only overnight hours are left (night is marked, never struck)</span>`
    + (R.cazimi ? `<span><i class="sw z">Z</i> a cazimi in waking hours</span>` : "") + (R.sup !== "off" ? `<span><i class="sw o sup">7</i> a plus: supported by Venus or Jupiter</span>` : "")
    + `<span><i class="sw in">7</i> POOL: open day</span>${R.cutH <= R.wakeTo - R.wakeFrom ? `<span><i class="sw in cut">7</i> POOL: open but cut</span>` : ""}<span><i class="sw half">7</i> POOL: open, mostly shaded</span></p>`
    + `<p class="lg"><span><i class="sw wide"><i class="bar" style="--g:linear-gradient(90deg,var(--b2) 0 35%,transparent 35% 65%,var(--b0) 65% 100%)"></i></i> the strip under each cell is that day from midnight to midnight, to scale: solid = struck, hatched = shaded, empty = clear. A day that changes part-way shows the split.</span></p>`
    + `<p class="lg letters">${planets.length ? `<span>Sun and planets: ${planets.join(" · ")}</span>` : ""}${moon.length ? `<span>Moon: ${moon.join(" · ")}${R.mEcl !== "off" ? " (the Sun too)" : ""}</span>` : ""}${nat.length ? `<span>Natal: ${nat.join("")}</span>` : ""}</p>`;
}
const MARK = { strike: ["■", "struck"], shade: ["▨", "shaded"], good: ["◆", "good"], note: ["○", "note"] };
function showDay(date, scroll) {
  const d = C && detail(C, date), box = $("detail"); if (!d) return;
  openDate = date;
  const pc = (x) => (x * 100).toFixed(2) + "%", bar = (r) => `<div class="tl" role="img" aria-label="${esc(r.strip)}: ${esc(r.meaning)}">`
    + r.segs.filter((s) => s[2]).map((s) => `<i class="t${s[2]}" style="left:${pc(s[0])};width:${pc(s[1] - s[0])}"></i>`).join("") + r.good.map((g) => `<i class="tg" style="left:${pc(g[0])};width:${pc(g[1] - g[0])}"></i>`).join("")
    + (d.wake[0] > 0 ? `<i class="nt" style="left:0;width:${pc(d.wake[0])}"></i>` : "") + (d.wake[1] < 1 ? `<i class="nt" style="left:${pc(d.wake[1])};width:${pc(1 - d.wake[1])}"></i>` : "") + `</div>`;
  const R = C.res.rules, i = C.dayList.findIndex((x) => x.date === date), prev = C.dayList[i - 1], next = C.dayList[i + 1], pool = d.rows[0].info;
  const left = (x) => x.clear + x.shaded + x.clearNight + x.shadedNight < MINUTE ? "No time is left in it" : `${span(x.clear)} clear and ${span(x.shaded)} shaded while awake${x.struck >= MINUTE ? ` (${span(x.struck)} struck)` : ""}, ${span(x.clearNight + x.shadedNight)} more overnight`;
  const moon = d.moon.map((x) => x.body ? `${x.aspect} ${x.body}${x.at ? " " + x.at : ` (${x.next})`}` : `void in ${x.sign}${x.at ? " until " + x.at : ""}`), signs = [...new Set(d.moon.map((x) => x.sign))];
  box.innerHTML = `<div class="dh"><h3 tabindex="-1" id="detailTitle">${esc(d.title)}</h3><span class="dnav">${prev ? `<button type="button" data-d="${prev.date}" aria-label="Previous day">‹</button>` : ""}${next ? `<button type="button" data-d="${next.date}" aria-label="Next day">›</button>` : ""}<button type="button" id="detailClose" aria-label="Close">×</button></span></div>`
    + `<p class="verdict"><b>Pool: ${esc(d.rows[0].meaning)}.</b> ${esc(left(pool))}.${Math.abs(d.hoursLong - 24) > 0.01 ? ` The clocks change: this day is ${d.hoursLong} hours long.` : ""}</p>`
    + `<div class="tls"><div class="tr axis"><span></span><div class="ax">${d.ticks.map((t) => `<i style="left:${pc(t.at)}">${t.h}</i>`).join("")}</div></div>`
    + d.rows.map((r) => `<div class="tr${r.strip === "Pool" ? " pool" : ""}"><span>${r.strip === "Pool" ? "POOL" : esc(r.strip)}${r.inPool ? "*" : ""}</span>${bar(r)}</div>`).join("")
    + `<div class="tr key"><span></span><div>solid = struck · hatched = shaded · line below = good · <i class="ntk"></i> dotted band = night (before ${R.wakeFrom}:00${R.wakeTo < 24 ? ` and after ${R.wakeTo}:00` : ""}), marked, not struck</div></div></div>`
    + d.rows.slice(1).map((r) => `<div class="why"><h4>${esc(r.strip)}${r.inPool ? "*" : ""} <span>${esc(r.meaning)}${r.info.supported ? ", supported" : ""}</span></h4>${r.items.length ? `<ul>${r.items.map((x) => `<li class="k-${x.kind}"><span class="mk" aria-hidden="true">${MARK[x.kind][0]}</span><span class="tm">${x.when}</span> <span class="kd">${MARK[x.kind][1]}</span> · ${x.rule === "cazimi" || x.name.toLowerCase() === x.what ? "" : `<b>${esc(x.name)}</b>: `}${esc(x.what)}${x.spec ? `, ${esc(x.spec)}` : ""}${x.notes ? ` <small>(${esc(x.notes)})</small>` : ""}</li>`).join("")}</ul>` : `<p>Nothing on this strip: clear all day.</p>`}</div>`).join("")
    + `<div class="why"><h4>The Moon's road <span>${esc(signs.join(", then "))}</span></h4><p>${esc(moon.join(" · "))}</p>${d.events.length ? `<h4>Also this day</h4><p>${esc(d.events.join(" · "))}</p>` : ""}</div>`;
  box.hidden = false;
  const sec = document.querySelector(`[data-month="${date.slice(0, 7)}"]`); if (sec) sec.querySelector(".slot").appendChild(box);
  for (const c of document.querySelectorAll(".cell.sel")) c.classList.remove("sel");
  for (const c of document.querySelectorAll(`.cell[data-d="${date}"]`)) c.classList.add("sel");
  if (scroll && sec) { sec.scrollIntoView({ block: "start" }); const cell = sec.querySelector(`.cell[data-d="${date}"]`), sc = sec.querySelector(".scroll"); if (cell && sc.scrollWidth > sc.clientWidth) sc.scrollLeft = Math.max(0, cell.offsetLeft - sc.clientWidth / 2); }
}
/* open a day, changing the view first when the day is outside it */
function goTo(date) {
  if (C && C.dayList.some((d) => d.date === date)) return showDay(date, true);
  S.view = { mode: "year", year: +date.slice(0, 4) }; pendingOpen = date; refresh();
}

/* ---------- the hour finder ---------- */
function runFinder() {
  const out = $("fOut"), val = (id) => $(id).value.trim(), picked = (id) => [...$(id).querySelectorAll("input:checked")].map((i) => i.value);
  const pool = picked("fPool").filter((s) => s !== "Natal" || S.natalPoints), asc = picked("fAsc").map(Number), ruler = $("fRuler").checked, min = Number(val("fMin")), moon = $("fMoon").value, struck = $("fStruck").checked;
  const view = rangeOf(S.view), from = val("fFrom") || view.from, to = val("fTo") || view.to, say = (t) => { out.innerHTML = `<p class="note">${esc(t)}</p>`; };
  if (view.error && !(val("fFrom") && val("fTo"))) return say(view.error);
  const r = rangeOf({ mode: "custom", from, to }); if (r.error) return say(r.error);
  if (!(min >= 0.1 && min <= 1000)) return say("The shortest length must be from 0.1 to 1000 hours.");
  if ((asc.length || ruler) && !S.place) return say("The rising-sign choices need a place: type a latitude and a longitude below.");
  if ((asc.length || ruler) && Math.abs(S.place.lat) > 66) return say("Rising signs are only worked out up to 66° of latitude.");
  S.finder = { min, moon, struck, asc, ruler, pool: picked("fPool") }; persist();
  out.innerHTML = `<p class="note busy">Working…</p>`; document.body.classList.add("working");
  setTimeout(() => { try {
    let c = C && C.from === from && C.to === to ? C : null;
    if (!c) { if (finderKey !== from + to) { finderSky = E.skyOf(A); finderKey = from + to; }       /* its own range: its own sky, kept for the next search */
      c = compute({ sky: finderSky, from, to, tz: S.tz, rules: S.R, pool: S.pool.filter((s) => s !== "Natal" || S.natalPoints), natal: S.natalPoints }); }
    if (!c.dayList.length) { document.body.classList.remove("working"); return say(noDay(from)); }
    const o = { pool, min, moonTo: moon === "benefic" ? E.BENEFICS : moon ? [moon] : null, moonToStruck: struck, asc: asc.length ? asc : null, ascRuler: ruler, place: S.place || { lat: 0, lon: 0 }, top: 500 }, f = finder(c, o);
    FOUND = f.list; shown = 0;
    const asked = [`${pool.join(", ") || "nothing"} not struck`, `${min} h or more awake in one piece`]; if (o.moonTo) asked.push(`Moon applying to ${o.moonTo.join(" or ")}, ${struck ? "struck or not" : "itself not struck"}`);
    if (o.asc) asked.push(`${o.asc.map((s) => CW.SIGNS[s]).join(" or ")} rising`); if (ruler) asked.push("ruler of the Ascendant not struck"); if (o.asc || ruler) asked.push(`at ${S.place.lat}, ${S.place.lon}`);
    out.innerHTML = `<p class="note">${esc(c.from)} to ${esc(c.to)} · ${esc(asked.join(" · "))}</p><p class="note" id="fCount">${f.count ? `${f.count} window${f.count === 1 ? "" : "s"}, best first: clear before shaded, then the Moon applying to a benefic that is not struck, then the most waking time.` : `No window fits. ${esc(inTheWay(c, pool))}`}${f.leftOut ? ` ${f.leftOut}${f.count ? " more" : ""} would fit, but the benefic is itself struck: tick “Also when that benefic is itself struck” to see ${f.leftOut === 1 ? "it" : "them"}.` : ""}</p><ol id="fList"></ol><button type="button" id="fMore" hidden>Show more</button>`;
    moreFound();
  } catch (e) { say("Something went wrong: " + (e && e.message || e)); if (window.console) console.error(e); } document.body.classList.remove("working"); }, 30);
}
let FOUND = [], shown = 0, finderSky = null, finderKey = "";
function moreFound() {
  const next = FOUND.slice(shown, shown + 20);
  $("fList").insertAdjacentHTML("beforeend", next.map((w) => `<li><button type="button" class="fw" data-go="${w.date}"><b>${esc(w.head)}</b>${w.lines.map((l) => `<small>${esc(l)}</small>`).join("")}</button></li>`).join(""));
  shown += next.length; $("fMore").hidden = shown >= FOUND.length; if (shown < FOUND.length) $("fMore").textContent = `Show more (${FOUND.length - shown} left)`;
}

/* ---------- the natal box ---------- */
function fillNatalForm() { const n = S.natal || {}; for (const k of ["name", "date", "time", "clockoff", "lat", "lon"]) $("n-" + k).value = n[k] == null ? "" : n[k]; }
function fillProfiles() {
  const p = read(KEY_PROFILES), names = p && typeof p === "object" && !Array.isArray(p) ? Object.keys(p).filter((n) => p[n] && typeof p[n] === "object") : [];
  $("profBox").hidden = !names.length;
  $("prof").innerHTML = `<option value="">Choose…</option>` + names.map((n) => `<option value="${esc(n)}">${esc(n)}</option>`).join("");
}
function useNatal() {
  const r = natalOf({ name: $("n-name").value.trim(), date: $("n-date").value, time: $("n-time").value, clockoff: $("n-clockoff").value, lat: $("n-lat").value, lon: $("n-lon").value }), err = $("natalErr");
  if (r.error) { err.textContent = r.error; err.hidden = false; return; }
  let pts; try { pts = E.natalPoints(A, r.person); } catch (e) { err.textContent = "That chart could not be worked out."; err.hidden = false; return; }
  err.hidden = true; const first = !S.natalPoints; S.natal = r.person; S.natalPoints = pts; if (first && !S.pool.includes("Natal")) S.pool.push("Natal");
  if (!write(KEY_NATAL, r.person)) storeOk = false; refresh();
}

/* ---------- wiring ---------- */
function download(name, type, text) { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
function wire() {
  document.addEventListener("change", (ev) => { const t = ev.target, R = S.R;
    if (t.dataset.rule) { const k = t.dataset.rule; if (t.checked) R[k] = last[k] || RULE[k].on; else { last[k] = R[k]; R[k] = "off"; } return refresh(); }
    if (t.dataset.mode) { const k = t.dataset.mode; if (R[k] === "off") last[k] = t.value; else R[k] = t.value; return refresh(); }
    if (t.dataset.key) { const k = t.dataset.key, d = DIAL[k], v = parseFloat(t.value); if (isNaN(v)) { t.value = R[k]; return; } R[k] = Math.min(d.max, Math.max(d.min, v)); t.value = R[k];
      if (R.wakeTo <= R.wakeFrom) { if (k === "wakeFrom") R.wakeTo = Math.min(24, R.wakeFrom + 1); else R.wakeFrom = Math.max(0, R.wakeTo - 1); } return refresh(); }
    if (t.dataset.tog) { R[t.dataset.tog] = t.checked; return refresh(); }
    if (t.dataset.pick) { R[t.dataset.pick] = t.value; return refresh(); }
    if (t.id === "shadeInPool") { R.shadeInPool = t.checked; return refresh(); }
    if (t.id === "fMoon") { $("fStruck").disabled = !t.value; return; }
    if (t.id === "showAll") { S.showAll = t.checked; persist(); return sync(); }
    if (t.closest("#poolChk")) { S.pool = [...$("poolChk").querySelectorAll("input:checked")].map((i) => i.value); return refresh(); }
    if (t.id === "tz") { S.tz = t.value; return refresh(); }
    if (t.id === "year") { const y = Math.round(Number(t.value)); if (y >= 1900 && y <= 2100) { S.view.year = y; refresh(); } else setStatus("The year must be from 1900 to 2100.", false); return; }
    if (t.id === "custom") { if (t.checked) { const r = rangeOf({ mode: "year", year: S.view.year }); S.view = { mode: "custom", year: S.view.year, from: S.view.from || r.from, to: S.view.to || r.to }; } else S.view.mode = "year"; return refresh(); }
    if (t.id === "from" || t.id === "to") { S.view[t.id] = t.value; return refresh(); }
    if (t.id === "set") { const v = t.value; if (v === "custom") return; S.R = v.startsWith("own:") ? cleanRules(S.own[v.slice(4)]) : builtIn(v, R); return refresh(); }
    if (t.id === "lat" || t.id === "lon") { const la = $("lat").value.trim(), lo = $("lon").value.trim(), a = Number(la), b = Number(lo);
      S.place = la !== "" && lo !== "" && isFinite(a) && isFinite(b) && Math.abs(a) < 90 && Math.abs(b) <= 180 ? { lat: a, lon: b } : null; persist(); return sync(); }
    if (t.id === "prof" && t.value) { const p = (read(KEY_PROFILES) || {})[t.value]; if (p) { $("n-name").value = t.value; for (const k of ["date", "time", "clockoff", "lat", "lon"]) $("n-" + k).value = p[k] == null ? "" : p[k]; } }
  });
  document.addEventListener("click", (ev) => { const t = ev.target.closest("button,a"); if (!t) return;
    if (t.dataset.d) return showDay(t.dataset.d, false);
    if (t.dataset.go) return goTo(t.dataset.go);
    if (t.dataset.adj) { const row = t.closest("[data-rule-row]"); row.dataset.open = row.dataset.open === "1" ? "0" : "1"; return sync(); }
    if (t.dataset.chip) { const k = t.dataset.chip; if (k === "cazimi") S.R.cazimi = false; else { last[k] = S.R[k]; S.R[k] = "off"; } return refresh(); }
    if (t.dataset.pre) { const keep = S.pool.includes("Natal") ? ["Natal"] : []; S.pool = E.PURPOSES[t.dataset.pre].concat(keep); return refresh(); }
    if (t.id === "prevY" || t.id === "nextY") { const y = S.view.year + (t.id === "prevY" ? -1 : 1); if (y >= 1900 && y <= 2100) { S.view.year = y; refresh(); } return; }
    if (t.id === "detailClose") { openDate = null; $("detail").hidden = true; for (const c of document.querySelectorAll(".cell.sel")) c.classList.remove("sel"); return; }
    if (t.id === "saveSet") { const n = $("setName").value.trim().slice(0, 40), note = $("setNote"); if (!n) { note.textContent = "Give the set a name first."; return; }
      S.own[n] = { ...S.R }; note.textContent = write(KEY_SETS, S.own) ? `Saved “${n}” in this browser.` : "This browser would not save it, so it lasts only until you close the page."; $("setName").value = ""; return sync(); }
    if (t.id === "delSet") { const v = $("set").value; if (v.startsWith("own:")) { delete S.own[v.slice(4)]; write(KEY_SETS, S.own); $("setNote").textContent = "Set deleted. The rules in force stay as they are."; sync(); } return; }
    if (t.id === "todayBtn") return goTo(todayIn(S.tz));
    if (t.id === "fGo") return runFinder();
    if (t.id === "fMore") return moreFound();
    if (t.id === "natalUse") return useNatal();
    if (t.id === "natalOff") { S.natal = null; S.natalPoints = null; S.pool = S.pool.filter((s) => s !== "Natal"); write(KEY_NATAL, null); fillNatalForm(); return refresh(); }
    if (t.id === "csvBtn" && C) return download(`elect-${C.from}-to-${C.to}.csv`, "text/csv", toCsv(C));
    if (t.id === "icsBtn" && C) return download(`elect-pool-${C.from}-to-${C.to}.ics`, "text/calendar", toIcs(C));
  });
}

buildFixed(); wire(); refresh();
window.SeidanElectPage.state = () => ({ S, C, MONTHS, FOUND });      /* for checking from outside; nothing reads it */
})();
