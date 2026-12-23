# Draws made-up schedule cells (codes, numbers, dates, names nobody has) in many fonts, sizes and colours, blurred, tilted and compressed.
# python3 make_cells.py TAG SCALE SEED → data_TAG_64.npz, _160, _320. Needs numpy, opencv-python-headless, pillow and fonts in ./fonts.
import numpy as np, cv2, glob, random, sys, os, string
from PIL import Image, ImageDraw, ImageFont
CH=" 0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz.-/\\:&()',+*#=_%"
IDX={c:i+1 for i,c in enumerate(CH)}
H=24; CAP=14
SF='/usr/share/fonts/'
F_MAIN=[SF+'truetype/crosextra/Carlito-Bold.ttf',SF+'truetype/crosextra/Carlito-Regular.ttf',SF+'truetype/liberation/LiberationSans-Bold.ttf',SF+'truetype/liberation/LiberationSans-Regular.ttf']
F_ALL=[f for f in sorted(glob.glob('fonts/*.ttf'))]+[SF+'opentype/inter/Inter-Bold.otf',SF+'opentype/inter/Inter-Medium.otf',SF+'opentype/inter/Inter-Regular.otf',SF+'truetype/dejavu/DejaVuSans.ttf',SF+'truetype/dejavu/DejaVuSans-Bold.ttf',SF+'truetype/crosextra/Carlito-BoldItalic.ttf',SF+'truetype/crosextra/Caladea-Bold.ttf',SF+'truetype/crosextra/Caladea-Regular.ttf',SF+'truetype/liberation/LiberationSans-BoldItalic.ttf']
_c={}
def font(p,s):
    k=(p,s)
    if k not in _c: _c[k]=ImageFont.truetype(p,s)
    return _c[k]
R=random
CODES=['D1','D2','D3','D4','N1','N2','N3','N4','E1','E2','E3','E4','D5','N5','E5']
CODES2=['D','N','E','DV','NV','PR','OR','AD','AL','EL','AL/EL','Em\\L','SL','SF','NA','HQ','RUH','SPD','STC','VL','AB','BL','BL-M','BL-C','BW','BW-M','BW-E','BW-A','BW-S','BJ-M','BJ-E','TR','ZL-M','ZL-E','QD','ZO','GR','WD','PS','Zu','UFC','ZL-E**','BL**','O','OFF','OFF Request','M','A','A2','D6','N6','E6','D7','N7','D8','N8','P','PM','AM','ACLS','BLS','PULL OUT','DS','NS','ES','CL','ML','UL','DO','CO','PH','TL','F.M','GP','Sr.F','Sr.GP','MCI','MD','C','S','SS','ND','LD','AD1','AD2','D1/D2','D4/D3','D1 \\ N1 \\ E1','D2 \\ N2 \\ E2','D3 \\ N3','D4 \\ N4 \\ E4','D10','D11','D12','N10','M1','M2','A1']
WD=['Sun','Mon','Tue','Wed','Thu','Fri','Sat','SUN','MON','TUE','WED','THU','FRI','SAT','Tues','Thur','Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday']
MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec','January','February','March','April','May','June','July','August','September','October','November','December']
PH=['Annual Leave','Annual leave','Riyadh Season','Sick Leave','Emergency Leave','Eid Leave','NA','Orientation','Transfer','Resigned','Maternity Leave','Vacation','End of Contract','Off Project','Training','Night Off','Exam Leave','Study Leave','Business Leave','SN','HMG-ID','NAME','Name','Title','Mobile #','Mobile','Phone','ID','UNIT / DEPARTMENT','Month&Year','Month & Year','HABIB Medical Center DOCTORS','Qiddiya-EMERGENCY','Qiddiyah EMERGENCY (FSED)','Shift','Regular Hours','Description','Location','Upper Village','Lower Village','Upper office clinic 242','Lower office clinic 242','Nairyiah Project','On-call Duty','MCI 2nd Physician','Off Request','Annual leave / Eid leave','SABIC Compound - Morning Shift','SABIC Compound - Night Shift','SABIC Technology Center - Riyadh','SABIC Global Headquarter - Riyadh','King Khaled Airport','Consultant - EM','Sr. Specialist - EM','Project Manager','Prepared By:','Reviewed By:','Approved By:','Clinical Coordinator','Team Leader','Medical Director','Medical Admin','Full name','National ID','CODE GUIDE','Shift time','Hours','Location and clinic','OFF PROJECT','Admin','ORIENTATION','FSED','TOTAL','Total','Specialist','Consultant','Resident','Registrar','Assigned Clinic','Admin Day = 9:00 - 19:00','BLVD City','BLVD World','Bujairi','Turaif','Zallal','Qeddiyah - Alhessn','Winter Dera','Power Slap','Six Flags']
SY='a al an ar as ba be bo da de di do el en er fa fe ga ha hi ho in ja jo ka ke la le li lo ma me mi mo na ne ni no o ra re ri ro sa se sh so ta te ti to u wa ya yo za'.split()
_n=random.Random(5)
FN=[''.join(_n.choice(SY) for _ in range(_n.randint(2,4))).capitalize() for i in range(260)]   # names nobody has
LN=[''.join(_n.choice(SY) for _ in range(_n.randint(2,5))).capitalize() for i in range(260)]
def rs(cs,a,b): return ''.join(R.choice(cs) for _ in range(R.randint(a,b)))
def hrs():
    a,b=R.randint(0,23),R.randint(0,23); m=lambda:R.choice(['00','00','00','30','15','45'])
    s=R.choice([' - ','-',' – '.replace('–','-')]); k=R.random()
    if k<.4: return f'{a}:{m()}{s}{b}:{m()}'
    if k<.6: return f'{a:02d}:{m()}{s}{b:02d}:{m()}'
    if k<.85: return f'{a%12+1:02d}:{m()} {R.choice(["AM","PM"])}{s}{b%12+1:02d}:{m()} {R.choice(["AM","PM"])}'
    return f'{a%12+1} {R.choice(["AM","PM"])}{s}{b%12+1} {R.choice(["AM","PM"])}'
