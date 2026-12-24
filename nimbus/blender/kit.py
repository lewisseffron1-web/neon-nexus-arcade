"""Models everything that stands on and around the golf islands, and writes it to nimbus/web/kit.bin.

    blender -b -P nimbus/blender/kit.py              (or: pip install bpy; python nimbus/blender/kit.py)
    ... kit.py -- preview /some/folder               also renders a picture of the whole set

Metres, standing at the origin, front towards -Y (which is +Z in the game). Rust (nimbus/rust/src/render.rs) decides what goes
where and in which tint, by these names. The *_far ones are simple copies for a long way off.
A point's alpha says what it is: 1 plain, .75 takes the tint, .5 leaves (take the tint and let light through), .25 shines, 0 metal.

kit.bin: the length of a list as a 32-bit number, the list as JSON {name: [first index, how many, size, biggest radius]}, then every
point (4 x int16: place / size, spare; 4 x int8: the way it faces; 4 x uint8: square root of the colour, kind), then 32-bit indices.
"""
import bpy, bmesh, json, math, os, random, struct, sys
from mathutils import Vector, Matrix, noise
from mathutils.bvhtree import BVHTree
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, '..', '..', 'undercut', 'blender'))
from scenery import Shape as Base, leafy, pine, palm, rock, fan, PLAIN, LEAF, SHINE, UP
TINT, METAL = .75, 0
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
V = Vector
WOOD, DARKWOOD, STONE, WHITE = (.23, .125, .060), (.085, .047, .026), (.27, .25, .225), (.80, .78, .72)
IRON, STEEL, ROPE = (.045, .048, .052), (.62, .65, .68), (.36, .27, .16)

class Shape(Base):
    def ball(self, at, r, *a, **k): super().ball(at, r if isinstance(r, tuple) else (r, r, r), *a, **k)
    def join(self, o, at=(0, 0, 0), size=1, turn=0, col=None):
        m = Matrix.Rotation(turn, 3, 'Z'); n = len(self.v); at = V(at)
        self.v += [at + m @ p * size for p in o.v]; self.n += [m @ (q or UP) for q in o.n]; self.f += [tuple(i + n for i in f) for f in o.f]
        self.c += [c if col is None or c[3] != LEAF else (c[0] * col[0], c[1] * col[1], c[2] * col[2], LEAF) for c in o.c]; return self
    def lathe(self, prof, col, n=24, kind=PLAIN, at=(0, 0, 0), cols=None):
        """a turned shape. prof: (radius, height); cols(k, i) can colour each side"""
        at = V(at)
        for k in range(n):
            a, b = k / n * math.tau, (k + 1) / n * math.tau
            for i in range(len(prof) - 1):
                (r0, z0), (r1, z1) = prof[i], prof[i + 1]; c, kd = cols(k, i) if cols else (col, kind)
                q = [at + V((r * math.cos(t), r * math.sin(t), z)) for r, z, t in ((r0, z0, a), (r0, z0, b), (r1, z1, b), (r1, z1, a))]; dn = V((z1 - z0, 0, r0 - r1)); g = lambda t: V((dn.x * math.cos(t), dn.x * math.sin(t), dn.z)).normalized() if dn.length > 1e-6 else UP
                def smooth(j, t):  # soften the bend between rows that nearly line up
                    m = V((0, 0, 0))
                    for p in (j - 1, j):
                        if 0 <= p < len(prof) - 1: d = V((prof[p + 1][1] - prof[p][1], 0, prof[p][0] - prof[p + 1][0])).normalized(); m += d if d.dot(dn.normalized()) > .6 else dn.normalized()
                    m = m.normalized(); return V((m.x * math.cos(t), m.x * math.sin(t), m.z))
                self.add(q, [(0, 1, 2, 3)], c, kd, [smooth(i, a), smooth(i, b), smooth(i + 1, b), smooth(i + 1, a)])
    def flat(self, pts, col, kind=PLAIN, both=False):
        pts = [V(p) for p in pts]; n = (pts[1] - pts[0]).cross(pts[2] - pts[0]).normalized(); self.add(pts, [tuple(range(len(pts)))], col, kind, [n] * len(pts))
        if both: self.add(pts, [tuple(range(len(pts)))[::-1]], col, kind, [-n] * len(pts))
    def solid(self, outline, deep, col, kind=PLAIN, bevel=.0, at=(0, 0, 0), m=None):
        """a flat outline (x, z) given thickness along Y, its edges rounded off by Blender"""
        bm = bmesh.new(); f = bm.faces.new([bm.verts.new((x, -deep / 2, z)) for x, z in outline]); r = bmesh.ops.extrude_face_region(bm, geom=[f]); bmesh.ops.translate(bm, vec=(0, deep, 0), verts=[g for g in r['geom'] if isinstance(g, bmesh.types.BMVert)]); self.mesh(bm, col, kind, bevel, at, m)
    def mesh(self, bm, col, kind, bevel=0, at=(0, 0, 0), m=None):
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        if bevel: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=2, affect='EDGES', profile=.5)
        bm.normal_update(); at = V(at); m = m or Matrix.Identity(3)
        for f in bm.faces:
            soft = [sum((g.normal for g in v.link_faces if g.normal.dot(f.normal) > .7), V()).normalized() for v in f.verts]; self.add([at + m @ v.co for v in f.verts], [tuple(range(len(f.verts)))], col, kind, [m @ n for n in soft])
        bm.free()
    def shaded(self, rays=40, low=.30, ground=True):
        """darken the corners light can't easily reach"""
        if ground: r = 4 + max(max(abs(p.x), abs(p.y)) for p in self.v); g = [V((-r, -r, -.002)), V((r, -r, -.002)), V((r, r, -.002)), V((-r, r, -.002))]
        else: g = []
        n = len(self.v); tree = BVHTree.FromPolygons(self.v + g, self.f + ([(n, n + 1, n + 2, n + 3)] if g else [])); rnd = random.Random(1); far = max(1, .6 * max(p.length for p in self.v)); done = {}
        dirs = [V((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1))).normalized() for _ in range(rays)]
        for i, (p, q) in enumerate(zip(self.v, self.n)):
            if self.c[i][3] == SHINE: continue
            q = q or UP; key = (*[round(x, 3) for x in p], *[round(x, 1) for x in q])
            if key not in done:
                hit = sum(1 for d in dirs if tree.ray_cast(p + q * .012 * far ** .5, d if d.dot(q) > 0 else -d, far)[0]); done[key] = low + (1 - low) * (1 - hit / rays) ** .9
            k = done[key]; c = self.c[i]; self.c[i] = (c[0] * k, c[1] * k, c[2] * k, c[3])
        return self

