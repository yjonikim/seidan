"""golden/tools/ref_zwds.py: the Zi Wei Dou Shu part of the answer key, from two sources that share nothing with iztro
(the library behind seidan's board):
  1. fortel-ziweidoushu, an unrelated program by another author, run by zwds_fortel.js. All stars, rings and decades.
  2. the written rule, worked here: lunar date and hour, Life and Body palaces, palace stems, bureau, Zi Wei, Tian Fu
     and the twelve stars that hang from those two. If the two sources disagree nothing is written.
Two gaps are filled from published rules. Before the first decade begins (nominal age below the bureau's number) fortel stays
on the Life palace; the childhood verse gives each year its own: 一命二财三疾厄 四岁夫妻五福德 六岁事业
(https://www.shenpowang.com/ziwei/rumen/d148549.html).
Five items differ between schools and fortel follows another one (中州派) than seidan. For those the key uses published
rules instead: the 科 star of 戊, 庚 and 壬 years from the table in common use (右弼, 太阴, 左辅; the column 通行/全集 at
https://xingge.tw/zh-hant/sihua, same as the verse at https://uptogo.com.tw/命理/四化表/), and 天伤 always in 仆役, 天使
always in 疾厄 (verse quoted from 紫微斗數全書 at https://edu.zwchenlong.com/archives/5618).

Brightness (庙 旺 得 利 平 不 陷) comes from the text of 紫微斗數全書 as set out palace by palace at
https://www.aizhanxing.com/wiki/eastern/ziwei-dignities.html. seidan's library uses the later seven-level table. Of the 159
places the text marks, 146 are the same in both and are in the key; 13 are not (太阳 in 丑 戌, 廉贞 in 寅, 天府 in 卯, 太阴 in
寅 午 未 酉 戌, 巨门 in 辰 戌, 天梁 in 丑 未) and 9 are left unmarked by the text. Those 22 are blank below; seidan's own values
for them are frozen in the snapshot file instead.

seidan's conventions, followed here: the hour is true solar time; from 23:00 the board belongs to the next day; a leap
month counts as the month before up to its 15th day and as the next month after."""
import json
import os
import subprocess

import ref_astro as RA
from ref_astro import cal, hours, jdn
from ref_chinese import BRANCHES, STEMS, day_index, gz, lunar_date, true_solar

HEAD = {
    "tool2": "",
    "sources": {
        "lunar": "new moons and solar terms from the Swiss Ephemeris, calendar rule in ref_chinese.py",
        "hourIndex": "true solar time from the Swiss Ephemeris", "centre": "the written rule: year and month by the lunar calendar, day from 23:00",
        "bureau": "fortel-ziweidoushu, agrees with the written rule", "palaces": "fortel-ziweidoushu, agrees with the written rule",
        "body": "fortel-ziweidoushu, agrees with the written rule", "majors": "fortel-ziweidoushu, agrees with the written rule",
        "minors": "fortel-ziweidoushu", "small": "fortel-ziweidoushu; 天伤 天使 by the 全書 verse", "changes": "fortel-ziweidoushu; 科 of 戊 庚 壬 years by the published 通行 table",
        "brightness": "text of 紫微斗數全書", "stages": "fortel-ziweidoushu", "scholars": "fortel-ziweidoushu", "decades": "fortel-ziweidoushu", "fly": "fortel-ziweidoushu; 科 of 戊 庚 壬 stems by the published 通行 table"},
}
MAJORS = "紫微 天机 太阳 武曲 天同 廉贞 天府 太阴 贪狼 巨门 天相 天梁 七杀 破军".split()
MINORS = "左辅 右弼 文昌 文曲 天魁 天钺 禄存 天马 擎羊 陀罗 火星 铃星 地空 地劫".split()
# the four transformations by stem, 通行 table (sources at the top); used for the childhood years, where fortel has no layer
FOUR = dict(zip(STEMS, ("廉贞 破军 武曲 太阳|天机 天梁 紫微 太阴|天同 天机 文昌 廉贞|太阴 天同 天机 巨门|贪狼 太阴 右弼 天机|"
                        "武曲 贪狼 天梁 文曲|太阳 武曲 太阴 天同|巨门 太阳 文曲 文昌|天梁 紫微 左辅 武曲|破军 巨门 太阴 贪狼").split("|")))
