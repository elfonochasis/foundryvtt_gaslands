from kit import *
import cars
def gm(): return scan('gravilla','sandy_gravel_02',.3,None,0,.95,.8,.5)
def ladrillos(n,w,l,seed=1):
    r=random.Random(seed); m=[scan('lad%d'%i,'red_laterite_soil_stones' if i<2 else 'rubble',.5+i*.2,['#c98a6a','#a86f55','#cfc7b8'][i],0,.95,.6,.7,1.5) for i in range(3)]
    for i in range(n): a=r.uniform(0,6.28); q=r.random()**.6; box((math.cos(a)*q*w/2,math.sin(a)*q*l/2,r.uniform(.03,.5*(1.15-q))),(r.uniform(.22,.42),r.uniform(.14,.26),r.uniform(.1,.2)),r.choice(m),.02,(r.uniform(-30,30),r.uniform(-30,30),r.uniform(0,180)))
def roca(): ph('namaqualand_boulder_05',(-.1,.1,-.15),l=3.9,rot=35); ph('namaqualand_boulder_03',(.9,-1.0,-.1),l=2.0,rot=40); ph('namaqualand_boulder_02',(-.9,1.0,-.1),l=2.0,rot=140); ph('rock_09',(-1.4,-1.4,-.05),l=.9,rot=80); ph('rock_07',(1.4,1.35,-.05),l=1.1); ph('rock_07',(-1.4,-1.3,-.05),l=1.1,rot=100)
def escombros():
    """Montón de derribo: losas de hormigón con ferralla, cascotes y chatarra."""
    r=random.Random(4); H=scan('horm','rubble',.16,'#c9c1b2',0,.95,.5,.7,1.1); C=scan('horm2','asphalt_02',.3,'#e8dfcf',0,.95,.5,.7,2.2)
    import bmesh; g=scan('tierra','rubble',.22,'#8d7c66',0,.95,.8,.7,1.0); me=bpy.data.meshes.new('m'); bm=bmesh.new(); bmesh.ops.create_icosphere(bm,subdivisions=6,radius=1)
    for v in bm.verts:
        n=v.co.normalized(); k=1+noise.noise(n*1.6+Vector((3,0,0)))*.35+noise.noise(n*5)*.14; v.co=Vector((n.x*5.0*k,n.y*3.2*k,max(-.05,n.z)*(.75+noise.noise(n*7)*.5)))
    bm.to_mesh(me); bm.free(); smooth(obj(me,g),40)
    for i,(x,y,z,w,l,t,ax,ay,az) in enumerate([(-2.6,.3,.45,2.6,2.0,.32,14,-10,20),(.3,-.7,.75,3.0,1.8,.34,-12,8,-14),(2.9,.6,.5,2.7,1.9,.3,8,14,32),(-.9,1.6,.4,2.2,1.4,.3,-18,4,60),(1.6,2.0,.35,1.8,1.1,.28,12,-12,-20),(-3.8,-1.4,.3,1.7,1.2,.28,-8,12,70),(3.9,-1.4,.3,1.8,1.2,.26,10,-9,-35),(1.4,.6,1.15,2.0,1.3,.3,-6,-16,48)]):
        v=[]; n=9
        for q in range(n): a=2*math.pi*q/n; k=1/max(abs(math.cos(a)),abs(math.sin(a)))*r.uniform(.78,1); v.append((math.cos(a)*k*w/2,math.sin(a)*k*l/2))
        me=bpy.data.meshes.new('losa'); me.from_pydata([(a,b,-t/2) for a,b in v]+[(a*.97,b*.97,t/2) for a,b in v],[],[list(range(n))[::-1],list(range(n,2*n))]+[(q,(q+1)%n,n+(q+1)%n,n+q) for q in range(n)]); o=obj(me,C if i%2 else H); o.scale=(1.25,1.25,1.1); o.location=(x,y,z+.25); o.rotation_euler=tuple(map(math.radians,(ax,ay,az))); b=o.modifiers.new('b','BEVEL'); b.width=.04; b.segments=2; smooth(o,30)
        for q in range(4):
            a=math.radians(az)+r.choice((0,math.pi)); u=r.uniform(-l*.35,l*.35); p=Vector((x+math.cos(a)*w*.42-math.sin(a)*u,y+math.sin(a)*w*.42+math.cos(a)*u,z)); d=Vector((math.cos(a),math.sin(a),0)); tube([p,p+d*.35+Vector((0,0,.05)),p+d*.65+Vector((r.uniform(-.2,.2),r.uniform(-.2,.2),r.uniform(.05,.3)))],.03,scan('hierro','rusty_metal_02',.6,None,.4))
    ladrillos(120,9.6,6.0,3)
    for x,y,l,q in((-4.6,1.2,1.3,10),(4.6,1.6,1.2,80),(-1.9,-2.3,1.2,30),(2.2,-2.3,1.1,140),(5.1,-.2,.9,200),(-5.2,-.4,.9,60)): ph('namaqualand_boulder_02' if q%3 else 'rock_09',(x,y,-.08),l=l,rot=q)
    ph('old_tyre',(-.4,-.3,1.0),l=1.0,tilt=(90,0),rot=20); ph('barrel_03',(3.3,-1.9,.35),h=1.2,tilt=(0,82),rot=25); tube([(-3.4,2.2,.3),(-1.5,2.9,.6),(.6,2.6,.4)],.09,steel())
