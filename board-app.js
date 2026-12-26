/* seidan board-app.js — the technique board's page (board.html). It only draws, stores and wires: every period, date
   and word comes from core-board.js (SeidanBoard), the engine board.js prints from, so page and command cannot differ.

   FACTS ONLY, as the command: the page shows periods, lords, handover dates and exact hits. It colours nothing by
   meaning (the two tones of a strip only tell neighbours apart) and says nothing about what a date is like.

   First half: plain functions without the DOM, exported under Node for tests-board-page.js.
     cleanState(raw, nextYear, siteGloss)  what comes out of storage, made safe
     personOf(form)                        the birth form -> { person } or { error }, by the rules of cliargs.js
     firstUsable(profiles)                 the saved chart the page opens on, or null
     layout(res)                           build()'s result -> strips with every period and event placed on one time axis
     boardHtml(L), detailOf(L, s, i), clusterListHtml(res), handoverText(res)
   Second half: the page. Storage: calculador.board.v1 (span, switches). It reads the main page's saved charts
   (calculador.profiles.v1) and its glosses and firdaria choices (calculador.gloss, .firdsubs, .firdnodes) and never
   writes them. It ships with no chart: with nothing saved the form opens empty. */
(function () {
"use strict";
const IS_NODE = typeof module !== "undefined" && !!module.exports;
const BD = IS_NODE ? require("./core-board.js") : window.SeidanBoard;

const YEAR_MIN = 1583, YEAR_MAX = 2999, MAX_SPAN = 40;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const ymd = (t) => t === null ? "…" : new Date(t).toISOString().slice(0, 10);

/* ---------- state ---------- */
function cleanState(raw, nextYear, siteGloss) {
  const r = raw && typeof raw === "object" ? raw : {}, int = (v, lo, hi, d) => Number.isInteger(v) && v >= lo && v <= hi ? v : d;
  const from = int(r.from, YEAR_MIN, YEAR_MAX, nextYear); let to = int(r.to, YEAR_MIN, YEAR_MAX, Math.min(from + 9, YEAR_MAX));
  if (to < from || to - from >= MAX_SPAN) to = Math.min(from + 9, YEAR_MAX);
  return { from, to, gloss: typeof r.gloss === "boolean" ? r.gloss : siteGloss !== false, deep: r.deep === true, yearly: r.yearly === true,
    circKey: r.circKey === "naibod" ? "naibod" : "ptolemy", clusterDays: int(r.clusterDays, 1, 366, 30), clusterMin: int(r.clusterMin, 2, 12, 3) };
}
/* the span as typed -> { from, to } or { error } */
function spanOf(fromS, toS, birthYear) {
  const from = /^\d{4}$/.test(String(fromS).trim()) ? +fromS : NaN, to = /^\d{4}$/.test(String(toS).trim()) ? +toS : NaN;
  if (!(from >= YEAR_MIN && from <= YEAR_MAX) || !(to >= YEAR_MIN && to <= YEAR_MAX)) return { error: `From and To are years between ${YEAR_MIN} and ${YEAR_MAX}.` };
  if (to < from) return { error: "To is before From." };
  if (to - from >= MAX_SPAN) return { error: `At most ${MAX_SPAN} years at a time.` };
  if (birthYear && from < birthYear) return { error: `From is before the birth year (${birthYear}).` };
  return { from, to };
}
/* the birth form (strings, as the fields hold them) -> { person } or { error }; the same limits as cliargs.js */
function personOf(f) {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(f.date || ""), tm = /^(\d{1,2}):(\d{2})/.exec(f.time || "");
  if (!d || +d[1] < YEAR_MIN || +d[1] > YEAR_MAX || +d[2] < 1 || +d[2] > 12 || +d[3] < 1 || +d[3] > new Date(Date.UTC(+d[1], +d[2], 0)).getUTCDate()) return { error: `Date: a real day between ${YEAR_MIN} and ${YEAR_MAX} is needed.` };
  if (!tm || +tm[1] > 23 || +tm[2] > 59) return { error: "Clock time is needed (the board cannot run without a birth time)." };
  const num = (v) => (typeof v === "number" ? v : /^\s*[+-]?(\d+(\.\d*)?|\.\d+)\s*$/.test(String(v)) ? parseFloat(v) : NaN);
  const clockoff = num(f.clockoff), lat = num(f.lat), lon = num(f.lon), stdoff = f.stdoff === "" || f.stdoff == null ? clockoff : num(f.stdoff);
  if (!(clockoff >= -12 && clockoff <= 14)) return { error: "Clock UTC offset: hours from -12 to +14." };
  if (!(stdoff >= -12 && stdoff <= 14)) return { error: "Standard offset: hours from -12 to +14." };
  if (!(lat > -90 && lat < 90)) return { error: "Latitude: degrees strictly between -90 and 90, north positive." };
  if (!(lon >= -180 && lon <= 180)) return { error: "Longitude: degrees from -180 to 180, east positive." };
  const gender = f.gender === "male" ? "male" : f.gender === "female" ? "female" : null;
  if (!gender) return { error: "Gender: male or female (ZWDS and the BaZi luck pillars need it)." };
  return { person: { date: d[0], time: `${String(+tm[1]).padStart(2, "0")}:${tm[2]}`, clockoff, stdoff, lat, lon, gender } };
}

/* the name of the first saved chart a board can be made for, or null: the main page's Save took blank charts until 2026-12-26 */
function firstUsable(all) {
  const n = Object.keys(all).sort().find((k) => all[k] && typeof all[k] === "object" && !personOf({ gender: "female", ...all[k] }).error);
  return n === undefined ? null : n;
}

/* ---------- the strips ----------
   Every strip shares one axis, t0..t1 of the span. A period is drawn from where it starts (or the left edge) to where it
   ends (or the right edge); `cutL` / `cutR` say it runs on past that edge. An event is a tick at its instant. Positions are
   percentages of the axis. -> { t0, t1, years: [{ year, left }], strips: [{ row, title, name, kind ("periods" | "events"),
   items: [{ left, width, start, end (null for an event), label, detail, cutL, cutR }] }], clusters: [{ left, width, start, end, rows }] } */
function layout(res) {
  const { t0, t1 } = res.span, w = t1 - t0, pos = (t) => Math.max(0, Math.min(100, (t - t0) / w * 100));
  const strips = [];
  for (const r of res.rows) {
    for (const tr of r.tracks) strips.push({ row: r.key, title: r.title, name: tr.name, kind: "periods", items: tr.segs.map((s) => {
      const a = s.start === null ? t0 : Math.max(s.start, t0), b = s.end === null ? t1 : Math.min(s.end, t1);
      return { left: pos(a), width: pos(b) - pos(a), start: s.start, end: s.end, label: s.label, detail: s.detail, cutL: s.start === null || s.start < t0, cutR: s.end === null || s.end > t1 };
    }) });
    const groups = [];
    for (const e of r.events) { const g = e.group || "events"; let st = groups.find((x) => x.name === g); if (!st) { st = { row: r.key, title: r.title, name: g, kind: "events", items: [] }; groups.push(st); }
      st.items.push({ left: pos(e.t), width: 0, start: e.t, end: null, label: e.label, detail: e.detail, cutL: false, cutR: false }); }
    for (const g of groups) g.items.sort((a, b) => a.start - b.start);
    strips.push(...groups);
    if (!r.tracks.length && !r.events.length) strips.push({ row: r.key, title: r.title, name: "nothing in this span", kind: "events", items: [] });
  }
  const years = []; for (let y = res.span.from; y <= res.span.to; y++) { const t = Date.UTC(y, 0, 1); years.push({ year: y, left: pos(t) }); }
  return { t0, t1, years, strips, clusters: res.clusters.map((c) => ({ left: pos(c.start), width: pos(c.end) - pos(c.start), start: c.start, end: c.end, rows: c.rows.slice() })) };
}
/* what a tap on item i of strip s shows: lines of text. A period: its dates, label and detail. An event: itself, then
   the other events of the same strip close enough to sit under the same finger (a hundredth of the span either side). */
function detailOf(L, s, i) {
  const st = L.strips[s], x = st && st.items[i]; if (!x) return [];
  const head = `${st.title} · ${st.name}`;
  if (st.kind === "periods") return [head, `${ymd(x.start)} → ${ymd(x.end)}`, x.label].concat(x.detail ? [x.detail] : []);
  const near = (L.t1 - L.t0) / 100, lines = [head];
  st.items.forEach((e, k) => { if (k === i || Math.abs(e.start - x.start) <= near) lines.push(`${ymd(e.start)}  ${e.label}${e.detail ? " — " + e.detail : ""}`); });
  return lines;
}
/* the board as HTML: an axis of years, a line of cluster marks, one strip a track, and the cluster bands behind them all */
function boardHtml(L) {
  const pct = (n) => `${+n.toFixed(4)}%`, H = [];
  const bands = L.clusters.map((c) => `<i class="cb" style="left:${pct(c.left)};width:${pct(c.width)}"></i>`).join("");
  H.push(`<div class="ln ax"><span class="lab">year</span><div class="tk">${L.years.map((y) => `<i style="left:${pct(y.left)}">${y.year}</i>`).join("")}</div></div>`);
  H.push(`<div class="ln cl"><span class="lab">clusters</span><div class="tk">${L.clusters.map((c, k) =>
    `<button type="button" class="cm" data-c="${k}" tabindex="${k ? -1 : 0}" style="left:${pct(c.left)};width:${pct(c.width)}" title="${esc(`${ymd(c.start)} → ${ymd(c.end)}: ${c.rows.join(", ")}`)}" aria-label="${esc(`Cluster ${ymd(c.start)} to ${ymd(c.end)}: ${c.rows.join(", ")}`)}"></button>`).join("")}</div></div>`);
  let row = "";
  L.strips.forEach((st, s) => {
    if (st.row !== row) { row = st.row; H.push(`<div class="rh" data-row="${esc(st.row)}"><span>${esc(st.title)}</span></div>`); }
    const items = st.items.map((x, i) => {
      const tip = esc(st.kind === "periods" ? `${ymd(x.start)} → ${ymd(x.end)}  ${x.label}` : `${ymd(x.start)}  ${x.label}`);
      return st.kind === "periods"
        ? `<button type="button" class="sg${i % 2 ? " alt" : ""}${x.cutL ? " cl" : ""}${x.cutR ? " cr" : ""}" data-s="${s}" data-i="${i}" tabindex="${i ? -1 : 0}" style="left:${pct(x.left)};width:${pct(x.width)}" title="${tip}">${esc(x.label)}</button>`
        : `<button type="button" class="ev" data-s="${s}" data-i="${i}" tabindex="${i ? -1 : 0}" style="left:${pct(x.left)}" title="${tip}" aria-label="${tip}"></button>`;
    }).join("");
    H.push(`<div class="ln ${st.kind === "periods" ? "pe" : "es"}" data-row="${esc(st.row)}"><span class="lab">${esc(st.name)}</span><div class="tk">${bands}${items}</div></div>`);
  });
  return H.join("");
}
/* the clusters as the command prints them, one button a line */
function clusterListHtml(res) {
  if (!res.clusters.length) return `<p class="note">None in this span.</p>`;
  return `<ol>${res.clusters.map((c, k) => `<li><button type="button" class="lnk" data-c="${k}">${esc(BD.clusterLine(c))}</button></li>`).join("")}</ol>`;
}
/* the handover list as the command prints it */
function handoverText(res) { return res.handovers.map((h) => `${ymd(h.t)}  ${h.row.padEnd(8)} ${h.labels.join("; ")}`).join("\n"); }
/* what stands on a cluster: its line, then every handover between its dates that counts toward it */
function clusterDetail(res, k, yearly) {
  const c = res.clusters[k]; if (!c) return [];
  return [BD.clusterLine(c)].concat(res.handovers.filter((h) => h.t >= c.start && h.t <= c.end && (yearly || !h.yearly)).map((h) => `${ymd(h.t)}  ${h.row.padEnd(8)} ${h.labels.join("; ")}`));
}

const PURE = { cleanState, spanOf, personOf, firstUsable, layout, detailOf, boardHtml, clusterListHtml, handoverText, clusterDetail, esc, YEAR_MIN, YEAR_MAX, MAX_SPAN };
if (IS_NODE) { module.exports = PURE; return; }

/* =====================================================================================================
   The page
   ===================================================================================================== */
const $ = (id) => document.getElementById(id), A = window.Astronomy;
const KEY = "calculador.board.v1", KEY_PROFILES = "calculador.profiles.v1";
const held = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, read = (k) => { try { return JSON.parse(held(k)); } catch (e) { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage blocked: the page still works */ } };
const S = cleanState(read(KEY), new Date().getFullYear() + 1, held("calculador.gloss") !== "off");
let R = null, L = null;          /* the board on screen and its strips; null whenever none is (first load, bad input) */

const profiles = () => { const p = read(KEY_PROFILES); return p && typeof p === "object" ? p : {}; };
function fillProfiles() {
  const names = Object.keys(profiles()).sort(), sel = $("profileSel");
  sel.innerHTML = names.map((n) => `<option value="${esc(n)}">${esc(n)}</option>`).join("");
  $("profileBar").hidden = !names.length;
}
function fillForm(name) {
  const p = profiles()[name]; if (!p || typeof p !== "object") return false;
  $("pname").value = name;
  for (const [id, k] of [["bdate", "date"], ["btime", "time"], ["clockoff", "clockoff"], ["stdoff", "stdoff"], ["lat", "lat"], ["lon", "lon"]]) $(id).value = p[k] == null || (typeof p[k] === "number" && !isFinite(p[k])) ? "" : p[k];
  $("gender").value = p.gender === "male" ? "male" : "female"; $("solartime").checked = p.solartime !== false;
  return true;
}
const formNow = () => ({ date: $("bdate").value, time: $("btime").value, clockoff: $("clockoff").value, stdoff: $("stdoff").value, lat: $("lat").value, lon: $("lon").value, gender: $("gender").value });
function showControls() {
  $("from").value = S.from; $("to").value = S.to; $("gloss").checked = S.gloss; $("deep").checked = S.deep; $("yearly").checked = S.yearly;
  $("circKey").value = S.circKey; $("clusterDays").value = S.clusterDays; $("clusterMin").value = S.clusterMin;
}
function blank(msg, isErr) {
  R = L = null;
  $("board").innerHTML = ""; $("out").hidden = true; $("detail").hidden = true; $("csvBtn").disabled = true;
  $("errbox").hidden = !isErr; $("errbox").textContent = isErr ? msg : "";
  $("status").textContent = isErr ? "" : msg;
}
function show(lines) {
  const d = $("detail"); d.hidden = !lines.length;
  d.innerHTML = lines.map((l, k) => k === 0 ? `<h3>${esc(l)}</h3>` : `<p>${esc(l)}</p>`).join("");
}
function draw() {
  L = layout(R);
  $("board").innerHTML = boardHtml(L);
  $("board").style.setProperty("--years", String(L.years.length));
  $("clusters").innerHTML = clusterListHtml(R);
  $("clusterHead").textContent = `Clusters: boundaries of ${S.clusterMin} or more different rows within ${S.clusterDays} days`;
  $("handovers").textContent = handoverText(R);
  $("handoverHead").textContent = `Handovers: every boundary date of every row (${R.handovers.length})`;
  $("natalLine").textContent = `Natal points (${R.natal.isDay ? "diurnal" : "nocturnal"} chart): ` + R.natal.points.map((p) => `${p.body} ${window.SeidanExtras.fmtSignDegMin(p.lon)}`).join(" · ");
  $("notes").innerHTML = R.rows.map((r) => `<p><b>${esc(r.title)}</b>${r.note ? ": " + esc(r.note) : ""}</p>`).join("");
  $("out").hidden = false; $("csvBtn").disabled = false; show([]);
  $("status").textContent = `${R.span.from} to ${R.span.to}: ${L.strips.length} strips, ${R.handovers.length} handovers, ${R.clusters.length} clusters. Tap or hover a piece of a strip for its dates.`;
}
function calculate() {
  const p = personOf(formNow()); if (p.error) return blank(p.error, true);
  const sp = spanOf($("from").value, $("to").value, +p.person.date.slice(0, 4)); if (sp.error) return blank(sp.error, true);
  const days = +$("clusterDays").value, min = +$("clusterMin").value;
  if (!(Number.isInteger(days) && days >= 1 && days <= 366)) return blank("Cluster window: whole days from 1 to 366.", true);
  if (!(Number.isInteger(min) && min >= 2 && min <= 12)) return blank("Cluster size: from 2 to 12 rows.", true);
  Object.assign(S, sp, { gloss: $("gloss").checked, deep: $("deep").checked, yearly: $("yearly").checked, circKey: $("circKey").value === "naibod" ? "naibod" : "ptolemy", clusterDays: days, clusterMin: min });
  write(KEY, S);
  blank("Working… a ten-year board takes a few seconds.", false);
  setTimeout(() => {
    try {
      R = BD.build(A, p.person, { from: S.from, to: S.to, deep: S.deep, gloss: S.gloss, circKey: S.circKey, useSolar: $("solartime").checked, clusterDays: S.clusterDays, clusterMin: S.clusterMin, clusterYearly: S.yearly,
        firdOpt: { subs: held("calculador.firdsubs") === "equal" ? "equal" : "proportional", nodes: held("calculador.firdnodes") === "end" ? "end" : "middle" } });
      draw();
    } catch (e) { blank(`The board could not be made: ${e.message}`, true); }
  }, 30);
}
function download(name, text, type) {
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/* ---------- wiring ---------- */
const pick = (el) => {          /* a piece of a strip, or a cluster mark: show what it is and mark it */
  for (const o of document.querySelectorAll("#board .on")) o.classList.remove("on");
  el.classList.add("on");
  if (el.dataset.c !== undefined) return show(clusterDetail(R, +el.dataset.c, S.yearly));
  show(detailOf(L, +el.dataset.s, +el.dataset.i));
};
$("board").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b && R) pick(b); });
$("board").addEventListener("mouseover", (e) => { const b = e.target.closest("button"); if (b && R && window.matchMedia("(hover:hover)").matches) pick(b); });
$("board").addEventListener("focusin", (e) => { const b = e.target.closest("button"); if (!b || !R) return; pick(b);
  /* the detail box sticks to the bottom of the window: a piece reached by keyboard must not lie under it */
  if (!b.matches(":focus-visible")) return;
  requestAnimationFrame(() => {      /* after the browser's own scroll to the piece; again if the box itself came up with the page */
    for (let k = 0; k < 3; k++) { const r = b.getBoundingClientRect(), d = $("detail").getBoundingClientRect(); if (r.bottom + 6 <= d.top || r.top >= d.bottom) return; window.scrollBy(0, r.bottom + 7 - d.top); }
  }); });
