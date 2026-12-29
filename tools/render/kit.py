"""Modelos 3D procedurales propios para las fichas y retratos de Gaslands. 1 unidad = 10 mm; el morro mira a -Y."""
import bpy, math, random, sys
from mathutils import Vector, noise
S=bpy.context.scene
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    global S; S=bpy.context.scene; MATS.clear(); WHEELS.clear(); random.seed(7)
MATS={}
def nodes(m):
    m.use_nodes=True; return m.node_tree.nodes,m.node_tree.links
def srgb(h):
    h=h.lstrip('#'); return tuple(((int(h[i:i+2],16)/255)**2.55) for i in (0,2,4))+(1,)
import os, warnings
warnings.filterwarnings('ignore',category=DeprecationWarning)
PH=os.environ.get('PH','/home/claude/ph')   # modelos y texturas CC0 de Poly Haven: polyhaven.py los descarga
class N:
    """Atajo para montar nodos."""
    def __init__(s,m): s.m=m; m.use_nodes=True; s.n,s.l=m.node_tree.nodes,m.node_tree.links; s.b=s.n['Principled BSDF']; s.g=s.n.new('ShaderNodeNewGeometry'); s.pos=s.g.outputs['Position']; s.xyz=None
    def tex(s,name,scale=.35,data=False,rot=0):
        t=s.n.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(f'{PH}/t/{name}.jpg',check_existing=True); t.projection='BOX'; t.projection_blend=.25
        if data: t.image.colorspace_settings.name='Non-Color'
        mp=s.n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(scale,)*3; mp.inputs['Rotation'].default_value=(0,0,rot); s.l.new(s.pos,mp.inputs[0]); s.l.new(mp.outputs[0],t.inputs[0]); return t.outputs[0]
    def noise(s,scale,detail=8,rou=.6):
        t=s.n.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value=scale; t.inputs['Detail'].default_value=detail; t.inputs['Roughness'].default_value=rou; s.l.new(s.pos,t.inputs['Vector']); return t.outputs[0]
    def ramp(s,src,*st):
        r=s.n.new('ShaderNodeValToRGB'); e=r.color_ramp.elements; st=[(p,(c,)*3+(1,) if isinstance(c,(int,float)) else c) for p,c in st]
        e[0].position,e[0].color=st[0]; e[1].position,e[1].color=st[-1]
        for p,c in st[1:-1]: x=e.new(p); x.color=c
        s.l.new(src,r.inputs[0]); return r.outputs[0]
    def put(s,v,i):
        if isinstance(v,(int,float,tuple)): i.default_value=v
        else: s.l.new(v,i)
    def mix(s,f,a,b,mode='MIX'):
        x=s.n.new('ShaderNodeMix'); x.data_type='RGBA'; x.blend_type=mode; s.put(f,x.inputs[0]); s.put(a,x.inputs[6]); s.put(b,x.inputs[7]); return x.outputs[2]
    def M(s,op,a,b=None):
        x=s.n.new('ShaderNodeMath'); x.operation=op; s.put(a,x.inputs[0])
        if b is not None: s.put(b,x.inputs[1])
        return x.outputs[0]
    def ax(s,i):
        if not s.xyz: x=s.n.new('ShaderNodeSeparateXYZ'); s.l.new(s.pos,x.inputs[0]); s.xyz=x.outputs
        return s.xyz[i]
    def up(s): x=s.n.new('ShaderNodeSeparateXYZ'); s.l.new(s.g.outputs['Normal'],x.inputs[0]); return x.outputs[2]
    def ao(s,d=.45): a=s.n.new('ShaderNodeAmbientOcclusion'); a.inputs['Distance'].default_value=d; a.samples=4; return a.outputs['AO']
    def bump(s,h,st=.3,d=.03):
        p=s.n.new('ShaderNodeBump'); p.inputs['Strength'].default_value=st; p.inputs['Distance'].default_value=d; s.l.new(h,p.inputs['Height']); s.l.new(p.outputs[0],s.b.inputs['Normal'])
    def out(s,col,rou,metal=0): s.put(col,s.b.inputs['Base Color']); s.put(rou,s.b.inputs['Roughness']); s.put(metal,s.b.inputs['Metallic'])
