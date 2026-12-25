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
     calculador.elect.v1         rules in force, set chosen, pool, zone, view, place, finder choices, open folds
     calculador.elect.sets.v1    the visitor's own named rule sets
     calculador.elect.natal.v1   the optional natal chart typed into this page
   calculador.profiles.v1 (the main site's saved charts) is read to offer them in the natal box, never written.
   Any of them may hold anything (an older version, half a file): cleanState, cleanSets and natalOf take what has
   the right type and range and drop the rest. The sets are read afresh before every change, so two tabs do not
   wipe each other's, and "Saved" is only said after reading the set back.

   WHAT IS ON SCREEN   C is the run the page shows, and null whenever the page shows none: before the first, while
   a new one is worked out, and while the dates or the year cannot be used (blank). Files are made from C alone,
   and their buttons are off while it is null, so a file always holds what is on screen.

   KEYBOARD   Each row of the calendar is one Tab stop; the arrow keys, Home and End move along it (neighbour).
   Whatever is drawn anew puts the focus back on the same control, or on its nearest neighbour.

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

const MINUTE = 60e3, HOUR = 36e5, DAY = 864e5, { clock, stamp, stampBy, fromTo } = E;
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
const HELP = { cutH: "Struck waking hours that mark an open or shaded day as cut; 24 = never", shadeInPool: "Shaded time counts in the pool", supEncl: "Enclosure by Venus and Jupiter counts (within the degrees of the enclosure rule)", boundsMode: "Counts when the planet is", voidBy: "Void means" };
const PICK = { mal: "in the bounds of Mars or Saturn", own: "not in its own bounds", sign: "no aspect before she leaves the sign", orb: "not in orb of any applying aspect", 30: "no aspect within her next 30°" };
const DIAL = {}; for (const r of E.RULES) { if (!r.plain) DIAL[r.k] = { mode: r }; for (const d of r.dials) DIAL[d.k] = d; }
const RULE = {}; for (const r of E.RULES) RULE[r.k] = r; RULE.cazimi = { k: "cazimi", name: "Cazimi", code: "Z" };
const ruleName = (k) => LABEL[k] || (RULE[k] ? RULE[k].name : k);
const modesOf = (k) => k === "sup" ? ["off", "mark"] : ["off", "shade", "strike"];

/* ---------------- what storage may hold ----------------
   plain: an object that is not an array. numIn: a number from lo to hi, also when it was stored as text; else null */
const plain = (x) => !!x && typeof x === "object" && !Array.isArray(x), has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const toNum = (v) => typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
const numIn = (v, lo, hi) => { const n = toNum(v); return n >= lo && n <= hi ? n : null; };
/* anything -> a full, valid rule object (unknown keys dropped, numbers kept in range) */
function cleanRules(raw) {
  const R = { ...E.DEFAULTS }; if (!plain(raw)) return R;
  for (const k of Object.keys(E.DEFAULTS)) { if (!has(raw, k)) continue; const d = DIAL[k], v = raw[k]; if (!d) continue;
    if (d.mode) { if (modesOf(k).includes(v)) R[k] = v; }
    else if (d.yes) { if (typeof v === "boolean") R[k] = v; }
    else if (d.pick) { if (["string", "number"].includes(typeof v) && d.pick.includes(String(v))) R[k] = String(v); }
    else { const n = toNum(v); if (isFinite(n)) R[k] = Math.min(d.max, Math.max(d.min, n)); } }
  if (R.wakeTo <= R.wakeFrom) R.wakeTo = Math.min(24, R.wakeFrom + 1);
  return R;
}
/* the visitor's own sets, name -> rules as stored. A Map, so that a set may be called __proto__ or constructor; setsOut
   gives the object to store. Entries that are no rules are dropped */
const cleanSets = (raw) => new Map(plain(raw) ? Object.entries(raw).filter(([n, r]) => n.trim() && plain(r)) : []);
const setsOut = (sets) => Object.fromEntries(sets);
const okZone = (tz) => { try { return typeof tz === "string" && !!tz && !!E.zone(tz); } catch (e) { return false; } };
const ROWS = [...E.STRIPS, "Natal"], MOONTO = ["", "benefic", "Venus", "Jupiter"], FOLDS = ["about", "rules", "more", "sets", "finder", "natal", "legend"];
/* calculador.elect.v1, whatever it holds -> the page's settings. year, tz: what to start with when none is stored */
function cleanState(raw, year, tz) {
  const part = (k) => plain(raw) && plain(raw[k]) ? raw[k] : {}, s = plain(raw) ? raw : {}, v = part("view"), f = part("finder"), rows = (l) => Array.isArray(l) ? ROWS.filter((r) => l.includes(r)) : null;
  const y = numIn(v.year, ...YEARS), view = { mode: v.mode === "custom" ? "custom" : "year", year: y === null ? year : Math.round(y), from: okDate(v.from) ? v.from : "", to: okDate(v.to) ? v.to : "" }; if (rangeOf(view).error) view.mode = "year";
  const lat = numIn(part("place").lat, -89.999999, 89.999999), lon = numIn(part("place").lon, -180, 180), pool = rows(s.pool) || E.PURPOSES.money.slice(), own = rows(f.pool), min = numIn(f.min, 0.1, 1000);
  return { R: cleanRules(s.rules), picked: typeof s.set === "string" ? s.set : null, pool, tz: okZone(s.tz) ? s.tz : tz, view, place: lat === null || lon === null ? null : { lat, lon }, showAll: s.showAll === true,
    open: Object.fromEntries(FOLDS.filter((k) => typeof part("open")[k] === "boolean").map((k) => [k, part("open")[k]])),
    finder: { min: min === null ? 1 : min, moon: MOONTO.includes(f.moon) ? f.moon : "", struck: f.struck === true, ruler: f.ruler === true, asc: Array.isArray(f.asc) ? f.asc.filter((n) => Number.isInteger(n) && n >= 0 && n < 12) : [], pool: own && own.join() !== pool.join() ? own : null } };
}
const builtIn = (k, R) => ({ ...E.DEFAULTS, ...E.SETS[k].set, ...Object.fromEntries(DAYKEYS.map((d) => [d, R[d]])) });
/* which set the rules in force are: "common" ... "wide", "own:NAME", or "custom". A built-in set leaves the visitor's day
   alone, so its day settings are not asked about; an own set holds everything, so everything has to match. picked: the set last
   chosen, which wins while it still fits, since two sets may hold the same rules; otherwise an own set comes first, as it says more */
function setName(R, own, picked) {
  const all = Object.keys(E.DEFAULTS), rest = all.filter((k) => !DAYKEYS.includes(k)), same = (o, keys) => keys.every((k) => R[k] === o[k]);
  const fits = [...(own instanceof Map ? own : Object.entries(own || {}))].filter(([, r]) => same(cleanRules(r), all)).map(([n]) => "own:" + n).concat(Object.keys(E.SETS).filter((k) => same({ ...E.DEFAULTS, ...E.SETS[k].set }, rest)));
  return fits.includes(picked) ? picked : fits[0] || "custom";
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
/* what keeps an hour out of the pool: a strike, and shade too when shaded time does not count */
const barred = (R) => R.shadeInPool ? "struck" : "struck or shaded";
const inward = (w) => [Math.ceil(w.start / MINUTE) * MINUTE, Math.floor(w.end / MINUTE) * MINUTE];
const span = (ms) => { const m = Math.floor(ms / MINUTE), h = Math.floor(m / 60); return h >= 48 ? `${Math.floor(h / 24)} d${h % 24 ? ` ${h % 24} h` : ""}` : h >= 10 ? `${h} h` : h ? `${h} h${m % 60 ? ` ${m % 60} m` : ""}` : `${m} m`; };
const hours = (ms) => `${Math.floor(ms / HOUR + 1e-6)} h`, awakeText = (ms) => (ms >= 10 * HOUR ? hours(ms) : span(ms)) + " awake";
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
   piece is never drawn narrower than 6% of the cell (86 minutes), so a short one can still be seen: the legend says so. */
function barCss(segs) {
  if (segs.every((s) => s[2] === 0)) return "";
  const stops = []; let at = 0;
  for (const [a, b, tier] of segs) { const from = Math.max(a, at), to = Math.min(1, Math.max(b, from + (tier ? 0.06 : 0))); if (to <= from) continue;
    stops.push(`${["var(--b0)", "transparent", "var(--b2)"][tier]} ${(from * 100).toFixed(1)}% ${(to * 100).toFixed(1)}%`); at = to; }
  return `linear-gradient(90deg,${stops.join(",")})`;
}
/* what a day letter means, in words. cut: the day's own flag, for a small letter that cannot show it */
function letterMeaning(strip, code, R, cut) {
  const pool = strip === "Pool", only = pool && !R.shadeInPool ? "clear " : "";
  if (code === ".") return `open: ${R.clearH} ${only}waking hours or more left`;
  if (code === "/") return `open but cut: ${R.cutH} waking hours or more of it ${pool ? barred(R) : "struck"}`;
  if (code === "P") return `part of the day: ${R.partH} ${only}waking hours or more left`;
  if (code === "N") return `only ${only}overnight hours left`;
  if (code === "Z") return "a cazimi falls in its waking hours";
  const holes = `, and cut: ${R.cutH} waking hours or more of it struck`;
  if (pool) return code === "s" ? "open, but shaded for more than half of it" : code === "%" ? `open, but shaded for more than half of it${holes}` : "nothing worth having left";
  const r = E.RULES.find((x) => x.code === code.toUpperCase() && (strip === "Natal" ? x.of === "natal points" : strip === "Moon" ? x.of !== "planets" && x.of !== "natal points" : x.of === "planets" || x.of === "Moon and Sun"));
  const name = r ? ruleName(r.k).toLowerCase().replace("mars", "Mars").replace("saturn", "Saturn").replace("moon", "Moon").replace("scorpio", "Scorpio").replace("capricorn", "Capricorn").replace("sun", "Sun").replace("venus", "Venus").replace("jupiter", "Jupiter") : code;
  return code === code.toUpperCase() ? `too little left; mostly ${name}` : `open, but mostly shaded: ${name}${cut ? holes : ""}`;
}
/* how a cell looks. cut (days() says which) adds the dark corner, whatever the letter */
const cellClass = (strip, code, cut) => (strip === "Pool" ? ({ ".": "in", "/": "in", s: "half", "%": "half", P: "p", N: "n", "-": "out" }[code] || "out")
  : code === "." || code === "/" ? "o" : code === "Z" ? "z" : code === "P" ? "p" : code === "N" ? "n" : (code === code.toUpperCase() ? "st" : "sh") + " f-" + (FAM[code.toUpperCase()] || "gray")) + (cut ? " cut" : "");
/* months of the range: [{ key "2027-03", title, lead, days, rows: [{ strip, inPool, cells: [{ date, code, cls, bar, sup, cut }] }], counts, longest }]
   lead: how many days of the month come before the first one shown. A day the zone skipped is in neither.
   counts: pool days by letter, each day in one of them: open . , cut / , shaded s, both % (shaded and cut), part, night, none */
function months(c) {
  const names = [...Object.keys(c.res.strips), "Pool"], out = [], at = {}, P = E.pieces(c.res, c.pool); for (const s of names) at[s] = {};
  for (let i = 0; i < c.dayList.length;) {
    let j = i; const key = c.dayList[i].date.slice(0, 7); while (j < c.dayList.length && c.dayList[j].date.startsWith(key)) j++;
    const D = c.dayList.slice(i, j); i = j;
    const rows = names.map((s) => ({ strip: s, inPool: c.pool.includes(s), cells: D.map((d) => { const x = d.strips[s]; return { date: d.date, code: x.code, cls: cellClass(s, x.code, x.cut), bar: barCss(segments(c.T[s], d, at[s])), sup: x.supported, cut: x.cut }; }) }));
    const codes = D.map((d) => d.strips.Pool.code), n = (x) => codes.filter((y) => y === x).length, a = D[0].start, b = D[D.length - 1].end;
    const W = P.filter((x) => x.end > a && x.start < b).map((x) => ({ ...x, start: Math.max(x.start, a), end: Math.min(x.end, b), more: [x.start < a || x.start <= c.res.from, x.end > b || x.end >= c.res.to] }))
      .map((x) => ({ ...x, awake: E.awake(D, x.start, x.end) })).sort((p, q) => p.tier - q.tier || q.awake - p.awake || p.start - q.start).filter((x) => E.awakePiece(D, x.start, x.end) >= Math.min(1, c.res.rules.partH) * HOUR);
    out.push({ key, title: `${MO[+key.slice(5) - 1]} ${key.slice(0, 4)}`, short: MO[+key.slice(5) - 1].slice(0, 3), lead: E.daysBefore(c.z, D[0].date).length, days: D, rows,
      counts: { open: n("."), cut: n("/"), shaded: n("s"), both: n("%"), part: n("P"), night: n("N"), none: n("-"), clearAwake: sum(D.map((d) => d.strips.Pool.clear)), shadedAwake: sum(D.map((d) => d.strips.Pool.shaded)) },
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
  if (before) notes.push(x.open[0] && x.start <= c.res.from ? "since before this calendar starts" : `since ${stampBy(z, s, day.start)}`);
  if (after) notes.push(x.open[1] && x.end >= c.res.to ? "runs past this calendar" : `until ${stampBy(z, e, day.start)}`);
  return { all, notes: notes.join(", ") };
}
/* what is left of a pool day, in words. With shaded time out of the pool only clear time is */
function leftText(x, R) {
  const few = (ms, word) => ms >= MINUTE ? [`${span(ms)} ${word}`] : [];
  if (!R.shadeInPool) { const lost = few(x.shaded, "shaded").concat(few(x.struck, "struck")); return x.clear + x.clearNight < MINUTE ? "No clear time is left in it" : `${span(x.clear)} clear while awake${lost.length ? ` (${lost.join(" and ")})` : ""}, ${span(x.clearNight)} more overnight`; }
  return x.clear + x.shaded + x.clearNight + x.shadedNight < MINUTE ? "No time is left in it" : `${span(x.clear)} clear and ${span(x.shaded)} shaded while awake${few(x.struck, "struck").map((t) => ` (${t})`).join("")}, ${span(x.clearNight + x.shadedNight)} more overnight`;
}
/* everything the panel of one day shows: { day, title, left, ticks, wake, nights, twice, rows: [{ strip, info, meaning, segs, good, items }], moon, events }.
   twice: the zone had this date twice (Kwajalein, 1969-09-30), so the hours run from 0 to 24 and once more; again is how long after the first round */
function detail(c, date) {
  const day = c.dayList.find((d) => d.date === date); if (!day) return null;
  const z = c.z, len = day.end - day.start, fr = (t) => (Math.min(Math.max(t, day.start), day.end) - day.start) / len, [y, m, d] = date.split("-").map(Number), R = c.res.rules;
  const twice = day.wakes.length > 1, again = twice ? day.wakes[1][1] - day.wakes[0][1] : 0, nights = []; let up = 0; for (const [a, b] of day.wakes) { if (fr(a) > up) nights.push([up, fr(a)]); up = fr(b); } if (up < 1) nights.push([up, 1]);
  const rows = ["Pool", ...Object.keys(c.res.strips)].map((s) => {
    const list = s === "Pool" ? [] : c.res.strips[s].filter((x) => x.end > day.start && x.start < day.end), info = day.strips[s];
    return { strip: s, inPool: c.pool.includes(s), info, meaning: letterMeaning(s, info.code, R, info.cut), segs: segments(c.T[s], day, {}),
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
  return { day, date, title: `${WD[w.getUTCDay()]} ${w.getUTCDate()} ${MO[w.getUTCMonth()]} ${w.getUTCFullYear()}`, hoursLong: len / HOUR, left: leftText(day.strips.Pool, R), twice, nights,
    ticks: [...[0, 6, 12, 18].map((h) => [h, 0]), ...(twice ? [6, 12, 18].map((h) => [h, again]) : []), [24, 0]].map(([h, more]) => ({ h, at: fr(z.at(y, m, d, h) + more) })), wake: [fr(day.wake[0]), fr(day.wake[1])], rows,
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
      lines: [...E.joins(c.z, w), ...E.beyond(c.res, w), E.moonLine(c.res, c.z, s, e), ...because(c, [...new Set([...o.pool, ...(o.ascRuler ? [w.ruler] : [])])], w, s, e)].filter(Boolean) }; }) };
}
/* which strip of the asked pool is in the way most, for "nothing fits" */
function inTheWay(c, pool) {
  if (!pool.length) return "";
  const { from, to, rules } = c.res, [s, x] = pool.map((p) => [p, sum(c.T[p].filter((t) => t.tier > (rules.shadeInPool ? 1 : 0)).map((t) => t.end - t.start)) / (to - from)]).sort((a, b) => b[1] - a[1])[0];
  return `Of these, ${s === "Moon" || s === "Sun" ? "the " : ""}${s === "Natal" ? "the natal strip" : s} is ${barred(rules)} most: ${Math.round(x * 100)}% of the time.`;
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
/* the windows of the pool with an hour or more awake in one piece. more: [the range cuts it off at the start, at the end] */
const poolWindows = (c) => E.pieces(c.res, c.pool).filter((x) => E.awakePiece(c.dayList, x.start, x.end) >= Math.min(1, c.res.rules.partH) * HOUR).map((x) => ({ ...x, awake: E.awake(c.dayList, x.start, x.end), more: [x.start <= c.res.from, x.end >= c.res.to] }));
/* RFC 5545, 3.1: no line is longer than 75 octets. What is longer goes on after a line end and one space, cut between characters, never inside one */
function fold(line) {
  const size = (ch) => { const p = ch.codePointAt(0); return p < 0x80 ? 1 : p < 0x800 ? 2 : p < 0x10000 ? 3 : 4; }, out = []; let row = "", n = 0;
  for (const ch of line) { if (n + size(ch) > 75) { out.push(row); row = " "; n = 1; } row += ch; n += size(ch); }
  return out.concat(row).join("\r\n");
}
/* those windows as a calendar file (RFC 5545): UTC instants, rounded inward to the minute. now: when the file is made. A window
   that the range cuts off says so in its title and in its text; the same window gets the same UID in every file for that pool */
function toIcs(c, now) {
  const t = (ms) => new Date(ms).toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z", text = (s) => s.replace(/([\\;,])/g, "\\$1").replace(/\r\n|[\r\n]/g, "\\n"), made = t(now === undefined ? Date.now() : now);
  const L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//seidan//elect page v1//EN", "CALSCALE:GREGORIAN"];
  for (const w of poolWindows(c)) { const [s, e] = inward(w), [early, late] = w.more, how = E.joins(c.z, w); if (e <= s) continue;
    const cut = early || late ? [`The dates asked for are ${c.from} to ${c.to}; this window ${[...(early ? ["was already open before them"] : []), ...(late ? ["goes on after them"] : [])].join(" and ")}`] : [];
    L.push("BEGIN:VEVENT", `UID:elect-${t(s)}-${t(e)}-${c.pool.join("-").toLowerCase() || "all"}@seidan`, `DTSTAMP:${made}`, `DTSTART:${t(s)}`, `DTEND:${t(e)}`, `SUMMARY:${text(`Pool ${w.tier ? "shaded" : "clear"} (${c.pool.join(", ") || "no strips"})${early ? ", open since before" : ""}${late ? ", and on" : ""}`)}`,
      `DESCRIPTION:${text([awakeText(w.awake), ...cut, ...how, ...(how.length ? [`clock times in ${c.z.name.replace(/_/g, " ")}`] : []), moonSigns(c, s, e), ...because(c, c.pool, w, s, e)].filter(Boolean).join(". "))}`, "TRANSP:TRANSPARENT", "END:VEVENT"); }
  return L.concat("END:VCALENDAR").map(fold).join("\r\n") + "\r\n";
}

/* ---------------- input checks ---------------- */
const okDate = (s) => { const m = typeof s === "string" && /^(\d{4})-(\d{2})-(\d{2})$/.exec(s); if (!m) return false; const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])); return d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3]; };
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
/* a view that holds this date too -> { view, say, back }: the year it lies in, or the visitor's own dates made longer to the end (or
   start) of its month; that month alone when the two are too far apart, or when the dates typed cannot be used. was: the dates to
   speak of and to go back to, if they are not the view's. A visitor's dates are never dropped without a word */
function viewWith(view, date, was) {
  const [y, m] = date.split("-").map(Number), first = date.slice(0, 8) + "01", last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10), w = was || view, named = (v) => v.mode === "custom" ? (rangeOf(v).error ? "the dates you had typed" : `${v.from} to ${v.to}`) : String(v.year), back = named(w);
  if (view.mode !== "custom") return { view: { ...view, year: y }, say: `Now showing ${y}, the year of the day you opened.`, back };
  const old = rangeOf(view), wide = old.error ? null : { ...view, from: first < old.from ? first : old.from, to: last > old.to ? last : old.to };
  if (wide && !rangeOf(wide).error) return { view: wide, say: `The dates shown now run from ${wide.from} to ${wide.to}, because the day you opened lies outside ${back}.`, back };
  return { view: { ...view, from: first, to: last }, say: `Now showing ${first} to ${last}, the month of the day you opened. ${old.error ? "The dates you had typed cannot be used." : `It is too far from ${back} to show both.`}`, back };
}
/* the natal form -> { person } or { error }; fields as the main site's form */
function natalOf(f) {
  if (!plain(f)) f = {};
  const p = { name: typeof f.name === "string" ? f.name.slice(0, 80) : "", date: f.date, time: f.time, clockoff: toNum(f.clockoff), lat: toNum(f.lat), lon: toNum(f.lon) };
  if (!okDate(p.date) || +p.date.slice(0, 4) < 1583 || +p.date.slice(0, 4) > 2999) return { error: "The date must be a real date from 1583 to 2999." };
  if (typeof p.time !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(p.time)) return { error: "The clock time must be HH:MM." };
  if (!isFinite(p.clockoff) || Math.abs(p.clockoff) > 14) return { error: "Clock UTC offset must be a number from -14 to +14." };
  if (!isFinite(p.lat) || Math.abs(p.lat) >= 90) return { error: "Latitude must be between -90 and 90." };
  if (!isFinite(p.lon) || Math.abs(p.lon) > 180) return { error: "Longitude must be between -180 and 180." };
  return { person: p };
}

const PAGE = { MAIN, DAYKEYS, DESC, FAM, STEP, DIAL, ruleName, modesOf, cleanRules, cleanSets, setsOut, cleanState, builtIn, setName, chips, compute, span, fromTo, inward, awakeText, barred,
  segments, barCss, letterMeaning, cellClass, months, specific, leftText, detail, finder, inTheWay, toCsv, toIcs, fold, poolWindows, rangeOf, viewWith, natalOf, okDate, esc };
if (IS_NODE) { module.exports = PAGE; return; }
window.SeidanElectPage = PAGE;

/* =====================================================================================================
   The page
   ===================================================================================================== */
const $ = (id) => document.getElementById(id), every = (sel, box) => [...(box || document).querySelectorAll(sel)], A = window.Astronomy;
const KEY = "calculador.elect.v1", KEY_SETS = "calculador.elect.sets.v1", KEY_NATAL = "calculador.elect.natal.v1", KEY_PROFILES = "calculador.profiles.v1";
const held = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, read = (k) => { try { return JSON.parse(held(k)); } catch (e) { return null; } };
const write = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };

/* ---------- state ---------- */
const now = new Date();
let zones; try { zones = Intl.supportedValuesOf("timeZone"); } catch (e) { zones = ["America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles", "Pacific/Honolulu", "Europe/London", "Europe/Berlin", "Asia/Seoul", "Asia/Tokyo", "Australia/Sydney"]; }
let browserZone = "UTC"; try { const b = Intl.DateTimeFormat().resolvedOptions().timeZone; if (okZone(b)) browserZone = b; } catch (e) { /* stays UTC */ }
/* R: the rules in force. picked: the set they came from, while they still fit it. finder.pool: the finder's own rows, or null while they follow the pool */
const S = { ...cleanState(read(KEY), now.getFullYear() + (now.getMonth() === 11 ? 1 : 0), browserZone), own: new Map(), natal: null, natalPoints: null };
for (const z of [S.tz, browserZone, "UTC"]) if (!zones.includes(z)) zones = [z, ...zones];
{ const n = read(KEY_NATAL), r = n ? natalOf(n) : null; if (r && r.person) { try { S.natalPoints = E.natalPoints(A, r.person); S.natal = r.person; } catch (e) { /* no chart then */ } } }
const last = {};                               /* the mode a rule had before it was switched off */
/* C: the run on screen, or null (see the top of this file). LASTRUN: the newest one, for state() only. trouble: why nothing is shown, when that is not
   the dates' fault. moved: what the dates were before a day outside them was opened: { view, say, back, opener } */