def muro():
    C=scan('bloque','asphalt_02',.28,'#efe6d6',0,.95,.55,.7,2.3)
    for i in range(8):
        for k in range(5):
            if (i*7+k*3)%17==5 and k>2: continue
            box((-3.5+i+(.12 if k%2 else -.06),0,.22+k*.42),(.94,1.35,.39),C,.05,(0,0,((i*13+k*7)%5-2)*.8))
    box((0,0,2.2),(7.7,1.55,.14),scan('horm','rubble',.16,'#c9c1b2',0,.95,.5,.7,1.1),.03)
    for z,y in((2.42,.35),(2.42,-.35)): tube([(-3.8,y,z),(-1.8,y+.12,z+.08),(0,y-.1,z),(1.8,y+.1,z+.1),(3.8,y,z)],.05,steel())
    v=[(-3.7+i*.105,math.cos(i*.9)*.42,2.62+math.sin(i*.9)*.34) for i in range(72)]; tube(v,.028,chrome())
    for i in range(24): x=-3.7+i*.32; box((x,math.cos(i*2.7)*.42,2.62+math.sin(i*2.7)*.34),(.22,.04,.02),chrome(),0,(i*40,i*25,i*33))
    ladrillos(26,7.6,1.9,8); ph('old_tyre',(-3.1,.1,2.3),l=1.0,tilt=(90,0),rot=10); box((1.2,0,2.29),(1.7,1.1,.03),paint('#c98608',rust=.6),.01,(0,0,4))
def bidones(vol=False):
    if vol:
        for i,(x,y) in enumerate([(-.7,-.68),(.72,-.66),(-.66,.72),(.74,.72)]):
            ph('Barrel_01',(x,y,0),h=1.75,rot=i*70); m=flat('yel','#f2b705',.5); box((x,y,1.77),(.6,.6,.02),flat('ink','#120f0d',.6),0,(0,0,45)); box((x,y,1.785),(.5,.5,.02),m,0,(0,0,45)); text('!',(x,y,1.805),.5,flat('ink','#120f0d',.6))
        ph('metal_jerrycan',(0,.05,0),h=1.2,rot=20); return
    for i,(x,y,m) in enumerate([(-.7,-.68,'barrel_03'),(.72,-.66,'Barrel_01'),(-.66,.72,'Barrel_02'),(.74,.72,'barrel_03')]): ph(m,(x,y,0),h=1.75,rot=i*70)
    ph('old_tyre',(.05,.05,1.72),l=1.15,tilt=(90,0),rot=15); ph('metal_jerrycan_green',(1.18,.05,0),h=.8,rot=80)
def barrera():
    """Bloque de hormigón de autopista, 95 x 20 mm."""
    H=scan('horm3','asphalt_02',.22,'#f1e9da',0,.95,.5,.7,2.3)
    for k,x in enumerate((-2.33,2.33)):
        a=(1.2,-.8)[k]; o=loft([(-2.25,1.0,0,.28,1.75,.36),(2.25,1.0,0,.28,1.75,.36)],H,sub=0); o.rotation_euler=(0,0,math.radians(90+a)); o.location=(x,(.05,-.04)[k],0)
        for i in range(5): box((x-1.76+i*.88,(.05,-.04)[k],1.755),(.44,.64,.02),paint('#b01c12' if i%2==0 else '#e6dcc4',rust=.3),.0,(0,0,a))
        for s in(-1,1):
            for i in range(3): box((x-1.5+i*1.5,s*.62,.92),(.75,.03,.5),paint('#d08a00',rust=.3),.0,(s*66,0,a))
        cyl((x-1.9 if k==0 else x+1.9,0,1.75),(x-1.9 if k==0 else x+1.9,0,1.95),.16,flat('amb','#ff9a1a',.3,0,3))
        for q in(-.8,.8): tube([(x+q-.12,0,1.75),(x+q-.12,0,1.95),(x+q+.12,0,1.95),(x+q+.12,0,1.75)],.03,steel())
    plate((0,0,1.0),(.3,.9,1.3)); ladrillos(12,9,2,6)
