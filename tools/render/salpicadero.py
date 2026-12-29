"""Salpicadero de la ficha de vehículo y radio de la dirección de carrera, con esferas y pantallas vacías: los datos van encima en HTML.
100 px de diseño = 1 unidad. Uso: python3 salpicadero.py <chapa.jpg de Poly Haven green_metal_rust> [muestras]"""
import bpy, math, sys, os, warnings
warnings.filterwarnings("ignore",category=DeprecationWarning)
CHAPA=os.path.abspath(sys.argv[1]);N=int(sys.argv[2]) if len(sys.argv)>2 else 96
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),"out");os.makedirs(OUT,exist_ok=True)
def nueva(w,h,k):
    bpy.ops.wm.read_factory_settings(use_empty=True);s=bpy.context.scene
    s.render.engine="CYCLES";s.cycles.samples=N;s.cycles.use_denoising=True;s.cycles.max_bounces=6
    s.render.resolution_x=int(w*k);s.render.resolution_y=int(h*k);s.render.film_transparent=True
    s.view_settings.view_transform="AgX";s.view_settings.look="AgX - Medium High Contrast"
    s.render.image_settings.file_format="PNG";s.render.image_settings.color_mode="RGBA"
    c=bpy.data.objects.new("cam",bpy.data.cameras.new("cam"));s.collection.objects.link(c);s.camera=c
    return s,c
def mat(n,col=(.8,.8,.8),metal=0,rough=.5,chapa=False,bump=0,emit=None,cuero=False):
    m=bpy.data.materials.new(n);m.use_nodes=True;t=m.node_tree;b=t.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value=(*col,1);b.inputs["Metallic"].default_value=metal;b.inputs["Roughness"].default_value=rough
    if emit:b.inputs["Emission Color"].default_value=(*emit,1);b.inputs["Emission Strength"].default_value=1
    if chapa:
        g=t.nodes.new("ShaderNodeNewGeometry");mp=t.nodes.new("ShaderNodeMapping");mp.inputs["Scale"].default_value=(.17,.17,.17);mp.inputs["Location"].default_value=(.12,.3,0)
        i=t.nodes.new("ShaderNodeTexImage");i.image=bpy.data.images.load(CHAPA,check_existing=True)
        t.links.new(g.outputs["Position"],mp.inputs[0]);t.links.new(mp.outputs[0],i.inputs[0])
        bw=t.nodes.new("ShaderNodeRGBToBW");t.links.new(i.outputs[0],bw.inputs[0])
        r=t.nodes.new("ShaderNodeValToRGB");e=r.color_ramp.elements;e[0].position=.02;e[0].color=(.05,.035,.025,1);e[1].position=.085;e[1].color=(*col,1)
        x=e.new(.2);x.color=(min(1,col[0]*1.25),min(1,col[1]*1.25),min(1,col[2]*1.2),1)
        t.links.new(bw.outputs[0],r.inputs[0]);t.links.new(r.outputs[0],b.inputs["Base Color"])
        bp=t.nodes.new("ShaderNodeBump");bp.inputs["Strength"].default_value=.55;bp.inputs["Distance"].default_value=.03
        t.links.new(bw.outputs[0],bp.inputs["Height"]);t.links.new(bp.outputs[0],b.inputs["Normal"])
        b.inputs["Coat Weight"].default_value=.5;b.inputs["Coat Roughness"].default_value=.25
    if cuero:
        v=t.nodes.new("ShaderNodeTexVoronoi");v.inputs["Scale"].default_value=26;g=t.nodes.new("ShaderNodeNewGeometry");t.links.new(g.outputs["Position"],v.inputs[0])
        bp=t.nodes.new("ShaderNodeBump");bp.inputs["Strength"].default_value=.5;bp.inputs["Distance"].default_value=.012;bp.invert=True
        t.links.new(v.outputs[0],bp.inputs["Height"]);t.links.new(bp.outputs[0],b.inputs["Normal"])
    return m
