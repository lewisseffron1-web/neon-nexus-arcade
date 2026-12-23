//! Turns the course and the ball into triangles. The browser only uploads and draws them.
use crate::ball::CLOUDS;
use crate::course::*;
use crate::game::*;
use crate::math::*;

/// 12 numbers per corner: position, normal, four extras, a kind and the distance to water.
/// Kinds: 0 turf (extras: edge, green and sand distance, shade), 1 lit colour, 2 glowing colour, 3 updraft streak (start, bottom, top).
#[derive(Default)]
pub struct Mesh { pub v: Vec<f32>, pub i: Vec<u32> }
const TURF: f32 = 0.0;
const LIT: f32 = 1.0;
const GLOW: f32 = 2.0;
const STREAK: f32 = 3.0;
/// Friends' ball colours, the same as in nimbus.js.
const FRIENDS: [[f32; 3]; 8] = [[1., 0.42, 0.32], [0.36, 0.85, 1.], [1., 0.85, 0.3], [0.72, 0.55, 1.], [0.45, 0.95, 0.5], [1., 0.55, 0.8], [1., 0.65, 0.25], [0.75, 0.9, 0.95]];
pub const SUN: V3 = v3(0.52, 0.55, 0.65);

impl Mesh {
    fn vert(&mut self, p: V3, n: V3, x: [f32; 4], kind: f32) -> u32 {
        self.v.extend_from_slice(&[p.x, p.y, p.z, n.x, n.y, n.z, x[0], x[1], x[2], x[3], kind, 50.0]);
        (self.v.len() / 12 - 1) as u32
    }
    fn face(&mut self, p: &[V3], c: [f32; 3], kind: f32) {
        let n = (p[1] - p[0]).cross(p[2] - p[0]).norm();
        let k: Vec<u32> = p.iter().map(|&q| self.vert(q, n, [c[0], c[1], c[2], 1.0], kind)).collect();
        for j in 2..k.len() { self.i.extend_from_slice(&[k[0], k[j - 1], k[j]]); }
    }
    /// A ring-by-ring solid of revolution: (radius, height) from bottom to top.
    fn lathe(&mut self, o: V3, prof: &[(f32, f32)], sides: usize, c: [f32; 3], kind: f32) {
        let at = |r: (f32, f32), k: usize| { let a = k as f32 / sides as f32 * core::f32::consts::TAU; o + v3(a.cos() * r.0, r.1, a.sin() * r.0) };
        let row = sides as u32 + 1;
        let first = (self.v.len() / 12) as u32;
        for (i, r) in prof.iter().enumerate() {
            let (a, b) = (prof[i.saturating_sub(1)], prof[(i + 1).min(prof.len() - 1)]);
            for k in 0..=sides { // the normal is square to the outline here, so round shapes look round
                let t = k as f32 / sides as f32 * core::f32::consts::TAU;
                self.vert(at(*r, k), v3(t.cos() * (b.1 - a.1), a.0 - b.0, t.sin() * (b.1 - a.1)).norm(), [c[0], c[1], c[2], 1.0], kind);
            }
        }
        for i in 0..prof.len() as u32 - 1 { for k in 0..sides as u32 {
            let q = first + i * row + k;
            self.i.extend_from_slice(&[q, q + row, q + row + 1, q, q + row + 1, q + 1]);
        } }
    }
    fn ball(&mut self, o: V3, r: f32, sides: usize, c: [f32; 3], kind: f32) {
        let n = sides / 2;
        let prof: Vec<(f32, f32)> = (0..=n).map(|i| { let a = i as f32 / n as f32 * core::f32::consts::PI; (a.sin() * r, -a.cos() * r) }).collect();
        self.lathe(o, &prof, sides, c, kind);
    }
    /// A flat glowing disc that follows the ground.
    fn disc(&mut self, c: &Course, x: f32, z: f32, r0: f32, r1: f32, lift: f32, col: [f32; 3]) {
        for k in 0..28 {
            let q = |r: f32, k: usize| { let a = k as f32 / 28.0 * core::f32::consts::TAU; let (px, pz) = (x + a.cos() * r, z + a.sin() * r); v3(px, c.height(px, pz) + lift, pz) };
            self.face(&[q(r0, k), q(r0, k + 1), q(r1, k + 1), q(r1, k)], col, GLOW);
        }
    }
}

