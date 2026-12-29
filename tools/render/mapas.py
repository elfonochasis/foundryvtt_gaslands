"""Mapas de pista a escala (1200 mm = 120 cm de mesa) con suelos escaneados de Poly Haven (CC0). Todo es plano: lo que tiene volumen se pone como ficha.
python3 polyhaven.py; python3 mapas.py [yermo arena asfalto autopista tierra pintura]"""
import os, sys, math, numpy as np, cv2
PH=os.environ.get('PH','/home/claude/ph'); OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../assets/mapas'); PI=os.path.join(OUT,'../pista'); N=4096; K=N/1200
F=np.float32
def fbm(base,octs,seed,pers=.55,n=N):
    r=np.random.default_rng(seed); out=np.zeros((n,n),F); a=1; t=0
    for o in range(octs):
        q=min(n,base*2**o); g=r.random((q+3,q+3),F); m=np.float32([[ (q)/n,0,1],[0,q/n,1]]); out+=a*cv2.warpAffine(g,m,(n,n),flags=cv2.INTER_CUBIC|cv2.WARP_INVERSE_MAP); t+=a; a*=pers
    return out/t
def smooth(x,a,b): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def tex(name,ch,mm,rot=0,off=(0,0)):
    im=cv2.imread(f'{PH}/t/{name}_{ch}.jpg',cv2.IMREAD_COLOR if ch=='d' else cv2.IMREAD_GRAYSCALE); w=int(mm*K); im=cv2.resize(im,(w,w),interpolation=cv2.INTER_AREA).astype(F)/255
    if ch=='d': im=im**2.2
    c,s=math.cos(math.radians(rot)),math.sin(math.radians(rot)); m=np.float32([[c,-s,off[0]*K+9e3],[s,c,off[1]*K+9e3]]); xx,yy=np.meshgrid(np.arange(N,dtype=F),np.arange(N,dtype=F)); return cv2.remap(im,(m[0,0]*xx+m[0,1]*yy+m[0,2])%w,(m[1,0]*xx+m[1,1]*yy+m[1,2])%w,cv2.INTER_LINEAR,borderMode=cv2.BORDER_WRAP)
def lay(name,mm,seed,rot=17):
    """Dos copias giradas y mezcladas por manchas, para que no se vea la repetición."""
    m=smooth(fbm(5,5,seed),.44,.56); a,b=(tex(name,'d',mm,rot),tex(name,'d',mm*1.27,rot+101,(37,91))); h1,h2=(tex(name,'h',mm,rot),tex(name,'h',mm*1.27,rot+101,(37,91))); return a*(1-m[...,None])+b*m[...,None],h1*(1-m)+h2*m
def mix(A,B,m,a=.42,b=.58):
    """Mezcla por altura: el material de abajo asoma por los huecos."""
    q=smooth(m+(B[1]-A[1])*.35,a,b); return A[0]*(1-q[...,None])+B[0]*q[...,None],A[1]*(1-q)+B[1]*q,q
def tone(c,rgb,k=1.0): g=c.mean(axis=(0,1)); t=(np.array(rgb[::-1],F)/255)**2.2; return c*(1-k+k*t/np.maximum(g,1e-3))
def poly(pts,w,closed=False,soft=0):
    m=np.zeros((N,N),np.uint8); cv2.polylines(m,[np.int32(np.array(pts)*K*16)],closed,255,max(1,int(w*K)),cv2.LINE_AA,4); m=m.astype(F)/255; return cv2.GaussianBlur(m,(0,0),soft*K) if soft else m
def spline(P,n=60,closed=False):
    P=[np.array(p,float) for p in P]; L=len(P); out=[]
    for i in range(L if closed else L-1):
        a,b,c,d=(P[(i+k)%L] if closed else P[max(0,min(L-1,i+k))] for k in(-1,0,1,2))
        for t in np.linspace(0,1,n,endpoint=False): out.append(.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t**3))
    if not closed: out.append(P[-1])
    return np.array(out)
