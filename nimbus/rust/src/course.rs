//! The nine holes. Each island is a chain of capsules ("land"), and the ground is worked out from
//! them on demand, so the picture and the physics can never disagree.
//! x is to the left when looking up the hole, z is up the hole, y is up. Everything is in metres.
use crate::math::*;

/// A stretch of land from a to b: ax, az, height at a, bx, bz, height at b, half-width.
pub struct Land(pub f32, pub f32, pub f32, pub f32, pub f32, pub f32, pub f32);
pub struct Hole {
    pub name: &'static str,
    pub tip: &'static str,
    pub par: u32,
    pub pin: (f32, f32),
    pub green: f32,
    /// how steeply the green leans, in x and z
    pub tilt: (f32, f32),
    /// suggested spots to aim for on the way
    pub via: &'static [(f32, f32)],
    pub land: &'static [Land],
    /// sand: x, z, radius
    pub sand: &'static [(f32, f32, f32)],
    /// ponds: x, z, radius
    pub water: &'static [(f32, f32, f32)],
    /// drum pads that bounce the ball: x, z, radius
    pub drums: &'static [(f32, f32, f32)],
    /// updrafts: x, z, radius, bottom, top
    pub vents: &'static [(f32, f32, f32, f32, f32)],
    pub trees: u32,
}

pub const COURSES: [&str; 3] = ["Sundown", "Skywater", "Northglow"];
const PLAIN: Hole = Hole { name: "", tip: "", par: 3, pin: (0., 0.), green: 13., tilt: (0.01, 0.012), via: &[], land: &[], sand: &[], water: &[], drums: &[], vents: &[], trees: 10 };

