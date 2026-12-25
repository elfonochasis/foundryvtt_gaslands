"""Texturas propias (pip install opencv-python-headless numpy): hormigón, máscara de plantilla gastada, rodadas, pincelada y chapa oscura."""
import numpy as np, cv2
rng=np.random.default_rng(11); O='/home/claude/foundryvtt_gaslands/assets/ui/'
import os; os.makedirs(O,exist_ok=True)
def fbm(h,w,base,octs,seed,pers=.55):   # ruido periódico (repetible sin costura)
    r=np.random.default_rng(seed); out=np.zeros((h,w),np.float32); a=1;t=0
    for o in range(octs):
        n=base*2**o; g=r.random((n,n),np.float32); g=np.pad(g,3,mode='wrap'); s=cv2.resize(g,(int(w*(n+6)/n),int(h*(n+6)/n)),interpolation=cv2.INTER_CUBIC); oy,ox=int(3*h/n),int(3*w/n); out+=a*s[oy:oy+h,ox:ox+w]; t+=a; a*=pers
    return out/t
N=768
c=fbm(N,N,3,8,1); f=fbm(N,N,24,5,2); st=fbm(N,N,6,6,3)
v=232+ (c-.5)*46+(f-.5)*26
v-=np.clip((st-.6)*8,0,1)*20
pits=np.zeros((N,N),np.float32)
for _ in range(420):
    x,y=rng.integers(0,N,2); r=float(rng.gamma(1.6,.9)); cv2.ellipse(pits,(int(x),int(y)),(max(1,int(r+.5)),max(1,int(r*.7+.5))),float(rng.integers(0,180)),0,360,float(rng.uniform(.25,1)),-1,cv2.LINE_AA)
sh=cv2.GaussianBlur(np.roll(pits,(1,1),(0,1)),(0,0),1.0); v-=pits*52; v+=sh*16
for _ in range(9):
    p=rng.integers(0,N,2).astype(float); a=rng.uniform(0,6.28); pts=[]
    for k in range(60): pts.append(p.copy()); a+=rng.normal(0,.35); p+=np.array([np.cos(a),np.sin(a)])*5
    m=np.zeros((N,N),np.float32); cv2.polylines(m,[np.int32(pts)],False,1.0,1,cv2.LINE_AA); v-=m*rng.uniform(8,26)
img=np.stack([v*.985,v*.995,v],-1); cv2.imwrite(O+'hormigon.webp',np.clip(img,0,255).astype(np.uint8),[cv2.IMWRITE_WEBP_QUALITY,82])
# máscara para titulares de plantilla
m=fbm(512,1024,34,5,5,.8); g=fbm(512,1024,6,3,6); k=m*.72+g*.28; a=np.clip((k-np.quantile(k,0.055))*24,0,1); al=(a*255).astype(np.uint8)
cv2.imwrite(O+'gastado.webp',np.dstack([np.zeros((512,1024,3),np.uint8),al]),[cv2.IMWRITE_WEBP_QUALITY,70])
# rodada de neumático
W,H=1600,220; t=np.zeros((H,W),np.float32)
for r in range(5):
    y=18+r*40
    for x in range(-40,W+40,26):
        s=1 if r%2 else -1; q=np.int32([[x,y+(0 if s>0 else 10)],[x+17,y+(10 if s>0 else 0)],[x+17,y+(38 if s>0 else 28)],[x,y+(28 if s>0 else 38)]]); cv2.fillPoly(t,[q],1.0,cv2.LINE_AA)
