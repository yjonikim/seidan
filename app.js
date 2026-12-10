/* Calculador — all client-side. Engines: Astronomy (window.Astronomy),
   lunar-javascript (window.Solar etc.), iztro (window.iztro). */
(function () {
  "use strict";
  /* ---------- gloss layer ---------- */
  /* the dictionary lives in extras.js (SeidanExtras.GLOSS) so the site and chart.js --gloss share one copy */
  const glossOf = window.SeidanExtras.glossOf;
  let glossOn = localStorage.getItem("calculador.gloss") !== "off";
  function g(zh) {              /* a term the dictionary knows, or a run of stems/branches (丙辰 -> Bing-Dragon) */
    if (!zh) return zh;
    const en = glossOf(zh);
    return en ? `${zh}<span class="gl">${en}</span>` : zh;
  }
  /* a label or composite with its own English, e.g. a lunar date string */
  const gx = (zh, en) => `${zh}<span class="gl">${en}</span>`;
  /* extras.js builds plain-text lines; it marks term/gloss pairs with control characters and glossHtml() turns them into spans after escaping */
  const glMark = (t) => { const en = glossOf(t); return en ? `\u0001${t}\u0002${en}\u0003` : t; };
  const glossHtml = (line) => esc(line).replace(/\u0001([^\u0002]*)\u0002([^\u0003]*)\u0003/g, '$1<span class="gl">$2</span>');

  const $ = (id) => document.getElementById(id);
  /* user-supplied strings (chart names, imported files) go through this before any innerHTML */
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  /* [sign, deg, min] rounded to the nearest arcminute with carry, so 29°59.7′ shows as 0°00′ of the next sign, never 29°60′ */
  function signDegMin(L) {
    let t = Math.round((((L % 360) + 360) % 360) * 60);
    if (t >= 21600) t -= 21600;
    const s = Math.floor(t / 1800), r = t - s * 1800;
    return [s, Math.floor(r / 60), r % 60];
  }
  const SIGNS = ["Aries","Taurus","Gemini","Cancer","Leo","Virgo",
                 "Libra","Scorpio","Sagittarius","Capricorn","Aquarius","Pisces"];
  const D2R = Math.PI / 180, R2D = 180 / Math.PI;

  /* ---------- profiles ---------- */
  const STORE = "calculador.profiles.v1";
  function getProfiles() {
    try { return JSON.parse(localStorage.getItem(STORE)) || {}; }
    catch { return {}; }
  }
  function setProfiles(p) { localStorage.setItem(STORE, JSON.stringify(p)); }
  function readForm() {
    return {
      name: $("pname").value.trim(),
      date: $("bdate").value,
      time: $("btime").value,
      clockoff: parseFloat($("clockoff").value),
      stdoff: parseFloat($("stdoff").value),
      lat: parseFloat($("lat").value),
      lon: parseFloat($("lon").value),
      gender: $("gender").value,
      solartime: $("solartime").checked,
    };
  }
  function fillForm(p) {
    $("pname").value = p.name; $("bdate").value = p.date; $("btime").value = p.time;
    $("clockoff").value = p.clockoff; $("stdoff").value = p.stdoff;
    $("lat").value = p.lat; $("lon").value = p.lon; $("gender").value = p.gender;
    $("solartime").checked = p.solartime !== false;
  }
  function refreshProfileList() {
    const sel = $("profileSel"), names = Object.keys(getProfiles()).sort();
    sel.innerHTML = "";
    for (const n of names) {
      const o = document.createElement("option");
      o.value = n; o.textContent = n; sel.appendChild(o);
    }
  }

  /* ---------- as-of date: every "today" layer reads this (blank field = now) ---------- */
  function asOf() {
    const v = $("asofDate") ? $("asofDate").value : "";
    return /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(v + "T12:00:00Z") : new Date();
  }
  /* the as-of calendar date as numbers: the field if set, else the viewer's local today.
     Never read it back from asOf() with local getters: asOf() is 12:00 UT, which is
     already the next day east of UTC+12 and stays the same day west of it only by luck. */
  function asOfYMD() {
    const v = $("asofDate") ? $("asofDate").value : "";
    if (/^\d{4}-\d{2}-\d{2}$/.test(v)) { const [y, m, d] = v.split("-").map(Number); return { y, m, d }; }
    const n = new Date(); return { y: n.getFullYear(), m: n.getMonth() + 1, d: n.getDate() };
  }
  function asOfLabel() { const v = $("asofDate") ? $("asofDate").value : ""; return v ? "as of " + v : "today"; }
  /* born after the as-of moment: no "current" layer applies (same test and wording as the CLI) */
  function isUnborn(p) { return asOf().getTime() < utDate(p).getTime(); }
  function unbornNote() { return "not born yet as of " + asOf().toISOString().slice(0, 10); }

  /* ---------- shared time math ---------- */
  function utDate(p) {
    const [y, m, d] = p.date.split("-").map(Number);
    const [hh, mm] = p.time.split(":").map(Number);
    return new Date(Date.UTC(y, m - 1, d, hh, mm) - p.clockoff * 3600e3);
  }
  function standardLocal(p) {
    // components of local *standard* time (BaZi/ZWDS convention)
    const t = new Date(utDate(p).getTime() + p.stdoff * 3600e3);
    return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate(),
             hh: t.getUTCHours(), mm: t.getUTCMinutes() };
  }

  function trueSolarLocal(p) {
    const A = window.Astronomy, ut = utDate(p);
    const obs = new A.Observer(p.lat, p.lon, 0);
    const ra = A.Equator(A.Body.Sun, ut, obs, true, true).ra;
    const gast = A.SiderealTime(ut);
    const ha = ((gast * 15 + p.lon - ra * 15) % 360 + 360) % 360;
    const tst = (ha / 15 + 12) % 24;
    const lmt = new Date(ut.getTime() + (p.lon / 15) * 3600e3);
    let d = new Date(Date.UTC(lmt.getUTCFullYear(), lmt.getUTCMonth(), lmt.getUTCDate()));
    const lmtH = lmt.getUTCHours() + lmt.getUTCMinutes() / 60;
    if (tst - lmtH > 12) d = new Date(d.getTime() - 864e5);
    if (lmtH - tst > 12) d = new Date(d.getTime() + 864e5);
    return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(),
             hh: Math.floor(tst), mm: Math.floor((tst % 1) * 60) };
  }
  function chineseTime(p) { return p.solartime ? trueSolarLocal(p) : standardLocal(p); }
  function fmtLon(L) {
    const [s, deg, min] = signDegMin(L);
    return `${deg}°${String(min).padStart(2, "0")}′ ${SIGNS[s]}`;
  }

  /* ---------- Western ---------- */
  function placidusCusps(ramc, lat, eps, asc, mc) {
    /* inside the polar circle the semi-arc iteration does not converge (and some degrees never
       rise), so Placidus is undefined there, as in chart.js and the Swiss Ephemeris */
    if (Math.abs(lat) >= 90 - eps * R2D) return null;
    const raToEcl = (ra) => ((Math.atan2(Math.sin(ra * D2R), Math.cos(ra * D2R) * Math.cos(eps)) * R2D) + 360) % 360;
    function iter(offset, diurnal, frac) {
      let ra = ramc + offset;
      for (let i = 0; i < 40; i++) {
        const dec = Math.atan(Math.tan(eps) * Math.sin(ra * D2R));
        const x = Math.tan(lat * D2R) * Math.tan(dec);
        if (Math.abs(x) > 1) return null;
        const ad = Math.asin(x) * R2D;
        const sa = diurnal ? 90 + ad : 90 - ad;
        ra = diurnal ? ramc + sa * frac : ramc + 180 - sa * frac;
      }
      return raToEcl(ra);
    }
    const c11 = iter(30, true, 1 / 3), c12 = iter(60, true, 2 / 3);
    const c2 = iter(120, false, 2 / 3), c3 = iter(150, false, 1 / 3);
    if ([c11, c12, c2, c3].some(c => c === null)) return null;
    const cu = new Array(13);
    cu[1] = asc; cu[2] = c2; cu[3] = c3; cu[4] = (mc + 180) % 360;
    cu[5] = (c11 + 180) % 360; cu[6] = (c12 + 180) % 360;
    cu[7] = (asc + 180) % 360; cu[8] = (c2 + 180) % 360;
    cu[9] = (c3 + 180) % 360; cu[10] = mc; cu[11] = c11; cu[12] = c12;
    return cu;
  }
  function placidusHouse(cu, L) {
    for (let h = 1; h <= 12; h++) {
      const a = cu[h], b = cu[h === 12 ? 1 : h + 1];
      if (((L - a + 360) % 360) < ((b - a + 360) % 360)) return h;
    }
    return 0;
  }

  function bodyLon(name, date) {
    const A = window.Astronomy;
    if (name === "Sun") return A.SunPosition(date).elon;
    if (name === "Moon") return A.EclipticGeoMoon(date).lon;
    return A.Ecliptic(A.GeoVector(A.Body[name], date, true)).elon;
  }
  let bodyLonCache = {};
  function calcWestern(p) {
    bodyLonCache = {};
    const A = window.Astronomy;
    const date = utDate(p);
    const gast = A.SiderealTime(date);
    const ramc = (((gast + p.lon / 15) * 15) % 360 + 360) % 360;
    /* true obliquity of the ecliptic of date (mean + nutation), per chart, as in chart.js */
    const eps = A.e_tilt(A.MakeTime(date)).tobl * D2R;
    let mc = Math.atan2(Math.sin(ramc * D2R), Math.cos(ramc * D2R) * Math.cos(eps)) * R2D;
    mc = (mc + 360) % 360;
    let asc = Math.atan2(Math.cos(ramc * D2R),
      -(Math.sin(ramc * D2R) * Math.cos(eps) + Math.tan(p.lat * D2R) * Math.sin(eps))) * R2D;
    asc = (asc + 360) % 360;
    /* inside the polar circles the formula returns the setting point for part of the day; the
       Ascendant is the rising one, always 0-180 deg ahead of the MC (same rule as chart.js) */
    if ((asc - mc + 360) % 360 > 180) asc = (asc + 180) % 360;
    const ascSign = Math.floor(asc / 30);
    const bodies = ["Sun","Moon","Mercury","Venus","Mars","Jupiter","Saturn","Uranus","Neptune","Pluto"];
    const cusps = placidusCusps(ramc, p.lat, eps, asc, mc);
    /* Placidus undefined (polar circles only): Porphyry cusps stand in as the quadrant system (extras.js) */
    const porphyry = cusps ? null : window.SeidanExtras.porphyryCusps(asc, mc);
    const rows = bodies.map((b) => {
      const L = bodyLon(b, date);
      bodyLonCache[b] = L;
      const L2 = bodyLon(b, new Date(date.getTime() + 3600e3));
      const rx = b !== "Sun" && b !== "Moon" &&
                 (((L2 - L + 540) % 360) - 180) < 0;
      const house = ((Math.floor(L / 30) - ascSign + 12) % 12) + 1;
      const ph = cusps ? placidusHouse(cusps, L) : "—";
      const po = porphyry ? window.SeidanExtras.cuspHouse(porphyry, L) : null;
      return { body: b, lon: L, lon2: L2, rx, house, ph, po };
    });
    /* sect: is the Sun's ecliptic point above the horizon? (geometric test, as in chart.js; the
       old "Sun in the half from Descendant to Ascendant" test breaks inside the polar circles) */
    const sl = bodyLonCache.Sun * D2R, sra = Math.atan2(Math.sin(sl) * Math.cos(eps), Math.cos(sl)),
      sdec = Math.asin(Math.sin(eps) * Math.sin(sl));
    const isDay = Math.sin(p.lat * D2R) * Math.sin(sdec) + Math.cos(p.lat * D2R) * Math.cos(sdec) * Math.cos(ramc * D2R - sra) > 0;
    return { rows, asc, mc, cusps, porphyry, isDay, eps, ramc, lat: p.lat, epsDeg: eps * R2D };
  }
  function renderWestern(w) {
    const tb = $("planetTable").querySelector("tbody");
    tb.innerHTML = "";
    for (const r of w.rows) {
      const tr = document.createElement("tr");
      tr.innerHTML = `<td>${r.body}${r.rx ? ' <span class="rx">Rx</span>' : ""}</td>` +
        `<td>${fmtLon(r.lon)}</td><td class="num">${r.lon.toFixed(2)}°</td><td>P${r.ph}${w.porphyry ? " · Po" + r.po : ""} · WS${r.house}</td>`;
      tb.appendChild(tr);
    }
    $("anglesOut").innerHTML =
      `<span>Asc ${fmtLon(w.asc)}</span><span>MC ${fmtLon(w.mc)}</span>`;
    $("houseNote").textContent = w.porphyry ? `${window.SeidanExtras.PORPHYRY_NOTE} (polar circle; Po = Porphyry house, wheel spokes are Porphyry cusps).` : "";
    const dg = dignities(w);
    const lp = lotsAndProfection(w, $("bdate").value);
    let html = `<p class="bazimeta">${dg.isDay ? "Diurnal" : "Nocturnal"} chart. ` +
      `Fortune ${fmtLon(lp.fortune)} · Spirit ${fmtLon(lp.spirit)}.\n` +
      (lp.unborn ? `Profection age 0 from birth (not born yet ${$("asofDate").value ? asOfLabel() : "as of today"})` : `Profection age ${lp.age}`) + `: ${SIGNS[lp.profSign]} (${lp.lord} lord of the year).</p>` +
      `<table><thead><tr><th>Planet</th><th>Essential dignity</th><th>Bound</th><th>Face</th><th>Sect</th></tr></thead><tbody>`;
    for (const d of dg.out) html += `<tr><td>${d.body}</td><td>${d.dig}</td><td>${d.bound}</td><td>${d.face}</td><td>${d.sect}</td></tr>`;
    html += "</tbody></table>";
    const dmo = (x) => `${Math.floor(x)}\u00B0${String(Math.floor((x % 1) * 60 + 1e-9)).padStart(2, "0")}\u2032`;
    html += `<p class="bazimeta">Aspects \u2014 traditional orbs (Sun 15\u00B0, Moon 12\u00B0, Mercury/Venus 7\u00B0, Mars 8\u00B0, Jupiter/Saturn 9\u00B0, outers 5\u00B0); in aspect when within the mean of the two orbs.</p>` +
      `<table><thead><tr><th>Planet</th><th>Aspect</th><th>Planet</th><th class="num">Orb</th><th>Motion</th></tr></thead><tbody>`;
    for (const x of natalAspects(w.rows, w.asc, w.mc))
      html += `<tr><td>${x.a}</td><td>${x.name}${x.outOfSign ? " (out of sign)" : ""}</td><td>${x.b}</td><td class="num">${dmo(x.orb)}</td><td>${x.motion}</td></tr>`;
    html += "</tbody></table>";
    try {
      const pf = readForm();
      const ex = tradExtras(window.Astronomy, { rows: w.rows, asc: w.asc, mc: w.mc, isDay: dg.isDay, fortune: lp.fortune, spirit: lp.spirit,
        ut: utDate(pf), lat: pf.lat, lon: pf.lon, clockoff: pf.clockoff, fmt: fmtLon });
      html += `<p class="bazimeta">${ex.map(x => x.replace(/&/g, "&amp;").replace(/</g, "&lt;")).join("\n")}</p>`;
    } catch (err) { /* extras are optional */ }
    $("dignityOut").innerHTML = html;
    lastW = w;
    renderWheel(w, lastTransits);
  }


  const DOMICILE = ["Mars","Venus","Mercury","Moon","Sun","Mercury","Venus","Mars","Jupiter","Saturn","Saturn","Jupiter"];
  const EXALT = { Sun:0, Moon:1, Mercury:5, Venus:11, Mars:9, Jupiter:3, Saturn:6 };
  const TRIP = { // element: [day, night, participating] (Dorothean)
    fire:["Sun","Jupiter","Saturn"], earth:["Venus","Moon","Mars"],
    air:["Saturn","Mercury","Jupiter"], water:["Venus","Mars","Moon"] };
  const ELEM = ["fire","earth","air","water"];

  const BOUNDS = [ // Egyptian: [planet, endDeg] per sign — verified against flatlib
    [["Jupiter",6],["Venus",12],["Mercury",20],["Mars",25],["Saturn",30]],
    [["Venus",8],["Mercury",14],["Jupiter",22],["Saturn",27],["Mars",30]],
    [["Mercury",6],["Jupiter",12],["Venus",17],["Mars",24],["Saturn",30]],
    [["Mars",7],["Venus",13],["Mercury",19],["Jupiter",26],["Saturn",30]],
    [["Jupiter",6],["Venus",11],["Saturn",18],["Mercury",24],["Mars",30]],
    [["Mercury",7],["Venus",17],["Jupiter",21],["Mars",28],["Saturn",30]],
    [["Saturn",6],["Mercury",14],["Jupiter",21],["Venus",28],["Mars",30]],
    [["Mars",7],["Venus",11],["Mercury",19],["Jupiter",24],["Saturn",30]],
    [["Jupiter",12],["Venus",17],["Mercury",21],["Saturn",26],["Mars",30]],
    [["Mercury",7],["Jupiter",14],["Venus",22],["Saturn",26],["Mars",30]],
    [["Mercury",7],["Venus",13],["Jupiter",20],["Mars",25],["Saturn",30]],
    [["Venus",12],["Jupiter",16],["Mercury",19],["Mars",28],["Saturn",30]],
  ];
  const CHALDEAN = ["Mars","Sun","Venus","Mercury","Moon","Saturn","Jupiter"];
  function boundLord(L) {
    const sign = Math.floor(L / 30), deg = L - sign * 30;
    for (const [pl, end] of BOUNDS[sign]) if (deg < end) return pl;
    return BOUNDS[sign][4][0];
  }
  function faceLord(L) {
    const sign = Math.floor(L / 30), dec = Math.floor((L - sign * 30) / 10);
    return CHALDEAN[(sign * 3 + dec) % 7];
  }
  function dignities(w) {
    const isDay = w.isDay; // Sun above the horizon (calcWestern)
    const out = [];
    for (const r of w.rows) {
      if (!(r.body in EXALT) && DOMICILE.indexOf(r.body) < 0) continue;
      const sign = Math.floor(r.lon / 30);
      const d = [];
      if (DOMICILE[sign] === r.body) d.push("domicile");
      if (EXALT[r.body] === sign) d.push("exaltation");
      if (DOMICILE[(sign + 6) % 12] === r.body) d.push("detriment");
      if (EXALT[r.body] === (sign + 6) % 12) d.push("fall");
      const t = TRIP[ELEM[sign % 4]];
      if ((isDay ? t[0] : t[1]) === r.body) d.push("triplicity");
      else if (t[2] === r.body) d.push("triplicity (part.)");
      const bl = boundLord(r.lon), fl = faceLord(r.lon);
      if (bl === r.body) d.push("own bound");
      if (fl === r.body) d.push("own face");
      const diurnalP = ["Sun","Jupiter","Saturn"].includes(r.body);
      const nocturnalP = ["Moon","Venus","Mars"].includes(r.body);
      let sect = "";
      if (diurnalP) sect = isDay ? "of sect" : "out of sect";
      if (nocturnalP) sect = isDay ? "out of sect" : "of sect";
      out.push({ body: r.body, dig: d.join(", ") || "peregrine", sect, bound: bl, face: fl });
    }
    return { isDay, out };
  }