const CELL: f32 = 1.4;
/// Everything on the hole that never moves.
pub fn world(c: &Course) -> Mesh {
    let mut m = Mesh::default();
    let (x0, z0, x1, z1) = c.bounds();
    let (nx, nz) = (((x1 - x0) / CELL) as usize + 2, ((z1 - z0) / CELL) as usize + 2);
    let at = |i: usize, j: usize| (x0 + i as f32 * CELL, z0 + j as f32 * CELL);
    let edge: Vec<f32> = (0..nx * nz).map(|k| { let p = at(k % nx, k / nx); c.edge(p.0, p.1) }).collect();
    let used = |i: usize, j: usize| i + 1 < nx && j + 1 < nz && [(0, 0), (1, 0), (0, 1), (1, 1)].iter().any(|o| edge[(j + o.1) * nx + i + o.0] < 0.0);
    // corners just off the land are pulled in to its edge, so the coastline is smooth and not a staircase
    let corner = |i: usize, j: usize| {
        let (mut x, mut z) = at(i, j);
        for _ in 0..3 {
            let d = c.edge(x, z); if d <= 0.0 { break; }
            let g = v3(c.edge(x + 0.2, z) - c.edge(x - 0.2, z), 0., c.edge(x, z + 0.2) - c.edge(x, z - 0.2)).norm();
            x -= g.x * d; z -= g.z * d;
        }
        (x, z)
    };
    let (mut top, mut low) = (vec![u32::MAX; nx * nz], vec![V3::default(); nx * nz]);
    for j in 0..nz - 1 { for i in 0..nx - 1 {
        if !used(i, j) { continue; }
        for (a, b) in [(i, j), (i + 1, j), (i, j + 1), (i + 1, j + 1)] {
            let k = b * nx + a; if top[k] != u32::MAX { continue; }
            let (x, z) = corner(a, b);
            let p = v3(x, c.height(x, z), z);
            let shade = c.trees.iter().map(|t| { let q = t.p + SUN * (-t.h / SUN.y); smooth(t.r * 1.5, t.r * 0.5, (x - q.x).hypot(z - q.z)) }).fold(0.0, f32::max);
            top[k] = m.vert(p, c.normal(x, z), [c.edge(x, z), c.green(x, z), c.sand(x, z).min(50.0), 1.0 - 0.45 * shade], TURF);
            *m.v.last_mut().unwrap() = c.water(x, z).min(50.0);
            let deep = (-edge[k]).max(0.0);
            low[k] = p - v3(0., 2.2 + 1.5 * hash(a as i32, b as i32) + 1.15 * deep + 4.0 * hash(a as i32 / 3, b as i32 / 3) * smooth(0., 8., deep), 0.);
        }
    } }
    for j in 0..nz - 1 { for i in 0..nx - 1 {
        if !used(i, j) { continue; }
        let k = [j * nx + i, (j + 1) * nx + i, (j + 1) * nx + i + 1, j * nx + i + 1];
        let t = k.map(|q| top[q]);
        m.i.extend_from_slice(&[t[0], t[1], t[2], t[0], t[2], t[3]]);
        let s = 0.8 + 0.35 * hash(i as i32, j as i32);
        let rock = [0.36 * s, 0.23 * s, 0.40 * s];
        m.face(&[low[k[0]], low[k[3]], low[k[2]], low[k[1]]], rock, LIT);
        let pos = |q: usize, m: &Mesh| { let o = top[q] as usize * 12; v3(m.v[o], m.v[o + 1], m.v[o + 2]) };
        let open = [i == 0 || !used(i - 1, j), !used(i, j + 1), !used(i + 1, j), j == 0 || !used(i, j - 1)];
        for s in 0..4 { if open[s] { let (a, b) = (k[s], k[(s + 1) % 4]); let (pa, pb) = (pos(a, &m), pos(b, &m)); m.face(&[pa, low[a], low[b], pb], rock, LIT); } }
    } }
    for (n, t) in c.trees.iter().enumerate() {
        let col = [[0.98, 0.55, 0.42], [0.96, 0.72, 0.40], [0.80, 0.42, 0.62]][n % 3];
        m.lathe(t.p - v3(0., 0.4, 0.), &[(0.32, 0.), (0.16, t.h)], 8, [0.30, 0.20, 0.33], LIT);
        // the crown is a paper-lantern shape
        let o = t.p + v3(0., t.h, 0.);
        m.lathe(o, &[(0., -t.r * 0.8), (t.r * 0.5, -t.r * 0.7), (t.r * 0.85, -t.r * 0.36), (t.r, 0.05 * t.r), (t.r * 0.86, t.r * 0.5), (t.r * 0.5, t.r * 0.87), (0., t.r)], 20, col, LIT);
    }
    for d in c.hole.drums {
        m.disc(c, d.0, d.1, 0.0, d.2 - 0.9, 0.06, [0.86, 0.22, 0.48]);
        m.disc(c, d.0, d.1, d.2 - 0.9, d.2, 0.12, [1.0, 0.72, 0.80]);
    }
    for v in c.hole.vents { for k in 0..150 {
        let (a, r) = (hash(k, 71) * core::f32::consts::TAU, v.2 * hash(k, 72).sqrt());
        let (x, z, w) = (v.0 + a.cos() * r, v.1 + a.sin() * r, 0.09 + 0.1 * hash(k, 73));
        let (p, tall) = (hash(k, 74), 2.5 + 4.0 * hash(k, 75));
        let q = [(-w, 0.), (w, 0.), (w, tall), (-w, tall)].map(|o| m.vert(v3(x + o.0, o.1, z), v3(0., 1., 0.), [p, v.3, v.4, 0.], STREAK));
        m.i.extend_from_slice(&[q[0], q[1], q[2], q[0], q[2], q[3]]);
    } }
    // the cup, the stick and the flag
    m.disc(c, c.pin.x, c.pin.z, 0.0, crate::ball::CUP, 0.012, [0.05, 0.03, 0.08]);
    m.disc(c, c.pin.x, c.pin.z, crate::ball::CUP, crate::ball::CUP + 0.035, 0.014, [1.0, 0.97, 0.9]);
    m.lathe(c.pin, &[(0.03, 0.), (0.03, 3.2)], 6, [1.0, 0.95, 0.85], LIT);
    m
}

