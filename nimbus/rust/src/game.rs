//! One hole in progress: whose shot it is, the wind, the score, the rings and the camera.
use crate::ball::*;
use crate::course::*;
use crate::math::*;

pub const MAX_STROKES: u32 = 10;
/// How many power-ups you can carry.
pub const BAG: usize = 3;
/// From letting go to the club meeting the ball.
pub const SWING: f32 = 0.34;
#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Phase { Aim, Moving, Lost, Done }
/// A hoop in the air. Fly through it to win its power-up.
#[derive(Clone, Copy)]
pub struct Ring { pub p: V3, pub yaw: f32, pub r: f32, pub gives: Boost, pub on: bool }
/// Confetti, turf and splashes. They only look nice.
#[derive(Clone, Copy)]
pub struct Bit { pub p: V3, pub v: V3, pub life: f32, pub size: f32, pub col: [f32; 3] }

/// The camera, as a pose around the ball. Each part glides, so nothing ever jumps.
#[derive(Clone, Copy, Default)]
pub struct Rig { yaw: Glide, back: Glide, up: Glide, ahead: Glide, lift: Glide }

pub struct Game {
    pub hole: usize, pub course: Course, pub reach: [f32; CLUBS.len()],
    pub ball: Ball, pub from: V3, pub phase: Phase, pub wait: f32,
    pub strokes: u32, /* the hole ends here, holed or not */ pub limit: u32, pub yaw: f32, pub club: usize, pub strike: (f32, f32), pub wind: V3,
    pub trail: Vec<V3>, pub events: u32, pub last: f32, pub overview: bool,
    pub eye: V3, pub at: V3, pub zoom: f32, pub tilt: f32, pub showcase: bool,
    rig: Rig, /* where the camera was when it last had to change its mind, fading out */ off: (V3, V3, f32), view: (bool, bool, usize), was: V3, launch: f32, held: V3, spin: f32,
    /// where the white mark sits on the power meter, 0 to 1
    pub mark: f32,
    /// how far the club is drawn back, 0 to 1, and the swing in progress: seconds since letting go, and its power
    pub pull: f32, pub swing: Option<(f32, f32)>,
    pub rings: Vec<Ring>, pub bag: Vec<Boost>, pub armed: Option<usize>, pub bits: Vec<Bit>,
    /// the other players' balls in an online game: where they are, and where they were last heard to be
    pub others: [Option<(V3, V3)>; 8],
}

/// The wind this seed brings.
pub fn wind(seed: i32) -> V3 { let (a, s) = (hash(seed, 5) * core::f32::consts::TAU, 0.5 + 5.0 * hash(seed, 6)); v3(a.sin() * s, 0., a.cos() * s) }

