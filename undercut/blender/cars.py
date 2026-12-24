"""Models both Undercut cars and exports them to undercut/web/models/*.glb.

    blender -b -P undercut/blender/cars.py            (or: pip install bpy; python undercut/blender/cars.py)
    ... cars.py -- preview /some/folder               also renders a picture of each car

Metres. The front of a car points to -Y in Blender, which is +Z in the game. The origin is the car's
centre of mass, on the ground. Objects are named so the game can move or remove them
(each also has a light copy called *_far, for distant cars): body, glass, front, rear, wheel_FL, wheel_FR, wheel_RL, wheel_RR. Materials are named; undercut/web/cars.js colours them, and
draws the livery, lights and grille on the paint.
"""
import bpy, bmesh, math, os, sys
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'web', 'models')
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []

MATS = {  # colour, metallic, roughness: only for previews, the game has its own
    'paint': ((.02, .16, .62), .3, .25), 'accent': ((.95, .95, .92), .1, .3), 'carbon': ((.012, .012, .014), .3, .45),
    'black': ((.004, .004, .004), 0, .8), 'glass': ((.01, .012, .016), .2, .06), 'tyre': ((.012, .012, .012), 0, .85),
    'band': ((.9, .05, .04), 0, .6), 'rim': ((.10, .10, .11), .9, .3), 'metal': ((.5, .5, .52), 1, .3),
    'white': ((1, .97, .9), 0, .3), 'red': ((1, .02, .01), 0, .3), 'helmet': ((.95, .8, .05), .1, .2),
}

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for n, (c, m, r) in MATS.items():
        mat = bpy.data.materials.new(n); mat.use_nodes = True
        b = mat.node_tree.nodes['Principled BSDF']
        b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Metallic'].default_value = m; b.inputs['Roughness'].default_value = r

def obj(name, verts, faces, mat, smooth=True, bevel=0, mats=None):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in verts], [], faces); me.update()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    for m in ([mat] if mats is None else mats): me.materials.append(bpy.data.materials[m])
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    if bevel:
        b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = 2; b.limit_method = 'ANGLE'; apply(o)
    for p in o.data.polygons: p.use_smooth = smooth
    return o

def apply(o):
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    for m in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
    o.select_set(False)

def mirror(o):
    """a copy on the other side of the car"""
    me = o.data.copy()
    for v in me.vertices: v.co.x = -v.co.x
    me.flip_normals(); c = bpy.data.objects.new(o.name + '_m', me); bpy.context.collection.objects.link(c); return c

def cr(a, b, c, d, t):
    return .5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)

def curve(rows, y):
    """smooth interpolation of rows [y, v1, v2, ...] at y"""
    if y <= rows[0][0]: return rows[0][1:]
    if y >= rows[-1][0]: return rows[-1][1:]
    i = next(k for k in range(len(rows) - 1) if rows[k + 1][0] >= y)
    t = (y - rows[i][0]) / (rows[i + 1][0] - rows[i][0]); g = lambda k: rows[max(0, min(len(rows) - 1, k))]
    lo = lambda j: min(rows[i][j], rows[i + 1][j]); hi = lambda j: max(rows[i][j], rows[i + 1][j])
    return [max(lo(j), min(hi(j), cr(g(i - 1)[j], g(i)[j], g(i + 1)[j], g(i + 2)[j], t))) for j in range(1, len(rows[0]))]

def loft(name, rows, mat, n=28, steps=36, mats=None):
    """rows: [y, centre x, half width, z bottom, z top, squareness]"""
    y0, y1 = rows[0][0], rows[-1][0]; V, F = [], []
    for s in range(steps + 1):
        y = y0 + (y1 - y0) * s / steps; cx, w, zb, zt, sq = curve(rows, y)
        for k in range(n):
            a = 2 * math.pi * k / n; c, si = math.cos(a), math.sin(a)
            V.append((cx + w * math.copysign(abs(c) ** (2 / sq), c), y, (zb + zt) / 2 + (zt - zb) / 2 * math.copysign(abs(si) ** (2 / sq), si)))
    for s in range(steps):
        for k in range(n): F.append((s * n + k, s * n + (k + 1) % n, (s + 1) * n + (k + 1) % n, (s + 1) * n + k))
    F.append(tuple(range(n))); F.append(tuple(range(steps * n, (steps + 1) * n)))
    return obj(name, V, F, mat, mats=mats)