RUST='rusty_metal_02_d'
def paint(col,stripe=None,rust=.5,rough=.42,stripes=(.38,.17),metal=.0,lines=()):
    """Pintura de coche con desconchones: laca, imprimación, óxido escaneado, polvo y juntas de panel.
    lines: ('y',pos,x0,x1) juntas transversales entre |x|; ('x',pos,y0,y1) longitudinales a ambos lados."""
    key=('p',col,stripe,rust,rough,stripes,lines)
    if key in MATS: return MATS[key]
    m=bpy.data.materials.new('p'); k=N(m); c=srgb(col)
    base=k.mix(k.ramp(k.noise(.8,3),(.35,0),(.7,1)),c,tuple(v*.78 for v in c[:3])+(1,))
    if stripe:
        st=k.M('LESS_THAN',k.M('ABSOLUTE',k.M('SUBTRACT',k.M('ABSOLUTE',k.ax(0)),stripes[0])),stripes[1])
        worn=k.ramp(k.noise(5,10,.75),(.40,0),(.47,1)); base=k.mix(k.M('MULTIPLY',k.M('MULTIPLY',st,k.M('GREATER_THAN',k.up(),.3)),worn),base,srgb(stripe))
    # desconchones: manchas grandes + arañazos finos + cantos
    chips=k.M('ADD',k.M('MULTIPLY',k.noise(1.6,12,.68),.75),k.M('MULTIPLY',k.noise(9,8,.7),.25)); edge=k.ramp(k.g.outputs['Pointiness'],(.505,0),(.56,1))
    wear=k.M('ADD',chips,k.M('MULTIPLY',edge,.10+.05*rust)); t=.685-.10*rust
    prim=k.ramp(wear,(t,0),(t+.006,1)); rst=k.ramp(wear,(t+.018,0),(t+.03,1))
    dents=k.tex('green_metal_rust_h',.16,True) if os.path.exists(f'{PH}/t/green_metal_rust_h.jpg') else k.noise(3)
    col1=k.mix(prim,base,srgb('#8f877a')); rc=k.mix(1.0,k.mix(.72,k.tex(RUST,.3),k.tex('rusty_metal_d',.4)),(.55,)*3+(1,),'MULTIPLY'); col2=k.mix(rst,col1,rc)
    # chorretones de óxido y mugre en los huecos
    streak=k.M('MULTIPLY',k.ramp(k.noise(1.1,10,.62),(.55,0),(.72,1)),.35*rust); col3=k.mix(streak,col2,srgb('#5a2d14'),'MULTIPLY')
    dirt=k.ramp(k.ao(),(.35,1),(.9,0)); col4=k.mix(k.M('MULTIPLY',dirt,.75),col3,srgb('#2e2217'))
    low=k.ramp(k.ax(2),(.35,1),(1.0,0)); dust=k.M('MULTIPLY',k.M('MAXIMUM',k.M('MULTIPLY',low,.55),k.ramp(k.noise(.7,10,.72),(.52,0),(.85,.22))),k.ramp(k.noise(6,8,.7),(.3,.5),(.7,1))); col5=k.mix(dust,col4,srgb('#7d6243'))
    h=k.M('ADD',k.M('MULTIPLY',rst,-.5),k.M('MULTIPLY',dents,.5))
    if lines:
        L=None
        for a,p,u,v in lines:
            i,j=(1,0) if a=='y' else (0,1); q=k.M('ABSOLUTE',k.ax(i)) if a=='x' else k.ax(i); d=k.M('LESS_THAN',k.M('ABSOLUTE',k.M('SUBTRACT',q,p)),.014); w=k.M('ABSOLUTE',k.ax(j)) if a=='y' else k.ax(j)
            d=k.M('MULTIPLY',d,k.M('MULTIPLY',k.M('GREATER_THAN',w,u),k.M('LESS_THAN',w,v))); L=d if L is None else k.M('MAXIMUM',L,d)
        col5=k.mix(k.M('MULTIPLY',L,.92),col5,(.004,.003,.002,1)); h=k.M('SUBTRACT',h,k.M('MULTIPLY',L,1.6))
    k.out(col5,k.mix(k.M('MAXIMUM',rst,dust),(rough*.8,)*3+(1,),(.88,)*3+(1,))); k.b.inputs['Coat Weight'].default_value=.3; k.b.inputs['Coat Roughness'].default_value=.12; k.b.inputs['Specular IOR Level'].default_value=.35
    k.bump(h,.35,.03); MATS[key]=m; return m
def scan(name,tx,scale=.35,tint=None,metal=0,rough=None,bump=.4,dirt=.7,bright=1,canto=True):
    """Material escaneado con mugre en los huecos."""
    if name in MATS: return MATS[name]
    m=bpy.data.materials.new(name); k=N(m); c=k.tex(tx+'_d',scale)
    if tint: c=k.mix(1.0,c,srgb(tint),'MULTIPLY')
    if bright!=1: c=k.mix(1.0,c,(bright,)*3+(1,),'MULTIPLY')
    c=k.mix(k.M('MULTIPLY',k.ramp(k.ao(),(.35,1),(.9,0)),dirt),c,srgb('#1c140d')); edge=k.ramp(k.g.outputs['Pointiness'],(.515,0),(.58,1)); c=k.mix(k.M('MULTIPLY',edge,0 if not canto else .45 if metal else .0 if 'leather' in tx else .15),c,srgb('#b9ab95'))
    k.out(c,k.tex(tx+'_r',scale,True) if rough is None else rough,metal); k.bump(k.tex(tx+'_h',scale,True),bump,.03); MATS[name]=m; return m