impl Game {
    pub fn new() -> Game {
        let course = Course::new(0);
        let o = V3::default();
        let mut g = Game { hole: 0, ball: Ball::at(&course, 0., 0.), course, reach: reaches(), from: o, phase: Phase::Aim, wait: 0.0, strokes: 0, limit: MAX_STROKES, yaw: 0.0, club: 0, strike: (0., 0.), wind: o, trail: vec![], events: 0, last: 0.0, overview: false,
            eye: o, at: o, zoom: 1.0, tilt: 1.0, showcase: false, rig: Rig::default(), off: (o, o, 9.0), view: (false, false, 0), was: o, launch: 9.0, held: o, spin: 0.0, mark: 1.0, pull: 0.0, swing: None, rings: vec![], bag: vec![], armed: None, bits: vec![], others: [None; 8] };
        g.load(0, 1);
        g
    }
    /// The seed sets the wind and what the rings hold, so friends on the same hole get the same day.
    pub fn load(&mut self, i: usize, seed: i32) {
        self.others = [None; 8]; self.hole = i.min(HOLES.len() - 1); self.course = Course::new(i);
        self.ball = Ball::at(&self.course, 0., 0.); self.strokes = 0; self.trail.clear(); self.bits.clear(); self.last = 0.0; self.events = 0; self.pull = 0.0; self.swing = None; self.armed = None;
        self.wind = wind(seed); self.limit = MAX_STROKES;
        self.hang_rings(seed);
        self.ready();
        let t = self.pose(); self.rig = Rig { yaw: Glide::at(t[0]), back: Glide::at(t[1]), up: Glide::at(t[2]), ahead: Glide::at(t[3]), lift: Glide::at(t[4]) };
        self.view.2 = usize::MAX; self.was = self.ball.p; self.launch = 9.0;
        self.move_camera(0.0, 0.0);
    }
    /// One ring on the path of a good shot along each leg, and a second one off to the side of the first leg that you have to work for.
    fn hang_rings(&mut self, seed: i32) {
        self.rings.clear();
        let mut from = (0.0, 0.0);
        for (n, &to) in self.course.hole.via.iter().chain([&self.course.hole.pin]).enumerate() {
            let n = n as i32;
            let (dx, dz) = (to.0 - from.0, to.1 - from.1);
            let (far, yaw) = (dx.hypot(dz), dx.atan2(dz));
            let club = (0..PUTTER).rev().find(|&i| self.reach[i] > far * 1.03).unwrap_or(0);
            let mut b = Ball::at(&self.course, from.0, from.1);
            b.hit(club, yaw, (far / self.reach[club]).min(1.0), (0., 0.), 1.0, None);
            let stop = far * (0.42 + 0.2 * hash(self.hole as i32, n + 40));
            while b.moving && (b.p.x - from.0).hypot(b.p.z - from.1) < stop { b.step(&self.course, V3::default()); }
            let way = if hash(self.hole as i32, n + 50) < 0.5 { -1.0 } else { 1.0 };
            for (k, side, r) in [(0, 1.5, 4.6), (1, 12.0, 3.6)] { if k == 0 || n == 0 {
                self.rings.push(Ring { p: b.p + v3(-yaw.cos() * side * way, 0.5 + 2.0 * k as f32, yaw.sin() * side * way), yaw, r, gives: BOOSTS[(hash(seed, 70 + n * 2 + k) * 4.999) as usize], on: true });
            } }
            from = to;
        }
    }
    pub fn to_pin(&self) -> f32 { (self.course.pin - self.ball.p).hlen() }
    pub fn lie(&self) -> Ground { self.course.ground(self.ball.p.x, self.ball.p.z) }
    pub fn boost(&self) -> Option<Boost> { self.armed.and_then(|i| self.bag.get(i).copied()) }
    /// How far this club goes from here with a full swing.
    pub fn range(&self) -> f32 { self.reach[self.club] * lie(self.lie(), self.club).powi(2) * if self.boost() == Some(Boost::Rocket) { 1.22 } else { 1.0 } }
    /// Where a sensible player would aim: the pin, or the next stop on the way to it.
    pub fn target(&self) -> (f32, f32) {
        let pin = self.course.hole.pin;
        let left = self.to_pin();
        if left < 165.0 { return pin; }
        self.course.hole.via.iter().copied().find(|v| (v.0 - pin.0).hypot(v.1 - pin.1) + 30.0 < left).unwrap_or(pin)
    }
    /// Try this club at the target on a still day. Gives the power that finishes nearest, and how far off it was.
    fn try_club(&self, club: usize) -> (f32, f32) {
        let t = self.target();
        let (dx, dz) = (t.0 - self.ball.p.x, t.1 - self.ball.p.z);
        if club == PUTTER { // the softest putt that climbs or runs down to the hole, and a little more so it doesn't stop short
            let (far, yaw) = (dx.hypot(dz), dx.atan2(dz));
            let gets_there = |p: f32| {
                let mut b = self.ball; b.hit(club, yaw, p, (0., 0.), lie(self.lie(), club), None);
                while b.moving { if b.step(&self.course, V3::default()) & (HOLED | LOST) != 0 { return true; } let d = b.p - self.ball.p; if d.x * yaw.sin() + d.z * yaw.cos() > far - 0.1 { return true; } }
                false
            };
            let (mut low, mut high) = (0.0, 1.0);
            for _ in 0..10 { let p = (low + high) * 0.5; if gets_there(p) { high = p } else { low = p } }
            return ((high + 0.5 / self.reach[PUTTER]).min(1.0), 0.0);
        }
        let miss = |p: f32| {
            let mut b = self.ball;
            b.hit(club, dx.atan2(dz), p, (0., 0.), lie(self.lie(), club), None);
            while b.moving { if b.step(&self.course, V3::default()) & LOST != 0 { return 1e3 + (b.p.x - t.0).hypot(b.p.z - t.1); } }
            (b.p.x - t.0).hypot(b.p.z - t.1)
        };
        // a drop to the target needs far less than the distance suggests, a climb a little more
        let guess = (dx.hypot(dz) / (self.reach[club] * lie(self.lie(), club).powi(2))).min(1.0);
        (0..11).map(|k| (guess * (0.5 + 0.06 * k as f32)).clamp(0.02, 1.0)).map(|p| (p, miss(p))).min_by(|a, b| a.1.total_cmp(&b.1)).unwrap()
    }
    pub fn set_club(&mut self, i: usize) { self.club = i.min(PUTTER); self.mark = self.try_club(self.club).0; }
    /// Set up for the next shot: face the target with a club that gets there.
    fn ready(&mut self) {
        self.phase = Phase::Aim; self.from = self.ball.p; self.strike = (0., 0.); self.overview = false; self.tilt = 1.0; self.pull = 0.0;
        let t = self.target();
        let (dx, dz) = (t.0 - self.ball.p.x, t.1 - self.ball.p.z);
        self.yaw = dx.atan2(dz);
        if self.lie() == Ground::Green { return self.set_club(PUTTER); }
        // the shortest club that finishes close to it, or failing that the one that gets nearest
        let tries = (0..PUTTER).rev().filter(|&i| i == 0 || self.reach[i] * 1.1 > dx.hypot(dz)).map(|i| (i, self.try_club(i)));
        let mut best = (0, (1.0, f32::MAX));
        for t in tries { if t.1.1 < best.1.1 { best = t; } if best.1.1 < 6.0 { break; } }
        (self.club, self.mark) = (best.0, best.1.0);
    }
    /// Let go of the club. The ball leaves when the club reaches it.
    pub fn release(&mut self, power: f32) { if self.phase == Phase::Aim && self.swing.is_none() { self.pull = power; self.swing = Some((0.0, power)); self.overview = false; } }
    pub fn shoot(&mut self, power: f32) {
        if self.phase != Phase::Aim { return; }
        let l = lie(self.lie(), self.club);
        let boost = self.boost();
        if let (Some(i), Some(_)) = (self.armed.take(), boost) { self.bag.remove(i); }
        self.ball.hit(self.club, self.yaw, power, self.strike, l, boost);
        self.strokes += 1; self.phase = Phase::Moving; self.overview = false; self.trail.clear(); self.launch = 0.0; self.held = self.eye;
        if self.club != PUTTER { self.burst(self.ball.p, 9, 2.6, 0.06, if self.lie() == Ground::Sand { SANDY } else { TURFY }); }
    }
    fn burst(&mut self, p: V3, n: i32, speed: f32, size: f32, col: [f32; 3]) {
        for k in 0..n {
            let s = self.bits.len() as i32 * 31 + (p.x * 97.0) as i32 + k;
            let (a, u) = (hash(s, 1) * core::f32::consts::TAU, hash(s, 2));
            let shade = 0.8 + 0.4 * hash(s, 3);
            self.bits.push(Bit { p: p + v3(0., 0.08, 0.), v: v3(a.cos() * u, 0.7 + hash(s, 4), a.sin() * u) * speed, life: 0.5 + 0.5 * hash(s, 5), size: size * (0.6 + hash(s, 6)), col: col.map(|c| c * shade) });
        }
    }
    pub fn tick(&mut self) {
        if let Some((t, power)) = self.swing {
            self.swing = if t > 0.9 { None } else { Some((t + DT, power)) };
            if t < SWING && t + DT >= SWING { self.shoot(power); }
        }
        for b in &mut self.bits { b.life -= DT; b.v.y -= 7.0 * DT; b.p = b.p + b.v * DT; }
        self.bits.retain(|b| b.life > 0.0);
        match self.phase {
            Phase::Moving => {
                let was = self.ball.p;
                let ev = self.ball.step(&self.course, self.wind);
                self.events |= ev;
                let p = self.ball.p;
                for i in 0..self.rings.len() {
                    let r = self.rings[i];
                    let f = v3(r.yaw.sin(), 0., r.yaw.cos());
                    if !r.on || (was - r.p).dot(f) * (p - r.p).dot(f) > 0.0 || (p - r.p).len() > r.r { continue; }
                    self.rings[i].on = false; self.events |= RING;
                    if self.bag.len() == BAG { self.bag.remove(0); } // the oldest makes room
                    self.bag.push(r.gives);
                    self.burst(r.p, 40, 7.0, 0.22, RING_COLOURS[r.gives as usize]);
                }
                if ev & BOUNCE != 0 { let col = match self.lie() { Ground::Sand => SANDY, _ => TURFY }; self.burst(p, 8, 2.2, 0.07, col); }
                if ev & (WATER | SKIM) != 0 { self.burst(p, 26, 4.5, 0.12, [0.85, 0.95, 1.0]); }
                if self.trail.last().is_none_or(|t| (*t - p).len() > 1.0) && self.trail.len() < 500 { self.trail.push(p); }
                if ev & HOLED != 0 {
                    self.last = (p - self.from).hlen(); self.phase = Phase::Done;
                    for c in RING_COLOURS { self.burst(self.course.pin, 16, 6.0, 0.13, c); }
                    for b in &mut self.bits { b.life *= 2.2; }
                }
                else if ev & LOST != 0 { self.strokes += 1; self.wait = 1.5; self.phase = Phase::Lost; }
                else if ev & REST != 0 { self.last = (p - self.from).hlen(); self.next(); }
            }
            Phase::Lost => { self.wait -= DT; if self.wait <= 0.0 { self.ball = Ball::at(&self.course, self.from.x, self.from.z); self.trail.clear(); self.next(); } }
            _ => {}
        }
    }
    fn next(&mut self) { if !self.over() { self.ready(); } }
    fn over(&mut self) -> bool { let o = self.strokes >= self.limit; if o { self.strokes = self.limit; self.phase = Phase::Done; } o }
    /// The shot clock ran out: a stroke gone, but the aim stays as it was.
    pub fn time_up(&mut self) { if self.phase == Phase::Aim && self.swing.is_none() { self.strokes += 1; self.pull = 0.0; self.over(); } }