yy,xx=np.mgrid[0:H,0:W]; n=fbm(H,W,8,7,9,.7); fade=np.clip(xx/260,0,1)*np.clip((W-xx)/560,0,1); a=np.clip((n+fade*.62-.78)*9,0,1)*t
M=cv2.getRotationMatrix2D((W/2,H/2),-2.2,.96); a=cv2.warpAffine(a,M,(W,H)); cv2.imwrite(O+'rodada.webp',np.dstack([np.zeros((H,W,3),np.uint8)+np.uint8([44,40,38]),(a*255).astype(np.uint8)]),[cv2.IMWRITE_WEBP_QUALITY,75])
# pincelada (máscara para franjas)
W,H=1200,160; b=np.zeros((H,W),np.float32); n1=fbm(H,W,4,3,14); lines=cv2.resize(np.random.default_rng(3).random((H,14),np.float32),(W,H),interpolation=cv2.INTER_LINEAR); L=26+(cv2.resize(np.random.default_rng(4).random((H,1),np.float32),(W,H))*46); R=W-26-(cv2.resize(np.random.default_rng(8).random((H,1),np.float32),(W,H))*70)
yy,xx=np.mgrid[0:H,0:W]; edge=np.clip((xx-L)/8,0,1)*np.clip((R-xx)/8,0,1); top=10+n1*14; e2=np.clip((yy-top)/3,0,1)*np.clip((H-top-yy)/3,0,1); endw=np.clip(np.minimum(xx-20,W-20-xx)/240,0,1); a=edge*e2*np.clip((lines+endw*1.3-.32)*5,0,1)
cv2.imwrite(O+'brochazo.webp',np.dstack([np.zeros((H,W,3),np.uint8),(a*255).astype(np.uint8)]),[cv2.IMWRITE_WEBP_QUALITY,75])
# suelo de las pistas nuevas
N=2048; r=np.random.default_rng(5)
h=fbm(N,N,3,9,31,.52); fine=fbm(N,N,110,4,32,.75); big=fbm(N,N,2,4,33)
H=h*70+fine*5
# piedras
st=np.zeros((N,N),np.float32)
for _ in range(2600):
    x,y=r.integers(0,N,2); R=float(np.clip(r.gamma(1.3,1.9),1.2,13)); 
    if big[y,x]<.5 and R>4: continue
    a=float(r.uniform(0,180)); L=np.zeros((40,40),np.float32); cv2.ellipse(L,(20,20),(int(R+.5),max(1,int(R*r.uniform(.6,.95)+.5))),a,0,360,1.0,-1,cv2.LINE_AA); L=cv2.GaussianBlur(L,(0,0),max(.5,R*.22)); y0,x0=y-20,x-20
    if y0<0 or x0<0 or y0+40>N or x0+40>N: continue
    st[y0:y0+40,x0:x0+40]=np.maximum(st[y0:y0+40,x0:x0+40],L*R*.8)
H+=st
# rodadas: surcos con dibujo
tr=np.zeros((N,N),np.float32); dark=np.zeros((N,N),np.float32)
for k in range(9):
    p=r.uniform(0,N,2); a=r.uniform(0,6.28); c=r.normal(0,.004); pts=[]
    p=p-np.array([np.cos(a),np.sin(a)])*1500
    for i in range(1500): c+=r.normal(0,.00012); a+=c*.5; p=p+np.array([np.cos(a),np.sin(a)])*2.4; pts.append((p[0],p[1],a))
    for s in(-1,1):
        L=np.array([(x-np.sin(b)*s*34,y+np.cos(b)*s*34) for x,y,b in pts]); m=np.zeros((N,N),np.float32); cv2.polylines(m,[np.int32(L*16)],False,1.0,22,cv2.LINE_AA,4)
        d=np.zeros((N,N),np.float32)
        for (x,y),(_,_,b) in zip(L[::4],pts[::4]):
            for q in(-1,1): e=(x-np.sin(b)*q*5-np.cos(b)*3,y+np.cos(b)*q*5-np.sin(b)*3); cv2.line(d,(int(e[0]),int(e[1])),(int(e[0]+np.cos(b+q*.9)*6),int(e[1]+np.sin(b+q*.9)*6)),1.0,2,cv2.LINE_AA)
        w=float(r.uniform(.35,.9))*np.clip((fbm(N,N,5,4,60+k)-.36)*6,0,1); m=cv2.GaussianBlur(m,(0,0),1.6); tr-=m*w*3.2; tr+=d*m*w*2.6; dark=np.maximum(dark,m*w)
H+=tr
gx=cv2.Sobel(H,cv2.CV_32F,1,0,ksize=3)/8; gy=cv2.Sobel(H,cv2.CV_32F,0,1,ksize=3)/8
light=np.clip(1+(gx*.62+gy*.62)*.34,.5,1.5); ao=1-np.clip(cv2.GaussianBlur(H,(0,0),7)-H,0,7)*.035
base=np.stack([np.interp(h,[.3,.5,.7],q) for q in([74,98,128],[104,130,158],[131,160,186])],-1).astype(np.float32)
t=np.clip((big-.5)*4+.5,0,1)[...,None]; base=base*(1-t*.22)+np.float32([88,92,97])*t*.22
sm=np.clip(st/3,0,1)[...,None]; base=base*(1-sm*.75)+np.float32([118,126,133])*sm*.75
img=base*(light*ao*(1-dark*.2))[...,None]*(.94+.12*fine)[...,None]
cv2.imwrite(O+'yermo.webp',np.clip(img*.93,0,255).astype(np.uint8),[cv2.IMWRITE_WEBP_QUALITY,78])