def of(s): n = Shape(); n.__dict__.update(s.__dict__); return n
PALE = (.62, .62, .62)  # leaves are grey here, and tinted in the game

# ------------------------------------------------------------------ trees: the crowns fit the balls and cones the game bounces off
def crown(seed, bark, count, size, flat=1, open_=0):
    rnd = random.Random(seed); c = V((0, 0, 6.9)); lobes = [(c + V((0, 0, .35)), (1.75, 1.7, 1.75 * flat))]
    for k in range(6): a = k / 6 * math.tau + rnd.uniform(-.3, .3); z = (-.55, .25)[k % 2] + rnd.uniform(-.2, .2); r = rnd.uniform(1.0, 1.28); d = 2.55 - r + open_; lobes.append((c + V((math.cos(a) * d, math.sin(a) * d, z * flat)), (r, r, r * .86 * flat)))
    lean = V((rnd.uniform(-.3, .3), rnd.uniform(-.3, .3), 0)); trunk = [(V((0, 0, -.4)), .42), (V((0, 0, .12)), .30), (V((0, 0, .9)), .215), (lean * .5 + UP * 2.6, .185), (lean + UP * 4.4, .15), (lean * .6 + UP * 5.6, .11)]
    lobes = [(p, tuple(x * 1.08 for x in r)) for p, r in lobes]; s, f = of(leafy(seed, trunk, lobes, count, size, PALE, bark)[0]), of(leafy(seed, trunk, lobes, 120, size * 1.7, PALE, bark)[0])
    for k in range(5): a = k / 5 * math.tau + rnd.uniform(-.3, .3); d = V((math.cos(a), math.sin(a), 0)); s.tube([(d * .10 + UP * .55, .13), (d * .38 + UP * .14, .10), (d * rnd.uniform(.7, .95) - UP * .08, .04)], bark, 5, caps=False)
    return s, f
def bough(seed):
    s, f = pine(seed, 11.7, 3.0, 1.5, 17, 10, .20, PALE); return of(s), of(f)
def reeds(seed):
    rnd = random.Random(seed); s = Shape()
    for k in range(26):
        a, r = rnd.uniform(0, math.tau), .55 * math.sqrt(rnd.random()); p = V((math.cos(a) * r, math.sin(a) * r, -.1)); h = rnd.uniform(.7, 1.45); d = V((rnd.uniform(-.3, .3), rnd.uniform(-.3, .3), 1)); w = V((-d.y, d.x, 0)).normalized() * .022 if d.xy.length > .01 else V((.022, 0, 0)); t = p + d * h; m = p + V((d.x * .35, d.y * .35, .55)) * h
        s.add([p - w, p + w, m + w * .8, m - w * .8, t], [(0, 1, 2, 3), (3, 2, 4)], PALE, LEAF, [V((d.x, d.y, 1))] * 5, [.35, .35, .8, .8, 1.2])
        if k % 4 == 0: s.tube([(p, .008), (p + V((d.x * .2, d.y * .2, 1)) * (h + .1), .007)], (.30, .28, .10), 4, caps=False); q = p + V((d.x * .2, d.y * .2, 1)) * (h + .1); s.tube([(q, .01), (q + UP * .03, .030), (q + UP * .20, .030), (q + UP * .23, .008), (q + UP * .32, .004)], (.12, .055, .02), 7)
    return s
def tuft(seed, n=34, tall=.62, spread=.34, bend=.55):
    rnd = random.Random(seed); s = Shape()
    for k in range(n):
        a = rnd.uniform(0, math.tau); r = spread * math.sqrt(rnd.random()) * .5; p = V((math.cos(a) * r, math.sin(a) * r, -.05)); h = tall * rnd.uniform(.55, 1.1); o = V((math.cos(a), math.sin(a), 0)); b = bend * rnd.uniform(.3, 1.1) * h; w = V((-o.y, o.x, 0)) * .017; m = p + UP * h * .6 + o * b * .35; t = p + UP * h * .95 + o * b
        s.add([p - w, p + w, m + w * .8, m - w * .8, t], [(0, 1, 2, 3), (3, 2, 4)], PALE, LEAF, [o * .4 + UP] * 5, [.35, .35, .85, .85, 1.25])
    return s
def pampas(seed):
    s = tuft(seed, 46, .95, .5, .8); rnd = random.Random(seed)
    for k in range(9):
        a = rnd.uniform(0, math.tau); o = V((math.cos(a), math.sin(a), 0)); h = rnd.uniform(1.15, 1.75); q = lambda t: o * (.10 + .34 * t * t) + UP * h * t; s.tube([(q(0), .012), (q(.6), .009), (q(1), .006)], (.42, .34, .16), 4, caps=False)
        for j in range(9): t = .66 + j * .045; p = q(t); w = .075 * math.sin(math.pi * (j + .8) / 9.6) + .01; s.ball(p, (w, w, .055), (.80, .70, .50), PLAIN, 5, 3)
    return s
def flowers(seed):
    """white and tinted flowers with a bright middle, on thin stems"""
    rnd = random.Random(seed); s = tuft(seed, 16, .24, .8, .7)
    for i, c in enumerate(s.c): s.c[i] = (c[0] * .22, c[1] * .55, c[2] * .10, PLAIN)
    for k in range(11):
        a, r = rnd.uniform(0, math.tau), .46 * math.sqrt(rnd.random()); h = rnd.uniform(.16, .36); p = V((math.cos(a) * r, math.sin(a) * r, h)); s.tube([(p - UP * (h + .04), .005), (p, .004)], (.10, .25, .05), 3, caps=False); up = V((rnd.uniform(-.4, .4), rnd.uniform(-.4, .4), 1)).normalized(); u = up.cross(V((1, 0, 0))).normalized(); w = up.cross(u); z = rnd.uniform(.032, .05); n = 6
        for j in range(n): t = j / n * math.tau; d = u * math.cos(t) + w * math.sin(t); e = up.cross(d); s.add([p, p + d * z * .6 + e * z * .36 + up * z * .1, p + d * z * 1.25 + up * z * .22, p + d * z * .6 - e * z * .36 + up * z * .1], [(0, 1, 2, 3)], (.95, .95, .95), TINT if k % 4 else PLAIN, [up] * 4, [.7, 1, 1, 1])
        s.ball(p + up * .006, (.012, .012, .010), (.95, .62, .06), PLAIN, 5, 3)
    return s