    /// Where the camera would like to sit, around the ball: heading, distance back, height, and the point it looks at (ahead, up).
    fn pose(&self) -> [f32; 5] {
        let yaw = unwind(self.yaw, self.rig.yaw.x);
        let v = self.ball.v;
        match self.phase {
            Phase::Aim | Phase::Done if self.club == PUTTER => { let far = self.to_pin().min(16.0); [yaw, 3.0 + far * 0.12, 1.75 + far * 0.05, 1.2 + far * 0.3, 0.0] }
            Phase::Aim | Phase::Done => [yaw, 7.0, 2.9, 9.0, 0.6],
            Phase::Moving if self.club == PUTTER => [yaw, 4.0, 2.3, 1.6, 0.0],
            _ => {
                let to = if v.hlen() > 2.5 { unwind(v.x.atan2(v.z), self.rig.yaw.x) } else { self.rig.yaw.x };
                let over = if self.course.edge(self.ball.p.x, self.ball.p.z) < 0.0 { self.ball.p.y - self.course.height(self.ball.p.x, self.ball.p.z) } else { 30.0 };
                // high and wide in the air, then down close as the ball comes in to land
                let k = if v.y > 0.0 && !self.ball.rolling { 1.0 } else { smooth(1.0, 22.0, over) };
                [to, 6.5 + 8.5 * k, 2.4 + 4.6 * k, 3.0 + 6.0 * k, -0.2 - 1.2 * k]
            }
        }
    }
    /// `lead` is the time since the last physics step, so the ball moves evenly at any frame rate.
    pub fn move_camera(&mut self, dt: f32, lead: f32) {
        for o in self.others.iter_mut().flatten() { o.0 = o.0.lerp(o.1, 1.0 - (-7.0 * dt).exp()); }
        let b = self.shown(lead);
        self.launch += dt; self.spin += dt;
        let t = self.pose();
        let flying = self.phase == Phase::Moving && self.club != PUTTER;
        let turn = match self.phase { Phase::Aim if self.view == (false, false, self.hole) && (self.rig.yaw.x - t[0]).abs() < 0.12 => 22.0, Phase::Aim => 3.4, Phase::Moving if self.launch < 0.6 => 0.6, _ => 2.4 };
        let r = &mut self.rig;
        r.yaw.go(t[0], turn, dt);
        for (g, to, rate) in [(&mut r.back, t[1], 2.2), (&mut r.up, t[2], 2.2), (&mut r.ahead, t[3], 2.6), (&mut r.lift, t[4], 2.6)] { g.go(to, if flying { rate } else { rate * 1.6 }, dt); }
        let r = self.rig;
        let f = v3(r.yaw.x.sin(), 0., r.yaw.x.cos());
        let pin = self.course.pin;
        let (mut eye, mut at) = if self.showcase {
            let a = self.spin * 0.07 + 2.4;
            (pin + v3(a.sin() * 44.0, 15.0, a.cos() * 44.0), pin + v3(0., 3.0, 0.))
        } else if self.overview {
            let d = v3(b.x - pin.x, 0., b.z - pin.z).norm(); (pin + d * 32.0 + v3(0., 22., 0.), pin)
        } else {
            let at = b + f * r.ahead.x + v3(0., r.lift.x, 0.);
            let tilt = if self.phase == Phase::Aim { self.tilt } else { 1.0 };
            (b - f * (r.back.x * self.zoom / tilt.max(1.0).sqrt()) + v3(0., r.up.x * self.zoom * tilt, 0.), at)
        };
        // the ball leaves first, then the camera sets off after it
        if flying && !self.showcase { let k = smooth(0.35, 1.6, self.launch); eye = self.held.lerp(eye, k); at = (b + f * 3.0).lerp(at, k); }
        if self.phase == Phase::Lost { let k = 0.35; at = b; eye = self.eye.lerp(eye, (dt * k).min(1.0)); eye.y = self.eye.y; }
        // changing view, or the ball being put back: start from where the camera is and fade over to the new view
        let view = (self.overview, self.showcase, self.hole);
        if self.view.2 != self.hole { self.off.2 = 9.0; } else if view != self.view || (b - self.was).len() > 6.0 && self.phase == Phase::Aim { self.off = (self.eye - eye, self.at - at, 0.0); }
        self.view = view; self.was = b; self.off.2 += dt;
        let fade = { let x = self.off.2 * 3.6; (1.0 + x) * (-x).exp() };
        eye = eye + self.off.0 * fade; at = at + self.off.1 * fade;
        if self.course.edge(eye.x, eye.z) < 1.0 && eye.y > CLOUDS { eye.y = eye.y.max(self.course.height(eye.x, eye.z) + 1.0); }
        self.eye = eye; self.at = at;
    }
    /// The ball where it should be drawn right now, between two physics steps.
    pub fn shown(&self, lead: f32) -> V3 { if self.phase == Phase::Moving { self.ball.p + self.ball.v * lead } else { self.ball.p } }
    /// About where this swing lands, for the mini map.
    pub fn preview_end(&self) -> V3 { self.ball.p + v3(self.yaw.sin(), 0., self.yaw.cos()) * (self.range() * if self.pull > 0.0 { self.pull } else { self.mark }) }
    /// The path of this swing on a still day, up to where it lands.
    pub fn preview(&self) -> Vec<V3> {
        let power = if self.pull > 0.0 { self.pull } else { self.mark };
        let mut out = vec![];
        if self.club == PUTTER {
            let f = v3(self.yaw.sin(), 0., self.yaw.cos());
            for i in 1..=((self.range() * power).min(40.0) / 0.35) as usize { let p = self.ball.p + f * (i as f32 * 0.35); if self.course.edge(p.x, p.z) > 0.0 { break; } out.push(v3(p.x, self.course.height(p.x, p.z) + 0.03, p.z)); }
            return out;
        }
        let mut b = self.ball;
        b.hit(self.club, self.yaw, power, self.strike, lie(self.lie(), self.club), self.boost());
        for i in 1..4000 {
            let ev = b.step(&self.course, V3::default());
            if ev != 0 || !b.moving { out.push(b.p); break; }
            if i % 24 == 0 { out.push(b.p); }
        }
        out
    }
}
const TURFY: [f32; 3] = [0.20, 0.36, 0.10];
const SANDY: [f32; 3] = [0.80, 0.66, 0.44];
/// Ring colours, in the order of BOOSTS. The same as POWERS in nimbus.js.
pub const RING_COLOURS: [[f32; 3]; 5] = [[1.0, 0.36, 0.16], [0.30, 0.75, 1.0], [0.95, 0.28, 0.62], [0.62, 0.45, 1.0], [0.12, 0.85, 0.66]];
