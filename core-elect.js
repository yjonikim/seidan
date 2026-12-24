/* seidan core-elect.js — the election strike calendar engine: which stretches of a date range are struck
   out, which are only weaker, and what is left to search. elect.js is its command, elect.html its page
   (there it is the global SeidanElect, loaded after core-west.js and extras.js).

   Pure: plain inputs in, plain data out. No DOM, no console, no process, no reading the clock. The sky is
   passed in: skyOf(A) reads the astronomy library, skyOfTable(t) reads a table made by tableOf(), so a
   page can turn its own dials without the library.

   METHOD   Elimination first. One strip each for the Moon, the Sun and the five planets. Every rule turns
   into stretches of time on a strip, each marked
     strike   ruled out
     shade    weaker, still usable
     good     cazimi, or supported by a benefic. A mark: it never rescues an hour another rule strikes
     note     worth knowing, changes nothing (a debility cleared by reception)
   What no counted strip strikes is the pool.

   HOW EXACT   Edges are solved, not sampled. The sky is sampled every 12 hours only to learn between which
   two samples something happens; the instant is then solved on the ephemeris itself to well under a second.
   Turning points (stations, and the moment two bodies stop closing in) are solved first, so a planet that
   steps over a line and turns back the same day is not missed. What limits the result is the library's
   positions, not the solving. Verified against Swiss Ephemeris for 2026-2031, every edge (tests-elect-wide.js,
   which prints the whole table; tests-elect.js asks 2027 again of a second reference). By strip:
                        typically        at worst
     Moon               7 seconds        1.5 minutes (the edges of a slow Moon; all others 44 seconds)
     Sun                20 seconds       8 minutes
     Mercury            40 seconds       15 minutes
     Venus              40 seconds       24 minutes
     Mars               40 seconds       37 minutes
     Jupiter            1.3 minutes      56 minutes
     Saturn             3 minutes        55 minutes
     Natal strip        1 minute         1 hour 26 (Saturn on one point)
   The worst are all slow edges: one body nearly standing still, so that a few arcseconds of position take many
   minutes to cover. The library is within about 10″ of Swiss Ephemeris in those years, but for Venus in 2026
   (21″). Other years use the same method and were not checked edge by edge.

   DEFINITIONS   Practice varies. The mainstream traditional choice is the default; the numbers, and the
   choices marked (option), are parameters.
   Positions        Geocentric apparent longitude of date, tropical. Aspects, beams, cazimi and stars go by
                    longitude only; latitude is ignored, as usual.
   Malefics, benefics   Mars and Saturn; Venus and Jupiter. No sect discount for either malefic.
   Aspects          Conjunction, square, opposition are hard; sextile and trine are soft. By degree, so an
                    aspect across a sign boundary counts.
   Applying         The orb is shrinking at that moment, whichever body moves and even if one of them turns
                    before the aspect is exact. Separating: the orb is growing. The two have their own orbs.
   Turned back      The orb is growing, but the pair turned before the aspect was exact (on this approach; they
                    may have met on an earlier one), so there is nothing to separate from. It is treated as
                    separating (same orb, same strike or shade); only the words differ: "moving away from
                    square with Saturn without reaching it".
   Wider zone       Past the strike orb and inside the wide limit an aspect only shades.
   Retrograde       From the instant the longitude stops and turns back to the instant it stops again.
   Near a station   So many days of 24 hours either side of that instant.
   Combust          Within 8.5° of the Sun. Under the beams: from there out to 15°. The Moon has her own
                    limit, 12°.
   Cazimi           Within 17′ of the Sun: cut out of combustion (and of the beams) and marked good. A
                    retrograde planet at cazimi is still struck for being retrograde. (option: off)
   Detriment, fall  By sign, Mars-Venus-Mercury-Moon-Sun rulers, no outer planets. Cleared when the sign's
                    ruler receives the planet in good state: direct, not combust, not itself in detriment
                    or fall, and in a sign that sees this one (same, 3rd, 4th, 5th, 7th, 9th, 10th, 11th).
                    (options: no clearing; Mars and Saturn cannot clear)
   Void of course   The Moon perfects no conjunction, sextile, square, trine or opposition with the Sun,
                    Mercury, Venus, Mars, Jupiter or Saturn before she leaves her sign. (options: orb = she
                    is not inside the orb of any applying aspect, signs ignored, orbs as in core-west.js,
                    the mean of the two; 30 = she perfects none within her next 30°, the Hellenistic rule)
   Applying to a malefic   The Moon's next exact aspect, before she leaves the sign, is a conjunction,
                    square or opposition with Mars or Saturn. It runs from her last exact aspect (or from
                    entering the sign) to the exact one.
   Via combusta     15° Libra to 15° Scorpio. (option: both ends)
   Slow Moon        Her speed in longitude at that moment is under 12.5° a day (she runs 11.8 to 15.4; the
                    mean is 13.18).
   Near an eclipse  So many days of 24 hours either side of the greatest eclipse. Penumbral lunar eclipses
                    count. (option: they do not)
   Enclosed         Besiegement by body: going round the zodiac from the planet, the next of the seven
                    bodies one way is Mars and the other way is Saturn, both within 30°. Rays do not count,
                    neither to besiege nor to break it. Not asked of Mars, Saturn or the Moon.
   Bounds           The Egyptian table in core-west.js.
   Fixed stars      Longitude of date. Algol, Alcyone and Antares from the Behenian list in extras.js;
                    Vindemiatrix, Scheat and Unukalhai from the Hipparcos places below.
   Supported        A conjunction, sextile or trine with Venus or Jupiter, or enclosed by the two. The
                    benefic must be direct and not combust. (options: each of these)
   Waking hours     Clock hours at the chosen time zone, daylight saving included. Night is counted apart,
                    never struck. A calendar day the zone skipped whole (Samoa, 2011-12-30) is not a day here.
                    A date it had twice (Kwajalein, 1969-09-30, 47 hours) is one long day with two sets of
                    waking hours, one for each time round, and a night between them.
   Day letters      What each one means is written above days(). What the hour finder promises, and how it
                    treats a benefic that is itself struck, is written above find(). */
