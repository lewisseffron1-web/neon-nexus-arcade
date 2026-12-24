"""Models everything that stands beside the tracks, and exports it to undercut/web/models/scenery.glb.

    blender -b -P undercut/blender/scenery.py         (or: pip install bpy; python undercut/blender/scenery.py)
    ... scenery.py -- preview /some/folder            also renders a picture of the whole set

Metres, standing on the ground at the origin, front towards -Y (which is +Z in the game). One object per thing;
the *_far ones are simple copies for a long way off. The colour of every point is in the vertex colours, and its
alpha says what the game may do with it: 1 nothing, .75 give it its own colour (shirts), .5 leaves, .25 shines at night.
"""
import bpy, math, os, random, sys
from mathutils import Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cars import reset, OUT, ARGS

PLAIN, SHIRT, LEAF, SHINE = 1, .75, .5, .25
UP = Vector((0, 0, 1))

class Shape:
    """points with a colour and a chosen direction to face, for soft light on leaves"""
    def __init__(self): self.v, self.f, self.c, self.n = [], [], [], []
    def add(self, pts, faces, col, kind=PLAIN, normals=None, shade=None):
        o = len(self.v); self.v += [Vector(p) for p in pts]; self.f += [tuple(i + o for i in f) for f in faces]
        for i in range(len(pts)): k = shade[i] if shade else 1; self.c.append((col[0] * k, col[1] * k, col[2] * k, kind)); self.n.append(normals[i].normalized() if normals else None)
    def tube(self, path, col, n=7, kind=PLAIN, caps=True):
        """path: (point, radius)"""
        P = [(Vector(p), r) for p, r in path]; V, F, N, S = [], [], [], []
        for i, (p, r) in enumerate(P):
            d = (P[min(i + 1, len(P) - 1)][0] - P[max(i - 1, 0)][0]).normalized(); a = d.cross(UP if abs(d.z) < .9 else Vector((1, 0, 0))).normalized(); b = d.cross(a)
            for k in range(n): t = k / n * math.tau; q = a * math.cos(t) + b * math.sin(t); V.append(p + q * r); N.append(q)
        for i in range(len(P) - 1):
            for k in range(n): a, b = i * n + k, i * n + (k + 1) % n; F.append((a, b, b + n, a + n))
        if caps: F += [tuple(range(n)), tuple(range((len(P) - 1) * n, len(P) * n))[::-1]]
        self.add(V, F, col, kind, N)
    def box(self, at, size, col, kind=PLAIN, taper=1):
        x, y, z = at; w, l, h = (s / 2 for s in size)
        for ax in range(3):  # separate faces, so edges stay sharp
            for s in (-1, 1):
                q = [(-1, -1), (1, -1), (1, 1), (-1, 1)]; pts = []
                for a, b in q: p = [a, b]; p.insert(ax, s); t = taper if p[2] > 0 else 1; pts.append((x + p[0] * w * t, y + p[1] * l * t, z + h + p[2] * h))
                n = [0, 0, 0]; n[ax] = s; self.add(pts, [(0, 1, 2, 3)], col, kind, [Vector(n)] * 4)
    def ball(self, at, r, col, kind=PLAIN, n=10, m=7, rough=0, rnd=None, shade=None):
        at, r = Vector(at), Vector(r); V, F, N, S = [], [], [], []
        for i in range(m + 1):
            for k in range(n):
                a, b = i / m * math.pi, k / n * math.tau; q = Vector((math.sin(a) * math.cos(b), math.sin(a) * math.sin(b), math.cos(a))); w = 1 + (rnd.uniform(-rough, rough) if rnd and 0 < i < m else 0)
                V.append(at + Vector((q.x * r.x, q.y * r.y, q.z * r.z)) * w if not rough else at + Vector((q.x * r.x * w, q.y * r.y * w, q.z * r.z * w))); N.append(Vector((q.x / r.x, q.y / r.y, q.z / r.z))); S.append(shade(q) if shade else 1)
        for i in range(m):
            for k in range(n): a, b = i * n + k, i * n + (k + 1) % n; F.append((a, a + n, b + n, b))
        self.add(V, F, col, kind, N, S)
    def make(self, name):
        for i, f in enumerate(self.f):  # turn every face the way its points face
            a, b, c = (self.v[k] for k in f[:3]); n = sum((self.n[k] or UP for k in f), Vector())
            if (b - a).cross(c - b).dot(n) < 0: self.f[i] = f[::-1]
        me = bpy.data.meshes.new(name); me.from_pydata(self.v, [], self.f); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); me.materials.append(bpy.data.materials['kit'])
        ca = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', [x for c in self.c for x in c])
        for p in me.polygons: p.use_smooth = True
        me.normals_split_custom_set_from_vertices([n or Vector((0, 0, 1)) for n in self.n]); return o

