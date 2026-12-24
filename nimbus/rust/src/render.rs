//! Turns the course and the ball into triangles, and says where the Blender models stand. The browser only uploads and draws them.
use crate::ball::CLOUDS;
use crate::course::*;
use crate::game::*;
use crate::math::*;
use core::f32::consts::TAU;
use std::collections::HashMap;

/// 12 numbers per corner: position, normal, four extras, a kind and one more. What the extras mean depends on the kind:
/// turf: distance to the edge, green and sand, then (last) water. cliff: metres below the lip.
/// glow: screen colour (more than 1 shines) and see-through. streak: start, bottom, top.
#[derive(Default)]
pub struct Mesh { pub v: Vec<f32>, pub i: Vec<u32>, /** models: which one, a 3 by 4 matrix by columns, the tint, and how much snow lies on it */ pub props: Vec<f32> }
const TURF: f32 = 0.0;
const GLOW: f32 = 2.0;
const STREAK: f32 = 3.0;
const CLIFF: f32 = 5.0;
macro_rules! kit { ($($n:ident)*) => {
    /// The models in nimbus/web/kit.bin, by name. nimbus/blender/kit.py makes them.
    #[allow(non_camel_case_types)] #[derive(Clone, Copy, PartialEq, Debug)] pub enum K { $($n),* }
    pub const KIT: &[&str] = &[$(stringify!($n)),*];
} }
kit!(oak oak2 blossom birch pine pine2 palm bush rock0 rock1 rock2 reeds tuft pampas flowers lily fern crystal bench sign bag marker lantern rake fence peg driver wood iron wedge putter ball balloon bird wing duck heron sails falls isle0 isle1 isle2 isle3 isle4);
type Col = [f32; 3];
const UP: V3 = v3(0., 1., 0.);
/// Friends' ball colours, the same as in nimbus.js.
const FRIENDS: [Col; 8] = [[1., 0.42, 0.32], [0.36, 0.85, 1.], [1., 0.85, 0.3], [0.72, 0.55, 1.], [0.45, 0.95, 0.5], [1., 0.55, 0.8], [1., 0.65, 0.25], [0.75, 0.9, 0.95]];

/// Towards the sun (or the moon) on each course.
pub fn sun(look: usize) -> V3 { [v3(0.70, 0.46, 0.42), v3(0.52, 0.74, -0.30), v3(-0.58, 0.62, 0.36)][look].norm() }
const SNOW: [f32; 3] = [0.0, 0.0, 1.0];
fn rgb(r: f32, g: f32, b: f32) -> Col { [r, g, b].map(|c| c.powf(2.2)) }
fn times(c: Col, k: f32) -> Col { c.map(|x| x * k) }
fn mix(a: Col, b: Col, t: f32) -> Col { core::array::from_fn(|i| a[i] + (b[i] - a[i]) * t) }
fn spin(v: V3, axis: V3, a: f32) -> V3 { v * a.cos() + axis.cross(v) * a.sin() + axis * (axis.dot(v) * (1.0 - a.cos())) }