(function () {
"use strict";
const IS_NODE = typeof module !== "undefined" && !!module.exports;
const WB = () => IS_NODE ? require("./core-west.js") : window.SeidanWest;      /* resolved at call time */
const XB = () => IS_NODE ? require("./extras.js") : window.SeidanExtras;

const HOUR = 36e5, DAY = 864e5, HALF = DAY / 2;
const PAD = 16 * DAY;            /* looked at on both sides of the range, so a window that opens before it is seen whole */
const EPS = Math.round(0.02 * DAY);   /* speeds are taken across this long either side: 29 minutes */
const STRIPS = ["Moon", "Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn"], PLANETS = STRIPS.slice(1);
const MALEFICS = ["Mars", "Saturn"], BENEFICS = ["Venus", "Jupiter"], HARD = [0, 90, 180];
const ASPECT = { 0: "conjunction", 60: "sextile", 90: "square", 120: "trine", 180: "opposition" };
const isAim = (x) => BENEFICS.includes(x.body) && [0, 60, 120].includes(x.angle);          /* an entry of the Moon's road that counts as going to a benefic */
const PURPOSES = { money: ["Moon", "Venus", "Jupiter"], writing: ["Moon", "Mercury"], people: ["Moon", "Venus"], moon: ["Moon"], all: STRIPS };

/* Hipparcos places (J2000), columns as BEHENIAN in extras.js: RA hours, Dec degrees, proper motion in RA
   (mas/yr, already times cos Dec) and in Dec */
const MORE_STARS = {
  Vindemiatrix: [13 +  2 / 60 + 10.598 / 3600, 10 + 57 / 60 + 32.94 / 3600, -273.80,  19.96],
  Scheat:       [23 +  3 / 60 + 46.457 / 3600, 28 +  4 / 60 + 58.03 / 3600,  187.65, 136.93],
  Unukalhai:    [15 + 44 / 60 + 16.074 / 3600,  6 + 25 / 60 + 32.26 / 3600,  133.84,  44.81],
};
const STARS = ["Algol", "Alcyone", "Antares", "Vindemiatrix", "Scheat", "Unukalhai"];

/* ---------------- the rules, their dials and the named sets ----------------
   Keys, defaults, ranges and letters are the ones of the strike calendar page (the approximate first version),
   so a rule set saved there works here. New here: voidBy, viaFrom, viaTo, eclPen, nat, natIn, natOut, cutH.
   A rule is off, shade or strike (sup: off or mark); `on` is the mode it takes when simply switched on. */
const DEFAULTS = {
  retro: "strike", station: "off", stationDays: 3,
  combust: "strike", combDeg: 8.5, cazimi: true, cazMin: 17, beams: "off", beamsDeg: 15,
  mal: "strike", orbIn: 5, orbOut: 1, wide: true, wideDeg: 8,
  debil: "shade", recep: true, recepMal: true,
  mVoid: "strike", voidBy: "sign", mBeams: "strike", mBeamsDeg: 12, mHard: "strike", mFall: "shade", mDetr: "off",
  mVia: "off", viaFrom: 15, viaTo: 15, mSlow: "off", mSlowSpeed: 12.5, mEcl: "off", eclDays: 3, eclPen: true,
  encl: "off", enclDeg: 30, enclBen: false, bounds: "off", boundsMode: "mal",
  star: "off", starOrb: 1, starAlgol: true, starAlcyone: true, starAntares: true, starVindemiatrix: true, starScheat: true, starUnukalhai: true,
  nat: "strike", natIn: 1, natOut: 1,
  wakeFrom: 8, wakeTo: 24, clearH: 8, cutH: 4, partH: 2, shadeInPool: true,
  sup: "off", supIn: 5, supOut: 1, supConj: true, supEncl: true, supStrong: true,
};
const SETS = {
  common:  { name: "Common defaults", set: {} },
  strict:  { name: "Strict", set: { station: "shade", stationDays: 5, beams: "strike", orbIn: 8, orbOut: 8, wide: false, debil: "strike", recep: false, mFall: "strike", mDetr: "shade", mVia: "strike" } },
  lenient: { name: "Lenient", set: { orbIn: 3, orbOut: 0.5, wide: false, debil: "off", mBeamsDeg: 8, mFall: "off" } },
  wide:    { name: "Wide orbs both ways", set: { orbIn: 8, orbOut: 8, wide: false } },
};
/* a dial is a number with its range, a yes/no, or one of a few words */
const num = (k, min, max, unit, help) => ({ k, min, max, unit, help }), yes = (k, help) => ({ k, yes: true, help }), pick = (k, words, help) => ({ k, pick: words, help });
const RULES = [
  { k: "retro", of: "planets", code: "R", on: "strike", name: "Retrograde", dials: [] },
  { k: "combust", of: "planets", code: "C", on: "strike", name: "Combust", dials: [num("combDeg", 0, 20, "°", "from the Sun"), yes("cazimi", "cazimi is an exception, and good"), num("cazMin", 0, 60, "′", "cazimi within")] },
  { k: "beams", of: "planets", code: "U", on: "shade", name: "Under the beams", dials: [num("beamsDeg", 0, 20, "°", "from the Sun")] },
  { k: "mal", of: "planets", code: "M", on: "strike", name: "Hard aspect from Mars or Saturn", dials: [num("orbIn", 0, 15, "°", "orb while applying"), num("orbOut", 0, 15, "°", "orb after it perfects"), yes("wide", "shade a wider zone"), num("wideDeg", 0, 15, "°", "wider zone out to")] },
  { k: "debil", of: "planets", code: "D", on: "shade", name: "Detriment or fall", dials: [yes("recep", "a strong sign ruler that sees it clears it"), yes("recepMal", "Mars or Saturn can be that ruler")] },
  { k: "station", of: "planets", code: "S", on: "shade", name: "Near a station", dials: [num("stationDays", 1, 14, " days", "either side")] },
  { k: "encl", of: "planets", code: "K", on: "strike", name: "Enclosed by Mars and Saturn", dials: [num("enclDeg", 1, 60, "°", "both within"), yes("enclBen", "note enclosure by Venus and Jupiter too")] },
  { k: "bounds", of: "planets", code: "T", on: "shade", name: "Bounds", dials: [pick("boundsMode", ["mal", "own"], "mal = in malefic bounds, own = not in its own")] },
  { k: "star", of: "planets", code: "A", on: "shade", name: "Difficult fixed star", dials: [num("starOrb", 0.1, 5, "°", "orb"), ...STARS.map((n) => yes("star" + n, n))] },
  { k: "sup", of: "planets", code: "+", on: "mark", name: "Supported by Venus or Jupiter", dials: [num("supIn", 0, 15, "°", "orb while applying"), num("supOut", 0, 15, "°", "orb after it perfects"), yes("supConj", "conjunctions count"), yes("supEncl", "enclosure by the two counts (within enclDeg)"), yes("supStrong", "the benefic must be direct and not combust")] },
  { k: "mVoid", of: "Moon", code: "V", on: "strike", name: "Void of course", dials: [pick("voidBy", ["sign", "orb", "30"], "no aspect before leaving the sign; none within orb; none in the next 30°")] },
  { k: "mBeams", of: "Moon", code: "B", on: "strike", name: "Under the Sun's beams", dials: [num("mBeamsDeg", 0, 20, "°", "from the Sun")] },
  { k: "mHard", of: "Moon", code: "H", on: "strike", name: "Applying to Mars or Saturn", dials: [] },
  { k: "mFall", of: "Moon", code: "F", on: "shade", name: "Moon in Scorpio", dials: [] },
  { k: "mDetr", of: "Moon", code: "D", on: "shade", name: "Moon in Capricorn", dials: [] },
  { k: "mVia", of: "Moon", code: "X", on: "strike", name: "Via combusta", dials: [num("viaFrom", 0, 30, "°", "of Libra, where it starts"), num("viaTo", 0, 30, "°", "of Scorpio, where it ends")] },
  { k: "mSlow", of: "Moon", code: "L", on: "shade", name: "Slow Moon", dials: [num("mSlowSpeed", 11.5, 15, "° a day", "slower than")] },
  { k: "mEcl", of: "Moon and Sun", code: "E", on: "strike", name: "Near an eclipse", dials: [num("eclDays", 0.5, 14, " days", "either side"), yes("eclPen", "penumbral lunar eclipses count")] },
  { k: "nat", of: "natal points", code: "M", on: "strike", name: "Mars or Saturn hard on a natal point", dials: [num("natIn", 0, 15, "°", "orb while applying"), num("natOut", 0, 15, "°", "orb after it perfects")] },
  { k: "hours", of: "days", plain: true, name: "Waking hours", dials: [num("wakeFrom", 0, 23, "", "from hour"), num("wakeTo", 1, 24, "", "to hour"), num("clearH", 1, 24, "", "clear hours that make a day open"), num("cutH", 0.5, 24, "", "struck waking hours that mark an open or shaded day as cut; 24 = never"), num("partH", 0.5, 24, "", "clear hours that make a part day"), yes("shadeInPool", "shaded time counts in the pool; off: the pool, its letters and its counts are clear time alone")] },
];
const CODE = { cazimi: "Z" }; for (const r of RULES) if (r.code) CODE[r.k] = r.code;

/* ---------------- small geometry ---------------- */
const wrap = (x) => { const y = (x + 180) % 360; return y < 0 ? y + 180 : y - 180; };   /* to -180..180 */
const n360 = (x) => ((x % 360) + 360) % 360;
const signOf = (L) => Math.floor(n360(L) / 30) % 12;
const byT = (a, b) => a.t - b.t, byStart = (a, b) => a.start - b.start || a.end - b.end;
const overlap = (a, b, c, d) => Math.max(0, Math.min(b, d) - Math.max(a, c));

/* ---------------- the sky, from the library or from a table ----------------
   { lon(body, ms), star(name, ms) } in degrees, sidereal(ms) -> { ramc at Greenwich (degrees), eps (radians) },
   eclipses(ms, ms) -> [{ t, body: "Sun"|"Moon", type, lon }]; from a table also start (ms) and before */
function skyOf(A) {
  const W = WB(), X = XB(), mem = {}, starMem = new Map();
  const lon = (b, t) => { const k = Math.round(t), m = mem[b] || (mem[b] = new Map()); let v = m.get(k);
    if (v === undefined) m.set(k, v = W.bodyLon(A, b, new Date(k))); return v; };
  const star = (name, t) => { const k = Math.round(t); let m = starMem.get(k); if (!m) starMem.set(k, m = {});
    if (name in m) return m[name];
    if (!(name in MORE_STARS)) { for (const [n, L] of X.starLongitudes(A, new Date(k))) m[n.split(" (")[0]] = L; return m[name]; }
    /* same steps as starLongitudes in extras.js, which only knows its own fifteen */
    const [ra0, dec0, pmRa, pmDec] = MORE_STARS[name], yrs = (k - Date.UTC(2000, 0, 1, 12)) / (365.25 * DAY);
    A.DefineStar(A.Body.Star2, ra0 + pmRa * yrs / 3.6e6 / Math.cos(dec0 * Math.PI / 180) / 15, dec0 + pmDec * yrs / 3.6e6, 1000);
    return m[name] = A.Ecliptic(A.GeoVector(A.Body.Star2, new Date(k), true)).elon; };
  const sidereal = (t) => { const a = W.angles(A, new Date(Math.round(t)), 0, 0); return { ramc: a.ramc, eps: a.eps }; };
  const eclipses = (t0, t1) => { const out = [];
    for (let e = A.SearchGlobalSolarEclipse(new Date(t0)); e.peak.date.getTime() < t1; e = A.NextGlobalSolarEclipse(e.peak)) out.push({ t: e.peak.date.getTime(), body: "Sun", type: String(e.kind) });
    for (let e = A.SearchLunarEclipse(new Date(t0)); e.peak.date.getTime() < t1; e = A.NextLunarEclipse(e.peak)) out.push({ t: e.peak.date.getTime(), body: "Moon", type: String(e.kind) });
    return out.map((e) => ({ ...e, lon: lon(e.body, e.t) })).sort(byT); };
  return { lon, star, sidereal, eclipses };
}

/* The raw measurements: longitude and speed of each body (and the six stars) at even steps, from which every
   rule can be worked out again. Between two rows use the cubic that fits both values and both speeds
   (Hermite); skyOfTable does. The steps are picked so that the curve stays within 0.01″ of the library.
   `before` is the one thing the rows cannot tell: cameFrom() at the start of the table, for each pair. */
const STEP_H = { Moon: 6, Mercury: 12 };
function tableOf(sky, from, to) {
  const t0 = from - PAD - DAY, t1 = to + PAD + DAY, r6 = (x) => Math.round(x * 1e6) / 1e6;
  const rows = (f, hours) => { const h = hours * HOUR, lon = [], speed = [];
    for (let t = t0; t < t1 + h; t += h) { lon.push(r6(n360(f(t)))); speed.push(r6(wrap(f(t + EPS) - f(t - EPS)) * DAY / (2 * EPS))); }
    return { stepHours: hours, lon, speed }; };
  const bodies = {}, stars = {}, before = {}, a = sky.sidereal(t0), b = sky.sidereal(t1);
  for (const s of STRIPS) bodies[s] = rows((t) => sky.lon(s, t), STEP_H[s] || 24);
  for (const s of STARS) stars[s] = rows((t) => sky.star(s, t), 240);
  for (const [p, q] of PLANETS.flatMap((p) => [...MALEFICS, ...BENEFICS].filter((q) => q !== p).map((q) => [p, q])).concat(MALEFICS.map((m) => [m]))) before[pair(p, q)] = r6(cameFrom(sky, p, q, t0));
  return { start: t0, end: t1, bodies, stars, before, sidereal: { ramcStart: a.ramc, ramcEnd: b.ramc, epsStart: a.eps, epsEnd: b.eps }, eclipses: sky.eclipses(t0, t1) };
}
function skyOfTable(table) {
  const ms = (t) => typeof t === "string" ? Date.parse(t) : t, T = { ...table, start: ms(table.start), end: ms(table.end), eclipses: table.eclipses.map((e) => ({ ...e, t: ms(e.t) })) };
  const read = (r, t) => { const h = r.stepHours * HOUR, i = Math.max(0, Math.min(r.lon.length - 2, Math.floor((t - T.start) / h))), s = (t - T.start) / h - i, d = h / DAY;
    const a = r.lon[i], b = a + wrap(r.lon[i + 1] - a), q = 1 - s;
    return n360((1 + 2 * s) * q * q * a + s * q * q * d * r.speed[i] + s * s * (3 - 2 * s) * b - s * s * q * d * r.speed[i + 1]); };
  const S = T.sidereal, span = T.end - T.start, turns = Math.round((span / DAY * 360.98564736629 - (S.ramcEnd - S.ramcStart)) / 360);
  return { start: T.start, before: T.before, lon: (b, t) => read(T.bodies[b], t), star: (n, t) => read(T.stars[n], t), eclipses: (a, b) => T.eclipses.filter((e) => e.t >= a && e.t < b),
    sidereal: (t) => { const x = (t - T.start) / span; return { ramc: n360(S.ramcStart + x * (S.ramcEnd - S.ramcStart + 360 * turns)), eps: S.epsStart + x * (S.epsEnd - S.epsStart) }; } };
}
const risingLon = (sky, t, place) => { const s = sky.sidereal(t); return WB().anglesFrom(n360(s.ramc + place.lon), place.lat, s.eps).asc; };

/* ---------------- solving for instants ---------------- */
/* Where f changes sign between a and b (ms). Chandrupatla's method: inverse quadratic steps, halving when they
   would not help, always keeping the sign change boxed in. Stops at 5 ms, or when f is 1e-9° from zero. */
function root(f, a, b, fa, fb) {
  if (fa === undefined) fa = f(a); if (fb === undefined) fb = f(b);
  if (fa === 0) return a; if (fb === 0) return b;
  let c = a, fc = fa, s = fa / (fa - fb);                                       /* first guess: the straight line */
  for (let n = 0; n < 100; n++) {
    const x = a + s * (b - a), fx = f(x); if (Math.abs(fx) < 1e-9) return x;
    if (Math.sign(fx) === Math.sign(fa)) { c = a; fc = fa; } else { c = b; fc = fb; b = a; fb = fa; }
    a = x; fa = fx;
    const lim = 5 / Math.abs(b - a); if (lim > 0.5) break;
    const xi = (a - b) / (c - b), phi = (fa - fb) / (fc - fb);
    s = phi * phi < xi && (1 - phi) * (1 - phi) < 1 - xi ? fa / (fb - fa) * fc / (fb - fc) + (c - a) / (b - a) * fa / (fc - fa) * fb / (fc - fb) : 0.5;
    s = Math.min(1 - lim, Math.max(lim, s));
  }
  return Math.abs(fa) < Math.abs(fb) ? a : b;
}
/* An angle followed through the sample times T (values V, function f): unwrapped, with every turning point solved
   and put in, so that between two neighbouring points it only rises or only falls. */
function track(T, V, f) {
  const P = [], turns = [], rate = (t) => wrap(f(t + EPS) - f(t - EPS)); let u = V[0];
  const U = V.map((v, i) => (i ? u += wrap(v - V[i - 1]) : u));
  for (let i = 0; i < T.length; i++) {
    P.push([T[i], U[i]]);
    if (i === 0 || i === T.length - 1 || (U[i] - U[i - 1]) * (U[i + 1] - U[i]) > 0) continue;
    const t = root(rate, T[i - 1], T[i + 1]);
    if (!turns.length || t - turns[turns.length - 1].t > 1000) turns.push({ t, v: U[i] + wrap(f(t) - V[i]), rises: U[i + 1] > U[i] || U[i] < U[i - 1] });
  }
  for (const x of turns) P.push([x.t, x.v]);
  return { f, points: P.sort((a, b) => a[0] - b[0]), turns };
}
/* every instant at which the tracked angle equals x (mod 360) */
function cross(tr, x) {
  const out = [], P = tr.points, f = (t) => wrap(tr.f(t) - x);
  for (let i = 1; i < P.length; i++) {
    const [a, va] = P[i - 1], [b, vb] = P[i], lo = Math.min(va, vb), hi = Math.max(va, vb);
    for (let y = x + 360 * Math.ceil((lo - x) / 360); y < hi; y += 360) out.push(root(f, a, b, va - y, vb - y));
  }
  return out;
}
/* How far the run under way at t had come: where p stood from q (or, with no q, on the zodiac) when it last
   turned, less where it stands at t. Read back two days at a time. Past 20° it stops, because no orb reaches that
   far; and a table stops at its own start, where `before` holds the rest. */
const FAR = 20, pair = (p, q) => q ? `${p}-${q}` : p;
function cameFrom(sky, p, q, t) {
  const f = (x) => q ? sky.lon(p, x) - sky.lon(q, x) : sky.lon(p, x), rate = (x) => wrap(f(x + EPS) - f(x - EPS)), way = Math.sign(rate(t)); let u = 0;
  while (Math.abs(u) < FAR) {
    if (t <= sky.start) return u + (sky.before && pair(p, q) in sky.before ? sky.before[pair(p, q)] : -way * FAR);
    const s = sky.start === undefined ? t - 2 * DAY : Math.max(sky.start, t - 2 * DAY);
    if (rate(s) * way < 0) return u + wrap(f(root(rate, s, t)) - f(t));
    u += wrap(f(s) - f(t)); t = s;
  }
  return u;
}
/* Cut a span at the given instants and ask what holds in the middle of each piece: state(ms) -> null or
   { kind, what, ... }. Neighbours in the same state are joined. */
function slice(cuts, t0, t1, state) {
  const P = [t0], out = [];
  for (const c of [...cuts].sort((a, b) => a - b)) if (c > P[P.length - 1] + 50 && c < t1 - 50) P.push(c);
  P.push(t1);
  for (let i = 1; i < P.length; i++) {
    const s = state((P[i - 1] + P[i]) / 2), last = out[out.length - 1]; if (!s) continue;
    if (last && last.end === P[i - 1] && last.kind === s.kind && last.what === s.what && last.rule === s.rule) last.end = P[i];
    else out.push({ start: P[i - 1], end: P[i], ...s });
  }
  return out;
}

/* ---------------- the calendar ----------------
   o: { sky, from, to (ms), rules (any of DEFAULTS), natal: [{ name, lon }] or nothing }
   -> { from, to, rules, strips: { Moon: [{ start, end, rule, code, kind, what, open }] ... }, next, events }
   open: [began before the range, runs past it]. An aspect also has asp: { body, to, angle }, the numbers behind
   its words (and lon when `to` is a natal point, which stands still). next: the Moon's road, one entry per stretch
   between exact aspects: { start, end, sign, body, angle }, body null while she makes no more in that sign; where
   she heads for a benefic (see find) also marks: what strikes or shades that benefic from then to the exact aspect. */
function build(o) {
  const W = WB(), sky = o.sky, lon = sky.lon, R = { ...DEFAULTS, ...(o.rules || {}) }, t0 = o.from - PAD, t1 = o.to + PAD;
  const on = (k) => !!R[k] && R[k] !== "off", T = []; for (let t = t0; t < t1 + HALF; t += HALF) T.push(t);
  const strips = {}; for (const s of STRIPS) strips[s] = [];
  const put = (strip, rule, list) => { for (const x of list) strips[strip].push({ rule, ...x }); };
  const cut = (cuts, state) => slice(cuts, t0, t1, state);

  /* each body, and each pair (p measured from q), is sampled and tracked once, when first asked for */
  const sampled = {}, samples = (b) => sampled[b] || (sampled[b] = T.map((t) => lon(b, t))), tracks = {};
  const path = (b) => tracks[b] || (tracks[b] = track(T, samples(b), (t) => lon(b, t)));
  const gap = (p, q) => { const k = `${p}-${q}`; return tracks[k] || (tracks[k] = track(T, samples(p).map((v, i) => v - samples(q)[i]), (t) => lon(p, t) - lon(q, t))); };
  const both = (tr, d) => d ? cross(tr, d).concat(cross(tr, -d)) : cross(tr, 0);
  const speed = (b, t) => wrap(lon(b, t + EPS) - lon(b, t - EPS)) * DAY / (2 * EPS);
  const apart = (p, q, t) => Math.abs(wrap(lon(p, t) - lon(q, t))), stops = (b) => path(b).turns.map((x) => x.t);
  const entries = (b) => W.SIGNS.flatMap((_, s) => cross(path(b), s * 30));

  /* stretches of the given aspects along one track: `closing` orb, `leaving` orb, and a wider zone that shades.
     who: { body, to }, or { body, to, lon } for a natal point; lead: words to put first */
  const aspects = (tr, who, angles, closing, leaving, wide, kind, lead, extra) => {
    const reach = Math.max(closing, leaving, wide), rims = [...new Set([closing, leaving, wide])].filter((r) => r > 0), cuts = [...tr.turns.map((x) => x.t), ...((extra && extra.cuts) || [])];
    for (const a of angles) for (const c of a % 180 ? [a, -a] : [a]) { cuts.push(...cross(tr, c)); for (const r of rims) cuts.push(...cross(tr, c + r), ...cross(tr, c - r)); }
    /* a growing orb: did the two come from the exact aspect, or turn back before it? They did turn back when, at
       their last turn, they stood on the same side of it as now. off: how far past it (or short of it) they stand.
       With no turn since the window began, look further back; from the second sample, since a turn right after the
       first one does not show in the track */
    let early = null; const [, [t1, u1]] = tr.points;
    const turnedBack = (t, off) => {
      const u = tr.points.filter((x) => x[0] <= t).pop()[1], now = u + wrap(tr.f(t) - u), turn = tr.turns.filter((x) => x.t <= t).pop();
      if (!turn && early === null) early = u1 + cameFrom(sky, who.body, who.lon === undefined ? who.to : undefined, t1);
      return (off + (turn ? turn.v : early) - now) * off > 0; };
    return cut(cuts, (t) => {
      const d = wrap(tr.f(t)), s = Math.abs(d), a = angles.reduce((x, y) => Math.abs(s - y) < Math.abs(s - x) ? y : x), orb = Math.abs(s - a), off = Math.sign(d) * (s - a);
      if (orb >= reach || (extra && !extra.ok(t))) return null;
      const closes = wrap(tr.f(t + EPS) - tr.f(t - EPS)) * off < 0, goal = `${ASPECT[a]} with ${who.lon === undefined ? "" : "natal "}${who.to}`, asp = { ...who, angle: a };
      const what = lead + (closes ? `applying to ${goal}` : turnedBack(t, off) ? `moving away from ${goal} without reaching it` : `separating from ${goal}`);
      return orb < (closes ? closing : leaving) ? { kind, what, asp } : orb < wide ? { kind: "shade", what: `${what}, wider zone`, asp } : null;
    });
  };

  /* -- retrograde, stations -- */
  for (const p of PLANETS) if (p !== "Sun") {
    if (on("retro")) put(p, "retro", cut(stops(p), (t) => speed(p, t) < 0 ? { kind: R.retro, what: "retrograde" } : null));
    if (on("station")) put(p, "station", path(p).turns.map((x) => ({ start: x.t - R.stationDays * DAY, end: x.t + R.stationDays * DAY, kind: R.station, what: `within ${R.stationDays} day${R.stationDays === 1 ? "" : "s"} of turning ${x.rises ? "direct" : "retrograde"}` })));
  }
  /* -- the Sun's light: cazimi, combust, beams -- */
  const caz = R.cazimi && R.cazMin > 0 ? R.cazMin / 60 : 0;
  if (on("combust") || on("beams")) for (const p of PLANETS) if (p !== "Sun")
    strips[p].push(...cut([...new Set([caz, on("combust") ? R.combDeg : 0, on("beams") ? R.beamsDeg : 0])].filter(Boolean).flatMap((d) => both(gap(p, "Sun"), d)), (t) => {
      const e = apart(p, "Sun", t);
      if (e < caz) return { rule: "cazimi", kind: "good", what: "cazimi" };
      if (on("combust") && e < R.combDeg) return { rule: "combust", kind: R.combust, what: "combust" };
      return on("beams") && e < R.beamsDeg ? { rule: "beams", kind: R.beams, what: "under the beams" } : null;
    }));
  /* -- hard aspects from the malefics -- */
  if (on("mal")) for (const p of PLANETS) for (const m of MALEFICS) if (m !== p)
    put(p, "mal", aspects(gap(p, m), { body: p, to: m }, HARD, R.orbIn, R.orbOut, R.wide ? R.wideDeg : 0, R.mal, ""));
  /* -- detriment and fall, with reception -- */
  const weak = (p, L) => { const s = signOf(L); return W.DOMICILE[(s + 6) % 12] === p ? "detriment" : W.EXALT[p] === (s + 6) % 12 ? "fall" : null; };
  const SEES = [0, 2, 3, 4, 6, 8, 9, 10], light = (b) => b === "Sun" || b === "Moon";
  const strong = (b, t) => light(b) || (speed(b, t) >= 0 && apart(b, "Sun", t) >= R.combDeg);              /* direct and not combust */
  const strongCuts = (b) => light(b) ? [] : stops(b).concat(both(gap(b, "Sun"), R.combDeg));
  if (on("debil")) for (const p of PLANETS) {
    const stay = cut(entries(p), (t) => { const L = lon(p, t), w = weak(p, L); return w ? { kind: "x", what: `in ${w} (${W.SIGNS[signOf(L)]})`, s: signOf(L) } : null; });
    for (const x of stay) {
      const ruler = W.DOMICILE[x.s], may = R.recep && (R.recepMal || !MALEFICS.includes(ruler));
      const inside = may ? entries(ruler).concat(strongCuts(ruler)).filter((t) => t > x.start && t < x.end) : [];
      put(p, "debil", slice(inside, x.start, x.end, (t) => { const L = lon(ruler, t);
        return may && strong(ruler, t) && !weak(ruler, L) && SEES.includes((signOf(L) - x.s + 12) % 12) ? { kind: "note", what: `${x.what}, received by ${ruler}` } : { kind: R.debil, what: x.what }; }));
    }
  }
  /* -- enclosure: the nearest body on each side -- */
  const nearest = (p, t) => { let ahead = null, behind = null; for (const q of STRIPS) if (q !== p) { const f = n360(lon(q, t) - lon(p, t)); if (!ahead || f < ahead[1]) ahead = [q, f]; if (!behind || 360 - f < behind[1]) behind = [q, 360 - f]; } return [ahead, behind]; };
  let met = null; const meetings = () => met || (met = STRIPS.flatMap((p, i) => STRIPS.slice(i + 1).flatMap((q) => cross(gap(p, q), 0))));
  const enclosed = (p, pair, make) => cut(meetings().concat(pair.flatMap((q) => both(gap(p, q), R.enclDeg))), (t) => {
    const [a, b] = nearest(p, t); return a[0] !== b[0] && pair.includes(a[0]) && pair.includes(b[0]) && a[1] <= R.enclDeg && b[1] <= R.enclDeg ? make : null; });
  if (on("encl")) for (const p of PLANETS) {
    if (!MALEFICS.includes(p)) put(p, "encl", enclosed(p, MALEFICS, { kind: R.encl, what: "enclosed by Mars and Saturn" }));
    if (R.enclBen && !BENEFICS.includes(p)) put(p, "encl", enclosed(p, BENEFICS, { kind: "note", what: "enclosed by Venus and Jupiter" }));
  }
  /* -- bounds -- */
  if (on("bounds")) for (const p of PLANETS) if (!(p === "Sun" && R.boundsMode === "own"))
    put(p, "bounds", cut(W.BOUNDS.flatMap((row, s) => row.flatMap(([, end]) => cross(path(p), s * 30 + end))), (t) => { const b = W.boundLord(n360(lon(p, t)));
      return b !== p && (R.boundsMode === "own" || MALEFICS.includes(b)) ? { kind: R.bounds, what: `in the bounds of ${b}` } : null; }));
  /* -- fixed stars -- */
  if (on("star")) for (const name of STARS) if (R["star" + name]) { const mid = sky.star(name, (t0 + t1) / 2);
    for (const p of PLANETS) if (samples(p).some((v) => Math.abs(wrap(v - mid)) < R.starOrb + 2)) {
      const tr = track(T, T.map((t, i) => samples(p)[i] - sky.star(name, t)), (t) => lon(p, t) - sky.star(name, t));
      put(p, "star", cut(both(tr, R.starOrb), (t) => Math.abs(wrap(tr.f(t))) <= R.starOrb ? { kind: R.star, what: `conjunct ${name}` } : null));
    } }
  /* -- supported -- */
  if (on("sup")) for (const p of PLANETS) {
    for (const b of BENEFICS) if (b !== p) put(p, "sup", aspects(gap(p, b), { body: p, to: b }, R.supConj ? [0, 60, 120] : [60, 120], R.supIn, R.supOut, 0, "good", "supported: ",
      R.supStrong ? { cuts: strongCuts(b), ok: (t) => strong(b, t) } : null));
    if (R.supEncl && !BENEFICS.includes(p)) put(p, "sup", enclosed(p, BENEFICS, { kind: "good", what: "supported: enclosed by Venus and Jupiter" }));
  }

  /* -- the Moon's road: sign entries, and every exact aspect to the other six, in order -- */
  const ingress = W.SIGNS.flatMap((_, s) => cross(path("Moon"), s * 30).map((t) => ({ t, sign: s }))).sort(byT);
  const hits = PLANETS.flatMap((q) => [0, 60, 90, 120, 180, 240, 270, 300].flatMap((a) => cross(gap("Moon", q), a).map((t) => ({ t, body: q, angle: a > 180 ? 360 - a : a })))).sort(byT);
  const next = [];
  for (let i = 0, h = 0; i + 1 < ingress.length; i++) { let start = ingress[i].t; const { sign } = ingress[i], end = ingress[i + 1].t;
    while (h < hits.length && hits[h].t <= start) h++;
    for (; h < hits.length && hits[h].t < end; h++) { next.push({ start, end: hits[h].t, sign, body: hits[h].body, angle: hits[h].angle }); start = hits[h].t; }
    next.push({ start, end, sign, body: null, angle: null }); }
  if (on("mVoid")) {
    const v = { kind: R.mVoid, what: "void of course" };
    if (R.voidBy === "orb") {
      const reach = PLANETS.map((q) => [q, (W.ORB.Moon + W.ORB[q]) / 2]), ray = [0, 60, 90, 120, 180, 240, 270, 300];
      put("Moon", "mVoid", cut(hits.map((x) => x.t).concat(reach.flatMap(([q, orb]) => ray.flatMap((a) => cross(gap("Moon", q), a - orb)))),
        (t) => reach.some(([q, orb]) => { const d = lon("Moon", t) - lon(q, t); return ray.some((a) => n360(a - d) <= orb); }) ? null : v));
    } else if (R.voidBy === "30") for (let i = 1; i < hits.length; i++) { const from30 = lon("Moon", hits[i].t) - 30, f = (t) => wrap(lon("Moon", t) - from30);
      if (f(hits[i - 1].t) < 0) put("Moon", "mVoid", [{ start: hits[i - 1].t, end: root(f, hits[i - 1].t, hits[i].t), ...v }]);
    } else put("Moon", "mVoid", next.filter((x) => !x.body).map((x) => ({ start: x.start, end: x.end, ...v })));
  }
  if (on("mHard")) put("Moon", "mHard", next.filter((x) => MALEFICS.includes(x.body) && HARD.includes(x.angle)).map((x) => ({ start: x.start, end: x.end, kind: R.mHard, what: `next aspect is the ${ASPECT[x.angle]} with ${x.body}` })));
  if (on("mBeams")) put("Moon", "mBeams", cut(both(gap("Moon", "Sun"), R.mBeamsDeg), (t) => apart("Moon", "Sun", t) < R.mBeamsDeg ? { kind: R.mBeams, what: "under the Sun's beams" } : null));
  for (const [k, s, what] of [["mFall", 7, "in Scorpio (fall)"], ["mDetr", 9, "in Capricorn (detriment)"]])
    if (on(k)) put("Moon", k, cut(ingress.map((x) => x.t), (t) => signOf(lon("Moon", t)) === s ? { kind: R[k], what } : null));
  if (on("mVia")) { const a = 180 + R.viaFrom, b = 210 + R.viaTo;
    put("Moon", "mVia", cut(cross(path("Moon"), a).concat(cross(path("Moon"), b)), (t) => { const L = n360(lon("Moon", t)); return L >= a && L < b ? { kind: R.mVia, what: "in the via combusta" } : null; })); }
  if (on("mSlow")) { const v = (t) => speed("Moon", t), tr = track(T, T.map(v), v);
    put("Moon", "mSlow", cut(cross(tr, R.mSlowSpeed), (t) => v(t) < R.mSlowSpeed ? { kind: R.mSlow, what: `slower than ${R.mSlowSpeed}° a day` } : null)); }
  const eclipses = sky.eclipses(t0, t1);
  if (on("mEcl")) for (const e of eclipses) if (R.eclPen || e.type !== "penumbral") for (const s of ["Moon", "Sun"])
    put(s, "mEcl", [{ start: e.t - R.eclDays * DAY, end: e.t + R.eclDays * DAY, kind: R.mEcl, what: `near ${e.type === "annular" ? "an" : "a"} ${e.type} ${e.body === "Sun" ? "solar" : "lunar"} eclipse` }]);

  /* -- the personal strip: both malefics on the natal points, treated alike -- */
  if (o.natal) { strips.Natal = []; if (on("nat")) for (const m of MALEFICS) for (const pt of o.natal)
    put("Natal", "nat", aspects(track(T, samples(m).map((v) => v - pt.lon), (t) => lon(m, t) - pt.lon), { body: m, to: pt.name, lon: pt.lon }, HARD, R.natIn, R.natOut, 0, R.nat, `${m} `)); }

  /* -- how the benefics she heads for are doing. Read before the clip: the aspect may perfect after the range ends -- */
  const road = next.filter((x) => x.end > o.from && x.start < o.to);
  for (const x of road) if (isAim(x)) x.marks = strips[x.body].filter((y) => (y.kind === "strike" || y.kind === "shade") && y.end > x.start && y.start < x.end)
    .map((y) => ({ start: y.start, end: y.end, kind: y.kind, what: y.what })).sort(byStart);

  /* -- clip to the range; what happened when, for labels and for checking -- */
  const inside = (t) => t >= o.from && t < o.to, order = Object.keys(CODE);
  for (const s in strips) strips[s] = strips[s].filter((x) => x.end > o.from && x.start < o.to)
    .map((x) => ({ start: Math.max(x.start, o.from), end: Math.min(x.end, o.to), rule: x.rule, code: CODE[x.rule], kind: x.kind, what: x.what, open: [x.start < o.from, x.end > o.to], ...(x.asp ? { asp: x.asp } : {}) }))
    .sort((a, b) => a.start - b.start || order.indexOf(a.rule) - order.indexOf(b.rule));
  const events = {
    signs: STRIPS.flatMap((b) => W.SIGNS.flatMap((_, s) => cross(path(b), s * 30).filter(inside).map((t) => { const back = speed(b, t) < 0; return { t, body: b, sign: back ? (s + 11) % 12 : s, back }; }))).sort(byT),
    stations: PLANETS.filter((b) => b !== "Sun").flatMap((b) => path(b).turns.filter((x) => inside(x.t)).map((x) => ({ t: x.t, body: b, turns: x.rises ? "direct" : "retrograde", lon: n360(x.v) }))).sort(byT),
    malefic: PLANETS.flatMap((p) => MALEFICS.filter((m) => m !== p && !(p === "Saturn" && m === "Mars")).flatMap((m) => [0, 90, 180, 270].flatMap((a) => cross(gap(p, m), a).filter(inside).map((t) => ({ t, body: p, with: m, angle: a > 180 ? 360 - a : a }))))).sort(byT),
    sun: PLANETS.filter((b) => b !== "Sun").flatMap((b) => cross(gap(b, "Sun"), 0).filter(inside).map((t) => ({ t, body: b }))).sort(byT),
    moon: hits.filter((x) => inside(x.t)), eclipses: eclipses.filter((e) => inside(e.t)),
  };
  return { from: o.from, to: o.to, rules: R, strips, next: road, events };
}

/* ---------------- reading the strips ---------------- */
/* a list of stretches -> the whole range in pieces of one tier: 2 struck, 1 shaded, 0 clear */
function tiers(list, from, to) {
  const ev = [], n = [0, 0], out = []; let t = from;
  for (const x of list) { const k = x.kind === "strike" ? 1 : x.kind === "shade" ? 0 : -1; if (k >= 0) ev.push([x.start, k, 1], [x.end, k, -1]); }
  ev.sort((a, b) => a[0] - b[0]);
  const upTo = (end) => { if (end <= t) return; const tier = n[1] ? 2 : n[0] ? 1 : 0, last = out[out.length - 1];
    if (last && last.tier === tier) last.end = end; else out.push({ start: t, end, tier }); t = end; };
  for (const [x, k, d] of ev) { upTo(Math.min(Math.max(x, from), to)); n[k] += d; }
  upTo(to); return out;
}
const poolTiers = (res, pool) => tiers(pool.flatMap((s) => res.strips[s] || []), res.from, res.to);

/* ---------------- local time ----------------
   zone("America/New_York") or zone(5.5): { name, off(ms), wall(ms) -> a Date whose UTC fields read as the wall
   clock, at(year, month 1-12, day, hour) -> ms }. A wall time that happens twice is the first of the two; one
   the clocks skip is the instant they jump. */
function zone(tz) {
  let off, name = tz;
  if (typeof tz === "number") { off = () => tz * HOUR; const m = Math.round(Math.abs(tz) * 60); name = `UTC${tz < 0 ? "-" : "+"}${Math.floor(m / 60)}${m % 60 ? ":" + String(m % 60).padStart(2, "0") : ""}`; }
  else { const f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" });
    off = (t) => { const o = {}; for (const p of f.formatToParts(t)) o[p.type] = +p.value; return Date.UTC(o.year, o.month - 1, o.day, o.hour, o.minute, o.second) - Math.floor(t / 1000) * 1000; }; }
  const at = (y, m, d, h) => {
    const want = Date.UTC(y, m - 1, d) + (h || 0) * HOUR, tries = [want - off(want - DAY), want - off(want + DAY)], hit = tries.filter((t) => t + off(t) === want);
    if (hit.length) return Math.min(...hit);
    let a = Math.min(...tries), b = Math.max(...tries); const before = off(a);                 /* skipped by the clocks: find the jump */
    while (b - a > 1) { const c = Math.floor((a + b) / 2); if (off(c) === before) a = c; else b = c; }
    return b; };
  return { name, off, wall: (t) => new Date(t + off(t)), at };
}

/* the waking hours of a local day, in pieces [from, to]: one piece, or two on a date the zone had twice. There the clocks
   go back by about a day, so the second round is found by its own offset, not by the clock alone */
function waking(z, [y, m, d], start, end, R) {
  const hours = [R.wakeFrom, R.wakeTo]; if (end - start < 1.5 * DAY) return [hours.map((h) => z.at(y, m, d, h))];
  const first = z.off(start); let a = start, b = end - 1; while (b - a > 1) { const c = Math.floor((a + b) / 2); if (z.off(c) === first) a = c; else b = c; }
  return [[start, b, first], [b, end, z.off(b)]].map(([from, to, off]) => hours.map((h) => Math.min(to, Math.max(from, Date.UTC(y, m - 1, d) + h * HOUR - off)))).filter(([p, q]) => q > p);
}
/* One entry per local day: { date, start, end, wake: [from, to], wakes, strips }. A calendar day the zone skipped whole has
   no entry. wakes: the waking hours in pieces (see waking); wake is the first of them, on nearly every day the only one.
   For each strip, and for the Pool: the milliseconds clear and shaded (awake and overnight), the waking ones struck, whether
   a benefic supports it in waking hours, whether it is cut, and one letter:
     .  open: clearH waking hours or more left    /  open but cut: as many left, yet cutH or more are struck
     a small letter: open, but more than half of what is left is shaded; on the Pool s, or % when it is cut as well
     P  part of the day only    N  only overnight    Z  a cazimi that nothing else strikes falls in its waking hours
     any other capital: too little left; the rule that strikes most of it (for the Pool just -)
   LEFT is clear and shaded time together. On the Pool with shadeInPool off it is clear time alone: shaded time is no pool
   then, so it is lost like struck time, there is no s and no %, and cutH counts struck and shaded hours. That way the
   letters, what is counted from them, pieces() and find() say the same under both settings. The strips' own rows do not
   change with it: they say how each body stands, not what counts.
   cut: an open day, shaded or not, with cutH waking hours or more lost. A strip's small letter has no second form for it. */
function days(res, z, pool) {
  const R = res.rules, out = [], T = {}, lists = { ...res.strips, Pool: pool.flatMap((s) => res.strips[s] || []) }, seen = {};
  for (const s in lists) T[s] = tiers(lists[s], res.from, res.to);
  const need = Math.min(R.clearH, R.wakeTo - R.wakeFrom) * HOUR, part = R.partH * HOUR, hole = R.cutH < 24 ? R.cutH * HOUR : Infinity;
  const w = z.wall(res.from); let ymd = [w.getUTCFullYear(), w.getUTCMonth() + 1, w.getUTCDate()];
  for (;;) {
    const [y, m, d] = ymd, start = z.at(y, m, d), end = z.at(y, m, d + 1), n = new Date(Date.UTC(y, m - 1, d + 1)); if (start >= res.to) return out;
    const wakes = end > start ? waking(z, ymd, start, end, R) : null; ymd = [n.getUTCFullYear(), n.getUTCMonth() + 1, n.getUTCDate()]; if (!wakes) continue;
    const day = { date: new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10), start, end, wake: wakes[0], wakes, strips: {} };
    const up = (a, b) => wakes.reduce((t, [p, q]) => t + overlap(a, b, p, q), 0), long = up(start, end);
    for (const s in lists) {
      const pooled = s === "Pool", counts = !pooled || R.shadeInPool, h = { clear: 0, shaded: 0, clearNight: 0, shadedNight: 0 }, free = []; let i = seen[s] || 0;
      while (i < T[s].length && T[s][i].end <= start) i++;
      seen[s] = i;
      for (; i < T[s].length && T[s][i].start < end; i++) { const x = T[s][i]; if (x.tier === 2) continue;
        const awakeToo = up(x.start, x.end), night = overlap(x.start, x.end, start, end) - awakeToo; if (!x.tier || counts) free.push(x);
        if (x.tier) { h.shaded += awakeToo; h.shadedNight += night; } else { h.clear += awakeToo; h.clearNight += night; } }
      const today = lists[s].filter((x) => x.end > start && x.start < end), left = h.clear + (counts ? h.shaded : 0), night = h.clearNight + (counts ? h.shadedNight : 0);
      const most = (kind) => { const sum = {}; for (const x of today) if (x.kind === kind) sum[x.code] = (sum[x.code] || 0) + up(x.start, x.end); return Object.keys(sum).sort((a, b) => sum[b] - sum[a])[0]; };
      const during = (rule) => today.some((x) => x.rule === rule && x.kind === "good" && free.some((f) => up(Math.max(f.start, x.start), Math.min(f.end, x.end)) > 0));
      const wide = left >= need, cut = wide && long - left >= hole, dim = counts && h.shaded > left / 2;
      const code = !pooled && during("cazimi") ? "Z" : wide ? (!dim ? (cut ? "/" : ".") : !pooled ? most("shade").toLowerCase() : cut ? "%" : "s") : left >= part ? "P"
        : night >= part ? "N" : pooled ? "-" : most("strike") || "N";
      day.strips[s] = { code, ...h, struck: long - h.clear - h.shaded, cut: cut && code !== "Z", supported: during("sup") };
    }
    out.push(day);
  }
}
/* the day numbers before a date in its month, for the columns of a calendar: without one the zone skipped */
const daysBefore = (z, date) => { const [y, m, d] = date.split("-").map(Number), L = []; for (let k = 1; k < d; k++) if (z.at(y, m, k + 1) > z.at(y, m, k)) L.push(k); return L; };
/* how much of [a, b] falls in waking hours, and the longest unbroken piece of that (two days with no night between them are one piece) */
const awake = (dayList, a, b) => dayList.reduce((s, d) => s + (d.end > a && d.start < b ? d.wakes.reduce((t, [p, q]) => t + overlap(a, b, p, q), 0) : 0), 0);
function awakePiece(dayList, a, b) {
  let best = 0, from = null, to = null;
  for (const d of dayList) for (const [x, y] of d.wakes) { if (x === to) to = y; else { from = x; to = y; } best = Math.max(best, overlap(a, b, from, to)); }
  return best;
}

/* ---------------- the hour finder ----------------
   o: { pool: strips that must not be struck, min (waking hours, in one unbroken piece), moonTo: benefics or null,
   moonToStruck: true to let a struck benefic count, asc: sign numbers or null, ascRuler: true to ask that the rising
   sign's ruler is not struck either, place, dayList }
   -> windows { start, end, tier, parts, before, after, awake, asc, ruler, moonTo, toBenefic }, best first: clear
   before shaded, then those with the Moon going to a benefic (toBenefic), then the most waking time (awake, all told).

   LONG ENOUGH   min has to fit in one unbroken piece of waking time. An evening and the next morning are two.
   ONE STRETCH, SEVERAL WINDOWS   Unstruck time that turns from clear to shaded, or back, is cut there: merged, a few
   clear minutes would lift hours of shaded time to the top of the list, or shading at one end would sink a clear day.
   But every window knows what it was cut from: before and after are the other parts of the same stretch, in order, and
   joins() puts them in words. Neighbours too short alone are taken together: one window of several parts, counted as
   shaded, because the hours asked for are only there with the shaded ones. No stretch that is long enough goes missing.
   A change of rising sign (asc, ascRuler) always starts a new stretch.
   GOING TO A BENEFIC   Her next aspect, before she leaves the sign, is a conjunction, sextile or trine with Venus or
   Jupiter, and from that hour until it is exact no rule in force strikes that benefic, whatever the pool holds. Only
   shaded is enough. A window counts for it when the hours asked for (min, in one piece) fall in such time, not when it
   merely touches some. moonTo: every such aspect she is heading for in the window, with marks; moonLine() says which
   of them go to a benefic that is struck or shaded, and by what. */
const touching = (list) => list.reduce((L, x) => { const run = L[L.length - 1]; if (run && run[run.length - 1].end === x.start) run.push(x); else L.push([x]); return L; }, []);
/* the unstruck pieces of the pool, each with the parts of its stretch that lie before and after it */
const pieces = (res, pool) => touching(poolTiers(res, pool).filter((x) => x.tier <= (res.rules.shadeInPool ? 1 : 0))).flatMap((run) => run.map((x, i) => ({ ...x, parts: [x], before: run.slice(0, i), after: run.slice(i + 1) })));
function find(res, sky, o) {
  const R = res.rules, W = WB(), ok = R.shadeInPool ? 1 : 0, min = o.min * HOUR, out = [], ends = (run) => [run[0].start, run[run.length - 1].end], enough = (run) => awakePiece(o.dayList, ...ends(run)) >= min;
  const meet = (list, other, make) => list.flatMap((a) => other.filter((b) => b.end > a.start && b.start < a.end).map((b) => ({ ...a, ...make(a, b), start: Math.max(a.start, b.start), end: Math.min(a.end, b.end) })));
  /* the time she goes to one of these benefics: until the aspect is exact, from the last moment that benefic is struck */
  const aims = res.next.filter(isAim), free = (x) => Math.max(x.start, ...x.marks.filter((y) => y.kind === "strike").map((y) => y.end));
  const going = (to, struckToo) => touching(aims.filter((x) => to.includes(x.body)).map((x) => ({ start: struckToo ? x.start : free(x), end: x.end })).filter((x) => x.start < x.end)).map((run) => ({ start: ends(run)[0], end: ends(run)[1] }));
  let list = poolTiers(res, o.pool).filter((x) => x.tier <= ok); if (o.moonTo) list = meet(list, going(o.moonTo, o.moonToStruck), () => ({}));
  let runs = touching(list).filter(enough);
  if (o.asc || o.ascRuler) {
    const rulerTiers = {}, usable = (p) => rulerTiers[p] || (rulerTiers[p] = tiers(res.strips[p], res.from, res.to).filter((x) => x.tier <= ok));
    runs = runs.flatMap((run) => risingSigns(sky, ...ends(run), o.place).filter((r) => !o.asc || o.asc.includes(r.sign)).flatMap((r) => {
      const ruler = W.DOMICILE[r.sign]; let part = meet(run, [r], () => ({ asc: r.sign, ruler }));
      if (o.ascRuler) part = meet(part, usable(ruler), (a, b) => ({ tier: Math.max(a.tier, b.tier) }))
        .reduce((L, x) => { const last = L[L.length - 1]; if (last && last.end === x.start && last.tier === x.tier) last.end = x.end; else L.push(x); return L; }, []);
      return touching(part); }));
  }
  const good = going(BENEFICS, false);
  for (const run of runs) {
    const groups = [];                                                         /* a part long enough alone, or neighbours that are not */
    for (const x of run) { const alone = enough([x]), last = groups[groups.length - 1]; if (last && !alone && !last.alone) last.parts.push(x); else groups.push({ alone, parts: [x] }); }
    for (const { parts } of groups) if (enough(parts)) { const [start, end] = ends(parts);
      out.push({ ...parts[0], end, tier: Math.max(...parts.map((x) => x.tier)), parts, before: run.slice(0, run.indexOf(parts[0])), after: run.slice(run.indexOf(parts[parts.length - 1]) + 1), awake: awake(o.dayList, start, end),
        moonTo: aims.filter((x) => overlap(x.start, x.end, start, end) > 0), toBenefic: meet([{ start, end }], good, () => ({})).some((x) => enough([x])) }); }
  }
  return out.sort((a, b) => a.tier - b.tier || b.toBenefic - a.toBenefic || b.awake - a.awake || byStart(a, b));
}
/* the signs that rise between a and b at a place below the polar circles: [{ start, end, sign }] */
function risingSigns(sky, a, b, place) {
  const at = (t) => risingLon(sky, t, place), out = []; let t = a, s = signOf(at(a));
  while (t < b) {
    const edge = (s + 1) * 30, f = (x) => wrap(at(x) - edge); let u = t;
    do u += 4 * 60e3; while (f(u) < 0 && u < b);                              /* four minutes: one degree of turning, so no sign is stepped over */
    const end = f(u) >= 0 ? root(f, Math.max(t, u - 4 * 60e3), u) : b;
    out.push({ start: t, end: Math.min(end, b), sign: s }); t = end; s = (s + 1) % 12;
  }
  return out;
}

/* ---------------- words ----------------
   Text that elect.js and the page print alike. z: the zone. */
const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], MINUTE = 6e4;
const pad = (n) => String(n).padStart(2, "0"), early = (t) => Math.floor(t / MINUTE) * MINUTE, late = (t) => Math.ceil(t / MINUTE) * MINUTE;
const clock = (z, t) => { const d = z.wall(t); return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; }, wday = (z, t) => WD[z.wall(t).getUTCDay()];
const stamp = (z, t) => { const d = z.wall(t); return `${wday(z, t)} ${MON[d.getUTCMonth()]} ${d.getUTCDate()} ${clock(z, t)}`; };
/* the same with the year in it: "Sat Jan 1 2028 00:00"; and only when that is not the year of another moment */
const yearOf = (z, t) => z.wall(t).getUTCFullYear(), dated = (z, t) => { const s = stamp(z, t); return `${s.slice(0, -6)} ${yearOf(z, t)}${s.slice(-6)}`; }, stampBy = (z, t, by) => (yearOf(z, t) === yearOf(z, by) ? stamp : dated)(z, t);
/* "Wed May 12 10:31 to 13:02", or with the second day too. With years when asked for, and always when it begins in one year and ends in another */
function fromTo(z, s, e, years) {
  const day = (t) => (years || yearOf(z, s) !== yearOf(z, e) ? dated : stamp)(z, t).slice(0, -6); return `${day(s)} ${clock(z, s)} to ${day(s) === day(e) ? "" : day(e) + " "}${clock(z, e)}`;
}
/* what the rules hold against the benefic of an entry of the Moon's road, from moment a to the exact aspect: the strikes, or
   when there are none the shades. In words: ", but Jupiter is retrograde", ", but Venus is shaded: in fall (Virgo) until Tue 09:12" */
