//! Vertex building: the arena mesh (with corner shading) and helpers for boxes and billboards.
//! Vertex layout: x y z u v r g b a (9 floats).
use crate::math::*;
use crate::world::*;
use crate::tex::{TS, SIZE};

pub const STRIDE: usize = 9;
pub type Rgba = (f32, f32, f32, f32);

pub fn tile_uv(tile: u32, u: f32, v: f32) -> (f32, f32) {
    let e = 0.0006;
    let u = u.clamp(e, 1.0 - e); let v = v.clamp(e, 1.0 - e);
    (((tile % 16) as f32 + u) / 16.0, ((tile / 16) as f32 + v) / 16.0)
}

#[derive(Default)]
pub struct Mesh { pub v: Vec<f32> }
impl Mesh {
    pub fn vert(&mut self, p: V3, uv: (f32, f32), c: Rgba) { self.v.extend_from_slice(&[p.x, p.y, p.z, uv.0, uv.1, c.0, c.1, c.2, c.3]); }
    /// Quad with corners in order (top-left, top-right, bottom-right, bottom-left).
    pub fn quad(&mut self, p: [V3; 4], tile: u32, uv: [(f32, f32); 4], c: [Rgba; 4], flip: bool) {
        let t: [(f32, f32); 4] = [tile_uv(tile, uv[0].0, uv[0].1), tile_uv(tile, uv[1].0, uv[1].1), tile_uv(tile, uv[2].0, uv[2].1), tile_uv(tile, uv[3].0, uv[3].1)];
        let order: [usize; 6] = if flip { [1, 2, 3, 1, 3, 0] } else { [0, 1, 2, 0, 2, 3] };
        for &k in &order { self.vert(p[k], t[k], c[k]); }
    }
    pub fn billboard(&mut self, at: V3, right: V3, up: V3, size: f32, tile: u32, c: Rgba) {
        let (r, u) = (right * size, up * size);
        self.quad([at - r + u, at + r + u, at + r - u, at - r - u], tile, UV_FULL, [c; 4], false);
    }
    pub fn count(&self) -> usize { self.v.len() / STRIDE }
}

pub const UV_FULL: [(f32, f32); 4] = [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)];

/// face normal, then corners (top-left, top-right, bottom-right, bottom-left) of a unit cube
pub const FACES: [([i32; 3], [[f32; 3]; 4]); 6] = [
    ([0, 1, 0], [[0.0, 1.0, 0.0], [1.0, 1.0, 0.0], [1.0, 1.0, 1.0], [0.0, 1.0, 1.0]]),
    ([0, -1, 0], [[0.0, 0.0, 1.0], [1.0, 0.0, 1.0], [1.0, 0.0, 0.0], [0.0, 0.0, 0.0]]),
    ([1, 0, 0], [[1.0, 1.0, 1.0], [1.0, 1.0, 0.0], [1.0, 0.0, 0.0], [1.0, 0.0, 1.0]]),
    ([-1, 0, 0], [[0.0, 1.0, 0.0], [0.0, 1.0, 1.0], [0.0, 0.0, 1.0], [0.0, 0.0, 0.0]]),
    ([0, 0, 1], [[0.0, 1.0, 1.0], [1.0, 1.0, 1.0], [1.0, 0.0, 1.0], [0.0, 0.0, 1.0]]),
    ([0, 0, -1], [[1.0, 1.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 0.0], [1.0, 0.0, 0.0]]),
];
pub const FACE_SHADE: [f32; 6] = [1.0, 0.52, 0.8, 0.8, 0.66, 0.66];