def quitamiedos():
    """Bionda metálica de doble onda sobre postes, 95 x 15 mm; la cara de la calzada mira abajo."""
    Z=paint('#6f7573',rust=.6,rough=.35,lines=(('y',9,0,1),)); P=scan('poste','rusty_metal_02',.6,'#b8a898',.6)
    for k in range(2):   # dos tramos solapados
        x0,x1=(-4.7,.15) if k==0 else (-.15,4.7); n=30; pr=[(-.10,.42),(-.34,.60),(-.34,.72),(-.10,.88),(-.10,.98),(-.34,1.14),(-.34,1.26),(-.10,1.44)]; v=[];f=[]
        for i in range(n+1):
            x=x0+(x1-x0)*i/n; d=-.22*math.exp(-((x-2.4)/.55)**2) if k else .10*math.exp(-((x+2.9)/.7)**2)
            v+=[(x,y*1.5+(z-.42)*.52-.12-d-.03*k,z) for y,z in pr]
        for i in range(n):
            for j in range(7): a=i*8+j; f.append((a,a+1,a+9,a+8))
        me=bpy.data.meshes.new('b'); me.from_pydata(v,[],f); o=obj(me,Z); m=o.modifiers.new('s','SOLIDIFY'); m.thickness=.05; b=o.modifiers.new('b','BEVEL'); b.width=.03; b.segments=2; smooth(o,50)
    for i in range(6): x=-4.2+i*1.68; box((x,.36,.78),(.34,.42,1.56),P,.03,(0,0,(i*37)%9-4)); box((x,.05,.92),(.26,.34,.4),P,.02); cyl((x,-.2,.93),(x,-.34,.93),.07,chrome(),seg=8)
    for i in range(4): x=-3.4+i*2.25; box((x,.28,1.5),(.6,.2,.03),paint('#b01c12' if i%2==0 else '#e6dcc4',rust=.4),.0)
    for x in(-4.72,4.72): cyl((x,.02,.4),(x,.02,1.46),.17,Z,seg=18)