def obj(n,verts,faces,m,suave=True):
    me=bpy.data.meshes.new(n);me.from_pydata(verts,[],faces);me.materials.append(m);o=bpy.data.objects.new(n,me);bpy.context.collection.objects.link(o)
    if suave:
        for p in me.polygons:p.use_smooth=True
    return o
def torno(x,y,z,perfil,m,seg=128,n="t"):
    v=[(x+r*math.cos(2*math.pi*k/seg),y+r*math.sin(2*math.pi*k/seg),z+h) for r,h in perfil for k in range(seg)]
    f=[(i*seg+k,i*seg+(k+1)%seg,(i+1)*seg+(k+1)%seg,(i+1)*seg+k) for i in range(len(perfil)-1) for k in range(seg)]
    return obj(n,v,[q[::-1] for q in f],m)
def curva(pts,m,grosor=0,relleno=False,ext=0,bis=0,cerrada=True,n="c"):
    c=bpy.data.curves.new(n,"CURVE");c.dimensions="2D" if relleno else "3D";s=c.splines.new("POLY");s.points.add(len(pts)-1)
    for p,q in zip(s.points,pts):p.co=(q[0],q[1],q[2] if len(q)>2 else 0,1)
    s.use_cyclic_u=cerrada
    if relleno:c.fill_mode="BOTH";c.extrude=ext;c.bevel_depth=bis;c.bevel_resolution=4
    else:c.bevel_depth=grosor;c.bevel_resolution=8;c.use_fill_caps=True
    c.materials.append(m);o=bpy.data.objects.new(n,c);bpy.context.collection.objects.link(o);return o
def redondo(x0,y0,x1,y1,r,s=12):
    p=[]
    for cx,cy,a in((x1-r,y1-r,0),(x0+r,y1-r,90),(x0+r,y0+r,180),(x1-r,y0+r,270)):
        p+=[(cx+r*math.cos(math.radians(a+90*k/s)),cy+r*math.sin(math.radians(a+90*k/s))) for k in range(s+1)]
    return p
def luz(x,y,z,tam,w,col,al):
    from mathutils import Vector
    l=bpy.data.lights.new("l","AREA");l.shape="DISK";l.size=tam;l.energy=w;l.color=col;o=bpy.data.objects.new("l",l);o.location=(x,y,z);o.rotation_euler=(Vector(al)-Vector((x,y,z))).to_track_quat("-Z","Y").to_euler();bpy.context.collection.objects.link(o)
def mundo(s,f=.75):
    w=bpy.data.worlds.new("w");s.world=w;w.use_nodes=True;t=w.node_tree;g=t.nodes.new("ShaderNodeTexCoord");sp=t.nodes.new("ShaderNodeSeparateXYZ");r=t.nodes.new("ShaderNodeValToRGB");m=t.nodes.new("ShaderNodeMapRange");m.inputs[1].default_value=-1
    t.links.new(g.outputs["Generated"],sp.inputs[0]);t.links.new(sp.outputs["Y"],m.inputs[0]);t.links.new(m.outputs[0],r.inputs[0]);t.links.new(r.outputs[0],t.nodes["Background"].inputs[0])
    e=r.color_ramp.elements;e[0].position=0;e[0].color=(.12,.06,.03,1);e[1].position=1;e[1].color=(1,.93,.8,1)
    for p,c in((.44,(.38,.2,.1,1)),(.5,(.015,.012,.01,1)),(.56,(.9,.5,.22,1)),(.7,(.55,.5,.45,1))):x=e.new(p);x.color=c
    t.nodes["Background"].inputs[1].default_value=f
def tornillo(x,y,z,r,cr,neg,a):
    torno(x,y,z,[(r*1.25,0),(r*1.2,.012),(r,.02),(r*.95,.045),(r*.7,.062),(.0001,.068)],cr,48)
    d=(math.cos(a)*r*.78,math.sin(a)*r*.78);q=(-math.sin(a)*r*.13,math.cos(a)*r*.13)
    obj("ran",[(x+d[0]+q[0],y+d[1]+q[1],z+.07),(x-d[0]+q[0],y-d[1]+q[1],z+.07),(x-d[0]-q[0],y-d[1]-q[1],z+.07),(x+d[0]-q[0],y+d[1]-q[1],z+.07)],[(0,1,2,3)],neg,False)