BARK, DARKBARK = (.10, .065, .04), (.06, .042, .03)

def fan(S, base, out, length, width, droop, col, rnd, inner=.4, seg=4, axis=None, fold=.35):
    """one flat, jagged branch of needles or a palm leaf: a spine with spikes swept back along both sides"""
    side = out.cross(UP).normalized(); pts, nor, sh, F = [], [], [], []; hub = axis or Vector((0, 0, base.z))
    for i in range(seg + 1):
        t = i / seg; p = base + out * (length * t) + UP * (-droop * length * t * t); w = width * max(0, math.sin(math.pi * (.18 + t * .80))) ** .8
        for q in (0, -1, 1):
            j = 1 if q == 0 else rnd.uniform(.75, 1.15); r = p + side * (q * w * j) + out * (abs(q) * length / seg * .75) - UP * (abs(q) * w * fold)
            pts.append(r); d = r - hub; nor.append(Vector((d.x, d.y, 0)).normalized() * .75 + UP * .75); sh.append(inner + (1.15 - inner) * (t * .75 + abs(q) * .25))
    for i in range(seg):
        a = i * 3; b = a + 3
        F += [(a, a + 1, b), (a, b, a + 2)]
    S.add(pts, F, col, LEAF, nor, sh)

def pine(seed, h, r, low, rows, cols, droop, col):
    rnd = random.Random(seed); S = Shape(); S.tube([((0, 0, -.3), h * .024), ((0, 0, h * .5), h * .015), ((0, 0, h * .97), .02)], DARKBARK, 7, caps=False)
    for i in range(rows):
        t = i / (rows - 1); z = low + (h - low) * t ** .92; L = r * (1 - t) ** .8 * rnd.uniform(.86, 1.08) + .16; n = max(5, round(cols * (1 - t * .45)))
        for k in range(n):
            a = (k + rnd.uniform(-.25, .25)) / n * math.tau + i * 2.4; up = .30 * t - .12; o = Vector((math.cos(a), math.sin(a), up)).normalized(); c = rnd.uniform(.85, 1.12)
            fan(S, Vector((0, 0, z + rnd.uniform(-.1, .1))), o, L * rnd.uniform(.85, 1.1), L * .30 + .10, droop, tuple(x * c for x in col), rnd, .30, 4 if t < .7 else 3)
    F = Shape(); F.tube([((0, 0, -.3), h * .024), ((0, 0, low + 1), h * .02)], DARKBARK, 5, caps=False); m = 5
    for i in range(m):  # far away it is a stack of ragged cones, and the same cones fill the middle of the near one
        t = i / m; z = low + (h - low) * t; top = z + (h - low) / m * 1.75; L = r * (1 - t) ** .8 * .98 + .1; n = 9; pts, nor, sh = [Vector((0, 0, min(top, h)))], [UP + Vector((.01, 0, 0))], [.9]
        for k in range(n * 2): a = k / n * math.pi + i; e = L * (1 if k % 2 else .62); pts.append(Vector((math.cos(a) * e, math.sin(a) * e, z - (droop * L * .8 if k % 2 else 0)))); nor.append(Vector((math.cos(a), math.sin(a), .8))); sh.append(1 if k % 2 else .42)
        f = [(0, 1 + k, 1 + (k + 1) % (n * 2)) for k in range(n * 2)]; F.add(pts, f, col, LEAF, nor, sh); S.add([Vector((p.x * .62, p.y * .62, p.z)) for p in pts], f, col, LEAF, nor, [.34] * len(pts))
    return S, F