/* ---- natal aspects: Ptolemaic, traditional orbs, applying/separating ----
   Each planet carries its own orb; two planets are in aspect when the distance
   from exact is within the mean of their two orbs (the sum of the moieties).
   Angles take half the planet's orb and get no applying/separating tag (they
   move by the day's rotation, not along the zodiac). Outer×outer is skipped. */
  const ORB = { Sun: 15, Moon: 12, Mercury: 7, Venus: 7, Mars: 8, Jupiter: 9, Saturn: 9, Uranus: 5, Neptune: 5, Pluto: 5 };
  function natalAspects(rows, asc, mc) {
    const ASPS = [[0, "conjunct"], [60, "sextile"], [90, "square"], [120, "trine"], [180, "opposite"]];
    const OUT = ["Uranus", "Neptune", "Pluto"], sepOf = (a, b) => Math.abs(((a - b + 540) % 360) - 180), res = [];
    const pts = rows.concat([{ body: "Asc", lon: asc, angle: true }, { body: "MC", lon: mc, angle: true }]);
    for (let i = 0; i < pts.length; i++) for (let k = i + 1; k < pts.length; k++) {
      const a = pts[i], b = pts[k];
      if ((a.angle && b.angle) || (OUT.includes(a.body) && OUT.includes(b.body))) continue;
      const allow = a.angle ? ORB[b.body] / 2 : b.angle ? ORB[a.body] / 2 : (ORB[a.body] + ORB[b.body]) / 2;
      const s = sepOf(a.lon, b.lon);
      for (const [ang, name] of ASPS) {
        const o = Math.abs(s - ang); if (o > allow) continue;
        let motion = "";
        /* direction of the orb's change right now, from each body's speed (same rule as chart.js) */
        if (!a.angle && !b.angle) {
          const w = (x) => ((x + 540) % 360) - 180, rel = w(a.lon - b.lon);
          const dOrb = Math.sign(rel) * (w(a.lon2 - a.lon) - w(b.lon2 - b.lon)) * Math.sign(s - ang);
          motion = dOrb < 0 ? "applying" : "separating";
        }
        const signGap = (Math.floor(b.lon / 30) - Math.floor(a.lon / 30) + 12) % 12;
        const inSign = [ang / 30, 12 - ang / 30].includes(signGap) || (ang === 0 && signGap === 0);
        res.push({ a: a.body, b: b.body, name, orb: o, allow, motion, outOfSign: !inSign });
        break;
      }
    }
    return res.sort((x, y) => x.orb - y.orb);
  }
  /* ---- traditional extras: solar phase, Hermetic lots, planetary day/hour, prenatal syzygy, Behenian stars ----
     Solar phase: cazimi within 17′ of the Sun, combust within 8°30′, under the beams within 15°;
     oriental = rises before the Sun. Lots follow Paulus (reversed by night). Planetary hours are
     unequal hours from true sunrise/sunset at the birthplace. Stars and the Arabic mansion come
     from extras.js (stars computed for the date, 1° orb). Returns text lines. */
  function tradExtras(A, o) {
    const L = [], n360 = (x) => ((x % 360) + 360) % 360, sepOf = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
    const lon = {}; for (const r of o.rows) lon[r.body] = r.lon;
    const dmo = (x) => `${Math.floor(x)}\u00B0${String(Math.floor((x % 1) * 60 + 1e-9)).padStart(2, "0")}\u2032`;
    /* solar phase */
    const ph = [];
    for (const b of ["Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn"]) {
      const e = sepOf(lon[b], lon.Sun);
      const tag = e <= 17 / 60 ? "CAZIMI" : e <= 8.5 ? "combust" : e <= 15 ? "under the beams" : "free of the beams";
      const side = b === "Moon" ? (n360(lon.Moon - lon.Sun) < 180 ? "waxing" : "waning") : (n360(lon.Sun - lon[b]) < 180 ? "oriental" : "occidental");
      ph.push(`${b} ${tag}, ${side} (${dmo(e)} from Sun)`);
    }
    L.push("Solar phase: " + ph.join("; "));
    /* Hermetic lots (Paulus) */
    const lot = (plus, minus) => n360(o.isDay ? o.asc + plus - minus : o.asc + minus - plus);
    const lots = [["Eros", lot(lon.Venus, o.spirit)], ["Necessity", lot(o.fortune, lon.Mercury)], ["Courage", lot(o.fortune, lon.Mars)],
                  ["Victory", lot(lon.Jupiter, o.spirit)], ["Nemesis", lot(o.fortune, lon.Saturn)]];
    L.push("Hermetic lots (Paulus): " + lots.map(([n, x]) => `${n} ${o.fmt(x)}`).join(" \u00B7 "));
    /* planetary day and hour */
    try {
      const obs = new A.Observer(o.lat, o.lon, 0), DAY = 864e5, t = o.ut.getTime();
      const rise = A.SearchRiseSet(A.Body.Sun, obs, +1, o.ut, -2).date;   /* last sunrise at or before birth (same rule as chart.js) */
      const set = A.SearchRiseSet(A.Body.Sun, obs, -1, rise, 2).date;
      let idx, len;
      if (t < set.getTime()) { len = (set - rise) / 12; idx = Math.floor((t - rise) / len); }
      else { const next = A.SearchRiseSet(A.Body.Sun, obs, +1, set, 2).date; len = (next - set) / 12; idx = 12 + Math.floor((t - set) / len); }
      if (!(len > 0) || !(idx >= 0 && idx < 24)) throw new Error("no sunrise/sunset bracketing the birth");
      const wd = new Date(rise.getTime() + o.clockoff * 3600e3).getUTCDay();
      const DAYR = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn"], CH = ["Saturn", "Jupiter", "Mars", "Sun", "Venus", "Mercury", "Moon"];
      if (!(idx >= 0 && idx < 24)) throw new Error("no sunrise before birth within a day");
      const hourR = CH[(CH.indexOf(DAYR[wd]) + idx) % 7];
      L.push(`Planetary day: ${DAYR[wd]} \u00B7 planetary hour: ${hourR} (${idx < 12 ? "day" : "night"} hour ${(idx % 12) + 1} of 12, each ${Math.round(len / 60000)} min; day counted from sunrise)`);
    } catch (e) { L.push("Planetary hour: unavailable at this latitude/date (no sunrise or sunset)"); }
    /* prenatal syzygy */
    try {
      const phase = A.MoonPhase(o.ut), isNew = phase < 180, back = (isNew ? phase : phase - 180) / 12.19 + 1.5;
      const syz = A.SearchMoonPhase(isNew ? 0 : 180, new Date(o.ut.getTime() - back * 864e5), 4).date;
      const ml = A.EclipticGeoMoon(syz).lon;
      L.push(`Prenatal syzygy: ${isNew ? "New Moon (conjunction)" : "Full Moon (opposition)"} with the Moon at ${o.fmt(ml)}, ${((o.ut - syz) / 864e5).toFixed(1)} days before birth`);
    } catch (e) { /* search failed: omit the line */ }
    /* Behenian stars and the Arabic mansion of the Moon (extras.js) */
    L.push(...window.SeidanExtras.behenian(A, { ut: o.ut, pts: o.rows.map(r => [r.body, r.lon]).concat([["Asc", o.asc], ["MC", o.mc]]) }));
    L.push(...window.SeidanExtras.mansionLine(lon.Moon));
    return L;
  }
  function lotsAndProfection(w, birthDateStr) {
    const sun = bodyLonCache.Sun, moon = bodyLonCache.Moon;
    const isDay = w.isDay;
    const fortune = ((isDay ? w.asc + moon - sun : w.asc + sun - moon) % 360 + 360) % 360;
    const spirit = ((isDay ? w.asc + sun - moon : w.asc + moon - sun) % 360 + 360) % 360;
    /* birthday from the date string, not new Date("YYYY-MM-DD") (that is UTC midnight, the
       previous local day west of Greenwich, which made the age tick a day early) */
    const [by, bm, bdd] = birthDateStr.split("-").map(Number), A = asOfYMD();
    let age = A.y - by;
    if (A.m < bm || (A.m === bm && A.d < bdd)) age--;
    const unborn = age < 0;                       /* born after the as-of date: the first year's sign, no negative age */
    if (unborn) age = 0;
    const profSign = ((Math.floor(w.asc / 30) + age) % 12 + 12) % 12;
    return { fortune, spirit, age, unborn, profSign, lord: DOMICILE[profSign] };
  }

  let lastW = null, lastTransits = null;
  function calcTransits(dateStr, w) {
    const td = new Date(dateStr + "T12:00:00Z");
    const rows = [];
    for (const b of ["Sun","Moon","Mercury","Venus","Mars","Jupiter","Saturn","Uranus","Neptune","Pluto"]) {
      rows.push({ body: b, lon: bodyLon(b, td) });
    }
    const hits = [];
    const ASP = [[0, "conj"], [60, "sext"], [90, "square"], [120, "trine"], [180, "opp"]];
    for (const t of rows) for (const n of w.rows) {
      const d = Math.abs(((t.lon - n.lon + 540) % 360) - 180);
      for (const [ang, name] of ASP) {
        const orb = Math.abs(d - ang);
        if (orb <= 3) hits.push({ t: t.body, n: n.body, name, orb });
      }
    }
    hits.sort((a, b) => a.orb - b.orb);
    return { rows, hits, dateStr };
  }
  function renderTransits(tr) {
    let html = `<p class="bazimeta">Transits ${tr.dateStr} (12:00 UT — Moon can be ±6° across the day):</p>`;
    if (!tr.hits.length) html += `<p class="bazimeta">No aspects within 3° orb.</p>`;
    else {
      html += `<table><thead><tr><th>Transit</th><th>Aspect</th><th>Natal</th><th class="num">Orb</th></tr></thead><tbody>`;
      for (const h of tr.hits) {
        const tm = Math.round(h.orb * 60), om = Math.floor(tm / 60), os = tm % 60;
        html += `<tr><td>${h.t} ${fmtLon(tr.rows.find(r=>r.body===h.t).lon)}</td><td>${h.name}</td><td>${h.n}</td><td class="num">${om}°${String(os).padStart(2,"0")}′</td></tr>`;
      }
      html += "</tbody></table>";
    }
    $("transitOut").innerHTML = html;
  }

  /* ---------- timing: firdaria, progressions, solar arc ---------- */
  /* firdaria come from extras.js (shared with the CLI); the two selects under the timing block pick the conventions */
  const NODE_NAME = { NNode: "North Node", SNode: "South Node" };
  function firdOpt() { return { subs: $("firdSubs").value === "equal" ? "equal" : "proportional", nodes: $("firdNodes").value === "end" ? "end" : "middle" }; }
  function firdaria(isDay, ageY) {
    const f = window.SeidanExtras.firdariaAt(isDay, ageY, firdOpt());
    return { major: NODE_NAME[f.major] || f.major, mStart: f.mStart, mEnd: f.mEnd, sub: f.sub, subEnd: f.subEnd, cycles: f.cycles,
             label: window.SeidanExtras.firdariaLabel(isDay, firdOpt()).replace("\u00D7yrs/70", "\u00D7years/70") };
  }
  function timingCalc(p, w) {
    const bd = utDate(p), now = asOf();
    const ageY = (now - bd) / (365.2422 * 864e5);
    const sunLon = bodyLonCache.Sun;
    const isDay = w.isDay;
    if (ageY < 0) return { ageY, unborn: true };   /* born after the as-of date: nothing to direct yet */
    const f = firdaria(isDay, ageY);
    const progDate = new Date(bd.getTime() + ageY * 864e5);
    const bodies = ["Sun","Moon","Mercury","Venus","Mars","Jupiter","Saturn"];
    const prog = bodies.map(b => ({ body: b, lon: bodyLon(b, progDate) }));
    const arc = ((prog[0].lon - sunLon) % 360 + 360) % 360;
    const E = window.SeidanExtras;
    const sa = w.rows.map(r => ({ body: r.body, lon: (r.lon + arc) % 360 })).concat(E.directedAngles({ asc: w.asc, mc: w.mc, arc }));   /* the angles are directed too */
    /* progressed angles: solar-arc MC with the Ascendant rising under it, then Naibod in RA as the alternative */
    const pAngles = E.progressedAngleRows({ mc: w.mc, ramc: w.ramc, lat: w.lat, eps: w.epsDeg, arc, years: ageY });
    const ASP = [[0,"conj"],[60,"sext"],[90,"square"],[120,"trine"],[180,"opp"]];
    const hits = [];
    const scanHits = (movers, tag) => {
      for (const t of movers) for (const n of w.rows.concat([{body:"Asc",lon:w.asc},{body:"MC",lon:w.mc}])) {
        const dd = Math.abs(((t.lon - n.lon + 540) % 360) - 180);
        for (const [ang, nm] of ASP) if (Math.abs(dd - ang) <= 1)
          hits.push({ tag, t: t.body, nm, n: n.body, orb: Math.abs(dd - ang) });
      }
    };
    scanHits(prog, "prog"); scanHits(sa, "SA");
    hits.sort((x, y) => x.orb - y.orb);
    return { ageY, f, prog, pAngles, arc, hits };
  }
  function fmtAge(y0, birth) {
    const d = new Date(birth.getTime() + y0 * 365.2422 * 864e5);
    return `${d.getUTCFullYear()}.${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  }
  function renderTiming(p, w) {
    const t = timingCalc(p, w);
    const bd = utDate(p);
    let h = t.unborn ? `<p class="bazimeta">Firdaria, progressions, solar arc: ${unbornNote()} \u2014 nothing in effect.</p>` : "";
    if (!t.unborn) {
    h = `<p class="bazimeta">Firdaria: ${t.f.major}` +
      (t.f.sub ? ` / ${t.f.sub} (sub until ${fmtAge(t.f.subEnd, bd)})` : " (node period, no subs)") +
      ` — major ${fmtAge(t.f.mStart, bd)} to ${fmtAge(t.f.mEnd, bd)}. ` +
      `Convention: ${t.f.label}.\n` +
      `Secondary progressions (${asOfLabel()}, day-for-year) — solar arc ${t.arc.toFixed(2)}\u00B0:</p>`;
    h += `<table><thead><tr><th>Progressed</th><th>Position</th></tr></thead><tbody>`;
    for (const pr of t.prog) h += `<tr><td>p${pr.body}</td><td>${fmtLon(pr.lon)}</td></tr>`;
    for (const r of t.pAngles) h += `<tr><td>${r.label}</td><td>${fmtLon(r.lon)} <span style="color:var(--ink-faded)">${r.note}</span></td></tr>`;
    h += `</tbody></table>`;
    if (t.hits.length) {
      h += `<table><thead><tr><th>Directed</th><th>Aspect</th><th>Natal</th><th class="num">Orb</th></tr></thead><tbody>`;
      for (const x of t.hits) h += `<tr><td>${x.tag} ${x.t}</td><td>${x.nm}</td><td>${x.n}</td><td class="num">${x.orb.toFixed(2)}\u00B0</td></tr>`;
      h += `</tbody></table>`;
    } else h += `<p class="bazimeta">No progressed/SA hits within 1\u00B0.</p>`;
    }
    $("timingOut").innerHTML = h;
    try {
      const E = window.SeidanExtras, dg = dignities(w), lp = lotsAndProfection(w, p.date), as = asOf();
      $("timingExtra").textContent = [
        ...E.zodiacalReleasing({ fortune: lp.fortune, spirit: lp.spirit, ut: bd, asof: as }), "",
        ...E.profections({ asc: w.asc, birth: p.date, asof: as }), "",
        ...E.solarReturn(window.Astronomy, { rows: w.rows, asc: w.asc, ut: bd, year: as.getUTCFullYear(), lat: p.lat, lon: p.lon, birth: p.date, asof: as }),
      ].join("\n");
    } catch (err) { $("timingExtra").textContent = ""; }
  }
  /* ---------- wheel ---------- */
  const SIGN_GLYPHS = ["\u2648","\u2649","\u264A","\u264B","\u264C","\u264D","\u264E","\u264F","\u2650","\u2651","\u2652","\u2653"];
  const PLANET_GLYPHS = { Sun:"\u2609", Moon:"\u263D", Mercury:"\u263F", Venus:"\u2640",
    Mars:"\u2642", Jupiter:"\u2643", Saturn:"\u2644", Uranus:"\u2645",
    Neptune:"\u2646", Pluto:"\u2647" };
  const VS = "\uFE0E"; // force text-style glyphs, not emoji
  function renderWheel(w, transits) {
    const C = 200, pt = (L, r) => {
      const t = (180 - (L - w.asc)) * D2R;
      return [C + r * Math.cos(t), C + r * Math.sin(t)];
    };
    let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-26 -26 452 452" role="img" aria-label="Natal chart wheel">`;
    s += `<circle cx="200" cy="200" r="190" fill="none" stroke="var(--ink)" stroke-width="1.5"/>`;
    s += `<circle cx="200" cy="200" r="164" fill="none" stroke="var(--ink)" stroke-width="1"/>`;
    s += `<circle cx="200" cy="200" r="70" fill="none" stroke="var(--rule)" stroke-width="1"/>`;
    for (let i = 0; i < 12; i++) {
      const [x1, y1] = pt(i * 30, 164), [x2, y2] = pt(i * 30, 190);
      s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="var(--ink-faded)" stroke-width="1"/>`;
      const [gx, gy] = pt(i * 30 + 15, 177);
      s += `<text x="${gx}" y="${gy}" font-size="15" text-anchor="middle" dominant-baseline="central" fill="var(--ink)">${SIGN_GLYPHS[i]}${VS}</text>`;
    }
    const spokes = w.cusps || w.porphyry;         /* Placidus, or Porphyry where Placidus is undefined */
    if (spokes) {
      for (let h = 1; h <= 12; h++) {
        const angle = h === 1 || h === 4 || h === 7 || h === 10;
        const [x1, y1] = pt(spokes[h], 70), [x2, y2] = pt(spokes[h], 164);
        s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${angle ? "var(--ink)" : "var(--rule)"}" stroke-width="${angle ? 2 : 1}"/>`;
        const mid = spokes[h] + (((spokes[h === 12 ? 1 : h + 1] - spokes[h] + 360) % 360) / 2);
        const [nx, ny] = pt(mid, 82);
        s += `<text x="${nx}" y="${ny}" font-size="9" text-anchor="middle" dominant-baseline="central" fill="var(--ink-faded)">${h}</text>`;
      }
      const [ax, ay] = pt(w.asc, 197);
      s += `<text x="${ax}" y="${ay}" font-size="9" text-anchor="middle" dominant-baseline="central" fill="var(--ink)">Asc</text>`;
    } else {
      /* Placidus undefined (polar circle): whole-sign fallback. The sign boundaries on the outer ring
         are the house boundaries, so only the house numbers and the Ascendant mark are drawn. */
      const a0 = Math.floor(w.asc / 30) * 30;
      for (let h = 1; h <= 12; h++) {
        const [nx, ny] = pt(a0 + (h - 1) * 30 + 15, 82);
        s += `<text x="${nx}" y="${ny}" font-size="9" text-anchor="middle" dominant-baseline="central" fill="var(--ink-faded)">${h}</text>`;
      }
      const [ax, ay] = pt(w.asc, 197);
      s += `<text x="${ax}" y="${ay}" font-size="9" text-anchor="middle" dominant-baseline="central" fill="var(--ink)">Asc</text>`;
    }
    // aspect lines (to exact positions on inner circle)
    const ASPECTS = [[60, 4, "var(--thread)"], [90, 7, "var(--seal)"], [120, 7, "var(--thread)"], [180, 7, "var(--seal)"]];
    for (let i = 0; i < w.rows.length; i++) for (let j = i + 1; j < w.rows.length; j++) {
      const d = Math.abs(((w.rows[i].lon - w.rows[j].lon + 540) % 360) - 180);
      for (const [ang, orb, col] of ASPECTS) {
        if (Math.abs(d - ang) <= orb) {
          const [x1, y1] = pt(w.rows[i].lon, 70), [x2, y2] = pt(w.rows[j].lon, 70);
          s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${col}" stroke-width="1" opacity="0.55"/>`;
        }
      }
    }
    // planets: exact tick + glyph, radial nudge for clusters
    const sorted = [...w.rows].sort((a, b) => a.lon - b.lon);
    let lastLon = -99, level = 0;
    for (const r of sorted) {
      if (((r.lon - lastLon + 360) % 360) < 9) level = (level + 1) % 3; else level = 0;
      lastLon = r.lon;
      const [tx1, ty1] = pt(r.lon, 158), [tx2, ty2] = pt(r.lon, 164);
      s += `<line x1="${tx1}" y1="${ty1}" x2="${tx2}" y2="${ty2}" stroke="var(--seal)" stroke-width="1.5"/>`;
      const [gx, gy] = pt(r.lon, 140 - level * 18);
      s += `<text x="${gx}" y="${gy}" font-size="16" text-anchor="middle" dominant-baseline="central" fill="var(--ink)">${PLANET_GLYPHS[r.body]}${VS}</text>`;
      if (r.rx) s += `<text x="${gx + 9}" y="${gy + 7}" font-size="7" fill="var(--seal)">R</text>`;
    }
    if (transits) {
      for (const t of transits.rows) {
        const [x1, y1] = pt(t.lon, 190), [x2, y2] = pt(t.lon, 196);
        s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="var(--thread)" stroke-width="1.5"/>`;
        const [gx, gy] = pt(t.lon, 208);
        s += `<text x="${gx}" y="${gy}" font-size="13" text-anchor="middle" dominant-baseline="central" fill="var(--thread)">${PLANET_GLYPHS[t.body]}${VS}</text>`;
      }
    }
    s += `</svg>`;
    $("wheel").innerHTML = s;
  }

  /* ---------- BaZi ---------- */
  const GROUP = { "申":"szc","子":"szc","辰":"szc","寅":"ywx","午":"ywx","戌":"ywx",
                  "巳":"syc","酉":"syc","丑":"syc","亥":"hmw","卯":"hmw","未":"hmw" };
  const TAOHUA = { szc:"酉", ywx:"卯", syc:"午", hmw:"子" };
  const YIMA   = { szc:"寅", ywx:"申", syc:"亥", hmw:"巳" };
  const HUAGAI = { szc:"辰", ywx:"戌", syc:"丑", hmw:"未" };
  const JIANGX = { szc:"子", ywx:"午", syc:"酉", hmw:"卯" };
  const TIANYI = { "甲":"丑未","戊":"丑未","庚":"丑未","乙":"子申","己":"子申",
                   "丙":"亥酉","丁":"亥酉","壬":"卯巳","癸":"卯巳","辛":"午寅" };
  const WENCHANG = { "甲":"巳","乙":"午","丙":"申","丁":"酉","戊":"申","己":"酉","庚":"亥","辛":"子","壬":"寅","癸":"卯" };
  const YANGREN = { "甲":"卯","丙":"午","戊":"午","庚":"酉","壬":"子" };
  const HONGLUAN = { "子":"卯","丑":"寅","寅":"丑","卯":"子","辰":"亥","巳":"戌","午":"酉","未":"申","申":"未","酉":"午","戌":"巳","亥":"辰" };
  const BR = "子丑寅卯辰巳午未申酉戌亥";
  function shenSha(pillars, dayStem, yearStem, xunKong) {
    const slots = [["年", pillars[0].gz[1]], ["月", pillars[1].gz[1]], ["日", pillars[2].gz[1]], ["時", pillars[3].gz[1]]];
    const yearBr = slots[0][1], dayBr = slots[2][1];
    const found = [];
    const scan = (star, targets, srcLabel) => {
      for (const [pos, br] of slots)
        if (targets.includes(br)) found.push(`${g(star)}@${g(pos)}(${g(br)})${srcLabel.replace(/[^()]+/, (m) => g(m))}`);
    };
    for (const [src, br, tag] of [["年", yearBr, "从年"], ["日", dayBr, "从日"]]) {
      const g = GROUP[br];
      scan("桃花", TAOHUA[g], tag); scan("驛馬", YIMA[g], tag);
      scan("華蓋", HUAGAI[g], tag); scan("將星", JIANGX[g], tag);
    }
    scan("天乙貴人", TIANYI[dayStem] || "", "(日干)");
    if (yearStem !== dayStem) scan("天乙貴人", TIANYI[yearStem] || "", "(年干)");
    scan("文昌", WENCHANG[dayStem] || "", "");
    if (YANGREN[dayStem]) scan("羊刃", YANGREN[dayStem], "");
    scan("紅鸞", HONGLUAN[yearBr], "");
    scan("天喜", BR[(BR.indexOf(HONGLUAN[yearBr]) + 6) % 12], "");
    scan("空亡", xunKong, "");
    return [...new Set(found)];
  }

  function calcBazi(p) {
    const t = chineseTime(p);
    /* year/month from the birth instant, day/hour from the chart clock: 節 compared in one clock (extras.js baziLunar) */
    const utMs = utDate(p).getTime();
    const lunar = window.SeidanExtras.baziLunar({ Solar: window.Solar }, t, utMs);
    const ec = lunar.getEightChar();
    const yun = ec.getYun(p.gender === "male" ? 1 : 0);
    const dm = ec.getDay()[0];
    /* "current" by the pillar's real start date (birth + start offset, then every ten years; extras.js luckPillars), not from 1 January of its start year */
    const unborn = isUnborn(p), A0 = asOfYMD(), nowYmd = `${A0.y}-${String(A0.m).padStart(2, "0")}-${String(A0.d).padStart(2, "0")}`;
    const luckArr = window.SeidanExtras.luckPillars(yun).slice(0, 9).map(({ pillar: x, start, end }) => ({
      gz: x.getGanZhi(), age: x.getStartAge(), year: x.getStartYear(), start,
      god: window.LunarUtil.SHI_SHEN[dm + x.getGanZhi()[0]] || "",
      current: !unborn && nowYmd >= start && nowYmd < end,
    }));
    const pillarsTmp = [
      { gz: ec.getYear() }, { gz: ec.getMonth() }, { gz: ec.getDay() }, { gz: ec.getTime() }];
    const stars = shenSha(pillarsTmp, dm, ec.getYear()[0], lunar.getDayXunKong());
    const xk = lunar.getDayXunKong();
    const voidLuck = luckArr.filter(l => xk.includes(l.gz[1])).map(l => `${l.gz}@${l.age}`);
    let extras = [];
    try { extras = window.SeidanExtras.baziExtras({ Solar: window.Solar, Lunar: window.Lunar, LunarUtil: window.LunarUtil },
      { ct: t, utMs, gender: p.gender, asof: asOf(), rel: window.SeidanSynastry, gl: glMark }); } catch (err) { /* optional layer */ }
    return {
      extras, luckArr, stars, xk, voidLuck,
      luckDir: yun.isForward() ? "forward" : "backward",
      timeUsed: `${t.hh}:${String(t.mm).padStart(2, "0")}` + (p.solartime ? " true solar" : " standard"),
      pillars: [
        { role: "Year 年", gz: ec.getYear(), hide: ec.getYearHideGan(), god: ec.getYearShiShenGan(), zgods: ec.getYearShiShenZhi() },
        { role: "Month 月", gz: ec.getMonth(), hide: ec.getMonthHideGan(), god: ec.getMonthShiShenGan(), zgods: ec.getMonthShiShenZhi() },
        { role: "Day 日", gz: ec.getDay(), hide: ec.getDayHideGan(), dm: true, god: "日主", zgods: ec.getDayShiShenZhi() },
        { role: "Hour 時", gz: ec.getTime(), hide: ec.getTimeHideGan(), god: ec.getTimeShiShenGan(), zgods: ec.getTimeShiShenZhi() },
      ],
      today: (function(){ const A = asOfYMD(), n = window.Solar.fromYmdHms(A.y, A.m, A.d, 12, 0, 0).getLunar();
        return `${n.getYearInGanZhiByLiChun()} ${n.getMonthInGanZhi()} ${n.getDayInGanZhi()}`; })(),   /* year turns at 立春, like the month */
      lunarStr: lunar.toString(), lunarEn: window.SeidanExtras.lunarDateGloss(lunar.getYear(), lunar.getMonth(), lunar.getDay(), lunar.getMonth() < 0),
    };
  }
  function renderBazi(b) {
    const out = $("pillarsOut");
    out.innerHTML = "";
    for (const pl of b.pillars) {
      const div = document.createElement("div");
      div.className = "pillar" + (pl.dm ? " daymaster" : "");
      div.innerHTML = `<div class="role">${pl.role}</div>` +
        `<div class="god">${g(pl.god)}</div>` +
        `<div class="gan">${g(pl.gz[0])}</div><div class="zhi">${g(pl.gz[1])}</div>` +
        `<div class="hide">${g("藏")} ${pl.hide.map((hg, i) => `<span class="hs">${g(hg)}·${g(pl.zgods[i])}</span>`).join(" ")}</div>`;
      out.appendChild(div);
    }
    const lk = $("luckOut");
    lk.innerHTML = `<p class="bazimeta">Luck pillars 大運 (${b.luckDir}):</p>`;
    const row = document.createElement("div");
    row.className = "luckrow";
    for (const l of b.luckArr) {
      const div = document.createElement("div");
      div.className = "pillar small" + (l.current ? " nowpillar" : "");
      div.title = `starts ${l.start}`;
      div.innerHTML = `<div class="role">${l.age}${g("歲")}<br>${l.year}</div>` +
        `<div class="god">${g(l.god)}</div>` +
        `<div class="gan">${g(l.gz[0])}</div><div class="zhi">${g(l.gz[1])}</div>`;
      row.appendChild(div);
    }
    lk.appendChild(row);
    let ss = `<p class="bazimeta">${g("神煞")}: ${b.stars.length ? b.stars.join("\u2002") : "—"}\n` +
      `${g("空亡")} (day ${g(b.xk)})` + (b.voidLuck.length ? ` — void luck pillars: ${b.voidLuck.map(v => { const [gz, age] = v.split("@"); return `${g(gz)}@${age}`; }).join(", ")}` : "") + `</p>`;
    lk.insertAdjacentHTML("beforeend", ss);
    $("baziExtra").innerHTML = (b.extras || []).map(glossHtml).join("\n");
    $("baziMeta").innerHTML =
      `Lunar date: ${gx(b.lunarStr, b.lunarEn)}. Day master in red. Hour from ${b.timeUsed} time.\n` +
      `Pillars ${asOfLabel()}: ${b.today.split(" ").map(g).join(" ")}\n` +
      `${g("神煞")} conventions: ${g("天乙")} uses ${g("甲戊庚")}→${g("丑未")}; group stars checked from year and day branch.`;
  }

  /* ---------- ZWDS ---------- */
  const GRID = { "巳": [1, 1], "午": [2, 1], "未": [3, 1], "申": [4, 1],
                 "辰": [1, 2], "酉": [4, 2], "卯": [1, 3], "戌": [4, 3],
                 "寅": [1, 4], "丑": [2, 4], "子": [3, 4], "亥": [4, 4] };
  function timeIndex(hh) { return hh === 23 ? 12 : Math.floor((hh + 1) / 2); }
  function calcZwds(p) {
    const t = chineseTime(p);
    const dateStr = `${t.y}-${t.m}-${t.d}`;
    return window.iztro.astro.bySolar(dateStr, timeIndex(t.hh), p.gender, true, "zh-CN");
  }
  let zwDetail = localStorage.getItem("calculador.zwdetail") === "on";
  function renderZwds(chart, p) {
    $("zwDetailBtn").textContent = `Detail: ${zwDetail ? "on (minor stars, 12 phases, decade ages)" : "off"}`;
    const out = $("zwOut");
    out.innerHTML = "";
    for (const pal of chart.palaces) {
      const cell = document.createElement("div");
      const pos = GRID[pal.earthlyBranch];
      cell.className = "palace" + (pal.name === "命宫" ? " ming" : "") + (pal.isBodyPalace ? " shen" : "");
      cell.style.gridColumn = pos[0];
      cell.style.gridRow = pos[1];
      const majors = pal.majorStars.map(s =>
        g(s.name) + (s.brightness ? `(${g(s.brightness)})` : "") + (s.mutagen ? `·${g(s.mutagen)}` : "")).join(" ");
      const minors = pal.minorStars.map(s => g(s.name) + (s.mutagen ? `·${g(s.mutagen)}` : "")).join(" ");   /* 左辅 右弼 文昌 文曲 carry 科/忌 too */
      cell.innerHTML = `<div class="pname">${g(pal.name)}${pal.isBodyPalace ? ` <span class="shenbadge" title="Body palace 身宫">${g("身")}</span>` : ""}</div>` +
        `<div class="major">${majors || "—"}</div>` +
        `<div class="minor">${minors}</div>` +
        (zwDetail ? `<div class="adj">${pal.adjectiveStars.map(s => `<span class="as">${g(s.name)}</span>`).join(" ") || "\u2014"}` +
                    `<span class="cyc">${gx("\u9577\u751F", "stage")}: ${g(pal.changsheng12)}</span><span class="cyc">${gx("\u535A\u58EB", "spirit")}: ${g(pal.boshi12)}</span></div>` : "") +
        `<div class="pfoot">${zwDetail ? `<div class="decade">${pal.decadal.range[0]}\u2013${pal.decadal.range[1]}</div>` : ""}<div class="pbranch">${g(pal.heavenlyStem + pal.earthlyBranch)}</div></div>`;
      out.appendChild(cell);
    }
    /* flying transformations for the as-of date (same layers as the CLI's --fly) */
    try {
      const A = asOfYMD(), ds = `${A.y}-${A.m}-${A.d}`, h = chart.horoscope(ds);
      const beforeBirth = `${A.y}-${String(A.m).padStart(2, "0")}-${String(A.d).padStart(2, "0")}` < p.date;   /* as in the CLI: no 大限 runs before birth */
      let fh = `<p class="bazimeta">Flying \u56DB\u5316 ${asOfLabel()} (order: ${g("\u7984")} \u00B7 ${g("\u6743")} \u00B7 ${g("\u79D1")} \u00B7 ${g("\u5FCC")}); the Life palace of each layer falls on the natal palace shown.</p>` +
        `<table><thead><tr><th>Layer</th><th>Stem-branch</th><th>Four transformations</th><th>Life palace on natal</th></tr></thead><tbody>`;
      for (const [label, sc] of [["Decade \u5927\u9650", h.decadal], ["Year \u6D41\u5E74", h.yearly], ["Month \u6D41\u6708", h.monthly], ["Day \u6D41\u65E5", h.daily]])
        fh += (sc && sc.index >= 0 && chart.palaces[sc.index] && Array.isArray(sc.mutagen) && !(beforeBirth && sc === h.decadal))
          ? `<tr><td>${label}</td><td>${g(sc.heavenlyStem + sc.earthlyBranch)}</td><td>${sc.mutagen.map(x => g(x)).join(" \u00B7 ")}</td><td>${g(chart.palaces[sc.index].name)}</td></tr>`
          : `<tr><td>${label}</td><td colspan="3">none in effect on this date</td></tr>`;   /* before birth, or past the last 大限 */
      $("zwFlyOut").innerHTML = fh + "</tbody></table>";
    } catch (err) { $("zwFlyOut").innerHTML = ""; }
    const center = document.createElement("div");
    center.className = "zwcenter";
    center.innerHTML = `<div class="who">${esc(p.name || "—")}</div>` +
      `<div class="bureau">${g(chart.fiveElementsClass)}</div>` +
      `<div class="meta">${(function () { const ld = chart.rawDates && chart.rawDates.lunarDate; return ld ? gx(chart.lunarDate, window.SeidanExtras.lunarDateGloss(ld.lunarYear, ld.lunarMonth, ld.lunarDay, ld.isLeap)) : chart.lunarDate; })()}<br>${String(chart.chineseDate).split(" ").map(g).join(" ")}</div>`;
    out.appendChild(center);
  }

  /* ---------- Jyotish (sidereal, Lahiri) ---------- */
  const RASI = ["Mesha","Vrishabha","Mithuna","Karka","Simha","Kanya",
                "Tula","Vrischika","Dhanu","Makara","Kumbha","Meena"];
  const NAKS = ["Ashwini","Bharani","Krittika","Rohini","Mrigashira","Ardra","Punarvasu","Pushya","Ashlesha",
                "Magha","P.Phalguni","U.Phalguni","Hasta","Chitra","Swati","Vishakha","Anuradha","Jyeshtha",
                "Mula","P.Ashadha","U.Ashadha","Shravana","Dhanishta","Shatabhisha","P.Bhadrapada","U.Bhadrapada","Revati"];
  const DASHA = [["Ketu",7],["Venus",20],["Sun",6],["Moon",10],["Mars",7],["Rahu",18],["Jupiter",16],["Saturn",19],["Mercury",17]];
  const GRAHA_AB = { Lagna:"As", Sun:"Su", Moon:"Mo", Mars:"Ma", Mercury:"Me",
                     Jupiter:"Ju", Venus:"Ve", Saturn:"Sa", Rahu:"Ra", Ketu:"Ke" };
  function lahiri(date) {
    return lahiriMean(date) + window.Astronomy.e_tilt(window.Astronomy.MakeTime(date)).dpsi / 3600;   /* true Lahiri (mean + nutation), as Swiss Ephemeris */
  }
  function lahiriMean(date) {
    const t = (date.getTime() / 864e5 + 2440587.5 - 2451545) / 36525;
    return 23.8570924 + (5028.796195 * t + 1.1054348 * t * t) / 3600;
  }
  function meanNode(date) {
    const t = (date.getTime() / 864e5 + 2440587.5 - 2451545) / 36525;
    return ((125.04452 - 1934.136261 * t + 0.0020708 * t * t) % 360 + 360) % 360;
  }
  function fmtSid(L) {
    const s = Math.floor(L / 30), tm = Math.min(Math.round((L - s * 30) * 60), 1799);   /* whole minutes; never 60′, never 30° */
    return `${Math.floor(tm / 60)}°${String(tm % 60).padStart(2, "0")}′ ${RASI[s]}`;
  }
  function nakOf(L) {
    const w = 360 / 27, i = Math.floor(L / w);
    return { i, name: NAKS[i], pada: Math.floor((L % w) / (w / 4)) + 1,
             lord: DASHA[i % 9][0], frac: (L % w) / w };
  }
  const navamsaSign = (L) => Math.floor(L / (10 / 3)) % 12;
  function calcJyotish(p, w) {
    const date = utDate(p), ayan = lahiri(date);
    const sid = (L) => ((L - ayan) % 360 + 360) % 360;
    const lagna = sid(w.asc);
    const rahu = ((meanNode(date) - lahiriMean(date)) % 360 + 360) % 360, ketu = (rahu + 180) % 360;   /* mean node: mean ayanamsa */
    const grahas = [{ body: "Lagna", lon: lagna }];
    for (const b of ["Sun","Moon","Mars","Mercury","Jupiter","Venus","Saturn"]) {
      const r = w.rows.find(x => x.body === b);
      grahas.push({ body: b, lon: sid(r.lon), rx: r.rx });
    }
    grahas.push({ body: "Rahu", lon: rahu, rx: true }, { body: "Ketu", lon: ketu, rx: true });
    const lagnaSign = Math.floor(lagna / 30);
    for (const g2 of grahas) {
      g2.sign = Math.floor(g2.lon / 30);
      g2.house = ((g2.sign - lagnaSign + 12) % 12) + 1;
      g2.nak = nakOf(g2.lon);
      g2.nav = navamsaSign(g2.lon);
    }
    /* vimshottari from Moon's nakshatra */
    const moon = grahas.find(x => x.body === "Moon");
    const YR = 365.25 * 864e5, now = asOf().getTime(), unborn = isUnborn(p);
    const li = moon.nak.i % 9;
    let t0 = date.getTime() - moon.nak.frac * DASHA[li][1] * YR;
    const mds = [];
    for (let k = 0; k < 9; k++) {
      const [lord, yrs] = DASHA[(li + k) % 9], end = t0 + yrs * YR;
      mds.push({ lord, yrs, start: t0, end, idx: (li + k) % 9, current: !unborn && now >= t0 && now < end });
      t0 = end;
    }
    const curMd = mds.find(x => x.current) || mds[0];
    const ads = []; let a0 = curMd.start;
    for (let k = 0; k < 9; k++) {
      const [lord, yrs] = DASHA[(curMd.idx + k) % 9], len = curMd.yrs * yrs / 120 * YR;
      ads.push({ lord, start: a0, end: a0 + len, current: !unborn && now >= a0 && now < a0 + len });
      a0 += len;
    }
    /* graha drishti (sign-based) */
    const DRISHTI = { Mars: [4, 8], Jupiter: [5, 9], Saturn: [3, 10] };
    const asp = [];
    for (const g2 of grahas) {
      if (["Lagna","Rahu","Ketu"].includes(g2.body)) continue;
      const hs = [7, ...(DRISHTI[g2.body] || [])]
        .map(n => ((g2.house - 1 + n - 1) % 12) + 1).sort((a, b) => a - b);
      asp.push({ body: g2.body, house: g2.house, hits: hs });
    }
    const j = { ayan, lagna, lagnaSign, grahas, mds, curMd, ads, asp };
    { const trop = {}; for (const b of ["Sun","Moon","Mars","Mercury","Jupiter","Venus","Saturn"]) trop[b] = w.rows.find(x => x.body === b).lon;
      j.sbIn = { ut: date, lat: p.lat, lon: p.lon, clockoff: p.clockoff, ayan, trop, asc: w.asc, mc: w.mc }; }
    annotateJy(j);
    j.yogas = calcYogas(j);
    /* birth panchanga (sidereal Sun/Moon) */
    const TITHI = ["Pratipad\u0101","Dvit\u012By\u0101","Trit\u012By\u0101","Chaturth\u012B","Pa\u00F1cham\u012B","\u1E62a\u1E63\u1E6Dh\u012B","Saptam\u012B","A\u1E63\u1E6Dam\u012B","Navam\u012B","Da\u015Bam\u012B","Ek\u0101da\u015B\u012B","Dv\u0101da\u015B\u012B","Trayoda\u015B\u012B","Chaturda\u015B\u012B"];
    const NITYA = ["Vi\u1E63kambha","Pr\u012Bti","\u0100yu\u1E63m\u0101n","Saubh\u0101gya","\u015Aobhana","Atiga\u1E47\u1E0Da","Sukarm\u0101","Dh\u1E5Bti","\u015A\u016Bla","Ga\u1E47\u1E0Da","V\u1E5Bddhi","Dhruva","Vy\u0101gh\u0101ta","Har\u1E63a\u1E47a","Vajra","Siddhi","Vyat\u012Bp\u0101ta","Var\u012By\u0101n","Parigha","\u015Aiva","Siddha","S\u0101dhya","\u015Aubha","\u015Aukla","Brahma","Indra","Vaidh\u1E5Bti"];
    const KARM = ["Bava","B\u0101lava","Kaulava","Taitila","Gara","Va\u1E47ija","Vi\u1E63\u1E6Di"];
    const VARA = ["Raviv\u0101ra","Somav\u0101ra","Ma\u1E45galav\u0101ra","Budhav\u0101ra","Guruv\u0101ra","\u015Aukrav\u0101ra","\u015Aaniv\u0101ra"];
    const sunL = j.G.Sun.lon, moonL = j.G.Moon.lon;
    const el = (moonL - sunL + 360) % 360, ti = Math.floor(el / 12);
    const tname = ti === 14 ? "P\u016Br\u1E47im\u0101" : ti === 29 ? "Am\u0101vasy\u0101" : TITHI[ti % 15];
    const k = Math.floor(el / 6);
    j.panch = {
      vara: VARA[new Date(p.date + "T12:00:00Z").getUTCDay()],
      riseVara: (() => {   /* sunrise-based v\u0101ra, kept only when it differs from the civil one (extras.js, same search as shadbala.js) */
        let wd = null; try { wd = window.SeidanExtras.sunriseWeekday(window.Astronomy, date, p.lat, p.lon, p.clockoff); } catch (err) { wd = null; }
        return wd !== null && wd !== undefined && wd !== new Date(p.date + "T12:00:00Z").getUTCDay() ? VARA[wd] : ""; })(),
      tithi: `${ti < 15 ? "\u015Aukla" : "K\u1E5B\u1E63\u1E47a"} ${tname}`,
      ny: NITYA[Math.floor(((sunL + moonL) % 360) / (360 / 27))],
      kar: k === 0 ? "Ki\u1E43stughna" : k >= 57 ? ["\u015Aakuni","Chatu\u1E63pada","N\u0101ga"][k - 57] : KARM[(k - 1) % 7],
    };
    /* sadhe sati (today's transit Saturn vs natal Moon sign) */
    const nowD = asOf();
    const satNow = ((bodyLon("Saturn", nowD) - lahiri(nowD)) % 360 + 360) % 360;
    const sh = ((Math.floor(satNow / 30) - j.G.Moon.sign + 12) % 12) + 1;
    j.unborn = unborn;
    j.sadhe = { satSign: Math.floor(satNow / 30), h: sh,
      phase: sh === 12 ? "ACTIVE \u2014 first (rising) phase" : sh === 1 ? "ACTIVE \u2014 second (peak) phase"
           : sh === 2 ? "ACTIVE \u2014 third (setting) phase" : sh === 4 || sh === 8 ? `dhaiyy\u0101/pano\u1E6Di (Saturn ${sh}th from Moon)` : "not active" };
    return j;
  }

  /* ---- yogas: dignity/combustion annotations + ~27 mechanical detectors ---- */
  const J_EXALT = { Sun:0, Moon:1, Mars:9, Mercury:5, Jupiter:3, Venus:11, Saturn:6 };
  const J_LORD = ["Mars","Venus","Mercury","Moon","Sun","Mercury","Venus","Mars","Jupiter","Saturn","Saturn","Jupiter"];
  const COMBUST_ORB = { Moon:12, Mars:17, Mercury:[14,12], Jupiter:11, Venus:[10,8], Saturn:15 };
  const KENDRA = [1,4,7,10], TRIKONA = [1,5,9], DUSTHANA = [6,8,12], UPACHAYA = [3,6,10,11];
  function annotateJy(j) {
    const G = {}; for (const g2 of j.grahas) G[g2.body] = g2;
    for (const g2 of j.grahas) {
      if (g2.body === "Lagna") continue;
      if (g2.body in J_EXALT) {
        if (g2.sign === J_EXALT[g2.body]) g2.dig = "exalted";
        else if (g2.sign === (J_EXALT[g2.body] + 6) % 12) g2.dig = "debilitated";
        else if (J_LORD[g2.sign] === g2.body) g2.dig = "own";
      }
      const co = COMBUST_ORB[g2.body];
      if (co !== undefined) {
        const orb = Array.isArray(co) ? co[g2.rx ? 1 : 0] : co;
        if (Math.abs(((g2.lon - G.Sun.lon + 540) % 360) - 180) <= orb) g2.combust = true;
      }
    }
    j.waxing = ((G.Moon.lon - G.Sun.lon + 360) % 360) < 180;
    j.mercAfflicted = ["Mars","Saturn","Rahu","Ketu"].some(b => G[b].sign === G.Mercury.sign);
    j.benefics = ["Jupiter","Venus"].concat(j.mercAfflicted ? [] : ["Mercury"]).concat(j.waxing ? ["Moon"] : []);
    j.G = G;
  }
  function calcYogas(j) {
    const G = j.G, lagS = j.lagnaSign, moonS = G.Moon.sign, sunS = G.Sun.sign;
    const P7 = ["Sun","Moon","Mars","Mercury","Jupiter","Venus","Saturn"];
    const P9 = P7.concat(["Rahu","Ketu"]);
    const hf = (ref, s) => ((s - ref + 12) % 12) + 1;
    const Y = [];
    const flag = (g2) => { const f = [];
      if (g2.combust) f.push("combust");
      if (g2.dig === "debilitated") f.push("debilitated");
      return f.length ? ` [${f.join(", ")}]` : ""; };
    const MAHA = { Mars:"Ruchaka", Mercury:"Bhadra", Jupiter:"Ha\u1E43sa", Venus:"M\u0101lavya", Saturn:"\u015Aa\u015Ba" };
    for (const b in MAHA) { const g2 = G[b];
      if ((g2.dig === "own" || g2.dig === "exalted") && KENDRA.includes(g2.house))
        Y.push({ name: MAHA[b], rule: `${b} ${g2.dig} in kendra H${g2.house}${flag(g2)}` }); }
    const jh = hf(moonS, G.Jupiter.sign);
    if (KENDRA.includes(jh))
      Y.push({ name: "Gajakesar\u012B", rule: `Jupiter in kendra (${jh}) from Moon${flag(G.Jupiter)}` });
    const at = (ref, off, pool) => pool.filter(b => G[b].sign === (ref + off) % 12);
    const m2 = at(moonS, 1, P7.filter(b => b !== "Moon" && b !== "Sun"));
    const m12 = at(moonS, 11, P7.filter(b => b !== "Moon" && b !== "Sun"));
    if (m2.length && m12.length) Y.push({ name: "Durudhar\u0101", rule: `${m2.join("+")} 2nd & ${m12.join("+")} 12th from Moon` });
    else if (m2.length) Y.push({ name: "Sunaph\u0101", rule: `${m2.join("+")} in 2nd from Moon` });
    else if (m12.length) Y.push({ name: "Anaph\u0101", rule: `${m12.join("+")} in 12th from Moon` });
    const s2 = at(sunS, 1, P7.filter(b => b !== "Sun" && b !== "Moon"));
    const s12 = at(sunS, 11, P7.filter(b => b !== "Sun" && b !== "Moon"));
    if (s2.length && s12.length) Y.push({ name: "Ubhayachar\u012B", rule: `${s2.join("+")} 2nd & ${s12.join("+")} 12th from Sun` });
    else if (s2.length) Y.push({ name: "Ve\u015Bi", rule: `${s2.join("+")} in 2nd from Sun` });
    else if (s12.length) Y.push({ name: "V\u0101\u015Bi", rule: `${s12.join("+")} in 12th from Sun` });
    if (sunS === G.Mercury.sign)
      Y.push({ name: "Budha-\u0100ditya", rule: `Sun+Mercury in ${RASI[sunS]}${G.Mercury.combust ? " [Mercury combust \u2014 closeness matters]" : ""}` });
    if (moonS === G.Mars.sign) Y.push({ name: "Chandra-Ma\u1E45gala", rule: `Moon+Mars in ${RASI[moonS]}` });
    if (G.Jupiter.sign === G.Rahu.sign)
      Y.push({ name: "Guru-Ch\u0101\u1E47\u1E0D\u0101la", rule: `Jupiter+Rahu in ${RASI[G.Jupiter.sign]} (Ketu variant not checked)`, bad: true });
    for (const [ref, label] of [[lagS, "lagna"], [moonS, "Moon"]]) {
      const occ = P7.filter(b => G[b].sign === (ref + 9) % 12);
      if (occ.length && occ.every(b => j.benefics.includes(b)))
        Y.push({ name: "Amala", rule: `only benefic(s) ${occ.join("+")} in 10th from ${label}` }); }
    const h2 = P9.filter(b => G[b].sign === (lagS + 1) % 12);
    const h12 = P9.filter(b => G[b].sign === (lagS + 11) % 12);
    if (h2.length && h12.length) {
      const all = h2.concat(h12);
      if (all.every(b => j.benefics.includes(b)))
        Y.push({ name: "\u015Aubha Kartari", rule: `lagna hemmed by benefics ${h12.join("+")}(12th) & ${h2.join("+")}(2nd)` });
      else if (all.every(b => !j.benefics.includes(b)))
        Y.push({ name: "P\u0101pa Kartari", rule: `lagna hemmed by malefics ${h12.join("+")}(12th) & ${h2.join("+")}(2nd)`, bad: true,
                 note: "softened if hemming planets are dignified or the hemmed lagna lord is strong" });
    }
    if (["Mercury","Jupiter","Venus"].every(b => [6,7,8].includes(hf(moonS, G[b].sign))))
      Y.push({ name: "Adhi", rule: `Me/Ju/Ve all in 6th\u20138th from Moon` });
    if (j.benefics.length >= 2 && j.benefics.every(b => UPACHAYA.includes(G[b].house)))
      Y.push({ name: "Vasumat\u012B", rule: `all benefics (${j.benefics.join("+")}) in upachayas from lagna (simplified)` });
    /* lordship machinery */
    const lordsOf = {}; for (const b of P7) lordsOf[b] = [];
    for (let h = 1; h <= 12; h++) lordsOf[J_LORD[(lagS + h - 1) % 12]].push(h);
    for (const b of P7) { const l = lordsOf[b];
      if (l.some(h => [4,7,10].includes(h)) && l.some(h => [5,9].includes(h)))
        Y.push({ name: "Yogak\u0101raka", rule: `${b} lords kendra & trikona (H${l.join(", H")})${flag(G[b])}` }); }
    const DR2 = { Mars: [4,8], Jupiter: [5,9], Saturn: [3,10] };
    const aspS = (b, from, to) => { const n = ((to - from + 12) % 12) + 1;
      return n === 7 || (DR2[b] || []).includes(n); };
    const samb = (a, b) => {
      if (G[a].sign === G[b].sign) return "conjunction";
      if (J_LORD[G[a].sign] === b && J_LORD[G[b].sign] === a) return "parivartana";
      if (aspS(a, G[a].sign, G[b].sign) && aspS(b, G[b].sign, G[a].sign)) return "mutual aspect";
      return null; };
    const lordName = (b) => `${b} (L${lordsOf[b].join(",L")})`;
    const seen = new Set();
    const pairYoga = (a, b, nm, bad) => {
      if (a === b) return; const key = (/Dhana/.test(nm) ? "dhana:" : "raja:") + [a, b].sort().join();   /* dedupe within a family only: a pair that forms a Raja yoga can also form a Dhana yoga */
      if (seen.has(key)) return;
      const s = samb(a, b);
      if (s) { seen.add(key);
        Y.push({ name: nm, rule: `${lordName(a)} + ${lordName(b)} ${s}${flag(G[a])}${flag(G[b])}`, bad }); } };
    const L = (h) => J_LORD[(lagS + h - 1) % 12];
    pairYoga(L(9), L(10), "Dharma-Karm\u0101dhipati R\u0101ja");
    for (const a of new Set(KENDRA.map(L))) for (const b of new Set(TRIKONA.map(L))) pairYoga(a, b, "R\u0101ja");
    for (const b of [L(5), L(9), L(1), L(11)]) pairYoga(L(2), b, "Dhana");
    for (const b of [L(5), L(9), L(1)]) pairYoga(L(11), b, "Dhana");
    const VIP = { 6: "Har\u1E63a", 8: "Sarala", 12: "Vimala" };
    for (const h of DUSTHANA) { const lord = L(h), g2 = G[lord], lh = hf(lagS, g2.sign);
      if (DUSTHANA.includes(lh))
        Y.push({ name: `Vipar\u012Bta (${VIP[h]})`, rule: `L${h} ${lord} in dusthana H${lh}` +
          (lordsOf[lord].length > 1 ? ` \u2014 also L${lordsOf[lord].filter(x => x !== h).join(",L")}, which dilutes it per some texts` : "") }); }
    const ex = new Set();
    for (const a of P7) { const D = J_LORD[G[a].sign];
      if (D === a) continue;
      if (J_LORD[G[D].sign] === a) { const key = [a, D].sort().join();
        if (ex.has(key)) continue; ex.add(key);
        const ha = hf(lagS, G[a].sign), hd = hf(lagS, G[D].sign);
        const cls = (DUSTHANA.includes(ha) || DUSTHANA.includes(hd)) ? "Dainya" : (ha === 3 || hd === 3) ? "Khala" : "Mah\u0101";
        Y.push({ name: `${cls} Parivartana`, rule: `${a}(H${ha}) \u21C4 ${D}(H${hd})`, bad: cls !== "Mah\u0101" }); } }
    { const l9 = L(9), g2 = G[l9];
      if ((g2.dig === "own" || g2.dig === "exalted") && (KENDRA.includes(g2.house) || TRIKONA.includes(g2.house)))
        Y.push({ name: "Lak\u1E63m\u012B", rule: `L9 ${l9} ${g2.dig} in H${g2.house} (simplified: lagna-lord strength not scored)` }); }
    for (const b of P7) { const g2 = G[b];
      if (g2.dig !== "debilitated") continue;
      const conds = [], disp = J_LORD[g2.sign];
      const inKen = (x) => KENDRA.includes(hf(lagS, G[x].sign)) || KENDRA.includes(hf(moonS, G[x].sign));
      if (inKen(disp)) conds.push(`dispositor ${disp} in kendra from lagna/Moon`);
      const exalter = Object.keys(J_EXALT).find(e => J_EXALT[e] === g2.sign);
      if (exalter && exalter !== b && inKen(exalter)) conds.push(`${exalter} (exalted in ${RASI[g2.sign]}) in kendra`);
      if (J_LORD[G[disp].sign] === b) conds.push(`exchange with dispositor ${disp}`);
      if (conds.length) Y.push({ name: "N\u012Bcha Bha\u1E45ga", rule: `${b} debilitated in ${RASI[g2.sign]}; ${conds.join("; ")}` });
      else Y.push({ name: "(debilitation)", rule: `${b} debilitated in ${RASI[g2.sign]}, no bha\u1E45ga condition met`, bad: true }); }
    { const r = G.Rahu.lon, k = G.Ketu.lon;
      const inArc = (x, a, b) => ((x - a + 360) % 360) < ((b - a + 360) % 360);
      const s1 = P7.every(b => inArc(G[b].lon, r, k)), s2b = P7.every(b => inArc(G[b].lon, k, r));
      if (s1 || s2b) Y.push({ name: "K\u0101la Sarpa", rule: `all seven grahas within the ${s1 ? "Rahu\u2192Ketu" : "Ketu\u2192Rahu"} arc`, bad: true,
        note: "softens/breaks if any planet is degree-conjunct a node; many lineages don't use this yoga at all" }); }
    { const pool = ["Mars","Mercury","Jupiter","Venus","Saturn"];
      const near = pool.some(b => [0,1,11].includes((G[b].sign - moonS + 12) % 12));
      if (!near) {
        const canc = [];
        if (pool.concat(["Sun"]).some(b => KENDRA.includes(hf(moonS, G[b].sign)))) canc.push("planet in kendra from Moon");
        if (KENDRA.includes(hf(lagS, moonS))) canc.push("Moon in kendra from lagna");
        if (aspS("Jupiter", G.Jupiter.sign, moonS)) canc.push("Jupiter aspects Moon");
        Y.push({ name: "Kemadruma", rule: "no planet conjunct or 2nd/12th from Moon (Sun & nodes excluded)", bad: true,
          note: canc.length ? `cancelled/softened: ${canc.join("; ")}` : "no standard cancellation found (classical lists have more; check by eye)" }); } }
    { const refs = [["lagna", lagS], ["Moon", moonS], ["Venus", G.Venus.sign]];
      const hits = refs.map(([l, s]) => [l, hf(s, G.Mars.sign)]).filter(([, h]) => [1,2,4,7,8,12].includes(h));
      if (hits.length) { const soft = G.Mars.dig === "own" || G.Mars.dig === "exalted";
        Y.push({ name: "Ma\u1E45gal (Kuja) do\u1E63a", rule: `Mars in H${hits.map(([l, h]) => `${h} from ${l}`).join(", H")}`, bad: true,
          note: (soft ? `softened: Mars ${G.Mars.dig}; ` : "") + "2nd-house count is the South convention; matching folklore, weigh accordingly" }); } }
    return Y;
  }

  let jyStyle = localStorage.getItem("calculador.jystyle") || "north";
  function bySignLabels(j, useNav) {
    const out = Array.from({ length: 12 }, () => []);
    for (const g2 of j.grahas) {
      let lab = GRAHA_AB[g2.body];
      if (!useNav) lab += ` ${Math.floor(g2.lon % 30)}\u00B0`;
      if (g2.rx && g2.body !== "Lagna") lab += "\u1D3F";
      out[useNav ? g2.nav : g2.sign].push(lab);
    }
    return out;
  }
  function svgLines(x, y, lines, signNum) {
    const all = [`#${signNum}`, ...lines];
    const y0 = y - (all.length - 1) * 5.5;
    return all.map((t, i) =>
      `<text x="${x}" y="${y0 + i * 11}" font-size="${i ? 10 : 8}" text-anchor="middle" dominant-baseline="central" fill="${i ? "var(--ink)" : "var(--ink-faded)"}" ${i ? 'font-weight="700"' : ""}>${t}</text>`
    ).join("");
  }
  /* North Indian diamond: fixed house positions, signs rotate */
  const DIAMOND_POS = [[160,60],[85,32],[32,85],[85,160],[32,235],[85,288],
                       [160,260],[235,288],[288,235],[235,160],[288,85],[235,32]];
  function northChart(j, useNav, title) {
    const labels = bySignLabels(j, useNav);
    const lagnaS = useNav ? j.grahas[0].nav : j.lagnaSign;
    let s = `<svg viewBox="0 0 320 320" role="img" aria-label="${title} chart, North Indian style">`;
    s += `<rect x="10" y="10" width="300" height="300" fill="none" stroke="var(--ink)" stroke-width="1.5"/>`;
    s += `<line x1="10" y1="10" x2="310" y2="310" stroke="var(--ink)" stroke-width="1"/>`;
    s += `<line x1="310" y1="10" x2="10" y2="310" stroke="var(--ink)" stroke-width="1"/>`;
    for (const [a, b] of [[[160,10],[10,160]],[[10,160],[160,310]],[[160,310],[310,160]],[[310,160],[160,10]]])
      s += `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="var(--ink)" stroke-width="1"/>`;
    for (let h = 0; h < 12; h++) {
      const signIdx = (lagnaS + h) % 12;
      const [x, y] = DIAMOND_POS[h];
      s += svgLines(x, y, labels[signIdx], signIdx + 1);
    }
    s += `<text x="160" y="160" font-size="9" text-anchor="middle" fill="var(--seal)">${title}</text></svg>`;
    return s;
  }
  /* South Indian grid: fixed signs, lagna slashed */
  const SOUTH_POS = { 11:[0,0], 0:[1,0], 1:[2,0], 2:[3,0], 3:[3,1], 4:[3,2],
                      5:[3,3], 6:[2,3], 7:[1,3], 8:[0,3], 9:[0,2], 10:[0,1] };
  function southChart(j, useNav, title) {
    const labels = bySignLabels(j, useNav);
    const lagnaS = useNav ? j.grahas[0].nav : j.lagnaSign;
    let s = `<svg viewBox="0 0 320 320" role="img" aria-label="${title} chart, South Indian style">`;
    for (let sn = 0; sn < 12; sn++) {
      const [cx, cy] = SOUTH_POS[sn];
      const x = 10 + cx * 75, y = 10 + cy * 75;
      s += `<rect x="${x}" y="${y}" width="75" height="75" fill="none" stroke="var(--ink)" stroke-width="1"/>`;
      if (sn === lagnaS)
        s += `<line x1="${x}" y1="${y}" x2="${x + 16}" y2="${y + 16}" stroke="var(--seal)" stroke-width="1.5"/>`;
      s += `<text x="${x + 6}" y="${y + 10}" font-size="7" fill="var(--ink-faded)">${RASI[sn].slice(0,2)}</text>`;
      const ls = labels[sn], y0 = y + 38 - (ls.length - 1) * 5.5;
      for (let i = 0; i < ls.length; i++)
        s += `<text x="${x + 38}" y="${y0 + i * 11}" font-size="10" font-weight="700" text-anchor="middle" dominant-baseline="central" fill="var(--ink)">${ls[i]}</text>`;
    }
    s += `<rect x="85" y="85" width="150" height="150" fill="var(--paper)" stroke="var(--ink)" stroke-width="1.5"/>`;
    s += `<text x="160" y="160" font-size="11" text-anchor="middle" dominant-baseline="central" fill="var(--seal)">${title}</text></svg>`;
    return s;
  }
  const fmtYM = (ms) => { const d = new Date(ms);
    return `${d.getUTCFullYear()}.${String(d.getUTCMonth() + 1).padStart(2, "0")}`; };
  /* ---- vargas (Parashara): sign index per division for a sidereal longitude ---- */
  const VARGA_ORDER = ["D1", "D2", "D3", "D4", "D7", "D9", "D10", "D12", "D30"];
  const RASI3 = ["Mes", "Vrs", "Mit", "Kar", "Sim", "Kan", "Tul", "Vrc", "Dha", "Mak", "Kum", "Mee"];
  function vargaSigns(L) {
    const s = Math.floor(L / 30), d = L - s * 30, odd = s % 2 === 0;        /* Aries (index 0) is an odd sign */
    const part = (n) => Math.min(n - 1, Math.floor(d / (30 / n) + 1e-9));
    return {
      D1: s,
      D2: (d < 15) === odd ? 4 : 3,                                         /* hora: Sun's = Leo, Moon's = Cancer */
      D3: (s + 4 * part(3)) % 12,                                           /* drekkana: 1st, 5th, 9th */
      D4: (s + 3 * part(4)) % 12,                                           /* chaturthamsa: 1st, 4th, 7th, 10th */
      D7: (s + (odd ? 0 : 6) + part(7)) % 12,                               /* saptamsa: odd from itself, even from the 7th */
      D9: Math.floor(L / (10 / 3)) % 12,                                    /* navamsa */
      D10: (s + (odd ? 0 : 8) + part(10)) % 12,                             /* dasamsa: odd from itself, even from the 9th */
      D12: (s + part(12)) % 12,                                             /* dwadasamsa: from itself */
      D30: (odd ? [0, 10, 8, 2, 6] : [1, 5, 11, 9, 7])[[5, 10, 18, 25, 30].findIndex((e, i) => d < (odd ? e : [5, 12, 20, 25, 30][i]))],  /* trimsamsa: unequal parts ruled by Ma Sa Ju Me Ve (odd) / Ve Me Ju Sa Ma (even) */
    };
  }
  const HIGHER_VARGA_NAMES = { 16: "\u1E62o\u1E0Da\u015B\u0101m\u015Ba", 20: "Vim\u015B\u0101m\u015Ba", 24: "Chaturvim\u015B\u0101m\u015Ba", 27: "Bh\u0101m\u015Ba",
                               40: "Khaved\u0101m\u015Ba", 45: "Ak\u1E63aved\u0101m\u015Ba", 60: "\u1E62a\u1E63\u1E6Dyam\u015Ba" };
  let vargaMore = false, karaka8 = false;
  try { vargaMore = localStorage.getItem("calculador.vargaMore") === "on"; karaka8 = localStorage.getItem("calculador.karakas") === "8"; } catch (err) { /* storage blocked */ }
  function renderJyotish(j) {
    $("jyStyleBtn").textContent = `Chart style: ${jyStyle === "north" ? "North \u25C7" : "South \u25A6"}`;
    const draw = jyStyle === "north" ? northChart : southChart;
    $("rasiOut").innerHTML = draw(j, false, "R\u0101\u015Bi");
    $("navamsaOut").innerHTML = draw(j, true, "Navam\u015Ba D9");
    const tb = $("nakTable").querySelector("tbody");
    $("panchOut").textContent =
      `Birth pa\u00F1ch\u0101\u1E45ga: ${j.panch.vara} \u00B7 ${j.panch.tithi} \u00B7 ${j.panch.ny} yoga \u00B7 ${j.panch.kar} kara\u1E47a ` +
      `(v\u0101ra from civil date \u2014 Vedic day runs sunrise\u2192sunrise, so pre-dawn births take the previous v\u0101ra${j.panch.riseVara ? `; sunrise-based v\u0101ra: ${j.panch.riseVara}` : ""})\n` +
      `S\u0101\u1E0Dhe S\u0101t\u012B ${asOfLabel()}: transit Saturn in ${RASI[j.sadhe.satSign]}, ${j.sadhe.h}th from natal Moon \u2192 ${j.unborn ? unbornNote() + ", no phase applies" : j.sadhe.phase}`;
    tb.innerHTML = "";
    for (const g2 of j.grahas) {
      const tr = document.createElement("tr");
      const digBits = [];
      if (g2.dig) digBits.push(g2.dig);
      if (g2.combust) digBits.push('<span class="rx">combust</span>');
      tr.innerHTML = `<td>${g2.body}${g2.rx && g2.body !== "Lagna" ? ' <span class="rx">Rx</span>' : ""}</td>` +
        `<td>${fmtSid(g2.lon)}</td><td>H${g2.house}</td>` +
        `<td>${g2.nak.name} (${g2.nak.pada})</td><td>${g2.nak.lord}</td><td>${RASI[g2.nav]}</td>` +
        `<td>${digBits.join(" ") || "\u2014"}</td>`;
      tb.appendChild(tr);
    }
    let vh = `<p class="bazimeta">Vargas (Parashara divisions; vargottama = same sign in D1 and D9):</p><table><thead><tr><th>Graha</th>` +
      VARGA_ORDER.map(v => `<th>${v}</th>`).join("") + `</tr></thead><tbody>`;
    for (const g2 of j.grahas) { const v = vargaSigns(g2.lon);
      vh += `<tr><td>${g2.body}${v.D1 === v.D9 ? ' <span class="rx">vargottama</span>' : ""}</td>` + VARGA_ORDER.map(k => `<td>${RASI3[v[k]]}</td>`).join("") + `</tr>`; }
    vh += `</tbody></table>`;
    $("vargaMoreBtn").textContent = `Higher vargas (D16\u2013D60): ${vargaMore ? "on" : "off"}`;
    $("karakaBtn").textContent = `Chara k\u0101rakas: ${karaka8 ? "8 (with R\u0101hu)" : "7"}`;
    if (vargaMore) {   /* higher vargas D16 to D60; the math lives in extras.js (vargaSign), shared with chart.js --full */
      try {
        const XV = window.SeidanExtras;
        vh += `<p class="bazimeta">Higher vargas (Parashara): ${XV.HIGHER_VARGAS.map(D => `D${D} ${HIGHER_VARGA_NAMES[D]}`).join(" \u00B7 ")}</p>` +
          `<div class="vargawrap"><table id="vargaHiTable"><thead><tr><th>Graha</th>` + XV.HIGHER_VARGAS.map(D => `<th title="${HIGHER_VARGA_NAMES[D]}">D${D}</th>`).join("") + `</tr></thead><tbody>`;
        for (const g2 of j.grahas) vh += `<tr><td>${g2.body}</td>` + XV.HIGHER_VARGAS.map(D => `<td>${RASI3[XV.vargaSign(g2.lon, D)]}</td>`).join("") + `</tr>`;
        vh += `</tbody></table></div><p class="bazimeta" id="vimsopakaOut">${XV.vimsopakaLine(j.grahas)} <span style="color:var(--ink-faded)">(own sign 20, else by compound friendship with the sign lord)</span></p>`;
      } catch (err) { /* older cached extras.js: leave the base table alone */ }
    }
    $("vargaOut").innerHTML = vh;
    try { $("karakaOut").textContent = window.SeidanExtras.charaKarakas(j.grahas, karaka8 ? 8 : 7).join("\n"); } catch (err) { $("karakaOut").textContent = ""; }
    try { $("avOut").textContent = window.SeidanExtras.ashtakavarga(j.grahas, $("avVariant").value).join("\n"); } catch (err) { $("avOut").textContent = ""; }
    try { $("sbOut").textContent = window.SeidanShadbala.report(window.Astronomy, j.sbIn, {}, true).join("\n"); } catch (err) { $("sbOut").textContent = ""; }
    let yh = `<p class="bazimeta">Yogas \u2014 mechanical detection (presence, not strength); Moon ${j.waxing ? "waxing" : "waning"}, benefics: ${j.benefics.join(", ")}${j.mercAfflicted ? " (Mercury counted malefic: shares sign with a malefic)" : ""}:</p>`;
    if (!j.yogas.length) yh += `<p class="bazimeta">\u2014 none of the tracked set forms.</p>`;
    else {
      yh += `<table><thead><tr><th>Yoga</th><th>Forming rule / notes</th></tr></thead><tbody>`;
      for (const y of j.yogas)
        yh += `<tr><td${y.bad ? ' style="color:var(--seal)"' : ""}>${y.name}</td>` +
          `<td>${y.rule}${y.note ? ` <span style="color:var(--ink-faded)">\u2014 ${y.note}</span>` : ""}</td></tr>`;
      yh += `</tbody></table>`;
    }
    $("yogaOut").innerHTML = yh;
    const dOut = $("dashaOut");
    dOut.innerHTML = `<p class="bazimeta">Vim\u015Bottar\u012B mah\u0101da\u015B\u0101s${j.unborn ? ` (${unbornNote()}, listed from birth)` : ""}:</p>`;
    const row1 = document.createElement("div"); row1.className = "luckrow";
    for (const md of j.mds) {
      const div = document.createElement("div");
      div.className = "pillar" + (md.current ? " nowpillar" : "");
      div.innerHTML = `<div class="role">${fmtYM(md.start)}</div>` +
        `<div class="gan">${GRAHA_AB[md.lord]}</div><div class="god">${md.yrs}y</div>`;
      row1.appendChild(div);
    }
    dOut.appendChild(row1);
    dOut.insertAdjacentHTML("beforeend",
      `<p class="bazimeta">Antarda\u015B\u0101s of ${j.curMd.lord} mah\u0101da\u015B\u0101:</p>`);
    const row2 = document.createElement("div"); row2.className = "luckrow";
    for (const ad of j.ads) {
      const div = document.createElement("div");
      div.className = "pillar" + (ad.current ? " nowpillar" : "");
      div.innerHTML = `<div class="role">${fmtYM(ad.start)}</div>` +
        `<div class="gan">${GRAHA_AB[ad.lord]}</div>`;
      row2.appendChild(div);
    }
    dOut.appendChild(row2);
    $("drishtiOut").innerHTML = `<p class="bazimeta">Graha d\u1E5B\u1E63\u1E6Di (sign-based): ` +
      j.asp.map(a => `${GRAHA_AB[a.body]} H${a.house}\u2192${a.hits.join(",")}`).join(" \u2002") + `</p>`;
    const atm = Math.round(j.ayan * 60), am = Math.floor(atm / 60), amin = atm % 60;
    $("jyMeta").textContent =
      `Lahiri ayan\u0101\u1E43\u015Ba ${am}\u00B0${String(amin).padStart(2,"0")}\u2032 at birth. ` +
      `Sidereal = tropical \u2212 ayan\u0101\u1E43\u015Ba (\u00B11\u2032); whole-sign bh\u0101vas from Lagna; mean-node R\u0101hu; ` +
      `da\u015B\u0101 year = 365.25d; nodal d\u1E5B\u1E63\u1E6Di omitted (conventions vary). Charts use tropical Asc \u2212 ayan\u0101\u1E43\u015Ba, same birth moment as Western (no solar-time shift).`;
  }
  $("jyStyleBtn").addEventListener("click", () => {
    jyStyle = jyStyle === "north" ? "south" : "north";
    localStorage.setItem("calculador.jystyle", jyStyle);
    calculate();
  });

  /* ---------- wiring ---------- */
  function showError(msg) {
    const e = $("errbox");
    e.textContent = msg; e.style.display = msg ? "block" : "none";
  }
  /* range checks shared by the form and by imported files; returns a message or "" */
  function validateChart(p) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(p.date || "")) return "Date must be YYYY-MM-DD.";
    const [y, m, d] = p.date.split("-").map(Number), dt = new Date(Date.UTC(y, m - 1, d));
    dt.setUTCFullYear(y);
    if (dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return `${p.date} is not a calendar date.`;
    const tm = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(p.time || "");
    if (!tm || +tm[1] > 23 || +tm[2] > 59) return "Time must be HH:MM (00:00 to 23:59).";
    if (!Number.isFinite(p.clockoff) || Math.abs(p.clockoff) > 14) return "Clock UTC offset must be a number from -14 to +14.";
    if (!Number.isFinite(p.stdoff) || Math.abs(p.stdoff) > 14) return "Standard offset must be a number from -14 to +14.";
    if (!Number.isFinite(p.lat) || Math.abs(p.lat) > 90) return "Latitude must be between -90 and 90.";
    if (!Number.isFinite(p.lon) || Math.abs(p.lon) > 180) return "Longitude must be between -180 and 180 (east positive).";
    return "";
  }
  function calculate() {
    showError("");
    const p = readForm();
    if (!p.date || !p.time || Number.isNaN(p.lat) || Number.isNaN(p.lon)) {
      showError("Need date, time, latitude, and longitude to calculate.");
      return;
    }
    const bad = validateChart(p);
    if (bad) { showError(bad); return; }
    try {
      const wRes = calcWestern(p);
      renderWestern(wRes);
      renderTiming(p, wRes);
      renderJyotish(calcJyotish(p, wRes));
      renderBazi(calcBazi(p));
      renderZwds(calcZwds(p), p);
    } catch (err) {
      showError("Calculation failed: " + ((err && err.message) || String(err)));
    }
  }
  function applyGloss() {
    document.body.classList.toggle("gloss", glossOn);
    $("glossBtn").textContent = glossOn ? "EN glosses: on" : "EN glosses: off";
  }
  $("glossBtn").addEventListener("click", () => {
    glossOn = !glossOn;
    localStorage.setItem("calculador.gloss", glossOn ? "on" : "off");
    applyGloss(); calculate();
  });
  applyGloss();
  $("calcBtn").addEventListener("click", calculate);
  /* ---------- Arabic mansion finder ---------- */
  function renderMansion() {
    try {
      const E = window.SeidanExtras, n = parseInt($("mansionSel").value, 10) || 3, tz = -new Date().getTimezoneOffset() / 60;
      const v = $("asofDate").value, from = v ? new Date(v + "T00:00:00") : new Date();
      $("mansionOut").textContent = E.mansionReport(window.Astronomy, { n, from, days: 60, tzHours: tz, tzLabel: "your local time" }).join("\n");
    } catch (err) { $("mansionOut").textContent = ""; }
  }
  (function () {
    const sel = $("mansionSel"), E = window.SeidanExtras; if (!E) return;
    E.MANZIL.forEach((nm, i) => { const o = document.createElement("option"); o.value = i + 1; o.textContent = `${i + 1} \u00B7 ${nm}`; sel.appendChild(o); });
    sel.value = localStorage.getItem("calculador.mansion") || "3";
    sel.addEventListener("change", () => { localStorage.setItem("calculador.mansion", sel.value); renderMansion(); });
  })();
  $("avVariant").value = localStorage.getItem("calculador.av") || "jhora";
  $("avVariant").addEventListener("change", () => { localStorage.setItem("calculador.av", $("avVariant").value); calculate(); });
  for (const [id, key, dflt] of [["firdSubs", "calculador.firdsubs", "proportional"], ["firdNodes", "calculador.firdnodes", "middle"]]) {
    $(id).value = localStorage.getItem(key) || dflt;
    $(id).addEventListener("change", () => { localStorage.setItem(key, $(id).value); calculate(); });
  }
  $("vargaMoreBtn").addEventListener("click", () => { vargaMore = !vargaMore; try { localStorage.setItem("calculador.vargaMore", vargaMore ? "on" : "off"); } catch (err) { /* storage blocked */ } calculate(); });
  $("karakaBtn").addEventListener("click", () => { karaka8 = !karaka8; try { localStorage.setItem("calculador.karakas", karaka8 ? "8" : "7"); } catch (err) { /* storage blocked */ } calculate(); });
  $("asofDate").addEventListener("change", renderMansion);
  $("asofDate").addEventListener("change", calculate);
  $("zwDetailBtn").addEventListener("click", () => {
    zwDetail = !zwDetail; localStorage.setItem("calculador.zwdetail", zwDetail ? "on" : "off"); calculate();
  });
  /* ---------- export / import saved charts ---------- */
  $("exportBtn").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(getProfiles(), null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = "seidan-charts.json"; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  });
  $("importBtn").addEventListener("click", () => $("importFile").click());
  $("importFile").addEventListener("change", async (ev) => {
    const f = ev.target.files[0]; ev.target.value = ""; if (!f) return;
    try {
      let data = JSON.parse(await f.text());
      if (Array.isArray(data)) data = Object.fromEntries(data.filter(p => p && typeof p === "object" && p.name).map(p => [p.name, p]));
      if (!data || typeof data !== "object") { showError("No valid charts found in that file."); return; }
      const all = getProfiles(), incoming = {};
      let skipped = 0;
      for (const [name, p] of Object.entries(data)) {
        if (!p || typeof p !== "object" || !name || name === "__proto__") { skipped++; continue; }
        const co = parseFloat(p.clockoff), so = p.stdoff === undefined || p.stdoff === null || p.stdoff === "" ? co : parseFloat(p.stdoff);
        const c = { name, date: String(p.date || ""), time: p.time ? String(p.time) : "12:00", clockoff: co, stdoff: so,
                    lat: parseFloat(p.lat), lon: parseFloat(p.lon), gender: p.gender === "male" ? "male" : "female", solartime: p.solartime !== false };
        if (validateChart(c)) { skipped++; continue; }
        incoming[name] = c;
      }
      const names = Object.keys(incoming), clash = names.filter(n => all[n]);
      if (!names.length) { showError("No valid charts found in that file."); return; }
      if (clash.length && !confirm(`Overwrite ${clash.length} saved chart(s) with the same name? (${clash.join(", ")})`)) for (const n of clash) delete incoming[n];
      setProfiles(Object.assign(all, incoming)); refreshProfileList(); renderBlindPick(); renderSynPick();
      showError(""); $("errbox").textContent = `Imported ${Object.keys(incoming).length} chart(s).` + (skipped ? ` Skipped ${skipped} invalid entr${skipped === 1 ? "y" : "ies"}.` : ""); $("errbox").style.display = "block";
    } catch (err) { showError("Import failed: " + err.message); }
  });
  $("asofClear").addEventListener("click", () => { $("asofDate").value = ""; calculate(); renderMansion(); });
  $("saveBtn").addEventListener("click", () => {
    const p = readForm();
    if (!p.name) { showError("Give the chart a name to save it."); return; }
    const all = getProfiles(); all[p.name] = p; setProfiles(all);
    refreshProfileList(); $("profileSel").value = p.name; showError("");
  });
  $("loadBtn").addEventListener("click", () => {
    const p = getProfiles()[$("profileSel").value];
    if (p) { fillForm(p); calculate(); }
  });
  $("delBtn").addEventListener("click", () => {
    const all = getProfiles(), n = $("profileSel").value;
    if (n && confirm(`Delete saved chart “${n}”?`)) {
      delete all[n]; setProfiles(all); refreshProfileList();
    }
  });
  for (const btn of document.querySelectorAll('nav [role="tab"]')) {
    btn.addEventListener("click", () => {
      for (const b of document.querySelectorAll('nav [role="tab"]')) {
        b.setAttribute("aria-selected", b === btn ? "true" : "false");
      }
      for (const sec of document.querySelectorAll('[role="tabpanel"]')) {
        sec.hidden = sec.id !== "panel-" + btn.dataset.tab;
      }
    });
  }

  $("transitBtn").addEventListener("click", () => {
    if (!lastW) { showError("Calculate a natal chart first."); return; }
    const ds = $("transitDate").value;
    if (!ds) { showError("Pick a transit date."); return; }
    lastTransits = calcTransits(ds, lastW);
    renderTransits(lastTransits);
    renderWheel(lastW, lastTransits);
  });
  $("transitClear").addEventListener("click", () => {
    lastTransits = null; $("transitOut").innerHTML = "";
    if (lastW) renderWheel(lastW, null);
  });
  $("savePng").addEventListener("click", () => {
    const svgEl = $("wheel").querySelector("svg");
    if (!svgEl) return;
    const cs = getComputedStyle(document.documentElement);
    let raw = svgEl.outerHTML;
    for (const v of ["ink","ink-faded","seal","thread","rule","paper"]) {
      raw = raw.split(`var(--${v})`).join(cs.getPropertyValue("--" + v).trim());
    }
    if (!/^<svg[^>]*xmlns=/.test(raw)) raw = raw.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"');
    const img = new Image();
    img.onerror = () => showError("Could not render the wheel to PNG in this browser.");
    img.onload = () => {
      const cv = document.createElement("canvas");
      cv.width = cv.height = 1200;
      const ctx = cv.getContext("2d");
      ctx.fillStyle = cs.getPropertyValue("--paper").trim();
      ctx.fillRect(0, 0, 1200, 1200);
      ctx.drawImage(img, 0, 0, 1200, 1200);
      const a = document.createElement("a");
      a.download = ($("pname").value || "chart") + "-wheel.png";
      a.href = cv.toDataURL("image/png");
      a.click();
    };
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(raw);
  });

  /* ---------- blind test (Vernon Clark style chart matching) ----------
     Shuffles chosen saved charts, strips names and birth data, and builds a
     text packet for a reader. The key stays in localStorage until scoring.
     Commitment = SHA-256 of the reveal line, printed in the packet, so the
     key can be shown afterwards and proven unchanged (node blind.js verify). */
  const BLIND = "calculador.blind.v1";
  const getBlind = () => { try { return JSON.parse(localStorage.getItem(BLIND)); } catch { return null; } };
  const cleanName = (n) => String(n).replace(/[|=,]/g, " ").trim();
  function blindChartText(p0) {
    const p = Object.assign({}, p0, { solartime: p0.solartime !== false });
    const w = calcWestern(p), b = calcBazi(p), z = calcZwds(p), j = calcJyotish(p, w);
    const isDay = w.isDay, L = [];
    L.push(`Sex: ${p.gender}`);
    L.push(`WESTERN (tropical; WS whole-sign house, P Placidus house${w.porphyry ? "; " + window.SeidanExtras.PORPHYRY_NOTE + " as Po" : ""})`);
    for (const r of w.rows) L.push(`  ${r.body.padEnd(8)} ${fmtLon(r.lon).padEnd(20)} WS${r.house} P${r.ph}${w.porphyry ? " Po" + r.po : ""}${r.rx ? "  Rx" : ""}`);
    L.push(`  Asc ${fmtLon(w.asc)} | MC ${fmtLon(w.mc)} | ${isDay ? "diurnal" : "nocturnal"}`);
    L.push(`BAZI (hour from ${p.solartime ? "true solar" : "standard"} time)`);
    L.push("  " + b.pillars.map(x => `${x.role.split(" ")[0]} ${x.gz}`).join(" | "));
    L.push(`  Luck pillars, ${b.luckDir}: ` + b.luckArr.map(l => `${l.gz}@${l.age}`).join(" "));
    L.push(`ZWDS (${z.fiveElementsClass})`);
    for (const pal of z.palaces) {
      const majors = pal.majorStars.map(s2 => s2.name + (s2.brightness ? "(" + s2.brightness + ")" : "") + (s2.mutagen ? "·" + s2.mutagen : "")).join(" ") || "—";
      const minors = pal.minorStars.map(s2 => s2.name + (s2.mutagen ? "·" + s2.mutagen : "")).join(" ");
      L.push(`  ${pal.heavenlyStem}${pal.earthlyBranch} ${pal.name} ${majors}${minors ? "  (" + minors + ")" : ""}`);
    }
    L.push("JYOTISH (Lahiri, mean node, whole sign)");
    for (const g2 of j.grahas)
      L.push(`  ${g2.body.padEnd(8)} ${fmtSid(g2.lon).padEnd(20)} H${String(g2.house).padEnd(3)} ${g2.nak.name} (${g2.nak.pada})${g2.rx && g2.body !== "Lagna" ? "  Rx" : ""}`);
    return L.join("\n");
  }
  function blindOdds(n) {          /* matching problem: P(exactly k right), P(at least k right) under a random permutation */
    const D = [1, 0]; for (let i = 2; i <= n; i++) D[i] = (i - 1) * (D[i - 1] + D[i - 2]);
    const fact = (x) => { let f = 1; for (let i = 2; i <= x; i++) f *= i; return f; };
    const exact = []; for (let k = 0; k <= n; k++) exact[k] = fact(n) / (fact(k) * fact(n - k)) * D[n - k] / fact(n);
    const atLeast = exact.map((_, k) => exact.slice(k).reduce((x, y) => x + y, 0));
    return { exact, atLeast };
  }
  async function sha256hex(str) {
    if (!(window.crypto && crypto.subtle)) return "";
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(str));
    return Array.from(new Uint8Array(buf)).map(x => x.toString(16).padStart(2, "0")).join("");
  }
  function renderBlindPick() {
    const box = $("blindPick"); box.innerHTML = "";
    for (const n of Object.keys(getProfiles()).sort()) {
      const lab = document.createElement("label"), cb = document.createElement("input");
      cb.type = "checkbox"; cb.value = n;
      lab.appendChild(cb); lab.appendChild(document.createTextNode(n)); box.appendChild(lab);
    }
  }
  function renderBlindState() {
    const st = getBlind(), out = $("blindScore");
    $("blindPacket").value = st ? st.packet : "";
    out.innerHTML = "";
    if (!st) { $("blindMsg").textContent = ""; return; }
    $("blindMsg").textContent = `Active test: ${st.labels.length} charts, built ${st.created}. Paste the packet to the reader, then enter their answers below.`;
    const names = st.labels.map(l => st.key[l]).sort();
    const h = document.createElement("p"); h.className = "blindverdict"; h.textContent = "Reader's answers"; out.appendChild(h);
    for (const l of st.labels) {
      const row = document.createElement("div"); row.className = "blindrow";
      const sel = document.createElement("select"); sel.dataset.label = l;
      const o0 = document.createElement("option"); o0.value = ""; o0.textContent = "\u2014"; sel.appendChild(o0);
      for (const n of names) { const o = document.createElement("option"); o.value = n; o.textContent = n; sel.appendChild(o); }
      if (st.guess && st.guess[l]) sel.value = st.guess[l];
      row.appendChild(document.createTextNode(`Chart ${l} is`)); row.appendChild(sel); out.appendChild(row);
    }
    const btn = document.createElement("button"); btn.textContent = "Score and reveal key"; btn.className = "seal";
    const res = document.createElement("div"); res.id = "blindResult";
    btn.addEventListener("click", () => {
      const guess = {}; for (const sel of out.querySelectorAll("select")) guess[sel.dataset.label] = sel.value;
      if (Object.values(guess).some(v => !v)) { res.textContent = "Every chart needs an answer before scoring."; return; }
      const dup = new Set(Object.values(guess)).size !== st.labels.length;
      st.guess = guess; localStorage.setItem(BLIND, JSON.stringify(st));
      const n = st.labels.length, k = st.labels.filter(l => guess[l] === st.key[l]).length, od = blindOdds(n);
      res.innerHTML = "";
      const v = document.createElement("p"); v.className = "blindverdict";
      v.textContent = `${k} of ${n} correct.`; res.appendChild(v);
      const d = document.createElement("p"); d.className = "bazimeta";
      d.textContent = `Chance of ${k} or more by random matching: ${(od.atLeast[k] * 100).toFixed(1)}% (expected by chance: 1 correct, whatever the number of charts).` +
        (dup ? "\nThe answers reuse a name, so the chance figure (which assumes one name per chart) is only approximate." : "") +
        "\n" + st.labels.map(l => `${l} = ${st.key[l]}${guess[l] === st.key[l] ? " ✓" : ` (answered ${guess[l]})`}`).join("\n") +
        "\nReveal line (hashes to the commitment in the packet):";
      res.appendChild(d);
      const ta = document.createElement("textarea"); ta.id = "blindReveal"; ta.readOnly = true; ta.rows = 2; ta.value = st.reveal; res.appendChild(ta);
    });
    const br = document.createElement("div"); br.className = "btnrow"; br.appendChild(btn); out.appendChild(br); out.appendChild(res);
  }
  $("blindBuild").addEventListener("click", async () => {
    const picked = Array.from($("blindPick").querySelectorAll("input:checked")).map(c => c.value);
    if (picked.length < 3) { $("blindMsg").textContent = "Tick at least three saved charts (with two, a coin flip gets it right half the time)."; return; }
    if (picked.length > 26) { $("blindMsg").textContent = "26 charts at most."; return; }
    if (getBlind() && !confirm("Replace the active blind test? Its key will be lost.")) return;
    const all = getProfiles(), order = picked.slice(), rnd = new Uint32Array(order.length);
    crypto.getRandomValues(rnd);
    for (let i = order.length - 1; i > 0; i--) { const j2 = rnd[i] % (i + 1); [order[i], order[j2]] = [order[j2], order[i]]; }
    const labels = order.map((_, i) => String.fromCharCode(65 + i)), key = {}, blocks = [];
    try {
      order.forEach((n, i) => { key[labels[i]] = cleanName(n); blocks.push(`--- CHART ${labels[i]} ---\n${blindChartText(all[n])}`); });
    } catch (err) { $("blindMsg").textContent = "Could not build: " + err.message; return; }
    const saltB = new Uint8Array(8); crypto.getRandomValues(saltB);
    const salt = Array.from(saltB).map(x => x.toString(16).padStart(2, "0")).join("");
    const reveal = "seidan-blind|" + labels.map(l => `${l}=${key[l]}`).join("|") + `|salt=${salt}`;
    const commit = await sha256hex(reveal), od = blindOdds(labels.length);
    const head = [`SEIDAN BLIND PACKET — ${labels.length} charts, labels ${labels[0]}–${labels[labels.length - 1]}, order shuffled`,
      `Commitment (SHA-256 of the sealed key): ${commit || "unavailable in this browser"}`,
      `Chance baseline: 1 correct expected by luck; all ${labels.length} by luck ${(od.exact[labels.length] * 100).toFixed(2)}%.`];
    if ($("blindNames").checked) head.push(`Names to match, alphabetical: ${labels.map(l => key[l]).sort().join(", ")}`);
    head.push("Answer as A=Name, B=Name, ... using each name once.");
    const st = { created: new Date().toISOString().slice(0, 10), labels, key, salt, reveal, commit, packet: head.join("\n") + "\n\n" + blocks.join("\n\n") };
    localStorage.setItem(BLIND, JSON.stringify(st));
    renderBlindState(); calculate();   /* calculate() restores the chart on screen after the batch run */
  });
  $("blindCopy").addEventListener("click", async () => {
    const ta = $("blindPacket"); if (!ta.value) return;
    try { await navigator.clipboard.writeText(ta.value); $("blindMsg").textContent = "Packet copied."; }
    catch { ta.select(); $("blindMsg").textContent = "Select-all done; copy with your keyboard."; }
  });
  $("blindReset").addEventListener("click", () => {
    if (getBlind() && confirm("Discard the active blind test and its key?")) { localStorage.removeItem(BLIND); renderBlindState(); }
  });
  document.querySelector('nav [data-tab="blind"]').addEventListener("click", renderBlindPick);

  /* ---------- synastry tab (engine lives in synastry.js, shared with the CLI) ---------- */
  function renderSynPick() {
    const names = Object.keys(getProfiles()).sort();
    for (const id of ["synA", "synB"]) {
      const sel = $(id), keep = sel.value; sel.innerHTML = "";
      for (const n of names) { const o = document.createElement("option"); o.value = n; o.textContent = n; sel.appendChild(o); }
      if (names.includes(keep)) sel.value = keep;
      else if (id === "synB" && names.length > 1) sel.value = names.find(n => n !== $("synA").value);
    }
  }
  $("synGo").addEventListener("click", () => {
    const S = window.SeidanSynastry, all = getProfiles(), out = $("synOut");
    const a = all[$("synA").value], b = all[$("synB").value];
    if (!S) { out.textContent = "synastry.js did not load."; return; }
    if (!a || !b) { out.textContent = "Save at least two charts first."; return; }
    if (a === b) { out.textContent = "Pick two different charts."; return; }
    const only = new Set(Array.from($("synOnly").querySelectorAll("input:checked")).map(c => c.value));
    if (!only.size) { out.textContent = "Tick at least one system."; return; }
    try {
      const mk = (p, nt) => S.build(Object.assign({}, p, { time: nt ? "-" : p.time }));
      out.textContent = S.report(mk(a, $("synAnt").checked), mk(b, $("synBnt").checked), (k) => only.has(k)).join("\n");
    } catch (err) { out.textContent = "Comparison failed: " + err.message; }
  });
  $("synCopy").addEventListener("click", async () => {
    const t = $("synOut").textContent; if (!t) return;
    try { await navigator.clipboard.writeText(t); } catch { /* clipboard blocked: the text is selectable */ }
  });
  document.querySelector('nav [data-tab="synastry"]').addEventListener("click", renderSynPick);

  /* first run: seed Joni's chart so it's zero-entry */
  if (!Object.keys(getProfiles()).length) {
    const joni = { name: "Joni", date: "1988-08-18", time: "20:44",
      clockoff: 10, stdoff: 9, lat: 37.566, lon: 126.978, gender: "female" };
    setProfiles({ Joni: joni });
  }
  refreshProfileList();
  const first = getProfiles()[$("profileSel").value];
  if (first) { fillForm(first); calculate(); }
  renderBlindPick(); renderBlindState(); renderSynPick(); renderMansion();
})();
