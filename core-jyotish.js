/* seidan core-jyotish.js — the Jyotish engine (sidereal, Lahiri), one copy for chart.js (Node) and the site.
   Pure functions: plain inputs in, plain data out. No DOM, no console, no process. The astronomy engine is
   passed in, as in extras.js and shadbala.js. chart.js formats the result as text, app.js renders it.

   INPUTS (compute)
   o = { ut        birth instant (Date)
         rows      tropical planet rows from the Western section: [{ body, lon, rx }]
         asc, mc   tropical Ascendant and MC, degrees
         lat, lon  birthplace (east positive), clockoff = hours on the birth clock
         date      civil birth date "YYYY-MM-DD" (for the civil vara)
         asof      the as-of instant (Date) for the "today" layers; unborn = born after it
         satNow    tropical longitude of Saturn at `asof` (the caller's own planet routine) }
   style = "plain" (ASCII names, the CLI's wording) or "iast" (diacritics, the site's wording). The two styles
   carry the same facts; only the spelling of the names and the length of a few notes differ.

   CONVENTIONS
   Ayanamsa    Lahiri: mean ayanamsa (Swiss Ephemeris SIDM_LAHIRI, 23.8570924 at J2000) plus nutation in
               longitude, so it can be taken off true-of-date tropical longitudes.
   Rahu        mean node. It is a mean-equinox point, so only the mean ayanamsa is taken off. Ketu opposite.
   Bhavas      whole sign from the Lagna.
   Vargas      Parashara, D1 to D60: vargaSignAt below is the only copy of the rules.
   Dashas      Vimshottari from the Moon's nakshatra, 365.25-day year.
   Panchanga   vara from the civil date; the sunrise-based vara is reported when it differs.
   Yogas       mechanical detection (presence, not strength); nodal drishti omitted. */