def leafy(seed, trunk, lobes, count, size, col, bark=BARK):
    """trunk: [(point, radius)]; lobes: [(centre, radii)]. Clumps of leaves over dark insides"""
    rnd = random.Random(seed); S, F = Shape(), Shape()
    if trunk:
        S.tube(trunk, bark, 7, caps=False); F.tube(trunk, bark, 5, caps=False); top = Vector(trunk[-1][0])
        for c, r in lobes: S.tube([(top - UP * .3, trunk[-1][1] * .8), (top.lerp(Vector(c), .55) - UP * .1, trunk[-1][1] * .5), (Vector(c), .03)], bark, 5, caps=False)
    zs = [c[2] - r[2] for c, r in lobes] + [c[2] + r[2] for c, r in lobes]; lo, hi = min(zs), max(zs); area = [r[0] * r[1] + r[0] * r[2] for _, r in lobes]; dim = lambda z: .42 + .72 * max(0, (z - lo) / (hi - lo)) ** .8
    for (c, r), a in zip(lobes, area):
        S.ball(c, [x * .74 for x in r], col, LEAF, 8, 5, .10, rnd, lambda q: .30); F.ball(c, [x * .98 for x in r], col, LEAF, 7, 5, .16, rnd, lambda q, c=c, r=r: dim(c[2] + q.z * r[2]) * .92)
        for _ in range(int(count * a / sum(area))):
            q = Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1) * .9 + .25)).normalized(); p = Vector(c) + Vector((q.x * r[0], q.y * r[1], q.z * r[2])) * rnd.uniform(.80, 1.04)
            if any(sum(((p[i] - d[i]) / e[i]) ** 2 for i in range(3)) < .62 for d, e in lobes): continue
            face = (q + Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-.6, 1))) * .55).normalized(); u = face.cross(Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1)))).normalized(); w = face.cross(u); s = size * rnd.uniform(.7, 1.25); n = 5; pts = [p + face * s * .18]; k = dim(p.z) * rnd.uniform(.85, 1.15)
            for i in range(n * 2): t = i / n * math.pi; e = s * (rnd.uniform(.85, 1.1) if i % 2 else .5); pts.append(p + (u * math.cos(t) + w * math.sin(t)) * e - face * (.15 * s if i % 2 else 0))
            S.add(pts, [(0, 1 + i, 1 + (i + 1) % (n * 2)) for i in range(n * 2)], col, LEAF, [q * 1.0 + UP * .35] * len(pts), [k] + [k * (1.1 if i % 2 else .82) for i in range(n * 2)])
    return S, F

def cypress(seed, h, r, col):
    rnd = random.Random(seed); S = Shape(); S.tube([((0, 0, -.3), .16), ((0, 0, 1.4), .12)], BARK, 6, caps=False); wide = lambda t: r * math.sin(math.pi * (t * .86 + .10)) ** .75
    for i in range(24):
        t = i / 23; z = .5 + (h - 1.0) * t; n = 8 if t < .8 else 6
        for k in range(n): a = (k + rnd.uniform(-.3, .3)) / n * math.tau + i * 1.9; o = Vector((math.cos(a) * .50, math.sin(a) * .50, .9)).normalized(); fan(S, Vector((math.cos(a), math.sin(a), 0)) * wide(t) * .55 + UP * z, o, .95 + r * .3 * (1 - t), .26, -.12, tuple(x * rnd.uniform(.85, 1.15) for x in col), rnd, .45, 2, Vector((0, 0, z)), .1)
    core = lambda s, n, m, k: s.ball((0, 0, .5 + (h - .4) / 2), (r * .86, r * .86, (h - .4) / 2), col, LEAF, n, m, .06, rnd, k); core(S, 8, 8, lambda q: .34); F = Shape(); F.tube([((0, 0, -.3), .16), ((0, 0, 1), .12)], BARK, 5, caps=False); core(F, 7, 7, lambda q: .62 + .3 * q.z)
    return S, F

def palm(seed, h, col):
    rnd = random.Random(seed); S, F = Shape(), Shape(); lean = lambda t: Vector((.7 * t * t, .15 * t, h * t)); path = [(lean(i / 6) - UP * (.3 if i == 0 else 0), .20 - .075 * i / 6 + (.05 if i == 0 else 0)) for i in range(7)]; top = lean(1)
    for s, n, seg in ((S, 9, 11), (F, 5, 4)):
        s.tube(path, (.17, .125, .085), n, caps=False)
        for k in range(17): a = k * 2.4; e = .75 - k * .062; o = Vector((math.cos(a), math.sin(a), e)).normalized(); fan(s, top + UP * .05, o, 2.9 * rnd.uniform(.88, 1.1), .72, .52 + .012 * k, tuple(x * rnd.uniform(.85, 1.15) for x in col), rnd, .55, seg, top - UP, .55)
    S.ball(top - UP * .05, (.22, .22, .26), (.16, .11, .05), PLAIN, 8, 5); return S, F

