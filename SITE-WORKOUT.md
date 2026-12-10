# Site workout, 2026-12-10

Branch `site-workout`, started from main fd05676. Real-browser run of the parts
of the site that had not been exercised since the shared-engine refactor.

How it was run: `python3 -m http.server` on the repo folder, driven by
Playwright (playwright-core) with the Google Chrome for Testing 158 binary
already on the machine, headless. Desktop pass at 1280x900, phone pass at
390x844 (2x, touch). Console errors, page errors, failed requests and dialogs
were logged at every step. Test charts: the owner's public test chart
(1988-08-18 20:44 +10/+9, 37.5665 N 126.978 E, female) saved as "Test Seoul",
plus three invented ones ("Synthetic Bravo", "Synthetic Polar" at 69.65 N,
"Synthetic Delta" in the southern hemisphere).

Limits of this setup: the sandbox blocks fonts.googleapis.com, so the Gowun
Batang web font never loaded and every screenshot shows the fallback serif.
Spacing on the live site can differ slightly. The only console errors in the
whole run were that blocked font request and a 404 for /favicon.ico (the repo
has no favicon).

## Results so far (in progress)

1. Synastry tab: exercised in real Chrome. Five comparisons (timed/timed,
   with polar chart, either side "time unknown", Western only) are
   character-for-character the same as `node synastry.js` for the same data.
   Same-chart and no-system guards show their messages. Copy text works.
2. Blind test tab: exercised in real Chrome. Packet builds for 4 charts, no
   names or birth data in it; score flow works; the reveal line verifies with
   `node blind.js verify` and `node blind.js score` gives the same 2 of 4.
   State survives a reload; replace and discard work.
3. Export / import: exercised in real Chrome. Export equals storage; after
   clearing storage and importing, all four test charts render identically.
4. Wheel PNG: downloads a 1200x1200 PNG.
5. Visual pass: screenshots taken, review in progress.
6. Polar synastry: loads without errors, overlay line is labelled Porphyry.