/// Three courses of nine, in order.
pub const HOLES: [Hole; 27] = [
    // ----- Sundown: small islands and long jumps
    Hole { name: "First Light", tip: "Pull back from the ball until the meter meets the white mark, then let go.", par: 3, pin: (-4., 126.), green: 13., tilt: (0.01, 0.015), via: &[],
        land: &[Land(0., -4., 0., 0., 60., 1., 21.), Land(0., 60., 1., -4., 126., 3., 25.)], sand: &[(12., 112., 5.5)], water: &[], drums: &[], vents: &[], trees: 16 },
    Hole { name: "Stepping Stones", tip: "Land on the middle island first. The gaps cost you a stroke.", par: 4, pin: (6., 292.), green: 13., tilt: (-0.015, 0.012), via: &[(-6., 172.)],
        land: &[Land(0., -4., 0., 0., 24., 0., 17.), Land(-6., 142., -3., -6., 202., -4., 27.), Land(4., 272., 1., 6., 296., 2., 25.)], sand: &[(-20., 186., 6.), (-8., 279., 5.)], water: &[], drums: &[], vents: &[], trees: 15 },
    Hole { name: "The Elbow", tip: "Strike the ball off-centre to bend it around the corner.", par: 4, pin: (-128., 268.), green: 14., tilt: (0.02, -0.01), via: &[(-6., 192.)],
        land: &[Land(0., -4., 2., 0., 178., 0., 21.), Land(0., 178., 0., -56., 232., 1., 25.), Land(-56., 232., 1., -128., 268., 4., 23.)], sand: &[(14., 196., 8.), (-108., 272., 6.)], water: &[], drums: &[], vents: &[], trees: 30 },
    Hole { name: "Warm Front", tip: "The rising air lifts your ball. Fly through it to reach the high green.", par: 3, pin: (0., 142.), green: 15., tilt: (0., 0.015), via: &[],
        land: &[Land(0., -4., 0., 0., 14., 0., 16.), Land(0., 134., 24., 0., 154., 25., 26.)], sand: &[(-15., 132., 5.)], water: &[], drums: &[], vents: &[(0., 72., 15., -30., 34.)], trees: 9 },
    Hole { name: "Drumroll", tip: "Pink drums bounce the ball. Aim for one to skip across the gap.", par: 4, pin: (10., 300.), green: 13., tilt: (0.015, 0.015), via: &[(0., 156.)],
        land: &[Land(0., -4., 6., 0., 30., 5., 17.), Land(0., 126., 0., 0., 176., -1., 22.), Land(8., 262., 5., 10., 304., 6., 25.)], sand: &[(-9., 284., 6.)], water: &[], drums: &[(0., 164., 7.5)], vents: &[], trees: 13 },
    Hole { name: "Long Exhale", tip: "Three islands, three good shots. Check the wind before each one.", par: 5, pin: (34., 462.), green: 14., tilt: (-0.012, 0.02), via: &[(22., 188.), (-24., 338.)],
        land: &[Land(0., -4., 0., 0., 50., 0., 18.), Land(20., 142., -2., 24., 222., -2., 27.), Land(-22., 290., -5., -26., 362., -4., 27.), Land(28., 432., 0., 34., 466., 1., 26.)],
        sand: &[(38., 196., 8.), (-40., 330., 7.), (18., 446., 5.)], water: &[], drums: &[], vents: &[], trees: 30 },
    Hole { name: "The Saddle", tip: "This green leans hard. The lines on it show the slope.", par: 3, pin: (3., 108.), green: 17., tilt: (0.045, 0.012), via: &[],
        land: &[Land(0., -4., 7., 0., 10., 7., 15.), Land(-4., 102., 0., 8., 114., 0., 27.)], sand: &[(-19., 102., 4.5), (0., 86., 5.), (24., 108., 4.5)], water: &[], drums: &[], vents: &[], trees: 8 },
    Hole { name: "Two Minds", tip: "Go left for the safe way round, or right for the short cut.", par: 4, pin: (0., 296.), green: 13., tilt: (0.01, 0.02), via: &[(44., 168.)],
        land: &[Land(0., -4., 0., 0., 24., 0., 18.), Land(24., 96., 0., 46., 178., 0., 23.), Land(46., 178., 0., 0., 296., 3., 21.), Land(-36., 190., 1., -34., 204., 1., 12.)],
        sand: &[(58., 184., 6.), (12., 283., 4.5)], water: &[], drums: &[(-35., 197., 6.)], vents: &[], trees: 26 },
    Hole { name: "Last Light", tip: "All downhill from here. Let it fly.", par: 5, pin: (-20., 448.), green: 15., tilt: (0.015, 0.015), via: &[(8., 198.), (-34., 344.)],
        land: &[Land(0., -4., 46., 0., 20., 45., 17.), Land(6., 146., 24., 10., 230., 20., 28.), Land(-30., 300., 9., -36., 366., 6., 27.), Land(-22., 426., 0., -20., 452., 0., 26.)],
        sand: &[(26., 212., 7.), (-50., 340., 7.), (-6., 434., 5.)], water: &[], drums: &[], vents: &[(-28., 262., 13., -25., 22.)], trees: 28 },
    // ----- Skywater: broad meadows full of ponds
    Hole { name: "Dewdrop", tip: "The pond costs a stroke, and you play again from the same spot.", par: 3, pin: (3., 122.), land: &[Land(0., -4., 0., 3., 126., 1., 28.)], water: &[(0., 66., 15.)], sand: &[(18., 116., 4.5)], trees: 14, ..PLAIN },
    Hole { name: "Heron Bend", tip: "The brave line goes over the corner pond.", par: 4, pin: (74., 262.), via: &[(4., 150.)], land: &[Land(0., -4., 0., 0., 156., 0., 26.), Land(0., 156., 0., 74., 266., 2., 28.)], water: &[(40., 180., 13.)], sand: &[(-14., 168., 6.), (58., 268., 5.)], trees: 26, ..PLAIN },
    Hole { name: "Two Moons", tip: "Two ponds, and a strip of fairway between them.", par: 4, pin: (0., 276.), via: &[(0., 158.)], land: &[Land(0., -4., 1., 0., 90., 0., 25.), Land(0., 90., 0., 0., 280., 0., 36.)], water: &[(-22., 112., 13.), (21., 208., 14.)], sand: &[(-17., 262., 5.5)], trees: 28, ..PLAIN },
    Hole { name: "Lily Island", tip: "The green sits on its own small island. Pick the right club.", par: 3, pin: (0., 104.), green: 12., tilt: (0.012, 0.016), land: &[Land(0., -4., 5., 0., 12., 5., 17.), Land(0., 100., 0., 0., 108., 0., 25.)], water: &[(-14., 88., 5.)], sand: &[(17., 103., 3.5)], trees: 7, ..PLAIN },
    Hole { name: "Long Reflection", tip: "Water runs all down the left. Favour the right side.", par: 5, pin: (-8., 446.), green: 14., via: &[(-10., 164.), (-12., 318.)], land: &[Land(0., -4., 0., 0., 446., 0., 34.)], water: &[(20., 140., 13.), (21., 188., 14.), (19., 292., 13.), (20., 342., 13.), (17., 424., 9.)], sand: &[(-24., 206., 6.), (-26., 440., 5.)], trees: 34, ..PLAIN },
    Hole { name: "Skipping Stone", tip: "Bounce off the drum to clear the big gap.", par: 4, pin: (-14., 284.), via: &[(0., 148.)], land: &[Land(0., -4., 3., 0., 24., 3., 18.), Land(0., 118., 0., 0., 166., 0., 27.), Land(-14., 246., 4., -14., 290., 4., 26.)], drums: &[(0., 160., 7.)], water: &[(-16., 126., 6.5)], sand: &[(3., 274., 5.)], trees: 16, ..PLAIN },
    Hole { name: "Halfpipe", tip: "Lay up short of the pond, or fly the lot.", par: 4, pin: (-52., 250.), via: &[(6., 122.)], land: &[Land(0., -4., 6., 6., 140., 2., 25.), Land(6., 140., 2., -52., 254., 0., 28.)], water: &[(-16., 184., 15.)], sand: &[(-66., 238., 5.), (22., 142., 5.)], trees: 26, ..PLAIN },
    Hole { name: "Pearl", tip: "A pond in front and sand behind. Take enough club.", par: 3, pin: (-6., 138.), green: 14., tilt: (-0.015, 0.02), land: &[Land(0., -4., 3., 0., 40., 2., 20.), Land(0., 40., 2., -6., 142., 0., 30.)], water: &[(-6., 104., 12.)], sand: &[(-12., 158., 4.5), (14., 142., 4.5)], trees: 16, ..PLAIN },
    Hole { name: "Waterline", tip: "Three ponds stand between you and the last green.", par: 5, pin: (30., 440.), green: 15., via: &[(0., 158.), (16., 306.)], land: &[Land(0., -4., 8., 0., 190., 3., 29.), Land(0., 190., 3., 30., 444., 0., 32.)], water: &[(-14., 100., 12.), (8., 228., 15.), (26., 392., 13.)], sand: &[(-16., 316., 7.), (46., 428., 5.)], trees: 34, ..PLAIN },
    // ----- Northglow: narrow ridges, big climbs and rising air
    Hole { name: "Cold Start", tip: "A narrow ridge. Straight beats long.", par: 4, pin: (0., 254.), via: &[(0., 138.)], land: &[Land(0., -4., 0., 0., 254., 9., 19.), Land(0., 250., 9., 0., 258., 9., 24.)], sand: &[(13., 236., 4.)], trees: 24, ..PLAIN },
    Hole { name: "High Shelf", tip: "Ride the rising air up to the green.", par: 3, pin: (6., 132.), green: 14., land: &[Land(0., -4., 0., 0., 12., 0., 16.), Land(6., 126., 20., 6., 144., 21., 26.)], vents: &[(3., 66., 14., -30., 30.)], sand: &[(20., 122., 4.5)], trees: 8, ..PLAIN },
    Hole { name: "Lantern Row", tip: "Curve it left around the trees.", par: 4, pin: (96., 236.), via: &[(4., 146.)], land: &[Land(0., -4., 4., 0., 150., 2., 21.), Land(0., 150., 2., 96., 240., 0., 24.)], sand: &[(-10., 160., 5.), (80., 240., 4.5)], trees: 30, ..PLAIN },
    Hole { name: "The Drop", tip: "It is a long way down, so take less club than you think.", par: 3, pin: (0., 118.), green: 15., land: &[Land(0., -4., 38., 0., 8., 38., 15.), Land(0., 112., 0., 0., 124., 0., 28.)], water: &[(-16., 100., 6.)], sand: &[(17., 108., 5.)], trees: 9, ..PLAIN },
    Hole { name: "Switchback", tip: "Right, then left. Three tidy shots will do it.", par: 5, pin: (30., 408.), green: 14., via: &[(-10., 150.), (-52., 282.)], land: &[Land(0., -4., 0., -8., 156., 3., 22.), Land(-8., 156., 3., -52., 284., 6., 24.), Land(-52., 284., 6., 30., 412., 10., 24.)], sand: &[(-24., 158., 5.), (-66., 290., 5.), (14., 408., 5.)], trees: 40, ..PLAIN },
    Hole { name: "Echo", tip: "Two drums in a line. Can you hit both?", par: 4, pin: (0., 304.), via: &[(0., 150.)], land: &[Land(0., -4., 4., 0., 20., 4., 16.), Land(0., 128., 0., 0., 160., 0., 21.), Land(0., 208., 0., 0., 224., 0., 17.), Land(0., 272., 3., 0., 308., 3., 25.)], drums: &[(0., 152., 6.5), (0., 216., 7.)], sand: &[(-16., 290., 5.)], trees: 16, ..PLAIN },
    Hole { name: "Thin Ice", tip: "Water on both sides of the green, so land it softly.", par: 3, pin: (0., 112.), green: 13., tilt: (0.02, 0.012), land: &[Land(0., -4., 6., 0., 10., 6., 15.), Land(0., 98., 0., 0., 122., 0., 34.)], water: &[(-24., 112., 6.), (24., 110., 6.)], trees: 10, ..PLAIN },
    Hole { name: "Staircase", tip: "Each island is higher than the last.", par: 4, pin: (-10., 276.), via: &[(10., 146.)], land: &[Land(0., -4., 0., 0., 20., 0., 17.), Land(10., 120., 7., 10., 172., 9., 25.), Land(-10., 244., 18., -10., 282., 19., 26.)], sand: &[(24., 160., 5.), (-24., 262., 5.)], trees: 18, ..PLAIN },
    Hole { name: "Northern Line", tip: "The rising air on the last gap gives you extra reach.", par: 5, pin: (0., 456.), green: 15., tilt: (0.02, 0.018), via: &[(-14., 164.), (12., 306.)], land: &[Land(0., -4., 10., 0., 30., 9., 18.), Land(-14., 130., 4., -14., 194., 3., 27.), Land(12., 266., 0., 12., 332., 0., 27.), Land(0., 424., 8., 0., 462., 9., 27.)], vents: &[(6., 380., 14., -30., 20.)], water: &[(-28., 184., 7.)], sand: &[(28., 320., 6.), (-17., 444., 5.)], trees: 28, ..PLAIN },
];

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Ground { Green, Fairway, Rough, Sand, Drum, Water }