def wing(name, x0, x1, chord, thick, place, mat, n=14, steps=12, camber=.09):
    """an aerofoil from x0 to x1; place(x, u) gives (leading edge y, z, angle, chord scale)"""
    prof = []
    for k in range(n + 1):
        u = (1 - math.cos(math.pi * k / n)) / 2; prof.append((u, .5 * thick * (1.48 * math.sqrt(u) - .63 * u - 1.75 * u * u + 1.4 * u ** 3 - .5 * u ** 4) * 2))
    ring = [(u, t) for u, t in prof] + [(u, -t) for u, t in reversed(prof[1:-1])]
    V, F, m = [], [], len(ring)
    for s in range(steps + 1):
        x = x0 + (x1 - x0) * s / steps; y, z, ang, sc = place(x)
        for u, t in ring:
            h = t - camber * 4 * u * (1 - u); c = chord * sc
            V.append((x, y + c * (u * math.cos(ang) - h * math.sin(ang)), z + c * (u * math.sin(ang) + h * math.cos(ang))))
    for s in range(steps):
        for k in range(m): F.append((s * m + k, s * m + (k + 1) % m, (s + 1) * m + (k + 1) % m, (s + 1) * m + k))
    F.append(tuple(range(m))); F.append(tuple(range(steps * m, (steps + 1) * m)))
    return obj(name, V, F, mat)

def plate(name, outline, axis, at, thick, mat, bevel=.004):
    """a flat plate: outline is 2D points; axis 'x' means points are (y, z), 'z' means (x, y)"""
    n = len(outline); V = []
    for d in (-thick / 2, thick / 2):
        for a, b in outline: V.append((at + d, a, b) if axis == 'x' else (a, b, at + d) if axis == 'z' else (a, at + d, b))
    F = [tuple(range(n)), tuple(range(n, 2 * n))] + [(k, (k + 1) % n, n + (k + 1) % n, n + k) for k in range(n)]
    return obj(name, V, F, mat, smooth=False, bevel=bevel)

def tube(name, pts, r, mat, n=8, flat=1, sub=6):
    """a pipe through points, squashed to `flat` of its height"""
    P = [Vector(p) for p in pts]; path = []
    if len(P) == 2: path = P
    else:
        g = lambda k: P[max(0, min(len(P) - 1, k))]
        for i in range(len(P) - 1):
            for s in range(sub): path.append(Vector([cr(g(i - 1)[a], g(i)[a], g(i + 1)[a], g(i + 2)[a], s / sub) for a in range(3)]))
        path.append(P[-1])
    V, F = [], []
    for i, p in enumerate(path):
        d = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized(); up = Vector((0, 0, 1)) if abs(d.z) < .95 else Vector((0, 1, 0))
        s = d.cross(up).normalized(); u = s.cross(d)
        for k in range(n): a = 2 * math.pi * k / n; V.append(p + s * r * math.cos(a) + u * r * flat * math.sin(a))
    for i in range(len(path) - 1):
        for k in range(n): F.append((i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k))
    F.append(tuple(range(n))); F.append(tuple(range((len(path) - 1) * n, len(path) * n)))
    return obj(name, V, F, mat)

def box(name, c, s, mat, bevel=.01):
    x, y, z = c; a, b, d = s[0] / 2, s[1] / 2, s[2] / 2
    return obj(name, [(x + i * a, y + j * b, z + k * d) for i in (-1, 1) for j in (-1, 1) for k in (-1, 1)], [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], mat, smooth=False, bevel=bevel)

def ball(name, c, r, mat, seg=20, rings=12, face_mat=None, mats=None):
    V, F = [], []
    for i in range(rings + 1):
        for k in range(seg):
            t, a = math.pi * i / rings, 2 * math.pi * k / seg
            V.append((c[0] + r[0] * math.sin(t) * math.cos(a), c[1] + r[1] * math.sin(t) * math.sin(a), c[2] + r[2] * math.cos(t)))
    for i in range(rings):
        for k in range(seg): F.append((i * seg + k, i * seg + (k + 1) % seg, (i + 1) * seg + (k + 1) % seg, (i + 1) * seg + k))
    o = obj(name, V, F, mat, mats=mats)
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bm.to_mesh(o.data); bm.free()
    if face_mat:
        for p in o.data.polygons: p.material_index = face_mat(p.center)
    return o

def cut(o, cutter):
    b = o.modifiers.new('c', 'BOOLEAN'); b.object = cutter; b.operation = 'DIFFERENCE'; b.solver = 'EXACT'; apply(o); bpy.data.objects.remove(cutter)

def spin(name, prof, seg=44, mats=None):
    """revolve [(x, r, material index for the strip up to the next point)] around the x axis, centred on the origin"""
    V, F, I, n = [], [], [], len(prof)
    for x, r, _ in prof:
        for k in range(seg): a = 2 * math.pi * k / seg; V.append((x, r * math.cos(a), r * math.sin(a)))
    for i in range(n - 1):
        for k in range(seg): F.append((i * seg + k, i * seg + (k + 1) % seg, (i + 1) * seg + (k + 1) % seg, (i + 1) * seg + k)); I.append(prof[i][2])
    o = obj(name, V, F, None, mats=mats)
    for p, i in zip(o.data.polygons, I): p.material_index = i
    return o

