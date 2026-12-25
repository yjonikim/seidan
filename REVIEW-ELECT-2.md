# Second independent review of the election strike calendar: the page, and the fixes

Reviewed: branch `elect-fix` at 5a7bec8 (elect.html, elect-app.js, and the changes made for F1 to F7 in
core-elect.js and elect.js). The reviewer did not see any of it being built and changed nothing. Date: 2026-12-24.

**Since then: R1 to R10 are fixed**, on branch `elect-fix2`, commit 1d12cc6 and the commits after it (2026-12-24), and
so are the leftovers in section 2. What was done is noted under each finding. No computed stretch changed: 110,221
stretches in 203 runs (four years, four zones, six rule settings, with and without an invented chart, and dates over New
Year) are the same to the second, and so are the pool's pieces, the Moon's road, the events and the hours of every day.
Two of the questions in section 3 are still open; the others were settled in the brief for the fixes, as noted there.

**Short version.** The page tells the truth: across 14 random settings (several years, eleven zones, half-hour
and 45-minute ones, a skipped day, ranges over New Year, every rule on, strike and shade flipped, changed orbs,
odd pools) every day cell, corner mark, plus, to-scale strip, month count, summary number, day line with its orb
numbers, and every finder line read off the real page equals what elect.js gives. Nothing leaves the browser and
the main site's storage is never touched. What is wrong is one thing that can mislead about dates (R1, in the
engine, so the command has it too), and a list of state, keyboard and phone-width defects on the page.

How to rerun:

```
node tests-elect-review2.js                      # the findings that need no browser, 8 checks; all pass now
mkdir /tmp/pw && cd /tmp/pw && npm i playwright-core     # outside the repo
python3 -m http.server 8792                      # in the repo folder
node review/elect_page_review2.js                # the browser findings: lines starting BAD are open; there are none now
```

## 1. Confirmed defects, ranked by how much they could mislead or get in the way

**R1. With "Shaded time still counts as pool" switched off, the POOL row and every count still treat shaded
time as time left.** (engine, so page and command) `days()` adds clear and shaded hours whatever `shadeInPool`
says. `node elect.js --set shadeInPool=off --from 2027-06-01 --to 2027-06-30` prints `ssss` and `sssss` on the
POOL row; in all of 2027, 84 of the 86 days lettered `s` ("open, mostly shaded") have no pool time at all. The
page then says "86 open, mostly shaded" right above "Shaded time is not counted", and its month tiles say
"+9 shaded". Open days are affected too: 2031-05-23 with the writing pool is `/` (open) on 6.0 clear waking
hours, with clearH 8 (six such days in 2026-2031 over three pools). The windows and the finder are right; only
letters and counts are wrong. Expected: with the switch off, a pool day is judged on clear hours alone.
Checks R1a, R1b, R1c.
*Fixed*, in the engine, so on both sides. With the switch off a pool day has the letter its clear hours give it, shaded
hours are lost like struck ones (`/` is then 4 waking hours or more struck or shaded), no day is called shaded, and the
summary, the month tiles, the legend, the month table and the finder's "not struck or shaded" say so. The rows of the
single bodies do not change with the switch: they show how each stands. In 2027 with the money pool: 17 open, 5 cut, 69
shaded, 17 shaded and cut, 20 part; with the switch off 17 open, 5 cut, 7 part. A recount written apart from the engine,
from the stretches alone, agrees on 32,140 pool days of the command and 31,410 of the page, under both settings.

**R2. An own rule set that differs from a built-in only in the day's hours can never be chosen or deleted.**
(page) Tick "Show every number", set waking hours from 6, save as "Early bird". The Rule set list snaps to
"Common defaults" and "Delete the chosen set" stays hidden, also after picking "Early bird" from the list:
`setName()` tries the built-in sets first and ignores the six day settings for them. The set stays in storage
for good. Check R2; browser: scenario `sets`.
*Fixed.* An own set is matched on everything it holds, a built-in one still leaves the day's settings to the visitor, and
the set last picked is remembered, so that of two that fit the one picked is shown.

**R3. While the dates are invalid, the old calendar stays on screen and stops following the dials.** (page)
Tick "Other dates", make To earlier than From: the status line says so, but the months, summary and month tiles
of the previous range stay. Now pick "Strict": the chips and dials say Strict, the calendar below is still the
old one under the old rules, and Download CSV hands out that old run. Expected: clear or grey the results.
Browser: scenario `stale`. (Typing a year outside 1900-2100 does the same with 12 months left showing.)
*Fixed.* With dates or a year that cannot be, the calendar, its numbers and its legend are taken off the page, the reason
stands beside the dates and where the calendar was, and both downloads are switched off, as they are while the page is
working. A finder list made under other rules, zone or dates is greyed and says so.