let C = null, LASTRUN = null, MONTHS = [], sky = null, skyKey = "", openDate = null, openRow = "Pool", pendingOpen = null, timer = 0, storeOk = true, natalKept = true, trouble = "", moved = null;
const persist = () => { storeOk = write(KEY, { rules: S.R, set: S.picked, pool: S.pool, tz: S.tz, view: S.view, place: S.place, showAll: S.showAll, open: S.open, finder: S.finder }); };
const todayIn = (tz) => { try { return E.zone(tz).wall(Date.now()).toISOString().slice(0, 10); } catch (e) { return ""; } };

/* ---------- own rule sets ---------- */
const loose = new Map();                       /* sets this browser refused to keep: they last as long as the page */
function loadSets() { S.own = new Map([...cleanSets(read(KEY_SETS)), ...loose].map(([n, r]) => [n, cleanRules(r)])); }
/* both read the store afresh, change the one set, write, and read it back -> what to tell the visitor */
function saveSet(name) {
  const all = cleanSets(read(KEY_SETS)), there = all.has(name) || loose.has(name), broken = held(KEY_SETS) !== null && !plain(read(KEY_SETS)), rules = { ...S.R };
  for (const [n, r] of loose) all.set(n, r); all.set(name, rules);
  const kept = write(KEY_SETS, setsOut(all)) && JSON.stringify(cleanSets(read(KEY_SETS)).get(name)) === JSON.stringify(rules);
  if (kept) loose.clear(); else loose.set(name, rules);
  loadSets(); S.picked = "own:" + name; persist();
  return kept ? `Saved “${name}” in this browser${there ? ", in place of the set that had that name" : ""}.${broken ? " The list of sets that was stored here could not be read, so it starts afresh." : ""}` : `This browser would not keep “${name}” (its storage is full or switched off), so it lasts only until you close the page.`;
}
function deleteSet(name) {
  const all = cleanSets(read(KEY_SETS)); loose.delete(name); const gone = !all.delete(name) || (write(KEY_SETS, setsOut(all)) && !cleanSets(read(KEY_SETS)).has(name));
  loadSets(); S.picked = null; persist(); return gone ? `Deleted “${name}”. The rules in force stay as they are.` : `This browser would not delete “${name}”, so it is still in the list.`;
}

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
  const F = S.finder; $("fMin").value = F.min; $("fMoon").value = F.moon; $("fStruck").checked = F.struck; $("fStruck").disabled = !F.moon; $("fRuler").checked = F.ruler;
  for (const i of every("#fAsc input")) i.checked = F.asc.includes(+i.value);
  if (S.place) { $("lat").value = S.place.lat; $("lon").value = S.place.lon; }
  for (const d of every("details[data-fold]")) { const k = d.dataset.fold; if (has(S.open, k)) d.open = S.open[k]; else if (k === "rules") d.open = window.innerWidth >= 700;
    d.addEventListener("toggle", () => { S.open[k] = d.open; persist(); }); }
  fillNatalForm(); fillProfiles();
}

