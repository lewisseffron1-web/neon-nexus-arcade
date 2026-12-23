//! One hole in progress: whose shot it is, the wind, the score and the camera.
use crate::ball::*;
use crate::course::*;
use crate::math::*;

pub const MAX_STROKES: u32 = 10;
#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Phase { Aim, Moving, Lost, Done }

pub struct Game {
    pub hole: usize, pub course: Course, pub reach: [f32; 7],
    pub ball: Ball, pub from: V3, pub phase: Phase, pub wait: f32,
    pub strokes: u32, pub yaw: f32, pub club: usize, pub strike: (f32, f32), pub wind: V3,
    pub trail: Vec<V3>, pub events: u32, pub last: f32, pub overview: bool,
    pub eye: V3, pub at: V3, pub zoom: f32,
    /// where the white mark sits on the power bar, 0 to 1
    pub mark: f32,
    /// the other players' balls in an online game: where they are, and where they were last heard to be
    pub others: [Option<(V3, V3)>; 8],
}

impl Game {
    pub fn new() -> Game {
        let course = Course::new(0);
        let mut g = Game { hole: 0, ball: Ball::at(&course, 0., 0.), course, reach: reaches(), from: V3::default(), phase: Phase::Aim, wait: 0.0, strokes: 0, yaw: 0.0, club: 0, strike: (0., 0.), wind: V3::default(), trail: vec![], events: 0, last: 0.0, overview: false, eye: V3::default(), at: V3::default(), zoom: 1.0, mark: 1.0, others: [None; 8] };
        g.load(0, 1);
        g
    }
    /// The seed sets the wind, so friends on the same hole get the same day.
    pub fn load(&mut self, i: usize, seed: i32) {
        self.others = [None; 8]; self.hole = i.min(HOLES.len() - 1); self.course = Course::new(i);
        self.ball = Ball::at(&self.course, 0., 0.); self.strokes = 0; self.trail.clear(); self.last = 0.0; self.events = 0;
        let (a, s) = (hash(seed, 5) * core::f32::consts::TAU, 0.5 + 5.0 * hash(seed, 6));
        self.wind = v3(a.sin() * s, 0., a.cos() * s);
        self.ready();
        let (eye, at) = self.camera(); self.eye = eye; self.at = at;
    }
    pub fn to_pin(&self) -> f32 { (self.course.pin - self.ball.p).hlen() }
    pub fn lie(&self) -> Ground { self.course.ground(self.ball.p.x, self.ball.p.z) }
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
        if club == PUTTER { let r = self.reach[PUTTER] * lie(self.lie(), club).powi(2); return ((dx.hypot(dz) / r).min(1.0), 0.0); }
        let miss = |p: f32| {
            let mut b = self.ball;
            b.hit(club, dx.atan2(dz), p, (0., 0.), lie(self.lie(), club));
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
        self.phase = Phase::Aim; self.from = self.ball.p; self.strike = (0., 0.); self.overview = false;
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
    pub fn shoot(&mut self, power: f32) {
        if self.phase != Phase::Aim { return; }
        let l = lie(self.lie(), self.club);
        self.ball.hit(self.club, self.yaw, power, self.strike, l);
        self.strokes += 1; self.phase = Phase::Moving; self.overview = false; self.trail.clear();
    }
    pub fn tick(&mut self) {
        match self.phase {
            Phase::Moving => {
                let ev = self.ball.step(&self.course, self.wind);
                self.events |= ev;
                if self.trail.last().is_none_or(|t| (*t - self.ball.p).len() > 1.2) && self.trail.len() < 400 { self.trail.push(self.ball.p); }
                if ev & HOLED != 0 { self.last = (self.ball.p - self.from).hlen(); self.phase = Phase::Done; }
                else if ev & LOST != 0 { self.strokes += 1; self.wait = 1.6; self.phase = Phase::Lost; }
                else if ev & REST != 0 { self.last = (self.ball.p - self.from).hlen(); self.next(); }
            }
            Phase::Lost => { self.wait -= DT; if self.wait <= 0.0 { self.ball = Ball::at(&self.course, self.from.x, self.from.z); self.trail.clear(); self.next(); } }
            _ => {}
        }
    }
    fn next(&mut self) { if self.strokes >= MAX_STROKES { self.strokes = MAX_STROKES; self.phase = Phase::Done; } else { self.ready(); } }

    /// Where the camera wants to be, and what it wants to look at.
    fn camera(&self) -> (V3, V3) {
        let (b, pin) = (self.ball.p, self.course.pin);
        let f = v3(self.yaw.sin(), 0., self.yaw.cos());
        if self.overview { let d = v3(b.x - pin.x, 0., b.z - pin.z).norm(); return (pin + d * 34.0 + v3(0., 24., 0.), pin); }
        match self.phase {
            Phase::Aim | Phase::Done if self.club == PUTTER => (b - f * 3.6 + v3(0., 1.7, 0.), b + f * 4.0),
            Phase::Aim | Phase::Done => (b - f * 8.0 + v3(0., 3.3, 0.), b + f * 9.0 + v3(0., 0.2, 0.)),
            Phase::Moving if self.club == PUTTER => (b - f * 4.2 + v3(0., 2.2, 0.), b + f * 2.0),
            Phase::Moving => { let d = if self.ball.v.hlen() > 2.0 { v3(self.ball.v.x, 0., self.ball.v.z).norm() } else { f }; (b - d * 13.0 + v3(0., 5.0, 0.), b + d * 5.0) }
            Phase::Lost => (self.eye, b),
        }
    }
    pub fn move_camera(&mut self, dt: f32) {
        for o in self.others.iter_mut().flatten() { o.0 = o.0.lerp(o.1, 1.0 - (-7.0 * dt).exp()); }
        let (eye, at) = self.camera();
        let eye = if self.overview { eye } else { at + (eye - at) * self.zoom };
        let rate = match self.phase { Phase::Moving => 5.0, _ => 4.0 };
        let k = 1.0 - (-rate * dt).exp();
        self.eye = self.eye.lerp(eye, k); self.at = self.at.lerp(at, 1.0 - (-rate * 1.8 * dt).exp());
        if self.course.edge(self.eye.x, self.eye.z) < 1.0 { self.eye.y = self.eye.y.max(self.course.height(self.eye.x, self.eye.z) + 1.1); }
    }
    /// About where a full swing lands, for the mini map.
    pub fn preview_end(&self) -> V3 { self.ball.p + v3(self.yaw.sin(), 0., self.yaw.cos()) * (self.reach[self.club] * lie(self.lie(), self.club)) }
    /// The path of a full swing on a still day, up to where it lands.
    pub fn preview(&self) -> Vec<V3> {
        let mut b = self.ball;
        b.hit(self.club, self.yaw, 1.0, self.strike, lie(self.lie(), self.club));
        let mut out = vec![];
        if self.club == PUTTER {
            let f = v3(self.yaw.sin(), 0., self.yaw.cos());
            let n = ((self.to_pin() + 1.0).min(24.0) / 0.6) as usize;
            for i in 1..=n { let p = b.p + f * (i as f32 * 0.6); if self.course.edge(p.x, p.z) > 0.0 { break; } out.push(v3(p.x, self.course.height(p.x, p.z) + 0.04, p.z)); }
            return out;
        }
        for i in 1..4000 {
            let ev = b.step(&self.course, V3::default());
            if ev != 0 || !b.moving { out.push(b.p); break; }
            if i % 36 == 0 { out.push(b.p); }
        }
        out
    }
}
