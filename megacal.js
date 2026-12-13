#!/usr/bin/env node
/* seidan megacal.js — a "megacalendar": every day in a span scored by how many hard transits
   stack on one natal chart, the loud days ranked, with loops, stations and eclipses listed.

   node megacal.js DATE TIME|- CLOCK_OFF STD_OFF LAT LON male|female --from YYYY-MM-DD --to YYYY-MM-DD
        [--orb 2.5] [--top 10] [--station-orb 1] [--eclipse-orb 3]
        [--dial Jupiter/Uranus] [--watch Moon,Jupiter] [--layers profection,zr,firdaria,circ]
        [--circ-key ptolemy|naibod] [--csv FILE] [--ics FILE]
   node megacal.js --selftest

   What a row means: "loud here". The score cannot tell good from bad, or events from grind,
   and it has only been checked against one chart's ledger. It is a count of sky facts.

   Rules (v1, frozen 2026-12-11; change them in a new version, not here)
   Day score   transiting Mars, Jupiter, Saturn, Uranus, Neptune, Pluto against the ten natal bodies
               plus Asc and MC, by conjunction, square and opposition within --orb (2.5°). Each hit adds
               1 - orb/limit, so a partile hit is worth 1 and a hit at the edge is worth 0. Positions
               are taken at 12:00 UT. No dedupe: every pass of a retrograde loop counts.
   peak        a day that is the highest score within ±10 days AND in the top --top percent (10) of its
               own calendar year. Years are ranked separately, so a calm year still has peaks.
   loop        each exact pass of a mover over one natal point when the cycle has more than one pass
               (pass 2 of 3). Mars cycles break at 300 days apart, the others at 500.
   exact       single-pass exact contacts, Jupiter outward.
   station     Venus or a mover turning retrograde/direct within --station-orb (1°) of a hard aspect
               to a natal point.
   eclipse     solar or lunar eclipse within --eclipse-orb (3°) of a natal point, by conjunction or
               opposition. Starred under 1°. Listed, not scored.
   flags       double-loaded = two movers conjunct each other, both conjunct the same natal point.
               basket = three or more movers in sextile/trine to the same natal point. Labels only.
               watch = the row touches a natal point named in --watch.
   --dial A/B  optional: the 45° dial to the natal A/B midpoint at 1° joins the day score.
   --layers    optional rows from other timing techniques, as context, never scored:
               profection (annual, whole-sign from the Asc), zr (zodiacal releasing from Spirit and
               Fortune, levels 1 and 2), firdaria (majors and subs, seidan's default convention),
               circ (circumambulation: the Ascendant directed through the Egyptian bounds by its
               oblique ascension at the birth latitude; the bound lord is the distributor, and each
               natal planet or aspect ray it meets is the partner. Zodiacal, no latitude, seven planets,
               conjunction/sextile/square/trine/opposition. Key: --circ-key ptolemy, 1° = 1 year
               (default), or naibod, 0°59'08" = 1 year. Four minutes of birth time move every date by
               about a year. Not available inside the polar circles.)
   TIME "-"    unknown birth time: Moon, Asc and MC are dropped and the layers are unavailable. */
"use strict";
const fs = require("fs");
const A = require("astronomy-engine");
const CW = require("./core-west.js"), X = require("./extras.js"), CA = require("./cliargs.js");

const DAY = 864e5, YEAR = 365.2425 * DAY;
const MOVERS = ["Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto"];
const TRACK = MOVERS.concat(["Venus"]);                      /* Venus only for stations */
const HARD = [[0, "conj"], [90, "sq"], [180, "opp"]], SOFT = [[60, "sext"], [120, "trine"]];
const SG = ["Ari", "Tau", "Gem", "Cnc", "Leo", "Vir", "Lib", "Sco", "Sag", "Cap", "Aqu", "Pis"];
const n360 = (x) => ((x % 360) + 360) % 360;
const sep = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
const signed = (a, b) => ((a - b + 540) % 360) - 180;
const iso = (t) => new Date(t).toISOString().slice(0, 10);
const noon = (s) => Date.parse(s + "T12:00:00Z");
const fmt = (L) => `${Math.floor(L % 30)}° ${SG[Math.floor(n360(L) / 30)]}`;
const ord = (n) => n + (n === 1 ? "st" : n === 2 ? "nd" : n === 3 ? "rd" : "th");

