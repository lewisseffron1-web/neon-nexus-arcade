//! Turns the course and the ball into triangles. The browser only uploads and draws them.
use crate::ball::CLOUDS;
use crate::course::*;
use crate::game::*;
use crate::math::*;
use core::f32::consts::TAU;
use std::collections::HashMap;

/// 12 numbers per corner: position, normal, four extras, a kind and one more. What the extras mean depends on the kind:
/// turf: distance to the edge, green and sand, then (last) water. cliff: metres below the lip. lit, leaf: linear colour and shading,
/// then how much it sways. glow: screen colour and see-through. streak: start, bottom, top. blade: colour shift, and 0 at the root to 1 at the tip.
#[derive(Default)]
pub struct Mesh { pub v: Vec<f32>, pub i: Vec<u32>, /** the part of `i` that casts shadows */ pub cast: (usize, usize) }
const TURF: f32 = 0.0;
const LIT: f32 = 1.0;
const GLOW: f32 = 2.0;
const STREAK: f32 = 3.0;
const LEAF: f32 = 4.0;
const CLIFF: f32 = 5.0;
const BLADE: f32 = 6.0;
type Col = [f32; 3];
const UP: V3 = v3(0., 1., 0.);
/// Friends' ball colours, the same as in nimbus.js.
const FRIENDS: [Col; 8] = [[1., 0.42, 0.32], [0.36, 0.85, 1.], [1., 0.85, 0.3], [0.72, 0.55, 1.], [0.45, 0.95, 0.5], [1., 0.55, 0.8], [1., 0.65, 0.25], [0.75, 0.9, 0.95]];