def wheel(name, r, w, rim, cover, spokes=0):
    """outside face at +x. The coloured band shows which tyre is fitted."""
    h = w / 2; s = r - rim; prof = [
        (-h * .80, rim * .96, 0), (-h * .98, rim + s * .35, 0), (-h, rim + s * .62, 0), (-h * .90, r - .022, 0), (-h * .74, r - .004, 0), (-h * .4, r, 0),
        (h * .4, r, 0), (h * .74, r - .004, 0), (h * .90, r - .022, 0), (h, rim + s * .66, 1), (h * 1.004, rim + s * .40, 0), (h * .96, rim + s * .12, 2), (h * .90, rim * .97, 2), (h * .78, rim * .93, 2)]
    parts = []
    if cover:  # a flat aero disc, like the open-wheel car's
        prof += [(h * .80, rim * .84, 3), (h * .86, rim * .5, 3), (h * .84, rim * .24, 2), (h * .70, rim * .20, 2), (h * .70, .001, 2)]
        for k in range(10):
            a = 2 * math.pi * k / 10; c, si = math.cos(a), math.sin(a); r0, r1 = rim * .3, rim * .82; t = .008
            parts.append(obj('sp', [(h * (.85 if q == r0 else .815) + e, q * c - j * t * si, q * si + j * t * c) for q in (r0, r1) for j in (-1, 1) for e in (-.01, .008)], [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (1, 5, 7, 3)], 'metal', smooth=False))
    else:
        prof += [(h * .1, rim * .90, 3), (h * .1, rim * .2, 3), (h * .1, .001, 3)]
        for k in range(spokes):
            a = 2 * math.pi * k / spokes
            for off in (-.13, .13):
                b = a + off; p0 = (h * .62, .055 * math.cos(a), .055 * math.sin(a)); p1 = (h * .84, rim * .94 * math.cos(b), rim * .94 * math.sin(b))
                parts.append(tube('sp', [p0, ((p0[0] + p1[0]) / 2 + .005, (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2), p1], .013, 'rim', n=6, sub=2))
        disc = spin('disc', [(h * .20, rim * .72, 0), (h * .30, rim * .72, 0), (h * .30, rim * .38, 0)], 32, ['metal']); parts.append(disc)
        parts.append(spin('hub', [(h * .45, .075, 0), (h * .72, .07, 0), (h * .76, .045, 0), (h * .76, .001, 0)], 20, ['rim']))
    parts.append(spin('nut', [(h * .70, .035, 0), (h * .92, .032, 0), (h * .92, .001, 0)], 6, ['red']))
    return join(name, [spin('t', prof, mats=['tyre', 'band', 'rim', 'carbon'])] + parts)

def join(name, parts):
    bpy.ops.object.select_all(action='DESELECT')
    for p in parts: p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]; bpy.ops.object.join(); o = bpy.context.active_object; o.name = name; o.select_set(False); return o

def put(o, at, flip=False):
    if flip:
        c = mirror(o); c.location = at; return c
    c = o.copy(); c.data = o.data.copy(); bpy.context.collection.objects.link(c); c.location = at; return c

def wheels(front, rear, xf, xr, yf, yr):
    for n, w, x, y in (('F', front, xf, yf), ('R', rear, xr, yr)):
        r = max(v.co.z for v in w.data.vertices)
        put(w, (x, y, r)).name = 'wheel_%sL' % n; put(w, (-x, y, r), True).name = 'wheel_%sR' % n; bpy.data.objects.remove(w)

