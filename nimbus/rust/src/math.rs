use core::ops::*;

#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct V3 { pub x: f32, pub y: f32, pub z: f32 }
pub const fn v3(x: f32, y: f32, z: f32) -> V3 { V3 { x, y, z } }
impl Add for V3 { type Output = V3; fn add(self, o: V3) -> V3 { v3(self.x + o.x, self.y + o.y, self.z + o.z) } }
impl Sub for V3 { type Output = V3; fn sub(self, o: V3) -> V3 { v3(self.x - o.x, self.y - o.y, self.z - o.z) } }
impl Mul<f32> for V3 { type Output = V3; fn mul(self, k: f32) -> V3 { v3(self.x * k, self.y * k, self.z * k) } }
impl V3 {
    pub fn dot(self, o: V3) -> f32 { self.x * o.x + self.y * o.y + self.z * o.z }
    pub fn cross(self, o: V3) -> V3 { v3(self.y * o.z - self.z * o.y, self.z * o.x - self.x * o.z, self.x * o.y - self.y * o.x) }
    pub fn len(self) -> f32 { self.dot(self).sqrt() }
    pub fn hlen(self) -> f32 { self.x.hypot(self.z) }
    pub fn norm(self) -> V3 { self * (1.0 / self.len().max(1e-6)) }
    pub fn lerp(self, o: V3, t: f32) -> V3 { self + (o - self) * t }
}
pub fn smooth(a: f32, b: f32, x: f32) -> f32 { let t = ((x - a) / (b - a)).clamp(0.0, 1.0); t * t * (3.0 - 2.0 * t) }

/// A repeatable random number from 0 to 1 for a pair of whole numbers.
pub fn hash(x: i32, y: i32) -> f32 {
    let mut h = (x as u32).wrapping_mul(0x9E37_79B1) ^ (y as u32).wrapping_mul(0x85EB_CA77);
    h = (h ^ (h >> 15)).wrapping_mul(0x2C1B_3C6D); h = (h ^ (h >> 12)).wrapping_mul(0x297A_2D39);
    ((h ^ (h >> 15)) >> 8) as f32 / 16_777_216.0
}

/// Smooth random bumps from 0 to 1 in 3D.
pub fn noise(p: V3) -> f32 {
    let (x, y, z) = (p.x.floor(), p.y.floor(), p.z.floor());
    let e = |t: f32| t * t * (3.0 - 2.0 * t);
    let (fx, fy, fz) = (e(p.x - x), e(p.y - y), e(p.z - z));
    let at = |i: i32, j: i32, k: i32| hash(x as i32 + i, (y as i32 + j).wrapping_mul(7919) ^ (z as i32 + k).wrapping_mul(104_729));
    let mix = |a: f32, b: f32, t: f32| a + (b - a) * t;
    let row = |j, k| mix(at(0, j, k), at(1, j, k), fx);
    mix(mix(row(0, 0), row(1, 0), fy), mix(row(0, 1), row(1, 1), fy), fz)
}
/// The same angle, written so it is the shortest turn away from `near`.
pub fn unwind(a: f32, near: f32) -> f32 { let t = core::f32::consts::TAU; near + (a - near + t * 0.5).rem_euclid(t) - t * 0.5 }
/// A value that chases a target without ever jerking or overshooting.
#[derive(Clone, Copy, Default)]
pub struct Glide { pub x: f32, v: f32 }
impl Glide {
    pub fn at(x: f32) -> Glide { Glide { x, v: 0.0 } }
    pub fn go(&mut self, to: f32, rate: f32, dt: f32) {
        let e = (-rate * dt).exp();
        let d = self.x - to;
        let k = (self.v + d * rate) * dt;
        self.v = (self.v - k * rate) * e; self.x = to + (d + k) * e;
    }
}

pub type M4 = [f32; 16]; // column major, as WebGL wants
pub fn mul(a: &M4, b: &M4) -> M4 {
    let mut o = [0.0; 16];
    for c in 0..4 { for r in 0..4 { o[c * 4 + r] = (0..4).map(|k| a[k * 4 + r] * b[c * 4 + k]).sum(); } }
    o
}
pub fn perspective(fov_y: f32, aspect: f32, near: f32, far: f32) -> M4 {
    let f = 1.0 / (fov_y * 0.5).tan();
    [f / aspect, 0., 0., 0., 0., f, 0., 0., 0., 0., (far + near) / (near - far), -1., 0., 0., 2.0 * far * near / (near - far), 0.]
}
/// Right, up and forward for a camera at `eye` looking at `at`.
pub fn basis(eye: V3, at: V3) -> (V3, V3, V3) { let f = (at - eye).norm(); let r = f.cross(v3(0., 1., 0.)).norm(); (r, r.cross(f), f) }
pub fn look_at(eye: V3, at: V3) -> M4 {
    let (r, u, f) = basis(eye, at);
    [r.x, u.x, -f.x, 0., r.y, u.y, -f.y, 0., r.z, u.z, -f.z, 0., -r.dot(eye), -u.dot(eye), f.dot(eye), 1.]
}