def flat(name,col,rough=.6,metal=0,emit=0,noise_=0,alpha=1):
    if name in MATS: return MATS[name]
    m=bpy.data.materials.new(name); n,l=nodes(m); b=n['Principled BSDF']; b.inputs['Base Color'].default_value=srgb(col); b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal
    if emit: b.inputs['Emission Color'].default_value=srgb(col); b.inputs['Emission Strength'].default_value=emit*.4
    if noise_:
        t=n.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value=6; t.inputs['Detail'].default_value=10; g=n.new('ShaderNodeNewGeometry'); l.new(g.outputs['Position'],t.inputs['Vector']); r=n.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position=.35; r.color_ramp.elements[1].position=.72; r.color_ramp.elements[0].color=srgb(col); r.color_ramp.elements[1].color=srgb('#6b3a1a') if noise_==1 else tuple(v*.45 for v in srgb(col)[:3])+(1,); l.new(t.outputs[0],r.inputs[0]); l.new(r.outputs[0],b.inputs['Base Color'])
        bp=n.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=.3; bp.inputs['Distance'].default_value=.02; l.new(t.outputs[0],bp.inputs['Height']); l.new(bp.outputs[0],b.inputs['Normal'])
    MATS[name]=m; return m
rubber=lambda:scan('rubber','rust_coarse_01',.8,'#4a4745',0,.82,.5,.5)
steel=lambda:scan('steel','rusty_metal_04',.45,'#9a958c',.75,None,.4)
dark=lambda:scan('dark','rusty_metal_02',.5,'#c9c2ba',.55,None,.5,.6,.9)
def chrome():
    if 'chrome' in MATS: return MATS['chrome']
    m=bpy.data.materials.new('chrome'); k=N(m); r=k.ramp(k.noise(3,10,.7),(.45,.1),(.7,.5)); c=k.mix(k.ramp(k.noise(2.2,12,.72),(.60,0),(.66,1)),srgb('#d5d1c6'),srgb('#6b4526')); k.out(k.mix(k.M('MULTIPLY',k.ramp(k.ao(.25),(.3,1),(.85,0)),.6),c,srgb('#1c140d')),r,1); MATS['chrome']=m; return m
def glass():
    if 'glass' in MATS: return MATS['glass']
    m=bpy.data.materials.new('glass'); k=N(m); d=k.M('MULTIPLY',k.ramp(k.noise(1.4,10,.7),(.42,0),(.75,1)),.4); k.out(k.mix(d,srgb('#0a1216'),srgb('#8d7753')),k.mix(d,(.04,)*3+(1,),(.7,)*3+(1,))); k.b.inputs['Specular IOR Level'].default_value=.9; MATS['glass']=m; return m
lampm=lambda:flat('lamp','#ffe2a0',.1,0,3.2)
tailm=lambda:flat('tail','#e01a0c',.15,0,1.6)
brass=lambda:flat('brass','#b08a35',.35,.9)
wood=lambda:scan('wood','weathered_brown_planks',.4,None,0,None,.7)
cloth=lambda c='#5b5a3e':scan('cloth'+c,'fabric_leather_01',.6,c,0,.85,.6,.8,2.6)
skin=lambda:flat('skin','#b07a55',.7)
def obj(me,mat,name='o'):
    o=bpy.data.objects.new(name,me); S.collection.objects.link(o); o.data.materials.append(mat); return o
def smooth(o,ang=35):
    for p in o.data.polygons: p.use_smooth=True
    md=o.modifiers.new('es','EDGE_SPLIT'); md.split_angle=math.radians(ang)
