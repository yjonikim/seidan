#!/usr/bin/env python3
"""seidan review/board_ref2.py: a second Swiss Ephemeris reference for the technique board, written by its reviewer
from the header of core-board.js, sharing nothing with board_ref.py. Every western and Jyotish row, period by period.

    pip install pyswisseph
    node review/board_ref2_dump.js > /tmp/boards.json
    python3 review/board_ref2.py /tmp/boards.json         (about 3 minutes)

A line starting with DIFF is a difference beyond the tolerance (a transit: an hour, or 20 arcseconds of the planet).
Expected ones: slow planets up to about 30 arcseconds, solar returns after 2085 by up to 3 minutes (Delta T), and the
kinds of a few eclipses (REVIEW-BOARD.md B9 and B10). The table at the end gives the largest gap of each row.
"""
import json,sys,re,math,datetime as dt
import swisseph as swe
F=swe.FLG_MOSEPH|swe.FLG_SPEED
P=dict(Sun=0,Moon=1,Mercury=2,Venus=3,Mars=4,Jupiter=5,Saturn=6,Uranus=7,Neptune=8,Pluto=9)
SG="Aries Taurus Gemini Cancer Leo Virgo Libra Scorpio Sagittarius Capricorn Aquarius Pisces".split()
RA="Mesha Vrishabha Mithuna Karka Simha Kanya Tula Vrischika Dhanu Makara Kumbha Meena".split()
RUL="Mars Venus Mercury Moon Sun Mercury Venus Mars Jupiter Saturn Saturn Jupiter".split()
EP=2440587.5
ms=lambda jd:(jd-EP)*864e5
jd=lambda m:m/864e5+EP
L=lambda b,t:swe.calc_ut(t,P[b],F)[0][0]
V=lambda b,t:swe.calc_ut(t,P[b],F)[0][3]
sg=lambda a,b:(a-b+540)%360-180
iso=lambda m:"None" if m is None else (dt.datetime(1970,1,1)+dt.timedelta(milliseconds=m)).isoformat()[:16]
def bis(f,a,b):
    s=f(a)<0
    for _ in range(50):
        m=(a+b)/2
        if (f(m)<0)==s:a=m
        else:b=m
    return (a+b)/2
def cross(f,g,lim=20):
    v=[f(t) for t in g];o=[]
    for i in range(1,len(g)):
        if abs(v[i-1])<lim and abs(v[i])<lim and (v[i-1]<0)!=(v[i]<0):o.append(bis(f,g[i-1],g[i]))
    return o
def grid(a,b,h):
    n=int(math.ceil((b-a)/h));return [a+(b-a)*i/n for i in range(n+1)]
