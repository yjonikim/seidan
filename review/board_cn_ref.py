#!/usr/bin/env python3
"""seidan review/board_cn_ref.py: a second reading of the board's BaZi and ZWDS rows, written by its reviewer: pillars and
luck pillars from the Swiss Sun and the day-count start rule, the ZWDS palaces, stars and transformations from the
classical placement rules. lunar-python is used for calendar dates only.

    pip install pyswisseph lunar-python
    node review/board_ref2_dump.js > /tmp/boards.json && python3 review/board_cn_ref.py /tmp/boards.json

"DIFF" marks a difference; "child" lines list the childhood limit, which has no outside check here.
"""
import json,sys,re,math,datetime as dt
import swisseph as swe
from lunar_python import Solar,Lunar
E0=dt.datetime(1970,1,1);EP=2440587.5
ms=lambda d:(d-E0).total_seconds()*1e3
S="甲乙丙丁戊己庚辛壬癸";B="子丑寅卯辰巳午未申酉戌亥"
sun=lambda j:swe.calc_ut(j,0,swe.FLG_MOSEPH)[0][0]
def cross(target,j):  # next time sun at target near j
    a,b=j-4,j+4
    for _ in range(50):
        m=(a+b)/2
        if (sun(m)-target+540)%360-180<0:a=m
        else:b=m
    return (a+b)/2
bad={};cnt={}
def rep(k,*a):
    bad[k]=bad.get(k,0)+1
    if bad[k]<=8:print("DIFF",k,*a)