def reloj(x,y,z,R,cr,neg,esf):
    torno(x,y,z,[(R*1.09,0),(R*1.085,.07),(R*1.05,.13),(R*1.0,.15),(R*.955,.13),(R*.935,.08),(R*.93,.02)],cr)
    torno(x,y,z,[(R*.94,.05),(R*.905,.018),(R*.89,.012)],neg);torno(x,y,z,[(R*.9,.014),(.0001,.014)],esf)
def materiales():
    return dict(cr=mat("cromo",(.78,.76,.72),1,.13),neg=mat("negro",(.006,.005,.004),0,.35),esf=mat("esfera",(.012,.010,.008),0,.6),cu=mat("cuero",(.035,.022,.015),0,.5,cuero=True),hilo=mat("hilo",(.62,.42,.2),0,.8),pin=mat("pintura",(.60,.60,.60),0,.42,chapa=True),tubo=mat("tubo",(.05,.045,.04),.6,.4))
def contorno():
    p=[(-.3,-4.4),(7.5,-4.4),(7.5,-1.72)]
    p+=[(4.98,-1.60)]
    c=(3.6,-2.36);R=1.36;a0=math.degrees(math.atan2(-1.6-c[1],4.98-c[0]))
    p+=[(c[0]+R*math.cos(math.radians(a))*(1.0),c[1]+R*math.sin(math.radians(a))*.985) for a in [a0+8+(180-2*a0-16)*k/40 for k in range(41)]]
    p+=[(2.22,-1.60),(-.3,-1.72)];return p
