//! How the ball flies, bounces, rolls and drops. Runs at a fixed 240 steps a second.
use crate::course::*;
use crate::math::*;

pub const DT: f32 = 1.0 / 240.0;
pub const G: f32 = 9.81;
/// The hole: how wide from the middle to the rim, and how deep. A little bigger than life, like the ball.
pub const CUP: f32 = 0.19;
pub const DEPTH: f32 = 0.24;
pub const RADIUS: f32 = 0.055;
/// The cloud sea. A ball that falls this far is gone.
pub const CLOUDS: f32 = -45.0;

pub struct Club { pub name: &'static str, pub speed: f32, pub loft: f32, pub spin: f32 }
pub const CLUBS: [Club; 10] = [
    Club { name: "Driver", speed: 66.0, loft: 14.0, spin: 0.5 },
    Club { name: "3 wood", speed: 59.0, loft: 16.0, spin: 0.5 },
    Club { name: "5 wood", speed: 53.0, loft: 18.5, spin: 0.5 },
    Club { name: "4 iron", speed: 47.5, loft: 21.5, spin: 0.55 },
    Club { name: "6 iron", speed: 42.0, loft: 26.0, spin: 0.6 },
    Club { name: "8 iron", speed: 36.5, loft: 33.0, spin: 0.7 },
    Club { name: "Pitch", speed: 31.0, loft: 43.0, spin: 0.85 },
    Club { name: "Sand", speed: 26.0, loft: 52.0, spin: 1.0 },
    Club { name: "Lob", speed: 20.5, loft: 60.0, spin: 1.1 },
    Club { name: "Putter", speed: 9.5, loft: 0.0, spin: 0.0 },
];
pub const PUTTER: usize = 9;

/// What a ring gives you, for one shot each. The order matches POWERS in nimbus.js.
#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Boost { Rocket, Calm, Magnet, Glide, Skimmer }
pub const BOOSTS: [Boost; 5] = [Boost::Rocket, Boost::Calm, Boost::Magnet, Boost::Glide, Boost::Skimmer];

/// Things that happened, for the sounds and the scoring. Bits, so several can happen in one step.
pub const BOUNCE: u32 = 1;
pub const HOLED: u32 = 2;
pub const LOST: u32 = 4;
pub const DRUM: u32 = 8;
pub const TREE: u32 = 16;
pub const REST: u32 = 32;
pub const PIN: u32 = 64;
pub const WATER: u32 = 128;
pub const RING: u32 = 256;
pub const SKIM: u32 = 512;
/// Knocked against the inside of the hole, and got out over the far side.
pub const KNOCK: u32 = 1024;
pub const LIP: u32 = 2048;

#[derive(Clone, Copy, Default)]
pub struct Ball { pub p: V3, pub v: V3, pub spin: f32, pub curve: f32, pub rolling: bool, /** over the hole or in it */ pub cup: bool, /** the flag is out for a putt */ pub putt: bool, pub moving: bool, pub time: f32, pub boost: Option<Boost>, pub skips: u8 }

/// How much of the club's speed survives this lie.
pub fn lie(g: Ground, club: usize) -> f32 {
    match (g, club) { (Ground::Rough, PUTTER) => 0.7, (Ground::Rough, _) => 0.88, (Ground::Sand, 7 | 8) => 0.88, (Ground::Sand, 6) => 0.75, (Ground::Sand, _) => 0.6, _ => 1.0 }
}
/// Bounce, grip on landing, and slowing while rolling (m/s²).
fn feel(g: Ground) -> (f32, f32, f32) {
    match g { Ground::Green => (0.30, 0.52, 1.5), Ground::Fairway => (0.34, 0.60, 4.4), Ground::Rough => (0.22, 0.45, 8.0), Ground::Sand => (0.05, 0.25, 15.0), Ground::Drum | Ground::Water => (0.9, 1.0, 2.4) }
}

impl Ball {
    pub fn at(c: &Course, x: f32, z: f32) -> Ball { Ball { p: v3(x, c.height(x, z), z), ..Ball::default() } }

    /// strike: where on the ball it's hit, -1 to 1 each way. Low adds backspin and height, a side bends it the other way.
    pub fn hit(&mut self, club: usize, yaw: f32, power: f32, strike: (f32, f32), lie: f32, boost: Option<Boost>) {
        let k = &CLUBS[club];
        self.boost = boost; self.skips = if boost == Some(Boost::Skimmer) { 3 } else { 0 };
        let lie = if boost == Some(Boost::Rocket) { lie * 1.12 } else { lie };
        // distance grows with speed squared, so the root makes the power bar read as distance
        let s = k.speed * power.clamp(0.02, 1.0).sqrt() * lie;
        let loft = if club == PUTTER { 0.0 } else { (k.loft - strike.1 * 5.0).to_radians() };
        self.v = v3(yaw.sin() * loft.cos(), loft.sin(), yaw.cos() * loft.cos()) * s;
        self.spin = if club == PUTTER { 0.0 } else { k.spin - strike.1 * 0.6 };
        self.curve = if club == PUTTER { 0.0 } else { strike.0 };
        self.rolling = club == PUTTER; self.putt = self.rolling; self.cup = false; self.moving = true; self.time = 0.0;
    }