/* ---------- keeping the controls in step with the state ---------- */
/* put a value in a box, unless someone is typing there: then it no longer holds what was last put in */
const put = (i, v) => { if (document.activeElement !== i || i.value === i.dataset.was) { i.value = v; i.dataset.was = i.value; } };
const ticked = (id) => every(`#${id} input:checked`).map((i) => i.value);
/* a row of ticks, one for each strip. Made anew only when the strips change (a chart comes or goes), so the keyboard keeps its place */
function tickRow(id, strips, on) {
  const box = $(id); if (box.dataset.strips !== strips.join()) { box.innerHTML = strips.map((s) => `<label><input type="checkbox" value="${s}"> ${s}</label>`).join(""); box.dataset.strips = strips.join(); }
  for (const i of every("input", box)) i.checked = on.includes(i.value);
}
/* the finder's rows follow the pool until someone ticks them otherwise; then they are the finder's own, whatever else changes on the
   page. Read off the page before anything is drawn over them */
let drawnRows = null;
function finderRows() { const rows = ticked("fPool"); if (drawnRows !== null && rows.join() !== drawnRows) { S.finder.pool = rows.join() === S.pool.join() ? null : rows; drawnRows = rows.join(); } $("fSame").hidden = !S.finder.pool; }
let setList = "";
function fillSets(cur) {
  const names = [...S.own.keys()], sig = JSON.stringify([names, cur === "custom"]), box = $("set"), option = (value, text) => { const o = document.createElement("option"); o.value = value; o.textContent = text; return o; };
  if (sig !== setList) { setList = sig; box.innerHTML = ""; for (const k in E.SETS) box.appendChild(option(k, E.SETS[k].name));
    if (names.length) { const g = document.createElement("optgroup"); g.label = "Your sets"; for (const n of names) g.appendChild(option("own:" + n, n)); box.appendChild(g); }
    if (cur === "custom") box.appendChild(option("custom", "Custom (not saved)")); }
  box.value = cur; $("delSet").hidden = !cur.startsWith("own:");
}
/* the chips. When the one in use goes, the keyboard moves to the one that takes its place, or to the last, or to the box */
function drawChips(R, hasNatal) {
  const box = $("chips"), a = document.activeElement, old = every("button", box), at = old.indexOf(a), k = at < 0 ? "" : a.dataset.chip, html = chips(R, hasNatal).map((c) => c.k === "hours" ? `<span class="chip">${esc(c.text)}</span>` : `<span class="chip">${esc(c.text)}<button type="button" data-chip="${c.k}" aria-label="Switch off: ${esc(c.text)}" title="Switch off">×</button></span>`).join("");
  if (box.dataset.shown === html) return; box.innerHTML = html; box.dataset.shown = html;
  if (at >= 0) { const L = every("button", box); (L.find((b) => b.dataset.chip === k) || L[Math.min(at, L.length - 1)] || box).focus(); }
}
const movedHtml = () => moved ? `${esc(moved.say)} <button type="button" class="pre" data-back>Back to ${esc(moved.back)}</button>` : "";
function sync() {
  const R = S.R, V = S.view, hasNatal = !!S.natalPoints, bad = rangeOf(V).error || "", custom = V.mode === "custom";
  for (const i of every("input[data-rule]")) i.checked = R[i.dataset.rule] !== "off";
  for (const i of every("input[data-key]")) put(i, String(R[i.dataset.key]));
  for (const i of every("input[data-tog]")) i.checked = !!R[i.dataset.tog];
  for (const s of every("select[data-pick]")) s.value = R[s.dataset.pick];
  for (const s of every("select[data-mode]")) s.value = R[s.dataset.mode] === "off" ? last[s.dataset.mode] || RULE[s.dataset.mode].on : R[s.dataset.mode];
  for (const row of every("[data-rule-row]")) { const k = row.dataset.ruleRow, adv = row.querySelector(".adv"), b = row.querySelector(".adj"), open = S.showAll || row.dataset.open === "1";
    adv.hidden = !open; b.hidden = S.showAll; b.setAttribute("aria-expanded", String(open)); b.textContent = open ? "Close" : "Adjust"; row.classList.toggle("off", !RULE[k].plain && R[k] === "off"); }
  $("showAll").checked = S.showAll; $("shadeInPool").checked = R.shadeInPool;
  /* pool */
  const strips = [...E.STRIPS, ...(hasNatal ? ["Natal"] : [])], mine = E.STRIPS.filter((s) => S.pool.includes(s)).join(",");
  finderRows(); tickRow("poolChk", strips, S.pool); tickRow("fPool", strips, S.finder.pool || S.pool); drawnRows = ticked("fPool").join();
  for (const b of every(".pre[data-pre]")) b.setAttribute("aria-pressed", String(E.PURPOSES[b.dataset.pre].join(",") === mine));
  /* sets, chips */
  fillSets(setName(R, S.own, S.picked)); drawChips(R, hasNatal);
  /* view */
  $("tz").value = S.tz; put($("year"), Number.isFinite(V.year) ? String(V.year) : ""); put($("from"), V.from || ""); put($("to"), V.to || "");
  $("custom").checked = custom; $("yearBox").hidden = custom; $("rangeBox").hidden = !custom; for (const id of ["year", "from", "to"]) $(id).setAttribute("aria-invalid", String(!!bad));
  $("viewErr").textContent = bad || trouble; $("viewErr").hidden = !(bad || trouble); $("viewNote").innerHTML = movedHtml(); $("viewNote").hidden = !moved;
  /* natal, finder */
  $("natalRule").hidden = !hasNatal; $("natalOff").hidden = !S.natal;
  $("natalNote").textContent = hasNatal ? `Natal strip on${S.natal.name ? " for " + S.natal.name : ""}: Lot of Fortune at ${X.fmtSignDegMin(S.natalPoints.find((p) => p.name === "Lot of Fortune").lon)}. Mars and Saturn count alike.${natalKept ? "" : " This browser would not keep the chart, so it lasts only until you close the page."}` : "";
  $("placeNote").textContent = !S.place ? "Type a latitude and longitude to use the two rising-sign choices." : Math.abs(S.place.lat) > 66 ? "Rising signs are only worked out up to 66° of latitude." : "";
  oldList();
}