/// The things that move: the ball, its trail, the aiming dots and the flag.
pub fn moving(g: &Game, t: f32, aiming: bool) -> Mesh {
    let mut m = Mesh::default();
    let c = &g.course;
    let away = |p: V3| (p - g.eye).len();
    for k in 0..6 { // the flag ripples downwind, and grows with distance so it can be found
        let s = (away(c.pin) / 55.0).clamp(1.0, 4.0);
        let d = v3(g.wind.x, 0., g.wind.z).norm();
        let q = |k: usize, y: f32| { let f = k as f32 / 6.0; c.pin + d * (f * 1.3 * s) + v3(d.z, 0., -d.x) * (0.16 * s * f * (f * 7.0 - t * 6.0).sin()) + v3(0., 3.2 + (y - 0.8 * f * (0.5 - y).signum() * -0.5) * s, 0.) };
        m.face(&[q(k, 0.), q(k + 1, 0.), q(k + 1, 0.8), q(k, 0.8)], [1.0, 0.36, 0.30], GLOW);
        if k == 0 { m.lathe(c.pin, &[(0.03 * s, 0.), (0.03 * s, 3.2 + 0.8 * s)], 5, [1.0, 0.95, 0.85], LIT); }
    }
    // specks carried on the wind around the camera: more spread and faster in a stronger wind
    if g.wind.len() > 0.4 { for k in 0..46 {
        let near = |axis: i32, eye: f32, blown: f32, size: f32| eye - size * 0.5 + (hash(k, axis) * size + blown - eye).rem_euclid(size);
        let p = v3(near(31, g.eye.x, g.wind.x * t * 1.6, 44.), g.eye.y - 6. + 12. * hash(k, 32) + 0.4 * (t * 1.3 + k as f32).sin(), near(33, g.eye.z, g.wind.z * t * 1.6, 44.));
        if away(p) < 8.0 { continue; }
        let (d, up) = (g.wind.norm() * (0.10 + 0.05 * g.wind.len()), v3(0., 0.035, 0.));
        m.face(&[p - d - up, p + d - up, p + d + up, p - d + up], [1.0, 0.93, 0.80], GLOW);
    } }
    for (k, o) in g.others.iter().enumerate() { if let Some((p, _)) = o { let r = (away(*p) * 0.006).clamp(0.055, 0.6); m.ball(*p + v3(0., r, 0.), r, 12, FRIENDS[k], GLOW); } }
    if g.phase == Phase::Done && g.ball.p.y < c.pin.y { return m; }
    let r = (away(g.ball.p) * 0.0065).clamp(0.055, 0.6);
    let p = g.ball.p + v3(0., r, 0.);
    if g.phase != Phase::Lost || p.y > CLOUDS { m.ball(p, r, 14, [1.0, 0.98, 0.92], GLOW); }
    if c.edge(p.x, p.z) < 0.0 && g.ball.p.y > c.height(p.x, p.z) - 0.1 { m.disc(c, p.x, p.z, 0.0, r * 1.3, 0.02, [0.07, 0.17, 0.24]); }
    if g.phase == Phase::Moving { for q in &g.trail { m.ball(*q + v3(0., r, 0.), away(*q) * 0.0022, 4, [1.0, 0.78, 0.5], GLOW); } }
    if g.phase == Phase::Aim && aiming {
        let path = g.preview();
        for q in &path { m.ball(*q, away(*q) * 0.0026, 6, [1.0, 0.95, 0.75], GLOW); }
        if let Some(e) = path.last().filter(|e| g.club != crate::ball::PUTTER && c.edge(e.x, e.z) < 0.0) { let w = (away(*e) * 0.012).max(0.5); m.disc(c, e.x, e.z, w, w * 1.45, 0.15, [1.0, 0.95, 0.75]); }
    }
    m
}

/// The mini map: one dot per square metre as red, green, blue and alpha, the tee at the bottom.
pub fn map(c: &Course) -> (usize, usize, Vec<u8>) {
    let (x0, z0, x1, z1) = c.bounds();
    let (w, h) = ((x1 - x0) as usize, (z1 - z0) as usize);
    let mut px = vec![0; w * h * 4];
    for j in 0..h { for i in 0..w {
        let (x, z) = (x1 - i as f32 - 0.5, z1 - j as f32 - 0.5);
        if c.edge(x, z) > 0.0 { continue; }
        let col: [u8; 3] = match c.ground(x, z) { Ground::Green => [176, 236, 178], Ground::Fairway => [92, 176, 146], Ground::Rough => [38, 102, 112], Ground::Sand => [255, 212, 170], Ground::Drum => [240, 84, 140], Ground::Water => [70, 150, 235] };
        px[(j * w + i) * 4..(j * w + i) * 4 + 4].copy_from_slice(&[col[0], col[1], col[2], 255]);
    } }
    (w, h, px)
}
