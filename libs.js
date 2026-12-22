/* seidan libs.js — the borrowed libraries for everything that runs under Node: chart.js, the side
   commands and the tests. It loads the same flat files the website loads (index.html), so the
   command line and the site always run one version, and there is nothing to install.

   Why: until 2026-12-22 the command line took these from a fresh `npm install` while the site kept
   older copies. The ZWDS library drifted apart (2.7.1 against 2.6.1), and the site put the Life
   palace in the wrong place for births between 23:00 and midnight on the last day of a lunar month.

   To update one: take the browser build out of its npm package (paths below), replace the file here,
   change its version here and its ?v= in index.html, then run every suite. Never edit the files by hand.
     astronomy.browser.min.js   astronomy-engine   astronomy.browser.min.js
     lunar.js                   lunar-javascript   lunar.js
     iztro.min.js               iztro              dist/iztro.min.js

   Each one loads when first read, so a command that only needs planets does not wait for the rest. */
"use strict";
const VERSIONS = { "astronomy.browser.min.js": "2.1.19", "lunar.js": "1.7.9", "iztro.min.js": "2.7.1" };

let iz = null;
function iztro() {
  if (iz) return iz;
  const bare = !("self" in globalThis);      /* the browser build reads the name `self` once, while loading; Node has none */
  if (bare) globalThis.self = globalThis;
  try { iz = require("./iztro.min.js"); } finally { if (bare) delete globalThis.self; }
  return iz;
}
const LJ = () => require("./lunar.js");

module.exports = {
  VERSIONS,
  get A() { return require("./astronomy.browser.min.js"); },
  get Solar() { return LJ().Solar; }, get Lunar() { return LJ().Lunar; }, get LunarUtil() { return LJ().LunarUtil; },
  get iztro() { return iztro(); }, get astro() { return iztro().astro; },
};