def salpicadero():
    s,c=nueva(7.2,4,200);c.data.type="ORTHO";c.data.ortho_scale=7.2;c.location=(3.6,-2,10);mundo(s);M=materiales()
    P=contorno();curva(P,M["pin"],relleno=True,ext=.05,bis=.05,n="panel")
    alto=P[2:-1]+[P[-1]];rollo=[(x,y+.03,.13) for x,y in alto];o=curva(rollo,M["cu"],grosor=.105,cerrada=False)
    # costura del rollo
    lon=0;prev=rollo[0]
    pts=[]
    for a,b in zip(rollo,rollo[1:]):
        d=math.dist(a[:2],b[:2]);t=(.11-lon%.11)%.11
        while t<d:pts.append((a[0]+(b[0]-a[0])*t/d,a[1]+(b[1]-a[1])*t/d,math.atan2(b[1]-a[1],b[0]-a[0])));t+=.11
        lon+=d
    for x,y,a in pts:
        nx,ny=-math.sin(a),math.cos(a);u=-.055 if ny<0 else -.055;x+=nx*-.05*(1 if ny<0 else -1)*-1;y-=.05
        curva([(x-math.cos(a)*.033,y-math.sin(a)*.033,.222),(x+math.cos(a)*.033,y+math.sin(a)*.033,.222)],M["hilo"],grosor=.011,cerrada=False)
    z=.1
    for x,y,R in((1.4,-2.62,.9),(3.6,-2.36,1.1),(5.8,-2.62,.9)):reloj(x,y,z,R,M["cr"],M["neg"],M["esf"])
    for x in(2.36,4.84):torno(x,-1.83,z,[(.17,0),(.165,.04),(.14,.06),(.12,.05),(.115,0)],M["cr"],64);torno(x,-1.83,z,[(.118,.005),(.0001,.005)],M["neg"],64)
    for x,y,a in((.24,-2.02,.5),(6.96,-2.02,2.1),(.24,-3.78,1.2),(6.96,-3.78,2.8),(2.5,-3.38,.2),(4.7,-3.38,1.7)):tornillo(x,y,z,.075,M["cr"],M["neg"],a)
    # hueco de los contadores
    curva(redondo(1.06,-3.93,6.14,-3.49,.1),M["neg"],relleno=True,ext=.01,bis=0).location.z=.1
    curva([(x,y,.11) for x,y in redondo(1.06,-3.93,6.14,-3.49,.1)],M["cr"],grosor=.022)
    # jaula y espejo
    curva([(-.02,.1,.3),(-.02,-.3,.3),(.07,-1.7,.3)],M["tubo"],grosor=.13,cerrada=False);curva([(7.22,.1,.3),(7.22,-.3,.3),(7.13,-1.7,.3)],M["tubo"],grosor=.13,cerrada=False)
    curva([(-.3,.03,.32),(7.5,.03,.32)],M["tubo"],grosor=.12,cerrada=False)
    curva([(5.72,-.02,.3),(5.72,-.72,.3)],M["cr"],grosor=.05,cerrada=False)
    E=redondo(4.72,-1.47,6.76,-.62,.17);curva(E,M["neg"],relleno=True,ext=.03,bis=.03).location.z=.42;curva([(x,y,.46) for x,y in E],M["cr"],grosor=.055)
    luz(1.2,2.2,6,3,420,(1,.93,.82),(3,-2.4,0));luz(8.5,-3,4,2.5,90,(1,.55,.25),(4,-2.5,0))
    s.render.filepath=f"{OUT}/salpicadero.png";bpy.ops.render.render(write_still=True)
    # máscara: solo la chapa pintada, para teñirla del color de la escudería
    blanco=bpy.data.materials.new("b");blanco.use_nodes=True;blanco.node_tree.nodes.clear();e=blanco.node_tree.nodes.new("ShaderNodeEmission");o=blanco.node_tree.nodes.new("ShaderNodeOutputMaterial");blanco.node_tree.links.new(e.outputs[0],o.inputs[0])
    hold=bpy.data.materials.new("h");hold.use_nodes=True;hold.node_tree.nodes.clear();e=hold.node_tree.nodes.new("ShaderNodeHoldout");o=hold.node_tree.nodes.new("ShaderNodeOutputMaterial");hold.node_tree.links.new(e.outputs[0],o.inputs[0])
    for q in bpy.context.scene.objects:
        if q.type in("MESH","CURVE"):q.data.materials.clear();q.data.materials.append(blanco if q.name.startswith("panel") else hold)
    s.cycles.samples=16;s.cycles.use_denoising=False;s.view_settings.view_transform="Standard";s.view_settings.look="None";s.render.filepath=f"{OUT}/pintura.png";bpy.ops.render.render(write_still=True)