# ------------------------------------------------------------------ the open-wheel car
def formula():
    reset(); YF, YR = -1.85, 1.55; body = []
    tub = [  # y, centre, half width, bottom, top, squareness
        [-2.62, 0, .105, .20, .335, 2.6], [-2.2, 0, .15, .215, .455, 2.9], [-1.7, 0, .20, .20, .575, 3.2], [-1.15, 0, .255, .15, .655, 3.4],
        [-.7, 0, .33, .09, .675, 3.6], [-.2, 0, .385, .06, .665, 3.8], [.35, 0, .38, .06, .70, 3.6], [.9, 0, .27, .08, .60, 3], [1.6, 0, .15, .12, .46, 2.6], [1.98, 0, .09, .2, .38, 2.4]]
    t = loft('tub', tub, None, n=36, steps=70, mats=['paint', 'black'])
    cut(t, ball('cp', (0, -.10, .72), (.245, .50, .24), 'black', 24, 14)); body.append(t)
    body.append(loft('seat', [[-.6, 0, .20, .30, .50, 3], [-.1, 0, .26, .28, .50, 3], [.36, 0, .24, .30, .60, 3]], 'black', 20, 10))
    # engine cover, airbox and fin
    cover = [[.30, 0, .135, .55, .985, 2.3], [.38, 0, .165, .5, 1.0, 2.4], [.8, 0, .20, .3, .93, 2.3], [1.3, 0, .155, .25, .75, 2.2], [1.8, 0, .085, .24, .53, 2.1], [2.08, 0, .05, .27, .42, 2]]
    body.append(loft('cover', cover, 'paint', 28, 40))
    body.append(loft('intake', [[.285, 0, .098, .73, .955, 2.4], [.31, 0, .098, .73, .955, 2.4]], 'black', 24, 1))
    body.append(plate('fin', [(.75, .90), (1.15, .925), (1.93, .80), (1.96, .56), (1.75, .52), (1.2, .74)], 'x', 0, .012, 'accent', .003))
    # sidepods, swept in towards the gearbox
    pod = [[-.52, .545, .20, .30, .585, 4.2], [-.40, .555, .225, .25, .60, 4.2], [0, .545, .235, .17, .60, 3.8], [.5, .485, .215, .11, .54, 3.3], [1.0, .385, .175, .08, .43, 2.9], [1.5, .27, .12, .07, .31, 2.6], [1.8, .20, .07, .07, .24, 2.4]]
    p = loft('pod', pod, 'paint', 30, 46)
    inlet = loft('inlet', [[-.535, .545, .165, .335, .55, 4], [-.50, .545, .165, .335, .55, 4]], 'black', 24, 1)
    body += [p, mirror(p), inlet, mirror(inlet)]
    # floor
    fl = [(.0, -1.18), (.16, -1.16), (.34, -1.02), (.62, -.92), (.745, -.72), (.755, -.2), (.70, .3), (.755, .8), (.74, 1.12), (.50, 1.30), (.44, 1.75), (0, 1.78)]
    body.append(plate('floor', fl + [(-x, y) for x, y in reversed(fl[1:-1])], 'z', .055, .03, 'carbon'))
    for x in (.42, .56, .68):
        f = plate('fence', [(-1.0, .05), (-.92, .19), (-.62, .17), (-.4, .07)], 'x', x, .008, 'carbon', .002); body += [f, mirror(f)]
    e = plate('edge', [(-.62, .06), (-.5, .115), (.9, .115), (1.05, .06)], 'x', .752, .010, 'accent', .002); body += [e, mirror(e)]
    V = [(-.44, 1.55, .06), (.44, 1.55, .06), (.42, 2.02, .235), (-.42, 2.02, .235), (-.44, 1.55, .085), (.44, 1.55, .085), (.42, 2.02, .25), (-.42, 2.02, .25)]
    body.append(obj('diff', V, [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], 'carbon', smooth=False))
    for x in (0, .14, .28, .42):
        f = plate('dfin', [(1.6, .06), (2.02, .08), (2.02, .24), (1.6, .09)], 'x', x, .008, 'carbon', .002); body += [f] if x == 0 else [f, mirror(f)]
    # halo, driver, mirrors, camera
    body.append(tube('halo', [(.315, .30, .72), (.325, .05, .80), (.275, -.28, .845), (.15, -.50, .855), (0, -.565, .855), (-.15, -.50, .855), (-.275, -.28, .845), (-.325, .05, .80), (-.315, .30, .72)], .029, 'carbon', 12, .8, 8))
    body.append(tube('pillar', [(0, -.565, .85), (0, -.63, .76), (0, -.74, .645)], .019, 'carbon', 10, 1, 5))
    body.append(ball('helmet', (0, .02, .725), (.125, .15, .135), None, 28, 18, mats=['helmet', 'glass', 'accent'], face_mat=lambda c: 1 if c.y < -.045 and .695 < c.z < .775 else 2 if c.z > .80 else 0))
    body.append(loft('chest', [[-.12, 0, .16, .36, .56, 2.5], [.16, 0, .21, .36, .62, 2.5]], 'black', 18, 4))
    body.append(box('dash', (0, -.44, .60), (.25, .03, .12), 'black', .015)); body.append(box('screen', (0, -.424, .615), (.10, .012, .05), 'white', .003))
    for x in (-.07, .07): body.append(ball('glove', (x * 1.7, -.40, .605), (.032, .045, .04), 'accent', 10, 8))
    m = box('mir', (.52, -.47, .715), (.17, .04, .062), 'paint', .014); g = box('mirg', (.52, -.449, .715), (.15, .006, .046), 'metal', .002); s = tube('mst', [(.36, -.42, .62), (.47, -.45, .70)], .008, 'carbon', 6)
    for o in (m, g, s): body += [o, mirror(o)]
    body.append(box('tcam', (0, .42, 1.03), (.20, .09, .035), 'accent', .012)); body.append(box('tcs', (0, .43, 1.0), (.03, .07, .05), 'carbon', .004))
    body.append(tube('exh', [(0, 1.85, .47), (0, 2.12, .49)], .052, 'metal', 16)); body.append(tube('exh2', [(0, 2.10, .489), (0, 2.123, .4905)], .043, 'black', 16))
    body.append(box('crash', (0, 2.12, .32), (.10, .30, .12), 'carbon', .02)); body.append(box('rain', (0, 2.275, .32), (.085, .012, .10), 'red', .004))
    # suspension arms
    def arms(y, x0, x1, z0, z1, spread, push):
        for a in ((x0, y - spread, z1 + .03), (x0, y + spread, z1 + .03)): yield tube('arm', [a, (x1, y, z1)], .013, 'carbon', 8, .5)
        for a in ((x0, y - spread * 1.1, z0 + .02), (x0, y + spread * 1.1, z0 + .02)): yield tube('arm', [a, (x1, y, z0)], .014, 'carbon', 8, .5)
        yield tube('push', [(x0, y + push, z1 + .06 if push < 0 else z0), (x1, y, z0 + .02 if push < 0 else z1)], .012, 'carbon', 8)
        yield spin2(x1 - .05, y, .36)
    def spin2(x, y, z):
        o = spin('hubc', [(0, .001, 0), (0, .17, 0), (.14, .17, 0), (.14, .001, 0)], 20, ['carbon'])
        for v in o.data.vertices: v.co += Vector((x, y, z))
        return o
    for o in list(arms(YF, .17, .66, .24, .47, .24, -.02)) + list(arms(YR, .10, .60, .22, .46, .26, .12)): body += [o, mirror(o)]
    join('body', body)
    # front wing and nose: one part, it comes off together
    fr = [loft('nose', [[-2.98, 0, .035, .175, .225, 2.2], [-2.93, 0, .07, .165, .255, 2.4], [-2.62, 0, .105, .20, .335, 2.6]], 'paint', 24, 12)]
    for k, (dy, dz, ch, ang) in enumerate(((0, 0, .27, .05), (.20, .035, .17, .24), (.33, .085, .15, .40), (.44, .145, .13, .55))):
        def place(x, dy=dy, dz=dz, ang=ang, k=k):
            u = abs(x) / .93; return (-3.02 + dy + .20 * u ** 2, .085 + dz * (1 - .35 * u * u) + (.05 * max(0, 1 - u * 3.2) if k == 0 else .02 * u), ang * (1.05 - .45 * u), 1 - .22 * u)
        if k == 0: fr.append(wing('fw0', -.92, .92, ch, .11, place, 'carbon', steps=28))
        else: w = wing('fw%d' % k, .12, .92, ch, .10, place, 'paint' if k == 2 else 'accent' if k == 3 else 'carbon', steps=14); fr += [w, mirror(w)]
    ep = plate('fep', [(-2.93, .05), (-2.90, .20), (-2.72, .285), (-2.36, .30), (-2.32, .05)], 'x', .925, .014, 'paint', .004); fr += [ep, mirror(ep)]
    fp = plate('fft', [(.88, -2.9), (.99, -2.72), (.985, -2.33), (.88, -2.33)], 'z', .05, .012, 'carbon', .003); fr += [fp, mirror(fp)]
    join('front', fr)
    rw = [wing('rw1', -.485, .485, .36, .10, lambda x: (2.02, .845 - .035 * (1 - (x / .485) ** 2), .16, 1), 'carbon', steps=16), wing('rw2', -.485, .485, .22, .10, lambda x: (2.29, .925 - .02 * (1 - (x / .485) ** 2), .55, 1), 'accent', steps=16)]
    rw.append(wing('beam', -.43, .43, .17, .12, lambda x: (2.05, .47, .30, 1), 'carbon', steps=8))
    re = plate('rep', [(2.02, .36), (1.97, .50), (1.955, .68), (1.965, .84), (2.0, .93), (2.07, .98), (2.18, 1.005), (2.44, 1.03), (2.49, 1.01), (2.50, .93), (2.47, .76), (2.40, .58), (2.30, .43), (2.22, .36)], 'x', .49, .016, 'paint', .005); rw += [re, mirror(re)]
    py = tube('pyl', [(.055, 1.96, .40), (.055, 2.05, .62), (.055, 2.13, .82)], .014, 'carbon', 8); rw += [py, mirror(py)]
    join('rear', rw)
    wheels(wheel('wf', .36, .305, .235, True), wheel('wr', .36, .405, .235, True), .80, .765, YF, YR)