def lily(seed):
    rnd = random.Random(seed); s = Shape(); spots = []
    for k in range(40):
        a, r, w = rnd.uniform(0, math.tau), 1.5 * math.sqrt(rnd.random()), rnd.uniform(.18, .36); p = V((math.cos(a) * r, math.sin(a) * r, .012 + .002 * len(spots)))
        if any((p - q).length < (w + x) * .92 for q, x in spots): continue
        spots.append((p, w)); t0 = rnd.uniform(0, math.tau); g = rnd.uniform(.8, 1.15); n = 15; rim = [p + V((math.cos(t0 + .22 + i / n * 5.85), math.sin(t0 + .22 + i / n * 5.85), 0)) * w * (1 + .03 * math.sin(i * 5)) + UP * .012 for i in range(n + 1)]
        s.add([p] + rim, [(0, i + 1, i + 2) for i in range(n)], (.055 * g, .17 * g, .045 * g), PLAIN, [UP] * (n + 2), [.6] + [1.1] * (n + 1))
    for p, w in spots[1::4]:
        for ring, (m, up, l) in enumerate(((8, .30, .15), (7, .75, .13), (5, 1.6, .10))):
            for j in range(m): t = (j + ring * .5) / m * math.tau; d = V((math.cos(t), math.sin(t), up)).normalized(); e = V((-math.sin(t), math.cos(t), 0)) * l * .30; q = p + UP * .02; s.add([q, q + d * l * .55 + e, q + d * l, q + d * l * .55 - e], [(0, 1, 2, 3)], (.95, .95, .95), TINT, [UP + d * .3] * 4, [.75, 1, 1.05, 1])
        s.ball(p + UP * .06, (.025, .025, .03), (.95, .60, .05), PLAIN, 6, 4)
    return s
def fern(seed):
    rnd = random.Random(seed); s = Shape()
    for k in range(11): a = k * 2.4; o = V((math.cos(a), math.sin(a), 1.0 - k * .05)).normalized(); fan(s, V((0, 0, .03)), o, rnd.uniform(.55, .85), .15, .75, PALE, rnd, .5, 6, V((0, 0, -.4)), .2)
    return s
def crystal(seed):
    rnd = random.Random(seed); s = Shape(); s.join(of(rock(seed + 60)), (0, 0, -.12), .42)
    for k in range(7):
        a = k * 2.4 + rnd.uniform(-.3, .3); d = V((math.cos(a) * .55 * min(1, k * .3), math.sin(a) * .55 * min(1, k * .3), 1)).normalized(); h = (1.5, .95, 1.1, .7, .8, .55, .45)[k]; w = h * .13; p = V((math.cos(a), math.sin(a), 0)) * (.0 if k == 0 else .26); u = d.cross(V((1, .2, 0))).normalized(); v = d.cross(u); ring = [u * math.cos(i / 6 * math.tau) + v * math.sin(i / 6 * math.tau) for i in range(6)]
        for i in range(6):
            x, y = ring[i], ring[(i + 1) % 6]; n = (x + y).normalized(); c = (.10, .55, .75) if i % 2 else (.20, .70, .95); s.add([p + x * w * .8, p + y * w * .8, p + d * h * .78 + y * w, p + d * h * .78 + x * w], [(0, 1, 2, 3)], c, SHINE, [n] * 4, [.10, .10, .55, .55]); s.add([p + d * h * .78 + x * w, p + d * h * .78 + y * w, p + d * h], [(0, 1, 2)], c, SHINE, [n + d] * 3, [.55, .55, 1])
    return s
def mossy(seed):
    s = of(rock(seed))
    for i, n in enumerate(s.n):
        k = max(0, min(1, (n.z - .55) * 3)) * (.5 + .5 * noise.noise(s.v[i] * 2)); c = s.c[i]; s.c[i] = (c[0] * (1 - k) + .07 * k, c[1] * (1 - k) + .14 * k, c[2] * (1 - k) + .03 * k, PLAIN)
    return s

# ------------------------------------------------------------------ round the tee
def bench():
    s = Shape()
    for x in (-.72, .72): s.solid([(-.30, 0), (-.22, 0), (-.16, .40), (.18, .40), (.22, 0), (.30, 0), (.25, .46), (.33, .92), (.26, .93), (.17, .48), (-.25, .47)], .055, IRON, PLAIN, .008, (x, 0, 0), Matrix.Rotation(math.pi / 2, 3, 'Z'))
    for k in range(4): s.box((0, -.20 + k * .125, .47), (1.8, .10, .035), WOOD)
    for k in range(3): s.box((0, .245 + k * .024, .60 + k * .125), (1.8, .03, .10), WOOD)
    return s.shaded()
def sign():
    s = Shape()
    for x in (-.52, .52): s.tube([((x, 0, -.2), .06), ((x, 0, 1.42), .052), ((x, 0, 1.48), .02)], DARKWOOD, 8)
    s.box((0, 0, .72), (1.22, .07, .60), WOOD); s.box((0, -.04, .765), (1.12, .02, .51), (.045, .12, .075)); s.box((0, 0, 1.33), (1.34, .16, .05), DARKWOOD)
    s.tube([((-.30, -.055, .84), .012), ((-.30, -.055, 1.20), .012)], WHITE, 5); s.flat([(-.295, -.056, 1.20), (-.09, -.056, 1.13), (-.295, -.056, 1.06)], (.85, .10, .06), PLAIN, True)
    for k, w in enumerate((.42, .34, .38)): s.box((.20, -.052, 1.12 - k * .11), (w, .008, .035), WHITE)
    return s.shaded()