def paisaje():
    import random
    s,c=nueva(7.2,1.9,200);s.render.film_transparent=False;c.data.type="PERSP";c.data.lens=26;c.location=(0,0,1.5);c.rotation_euler=(math.radians(90.6),0,0);c.data.clip_end=5000;c.data.shift_y=.023
    s.view_settings.look="AgX - Punchy"
    def tierra(n,col,col2,esc,bump):
        m=mat(n,col,0,.95);t=m.node_tree;b=t.nodes["Principled BSDF"];g=t.nodes.new("ShaderNodeNewGeometry");no=t.nodes.new("ShaderNodeTexNoise");no.inputs["Scale"].default_value=esc;no.inputs["Detail"].default_value=10
        t.links.new(g.outputs["Position"],no.inputs["Vector"]);r=t.nodes.new("ShaderNodeValToRGB");e=r.color_ramp.elements;e[0].position=.35;e[0].color=(*col,1);e[1].position=.65;e[1].color=(*col2,1);t.links.new(no.outputs[0],r.inputs[0])
        bp=t.nodes.new("ShaderNodeBump");bp.inputs["Strength"].default_value=bump;bp.inputs["Distance"].default_value=.3;t.links.new(no.outputs[0],bp.inputs["Height"]);t.links.new(bp.outputs[0],b.inputs["Normal"]);t.links.new(r.outputs[0],b.inputs["Base Color"])
        # calima: se funde con el cielo según la distancia a la cámara
        cd=t.nodes.new("ShaderNodeCameraData");mr=t.nodes.new("ShaderNodeMapRange");mr.inputs[1].default_value=20;mr.inputs[2].default_value=1500;mr.inputs[4].default_value=.8;em=t.nodes.new("ShaderNodeEmission");em.inputs[0].default_value=(1,.42,.13,1);em.inputs[1].default_value=.9;mx=t.nodes.new("ShaderNodeMixShader")
        t.links.new(cd.outputs["View Distance"],mr.inputs[0]);t.links.new(mr.outputs[0],mx.inputs[0]);t.links.new(b.outputs[0],mx.inputs[1]);t.links.new(em.outputs[0],mx.inputs[2]);t.links.new(mx.outputs[0],t.nodes["Material Output"].inputs[0]);return m
    ar=tierra("arena",(.32,.13,.05),(.5,.24,.1),.35,.5);asf=tierra("asfalto",(.028,.022,.02),(.05,.042,.036),2,.3);ro=tierra("roca",(.17,.055,.025),(.36,.13,.055),.05,1);am=mat("raya",(.75,.42,.05),0,.8);bl=mat("borde",(.6,.55,.45),0,.8)
    L=4000;obj("suelo",[(-L,-10,0),(L,-10,0),(L,L,0),(-L,L,0)],[(0,1,2,3)],ar);W=5.2
    obj("via",[(-W,-10,.02),(W,-10,.02),(W,L,.02),(-W,L,.02)],[(0,1,2,3)],asf)
    for x in(-W+.4,W-.4):obj("b",[(x-.09,-10,.03),(x+.09,-10,.03),(x+.09,L,.03),(x-.09,L,.03)],[(0,1,2,3)],bl)
    for k in range(70):y=6+k*11;obj("r",[(-.1,y,.03),(.1,y,.03),(.1,y+4.5,.03),(-.1,y+4.5,.03)],[(0,1,2,3)],am)
    random.seed(9)
    def mesa(x,y,r,h):
        seg=70;v=[];f=[];an=[(1.7,0),(1.35,.28),(1.12,.5),(1.0,.55),(.95,.96),(.88,1),(.0,1)];ph=[random.random()*9 for _ in range(6)]
        for i,(q,hh) in enumerate(an):
            for k in range(seg):
                a=2*math.pi*k/seg;d=1+.13*math.sin(3*a+ph[0])+.09*math.sin(7*a+ph[1])+.05*math.sin(17*a+ph[2])*(1 if 1<i<6 else .4)+.03*math.sin(31*a+ph[3])
                v.append((x+r*q*d*math.cos(a),y+r*q*d*math.sin(a),h*hh*(1+.02*math.sin(5*a+ph[4]))))
        for i in range(len(an)-1):
            for k in range(seg):f.append((i*seg+k,i*seg+(k+1)%seg,(i+1)*seg+(k+1)%seg,(i+1)*seg+k))
        obj("m",v,f,ro,False)
    for q in((-330,620,70,95),(-560,900,120,150),(-260,1050,60,64),(250,1150,110,100),(420,760,60,130),(640,900,130,120),(-900,1300,200,150),(60,1800,150,85)):mesa(*q)
    for k in range(120):
        x=random.choice((-1,1))*(7+random.expovariate(1/22));y=6+random.random()*170;r=.12+random.random()**3*.9
        o=bpy.data.objects.new("p",None);bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2,radius=r,location=(x,y,r*.3));q=bpy.context.object;q.scale=(1,.8+random.random()*.5,.6);q.data.materials.append(ro)
        for vv in q.data.vertices:vv.co*=1+random.uniform(-.16,.16)
    for k in range(26):  # postes de la línea
        y=14+k*26;x=8.6
        bpy.ops.mesh.primitive_cylinder_add(radius=.12,depth=7.5,location=(x,y,3.75));bpy.context.object.data.materials.append(asf)
        bpy.ops.mesh.primitive_cube_add(size=1,location=(x,y,6.9));q=bpy.context.object;q.scale=(2.2,.14,.16);q.data.materials.append(asf)
    w=bpy.data.worlds.new("w");s.world=w;w.use_nodes=True;t=w.node_tree;g=t.nodes.new("ShaderNodeTexCoord");sp=t.nodes.new("ShaderNodeSeparateXYZ");r=t.nodes.new("ShaderNodeValToRGB");t.links.new(g.outputs["Generated"],sp.inputs[0]);t.links.new(sp.outputs["Z"],r.inputs[0]);t.links.new(r.outputs[0],t.nodes["Background"].inputs[0])
    e=r.color_ramp.elements;e[0].position=0;e[0].color=(1,.5,.16,1);e[1].position=.6;e[1].color=(.10,.14,.17,1)
    for p,cc in((.05,(1,.4,.1,1)),(.14,(.72,.24,.07,1)),(.3,(.32,.17,.1,1))):x=e.new(p);x.color=cc
    sol=bpy.data.materials.new("sol");sol.use_nodes=True;sol.node_tree.nodes.clear();em=sol.node_tree.nodes.new("ShaderNodeEmission");em.inputs[0].default_value=(1,.75,.36,1);em.inputs[1].default_value=7;ou=sol.node_tree.nodes.new("ShaderNodeOutputMaterial");sol.node_tree.links.new(em.outputs[0],ou.inputs[0])
    bpy.ops.mesh.primitive_uv_sphere_add(radius=95,location=(-310,2600,175),segments=64,ring_count=32);bpy.context.object.data.materials.append(sol)
    l=bpy.data.lights.new("s","SUN");l.energy=3.2;l.angle=.03;l.color=(1,.62,.32);o=bpy.data.objects.new("s",l);o.rotation_euler=(math.radians(74),0,math.radians(152));s.collection.objects.link(o)
    s.render.filepath=f"{OUT}/paisaje.png";bpy.ops.render.render(write_still=True)