/* ---------- computing ---------- */
function setStatus(text, how) { const s = $("status"); s.textContent = text; s.classList.toggle("busy", how === "busy"); s.classList.toggle("bad", how === "bad"); document.body.classList.toggle("working", how === "busy"); }
const filesReady = (on) => { for (const id of ["csvBtn", "icsBtn"]) $(id).disabled = !on; $("fileNote").textContent = ""; };
/* the day panel lives inside a month: take it out before the months are drawn over */
const park = () => { $("cal").after($("detail")); $("detail").hidden = true; };
/* nothing to show: take the calendar off the page, so that none stands there under other dates and rules, and say why */
function blank(why) {
  C = null; MONTHS = []; park(); for (const id of ["sum", "jump", "legend", "cal"]) $(id).innerHTML = ""; $("legendBox").hidden = true;
  $("viewErr").textContent = why; $("viewErr").hidden = false; setStatus(`No calendar is shown. ${why}`, "bad"); filesReady(false);
}
/* run a change: show that the page is working, let the browser paint, then compute and draw */
function refresh() {
  finderRows(); persist(); trouble = ""; C = null; filesReady(false); sync(); clearTimeout(timer);
  const r = rangeOf(S.view); if (r.error) return blank(r.error);
  setStatus(skyKey === r.from + r.to ? "Working…" : "Working: reading the sky for the whole range…", "busy");
  timer = setTimeout(() => { try { run(r); } catch (e) { blank(trouble = "Something went wrong: " + (e && e.message || e)); if (window.console) console.error(e); } }, 30);
}
const noDay = (date) => `${date} does not exist in ${S.tz.replace(/_/g, " ")}: the clocks skipped that day.`;      /* the dates asked for are only a day like that */
function run(r) {
  const t0 = performance.now(), back = spot();
  if (skyKey !== r.from + r.to) { sky = E.skyOf(A); skyKey = r.from + r.to; }
  const c = compute({ sky, from: r.from, to: r.to, tz: S.tz, rules: S.R, pool: S.pool.filter((s) => s !== "Natal" || S.natalPoints), natal: S.natalPoints });
  if (!c.dayList.length) return blank(trouble = noDay(r.from));
  C = LASTRUN = c; MONTHS = months(C); const open = pendingOpen || openDate, jump = !!pendingOpen; pendingOpen = null; openDate = C.dayList.some((d) => d.date === open) ? open : null; drawCalendar();
  setStatus(`${C.dayList.length} day${C.dayList.length === 1 ? "" : "s"}, ${C.from} to ${C.to}. Times in ${C.z.name.replace(/_/g, " ")}.${storeOk ? "" : " This browser would not save your settings, so they last only until you close the page."}`); filesReady(true);
  $("status").dataset.ms = Math.round(performance.now() - t0); document.body.dataset.ready = String(+(document.body.dataset.ready || 0) + 1);
  if (openDate) showDay(openDate, jump); if (back) back();
}

/* ---------- the keyboard ---------- */
const dayCell = (strip, date) => document.querySelector(`.row[data-strip="${strip}"] .dc[data-d="${date}"]`);
/* where the keyboard is, if that is in a part a new run draws afresh -> a function that puts it back there */
function spot() {
  const a = document.activeElement; if (!a || a === document.body || !a.closest("#cal,#jump,#detail")) return null;
  const month = a.closest("[data-month]"), find = a.matches(".dc") ? [a.closest(".row").dataset.strip, a.dataset.d] : null, href = a.getAttribute("href"), panel = !!a.closest("#detail"), key = month && month.dataset.month;
  return () => { if (document.activeElement && document.activeElement !== document.body) return;
    const el = (find ? dayCell(...find) : href ? document.querySelector(`#jump a[href="${href}"]`) : panel && !$("detail").hidden ? $("detailTitle") : document.querySelector(`[data-month="${key}"] .lnk`)) || document.querySelector('.dc[tabindex="0"]');
    if (el) el.focus({ preventScroll: true }); };
}
/* one Tab stop in each row: the day the keyboard was last on in that month, the same in all its rows */
function stopAt(sec, date) { if (sec.dataset.stop === date) return; for (const b of every('.dc[tabindex="0"]', sec)) b.tabIndex = -1; for (const b of every(`.dc[data-d="${date}"]`, sec)) b.tabIndex = 0; sec.dataset.stop = date; }
/* the cell an arrow key leads to. Left and right go on into the next month; up and down keep the day and change the row. null: there is none; undefined: not our key */
function neighbour(cell, key) {
  const row = cell.closest(".row"), sec = cell.closest(".mo"), days = every(".dc", row), i = days.indexOf(cell), step = { ArrowLeft: -1, ArrowRight: 1 }[key], turn = { ArrowUp: -1, ArrowDown: 1 }[key];
  if (key === "Home") return days[0]; if (key === "End") return days[days.length - 1];
  if (turn) { const rows = every(".row[data-strip]", sec), to = rows[rows.indexOf(row) + turn]; return to ? every(".dc", to)[i] : undefined; }
  if (!step) return undefined; if (days[i + step]) return days[i + step];
  const all = every(".mo"), next = all[all.indexOf(sec) + step]; if (!next) return null;
  const there = every(`.row[data-strip="${row.dataset.strip}"] .dc`, next); return there[step > 0 ? 0 : there.length - 1];
}