def bag():
    """a stand bag with clubs in it"""
    s = Shape(); lean = Matrix.Rotation(-.30, 3, 'X'); b = Shape(); b.lathe([(.0, .02), (.125, .02), (.14, .06), (.135, .30), (.128, .62), (.140, .80), (.150, .86), (.142, .88), (.115, .87), (.0, .80)], WHITE, 20, TINT); b.lathe([(.142, .12), (.146, .13), (.146, .19), (.142, .20)], WHITE, 20); b.lathe([(.150, .79), (.156, .80), (.156, .87), (.150, .885)], (.02, .02, .022), 20)
    b.box((0, -.135, .22), (.19, .07, .36), WHITE, TINT, .9); b.box((0, -.172, .30), (.15, .012, .015), STEEL, METAL); b.tube([((.12, .06, .74), .018), ((.24, .10, .60), .018), ((.24, .10, .36), .018), ((.12, .06, .24), .018)], (.02, .02, .022), 6)
    rnd = random.Random(4)
    for k in range(7):
        a = k * 2.4; r = .075 if k else 0; x, y = math.cos(a) * r, math.sin(a) * r; h = rnd.uniform(1.06, 1.20); b.tube([((x, y, .6), .007), ((x * 1.3, y * 1.3, h), .006)], STEEL, 5, METAL)
        if k < 3: b.ball((x * 1.3, y * 1.3, h + .04), (.055, .045, .075), [(.8, .78, .7), (.03, .07, .05), (.55, .08, .05)][k], PLAIN, 9, 6)
        else: b.solid([(-.010, -.01), (.045, .0), (.055, .055), (.0, .045)], .014, STEEL, METAL, .003, (x * 1.3, y * 1.3, h - .01))
    for i in range(len(b.v)): b.v[i] = lean @ b.v[i]; b.n[i] = lean @ (b.n[i] or UP)
    s.join(b)
    for x in (-1, 1): s.tube([((x * .06, .23, .74), .010), ((x * .24, .56, .0), .009)], IRON, 6); s.ball((x * .24, .56, .01), .018, IRON, PLAIN, 6, 4)
    return s.shaded()
def marker(): s = Shape(); s.lathe([(.0, .0), (.10, .0), (.12, .02), (.10, .05), (.045, .075), (.05, .10)], STONE, 16); s.ball((0, 0, .19), .115, WHITE, TINT, 18, 12); s.lathe([(.116, .175), (.119, .18), (.119, .20), (.116, .205)], WHITE, 18); return s.shaded()
def lantern():
    s = Shape(); s.lathe([(0, 0), (.16, 0), (.17, .10), (.10, .18), (.05, .24)], STONE, 10); s.tube([((0, 0, .2), .035), ((0, 0, 2.2), .028)], IRON, 8); s.tube([((0, 0, 2.05), .022), ((0, -.18, 2.36), .020), ((0, -.42, 2.40), .018), ((0, -.50, 2.32), .014)], IRON, 6)
    s.lathe([(.015, 2.30), (.03, 2.29), (.15, 2.19), (.155, 2.17), (.09, 2.18)], IRON, 8, at=(0, -.5, 0)); s.lathe([(.075, 2.17), (.105, 1.92), (.085, 1.90), (0, 1.90)], (1, .70, .30), 8, SHINE, (0, -.5, 0)); s.lathe([(.11, 1.91), (.12, 1.90), (.10, 1.86), (0, 1.84)], IRON, 8, at=(0, -.5, 0))
    for k in range(8): a = k / 8 * math.tau; s.tube([((math.cos(a) * .082, math.sin(a) * .082 - .5, 2.17), .006), ((math.cos(a) * .110, math.sin(a) * .110 - .5, 1.91), .006)], IRON, 4, caps=False)
    return s.shaded()
def rake(): s = Shape(); s.tube([((0, .8, .03), .014), ((0, -.8, .06), .013)], WOOD, 6); s.box((0, -.82, .02), (.52, .035, .035), (.75, .12, .07)); [s.box((-.23 + k * .046, -.82, -.03), (.010, .012, .06), (.75, .12, .07)) for k in range(11)]; return s.shaded()
def fence():
    s = Shape()
    for x in (-1, 1): s.box((x, 0, -.2), (.10, .10, 1.12), DARKWOOD)
    for z in (.38, .70): s.tube([((-1.1, .0, z), .042), ((0, .01, z - .015), .040), ((1.1, 0, z), .042)], WOOD, 6)
    return s.shaded()
def peg():
    """one block of the ring round a drum"""
    s = Shape(); s.box((0, 0, -.25), (.98, .30, .42), (.90, .30, .22), PLAIN, .92); s.lathe([(0, .235), (.055, .23), (.07, .20), (.075, .16)], (.95, .72, .28), 10, METAL); return s.shaded()

# ------------------------------------------------------------------ clubs. The sole is at the origin, the ball ahead of it (-Y), and the player stands on +X
HANDS = V((.85, .10, 1.45))
def shaft(s, foot):
    foot = V(foot); d = HANDS - foot; q = lambda t: foot + d * t; s.tube([(q(0), .0105), (q(.05), .0105), (q(.052), .0085)], IRON, 8, METAL); s.tube([(q(.05), .0075), (q(.72), .0105)], STEEL, 8, METAL)
    for k in range(5): s.tube([(q(.16 + k * .11), .0098), (q(.163 + k * .11), .0098)], IRON, 8)
    s.tube([(q(.71), .0135), (q(.715), .0155), (q(1.02), .0180), (q(1.035), .0175), (q(1.04), .010)], (.018, .018, .02), 10); s.tube([(q(.708), .0140), (q(.722), .0160)], (.80, .12, .06), 10)
def wood(w, col):
    s = Shape(); n, m = 26, 14; P = lambda a, b: V((math.sin(a) * math.cos(b), math.sin(a) * math.sin(b), math.cos(a)))
    def at(q):  # a pear: flat face at the front, rounded back, domed crown
        x, y, z = q; y = -y; f = max(0, y); x2 = x * w * (1 - .22 * max(0, -y) ** 2); y2 = (min(y, .62) * .74 if y > 0 else y * 1.02) * w; return V((x2, -y2, w * (.40 + (z * .42 if z > 0 else z * .40))))
    for i in range(m):
        for k in range(n):
            q = [P((i + a) / m * math.pi, (k + b) / n * math.tau) for a, b in ((0, 0), (1, 0), (1, 1), (0, 1))]; pts = [at(p) for p in q]; c = sum(q, V()) / 4; front = -c.y > .60; nn = [V((0, -1, .18))] * 4 if front else [V((p.x, p.y, p.z * 1.5)) for p in q]
            s.add(pts, [(0, 1, 2, 3)], STEEL if front else col if c.z > .12 else IRON, METAL if front or c.z <= .12 else PLAIN, nn)
    for k in range(5): s.box((0, -.468 * w, .20 * w + k * .085 * w), (.9 * w, .004, .006), IRON)
    s.box((0, -.25 * w, .800 * w), (.012, .22 * w, .006), WHITE); s.tube([((.62 * w, .02, .50 * w), .016), ((.80 * w, .02, .92 * w), .012)], IRON, 9, METAL); shaft(s, (.80 * w, .02, .92 * w)); return s.shaded(ground=False, low=.45)