def ok(k):cnt[k]=cnt.get(k,0)+1
def ju(gz_s,gz_b): # five-element bureau from nayin: stem pair + branch pair
    v=(gz_s//2+1)+((gz_b%6)//2+1)
    while v>5:v-=5
    return {1:3,2:4,3:2,4:6,5:5}[v]  # 1 wood3 2 metal4 3 water2 4 fire6 5 earth5
HUA=dict(zip(S,["廉贞 破军 武曲 太阳","天机 天梁 紫微 太阴","天同 天机 文昌 廉贞","太阴 天同 天机 巨门","贪狼 太阴 右弼 天机","武曲 贪狼 天梁 文曲","太阳 武曲 太阴 天同","巨门 太阳 文曲 文昌","天梁 紫微 左辅 武曲","破军 巨门 太阴 贪狼"]))
PAL="命宫 兄弟 夫妻 子女 财帛 疾厄 迁移 仆役 官禄 田宅 福德 父母".split()
simp=lambda s:s.replace("宮","宫")
for c in json.load(open(sys.argv[1])):
    n=c["name"];p=c["person"];T={r["key"]:r for r in c["res"]["rows"]};t0,t1=c["res"]["span"]["t0"],c["res"]["span"]["t1"]
    tr=lambda k,t:next(x for x in T[k]["tracks"] if x["name"]==t)["segs"]
    ut=dt.datetime.strptime(p["date"]+" "+p["time"],"%Y-%m-%d %H:%M")-dt.timedelta(hours=p["clockoff"]);bm=ms(ut)
    j=bm/864e5+EP
    dl=0
    if abs(p["clockoff"]-p["lon"]/15)>20 and abs(p["stdoff"]-p["lon"]/15)>20:dl=24 if p["clockoff"]>0 else -24
    tst=ut+dt.timedelta(hours=p["lon"]/15+dl+swe.time_equ(j)*24)
    # year/luck
    ysol=lambda y:cross(315,swe.julday(y,2,4,0))
    chk=Solar.fromYmd(tst.year,tst.month,tst.day).getLunar().getDayInGanZhi()
    dg=next(i for i in range(60) if S[i%10]+B[i%12]==chk)
    dm=dg%10
    WX=[0,0,1,1,2,2,3,3,4,4]
    def god(s):
        a,b=WX[dm],WX[s];same=(dm%2)==(s%2);k=(b-a)%5
        return [("比肩","劫财"),("食神","伤官"),("偏财","正财"),("七杀","正官"),("偏印","正印")][k][0 if same else 1]
    Y=ut.year+1
    while ysol(Y)>j:Y-=1
    ysi=(Y-4)%10
    # jie list
    k=int(((sun(j)-315)%360)//30) # 0=寅 month
    mb=(k+2)%12;ms_=(ysi%5*2+2+k)%10
    fwd=(ysi%2==0)==(p["gender"]=="male")
    tgt=(315+30*(k+1))%360 if fwd else (315+30*k)%360
    d_=((tgt-sun(j))%360) if fwd else -((sun(j)-tgt)%360)
    jj=cross(tgt,j+d_/0.9856)
    jl=dt.datetime(1970,1,1)+dt.timedelta(days=jj-EP)+(tst-ut)
    st,en=(tst,jl) if fwd else (jl,tst)
    zi=lambda x:11 if x.hour==23 else (x.hour+1)//2
    hd=zi(en)-zi(st);dd=(en.date()-st.date()).days
    if hd<0:hd+=12;dd-=1
    md=hd*10//30;mo=dd*4+md;da=hd*10-md*30;yr=mo//12;mo-=yr*12
    ss=Solar.fromYmdHms(tst.year,tst.month,tst.day,tst.hour,tst.minute,0).nextYear(yr).nextMonth(mo).nextDay(da)
    gz0=next(i for i in range(60) if i%10==ms_ and i%12==mb)
    pil=[]
    f=lambda i:ms(dt.datetime.strptime(ss.nextYear(10*i).toYmd(),"%Y-%m-%d"))
    pil=[(f(i),f(i+1),S[(gz0+(i+1)*(1 if fwd else -1))%10]+B[(gz0+(i+1)*(1 if fwd else -1))%12]) for i in range(16)]
    want=([(bm,pil[0][0],None)] if pil[0][0]>bm else [])+pil
    want=[x for x in want if x[1]>t0 and x[0]<t1];g=tr("bazi","luck pillar")
    if len(g)!=len(want):rep("luck count",n,len(want),len(g))
    for x,q in zip(want,g):
        lab="before the first" if x[2] is None else "luck pillar "+x[2]+" · "+god(S.index(x[2][0]))
        if not q["label"].startswith(lab) or q["start"]!=x[0] or q["end"]!=x[1]:rep("luck",n,lab,E0+dt.timedelta(milliseconds=x[0]),"board",q["label"],E0+dt.timedelta(milliseconds=q["start"]))
        else:ok("luck")
    want=[]
    for y in range(c["from"]-1,c["to"]+1):
        a,b=(ysol(y)-EP)*864e5,(ysol(y+1)-EP)*864e5;a=max(a,bm)
        if b>t0 and a<t1:want.append((a,b,"%d %s · %s"%(y,S[(y-4)%10]+B[(y-4)%12],god((y-4)%10))))
    g=tr("bazi","year")
    if len(g)!=len(want):rep("year count",n,len(want),len(g))
    for x,q in zip(want,g):
        if q["label"]!=x[2] or abs(x[0]-q["start"])>18e4 or abs(x[1]-q["end"])>18e4:rep("bazi year",n,x,q)
        else:ok("bazi year")
    # ZWDS
    z=tst+dt.timedelta(days=1) if tst.hour==23 else tst
    lu=Solar.fromYmd(z.year,z.month,z.day).getLunar();lm,ld,ly=lu.getMonth(),lu.getDay(),lu.getYear()
    M=abs(lm)+(1 if lm<0 and ld>15 else 0);hr=zi(tst) if tst.hour!=23 else 0
    ys=(ly-4)%10;life=(2+M-1-hr)%12
    stem=lambda b:(ys%5*2+2+(b-2)%12)%10
    J=ju(stem(life),life)
    # ziwei
    q=-(-ld//J);off=q*J-ld;zw=(2+q-1+(off if off%2==0 else -off))%12
    pos={"紫微":zw,"天机":zw-1,"太阳":zw-3,"武曲":zw-4,"天同":zw-5,"廉贞":zw-8}
    tf=(4-zw)%12;pos.update({"天府":tf,"太阴":tf+1,"贪狼":tf+2,"巨门":tf+3,"天相":tf+4,"天梁":tf+5,"七杀":tf+6,"破军":tf+10})
    pos.update({"文昌":10-hr,"文曲":4+hr,"左辅":4+M-1,"右弼":10-(M-1)})
    pn=lambda b:PAL[(life-b)%12]
    ny=lambda y:ms(dt.datetime.strptime(Lunar.fromYmd(y,1,1).getSolar().toYmd(),"%Y-%m-%d"))
    def hua(s):return "; ".join("%s: %s in %s"%(k,st_,pn(pos[st_]%12)) for k,st_ in zip("祿權科忌",HUA[S[s]].split()))
    want=[]
    for y in range(c["from"]-1,c["to"]+1):
        a,b=ny(y),ny(y+1)
        if b>t0 and a<t1 and b>bm:want.append((max(a,min(bm,t0)),b,"year %s: its Life palace on natal %s"%(S[(y-4)%10]+B[(y-4)%12],pn((y-4)%12)),hua((y-4)%10)))
    g=tr("zwds","year") if T["zwds"]["tracks"] else []
    if len(g)!=len(want):rep("zwds y count",n,len(want),len(g))
    N=lambda s:simp(s)
    for x,q_ in zip(want,g):
        if N(q_["label"])!=x[2] or N(q_["detail"])!=x[3] or x[0]!=q_["start"] or x[1]!=q_["end"]:rep("zwds year",n,x,q_)
        else:ok("zwds year")
    zf=(ys%2==0)==(p["gender"]=="male");want=[]
    for i in range(12):
        a,b=ny(ly+J-1+10*i),ny(ly+J-1+10*i+10);br=(life+(i if zf else -i))%12
        if b>t0 and a<t1:want.append((max(a,min(bm,t0)),b,"decade %s: its Life palace on natal %s"%(S[stem(br)]+B[br],pn(br)),hua(stem(br))))
    g=[q for q in (tr("zwds","decade") if T["zwds"]["tracks"] else [])]
    gd=[q for q in g if q["label"].startswith("decade")]
    if len(gd)!=len(want):rep("zwds dec count",n,len(want),[q["label"] for q in g])
    for x,q_ in zip(want,gd):
        if N(q_["label"])!=x[2] or N(q_["detail"])!=x[3] or x[0]!=q_["start"] or x[1]!=q_["end"]:rep("zwds decade",n,x,q_)
        else:ok("zwds decade")
    for q_ in g:
        if q_ not in gd:print("  child",n,q_["label"],E0+dt.timedelta(milliseconds=q_["start"]),E0+dt.timedelta(milliseconds=q_["end"]),q_["detail"])
print(bad,cnt)