/* ---------- drawing ---------- */
const cutShown = (R) => R.cutH < 24 && R.cutH <= R.wakeTo - R.wakeFrom;
function drawCalendar() {
  const R = C.res.rules, tot = (k) => sum(MONTHS.map((m) => m.counts[k])), today = todayIn(S.tz), cuts = cutShown(R) || tot("cut") + tot("both") > 0, big = (n, what) => `<div><b>${n}</b> <span>${what}</span></div>`;
  $("sum").innerHTML = big(tot("open"), "open pool days") + (cuts ? big(tot("cut"), "open but cut") : "") + (R.shadeInPool ? big(tot("shaded"), "open, mostly shaded") + (cuts ? big(tot("both"), "mostly shaded and cut") : "") : "") + big(tot("part"), "part days") + big(Math.floor(tot("clearAwake") / HOUR), "clear waking hours")
    + `<p>${C.pool.length ? `The pool is what is left when none of ${esc(C.pool.join(", "))} is ${barred(R)}.` : "No strip is in the pool, so every hour is in it."}</p>`;
  const small = [["cut", "cut"], ["shaded", "shaded"], ["both", "both"]].filter(([k]) => tot(k)), said = (m) => [`${m.counts.open} open`, ...(cuts ? [`${m.counts.cut} open but cut`] : []), ...(R.shadeInPool ? [`${m.counts.shaded} mostly shaded`, ...(cuts ? [`${m.counts.both} both shaded and cut`] : [])] : []), `${m.counts.part} part days`].join(", ");
  $("jump").innerHTML = MONTHS.map((m) => { const n = m.days.length, bit = (k, cls) => m.counts[k] ? `<i class="${cls}" style="width:${(100 * m.counts[k] / n).toFixed(1)}%"></i>` : "";
    return `<a href="#m-${m.key}" class="mb" title="${esc(m.title)}: ${said(m)}"><span>${m.short}${MONTHS.length > 12 ? " ’" + m.key.slice(2, 4) : ""}</span><b>${m.counts.open}</b>${small.map(([k, w]) => `<small>${m.counts[k] ? `${m.counts[k]} ${w}` : "&nbsp;"}</small>`).join("")}<i class="mbar">${bit("open", "mo1")}${bit("cut", "mo4")}${bit("shaded", "mo2")}${bit("both", "mo5")}${bit("part", "mo3")}</i></a>`; }).join("");
  drawLegend(cuts);
  const html = [];
  for (const m of MONTHS) {
    const blanks = `<span></span>`.repeat(m.lead), tail = `<span></span>`.repeat(31 - m.lead - m.days.length), in_ = (d) => m.days.some((x) => x.date === d), stop = in_(openDate) ? openDate : in_(today) ? today : m.days[0].date;
    const head = m.days.map((d) => { const w = new Date(d.date + "T00:00:00Z").getUTCDay(); return `<span class="dn${w === 0 || w === 6 ? " we" : ""}${d.date === today ? " today" : ""}" title="${WD[w]}">${+d.date.slice(8)}<br>${WD[w][0]}</span>`; }).join("");
    /* every cell is a button and carries the class dc; the pool's, one a day, are also called cell */
    const rows = m.rows.map((r) => { const pool = r.strip === "Pool"; return `<div class="row${pool ? " pool" : ""}" role="group" data-strip="${r.strip}" aria-label="${esc(r.strip)}, ${esc(m.title)}"><div class="lab">${pool ? "POOL" : esc(r.strip)}${r.inPool ? `<abbr title="counts in the pool">*</abbr>` : ""}</div>${blanks}${r.cells.map((x) => {
      const day = +x.date.slice(8), text = x.code === "." || x.code === "/" || (pool && (x.code === "s" || x.code === "%")) ? day : pool && x.code === "-" ? "" : x.code;
      return `<button type="button" class="dc ${pool ? "cell " : ""}${x.cls}${x.sup ? " sup" : ""}" data-d="${x.date}" tabindex="${x.date === stop ? 0 : -1}" aria-label="${esc(r.strip)} ${day} ${m.title}: ${esc(letterMeaning(r.strip, x.code, R, x.cut))}${x.sup ? ", supported" : ""}">${text}${x.bar ? `<i class="bar" style="--g:${x.bar}"></i>` : `<i class="bar none"></i>`}</button>`; }).join("")}${tail}</div>`; }).join("");
    const c = m.counts, longest = m.longest.length ? `<p class="win">Longest in the pool${m.windows > 3 ? ` (of ${m.windows})` : ""}:${m.longest.map((w) => ` <button type="button" class="lnk" data-go="${w.date}">${esc(w.text)}</button>`).join("")}</p>` : `<p class="win">Nothing left in the pool for an hour or more of waking time.</p>`;
    html.push(`<section class="mo" id="m-${m.key}" data-month="${m.key}" data-stop="${stop}"><div class="mh"><h2>${esc(m.title)}</h2><span>${c.open} open${c.cut ? `, ${c.cut} cut` : ""}${c.shaded ? `, ${c.shaded} shaded` : ""}${c.both ? `, ${c.both} shaded and cut` : ""}${c.part ? `, ${c.part} part` : ""}${c.night ? `, ${c.night} overnight` : ""} · ${Math.floor(c.clearAwake / HOUR)} h clear awake</span></div>`
      + `<div class="scroll"><div class="grid"><div class="row head"><div class="lab"></div>${blanks}${head}${tail}</div>${rows}</div></div>${longest}<div class="slot"></div></section>`);
  }
  park(); $("cal").innerHTML = html.join("");
}
function drawLegend(cuts) {
  const R = C.res.rules, on = (of) => E.RULES.filter((r) => r.code && r.code !== "+" && of.includes(r.of) && R[r.k] !== "off").map((r) => `<b>${r.code}</b> ${esc(ruleName(r.k).toLowerCase().replace("mars", "Mars").replace("saturn", "Saturn").replace("moon", "Moon").replace("scorpio", "Scorpio").replace("capricorn", "Capricorn").replace("sun", "Sun"))}`);
  const planets = [...on(["planets"]), ...(R.cazimi && (R.combust !== "off" || R.beams !== "off") ? ["<b>Z</b> a cazimi in its waking hours"] : [])], moon = on(["Moon", "Moon and Sun"]), nat = C.res.strips.Natal ? on(["natal points"]) : [], one = (cls, sign, text) => `<span><i class="sw ${cls}">${sign}</i> ${text}</span>`, H = `${R.cutH} waking hours or more`;
  $("legend").innerHTML = `<p class="lg">${one("st f-gray", "R", "solid, capital: too little of the day is left; the letter is the rule that strikes most of it")}${one("sh f-violet", "d", "dashed, small letter: open, but shaded for more than half")}${one("o", 7, `a plain day number: open, ${R.clearH} waking hours or more left`)}`
    + (cuts ? one("o cut", 7, `with a dark corner: open but cut, ${H} of it struck. A shaded day can have the corner too`) : "") + one("p", "P", `part of the day, ${R.partH} h or more`) + one("n", "N", "only overnight hours are left (night is marked, never struck)")
    + (R.cazimi ? one("z", "Z", "a cazimi in waking hours") : "") + (R.sup !== "off" ? one("o sup", 7, "a plus: supported by Venus or Jupiter in waking hours") : "")
    + (R.shadeInPool ? one("in", 7, "POOL: open day") + (cuts ? one("in cut", 7, "POOL: open but cut") : "") + one("half", 7, "POOL: open, mostly shaded") + (cuts ? one("half cut", 7, "POOL: both, mostly shaded and cut") : "")
      : one("in", 7, `POOL: open day, ${R.clearH} clear waking hours or more`) + (cuts ? one("in cut", 7, `POOL: open but cut, ${H} of it struck or shaded`) : "") + `<span>Shaded time does not count, so the POOL row and every number about the pool go by clear time alone. The other rows show each body as it stands.</span>`) + `</p>`
    + `<p class="lg"><span><i class="sw wide"><i class="bar" style="--g:linear-gradient(90deg,var(--b2) 0 35%,transparent 35% 65%,var(--b0) 65% 100%)"></i></i> the strip under each cell is that day from midnight to midnight: solid = struck, hatched = shaded, empty = clear. A day that changes part-way shows the split. Pieces shorter than about an hour and a half are drawn a little wider than they are, so that they can be seen; tap the day for the exact times.</span></p>`
    + `<p class="lg letters">${planets.length ? `<span>Sun and planets: ${planets.join(" · ")}</span>` : ""}${moon.length ? `<span>Moon: ${moon.join(" · ")}${R.mEcl !== "off" ? " (the Sun too)" : ""}</span>` : ""}${nat.length ? `<span>Natal: ${nat.join("")}</span>` : ""}<span>On a narrow screen each month slides sideways. With a keyboard, Tab goes from row to row, the arrow keys from day to day, Home and End to the ends of the month, and Enter opens the day.</span></p>`;
  $("legendBox").hidden = false;
}
const MARK = { strike: ["■", "struck"], shade: ["▨", "shaded"], good: ["◆", "good"], note: ["○", "note"] };
/* jump: the day was asked for from elsewhere on the page, so bring it into view and take the keyboard along. Asked for while a new
   calendar is being worked out, it opens with that one, if it is in it */
