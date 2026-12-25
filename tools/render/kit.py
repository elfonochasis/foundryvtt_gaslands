"""Modelos 3D procedurales propios para las fichas y retratos de Gaslands. 1 unidad = 10 mm; el morro mira a -Y."""
import bpy, math, random, sys
from mathutils import Vector, noise
S=bpy.context.scene
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    global S; S=bpy.context.scene; MATS.clear()
MATS={}
def nodes(m):
    m.use_nodes=True; return m.node_tree.nodes,m.node_tree.links
def srgb(h):
    h=h.lstrip('#'); return tuple(((int(h[i:i+2],16)/255)**2.55) for i in (0,2,4))+(1,)
def paint(col,stripe=None,rust=.5,rough=.42,stripes=(.38,.17),metal=.0):
    """Pintura con óxido procedural, cantos gastados y polvo."""
    key=('p',col,stripe,rust,rough,stripes)
    if key in MATS: return MATS[key]
    m=bpy.data.materials.new('p'); n,l=nodes(m); b=n['Principled BSDF']; tc=n.new('ShaderNodeTexCoord')
    geo=n.new('ShaderNodeNewGeometry')
    def N(scale,detail=8,rou=.6):
        t=n.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value=scale; t.inputs['Detail'].default_value=detail; t.inputs['Roughness'].default_value=rou; l.new(geo.outputs['Position'],t.inputs['Vector']); return t.outputs[0]
    def ramp(src,a,b_,ca=(0,0,0,1),cb=(1,1,1,1)):
        r=n.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position=a; r.color_ramp.elements[1].position=b_; r.color_ramp.elements[0].color=ca; r.color_ramp.elements[1].color=cb; l.new(src,r.inputs[0]); return r.outputs[0]
    def mix(f,a,b_):
        x=n.new('ShaderNodeMix'); x.data_type='RGBA'; l.new(f,x.inputs[0]) if not isinstance(f,float) else setattr(x.inputs[0],'default_value',f)
        for i,v in ((6,a),(7,b_)):
            if isinstance(v,tuple): x.inputs[i].default_value=v
            else: l.new(v,x.inputs[i])
        return x.outputs[2]
    def M(op,a,b_=None):
        x=n.new('ShaderNodeMath'); x.operation=op
        for i,v in enumerate((a,b_)):
            if v is None: continue
            if isinstance(v,(int,float)): x.inputs[i].default_value=v
            else: l.new(v,x.inputs[i])
        return x.outputs[0]
    c=srgb(col); base=mix(ramp(N(1.3,4),.35,.7),c,tuple(v*.72 for v in c[:3])+(1,))
    if stripe:
        sx=n.new('ShaderNodeSeparateXYZ'); l.new(geo.outputs['Position'],sx.inputs[0]); ax=M('ABSOLUTE',sx.outputs[0]); st=M('LESS_THAN',M('ABSOLUTE',M('SUBTRACT',ax,stripes[0])),stripes[1])
        up=n.new('ShaderNodeSeparateXYZ'); l.new(geo.outputs['Normal'],up.inputs[0]); st=M('MULTIPLY',st,M('GREATER_THAN',up.outputs[2],.3)); base=mix(st,base,srgb(stripe))
    # óxido: manchas + cantos
    edge=ramp(geo.outputs['Pointiness'],.515,.56); spots=ramp(N(2.2,7,.6),.66-.16*rust,.70-.12*rust); grain=ramp(N(14,8,.7),.38,.62)
    wear=M('MULTIPLY',edge,grain); rst=M('MAXIMUM',M('MULTIPLY',spots,ramp(N(7,6),.3,.6)),M('MULTIPLY',wear,.75))
    rc=mix(ramp(N(9,8),.35,.65),srgb('#6b2f12'),srgb('#a0521f')); col1=mix(rst,base,rc)
    dust=n.new('ShaderNodeAmbientOcclusion'); dust.inputs['Distance'].default_value=.45; dust.samples=6
    dirt=ramp(dust.outputs['AO'],.35,.92,(1,1,1,1),(0,0,0,1)); col2=mix(M('MULTIPLY',dirt,.62),col1,srgb('#3a2c1e'))
    col3=mix(M('MULTIPLY',ramp(N(.9,10,.7),.52,.8),.13),col2,srgb('#a08b68'))
    l.new(col3,b.inputs['Base Color']); l.new(mix(rst,(rough,)*3+(1,),(.88,)*3+(1,)),b.inputs['Roughness']); b.inputs['Metallic'].default_value=metal
    bp=n.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=.22; bp.inputs['Distance'].default_value=.03; l.new(M('ADD',M('MULTIPLY',rst,N(24,6)),M('MULTIPLY',N(1.1,2),.5)),bp.inputs['Height']); l.new(bp.outputs[0],b.inputs['Normal'])
    MATS[key]=m; return m