def rock(seed):
    rnd = random.Random(seed); S = Shape(); cuts = [(Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, .8))).normalized(), rnd.uniform(.55, .9)) for _ in range(16)]; n, m = 14, 9; V = []
    for i in range(m + 1):
        for k in range(n):
            a, b = i / m * math.pi, k / n * math.tau; q = Vector((math.sin(a) * math.cos(b), math.sin(a) * math.sin(b), math.cos(a))); d = min([1.0] + [e / q.dot(c) for c, e in cuts if q.dot(c) > .01]); V.append(Vector((q.x * d * 1.25, q.y * d, q.z * d * .78 + .25)))
    for i in range(m):
        for k in range(n):
            a, b = i * n + k, i * n + (k + 1) % n; q = [V[a], V[a + n], V[b + n], V[b]]; c = (q[0] - q[2]).cross(q[1] - q[3])
            if c.length < 1e-6: continue
            c.normalize(); c = -c if c.dot(q[0] + q[2] - Vector((0, 0, .5))) < 0 else c; S.add(q, [(0, 1, 2, 3)], (.30, .285, .26), PLAIN, [c] * 4, [.55 + .5 * max(0, min(1, p.z)) for p in q])
    return S

SKIN = [(.55, .33, .22), (.30, .16, .09), (.62, .42, .30)]
def person(pose, k):
    """someone in the crowd: 0 sitting, 1 standing, 2 cheering with both arms up"""
    S = Shape(); skin = SKIN[k % 3]; leg = [(.03, .045, .09), (.05, .05, .055), (.16, .13, .09)][k % 3]; hair = [(.03, .02, .015), (.012, .01, .01), (.22, .13, .05)][k % 3]; z = .46 if pose == 0 else .86
    for x in (-.10, .10):
        S.tube([((x, 0, z), .085), ((x, -.40, z + .02), .07), ((x, -.44, .05), .05)] if pose == 0 else [((x, 0, z), .085), ((x * 1.2, 0, .04), .055)], leg, 4, caps=False)
        s = 1 if x > 0 else -1
        S.tube([((s * .21, 0, z + .50), .055), ((s * .30, -.06, z + .80), .045), ((s * .22, -.05, z + 1.08), .035)] if pose == 2 else [((s * .21, 0, z + .50), .055), ((s * .27, -.05, z + .24), .045), ((s * .13, -.30, z + .16), .035)], skin, 3, caps=False)
    S.tube([((0, 0, z - .04), .15), ((0, 0, z + .28), .155), ((0, 0, z + .52), .19), ((0, 0, z + .58), .07)], (1, 1, 1), 6, SHIRT, caps=False); S.ball((0, -.01, z + .74), (.10, .115, .13), skin, PLAIN, 6, 4); S.ball((0, .02, z + .79), (.108, .118, .11), hair, PLAIN, 5, 3); return S

GREY = (.20, .21, .22)
def lamp():
    """a street light, reaching out over the road"""
    S = Shape(); S.tube([((0, 0, 0), .16), ((0, 0, .8), .15), ((0, 0, .82), .09), ((0, 0, 7.6), .065), ((0, -.35, 8.5), .055), ((0, -1.3, 8.95), .05), ((0, -2.6, 9.0), .045)], (.05, .055, .06), 8); S.box((0, -2.95, 8.93), (.34, .95, .10), (.05, .055, .06)); S.box((0, -2.95, 8.915), (.27, .82, .02), (1, .92, .78), SHINE); return S
def mast():
    """a floodlight mast: two rows of lamps on a lattice tower"""
    S = Shape(); h = 11.5
    for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1)): S.tube([((x * .38, y * .38, 0), .045), ((x * .14, y * .14, h), .03)], GREY, 5)
    for i in range(9):
        z, w = i * 1.2 + .4, .38 - .24 * i / 9.6; q = [(-w, -w), (w, -w), (w, w), (-w, w)]
        for k in range(4): a, b = q[k], q[(k + 1) % 4]; S.tube([((*a, z), .02), ((b[0] * .95, b[1] * .95, z + 1.15), .02)], GREY, 4, caps=False)
    S.box((0, 0, 0), (1.3, 1.3, .35), (.35, .35, .34)); S.box((0, -.10, h - .1), (2.9, .10, .12), GREY); S.box((0, -.10, h + .72), (2.9, .10, .12), GREY)
    for r in range(2):
        for k in range(4): x = (k - 1.5) * .72; S.box((x, -.27, h - .25 + r * .82), (.60, .24, .52), (.06, .062, .066)); S.box((x, -.405, h - .20 + r * .82), (.52, .03, .42), (1, .97, .9), SHINE)
    return S