def radio():
    s,c=nueva(5.2,1.0,200);c.data.type="ORTHO";c.data.ortho_scale=5.2;c.location=(2.6,-.5,10);mundo(s);M=materiales()
    curva(redondo(-.5,-1.3,5.7,.3,.1),mat("frente",(.03,.027,.024),.7,.38),relleno=True,ext=.05,bis=.03)
    P=redondo(.98,-.86,4.22,-.14,.07);curva(P,M["neg"],relleno=True,ext=.01).location.z=.09;curva([(x,y,.1) for x,y in P],M["cr"],grosor=.035)
    for x in(.5,4.7):
        torno(x,-.5,.08,[(.37,0),(.365,.03),(.33,.045),(.33,.0)],M["cr"]);torno(x,-.5,.08,[(.29,0),(.285,.2),(.265,.235),(.2,.245),(.0001,.235)],M["cr"])
        for k in range(36):
            a=2*math.pi*k/36;p=[(x+math.cos(a)*r,-.5+math.sin(a)*r) for r in(.287,.287)];curva([(p[0][0],p[0][1],.09),(p[1][0],p[1][1],.27)],M["neg"],grosor=.007,cerrada=False)
        a=2.2 if x<1 else 1.1;curva([(x+math.cos(a)*.1,-.5+math.sin(a)*.1,.325),(x+math.cos(a)*.24,-.5+math.sin(a)*.24,.325)],mat("marca",(.8,.25,.05),0,.5),grosor=.014,cerrada=False)
    luz(1,2.2,6,3,420,(1,.93,.82),(2.6,-.5,0));luz(7,-3,4,2.5,60,(1,.55,.25),(3,-.5,0))
    s.render.filepath=f"{OUT}/radio.png";bpy.ops.render.render(write_still=True)
def suelto():
    s,c=nueva(.24,.24,200);c.data.type="ORTHO";c.data.ortho_scale=.24;c.location=(0,0,10);mundo(s);M=materiales();tornillo(0,0,0,.075,M["cr"],M["neg"],.7);luz(-1,2,5,2,260,(1,.95,.86),(0,0,0));s.render.filepath=f"{OUT}/tornillo.png";bpy.ops.render.render(write_still=True)
for f in (sys.argv[3].split(",") if len(sys.argv)>3 else("salpicadero","paisaje","radio","suelto")):globals()[f]()