/// A tree: where the trunk stands, the height of the middle of its crown, and how wide the crown is. A pine is a cone, the rest are round.
#[derive(Clone, Copy)]
pub struct Tree { pub p: V3, pub h: f32, pub r: f32, pub pine: bool }
impl Tree { /// how tall the whole tree is
    pub fn top(&self) -> f32 { self.h + self.r * if self.pine { 1.8 } else { 1.0 } } }

pub struct Course { pub hole: &'static Hole, pub trees: Vec<Tree>, pub pin: V3, pub ponds: Vec<(f32, f32, f32, f32)>,
    /// higher than any ground here, so a ball above it can't be touching any
    pub top: f32,
    /// which of the three courses it belongs to, for the scenery
    pub look: usize }

fn capsule(l: &Land, x: f32, z: f32) -> (f32, f32) {
    let (dx, dz) = (l.3 - l.0, l.4 - l.1);
    let t = (((x - l.0) * dx + (z - l.1) * dz) / (dx * dx + dz * dz).max(1e-6)).clamp(0.0, 1.0);
    ((x - l.0 - dx * t).hypot(z - l.1 - dz * t) - l.6, l.2 + (l.5 - l.2) * t)
}
const FAIRWAY_IN: f32 = 7.0; // the fairway starts this far in from the edge