const against = (x, a) => { const all = (x.marks || []).filter((y) => y.end > a), hard = all.filter((y) => y.kind === "strike"); return hard.length ? hard : all; };
function but(z, x, a) {
  const list = against(x, a), at = (t) => `${wday(z, t)} ${clock(z, t)}`; if (!list.length) return "";
  return `, but ${x.body} is ${list[0].kind === "strike" ? "" : "shaded: "}${[...new Set(list.map((y) => y.what + (y.start > Math.max(a, x.start) ? ` from ${at(early(y.start))}` : "") + (y.end < x.end ? ` until ${at(late(y.end))}` : "")))].join(" and ")}`;
}
/* what the Moon does in a window: her sign, and the aspects she perfects in it or is heading for as it ends. The first four, and
   any other that goes to a struck or shaded benefic. Of a window through three signs or more only what speaks against a benefic */
function moonLine(res, z, a, b) {
  const N = res.next.filter((x) => x.end > a && x.start < b), signs = [...new Set(N.map((x) => WB().SIGNS[x.sign]))], asp = N.filter((x) => x.body), poor = asp.filter((x) => against(x, a).length);
  if (signs.length > 2) { const hard = poor.filter((x) => against(x, a)[0].kind === "strike"), n = poor.length - hard.length;
    return poor.length ? "Moon: " + hard.map((x) => `${ASPECT[x.angle]} ${x.body} (${stamp(z, x.end)})${but(z, x, a)}`).concat(n ? [`${n} aspect${n === 1 ? "" : "s"} to a shaded Venus or Jupiter`] : []).join("; ") : ""; }
  const show = asp.filter((x, i) => i < 4 || poor.includes(x)), more = asp.length - show.length, sep = show.some((x) => poor.includes(x)) ? "; " : ", ";
  return `Moon in ${signs.join(", then ")}${show.length ? ": " + show.map((x) => `${ASPECT[x.angle]} ${x.body} (${wday(z, x.end)} ${clock(z, x.end)})${but(z, x, a)}`).join(sep) : ", void"}${more ? `${sep}${more} more` : ""}`;
}
/* how a window of find() or pieces() hangs together with the time around it: no line when nothing touches it, else e.g.
   "continues shaded until Tue Sep 28 21:14", "follows clear time from Mon Sep 27 10:28". Two parts are named, more are
   summed up after the first ("then clear and shaded by turns until ..."); the last time is always where the stretch ends.
   A time in another year than the window's own start carries its year */