def name():
    n=R.choice(FN); k=R.random()
    if k<.6: n+=' '+R.choice(LN+FN)
    if k<.15: n+=' '+R.choice(LN)
    if R.random()<.12: n=n.upper()
    if R.random()<.7: n=R.choice(['Dr.','Dr. ','Dr ','DR. '])+n
    if R.random()<.05: n+=R.choice([' - TL',' (FA)',' (Leader)'])
    return n
def text(kind):
    if kind==0:
        k=R.random()
        if k<.42: return R.choice(CODES)
        if k<.72: return R.choice(CODES2)
        if k<.88: return str(R.randint(1,31))
        if k<.92: return R.choice(WD)
        return rs(string.ascii_uppercase+string.digits,1,3)
    if kind==1:
        k=R.random()
        if k<.2: return R.choice(WD)
        if k<.34: return str(R.randint(100000,999999)) if R.random()<.8 else rs(string.digits,4,8)
        if k<.5: return '5'+rs(string.digits,8,8) if R.random()<.7 else '05'+rs(string.digits,8,8)
        if k<.58: return R.choice(MON)+R.choice(['-',' ',', '])+R.choice([str(R.randint(24,35)),'20'+str(R.randint(24,35))])
        if k<.7: return hrs()
        if k<.82: return R.choice([p for p in PH if len(p)<=17])
        if k<.9: return R.choice(FN)
        return rs(string.ascii_letters+string.digits+'  -./',2,10).strip() or 'A'
    k=R.random()
    if k<.6: return name()
    if k<.8: return R.choice(PH)
    if k<.88: return hrs()
    return ' '.join(rs(string.ascii_lowercase,1,9).capitalize() if R.random()<.5 else rs(string.ascii_letters+string.digits,1,7) for _ in range(R.randint(1,4)))[:26]