/* one Tab stop a strip; the arrow keys walk along it, Home and End jump to its ends */
$("board").addEventListener("keydown", (e) => {
  const b = e.target.closest("button"); if (!b || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
  const all = [...b.parentNode.querySelectorAll("button")], i = all.indexOf(b), n = e.key === "Home" ? 0 : e.key === "End" ? all.length - 1 : i + (e.key === "ArrowRight" ? 1 : -1);
  if (!all[n]) return; e.preventDefault();
  b.tabIndex = -1; all[n].tabIndex = 0; all[n].focus();
});
$("clusters").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b || !R) return;
  const m = document.querySelector(`#board .cm[data-c="${b.dataset.c}"]`); if (m) { pick(m); m.scrollIntoView({ block: "nearest", inline: "center" }); } });
$("calcBtn").addEventListener("click", calculate);
$("loadBtn").addEventListener("click", () => { if (fillForm($("profileSel").value)) calculate(); });
$("csvBtn").addEventListener("click", () => { if (R) download(`seidan-board-${R.span.from}-${R.span.to}.csv`, BD.toCsv(R), "text/csv"); });
/* a board never stands beside birth data or years it was not made with: any change of them takes it away until the button is pressed */
for (const id of ["bdate", "btime", "clockoff", "stdoff", "lat", "lon", "gender", "solartime", "from", "to", "clusterDays", "clusterMin"])
  for (const type of ["input", "change"]) $(id).addEventListener(type, () => { if (R) blank("Changed. Press Show the board to draw it again.", false); });
for (const id of ["gloss", "deep", "yearly", "circKey"]) $(id).addEventListener("change", () => { if (R) calculate(); });

showControls();
const first = firstUsable(profiles()); fillProfiles();
if (first !== null) { $("profileSel").value = first; fillForm(first); calculate(); }       /* as the main page: it opens on the first saved chart it can use, else on an empty form */
else blank("Fill in the birth data and press Show the board. Everything is worked out in this browser.", false);
window.SeidanBoardPage = { state: () => ({ ...S }), result: () => R };
})();