# ------------------------------------------------------------------ the GT car
def gt():
    reset(); YF, YR = -1.42, 1.28; body = []
    # y, half width, bottom, shoulder (top of the wings), centre line
    S = [[-2.30, .62, .22, .50, .50], [-2.24, .80, .15, .575, .575], [-2.05, .915, .12, .66, .635], [-1.75, .965, .12, .755, .69], [-1.42, .985, .12, .815, .745], [-1.05, .965, .12, .80, .80], [-.6, .935, .12, .80, .87],
         [0, .93, .12, .82, .88], [.5, .945, .12, .855, .885], [.95, .985, .12, .905, .885], [1.28, 1.0, .12, .925, .875], [1.7, .985, .14, .915, .86], [2.05, .94, .22, .90, .865], [2.19, .90, .30, .895, .875], [2.23, .86, .36, .86, .86]]
    NY, NT = 132, 22; V, F = [], []
    def sec(y):
        w, zb, zs, zc = curve(S, y); mid = zb + (zs - zb) * .55; waist = .985 - .03 * math.exp(-((y + .05) / .55) ** 2)
        P = [(0, zb), (w * .55, zb), (w * .90, zb + .005), (w * .985, zb + .07), (w * waist, zb + (mid - zb) * .55), (w, mid), (w * .985, zs - (zs - mid) * .32), (w * .90, zs - .012), (w * .76, zs + .004), (w * .52, zs * .45 + zc * .55), (w * .25, zc * .93 + zs * .07), (0, zc)]
        g = lambda k: P[max(0, min(len(P) - 1, k))]; out = []
        for j in range(NT + 1):
            q = j / NT * (len(P) - 1); i = min(int(q), len(P) - 2); t = q - i; out.append((cr(g(i - 1)[0], g(i)[0], g(i + 1)[0], g(i + 2)[0], t), cr(g(i - 1)[1], g(i)[1], g(i + 1)[1], g(i + 2)[1], t)))
        return out
    ys = [S[0][0] + (S[-1][0] - S[0][0]) * (.5 - .5 * math.cos(math.pi * (.06 + .88 * i / NY))) for i in range(NY + 1)]; ys[0], ys[-1] = S[0][0], S[-1][0]
    ring = 2 * NT
    for y in ys:
        P = sec(y); P[0] = (0, P[0][1]); P[-1] = (0, P[-1][1])
        V += [(x, y, z) for x, z in P] + [(-x, y, z) for x, z in reversed(P[1:-1])]
    for i in range(NY):
        for k in range(ring): F.append((i * ring + k, i * ring + (k + 1) % ring, (i + 1) * ring + (k + 1) % ring, (i + 1) * ring + k))
    F += [tuple(range(ring)), tuple(range(NY * ring, (NY + 1) * ring))]
    b = obj('shell', V, F, None, mats=['paint', 'black'])
    for y in (YF, YR):
        for s in (-1, 1):
            c = spin('cy', [(-.25, .001, 0), (-.25, .385, 0), (.25, .385, 0), (.25, .001, 0)], 40, ['black'])
            for v in c.data.vertices: v.co += Vector((s * .88, y, .345))
            cut(b, c)
    body.append(b)
    # cabin: dark glass, a painted roof and pillars
    C = [[-.86, .70, .80, .845], [-.70, .735, .80, .915], [-.35, .745, .80, 1.085], [-.05, .735, .80, 1.185], [.25, .72, .80, 1.215], [.6, .69, .80, 1.195], [1.0, .62, .80, 1.10], [1.4, .52, .80, .98], [1.78, .42, .80, .875]]
    CY, CT = 52, 14; V, F = [], []
    def csec(y):
        w, zb, zt = curve(C, y); h = max(zt - zb, .01); P = [(w * 1.02, zb), (w * .98, zb + h * .30), (w * .87, zb + h * .72), (w * .74, zb + h * .93), (w * .48, zb + h * .985), (0, zt)]; g = lambda k: P[max(0, min(5, k))]; o = []
        for j in range(CT + 1): q = j / CT * 5; i = min(int(q), 4); t = q - i; o.append((cr(g(i - 1)[0], g(i)[0], g(i + 1)[0], g(i + 2)[0], t), cr(g(i - 1)[1], g(i)[1], g(i + 1)[1], g(i + 2)[1], t)))
        o[-1] = (0, zt); return o
    m = 2 * CT + 1; cy = [C[0][0] + (C[-1][0] - C[0][0]) * i / CY for i in range(CY + 1)]
    for y in cy: P = csec(y); V += [(x, y, z) for x, z in P] + [(-x, y, z) for x, z in reversed(P[:-1])]
    for i in range(CY):
        for k in range(m - 1): F.append((i * m + k, i * m + k + 1, (i + 1) * m + k + 1, (i + 1) * m + k))
    glass = obj('glass', V, F, None, mats=['glass', 'paint', 'accent'])
    painted = []
    for p in glass.data.polygons:
        c = p.center; i = p.index // (m - 1); k = p.index % (m - 1); k = min(k, m - 2 - k); y = c.y
        roof = k >= CT - 6 and -.16 < y < .98; pillar = CT - 8 <= k < CT - 5 and y < .98 and y > -.80; back = k < CT - 5 and y > .92; bp = k < CT - 5 and .26 < y < .36
        if roof or pillar or back or bp: p.material_index = 2 if roof and k >= CT - 2 else 1; painted.append(p.index)
    # the painted faces belong to the body, so see-through glass stays its own part
    bpy.context.view_layer.objects.active = glass; glass.select_set(True); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='DESELECT'); bpy.ops.object.mode_set(mode='OBJECT')
    for p in glass.data.polygons: p.select = p.index in set(painted)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.separate(type='SELECTED'); bpy.ops.object.mode_set(mode='OBJECT')
    roof = [o for o in bpy.context.selected_objects if o is not glass][0]; bpy.ops.object.select_all(action='DESELECT'); body.append(roof)
    # inside: driver, wheel, roll cage
    body.append(loft('floorin', [[-.8, 0, .62, .30, .815, 4], [1.1, 0, .55, .30, .815, 4]], 'black', 20, 2))
    body.append(ball('helmet', (.33, .16, .985), (.12, .14, .13), None, 20, 14, mats=['helmet', 'glass'], face_mat=lambda c: 1 if c.y < .10 and .96 < c.z < 1.03 else 0)); body.append(box('seat', (.33, .30, .90), (.36, .10, .42), 'black', .04))
    for x in (.56, -.56): body.append(tube('cage', [(x, -.62, .82), (x * .98, -.10, 1.13), (x * .95, .30, 1.165), (x * .92, .55, .82)], .018, 'metal', 8, 1, 5))
    # small parts
    m1 = box('mir', (1.0, -.50, .935), (.19, .09, .10), 'paint', .028); m2 = box('mirg', (1.0, -.452, .935), (.16, .006, .075), 'metal', .002); m3 = tube('mst', [(.86, -.49, .84), (.94, -.50, .92)], .014, 'carbon', 6)
    sk = plate('skirt', [(.88, -1.0), (1.0, -.92), (1.02, .78), (.90, .88)], 'z', .10, .022, 'carbon'); lin = []
    for o in (m1, m2, m3, sk): body += [o, mirror(o)]
    for y in (YF, YR):  # wheel arch liners, so you never see through the car
        o = spin('liner', [(0, .001, 0), (0, .38, 0), (.02, .38, 0)], 30, ['black'])
        for v in o.data.vertices: v.co += Vector((.635, y, .345))
        body += [o, mirror(o)]
        o = tube('axle', [(.62, y, .345), (.80, y, .345)], .05, 'metal', 12); body += [o, mirror(o)]
    for x in (0, .22, .44, .62):
        f = plate('dfin', [(1.85, .13), (2.32, .13), (2.32, .30), (1.95, .26)], 'x', x, .012, 'carbon', .003); body += [f] if x == 0 else [f, mirror(f)]
    for x in (.18, .30): o = tube('exh', [(x, 2.10, .46), (x, 2.27, .46)], .045, 'metal', 16); q = tube('exi', [(x, 2.26, .46), (x, 2.273, .46)], .036, 'black', 16); body += [o, mirror(o), q, mirror(q)]
    body.append(box('rain', (0, 2.24, .56), (.10, .02, .06), 'red', .004))
    for x in (.45, -.45): body.append(tube('wiper', [(0 if x > 0 else -.02, -.80, .895), (x * .7, -.62, .985)], .006, 'black', 5))
    join('body', body)
    fr = [plate('split', [(0, -2.46), (.55, -2.43), (.86, -2.28), (.99, -2.02), (.99, -1.84), (-.99, -1.84), (-.99, -2.02), (-.86, -2.28), (-.55, -2.43)], 'z', .105, .022, 'carbon')]
    for k in range(2):
        d = plate('dive', [(.86, -2.24 + .0 * k), (1.03, -2.06), (1.035, -1.86), (.90, -1.86)], 'z', .33 + .13 * k, .012, 'carbon', .003); fr += [d, mirror(d)]
    for x in (.30, .62): r = tube('stay', [(x, -2.36, .115), (x * .95, -2.24, .30)], .007, 'metal', 6); fr += [r, mirror(r)]
    fr.append(box('lip', (0, -2.30, .215), (1.15, .05, .03), 'accent', .008)); join('front', fr)
    rw = [wing('gw', -.92, .92, .32, .11, lambda x: (2.02, 1.255 - .03 * (1 - (x / .92) ** 2), .16, 1), 'carbon', steps=18)]
    ep = plate('gep', [(1.96, 1.12), (1.97, 1.33), (2.38, 1.36), (2.40, 1.18), (2.25, 1.10)], 'x', .925, .014, 'accent', .004)
    sw = tube('swan', [(.36, 1.84, .87), (.36, 1.87, 1.08), (.36, 1.95, 1.28), (.36, 2.05, 1.305), (.36, 2.14, 1.265)], .017, 'carbon', 8, 1, 5); rw += [ep, mirror(ep), sw, mirror(sw)]
    join('rear', rw)
    wheels(wheel('wf', .345, .30, .245, False, 7), wheel('wr', .355, .325, .245, False, 7), .845, .835, YF, YR)