def dms(x):
    x=x%360;k=int(x//30);d=x%30;return "%d°%02d′ %s"%(int(d),int((d%1)*60),SG[k])
def undms(s):
    m=re.match(r"\s*(\d+)°(\d+)′ (\w+)",s);return SG.index(m[3])*30+int(m[1])+int(m[2])/60
bad={}
stat={}
def rep(n,k,*a):
    bad[k]=bad.get(k,0)+1
    if bad[k]<=12:print("DIFF",n,k,*a)
def st(k,v):stat[k]=max(stat.get(k,0),v)
def match(n,key,ref,got,tol,rate=None):
    """ref,got lists of (label,ms,speeddegday)"""
    used=set()
    for (l,t,sp) in ref:
        c=[(abs(g[1]-t),i) for i,g in enumerate(got) if i not in used and g[0]==l]
        if not c:rep(n,key,"missing on board:",l,iso(t),"speed %.5f"%sp);continue
        d,i=min(c);used.add(i)
        arc=d/864e5*abs(sp)*3600
        if d>tol and arc>20:rep(n,key,l,"ref",iso(t),"board",iso(got[i][1]),"arc%.1f"%arc)
        st(key+" min",d/6e4);st(key+" arcsec",arc)
    for i,g in enumerate(got):
        if i not in used:rep(n,key,"extra on board:",g[0],iso(g[1]))
BND=[[("Jupiter",6),("Venus",12),("Mercury",20),("Mars",25),("Saturn",30)],[("Venus",8),("Mercury",14),("Jupiter",22),("Saturn",27),("Mars",30)],[("Mercury",6),("Jupiter",12),("Venus",17),("Mars",24),("Saturn",30)],[("Mars",7),("Venus",13),("Mercury",19),("Jupiter",26),("Saturn",30)],[("Jupiter",6),("Venus",11),("Saturn",18),("Mercury",24),("Mars",30)],[("Mercury",7),("Venus",17),("Jupiter",21),("Mars",28),("Saturn",30)],[("Saturn",6),("Mercury",14),("Jupiter",21),("Venus",28),("Mars",30)],[("Mars",7),("Venus",11),("Mercury",19),("Jupiter",24),("Saturn",30)],[("Jupiter",12),("Venus",17),("Mercury",21),("Saturn",26),("Mars",30)],[("Mercury",7),("Jupiter",14),("Venus",22),("Saturn",26),("Mars",30)],[("Mercury",7),("Venus",13),("Jupiter",20),("Mars",25),("Saturn",30)],[("Venus",12),("Jupiter",16),("Mercury",19),("Mars",28),("Saturn",30)]]
W={0:"conjunct",60:"sextile",90:"square",120:"trine",180:"opposite"}
def one(c):
    n=c["name"];p=c["person"];R=c["res"];T={r["key"]:r for r in R["rows"]};t0,t1=R["span"]["t0"],R["span"]["t1"]
    y,m,d=map(int,p["date"].split("-"));h,mi=map(int,p["time"].split(":"))
    b=swe.julday(y,m,d,h+mi/60-p["clockoff"]);bm=ms(b);a0,a1=jd(t0),jd(t1)
    assert abs(t0-max(ms(swe.julday(c["from"],1,1,0)),bm))<60e3 and abs(t1-ms(swe.julday(c["to"]+1,1,1,0)))<1
    N={k:L(k,b) for k in P};lat,lon=p["lat"],p["lon"];polar=abs(lat)>66.5
    HS=b"O" if polar else b"P"
    cu,am=swe.houses(b,lat,lon,HS);asc,mc=am[0],am[1]
    N["Asc"],N["MC"]=asc,mc
    for q in R["natal"]["points"]:
        dd=abs(sg(q["lon"],N[q["body"]]))
        if dd>25/3600:rep(n,"natal",q["body"],q["lon"],N[q["body"]])
        st("natal arcsec "+("angle" if q["body"] in("Asc","MC") else "body"),dd*3600)
    alt=swe.azalt(b,swe.ECL2HOR,(lon,lat,0),0,0,(N["Sun"],0,1))[1];day=alt>0
    if day!=R["natal"]["isDay"]:rep(n,"sect",alt)
    tr=lambda k,t:next(x for x in T[k]["tracks"] if x["name"]==t)["segs"]
    insp=lambda t:t0<=t<t1
    def segs(key,track,ref,tol):   # ref list (start,end,label), compare those touching span
        g=tr(key,track);r=[x for x in ref if x[1]>t0 and x[0]<t1]
        if len(g)!=len(r):rep(n,key+"/"+track,"count",len(g),len(r))
        for x,q in zip(r,g):
            if x[2]!=q["label"][:len(x[2])]:rep(n,key+"/"+track,"label",x[2],q["label"])
            for e,f in((x[0],q["start"]),(x[1],q["end"])):
                if f is None or abs(e-f)>tol:rep(n,key+"/"+track,"date",x[2],iso(e),iso(f))
                else:st(key+"/"+track+" min",abs(e-f)/6e4)
    # profection
    def bd(Y):
        try:return (dt.datetime(Y,m,d)-dt.datetime(1970,1,1)).total_seconds()*1e3
        except ValueError:return (dt.datetime(Y,3,1)-dt.datetime(1970,1,1)).total_seconds()*1e3
    o=lambda k:str(k)+("th" if 10<k%100<14 else {1:"st",2:"nd",3:"rd"}.get(k%10,"th"))
    segs("prof","year",[(bd(y+a),bd(y+a+1),"age %d: %s house, %s, lord of the year %s"%(a,o(a%12+1),SG[(int(asc//30)+a)%12],RUL[(int(asc//30)+a)%12])) for a in range(0,400)],1)
    # firdaria
    FY=dict(Sun=10,Venus=8,Mercury=13,Moon=9,Saturn=11,Jupiter=12,Mars=7);ch=["Sun","Venus","Mercury","Moon","Saturn","Jupiter","Mars"]
    k=0 if day else 3;seq=[ch[(k+i)%7] for i in range(7)];i=seq.index("Mars");seq=seq[:i+1]+["North Node","South Node"]+seq[i+1:]
    YR=365.2422*864e5;t=bm;MJ=[];SB=[]
    for cyc in range(6):
        for l in seq:
            yy=FY.get(l,3 if l[0]=="N" else 2);MJ.append((t,t+yy*YR,"%s (%d years)"%(l,yy)))
            if l in FY:
                u=t;j=ch.index(l)
                for q in range(7):
                    s=ch[(j+q)%7];e=u+yy*FY[s]/70*YR;SB.append((u,e,l+" / "+s));u=e
            else:SB.append((t,t+yy*YR,l+" (no sub"))
            t+=yy*YR
    segs("fird","major",MJ,120e3);segs("fird","sub",SB,120e3)
    # solar returns
    ref=[]
    ts=cross(lambda t:sg(L("Sun",t),N["Sun"]),grid(max(b+100,a0-400),a1+400,2),10)
    if a0-400<b:ts=[b]+ts
    g=tr("return","return");r=[(x,z) for x,z in zip(ts,ts[1:]) if z>a0 and x<a1]
    if len(r)!=len(g):rep(n,"return","count",len(r),len(g),iso(g[0]["start"]))
    for (x,z),q in zip(r,g):
        if abs(ms(x)-q["start"])>12e4 or abs(ms(z)-q["end"])>12e4:rep(n,"return","date",iso(ms(x)),iso(q["start"]))
        st("return min",abs(ms(x)-q["start"])/6e4)
        x=jd(q["start"]);cu2,a2=swe.houses(x,lat,lon,HS)
        mm=re.search(r"UT: Asc (.*?), MC (.*?); ruler of the Asc (\w+) at (.*?), return (Po?)(\d+) \(WS(\d+)",q["label"])
        ru=RUL[int(a2[0]//30)];rl=L(ru,x);H=next(i+1 for i in range(12) if (rl-cu2[i])%360<(cu2[(i+1)%12]-cu2[i])%360);ws=int((rl//30-a2[0]//30)%12)+1
        e1,e2,e3=[abs(sg(undms(mm[j])+1/120,v)) for j,v in((1,a2[0]),(2,a2[1]),(4,rl))];st("return asc deg",e1)
        if max(e1,e2,e3)>.04 or mm[3]!=ru or int(mm[6])!=H or int(mm[7])!=ws:rep(n,"return","angles",q["label"],dms(a2[0]),dms(a2[1]),ru,dms(rl),H,ws)
        near=set()
        for bb in P:
            for nm,pt in(("Asc",a2[0]),("MC",a2[1]),("Dsc",a2[0]+180),("IC",a2[1]+180)):
                dd=abs(sg(L(bb,x),pt))
                if dd<=5:near.add((bb,nm))
        gn=set(re.findall(r"(\w+) \d+°\d+′ from the (\w+)",q["detail"]))
        if gn!=near:rep(n,"return","near",gn^near,q["label"][:30])
    # progressions
    K=365.2422;pj=lambda t:b+(t-b)/K;re_=lambda x:ms(b+(x-b)*K)
    p0,p1=pj(a0),pj(a1);ref=[]
    mt=[x for x in cross(lambda t:sg(L("Moon",t)*12,0),grid(max(b,p0-3),p1+3,.05),60)]
    if p0-3<b:mt=[b]+mt
    segs("prog","Moon",[(re_(x),re_(z),"progressed Moon in "+SG[int((L("Moon",(x+z)/2))//30)]) for x,z in zip(mt,mt[1:])],3*864e5)
    ev=[(e["label"],e["t"],0) for e in T["prog"]["events"]]
    G=grid(p0,p1,.02)
    for ang,nm in((0,"New"),(180,"Full")):
        for x in cross(lambda t:sg(L("Moon",t)-L("Sun",t),ang),G):ref.append(("progressed %s Moon"%nm,re_(x),12/K))
    for bb in["Sun","Mercury","Venus","Mars"]:
        for q,Lq in N.items():
            for ang in(0,60,90,120,180):
                for s in((1,)if ang in(0,180)else(1,-1)):
                    if bb==q and ang==0 and p0-b<.01:continue
                    for x in cross(lambda t:sg(L(bb,t),Lq+s*ang),G):ref.append(("progressed %s %s natal %s"%(bb,W[ang],q),re_(x),V(bb,x)/K))
    match(n,"prog",[x for x in ref if insp(x[1])],[e for e in ev if "stations" not in e[0]],2*864e5)
    ref=[]
    for bb in list(P)[2:]:
        for x in cross(lambda t:V(bb,t),grid(p0-.5,p1+.5,.1)):ref.append(("progressed %s stations %s"%(bb,"retrograde" if V(bb,x+.05)<0 else "direct"),re_(x),0))
    gs=[e for e in ev if "stations" in e[0]]
    match(n,"progstation",[x for x in ref if insp(x[1])],gs,1e30)
    # transits
    allx=[];HG=grid(a0-3*365-200,a1+3*365+200,1.0);VT={}
    for bb in["Jupiter","Saturn","Uranus","Neptune","Pluto"]:VT[bb]=[L(bb,t) for t in HG]
    ref=[]
    for bb,tab in VT.items():
        sta=[x for x in cross(lambda t:V(bb,t),HG[::4])]
        for q,Lq in N.items():
            for ang in(0,90,180):
                for s in((1,-1)if ang==90 else(1,)):
                    pt=Lq+s*ang;f=lambda t:sg(L(bb,t),pt);xs=[]
                    v=[sg(z,pt) for z in tab]
                    for i in range(1,len(v)):
                        if abs(v[i])<20 and abs(v[i-1])<20 and (v[i]<0)!=(v[i-1]<0):xs.append(bis(f,HG[i-1],HG[i]))
                    for z in sta:
                        i=min(range(len(HG)),key=lambda i:abs(HG[i]-z)) if abs(f(z))<.02 else None
                        if i is None or i<1 or i>=len(HG)-1:continue
                        lo,hi=z-1,z+1
                        if f(lo)*f(z)<0 and f(hi)*f(z)<0 and not any(lo<x<hi for x in xs):xs+=[bis(f,lo,z),bis(f,z,hi)]
                    xs.sort();gr=[]
                    for x in xs:
                        if gr and x-gr[-1][-1]<=500:gr[-1].append(x)
                        else:gr.append([x])
                    for gg in gr:
                        gg2=gg
                        for i,x in enumerate(gg):
                            if a0<=x<a1 and not (bb==q and ang==0 and abs(x-b)<.01):ref.append(("%s %s natal %s, pass %d of %d (%s)"%(bb,W[ang],q,i+1,len(gg),"retrograde" if V(bb,x)<0 else "direct"),ms(x),V(bb,x)))
    E=T["transit"]["events"]
    match(n,"transit",ref,[(e["label"],e["t"],0) for e in E if e["group"]!="Mars stations"],36e5)
    def hits(Lx,orb,o1=0):
        return {"%s natal %s"%(W[a],q):abs(abs(sg(Lx,z))-a) for q,z in N.items() for a in(0,90,180) if abs(abs(sg(Lx,z))-a)<=orb+o1}
    def cmp_hits(key,lab,Lx,orb,when):
        got=set(re.findall(r"((?:conjunct|square|opposite) natal \w+) \(",lab));H=hits(Lx,orb)
        for z in got^set(H):
            if abs(hits(Lx,orb,.1).get(z,9)-orb)>.02:rep(n,key,"contact",z,when,lab)
    # mars stations
    ref=[]
    for x in cross(lambda t:V("Mars",t),grid(a0,a1,2)):
        if hits(L("Mars",x),2.5):ref.append((x,"retrograde" if V("Mars",x+1)<0 else "direct"))
    g=[e for e in E if e["group"]=="Mars stations"]
    for x,w in ref:
        z=[e for e in g if abs(e["t"]-ms(x))<864e5/2 and w in e["label"]]
        if not z:rep(n,"marsst","missing",iso(ms(x)),w,hits(L("Mars",x),2.5));continue
        st("marsst min",abs(z[0]["t"]-ms(x))/6e4);cmp_hits("marsst",z[0]["label"],L("Mars",x),2.5,iso(ms(x)))
    if len(g)!=len(ref):rep(n,"marsst","count",len(ref),len(g))
    # eclipses
    ref=[]
    for kind in("solar","lunar"):
        t=a0-1
        while 1:
            if kind=="solar":fl,tr_=swe.sol_eclipse_when_glob(t,swe.FLG_MOSEPH,0)
            else:fl,tr_=swe.lun_eclipse_when(t,swe.FLG_MOSEPH,0)
            x=tr_[0];t=x+10
            if x>=a1:break
            if x<a0:continue
            ty="hybrid" if fl&swe.ECL_ANNULAR_TOTAL else "total" if fl&swe.ECL_TOTAL else "annular" if fl&swe.ECL_ANNULAR else "penumbral" if fl&swe.ECL_PENUMBRAL and not fl&swe.ECL_PARTIAL else "partial"
            Lx=L("Sun" if kind=="solar" else "Moon",x);H=hits(Lx,3)
            z=[e for e in T["eclipse"]["events"] if abs(e["t"]-ms(x))<36e5]
            if bool(H)!=bool(z) and (not H or min(H.values())<2.98):rep(n,"eclipse","listing",kind,iso(ms(x)),H,z)
            if z:
                ref.append(1);st("eclipse min",abs(z[0]["t"]-ms(x))/6e4);cmp_hits("eclipse",z[0]["label"],Lx,3,iso(ms(x)))
                if not z[0]["label"].startswith("%s %s"%(ty,kind)):rep(n,"eclipse","type",ty,z[0]["label"],iso(ms(x)))
    if len(ref)!=len(T["eclipse"]["events"]):rep(n,"eclipse","count",len(ref),len(T["eclipse"]["events"]))
    # bounds
    eps=swe.calc_ut(b,swe.ECL_NUT,0)[0][0]
    if polar:
        if T["bounds"]["tracks"] or "Unavailable" not in T["bounds"]["note"]:rep(n,"bounds","polar")
    else:
        def oa(x):
            ra,de,_=swe.cotrans((x%360,0,1),-eps);return ra-math.degrees(math.asin(math.tan(math.radians(de))*math.tan(math.radians(lat))))
        arc=lambda x:(oa(x)-oa(asc))%360
        ed=[]
        for s in range(12):
            z=0
            for l,e in BND[s]:
                x=(s*30+z-asc)%360;z=e
                if 0<x<179:ed.append((x,arc(asc+x),l,asc+x))
        ed.sort();k=int(asc//30);l0=next(l for l,e in BND[k] if asc%30<e);ed=[(0,0,l0,asc)]+ed
        w=lambda a:bm+a*365.2425*864e5
        segs("bounds","bound lord",[(w(u[1]),w(v[1]),"bound of "+u[2]) for u,v in zip(ed,ed[1:])],25*864e5)
        ref=[]
        for q in list(P)[:7]:
            for a,nm in((0,"natal "+q),(60,"the sextile of "+q),(90,"the square of "+q),(120,"the trine of "+q),(180,"the opposition of "+q)):
                for s in((1,)if a in(0,180)else(1,-1)):
                    x=(N[q]+s*a-asc)%360
                    if 0<x<180:
                        t=w(arc(asc+x))
                        if insp(t):ref.append(("directed Asc meets "+nm,t,1/365.25))
        match(n,"bounds",ref,[(e["label"],e["t"],0) for e in T["bounds"]["events"]],25*864e5)
    # releasing
    fo=(asc+N["Moon"]-N["Sun"])%360 if day else (asc+N["Sun"]-N["Moon"])%360;sp=(2*asc-fo)%360
    ZY=[15,8,20,25,19,20,8,15,12,27,30,12]
    for nm,l in(("Fortune",fo),("Spirit",sp)):
        s=int(l//30);t=bm;A=[];B_=[]
        while t<t1:
            e=t+ZY[s]*360*864e5;A.append((t,e,SG[s]+" (lord "+RUL[s]));u=t;k=s;i=0;lb=0
            while u<e:
                if i==12:k=(s+6)%12
                z=min(e,u+ZY[k]*30*864e5);B_.append((u,z,"%s / %s (lord %s)%s"%(SG[s],SG[k],RUL[k],", loosing" if i==12 else "")));u=z;k=(k+1)%12;i+=1
            t=e;s=(s+1)%12
        segs("zr",nm+" L1",A,6e4);segs("zr",nm+" L2",B_,6e4)
    # dasha
    swe.set_sid_mode(swe.SIDM_LAHIRI)
    SF=F|swe.FLG_SIDEREAL
    sid=lambda bd_,t:swe.calc_ut(t,bd_,SF)[0][0]
    ms_=sid(1,b);D=[("Ketu",7),("Venus",20),("Sun",6),("Moon",10),("Mars",7),("Rahu",18),("Jupiter",16),("Saturn",19),("Mercury",17)]
    w=360/27;i=int(ms_//w);fr=ms_%w/w;t=bm-fr*D[i%9][1]*365.25*864e5;A=[];B_=[];C=[]
    for k in range(9):
        l,yy=D[(i+k)%9];A.append((max(t,bm),t+yy*365.25*864e5,l));u=t
        for j in range(9):
            l2,y2=D[(i+k+j)%9];e=u+yy*y2/120*365.25*864e5;v=u
            for h2 in range(9):
                l3,y3=D[(i+k+j+h2)%9];z=v+yy*y2*y3/14400*365.25*864e5
                if z>bm:C.append((max(v,bm),z,l+" / "+l2+" / "+l3))
                v=z
            if e>bm:B_.append((max(u,bm),e,l+" / "+l2))
            u=e
        t+=yy*365.25*864e5
    segs("dasha","mahadasha",A,864e5);segs("dasha","antardasha",B_,864e5);segs("dasha","pratyantardasha",C,864e5)
    # jyotish
    msn=int(ms_//30);swe.set_sid_mode(swe.SIDM_LAHIRI);ls=int(((asc-swe.get_ayanamsa_ex_ut(b,swe.FLG_MOSEPH)[1])%360)//30)
    for nm,bd_,tk in(("Saturn",6,"Saturn"),("Jupiter",5,"Jupiter"),("Rahu",10,"nodes")):
        x0=max(b,a0-1500);xs=cross(lambda t:sg(sid(bd_,t)*12,0),grid(x0,a1+1500,.5),60)
        if x0==b:xs=[b]+xs
        J=[]
        for u,v in zip(xs,xs[1:]):
            s=int(sid(bd_,(u+v)/2)//30);J.append((ms(u),ms(v),"%s in %s: %s from the Moon, %s from the Lagna"%(nm,RA[s],o((s-msn)%12+1),o((s-ls)%12+1)),s))
        segs("jtransit",tk,J,(12 if nm=="Rahu" else 2)*36e5)
        if nm=="Saturn":
            ph={11:"Sadhe Sati, first",0:"Sadhe Sati, second",1:"Sadhe Sati, third",7:"Saturn 8th"}
            segs("jtransit","Saturn spans",[(q[0],q[1],ph[(q[3]-msn)%12]) for q in J if (q[3]-msn)%12 in ph],2*36e5)
for c in json.load(open(sys.argv[1])):
    print("--",c["name"],flush=True);one(c)
print(bad)
for k,v in sorted(stat.items()):print("%-32s %.2f"%(k,v))