**R4. Two tabs: a rule set saved in one is wiped by a save in the other.** (page) Each tab keeps its own copy
of all sets from when it loaded and writes the whole copy back. Save "A" in tab one, "B" in tab two: storage
holds only B and the sets tab two already knew. Silent loss. Browser: scenario `sets`, last line.
*Fixed.* Storage is read afresh before every save and deletion and only the one set is changed; the other tab's list
follows at once. Saving under a name that exists replaces that set, and the page says so.

**R5. Keyboard use.** (page) (a) The pool ticks and the rule chips are rebuilt on every change, so after
ticking a row with Space or removing a chip with Enter the focus drops to the top of the page and the user must
tab back each time. (b) Every cell of every row is a button: 2,920 tab stops for a year, all eight rows of a day
opening the same panel, before the downloads are reached. Browser: scenario `keyboard`.
*Fixed.* Whatever is redrawn gives the focus back to the same control or to its neighbour. A row is one Tab stop; the
arrow keys, Home and End move along it (and up and down between rows), Enter opens the day. Counted with real key
presses, the page of a whole year takes 191 Tabs, 96 of them rows of the calendar. Every cell is still a button. The
line of the browser script that asks for under 400 cells counts elements called `cell`; only the pool row's carry that
name now, so it passes, but the 191 is the number that matters.

**R6. The finder forgets, and takes over the view.** (page) (a) Ticks in "Rows that must not be struck" are
reset to the saved ones whenever anything else on the page changes (the boxes are rebuilt), so a search can
run on rows other than the ones just ticked. (b) Clicking a result that lies outside "Other dates" throws the
visitor's date range away and switches to that whole year. Browser: scenario `finderpool`.
*Fixed.* The finder's rows follow the pool until someone ticks them; then they are its own ("Same as the pool" undoes
it). A day outside one's dates makes them longer, to the end of its month (or, more than three years away, shows that
month alone); the page says so and has a button back to the dates as they were, and to the place in the list.

**R7. Damaged storage.** (page) The page opens cleanly on every broken value tried (19 kinds), with these
exceptions. `calculador.elect.sets.v1` holding a number, a string or `true`: Save does nothing and shows nothing
(an uncaught error). Holding an array: it says "Saved" and the set is gone on reload. A set named `__proto__`:
"Saved", but nothing is stored. A year stored as text (`"2027"`): the next-year and previous-year buttons are
dead. Browser: scenario `corrupt`, `sets`.
*Fixed.* Everything read is checked for type and range, numbers stored as text count, sets are kept in a Map (any name
works), and "Saved" is only said after the set has been read back; otherwise the page says that the browser would not keep
it. 82 kinds of damage were tried in Chrome. One thing found on the way: a stored place of `null, null` became 0°, 0°.

**R8. At 320 px, opening the numbers of "Void of course" (or "Show every number") makes the page 5 px too wide;
the page hides sideways overflow, so the right edge of the date boxes, the long selects and "Capricorn" is cut
off everywhere.** (page) Fine at 380. Screenshot finder-320.png. Browser: scenario `narrow`.
*Fixed.* Nothing is wider than the page or cut off at 320, 380, 768 and 1100 px, in fifteen states each.

**R9. The calendar download.** (page) Valid enough to import, UTC times, unique UIDs, no event outside the
range, commas escaped. But 62 of the 2027 file's lines are longer than 75 octets (up to 200) and are not folded
as RFC 5545 asks; DTSTAMP is a copy of each event's start; and an event cut off by the first or last day of the
range does not say so (the month list says "open since before" / "and on"). Checks R3a, R3b.
*Fixed.* Lines are folded at 75 octets, never inside a character; DTSTAMP is when the file was made; line ends in a text are
escaped; an event cut off by the range says so in its title and its text; events do not mark the time as busy. 75 files
with 2,914 events read cleanly in two parsers (icalendar 7.3.3, vobject 0.9.13). The month lists did not in fact say
"open since before" at the edge of the range itself; now they do, and the finder does too, on both sides. A pool without
a window gives no empty file. elect.js writes no calendar file, so nothing was needed there.

