//! Small vector, matrix and random helpers.
use core::ops::{Add, AddAssign, Mul, MulAssign, Neg, Sub, SubAssign};

#[derive(Clone, Copy, Default, Debug, PartialEq)]
pub struct V3 { pub x: f32, pub y: f32, pub z: f32 }
pub const fn v3(x: f32, y: f32, z: f32) -> V3 { V3 { x, y, z } }

impl Add for V3 { type Output = V3; fn add(self, o: V3) -> V3 { v3(self.x + o.x, self.y + o.y, self.z + o.z) } }
impl Sub for V3 { type Output = V3; fn sub(self, o: V3) -> V3 { v3(self.x - o.x, self.y - o.y, self.z - o.z) } }
impl Mul<f32> for V3 { type Output = V3; fn mul(self, s: f32) -> V3 { v3(self.x * s, self.y * s, self.z * s) } }
impl Neg for V3 { type Output = V3; fn neg(self) -> V3 { v3(-self.x, -self.y, -self.z) } }
impl AddAssign for V3 { fn add_assign(&mut self, o: V3) { self.x += o.x; self.y += o.y; self.z += o.z; } }
impl SubAssign for V3 { fn sub_assign(&mut self, o: V3) { self.x -= o.x; self.y -= o.y; self.z -= o.z; } }
impl MulAssign<f32> for V3 { fn mul_assign(&mut self, s: f32) { self.x *= s; self.y *= s; self.z *= s; } }

impl V3 {
    pub fn dot(self, o: V3) -> f32 { self.x * o.x + self.y * o.y + self.z * o.z }
    pub fn cross(self, o: V3) -> V3 { v3(self.y * o.z - self.z * o.y, self.z * o.x - self.x * o.z, self.x * o.y - self.y * o.x) }
    pub fn len(self) -> f32 { self.dot(self).sqrt() }
    pub fn hlen(self) -> f32 { (self.x * self.x + self.z * self.z).sqrt() }
    pub fn norm(self) -> V3 { let l = self.len(); if l > 1e-6 { self * (1.0 / l) } else { V3::default() } }
    pub fn lerp(self, o: V3, t: f32) -> V3 { self + (o - self) * t }
    pub fn get(self, a: usize) -> f32 { match a { 0 => self.x, 1 => self.y, _ => self.z } }
    pub fn set(&mut self, a: usize, v: f32) { match a { 0 => self.x = v, 1 => self.y = v, _ => self.z = v } }
}

/// Look direction. Pitch is positive when looking down.
pub fn look_dir(yaw: f32, pitch: f32) -> V3 { v3(yaw.sin() * pitch.cos(), -pitch.sin(), yaw.cos() * pitch.cos()) }
pub fn fwd_h(yaw: f32) -> V3 { v3(yaw.sin(), 0.0, yaw.cos()) }
pub fn right_h(yaw: f32) -> V3 { v3(-yaw.cos(), 0.0, yaw.sin()) }

pub fn clamp(v: f32, a: f32, b: f32) -> f32 { if v < a { a } else if v > b { b } else { v } }
pub fn wrap_angle(mut a: f32) -> f32 { let tau = core::f32::consts::TAU; while a > core::f32::consts::PI { a -= tau; } while a < -core::f32::consts::PI { a += tau; } a }
pub fn lerp_angle(a: f32, b: f32, t: f32) -> f32 { a + wrap_angle(b - a) * t }

#[derive(Clone, Copy, Debug)]
pub struct Aabb { pub min: V3, pub max: V3 }
impl Aabb {
    pub fn player(pos: V3, hw: f32, h: f32) -> Aabb { Aabb { min: v3(pos.x - hw, pos.y, pos.z - hw), max: v3(pos.x + hw, pos.y + h, pos.z + hw) } }
    pub fn grow(self, g: f32) -> Aabb { Aabb { min: self.min - v3(g, g, g), max: self.max + v3(g, g, g) } }
    pub fn center(self) -> V3 { (self.min + self.max) * 0.5 }
    pub fn overlaps(&self, o: &Aabb) -> bool { self.min.x < o.max.x && self.max.x > o.min.x && self.min.y < o.max.y && self.max.y > o.min.y && self.min.z < o.max.z && self.max.z > o.min.z }
    pub fn contains(self, p: V3) -> bool { p.x >= self.min.x && p.x <= self.max.x && p.y >= self.min.y && p.y <= self.max.y && p.z >= self.min.z && p.z <= self.max.z }
    /// Ray (origin, dir) against the box: distance along dir to the entry point.
    pub fn ray(self, o: V3, d: V3) -> Option<f32> {
        let mut tmin = 0.0f32; let mut tmax = f32::MAX;
        for a in 0..3 {
            let (oa, da, lo, hi) = (o.get(a), d.get(a), self.min.get(a), self.max.get(a));
            if da.abs() < 1e-9 { if oa < lo || oa > hi { return None; } continue; }
            let mut t1 = (lo - oa) / da; let mut t2 = (hi - oa) / da;
            if t1 > t2 { core::mem::swap(&mut t1, &mut t2); }
            tmin = tmin.max(t1); tmax = tmax.min(t2);
            if tmin > tmax { return None; }
        }
        Some(tmin)
    }
}