    pub fn step(&mut self, c: &Course, wind: V3) -> u32 {
        if !self.moving { return 0; }
        let wind = if self.boost == Some(Boost::Calm) { V3::default() } else { wind };
        self.time += DT;
        if self.cup { self.drop(c) } else if self.rolling { self.roll(c) } else { self.fly(c, wind) }
    }

    fn over_cup(&self, c: &Course) -> bool { (self.p.x - c.pin.x).hypot(self.p.z - c.pin.z) < CUP }

    /// Nothing under the ball now, so it falls. A slow one drops below the rim before it gets across and is in.
    /// A fast one is still high enough at the far side to ride up over the rim and run on.
    fn drop(&mut self, c: &Course) -> u32 {
        let mut ev = 0;
        self.v.y -= G * DT;
        self.p = self.p + self.v * DT;
        let (dx, dz) = (self.p.x - c.pin.x, self.p.z - c.pin.z);
        let far = dx.hypot(dz);
        let n = v3(dx, 0., dz) * (1.0 / far.max(1e-5));
        let rim = v3(c.pin.x + n.x * CUP, 0., c.pin.z + n.z * CUP);
        let rim = v3(rim.x, c.height(rim.x, rim.z), rim.z);
        if !self.putt && far < RADIUS + 0.035 && self.v.dot(n) < 0.0 { self.v = v3(self.v.x * -0.12, self.v.y, self.v.z * -0.12); ev |= PIN; }
        let middle = self.p.y + RADIUS;
        if far >= CUP && middle >= rim.y { // over the far side
            self.cup = false; self.p.y = self.p.y.max(rim.y);
            self.rolling = self.v.y < 0.25; if self.rolling { self.v.y = 0.0; }
            return ev | LIP;
        }
        // the nearest point of the rim, or of the wall once the ball's middle is below the rim
        let gap = v3(dx, middle, dz) - v3(n.x * CUP, middle.min(rim.y), n.z * CUP);
        let away = if middle < rim.y { n * -1.0 } else { v3(gap.x, gap.y * 4.0, gap.z).norm() }; // a rounded lip, so a quick ball is thrown up and over
        let gap = gap.dot(away);
        if gap < RADIUS {
            self.p = self.p + away * (RADIUS - gap);
            let into = self.v.dot(away);
            if into < 0.0 { self.v = self.v - away * (into * 1.3); if into < -0.5 { ev |= KNOCK; } }
        }
        let floor = c.pin.y - DEPTH;
        if self.p.y < floor {
            self.p.y = floor;
            if self.v.y > -0.7 || self.time > 60.0 { self.v = V3::default(); self.moving = false; return ev | HOLED; }
            self.v = v3(self.v.x * 0.6, (self.v.y * -0.3).min(1.2), self.v.z * 0.6); ev |= KNOCK; // too low to bounce back out
        }
        ev
    }