def side(p,o):
    d=np.gradient(p,axis=0); n=np.stack([-d[:,1],d[:,0]],1)/np.maximum(np.linalg.norm(d,axis=1),1e-6)[:,None]; return p+n*o
def skids(seed,n,paths=None,w=(6,8),area=(0,1200)):
    """Marcas de derrape: dos ruedas a 24 mm, con dibujo de tacos y presión variable."""
    r=np.random.default_rng(seed); M=np.zeros((N,N),F)
    for k in range(n):
        if paths is not None: q=paths[r.integers(len(paths))]; i=r.integers(0,max(1,len(q)-60)); p=side(q[i:i+int(r.integers(40,120))],0)+np.outer(np.linspace(0,1,len(q[i:i+120][:len(q[i:i+120])]))[:len(q[i:i+int(1e9)])][:0] if 0 else np.zeros(1),[0,0]); p=side(p,r.uniform(-60,60)+0)
        else:
            p=r.uniform(*area,2); a=r.uniform(0,6.28); c=r.normal(0,.02); P=[]
            for i in range(int(r.integers(40,110))): c+=r.normal(0,.0035); a+=c; p=p+np.array([math.cos(a),math.sin(a)])*4; P.append(p.copy())
            p=np.array(P)
        if len(p)<12: continue
        t=np.linspace(0,1,len(p)); p=p+np.outer(np.sin(t*math.pi*r.uniform(1,2.5))*r.uniform(4,22),[math.cos(k),math.sin(k)]); s=r.uniform(.35,1)
        for o in(-12,12):
            q=side(p,o); L=np.zeros((N,N),np.uint8)
            for i in range(len(q)-1): cv2.line(L,tuple(np.int32(q[i]*K*16)),tuple(np.int32(q[i+1]*K*16)),int(255*s*math.sin(math.pi*min(1,t[i]*1.02))**.5),int(r.uniform(*w)*K*.6) if i==0 else W,cv2.LINE_AA,4) if (W:=int(w[0]*K*.8)) else 0
            M=np.maximum(M,L.astype(F)/255)
    return cv2.GaussianBlur(M,(0,0),1.1)
def cracks(seed,n,mask):
    r=np.random.default_rng(seed); m=np.zeros((N,N),np.uint8)
    for _ in range(n):
        p=r.uniform(0,1200,2); a=r.uniform(0,6.28)
        def go(p,a,l,w):
            for i in range(l):
                a+=r.normal(0,.32); q=p+np.array([math.cos(a),math.sin(a)])*r.uniform(3,7); cv2.line(m,tuple(np.int32(p*K*16)),tuple(np.int32(q*K*16)),255,max(1,int(w*.6*(1-i/l)+1)),cv2.LINE_AA,4); p=q
                if w>1.5 and r.random()<.12: go(p,a+r.choice((-1,1))*r.uniform(.5,1.2),int(l*.4),w*.6)
        go(p,a,int(r.integers(12,55)),r.uniform(1.5,4))
    return m.astype(F)/255*mask
def blobs(seed,n,r0,r1,mask=None):
    r=np.random.default_rng(seed); m=np.zeros((N,N),F); f=fbm(60,5,seed+9)
    for _ in range(n):
        x,y=r.uniform(0,1200,2); R=r.uniform(r0,r1); X,Y=int(x*K),int(y*K); q=int(R*K*1.6); x0,x1,y0,y1=max(0,X-q),min(N,X+q),max(0,Y-q),min(N,Y+q); yy,xx=np.mgrid[y0:y1,x0:x1]; d=np.hypot(xx-X,(yy-Y)*r.uniform(.8,1.3))/(R*K)+(f[y0:y1,x0:x1]-.5)*1.3; m[y0:y1,x0:x1]=np.maximum(m[y0:y1,x0:x1],smooth(1-d,0,.45)*r.uniform(.4,1))
    return m if mask is None else m*mask