/* ---------- circumambulation: the Ascendant directed through the bounds ---------- */
const D2R = Math.PI / 180, R2D = 180 / Math.PI;
/* oblique ascension of ecliptic longitude L (no latitude) at geographic latitude lat; eps in degrees. NaN where the point never rises */
function obliqueAscension(L, lat, eps) {
  const l = L * D2R, e = eps * D2R, dec = Math.asin(Math.sin(e) * Math.sin(l));
  return n360((Math.atan2(Math.sin(l) * Math.cos(e), Math.cos(l)) - Math.asin(Math.tan(dec) * Math.tan(lat * D2R))) * R2D);
}
const PARTNER_ASPECTS = [[0, "body"], [60, "sextile"], [90, "square"], [120, "trine"], [180, "opposition"]];
/* o: { asc, lat, eps (degrees), planets: [{ body, lon }], maxArc } -> events in arc order, or null inside the polar circles.
   event: { arc, kind: "bound"|"partner", lon, lord (bound) | body + aspect (partner) } */
function circumambulation(o) {
  const oa0 = obliqueAscension(o.asc, o.lat, o.eps); if (!isFinite(oa0)) return null;
  const arcTo = (L) => n360(obliqueAscension(L, o.lat, o.eps) - oa0), ev = [];
  const push = (L, e) => { const arc = arcTo(L); if (!isFinite(arc)) return false; if (arc > 1e-9 && arc <= o.maxArc && n360(L - o.asc) < 180) ev.push({ arc, lon: n360(L), ...e }); return true; };
  for (let s = 0; s < 12; s++) { let start = 0;
    for (const [lord, end] of CW.BOUNDS[s]) { if (!push(s * 30 + start, { kind: "bound", lord })) return null; start = end; } }
  for (const p of o.planets) for (const [ang, name] of PARTNER_ASPECTS) for (const sgn of ang === 0 || ang === 180 ? [1] : [1, -1])
    if (!push(p.lon + sgn * ang, { kind: "partner", body: p.body, aspect: name })) return null;
  return ev.sort((a, b) => a.arc - b.arc);
}