COL=[((255,255,255),(0,0,0))]*3+[((112,48,160),(255,255,255)),((112,173,71),(0,0,0)),((255,102,0),(0,0,0)),((0,176,240),(0,0,0)),((20,20,220),(255,255,255)),((20,20,220),(255,200,150)),((197,90,17),(0,0,0)),((255,217,102),(0,0,0)),((192,40,30),(255,220,60)),((0,0,0),(255,220,60)),((165,165,165),(0,0,0)),((48,48,150),(255,255,255)),((200,30,30),(255,255,255)),((217,217,217),(0,0,0)),((0,90,200),(255,255,255)),((210,255,255),(0,0,60)),((70,80,100),(255,255,255)),((212,175,55),(255,255,255)),((215,165,190),(255,255,255))]
def ink(rgb):
    # background = median of the rows just above and below the letters; ink = how far each pixel is from it towards the letters' colour
    x=rgb.astype(np.float32); W=x.shape[1]; e=min(3,W//6)
    bg=np.median(np.concatenate([x[2:5].reshape(-1,3),x[19:22].reshape(-1,3)]),0)
    d=x-bg; b=d[6:18,e:W-e].reshape(-1,3); m=(b*b).sum(1); k=max(4,int(m.size*.08)); u=b[np.argsort(m,kind='stable')[-k:]].mean(0); n=float(np.sqrt((u*u).sum()))
    if n<1: return np.zeros(x.shape[:2],np.uint8)
    return (np.clip((d@(u/n))/max(n,26.),0,1.25)*204).astype(np.uint8)
def sample(kind,maxw):
    while True:
        t=text(kind); blank=kind<2 and R.random()<.05; p=R.choice(F_MAIN) if R.random()<.6 else R.choice(F_ALL)
        hc=float(np.exp(R.uniform(np.log(5.2),np.log(20)))) if R.random()<.8 else R.uniform(5.2,9)
        S=max(2,int(np.ceil(28/hc))); fs=int(round(hc*S/.66)); f=font(p,max(8,min(140,fs)))
        cb=f.getbbox('H'); cap=cb[3]-cb[1]; S=cap/hc   # real supersampling
        bb=f.getbbox(t); w=bb[2]-bb[0]
        if w/S*CAP/hc+10>maxw: continue
        break
    if R.random()<.75:
        bg,fg=R.choice(COL); j=lambda c:tuple(int(np.clip(v+R.randint(-18,18),0,255)) for v in c); bg,fg=j(bg),j(fg)
    else:
        while True:
            bg=tuple(R.randint(0,255) for _ in range(3)); fg=tuple(R.randint(0,255) for _ in range(3))
            if sum(abs(a-b) for a,b in zip(bg,fg))>190: break
    mx,my=int(cap*1.2),int(cap*.9); W0,H0=w+2*mx,cap+2*my
    im=Image.new('RGB',(W0,H0),bg); d=ImageDraw.Draw(im); blank or d.text((mx-bb[0],my-cb[1]),t,font=f,fill=fg)
    if R.random()<.6:   # borders of the cell, near the text
        lc=R.choice([(0,0,0)]*4+[(80,230,220),(240,200,60),(150,150,150),(255,255,255)]); th=max(1,int(R.uniform(.05,.22)*cap))
        gy=R.uniform(.12,.75)*cap; gx=R.uniform(.12,1.1)*cap
        if R.random()<.8: d.rectangle([0,0,W0,int(my-gy)],fill=lc if R.random()<.7 else bg); d.rectangle([0,int(my-gy)-th,W0,int(my-gy)],fill=lc)
        if R.random()<.8: y=int(my+cap+gy); d.rectangle([0,y,W0,y+th],fill=lc)
        if R.random()<.6: x=int(mx-gx); d.rectangle([x-th,0,x,H0],fill=lc); 
        if R.random()<.6: x=int(mx+w+gx); d.rectangle([x,0,x+th,H0],fill=lc)
    a=np.asarray(im)
    ang=R.gauss(0,.8) if R.random()<.5 else 0; sh=R.gauss(0,.03) if R.random()<.3 else 0; ox,oy=R.uniform(0,8),R.uniform(0,8)
    s=1/S; pad=8; w1,h1=int(W0*s)+2*pad+8,int(H0*s)+2*pad+8
    # supersampled canvas -> native, with sub-pixel shift
    pre=cv2.GaussianBlur(a,(0,0),max(.01,S*.38)) if S>1.3 else a
    ca,sa=np.cos(np.radians(ang))*s,np.sin(np.radians(ang))*s
    M=np.array([[ca,sa+sh*s,pad+ox-0*sa],[-sa,ca,pad+oy]],np.float32)
    b=cv2.warpAffine(pre,M,(w1,h1),flags=cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
    k=R.random()
    if k<.55: b=cv2.GaussianBlur(b,(0,0),R.uniform(.2,.95)*max(1,hc/9))
    elif k<.62:
        L=R.choice([2,3]); ker=np.zeros((3,3),np.float32); ker[1,:]=1/3 if R.random()<.5 else 0
        if ker.sum()==0: ker[:,1]=1/3
        b=cv2.filter2D(b,-1,ker)
    if R.random()<.35: b=np.clip(b.astype(np.float32)*R.uniform(.55,1.05)+R.uniform(-15,25)+np.random.normal(0,R.uniform(1,9),b.shape),0,255).astype(np.uint8)
    if R.random()<.15: r=R.uniform(.75,1.3); b=cv2.resize(b,None,fx=r,fy=r,interpolation=R.choice([cv2.INTER_LINEAR,cv2.INTER_AREA])); s*=r; M=M*r
    if R.random()<.8: b=cv2.imdecode(cv2.imencode('.jpg',b[...,::-1],[1,R.randint(28,95)])[1],1)[...,::-1]
    # crop around the text and scale to 24 high, as the reader does (with its errors: size, place)
    q=(CAP/(cap*np.hypot(M[0,0],M[1,0])))*np.exp(R.gauss(0,.11)); c=M@np.array([mx+w/2,my+cap/2,1]); 
    tw=w*np.hypot(M[0,0],M[1,0])*q; ow=int(np.clip(tw+R.uniform(5,16),14,maxw)); cx=c[0]+R.gauss(0,1.2)/q; cy=c[1]+R.gauss(0,1.1)/q
    if q<.7: b=cv2.GaussianBlur(b,(0,0),.4/q)
    A=np.array([[q,0,ow/2-cx*q],[0,q,H/2-cy*q]],np.float32)
    o=cv2.warpAffine(b,A,(ow,H),flags=cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
    return ink(o),'' if blank else t
def job(a):
    kind,maxw,n,seed=a; R.seed(seed); np.random.seed(seed%2**32); cv2.setNumThreads(1)
    X=np.zeros((n,H,maxw),np.uint8); ML={64:12,160:20,320:32}[maxw]; Y=np.zeros((n,ML),np.uint8); 
    for i in range(n):
        while True:
            o,t=sample(kind,maxw)
            if len(t)<=ML: break
        X[i,:,:o.shape[1]]=o; Y[i,:len(t)]=[IDX[c] for c in t]
    return X,Y
if __name__=='__main__':
    from multiprocessing import Pool
    import time; t0=time.time(); tag=sys.argv[1]; scale=float(sys.argv[2]); base=int(sys.argv[3])
    with Pool(4) as p:
        for kind,maxw,n in ((0,64,int(300000*scale)),(1,160,int(140000*scale)),(2,320,int(80000*scale))):
            r=p.map(job,[(kind,maxw,n//40,base+kind*1000+i) for i in range(40)],chunksize=1)
            np.savez(f'data_{tag}_{maxw}.npz',X=np.concatenate([a for a,_ in r]),Y=np.concatenate([b for _,b in r])); print(maxw,n,time.time()-t0,flush=True)