/// Towards the sun (or the moon) on each course.
pub fn sun(look: usize) -> V3 { [v3(0.70, 0.46, 0.42), v3(0.52, 0.74, -0.30), v3(-0.58, 0.62, 0.36)][look].norm() }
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

    fn round_tree(&mut self, big: &Ico, small: &Ico, t: &Tree, look: usize, s: i32) {
        let pick = hash(s, 11);
        let (dark, light) = match look {
            0 if pick < 0.42 => (rgb(0.20, 0.33, 0.10), rgb(0.56, 0.66, 0.22)),
            0 if pick < 0.75 => (rgb(0.60, 0.30, 0.06), rgb(0.96, 0.70, 0.22)),
            0 => (rgb(0.48, 0.15, 0.08), rgb(0.90, 0.42, 0.18)),
            1 if pick < 0.70 => (rgb(0.10, 0.32, 0.10), rgb(0.50, 0.72, 0.24)),
            1 => (rgb(0.66, 0.34, 0.46), rgb(1.00, 0.82, 0.86)),
            _ => (rgb(0.12, 0.28, 0.32), rgb(0.44, 0.66, 0.66)),
        };
        let bark = if look == 1 && pick > 0.5 { rgb(0.78, 0.74, 0.68) } else { rgb(0.36, 0.25, 0.18) };
        let o = t.p + v3(0., t.h, 0.);
        let lean = v3(hash(s, 12) - 0.5, 0., hash(s, 13) - 0.5) * 0.9;
        self.tube(&[(t.p - v3(0., 0.5, 0.), 0.52), (t.p + v3(0., 0.35, 0.), 0.30), (t.p + lean * 0.5 + v3(0., t.h * 0.45, 0.), 0.21), (o, 0.12)], 8, bark, 1.0, LIT);
        for k in 0..3 { let a = k as f32 * 2.1 + pick * 6.0; let d = v3(a.cos(), 0.75, a.sin()); let from = t.p + lean * 0.5 + v3(0., t.h * (0.48 + 0.08 * k as f32), 0.); self.tube(&[(from, 0.13), (from + d * (t.r * 0.62), 0.05)], 5, bark, 1.0, LIT); }
        let leaf = |tone: f32| move |p: V3| { let up = smooth(-0.95, 0.95, (p.y - o.y) / t.r); (times(mix(dark, light, up * 0.8 + 0.2 * tone), 0.88 + 0.24 * tone), 0.42 + 0.58 * up) };
        self.blob(big, o, v3(0.74, 0.66, 0.74) * t.r, 0.16, leaf(0.4), LEAF, 0.5, o);
        for k in 0..11 { // clumps spread evenly round the crown
            let y = 0.92 - 1.42 * (k as f32 + 0.5) / 11.0; let a = k as f32 * 2.39996 + pick * TAU; let w = (1.0 - y * y).max(0.0).sqrt();
            let r = t.r * (0.40 + 0.14 * hash(s, 20 + k));
            let at = o + v3(a.cos() * w, y * 0.86, a.sin() * w) * (t.r * 0.62);
            self.blob(if r > 1.0 { big } else { small }, at, v3(r, r * 0.86, r), 0.20, leaf(hash(s, 40 + k)), LEAF, 0.6 + 0.4 * hash(s, 60 + k), o);
        }
    }
    fn pine(&mut self, t: &Tree, look: usize, s: i32) {
        let tall = t.top();
        let (dark, light) = [(rgb(0.07, 0.20, 0.13), rgb(0.27, 0.45, 0.20)), (rgb(0.04, 0.22, 0.16), rgb(0.20, 0.50, 0.30)), (rgb(0.05, 0.19, 0.22), rgb(0.19, 0.42, 0.42))][look];
        self.tube(&[(t.p - v3(0., 0.5, 0.), 0.42), (t.p + v3(0., 0.4, 0.), 0.25), (t.p + v3(0., tall * 0.8, 0.), 0.08)], 7, rgb(0.33, 0.23, 0.17), 1.0, LIT);
        let tiers = 7;
        for i in 0..tiers {
            let u = 0.15 + 0.80 * i as f32 / tiers as f32;
            let y = t.p.y + tall * u;
            let r = t.r * 1.18 * (1.0 - u).powf(0.85) * (0.92 + 0.16 * hash(s, 30 + i));
            let peak = v3(t.p.x, y + tall * 0.215, t.p.z);
            let points = 9; let twist = hash(s, 50 + i) * TAU;
            let rim = |k: i32| { // long boughs with gaps between them, drooping at the tips
                let a = twist + k as f32 / (points * 2) as f32 * TAU; let out = k % 2 == 0;
                let r = r * if out { 0.94 + 0.16 * hash(s + i, 70 + k % (points * 2)) } else { 0.66 };
                (v3(t.p.x + a.cos() * r, y - if out { 0.10 * r + 0.12 } else { -0.16 * r }, t.p.z + a.sin() * r), out)
            };
            for k in 0..points * 2 {
                let (a, b) = (rim(k), rim(k + 1));
                let n = (b.0 - peak).cross(a.0 - peak).norm();
                let tone = 0.85 + 0.3 * hash(s + i * 7, k + 90);
                let snowy = look == 2 && hash(s + i * 3, k + 130) < 0.62;
                let mut tri = |q: V3, out: f32, shade: f32| { let c = mix(times(mix(dark, light, out), tone), rgb(0.90, 0.95, 1.0), if snowy { 0.25 + 0.6 * out } else { 0.0 }); self.vert(q, n, [c[0], c[1], c[2], shade], LEAF, u * 0.7) };
                let f = [tri(peak, 0.05, 0.55), tri(b.0, if b.1 { 0.95 } else { 0.35 }, 0.95), tri(a.0, if a.1 { 0.95 } else { 0.35 }, 0.95)];
                self.i.extend_from_slice(&f);
                let under = v3(t.p.x, y + 0.10 * r, t.p.z);
                self.face(&[under, a.0, b.0], times(dark, 0.9), 0.75, LEAF);
            }
        }
    }
}