def pebbles(seed,n,rmax,dens=None):
    """Piedras sueltas de menos de 5 mm con luz y sombra: textura, no obstáculos."""
    r=np.random.default_rng(seed); h=np.zeros((N,N),F); a=np.zeros((N,N),F); col=np.zeros((N,N),F)
    for _ in range(n):
        x,y=r.integers(20,N-20,2)
        if dens is not None and dens[y,x]<r.random(): continue
        R=min(rmax*K,1.5+r.gamma(1.1,.55)*K); k=r.integers(5,9); an=np.sort(r.uniform(0,6.28,k)); P=np.int32([(x+math.cos(t)*R*r.uniform(.7,1),y+math.sin(t)*R*r.uniform(.6,.9)) for t in an]); q=int(R)+3; box=np.zeros((2*q,2*q),F); cv2.fillPoly(box,[P-[x-q,y-q]],1.0,cv2.LINE_AA)
        if y<q or x<q or y+q>N or x+q>N: continue
        d=cv2.GaussianBlur(box,(0,0),max(.6,R*.28)); S=np.s_[y-q:y+q,x-q:x+q]; h[S]=np.maximum(h[S],d*R*.8*box); a[S]=np.maximum(a[S],box); col[S]=np.where(box>.5,r.uniform(.55,1.25),col[S])
    return h,a,col
def light(alb,H,st=1.0,rough=None):
    """Luz rasante de atardecer desde arriba a la izquierda, con sombra propia."""
    gx=cv2.Sobel(H,cv2.CV_32F,1,0,ksize=3)/8; gy=cv2.Sobel(H,cv2.CV_32F,0,1,ksize=3)/8; nz=1/np.sqrt(1+(gx*st)**2+(gy*st)**2); d=np.clip((-gx*st*-.55+-gy*st*-.6+.62)*nz,0,None)/.62
    ao=np.clip(1-(cv2.GaussianBlur(H,(0,0),9)-H)*.05*st,.55,1.12); sun=np.array([.80,.95,1.08],F); sky=np.array([1.0,.92,.86],F); return alb*(d[...,None]*sun*.78+.24*sky)*ao[...,None]