function showDay(date, jump) {
  if (!C) { openDate = date; return; }
  const d = detail(C, date), box = $("detail"); if (!d) return;
  openDate = date;
  const pc = (x) => (x * 100).toFixed(2) + "%", bar = (r) => `<div class="tl" role="img" aria-label="${esc(r.strip)}: ${esc(r.meaning)}">`
    + r.segs.filter((s) => s[2]).map((s) => `<i class="t${s[2]}" style="left:${pc(s[0])};width:${pc(s[1] - s[0])}"></i>`).join("") + r.good.map((g) => `<i class="tg" style="left:${pc(g[0])};width:${pc(g[1] - g[0])}"></i>`).join("")
    + d.nights.map(([a, b]) => `<i class="nt" style="left:${pc(a)};width:${pc(b - a)}"></i>`).join("") + `</div>`;
  const R = C.res.rules, i = C.dayList.findIndex((x) => x.date === date), prev = C.dayList[i - 1], next = C.dayList[i + 1], turn = (x, way, name, sign) => x ? `<button type="button" data-d="${x.date}" data-way="${way}" aria-label="${name}">${sign}</button>` : "";
  const moon = d.moon.map((x) => x.body ? `${x.aspect} ${x.body}${x.at ? " " + x.at : ` (${x.next})`}` : `void in ${x.sign}${x.at ? " until " + x.at : ""}`), signs = [...new Set(d.moon.map((x) => x.sign))];
  box.innerHTML = `<div class="dh"><h3 tabindex="-1" id="detailTitle">${esc(d.title)}</h3><span class="dnav">${turn(prev, "prev", "Previous day", "‹")}${turn(next, "next", "Next day", "›")}<button type="button" id="detailClose" aria-label="Close">×</button></span></div>`
    + (moved ? `<p class="note moved">${movedHtml()}</p>` : "")
    + `<p class="verdict"><b>Pool: ${esc(d.rows[0].meaning)}.</b> ${esc(d.left)}.${d.twice ? ` This date came twice here, so it is ${d.hoursLong} hours long, with two sets of waking hours.` : Math.abs(d.hoursLong - 24) > 0.01 ? ` The clocks change: this day is ${d.hoursLong} hours long.` : ""}</p>`
    + `<div class="tls"><div class="tr axis"><span></span><div class="ax">${d.ticks.map((t) => `<i style="left:${pc(t.at)}">${t.h}</i>`).join("")}</div></div>`
    + d.rows.map((r) => `<div class="tr${r.strip === "Pool" ? " pool" : ""}"><span>${r.strip === "Pool" ? "POOL" : esc(r.strip)}${r.inPool ? "*" : ""}</span>${bar(r)}</div>`).join("")
    + `<div class="tr key"><span></span><div>solid = struck · hatched = shaded${R.shadeInPool ? "" : " (not in the pool)"} · line below = good · <i class="ntk"></i> dotted band = night (before ${R.wakeFrom}:00${R.wakeTo < 24 ? ` and after ${R.wakeTo}:00` : ""}), marked, not struck</div></div></div>`
    + d.rows.slice(1).map((r) => `<div class="why"><h4>${esc(r.strip)}${r.inPool ? "*" : ""} <span>${esc(r.meaning)}${r.info.supported ? ", supported" : ""}</span></h4>${r.items.length ? `<ul>${r.items.map((x) => `<li class="k-${x.kind}"><span class="mk" aria-hidden="true">${MARK[x.kind][0]}</span><span class="tm">${x.when}</span> <span class="kd">${MARK[x.kind][1]}</span> · ${["cazimi", "sup"].includes(x.rule) || x.name.toLowerCase() === x.what.toLowerCase() ? "" : `<b>${esc(x.name)}</b>: `}${esc(x.what)}${x.spec ? `, ${esc(x.spec)}` : ""}${x.notes ? ` <small>(${esc(x.notes)})</small>` : ""}</li>`).join("")}</ul>` : `<p>Nothing on this strip: clear all day.</p>`}</div>`).join("")
    + `<div class="why"><h4>The Moon's road <span>${esc(signs.join(", then "))}</span></h4><p>${esc(moon.join(" · "))}</p>${d.events.length ? `<h4>Also this day</h4><p>${esc(d.events.join(" · "))}</p>` : ""}</div>`;
  box.hidden = false;
  const sec = document.querySelector(`[data-month="${date.slice(0, 7)}"]`); if (sec) { sec.querySelector(".slot").appendChild(box); stopAt(sec, date); }
  for (const c of every(".dc.sel")) c.classList.remove("sel");
  for (const c of every(`.dc[data-d="${date}"]`)) c.classList.add("sel");
  if (jump && sec) { sec.scrollIntoView({ block: "start" }); const cell = sec.querySelector(`.dc[data-d="${date}"]`), sc = sec.querySelector(".scroll"); if (cell && sc.scrollWidth > sc.clientWidth) sc.scrollLeft = Math.max(0, cell.offsetLeft - sc.clientWidth / 2); $("detailTitle").focus({ preventScroll: true }); }
}
function closeDay() { const cell = openDate && dayCell(openRow, openDate); openDate = null; $("detail").hidden = true; for (const c of every(".dc.sel")) c.classList.remove("sel"); if (cell) cell.focus(); }
/* open a day from elsewhere on the page (opener: the button). When it lies outside the dates shown, make room for it, say so, and keep the way back */
function goTo(date, opener) {
  const r = rangeOf(S.view); if (!r.error && date >= r.from && date <= r.to) { if (C) showDay(date, true); else pendingOpen = date; return; }
  const w = viewWith(S.view, date, moved && moved.view); moved = { view: moved ? moved.view : S.view, say: w.say, back: w.back, opener }; S.view = w.view; pendingOpen = date; refresh();
}
function goBack() {
  const m = moved, there = (el) => el && document.contains(el) && el.offsetParent !== null; if (!m) return;
  moved = null; S.view = m.view; openDate = pendingOpen = null; refresh(); (there(m.opener) ? m.opener : $(S.view.mode === "custom" ? "from" : "year")).focus();
}

/* ---------- the hour finder ---------- */
let FOUND = [], shown = 0, finderSky = null, finderKey = "", searched = null;       /* searched: what the list on the page was worked out from */
const finderDates = () => { const view = rangeOf(S.view); return { view, from: $("fFrom").value.trim() || view.from, to: $("fTo").value.trim() || view.to }; };
const basis = () => { const { from, to } = finderDates(); return JSON.stringify([S.R, S.tz, S.natalPoints, from, to]); };
function oldList() { const old = searched !== null && searched !== basis(); $("fOld").hidden = !old; $("fOut").classList.toggle("old", old); }
function runFinder() {
  finderRows(); searched = null;
  const out = $("fOut"), pool = ticked("fPool").filter((s) => s !== "Natal" || S.natalPoints), asc = ticked("fAsc").map(Number), ruler = $("fRuler").checked, min = toNum($("fMin").value), moon = $("fMoon").value, struck = $("fStruck").checked;
  const { view, from, to } = finderDates(), say = (t) => { FOUND = []; searched = null; oldList(); out.innerHTML = `<p class="note">${esc(t)}</p>`; };
  if (view.error && !(from && to)) return say(view.error);
  const r = rangeOf({ mode: "custom", from, to }); if (r.error) return say(r.error);
  if (!(min >= 0.1 && min <= 1000)) return say("The shortest length must be from 0.1 to 1000 hours.");
  if ((asc.length || ruler) && !S.place) return say("The rising-sign choices need a place: type a latitude and a longitude below.");
  if ((asc.length || ruler) && Math.abs(S.place.lat) > 66) return say("Rising signs are only worked out up to 66° of latitude.");
  S.finder = { min, moon, struck, asc, ruler, pool: S.finder.pool }; persist(); oldList();
  out.innerHTML = `<p class="note busy">Working…</p>`; document.body.classList.add("working");
  setTimeout(() => { try {
    let c = C && C.from === from && C.to === to ? C : null;
    if (!c) { if (finderKey !== from + to) { finderSky = E.skyOf(A); finderKey = from + to; }       /* its own range: its own sky, kept for the next search */
      c = compute({ sky: finderSky, from, to, tz: S.tz, rules: S.R, pool: S.pool.filter((s) => s !== "Natal" || S.natalPoints), natal: S.natalPoints }); }
    if (!c.dayList.length) { document.body.classList.remove("working"); return say(noDay(from)); }
    const o = { pool, min, moonTo: moon === "benefic" ? E.BENEFICS : moon ? [moon] : null, moonToStruck: struck, asc: asc.length ? asc : null, ascRuler: ruler, place: S.place || { lat: 0, lon: 0 }, top: 500 }, f = finder(c, o), no = barred(S.R);
    FOUND = f.list; shown = 0; searched = basis();
    const asked = [pool.length ? `${pool.join(", ")} not ${no}` : "no row has to be free", `${min} h or more awake in one piece`]; if (o.moonTo) asked.push(`Moon applying to ${o.moonTo.join(" or ")}, ${struck ? "struck or not" : "itself not struck"}`);
    if (o.asc) asked.push(`${o.asc.map((s) => CW.SIGNS[s]).join(" or ")} rising`); if (ruler) asked.push(`ruler of the Ascendant not ${no}`); if (o.asc || ruler) asked.push(`at ${S.place.lat}, ${S.place.lon}`);
    out.innerHTML = `<p class="note">${esc(c.from)} to ${esc(c.to)} · ${esc(asked.join(" · "))}</p><p class="note" id="fCount">${f.count ? `${f.count} window${f.count === 1 ? "" : "s"}, best first: clear before shaded, then the Moon applying to a benefic that is not struck, then the most waking time.` : `No window fits. ${esc(inTheWay(c, pool))}`}${f.leftOut ? ` ${f.leftOut}${f.count ? " more" : ""} would fit, but the benefic is itself struck: tick “Also when that benefic is itself struck” to see ${f.leftOut === 1 ? "it" : "them"}.` : ""}</p><ol id="fList"></ol><button type="button" id="fMore" hidden>Show more</button>`;
    moreFound(); oldList();
  } catch (e) { say("Something went wrong: " + (e && e.message || e)); if (window.console) console.error(e); } document.body.classList.remove("working"); }, 30);
}
/* the next twenty. go: asked for with the button, so the keyboard moves on to the first of them */
function moreFound(go) {
  const next = FOUND.slice(shown, shown + 20), at = shown;
  $("fList").insertAdjacentHTML("beforeend", next.map((w) => `<li><button type="button" class="fw" data-go="${w.date}"><b>${esc(w.head)}</b>${w.lines.map((l) => `<small>${esc(l)}</small>`).join("")}</button></li>`).join(""));
  shown += next.length; $("fMore").hidden = shown >= FOUND.length; if (shown < FOUND.length) $("fMore").textContent = `Show more (${FOUND.length - shown} left)`;
  if (go) { const b = every("#fList .fw")[at]; if (b) b.focus({ preventScroll: true }); }
}