**R10. Small things.** A day cell is 16 by 27 px at phone width and the chip crosses 20 by 15: hard to tap
(the row scrolls sideways, which works). The small grey text (#6B7080 on #F2F1EC) has contrast 4.35:1, just
under the 4.5:1 asked of small text; the weekday letters are 9.5 px. A window that runs to the first midnight of
the next year prints "Fri Jan 1 00:00 to Sat Jan 1 00:00 · 365 d" with no year (check R4, page and command).
A date the zone had twice (Pacific/Kwajalein, 1969-09-30) is one 47-hour day with 39 "waking" hours, the night
in the middle counted as awake (check R5).
*Fixed.* On a phone, and wherever a finger is the pointer, a day is 24.6 by 27 px and the month slides sideways in its box
under the row names (with a mouse, on a wide window, it stays 18 px so that a month fits); a chip's cross is 30 by 26. The
grey is #626777, 4.98:1; weekday letters are 11 px. A window from one year into another names both, and so do the lines
under it. The date Kwajalein had twice stays one day of 47 hours, with the waking hours of both rounds (32) and the night
between them as night.

## 2. The fixes of F1 to F7, and what went beyond the brief

Sound, as far as tested:
- The finder on the page and `--find` give the same list, line for line, in all 14 random runs (min 1 to 6,
  Moon to Venus, Jupiter or either, with and without struck benefics, rising signs with and without the ruler).
- The wording "moving away ... without reaching it" does not depend on where the range starts: 1,727 stretches
  from 42 part-ranges in 2026, 2027 and 2029, every rule on, with an invented chart, read the same as in the
  whole year.
- A `--json` sky table gives the library's edges back to within 22 seconds (slow trines; a few seconds
  otherwise), the same stretches and the same words. A table without the `before` field (an old file) gives the
  same stretches; nothing else misbehaves.
- Skipped days: Samoa 2011-12-30, Kiritimati 1994-12-31 (the last day of a year view) and Kwajalein 1993-08-21
  have no column on page or command, and a range that is only such a day gets a plain message.

Known leftovers, sized (not new; *all three are closed since*: such pool days are `%`, a letter, a corner and a count of
their own, and a single body's shaded day gets the corner too; the plus needs its support in waking hours; the six years'
figures are in the header, the README and on the page):
- "Mostly shaded" pool days hiding 4 or more struck waking hours: 17 of 86 in 2027, 11 of 48 in 2028.
- The `+` mark on a day whose support falls only at night: 7 of 268 marks in 2027, 5 of 135 in 2028 (all
  seven strips, default orbs).
- The accuracy sentence in the engine header and on the page's "What am I looking at?" is true for 2027 only.

## 3. Questions for the owner

**Still open: questions 4 and 5.** Nothing was changed there. The others were settled in the brief for the fixes.

1. Shaded time not counted as pool (R1): should the POOL letters then go by clear hours only (an all-shaded day
   becomes `-`), or stay as they are with the legend saying so? *Settled: clear hours only.*
2. Picking a built-in set keeps your waking hours; picking one of your own replaces them. Keep it that way, or
   should own sets leave the hours alone too (which would also settle R2)? *Settled: as it is.*
3. A struck or shaded piece under a cell is never drawn narrower than 6% of the day (86 minutes), while the
   legend says "to scale". Keep the minimum and say so in the legend, or draw it true and risk not seeing it?
   *Settled: kept, and the legend says so.*
4. Touching shaded stretches are one window, and its line lists every reason in it ("shaded: Moon in fall;
   Venus ...") without saying which part each covers. Enough, or should each reason carry its hours? **Open.**
5. Ranking puts "Moon to a benefic" above more waking time even when that benefic is itself shaded (it says so
   on the Moon's line). Keep, or count only an unshaded benefic for the ranking? **Open.**
6. Should only the POOL row's cells be reachable by Tab (R5b), with the other rows still clickable? *Settled: every
   row is one stop.*

## 4. Suspected, not confirmed

- A number box that still has the focus is not refreshed when a rule set is picked (`sync()` skips the focused
  box). Seen only with scripted events; with a mouse or keyboard the list takes the focus first. Might show on
  browsers that do not move focus on click.
  *Looked into:* not a defect in Chrome. With real clicks and keys the list takes the focus and the box shows the new
  number. Only a browser that leaves the focus in the box could show it, so the box now follows in that case too, unless
  someone is typing in it.

## 5. Checked and found sound

Truthfulness of the page against the command (above). Private mode and full storage: the page works and says
settings will not be kept (three ways of failing tried). The main site's keys (`calculador.profiles.v1`,
`.gloss`, `.blind.v1`) are byte-for-byte unchanged after every scenario. HTML in a chart name, a set name or a
saved-chart name is shown as text; nothing ran. Natal box: every bad value gets a plain message; latitudes to
89.99 work. Ranges: over three years refused at once, 1,101 days draw in 1.4 s. Finder: impossible requests get
a plain answer and say which row is struck most; rising signs without a place, or above 66 degrees, are
refused. Network: the page asks for its five scripts and the one web font, nothing else. The "working" state is
painted before slow recomputes (CPU slowed six times). Every input has a label; focus rings are visible.
index.html gained only the one link; tests-site.js passes (582).

## 6. Not reached

Each of F1 to F7 attacked one by one with hand-made cases (`--min` exactly on a boundary, `cutH` at its limits,
a cazimi straddling the waking boundary); the CSV download through the browser's own save (its text is the
command's, per tests-elect-page.js); a screen reader; Safari and Firefox; printing.