pub fn build_world(w: &World, ao: bool) -> Vec<f32> {
    let mut m = Mesh::default();
    m.v.reserve(400_000);
    let ao_light = [0.42, 0.62, 0.82, 1.0];
    for y in 0..WY { for z in 0..WZ { for x in 0..WX {
        let b = w.get(x, y, z);
        if b == AIR { continue; }
        if b == WEB {
            let (fx, fz) = (x as f32, z as f32); let (y0, y1) = (y as f32, y as f32 + 1.0);
            let c = (1.0, 1.0, 1.0, 1.0);
            for (a, e) in [((0.0, 0.0), (1.0, 1.0)), ((0.0, 1.0), (1.0, 0.0))] {
                m.quad([v3(fx + a.0, y1, fz + a.1), v3(fx + e.0, y1, fz + e.1), v3(fx + e.0, y0, fz + e.1), v3(fx + a.0, y0, fz + a.1)], T_WEB, UV_FULL, [c; 4], false);
            }
            continue;
        }
        if b == PLANT {
            // two crossed planes; alpha 1.25 on the top corners tells the shader to let them sway
            let (fx, fz) = (x as f32, z as f32); let (y0, y1) = (y as f32, y as f32 + 0.9);
            let lo = (0.86, 0.86, 0.86, 1.0); let hi = (1.0, 1.0, 1.0, 1.25);
            for (a, c) in [((0.15, 0.15), (0.85, 0.85)), ((0.15, 0.85), (0.85, 0.15))] {
                m.quad([v3(fx + a.0, y1, fz + a.1), v3(fx + c.0, y1, fz + c.1), v3(fx + c.0, y0, fz + c.1), v3(fx + a.0, y0, fz + a.1)], T_PLANT, UV_FULL, [hi, hi, lo, lo], false);
            }
            continue;
        }
        for (f, (n, corners)) in FACES.iter().enumerate() {
            let (nx, ny, nz) = (x + n[0], y + n[1], z + n[2]);
            let nb = w.get(nx, ny, nz);
            if w.opaque(nx, ny, nz) || (b == LEAVES && nb == LEAVES) || (b == WATER && nb == WATER) { continue; }
            let tile = face_tile(b, f);
            let na = if n[0] != 0 { 0 } else if n[1] != 0 { 1 } else { 2 };
            let (ta, tb) = match na { 0 => (1, 2), 1 => (0, 2), _ => (0, 1) };
            let mut pts = [V3::default(); 4]; let mut cols = [(1.0, 1.0, 1.0, 1.0); 4]; let mut aov = [3usize; 4];
            for k in 0..4 {
                let c = corners[k];
                pts[k] = v3(x as f32 + c[0], y as f32 + c[1], z as f32 + c[2]);
                let mut lvl = 3;
                if ao {
                    let sa = if c[ta] > 0.5 { 1 } else { -1 }; let sb = if c[tb] > 0.5 { 1 } else { -1 };
                    let mut o1 = [nx, ny, nz]; o1[ta] += sa;
                    let mut o2 = [nx, ny, nz]; o2[tb] += sb;
                    let mut oc = [nx, ny, nz]; oc[ta] += sa; oc[tb] += sb;
                    let s1 = w.opaque(o1[0], o1[1], o1[2]) as usize; let s2 = w.opaque(o2[0], o2[1], o2[2]) as usize; let cn = w.opaque(oc[0], oc[1], oc[2]) as usize;
                    lvl = if s1 == 1 && s2 == 1 { 0 } else { 3 - (s1 + s2 + cn) };
                }
                aov[k] = lvl;
                let l = FACE_SHADE[f] * ao_light[lvl];
                cols[k] = (l, l, l, if b == WATER { 0.7 } else { 1.0 });
                if b == WATER && c[1] > 0.5 {
                    // surface height at this corner: the average of the water cells that share it, so flowing water slopes
                    let (gx, gz) = (x + c[0] as i32, z + c[2] as i32);
                    let hs = [(gx - 1, gz - 1), (gx, gz - 1), (gx - 1, gz), (gx, gz)].map(|(a, b)| w.water_h(a, y, b));
                    let (sum, cnt) = hs.iter().flatten().fold((0.0, 0.0), |(s, n), h| (s + h, n + 1.0));
                    pts[k].y = y as f32 + if cnt > 0.0 { sum / cnt } else { 0.88 };
                }
            }
            let flip = aov[0] + aov[2] < aov[1] + aov[3];
            m.quad(pts, tile, UV_FULL, cols, flip);
        }
    }}}
    m.v
}

/// A transform: origin + rot * p * scale.
#[derive(Clone, Copy)]
pub struct Xf { pub origin: V3, pub rot: M3, pub scale: f32 }
impl Xf {
    pub fn apply(&self, p: V3) -> V3 { self.origin + self.rot.apply(p * self.scale) }
    /// a child part: pivot (in parent units) and its own rotation
    pub fn child(&self, pivot: V3, rot: M3) -> Xf { Xf { origin: self.apply(pivot), rot: self.rot.mul(&rot), scale: self.scale } }
}

const LIGHT: V3 = v3(0.32, 0.88, 0.36);