def box(c,s,mat,bev=.05,rot=(0,0,0),taper=None):
    x,y,z=[v/2 for v in s]; tx,ty=taper or (1,1)
    v=[(-x,-y,-z),(x,-y,-z),(x,y,-z),(-x,y,-z),(-x*tx,-y*ty,z),(x*tx,-y*ty,z),(x*tx,y*ty,z),(-x*tx,y*ty,z)]
    me=bpy.data.meshes.new('b'); me.from_pydata(v,[],[(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]); o=obj(me,mat); o.location=c; o.rotation_euler=[math.radians(a) for a in rot]
    if bev: m=o.modifiers.new('bv','BEVEL'); m.width=min(bev,min(s)*.45); m.segments=3; m.limit_method='ANGLE'
    smooth(o,50); return o
def cyl(a,b,r,mat,r2=None,seg=20,bev=0):
    a,b=Vector(a),Vector(b); d=b-a; L=d.length; r2=r if r2 is None else r2; v=[];f=[]
    for i in range(seg):
        t=2*math.pi*i/seg; v.append((math.cos(t)*r,math.sin(t)*r,0)); v.append((math.cos(t)*r2,math.sin(t)*r2,L))
    for i in range(seg): j=(i+1)%seg; f.append((2*i,2*j,2*j+1,2*i+1))
    f.append([2*i for i in range(seg)][::-1]); f.append([2*i+1 for i in range(seg)])
    me=bpy.data.meshes.new('c'); me.from_pydata(v,[],f); o=obj(me,mat); o.location=a; o.rotation_mode='QUATERNION'; o.rotation_quaternion=Vector((0,0,1)).rotation_difference(d)
    if bev: m=o.modifiers.new('bv','BEVEL'); m.width=bev; m.segments=2; m.limit_method='ANGLE'
    smooth(o,40); return o
def tube(pts,r,mat,cyclic=False,res=3):
    cu=bpy.data.curves.new('t','CURVE'); cu.dimensions='3D'; cu.bevel_depth=r; cu.bevel_resolution=res; sp=cu.splines.new('POLY'); sp.points.add(len(pts)-1)
    for p,q in zip(sp.points,pts): p.co=(*q,1)
    sp.use_cyclic_u=cyclic; o=bpy.data.objects.new('t',cu); S.collection.objects.link(o); cu.materials.append(mat); return o
def ball(c,r,mat,s=(1,1,1),seg=24):
    import bmesh; me=bpy.data.meshes.new('s'); bm=bmesh.new(); bmesh.ops.create_uvsphere(bm,u_segments=seg,v_segments=seg//2,radius=r); bm.to_mesh(me); bm.free(); o=obj(me,mat); o.location=c; o.scale=s
    for p in me.polygons: p.use_smooth=True
    return o
def loft(secs,mat,sub=2,crease=.35,tum=.86):
    """secs: (y, semiancho, z_bajo, z_hombro, z_alto[, estrechamiento]) de morro a cola."""
    v=[];f=[];K=10
    for s in secs:
        y,w,z0,zs,z1=s[:5]; t=s[5] if len(s)>5 else tum
        half=[(w*.86,z0),(w,z0+(zs-z0)*.35),(w*.985,zs),(w*t,z0+(z1-z0)*.93 if z1>zs else z1),(w*t*.55,z1)]
        for x,z in half: v.append((x,y,z))
        for x,z in half[::-1]: v.append((-x,y,z))
    for i in range(len(secs)-1):
        for k in range(K): a=i*K+k; b=i*K+(k+1)%K; f.append((a,b,b+K,a+K))
    f.append(list(range(K))); f.append([(len(secs)-1)*K+k for k in range(K)][::-1])
    me=bpy.data.meshes.new('l'); me.from_pydata(v,[],f); me.validate(); o=obj(me,mat,'loft')
    bpy.context.view_layer.objects.active=o; o.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT'); o.select_set(False)
    if sub:
        at=me.attributes.new('crease_edge','FLOAT','EDGE')
        for e in me.edges: at.data[e.index].value=crease
        m=o.modifiers.new('ss','SUBSURF'); m.levels=m.render_levels=sub
    for p in me.polygons: p.use_smooth=True
    return o
# ── piezas ──
def lathe(x,y,z,prof,mat,seg=48,side=1):
    """Perfil (radio, x) girado alrededor del eje de la rueda."""
    v=[(x+h*side,y+math.cos(2*math.pi*i/seg)*r,z+math.sin(2*math.pi*i/seg)*r) for r,h in prof for i in range(seg)]; f=[(a*seg+i,a*seg+(i+1)%seg,(a+1)*seg+(i+1)%seg,(a+1)*seg+i) for a in range(len(prof)-1) for i in range(seg)]
    me=bpy.data.meshes.new('w'); me.from_pydata(v,[],f if side<0 else [q[::-1] for q in f]); me.validate(); o=obj(me,mat); smooth(o,38); return o
WHEELS=[]
def wheel(x,y,r=.42,w=.42,rim=None,knob=True):
    """Neumático de tacos con flanco, llanta honda, tuercas y buje."""
    s=1 if x>0 else -1; WHEELS.append((x,y,r,w)); q=w/2; R=r*.93 if knob else r
    lathe(x,y,r,[(r*.56,-q*.8),(r*.62,-q),(R*.88,-q*1.02),(R*.97,-q*.9),(R,-q*.7),(R,q*.7),(R*.97,q*.9),(R*.88,q*1.02),(r*.62,q),(r*.56,q*.8),(r*.52,q*.2)],rubber(),56,s)
    if knob:
        n=max(14,int(r*44)); v=[];f=[]
        for i in range(n):
            for u0,u1,off,sk in((-.98,-.42,0,.22),(-.34,.34,.5,0),(.42,.98,0,-.22)):
                t=2*math.pi*(i+off)/n; d=2*math.pi/n*.33; b=len(v)
                for rr in(R*.97,r*1.0):
                    for uu,tt in((u0,-d),(u1,-d),(u1,d),(u0,d)): a=t+tt+sk*(uu-u0)*.5; v.append((x+uu*q,y+math.cos(a)*rr,r+math.sin(a)*rr))
                f+=[(b+4,b+5,b+6,b+7)]+[(b+j,b+(j+1)%4,b+4+(j+1)%4,b+4+j) for j in range(4)]
        me=bpy.data.meshes.new('k'); me.from_pydata(v,[],f); obj(me,rubber())
    m=rim or steel(); lathe(x,y,r,[(r*.60,q*.98),(r*.63,q*1.06),(r*.57,q*1.06),(r*.53,q*.7),(r*.50,q*.35),(r*.2,q*.35),(r*.19,q*.8),(r*.0001,q*.8)],m,40,s)
    for i in range(6):
        a=2*math.pi*i/6; o=box((x+s*q*.52,y+math.cos(a)*r*.36,r+math.sin(a)*r*.36),(q*.3,r*.34,r*.13),m,.01); o.rotation_euler=(a,0,0)
        cyl((x+s*q*.36,y+math.cos(a+.5)*r*.28,r+math.sin(a+.5)*r*.28),(x+s*q*.5,y+math.cos(a+.5)*r*.28,r+math.sin(a+.5)*r*.28),r*.035,chrome(),seg=6)
def flare(x,y,r,w,mat,a0=-8,a1=188,t=.07,n=26):
    """Aleta curva atornillada sobre la rueda."""
    v=[];f=[]; s=1 if x>0 else -1
    for i in range(n+1):
        a=math.radians(a0+(a1-a0)*i/n)
        for rr,xx in((r,-w/2),(r+t*.4,w/2),(r+t*1.5,w/2-.03),(r+t,-w/2)): v.append((x+s*xx,y+math.cos(a)*rr,r/1.17+math.sin(a)*rr))
        if i: b=i*4; f+=[(b-4+j,b-4+(j+1)%4,b+(j+1)%4,b+j) for j in range(4)]
    f+=[(3,2,1,0),(n*4,n*4+1,n*4+2,n*4+3)]
    me=bpy.data.meshes.new('fl'); me.from_pydata(v,[],f); me.validate(); o=obj(me,mat); smooth(o,40)
    for i in range(7):
        a=math.radians(a0+18+(a1-a0-36)*i/6); ball((x+s*(w/2-.09),y+math.cos(a)*(r+t*1.35),r/1.17+math.sin(a)*(r+t*1.35)),.026,steel(),seg=8)
    return o
def grille(y,w,z0,z1,n=9,mat=None):
    box((0,y,(z0+z1)/2),(w,.07,z1-z0),flat('hueco','#0b0908',.95),.02)
    for i in range(n): box((-w/2+w*(i+.5)/n,y-.045,(z0+z1)/2),(.03,.03,z1-z0-.03),mat or chrome(),.006)
    for z in(z0,z1): box((0,y-.045,z),(w+.05,.05,.04),mat or chrome(),.012)
def gun(x,y,z,L=1.0,n=2,yaw=0,scale=1):
    e=bpy.data.objects.new('g',None); S.collection.objects.link(e); e.location=(x,y,z); e.rotation_euler=(0,0,math.radians(yaw)); e.scale=(scale,)*3; P=[]; A=P.append; W=.13*n
    A(box((0,.1,0),(W+.1,.46,.2),dark(),.03)); A(box((0,.12,.115),(W+.02,.36,.05),steel(),.015)); A(box((0,.38,.0),(W*.7,.16,.15),dark(),.02)); A(cyl((0,.1,-.45),(0,.1,-.08),.07,steel())); A(cyl((0,.1,-.12),(0,.1,-.06),.15,dark(),seg=24))
    for s in(-1,1): A(tube([(s*(W/2+.03),.45,.02),(s*(W/2+.05),.6,.06)],.022,dark())); A(box((s*(W/2+.02),.12,-.02),(.04,.3,.1),steel(),.01))
    A(box((W/2+.2,.12,-.03),(.2,.32,.22),paint('#4c5434',rust=.5),.02))   # caja de munición y cinta
    for i in range(7): A(cyl((W/2+.1-i*.012,-.02+i*.045,.1+math.sin(i*.5)*.03),(W/2+.0-i*.012,-.02+i*.045,.115+math.sin(i*.5)*.03),.016,brass(),seg=8))
    for i in range(n):
        o=(i-(n-1)/2)*.13; A(cyl((o,-.12,.02),(o,-L,.02),.03,dark(),seg=14)); A(cyl((o,-.12,.02),(o,-L*.72,.02),.05,steel(),seg=16))
        for j in range(int(L*7)):
            yy=-.2-j*.095
            if yy>-L*.7: A(cyl((o,yy,.02),(o,yy-.045,.02),.057,dark(),seg=16))
        A(cyl((o,-L*.95,.02),(o,-L*1.06,.02),.048,dark(),seg=14)); A(cyl((o,-L*1.045,.02),(o,-L*1.065,.02),.028,flat('boca','#050403',.9),seg=10))
    for q in P: q.parent=e
    return e
def bullbar(y,w,z=.55,h=.42,sp=True,r=.05):
    m=dark(); tube([(-w,y+.28,z),(-w*.94,y,z),(w*.94,y,z),(w,y+.28,z)],r,m); tube([(-w*.62,y+.2,z+h),(-w*.58,y+.02,z+h),(w*.58,y+.02,z+h),(w*.62,y+.2,z+h)],r,m)
    for k in (-.55,-.2,.2,.55): tube([(w*k,y,z-.12),(w*k,y+.01,z+h)],r*.8,m)
    if sp:
        n=int(w*2/.32)
        for i in range(n): x=-w*.9+i*(1.8*w/(n-1)); cyl((x,y,z),(x,y-.2,z),.06,steel(),.004,8)
def lamps(y,xs,z,r=.12):
    for x in xs:
        cyl((x,y+.12,z),(x,y,z),r*1.22,chrome(),seg=26,bev=.015); cyl((x,y+.02,z),(x,y-.015,z),r,lampm(),seg=24)
        for k in(-.45,0,.45): box((x+k*r*2,y-.03,z),(.014,.02,r*2.1),dark(),0)
        box((x,y-.03,z),(r*2.1,.02,.014),dark(),0)
def tails(y,xs,z,s=(.34,.05,.11)):
    for x in xs: box((x,y,z),s,tailm(),.02)
def ph(i,c=(0,0,0),h=None,l=None,rot=0,tilt=(0,0),part=None,tint=None):
    """Modelo de Poly Haven apoyado en c, escalado por alto (h) o por su lado mayor en planta (l). part: solo los objetos cuyo nombre lo contenga."""
    old=set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'{PH}/m/{i}/{i}.gltf'); new=[o for o in bpy.data.objects if o not in old]; ms=[o for o in new if o.type=='MESH']
    if part is not None:
        for o in [o for o in ms if part not in o.name]: ms.remove(o); bpy.data.objects.remove(o)
    bpy.context.view_layer.update(); P=[o.matrix_world@Vector(q) for o in ms for q in o.bound_box]; lo=Vector([min(p[k] for p in P) for k in range(3)]); hi=Vector([max(p[k] for p in P) for k in range(3)]); d=hi-lo
    f=h/d.z if h else l/max(d.x,d.y); e=bpy.data.objects.new('ph',None); S.collection.objects.link(e); mid=Vector(((lo.x+hi.x)/2,(lo.y+hi.y)/2,lo.z))
    from mathutils import Matrix, Euler
    T=Matrix.Rotation(math.radians(rot),4,'Z')@Euler((math.radians(tilt[0]),math.radians(tilt[1]),0)).to_matrix().to_4x4()@Matrix.Scale(f,4)@Matrix.Translation(-mid)
    Q=[T@p for p in P]; q=[[g(p[k] for p in Q) for g in(min,max)] for k in range(3)]; T=Matrix.Translation(Vector(c)-Vector((sum(q[0])/2,sum(q[1])/2,q[2][0])))@T
    for o in ms:
        w=o.matrix_world.copy(); o.parent=None; o.matrix_world=T@w
        if o.name not in S.collection.all_objects: S.collection.objects.link(o)
        if tint:
            for sl in o.material_slots:
                nt=sl.material.node_tree; bs=next((q for q in nt.nodes if q.type=='BSDF_PRINCIPLED'),None)
                if bs and bs.inputs[0].is_linked:
                    src=bs.inputs[0].links[0].from_socket; x=nt.nodes.new('ShaderNodeMix'); x.data_type='RGBA'; x.blend_type='MULTIPLY'; x.inputs[0].default_value=1; nt.links.new(src,x.inputs[6]); x.inputs[7].default_value=srgb(tint); nt.links.new(x.outputs[2],bs.inputs[0])
    bpy.data.objects.remove(e)
    for o in new:
        try:
            if o.type!='MESH': bpy.data.objects.remove(o)
        except ReferenceError: pass
    return ms
def barrel(x,y,z,r=.26,h=.62,col='#a8431c',lay=False):
    m={'#5d6b4a':'Barrel_02','#4b6a8a':'barrel_03'}.get(col,'Barrel_01')
    ph(m,(x,y,z),h=h*1.15,rot=random.uniform(0,360) if not lay else 0,tilt=(0,90) if lay else (0,0))
def can(x,y,z,col='#7a1f14',rot=0): ph('metal_jerrycan_green' if col!='#7a1f14' else 'metal_jerrycan',(x,y,z),h=.5,rot=rot)
def crate(x,y,z,s=(.6,.5,.36),rot=0):
    ph('wooden_crate_02' if s[0]>.62 else 'old_military_crate' if s[0]>s[1]*1.3 else 'wooden_crate_01',(x,y,z),l=max(s[:2]),rot=rot)
def exhaust(x,y0,y1,z,r=.06): tube([(x,y0,z),(x,(y0+y1)/2,z+.02),(x,y1,z+.05)],r,chrome()); cyl((x,y1,z+.05),(x,y1+.12,z+.09),r*1.25,dark())
def crew(x,y,z,col='#5b3a2a',helm='#8f2a1c'):
    """Artillero: torso, brazos al frente, chaleco, casco con visor y cresta."""
    c=cloth(col); ball((x,y,z),.23,c,(1.25,.85,1.05),28); box((x,y+.02,z+.04),(.36,.36,.22),scan('chaleco','brown_leather',.7,'#8a7a68',0,.7),.07)
    for s in(-1,1): tube([(x+s*.25,y+.02,z+.12),(x+s*.36,y-.14,z+.02),(x+s*.2,y-.36,z+.04)],.066,c); ball((x+s*.19,y-.39,z+.05),.06,cloth('#2a211b')); ball((x+s*.27,y+.02,z+.15),.11,dark(),(1,1,.7),16)
    h=paint(helm,rust=.6,rough=.35); ball((x,y-.03,z+.34),.155,h,(1,1.1,1),32); box((x,y-.165,z+.34),(.22,.08,.085),glass(),.03); ball((x,y-.03,z+.34),.163,dark(),(1.0,1.1,.12),28)
    for i in range(4): cyl((x,y-.1+i*.055,z+.47-abs(i-1.2)*.015),(x,y-.1+i*.055,z+.58-abs(i-1.2)*.02),.02,steel(),.002,8)
def cage(x,y0,y1,z0,z1,m=None,r=.045,xt=None,cross=True):
    m=m or dark(); xt=xt or x*.82
    for s in (-1,1): tube([(s*x,y0,z0),(s*xt,y0+(y1-y0)*.22,z1),(s*xt,y0+(y1-y0)*.8,z1),(s*x,y1,z0)],r,m)
    for k in (.22,.8): tube([(-xt,y0+(y1-y0)*k,z1),(xt,y0+(y1-y0)*k,z1)],r,m)
    if cross: tube([(-xt,y0+(y1-y0)*.22,z1),(xt,y0+(y1-y0)*.8,z1)],r,m); tube([(xt,y0+(y1-y0)*.22,z1),(-xt,y0+(y1-y0)*.8,z1)],r,m)
def rivets(pts,r=.028):
    for p in pts: ball(p,r,steel(),(1,1,.6),8)
def plate(c,s,rot=(0,0,0),mat=None):
    i=random.randrange(3); o=box(c,s,mat or [scan('ch0','rusty_metal_04',.5,None,.6),scan('ch1','metal_plate',.45,'#b9ada0',.5,None,.8,.6,1.8),scan('ch2','rusty_metal',.35,'#c8b6a4',.4,None,.5,.6,1.3)][i],.015,rot); return o
def text(t,c,size,mat,rot=(0,0,0)):
    cu=bpy.data.curves.new('x','FONT'); cu.body=t; cu.size=size; cu.align_x='CENTER'; cu.align_y='CENTER'; cu.extrude=.006; o=bpy.data.objects.new('x',cu); S.collection.objects.link(o); o.location=c; o.rotation_euler=[math.radians(a) for a in rot]; cu.materials.append(mat); return o
# ── render ──
def light(name,typ,en,rot=None,loc=None,size=1,col=(1,1,1)):
    d=bpy.data.lights.new(name,typ); d.energy=en; d.color=col
    if typ=='SUN': d.angle=size
    else: d.size=size
    o=bpy.data.objects.new(name,d); S.collection.objects.link(o)
    if rot: o.rotation_euler=[math.radians(a) for a in rot]
    if loc: o.location=loc; o.rotation_mode='QUATERNION'; o.rotation_quaternion=(Vector((0,0,.5))-Vector(loc)).to_track_quat('-Z','Y')
    return o
def setup(samples,strength=1.0,rot=0):
    S.render.engine='CYCLES'; S.cycles.device='CPU'; S.cycles.samples=samples; S.cycles.use_denoising=True; S.cycles.max_bounces=5; S.cycles.use_adaptive_sampling=True; S.cycles.adaptive_threshold=.03; S.render.film_transparent=True; S.render.image_settings.file_format='PNG'; S.render.image_settings.color_mode='RGBA'; S.render.use_persistent_data=False
    S.view_settings.view_transform='Khronos PBR Neutral'; w=bpy.data.worlds.new('w'); S.world=w; w.use_nodes=True; n,l=w.node_tree.nodes,w.node_tree.links
    e=n.new('ShaderNodeTexEnvironment'); e.image=bpy.data.images.load(f'{PH}/h/goegap.hdr',check_existing=True); tc=n.new('ShaderNodeTexCoord'); mp=n.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value=(0,0,math.radians(rot)); l.new(tc.outputs['Generated'],mp.inputs[0]); l.new(mp.outputs[0],e.inputs[0]); l.new(e.outputs[0],n['Background'].inputs[0]); n['Background'].inputs[1].default_value=strength
def arches():
    """Vacía los pasos de rueda en las carrocerías."""
    B=[o for o in S.collection.objects if o.name.startswith('loft') and o.type=='MESH' and len(o.data.vertices)>=40]
    for x,y,r,w in WHEELS:
        for o in B:
            if o.get('sin_arco') or r<.35: continue
            c=cyl((x-w*.9,y,r),(x+w*.9,y,r),r*1.17,flat('hueco','#0b0908',.95),seg=40); c.hide_render=True; c.display_type='WIRE'
            m=o.modifiers.new('arco','BOOLEAN'); m.object=c; m.operation='DIFFERENCE'; m.solver='EXACT'
            try: m.material_mode='TRANSFER'
            except AttributeError: pass
def fit(w,l,m=.985):
    """Ajusta la planta a la base (hasta un 18 %): la ficha tiene que ocupar lo que mide."""
    bpy.context.view_layer.update(); P=[]
    dg=bpy.context.evaluated_depsgraph_get()
    for o in S.collection.objects:
        if o.type in('MESH','CURVE') and not o.hide_render: e=o.evaluated_get(dg); me=e.to_mesh(); M=e.matrix_world.copy(); P+=[M@v.co for v in me.vertices]; e.to_mesh_clear()
    x0,x1=min(p.x for p in P),max(p.x for p in P); y0,y1=min(p.y for p in P),max(p.y for p in P); sx,sy=[max(.8,min(1.18,a*m/b)) for a,b in((w,x1-x0),(l,y1-y0))]
    print('AJUSTE %.2f %.2f'%(sx,sy)); e=bpy.data.objects.new('fit',None); S.collection.objects.link(e)
    for o in list(S.collection.objects):
        if o is not e and o.parent is None and o.type not in('LIGHT','CAMERA'): o.parent=e
    e.scale=(sx,sy,1); e.location=(-(x0+x1)/2*sx,-(y0+y1)/2*sy,0)
def top(w,l,path,ppu=100,samples=48):
    arches(); fit(w,l); setup(samples,.75,40); S.view_settings.exposure=-.45
    light('k','SUN',3.6,rot=(30,-32,0),size=.06,col=(1,.93,.82)); c=bpy.data.cameras.new('c'); c.type='ORTHO'; c.ortho_scale=max(w,l); o=bpy.data.objects.new('c',c); S.collection.objects.link(o); o.location=(0,0,20); S.camera=o
    S.render.resolution_x=int(w*ppu); S.render.resolution_y=int(l*ppu); S.render.filepath=path; bpy.ops.render.render(write_still=True)
def portrait(l,path,h=1.0,samples=56,res=(640,480),az=-38,arcos=False):
    if arcos: arches()
    for ob in list(S.collection.objects):
        if ob.type in('LIGHT','CAMERA'): bpy.data.objects.remove(ob)
    setup(samples,.7,-60); S.view_settings.exposure=.05; q=l/6
    light('k','AREA',1100*q**2,loc=(-5*q,-6*q,7*q),size=2.2,col=(1,.9,.76)); light('r','AREA',1300*q**2,loc=(6*q,5*q,4*q),size=1.6,col=(1,.5,.2)); light('f','AREA',160*q**2,loc=(5*q,-6*q,2*q),size=3,col=(.9,.92,1))
    me=bpy.data.meshes.new('gr'); me.from_pydata([(-60,-60,0),(60,-60,0),(60,60,0),(-60,60,0)],[],[(0,1,2,3)]); g=obj(me,flat('gr','#8a7a63',.95)); g.is_shadow_catcher=True
    c=bpy.data.cameras.new('c'); c.lens=44; o=bpy.data.objects.new('c',c); S.collection.objects.link(o); D=l*1.2+1.2; a=math.radians(az); p=Vector((math.sin(a)*D,-math.cos(a)*D,D*.27)); o.location=p; o.rotation_mode='QUATERNION'; o.rotation_quaternion=(Vector((0,-.03*l,h*.42))-p).to_track_quat('-Z','Y'); S.camera=o
    S.render.resolution_x,S.render.resolution_y=res; S.render.filepath=path; bpy.ops.render.render(write_still=True)