/// A ball made of near-equal triangles: 42 or 162 corners.
fn ico(times: usize) -> (Vec<V3>, Vec<[u32; 3]>) {
    let t = (1.0 + 5f32.sqrt()) / 2.0;
    let mut v: Vec<V3> = [(-1., t, 0.), (1., t, 0.), (-1., -t, 0.), (1., -t, 0.), (0., -1., t), (0., 1., t), (0., -1., -t), (0., 1., -t), (t, 0., -1.), (t, 0., 1.), (-t, 0., -1.), (-t, 0., 1.)].iter().map(|p| v3(p.0, p.1, p.2).norm()).collect();
    let mut f: Vec<[u32; 3]> = vec![[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    for _ in 0..times {
        let mut mid = HashMap::new();
        let mut half = |a: u32, b: u32, v: &mut Vec<V3>| *mid.entry((a.min(b), a.max(b))).or_insert_with(|| { v.push((v[a as usize] + v[b as usize]).norm()); v.len() as u32 - 1 });
        f = f.iter().flat_map(|&[a, b, c]| { let (x, y, z) = (half(a, b, &mut v), half(b, c, &mut v), half(c, a, &mut v)); [[a, x, z], [b, y, x], [c, z, y], [x, y, z]] }).collect();
    }
    (v, f)
}
type Ico = (Vec<V3>, Vec<[u32; 3]>);

impl Mesh {
    fn count(&self) -> u32 { (self.v.len() / 12) as u32 }
    fn vert(&mut self, p: V3, n: V3, x: [f32; 4], kind: f32, last: f32) -> u32 {
        self.v.extend_from_slice(&[p.x, p.y, p.z, n.x, n.y, n.z, x[0], x[1], x[2], x[3], kind, last]);
        self.count() - 1
    }
    fn face(&mut self, p: &[V3], c: Col, alpha: f32, kind: f32) {
        let n = (p[1] - p[0]).cross(p[2] - p[0]).norm();
        let k: Vec<u32> = p.iter().map(|&q| self.vert(q, n, [c[0], c[1], c[2], alpha], kind, 0.0)).collect();
        for j in 2..k.len() { self.i.extend_from_slice(&[k[0], k[j - 1], k[j]]); }
    }
    /// A round tube through these points, each with its own thickness.
    fn tube(&mut self, path: &[(V3, f32)], sides: usize, c: Col, alpha: f32, kind: f32) {
        let first = self.count(); let row = sides as u32 + 1;
        for (i, &(p, r)) in path.iter().enumerate() {
            let along = (path[(i + 1).min(path.len() - 1)].0 - path[i.saturating_sub(1)].0).norm();
            let a = along.cross(if along.y.abs() > 0.9 { v3(1., 0., 0.) } else { UP }).norm(); let b = along.cross(a);
            for k in 0..=sides { let t = k as f32 / sides as f32 * TAU; let n = a * t.cos() + b * t.sin(); self.vert(p + n * r, n, [c[0], c[1], c[2], alpha], kind, 0.0); }
        }
        for i in 0..path.len() as u32 - 1 { for k in 0..sides as u32 { let q = first + i * row + k; self.i.extend_from_slice(&[q, q + row, q + row + 1, q, q + row + 1, q + 1]); } }
    }
    fn blob(&mut self, s: &Ico, o: V3, r: V3, rough: f32, c: impl Fn(V3) -> (Col, f32), kind: f32, sway: f32, middle: V3) {
        let first = self.count();
        for &d in &s.0 {
            let k = 1.0 + rough * (noise(d * 2.1 + o * 1.7) * 2.0 - 1.0);
            let p = o + v3(d.x * r.x, d.y * r.y, d.z * r.z) * k;
            let (col, light) = c(p);
            // shading that follows the whole crown as well as each clump makes it look full and soft
            self.vert(p, (d + (p - middle).norm() * 0.9).norm(), [col[0], col[1], col[2], light], kind, sway);
        }
        for t in &s.1 { self.i.extend(t.iter().map(|k| k + first)); }
    }
    fn ball(&mut self, s: &Ico, o: V3, r: f32, c: Col) { self.blob(s, o, v3(r, r, r), 0.0, |_| (c, 1.0), GLOW, 0.0, o); }
    /// A flat glowing ring that follows the ground.
    fn disc(&mut self, c: &Course, x: f32, z: f32, (r0, r1): (f32, f32), lift: f32, col: Col, alpha: f32) {
        for k in 0..32 {
            let q = |r: f32, k: usize| { let a = k as f32 / 32.0 * TAU; let (px, pz) = (x + a.cos() * r, z + a.sin() * r); v3(px, c.height(px, pz) + lift, pz) };
            self.face(&[q(r0, k), q(r0, k + 1), q(r1, k + 1), q(r1, k)], col, alpha, GLOW);
        }
    }

    fn prop(&mut self, k: K, [x, y, z]: [V3; 3], o: V3, tint: Col, snow: f32) {
        self.props.extend_from_slice(&[k as u32 as f32, x.x, x.y, x.z, y.x, y.y, y.z, z.x, z.y, z.z, o.x, o.y, o.z, tint[0], tint[1], tint[2], snow]);
    }
    /// A model standing up straight, turned to `yaw`, this many times wider and taller.
    fn stand(&mut self, k: K, o: V3, yaw: f32, (w, h): (f32, f32), tint: Col, snow: f32) {
        self.prop(k, [v3(yaw.cos(), 0., -yaw.sin()) * w, UP * h, v3(yaw.sin(), 0., yaw.cos()) * w], o, tint, snow);
    }
}

const CELL: f32 = 1.4;
/// Everything on the hole that never moves.
pub fn world(c: &Course) -> Mesh {
    let mut m = Mesh::default();
    let (x0, z0, x1, z1) = c.bounds();
    let (nx, nz) = (((x1 - x0) / CELL) as usize + 2, ((z1 - z0) / CELL) as usize + 2);
    let at = |k: usize| (x0 + (k % nx) as f32 * CELL, z0 + (k / nx) as f32 * CELL);
    let edge: Vec<f32> = (0..nx * nz).map(|k| { let p = at(k); c.edge(p.0, p.1) }).collect();
    let turf = |m: &mut Mesh, x: f32, z: f32| m.vert(v3(x, c.height(x, z), z), c.normal(x, z), [c.edge(x, z), c.green(x, z), c.sand(x, z).min(50.0), 0.0], TURF, c.water(x, z).min(50.0));
    // trace the outline of the land through each square, so the coast is a smooth line and not a staircase
    let (mut inner, mut cross, mut coast) = (vec![u32::MAX; nx * nz], HashMap::new(), vec![]);
    for j in 0..nz - 1 { for i in 0..nx - 1 {
        let k = [j * nx + i, (j + 1) * nx + i, (j + 1) * nx + i + 1, j * nx + i + 1];
        if k.iter().all(|&q| edge[q] >= 0.0) { continue; }
        let mut poly: Vec<(u32, bool)> = vec![];
        for s in 0..4 {
            let (a, b) = (k[s], k[(s + 1) % 4]);
            if edge[a] < 0.0 { if inner[a] == u32::MAX { let p = at(a); inner[a] = turf(&mut m, p.0, p.1); } poly.push((inner[a], false)); }
            if (edge[a] < 0.0) != (edge[b] < 0.0) {
                let id = *cross.entry((a.min(b), a.max(b))).or_insert_with(|| {
                    let (mut p, mut q) = if edge[a] < 0.0 { (at(a), at(b)) } else { (at(b), at(a)) };
                    for _ in 0..9 { let h = ((p.0 + q.0) * 0.5, (p.1 + q.1) * 0.5); if c.edge(h.0, h.1) < 0.0 { p = h } else { q = h } }
                    turf(&mut m, p.0, p.1)
                });
                poly.push((id, true));
            }
        }
        for s in 2..poly.len() { m.i.extend_from_slice(&[poly[0].0, poly[s - 1].0, poly[s].0]); }
        for s in 0..poly.len() { let (a, b) = (poly[s], poly[(s + 1) % poly.len()]); if a.1 && b.1 && edge[k[0]].max(edge[k[1]]).max(edge[k[2]]).max(edge[k[3]]) >= 0.0 { coast.push((a.0, b.0)); } }
    } }
    // the underside hangs below the same triangles
    let (tops, tris) = (m.count(), m.i.len());
    let place = |m: &Mesh, k: u32| { let o = k as usize * 12; v3(m.v[o], m.v[o + 1], m.v[o + 2]) };
    let out = |p: V3| v3(c.edge(p.x + 0.4, p.z) - c.edge(p.x - 0.4, p.z), 0., c.edge(p.x, p.z + 0.4) - c.edge(p.x, p.z - 0.4)).norm();
    let mut rim = vec![false; tops as usize]; for k in &coast { rim[k.0 as usize] = true; rim[k.1 as usize] = true; }
    for k in 0..tops {
        let p = place(&m, k);
        let q = if rim[k as usize] { p - out(p) * (0.9 + 0.8 * noise(p * 0.4)) - v3(0., 3.4 + 1.4 * noise(p * 0.3), 0.) } else {
            let d = (-c.edge(p.x, p.z)).max(0.0);
            p - v3(0., 3.6 + 16.0 * (1.0 - (-d / 11.0).exp()) * (0.35 + noise(p * 0.09)) + 4.5 * noise(p * 0.31) * smooth(0., 6., d), 0.)
        };
        m.vert(q, v3(0., -1., 0.), [p.y - q.y, 0., 0., 0.], CLIFF, 0.0);
    }
    for k in 0..tris / 3 { let t = [m.i[k * 3], m.i[k * 3 + 1], m.i[k * 3 + 2]]; m.i.extend_from_slice(&[t[0] + tops, t[2] + tops, t[1] + tops]); }
    // a rounded grassy lip, then earth, then rock down to the underside
    const LIP: [(f32, f32); 6] = [(0.0, 0.0), (0.20, 0.06), (0.40, 0.30), (0.42, 0.75), (0.16, 1.5), (0.0, 2.4)];
    let mut wall: HashMap<u32, [u32; 7]> = HashMap::new();
    for &(a, b) in &coast {
        let [wa, wb] = [a, b].map(|k| *wall.entry(k).or_insert_with(|| {
            let p = place(&m, k); let n = out(p);
            core::array::from_fn(|r| if r == 6 { k + tops } else {
                let (o, down) = LIP[r]; let lump = if r > 3 { (noise(p * 0.55 + UP * (r as f32 * 1.7)) - 0.5) * 1.3 } else { 0.0 };
                m.vert(p + n * (o + lump) - v3(0., down, 0.), [UP, (UP * 2.0 + n).norm(), (UP + n).norm(), n, n, n][r], [down, 0., 0., 0.], CLIFF, 0.0)
            })
        }));
        for r in 0..6 { m.i.extend_from_slice(&[wa[r], wa[r + 1], wb[r + 1], wa[r], wb[r + 1], wb[r]]); }
    }
    let rim: Vec<_> = coast.iter().map(|k| { let p = place(&m, k.0); (p, out(p)) }).collect();
    dress(c, &mut m, &rim);
    for d in c.hole.drums {
        let mut from = 0.01; for (to, col) in [(0.16, [0.93, 0.36, 0.30]), (0.22, [1.0, 0.80, 0.66]), (0.48, [0.93, 0.36, 0.30]), (0.56, [1.0, 0.80, 0.66]), (0.80, [0.93, 0.36, 0.30]), (0.85, [1.0, 0.93, 0.82]), (0.99, [0.93, 0.36, 0.30])] { m.disc(c, d.0, d.1, (d.2 * from, d.2 * to), 0.07, col, 1.0); from = to; }
        let n = (d.2 * TAU / 1.02) as usize; for k in 0..n { let a = k as f32 / n as f32 * TAU; let p = v3(d.0 + a.sin() * d.2, 0., d.1 + a.cos() * d.2); m.stand(K::peg, v3(p.x, c.height(p.x, p.z), p.z), a, (1.0, 1.0), [1.0; 3], 0.0); }
    }
    { // the hole. The grass over it is left out in draw.js, so you look down past a lip of soil at the white liner and the bottom
        use crate::ball::{CUP, DEPTH};
        let first = m.count();
        for k in 0..=32 { let a = k as f32 / 32.0 * TAU; let d = v3(a.cos(), 0., a.sin()); let rim = c.pin + d * CUP; let top = c.height(rim.x, rim.z) + 0.014;
            for (y, col) in [(top, [0.30, 0.22, 0.13]), (top - 0.045, [0.17, 0.12, 0.07]), (top - 0.046, [0.93, 0.93, 0.90]), (c.pin.y - DEPTH, [0.46, 0.47, 0.47])] { m.vert(v3(rim.x, y, rim.z), d * -1.0, [col[0], col[1], col[2], 1.0], GLOW, 0.0); } }
        for k in 0..32 { for j in 0..3 { let q = first + k * 4 + j; m.i.extend_from_slice(&[q, q + 4, q + 5, q, q + 5, q + 1]); } }
        let floor: Vec<V3> = (0..32).map(|k| { let a = k as f32 / 32.0 * TAU; c.pin + v3(a.cos() * CUP, -DEPTH, a.sin() * CUP) }).collect();
        m.face(&floor, [0.30, 0.31, 0.31], 1.0, GLOW);
        m.disc(c, c.pin.x, c.pin.z, (CUP, CUP + 0.022), 0.014, [0.98, 0.98, 0.95], 1.0);
    }
    for v in c.hole.vents { for k in 0..150 {
        let (a, r) = (hash(k, 71) * TAU, v.2 * hash(k, 72).sqrt());
        let (x, z, w) = (v.0 + a.cos() * r, v.1 + a.sin() * r, 0.09 + 0.1 * hash(k, 73));
        let (p, tall) = (hash(k, 74), 2.5 + 4.0 * hash(k, 75));
        let q = [(-w, 0.), (w, 0.), (w, tall), (-w, tall)].map(|o| m.vert(v3(x + o.0, o.1, z), UP, [p, v.3, v.4, 0.], STREAK, 0.0));
        m.i.extend_from_slice(&[q[0], q[1], q[2], q[0], q[2], q[3]]);
    } }
    m
}

/// Leaf colours are grey in the models, so these are what the lit side of a crown should look like, times this.
fn leaf(r: f32, g: f32, b: f32) -> Col { times(rgb(r, g, b), 1.3) }

/// Trees, plants, rocks and everything else that stands still on the hole or floats near it. `coast` is points on the edge and the way out from each.
fn dress(c: &Course, m: &mut Mesh, coast: &[(V3, V3)]) {
    let look = c.look; let snow = SNOW[look]; let (x0, z0, x1, z1) = c.bounds();
    let salt = c.hole.pin.0 as i32 * 31 + c.hole.pin.1 as i32 + look as i32 * 5000;
    let on = |x: f32, z: f32| v3(x, c.height(x, z), z);
    let greens = [leaf(0.52, 0.56, 0.20), leaf(0.36, 0.60, 0.20), leaf(0.24, 0.44, 0.38)][look];
    for (n, t) in c.trees.iter().enumerate() {
        let s = salt + n as i32 * 17; let (yaw, pick, shade) = (hash(s, 10) * TAU, hash(s, 11), 0.86 + 0.28 * hash(s, 12));
        if t.pine {
            let tint = [leaf(0.22, 0.40, 0.20), leaf(0.17, 0.42, 0.24), leaf(0.16, 0.34, 0.33)][look];
            m.stand(if pick < 0.5 { K::pine } else { K::pine2 }, t.p, yaw, (t.r * 1.1 / 3.0, t.top() / 11.7), times(tint, shade), snow);
        } else {
            let (k, tint) = match look {
                0 if pick < 0.36 => (K::oak, leaf(0.60, 0.62, 0.20)),
                0 if pick < 0.70 => (K::oak2, leaf(0.90, 0.56, 0.12)),
                0 if pick < 0.88 => (K::oak, leaf(0.82, 0.32, 0.12)),
                0 => (K::birch, leaf(0.94, 0.72, 0.20)),
                1 if pick < 0.42 => (K::oak, leaf(0.36, 0.60, 0.18)),
                1 if pick < 0.60 => (K::birch, leaf(0.50, 0.68, 0.26)),
                1 => (K::blossom, leaf(0.98, 0.70, 0.80)),
                _ => (K::birch, leaf(0.34, 0.56, 0.54)),
            };
            m.stand(k, t.p, yaw, (t.r / 2.6, t.h / 6.9), times(tint, shade), snow);
        }
    }
    // plants and rocks, thickest near the edge
    let clear = |x: f32, z: f32, gap: f32| c.water(x, z) > gap && c.sand(x, z) > gap && c.green(x, z) > 2.0 + gap && x.hypot(z) > 5.5 && c.hole.drums.iter().all(|d| (x - d.0).hypot(z - d.1) > d.2 + gap);
    let wild = |x: f32, z: f32, gap: f32| { let e = c.edge(x, z); e < -0.7 && e > -6.2 && clear(x, z, gap) };
    let blooms = [[rgb(1.0, 0.72, 0.20), rgb(0.96, 0.42, 0.20)], [rgb(1.0, 0.66, 0.82), rgb(0.66, 0.60, 1.0)], [rgb(0.62, 0.78, 1.0), rgb(0.85, 0.90, 1.0)]][look];
    let area = (x1 - x0) * (z1 - z0); let tries = (area * 0.16) as i32;
    for k in 0..tries {
        let (x, z) = (x0 + (x1 - x0) * hash(k, salt + 7), z0 + (z1 - z0) * hash(k, salt + 8));
        if !wild(x, z, 0.9) || c.trees.iter().any(|t| (x - t.p.x).hypot(z - t.p.z) < 0.9) { continue; }
        let s = salt + k; let (yaw, size, pick, shade) = (hash(s, 21) * TAU, 0.75 + 0.55 * hash(s, 22), hash(s, 23), 0.85 + 0.3 * hash(s, 24)); let p = on(x, z);
        // things grow in patches
        let patch = noise(v3(x * 0.07, salt as f32, z * 0.07)); let pick = pick * 0.6 + patch * 0.4;
        let (what, w) = match pick {
            v if v < 0.17 => ([K::rock0, K::rock1, K::rock2][(hash(s, 25) * 2.99) as usize], 0.25 + 0.6 * hash(s, 26).powi(2)),
            v if v < 0.28 => (K::bush, 0.55 + 0.45 * hash(s, 26)),
            v if v < 0.40 => (K::fern, size),
            v if v < 0.55 => (K::flowers, size),
            v if v < 0.62 && look == 0 => (K::pampas, size),
            v if v < 0.605 && look == 2 => (K::crystal, 0.45 + 0.5 * hash(s, 26)),
            _ => (K::tuft, size * 1.1),
        };
        if (what as u32) < K::reeds as u32 && c.edge(x, z) < -4.6 { continue; } // nothing big on the line of a low shot
        let tint = if what == K::flowers { blooms[(k & 1) as usize] } else { times(greens, shade) };
        m.stand(what, p, yaw, (w, w * (0.85 + 0.3 * hash(s, 27))), tint, snow);
    }
    // round the ponds
    for (n, w) in c.ponds.iter().enumerate() {
        let s = salt + n as i32 * 131; let around = |a: f32, out: f32| { let mut r = w.2 * 0.7; while c.water(w.0 + a.sin() * r, w.1 + a.cos() * r) < out && r < w.2 * 1.5 { r += 0.1; } (w.0 + a.sin() * r, w.1 + a.cos() * r) };
        for k in 0..(w.2 * 1.7) as i32 { let a = hash(s, k * 5) * TAU; let near = noise(v3(a.sin() * 2.0, n as f32 * 5.0, a.cos() * 2.0)); if near < 0.45 { continue; } let (x, z) = around(a, -0.35); if c.edge(x, z) > -0.8 { continue; } m.stand(K::reeds, v3(x, w.3, z), a * 3.0, (0.9 + 0.5 * hash(s, k * 5 + 1), 0.8 + 0.5 * hash(s, k * 5 + 2)), times(greens, 1.1), 0.0); }
        if look < 2 { for k in 0..(w.2 * 0.5) as i32 { let (x, z) = around(hash(s, k * 5 + 900) * TAU, -2.2 - 2.0 * hash(s, k * 5 + 901)); if c.edge(x, z) > -2.4 { continue; } m.stand(K::lily, v3(x, w.3 + 0.01, z), k as f32 * 2.4, (1.0 + 0.4 * hash(s, k + 950), 1.0), rgb(1.0, 0.62, 0.78), 0.0); } }
        if look == 1 && hash(s, 31) < 0.7 { let a = hash(s, 32) * TAU; let (x, z) = around(a, -0.5); if c.edge(x, z) < -1.5 { m.stand(K::heron, v3(x, w.3, z), a + 1.2, (1.0, 1.0), [1.0; 3], 0.0); } }
    }
    for (n, b) in c.hole.sand.iter().enumerate() { let a = hash(salt, 40 + n as i32) * TAU; let mut r = b.2; while c.sand(b.0 + a.sin() * r, b.1 + a.cos() * r) < 0.5 { r += 0.2; } m.stand(K::rake, on(b.0 + a.sin() * r, b.1 + a.cos() * r), a + 1.5, (1.0, 1.0), [1.0; 3], 0.0); }
    // round the tee. x is to the left
    let gold = rgb(1.0, 0.74, 0.20); let hand = if hash(salt, 50) < 0.5 { 1.0 } else { -1.0 };
    for x in [-2.3, 2.3] { m.stand(K::marker, on(x, 0.35), 0.0, (1.0, 1.0), gold, 0.0); }
    m.stand(K::bag, on(3.3, 1.3), 2.6, (1.1, 1.1), [rgb(0.86, 0.28, 0.20), rgb(0.20, 0.45, 0.80), rgb(0.30, 0.70, 0.62)][look], 0.0);
    m.stand(K::sign, on(hand * 6.2, 3.4), PI - hand * 0.5, (1.15, 1.15), [1.0; 3], snow);
    m.stand(K::bench, on(hand * -8.6, 4.6), hand * (PI * 0.5 + 0.25), (1.1, 1.1), [1.0; 3], snow);
    for p in lamps(c) { m.stand(K::lantern, p, (p.x - c.pin.x).atan2(p.z - c.pin.z), (1.25, 1.25), [1.0; 3], 0.0); }
    // water running out of the rock, here and on islands a long way off
    let tall = [16.0, 30.0, 22.0][look];
    for k in 0..[1, 4, 2][look] { let (p, o) = coast[(hash(salt, 60 + k) * (coast.len() - 1) as f32) as usize]; if o.len() < 0.5 { continue; } m.stand(K::falls, p + o * 0.1 - v3(0., 1.3, 0.), o.x.atan2(o.z), (1.6 + 2.2 * hash(salt, 64 + k), tall), [1.0; 3], 0.0); }
    for (k, (o, r, what)) in isles(c).into_iter().enumerate() {
        let s = salt + k as i32; let yaw = (x0 * 0.5 + x1 * 0.5 - o.x).atan2(z0 * 0.4 + z1 * 0.6 - o.z) + (hash(s, 70) - 0.5) * 1.6; let g = r / 24.0;
        m.stand(what, o, yaw, (g, g), [leaf(0.86, 0.60, 0.20), leaf(0.46, 0.66, 0.24), leaf(0.24, 0.46, 0.44)][look], snow);
        if hash(s, 71) < [0.25, 0.7, 0.4][look] { let f = v3(yaw.sin(), 0., yaw.cos()); m.stand(K::falls, o + f * (r * 0.93) - UP * (1.6 * g), yaw, (r * 0.22, r * 1.6), [1.0; 3], 0.0); }
    }
}
use core::f32::consts::PI;
/// Other islands a long way off, to give the sky some depth: where, how wide, and which model.
fn isles(c: &Course) -> Vec<(V3, f32, K)> {
    let (x0, z0, x1, z1) = c.bounds(); let salt = c.hole.pin.0 as i32 * 31 + c.hole.pin.1 as i32 + c.look as i32 * 5000;
    let sets = [[K::isle1, K::isle0, K::isle2, K::isle0], [K::isle4, K::isle1, K::isle0, K::isle2], [K::isle3, K::isle0, K::isle2, K::isle3]][c.look];
    (0..12).map(|k| {
        let (side, r) = (if k % 2 == 0 { 1.0 } else { -1.0 }, 14.0 + 26.0 * hash(k, salt + 20));
        let o = v3(if side > 0.0 { x1 } else { x0 } + side * (80.0 + 230.0 * hash(k, salt + 21)), -26.0 + 44.0 * hash(k, salt + 22), z0 + (z1 - z0 + 260.0) * (k as f32 + hash(k, salt + 23)) / 11.0);
        (if k == 10 { v3((x0 + x1) * 0.5 + 60.0, 4.0, z1 + 300.0) } else if k == 11 { v3((x0 + x1) * 0.5 - 95.0, -12.0, z1 + 170.0) } else { o }, r, sets[((k / 2 + k % 2 * 2) % 4) as usize])
    }).collect()
}
/// Where the lanterns stand: beside the tee, by the green, and every so often along the way. They only shine on the dark course, but they look nice anywhere.
fn lamps(c: &Course) -> Vec<V3> {
    let salt = c.hole.pin.0 as i32 * 7 + c.look as i32 * 91; let mut l: Vec<V3> = vec![]; let (x0, z0, x1, z1) = c.bounds();
    let gap = [70.0, 70.0, 26.0][c.look];
    for k in 0..900 {
        let (x, z) = if k < 40 { let a = hash(k, salt) * TAU; let r = c.hole.green + 4.0; (c.pin.x + a.sin() * r, c.pin.z + a.cos() * r) } else { (x0 + (x1 - x0) * hash(k, salt + 1), z0 + (z1 - z0) * hash(k, salt + 2)) };
        let e = c.edge(x, z); if e > -1.4 || (k >= 40 && e < -5.8) || x.hypot(z) < 8.0 || c.green(x, z) < 2.6 || c.water(x, z) < 1.0 || c.sand(x, z) < 1.0 { continue; }
        if c.hole.drums.iter().any(|d| (x - d.0).hypot(z - d.1) < d.2 + 1.5) || c.trees.iter().any(|t| (x - t.p.x).hypot(z - t.p.z) < 2.4) || l.iter().any(|p| (x - p.x).hypot(z - p.z) < gap) { continue; }
        l.push(v3(x, c.height(x, z), z)); if l.len() == 24 { break; }
    }
    l
}
/// What the grass and the lighting need to know about the ground, a point per metre: how wide and high the picture is, then for each point
/// (height, metres into the rough, metres into any turf that isn't a green) and, as bytes, (lamp light, open sky, crystal light).
pub struct Field { pub w: usize, pub h: usize, pub ground: Vec<f32>, pub light: Vec<u8> }
pub fn field(c: &Course, props: &[f32]) -> Field {
    let (x0, z0, x1, z1) = c.bounds(); let (w, h) = ((x1 - x0) as usize + 1, (z1 - z0) as usize + 1);
    let mut f = Field { w, h, ground: Vec::with_capacity(w * h * 4), light: vec![0; w * h * 4] };
    for j in 0..h { for i in 0..w {
        let (x, z) = (x0 + i as f32, z0 + j as f32);
        let drums = c.hole.drums.iter().map(|d| (x - d.0).hypot(z - d.1) - d.2 - 0.4).fold(1e3, f32::min);
        let bare = (c.sand(x, z) - 0.10).min(c.water(x, z) - 0.15).min(drums).min(-0.05 - c.edge(x, z)); let e = c.green(x, z);
        f.ground.extend_from_slice(&[c.height(x, z), bare.min(c.edge(x, z) + 7.0).min(e - 1.8).min(x.hypot(z) - 4.8), bare.min(e - 0.1), 0.0]);
        f.light[(j * w + i) * 4 + 1] = 255;
    } }
    let mut spot = |p: V3, r: f32, ch: usize, much: &dyn Fn(f32) -> f32| {
        let (ci, cj) = (p.x - x0, p.z - z0);
        for j in (cj - r).max(0.0) as usize..((cj + r) as usize + 1).min(h) { for i in (ci - r).max(0.0) as usize..((ci + r) as usize + 1).min(w) {
            let d = (i as f32 - ci).hypot(j as f32 - cj); if d >= r { continue; }
            let q = &mut f.light[(j * w + i) * 4 + ch]; let v = much(d / r); *q = if ch == 1 { (*q as f32 * (1.0 - v)) as u8 } else { (*q as f32 + 255.0 * v).min(255.0) as u8 };
        } }
    };
    for t in &c.trees { spot(t.p, t.r * if t.pine { 1.25 } else { 1.6 }, 1, &|d| if t.pine { 0.62 } else { 0.42 } * (1.0 - d * d).powi(2)); }
    let fall = |d: f32| (1.0 - d * d).powi(2) / (1.0 + 9.0 * d * d);
    for p in lamps(c) { spot(p, 13.0, 0, &fall); }
    for q in props.chunks(17) {
        let o = v3(q[10], q[11], q[12]); let size = q[1].hypot(q[3]);
        if q[0] == K::crystal as u32 as f32 { spot(o, 7.0 * size, 2, &fall); } else if q[0] == K::bush as u32 as f32 { spot(o, 1.5 * size, 1, &|d| 0.6 * (1.0 - d * d)); }
    }
    f
}
/// Lumpy noise that repeats every 64 steps in 3D, two bytes a point: soft bumps, and round cauliflower ones. For the clouds.
pub fn puffs() -> Vec<u8> {
    const N: i32 = 64;
    let value = |x: f32, y: f32, z: f32, n: i32, salt: i32| {
        let e = |t: f32| t * t * t * (t * (t * 6.0 - 15.0) + 10.0); let (i, j, k) = (x as i32, y as i32, z as i32); let (fx, fy, fz) = (e(x.fract()), e(y.fract()), e(z.fract()));
        let at = |a: i32, b: i32, c: i32| hash((i + a) % n + ((j + b) % n) * 97 + salt, (k + c) % n); let l = |a: f32, b: f32, t: f32| a + (b - a) * t;
        l(l(l(at(0, 0, 0), at(1, 0, 0), fx), l(at(0, 1, 0), at(1, 1, 0), fx), fy), l(l(at(0, 0, 1), at(1, 0, 1), fx), l(at(0, 1, 1), at(1, 1, 1), fx), fy), fz)
    };
    let lump = |x: f32, y: f32, z: f32, n: i32| {
        let (i, j, k) = (x as i32, y as i32, z as i32); let mut near = 9f32;
        for a in -1..=1 { for b in -1..=1 { for c in -1..=1 { let q = ((i + a).rem_euclid(n) + (j + b).rem_euclid(n) * 53, (k + c).rem_euclid(n)); let at = v3((i + a) as f32 + hash(q.0, q.1), (j + b) as f32 + hash(q.0, q.1 + 300), (k + c) as f32 + hash(q.0, q.1 + 600)); near = near.min((at - v3(x, y, z)).dot(at - v3(x, y, z))); } } }
        1.0 - near.sqrt().min(1.0)
    };
    let mut o = Vec::with_capacity((N * N * N * 2) as usize);
    for k in 0..N { for j in 0..N { for i in 0..N {
        let (x, y, z) = (i as f32 / N as f32, j as f32 / N as f32, k as f32 / N as f32);
        let soft: f32 = [(4, 0.52), (8, 0.27), (16, 0.14), (32, 0.07)].iter().map(|&(n, a)| a * value(x * n as f32, y * n as f32, z * n as f32, n, n * 1009)).sum();
        let round = lump(x * 5.0, y * 5.0, z * 5.0, 5) * 0.65 + lump(x * 11.0, y * 11.0, z * 11.0, 11) * 0.35;
        o.extend_from_slice(&[(soft * 255.0) as u8, (round * 255.0) as u8]);
    } } }
    o
}

/// How big to draw a ball this far away, so you never lose it.
pub fn ball_size(away: f32) -> f32 { (away * 0.0088).clamp(crate::ball::RADIUS, 0.8) }

fn club(m: &mut Mesh, g: &Game, r: f32) {
    use crate::ball::PUTTER;
    let (t, power) = match g.swing { Some((t, p)) => (t, p), None if g.phase == Phase::Aim => (-1.0, g.pull), _ => return };
    if t > 0.8 { return; }
    let putt = g.club == PUTTER; let most = if putt { 0.55 } else { 2.3 };
    let back = power.sqrt() * most;
    let angle = if t < 0.0 { -back } else if t < SWING { -back * (1.0 - (t / SWING).powf(2.4)) } else { back * 1.1 * (1.0 - (-(t - SWING) * 8.0).exp()) };
    let (f, left) = (v3(g.yaw.sin(), 0., g.yaw.cos()), v3(g.yaw.cos(), 0., -g.yaw.sin()));
    let what = match g.club { 0 => K::driver, 1 | 2 => K::wood, 3..=5 => K::iron, PUTTER => K::putter, _ => K::wedge };
    // the club swings round the player's hands, which are where kit.py puts the grip
    let head = g.from - f * (r + if g.club < 3 { 0.075 } else { 0.03 }) + UP * 0.012;
    let hands = head + left * 0.85 + v3(0., 1.45, 0.) - f * 0.1;
    let axis = (head - hands).cross(f).norm();
    m.prop(what, [left, UP, f].map(|v| spin(v, axis, angle)), hands + spin(head - hands, axis, angle), [1.0; 3], 0.0);
}
/// Balloons, birds, ducks and windmills.
fn life(m: &mut Mesh, c: &Course, t: f32) {
    let (x0, z0, x1, z1) = c.bounds(); let salt = c.hole.pin.0 as i32 * 31 + c.hole.pin.1 as i32 + c.look as i32 * 5000; let look = c.look;
    let colours = [rgb(0.93, 0.30, 0.16), rgb(0.16, 0.42, 0.78), rgb(0.98, 0.74, 0.20), rgb(0.16, 0.62, 0.52), rgb(0.62, 0.32, 0.72)];
    for k in 0..[4, 3, 2][look] {
        let s = salt + k * 7; let side = if k % 2 == 0 { 1.0 } else { -1.0 }; let a = t * 0.02 + k as f32;
        let p = v3((x0 + x1) * 0.5 + side * ((x1 - x0) * 0.5 + 45.0 + 120.0 * hash(s, 80)) + 16.0 * a.sin(), c.top + 6.0 + 34.0 * hash(s, 81) + 1.5 * (t * 0.23 + k as f32 * 2.0).sin(), z0 + (z1 - z0 + 130.0) * (0.3 + 0.75 * (k as f32 + hash(s, 82)) / 4.0) + 12.0 * (a * 0.8).cos());
        m.stand(K::balloon, p, a * 0.7, (1.0, 1.0), colours[((salt + k) as usize) % 5], 0.0);
    }
    for k in 0..12 { // two loose flocks that glide, flap and circle
        let (flock, n) = (k / 6, k % 6); let s = salt + 300 + flock; let dir = if flock == 0 { 1.0 } else { -1.0 }; let r = 34.0 + 26.0 * hash(s, 1) + 2.6 * n as f32;
        let a = dir * (t * 7.0 / r + n as f32 * 0.10) + hash(s, 2) * TAU; let mid = v3((x0 + x1) * 0.5 + 40.0 * (hash(s, 3) - 0.5), c.top + 15.0 + 9.0 * hash(s, 4), z0 + (z1 - z0) * (0.35 + 0.5 * hash(s, 5)));
        let p = mid + v3(a.sin() * r, 1.6 * (t * 0.5 + n as f32 * 1.3).sin() + (n as f32 * 2.4).sin() * 1.4, a.cos() * r);
        let f = v3(a.cos() * dir, 0., -a.sin() * dir); let left = UP.cross(f); let bank = 0.32 * -dir; let (left, up) = (left * bank.cos() + UP * bank.sin(), UP * bank.cos() - left * bank.sin());
        let beat = smooth(-0.1, 0.4, (t * 0.35 + n as f32 * 1.7 + flock as f32).sin()); let w = 0.12 + 0.55 * beat * (t * 9.0 + n as f32 * 2.0).sin(); let size = 1.5;
        m.prop(K::bird, [left * size, up * size, f * size], p, [1.0; 3], 0.0);
        for side in [1.0, -1.0] { m.prop(K::wing, [(left * (side * w.cos()) + up * w.sin()) * size, (up * w.cos() - left * (side * w.sin())) * size, f * size], p, [1.0; 3], 0.0); }
    }
    if look < 2 { for (n, w) in c.ponds.iter().enumerate() { for k in 0..3 {
        let a = t * 0.05 * (1.0 + 0.2 * k as f32) + n as f32 * 1.7 + k as f32 * 0.28; let r = w.2 * (0.42 + 0.05 * k as f32); let bob = 0.012 * (t * 1.7 + k as f32 * 2.0 + n as f32).sin();
        if c.edge(w.0 + a.sin() * r, w.1 + a.cos() * r) > -1.0 { continue; }
        m.stand(K::duck, v3(w.0 + a.sin() * r, w.3 + bob, w.1 + a.cos() * r), a + TAU * 0.25, (1.15, 1.15), [1.0; 3], 0.0);
    } } }
    for (o, r, what) in isles(c) { if what == K::isle1 { // the sails sit where kit.py puts the windmill's axle
        let i = m.props.len(); let g = r / 24.0; m.stand(K::sails, o, 0.0, (g, g), [1.0; 3], 0.0);
        let s = salt + (isles(c).iter().position(|q| q.0 == o).unwrap_or(0)) as i32; let yaw = (x0 * 0.5 + x1 * 0.5 - o.x).atan2(z0 * 0.4 + z1 * 0.6 - o.z) + (hash(s, 70) - 0.5) * 1.6;
        let (f, l) = (v3(yaw.sin(), 0., yaw.cos()), v3(yaw.cos(), 0., -yaw.sin())); let b = t * 0.5; let at = o + (UP * 10.9 + f * 3.1) * g; m.props.truncate(i);
        m.prop(K::sails, [(l * b.cos() + UP * b.sin()) * g, (UP * b.cos() - l * b.sin()) * g, f * g], at, [1.0; 3], 0.0);
    } }
}

/// The things that move. `now` is where the ball is between two physics steps.
pub fn moving(g: &Game, t: f32, now: V3) -> Mesh {
    let mut m = Mesh::default();
    let small = ico(1);
    let c = &g.course;
    life(&mut m, c, t);
    let away = |p: V3| (p - g.eye).len();
    let play = !g.showcase;
    // someone lifts the flag out as a putt gets close
    let seen = if g.club == crate::ball::PUTTER && play { smooth(2.5, 6.0, (now - c.pin).hlen()) } else { 1.0 };
    if seen > 0.01 { // the flag ripples downwind, and grows with distance so it can be found
        let foot = c.pin + v3(0., 1.2 * (1.0 - seen), 0.);
        let s = (away(c.pin) / 55.0).clamp(1.0, 4.0);
        let d = v3(g.wind.x, 0., g.wind.z).norm();
        for k in 0..8 {
            let q = |k: usize, low: bool| { let f = k as f32 / 8.0; foot + d * (f * 1.45 * s) + v3(d.z, 0., -d.x) * (0.17 * s * f * (f * 7.0 - t * 6.5).sin()) + v3(0., 3.2 + s * (0.86 - f * 0.12 - if low { 0.86 * (1.0 - f * 0.28) } else { 0.0 }), 0.) };
            m.face(&[q(k, true), q(k + 1, true), q(k + 1, false), q(k, false)], [0.94, 0.27, 0.20], seen, GLOW);
        }
        m.tube(&[(foot - v3(0., crate::ball::DEPTH, 0.), 0.03 * s), (foot + v3(0., 3.2 + 0.88 * s, 0.), 0.028 * s)], 6, [0.97, 0.96, 0.92], seen, GLOW);
    }
    for r in g.rings.iter().filter(|r| r.on && play) {
        let (f, side) = (v3(r.yaw.sin(), 0., r.yaw.cos()), v3(-r.yaw.cos(), 0., r.yaw.sin()));
        let col = RING_COLOURS[r.gives as usize]; let thick = 0.20 + 0.05 * (t * 2.2).sin();
        let first = m.count();
        for k in 0..=40 { let a = k as f32 / 40.0 * TAU; let o = side * a.cos() + UP * a.sin();
            // light runs round the hoop
            let shine = 0.35 * (0.5 + 0.5 * (a * 2.0 - t * 2.6).sin()).powi(6);
            for j in 0..=8 { let b = j as f32 / 8.0 * TAU; let n = o * b.cos() + f * b.sin(); let c = times(mix(col, [1.0; 3], shine), 1.25 + shine); m.vert(r.p + o * r.r + n * thick, n, [c[0], c[1], c[2], 1.0], GLOW, 0.0); } }
        for k in 0..40 { for j in 0..8 { let q = first + k * 9 + j; m.i.extend_from_slice(&[q, q + 9, q + 10, q, q + 10, q + 1]); } }
        for k in 0..6 { // sparks drifting inside
            let a = k as f32 * 1.047 + t * 0.5; let w = r.r * (0.35 + 0.3 * (t * 0.9 + k as f32 * 2.0).sin()); let p = r.p + side * (a.cos() * w) + UP * (a.sin() * w); m.ball(&small, p, 0.10, times(mix(col, [1.0; 3], 0.5), 1.6)); }
    }
    // specks carried on the wind around the camera: longer and faster in a stronger wind
    if g.wind.len() > 0.4 && play { for k in 0..34 {
        let near = |axis: i32, eye: f32, blown: f32, size: f32| eye - size * 0.5 + (hash(k, axis) * size + blown - eye).rem_euclid(size);
        let p = v3(near(31, g.eye.x, g.wind.x * t * 1.6, 50.), g.eye.y - 5. + 12. * hash(k, 32) + 0.4 * (t * 1.3 + k as f32).sin(), near(33, g.eye.z, g.wind.z * t * 1.6, 50.));
        if away(p) < 9.0 { continue; }
        let (d, up) = (g.wind.norm() * (0.10 + 0.07 * g.wind.len()), v3(0., 0.022, 0.));
        m.face(&[p - d - up, p + d - up, p + d + up, p - d + up], [1.0, 1.0, 1.0], 0.5, GLOW);
    } }
    // what the season blows about: leaves, petals or snow, tumbling as they fall
    let (n, size, cols) = [(16, 0.055, [[0.93, 0.55, 0.16], [0.80, 0.30, 0.12]]), (26, 0.036, [[1.0, 0.80, 0.88], [1.0, 0.92, 0.95]]), (90, 0.016, [[0.92, 0.96, 1.0], [0.92, 0.96, 1.0]])][c.look];
    for k in 0..n {
        let near = |axis: i32, eye: f32, blown: f32, size: f32| eye - size * 0.5 + (hash(k, axis) * size + blown - eye).rem_euclid(size); let a = t * (1.2 + hash(k, 44)) + k as f32;
        let p = v3(near(41, g.eye.x, g.wind.x * t * 0.7 + (t * 0.8 + k as f32).sin() * 0.6, 26.), near(42, g.eye.y, -t * (0.5 + 0.4 * hash(k, 45)), 12.), near(43, g.eye.z, g.wind.z * t * 0.7 + (t * 0.7 + k as f32 * 2.0).cos() * 0.6, 26.));
        if away(p) < 2.2 || c.edge(p.x, p.z) < 0.0 && p.y < c.height(p.x, p.z) { continue; }
        let (x, y) = (v3(a.cos(), a.sin() * 0.6, a.sin()) * size, v3(-a.sin() * 0.5, (a * 1.3).cos(), a.cos() * 0.7) * size); m.face(&[p - x, p - y, p + x, p + y], cols[k as usize & 1], 0.95, GLOW);
    }
    for b in &g.bits { let a = b.life * 9.0 + b.size * 90.0; let (x, y) = (v3(a.cos(), a.sin() * 0.5, a.sin()) * b.size, v3(-a.sin() * 0.4, a.cos(), a.cos() * 0.6) * b.size); m.face(&[b.p - x - y, b.p + x - y, b.p + x + y, b.p - x + y], b.col.map(|c| c.max(0.0).powf(0.6)), (b.life * 3.0).min(1.0), GLOW); }
    if !play { return m; }
    for (k, o) in g.others.iter().enumerate() { if let Some((p, _)) = o { let r = ball_size(away(*p)); m.stand(K::ball, *p + v3(0., r, 0.), 0.0, (r, r), FRIENDS[k].map(|c| c.powf(2.2)), 0.0); } }
    let r = if g.ball.cup { crate::ball::RADIUS } else { ball_size(away(now)) };
    let p = now + v3(0., r, 0.);
    if c.edge(p.x, p.z) < 0.0 && now.y > c.height(p.x, p.z) + 0.3 { m.disc(c, p.x, p.z, (0.0, r * 1.2), 0.03, [0.04, 0.09, 0.05], 0.35); }
    club(&mut m, g, r);
    if g.phase != Phase::Lost || p.y > CLOUDS { m.prop(K::ball, g.turned.map(|v| v * r), p, g.paint.map(|c| c.powf(2.2)), 0.0); }
    if g.phase == Phase::Moving && g.trail.len() > 1 { // a ribbon that thins out behind the ball
        let first = m.count(); let n = g.trail.len(); let tint = mix(g.paint, [1.0; 3], 0.3);
        for (k, &q) in g.trail.iter().chain([&now]).enumerate() {
            let next = if k + 1 < n { g.trail[k + 1] } else { now }; let prev = g.trail[k.saturating_sub(1).min(n - 1)];
            let f = (1.0 - (n - k.min(n)) as f32 / 70.0).max(0.0); let side = (next - prev).cross(q - g.eye).norm() * (ball_size(away(q)) * 0.62 * f);
            let q = q + v3(0., r, 0.);
            for s in [1.0, -1.0] { m.vert(q + side * s, UP, [tint[0], tint[1], tint[2], 0.75 * f * f], GLOW, 0.0); }
        }
        for k in 0..n as u32 { let q = first + k * 2; m.i.extend_from_slice(&[q, q + 1, q + 3, q, q + 3, q + 2]); }
    }
    if g.phase == Phase::Aim && !g.overview && g.swing.is_none() {
        // arrows on the ground point the way the ball will set off, and more of them light up with power. They don't give away where it ends up
        let live = g.pull > 0.0; let putt = g.club == crate::ball::PUTTER;
        let col = if live { mix([1.0, 0.92, 0.55], [1.0, 0.36, 0.20], smooth(0.55, 1.0, g.pull)) } else { [1.0; 3] };
        let (f, side) = (v3(g.yaw.sin(), 0., g.yaw.cos()), v3(-g.yaw.cos(), 0., g.yaw.sin()));
        let (gap, w) = if putt { (0.36, 0.15) } else { (0.78, 0.36) };
        for k in 0..if live { 2 + (g.pull * 5.99) as usize } else { 3 } {
            let far = r * 2.0 + gap * (k as f32 + 0.8);
            if putt && far + gap > g.to_pin() { break; } // leave the hole clear
            let glow = 0.80 + 0.20 * (k as f32 * 0.9 - t * 7.0).sin();
            let q = |x: f32, z: f32| { let p = now + f * (far + z * w) + side * (x * w); (c.edge(p.x, p.z) < 0.0).then(|| v3(p.x, c.height(p.x, p.z) + 0.03, p.z)) };
            for s in [-1.0, 1.0] { if let [Some(a), Some(b), Some(d), Some(e)] = [q(0., 1.0), q(0., 0.15), q(s, -0.75), q(s, 0.1)] { m.face(&[a, b, d, e], col, if live { glow } else { 0.75 }, GLOW); } }
        }
    }
    m
}

/// The sun's own view of the hole, for shadows: a matrix, and how big a picture it needs.
pub fn light(c: &Course) -> (M4, f32, f32) {
    let l = sun(c.look); let f = l * -1.0;
    let r = f.cross(v3(0., 0., 1.)).norm(); let u = r.cross(f);
    let (x0, z0, x1, z1) = c.bounds();
    let low = c.hole.land.iter().fold(1e9, |a: f32, l| a.min(l.2).min(l.5)) - 4.0;
    let (mut a, mut b) = ([1e9f32; 3], [-1e9f32; 3]);
    for k in 0..8 { let p = v3(if k & 1 == 0 { x0 } else { x1 }, if k & 2 == 0 { low } else { c.top + 12.0 }, if k & 4 == 0 { z0 } else { z1 }); for (i, d) in [r, u, f].iter().enumerate() { let q = p.dot(*d); a[i] = a[i].min(q); b[i] = b[i].max(q); } }
    let mut m = [0.0; 16];
    for (i, d) in [r, u, f].iter().enumerate() { let s = 2.0 / (b[i] - a[i]); m[i] = d.x * s; m[4 + i] = d.y * s; m[8 + i] = d.z * s; m[12 + i] = -(a[i] + b[i]) / (b[i] - a[i]); }
    m[15] = 1.0;
    (m, b[0] - a[0], b[1] - a[1])
}

/// The mini map: two dots per metre as red, green, blue and alpha, the tee at the bottom.
pub fn map(c: &Course) -> (usize, usize, Vec<u8>) {
    let (x0, z0, x1, z1) = c.bounds();
    let (w, h) = ((x1 - x0) as usize * 2, (z1 - z0) as usize * 2);
    let mut px = vec![0; w * h * 4];
    for j in 0..h { for i in 0..w {
        let (x, z) = (x1 - i as f32 * 0.5 - 0.25, z1 - j as f32 * 0.5 - 0.25);
        let e = c.edge(x, z); if e > 0.0 { continue; }
        let col: [u8; 3] = match c.ground(x, z) { _ if e > -1.2 => [240, 244, 232], Ground::Green => [178, 222, 118], Ground::Fairway => [112, 172, 74], Ground::Rough => [62, 116, 62], Ground::Sand => [240, 218, 164], Ground::Drum => [237, 92, 77], Ground::Water => [76, 158, 214] };
        px[(j * w + i) * 4..(j * w + i) * 4 + 4].copy_from_slice(&[col[0], col[1], col[2], 255]);
    } }
    for t in &c.trees { let (ci, cj) = ((x1 - t.p.x) * 2.0, (z1 - t.p.z) * 2.0); let r = t.r * 1.5; for j in (cj - r) as usize..(cj + r) as usize { for i in (ci - r) as usize..(ci + r) as usize { if (i as f32 - ci).hypot(j as f32 - cj) < r && i < w && j < h { px[(j * w + i) * 4..(j * w + i) * 4 + 4].copy_from_slice(&[34, 78, 46, 255]); } } } }
    (w, h, px)
}
