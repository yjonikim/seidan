/* seidan cliargs.js — argument parsing and validation shared by the Node CLIs
   (chart.js, synastry.js, tree.js). Node only; the site never loads it.

   Every check returns an error string (one line) or the parsed value, so each
   tool can print the message and exit 1 before writing any output.

   Accepted forms
   DATE      YYYY-MM-DD, a real calendar day, years 1583-2999 (see YEAR_MIN)
   TIME      HH:MM, 00:00-23:59 ("-" = unknown, only where a tool allows it)
   offsets   signed decimal hours (+9, -3.5, 5.75) or hours:minutes (+5:30),
             -12 to +14
   LAT       decimal degrees strictly between -90 and 90 (north positive)
   LON       decimal degrees -180 to 180 (east positive)
   GENDER    male | female (any case) */
"use strict";

const YEAR_MIN = 1583, YEAR_MAX = 2999;   /* 1583: first full Gregorian year. Before 1582-10-15 lunar-javascript reads Y-M-D as Julian while the Western engines read proleptic Gregorian (10+ days apart), and 1582-10-05..14 do not exist for it at all */
const NUM_RE = /^[+-]?(\d+(\.\d*)?|\.\d+)$/;

/* YYYY-MM-DD inside the supported span -> [y, m, d], else null */
function parseYmd(s) {
  const r = /^(\d{4})-(\d{2})-(\d{2})$/.exec(typeof s === "string" ? s : "");
  if (!r) return null;
  const y = +r[1], m = +r[2], d = +r[3];
  if (y < YEAR_MIN || y > YEAR_MAX || m < 1 || m > 12 || d < 1) return null;
  if (d > new Date(Date.UTC(y, m, 0)).getUTCDate()) return null;
  return [y, m, d];
}
const dateErr = (s, what) => `${what}: "${s}" is not a real date as YYYY-MM-DD between ${YEAR_MIN} and ${YEAR_MAX}`;

/* "+9", "-3.5" (parsed exactly as parseFloat would) or "+5:30" -> hours, else NaN */
function parseOffset(s) {
  if (typeof s !== "string") return NaN;
  if (/^[+-]?\d{1,2}(\.\d+)?$/.test(s)) return parseFloat(s);
  const r = /^([+-]?)(\d{1,2}):([0-5]\d)$/.exec(s);
  if (!r) return NaN;
  return (r[1] === "-" ? -1 : 1) * (+r[2] + r[3] / 60);
}
const okOffset = (h) => h >= -12 && h <= 14;
const num = (s) => (typeof s === "string" && NUM_RE.test(s) ? parseFloat(s) : NaN);

/* seven birth-data fields -> { person } or { error } */
function parsePerson(x, opts) {
  const o = opts || {}, tag = o.label ? `${o.label}: ` : "";
  if (!Array.isArray(x) || x.length !== 7) return { error: `${tag}needs 7 fields: DATE TIME CLOCK_OFF STD_OFF LAT LON male|female` };
  const [date, time, clockS, stdS, latS, lonS, genderS] = x;
  if (!parseYmd(date)) return { error: tag + dateErr(date, "DATE") };
  if (!(o.allowNoTime && time === "-")) {
    const r = /^(\d{1,2}):(\d{2})$/.exec(time || "");
    if (!r || +r[1] > 23 || +r[2] > 59)
      return { error: `${tag}TIME: "${time}" is not a clock time as HH:MM (00:00-23:59)${o.allowNoTime ? ' or "-" for unknown' : "; this tool needs a birth time"}` };
  }
  const clockoff = parseOffset(clockS), stdoff = parseOffset(stdS);
  if (!okOffset(clockoff)) return { error: `${tag}CLOCK_OFF: "${clockS}" is not a UTC offset in hours from -12 to +14 (e.g. +9, -3.5, +5:30)` };
  if (!okOffset(stdoff)) return { error: `${tag}STD_OFF: "${stdS}" is not a UTC offset in hours from -12 to +14 (e.g. +9, -3.5, +5:30)` };
  const lat = num(latS), lon = num(lonS);
  if (!(lat > -90 && lat < 90)) return { error: `${tag}LAT: "${latS}" is not a latitude in degrees strictly between -90 and 90 (north positive)` };
  if (!(lon >= -180 && lon <= 180)) return { error: `${tag}LON: "${lonS}" is not a longitude in degrees from -180 to 180 (east positive)` };
  const gender = String(genderS).toLowerCase();
  if (gender !== "male" && gender !== "female") return { error: `${tag}GENDER: "${genderS}" must be male or female` };
  return { person: { date, time, clockoff, stdoff, lat, lon, gender } };
}

/* argv -> { pos, opt } or { error }. spec: { valued: {"--x": "message if value missing"}, bool: ["--y"], optional: ["--x"] }
   Unknown options, repeated options and options missing their value are errors. A value may not start with "--". */
function parseArgv(argv, spec, tool) {
  const valued = spec.valued || {}, bool = spec.bool || [], optional = spec.optional || [];
  const opt = {}, pos = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) { pos.push(a); continue; }
    if (!(a in valued) && !bool.includes(a)) return { error: `Unknown option ${a} (run node ${tool} with no arguments for usage)` };
    if (a in opt) return { error: `${a} was given more than once` };
    if (bool.includes(a)) { opt[a] = true; continue; }
    const v = argv[i + 1];
    if (v === undefined || v.trim() === "" || v.startsWith("--")) {
      if (optional.includes(a)) { opt[a] = true; continue; }
      return { error: valued[a] };
    }
    opt[a] = v; i++;
  }
  return { pos, opt };
}

module.exports = { YEAR_MIN, YEAR_MAX, NUM_RE, parseYmd, dateErr, parseOffset, okOffset, num, parsePerson, parseArgv };