def flat(name,col,rough=.6,metal=0,emit=0,noise_=0,alpha=1):
    if name in MATS: return MATS[name]
    m=bpy.data.materials.new(name); n,l=nodes(m); b=n['Principled BSDF']; b.inputs['Base Color'].default_value=srgb(col); b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal
    if emit: b.inputs['Emission Color'].default_value=srgb(col); b.inputs['Emission Strength'].default_value=emit
    if noise_:
        t=n.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value=6; t.inputs['Detail'].default_value=10; g=n.new('ShaderNodeNewGeometry'); l.new(g.outputs['Position'],t.inputs['Vector']); r=n.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position=.35; r.color_ramp.elements[1].position=.72; r.color_ramp.elements[0].color=srgb(col); r.color_ramp.elements[1].color=srgb('#6b3a1a') if noise_==1 else tuple(v*.45 for v in srgb(col)[:3])+(1,); l.new(t.outputs[0],r.inputs[0]); l.new(r.outputs[0],b.inputs['Base Color'])
        bp=n.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=.3; bp.inputs['Distance'].default_value=.02; l.new(t.outputs[0],bp.inputs['Height']); l.new(bp.outputs[0],b.inputs['Normal'])
    MATS[name]=m; return m
rubber=lambda:flat('rubber','#1a1918',.9,noise_=2)
steel=lambda:flat('steel','#77746c',.45,.85,noise_=1)
dark=lambda:flat('dark','#2a2927',.55,.7,noise_=1)
chrome=lambda:flat('chrome','#b9b6ae',.22,1)
glass=lambda:flat('glass','#0d1a20',.08,.1)
lampm=lambda:flat('lamp','#ffd98a',.3,0,5)
tailm=lambda:flat('tail','#c4160c',.3,0,1.2)
brass=lambda:flat('brass','#b08a35',.35,.9)
wood=lambda:flat('wood','#6b4a2c',.85,noise_=2)
cloth=lambda c='#5b5a3e':flat('cloth'+c,c,.95,noise_=2)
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
def wheel(x,y,r=.42,w=.42,rim=None,knob=True):
    s=1 if x>0 else -1; cyl((x-w/2*s,y,r),(x+w/2*s,y,r),r*.93,rubber(),seg=32,bev=.05)
    if knob:
        n=18
        for i in range(n):
            t=2*math.pi*i/n
            for k in (-1,1):
                o=box((x+k*w*.24,y+math.cos(t+k*.1)*r*.95,r+math.sin(t+k*.1)*r*.95),(w*.42,r*.2,r*.1),rubber(),.01); o.rotation_euler=(t-math.pi/2 if 0 else t+math.pi/2,0,0)
    cyl((x+w*.42*s,y,r),(x+w*.55*s,y,r),r*.55,rim or steel(),seg=20,bev=.02); cyl((x+w*.5*s,y,r),(x+w*.62*s,y,r),r*.18,dark(),seg=10)
def gun(x,y,z,L=1.0,n=2,yaw=0,scale=1):
    e=bpy.data.objects.new('g',None); S.collection.objects.link(e); e.location=(x,y,z); e.rotation_euler=(0,0,math.radians(yaw)); e.scale=(scale,)*3; P=[]
    P.append(box((0,.12,.0),(.2+.09*n,.5,.2),dark(),.03)); P.append(box((.22+.05*n,.15,-.02),(.18,.28,.2),cloth(),.02)); P.append(cyl((0,.1,-.4),(0,.1,-.08),.06,steel()))
    for i in range(n):
        o=(i-(n-1)/2)*.13; P.append(cyl((o,-.12,.02),(o,-L,.02),.036,dark())); P.append(cyl((o,-.2,.02),(o,-L*.72,.02),.058,steel())); P.append(cyl((o,-L*.96,.02),(o,-L*1.05,.02),.05,dark()))
    for q in P: q.parent=e
    return e
def bullbar(y,w,z=.55,h=.42,sp=True,r=.05):
    m=dark(); tube([(-w,y+.28,z),(-w*.94,y,z),(w*.94,y,z),(w,y+.28,z)],r,m); tube([(-w*.62,y+.2,z+h),(-w*.58,y+.02,z+h),(w*.58,y+.02,z+h),(w*.62,y+.2,z+h)],r,m)
    for k in (-.55,-.2,.2,.55): tube([(w*k,y,z-.12),(w*k,y+.01,z+h)],r*.8,m)
    if sp:
        n=int(w*2/.32)
        for i in range(n): x=-w*.9+i*(1.8*w/(n-1)); cyl((x,y,z),(x,y-.2,z),.06,steel(),.004,8)
def lamps(y,xs,z,r=.12):
    for x in xs: cyl((x,y+.09,z),(x,y,z),r*1.2,chrome(),seg=18); cyl((x,y+.01,z),(x,y-.02,z),r,lampm(),seg=18)
def tails(y,xs,z,s=(.34,.05,.11)):
    for x in xs: box((x,y,z),s,tailm(),.02)
