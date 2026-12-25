from kit import *
import cars
def rock(seed,sx,sy,h,col='#7d776b'):
    import bmesh; me=bpy.data.meshes.new('r'); bm=bmesh.new(); bmesh.ops.create_icosphere(bm,subdivisions=5,radius=1)
    for v in bm.verts:
        n=v.co.normalized(); d=noise.noise(n*1.3+Vector((seed,0,0)))*.45+noise.noise(n*3.1+Vector((0,seed,0)))*.2; c=noise.cell(n*2.2+Vector((seed,seed,0)))*.14; v.co=n*(1+d+c); v.co.x*=sx; v.co.y*=sy; v.co.z=max(0,v.co.z*h+h*.25)
    bm.to_mesh(me); bm.free(); o=obj(me,paint(col,rust=.12,rough=.95)); smooth(o,28); return o
def roca(): rock(3,1.55,1.5,1.3); r=rock(8,.55,.5,.5); r.location=(1.2,-1.2,0); r=rock(12,.4,.45,.35); r.location=(-1.3,-1.25,0)
def muro():
    for i in range(8): 
        for k in range(5): 
            if (i*7+k*3)%17==5 and k>2: continue
            box((-3.55+i+(.2 if k%2 else -.1),0,.22+k*.42),(.92,1.3,.38),paint(['#8b8577','#7d766a','#938b7c'][(i+k)%3],rust=.15,rough=.95),.05,(0,0,((i*13+k*7)%5-2)*.6))
    box((0,0,2.2),(7.5,1.5,.14),paint('#726c61',rust=.2,rough=.95),.03); tube([(-3.6,0,2.4),(-1.8,.15,2.5),(0,-.1,2.42),(1.8,.12,2.5),(3.6,0,2.4)],.04,steel())
    for i in range(16): x=-3.5+i*.46; tube([(x,-.16,2.36),(x+.1,.16,2.6)],.018,steel())
def bidones(vol=False):
    c=['#b0441b','#c9981c','#4d6b56','#b0441b'] if not vol else ['#b3201a']*4
    for i,(x,y) in enumerate([(-.68,-.66),(.7,-.62),(-.62,.7),(.72,.72)]):
        barrel(x,y,0,.6,1.55,c[i])
        if vol:
            m=flat('yel','#f2b705',.5); box((x,y,1.57),(.52,.52,.02),m,.0,(0,0,45)); text('!',(x,y,1.59),.5,flat('ink','#120f0d',.6))
def barrera():
    p=paint('#d9d3c3',rust=.4); r=paint('#b8241a',rust=.4); loft([(-.65,2.85,0,.35,.95,.6),(.65,2.85,0,.35,.95,.6)],p,sub=0)
    for i in range(4): box((-2.1+i*1.4,0,.5),(.6,1.2,.93),r,.02,(0,0,0),taper=(1,.45))
    for x in(-2.5,2.5): cyl((x,0,.9),(x,0,1.2),.13,flat('amb','#ff9a1a',.3,0,3))