pub type M4 = [f32; 16];
pub fn perspective(fovy: f32, aspect: f32, near: f32, far: f32) -> M4 {
    let f = 1.0 / (fovy * 0.5).tan(); let nf = 1.0 / (near - far);
    [f / aspect, 0.0, 0.0, 0.0, 0.0, f, 0.0, 0.0, 0.0, 0.0, (far + near) * nf, -1.0, 0.0, 0.0, 2.0 * far * near * nf, 0.0]
}
pub fn look_at(eye: V3, center: V3, up: V3) -> M4 {
    let f = (center - eye).norm(); let s = f.cross(up).norm(); let u = s.cross(f);
    [s.x, u.x, -f.x, 0.0, s.y, u.y, -f.y, 0.0, s.z, u.z, -f.z, 0.0, -s.dot(eye), -u.dot(eye), f.dot(eye), 1.0]
}
pub fn mul(a: &M4, b: &M4) -> M4 {
    let mut r = [0.0; 16];
    for c in 0..4 { for rr in 0..4 { let mut s = 0.0; for k in 0..4 { s += a[k * 4 + rr] * b[c * 4 + k]; } r[c * 4 + rr] = s; } }
    r
}

/// Rows of a 3x3 rotation, applied as m * v.
#[derive(Clone, Copy)]
pub struct M3(pub [f32; 9]);
impl M3 {
    pub fn ident() -> M3 { M3([1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0]) }
    pub fn rot_y(a: f32) -> M3 { let (s, c) = a.sin_cos(); M3([c, 0.0, s, 0.0, 1.0, 0.0, -s, 0.0, c]) }
    pub fn rot_x(a: f32) -> M3 { let (s, c) = a.sin_cos(); M3([1.0, 0.0, 0.0, 0.0, c, -s, 0.0, s, c]) }
    pub fn rot_z(a: f32) -> M3 { let (s, c) = a.sin_cos(); M3([c, -s, 0.0, s, c, 0.0, 0.0, 0.0, 1.0]) }
    pub fn apply(&self, v: V3) -> V3 { let m = &self.0; v3(m[0] * v.x + m[1] * v.y + m[2] * v.z, m[3] * v.x + m[4] * v.y + m[5] * v.z, m[6] * v.x + m[7] * v.y + m[8] * v.z) }
    pub fn mul(&self, o: &M3) -> M3 {
        let (a, b) = (&self.0, &o.0); let mut r = [0.0; 9];
        for i in 0..3 { for j in 0..3 { r[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]; } }
        M3(r)
    }
}

#[derive(Clone)]
pub struct Rng(pub u32);
impl Rng {
    pub fn next(&mut self) -> u32 { let mut x = self.0; x ^= x << 13; x ^= x >> 17; x ^= x << 5; self.0 = x; x }
    pub fn f(&mut self) -> f32 { (self.next() >> 8) as f32 / 16777216.0 }
    pub fn range(&mut self, a: f32, b: f32) -> f32 { a + (b - a) * self.f() }
    pub fn int(&mut self, n: u32) -> u32 { if n == 0 { 0 } else { self.next() % n } }
    pub fn chance(&mut self, p: f32) -> bool { self.f() < p }
}

pub fn hash3(x: i32, y: i32, z: i32, seed: u32) -> u32 {
    let mut h = seed ^ (x as u32).wrapping_mul(0x8da6b343) ^ (y as u32).wrapping_mul(0xd8163841) ^ (z as u32).wrapping_mul(0xcb1ab31f);
    h ^= h >> 15; h = h.wrapping_mul(0x2c1b3c6d); h ^= h >> 12; h = h.wrapping_mul(0x297a2d39); h ^= h >> 15; h
}
pub fn hashf(x: i32, y: i32, z: i32, seed: u32) -> f32 { (hash3(x, y, z, seed) >> 8) as f32 / 16777216.0 }