impl Course {
    pub fn new(i: usize) -> Course {
        let hole = &HOLES[i.min(HOLES.len() - 1)];
        let mut c = Course { hole, trees: vec![], pin: v3(0., 0., 0.), ponds: vec![], top: hole.land.iter().fold(-1e9, |t: f32, l| t.max(l.2).max(l.5)) + 4.0, look: i.min(HOLES.len() - 1) / 9 };
        // a pond is level, a little below the ground at its middle
        c.ponds = hole.water.iter().map(|w| (w.0, w.1, w.2, c.land(w.0, w.1) - 0.7)).collect();
        c.pin = v3(hole.pin.0, c.height(hole.pin.0, hole.pin.1), hole.pin.1);
        let (x0, z0, x1, z1) = c.bounds();
        let salt = i as i32 * 977;
        for k in 0..2000 {
            if c.trees.len() as u32 >= hole.trees { break; }
            let (x, z) = (x0 + (x1 - x0) * hash(k, salt), z0 + (z1 - z0) * hash(k, salt + 1));
            let e = c.edge(x, z);
            // only in the rough near the edge, off the tee, and clear of the green, sand, drums and each other
            if !(-FAIRWAY_IN + 0.5..-2.0).contains(&e) || z < 26. || (x - hole.pin.0).hypot(z - hole.pin.1) < hole.green + 5. { continue; }
            if hole.sand.iter().chain(hole.drums).chain(hole.water).any(|s| (x - s.0).hypot(z - s.1) < s.2 + 2.5) || c.trees.iter().any(|t| (x - t.p.x).hypot(z - t.p.z) < 6.) { continue; }
            // and not on the line of play
            let mut from = (0., 0.);
            if hole.via.iter().chain([&hole.pin]).any(|to| { let l = Land(from.0, from.1, 0., to.0, to.1, 0., 8.); from = *to; capsule(&l, x, z).0 < 0.0 }) { continue; }
            let s = hash(k, salt + 2);
            c.trees.push(Tree { p: v3(x, c.height(x, z), z), h: 5.0 + 3.8 * s, r: 2.1 + 1.1 * s, pine: hash(k, salt + 3) < [0.3, 0.12, 0.85][i / 9] });
        }
        c
    }
    pub fn bounds(&self) -> (f32, f32, f32, f32) {
        self.hole.land.iter().fold((1e9, 1e9, -1e9, -1e9), |b: (f32, f32, f32, f32), l| (b.0.min(l.0.min(l.3) - l.6 - 3.), b.1.min(l.1.min(l.4) - l.6 - 3.), b.2.max(l.0.max(l.3) + l.6 + 3.), b.3.max(l.1.max(l.4) + l.6 + 3.)))
    }
    /// Distance to the edge of the land: negative on it, positive out over the clouds.
    pub fn edge(&self, x: f32, z: f32) -> f32 {
        let wobble = 1.3 * (x * 0.17 + z * 0.05).sin() + 1.1 * (z * 0.21 - x * 0.08).sin();
        self.hole.land.iter().map(|l| capsule(l, x, z).0).fold(1e9, f32::min) + wobble
    }
    pub fn green(&self, x: f32, z: f32) -> f32 {
        let (dx, dz) = (x - self.hole.pin.0, z - self.hole.pin.1);
        dx.hypot(dz) - self.hole.green * (1.0 + 0.13 * (2.0 * dx.atan2(dz) + self.hole.green).sin())
    }
    pub fn sand(&self, x: f32, z: f32) -> f32 {
        self.hole.sand.iter().map(|s| { let (dx, dz) = (x - s.0, z - s.1); dx.hypot(dz) - s.2 * (1.0 + 0.16 * (3.0 * dx.atan2(dz) + s.2).sin()) }).fold(1e9, f32::min)
    }
    fn pond(p: &(f32, f32, f32, f32), x: f32, z: f32) -> f32 { let (dx, dz) = (x - p.0, z - p.1); dx.hypot(dz) - p.2 * (1.0 + 0.12 * (2.0 * dx.atan2(dz) + p.2).sin()) }
    pub fn water(&self, x: f32, z: f32) -> f32 { self.ponds.iter().map(|p| Self::pond(p, x, z)).fold(1e9, f32::min) }
    pub fn height(&self, x: f32, z: f32) -> f32 {
        self.ponds.iter().fold(self.land(x, z), |h, p| { let k = smooth(6.0, 0.0, Self::pond(p, x, z)); h + (p.3 - h) * k })
    }
    fn land(&self, x: f32, z: f32) -> f32 {
        let (mut sum, mut weight) = (0.0, 0.0);
        for l in self.hole.land {
            let (d, h) = capsule(l, x, z);
            let w = (4.0 - d).max(0.001).powi(2);
            sum += h * w; weight += w;
        }
        let g = self.green(x, z);
        let calm = smooth(-2.0, 14.0, g) * smooth(8.0, 26.0, x.hypot(z)); // greens and tees are smooth
        let bumps = 0.7 * (x * 0.09 + 1.3).sin() * (z * 0.075).cos() + 0.35 * (x * 0.19 - z * 0.16).sin();
        let lean = 1.0 - smooth(0.0, 12.0, g);
        let (dx, dz) = (x - self.hole.pin.0, z - self.hole.pin.1);
        let gentle = 0.10 * (dx * 0.33).sin() * (dz * 0.29 + 0.8).cos();
        sum / weight + bumps * calm + lean * (dx * self.hole.tilt.0 + dz * self.hole.tilt.1 + gentle) - 1.1 * smooth(0.5, -4.0, self.sand(x, z))
    }
    pub fn normal(&self, x: f32, z: f32) -> V3 {
        let e = 0.25;
        v3(self.height(x - e, z) - self.height(x + e, z), 2.0 * e, self.height(x, z - e) - self.height(x, z + e)).norm()
    }
    pub fn ground(&self, x: f32, z: f32) -> Ground {
        if self.hole.drums.iter().any(|d| (x - d.0).hypot(z - d.1) < d.2) { Ground::Drum }
        else if self.water(x, z) < 0.0 { Ground::Water }
        else if self.sand(x, z) < 0.0 { Ground::Sand }
        else if self.green(x, z) < 0.0 { Ground::Green }
        else if self.edge(x, z) < -FAIRWAY_IN || x.hypot(z) < 5.0 { Ground::Fairway }
        else { Ground::Rough }
    }
}