FOUR = {k: v.split() for k, v in FOUR.items()}
SMALL = {"FESTIVE": "红鸾", "HAPPINESS": "天喜", "SEX": "天姚", "LUST": "咸池", "DISSOLVE2": "解神", "DISSOLVE": "年解", "THREE_PODIUM": "三台",
         "EIGHT_SEAT": "八座", "HOLY_LIGHT": "恩光", "NOBLE": "天贵", "SKILL": "龙池", "ART": "凤阁", "GENIUS": "天才", "LONGEVITY": "天寿",
         "PLATFORM": "台辅", "FAME": "封诰", "WITCH": "天巫", "MYSTIC": "华盖", "SKY_NOBLE": "天官", "SKY_HAPPINESS": "天福", "COOK": "天厨",
         "ILLNESS": "天月", "GOD_LUCK": "天德", "MOON_BENEFACTOR": "月德", "VOID_SKY": "天空", "LONELY": "孤辰", "SINGLE": "寡宿",
         "BACKBITING": "蜚廉", "BROKEN": "破碎", "PUNISHMENT": "天刑", "GHOST": "阴煞", "CRY": "天哭", "LOST": "天虚"}
BRIGHT = dict(zip(MAJORS, (                                       # 子 to 亥; . = no agreed outside source
    ".庙旺.得旺庙庙旺.得旺 庙陷得旺利平庙陷得旺利平 陷.旺庙旺旺旺得得平.陷 旺庙得利庙平旺庙得利庙平 旺不利平平庙陷不旺平平庙 平利.平利陷平利庙平利陷 "
    ".庙庙.庙得.庙得旺庙得 庙庙.陷陷陷..利..庙 旺庙平利庙陷旺庙平利庙陷 旺不庙庙.旺旺不庙庙.旺 庙庙庙陷得得庙得庙陷得得 庙.庙庙庙.庙.陷得庙. "
    "旺庙庙旺庙平旺庙庙旺庙平 庙旺得陷旺.庙旺得陷旺.").split()))
CHILDHOOD = {1: "命宫", 2: "财帛", 3: "疾厄", 4: "夫妻", 5: "福德", 6: "官禄"}
DISPUTED = "戊庚壬"                                               # the stems whose 科 star the schools do not agree on