const tierWord = (x) => x.tier ? "shaded" : "clear";
function joins(z, w) {
  const few = (list, say, link) => (list.length > 2 ? [say(tierWord(list[0]), list[0]), say("clear and shaded by turns", list[list.length - 1])] : list.map((x) => say(tierWord(x), x))).join(link), L = [];
  const until = (list) => few(list, (word, x) => `${word} until ${stampBy(z, early(x.end), w.start)}`, ", then ");
  if (w.parts.length > 1) L.push(until(w.parts));
  if (w.before.length) L.push("follows " + few(w.before.slice().reverse(), (word, x) => `${word.includes(" ") ? `time ${word}` : `${word} time`} from ${stampBy(z, late(x.start), w.start)}`, ", and before that "));
  if (w.after.length) L.push("continues " + until(w.after));
  return L;
}
/* where a window, or the stretch it is part of, is cut off by the range and not by the sky: it was open before, or goes on. No line otherwise */
const beyond = (res, w) => [...([...w.before, w][0].start <= res.from ? ["already open before these dates begin"] : []), ...([w, ...w.after].pop().end >= res.to ? ["still open when these dates end"] : [])];
/* "clear", "shaded", or "partly shaded" for a window of several parts */
const tierName = (w) => w.parts.length > 1 ? "partly shaded" : tierWord(w);

/* the natal points for the personal strip: seven planets, both angles and the Lot of Fortune (reversed by night) */
function natalPoints(A, person) {
  const W = WB(), n = W.natal(A, { ut: W.utDate(person), lat: person.lat, lon: person.lon }), of = (b) => n.rows.find((r) => r.body === b).lon;
  const fortune = W.lots(n.asc, of("Sun"), of("Moon"), n.isDay).fortune;
  return W.PLANETS7.map((b) => ({ name: b, lon: of(b) })).concat([{ name: "Ascendant", lon: n.asc }, { name: "Midheaven", lon: n.mc }, { name: "Lot of Fortune", lon: fortune }]);
}

const API = { STRIPS, PLANETS, MALEFICS, BENEFICS, ASPECT, PURPOSES, STARS, DEFAULTS, SETS, RULES, CODE, PAD,
  skyOf, tableOf, skyOfTable, build, tiers, poolTiers, pieces, zone, days, daysBefore, awake, awakePiece, find, risingSigns, risingLon, natalPoints, overlap, clock, wday, stamp, stampBy, fromTo, moonLine, joins, beyond, tierName };
if (IS_NODE) module.exports = API; else window.SeidanElect = API;
})();