function build(person, o) {
  const noTime = person.time === "-";
  const ut = CW.utDate({ date: person.date, time: noTime ? "12:00" : person.time, clockoff: person.clockoff });
  const nat = CW.natal(A, { ut, lat: person.lat, lon: person.lon });
  let targets = nat.rows.map((r) => ({ body: r.body, lon: r.lon }));
  if (noTime) targets = targets.filter((t) => t.body !== "Moon");
  else targets.push({ body: "Asc", lon: nat.asc }, { body: "MC", lon: nat.mc });
  const ORB = o.orb, y0 = +o.from.slice(0, 4), y1 = +o.to.slice(0, 4);
  const tFrom = noon(o.from), tTo = noon(o.to);
  const s0 = noon(`${y0}-01-01`), s1 = noon(`${y1}-12-31`);          /* scored span: whole calendar years */
  const e0 = s0 - 3 * 365 * DAY, e1 = s1 + 3 * 365 * DAY;            /* pass numbering looks 3 years each way */
  let dial = null;
  if (o.dial) {
    const [a, b] = o.dial.map((n) => targets.find((t) => t.body === n).lon);
    let mp = (a + b) / 2; if (Math.abs(a - b) > 180) mp = (mp + 180) % 360;
    dial = { name: o.dial.map((n) => n.slice(0, 2).toUpperCase()).join("/") + " mp", lon: mp };
  }
  /* daily positions */
  const N = Math.round((e1 - e0) / DAY) + 1, P = {};
  for (const b of TRACK) { P[b] = new Float64Array(N); for (let i = 0; i < N; i++) P[b][i] = CW.bodyLon(A, b, new Date(e0 + i * DAY)); }
  const idx = (t) => Math.round((t - e0) / DAY);
  const rows = [], inRange = (t) => t >= tFrom - DAY / 2 && t <= tTo + DAY / 2;
  const watch = new Set(o.watch || []);
  const flagWatch = (names) => names.some((n) => watch.has(n)) ? ["watch"] : [];

  /* exact crossings -> loops and single contacts */
  for (const m of MOVERS) for (const n of targets) for (const [ang, nm] of HARD) for (const sgn of ang === 90 ? [1, -1] : [1]) {
    const pt = n360(n.lon + sgn * ang), xs = [];
    for (let i = 1; i < N; i++) {
      const d0 = signed(P[m][i - 1], pt), d1 = signed(P[m][i], pt);
      if (Math.abs(d0) < 5 && Math.abs(d1) < 5 && d0 * d1 <= 0 && d0 !== d1) xs.push(e0 + (i - 1) * DAY + DAY * Math.abs(d0) / (Math.abs(d0) + Math.abs(d1)));
    }
    const gap = (m === "Mars" ? 300 : 500) * DAY; let grp = [];
    const flush = () => {
      grp.forEach((t, k) => {
        if (!inRange(t)) return;
        const multi = grp.length > 1;
        if (!multi && m === "Mars") return;
        rows.push({ t, type: multi ? "loop" : "exact", summary: `${m} ${nm} natal ${n.body}${multi ? `, pass ${k + 1} of ${grp.length}` : ""}`,
          detail: multi ? "passes: " + grp.map(iso).join(", ") : `${m} at ${fmt(pt)}`, flags: flagWatch([n.body]) });
      });
      grp = [];
    };
    for (const t of xs) { if (grp.length && t - grp[grp.length - 1] > gap) flush(); grp.push(t); }
    flush();
  }

  /* stations */
  for (const b of TRACK) for (let i = 2; i < N; i++) {
    const v0 = signed(P[b][i - 1], P[b][i - 2]), v1 = signed(P[b][i], P[b][i - 1]);
    if (v0 * v1 >= 0) continue;
    const t = e0 + (i - 1) * DAY, L = P[b][i - 1]; if (!inRange(t)) continue;
    for (const n of targets) for (const [ang, nm] of HARD) {
      const orb = Math.abs(sep(L, n.lon) - ang);
      if (orb <= o.stationOrb) rows.push({ t, type: "station", summary: `${b} stations ${v1 < 0 ? "retrograde" : "direct"} ${nm} natal ${n.body}`,
        detail: `${b} at ${fmt(L)}, orb ${orb.toFixed(1)}°`, flags: flagWatch([n.body]) });
    }
  }

  /* eclipses */
  const ecl = [];
  for (let e = A.SearchGlobalSolarEclipse(new Date(tFrom - DAY)); e.peak.date.getTime() <= tTo + DAY; e = A.NextGlobalSolarEclipse(e.peak)) ecl.push({ t: e.peak.date.getTime(), kind: `solar eclipse (${e.kind})`, L: CW.bodyLon(A, "Sun", e.peak.date) });
  for (let e = A.SearchLunarEclipse(new Date(tFrom - DAY)); e.peak.date.getTime() <= tTo + DAY; e = A.NextLunarEclipse(e.peak)) ecl.push({ t: e.peak.date.getTime(), kind: `lunar eclipse (${e.kind})`, L: CW.bodyLon(A, "Moon", e.peak.date) });
  for (const e of ecl) for (const n of targets) for (const [ang, nm] of [[0, "conj"], [180, "opp"]]) {
    const orb = Math.abs(sep(e.L, n.lon) - ang);
    if (orb <= o.eclipseOrb) rows.push({ t: e.t, type: "eclipse", summary: `${orb < 1 ? "★ " : ""}${e.kind} ${nm} natal ${n.body}`, detail: `at ${fmt(e.L)}, orb ${orb.toFixed(1)}°`, flags: flagWatch([n.body]) });
  }

  /* daily scores over whole calendar years */
  const days = [];
  for (let t = s0; t <= s1; t += DAY) {
    const i = idx(t), hits = [];
    for (const m of MOVERS) {
      const L = P[m][i];
      for (const n of targets) for (const [ang, nm] of HARD) { const orb = Math.abs(sep(L, n.lon) - ang); if (orb <= ORB) hits.push({ m, n: n.body, nm, orb, w: 1 - orb / ORB }); }
      if (dial) { const orb = Math.min(...[0, 1, 2, 3, 4, 5, 6, 7].map((k) => sep(L, (dial.lon + 45 * k) % 360))); if (orb <= 1) hits.push({ m, n: dial.name, nm: "dial", orb, w: 1 - orb }); }
    }
    days.push({ t, i, hits, score: hits.reduce((s, h) => s + h.w, 0), year: new Date(t).getUTCFullYear() });
  }
  const byYear = {};
  for (const d of days) (byYear[d.year] = byYear[d.year] || []).push(d);
  for (const y in byYear) {
    const sorted = [...byYear[y]].sort((a, b) => b.score - a.score);
    sorted.forEach((d, k) => { d.rank = k + 1; d.of = sorted.length; });
    const cut = sorted[Math.max(0, Math.ceil(sorted.length * o.top / 100) - 1)].score;
    for (const d of byYear[y]) d.top = d.score >= cut && d.score > 0;
  }
  const dayFlags = (d) => {
    const f = [], conj = d.hits.filter((h) => h.nm === "conj");
    for (let a = 0; a < conj.length; a++) for (let b = a + 1; b < conj.length; b++)
      if (conj[a].n === conj[b].n && conj[a].m !== conj[b].m && sep(P[conj[a].m][d.i], P[conj[b].m][d.i]) <= ORB && !f.includes("double-loaded")) f.push("double-loaded");
    for (const n of targets) {
      const ms = MOVERS.filter((m) => SOFT.some(([ang]) => Math.abs(sep(P[m][d.i], n.lon) - ang) <= ORB));
      if (ms.length >= 3) f.push(`basket on ${n.body}`);
    }
    return f.concat(flagWatch(d.hits.map((h) => h.n)));
  };
  for (let k = 0; k < days.length; k++) {
    const d = days[k]; if (!d.top || !inRange(d.t)) continue;
    let isMax = true;
    for (let j = Math.max(0, k - 10); j <= Math.min(days.length - 1, k + 10); j++) if (days[j].score > d.score || (days[j].score === d.score && j < k)) isMax = false;
    if (!isMax) continue;
    const hs = [...d.hits].sort((a, b) => a.orb - b.orb);
    rows.push({ t: d.t, type: "peak", score: d.score, rank: d.rank, of: d.of, summary: hs.slice(0, 3).map((h) => `${h.m} ${h.nm} ${h.n}`).join("; "),
      detail: hs.map((h) => `${h.m} ${h.nm} natal ${h.n} ${h.orb.toFixed(2)}°`).join("; "), flags: dayFlags(d) });
  }

  /* optional layers from other techniques */
  const birth = ut.getTime();
  if (o.layers.includes("profection")) {
    const [by, bm, bd] = person.date.split("-").map(Number), ascS = Math.floor(nat.asc / 30);
    for (let y = y0; y <= y1; y++) {
      const t = noon(`${y}-${String(bm).padStart(2, "0")}-${String(bd).padStart(2, "0")}`), age = y - by; if (!inRange(t) || age < 0) continue;
      const s = (ascS + (age % 12)) % 12;
      rows.push({ t, type: "profection", summary: `age ${age}: ${ord((age % 12) + 1)} house year, ${CW.SIGNS[s]}, lord ${CW.DOMICILE[s]}`, detail: "annual profection, whole-sign from the Ascendant", flags: [] });
    }
  }
  if (o.layers.includes("zr")) {
    const sun = nat.rows.find((r) => r.body === "Sun").lon, moon = nat.rows.find((r) => r.body === "Moon").lon;
    const lots = CW.lots(nat.asc, sun, moon, nat.isDay), fS = Math.floor(lots.fortune / 30);
    const ang = (s) => { const h = ((s - fS + 12) % 12) + 1; return [1, 4, 7, 10].includes(h) ? `, ${ord(h)} from Fortune${h === 10 ? " (peak)" : ""}` : ""; };
    for (const [name, lot] of [["Spirit", lots.spirit], ["Fortune", lots.fortune]])
      for (const l1 of X.zrLevel1(Math.floor(lot / 30), birth, tTo + DAY)) {
        if (inRange(l1.start)) rows.push({ t: l1.start, type: "zr", summary: `ZR ${name} L1 enters ${CW.SIGNS[l1.sign]}${ang(l1.sign)}`, detail: "zodiacal releasing, 360-day years", flags: [] });
        if (l1.end < tFrom) continue;
        for (const l2 of X.zrLevel2(l1)) if (inRange(l2.start) && l2.start !== l1.start)
          rows.push({ t: l2.start, type: "zr", summary: `ZR ${name} L2 ${CW.SIGNS[l1.sign]} / ${CW.SIGNS[l2.sign]}${l2.lb ? ", loosing of the bond" : ""}${ang(l2.sign)}`, detail: `until ${iso(l2.end)}`, flags: [] });
      }
  }
  if (o.layers.includes("firdaria")) {
    for (let c = 0; c < 2; c++) for (const p of X.firdariaPeriods(nat.isDay, {})) {
      const t = birth + (75 * c + p.start) * YEAR;
      if (inRange(t)) rows.push({ t, type: "firdaria", summary: `firdaria major: ${p.lord} (${p.years} years)`, detail: X.firdariaLabel ? String(X.firdariaLabel(nat.isDay, {})) : "", flags: [] });
      for (const s of p.subs) { const ts = birth + (75 * c + s.start) * YEAR; if (inRange(ts) && s.start !== p.start) rows.push({ t: ts, type: "firdaria", summary: `firdaria ${p.lord} / ${s.lord}`, detail: `until ${iso(birth + (75 * c + s.end) * YEAR)}`, flags: [] }); }
    }
  }
  if (o.layers.includes("circ")) {
    const key = o.circKey === "naibod" ? X.NAIBOD : 1, when = (arc) => birth + (arc / key) * YEAR;
    const ev = circumambulation({ asc: nat.asc, lat: person.lat, eps: nat.eps * R2D, planets: nat.rows.filter((r) => CW.PLANETS7.includes(r.body)), maxArc: Math.min(179, ((tTo - birth) / YEAR + 40) * key) });
    if (!ev) rows.push({ t: tFrom, type: "circ", summary: "circumambulation unavailable at this latitude (part of the zodiac never rises)", detail: "", flags: [] });
    else {
      const bounds = ev.filter((e) => e.kind === "bound"), partners = ev.filter((e) => e.kind === "partner");
      const pName = (e) => e.aspect === "body" ? `natal ${e.body}` : `the ${e.aspect} of ${e.body}`;
      const tag = `key: ${o.circKey === "naibod" ? "Naibod" : "Ptolemy, 1° = 1 year"}; birth-time sensitive`;
      let cur = { lord: CW.boundLord(nat.asc), t: birth, lon: nat.asc };
      const segs = []; for (const b of bounds) { segs.push({ ...cur, end: when(b.arc) }); cur = { lord: b.lord, t: when(b.arc), lon: b.lon }; }
      const at = segs.find((g) => tFrom >= g.t && tFrom < g.end), lastP = [...partners].reverse().find((e) => when(e.arc) <= tFrom);
      if (at) rows.push({ t: tFrom, type: "circ", summary: `distributor at start: ${at.lord} (bound from ${fmt(at.lon)}), ${iso(at.t)} to ${iso(at.end)}${lastP ? `; partner ${pName(lastP)} since ${iso(when(lastP.arc))}` : ""}`, detail: tag, flags: [] });
      for (const g of segs) if (g.t > tFrom + DAY / 2 && inRange(g.t)) rows.push({ t: g.t, type: "circ", summary: `directed Asc enters the bound of ${g.lord} at ${fmt(g.lon)}: distributor ${g.lord}`, detail: `until ${iso(g.end)}; ${tag}`, flags: [] });
      for (const e of partners) { const t = when(e.arc); if (inRange(t)) rows.push({ t, type: "circ", summary: `directed Asc meets ${pName(e)} at ${fmt(e.lon)} (partner)`, detail: tag, flags: flagWatch([e.body]) }); }
    }
  }
  const order = ["profection", "firdaria", "zr", "circ", "eclipse", "station", "peak", "loop", "exact"];
  rows.sort((a, b) => iso(a.t).localeCompare(iso(b.t)) || order.indexOf(a.type) - order.indexOf(b.type) || a.summary.localeCompare(b.summary));
  return { rows, days, noTime, targets: targets.map((t) => t.body) };
}