def skeleton(ly, month, day, leap, h):
    """the board's frame by the written rule -> (life branch, body branch, 12 palace stems, bureau, {14 stars: branch})"""
    m = month % 12 + 1 if leap and day > 15 else month
    life, body = (2 + m - 1 - h) % 12, (2 + m - 1 + h) % 12       # from 寅 forward by the month, then back / on by the hour
    first = ((ly - 4) % 5 * 2 + 2) % 10                           # stem of the 寅 palace, 五虎遁
    stems = {BRANCHES[(2 + k) % 12]: STEMS[(first + k) % 10] for k in range(12)}
    # na yin element by the finger count: stem pair 1-5 plus branch pair 1-3, less 5 if over: wood metal water fire earth
    k = STEMS.index(stems[BRANCHES[life]]) // 2 + 1 + (life // 2 % 3) + 1
    name, n = [("木三局", 3), ("金四局", 4), ("水二局", 2), ("火六局", 6), ("土五局", 5)][(k - 1) % 5]
    lack = -day % n                                              # days short of a multiple of the bureau
    zw = (2 + (day + lack) // n - 1 + (lack if lack % 2 == 0 else -lack)) % 12
    tf = (4 - zw) % 12                                           # Tian Fu mirrors Zi Wei across 寅-申
    at = {"紫微": zw, "天机": zw - 1, "太阳": zw - 3, "武曲": zw - 4, "天同": zw - 5, "廉贞": zw - 8, "天府": tf, "太阴": tf + 1,
          "贪狼": tf + 2, "巨门": tf + 3, "天相": tf + 4, "天梁": tf + 5, "七杀": tf + 6, "破军": tf + 10}
    return BRANCHES[life], BRANCHES[body], stems, name, {k: BRANCHES[v % 12] for k, v in at.items()}


def changes(stem, found):
    """fortel's four transformations, which must match the 通行 table except for the 科 of the three disputed stems"""
    mine = FOUR[stem]
    for k, name in enumerate("禄权科忌"):
        if found[name] != mine[k] and not (name == "科" and stem in DISPUTED):
            raise SystemExit("四化 of %s: the published table has %s, fortel %s" % (stem, mine[k], found[name]))
    return mine


def zwds(charts, fortel, notes):
    ask = []
    for c in charts:
        jd = RA.jd_of(c["date"], c["time"], c["clock"])
        y, m, d, minutes = true_solar(jd, c["lon"], hours(c["std"]))
        hh = int(minutes // 60)
        if hh == 23:
            y, m, d, _ = cal(jdn(y, m, d) + 1)
        ly, lm, ld, leap = c.get("lunar") or lunar_date(y, m, d)[:4]
        ay, am, ad = map(int, c["asof"].split("-"))
        ny, nm, nd, nl, length = lunar_date(ay, am, ad)
        if nl:
            notes.setdefault(c["id"], []).append("zwds: the as-of date is in a leap month, where the flying month is a matter of school")
        ask.append(dict(id=c["id"], year=ly, month=lm, day=ld, leap=leap, hour=(hh + 1) // 2 % 12, index=12 if hh == 23 else (hh + 1) // 2,
                        day60=day_index(y, m, d), male=c["gender"] == "male", now=dict(year=ny, month=nm, day=nd, leap=nl, monthDays=length, dayPillar=gz(day_index(ay, am, ad)))))
    here = os.path.dirname(os.path.abspath(__file__))
    r = subprocess.run(["node", os.path.join(here, "zwds_fortel.js"), fortel], input=json.dumps(ask), capture_output=True, text=True)
    if r.returncode:
        raise SystemExit("zwds_fortel.js failed:\n" + r.stderr)
    answer = json.loads(r.stdout)
    HEAD["tool2"] = "fortel-ziweidoushu " + answer["version"]
    out = {}
    for a in ask:
        f, i = answer["boards"][a["id"]], a["id"]
        life, body, stems, bureau, fourteen = skeleton(a["year"], a["month"], a["day"], a["leap"], a["hour"])
        clash = [(what, x, y) for what, x, y in (
            ("Life palace", life, next(z for z, p in f["palaces"].items() if p[1] == "命宫")), ("Body palace", body, f["body"]), ("bureau", bureau, f["bureau"]),
            ("palace stems", stems, {z: p[0] for z, p in f["palaces"].items()}), ("main stars", fourteen, {k: f["stars"][k] for k in MAJORS})) if x != y]
        if clash:
            raise SystemExit("%s: the written rule and fortel disagree: %s" % (i, clash))
        small = {name: f["small"][k] for k, name in SMALL.items()}
        by_name = {p[1]: z for z, p in f["palaces"].items()}
        small["天伤"], small["天使"] = by_name["仆役"], by_name["疾厄"]
        pick = lambda pair: next(z for z in pair if BRANCHES.index(z) % 2 == (a["year"] - 4) % 2)
        small["旬空"] = pick((f["small"]["EMPTY"], f["small"]["EMPTY2"]))         # of the void pair, the one with the year's polarity
        small["截路 空亡"] = "".join(sorted((f["small"]["INTERUPTION"], f["small"]["INTERUPTION2"]), key=BRANCHES.index))
        fly = {}
        for k in ("decadal", "yearly", "monthly", "daily"):
            pillar, z, found = f["fly"][k]
            fly[k] = [pillar, f["palaces"][z][1], changes(pillar[0], {x[0]: x[1:] for x in found})]
        if f["fly"]["age"] < {"水": 2, "木": 3, "金": 4, "土": 5, "火": 6}[bureau[0]]:                      # childhood: see the top
            z = by_name[CHILDHOOD[f["fly"]["age"]]]
            stem = f["palaces"][z][0]
            fly["decadal"] = [stem + z, CHILDHOOD[f["fly"]["age"]], [FOUR[stem][k] for k in range(4)]]
        ystem = STEMS[(a["year"] - 4) % 10]
        # the four pillars in the middle of the site's board: Zi Wei turns the year and month with the lunar calendar, not the solar
        # terms, so they need not match the BaZi panel (about one birth in four has another month pillar there)
        count = a["month"] - 1 + (1 if a["leap"] and a["day"] > 15 else 0)
        centre = [gz(a["year"] - 4), STEMS[(STEMS.index(stems["寅"]) + count) % 10] + BRANCHES[(2 + count) % 12],
                  gz(a["day60"]), STEMS[(a["day60"] % 5 * 2 + a["hour"]) % 10] + BRANCHES[a["hour"]]]
        out[i] = {
            "lunar": [a["year"], a["month"], a["day"], a["leap"]], "hourIndex": a["index"], "centre": " ".join(centre), "bureau": bureau, "body": body,
            "palaces": {z: "".join(f["palaces"][z]) for z in BRANCHES}, "majors": {k: f["stars"][k] for k in MAJORS}, "minors": {k: f["stars"][k] for k in MINORS},
            "brightness": {k: BRIGHT[k][BRANCHES.index(f["stars"][k])] for k in MAJORS if BRIGHT[k][BRANCHES.index(f["stars"][k])] != "."},
            "small": small, "changes": changes(ystem, f["changes"]), "stages": "".join("%s%s " % (z, f["stages"][z]) for z in BRANCHES).strip(),
            "scholars": "".join("%s%s " % (z, f["scholars"][z]) for z in BRANCHES).strip(),
            "decades": " ".join("%s%d-%d" % (z, *f["decades"][z]) for z in BRANCHES), "fly": fly}
    return out