def iron(loft, high):
    s = Shape(); m = Matrix.Rotation(loft, 3, 'X'); out = [(-.075, .012), (-.055, .002), (.030, .0), (.062, .008), (.066, .040), (.058, .046), (-.050, high), (-.072, high * .92), (-.082, high * .55)]; s.solid(out, .013, STEEL, METAL, .003, (0, 0, 0), m)
    s.solid([(x * .72, .012 + z * .62) for x, z in out], .006, IRON, METAL, .001, m @ V((0, .008, 0)), m); s.solid([(-.068, 0), (.055, 0), (.055, .017), (-.068, .017)], .022, STEEL, METAL, .004, (0, .004, 0), m)
    for k in range(7): q = m @ V((-.012, -.0068, .014 + k * .0062)); s.box(q, (.085, .0012, .0012), IRON)
    s.tube([(m @ V((.062, .0, .028)), .010), ((.095, .012, .085), .0105)], STEEL, 9, METAL); shaft(s, (.095, .012, .085)); return s.shaded(ground=False, low=.5)
def putter():
    s = Shape(); s.box((0, .014, 0), (.150, .028, .034), STEEL, METAL); s.solid([(-.062, 0), (.062, 0), (.050, .070), (.026, .092), (-.026, .092), (-.050, .070)], .022, (.045, .13, .10), PLAIN, .004, (0, .026, .013), Matrix.Rotation(-math.pi / 2, 3, 'X')); s.box((0, .064, .0245), (.005, .070, .002), WHITE); s.box((0, .064, .0243), (.030, .050, .001), IRON); s.box((0, -.0008, .004), (.09, .002, .026), (.75, .12, .07)); s.tube([((.052, .014, .030), .0085), ((.075, .016, .105), .0085)], STEEL, 8, METAL); shaft(s, (.075, .016, .105)); return s.shaded(ground=False, low=.5)
def ball(): s = Shape(); s.ball((0, 0, 0), 1, (1, 1, 1), TINT, 40, 24); return s