/* ---------- the natal box ---------- */
function fillNatalForm() { const n = S.natal || {}; for (const k of ["name", "date", "time", "clockoff", "lat", "lon"]) $("n-" + k).value = n[k] == null ? "" : n[k]; }
function fillProfiles() {
  const p = read(KEY_PROFILES), names = plain(p) ? Object.keys(p).filter((n) => plain(p[n])) : [];
  $("profBox").hidden = !names.length;
  $("prof").innerHTML = `<option value="">Choose…</option>` + names.map((n) => `<option value="${esc(n)}">${esc(n)}</option>`).join("");
}
function useNatal() {
  const r = natalOf({ name: $("n-name").value.trim(), date: $("n-date").value, time: $("n-time").value, clockoff: $("n-clockoff").value, lat: $("n-lat").value, lon: $("n-lon").value }), err = $("natalErr");
  if (r.error) { err.textContent = r.error; err.hidden = false; return; }
  let pts; try { pts = E.natalPoints(A, r.person); } catch (e) { err.textContent = "That chart could not be worked out."; err.hidden = false; return; }
  err.hidden = true; const first = !S.natalPoints; S.natal = r.person; S.natalPoints = pts; if (first && !S.pool.includes("Natal")) S.pool.push("Natal");
  natalKept = write(KEY_NATAL, r.person); refresh();
}

/* ---------- wiring ---------- */
function download(name, type, text) { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
function wire() {
  document.addEventListener("change", (ev) => { const t = ev.target, R = S.R; if (has(t.dataset, "was")) t.dataset.was = t.value;                  /* typed and done: it may be drawn over again */
    if (t.dataset.rule) { const k = t.dataset.rule; if (t.checked) R[k] = last[k] || RULE[k].on; else { last[k] = R[k]; R[k] = "off"; } return refresh(); }
    if (t.dataset.mode) { const k = t.dataset.mode; if (R[k] === "off") last[k] = t.value; else R[k] = t.value; return refresh(); }
    if (t.dataset.key) { const k = t.dataset.key, d = DIAL[k], v = parseFloat(t.value); if (isNaN(v)) { put(t, String(R[k])); return; } R[k] = Math.min(d.max, Math.max(d.min, v)); put(t, String(R[k]));
      if (R.wakeTo <= R.wakeFrom) { if (k === "wakeFrom") R.wakeTo = Math.min(24, R.wakeFrom + 1); else R.wakeFrom = Math.max(0, R.wakeTo - 1); } return refresh(); }
    if (t.dataset.tog) { R[t.dataset.tog] = t.checked; return refresh(); }
    if (t.dataset.pick) { R[t.dataset.pick] = t.value; return refresh(); }
    if (t.id === "shadeInPool") { R.shadeInPool = t.checked; return refresh(); }
    if (t.id === "fMoon") { $("fStruck").disabled = !t.value; return; }
    if (t.id === "fFrom" || t.id === "fTo") return oldList();
    if (t.id === "showAll") { S.showAll = t.checked; persist(); return sync(); }
    if (t.closest("#poolChk")) { S.pool = ticked("poolChk"); return refresh(); }
    if (t.closest("#fPool")) { finderRows(); return persist(); }
    if (t.id === "tz") { S.tz = t.value; return refresh(); }
    if (t.id === "year") { moved = null; S.view.year = t.value.trim() === "" ? NaN : Math.round(Number(t.value)); return refresh(); }
    if (t.id === "custom") { moved = null; const r = rangeOf({ mode: "year", year: S.view.year }); S.view = t.checked ? { mode: "custom", year: S.view.year, from: S.view.from || r.from || "", to: S.view.to || r.to || "" } : { ...S.view, mode: "year" }; return refresh(); }
    if (t.id === "from" || t.id === "to") { moved = null; S.view[t.id] = t.value; return refresh(); }
    if (t.id === "set") { const v = t.value, own = v.startsWith("own:") && S.own.get(v.slice(4)); if (v === "custom" || (v.startsWith("own:") && !own)) return sync(); S.picked = v; S.R = own ? { ...own } : builtIn(v, R); return refresh(); }
    if (t.id === "lat" || t.id === "lon") { const a = numIn($("lat").value, -89.999999, 89.999999), b = numIn($("lon").value, -180, 180); S.place = a === null || b === null ? null : { lat: a, lon: b }; persist(); return sync(); }
    if (t.id === "prof" && t.value) { const p = (read(KEY_PROFILES) || {})[t.value]; if (p) { $("n-name").value = t.value; for (const k of ["date", "time", "clockoff", "lat", "lon"]) $("n-" + k).value = p[k] == null ? "" : p[k]; } }
  });
  document.addEventListener("click", (ev) => { const t = ev.target.closest("button,a"); if (!t) return;
    if (t.dataset.way) { const way = t.dataset.way; showDay(t.dataset.d); return (document.querySelector(`#detail [data-way="${way}"]`) || $("detailTitle")).focus(); }
    if (t.dataset.d) { openRow = t.closest(".row").dataset.strip; return showDay(t.dataset.d); }
    if (t.dataset.go) return goTo(t.dataset.go, t);
    if ("back" in t.dataset) return goBack();
    if (t.dataset.adj) { const row = t.closest("[data-rule-row]"); row.dataset.open = row.dataset.open === "1" ? "0" : "1"; return sync(); }
    if (t.dataset.chip) { const k = t.dataset.chip; if (k === "cazimi") S.R.cazimi = false; else { last[k] = S.R[k]; S.R[k] = "off"; } return refresh(); }
    if (t.dataset.pre) { const keep = S.pool.includes("Natal") ? ["Natal"] : []; S.pool = E.PURPOSES[t.dataset.pre].concat(keep); return refresh(); }
    if (t.id === "prevY" || t.id === "nextY") { const y = S.view.year, [lo, hi] = YEARS, near = Math.min(hi, Math.max(lo, Number.isFinite(y) ? y : now.getFullYear())), to = near === y ? Math.min(hi, Math.max(lo, y + (t.id === "prevY" ? -1 : 1))) : near; if (to !== y) { moved = null; S.view.year = to; refresh(); } return; }
    if (t.id === "detailClose") return closeDay();
    if (t.id === "saveSet") { const n = $("setName").value.trim().slice(0, 40); if (!n) { $("setNote").textContent = "Give the set a name first."; return; } $("setNote").textContent = saveSet(n); $("setName").value = ""; return sync(); }
    if (t.id === "delSet") { const v = $("set").value; if (v.startsWith("own:")) { $("setNote").textContent = deleteSet(v.slice(4)); sync(); if (t.hidden) $("saveSet").focus(); } return; }
    if (t.id === "todayBtn") return goTo(todayIn(S.tz), t);
    if (t.id === "fSame") { S.finder.pool = null; persist(); sync(); return every("#fPool input")[0].focus(); }
    if (t.id === "fGo") return runFinder();
    if (t.id === "fMore") return moreFound(true);
    if (t.id === "natalUse") return useNatal();
    if (t.id === "natalOff") { S.natal = null; S.natalPoints = null; natalKept = true; S.pool = S.pool.filter((s) => s !== "Natal"); write(KEY_NATAL, null); fillNatalForm(); refresh(); return $("natalUse").focus(); }
    if (t.id === "csvBtn" && C) return download(`elect-${C.from}-to-${C.to}.csv`, "text/csv", toCsv(C));
    if (t.id === "icsBtn" && C) { if (poolWindows(C).length) return download(`elect-pool-${C.from}-to-${C.to}.ics`, "text/calendar", toIcs(C)); $("fileNote").textContent = "The pool has no window of an hour or more in these dates, so there is nothing to put in a calendar file."; }
  });
  document.addEventListener("keydown", (ev) => { const t = ev.target; if (!t.matches || !t.matches(".dc") || ev.altKey || ev.ctrlKey || ev.metaKey || ev.shiftKey) return; const to = neighbour(t, ev.key); if (to === undefined) return; ev.preventDefault(); if (to) to.focus(); });
  /* a day reached with the keyboard is brought wholly into view: browsers leave one be that is only partly under the row names. Not on a click, where it would slip from under the pointer */
  document.addEventListener("focusin", (ev) => { const t = ev.target; if (!t.matches || !t.matches(".dc")) return; stopAt(t.closest(".mo"), t.dataset.d); if (t.matches(":focus-visible")) t.scrollIntoView({ block: "nearest", inline: "nearest" }); });
  window.addEventListener("storage", (ev) => { if (ev.key === KEY_SETS || ev.key === null) { loadSets(); sync(); } });           /* another tab saved or deleted a set */
}

loadSets(); buildFixed(); wire(); refresh();
window.SeidanElectPage.state = () => ({ S, C: C || LASTRUN, shown: !!C, MONTHS, FOUND });      /* for checking from outside; nothing reads it */
})();