def boat(kind):
    """0 a motor yacht, 1 a sailing boat"""
    S = Shape(); L = 7.5 if kind == 0 else 5.2; white, blue = (.80, .80, .78), (.03, .07, .15); V, F, N, sh = [], [], [], []; m = 14; prof = [(0, -.35), (.55, -.25), (.92, .35), (1, 1.05), (.94, 1.12), (0, 1.02)]
    for i in range(m + 1):
        t = i / m; y = L * (.42 - t); w = (1.75 if kind == 0 else 1.2) * (1 - max(0, (t - .35) / .65) ** 2.4) * (.9 + .1 * min(1, t * 6)) + .02; lift = .55 * max(0, t - .4) ** 1.5
        for s in (1, -1):
            for x, z in prof: V.append((s * x * w, y - (.35 * max(0, z) if t > .9 else 0), z + (lift if z > 0 else lift * .4))); N.append(Vector((s * x, -.4 * t, .25 if z < 1 else 3))); sh.append(1 if z > .3 else .55)
    p = len(prof); n = p * 2
    for i in range(m):
        for s in range(2):
            for k in range(p - 1): a = i * n + s * p + k; F.append((a, a + 1, a + n + 1, a + n))
    F += [tuple(range(p)), tuple(range(p, n))]; S.add(V, F, white, PLAIN, N, sh)
    if kind == 0:
        S.box((0, .30, 1.0), (2.3, 3.9, 1.0), white, taper=.86); S.box((0, .24, 1.38), (2.22, 3.80, .42), blue, taper=.95); S.box((0, .75, 2.0), (1.7, 2.4, .75), white, taper=.8); S.box((0, .68, 2.22), (1.64, 2.35, .32), blue, taper=.93); S.box((0, .95, 2.75), (1.9, 2.1, .08), white); S.tube([((0, 1.3, 2.8), .05), ((0, 1.5, 4.1), .02)], white, 5); S.box((0, 2.65, 1.02), (2.4, 1.0, .06), (.30, .18, .09))
        for y in (-.9, .1, 1.1): S.box((0, y, 1.55), (2.24, .5, .10), (1, .85, .55), SHINE)
    else:
        S.box((0, .3, 1.0), (1.3, 1.9, .5), white, taper=.8); S.box((0, .3, 1.15), (1.28, 1.7, .2), blue, taper=.95); S.tube([((0, -.5, 1), .06), ((0, -.5, 9.4), .03)], (.6, .6, .6), 6); S.tube([((0, -.5, 1.9), .045), ((0, 1.9, 1.9), .045)], (.6, .6, .6), 5)
        for q in ([(0, -.42, 9.2), (0, -.42, 2.0), (0, 1.85, 2.0)], [(0, -.56, 8.6), (0, -.62, 1.4), (0, -2.9, 1.5)]): a, b, c = map(Vector, q); mid = (a + b + c) / 3 + Vector((.42, 0, 0)); S.add([a, b, c, mid, (a + c) / 2 + Vector((.22, 0, 0)), (b + c) / 2 + Vector((.14, 0, 0))], [(0, 1, 3), (1, 5, 3), (5, 2, 3), (2, 4, 3), (4, 0, 3)], (.82, .80, .74), PLAIN, [Vector((1, 0, .2))] * 6)
    return S