# ------------------------------------------------------------------ bake, export, preview
def bake():
    """soft shadows where parts meet, kept in the vertex colours"""
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.device = 'CPU'
    sc.world = bpy.data.worlds.new('w'); sc.world.light_settings.distance = .7
    g = obj('ground', [(-4, -5, 0), (4, -5, 0), (4, 5, 0), (-4, 5, 0)], [(0, 1, 2, 3)], 'black'); g.data.flip_normals() if g.data.polygons[0].normal.z < 0 else None
    for o in [o for o in bpy.data.objects if o.type == 'MESH' and o is not g]:
        o.data.color_attributes.new('Color', 'BYTE_COLOR', 'POINT'); o.data.color_attributes.active_color_index = 0
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
        bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
    bpy.data.objects.remove(g)

def finish(name):
    for o in bpy.data.objects:  # keep hard edges hard
        bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.shade_smooth_by_angle(angle=math.radians(38)); o.select_set(False)
        t = o.modifiers.new('t', 'TRIANGULATE'); t.keep_custom_normals = True
        apply(o)
    bake()
    for o in [o for o in bpy.data.objects if o.type == 'MESH']:  # a light copy of every part, for cars far away
        c = o.copy(); c.data = o.data.copy(); bpy.context.collection.objects.link(c); c.name = o.name + '_far'
        d = c.modifiers.new('d', 'DECIMATE'); d.ratio = .16; apply(c)
    os.makedirs(OUT, exist_ok=True); f = os.path.join(OUT, name + '.glb')
    bpy.ops.export_scene.gltf(filepath=f, export_format='GLB', export_yup=True, export_apply=True, export_texcoords=False, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_animations=False, export_skins=False)
    tris = sum(len(o.data.polygons) for o in bpy.data.objects if o.type == 'MESH'); print(name, tris, 'triangles', os.path.getsize(f) // 1024, 'KB')
    if ARGS[:1] == ['preview']:
        for o in [o for o in bpy.data.objects if o.name.endswith('_far')]: bpy.data.objects.remove(o)
        preview(name, ARGS[1])

def preview(name, folder):
    sc = bpy.context.scene; w = sc.world; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.55, .65, .8, 1)
    obj('g', [(-30, -30, 0), (30, -30, 0), (30, 30, 0), (-30, 30, 0)], [(0, 1, 2, 3)], 'metal'); bpy.data.materials['metal'].node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .6
    l = bpy.data.lights.new('s', 'SUN'); l.energy = 4; l.angle = .05; lo = bpy.data.objects.new('s', l); lo.rotation_euler = (.7, .3, .4); bpy.context.collection.objects.link(lo)
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); bpy.context.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 50; sc.cycles.samples = 24; sc.cycles.use_denoising = False; sc.render.resolution_x, sc.render.resolution_y = 1100, 620; sc.view_settings.view_transform = 'AgX'
    for n, p in (('front', (4.8, -6.6, 2.4)), ('rear', (-4.2, 6.8, 2.6)), ('side', (9, 0, 1.2))):
        cam.location = p; cam.rotation_euler = (Vector((0, -.1, .45)) - Vector(p)).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = os.path.join(folder, f'{name}_{n}.png'); bpy.ops.render.render(write_still=True)

if __name__ == '__main__':
    for f in (formula, gt): f(); finish(f.__name__)
