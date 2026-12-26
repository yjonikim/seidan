# The guide: how it is made, and what is still open

`guide.html` in the main folder is the guide: one file, no outside parts, readable without a connection. It is a **draft**,
not linked from the site. It is made from the text files here.

| File | What it is |
|---|---|
| text/*.txt | the words. The marks are explained at the top of build.js |
| build.js | makes guide.html: `node guide/build.js` |
| template.html | the frame: styles and the search box |
| samples.js | the commands, all on invented charts, whose output the guide is written from and tested against |
| plain-words.txt | ordinary words that seidan prints and that need no explaining, read through by hand |
| ../tests-guide.js | fails when a printed term is missing from the guide (about 8 seconds). `--list` shows every printed term and where the guide has it |

English beside a Chinese or Sanskrit term is taken from `GLOSS` in extras.js and from core-jyotish.js when the page is built.
Change a gloss there, run the build again, and the guide agrees.

## Choices made without asking

- Weight words (core, strong, supporting, minor, folklore, modern) are a judgement made for this guide.
- Long families (nakshatras, small stars, mansions, na yin) share one entry with the six answers and have one line for each member.
- The web font of the other pages is not used, because the page was to need nothing from outside. Browsers show their own serif.
- The home-made parts (tree screen, megacal score) are described as home-made and not as tradition.
- The names in the dictionary that seidan never prints (the twelve-star rings 歲前 and 將前, the 中州 extras) are left out.
- The page asks search engines not to list it.

## Uncertain

The sources section of the guide says the same to its readers.

- The books named there were not opened. Meanings were written from general knowledge, and web searches confirmed only some.
- Least certain: the 38 small Zi Wei stars, the keywords of the twelve Da Liu Ren generals, the natures of the Behenian stars, the
  purposes of the 28 Arabic mansions, and the reputations of the 27 daily yogas.
- Which star receives 科 for the stems 戊, 庚 and 壬 differs between schools. The guide says so without listing who teaches what.
- Rough sounds for pinyin are made by rule and only approximate. Sanskrit sounds were written by hand.

## seidan wording that looks wrong or confusing (nothing was changed)

Likely wrong:
1. **胃 mansion's animal, 彘 "Pheasant"** (`GLOSS`, extras.js). The character means pig. Tradition has a pheasant, 雉. The English is
   right and the character, which comes from lunar-javascript, is not.
2. **壁 mansion's animal, 獝 "Porcupine"**. The usual character is 貐, a mythical beast. The library prints another character, and
   "Porcupine" is a loose English habit.
3. **"triplicity(part)"** (Western). It means "participating" and reads like "partly".
4. **重审 "Zhongshen"** (dlr.py). In this sense, "again", 重 is read chóng, so "Chongshen".

Confusing:
5. **One thing with two English names**: Spouse / Partner, Friends / Staff/Friends, Wellbeing / Fortune, Lu Quan Ke Ji / prosperity authority
   recognition obstruction, Heavenly Noble / nobleman, Sky Happiness / heavenly joy, Travel Horse / travelling horse, Zi Wei / Emperor and the other
   major stars. The first is in `GLOSS`, the second in synastry.js and tree.js. The guide has a table of them.
6. **Two things with one English name**: "Life palace" and "Body palace" are pillars in BaZi and boxes in Zi Wei. Zi Wei's 太阳 and 太阴 are "Sun" and
   "Moon" while the other twelve stars keep their Chinese names. 天德 is "Heavenly Virtue" but 月德 "Monthly Virtue".
7. **七杀 "Qi Sha / 7 Killings"** serves both a Zi Wei star and a ten god; synastry says "Seven Killings".
8. **Gnatikaraka "(rivals)"**. The word means kinsman. Rivalry is one of its meanings.
9. **"yoga ‹combination›"** can appear for a daily yoga, which is a kind of day and not a combination.
10. The tree screen says "her" and "she" whoever the subject is.

## If it is approved

- Link it from the top of index.html, elect.html and board.html, and take "draft" and `noindex` out of template.html.
- Add tests-guide.js and these files to the lists in CLAUDE.md: run it after any change to a gloss, a label or a page.