def puesto():
    w=wood(); 
    for x in(-1.3,1.3):
        for y in(-1.2,1.2): cyl((x,y,0),(x,y,1.9),.07,w)
    box((0,-.5,.9),(2.6,1.2,.12),w,.02)
    for i in range(7): box((-1.2+i*.4,.12,2.0),(.4,2.75,.05),paint('#c23324' if i%2 else '#e6dcc4',rust=.2),.0,(-12,0,0))
    for i in range(14): ball((-1.1+(i%7)*.36,-1.05+(i//7)*.24,1.05),.13,flat('fr%d'%(i%3),['#c4261d','#d98a1c','#6f9a2b'][i%3],.4))
def meta(): cyl((0,0,0),(0,0,.12),.48,rubber(),seg=30); cyl((0,0,.1),(0,0,1.5),.13,paint('#e6dcc4',rust=.3),seg=20); [box((math.cos(a)*.2,math.sin(a)*.2,1.5),(.22,.22,.05),flat('ck%d'%(k%2),['#141312','#efe9da'][k%2],.6),.0,(0,0,math.degrees(a))) for k,a in enumerate([i*math.pi/3 for i in range(6)])]; ball((0,0,1.6),.14,flat('red','#d01d1d',.3,0,2))
def turret(col,r=1.25,n=2):
    p=paint(col,rust=.6); cyl((0,0,0),(0,0,.35),r,dark(),r*.94,40,.04); cyl((0,0,.35),(0,0,.75),r*.72,p,r*.66,36,.05)
    for i in range(10): t=i*math.pi/5; ball((math.cos(t)*r*.83,math.sin(t)*r*.83,.36),.07,steel(),(1,1,.5),10)
    loft([(-.75*r,.35*r,.75,.95,1.15),(-.3*r,.6*r,.72,1.05,1.45),(.45*r,.6*r,.72,1.05,1.45),(.7*r,.4*r,.75,.95,1.2)],p,crease=.5)
    for i in range(n): x=(i-(n-1)/2)*.42*r; cyl((x,-.5*r,1.1),(x,-1.05*r,1.1),.09*r,dark()); cyl((x,-.5*r,1.1),(x,-.82*r,1.1),.14*r,steel())
    ball((0,.05,1.5),.13*r,flat('eye','#ff2a1a',.2,0,5)); box((.42*r,.2,1.5),(.3*r,.4*r,.2),brass(),.02)
def torreta(): turret('#a04a22',1.38)
def centinela(): turret('#5d6b4a',.9)
def lanzacohetes():
    p=paint('#5f6b42',rust=.45); cyl((0,0,0),(0,0,.4),1.42,dark(),1.34,40,.05); cyl((0,0,.4),(0,0,.9),.7,p,seg=30); box((0,.05,1.35),(2.1,1.9,.95),p,.08)
    for i in range(4):
        for k in range(2): x=-.72+i*.48; z=1.15+k*.42; cyl((x,-.85,z),(x,-1.02,z),.19,dark(),seg=20); cyl((x,-.98,z),(x,-1.28,z),.13,flat('rk','#c4261d',.4),.02,16)
    for i in range(4): cyl((-.72+i*.48,.95,1.35),(-.72+i*.48,1.05,1.35),.19,dark())
    for i in range(5): box((-.8+i*.4,.05,1.84),(.2,1.5,.03),flat('hz%d'%(i%2),['#f2b705','#171513'][i%2],.6),.0,(0,0,24))
def disc(col): cyl((0,0,0),(0,0,.16),.96,dark(),.93,44,.03); cyl((0,0,.16),(0,0,.2),.8,paint(col,rust=.35),seg=44)
def bandera():
    disc('#2b2926'); cyl((-.3,.62,.2),(-.3,.62,.3),.12,steel()); tube([(-.34,.72,.35),(-.34,-.7,.35)],.05,chrome())
    me=bpy.data.meshes.new('f'); v=[];f=[]
    for i in range(13):
        for k in range(7): x=-.3+i*.082; y=.62-k*.1-(i*.012); v.append((x,y,.38+math.sin(i*.75+k*.2)*.05))
    for i in range(12):
        for k in range(6): a=i*7+k; f.append((a,a+1,a+8,a+7))
    me.from_pydata(v,[],f); o=obj(me,flat('fl','#c4261d',.8,noise_=2)); o.modifiers.new('s','SOLIDIFY').thickness=.02; smooth(o,80)
def contenedor():
    p=paint('#5b6a45',rust=.55); box((0,0,.62),(1.8,1.8,1.1),p,.05)
    for s in(-1,1): box((s*.55,0,1.19),(.2,1.86,.05),dark(),.01); box((0,s*.92,.62),(1.84,.07,.18),steel(),.01)
    text('?',(0,0,1.21),1.0,flat('w','#e9dfc6',.7))
def zombi():
    s_=flat('zs','#7f9a5a',.7,noise_=2); ball((0,.05,.7),.33,cloth('#4b3b30'),(1.1,.7,1)); ball((0,-.06,1.12),.21,s_); 
    for s in(-1,1): tube([(s*.32,.05,.8),(s*.36,-.12,.82),(s*.28,-.34,.86)],.075,s_); ball((s*.07,-.24,1.16),.035,flat('ez','#ffe14a',.3,0,3)); ball((s*.28,-.36,.86),.085,s_)
    tube([(-.12,.2,.35),(-.12,.38,.05)],.09,cloth('#2d3440')); tube([(.12,.1,.35),(.12,-.1,.05)],.09,cloth('#2d3440'))
def reciclaje():
    cyl((0,0,.06),(0,0,.2),.3,steel(),seg=30)
    for i in range(8): t=i*math.pi/4; box((math.cos(t)*.36,math.sin(t)*.36,.13),(.16,.16,.14),steel(),.02,(0,0,math.degrees(t)))
    cyl((0,0,.2),(0,0,.24),.12,dark(),seg=20)
def reaparicion():
    disc('#23211e'); m=flat('sp','#f2b705',.5); cyl((0,0,.19),(0,0,.22),.72,m,seg=44); cyl((0,0,.2),(0,0,.235),.62,flat('ds','#1b1917',.7),seg=44); text('R',(0,0,.25),1.0,m)
def criatura():
    import bmesh; sh=paint('#3f5a22',rust=.25,rough=.35); sk=paint('#7d9a34',rust=.15,rough=.5); 
    ball((0,.7,1.4),1.7,sh,(1,1.35,.72),40); ball((0,-1.7,1.35),1.05,sk,(1.05,1,.75),32); ball((0,-2.75,1.2),.75,sk,(1,.9,.8),28)
    for i in range(5):
        y=2.6-i*.85; w=1.6-abs(i-2)*.25
        for s in(-1,0,1): cyl((s*w*.55,y,2.3-abs(s)*.3-abs(i-2)*.12),(s*w*.75,y+.25,3.0-abs(s)*.35-abs(i-2)*.12),.22,flat('bone','#d8cba2',.5),.01,14)
    for s in(-1,1):
        for i,y in enumerate((-1.3,.2,1.6)): a=(-.9,0,.9)[i]; tube([(s*1.1,y,1.3),(s*2.0,y+a*.6,1.9),(s*2.65,y+a*1.3,.1)],.17,sk); ball((s*2.0,y+a*.6,1.9),.24,sh)
        ball((s*.42,-3.05,1.6),.2,flat('ey','#ffd21a',.2,0,5)); tube([(s*.45,-3.2,.95),(s*.62,-3.75,.9),(s*.18,-3.9,.88)],.13,flat('bone','#d8cba2',.5)); tube([(s*1.0,-2.2,1.3),(s*1.75,-3.0,1.4),(s*1.3,-3.7,1.2)],.2,sk); ball((s*1.25,-3.75,1.2),.3,sh,(1,1.3,.7))
def camionsaurio():
    p=paint('#5d6468',rust=.8); r=paint('#8f2416',rust=.5)
    loft([(-4.7,.7,.9,1.2,1.7),(-3.2,1.35,.8,1.5,2.3),(-1.5,1.55,.7,1.6,2.5),(2.8,1.6,.7,1.6,2.3),(4.4,1.0,.8,1.4,1.8)],p,crease=.45)
    for s in(-1,1):
        for y in(-2.0,2.7): wheel(s*1.9,y,1.0,.9)
        for i in range(7): cyl((s*(.68+i*.1),-4.62+i*.27,1.05),(s*(.68+i*.1),-4.72+i*.27,.55),.12,flat('bone','#e6dcc0',.4),.005,10); cyl((s*(.68+i*.1),-4.62+i*.27,1.35),(s*(.72+i*.1),-4.8+i*.27,1.75),.11,flat('bone','#e6dcc0',.4),.005,10)
        ball((s*.95,-3.0,2.25),.27,flat('ey2','#ff3a10',.2,0,7)); exhaust(s*1.25,2.6,4.0,2.3,.15); box((s*1.35,-3.0,2.45),(.6,1.0,.12),r,.03,(0,s*15,-s*12))
    for i in range(7): y=-1.6+i*.85; box((0,y,2.75),(.12,.8,1.1-abs(i-2.5)*.12),r,.02,(28,0,0),taper=(1,.15))
    gun(-.8,-.6,2.75,1.3,3,scale=1.2); gun(.8,.6,2.75,1.3,2,scale=1.2); cyl((0,-4.5,1.1),(0,-4.95,1.1),.3,dark(),.36,24); cyl((0,-4.7,1.1),(0,-5.0,1.1),.24,flat('fg','#ff7a18',.4,0,6),seg=20)
    tube([(0,4.2,1.5),(.15,4.7,1.3),(-.1,4.95,1.2)],.16,dark())
def chatarra():
    cars.coche(); b=paint('#2b2522',rust=1.0,rough=.9)
    for o in list(bpy.context.scene.collection.objects):
        if o.type in('MESH','CURVE') and o.data.materials and o.data.materials[0].name.split('.')[0] in('p','chrome','lamp','tail','wood'): o.data.materials[0]=b
        if o.type=='MESH' and len(o.data.vertices)>25:
            o.location.z+=random.uniform(-.05,.05)
            for v in o.data.vertices: q=noise.noise_vector(v.co*1.7+Vector((4,1,0))); v.co+=q*.13; v.co.z*=.86
    ball((0,.4,1.0),.5,flat('brasa','#ff6a10',.5,0,1.6),(1.3,1.6,.4)); ball((0,-1.65,1.2),.3,flat('brasa','#ff6a10',.5,0,1.6),(1,1,.5))
    for i in range(14): plate((random.uniform(-1.1,1.1),random.uniform(-2.5,2.5),1.25),(random.uniform(.2,.5),random.uniform(.2,.6),.04),(random.uniform(-40,40),random.uniform(-40,40),random.uniform(0,180)),b)
PR={'roca':(roca,4,4,1.6),'muro':(muro,8,2,2.4),'bidones':(bidones,3,3,1.6),'volatil':(lambda:bidones(True),3,3,1.6),'barrera':(barrera,6,1.5,1.2),'puesto':(puesto,3,3,2),'meta':(meta,1,1,1.6),'torreta':(torreta,3,3,1.5),'centinela':(centinela,2,2,1.5),'lanzacohetes':(lanzacohetes,3,3,1.8),'bandera':(bandera,2,2,.4),'contenedor':(contenedor,2,2,1.2),'zombi':(zombi,1,1,1.3),'reciclaje':(reciclaje,1,1,.3),'reaparicion':(reaparicion,2,2,.3),'criatura':(criatura,6,8,3),'camionsaurio':(camionsaurio,5,10,3),'chatarra':(chatarra,3,6,1.8)}
if __name__=='__main__':
    a=sys.argv[1:]; fast='-f' in a
    for n in [x for x in a if x[0]!='-'] or PR:
        f,w,l,h=PR[n]; reset(); random.seed(5); f(); ppu=60 if fast else (240 if max(w,l)<=1.5 else 160 if max(w,l)<=3 else 100); top(w,l,f'out/{n}-t.png',ppu,16 if fast else 48)
        if n in('criatura','camionsaurio','chatarra'): portrait(l,f'out/{n}-p.png',h,14 if fast else 56,(480,360) if fast else (720,540))
        print('LISTO',n,flush=True)