/// Box from lo to hi in the part's local units. tiles: top, bottom, +x, -x, +z (front), -z (back).
pub fn cuboid(m: &mut Mesh, xf: &Xf, lo: V3, hi: V3, tiles: [u32; 6], tint: (f32, f32, f32), alpha: f32) {
    for (f, (n, corners)) in FACES.iter().enumerate() {
        let nrm = xf.rot.apply(v3(n[0] as f32, n[1] as f32, n[2] as f32));
        let shade = 0.58 + 0.42 * nrm.dot(LIGHT.norm()).max(0.0);
        let col = (tint.0 * shade, tint.1 * shade, tint.2 * shade, alpha);
        let mut pts = [V3::default(); 4];
        for k in 0..4 {
            let c = corners[k];
            let p = v3(if c[0] > 0.5 { hi.x } else { lo.x }, if c[1] > 0.5 { hi.y } else { lo.y }, if c[2] > 0.5 { hi.z } else { lo.z });
            pts[k] = xf.apply(p);
        }
        m.quad(pts, tiles[f], UV_FULL, [col; 4], false);
    }
}

/// A flat item icon in a part's local space (in the y-z plane), shown from both sides.
pub fn icon_plane(m: &mut Mesh, xf: &Xf, center: V3, size: f32, tile: u32, tint: Rgba) {
    let h = size * 0.5;
    let p = [center + v3(0.0, h, -h), center + v3(0.0, h, h), center + v3(0.0, -h, h), center + v3(0.0, -h, -h)];
    let w = [xf.apply(p[0]), xf.apply(p[1]), xf.apply(p[2]), xf.apply(p[3])];
    m.quad(w, tile, UV_FULL, [tint; 4], false);
}

/// Which pixels of a tile are solid, one bit per pixel (bit u of row v).
pub type Mask = [u32; TS as usize];
pub fn tile_mask(atlas: &[u8], tile: u32) -> Mask {
    let n = TS as usize;
    let mut out = [0u32; TS as usize];
    for v in 0..n { for u in 0..n {
        let x = (tile % 16) as usize * n + u; let y = (tile / 16) as usize * n + v;
        if atlas[(y * SIZE + x) * 4 + 3] >= 102 { out[v] |= 1 << u; }
    }}
    out
}

/// An item icon as a solid sprite one pixel thick: front, back, and an edge face wherever a solid
/// pixel borders an empty one (how held items look in block games).
pub fn icon_solid(m: &mut Mesh, xf: &Xf, center: V3, size: f32, tile: u32, mask: &Mask, tint: Rgba) {
    let n = TS; let px = size / n as f32; let h = size * 0.5; let th = px * 0.5;
    for x in [th, -th] {
        let p = [center + v3(x, h, -h), center + v3(x, h, h), center + v3(x, -h, h), center + v3(x, -h, -h)];
        m.quad([xf.apply(p[0]), xf.apply(p[1]), xf.apply(p[2]), xf.apply(p[3])], tile, UV_FULL, [tint; 4], false);
    }
    let solid = |u: i32, v: i32| (0..n).contains(&u) && (0..n).contains(&v) && mask[v as usize] & (1 << u) != 0;
    let shade = |s: f32| (tint.0 * s, tint.1 * s, tint.2 * s, tint.3);
    for v in 0..n { for u in 0..n {
        if !solid(u, v) { continue; }
        let uv = [((u as f32 + 0.5) / n as f32, (v as f32 + 0.5) / n as f32); 4];
        let (z0, z1) = (-h + u as f32 * px, -h + (u + 1) as f32 * px);
        let (y0, y1) = (h - v as f32 * px, h - (v + 1) as f32 * px);
        let mut face = |a: V3, b: V3, c: V3, d: V3, s: f32| {
            m.quad([xf.apply(center + a), xf.apply(center + b), xf.apply(center + c), xf.apply(center + d)], tile, uv, [shade(s); 4], false);
        };
        if !solid(u - 1, v) { face(v3(th, y0, z0), v3(-th, y0, z0), v3(-th, y1, z0), v3(th, y1, z0), 0.72); }
        if !solid(u + 1, v) { face(v3(th, y0, z1), v3(-th, y0, z1), v3(-th, y1, z1), v3(th, y1, z1), 0.72); }
        if !solid(u, v - 1) { face(v3(th, y0, z0), v3(th, y0, z1), v3(-th, y0, z1), v3(-th, y0, z0), 0.9); }
        if !solid(u, v + 1) { face(v3(th, y1, z0), v3(th, y1, z1), v3(-th, y1, z1), v3(-th, y1, z0), 0.6); }
    }}
}
