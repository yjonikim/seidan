// Second review of the strike calendar page, in a real browser. Not part of the normal test run.
//   mkdir /tmp/pw && cd /tmp/pw && npm i playwright-core          (outside the repo)
//   python3 -m http.server 8792                                   (in the repo folder)
//   PW=/tmp/pw/node_modules/playwright-core node review/elect_page_review2.js [scenario,scenario]
// Scenarios: corrupt nostorage sets stale inputs finderpool keyboard network narrow. A line starting BAD is a
// finding of REVIEW-ELECT-2.md that is still open; ok lines are things that held. All data is invented.
const { chromium } = require(process.env.PW || "/tmp/pw/node_modules/playwright-core");
const URL = process.env.ELECT_URL || "http://localhost:8792/elect.html", only = process.argv[2];
const out = (name, ok, info) => console.log(ok ? "ok  " : "BAD ", name, info === undefined ? "" : JSON.stringify(info).slice(0, 500));
(async () => {
  const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
  async function open(store, opt = {}) {
    const ctx = opt.ctx || await b.newContext({ viewport: { width: opt.w || 1100, height: 900 }, timezoneId: "America/New_York" });
    if (store) await ctx.addInitScript((s) => { if (!sessionStorage.getItem("seeded")) { for (const k in s) localStorage.setItem(k, s[k]); sessionStorage.setItem("seeded", "1"); } }, store);
    if (opt.init) await ctx.addInitScript(opt.init);
    const p = await ctx.newPage(); p.errs = []; p.on("pageerror", (e) => p.errs.push(e.message)); p.on("console", (m) => { if (m.type() === "error" && !/favicon/.test(m.text() + m.location().url)) p.errs.push("console: " + m.text()); });
    await p.goto(URL); p.ready = await p.waitForFunction(() => document.body.dataset.ready, null, { timeout: opt.t || 30000 }).then(() => true, () => false);
    await p.evaluate(() => { for (const d of document.querySelectorAll("details")) d.open = true; });
    return p;
  }
  const settle = async (p) => { await p.waitForTimeout(150); await p.waitForFunction(() => !document.body.classList.contains("working"), null, { timeout: 60000 }).catch(() => {}); };
  const status = (p) => p.textContent("#status");
  const S = {};

  S.corrupt = async () => {
    const PROF = JSON.stringify({ "Invented <b>One</b>": { date: "2001-02-03", time: "04:05", clockoff: 0, stdoff: 0, lat: 10, lon: 20, gender: "female" }, bad: 5, half: { date: "x" } });
    const cases = {
      "v1 not JSON": { "calculador.elect.v1": "{oops" }, "v1 number": { "calculador.elect.v1": "5" }, "v1 array": { "calculador.elect.v1": "[1,2]" }, "v1 string": { "calculador.elect.v1": '"hello"' },
      "v1 wrong types": { "calculador.elect.v1": JSON.stringify({ rules: "x", pool: "Moon", tz: 42, view: { mode: "year", year: "2027" }, place: { lat: null, lon: null }, open: 5, finder: { asc: "x", pool: 5, min: "z", moon: {} }, showAll: "no" }) },
      "v1 rules odd": { "calculador.elect.v1": JSON.stringify({ rules: { retro: "banana", orbIn: 1e9, orbOut: -4, wakeFrom: 23, wakeTo: 2, clearH: "8", cutH: null, voidBy: 30, combDeg: NaN, wakeFrom2: 1, mSlowSpeed: 0, partH: 100 }, pool: ["Natal", "Pluto", 7, null], tz: "Mars/Olympus", view: { mode: "custom", from: "2027-02-30", to: "2027-03-01" } }) },
      "v1 fractional hours": { "calculador.elect.v1": JSON.stringify({ rules: { wakeFrom: 7.5, wakeTo: 23.25, clearH: 3.3 }, view: { mode: "year", year: 2027.6 } }) },
      "v1 old format (first version)": { "calculador.elect.v1": JSON.stringify({ retro: "strike", year: 2027, tz: "America/New_York", rules: null }) },
      "sets number": { "calculador.elect.sets.v1": "5" }, "sets string": { "calculador.elect.sets.v1": '"abc"' }, "sets array": { "calculador.elect.sets.v1": "[1,[2]]" }, "sets true": { "calculador.elect.sets.v1": "true" },
      "sets odd entries": { "calculador.elect.sets.v1": JSON.stringify({ a: null, b: 5, "<img src=x onerror=window.__x=1>": { retro: "off" }, "own:own": [], constructor: { retro: "shade" } }) },
      "natal garbage": { "calculador.elect.natal.v1": "[[]]" }, "natal string": { "calculador.elect.natal.v1": '"x"' }, "natal extreme": { "calculador.elect.natal.v1": JSON.stringify({ name: "<script>window.__x=1</script><img src=x onerror=window.__x=1>", date: "1583-01-01", time: "00:00", clockoff: -14, lat: 89.9999, lon: 180 }) },
      "natal half": { "calculador.elect.natal.v1": JSON.stringify({ date: "2001-02-03" }) },
      "profiles odd": { "calculador.profiles.v1": PROF }, "profiles array": { "calculador.profiles.v1": "[1]" }, "profiles string": { "calculador.profiles.v1": '"zz"' },
    };
    for (const name in cases) {
      const store = { "calculador.profiles.v1": PROF, "calculador.gloss": "1", "calculador.blind.v1": "{\"x\":1}", ...cases[name] }, p = await open(store);
      const st = await status(p);
      /* exercise: save a set, pick sets, delete, year buttons, natal use */
      await p.fill("#setName", "mine"); await p.click("#saveSet"); await settle(p);
      const opts = await p.evaluate(() => [...document.querySelectorAll("#set option")].map((o) => o.value));
      for (const o of opts.slice(0, 8)) { await p.selectOption("#set", o).catch(() => {}); await settle(p); }
      const y0 = await p.inputValue("#year"); if (await p.isVisible("#nextY")) { await p.click("#nextY"); await settle(p); }
      const y1 = await p.inputValue("#year");
      const after = await p.evaluate(() => ({ prof: localStorage.getItem("calculador.profiles.v1"), gloss: localStorage.getItem("calculador.gloss"), blind: localStorage.getItem("calculador.blind.v1"), keys: Object.keys(localStorage).sort(), x: window.__x, sets: localStorage.getItem("calculador.elect.sets.v1"), note: document.querySelector("#setNote").textContent, html: document.body.innerHTML.includes("<img src=\"x\"") }));
      out(`corrupt: ${name}: opens, no errors`, p.ready && !p.errs.length, { ready: p.ready, errs: p.errs, st });
      out(`corrupt: ${name}: main-site keys untouched, no script ran`, after.prof === store["calculador.profiles.v1"] && after.gloss === "1" && after.blind === "{\"x\":1}" && !after.x && !after.keys.some((k) => !/^calculador\.(elect\.|profiles\.v1$|gloss$|blind\.v1$)/.test(k)), after.keys);
      out(`corrupt: ${name}: saving a set works and says so truthfully`, /Saved/.test(after.note) ? (after.sets || "").includes("mine") : true, { note: after.note, sets: (after.sets || "").slice(0, 120) });
      out(`corrupt: ${name}: next-year button moves the year`, !y0 || +y1 === +y0 + 1 || !(await p.isVisible("#nextY")), [y0, y1]);
      await p.context().close();
    }
  };

  S.nostorage = async () => {
    for (const [name, init] of [["getItem/setItem throw", () => { Storage.prototype.getItem = () => { throw new Error("denied"); }; Storage.prototype.setItem = () => { throw new Error("denied"); }; Storage.prototype.removeItem = () => { throw new Error("denied"); }; }],
      ["localStorage getter throws", () => { Object.defineProperty(window, "localStorage", { get() { throw new DOMException("denied", "SecurityError"); } }); }],
      ["quota: setItem throws only", () => { Storage.prototype.setItem = () => { throw new DOMException("full", "QuotaExceededError"); }; }]]) {
      const ctx = await b.newContext({ viewport: { width: 1100, height: 900 } }); await ctx.addInitScript(init);
      const p = await open(null, { ctx }); await p.click("#nextY"); await settle(p); await p.fill("#setName", "mine"); await p.click("#saveSet"); await settle(p);
      await p.fill("#n-date", "2001-02-03"); await p.fill("#n-time", "04:05"); await p.fill("#n-clockoff", "0"); await p.fill("#n-lat", "10"); await p.fill("#n-lon", "20"); await p.click("#natalUse"); await settle(p);
      await p.click("#natalOff").catch(() => {}); await settle(p);
      out(`no storage (${name}): works, no errors, says settings are not kept`, p.ready && !p.errs.length && /would not save/.test(await status(p)), { errs: p.errs, st: await status(p), note: await p.textContent("#setNote") });
      await ctx.close();
    }
  };

  S.sets = async () => {
    const p = await open(null);
    await p.check("#showAll"); await settle(p);
    await p.fill('input[data-key="wakeFrom"]', "6"); await p.dispatchEvent('input[data-key="wakeFrom"]', "change"); await settle(p);
    await p.fill("#setName", "Early bird"); await p.click("#saveSet"); await settle(p);
    let v = await p.inputValue("#set"), del = await p.isVisible("#delSet");
    out("sets: a saved set that changes only the waking hours is shown as chosen and can be deleted", v === "own:Early bird" && del, { chosen: v, deleteShown: del });
    await p.selectOption("#set", "own:Early bird"); await settle(p); v = await p.inputValue("#set"); del = await p.isVisible("#delSet");
    out("sets: ... also after picking it from the list", v === "own:Early bird" && del, { chosen: v, deleteShown: del });
    /* overwrite silently? */
    await p.selectOption('select[data-mode="retro"]', "shade"); await settle(p); await p.fill("#setName", "Early bird"); await p.click("#saveSet"); await settle(p);
    out("sets: saving under an existing name (note text)", true, await p.textContent("#setNote"));
    /* edit numbers after picking a built-in set, then switch sets: dials and result agree */
    await p.selectOption("#set", "strict"); await settle(p); await p.fill('input[data-key="orbIn"]', "2"); await p.dispatchEvent('input[data-key="orbIn"]', "change"); await settle(p);
    const a = await p.evaluate(() => ({ set: document.querySelector("#set").value, R: SeidanElectPage.state().S.R.orbIn, C: SeidanElectPage.state().C.res.rules.orbIn, wake: SeidanElectPage.state().S.R.wakeFrom }));
    out("sets: editing after Strict reads Custom, result uses the dial", a.set === "custom" && a.R === 2 && a.C === 2, a);
    await p.selectOption("#set", "own:Early bird"); await settle(p);
    const dials = await p.evaluate(() => { const S = SeidanElectPage.state(), bad = []; for (const i of document.querySelectorAll("input[data-key]")) if (+i.value !== S.C.res.rules[i.dataset.key]) bad.push([i.dataset.key, i.value, S.C.res.rules[i.dataset.key]]); for (const i of document.querySelectorAll("input[data-rule]")) if (i.checked !== (S.C.res.rules[i.dataset.rule] !== "off")) bad.push(i.dataset.rule); return bad; });
    out("sets: after switching sets every dial shows what the result was computed with", !dials.length, dials);
    /* reload keeps set */
    await p.reload(); await p.waitForFunction(() => document.body.dataset.ready); const keep = await p.evaluate(() => [document.querySelector("#set").value, localStorage.getItem("calculador.elect.sets.v1").length]);
    out("sets: reload keeps the own set and the rules in force", /own:Early bird/.test(keep[0]), keep);
    /* names */
    for (const n of ["__proto__", "<b>x</b>&\"'", "common", "  "]) { await p.evaluate(() => document.querySelector('details[data-fold="sets"]').open = true); await p.fill("#setName", n); await p.click("#saveSet"); await settle(p); const note = await p.textContent("#setNote"), stored = await p.evaluate((n) => { const o = JSON.parse(localStorage.getItem("calculador.elect.sets.v1")); return Object.prototype.hasOwnProperty.call(o, n); }, n), listed = await p.evaluate((n) => [...document.querySelectorAll("#set option")].some((o) => o.value === "own:" + n), n);
      out(`sets: name ${JSON.stringify(n)}: said saved <=> really stored and listed`, /Saved/.test(note) === stored && stored === listed, { note, stored, listed, errs: p.errs }); }
    out("sets: no page errors", !p.errs.length, p.errs);
    /* two tabs */
    const ctx = p.context(), q = await ctx.newPage(); await q.goto(URL); await q.waitForFunction(() => document.body.dataset.ready); await q.evaluate(() => { for (const d of document.querySelectorAll("details")) d.open = true; });
    await p.fill("#setName", "From tab one"); await p.click("#saveSet"); await q.fill("#setName", "From tab two"); await q.click("#saveSet");
    const both = await q.evaluate(() => Object.keys(JSON.parse(localStorage.getItem("calculador.elect.sets.v1"))));
    out("two tabs: a set saved in one tab survives a save in the other", both.includes("From tab one") && both.includes("From tab two"), both);
    await ctx.close();
  };

  S.stale = async () => {
    const p = await open(null);
    await p.check("#custom"); await settle(p); await p.fill("#from", "2027-03-01"); await p.dispatchEvent("#from", "change"); await p.fill("#to", "2027-04-30"); await p.dispatchEvent("#to", "change"); await settle(p);
    const cells0 = await p.evaluate(() => document.querySelector("#cal").textContent.length);
    await p.fill("#to", "2027-02-01"); await p.dispatchEvent("#to", "change"); await settle(p);
    const st = await status(p), shown = await p.evaluate(() => ({ months: [...document.querySelectorAll("section.mo h2")].map((h) => h.textContent), sum: document.querySelector("#sum").textContent.slice(0, 40) }));
    out("stale: with an invalid range the old calendar is not left on screen as if current", shown.months.length === 0, { st, shown });
    await p.selectOption("#set", "strict"); await settle(p);
    const s2 = await p.evaluate(() => ({ dial: SeidanElectPage.state().S.R.orbIn, shown: SeidanElectPage.state().C.res.rules.orbIn, chips: document.querySelector("#chips").textContent.slice(0, 80), cal: document.querySelectorAll("section.mo").length }));
    out("stale: rules changed while the range is invalid: calendar on screen matches the dials", s2.cal === 0 || s2.dial === s2.shown, s2);
    /* year typed out of range */
    await p.uncheck("#custom"); await settle(p); await p.fill("#year", "2500"); await p.dispatchEvent("#year", "change"); await settle(p);
    out("year 2500: refused with a message", /1900 to 2100/.test(await status(p)), [await status(p), await p.evaluate(() => document.querySelectorAll("section.mo").length + " months still shown")]);
    await p.reload(); await p.waitForFunction(() => document.body.dataset.ready); out("no page errors", !p.errs.length, p.errs);
    /* finder jumps: a result outside the custom range replaces the range */
    await p.context().close();
  };

  S.inputs = async () => {
    const p = await open(null);
    const tryNatal = async (f) => { for (const k of ["name", "date", "time", "clockoff", "lat", "lon"]) { await p.evaluate(([k, v]) => { document.querySelector("#n-" + k).value = v; }, [k, f[k] == null ? "" : f[k]]); } await p.click("#natalUse"); await settle(p); return { err: await p.isVisible("#natalErr") ? await p.textContent("#natalErr") : null, note: await p.textContent("#natalNote"), row: await p.evaluate(() => !!SeidanElectPage.state().C.res.strips.Natal) }; };
    const base = { name: "Invented", date: "2001-02-03", time: "04:05", clockoff: "0", lat: "10", lon: "20" };
    for (const [n, f] of [["empty", {}], ["no time", { ...base, time: "" }], ["lat 90", { ...base, lat: "90" }], ["lat 89.99", { ...base, lat: "89.99" }], ["lat -89.99", { ...base, lat: "-89.99" }], ["offset 15", { ...base, clockoff: "15" }], ["offset -13.5", { ...base, clockoff: "-13.5" }], ["year 1582", { ...base, date: "1582-06-01" }], ["year 1583", { ...base, date: "1583-01-01" }], ["year 2999", { ...base, date: "2999-12-31" }],
      ["html name", { ...base, name: "<img src=x onerror=window.__x=1><script>window.__x=2</script>" }]]) { const r = await tryNatal(f); out(`natal ${n}`, !p.errs.length, r); }
    out("html name rendered as text, nothing ran", !(await p.evaluate(() => window.__x)) && (await p.textContent("#natalNote")).includes("<img"), await p.textContent("#natalNote"));
    /* huge / odd ranges */
    await p.check("#custom"); await settle(p);
    for (const [f, t] of [["1900-01-01", "2100-12-31"], ["2027-01-01", "2030-01-05"], ["2027-01-01", "2030-01-06"], ["2026-12-25", "2027-01-05"], ["2027-06-01", "2027-06-01"], ["", "2027-01-05"], ["1899-12-31", "1900-01-05"], ["2100-12-30", "2101-01-01"], ["2100-12-01", "2100-12-31"], ["1900-01-01", "1900-01-31"]]) {
      await p.fill("#from", f); await p.dispatchEvent("#from", "change"); await p.fill("#to", t); await p.dispatchEvent("#to", "change"); const t0 = Date.now(); await settle(p);
      out(`range ${f}..${t}`, !p.errs.length, [await status(p), Date.now() - t0 + " ms", await p.evaluate(() => document.querySelectorAll("section.mo").length)]); }
    /* finder impossible */
    await p.uncheck("#custom"); await settle(p);
    const find = async (set) => { await set(); await p.click("#fGo"); await p.waitForTimeout(200); await settle(p); return (await p.textContent("#fOut")).slice(0, 260); };
    out("finder: min 0", true, await find(() => p.fill("#fMin", "0")));
    out("finder: min empty", true, await find(() => p.fill("#fMin", "")));
    out("finder: min 1000", true, await find(() => p.fill("#fMin", "1000")));
    out("finder: min 17 (longer than a waking day)", true, await find(() => p.fill("#fMin", "17")));
    out("finder: rising sign, no place", true, await find(async () => { await p.fill("#fMin", "1"); await p.check('#fAsc input[value="4"]'); }));
    out("finder: lat 70", true, await find(async () => { await p.fill("#lat", "70"); await p.fill("#lon", "20"); await p.dispatchEvent("#lon", "change"); }));
    out("finder: lat 66", true, await find(async () => { await p.fill("#lat", "66"); await p.dispatchEvent("#lat", "change"); }));
    out("finder: lat 95 typed", true, [await find(async () => { await p.fill("#lat", "95"); await p.dispatchEvent("#lat", "change"); }), await p.textContent("#placeNote")]);
    out("finder: from after to", true, await find(async () => { await p.fill("#fFrom", "2027-05-01"); await p.fill("#fTo", "2027-04-01"); }));
    out("finder: only To given, before the view", true, await find(async () => { await p.fill("#fFrom", ""); await p.fill("#fTo", "2026-04-01"); }));
    out("finder: 4-year range", true, await find(async () => { await p.fill("#fFrom", "2027-01-01"); await p.fill("#fTo", "2031-01-01"); }));
    out("finder: no rows ticked", true, await find(async () => { await p.fill("#fFrom", ""); await p.fill("#fTo", ""); await p.evaluate(() => { for (const i of document.querySelectorAll("#fPool input, #fAsc input")) i.checked = false; }); }));
    out("inputs: no page errors", !p.errs.length, p.errs);
    await p.context().close();
  };

  S.finderpool = async () => {
    const p = await open(null);
    await p.evaluate(() => { for (const i of document.querySelectorAll("#fPool input")) i.checked = i.value === "Sun"; });
    await p.click('button[data-pre="writing"]'); await settle(p);
    const ticks = await p.evaluate(() => [...document.querySelectorAll("#fPool input:checked")].map((i) => i.value));
    out("finder rows: ticks made in the finder survive a change elsewhere on the page", ticks.join() === "Sun", ticks);
    /* a finder result outside a custom range */
    await p.check("#custom"); await settle(p); await p.fill("#from", "2027-03-01"); await p.dispatchEvent("#from", "change"); await p.fill("#to", "2027-04-30"); await p.dispatchEvent("#to", "change"); await settle(p);
    await p.fill("#fFrom", "2027-09-01"); await p.fill("#fTo", "2027-09-30"); await p.click("#fGo"); await p.waitForSelector("#fList li"); await p.click("#fList li button"); await settle(p);
    const v = await p.evaluate(() => ({ view: SeidanElectPage.state().S.view, from: document.querySelector("#from").value, custom: document.querySelector("#custom").checked }));
    out("finder: opening a result outside the dates shown keeps the visitor's own date range", v.custom, v);
    await p.context().close();
  };

  S.keyboard = async () => {
    const p = await open(null);
    await p.focus('#poolChk input[value="Sun"]'); await p.keyboard.press("Space"); await settle(p);
    let f = await p.evaluate(() => document.activeElement.tagName + "#" + (document.activeElement.value || document.activeElement.id));
    out("keyboard: after ticking a pool row with Space the focus stays on it", /Sun/.test(f), f);
    await p.focus("#chips button"); await p.keyboard.press("Enter"); await settle(p); f = await p.evaluate(() => document.activeElement.tagName);
    out("keyboard: after removing a chip focus stays in the chips", f !== "BODY", f);
    await p.focus('.cell[data-d="2027-03-14"]').catch(() => {}); const yr = await p.inputValue("#year"); await p.focus(`.cell[data-d="${yr}-03-14"]`); await p.keyboard.press("Enter"); await settle(p);
    f = await p.evaluate(() => [document.activeElement.className, !document.querySelector("#detail").hidden]);
    out("keyboard: Enter on a cell opens the day (focus stays on the cell)", f[1], f);
    /* tab order: how many tab stops before the first control after the calendar grid */
    const cells = await p.evaluate(() => document.querySelectorAll(".cell").length); out("keyboard: the year grid is not thousands of tab stops (every cell of every row is a button)", cells < 400, cells);
    /* labels */
    const unl = await p.evaluate(() => [...document.querySelectorAll("input,select")].filter((i) => i.offsetParent && !i.labels.length && !i.getAttribute("aria-label") && !i.closest("label")).map((i) => i.id || i.outerHTML.slice(0, 80)));
    out("a11y: every visible input has a label", !unl.length, unl);
    const groups = await p.evaluate(() => ["fPool", "fAsc", "poolChk"].map((id) => [id, document.getElementById(id).getAttribute("role"), document.getElementById(id).getAttribute("aria-label")]));
    out("a11y: checkbox groups (role/aria-label)", true, groups);
    await p.context().close();
  };

  S.network = async () => {
    const ctx = await b.newContext({ viewport: { width: 1100, height: 900 } }), p = await ctx.newPage(), reqs = []; p.on("request", (r) => reqs.push(r.method() + " " + r.url()));
    await p.goto(URL); await p.waitForFunction(() => document.body.dataset.ready); await p.evaluate(() => { for (const d of document.querySelectorAll("details")) d.open = true; });
    await p.fill("#n-date", "2001-02-03"); await p.fill("#n-time", "04:05"); await p.fill("#n-clockoff", "0"); await p.fill("#n-lat", "10"); await p.fill("#n-lon", "20"); await p.click("#natalUse"); await p.waitForTimeout(1500); await p.click("#fGo"); await p.waitForTimeout(1500);
    const ext = reqs.filter((r) => !r.includes("localhost:8792")); out("network: only the font is asked for from outside", ext.every((r) => /fonts\.(googleapis|gstatic)\.com/.test(r)), ext);
    out("network: local files", true, reqs.filter((r) => r.includes("localhost")).map((r) => r.split("/").pop()));
    await ctx.close();
  };

  S.narrow = async () => {
    for (const w of [320, 380]) { const p = await open(null, { w }); await p.check("#showAll"); await p.click("#fGo"); await p.waitForTimeout(800);
      const m = await p.evaluate(() => { const vw = window.innerWidth, over = []; for (const e of document.querySelectorAll("input,select,label,button")) { if (!e.offsetParent || e.closest(".scroll")) continue; const r = e.getBoundingClientRect(); if (r.width && r.right > vw + 1) over.push(e.id || e.textContent.trim().slice(0, 20)); }
        const c = document.querySelector(".cell").getBoundingClientRect(); return { pageWidth: document.documentElement.scrollWidth, vw, cutOffAtTheRight: over, dayCell: [Math.round(c.width), Math.round(c.height)] }; });
      out(`narrow ${w}px, "Show every number" ticked: no control is cut off at the right edge (the page hides sideways overflow)`, !m.cutOffAtTheRight.length, m);
      out(`narrow ${w}px: a day cell is at least 24 px wide to tap`, m.dayCell[0] >= 24, m.dayCell); await p.context().close(); }
  };

  for (const k in S) if (!only || only.split(",").includes(k)) { try { await S[k](); } catch (e) { console.log("SCRIPT ERROR in", k, e.message.slice(0, 400)); } }
  await b.close();
})();
