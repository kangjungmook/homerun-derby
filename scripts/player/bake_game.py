# 자세한 모양(parts.npz)을 게임에 넣을 가벼운 메시와 그림으로 바꾼다
# blender --background --python bake_game.py -- <작업 폴더> <그림 크기> : game.npz, normal.png, ao.png, game.blend
import bpy, bmesh, sys, os, time, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import shape
W, SIZE = sys.argv[-2], int(sys.argv[-1]); T0 = time.time()
log = lambda *a: print('굽기', *a, round(time.time() - T0, 1))
BODY = {'shirt': 3000, 'pants': 2700, 'head': 2050, 'arm': 1100, 'hand': 2000, 'belt': 420, 'buckle': 40, 'sock': 640, 'shoe': 800, 'sole': 360}
GEAR = {'guard': 420, 'helmet': 1700}
DENSE = {'head': 1.5, 'hand': 1.15, 'sole': .5, 'buckle': 1.2, 'helmet': .9} # 그림에서 차지하는 크기
BUD = {**BODY, **GEAR}
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.preferences.addon_enable(module='cycles')
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 24
d = np.load(W + '/parts.npz')
# 다른 부위 속에 묻힌 면은 버린다
F = shape.groups(.008); h = .008
def inside(name, v):
    out = np.zeros(len(v), bool)
    for o, (g, i0) in F.items():
        if o == name or o in ('helmet', 'buckle') or (name == 'helmet') or (name in BODY and o == 'guard'): continue
        i = np.round(v / h).astype(int) - i0; ok = ((i >= 0) & (i < g.shape)).all(1)
        out[ok] |= g[tuple(i[ok].T)] < -.011
    return out
def obj(name, me): o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); return o
def pick(*os_, active):
    bpy.ops.object.select_all(action='DESELECT')
    for o in os_: o.select_set(True)
    bpy.context.view_layer.objects.active = active
highs, lows = [], []
AWAY = 4. # 보호대와 헬멧을 옮겨 두는 거리
for k, (name, budget) in enumerate(BUD.items()):
    v = d[name + '_v']; me = bpy.data.meshes.new(name)
    me.from_pydata((v[:, [0, 2, 1]] * [1, -1, 1]).tolist(), [], d[name + '_q'].astype(int).tolist() + d[name + '_t'].astype(int).tolist())
    b = bmesh.new(); b.from_mesh(me)
    if b.calc_volume(signed=True) < 0: bmesh.ops.reverse_faces(b, faces=b.faces)
    gone = inside(name, v); b.verts.ensure_lookup_table()
    bmesh.ops.delete(b, geom=[f for f in b.faces if all(gone[q.index] for q in f.verts)], context='FACES')
    if name in GEAR: bmesh.ops.translate(b, verts=b.verts, vec=(AWAY * (1 + (name == 'helmet')), 0, 0))
    b.to_mesh(me); b.free(); me.shade_smooth()
    o = obj('hi_' + name, me); m = o.modifiers.new('s', 'SMOOTH'); m.factor = .5; m.iterations = 2
    pick(o, active=o); bpy.ops.object.modifier_apply(modifier='s'); highs.append(o)
    l = obj('lo_' + name, me.copy()); tris = sum(len(p.vertices) - 2 for p in l.data.polygons)
    m = l.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, budget / tris); m.use_collapse_triangulate = True
    pick(l, active=l); bpy.ops.object.modifier_apply(modifier='d')
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=1.25, island_margin=0, area_weight=.6, correct_aspect=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    a = l.data.attributes.new('part', 'INT', 'FACE'); a.data.foreach_set('value', [k] * len(l.data.polygons)); lows.append(l)
pick(*lows, active=lows[0]); bpy.ops.object.join(); low = lows[0]; low.name = 'low'
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale()
bpy.ops.object.mode_set(mode='OBJECT')
part = np.empty(len(low.data.polygons), int); low.data.attributes['part'].data.foreach_get('value', part)
lp = np.repeat(part, 3); uv = np.empty(len(low.data.loops) * 2); low.data.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
uv *= np.array([DENSE.get(n, 1) for n in BUD])[lp][:, None]; low.data.uv_layers.active.data.foreach_set('uv', uv.ravel())
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT')
bpy.ops.uv.pack_islands(margin=.0035, rotate=True, scale=True, shape_method='CONVEX'); bpy.ops.object.mode_set(mode='OBJECT')
log('가벼운 메시', len(low.data.vertices), '정점', len(low.data.polygons), '삼각형')
pick(*highs, active=highs[0]); bpy.ops.object.join(); high = highs[0]
low.data.shade_smooth(); low.data.materials.clear()
mat = bpy.data.materials.new('low'); mat.use_nodes = True; low.data.materials.append(mat); hm = bpy.data.materials.new('hi'); hm.use_nodes = True; high.data.materials.clear(); high.data.materials.append(hm)
nt = mat.node_tree; tn = nt.nodes.new('ShaderNodeTexImage'); nt.nodes.active = tn
sc.render.bake.use_selected_to_active = True; sc.render.bake.cage_extrusion = .007; sc.render.bake.max_ray_distance = .016; sc.render.bake.margin = 6
sc.world = bpy.data.worlds.new('w'); sc.world.light_settings.distance = .22
for kind in ('NORMAL', 'AO'):
    im = bpy.data.images.new(kind, SIZE, SIZE, float_buffer=False, is_data=True); tn.image = im
    pick(high, low, active=low); bpy.ops.object.bake(type=kind)
    im.filepath_raw = f'{W}/{kind.lower()}.png'; im.file_format = 'PNG'; im.save(); log(kind)
me = low.data; me.calc_loop_triangles()
n = len(me.vertices); co = np.empty(n*3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)[:, [0, 2, 1]] * [1, 1, -1]
nl = len(me.loops); no = np.empty(nl*3); me.corner_normals.foreach_get('vector', no); no = no.reshape(-1, 3)[:, [0, 2, 1]] * [1, 1, -1]
li = np.empty(nl, int); me.loops.foreach_get('vertex_index', li); uv = np.empty(nl*2); me.uv_layers.active.data.foreach_get('uv', uv)
part = np.empty(len(me.polygons), int); me.attributes['part'].data.foreach_get('value', part)
tri = li.reshape(-1, 3)
for k, name in enumerate(BUD):
    if name in GEAR: co[np.unique(tri[part == k]), 0] -= AWAY * (1 + (name == 'helmet'))
np.savez(W + '/game.npz', co=co, no=no, li=li, uv=uv.reshape(-1, 2), part=part, names=np.array(list(BUD)))
high.hide_viewport = high.hide_render = True
bpy.ops.wm.save_as_mainfile(filepath=W + '/game.blend'); log('끝')