(function () {
"use strict";
const IS_NODE = typeof module !== "undefined" && !!module.exports;
const X = IS_NODE ? require("./extras.js") : window.SeidanExtras;   /* sunriseWeekday */

const RASI = ["Mesha","Vrishabha","Mithuna","Karka","Simha","Kanya",
              "Tula","Vrischika","Dhanu","Makara","Kumbha","Meena"];
const RASI3 = ["Mes", "Vrs", "Mit", "Kar", "Sim", "Kan", "Tul", "Vrc", "Dha", "Mak", "Kum", "Mee"];
const NAKS = ["Ashwini","Bharani","Krittika","Rohini","Mrigashira","Ardra","Punarvasu","Pushya","Ashlesha",
              "Magha","P.Phalguni","U.Phalguni","Hasta","Chitra","Swati","Vishakha","Anuradha","Jyeshtha",
              "Mula","P.Ashadha","U.Ashadha","Shravana","Dhanishta","Shatabhisha","P.Bhadrapada","U.Bhadrapada","Revati"];
const DASHA = [["Ketu",7],["Venus",20],["Sun",6],["Moon",10],["Mars",7],["Rahu",18],["Jupiter",16],["Saturn",19],["Mercury",17]];
const GRAHA_AB = { Lagna:"As", Sun:"Su", Moon:"Mo", Mars:"Ma", Mercury:"Me",
                   Jupiter:"Ju", Venus:"Ve", Saturn:"Sa", Rahu:"Ra", Ketu:"Ke" };
const P7 = ["Sun","Moon","Mars","Mercury","Jupiter","Venus","Saturn"];
const P9 = P7.concat(["Rahu","Ketu"]);
const n360 = (x) => ((x % 360) + 360) % 360;

/* ---------------- ayanamsa, node, sidereal longitude ---------------- */
const centuries = (date) => (date.getTime() / 864e5 + 2440587.5 - 2451545) / 36525;   /* Julian centuries from J2000 */
function lahiriMean(date) { const t = centuries(date); return 23.8570924 + (5028.796195 * t + 1.1054348 * t * t) / 3600; }
function lahiri(A, date) { return lahiriMean(date) + A.e_tilt(A.MakeTime(date)).dpsi / 3600; }   /* true Lahiri (mean + nutation), as Swiss Ephemeris */
function meanNodeRaw(date) { const t = centuries(date); return 125.04452 - 1934.136261 * t + 0.0020708 * t * t; }   /* tropical, not yet reduced to 0-360 */
function meanNode(date) { return n360(meanNodeRaw(date)); }
const sidereal = (L, ayan) => n360(L - ayan);

/* ---------------- printing helpers (numbers only; the callers add padding and names) ---------------- */
/* sign, whole degrees and whole minutes of a sidereal longitude, truncated (the shared rule in extras.js);
   never 60′, never 30° */
function sidDegMin(L) { const [s, d, m] = X.signDegMin(L); return { sign: s, deg: d, min: m }; }
/* the ayanamsa to the nearest arcminute: [degrees, minutes] */
function ayanDegMin(ayan) { const atm = Math.round(ayan * 60); return [Math.floor(atm / 60), atm % 60]; }
/* "YYYY.MM" (UT) for a dasha boundary */
function fmtYM(ms) { const d = new Date(ms); return `${d.getUTCFullYear()}.${String(d.getUTCMonth() + 1).padStart(2, "0")}`; }

/* ---------------- nakshatra, navamsa, vargas ---------------- */
function nakOf(L) { const w = 360 / 27, i = Math.floor(L / w);
  return { i, name: NAKS[i], pada: Math.floor((L % w) / (w / 4)) + 1,
           lord: DASHA[i % 9][0], frac: (L % w) / w }; }
/* vargaSignAt(L, D): sign index 0-11 of sidereal longitude L (already in [0, 360)) in division D, traditional
   Parashara (BPHS ch. 6). The one copy of the rules: behind the printed D1-D30 table (vargaSigns), extras.js
   vargaSign (D16-D60 table, Vimsopaka) and shadbala.js (Saptavargaja). The sign is cut into D equal parts
   (1e-9 guard, last part closed at 30); the count starts from
     D2  Hora             Sun's (Leo) / Moon's (Cancer) half; not counted, read off directly
     D3  Drekkana         the sign itself, then its 5th and 9th
     D4  Chaturthamsa     the sign itself, then its 4th, 7th and 10th
     D7  Saptamsa         the sign itself for odd signs, its 7th for even
     D9  Navamsa          continuous: 3 deg 20 min parts from 0 Aries
     D10 Dasamsa          the sign itself for odd signs, its 9th for even
     D12 Dwadasamsa       the sign itself
     D16 Shodasamsa       Aries for movable signs, Leo for fixed, Sagittarius for dual
     D20 Vimsamsa         Aries for movable, Sagittarius for fixed, Leo for dual
     D24 Chaturvimsamsa   Leo for odd signs, Cancer for even (both counted forward)
     D27 Bhamsa           Aries for fire, Cancer for earth, Libra for air, Capricorn for water
     D30 Trimsamsa        unequal parts ruled by Ma Sa Ju Me Ve (odd signs) / Ve Me Ju Sa Ma (even)
     D40 Khavedamsa       Aries for odd, Libra for even
     D45 Akshavedamsa     Aries for movable, Leo for fixed, Sagittarius for dual
     D60 Shashtiamsa      the sign itself
   nav9Guard is added to the navamsa quotient before flooring: shadbala.js passes 1e-9, as its own copy of the
   rule always did; everyone else leaves it out. */
function vargaSignAt(L, D, nav9Guard) {
  const s = Math.min(11, Math.floor(L / 30)), d = L - s * 30, odd = s % 2 === 0, mode = s % 3;   /* Aries (index 0) is an odd sign; mode 0 movable, 1 fixed, 2 dual */
  const k = Math.min(D - 1, Math.floor(d / (30 / D) + 1e-9));
  let base;
  switch (D) {
    case 1: return s;
    case 2: return (d < 15) === odd ? 4 : 3;
    case 3: return (s + 4 * k) % 12;
    case 4: return (s + 3 * k) % 12;
    case 7: base = s + (odd ? 0 : 6); break;
    case 9: return Math.floor(nav9Guard ? L / (10 / 3) + nav9Guard : L / (10 / 3)) % 12;
    case 10: base = s + (odd ? 0 : 8); break;
    case 12: base = s; break;
    case 30: return (odd ? [0, 10, 8, 2, 6] : [1, 5, 11, 9, 7])[[5, 10, 18, 25, 30].findIndex((e, i) => d < (odd ? e : [5, 12, 20, 25, 30][i]))];
    case 16: case 45: base = [0, 4, 8][mode]; break;
    case 20: base = [0, 8, 4][mode]; break;
    case 24: base = odd ? 4 : 3; break;
    case 27: base = [0, 3, 6, 9][s % 4]; break;
    case 40: base = odd ? 0 : 6; break;
    case 60: base = s; break;
    default: throw new Error("vargaSign: unsupported division D" + D);
  }
  return (base + k) % 12;
}
const navamsaSign = (L) => vargaSignAt(L, 9);
/* the printed table: D1 D2 D3 D4 D7 D9 D10 D12 D30, for a sidereal longitude in [0, 360) */
const VARGA_ORDER = ["D1", "D2", "D3", "D4", "D7", "D9", "D10", "D12", "D30"];
function vargaSigns(L) { const v = {}; for (const k of VARGA_ORDER) v[k] = vargaSignAt(L, +k.slice(1)); return v; }
function vargaTable(grahas) {     /* -> [{ body, signs: { D1..D30 }, vargottama }] */
  return grahas.map(g => { const v = vargaSigns(g.lon); return { body: g.body, signs: v, vargottama: v.D1 === v.D9 }; });
}

/* ---------------- positions: Lagna, seven grahas, Rahu, Ketu ---------------- */
function positions(A, o) {
  const ayanMean = lahiriMean(o.ut), ayan = lahiri(A, o.ut);
  const lagna = sidereal(o.asc, ayan), lagnaSign = Math.floor(lagna / 30);
  const rahu = n360(meanNode(o.ut) - ayanMean);                       /* mean node: mean ayanamsa */
  const grahas = [{ body: "Lagna", lon: lagna }];
  for (const b of P7) { const r = o.rows.find(x => x.body === b);
    grahas.push({ body: b, lon: sidereal(r.lon, ayan), rx: r.rx }); }
  grahas.push({ body: "Rahu", lon: rahu, rx: true }, { body: "Ketu", lon: (rahu + 180) % 360, rx: true });
  for (const g of grahas) {
    g.sign = Math.floor(g.lon / 30);
    g.house = ((g.sign - lagnaSign + 12) % 12) + 1;
    g.nak = nakOf(g.lon);
    g.nav = navamsaSign(g.lon);
  }
  return { ayan, ayanMean, lagna, lagnaSign, grahas };
}

/* ---------------- dignity, combustion, benefics ---------------- */
const J_EXALT = { Sun:0, Moon:1, Mars:9, Mercury:5, Jupiter:3, Venus:11, Saturn:6 };
const J_LORD = ["Mars","Venus","Mercury","Moon","Sun","Mercury","Venus","Mars","Jupiter","Saturn","Saturn","Jupiter"];
const COMBUST_ORB = { Moon:12, Mars:17, Mercury:[14,12], Jupiter:11, Venus:[10,8], Saturn:15 };
const KENDRA = [1,4,7,10], TRIKONA = [1,5,9], DUSTHANA = [6,8,12], UPACHAYA = [3,6,10,11];
const DRISHTI = { Mars: [4, 8], Jupiter: [5, 9], Saturn: [3, 10] };
/* j: { grahas (with sign, house), lagnaSign }. Adds dig / combust to the grahas and waxing, mercAfflicted, benefics, G to j. */
function annotate(j) {
  const G = {}; for (const g of j.grahas) G[g.body] = g;
  for (const g of j.grahas) {
    if (g.body === "Lagna") continue;
    if (g.body in J_EXALT) {
      if (g.sign === J_EXALT[g.body]) g.dig = "exalted";
      else if (g.sign === (J_EXALT[g.body] + 6) % 12) g.dig = "debilitated";
      else if (J_LORD[g.sign] === g.body) g.dig = "own";
    }
    const co = COMBUST_ORB[g.body];
    if (co !== undefined) {
      const orb = Array.isArray(co) ? co[g.rx ? 1 : 0] : co;
      if (Math.abs(((g.lon - G.Sun.lon + 540) % 360) - 180) <= orb) g.combust = true;
    }
  }
  j.waxing = ((G.Moon.lon - G.Sun.lon + 360) % 360) < 180;
  j.mercAfflicted = ["Mars","Saturn","Rahu","Ketu"].some(b => G[b].sign === G.Mercury.sign);
  j.benefics = ["Jupiter","Venus"].concat(j.mercAfflicted ? [] : ["Mercury"]).concat(j.waxing ? ["Moon"] : []);
  j.G = G;
  return j;
}

/* ---------------- graha drishti (sign-based, nodal omitted) ---------------- */
function drishti(grahas) {     /* -> [{ body, house, hits: [houses aspected] }] */
  const asp = [];
  for (const g of grahas) {
    if (["Lagna","Rahu","Ketu"].includes(g.body)) continue;
    const hs = [7, ...(DRISHTI[g.body] || [])].map(n => ((g.house - 1 + n - 1) % 12) + 1).sort((a, b) => a - b);
    asp.push({ body: g.body, house: g.house, hits: hs });
  }
  return asp;
}

/* ---------------- names in the two spellings ---------------- */
const NAMES = {
  plain: {
    TITHI: ["Pratipada","Dvitiya","Tritiya","Chaturthi","Panchami","Shashthi","Saptami","Ashtami","Navami","Dashami","Ekadashi","Dvadashi","Trayodashi","Chaturdashi"],
    PURNIMA: "Purnima", AMAVASYA: "Amavasya", SHUKLA: "Shukla", KRISHNA: "Krishna",
    NITYA: ["Vishkambha","Priti","Ayushman","Saubhagya","Shobhana","Atiganda","Sukarma","Dhriti","Shula","Ganda","Vriddhi","Dhruva","Vyaghata","Harshana","Vajra","Siddhi","Vyatipata","Variyan","Parigha","Shiva","Siddha","Sadhya","Shubha","Shukla","Brahma","Indra","Vaidhriti"],
    KARM: ["Bava","Balava","Kaulava","Taitila","Gara","Vanija","Vishti"], KIMSTUGHNA: "Kimstughna", KAR_FIXED: ["Shakuni","Chatushpada","Naga"],
    VARA: ["Ravivara","Somavara","Mangalavara","Budhavara","Guruvara","Shukravara","Shanivara"],
    DHAIYYA: "dhaiyya/panoti",
    Y: { Ruchaka: "Ruchaka", Bhadra: "Bhadra", Hamsa: "Hamsa", Malavya: "Malavya", Sasa: "Sasa", Gajakesari: "Gajakesari",
      Durudhara: "Durudhara", Sunapha: "Sunapha", Anapha: "Anapha", Ubhayachari: "Ubhayachari", Vesi: "Vesi", Vasi: "Vasi",
      BudhaAditya: "Budha-Aditya", ChandraMangala: "Chandra-Mangala", GuruChandala: "Guru-Chandala", Amala: "Amala",
      SubhaKartari: "Subha Kartari", PapaKartari: "Papa Kartari", papaNote: "softened if hemming planets dignified or lagna lord strong",
      Adhi: "Adhi", Vasumati: "Vasumati", Yogakaraka: "Yogakaraka", DharmaKarma: "Dharma-Karmadhipati Raja", Raja: "Raja", Dhana: "Dhana",
      Viparita: "Viparita", Harsha: "Harsha", Sarala: "Sarala", Vimala: "Vimala", dilutes: "dilutes per some texts",
      Dainya: "Dainya", Khala: "Khala", Maha: "Maha", Lakshmi: "Lakshmi", NichaBhanga: "Nicha Bhanga", bhanga: "bhanga",
      KalaSarpa: "Kala Sarpa", kalaNote: "softens/breaks if any planet degree-conjunct a node; many lineages skip this yoga",
      Kemadruma: "Kemadruma", kemaNone: "no standard cancellation found (classical lists have more)",
      Mangal: "Mangal (Kuja) dosha", mangalNote: "2nd-house count is South convention; matching folklore" },
  },
  iast: {
    TITHI: ["Pratipadā","Dvitīyā","Tritīyā","Chaturthī","Pañchamī","Ṣaṣṭhī","Saptamī","Aṣṭamī","Navamī","Daśamī","Ekādaśī","Dvādaśī","Trayodaśī","Chaturdaśī"],
    PURNIMA: "Pūrṇimā", AMAVASYA: "Amāvasyā", SHUKLA: "Śukla", KRISHNA: "Kṛṣṇa",
    NITYA: ["Viṣkambha","Prīti","Āyuṣmān","Saubhāgya","Śobhana","Atigaṇḍa","Sukarmā","Dhṛti","Śūla","Gaṇḍa","Vṛddhi","Dhruva","Vyāghāta","Harṣaṇa","Vajra","Siddhi","Vyatīpāta","Varīyān","Parigha","Śiva","Siddha","Sādhya","Śubha","Śukla","Brahma","Indra","Vaidhṛti"],
    KARM: ["Bava","Bālava","Kaulava","Taitila","Gara","Vaṇija","Viṣṭi"], KIMSTUGHNA: "Kiṃstughna", KAR_FIXED: ["Śakuni","Chatuṣpada","Nāga"],
    VARA: ["Ravivāra","Somavāra","Maṅgalavāra","Budhavāra","Guruvāra","Śukravāra","Śanivāra"],
    DHAIYYA: "dhaiyyā/panoṭi",
    Y: { Ruchaka: "Ruchaka", Bhadra: "Bhadra", Hamsa: "Haṃsa", Malavya: "Mālavya", Sasa: "Śaśa", Gajakesari: "Gajakesarī",
      Durudhara: "Durudharā", Sunapha: "Sunaphā", Anapha: "Anaphā", Ubhayachari: "Ubhayacharī", Vesi: "Veśi", Vasi: "Vāśi",
      BudhaAditya: "Budha-Āditya", ChandraMangala: "Chandra-Maṅgala", GuruChandala: "Guru-Chāṇḍāla", Amala: "Amala",
      SubhaKartari: "Śubha Kartari", PapaKartari: "Pāpa Kartari", papaNote: "softened if hemming planets are dignified or the hemmed lagna lord is strong",
      Adhi: "Adhi", Vasumati: "Vasumatī", Yogakaraka: "Yogakāraka", DharmaKarma: "Dharma-Karmādhipati Rāja", Raja: "Rāja", Dhana: "Dhana",
      Viparita: "Viparīta", Harsha: "Harṣa", Sarala: "Sarala", Vimala: "Vimala", dilutes: "which dilutes it per some texts",
      Dainya: "Dainya", Khala: "Khala", Maha: "Mahā", Lakshmi: "Lakṣmī", NichaBhanga: "Nīcha Bhaṅga", bhanga: "bhaṅga",
      KalaSarpa: "Kāla Sarpa", kalaNote: "softens/breaks if any planet is degree-conjunct a node; many lineages don't use this yoga at all",
      Kemadruma: "Kemadruma", kemaNone: "no standard cancellation found (classical lists have more; check by eye)",
      Mangal: "Maṅgal (Kuja) doṣa", mangalNote: "2nd-house count is the South convention; matching folklore, weigh accordingly" },
  },
};
const namesOf = (style) => NAMES[style === "iast" ? "iast" : "plain"];

/* ---------------- yogas: ~27 mechanical detectors ----------------
   j must have been through annotate(). -> [{ name, rule, bad, note }]; bad marks the afflicting ones. */
function yogas(j, style) {
  const T = namesOf(style).Y;
  const G = j.G, lagS = j.lagnaSign, moonS = G.Moon.sign, sunS = G.Sun.sign, BEN = j.benefics;
  const hf = (ref, s) => ((s - ref + 12) % 12) + 1;
  const Y = [];
  const flag = (g) => { const f = [];
    if (g.combust) f.push("combust");
    if (g.dig === "debilitated") f.push("debilitated");
    return f.length ? ` [${f.join(", ")}]` : ""; };
  const named = (b) => flag(G[b]).replace("[", `[${b} `);      /* where two planets are in the line, the flag says whose it is */
  const MAHA = { Mars: T.Ruchaka, Mercury: T.Bhadra, Jupiter: T.Hamsa, Venus: T.Malavya, Saturn: T.Sasa };
  for (const b in MAHA) { const g = G[b];
    if ((g.dig === "own" || g.dig === "exalted") && KENDRA.includes(g.house))
      Y.push({ name: MAHA[b], rule: `${b} ${g.dig} in kendra H${g.house}${flag(g)}` }); }
  const jh = hf(moonS, G.Jupiter.sign);
  if (KENDRA.includes(jh)) Y.push({ name: T.Gajakesari, rule: `Jupiter in kendra (${jh}) from Moon${flag(G.Jupiter)}` });
  const at = (ref, off, pool) => pool.filter(b => G[b].sign === (ref + off) % 12);
  const oth = P7.filter(b => b !== "Moon" && b !== "Sun");
  const m2 = at(moonS, 1, oth), m12 = at(moonS, 11, oth);
  if (m2.length && m12.length) Y.push({ name: T.Durudhara, rule: `${m2.join("+")} 2nd & ${m12.join("+")} 12th from Moon` });
  else if (m2.length) Y.push({ name: T.Sunapha, rule: `${m2.join("+")} in 2nd from Moon` });
  else if (m12.length) Y.push({ name: T.Anapha, rule: `${m12.join("+")} in 12th from Moon` });
  const s2 = at(sunS, 1, oth), s12 = at(sunS, 11, oth);
  if (s2.length && s12.length) Y.push({ name: T.Ubhayachari, rule: `${s2.join("+")} 2nd & ${s12.join("+")} 12th from Sun` });
  else if (s2.length) Y.push({ name: T.Vesi, rule: `${s2.join("+")} in 2nd from Sun` });
  else if (s12.length) Y.push({ name: T.Vasi, rule: `${s12.join("+")} in 12th from Sun` });
  if (sunS === G.Mercury.sign)
    Y.push({ name: T.BudhaAditya, rule: `Sun+Mercury in ${RASI[sunS]}${G.Mercury.combust ? " [Mercury combust — closeness matters]" : ""}` });
  if (moonS === G.Mars.sign) Y.push({ name: T.ChandraMangala, rule: `Moon+Mars in ${RASI[moonS]}` });
  if (G.Jupiter.sign === G.Rahu.sign)
    Y.push({ name: T.GuruChandala, rule: `Jupiter+Rahu in ${RASI[G.Jupiter.sign]} (Ketu variant not checked)`, bad: true });
  for (const [ref, label] of [[lagS, "lagna"], [moonS, "Moon"]]) {
    const occ = P7.filter(b => G[b].sign === (ref + 9) % 12);
    if (occ.length && occ.every(b => BEN.includes(b)))
      Y.push({ name: T.Amala, rule: `only benefic(s) ${occ.join("+")} in 10th from ${label}` }); }
  const h2 = P9.filter(b => G[b].sign === (lagS + 1) % 12);
  const h12 = P9.filter(b => G[b].sign === (lagS + 11) % 12);
  if (h2.length && h12.length) {
    const all = h2.concat(h12);
    if (all.every(b => BEN.includes(b)))
      Y.push({ name: T.SubhaKartari, rule: `lagna hemmed by benefics ${h12.join("+")}(12th) & ${h2.join("+")}(2nd)` });
    else if (all.every(b => !BEN.includes(b)))
      Y.push({ name: T.PapaKartari, rule: `lagna hemmed by malefics ${h12.join("+")}(12th) & ${h2.join("+")}(2nd)`, bad: true, note: T.papaNote });
  }
  if (["Mercury","Jupiter","Venus"].every(b => [6,7,8].includes(hf(moonS, G[b].sign))))
    Y.push({ name: T.Adhi, rule: "Me/Ju/Ve all in 6th–8th from Moon" });
  if (BEN.length >= 2 && BEN.every(b => UPACHAYA.includes(G[b].house)))
    Y.push({ name: T.Vasumati, rule: `all benefics (${BEN.join("+")}) in upachayas from lagna (simplified)` });
  /* lordship machinery */
  const lordsOf = {}; for (const b of P7) lordsOf[b] = [];
  for (let h = 1; h <= 12; h++) lordsOf[J_LORD[(lagS + h - 1) % 12]].push(h);
  for (const b of P7) { const l = lordsOf[b];
    if (l.some(h => [4,7,10].includes(h)) && l.some(h => [5,9].includes(h)))
      Y.push({ name: T.Yogakaraka, rule: `${b} lords kendra & trikona (H${l.join(", H")})${flag(G[b])}` }); }
  const aspS = (b, from, to) => { const n = ((to - from + 12) % 12) + 1;
    return n === 7 || (DRISHTI[b] || []).includes(n); };
  const samb = (a, b) => {
    if (G[a].sign === G[b].sign) return "conjunction";
    if (J_LORD[G[a].sign] === b && J_LORD[G[b].sign] === a) return "parivartana";
    if (aspS(a, G[a].sign, G[b].sign) && aspS(b, G[b].sign, G[a].sign)) return "mutual aspect";
    return null; };
  const lordName = (b) => `${b} (L${lordsOf[b].join(",L")})`;
  const seen = new Set();
  const pairYoga = (a, b, nm, family) => {
    if (a === b) return; const key = family + ":" + [a, b].sort().join();   /* dedupe within a family only: a pair that forms a Raja yoga can also form a Dhana yoga */
    if (seen.has(key)) return;
    const s = samb(a, b);
    if (s) { seen.add(key);
      Y.push({ name: nm, rule: `${lordName(a)} + ${lordName(b)} ${s}${named(a)}${named(b)}` }); } };
  const L = (h) => J_LORD[(lagS + h - 1) % 12];
  pairYoga(L(9), L(10), T.DharmaKarma, "raja");
  for (const a of new Set(KENDRA.map(L))) for (const b of new Set(TRIKONA.map(L))) pairYoga(a, b, T.Raja, "raja");
  for (const b of [L(5), L(9), L(1), L(11)]) pairYoga(L(2), b, T.Dhana, "dhana");
  for (const b of [L(5), L(9), L(1)]) pairYoga(L(11), b, T.Dhana, "dhana");
  const VIP = { 6: T.Harsha, 8: T.Sarala, 12: T.Vimala };
  for (const h of DUSTHANA) { const lord = L(h), g = G[lord], lh = hf(lagS, g.sign);
    if (DUSTHANA.includes(lh))
      Y.push({ name: `${T.Viparita} (${VIP[h]})`, rule: `L${h} ${lord} in dusthana H${lh}` +
        (lordsOf[lord].length > 1 ? ` — also L${lordsOf[lord].filter(x => x !== h).join(",L")}, ${T.dilutes}` : "") }); }
  const ex = new Set();
  for (const a of P7) { const D = J_LORD[G[a].sign];
    if (D === a) continue;
    if (J_LORD[G[D].sign] === a) { const key = [a, D].sort().join();
      if (ex.has(key)) continue; ex.add(key);
      const ha = hf(lagS, G[a].sign), hd = hf(lagS, G[D].sign);
      const cls = (DUSTHANA.includes(ha) || DUSTHANA.includes(hd)) ? "Dainya" : (ha === 3 || hd === 3) ? "Khala" : "Maha";
      Y.push({ name: `${T[cls]} Parivartana`, rule: `${a}(H${ha}) ⇄ ${D}(H${hd})`, bad: cls !== "Maha" }); } }
  { const l9 = L(9), g = G[l9];
    if ((g.dig === "own" || g.dig === "exalted") && (KENDRA.includes(g.house) || TRIKONA.includes(g.house)))
      Y.push({ name: T.Lakshmi, rule: `L9 ${l9} ${g.dig} in H${g.house} (simplified: lagna-lord strength not scored)` }); }
  for (const b of P7) { const g = G[b];
    if (g.dig !== "debilitated") continue;
    const conds = [], disp = J_LORD[g.sign];
    const inKen = (x) => KENDRA.includes(hf(lagS, G[x].sign)) || KENDRA.includes(hf(moonS, G[x].sign));
    if (inKen(disp)) conds.push(`dispositor ${disp} in kendra from lagna/Moon`);
    const exalter = Object.keys(J_EXALT).find(e => J_EXALT[e] === g.sign);
    if (exalter && exalter !== b && inKen(exalter)) conds.push(`${exalter} (exalted in ${RASI[g.sign]}) in kendra`);
    if (J_LORD[G[disp].sign] === b) conds.push(`exchange with dispositor ${disp}`);
    if (conds.length) Y.push({ name: T.NichaBhanga, rule: `${b} debilitated in ${RASI[g.sign]}; ${conds.join("; ")}` });
    else Y.push({ name: "(debilitation)", rule: `${b} debilitated in ${RASI[g.sign]}, no ${T.bhanga} condition met`, bad: true }); }
  { const r0 = G.Rahu.lon, k0 = G.Ketu.lon;
    const inArc = (x, a, b) => ((x - a + 360) % 360) < ((b - a + 360) % 360);
    const s1 = P7.every(b => inArc(G[b].lon, r0, k0)), s2b = P7.every(b => inArc(G[b].lon, k0, r0));
    if (s1 || s2b) Y.push({ name: T.KalaSarpa, rule: `all seven grahas within the ${s1 ? "Rahu→Ketu" : "Ketu→Rahu"} arc`, bad: true, note: T.kalaNote }); }
  { const pool = ["Mars","Mercury","Jupiter","Venus","Saturn"];
    const near = pool.some(b => [0,1,11].includes((G[b].sign - moonS + 12) % 12));
    if (!near) {
      const canc = [];
      if (pool.concat(["Sun"]).some(b => KENDRA.includes(hf(moonS, G[b].sign)))) canc.push("planet in kendra from Moon");
      if (KENDRA.includes(hf(lagS, moonS))) canc.push("Moon in kendra from lagna");
      if (aspS("Jupiter", G.Jupiter.sign, moonS)) canc.push("Jupiter aspects Moon");
      Y.push({ name: T.Kemadruma, rule: "no planet conjunct or 2nd/12th from Moon (Sun & nodes excluded)", bad: true,
        note: canc.length ? `cancelled/softened: ${canc.join("; ")}` : T.kemaNone }); } }
  { const refs = [["lagna", lagS], ["Moon", moonS], ["Venus", G.Venus.sign]];
    const hits = refs.map(([l, s]) => [l, hf(s, G.Mars.sign)]).filter(([, h]) => [1,2,4,7,8,12].includes(h));
    if (hits.length) { const soft = G.Mars.dig === "own" || G.Mars.dig === "exalted";
      Y.push({ name: T.Mangal, rule: `Mars in H${hits.map(([l, h]) => `${h} from ${l}`).join(", H")}`, bad: true,
        note: (soft ? `softened: Mars ${G.Mars.dig}; ` : "") + T.mangalNote }); } }
  return Y;
}

/* ---------------- vimshottari mahadashas and antardashas ---------------- */
const DASHA_YEAR_MS = 365.25 * 864e5;
function antardashas(md, nowMs, unborn) {     /* md: one mahadasha from vimshottari() -> nine { lord, start, end, current } */
  const ads = []; let a0 = md.start;
  for (let k = 0; k < 9; k++) {
    const [lord, yrs] = DASHA[(md.idx + k) % 9], len = md.yrs * yrs / 120 * DASHA_YEAR_MS;
    ads.push({ lord, start: a0, end: a0 + len, current: !unborn && nowMs >= a0 && nowMs < a0 + len });
    a0 += len;
  }
  return ads;
}
/* the nine pratyantardashas (sub-sub-periods) of one antardasha: from the antardasha's own lord, each lord's share of 120.
   ad: { lord, start, end } -> nine { lord, start, end }; the last one ends with the antardasha, exactly */
function pratyantardashas(ad) {
  const i0 = DASHA.findIndex(d => d[0] === ad.lord), len = ad.end - ad.start, out = []; let t = ad.start;
  for (let k = 0; k < 9; k++) {
    const [lord, yrs] = DASHA[(i0 + k) % 9], end = k === 8 ? ad.end : t + len * yrs / 120;
    out.push({ lord, start: t, end }); t = end;
  }
  return out;
}
/* moonLon sidereal; utMs birth, nowMs as-of. -> { balance: { lord, years }, mds: [{ lord, yrs, start, end, idx, current, ads }],
   curMd (the running mahadasha, or the first one when none is running), ads (curMd's antardashas),
   ended (the end of the round, ms, when `nowMs` lies past it: the nine periods last 120 years from the START of the
   first one, which is up to 20 years before the birth, so a person can outlive the round from the age of 100; else null) } */
function vimshottari(moonLon, utMs, nowMs, unborn) {
  const mn = nakOf(moonLon), li = mn.i % 9;
  let t0 = utMs - mn.frac * DASHA[li][1] * DASHA_YEAR_MS;
  const mds = [];
  for (let k = 0; k < 9; k++) {
    const [lord, yrs] = DASHA[(li + k) % 9], end = t0 + yrs * DASHA_YEAR_MS;
    const md = { lord, yrs, start: t0, end, idx: (li + k) % 9, current: !unborn && nowMs >= t0 && nowMs < end };
    md.ads = antardashas(md, nowMs, unborn);
    mds.push(md);
    t0 = end;
  }
  const curMd = mds.find(x => x.current) || mds[0];
  return { balance: { lord: DASHA[li][0], years: (1 - mn.frac) * DASHA[li][1] }, mds, curMd, ads: curMd.ads, ended: !unborn && nowMs >= t0 ? t0 : null };
}

/* ---------------- birth panchanga (sidereal Sun and Moon) ----------------
   o: { sunL, moonL (sidereal), date "YYYY-MM-DD", ut, lat, lon, clockoff }. The vara is the civil weekday;
   riseVara is the sunrise-based one, filled only when it differs (extras.js sunriseWeekday, same search as shadbala.js). */
function panchanga(A, o, style) {
  const N = namesOf(style);
  const el = (o.moonL - o.sunL + 360) % 360, ti = Math.floor(el / 12);
  const tname = ti === 14 ? N.PURNIMA : ti === 29 ? N.AMAVASYA : N.TITHI[ti % 15];
  const kk = Math.floor(el / 6);
  const civilWd = new Date(o.date + "T12:00:00Z").getUTCDay();
  let riseWd = null; try { riseWd = X.sunriseWeekday(A, o.ut, o.lat, o.lon, o.clockoff); } catch (err) { riseWd = null; }
  return {
    vara: N.VARA[civilWd],
    riseVara: riseWd !== null && riseWd !== undefined && riseWd !== civilWd ? N.VARA[riseWd] : "",
    paksha: ti < 15 ? N.SHUKLA : N.KRISHNA, tithi: tname,
    ny: N.NITYA[Math.floor(((o.sunL + o.moonL) % 360) / (360 / 27))],
    kar: kk === 0 ? N.KIMSTUGHNA : kk >= 57 ? N.KAR_FIXED[kk - 57] : N.KARM[(kk - 1) % 7],
  };
}

/* ---------------- Sadhe Sati: transit Saturn against the natal Moon sign ----------------
   o: { moonSign, satNow (tropical Saturn at the as-of instant), asof (Date) } -> { satSign, h, phase } */
function sadheSati(A, o, style) {
  const sat = sidereal(o.satNow, lahiri(A, o.asof));
  const sh = ((Math.floor(sat / 30) - o.moonSign + 12) % 12) + 1;
  return { satSign: Math.floor(sat / 30), h: sh,
    phase: sh === 12 ? "ACTIVE — first (rising) phase" : sh === 1 ? "ACTIVE — second (peak) phase"
         : sh === 2 ? "ACTIVE — third (setting) phase" : sh === 4 || sh === 8 ? `${namesOf(style).DHAIYYA} (Saturn ${sh}th from Moon)` : "not active" };
}

/* ---------------- data for the drawn charts (North Indian diamond, South Indian grid) ----------------
   -> { lagnaSign, bySign: 12 lists of { body, ab, deg, rx } (whole degrees in the sign; rx never set for the Lagna),
        houseSigns: the sign in each of the twelve houses, first house first }. useNav = the navamsa chart. */
function chartLayout(j, useNav) {
  const bySign = Array.from({ length: 12 }, () => []);
  for (const g of j.grahas)
    bySign[useNav ? g.nav : g.sign].push({ body: g.body, ab: GRAHA_AB[g.body], deg: Math.floor(g.lon % 30), rx: !!(g.rx && g.body !== "Lagna") });
  const lagnaSign = useNav ? j.grahas[0].nav : j.lagnaSign;
  return { lagnaSign, bySign, houseSigns: Array.from({ length: 12 }, (_, h) => (lagnaSign + h) % 12) };
}

/* ---------------- shadbala.js input ---------------- */
function shadbalaInput(j, o) {
  const trop = {}; for (const b of P7) trop[b] = o.rows.find(x => x.body === b).lon;
  return { ut: o.ut, lat: o.lat, lon: o.lon, clockoff: o.clockoff, ayan: j.ayan, trop, asc: o.asc, mc: o.mc };
}

/* ---------------- English for the Sanskrit terms (chart.js --gloss) ----------------
   glossLine(line, mark, extra): one printed line of the Jyotish section (either spelling) with the English in ‹ › after each term,
   the first time the term stands in that line. mark(term, english) -> text, for a caller that wants another form (the site's
   spans); extra: more terms, { term: english } (synastry.js: the matching). Rows of the strength table get it at the end, so the columns stay straight;
   the varga and ashtakavarga tables print three-letter signs, which GLOSS_KEY explains once at the top. A term is matched
   whole and the longest one wins ("Siddhi yoga" before "yoga"). A new Sanskrit word in the printout needs an entry here:
   tests-torture-jyotish.js looks for terms without one. */
const EN = {
  SIGN: ["Aries","Taurus","Gemini","Cancer","Leo","Virgo","Libra","Scorpio","Sagittarius","Capricorn","Aquarius","Pisces"],
  NAK: ["horse riders","the bearer","the cutter","the red one","deer's head","the moist one","return of the light","the nourisher","the entwiner",
        "the mighty","former reddish one","latter reddish one","the hand","the bright one","the independent one","the forked one","after success","the eldest",
        "the root","former unconquered","latter unconquered","hearing","the wealthiest","a hundred healers","former lucky feet","latter lucky feet","the prosperous"],
  TITHI: ["1st lunar day","2nd lunar day","3rd lunar day","4th lunar day","5th lunar day","6th lunar day","7th lunar day","8th lunar day","9th lunar day",
          "10th lunar day","11th lunar day","12th lunar day","13th lunar day","14th lunar day"],
  NITYA: ["door-bolt","affection","long life","good fortune","splendour","great danger","good deeds","steadiness","spear","knot","growth","constancy","a blow","delight",
          "thunderbolt","success","calamity","ease","iron bar","auspicious","accomplished","achievable","good","bright","the creator","king of the gods","discord"],
  KARM: ["lion","tiger","boar","donkey","elephant","merchant","the inauspicious one, also called Bhadra"], KAR_FIXED: ["bird","four-footed","serpent"],
  VARA: ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"],
  Y: { Ruchaka: "Mars strong and angular", Bhadra: "Mercury strong and angular", Hamsa: "Jupiter strong and angular", Malavya: "Venus strong and angular", Sasa: "Saturn strong and angular",
    Gajakesari: "elephant and lion", Durudhara: "planets both sides of the Moon", Sunapha: "planet after the Moon", Anapha: "planet before the Moon",
    Ubhayachari: "planets both sides of the Sun", Vesi: "planet after the Sun", Vasi: "planet before the Sun", BudhaAditya: "Mercury with the Sun", ChandraMangala: "Moon with Mars",
    GuruChandala: "Jupiter with the north node", Amala: "spotless", SubhaKartari: "hemmed in by benefics", PapaKartari: "hemmed in by malefics", Adhi: "commander", Vasumati: "wealthy",
    Yogakaraka: "one planet that makes a success yoga alone", DharmaKarma: "royal union of the 9th and 10th lords", Raja: "royal: rank and success", Dhana: "wealth",
    Viparita: "reversal: gain out of trouble", Harsha: "joy, from the 6th lord", Sarala: "straight, from the 8th lord", Vimala: "pure, from the 12th lord", Lakshmi: "goddess of fortune",
    NichaBhanga: "fall cancelled", bhanga: "cancellation", KalaSarpa: "serpent of time", Kemadruma: "lonely Moon", Mangal: "Mars affliction, in marriage matching" },
};
const GLOSS_KEY = [
  "Key to the short forms: " + RASI3.map((r, i) => `${r} ${EN.SIGN[i]}`).join(" \u00B7 "),
  "Divisions: D1 birth chart \u00B7 D2 wealth \u00B7 D3 siblings \u00B7 D4 home \u00B7 D7 children \u00B7 D9 marriage, inner strength \u00B7 D10 career \u00B7 D12 parents \u00B7 D16 comforts \u00B7 D20 devotion \u00B7 " +
  "D24 learning \u00B7 D27 strengths \u00B7 D30 misfortunes \u00B7 D40 mother's line \u00B7 D45 father's line \u00B7 D60 past karma",
];
const ROW_EN = { uchcha: "exaltation", saptavargaja: "dignity in seven divisions", ojayugma: "odd or even sign", kendradi: "angular house", drekkana: "third of the sign", Sthana: "strength of position",
  Dig: "strength of direction", nathonnatha: "day or night", paksha: "phase of the Moon", tribhaga: "third of the day or night", abda: "lord of the year", masa: "lord of the month", vara: "lord of the weekday",
  hora: "lord of the hour", ayana: "north or south declination", yuddha: "planetary war", Kala: "strength of time", Cheshta: "strength of motion", Naisargika: "natural strength", Drik: "strength from aspects",
  Rupas: "total in units of 60", SAV: "all seven rows summed" };
/* the words of the site's own sentences (app.js), in its spelling */
const EN_SITE = { "pañchāṅga": "five limbs of the day", "vāra": "weekday", "karaṇa": "half lunar day", "Sāḍhe Sātī": "Saturn's seven and a half years", "Vimśottarī": "120-year planetary periods",
  "mahādaśās": "great periods", "mahādaśā": "great period", "Antardaśās": "sub-periods", "daśā": "period", "Graha dṛṣṭi": "aspects of the planets", "dṛṣṭi": "aspects", "ayanāṃśa": "gap between the zodiacs", "Rāhu": "north node",
  "bhāvas": "houses", "Ṣoḍaśāmśa": "sixteenth", "Vimśāmśa": "twentieth", "Chaturvimśāmśa": "twenty-fourth", "Bhāmśa": "twenty-seventh", "Khavedāmśa": "fortieth", "Akṣavedāmśa": "forty-fifth", "Ṣaṣṭyamśa": "sixtieth" };
let glossTable = null;
function glossTerms() {
  if (glossTable) return glossTable;
  const t = Object.assign({}, EN_SITE);
  for (const style of ["iast", "plain"]) glossNames(NAMES[style], t);
  return (glossTable = t);
}
function glossNames(N, t) {
  const add = (names, en, tail) => names.forEach((n, i) => { t[n + (tail || "")] = en[i]; });
  add(RASI, EN.SIGN); add(NAKS, EN.NAK); add(N.TITHI, EN.TITHI); add(N.NITYA, EN.NITYA, " yoga"); for (const k of [" karana", " karaṇa"]) { add(N.KARM, EN.KARM, k); add(N.KAR_FIXED, EN.KAR_FIXED, k); t[N.KIMSTUGHNA + k] = "insect"; } add(N.VARA, EN.VARA);
  for (const k in EN.Y) t[N.Y[k]] = EN.Y[k];
  for (const [k, en] of [["Maha", "great exchange of signs"], ["Khala", "mixed exchange of signs, 3rd house"], ["Dainya", "poor exchange of signs, 6th, 8th or 12th house"]]) t[N.Y[k] + " Parivartana"] = en;
  return Object.assign(t, {
    [N.PURNIMA]: "full moon", [N.AMAVASYA]: "new moon", [N.SHUKLA]: "waxing half", [N.KRISHNA]: "waning half", [N.DHAIYYA]: "the lesser two and a half years",
    JYOTISH: "Vedic astrology", ayanamsa: "gap between the zodiacs", Rahu: "north node", Ketu: "south node", Lagna: "Ascendant", lagna: "Ascendant", Vargas: "divisional charts", vargottama: "same sign in D1 and D9",
    "Vimsopaka bala": "strength over the divisions", Shodashavarga: "sixteen divisions", "Chara karakas": "movable significators", Ashtakavarga: "eight-point support", bindus: "points", Shadbala: "six-fold strength",
    virupas: "strength points", rupa: "unit of 60", hora: "planetary hour", Drik: "aspect strength", Tribhaga: "third of the day", Vara: "weekday", Hora: "planetary hour", Kala: "strength of time",
    Panchanga: "five limbs of the day", vara: "weekday", "Sadhe Sati": "Saturn's seven and a half years", Vimshottari: "120-year planetary periods", dasha: "period", mahadasha: "great period", Drishti: "aspects",
    Yogas: "planetary combinations", kendra: "angular house", trikona: "trinal house", dusthana: "house of trouble", upachayas: "houses of growth", parivartana: "exchange of signs", dispositor: "lord of its sign",
    grahas: "planets", karaka: "significator", yoga: "combination", "Jagannatha Hora": "a Jyotish program" });
}
const reCache = new Map();
function termRe(T, key) {
  if (!reCache.has(key)) reCache.set(key, new RegExp("(?<![\\p{L}\\p{N}_.])(?:" + Object.keys(T).sort((a, b) => b.length - a.length).map((k) => k.replace(/[.*+?^${}()|[\]\\\/]/g, "\\$&")).join("|") + ")(?![\\p{L}\\p{N}_])", "gu"));
  return reCache.get(key);
}
function glossLine(line, mark, extra) {
  const say = mark || ((m, en) => m ? `${m} ‹${en}›` : `   = ${en}`);
  const row = line.match(/^ {2,4}([A-Za-z]+) +-?\d+(?:\.\d+)?\*?(?: +-?\d+(?:\.\d+)?\*?){6,}/);      /* a row of figures: the English goes to the end */
  if (row) return ROW_EN[row[1]] ? line + say("", ROW_EN[row[1]]) : line;
  if (/^ +\S+(?: +[A-Z][a-z]{2}){7,}/.test(line)) return line.replace(/ vargottama$/, " " + say("vargottama", "same sign in D1 and D9"));      /* a row of signs: GLOSS_KEY */
  const T = extra ? Object.assign({}, glossTerms(), extra) : glossTerms(), seen = new Set();
  return line.replace(termRe(T, extra || glossTerms), (m) => { if (seen.has(m)) return m; seen.add(m); return say(m, T[m]); });
}

/* ---------------- everything for one chart ---------------- */
function compute(A, o, style) {
  const j = positions(A, o);
  annotate(j);
  j.vargas = vargaTable(j.grahas);
  j.yogas = yogas(j, style);
  const d = vimshottari(j.G.Moon.lon, o.ut.getTime(), o.asof.getTime(), o.unborn);
  j.balance = d.balance; j.mds = d.mds; j.curMd = d.curMd; j.ads = d.ads; j.dashaEnded = d.ended;
  j.asp = drishti(j.grahas);
  j.panch = panchanga(A, { sunL: j.G.Sun.lon, moonL: j.G.Moon.lon, date: o.date, ut: o.ut, lat: o.lat, lon: o.lon, clockoff: o.clockoff }, style);
  j.sadhe = sadheSati(A, { moonSign: j.G.Moon.sign, satNow: o.satNow, asof: o.asof }, style);
  j.unborn = o.unborn;
  j.sbIn = shadbalaInput(j, o);
  return j;
}

const API = { compute, positions, annotate, yogas, vimshottari, antardashas, pratyantardashas, drishti, panchanga, sadheSati, chartLayout, shadbalaInput,
  vargaSignAt, vargaSigns, vargaTable, navamsaSign, nakOf, lahiri, lahiriMean, meanNode, meanNodeRaw, sidereal, sidDegMin, ayanDegMin, fmtYM, namesOf, glossLine, GLOSS_KEY,
  RASI, RASI3, NAKS, DASHA, GRAHA_AB, VARGA_ORDER, DRISHTI, J_EXALT, J_LORD, COMBUST_ORB, DASHA_YEAR_MS };
if (IS_NODE) module.exports = API; else window.SeidanJyotish = API;
})();
