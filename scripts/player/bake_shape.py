# blender --background --python bake_shape.py -- <칸 크기 mm> <저장할 폴더> : 부위마다 메시를 만들어 npz로 저장한다
import sys, os, time, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import shape, openvdb as vdb
h, out = float(sys.argv[-2]) / 1000, sys.argv[-1]
t = time.time(); r = {}
for name, (g, i0) in shape.groups(h).items():
    G = vdb.FloatGrid(1.0); G.copyFromArray(np.clip(g / h, -3, 3).astype(np.float32), ijk=tuple(int(i) for i in i0), tolerance=0)
    v, tri, q = G.convertToPolygons(isovalue=0, adaptivity=0)
    r[name + '_v'] = np.asarray(v) * h; r[name + '_q'] = np.asarray(q); r[name + '_t'] = np.asarray(tri)
    print('부위', name, len(v), round(time.time() - t, 1))
np.savez(out + '/parts.npz', **r)