def caseta():
    """Choza de hojalata, 80 x 60 mm."""
    C=[scan('ch%d'%i,'corrugated_iron_02',.3,c,.2,None,1.0,.7,b,False) for i,(c,b) in enumerate([('#b7a48c',1.1),('#a04018',2.0),('#5f8a84',1.2)])]; r=random.Random(9); w=wood()
    box((0,.1,1.2),(7.2,5.2,2.4),w,.02)
    for i in range(6):
        for k in range(2): a=-3.35+i*1.34; box((a,1.45 if k else -1.4,2.72-abs(0)*.1+(.0 if k else .34)+r.uniform(0,.06)),(1.5,3.15,.06),C[(i*2+k*3+i//2)%3],.0,(-6.5,0,r.uniform(-1.6,1.6)))
    for i in range(9): box((-3.55+i*.89,-2.62,1.2),(.86,.07,2.3),C[i%3],.0) if i not in(3,4) else None
    box((-.45,-2.7,1.0),(1.6,.08,2.0),w,.02); ph('old_tyre',(2.3,1.6,2.95),l=1.35,tilt=(90,0),rot=20); ph('old_tyre',(-2.7,-1.2,3.2),l=1.25,tilt=(90,0),rot=60); cyl((2.4,-1.1,2.6),(2.4,-1.1,4.0),.24,steel(),seg=24); cyl((2.4,-1.1,3.95),(2.4,-1.1,4.12),.42,steel(),.1,24)
    for x,y,a in((-1.3,1.9,12),(.9,-.4,-30),(-3.0,.8,60)): box((x,y,3.05),(1.3,.16,.12),w,.02,(0,0,a))
    ph('Barrel_01',(3.35,-2.35,0),h=1.7); ph('wooden_crate_01',(-3.3,-2.4,0),l=1.15,rot=14); tube([(-1.8,.4,3.0),(-1.8,.4,4.6)],.05,steel()); [tube([(-2.5,.4,z),(-1.1,.4,z)],.035,steel()) for z in(4.0,4.3,4.55)]
def cristalera():
    """Dos trabajadores con una cristalera, 40 x 20 mm."""
    for x,c,h in((-1.55,'#3f5f86','#d9a21b'),(1.55,'#7a4a2a','#e6e0d0')):
        crew(x,.34,1.05,c,h); tube([(x-.12,.1,.8),(x-.14,.32,.0)],.1,cloth('#2f3a4a')); tube([(x+.12,.1,.8),(x+.16,-.18,.0)],.1,cloth('#2f3a4a'))
    g=flat('cristal','#86a3a8',.04,0,.0); n0=set(bpy.data.objects); box((0,0,0),(3.6,.86,.05),g,.01)
    for y in(-.46,.46): box((0,y,.02),(3.85,.12,.12),wood(),.02)
    for x in(-1.86,0,1.86): box((x,0,.03),(.12,.98,.12),wood(),.02)
    for x in(-1.2,-.8,.7): box((x,0,.04),(.1,.84,.01),flat('brillo','#e8fbff',.2,0,0),0,(0,0,-24))
    for o in set(bpy.data.objects)-n0: o.location=(o.location.x,o.location.y*.8-.42,1.15+o.location.y*.6); o.rotation_euler.x=math.radians(37)
def bombonas():
    for i,(x,y) in enumerate([(-.95,-.9),(0,-.98),(.95,-.88),(-.92,.05),(.03,.0),(.97,.08),(-.5,.95),(.52,.97)]):
        c=['#b01c12','#d08a00','#d8d2c2'][(i*2+i//3)%3]; p=paint(c,rust=.45); cyl((x,y,0),(x,y,1.25),.44,p,seg=36,bev=.1); ball((x,y,1.22),.44,p,(1,1,.45),36); cyl((x,y,1.35),(x,y,1.62),.1,brass(),seg=14); cyl((x-.13,y,1.56),(x+.13,y,1.56),.045,chrome(),seg=10)
        tube([(x+math.cos(a)*.25,y+math.sin(a)*.25,1.62) for a in [q*math.pi/6 for q in range(1,10)]],.035,p); box((x,y-.02,1.44),(.2,.2,.02),flat('yel','#f2b705',.5),0,(0,0,45))
    tube([(-1.42,-1.3,.8),(1.42,-1.3,.8),(1.42,1.36,.8),(-1.42,1.36,.8),(-1.42,-1.3,.8)],.05,steel())
def municion():
    ph('old_military_crate',(-.45,.3,0),l=2.0,rot=3); [ph('ammo_box',(1.05,y,0),l=.95,rot=q) for y,q in((-.68,4),(-.2,-3),(.28,2),(.72,-5))]; ph('ammo_box',(.95,.1,.5),l=1.0,rot=62)
    for i in range(6): x=-1.3+i*.3; cyl((x,-.72,.13),(x,-.42,.13),.125,brass(),seg=16); cyl((x,-.72,.13),(x,-.95,.13),.115,flat('punta','#8a2a14',.4),.02,14)
def cajas():
    for m,x,y,z,l,q in(('wooden_crate_02',-1.25,.55,0,2.9,4),('wooden_crate_01',.75,1.35,0,2.3,-3),('wooden_crate_01',.85,.25,0,2.2,5),('old_military_crate',.95,-1.0,0,2.1,4),('wooden_crate_01',-.95,-1.45,0,1.9,8),('wooden_crate_01',-1.1,.7,1.3,2.0,58),('old_military_crate',.85,.8,1.0,1.7,24)): ph(m,(x,y,z),l=l,rot=q)
def puesto():
    w=wood()
    for x in(-1.3,1.3):
        for y in(-1.25,1.25): cyl((x,y,0),(x,y,2.0),.08,w)
    box((0,-.75,.9),(2.8,1.2,.12),w,.02)
    T=[scan('lona%d'%i,'fabric_leather_01',.5,['#b0160e','#efe2c4'][i],0,.9,.7,.6,[1.6,3.2][i]) for i in(0,1)]
    for i in range(7): box((-1.2+i*.4,.55,2.05),(.4,1.75,.05),T[i%2],.0,(-14,0,0)); box((-1.2+i*.4,-.36,2.2),(.36,.12,.12),T[i%2],.03)
    for x,m in((-1.0,'food_apple_01'),(-.35,'lemon'),(.3,'food_pomegranate_01'),(.98,'food_pears_asian_01')):
        box((x,-.82,1.0),(.6,.95,.14),scan('caja','weathered_brown_planks',.9,'#d8c09a',0,.9,.5,.6,1.5),.02)
        for a in range(3):
            for b in range(4): ph(m,(x-.18+a*.18,-1.15+b*.22,1.07),l=.22,rot=a*50+b*31)
    ph('wooden_crate_01',(-1.0,1.3,0),l=.8,rot=8)
def meta():
    """Poste de puerta: pila de neumáticos de 30 mm con baliza."""
    for i in range(3): ph('old_tyre',((-.03,.05,0)[i],(.04,-.03,.02)[i],i*.55),l=2.95-i*.12,tilt=(90,0),rot=i*50)
    cyl((0,0,0),(0,0,2.9),.34,paint('#e6dcc4',rust=.7),seg=30)
    for i in range(8): a=i*math.pi/4; box((math.cos(a)*.5,math.sin(a)*.5,2.0),(.5,.5,.06),flat('ck%d'%(i%2),['#141312','#efe9da'][i%2],.6),.0,(0,0,math.degrees(a)))
    cyl((0,0,2.0),(0,0,2.5),.36,paint('#b01c12',rust=.5),seg=30); cyl((0,0,2.9),(0,0,3.0),.4,dark(),seg=30); ball((0,0,3.05),.3,flat('red','#ff2a14',.3,0,3.5))
def turret(col,r=1.25,n=2):
    p=paint(col,rust=.6,lines=(('y',-.35*r,0,2),('x',.33*r,-.35*r,.7*r))); cyl((0,0,0),(0,0,.35),r,dark(),r*.94,40,.04); cyl((0,0,.35),(0,0,.75),r*.72,p,r*.66,36,.05)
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
    me.from_pydata(v,[],f); o=obj(me,scan('lona0','fabric_leather_01',.5,'#b0160e',0,.9,.7,.6,1.6)); o.modifiers.new('s','SOLIDIFY').thickness=.02; smooth(o,80)
def contenedor():
    p=paint('#4a5a34',rust=.7,lines=(('y',0,0,2),)); box((0,0,.6),(1.75,1.75,1.05),p,.05); [plate((a*.86,b*.86,.62),(.24,.24,1.16)) for a in(-1,1) for b in(-1,1)]; [cyl((a*.6,b*.6,1.12),(a*.6,b*.6,1.18),.07,chrome(),seg=10) for a in(-1,1) for b in(-1,1)]; box((0,0,1.14),(1.05,1.05,.05),paint('#d08a00',rust=.6),.02)
    for s in(-1,1): box((s*.55,0,1.19),(.2,1.86,.05),dark(),.01); box((0,s*.92,.62),(1.84,.07,.18),steel(),.01)
    text('?',(0,0,1.21),1.0,flat('w','#e9dfc6',.7))
def zombi():
    s_=scan('zs','mud_cracked_dry_03',.9,'#8fae62',0,.8,.5,.8); ball((0,.05,.7),.33,cloth('#4b3b30'),(1.1,.7,1)); ball((0,-.06,1.12),.21,s_); 
    for s in(-1,1): tube([(s*.32,.05,.8),(s*.36,-.12,.82),(s*.28,-.34,.86)],.075,s_); ball((s*.07,-.24,1.16),.035,flat('ez','#ffe14a',.3,0,3)); ball((s*.28,-.36,.86),.085,s_)
    tube([(-.12,.2,.35),(-.12,.38,.05)],.09,cloth('#2d3440')); tube([(.12,.1,.35),(.12,-.1,.05)],.09,cloth('#2d3440'))
def reciclaje():
    cyl((0,0,.06),(0,0,.2),.3,steel(),seg=30)
    for i in range(8): t=i*math.pi/4; box((math.cos(t)*.36,math.sin(t)*.36,.13),(.16,.16,.14),steel(),.02,(0,0,math.degrees(t)))
    cyl((0,0,.2),(0,0,.24),.12,dark(),seg=20)
def reaparicion():
    disc('#23211e'); m=flat('sp','#f2b705',.5); cyl((0,0,.19),(0,0,.22),.72,m,seg=44); cyl((0,0,.2),(0,0,.235),.62,flat('ds','#1b1917',.7),seg=44); text('R',(0,0,.25),1.0,m)
def criatura():
    import bmesh; sh=scan('capar','mud_cracked_dry_03',.22,'#4f6a2a',0,.5,1,.85,.9); sk=scan('piel','mud_cracked_dry_03',.4,'#8b8f45',0,.6,1,.8)
    def bicho(c,r,m,s):
        o=ball(c,r,m,s,96)
        for v in o.data.vertices: n=v.co.normalized(); v.co*=1+noise.noise(n*2.3+Vector(c))*.12+max(0,noise.noise(n*7+Vector(c)))*.09-.05*math.cos(v.co.y*s[1]*7)**8
    bicho((0,.7,1.4),1.75,sh,(1,1.35,.72)); bicho((0,-1.7,1.35),1.1,sk,(1.05,1,.75)); bicho((0,-2.75,1.2),.8,sk,(1.1,.9,.8))
    for y in(-.9,-.1,.8,1.7,2.4): tube([(math.cos(a)*1.72*math.sqrt(max(.1,1-((y-.7)/2.45)**2)),y,1.4+math.sin(a)*1.27*math.sqrt(max(.1,1-((y-.7)/2.45)**2))) for a in [math.pi*q/10 for q in range(11)]],.09,sh)
    for i in range(5):
        y=2.6-i*.85; w=1.6-abs(i-2)*.25
        for s in(-1,0,1): cyl((s*w*.55,y,2.3-abs(s)*.3-abs(i-2)*.12),(s*w*.75,y+.25,3.0-abs(s)*.35-abs(i-2)*.12),.22,flat('bone','#d8cba2',.5),.01,14)
    for s in(-1,1):
        for i,y in enumerate((-1.3,.2,1.6)): a=(-.9,0,.9)[i]; tube([(s*1.1,y,1.3),(s*2.0,y+a*.6,1.9),(s*2.65,y+a*1.3,.1)],.17,sk); ball((s*2.0,y+a*.6,1.9),.27,sh); ball((s*1.55,y+a*.3,1.62),.3,sk,(1.7,.8,.8)); cyl((s*2.6,y+a*1.27,.25),(s*2.85,y+a*1.45,0),.12,flat('bone','#d8cba2',.5),.01,10)
        ball((s*.42,-3.05,1.6),.2,flat('ey','#ffd21a',.2,0,5)); tube([(s*.45,-3.2,.95),(s*.62,-3.75,.9),(s*.18,-3.9,.88)],.13,flat('bone','#d8cba2',.5)); tube([(s*1.0,-2.2,1.3),(s*1.75,-3.0,1.4),(s*1.3,-3.7,1.2)],.2,sk); ball((s*1.25,-3.75,1.2),.3,sh,(1,1.3,.7))
def camionsaurio():
    p=paint('#4c5356',rust=.9,lines=(('y',-3.0,0,2),('y',-1.6,0,2),('y',.4,0,2),('y',2.4,0,2))); r=paint('#8f1d10',rust=.6)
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
PR={'roca':(roca,4,4,1.6),'escombros':(escombros,12,8,1.6),'muro':(muro,8,2,2.4),'bidones':(bidones,3,3,1.6),'volatil':(lambda:bidones(True),3,3,1.6),'barrera':(barrera,9.5,2,1.9),'quitamiedos':(quitamiedos,9.5,1.5,1.6),'caseta':(caseta,8,6,4),'cristalera':(cristalera,4,2,2),'bombonas':(bombonas,3,3,1.7),'municion':(municion,3,2,1.2),'cajas':(cajas,4,4,2),'puesto':(puesto,3,3,2),'meta':(meta,3,3,3),'torreta':(torreta,3,3,1.5),'centinela':(centinela,2,2,1.5),'lanzacohetes':(lanzacohetes,3,3,1.8),'bandera':(bandera,2,2,.4),'contenedor':(contenedor,2,2,1.2),'zombi':(zombi,1,1,1.3),'reciclaje':(reciclaje,1,1,.3),'reaparicion':(reaparicion,2,2,.3),'criatura':(criatura,6,8,3),'camionsaurio':(camionsaurio,5,10,3),'chatarra':(chatarra,3,6,1.8)}
if __name__=='__main__':
    a=sys.argv[1:]; fast='-f' in a
    for n in [x for x in a if x[0]!='-'] or PR:
        f,w,l,h=PR[n]; reset(); random.seed(5); f(); random.seed(5); ppu=60 if fast else (240 if max(w,l)<=1.5 else 160 if max(w,l)<=8 else 120); top(w,l,f'out/{n}-t.png',ppu,16 if fast else 26)
        if n in('criatura','camionsaurio','chatarra'): portrait(l,f'out/{n}-p.png',h,14 if fast else 26,(480,360) if fast else (960,720))
        print('LISTO',n,flush=True)