const CELL: f32 = 1.4;
/// Everything on the hole that never moves.
pub fn world(c: &Course) -> Mesh {
    let mut m = Mesh::default();
    let (big, small) = (ico(2), ico(1));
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
    // from here on, things that cast shadows
    let from = m.i.len();
    let salt = c.hole.pin.0 as i32 * 31 + c.hole.pin.1 as i32 + c.look as i32 * 5000;
    for (n, t) in c.trees.iter().enumerate() { let s = salt + n as i32 * 17; if t.pine { m.pine(t, c.look, s); } else { m.round_tree(&big, &small, t, c.look, s); } }
    let mut spots = (0..).map(|k| (k, x0 + (x1 - x0) * hash(k, salt + 7), z0 + (z1 - z0) * hash(k, salt + 8))).take(9000);
    let wild = |x: f32, z: f32, gap: f32| { let e = c.edge(x, z); e < -1.0 && e > -6.0 && z > 8.0 && c.water(x, z) > gap && c.sand(x, z) > gap && c.green(x, z) > 2.0 + gap };
    let (mut bushes, mut rocks) = (0, 0);
    for (k, x, z) in spots.by_ref().take(1500) {
        if !wild(x, z, 1.0) { continue; }
        let p = v3(x, c.height(x, z), z); let (s, r) = (salt + k, 0.35 + 0.45 * hash(k, salt + 9));
        if bushes < 34 && k % 3 != 0 {
            bushes += 1;
            let (dark, light) = [(rgb(0.22, 0.30, 0.09), rgb(0.62, 0.62, 0.22)), (rgb(0.10, 0.30, 0.10), rgb(0.42, 0.64, 0.22)), (rgb(0.10, 0.25, 0.27), rgb(0.36, 0.56, 0.54))][c.look];
            let bloom = hash(s, 5) < 0.3;
            for b in 0..3 { let a = b as f32 * 2.1 + hash(s, 1) * 6.0; let o = p + v3(a.cos() * r * 0.8, r * (0.35 + 0.2 * hash(s, b)), a.sin() * r * 0.8);
                m.blob(&small, o, v3(r, r * 0.8, r), 0.22, |q| { let u = smooth(0.0, 1.5 * r, q.y - p.y); (if bloom && noise(q * 9.0) > 0.63 { rgb(0.98, 0.86, 0.90) } else { mix(dark, light, u) }, 0.45 + 0.55 * u) }, LEAF, 0.25, p); }
        } else if rocks < 26 {
            rocks += 1;
            m.blob(&small, p + v3(0., r * 0.15, 0.), v3(r * 1.3, r * 0.8, r), 0.45, |q| (times(rgb(0.60, 0.58, 0.55), 0.8 + 0.4 * noise(q * 2.0)), 0.0), LIT, 0.0, p);
        }
    }
    m.cast = (from, m.i.len() - from);
    // long grass and wild flowers in the rough
    for (k, x, z) in spots {
        if !wild(x, z, 0.4) { continue; }
        let s = salt + k; let p = v3(x, c.height(x, z), z); let flower = hash(s, 3) < 0.10;
        for b in 0..4 {
            let a = hash(s, 60 + b) * TAU; let o = p + v3(a.cos(), 0., a.sin()) * (0.24 * hash(s, 70 + b)); let tall = 0.22 + 0.38 * hash(s, 80 + b);
            let w = v3(-a.sin(), 0., a.cos()) * 0.036; let tip = o + v3(a.cos() * tall * 0.5, tall, a.sin() * tall * 0.5);
            let tone = 0.8 + 0.5 * hash(s, 90 + b);
            let q = [(o - w, 0.0), (o + w, 0.0), (tip, 1.0)].map(|(q, t)| m.vert(q, UP, [tone, t, 0., 0.], BLADE, t));
            m.i.extend_from_slice(&q);
            if flower && b == 0 { let c = [rgb(1.0, 0.86, 0.36), rgb(0.98, 0.96, 0.92), rgb(0.90, 0.60, 0.84)][(hash(s, 4) * 2.99) as usize]; let r = 0.045; m.face(&[tip + v3(-r, 0.01, 0.), tip + v3(0., 0.03, r), tip + v3(r, 0.01, 0.), tip + v3(0., 0.03, -r)], c, 1.0, LEAF); }
        }
    }
    // other islands far off, to give the sky some depth
    for k in 0..11 {
        let (side, r) = (if k % 2 == 0 { 1.0 } else { -1.0 }, 12.0 + 26.0 * hash(k, salt + 20));
        let o = v3(if side > 0.0 { x1 } else { x0 } + side * (90.0 + 260.0 * hash(k, salt + 21)), -26.0 + 40.0 * hash(k, salt + 22), z0 + (z1 - z0 + 260.0) * (k as f32 + hash(k, salt + 23)) / 11.0);
        let o = if k == 10 { v3((x0 + x1) * 0.5 + 60.0, 4.0, z1 + 330.0) } else { o };
        let first = m.count(); let sides = 22; let rows = [(0.0, 0.7), (0.45, 1.3), (0.80, 0.5), (0.98, -0.4), (1.0, -1.6), (0.82, -5.5), (0.55, -11.0), (0.28, -17.0), (0.0, -24.0)];
        for (n, &(w, y)) in rows.iter().enumerate() { for a in 0..=sides {
            let t = (a % sides) as f32 / sides as f32 * TAU; let d = v3(t.cos(), 0., t.sin());
            let wob = 0.72 + 0.56 * noise(d * 1.6 + v3(k as f32 * 9.0, if n > 4 { n as f32 } else { 0.0 }, 0.));
            m.vert(o + d * (w * r * wob) + v3(0., y * r / 24.0 * if n > 4 { 0.8 + 0.7 * noise(d * 3.0 + UP * k as f32) } else { 1.0 }, 0.), if n < 4 { UP } else { d }, [if n < 4 { 0.0 } else { (-y).max(0.0) }, 0., 0., 0.], CLIFF, 0.0);
        } }
        for n in 0..rows.len() as u32 - 1 { for a in 0..sides as u32 { let q = first + n * (sides as u32 + 1) + a; let w = sides as u32 + 1; m.i.extend_from_slice(&[q, q + w, q + w + 1, q, q + w + 1, q + 1]); } }
        for n in 0..6 { let (a, w) = (hash(k * 9 + n, 3) * TAU, r * 0.55 * hash(k * 9 + n, 4)); let t = Tree { p: o + v3(a.cos() * w, 0.2, a.sin() * w), h: 6.0, r: 3.0, pine: hash(k * 9 + n, 5) < 0.6 }; if t.pine { m.pine(&t, c.look, k * 9 + n); } else { m.round_tree(&small, &small, &t, c.look, k * 9 + n); } }
    }
    for d in c.hole.drums {
        m.disc(c, d.0, d.1, (0.0, d.2 - 0.9), 0.06, [0.93, 0.36, 0.30], 1.0);
        m.disc(c, d.0, d.1, (d.2 * 0.45, d.2 * 0.55), 0.08, [1.0, 0.80, 0.66], 1.0);
        m.disc(c, d.0, d.1, (d.2 - 0.9, d.2), 0.12, [1.0, 0.96, 0.88], 1.0);
    }
    for x in [-2.3, 2.3] { let p = v3(x, c.height(x, 0.) + 0.13, 0.); m.blob(&big, p, v3(0.14, 0.14, 0.14), 0.0, |_| (rgb(1.0, 0.74, 0.20), 1.0), LIT, 0.0, p); }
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

/// How big to draw a ball this far away, so you never lose it.
pub fn ball_size(away: f32) -> f32 { (away * 0.0088).clamp(crate::ball::RADIUS, 0.8) }

fn club(m: &mut Mesh, big: &Ico, g: &Game, r: f32) {
    use crate::ball::PUTTER;
    let (t, power) = match g.swing { Some((t, p)) => (t, p), None if g.phase == Phase::Aim => (-1.0, g.pull), _ => return };
    if t > 0.8 { return; }
    let putt = g.club == PUTTER; let most = if putt { 0.55 } else { 2.3 };
    let back = power.sqrt() * most;
    let angle = if t < 0.0 { -back } else if t < SWING { -back * (1.0 - (t / SWING).powf(2.4)) } else { back * 1.1 * (1.0 - (-(t - SWING) * 8.0).exp()) };
    let (f, right) = (v3(g.yaw.sin(), 0., g.yaw.cos()), v3(-g.yaw.cos(), 0., g.yaw.sin()));
    let ball = g.from + v3(0., r, 0.);
    let hands = ball - right * 0.85 + v3(0., 1.45, 0.) - f * 0.1;
    let head = ball - f * (r + 0.09) - v3(0., r * 0.55, 0.);
    let axis = (head - hands).cross(f).norm();
    let at = |p: V3| hands + spin(p - hands, axis, angle);
    let turn = |v: V3| spin(v, axis, angle);
    m.tube(&[(at(hands), 0.026), (at(hands.lerp(head, 0.24)), 0.024)], 7, rgb(0.13, 0.15, 0.15), 1.0, LIT);
    m.tube(&[(at(hands.lerp(head, 0.24)), 0.013), (at(head), 0.011)], 6, rgb(0.80, 0.83, 0.86), 1.0, LIT);
    if g.club < 3 { let o = at(head - f * 0.05); m.blob(big, o, v3(0.13, 0.085, 0.13), 0.0, |_| (rgb(0.10, 0.34, 0.27), 1.0), LIT, 0.0, o); }
    else {
        let (w, h, d, back) = if putt { (0.17, 0.045, 0.035, 0.0) } else { (0.12, 0.075, 0.016, 0.02 + 0.008 * g.club as f32) };
        let q = |x: f32, y: f32, z: f32| at(head) + turn(right * (x * w + 0.05) + UP * (y * h) + f * (z * d - (y + 1.0) * back));
        let steel = rgb(0.72, 0.76, 0.80);
        for s in [[(-1., -1., 1.), (1., -1., 1.), (1., 1., 1.), (-1., 1., 1.)], [(-1., -1., -1.), (-1., 1., -1.), (1., 1., -1.), (1., -1., -1.)], [(-1., 1., -1.), (-1., 1., 1.), (1., 1., 1.), (1., 1., -1.)], [(1., -1., -1.), (1., 1., -1.), (1., 1., 1.), (1., -1., 1.)], [(-1., -1., -1.), (-1., -1., 1.), (-1., 1., 1.), (-1., 1., -1.)]] { m.face(&s.map(|p: (f32, f32, f32)| q(p.0, p.1, p.2)), steel, 1.0, LIT); }
    }
}

/// The things that move. `now` is where the ball is between two physics steps.
pub fn moving(g: &Game, t: f32, now: V3) -> Mesh {
    let mut m = Mesh::default();
    let (big, small) = (ico(2), ico(1));
    let c = &g.course;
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
            for j in 0..=8 { let b = j as f32 / 8.0 * TAU; let n = o * b.cos() + f * b.sin(); let c = mix(col, [1.0; 3], shine); m.vert(r.p + o * r.r + n * thick, n, [c[0], c[1], c[2], 1.0], GLOW, 0.0); } }
        for k in 0..40 { for j in 0..8 { let q = first + k * 9 + j; m.i.extend_from_slice(&[q, q + 9, q + 10, q, q + 10, q + 1]); } }
        for k in 0..6 { // sparks drifting inside
            let a = k as f32 * 1.047 + t * 0.5; let w = r.r * (0.35 + 0.3 * (t * 0.9 + k as f32 * 2.0).sin()); let p = r.p + side * (a.cos() * w) + UP * (a.sin() * w); m.ball(&small, p, 0.10, mix(col, [1.0; 3], 0.5)); }
    }
    // specks carried on the wind around the camera: longer and faster in a stronger wind
    if g.wind.len() > 0.4 && play { for k in 0..34 {
        let near = |axis: i32, eye: f32, blown: f32, size: f32| eye - size * 0.5 + (hash(k, axis) * size + blown - eye).rem_euclid(size);
        let p = v3(near(31, g.eye.x, g.wind.x * t * 1.6, 50.), g.eye.y - 5. + 12. * hash(k, 32) + 0.4 * (t * 1.3 + k as f32).sin(), near(33, g.eye.z, g.wind.z * t * 1.6, 50.));
        if away(p) < 9.0 { continue; }
        let (d, up) = (g.wind.norm() * (0.10 + 0.07 * g.wind.len()), v3(0., 0.022, 0.));
        m.face(&[p - d - up, p + d - up, p + d + up, p - d + up], [1.0, 1.0, 1.0], 0.5, GLOW);
    } }
    for b in &g.bits { let a = b.life * 9.0 + b.size * 90.0; let (x, y) = (v3(a.cos(), a.sin() * 0.5, a.sin()) * b.size, v3(-a.sin() * 0.4, a.cos(), a.cos() * 0.6) * b.size); m.face(&[b.p - x - y, b.p + x - y, b.p + x + y, b.p - x + y], b.col.map(|c| c.max(0.0).powf(0.6)), (b.life * 3.0).min(1.0), GLOW); }
    if !play { return m; }
    for (k, o) in g.others.iter().enumerate() { if let Some((p, _)) = o { let r = ball_size(away(*p)); m.ball(&big, *p + v3(0., r, 0.), r, FRIENDS[k]); } }
    let r = if g.ball.cup { crate::ball::RADIUS } else { ball_size(away(now)) };
    let p = now + v3(0., r, 0.);
    if c.edge(p.x, p.z) < 0.0 && now.y > c.height(p.x, p.z) + 0.3 { m.disc(c, p.x, p.z, (0.0, r * 1.2), 0.03, [0.04, 0.09, 0.05], 0.35); }
    club(&mut m, &big, g, r);
    if g.phase != Phase::Lost || p.y > CLOUDS { m.ball(&big, p, r, g.paint); }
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