    fn fly(&mut self, c: &Course, wind: V3) -> u32 {
        let mut ev = 0;
        let air = self.v - wind;
        let speed = air.len();
        let side = v3(-self.v.z, 0., self.v.x) * (1.0 / self.v.hlen().max(0.5));
        let mut a = v3(0., -G, 0.) - air * (0.0030 * speed);
        a = a + side.cross(self.v.norm()) * (0.095 * self.spin * speed) + side * (self.curve * -0.085 * speed);
        if self.boost == Some(Boost::Glide) && self.v.y < 0.0 { a.y += G * 0.5; }
        for v in c.hole.vents { if (self.p.x - v.0).hypot(self.p.z - v.1) < v.2 && self.p.y > v.3 && self.p.y < v.4 { a.y += 19.0; } }
        self.v = self.v + a * DT;
        self.p = self.p + self.v * DT;
        for t in &c.trees {
            let crown = self.p - (t.p + v3(0., t.h, 0.));
            let trunk = crown.hlen();
            if trunk > t.r { continue; }
            let up = (self.p.y - t.p.y) / t.top();
            let n = if t.pine && up > 0.16 && trunk < t.r * 1.15 * (1.0 - up) { v3(crown.x, trunk * 0.35, crown.z).norm() }
                else if !t.pine && crown.len() < t.r { crown.norm() } else if trunk < 0.3 && self.p.y < t.p.y + t.h { v3(crown.x, 0., crown.z).norm() } else { continue };
            let into = self.v.dot(n);
            if into < 0.0 { self.v = (self.v - n * (1.3 * into)) * 0.45; self.curve = 0.0; ev |= TREE; }
        }
        // the flagstick stops a ball that hits it
        let (dx, dz) = (self.p.x - c.pin.x, self.p.z - c.pin.z);
        if dx.hypot(dz) < 0.16 && self.p.y < c.pin.y + 2.6 && self.p.y > c.pin.y && self.v.x * dx + self.v.z * dz < 0.0 { self.v = v3(self.v.x * -0.12, self.v.y * 0.4, self.v.z * -0.12); ev |= PIN; }
        if self.p.y < CLOUDS || self.time > 40.0 { self.moving = false; return ev | LOST; }
        if self.p.y > c.top || c.edge(self.p.x, self.p.z) > 0.0 { return ev; }
        let h = c.height(self.p.x, self.p.z);
        if self.p.y > h { return ev; }
        if self.p.y > h - 0.5 && self.over_cup(c) { self.cup = true; return ev; }
        if self.p.y < h - 1.2 { // hit the side of an island: bounce off the rock and fall
            let e = 0.5;
            let n = v3(c.edge(self.p.x + e, self.p.z) - c.edge(self.p.x - e, self.p.z), 0., c.edge(self.p.x, self.p.z + e) - c.edge(self.p.x, self.p.z - e)).norm();
            let into = self.v.dot(n);
            if into < 0.0 { self.v = (self.v - n * (1.4 * into)) * 0.5; ev |= BOUNCE; }
            return ev;
        }
        self.p.y = h;
        let n = c.normal(self.p.x, self.p.z);
        let into = self.v.dot(n);
        if into >= 0.0 { return ev; }
        let g = c.ground(self.p.x, self.p.z);
        if g == Ground::Water {
            if self.skips == 0 { self.moving = false; return ev | LOST | WATER; }
            self.skips -= 1; self.v = (self.v - n * into) * 0.82 + n * (-into * 0.6).max(3.5); self.curve = 0.0;
            return ev | SKIM;
        }
        let (bounce, grip, _) = feel(g);
        let along = self.v - n * into;
        if g == Ground::Drum {
            self.v = along * 0.9 + n * (-into * 0.9).max(19.0); self.spin = 0.5; self.curve = 0.0;
            return ev | DRUM;
        }
        // backspin bites: it takes speed off, and on a soft green can pull the ball back
        let bite = self.spin * (-into * 0.28).min(4.5) * if g == Ground::Green { 1.0 } else { 0.5 };
        let mut v = along * grip - along.norm() * bite;
        if v.dot(along) < 0.0 { v = v * 0.5; }
        let up = -into * bounce;
        self.spin *= 0.4; self.curve = 0.0;
        if up < 0.9 { self.v = v; self.rolling = true; } else { self.v = v + n * up; }
        ev | BOUNCE
    }

    fn roll(&mut self, c: &Course) -> u32 {
        if c.edge(self.p.x, self.p.z) > 0.0 { self.rolling = false; return 0; }
        let g = c.ground(self.p.x, self.p.z);
        if g == Ground::Drum { self.v.y = 19.0; self.p.y += 0.02; self.rolling = false; self.spin = 0.5; return DRUM; }
        if g == Ground::Water {
            if self.skips == 0 { self.moving = false; return LOST | WATER; }
            self.skips -= 1; self.v.y = 3.5; self.p.y += 0.02; self.rolling = false;
            return SKIM;
        }
        let n = c.normal(self.p.x, self.p.z);
        let pull = v3(n.x * n.y, 0., n.z * n.y) * G;
        let friction = feel(g).2;
        let mut v = v3(self.v.x, 0., self.v.z) + pull * DT;
        let s = v.len();
        let to = v3(c.pin.x - self.p.x, 0., c.pin.z - self.p.z);
        let magnet = self.boost == Some(Boost::Magnet) && to.len() < 4.0;
        if magnet { v = v * (1.0 - 1.5 * DT) + to.norm() * (5.0 * DT); }
        if to.len() < CUP { self.cup = true; if magnet { self.v = self.v * (2.0 / s.max(2.0)); } return self.drop(c); }
        if s < friction * DT || (s < 0.12 && pull.len() < friction) || self.time > 60.0 { self.v = V3::default(); self.moving = false; return REST; }
        v = v * (1.0 - friction * DT / s);
        let (x, z) = (self.p.x + v.x * DT, self.p.z + v.z * DT);
        let h = c.height(x, z);
        self.v = v3(v.x, (h - self.p.y) / DT, v.z);
        self.p = v3(x, h, z);
        0
    }
}

/// How far each club goes on flat ground with a full swing: until it lands, or for the putter until it stops.
pub fn reaches() -> [f32; CLUBS.len()] { core::array::from_fn(|i| if i == PUTTER { CLUBS[i].speed * CLUBS[i].speed / (2.0 * feel(Ground::Green).2) } else { carry(i, None) }) }
pub fn carry(club: usize, boost: Option<Boost>) -> f32 {
    let mut b = Ball::default();
    b.hit(club, 0.0, 1.0, (0., 0.), 1.0, boost);
    let empty = Course { hole: &EMPTY, trees: vec![], ponds: vec![], top: 1e9, look: 0, pin: v3(0., 0., -999.) };
    while b.p.y >= 0.0 { b.fly(&empty, V3::default()); }
    b.p.z
}
static EMPTY: Hole = Hole { name: "", tip: "", par: 0, pin: (0., -999.), green: 1., tilt: (0., 0.), via: &[], land: &[], sand: &[], water: &[], drums: &[], vents: &[], trees: 0 };