/* ---------- output ---------- */
const csvCell = (s) => `"${String(s).replace(/"/g, '""')}"`;
function toCsv(rows) {
  const L = ["date,type,score,rank_in_year,summary,detail,flags,what_happened,hit"];
  for (const r of rows) L.push([iso(r.t), r.type, r.score != null ? r.score.toFixed(2) : "", r.rank ? `${r.rank} of ${r.of}` : "", csvCell(r.summary), csvCell(r.detail), csvCell(r.flags.join("; ")), "", ""].join(","));
  return L.join("\n") + "\n";
}
function toIcs(rows) {
  const esc = (s) => String(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
  const L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//seidan//megacal v1//EN", "CALSCALE:GREGORIAN"];
  rows.forEach((r, k) => {
    const d = iso(r.t).replace(/-/g, ""), nx = iso(r.t + DAY).replace(/-/g, "");
    L.push("BEGIN:VEVENT", `UID:megacal-${d}-${k}@seidan`, `DTSTAMP:${d}T000000Z`, `DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${nx}`,
      `SUMMARY:${esc(`[${r.type}] ${r.summary}`)}`, `DESCRIPTION:${esc([r.score != null ? `score ${r.score.toFixed(2)}, #${r.rank} of ${r.of} that year` : "", r.detail, r.flags.join("; ")].filter(Boolean).join("\n"))}`, "TRANSP:TRANSPARENT", "END:VEVENT");
  });
  L.push("END:VCALENDAR");
  return L.join("\r\n") + "\r\n";
}
function toText(res, o) {
  const L = [`megacal v1 · ${o.from} → ${o.to} · orb ${o.orb}° · top ${o.top}% per year · natal points: ${res.targets.join(", ")}`,
    `A row means "loud here". It does not mean good or bad.${res.noTime ? " Birth time unknown: Moon, Asc and MC left out." : ""}`, ""];
  for (const r of res.rows)
    L.push(`${iso(r.t)}  ${r.type.toUpperCase().padEnd(10)} ${r.score != null ? `${r.score.toFixed(2)} (#${r.rank}/${r.of})  ` : ""}${r.summary}${r.flags.length ? `  [${r.flags.join("] [")}]` : ""}${r.type === "peak" ? "" : `  — ${r.detail}`}`);
  const c = {}; for (const r of res.rows) c[r.type] = (c[r.type] || 0) + 1;
  L.push("", `${res.rows.length} rows: ` + Object.entries(c).map(([k, v]) => `${v} ${k}`).join(", "));
  return L.join("\n");
}

/* ---------- selftest: the chart and dates the rules were frozen on ---------- */
function selftest() {
  const person = { date: "1988-08-18", time: "20:44", clockoff: 10, stdoff: 9, lat: 37.5665, lon: 126.978, gender: "female" };
  const base = { orb: 2.5, top: 10, stationOrb: 1, eclipseOrb: 3, layers: [], watch: [] };
  const a = build(person, { ...base, from: "2026-01-01", to: "2026-12-31", dial: ["Jupiter", "Uranus"] });
  const b = build(person, { ...base, from: "2026-11-01", to: "2027-09-01", dial: null, layers: ["profection", "zr", "firdaria"] });
  const score = (s) => a.days.find((d) => iso(d.t) === s).score.toFixed(2);
  const has = (res, type, re, date) => res.rows.some((r) => r.type === type && re.test(r.summary) && (!date || Math.abs(r.t - noon(date)) <= 1.5 * DAY));
  const checks = [
    ["2026-05-19 scores 3.33", score("2026-05-19") === "3.33"], ["2026-07-04 scores 3.73", score("2026-07-04") === "3.73"],
    ["2026-09-28 scores 3.83", score("2026-09-28") === "3.83"], ["2026-11-15 scores 4.15", score("2026-11-15") === "4.15"],
    ["2026-07-04 is a peak row", a.rows.some((r) => r.type === "peak" && iso(r.t) === "2026-07-04")],
    ["2026-07-04 is double-loaded", a.rows.some((r) => r.type === "peak" && iso(r.t) === "2026-07-04" && r.flags.includes("double-loaded"))],
    ["Mars conj Sun pass 2 of 3 near 2027-03-04", has(b, "loop", /^Mars conj natal Sun, pass 2 of 3$/, "2027-03-04")],
    ["Mars conj Sun pass 3 of 3 near 2027-05-01", has(b, "loop", /^Mars conj natal Sun, pass 3 of 3$/, "2027-05-01")],
    ["Mars stations retrograde on natal Mercury near 2027-01-10", has(b, "station", /^Mars stations retrograde conj natal Mercury$/, "2027-01-10")],
    ["layers add profection, zr and firdaria rows only when asked", ["profection", "zr"].every((t) => b.rows.some((r) => r.type === t)) && !a.rows.some((r) => ["profection", "zr", "firdaria"].includes(r.type))],
    ["csv has one line per row plus a header", toCsv(b.rows).trim().split("\n").length === b.rows.length + 1],
    ["ics has one event per row", (toIcs(b.rows).match(/BEGIN:VEVENT/g) || []).length === b.rows.length],
  ];
  const nt = build({ ...person, time: "-" }, { ...base, from: "2027-01-01", to: "2027-12-31", dial: null });
  checks.push(["unknown birth time drops Moon, Asc and MC", !nt.targets.some((t) => ["Moon", "Asc", "MC"].includes(t)) && nt.rows.length > 0]);
  /* circumambulation: closed-form oblique ascension against seidan's own rising-point function, found by bisection */
  {
    const ut = CW.utDate({ date: person.date, time: person.time, clockoff: person.clockoff }), nat = CW.natal(A, { ut, lat: person.lat, lon: person.lon }), eps = nat.eps * R2D;
    const ev = circumambulation({ asc: nat.asc, lat: person.lat, eps, planets: nat.rows.filter((r) => CW.PLANETS7.includes(r.body)), maxArc: 90 });
    let worst = 0;
    for (const e of ev) { let lo = 0, hi = 179; for (let k = 0; k < 60; k++) { const mid = (lo + hi) / 2; if (signed(X.ascOfRamc(nat.ramc + mid, person.lat, eps), e.lon) < 0) lo = mid; else hi = mid; } worst = Math.max(worst, Math.abs(lo - e.arc)); }
    checks.push([`circ: ${ev.length} arcs agree with the rising-point bisection to 1e-6°`, ev.length > 30 && worst < 1e-6]);
    checks.push(["circ: the oblique ascension of the natal Asc is RAMC + 90°", Math.abs(signed(obliqueAscension(nat.asc, person.lat, eps), nat.ramc + 90)) < 1e-6]);
    checks.push(["circ: at the equator with no obliquity one degree of zodiac is one degree of arc", Math.abs(circumambulation({ asc: 0, lat: 0, eps: 0, planets: [], maxArc: 90 }).find((e) => e.lon === 6).arc - 6) < 1e-9]);
    checks.push(["circ: unavailable inside the polar circle", circumambulation({ asc: 10, lat: 75, eps: 23.44, planets: [], maxArc: 90 }) === null]);
    const c = build(person, { ...base, from: "2027-01-01", to: "2030-12-31", dial: null, layers: ["circ"], circKey: "ptolemy" });
    checks.push(["circ rows appear only when asked, starting with the distributor in effect", c.rows.some((r) => r.type === "circ" && /^distributor at start/.test(r.summary)) && !a.rows.some((r) => r.type === "circ")]);
  }
  let bad = 0;
  for (const [name, ok] of checks) { console.log(`${ok ? "ok  " : "FAIL"} ${name}`); if (!ok) bad++; }
  console.log(`${checks.length - bad}/${checks.length} checks pass`);
  process.exit(bad ? 1 : 0);
}

/* ---------- CLI ---------- */
function main() {
  const argv = process.argv.slice(2);
  if (argv.includes("--selftest")) return selftest();
  const usage = "usage: node megacal.js DATE TIME|- CLOCK_OFF STD_OFF LAT LON male|female --from YYYY-MM-DD --to YYYY-MM-DD\n       [--orb 2.5] [--top 10] [--station-orb 1] [--eclipse-orb 3] [--dial Jupiter/Uranus] [--watch Moon,Jupiter]\n       [--layers profection,zr,firdaria,circ] [--circ-key ptolemy|naibod] [--csv FILE] [--ics FILE]   |   node megacal.js --selftest";
  if (!argv.length) { console.log(usage); return; }
  const fail = (m) => { console.error(m); process.exit(1); };
  const need = (n) => `${n} needs a value`;
  const pa = CA.parseArgv(argv, { valued: Object.fromEntries(["--from", "--to", "--orb", "--top", "--station-orb", "--eclipse-orb", "--dial", "--watch", "--layers", "--circ-key", "--csv", "--ics"].map((k) => [k, need(k)])) }, "megacal.js");
  if (pa.error) fail(pa.error);
  const pp = CA.parsePerson(pa.pos, { allowNoTime: true }); if (pp.error) fail(pp.error);
  const person = pp.person, opt = pa.opt, noTime = person.time === "-";
  for (const k of ["--from", "--to"]) { if (!opt[k]) fail(`${k} YYYY-MM-DD is required`); if (!CA.parseYmd(opt[k])) fail(CA.dateErr(opt[k], k)); }
  if (opt["--to"] < opt["--from"]) fail("--to is before --from");
  if (+opt["--to"].slice(0, 4) - +opt["--from"].slice(0, 4) > 30) fail("span too long: at most 30 calendar years per run");
  const numOpt = (k, def, lo, hi) => { if (!(k in opt)) return def; const v = CA.num(opt[k]); if (!(v >= lo && v <= hi)) fail(`${k}: "${opt[k]}" must be a number from ${lo} to ${hi}`); return v; };
  const names = CW.BODIES.concat(noTime ? [] : ["Asc", "MC"]).filter((n) => !(noTime && n === "Moon"));
  const list = (k, allowed, what) => !(k in opt) ? [] : opt[k].split(",").map((s) => { const hit = allowed.find((a) => a.toLowerCase() === s.trim().toLowerCase()); if (!hit) fail(`${k}: "${s}" is not ${what} (${allowed.join(", ")})`); return hit; });
  const layers = list("--layers", ["profection", "zr", "firdaria", "circ"], "a layer");
  const circKey = (opt["--circ-key"] || "ptolemy").toLowerCase(); if (!["ptolemy", "naibod"].includes(circKey)) fail(`--circ-key: "${opt["--circ-key"]}" must be ptolemy or naibod`);
  if (noTime && layers.length) fail("--layers need a birth time");
  let dial = null;
  if ("--dial" in opt) { const parts = opt["--dial"].split("/"); if (parts.length !== 2) fail('--dial takes two natal bodies as A/B, e.g. Jupiter/Uranus'); dial = parts.map((s) => { const hit = names.find((a) => a.toLowerCase() === s.trim().toLowerCase()); if (!hit) fail(`--dial: "${s}" is not a natal point (${names.join(", ")})`); return hit; }); }
  const o = { from: opt["--from"], to: opt["--to"], orb: numOpt("--orb", 2.5, 0.1, 10), top: numOpt("--top", 10, 1, 100), stationOrb: numOpt("--station-orb", 1, 0.1, 10), eclipseOrb: numOpt("--eclipse-orb", 3, 0.1, 10), dial, watch: list("--watch", names, "a natal point"), layers, circKey };
  const res = build(person, o);
  console.log(toText(res, o));
  if (opt["--csv"]) { fs.writeFileSync(opt["--csv"], toCsv(res.rows)); console.log(`csv written: ${opt["--csv"]}`); }
  if (opt["--ics"]) { fs.writeFileSync(opt["--ics"], toIcs(res.rows)); console.log(`ics written: ${opt["--ics"]}`); }
}
if (require.main === module) main();
module.exports = { build, toCsv, toIcs, toText, circumambulation, obliqueAscension };