def barrel(x,y,z,r=.26,h=.62,col='#a8431c',lay=False):
    m=paint(col,rust=.8); a,b=((x-h/2,y,z+r),(x+h/2,y,z+r)) if lay else ((x,y,z),(x,y,z+h)); cyl(a,b,r,m,seg=26,bev=.02)
    for k in (.05,.35,.65,.95):
        q=[a[i]+(b[i]-a[i])*k for i in range(3)]; q2=[a[i]+(b[i]-a[i])*(k+.03) for i in range(3)]; cyl(q,q2,r*1.045,m,seg=26)
    if not lay: cyl((x+r*.5,y,z+h),(x+r*.5,y,z+h+.03),.05,steel(),seg=10)
def can(x,y,z,col='#7a1f14',rot=0): box((x,y,z+.2),(.2,.34,.42),paint(col,rust=.7),.04,(0,0,rot)); cyl((x,y-.08,z+.4),(x,y-.08,z+.46),.045,dark(),seg=10)
def crate(x,y,z,s=(.6,.5,.36),rot=0):
    box((x,y,z+s[2]/2),s,wood(),.015,(0,0,rot))
def exhaust(x,y0,y1,z,r=.06): tube([(x,y0,z),(x,(y0+y1)/2,z+.02),(x,y1,z+.05)],r,chrome()); cyl((x,y1,z+.05),(x,y1+.12,z+.09),r*1.25,dark())
def crew(x,y,z,col='#5b3a2a',helm='#8f2a1c'):
    ball((x,y,z),.24,cloth(col),(1.15,.8,1)); ball((x,y-.03,z+.3),.15,flat('h'+helm,helm,.35)); box((x,y-.14,z+.3),(.2,.08,.09),glass(),.02)
def cage(x,y0,y1,z0,z1,m=None,r=.045,xt=None,cross=True):
    m=m or dark(); xt=xt or x*.82
    for s in (-1,1): tube([(s*x,y0,z0),(s*xt,y0+(y1-y0)*.22,z1),(s*xt,y0+(y1-y0)*.8,z1),(s*x,y1,z0)],r,m)
    for k in (.22,.8): tube([(-xt,y0+(y1-y0)*k,z1),(xt,y0+(y1-y0)*k,z1)],r,m)
    if cross: tube([(-xt,y0+(y1-y0)*.22,z1),(xt,y0+(y1-y0)*.8,z1)],r,m); tube([(xt,y0+(y1-y0)*.22,z1),(-xt,y0+(y1-y0)*.8,z1)],r,m)
def rivets(pts,r=.028):
    for p in pts: ball(p,r,steel(),(1,1,.6),8)
def plate(c,s,rot=(0,0,0),mat=None):
    o=box(c,s,mat or paint('#6d6a62',rust=1),.015,rot); return o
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
def setup(samples):
    S.render.engine='CYCLES'; S.cycles.device='CPU'; S.cycles.samples=samples; S.cycles.use_denoising=True; S.cycles.max_bounces=4; S.render.film_transparent=True; S.render.image_settings.file_format='PNG'; S.render.image_settings.color_mode='RGBA'
    S.view_settings.view_transform='AgX'; S.view_settings.look='AgX - Medium High Contrast'; w=bpy.data.worlds.new('w'); S.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.62,.68,.78,1); w.node_tree.nodes['Background'].inputs[1].default_value=.75
def top(w,l,path,ppu=100,samples=48):
    setup(samples); S.view_settings.exposure=.25
    light('k','SUN',4.6,rot=(28,-34,0),size=.12,col=(1,.95,.86)); c=bpy.data.cameras.new('c'); c.type='ORTHO'; c.ortho_scale=max(w,l); o=bpy.data.objects.new('c',c); S.collection.objects.link(o); o.location=(0,0,20); S.camera=o
    S.render.resolution_x=int(w*ppu); S.render.resolution_y=int(l*ppu); S.render.filepath=path; bpy.ops.render.render(write_still=True)
def portrait(l,path,h=1.0,samples=56,res=(640,480),az=-38):
    setup(samples); S.view_settings.exposure=.45
    for ob in list(S.collection.objects):
        if ob.type in('LIGHT','CAMERA'): bpy.data.objects.remove(ob)
    light('k','AREA',900*(l/6)**2,loc=(-5*l/6,-6*l/6,8*l/6),size=3,col=(1,.93,.82)); light('r','AREA',700*(l/6)**2,loc=(6*l/6,5*l/6,5*l/6),size=2.5,col=(1,.55,.25)); 
    me=bpy.data.meshes.new('gr'); me.from_pydata([(-60,-60,0),(60,-60,0),(60,60,0),(-60,60,0)],[],[(0,1,2,3)]); g=obj(me,flat('gr','#8a7a63',.95)); g.is_shadow_catcher=True
    c=bpy.data.cameras.new('c'); c.lens=58; o=bpy.data.objects.new('c',c); S.collection.objects.link(o); D=l*1.55+1.5; a=math.radians(az); p=Vector((math.sin(a)*D,-math.cos(a)*D,D*.36)); o.location=p; o.rotation_mode='QUATERNION'; o.rotation_quaternion=(Vector((0,-.05*l,h*.42))-p).to_track_quat('-Z','Y'); S.camera=o
    S.render.resolution_x,S.render.resolution_y=res; S.render.filepath=path; bpy.ops.render.render(write_still=True)