def everything():
    reset(); mat = bpy.data.materials.new('kit'); mat.use_nodes = True; nt = mat.node_tree; vc = nt.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'Color'; nt.links.new(vc.outputs['Color'], nt.nodes['Principled BSDF'].inputs['Base Color']); nt.nodes['Principled BSDF'].inputs['Roughness'].default_value = .8
    trees = {'spruce': pine(1, 11.5, 2.5, 1.2, 17, 9, .20, (.052, .110, .058)), 'fir': pine(2, 13.0, 1.75, 1.7, 19, 8, .30, (.062, .118, .070)), 'larch': pine(5, 9.5, 2.0, 1.4, 12, 8, .10, (.17, .165, .040)),
        'broad': leafy(3, [((0, 0, -.3), .27), ((.05, 0, 1.4), .20), ((.12, .05, 2.7), .16)], [((0, 0, 5.0), (2.1, 2.0, 1.7)), ((1.35, .4, 4.2), (1.45, 1.4, 1.15)), ((-1.3, -.5, 4.4), (1.5, 1.4, 1.2)), ((.1, -1.3, 4.1), (1.4, 1.3, 1.1)), ((-.2, 1.35, 4.5), (1.4, 1.4, 1.15))], 250, .57, (.105, .165, .040)),
        'umbrella': leafy(4, [((0, 0, -.3), .26), ((.25, .1, 2.6), .18), ((.15, .05, 5.0), .15)], [((0, 0, 6.5), (2.2, 2.1, .85)), ((1.7, .5, 6.2), (1.6, 1.5, .65)), ((-1.6, -.6, 6.3), (1.7, 1.5, .7)), ((.2, -1.6, 6.15), (1.5, 1.4, .62)), ((-.3, 1.6, 6.35), (1.6, 1.4, .66))], 240, .51, (.085, .150, .048), (.16, .09, .055)),
        'plane': leafy(6, [((0, 0, -.2), .19), ((0, 0, 2.6), .14)], [((0, 0, 5.0), (1.7, 1.7, 1.9)), ((.7, .3, 4.1), (1.35, 1.3, 1.1)), ((-.7, -.3, 4.2), (1.35, 1.3, 1.1))], 200, .52, (.095, .175, .045), (.20, .18, .14)),
        'bush': leafy(7, [], [((0, 0, .55), (1.05, .95, .75)), ((.85, .3, .4), (.7, .7, .55)), ((-.7, -.4, .42), (.75, .7, .55))], 110, .32, (.090, .150, .045)), 'cypress': cypress(8, 8.8, .85, (.050, .092, .040)), 'palm': palm(9, 6.6, (.10, .19, .05))}
    for n, (a, b) in trees.items(): a.make(n); b.make(n + '_far')
    for k in range(3): person(k, k).make(f'fan{k}'); rock(20 + k).make(f'rock{k}')
    lamp().make('lamp'); mast().make('mast'); boat(0).make('yacht'); boat(1).make('sail')

if __name__ == '__main__':
    everything(); f = os.path.join(OUT, 'scenery.glb')
    for o in bpy.data.objects: t = o.modifiers.new('t', 'TRIANGULATE'); t.keep_custom_normals = True
    bpy.ops.export_scene.gltf(filepath=f, export_format='GLB', export_yup=True, export_apply=True, export_texcoords=False, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_animations=False, export_skins=False, export_materials='NONE')
    for o in bpy.data.objects: print(f'{o.name:14}', sum(len(p.vertices) - 2 for p in o.data.polygons), 'triangles')
    print(os.path.getsize(f) // 1024, 'KB')
    if ARGS[:1] == ['preview']:
        x = 0; far = -9
        for o in sorted(bpy.data.objects, key=lambda o: o.name):
            if o.name.endswith('_far'): continue
            w = max(o.dimensions.x, 1.2); o.location.x = x + w / 2; x += w + 1.2; c = bpy.data.objects.get(o.name + '_far')
            if c: c.location = (o.location.x, 9, 0)
        sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 12; sc.cycles.use_denoising = False; sc.render.resolution_x, sc.render.resolution_y = 1800, 520; sc.world = bpy.data.worlds.new('w'); sc.world.use_nodes = True; sc.world.node_tree.nodes['Background'].inputs[0].default_value = (.55, .68, .85, 1)
        l = bpy.data.lights.new('s', 'SUN'); l.energy = 4; lo = bpy.data.objects.new('s', l); lo.rotation_euler = (.8, .2, .5); bpy.context.collection.objects.link(lo); cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); bpy.context.collection.objects.link(cam); sc.camera = cam; cam.data.type = 'ORTHO'; cam.data.ortho_scale = x + 2; cam.location = (x / 2, -40, 16); cam.rotation_euler = (math.radians(74), 0, 0); sc.render.filepath = os.path.join(ARGS[1], 'scenery.png'); bpy.ops.render.render(write_still=True)