def save(name,c,gain=1.0):
    c=c*gain; c=c/(1+np.clip(c-.75,0,None)*.6); yy,xx=np.mgrid[0:N,0:N].astype(F)/N-.5; v=1-smooth(np.hypot(xx,yy),.42,.78)*.42; c=np.clip(c*v[...,None],0,1)**(1/2.2); c=c+cv2.GaussianBlur(c,(0,0),1.2)*0; c=np.clip(c+(c-cv2.GaussianBlur(c,(0,0),1.6))*.45,0,1); g=c.mean(2,keepdims=True); c=np.clip(g+(c-g)*.96,0,1); c=np.clip((c-.5)*1.08+.5,0,1); os.makedirs(OUT,exist_ok=True); p=f'{OUT}/{name}.webp' if name!='yermo' else f'{OUT}/../ui/yermo.webp'; cv2.imwrite(p,(c*255).astype(np.uint8),[cv2.IMWRITE_WEBP_QUALITY,74]); print(name,os.path.getsize(p)//1024,'KB',flush=True)
def desert(seed,warm=(160,122,86)):
    """Suelo base: tierra cuarteada, arena arrastrada por el viento y grava."""
    A=lay('dirt_aerial_02',420,seed); A=(tone(A[0],warm,.92),A[1]); B=lay('mud_cracked_dry_03',150,seed+1,40); B=(tone(B[0],[v*k for v,k in zip(warm,(1.02,1.0,.95))],.96),B[1]); C=lay('sandy_gravel_02',120,seed+2,5); C=(tone(C[0],[v*.93 for v in warm],1),C[1]); D=lay('aerial_sand',520,seed+3,-20); D=(tone(D[0],[v*1.1 for v in warm],1),D[1])
    n1,n2,n3=fbm(4,7,seed+4,.6),fbm(5,7,seed+5,.6),fbm(3,7,seed+6,.6); c,h,_=mix(A,C,smooth(n1,.36,.68),.3,.7); c,h,q=mix((c,h),B,smooth(n2,.47,.70),.3,.75); c,h,_=mix((c,h),D,smooth(n3,.42,.72),.25,.75); big=fbm(3,4,seed+7); H=h*6+big*170+fbm(14,6,seed+8,.6)*30
    ph,pa,pc=pebbles(seed,11000,4.2,np.clip(.15+smooth(n1,.45,.62),0,1)); H=H+ph; c=c*(1-pa[...,None])+(np.array([.10,.17,.25],F)*pc[...,None])*pa[...,None]; c=c*(.82+.36*fbm(6,6,seed+10)[...,None]); s=cv2.GaussianBlur(np.roll(pa,(4,4),(0,1)),(0,0),2)*(1-pa); return c*(1-.45*s[...,None]),H
def asphalt(seed,tint=(74,70,67)):
    A=lay('aerial_asphalt_01',560,seed); A=(tone(A[0],tint,.9),A[1]); B=lay('asphalt_02',240,seed+1,64); B=(tone(B[0],(88,83,77),.9),B[1]); c,h,_=mix(A,B,smooth(fbm(5,6,seed+2,.6),.45,.6)); r=np.random.default_rng(seed)
    for _ in range(16):   # parches de reparación
        x,y=r.uniform(0,1200,2); w,l=r.uniform(20,90),r.uniform(20,120); m=np.zeros((N,N),np.uint8); cv2.fillPoly(m,[np.int32(cv2.boxPoints(((x*K,y*K),(w*K,l*K),r.uniform(0,90))))],255,cv2.LINE_AA); m=m.astype(F)/255*r.uniform(.12,.4); c=c*(1-m[...,None]*(1 if r.random()<.7 else -.7))
    return c,h
def paintmask(m,seed,wear=.5): f=fbm(90,5,seed,.75)*.55+fbm(9,6,seed+1,.6)*.45; return m*smooth(f,.36+wear*.12,.42+wear*.12)
def over(c,col,m): return c*(1-m[...,None])+(np.array(col[::-1],F)/255)**2.2*m[...,None]
def join(sand,road,mask,seed,drift=.5):
    """Calzada rota por los bordes y comida por la arena."""
    n=fbm(18,7,seed,.62); e=smooth(mask+(n-.5)*.9,.42,.5); edge=cv2.GaussianBlur(e,(0,0),2.5); dr=smooth(fbm(6,7,seed+1,.62),.56-.08*drift,.70)*drift; core=smooth(mask,.55,1.0); a=e*(1-dr*(1-core*.45)); thin=smooth(fbm(26,6,seed+2,.7),.42,.75)*.35*(1-core*.4)
    c=sand[0]*(1-a[...,None])+(road[0]*(1-thin[...,None])+sand[0]*thin[...,None])*a[...,None]; H=sand[1]*(1-a)+(road[1]*5+sand[1]*.25+60)*a*1.0+edge*0; H=H+e*7*(1-dr); return c,H,a
def dirt_tracks(c,H,seed,n):
    s=skids(seed,n); return c*(1-.38*s[...,None]),H-s*3.2
def yermo(): c,H=desert(21); c,H=dirt_tracks(c,H,5,16); H-=cracks(3,26,1-smooth(fbm(4,5,77),.45,.6))*2; save('yermo',light(c,H),1.15)
def arena():
    S=desert(71,(138,110,84)); R=asphalt(80,(96,91,84)); m=np.zeros((N,N),np.uint8); cv2.rectangle(m,(int(45*K),int(45*K)),(int(1155*K),int(1155*K)),255,-1); m=cv2.GaussianBlur(m.astype(F)/255,(0,0),12*K); jt=np.zeros((N,N),F)
    for v in range(100,1200,125): jt=np.maximum(jt,np.maximum(poly([(v,0),(v,1200)],1.6),poly([(0,v),(1200,v)],1.6)))
    c0=R[0]*(1-.65*jt[...,None]); r=np.random.default_rng(4); T=np.zeros((N,N),F)
    for i in range(10):
        for j in range(10): T[int((j*125-25)*K) if j else 0:int((j*125+100)*K),int((i*125-25)*K) if i else 0:int((i*125+100)*K)]=r.uniform(-.13,.13)
    c0=c0*(1+T[...,None]); w=np.maximum(poly([(600+math.cos(a)*330,600+math.sin(a)*330) for a in np.linspace(0,6.283,200)],9,True),poly([(600+math.cos(a)*60,600+math.sin(a)*60) for a in np.linspace(0,6.283,90)],7,True)); c0=over(c0,(222,212,190),paintmask(w,5,.55)*.8)
    hz=np.zeros((N,N),F); b=np.zeros((N,N),np.uint8); cv2.rectangle(b,(int(85*K),int(85*K)),(int(1115*K),int(1115*K)),255,int(20*K)); yy,xx=np.mgrid[0:N,0:N]; st=((xx+yy)/(26*K)%2<1); wm=paintmask(b.astype(F)/255,6,.6); c0=over(c0,(212,146,22),wm*st*.88); c0=over(c0,(22,20,19),wm*~st*.8)
    sk=skids(17,46); c0=c0*(1-.75*sk[...,None]); o=blobs(25,26,8,34); c0=c0*(1-.6*o[...,None]); sc=blobs(35,5,40,80); c0=c0*(1-.7*(sc*fbm(20,5,3)*1.6).clip(0,1)[...,None]); cr=cracks(19,60,m); c0=c0*(1-  .5*cr[...,None]); c,H,a=join(S,(c0,R[1]-jt*.8-cr*.5),m,90,.35); save('arena',light(c,H),1.2)
# ── carreteras: tiras que el sistema curva sobre el trazado (module/design.mjs) ──
M=25   # arcén deshecho a cada lado, en mm
def loop(im):
    """Que la tira se repita a lo largo sin costura."""
    t=np.abs(np.linspace(-1,1,N,dtype=F)); m=smooth(t,.45,.95)[:,None,None]; return im*(1-m)+np.roll(im,N//2,0)*m
def tira(name,W,c,H,a,w,gain=1.15):
    """Recorta la calzada, le deja el borde roto en transparencia y saca aparte el remate de los extremos."""
    c=light(c,H)*gain; c=c/(1+np.clip(c-.75,0,None)*.6); c=np.clip(c,0,1)**(1/2.2); g=c.mean(2,keepdims=True); c=np.clip((g+(c-g)*.96-.5)*1.08+.5,0,1); im=loop(np.dstack([c*a[...,None],a])); h=int((W/2+M)*K); im=im[:,N//2-h:N//2+h]
    im=cv2.resize(im,(w,N),interpolation=cv2.INTER_AREA); f=fbm(12,6,W+3); fin=im[-int(50*N/1200):].copy(); q=fin.shape[0]; e=smooth(np.linspace(-.35,1.25,q,dtype=F)[:,None]+(f[:q,:w]-.5)*1.7,.40,.52); fin*=e[...,None]; os.makedirs(PI,exist_ok=True)
    for n,x in((name,im),(name+'-fin',cv2.resize(fin,(w,128),interpolation=cv2.INTER_AREA))):
        al=x[...,3:]; o=np.dstack([x[...,:3]/np.maximum(al,1e-3),al]); p=f'{PI}/{n}.webp'; cv2.imwrite(p,(np.clip(o,0,1)*255).astype(np.uint8),[cv2.IMWRITE_WEBP_QUALITY,78]); print(n,o.shape,os.path.getsize(p)//1024,'KB',flush=True)
def borde(W,seed,drift):
    m=poly([(600,-80),(600,1280)],W,soft=5); n=fbm(22,7,seed,.62); e=smooth(m+(n-.5)*.75,.40,.50); core=smooth(m,.6,1); dr=smooth(fbm(6,7,seed+1,.62),.58,.74)*drift; thin=smooth(fbm(26,6,seed+2,.7),.45,.8)*.28; return m,e,e*(1-dr*(1-core*.55))*(1-thin*(1-core*.5))
def calzada(name,W,w,seed,lanes,marks=None):
    R=asphalt(seed); m,e,a=borde(W,seed+20,.5); c=R[0]
    if marks is not None: c=marks(c)
    ln=[np.stack([np.full(300,600+x),np.linspace(1240,-40,300)],1) for x in lanes]; c=c*(1-.30*(sum(poly(l,16,soft=6) for l in ln).clip(0,1)*fbm(8,5,seed+3))[...,None]); sk=skids(seed+4,20,ln); c=c*(1-.62*sk[...,None])
    o=blobs(seed+5,int(9*W/205),8,22,m); c=c*(1-.5*o[...,None]); cr=cracks(seed+6,int(34*W/205),m); c=c*(1-.55*cr[...,None]); tira(name,W,c,R[1]*5-cr*2.5+e*9,a,w)
def asfalto(): calzada('asfalto',205,1024,119,(-26,0,28))
def autopista():
    def marks(c):
        mk=np.zeros((N,N),F); ye=np.zeros((N,N),F)
        for x in(-128,128):
            for y in range(-120,1320,120): mk=np.maximum(mk,poly([(600+x,y),(600+x,y+52)],5))
        for x in(-7,7): ye=np.maximum(ye,poly([(600+x,-60),(600+x,1260)],5))
        return over(over(c,(226,216,194),paintmask(mk,3,.45)*.85),(214,150,30),paintmask(ye,8,.45)*.85)
    calzada('autopista',560,2048,50,(-188,-64,64,188),marks)
def tierra():
    A=lay('dirt_aerial_03',300,7); c=tone(A[0],(128,98,70),.9); G=lay('sandy_gravel_02',110,9); g=tone(G[0],(118,92,68),.9); c,h,_=mix((c,A[1]),(g,G[1]),smooth(fbm(6,6,11),.4,.62),.3,.7); m=poly([(600,-80),(600,1280)],205,soft=16); n=fbm(18,7,33,.62); a=smooth(m+(n-.5)*.8,.30,.75)*(1-.25*smooth(fbm(8,6,34),.5,.75)); r=np.zeros((N,N),F)
    for x,k in((-44,1),(-18,1),(20,.9),(46,.9)): r=np.maximum(r,poly(spline([(600+x+math.sin(y/95+x)*5,y) for y in range(-60,1300,60)],20),15,soft=2.5)*k)
    sk=skids(41,16,[np.stack([np.full(300,600.+x),np.linspace(1240,-40,300)],1) for x in(-30,30)]); st=(np.sin(np.arange(N,dtype=F)*K**-1*1.25)*.5+.5)[:,None]; c=c*(1-.26*r[...,None])*(1-.35*sk[...,None]); tira('tierra',205,c,h*6-r*(7+st)-sk*3,a,1024)
def pintura():
    """Raya lateral (4 mm) y piano de curva (11 mm): el sistema las quita dentro de los cruces."""
    for n,w,h,mm in(('linea',32,2048,4),('piano',96,2048,11)):
        f=cv2.resize(paintmask(np.ones((N,N),F),17,.55)[:,:N//16],(w,h)); f=f*(1-np.abs(np.linspace(-1,1,w,dtype=F))**8)[None]; g=cv2.resize(fbm(40,5,5),(w,h))
        if n=='linea': c=np.full((h,w,3),1.,F)*np.array([184,206,216],F)/255
        else: s=(np.arange(h)//(h//16))%2; c=np.where(s[:,None,None]==1,np.array([24,36,168],F),np.array([192,214,224],F))/255*np.ones((h,w,3),F)
        c=np.clip(c*(.78+.4*g[...,None]),0,1); p=f'{PI}/{n}.webp'; cv2.imwrite(p,(np.dstack([c,f*.92])*255).clip(0,255).astype(np.uint8),[cv2.IMWRITE_WEBP_QUALITY,80]); print(n,os.path.getsize(p)//1024,'KB')
if __name__=='__main__':
    for n in sys.argv[1:] or('yermo','arena','asfalto','autopista','tierra','pintura'): globals()[n]()