# ------------------------------------------------------------------ in the air and on the water
def balloon():
    s = Shape(); prof = [(1.0, 0), (1.35, .8), (2.7, 3.2), (4.3, 5.6), (5.5, 8.0), (6.0, 10.2), (5.75, 12.2), (4.7, 14.0), (3.0, 15.2), (1.2, 15.8), (0, 15.95)]; n = 32
    s.lathe(prof, WHITE, n, cols=lambda k, i: ((.92, .90, .84), PLAIN) if i == 5 and k % 2 or (k // 2) % 2 and i != 5 else (WHITE, TINT)); s.lathe([(.98, .02), (.95, -.5), (.90, -.55)], (.05, .05, .06), n)
    for k in range(4): x, y = [(-1, -1), (1, -1), (1, 1), (-1, 1)][k]; s.tube([((x * .66, y * .66, -.5), .02), ((x * .52, y * .52, -2.5), .025)], ROPE, 4, caps=False)
    s.box((0, 0, -3.6), (1.15, 1.15, 1.05), (.24, .13, .055), PLAIN, 1.08); s.box((0, 0, -2.58), (1.30, 1.30, .10), DARKWOOD); s.lathe([(.10, -1.75), (.13, -1.7), (.10, -1.4), (.0, -1.4)], IRON, 8); s.lathe([(.06, -1.4), (.16, -1.0), (.10, -.4), (0, .1)], (1, .55, .16), 8, SHINE)
    for a in (-.22, .25): s.ball((a, 0, -2.18), (.13, .13, .16), (.42, .25, .16)); s.ball((a, 0, -2.52), (.18, .15, .24), (.10, .20, .42) if a < 0 else (.60, .16, .10))
    return s.shaded(24, .45, False)
def bird():
    s = Shape(); s.tube([((0, .46, .02), .01), ((0, .28, .01), .055), ((0, .02, 0), .085), ((0, -.22, .02), .070), ((0, -.33, .05), .058), ((0, -.40, .055), .045), ((0, -.44, .05), .014), ((0, -.53, .035), .004)], (.78, .78, .77), 9); s.add([V((0, .30, .02)), V((-.13, .62, .02)), V((.0, .57, .02)), V((.13, .62, .02))], [(0, 1, 2), (0, 2, 3)], (.75, .75, .74), PLAIN, [UP] * 4); s.tube([((0, -.44, .05), .015), ((0, -.54, .032), .003)], (.85, .45, .06), 6); return s
def wing():
    """one wing, out along +X"""
    s = Shape(); rows = [(0, -.12, .16, .0), (.32, -.20, .15, .06), (.62, -.16, .13, .07), (.92, -.02, .16, .04), (1.12, .14, .20, .0)]; pts = []; N = []; F = []; sh = []
    for x, a, b, z in rows: pts += [V((x, a, z)), V((x, (a + b) / 2, z + .02)), V((x, b, z))]; N += [UP] * 3; sh += [1, .95, .85]
    for i in range(len(rows) - 1):
        for j in range(2): q = i * 3 + j; F.append((q, q + 1, q + 4, q + 3))
    s.add(pts, F, (.60, .62, .65), PLAIN, N, sh); s.c[-3:] = [(.05, .05, .055, PLAIN)] * 3; return s
def duck():
    s = Shape(); body = (.45, .42, .37); s.ball((0, .02, .10), (.13, .24, .115), body, PLAIN, 14, 9); s.tube([((0, .20, .12), .07), ((0, .34, .20), .01)], (.05, .05, .05), 7); s.tube([((0, -.17, .14), .055), ((0, -.20, .27), .045)], (.80, .80, .76), 9); s.ball((0, -.215, .32), (.062, .078, .065), (.02, .13, .07), PLAIN, 12, 8); s.tube([((0, -.27, .315), .030), ((0, -.36, .30), .020), ((0, -.375, .30), .004)], (.78, .52, .06), 7)
    for x in (-1, 1): s.ball((x * .115, .05, .13), (.03, .17, .075), (.23, .20, .17), PLAIN, 9, 6); s.ball((x * .052, -.245, .34), .010, (.005, .005, .005), PLAIN, 5, 4)
    return s.shaded(24, .45)
def heron():
    s = Shape(); g = (.40, .45, .50)
    for x, k in ((-.05, .0), (.05, .06)): s.tube([((x, k, -.05), .010), ((x, k + .02, .36), .012), ((x, 0, .74), .018)], (.10, .085, .06), 5)
    s.tube([((0, .42, .70), .01), ((0, .26, .80), .075), ((0, .02, .90), .125), ((0, -.14, .98), .085), ((0, -.20, 1.10), .045)], g, 10); s.tube([((0, -.16, 1.02), .055), ((0, -.27, 1.16), .034), ((0, -.20, 1.30), .028), ((0, -.14, 1.44), .027), ((0, -.20, 1.54), .036), ((0, -.27, 1.55), .030), ((0, -.31, 1.55), .014)], (.80, .80, .78), 9); s.tube([((0, -.30, 1.55), .016), ((0, -.52, 1.52), .003)], (.80, .48, .08), 6); s.tube([((0, -.22, 1.575), .016), ((0, -.10, 1.57), .012), ((0, .06, 1.50), .003)], (.02, .02, .03), 5)
    for x in (-1, 1): s.ball((x * .085, .12, .86), (.045, .26, .10), (.26, .31, .37), PLAIN, 9, 6)
    return s.shaded(24, .45)

# ------------------------------------------------------------------ islands a long way off, 24 m across the middle
def island(seed, R=24, deep=26):
    """grass on top, ledges of rock below"""
    s = Shape(); n = 44; q = lambda k, z: 1 + .24 * noise.noise(V((math.cos(k / n * math.tau) * 1.3, math.sin(k / n * math.tau) * 1.3, z * .06 + seed * 7.3))); hill = lambda r, a: 1.3 * (1 - r * r) + .8 * noise.noise(V((math.cos(a) * r * 2.2, math.sin(a) * r * 2.2, seed * 3.1))) * (1 - r ** 4)
    s.hill = lambda x, y: hill(min(1, math.hypot(x, y) / R), math.atan2(y, x))
    rows = [0, .25, .5, .72, .88, .97, 1.0]; pts, nor, F, sh = [], [], [], []
    for r in rows:
        for k in range(n): a = k / n * math.tau; w = q(k, 0) if r > .5 else 1 + (q(k, 0) - 1) * r * 2; pts.append(V((math.cos(a) * r * R * w, math.sin(a) * r * R * w, hill(r, a) - (.5 if r == 1 else 0)))); nor.append(UP + V((math.cos(a), math.sin(a), 0)) * (1.2 if r == 1 else .1)); sh.append(.9 + .25 * noise.noise(pts[-1] * .3))
    for i in range(len(rows) - 1):
        for k in range(n): a, b = i * n + k, i * n + (k + 1) % n; F.append((a, a + n, b + n, b))
    s.add(pts, F, (.34, .56, .20), LEAF, nor, sh)
    prof = [(1.005, -.4), (1.03, -1.0), (.97, -2.4), (.99, -3.4), (.80, -5.0), (.82, -7.2), (.60, -9.4), (.61, -12.0), (.38, -15.0), (.37, -18.0), (.17, -21.5), (.02, -deep)]; ring = []
    for i, (w, z) in enumerate(prof): ring.append([V((math.cos(k / n * math.tau) * R * w * q(k, 0 if i < 3 else z) * (1 + .10 * noise.noise(V((k * .9, z * .8, seed)))), math.sin(k / n * math.tau) * R * w * q(k, 0 if i < 3 else z) * (1 + .10 * noise.noise(V((k * .9, z * .8, seed)))), z + 1.6 * noise.noise(V((k * .35, i * 1.7, seed + 9.))) * min(1, i / 3)))  for k in range(n)])
    for i in range(len(prof) - 1):
        for k in range(n):
            p = [ring[i][k], ring[i + 1][k], ring[i + 1][(k + 1) % n], ring[i][(k + 1) % n]]; f = (p[0] - p[2]).cross(p[1] - p[3]); f = f.normalized() if f.length > 1e-6 else -UP; o = V((p[0].x + p[2].x, p[0].y + p[2].y, 0)); f = -f if f.dot(o) < 0 else f
            b = (.82, 1.08, .92, 1.15, .78)[(i + (k // 9)) % 5] * (.9 + .2 * noise.noise(p[0] * .4)); c = (.17, .095, .05) if i < 2 else tuple(x * b for x in (.28, .245, .21)); s.add(p, [(0, 1, 2, 3)], c, PLAIN, [f] * 4)
    return s
def house(w=5, l=7, h=2.8, wall=WHITE, roof=(.30, .085, .05), lit=True):
    s = Shape(); s.box((0, 0, 0), (w, l, h), wall); top = h + w * .52
    for y in (-l / 2, l / 2): s.flat([(-w / 2, y, h), (w / 2, y, h), (0, y, top)], wall, PLAIN, True)
    for x in (-1, 1): e = x * (w / 2 + .5); z = h - .52; s.flat([(0, -l / 2 - .5, top + .1), (e, -l / 2 - .5, z), (e, l / 2 + .5, z), (0, l / 2 + .5, top + .1)], roof, PLAIN, True); s.flat([(0, -l / 2 - .5, top - .1), (e, -l / 2 - .5, z - .2), (e, l / 2 + .5, z - .2), (0, l / 2 + .5, top - .1)], DARKWOOD, PLAIN, True); [s.box((x * (w / 2 + .03), y, .95), (.06, .95, 1.1), (1, .68, .32), SHINE) for y in (-l * .27, l * .27)]
    s.box((0, -l / 2 - .04, 0), (1.05, .08, 2.0), DARKWOOD); s.box((-w * .3, -l / 2 - .03, 1.0), (.8, .06, .9), (1, .68, .32), SHINE); s.box((w * .3, -l / 2 - .03, 1.0), (.8, .06, .9), (1, .68, .32), SHINE); s.box((w * .22, l * .2, h), (.7, .7, 2.8), STONE); return s
def trees(s, k, seed, kinds, R=24, size=(.7, 1.05), keep=9):
    rnd = random.Random(seed)
    for i in range(k):
        for _ in range(30):
            a, r = rnd.uniform(0, math.tau), rnd.uniform(.40, .86) * R; x, y = math.cos(a) * r, math.sin(a) * r
            if y > -4 or abs(x) > keep: break
        s.join(rnd.choice(kinds), (x, y, s.hill(x, y) - .2), rnd.uniform(*size), rnd.uniform(0, 6), (1, 1, 1))
    return s
def isles(small, dark):
    a = island(1); a.join(house(), (1, 1, a.hill(1, 1) - .3), 1, .5); a.join(house(3.6, 4.6, 2.4, WOOD, (.12, .10, .09)), (-8, 5, a.hill(-8, 5) - .3), 1, 1.4); trees(a, 11, 3, small)
    b = island(2); t = Shape(); t.lathe([(3.1, -.4), (3.0, .4), (2.75, .5), (2.05, 8.6), (2.3, 8.7), (2.3, 9.0)], WHITE, 8); t.lathe([(2.35, 9.0), (2.2, 9.9), (1.3, 11.0), (0, 11.4)], (.12, .10, .09), 16); t.box((0, -2.74, 0), (1.2, .5, 2.3), DARKWOOD); [t.box((0, -2.62 + z * .085, z), (.75, .3, 1.0), (1, .68, .32), SHINE) for z in (3.6, 6.2)]; t.tube([((0, -1.6, 9.9), .22), ((0, -3.05, 9.9), .20)], DARKWOOD, 8); b.join(t, (0, 0, b.hill(0, 0) - .3)); trees(b, 9, 5, small, keep=10); [b.join(fence(), (-9 + k * 2.1, -10, b.hill(-9 + k * 2.1, -10) - .1), 1.1) for k in range(8)]
    c = island(3); arch = Shape(); m = 18; P = [V((math.cos(math.pi * i / m) * 8, 0, math.sin(math.pi * i / m) * 9.5 - .5)) for i in range(m + 1)]
    for i in range(m):
        for k in range(9):
            def p(i, k): d = V((math.cos(math.pi * i / m), 0, math.sin(math.pi * i / m))); t = k / 9 * math.tau; w = 1.7 + .8 * abs(math.cos(math.pi * i / m)) + .8 * noise.noise(V((i * .5, math.cos(t) * 1.4, math.sin(t) * 1.4))); return P[i] + d * math.cos(t) * w + V((0, 1, 0)) * math.sin(t) * w
            q = [p(i, k), p(i + 1, k), p(i + 1, (k + 1) % 9), p(i, (k + 1) % 9)]; f = (q[0] - q[2]).cross(q[1] - q[3]).normalized(); f = -f if f.dot(q[0] - P[i]) < 0 else f; arch.add(q, [(0, 1, 2, 3)], tuple(x * (.85 + .3 * ((i // 2) % 2)) for x in STONE), PLAIN, [f] * 4)
    c.join(arch, (0, 2, c.hill(0, 2))); trees(c, 8, 9, small, keep=10)
    d = island(4); t = Shape(); t.lathe([(2.4, -.4), (2.3, .5), (2.0, .6), (1.35, 13.0), (1.9, 13.1), (1.9, 13.35), (1.2, 13.4)], WHITE, 20, cols=lambda k, i: (((.55, .07, .05) if i == 2 else WHITE), PLAIN)); t.lathe([(1.0, 13.4), (1.0, 15.0)], (1, .80, .45), 12, SHINE); t.lathe([(1.35, 15.0), (1.2, 15.3), (.3, 16.4), (0, 16.5)], (.55, .07, .05), 16)
    for k in range(10): x, y = math.cos(k / 10 * math.tau), math.sin(k / 10 * math.tau); t.tube([((x * 1.8, y * 1.8, 13.3), .04), ((x * 1.8, y * 1.8, 14.2), .04)], IRON, 4, caps=False)
    t.lathe([(1.84, 14.15), (1.84, 14.25), (1.76, 14.25)], IRON, 20); d.join(t, (4, 0, d.hill(4, 0) - .3)); d.join(house(4.4, 5.6, 2.5, STONE, (.11, .12, .14)), (-5, 1, d.hill(-5, 1) - .3), 1, -.4); trees(d, 8, 12, dark, keep=10)
    e = island(5); t = Shape(); z = 0
    for k in range(3):  # a three-storey pagoda
        w = 3.0 - k * .62; t.lathe([(w * 1.12, z), (w * 1.12, z + .35)], STONE if k == 0 else (.40, .06, .04), 4); t.lathe([(w * .92, z + .3), (w * .92, z + 2.5)], WHITE, 4)
        for j in range(4): r = Matrix.Rotation(j * math.pi / 2 + math.pi / 4, 3, 'Z'); g = Shape(); g.box((0, -w * .655, z + .7), (w * .55, .06, 1.2), (1, .66, .30), SHINE); [g.box((x * w * .62, -w * .62, z + .3), (.18, .18, 2.2), (.40, .06, .04)) for x in (-1, 1)]; t.join(g, turn=j * math.pi / 2 + math.pi / 4)
        q = [(w * 1.95, z + 2.75), (w * 1.45, z + 2.85), (w * .95, z + 3.35), (w * .62, z + 3.9)]; t.lathe([(w * .9, z + 2.45), q[0]], DARKWOOD, 4); t.lathe(q, (.06, .13, .12), 4); [t.ball((math.cos(j * math.pi / 2) * w * 1.95, math.sin(j * math.pi / 2) * w * 1.95, z + 2.9), .16, (.75, .50, .15), METAL, 6, 4) for j in range(4)]; z += 3.55
    t.tube([((0, 0, z + .2), .12), ((0, 0, z + 2.2), .03)], (.75, .50, .15), 6, METAL); e.join(t, (0, 0, e.hill(0, 0) - .2), 1.15, .35); trees(e, 11, 15, small, keep=9)
    return {'isle0': a, 'isle1': b, 'isle2': c, 'isle3': d, 'isle4': e}
def sails():
    """the windmill's arms, turning about Y"""
    s = Shape(); s.lathe([(.0, .4), (.45, .3), (.45, -.2)], DARKWOOD, 10)
    for i in range(len(s.v)): p, n = s.v[i], s.n[i]; s.v[i] = V((p.x, -p.z, p.y)); s.n[i] = V((n.x, -n.z, n.y))
    for k in range(4):
        m = Matrix.Rotation(k * math.pi / 2 + .3, 3, 'Y'); g = Shape(); g.box((0, 0, .2), (.22, .18, 7.6), DARKWOOD); g.flat([(.12, -.10, 1.4), (1.35, .22, 1.4), (1.35, .22, 7.6), (.12, -.10, 7.6)], (.82, .78, .68), PLAIN, True); [g.box((.72, .07, 1.4 + j * .88), (1.25, .06, .07), WOOD) for j in range(8)]
        n = len(s.v); s.v += [m @ p for p in g.v]; s.n += [m @ q for q in g.n]; s.f += [tuple(i + n for i in f) for f in g.f]; s.c += g.c
    return s
def falls():
    """a sheet of water dropping out of the rock: 1 m wide, 1 m tall, for the game to stretch"""
    s = Shape(); n = 14; pts = []; F = []
    for i in range(n + 1):
        t = i / n
        for x in (-.5, -.25, 0, .25, .5): pts.append(V((x * (1 + .5 * t), -.9 * (1 - (1 - min(1, t * 3)) ** 2) - .08 * math.cos(x * 6), -t)))
    for i in range(n):
        for k in range(4): a = i * 5 + k; F.append((a, a + 1, a + 6, a + 5))
    s.add(pts, F, (1, 1, 1), PLAIN, [V((0, -1, .2))] * len(pts)); return s

def everything():
    pale, dark, birch = (.17, .125, .085), (.055, .038, .028), (.42, .39, .35); kit = {}
    def two(name, pair): kit[name], kit[name + '_far'] = pair
    two('oak', crown(3, dark, 560, .50)); two('oak2', crown(8, pale, 520, .52, .92, .1)); two('blossom', crown(5, dark, 640, .44, .86, .15)); two('birch', crown(13, birch, 430, .46, 1.08, -.25)); two('pine', bough(1)); two('pine2', bough(6)); two('palm', [of(x) for x in palm(9, 7.4, PALE)])
    two('bush', [of(x) for x in leafy(7, [], [((0, 0, .45), (.95, .85, .65)), ((.72, .25, .35), (.62, .62, .5)), ((-.6, -.35, .36), (.66, .62, .5))], 210, .20, PALE)])
    for k in range(3): kit[f'rock{k}'] = mossy(20 + k).shaded(low=.45)
    kit |= {'reeds': reeds(2), 'tuft': tuft(3), 'pampas': pampas(4), 'flowers': flowers(5), 'lily': lily(6), 'fern': fern(7), 'crystal': crystal(8), 'bench': bench(), 'sign': sign(), 'bag': bag(), 'marker': marker(), 'lantern': lantern(), 'rake': rake(), 'fence': fence(), 'peg': peg(),
        'driver': wood(.105, (.012, .055, .045)), 'wood': wood(.080, (.012, .055, .045)), 'iron': iron(.42, .070), 'wedge': iron(.90, .084), 'putter': putter(), 'ball': ball(), 'balloon': balloon(), 'bird': bird(), 'wing': wing(), 'duck': duck(), 'heron': heron(), 'sails': sails(), 'falls': falls()}
    small = [kit[k + '_far'] for k in ('bush', 'pine')]; small = [of(leafy(k, [((0, 0, -.3), .3), ((0, 0, 5.4), .14)], [((0, 0, 6.9), (2.2, 2.1, 1.9)), ((1.2, .5, 6.3), (1.5, 1.4, 1.2)), ((-1.2, -.5, 6.5), (1.5, 1.5, 1.2))], 40, .9, PALE)[0]) for k in range(3)] + [small[1]]
    for n, s in isles(small, [kit['pine_far'], kit['pine2_far']]).items(): kit[n] = s.shaded(20, .5, False)
    return kit

def pack(kit, path):
    table, points, index = {}, bytearray(), []; n8 = lambda x: max(-127, min(127, round(x * 127)))
    for name, s in kit.items():
        s.f = [f for f in s.f if len(set(f)) > 2]; size = max(max(abs(x) for x in p) for p in s.v); first, base = len(index), len(points) // 16; seen, at = {}, []
        for i, p in enumerate(s.v):
            n = (s.n[i] or UP).normalized(); c = s.c[i]; b = struct.pack('<4h4b4B', *(round(x / size * 32767) for x in (p.x, p.z, -p.y)), 0, n8(n.x), n8(n.z), n8(-n.y), 0, *(max(0, min(255, round(math.sqrt(max(0, x)) * 255))) for x in c[:3]), round(c[3] * 255))
            if b not in seen: seen[b] = len(seen); points += b
            at.append(base + seen[b])
        for f in s.f:
            for j in range(1, len(f) - 1): t = (at[f[0]], at[f[j]], at[f[j + 1]]); index += t if len(set(t)) == 3 else ()
        table[name] = [first, len(index) - first, round(size, 5), round(max(p.length for p in s.v), 3)]; print(f'{name:12} {len(seen):6} points {(len(index) - first) // 3:6} triangles')
    head = json.dumps(table, separators=(',', ':')).encode(); head += b' ' * (-len(head) % 4)
    with open(path, 'wb') as f: f.write(struct.pack('<I', len(head)) + head + points + struct.pack(f'<{len(index)}I', *index))
    print(os.path.getsize(path) // 1024, 'KB')

def preview(kit, folder):
    bpy.ops.wm.read_factory_settings(use_empty=True); mat = bpy.data.materials.new('kit'); mat.use_nodes = True; nt = mat.node_tree; vc = nt.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'Color'; nt.links.new(vc.outputs['Color'], nt.nodes['Principled BSDF'].inputs['Base Color']); nt.nodes['Principled BSDF'].inputs['Roughness'].default_value = .7
    rows = [['oak', 'oak2', 'blossom', 'birch', 'pine', 'palm'], ['bush', 'rock0', 'rock1', 'reeds', 'tuft', 'pampas', 'flowers', 'lily', 'fern', 'crystal', 'bench', 'sign', 'bag', 'marker', 'lantern', 'rake', 'fence', 'peg', 'duck', 'heron', 'bird', 'wing'], ['driver', 'wood', 'iron', 'wedge', 'putter'], ['isle0', 'isle1', 'isle2', 'isle3', 'isle4', 'balloon', 'sails']]
    for r, names in enumerate(rows):
        x = 0; made = []; scale = 1
        for n in names:
            s = kit[n]; w0, w1 = min(p.x for p in s.v), max(p.x for p in s.v)
            if n in ('driver', 'wood', 'iron', 'wedge', 'putter'): w0, w1 = -.15, .15
            o = s.make(n); o.location.x = x - w0; x += w1 - w0 + (.06 if r == 2 else .5 if r == 1 else 3); made.append(o)
        sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 16; sc.cycles.use_denoising = False; sc.render.resolution_x, sc.render.resolution_y = 1900, 420 if r != 3 else 620
        if not sc.world: sc.world = bpy.data.worlds.new('w'); sc.world.use_nodes = True; sc.world.node_tree.nodes['Background'].inputs[0].default_value = (.55, .68, .85, 1); l = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); l.data.energy = 4; l.rotation_euler = (.8, .2, .5); sc.collection.objects.link(l); cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = 'ORTHO'
        cam.data.ortho_scale = x; cam.data.clip_end = 1000; t = math.radians(72); mid = {0: 5, 1: .9, 2: .10, 3: -4}[r]; cam.rotation_euler = (t, 0, 0); cam.location = (x / 2, -200 * math.sin(t), mid + 200 * math.cos(t)); sc.render.filepath = os.path.join(folder, f'kit{r}.png'); bpy.ops.render.render(write_still=True)
        for o in made: bpy.data.objects.remove(o)

if __name__ == '__main__':
    kit = everything(); pack(kit, os.path.join(HERE, '..', 'web', 'kit.bin'))
    if ARGS[:1] == ['preview']: preview(kit, ARGS[1])
