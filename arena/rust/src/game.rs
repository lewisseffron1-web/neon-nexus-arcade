//! The simulation: player movement, combat, items, projectiles and rounds. Runs at 20 ticks a second.
use crate::bot::Bot;
use crate::items::*;
use crate::math::*;
use crate::world::*;

pub const HW: f32 = 0.3;
pub const PH: f32 = 1.8;
pub const EYE: f32 = 1.62;
pub const SNEAK_EYE: f32 = 1.27;
pub const REACH: f32 = 3.0;
/// how far you can break and place blocks
pub const BLOCK_REACH: f32 = 4.5;

// game modes
pub const MODE_DUMMY: u32 = 0;
pub const MODE_MACE_BOT: u32 = 1;
pub const MODE_SWORD_BOT: u32 = 2;
pub const MODE_FREE: u32 = 3;
pub const MODE_ONLINE: u32 = 4;
pub const MODE_2V2: u32 = 5;      // you and a bot ally against two bots
pub const MODE_FFA: u32 = 6;      // you and four bots, everyone for themselves
pub const MODE_SPECTATE: u32 = 7; // watching an online match: player 0 is an invisible camera, 1 and 2 are the fighters
/// network messages this game sends to the other player (8 floats each)
pub const NET_HIT: f32 = 1.0;
pub const NET_THROW: f32 = 2.0;
pub const NET_DIED: f32 = 3.0;
pub const NET_BLOCK: f32 = 4.0; // [x, y, z, block]: a web or water placed or removed
pub const REPLAY_TICKS: usize = 200;

// events sent to the browser: [kind, x, y, z, a, b]
pub const EV_HIT: f32 = 1.0;      // a = damage, b = target index
pub const EV_SMASH: f32 = 2.0;    // a = damage, b = fall distance
pub const EV_CRIT: f32 = 3.0;
pub const EV_TOTEM: f32 = 4.0;    // b = player
pub const EV_PEARL: f32 = 5.0;
pub const EV_WIND: f32 = 6.0;
pub const EV_EAT: f32 = 7.0;
pub const EV_SPLASH: f32 = 8.0;   // a = potion id
pub const EV_DEATH: f32 = 9.0;    // b = player
pub const EV_LEVEL: f32 = 10.0;
pub const EV_BREAK: f32 = 11.0;   // a = item id, b = player
pub const EV_SWING: f32 = 12.0;
pub const EV_THROW: f32 = 13.0;   // a = item id
pub const EV_COUNT: f32 = 14.0;   // a = seconds left (0 = fight)
pub const EV_ROUND: f32 = 15.0;   // a = winner
pub const EV_FALL: f32 = 16.0;    // a = damage
pub const EV_XP: f32 = 17.0;
pub const EV_BURST: f32 = 18.0;   // wind burst from a mace smash
pub const EV_ROCKET: f32 = 19.0;
pub const EV_GLIDE: f32 = 20.0;
pub const EV_EQUIP: f32 = 21.0;
pub const EV_DUMMY_RESET: f32 = 22.0;
pub const EV_NOPE: f32 = 23.0;    // on cooldown
pub const EV_BLOCK: f32 = 24.0;   // shield blocked a hit, b = player
pub const EV_SHIELD_OFF: f32 = 25.0; // an axe knocked the shield down, b = player
pub const EV_LOAD: f32 = 26.0;    // crossbow loaded
pub const EV_PLACE: f32 = 27.0;   // a = block
pub const EV_ARROW: f32 = 28.0;   // arrow hit, a = damage
pub const EV_DIG: f32 = 29.0;     // a = block, b = 1 when it broke (0 = still digging)

#[derive(Clone, Copy, PartialEq)]
pub enum Kind { Melee, Fall, Pearl, Wind, Void, Starve, Arrow }

/// What a player did this round, for the stats screen after it.
#[derive(Clone, Copy, Default)]
pub struct Stats { pub hits: u32, pub crits: u32, pub smashes: u32, pub best_smash: f32, pub best_fall: f32, pub taken: f32 }

#[derive(Clone, Copy, Default)]
pub struct Input { pub fwd: f32, pub strafe: f32, pub jump: bool, pub sneak: bool, pub sprint: bool, pub use_held: bool, pub attack_held: bool }

#[derive(Clone, Copy, Default)]
pub struct Fx { pub strength: (u8, u32), pub speed: (u8, u32), pub regen: (u8, u32), pub absorb: u32 }

#[derive(Clone)]
pub struct Player {
    pub pos: V3, pub prev: V3, pub vel: V3,
    pub yaw: f32, pub pitch: f32, pub prev_yaw: f32, pub prev_pitch: f32, pub body_yaw: f32, pub prev_body_yaw: f32,
    pub on_ground: bool, pub sneaking: bool, pub sprinting: bool, pub sprint_lock: bool, pub gliding: bool,
    pub fall: f32, pub launch_y: Option<f32>,
    pub health: f32, pub absorption: f32, pub fx: Fx,
    pub hurt: u32, pub invul: u32, pub last_dmg: f32, pub hit_at: u64,
    pub since_swing: u32, pub swing: u32, pub use_ticks: u32, pub using: bool, pub use_cd: u32,
    pub cd_pearl: u32, pub cd_wind: u32,
    pub inv: Inv, pub sel: usize, pub cursor: Stack,
    pub xp_level: u32, pub xp_points: u32, pub alive: bool,
    pub walk: f32, pub prev_walk: f32, pub regen_t: u32, pub jump_cd: u32, pub rocket: u32, pub glide_t: u32,
    pub input: Input, pub prev_jump: bool, pub prev_sprint_key: bool, pub prev_use: bool,
    pub want_attack: bool,
    pub bot: Option<Bot>, pub dummy: bool, pub pops: u32, pub color: (f32, f32, f32), pub custom_skin: bool,
    pub combo: u32, pub dealt_total: f32,
    /// hunger: food 0-20, saturation 0-food, exhaustion 0-4 (the real game's rules)
    pub food: f32, pub sat: f32, pub exh: f32, pub food_t: u32,
    /// the other player in an online match: moved only by messages, never by this game
    pub puppet: bool, pub net_to: V3,
    pub stats: Stats,
    /// shield: up (after 5 ticks of holding), ticks held, ticks it stays down after an axe hit
    pub blocking: bool, pub block_t: u32, pub shield_cd: u32,
    pub loaded: bool,
    /// who hit you last (for the kill cam), and your side: bots only fight other teams
    pub killer: Option<usize>, pub team: u8,
    /// the block being broken (held attack) and for how many ticks
    pub dig: Option<(i32, i32, i32)>, pub dig_t: u32,
}

impl Player {
    pub fn new(pos: V3, yaw: f32, color: (f32, f32, f32)) -> Player {
        Player {
            pos, prev: pos, vel: V3::default(), yaw, pitch: 0.0, prev_yaw: yaw, prev_pitch: 0.0, body_yaw: yaw, prev_body_yaw: yaw,
            on_ground: false, sneaking: false, sprinting: false, sprint_lock: false, gliding: false, fall: 0.0, launch_y: None,
            health: 20.0, absorption: 0.0, fx: Fx::default(), hurt: 0, invul: 0, last_dmg: 0.0, hit_at: 0,
            since_swing: 100, swing: 0, use_ticks: 0, using: false, use_cd: 0, cd_pearl: 0, cd_wind: 0,
            inv: [Stack::default(); SLOTS], sel: 0, cursor: Stack::default(), xp_level: 0, xp_points: 0, alive: true,
            walk: 0.0, prev_walk: 0.0, regen_t: 0, jump_cd: 0, rocket: 0, glide_t: 0,
            input: Input::default(), prev_jump: false, prev_sprint_key: false, prev_use: false, want_attack: false,
            bot: None, dummy: false, pops: 0, color, custom_skin: false, combo: 0, dealt_total: 0.0,
            food: 20.0, sat: 5.0, exh: 0.0, food_t: 0, puppet: false, net_to: pos, stats: Stats::default(),
            blocking: false, block_t: 0, shield_cd: 0, loaded: false, killer: None, team: 0, dig: None, dig_t: 0,
        }
    }
    pub fn eye(&self) -> V3 { self.pos + v3(0.0, if self.sneaking { SNEAK_EYE } else { EYE }, 0.0) }
    pub fn height(&self) -> f32 { if self.sneaking { 1.5 } else { PH } }
    pub fn hitbox(&self) -> Aabb { Aabb::player(self.pos, HW, self.height()) }
    pub fn look(&self) -> V3 { look_dir(self.yaw, self.pitch) }
    pub fn held(&self) -> Stack { self.inv[self.sel] }
    pub fn ench(&self, slot: usize, e: usize) -> u8 { if self.inv[slot].is_empty() { 0 } else { self.inv[slot].ench[e] } }
    pub fn count(&self, id: u8) -> u32 { self.inv.iter().take(CRAFT).filter(|s| s.id == id).map(|s| s.count as u32).sum::<u32>() }
    pub fn armor_pieces(&self) -> usize { (0..4).filter(|&k| { let s = self.inv[ARMOR + k]; !s.is_empty() && def(s.id).armor > 0.0 }).count() }
    pub fn armor_points(&self) -> f32 { (0..4).map(|k| { let s = self.inv[ARMOR + k]; if s.is_empty() { 0.0 } else { def(s.id).armor } }).sum() }
    pub fn period(&self) -> f32 { 20.0 / def(self.held().id).speed }
    pub fn charge(&self) -> f32 { clamp((self.since_swing as f32 + 0.5) / self.period(), 0.0, 1.0) }
}

#[derive(Clone)]
pub struct Proj { pub kind: u8, pub pos: V3, pub prev: V3, pub vel: V3, pub owner: usize, pub age: u32, pub left_owner: bool, pub alive: bool }
pub struct Particle { pub pos: V3, pub prev: V3, pub vel: V3, pub life: f32, pub max: f32, pub col: (f32, f32, f32), pub size: f32, pub tile: u32, pub grav: f32 }

pub struct Game {
    pub world: World,
    pub players: Vec<Player>,
    pub projs: Vec<Proj>,
    pub parts: Vec<Particle>,
    pub events: Vec<f32>,
    pub rng: Rng,
    pub tick: u64,
    pub mode: u32,
    pub difficulty: u32,
    pub state: u32, // 0 countdown, 1 fight, 2 round over
    pub state_t: u32,
    pub score: [u32; 2],
    pub winner: i32,
    pub particles_on: bool,
    pub dummy_armor: bool,
    pub dummy_moves: bool,
    pub dummies: usize,
    /// (item id, packed enchantments) wanted in each slot of a fresh kit (the player's saved layout); id 0 = no preference
    pub layout: [(u8, u32); 41],
    pub paused: bool,
    /// ticks fought this round
    pub round_t: u32,
    /// the last 10 seconds, one snapshot a tick, for the replay
    pub rec: std::collections::VecDeque<(Vec<Player>, Vec<Proj>)>,
    /// messages for the other player in an online match
    pub net_events: Vec<f32>,
    /// who killed you last round (-1 none), for the kill cam
    pub last_killer: i32,
    /// spectating: which fighter (1 or 2) the camera follows
    pub follow: usize,
}

const SPAWN0: V3 = v3(24.0, FLOOR_Y, 15.0);
const SPAWN1: V3 = v3(24.0, FLOOR_Y, 33.0);

/// Where player i starts on this map: you at one end, the others in a row at the other end,
/// standing on whatever ground is there.
pub fn spawn_in(w: &World, mode: u32, i: usize, n: usize) -> (V3, f32) {
    let at = |x: f32, z: f32, yaw: f32| (v3(x, w.ground_at(x, WY as f32 - 1.0, z), z), yaw);
    match mode {
        MODE_2V2 => { let (s, _) = spawn_of(w, if i < 2 { 0 } else { 1 }, 2); at(s.x + if i % 2 == 0 { -1.5 } else { 1.5 }, s.z, if i < 2 { 0.0 } else { core::f32::consts::PI }) }
        MODE_FFA => {
            // a ring around the middle, everyone facing in
            let r = match w.map { MAP_PIT => 6.0, MAP_CLIFFS => 13.0, _ => 10.0 };
            let a = i as f32 / n as f32 * core::f32::consts::TAU;
            let (x, z) = (24.5 + a.sin() * r, 24.5 + a.cos() * r);
            at(x, z, wrap_angle(a + core::f32::consts::PI))
        }
        _ => spawn_of(w, i, n),
    }
}

pub fn spawn_of(w: &World, i: usize, n: usize) -> (V3, f32) {
    let (z0, z1) = match w.map { MAP_FLAT => (12.0, 36.0), MAP_CLIFFS => (9.0, 39.0), MAP_PIT => (18.0, 30.0), _ => (SPAWN0.z, SPAWN1.z) };
    let (x, z, yaw) = if i == 0 { (24.5, z0, 0.0) } else { (24.5 + (i as f32 - 1.0 - (n as f32 - 2.0) / 2.0) * 3.0, z1, core::f32::consts::PI) };
    (v3(x, w.ground_at(x, WY as f32 - 1.0, z), z), yaw)
}

impl Game {
    pub fn new(seed: u32) -> Game {
        let mut g = Game {
            world: World::new(MAP_ISLAND, seed), players: vec![], projs: vec![], parts: vec![], events: vec![], rng: Rng(seed | 1),
            tick: 0, mode: MODE_DUMMY, difficulty: 1, state: 1, state_t: 0, score: [0, 0], winner: -1,
            particles_on: true, dummy_armor: true, dummy_moves: false, dummies: 1, layout: [(0, 0); 41], paused: false, round_t: 0, rec: Default::default(), net_events: vec![], last_killer: -1, follow: 1,
        };
        g.start(MODE_DUMMY, 1);
        g
    }

    pub fn ev(&mut self, kind: f32, p: V3, a: f32, b: f32) { self.events.extend_from_slice(&[kind, p.x, p.y, p.z, a, b]); }

    pub fn start(&mut self, mode: u32, difficulty: u32) {
        self.mode = mode; self.difficulty = difficulty.min(2); self.score = [0, 0];
        self.players.clear();
        self.players.push(Player::new(SPAWN0, 0.0, (0.25, 0.55, 0.95)));
        self.players[0].custom_skin = mode != MODE_SPECTATE; // you wear the skin from the skin maker
        let others = match mode { MODE_FREE => 0, MODE_DUMMY => self.dummies.clamp(1, 5), MODE_2V2 => 3, MODE_FFA => 4, MODE_SPECTATE => 2, _ => 1 };
        const FFA_COLS: [(f32, f32, f32); 4] = [(0.95, 0.32, 0.3), (0.95, 0.8, 0.25), (0.6, 0.35, 0.9), (0.3, 0.85, 0.45)];
        for k in 0..others {
            let mut b = Player::new(SPAWN1, core::f32::consts::PI, (0.95, 0.32, 0.3));
            if mode == MODE_ONLINE || mode == MODE_SPECTATE { b.puppet = true; } else { b.bot = Some(Bot::new(self.difficulty)); }
            b.dummy = mode == MODE_DUMMY;
            b.team = match mode { MODE_2V2 => if k == 0 { 0 } else { 1 }, MODE_FFA => k as u8 + 1, MODE_SPECTATE => k as u8, _ => 1 };
            b.color = match mode { MODE_2V2 if k == 0 => (0.3, 0.8, 0.85), MODE_FFA => FFA_COLS[k], MODE_SPECTATE if k == 0 => (0.25, 0.55, 0.95), _ => b.color };
            self.players.push(b);
        }
        self.follow = 1;
        self.reset_round();
    }

    pub fn reset_round(&mut self) {
        self.projs.clear();
        self.world.restore();
        let mode = self.mode;
        for i in 0..self.players.len() {
            let (pos, yaw) = spawn_in(&self.world, mode, i, self.players.len());
            let color = self.players[i].color; let bot = self.players[i].bot.clone(); let dummy = self.players[i].dummy;
            let (puppet, team) = (self.players[i].puppet, self.players[i].team);
            let mut p = Player::new(pos, yaw, color);
            p.bot = bot.map(|mut b| { b.reset(); b }); p.dummy = dummy; p.puppet = puppet; p.team = team;
            p.inv = if mode == MODE_SWORD_BOT { sword_kit() } else { mace_kit() };
            if i == 0 { arrange(&mut p.inv, &self.layout); }
            if p.dummy {
                p.inv = [Stack::default(); SLOTS];
                if self.dummy_armor { armor_set(&mut p.inv); }
            }
            p.sel = 0;
            if mode == MODE_SPECTATE && i == 0 { p.alive = false; p.inv = [Stack::default(); SLOTS]; }
            self.players[i] = p;
        }
        self.round_t = 0; self.rec.clear();
        if self.rounds_mode() { self.state = 0; self.state_t = 60; self.ev(EV_COUNT, V3::default(), 3.0, 0.0); }
        else { self.state = 1; self.state_t = 0; }
    }

    /// Modes played in rounds (a countdown, then fight until someone loses).
    pub fn rounds_mode(&self) -> bool { !matches!(self.mode, MODE_DUMMY | MODE_FREE) }

    /// Practice: refill the kit without moving anyone.
    pub fn refill(&mut self, i: usize) {
        if self.rounds_mode() { return; }
        let p = &mut self.players[i];
        p.inv = if self.mode == MODE_SWORD_BOT { sword_kit() } else { mace_kit() };
        if i == 0 { arrange(&mut p.inv, &self.layout); }
        p.cursor = Stack::default(); p.health = 20.0; p.absorption = 0.0; p.fx = Fx::default();
    }

    // ------------------------------------------------------------------ tick
    pub fn step(&mut self) {
        self.tick += 1;
        for p in self.players.iter_mut() { p.prev = p.pos; p.prev_yaw = p.yaw; p.prev_pitch = p.pitch; p.prev_body_yaw = p.body_yaw; p.prev_walk = p.walk; }
        for p in self.parts.iter_mut() { p.prev = p.pos; }
        for i in 0..self.players.len() { if self.players[i].bot.is_some() { crate::bot::think(self, i); } }
        let frozen = self.state == 0;
        for i in 0..self.players.len() {
            if !self.players[i].alive { continue; }
            if self.players[i].puppet { self.puppet_tick(i); continue; }
            if frozen { let p = &mut self.players[i]; p.input = Input::default(); p.want_attack = false; }
            self.player_tick(i);
        }
        if self.mode == MODE_SPECTATE && self.players.len() > 2 {
            // the invisible camera rides along with the fighter being watched
            let f = self.follow.clamp(1, 2); let (pos, yaw, pitch) = (self.players[f].pos, self.players[f].yaw, self.players[f].pitch);
            let c = &mut self.players[0]; c.prev = c.pos; c.pos = pos; c.yaw = yaw; c.pitch = pitch;
        }
        if self.tick % 5 == 0 { self.world.flow(); }
        self.update_projs();
        self.update_parts();
        self.rounds();
        if self.state == 1 { self.round_t += 1; }
        if self.rec.len() >= REPLAY_TICKS { self.rec.pop_front(); }
        self.rec.push_back((self.players.clone(), self.projs.clone()));
    }

    fn rounds(&mut self) {
        match self.state {
            0 => {
                if self.state_t > 0 { self.state_t -= 1; }
                if self.state_t % 20 == 0 { let s = (self.state_t / 20) as f32; self.ev(EV_COUNT, V3::default(), s, 0.0); }
                if self.state_t == 0 { self.state = 1; }
            }
            2 => { if self.state_t > 0 { self.state_t -= 1; } else { self.reset_round(); } }
            _ => {}
        }
    }

    fn player_tick(&mut self, i: usize) {
        // timers and effects
        {
            let p = &mut self.players[i];
            p.since_swing = p.since_swing.saturating_add(1);
            if p.swing > 0 { p.swing -= 1; }
            if p.hurt > 0 { p.hurt -= 1; }
            if p.invul > 0 { p.invul -= 1; }
            if p.cd_pearl > 0 { p.cd_pearl -= 1; }
            if p.cd_wind > 0 { p.cd_wind -= 1; }
            if p.jump_cd > 0 { p.jump_cd -= 1; }
            if p.use_cd > 0 { p.use_cd -= 1; }
            if p.shield_cd > 0 { p.shield_cd -= 1; }
            let fx = &mut p.fx;
            if fx.strength.1 > 0 { fx.strength.1 -= 1; if fx.strength.1 == 0 { fx.strength.0 = 0; } }
            if fx.speed.1 > 0 { fx.speed.1 -= 1; if fx.speed.1 == 0 { fx.speed.0 = 0; } }
            if fx.absorb > 0 { fx.absorb -= 1; if fx.absorb == 0 { p.absorption = 0.0; } }
            if fx.regen.1 > 0 {
                let interval = (50u32 >> (fx.regen.0.max(1) - 1)).max(1);
                if fx.regen.1 % interval == 0 && p.health < 20.0 { p.health = (p.health + 1.0).min(20.0); }
                fx.regen.1 -= 1; if fx.regen.1 == 0 { fx.regen.0 = 0; }
            }
            if p.dummy {
                p.regen_t += 1;
                if p.regen_t >= 80 { p.regen_t = 0; if p.health < 20.0 { p.health = (p.health + 1.0).min(20.0); } }
            }
            if p.dummy && !p.alive { p.alive = true; }
        }
        if !self.players[i].dummy { self.hunger(i); }
        if self.players[i].want_attack { self.players[i].want_attack = false; self.attack(i); }
        self.dig(i);
        self.use_items(i);
        self.physics(i);
        // the void
        if self.players[i].pos.y < -24.0 && self.players[i].alive {
            if self.players[i].dummy || self.mode == MODE_DUMMY || self.mode == MODE_FREE {
                let n = self.players.len(); let p = &mut self.players[i];
                p.pos = spawn_in(&self.world, self.mode, i, n).0; p.prev = p.pos; p.vel = V3::default(); p.fall = 0.0; p.gliding = false;
                let pos = p.pos; self.ev(EV_DEATH, pos, 1.0, i as f32);
            } else { self.kill(i); }
        }
    }

    /// The real game's food rules: exhaustion eats saturation first, then food. Full food with
    /// saturation heals fast (spending saturation), 18+ food heals slowly, empty food starves.
    fn hunger(&mut self, i: usize) {
        let mut starve = false;
        {
            let p = &mut self.players[i];
            if p.exh >= 4.0 { p.exh -= 4.0; if p.sat > 0.0 { p.sat = (p.sat - 1.0).max(0.0); } else { p.food = (p.food - 1.0).max(0.0); } }
            if p.food >= 20.0 && p.sat > 0.0 && p.health < 20.0 {
                p.food_t += 1;
                if p.food_t >= 10 { p.food_t = 0; let f = p.sat.min(6.0); p.health = (p.health + f / 6.0).min(20.0); p.exh += f; }
            } else if p.food >= 18.0 && p.health < 20.0 {
                p.food_t += 1;
                if p.food_t >= 80 { p.food_t = 0; p.health = (p.health + 1.0).min(20.0); p.exh += 6.0; }
            } else if p.food <= 0.0 {
                p.food_t += 1;
                if p.food_t >= 80 { p.food_t = 0; starve = p.health > 1.0; }
            } else { p.food_t = 0; }
        }
        if starve { self.hurt(i, 1.0, Kind::Starve, None, 0); }
    }

    // ------------------------------------------------------------------ movement
    fn physics(&mut self, i: usize) {
        let tick = self.tick;
        let world = &self.world;
        let p = &mut self.players[i];
        let inp = p.input;
        p.sneaking = inp.sneak && !p.gliding;
        // sprinting: a sprint hit locks sprint until you let go of forward or press sprint again (W-tap / S-tap)
        if p.sprint_lock && (inp.fwd <= 0.0 || (inp.sprint && !p.prev_sprint_key)) { p.sprint_lock = false; }
        let can_sprint = inp.fwd > 0.5 && !p.sneaking && !p.using && !p.sprint_lock && (p.food > 6.0 || p.dummy); // too hungry to sprint at 3 drumsticks
        if !can_sprint { p.sprinting = false; } else if inp.sprint { p.sprinting = true; }
        p.prev_sprint_key = inp.sprint;
        // gliding starts with a jump press in the air while wearing wings
        let jump_edge = inp.jump && !p.prev_jump;
        p.prev_jump = inp.jump;
        let in_web = world.box_has(p.hitbox(), WEB);
        let in_water = world.box_has(p.hitbox(), WATER);
        if in_web || in_water { p.gliding = false; p.fall = 0.0; p.launch_y = None; }
        let wings = p.inv[ARMOR + 1];
        let wings_ok = wings.id == WINGS && wings.used + 1 < def(WINGS).dur;
        if jump_edge && !p.on_ground && !p.gliding && wings_ok { p.gliding = true; p.glide_t = 0; }
        if p.gliding && !wings_ok { p.gliding = false; }

        if p.gliding {
            let look = look_dir(p.yaw, p.pitch);
            let hlook = look.hlen(); let hvel = p.vel.hlen();
            let cp = p.pitch.cos(); let sq = cp * cp;
            p.vel.y += -0.08 + sq * 0.06;
            if p.vel.y < 0.0 && hlook > 0.0 { let ya = p.vel.y * -0.1 * sq; p.vel.y += ya; p.vel.x += look.x * ya / hlook; p.vel.z += look.z * ya / hlook; }
            if p.pitch < 0.0 && hlook > 0.0 { let ya = hvel * -p.pitch.sin() * 0.04; p.vel.y += ya * 3.2; p.vel.x -= look.x * ya / hlook; p.vel.z -= look.z * ya / hlook; }
            if hlook > 0.0 { p.vel.x += (look.x / hlook * hvel - p.vel.x) * 0.1; p.vel.z += (look.z / hlook * hvel - p.vel.z) * 0.1; }
            p.vel.x *= 0.99; p.vel.y *= 0.98; p.vel.z *= 0.99;
            if p.rocket > 0 { p.rocket -= 1; p.vel += look * 0.1 + (look * 1.5 - p.vel) * 0.5; }
            p.glide_t += 1;
            if p.glide_t % 20 == 0 { let unb = p.inv[ARMOR + 1].ench[UNBREAKING]; if unb == 0 || (hash3(tick as i32, i as i32, 3, 9) % (unb as u32 + 1)) == 0 { p.inv[ARMOR + 1].used += 1; } }
        } else if in_water {
            // swimming: slow, and holding jump floats you up
            let (mut f, mut s) = (inp.fwd, inp.strafe);
            let l = (f * f + s * s).sqrt(); if l > 1.0 { f /= l; s /= l; }
            p.vel += (fwd_h(p.yaw) * f + right_h(p.yaw) * s) * 0.02;
            if inp.jump { p.vel.y += 0.04; }
        } else {
            let mut speed = 0.1 * if p.sprinting { 1.3 } else { 1.0 } * (1.0 + 0.2 * p.fx.speed.0 as f32);
            if p.sneaking { speed *= 0.3; }
            if p.using { speed *= 0.2; }
            let accel = if p.on_ground { speed } else if p.sprinting { 0.026 } else { 0.02 };
            let (mut f, mut s) = (inp.fwd, inp.strafe);
            if p.sneaking || p.using { /* already slowed */ }
            let l = (f * f + s * s).sqrt(); if l > 1.0 { f /= l; s /= l; }
            p.vel += (fwd_h(p.yaw) * f + right_h(p.yaw) * s) * accel;
            if inp.jump && p.on_ground && p.jump_cd == 0 {
                p.vel.y = 0.42;
                if p.sprinting { p.vel += fwd_h(p.yaw) * 0.2; }
                p.exh += if p.sprinting { 0.2 } else { 0.05 };
                p.jump_cd = 10;
                // jump reset: jumping right as a hit lands takes some of the knockback out
                if p.hit_at > 0 && tick - p.hit_at <= 2 { p.vel.x *= 0.6; p.vel.z *= 0.6; p.hit_at = 0; }
            }
        }

        // move, axis by axis
        let old = p.pos;
        let h = p.height();
        let mut d = p.vel;
        // a cobweb holds you almost still, like the real game (motion x0.25 sideways, x0.05 up and down)
        if in_web { d = v3(d.x * 0.25, d.y * 0.05, d.z * 0.25); }
        if p.sneaking && p.on_ground {
            // don't walk off edges while sneaking
            let support = |pos: V3| world.box_hits(Aabb::player(pos - v3(0.0, 0.6, 0.0), HW, 0.5));
            if !support(p.pos + v3(d.x, 0.0, 0.0)) { d.x = 0.0; p.vel.x = 0.0; }
            if !support(p.pos + v3(d.x, 0.0, d.z)) { d.z = 0.0; p.vel.z = 0.0; }
        }
        let speed_before = p.vel.hlen(); let was_gliding = p.gliding;
        let hit_y = world.move_axis(&mut p.pos, HW, h, 1, d.y);
        let hit_x = world.move_axis(&mut p.pos, HW, h, 0, d.x);
        let hit_z = world.move_axis(&mut p.pos, HW, h, 2, d.z);
        let was_ground = p.on_ground;
        p.on_ground = hit_y && d.y < 0.0;
        // landing in water (or a web) this tick: no fall damage, the bucket clutch
        if world.box_has(p.hitbox(), WATER) || world.box_has(p.hitbox(), WEB) { p.fall = 0.0; p.launch_y = None; }
        if hit_y { p.vel.y = 0.0; }
        if hit_x { p.vel.x = 0.0; if p.gliding { p.gliding = false; } }
        if hit_z { p.vel.z = 0.0; if p.gliding { p.gliding = false; } }
        // flying into a wall with wings hurts: lost speed (blocks a tick) x 10 - 3, like the real game
        let crash = if was_gliding && (hit_x || hit_z) { ((speed_before - p.vel.hlen()) * 10.0 - 3.0).max(0.0) } else { 0.0 };
        let moved = p.pos - old;
        if p.on_ground { p.walk += moved.hlen(); }
        if p.sprinting { p.exh += 0.1 * moved.hlen(); }
        if moved.y < 0.0 && !p.on_ground { p.fall += -moved.y; }
        if p.gliding && p.vel.y > -0.5 { p.fall = 1.0; }
        let mut land_dmg = 0.0;
        if p.on_ground {
            if !was_ground && p.fall > 0.0 {
                let dist = match p.launch_y { Some(ly) => (ly - p.pos.y).max(0.0).min(p.fall), None => p.fall };
                land_dmg = (dist - 3.0).ceil().max(0.0);
            }
            p.fall = 0.0; p.launch_y = None; p.gliding = false;
        }
        if in_web { p.vel = V3::default(); }
        if in_water { p.vel.y = p.vel.y * 0.8 - 0.02; p.vel.x *= 0.8; p.vel.z *= 0.8; }
        else if !p.gliding {
            p.vel.y = (p.vel.y - 0.08) * 0.98;
            let fr = if p.on_ground { 0.546 } else { 0.91 };
            p.vel.x *= fr; p.vel.z *= fr;
        }
        // body turns to follow the head and the walking direction
        let mv = moved.hlen();
        let mut target = p.body_yaw;
        if mv > 0.01 { target = moved.x.atan2(moved.z); if wrap_angle(target - p.yaw).abs() > 1.7 { target = wrap_angle(target + core::f32::consts::PI); } }
        let diff = wrap_angle(p.yaw - target);
        if diff.abs() > 0.9 { target = p.yaw - diff.signum() * 0.9; }
        p.body_yaw = lerp_angle(p.body_yaw, target, 0.35);
        let lim = wrap_angle(p.yaw - p.body_yaw); if lim.abs() > 1.2 { p.body_yaw = p.yaw - lim.signum() * 1.2; }
        let pos = p.pos;
        if land_dmg > 0.0 { self.ev(EV_FALL, pos, land_dmg, i as f32); self.hurt(i, land_dmg, Kind::Fall, None, 0); }
        if crash > 0.0 { self.ev(EV_FALL, pos, crash, i as f32); self.hurt(i, crash, Kind::Fall, None, 0); }
    }

    // ------------------------------------------------------------------ items
    fn use_items(&mut self, i: usize) {
        let held = self.players[i].input.use_held;
        let use_edge = held && !self.players[i].prev_use;
        self.players[i].prev_use = held;
        let was_blocking = self.players[i].blocking;
        self.players[i].blocking = false;
        if !held { let p = &mut self.players[i]; p.using = false; p.use_ticks = 0; p.block_t = 0; return; }
        let sel = self.players[i].sel;
        let main = self.players[i].inv[sel];
        let off = self.players[i].inv[OFFHAND];
        let usable = |s: &Stack| matches!(s.id, PEARL | WIND | APPLE | STEAK | STRENGTH | SPEED | XP | ROCKET | HELMET | CHESTPLATE | LEGGINGS | BOOTS | WINGS | SHIELD | CROSSBOW | COBWEB | WATER_BUCKET | BUCKET | PLANKS_ITEM);
        let slot = if usable(&main) { sel } else if usable(&off) { OFFHAND } else { return; };
        let s = self.players[i].inv[slot];
        if s.id == SHIELD {
            // the shield comes up 5 ticks after you start holding right-click (0.25 s), like the real game
            let p = &mut self.players[i];
            if p.shield_cd > 0 { p.using = false; p.block_t = 0; return; }
            p.using = true; p.block_t += 1; p.blocking = p.block_t >= 5;
            let _ = was_blocking;
            return;
        }
        if s.id == CROSSBOW {
            let p = &mut self.players[i];
            if p.loaded {
                if !use_edge { p.using = false; return; }
                p.loaded = false; p.using = false; p.use_ticks = 0;
                p.inv[slot].used += 1;
                if p.inv[slot].used >= def(CROSSBOW).dur { p.inv[slot] = Stack::default(); }
                let multi = p.inv[slot].ench[MULTISHOT] > 0;
                self.throw(i, ARROW, 3.15, 0.0);
                if multi {
                    // Multishot: two more arrows 10 degrees to each side, still one arrow used
                    for side in [-0.1745f32, 0.1745] { let y = self.players[i].yaw; self.players[i].yaw = wrap_angle(y + side); self.throw(i, ARROW, 3.15, 0.0); self.players[i].yaw = y; }
                }
                self.players[i].swing = 3;
                return;
            }
            // load: 25 ticks of holding, uses one arrow
            let Some(k) = (0..CRAFT).find(|&k| p.inv[k].id == ARROW && !p.inv[k].is_empty()) else { p.using = false; return; };
            p.using = true; p.use_ticks += 1;
            // Quick Charge takes 5 ticks off per level (1.25 s down to 0.5 s at III)
            if p.use_ticks >= 25 - 5 * p.inv[slot].ench[QUICK_CHARGE].min(3) as u32 { p.use_ticks = 0; p.using = false; p.loaded = true; p.inv[k].take_one(); let pos = p.eye(); self.ev(EV_LOAD, pos, 0.0, i as f32); }
            return;
        }
        if matches!(s.id, COBWEB | WATER_BUCKET | BUCKET | PLANKS_ITEM) {
            // planks keep placing every 4 ticks while right-click is held (for bridging), like the real game
            let repeat = s.id == PLANKS_ITEM && self.players[i].use_cd == 0;
            if !use_edge && !repeat { return; }
            let (eye, look) = (self.players[i].eye(), self.players[i].look());
            let want_water = s.id == BUCKET;
            let hit = self.world.raycast_by(eye, look, BLOCK_REACH, |w, x, y, z| w.solid(x, y, z) || (want_water && w.is_source(x, y, z)));
            let Some((_, pt, n)) = hit else { return; };
            let (cx, cy, cz) = ((pt.x - n.x * 0.01).floor() as i32, (pt.y - n.y * 0.01).floor() as i32, (pt.z - n.z * 0.01).floor() as i32);
            let block = match s.id { COBWEB => WEB, PLANKS_ITEM => PLANKS, _ => WATER };
            let (x, y, z, block) = if want_water { (cx, cy, cz, AIR) } else { (cx + n.x as i32, cy + n.y as i32, cz + n.z as i32, block) };
            // a solid block can't go where a player stands
            let cell = Aabb { min: v3(x as f32, y as f32, z as f32), max: v3(x as f32 + 1.0, y as f32 + 1.0, z as f32 + 1.0) };
            if block == PLANKS && self.players.iter().any(|p| p.alive && p.hitbox().overlaps(&cell)) { return; }
            if (want_water && !self.world.is_source(x, y, z)) || !self.world.place(x, y, z, block) { return; }
            {
                let p = &mut self.players[i];
                match s.id { COBWEB | PLANKS_ITEM => p.inv[slot].take_one(), WATER_BUCKET => p.inv[slot] = Stack::new(BUCKET, 1), _ => p.inv[slot] = Stack::new(WATER_BUCKET, 1) }
                p.swing = 6; p.use_cd = 4;
            }
            self.block_changed(x, y, z, block);
            return;
        }
        if s.id == STEAK && self.players[i].food >= 20.0 { return; } // only golden apples can be eaten when full
        if s.id == APPLE || s.id == STEAK {
            let p = &mut self.players[i];
            p.using = true; p.use_ticks += 1;
            if p.use_ticks >= 32 {
                p.use_ticks = 0; p.inv[slot].take_one();
                let (food, sat) = if s.id == STEAK { (8.0, 12.8) } else { (4.0, 9.6) };
                p.food = (p.food + food).min(20.0); p.sat = (p.sat + sat).min(p.food);
                if s.id == APPLE { p.fx.regen = (2, 100); p.fx.absorb = 2400; p.absorption = p.absorption.max(4.0); }
                let pos = p.eye(); self.ev(EV_EAT, pos, 0.0, i as f32);
            }
            return;
        }
        if self.players[i].use_cd > 0 { return; }
        self.players[i].use_cd = 4;
        let pos = self.players[i].eye();
        match s.id {
            PEARL => {
                if self.players[i].cd_pearl > 0 { return; }
                self.players[i].cd_pearl = 20; self.throw(i, PEARL, 1.5, 0.0); self.players[i].inv[slot].take_one();
            }
            WIND => {
                if self.players[i].cd_wind > 0 { return; }
                self.players[i].cd_wind = 10; self.throw(i, WIND, 1.5, 0.0); self.players[i].inv[slot].take_one();
            }
            STRENGTH | SPEED => { self.throw(i, s.id, 0.5, -0.35); self.players[i].inv[slot].take_one(); }
            XP => { self.throw(i, XP, 0.7, -0.35); self.players[i].inv[slot].take_one(); }
            ROCKET => {
                if self.players[i].gliding { self.players[i].rocket = 22 + self.rng.int(8); self.players[i].inv[slot].take_one(); self.ev(EV_ROCKET, pos, 0.0, i as f32); }
            }
            HELMET | CHESTPLATE | LEGGINGS | BOOTS | WINGS => {
                if !use_edge { return; }
                // right-click armour (or wings) to swap it with what you're wearing
                let a = ARMOR + def(s.id).slot as usize;
                let p = &mut self.players[i];
                let worn = p.inv[a]; p.inv[a] = s; p.inv[slot] = worn;
                if s.id != WINGS { p.gliding = false; }
                self.ev(EV_EQUIP, pos, s.id as f32, i as f32);
            }
            _ => {}
        }
        self.players[i].swing = 6;
    }

    /// A placed or removed block: tell the shell, and the other player online.
    pub fn block_changed(&mut self, x: i32, y: i32, z: i32, block: u8) {
        let at = v3(x as f32 + 0.5, y as f32 + 0.5, z as f32 + 0.5);
        self.ev(EV_PLACE, at, block as f32, 0.0);
        self.send_block(x, y, z, block);
    }
    fn send_block(&mut self, x: i32, y: i32, z: i32, block: u8) {
        if self.mode == MODE_ONLINE { self.net_events.extend_from_slice(&[NET_BLOCK, x as f32, y as f32, z as f32, block as f32, 0.0, 0.0, 0.0]); }
    }

    /// Holding attack on a block (not a player) breaks it after its hardness in ticks.
    /// Looking at another block, or letting go, starts over.
    fn dig(&mut self, i: usize) {
        let p = &self.players[i];
        let target = if p.input.attack_held && !p.using && self.aim_target(i).is_none() {
            self.world.raycast(p.eye(), p.look(), BLOCK_REACH).map(|(_, pt, n)| (pt, ((pt.x - n.x * 0.01).floor() as i32, (pt.y - n.y * 0.01).floor() as i32, (pt.z - n.z * 0.01).floor() as i32)))
        } else { None };
        let Some((pt, c)) = target else { let p = &mut self.players[i]; p.dig = None; p.dig_t = 0; return; };
        let b = self.world.get(c.0, c.1, c.2);
        let axe = p.held().id == AXE;
        let p = &mut self.players[i];
        if p.dig != Some(c) { p.dig = Some(c); p.dig_t = 0; }
        p.dig_t += 1;
        let t = p.dig_t;
        if p.swing == 0 { p.swing = 6; }
        if t % 4 == 1 { self.ev(EV_DIG, pt, b as f32, 0.0); self.crumbs(pt, b, 3); }
        if t < hardness(b, axe) { return; }
        { let p = &mut self.players[i]; p.dig = None; p.dig_t = 0; }
        self.world.place(c.0, c.1, c.2, AIR);
        self.send_block(c.0, c.1, c.2, AIR);
        // tall grass on top goes with the block under it
        if self.world.get(c.0, c.1 + 1, c.2) == PLANT { self.world.place(c.0, c.1 + 1, c.2, AIR); self.send_block(c.0, c.1 + 1, c.2, AIR); }
        let mid = v3(c.0 as f32 + 0.5, c.1 as f32 + 0.5, c.2 as f32 + 0.5);
        self.ev(EV_DIG, mid, b as f32, 1.0);
        self.crumbs(mid, b, 16);
    }
    /// Little bits of a block flying off it.
    fn crumbs(&mut self, at: V3, b: u8, n: u32) {
        if !self.particles_on { return; }
        let tile = crate::world::face_tile(b, 2);
        for _ in 0..n {
            let r = &mut self.rng;
            let vel = v3(r.range(-0.1, 0.1), r.range(0.05, 0.25), r.range(-0.1, 0.1));
            let pos = at + v3(r.range(-0.3, 0.3), r.range(-0.3, 0.3), r.range(-0.3, 0.3)); let l = r.range(10.0, 20.0);
            self.parts.push(Particle { pos, prev: pos, vel, life: l, max: l, col: (1.0, 1.0, 1.0), size: r.range(0.05, 0.1), tile, grav: 0.06 });
        }
    }

    /// Does player t's shield stop a hit coming from `from`? An axe knocks the shield down for 5 seconds.
    pub fn shield_blocks(&mut self, t: usize, from: V3, axe: bool, dmg: f32) -> bool {
        let p = &self.players[t];
        if !p.blocking { return false; }
        let to = from - p.pos;
        if fwd_h(p.yaw).dot(v3(to.x, 0.0, to.z).norm()) <= 0.0 { return false; } // from behind
        let pos = p.pos + v3(0.0, 1.2, 0.0);
        let slot = if p.inv[p.sel].id == SHIELD { p.sel } else { OFFHAND };
        let p = &mut self.players[t];
        if dmg >= 3.0 { p.inv[slot].used += 1 + dmg.floor() as u16; }
        if p.inv[slot].id == SHIELD && p.inv[slot].used >= def(SHIELD).dur { p.inv[slot] = Stack::default(); self.ev(EV_BREAK, pos, SHIELD as f32, t as f32); }
        let p = &mut self.players[t];
        if axe { p.shield_cd = 100; p.blocking = false; p.block_t = 0; p.using = false; self.ev(EV_SHIELD_OFF, pos, 0.0, t as f32); }
        else { self.ev(EV_BLOCK, pos, dmg, t as f32); }
        true
    }

    fn throw(&mut self, i: usize, kind: u8, speed: f32, lift: f32) {
        let p = &self.players[i];
        // like the real game: the upward tilt only changes the vertical part, the horizontal part keeps
        // the real pitch, so a potion thrown straight up goes up instead of flipping over backwards
        let flat = look_dir(p.yaw, p.pitch);
        let dir = v3(flat.x, -(p.pitch + lift).sin(), flat.z).norm();
        let mut vel = dir * speed;
        vel.x += p.vel.x; vel.z += p.vel.z; if !p.on_ground { vel.y += p.vel.y; }
        let pos = p.eye() - v3(0.0, 0.1, 0.0);
        self.projs.push(Proj { kind, pos, prev: pos, vel, owner: i, age: 0, left_owner: false, alive: true });
        if self.mode == MODE_ONLINE && i == 0 { self.net_events.extend_from_slice(&[NET_THROW, kind as f32, pos.x, pos.y, pos.z, vel.x, vel.y, vel.z]); }
        self.ev(EV_THROW, pos, kind as f32, i as f32);
    }

    // ------------------------------------------------------------------ combat
    /// What the crosshair is on: (player index, distance).
    pub fn aim_target(&self, i: usize) -> Option<(usize, f32)> {
        let p = &self.players[i];
        let eye = p.eye(); let look = p.look();
        let wall = self.world.raycast(eye, look, REACH + 1.0).map(|h| h.0).unwrap_or(f32::MAX);
        let mut best: Option<(usize, f32)> = None;
        for (j, o) in self.players.iter().enumerate() {
            if j == i || !o.alive { continue; }
            if let Some(t) = o.hitbox().ray(eye, look) { if t <= REACH && t < wall && best.map_or(true, |b| t < b.1) { best = Some((j, t)); } }
        }
        best
    }

    fn attack(&mut self, a: usize) {
        if self.players[a].using { return; }
        let target = self.aim_target(a);
        let charge = self.players[a].charge();
        self.players[a].since_swing = 0;
        self.players[a].swing = 6;
        let eye = self.players[a].eye();
        match target {
            Some((t, _)) => self.melee(a, t, charge),
            None => {
                // swinging at a cobweb cuts it
                let look = self.players[a].look();
                if let Some((_, pt, n)) = self.world.raycast_by(eye, look, REACH + 1.0, |w, x, y, z| w.solid(x, y, z) || w.get(x, y, z) == WEB) {
                    let (x, y, z) = ((pt.x - n.x * 0.01).floor() as i32, (pt.y - n.y * 0.01).floor() as i32, (pt.z - n.z * 0.01).floor() as i32);
                    if self.world.get(x, y, z) == WEB && self.world.place(x, y, z, AIR) { self.block_changed(x, y, z, AIR); return; }
                }
                self.ev(EV_SWING, eye, 0.0, a as f32)
            }
        }
    }

    fn melee(&mut self, a: usize, t: usize, charge: f32) {
        if self.players[a].team == self.players[t].team {
            // no hitting your own team
            let eye = self.players[a].eye(); self.ev(EV_SWING, eye, 0.0, a as f32); return;
        }
        let (held, strength, falling, sprint, fall, gliding, yaw) = {
            let p = &self.players[a];
            (p.held(), p.fx.strength.0, !p.on_ground && p.vel.y < 0.0 && p.fall > 0.0, p.sprinting, p.fall, p.gliding, p.yaw)
        };
        let d = def(held.id);
        let mut dmg = (d.dmg + 3.0 * strength as f32) * (0.2 + charge * charge * 0.8);
        let sharp = held.ench[SHARPNESS];
        if sharp > 0 { dmg += (0.5 * sharp as f32 + 0.5) * charge; }
        let crit = charge > 0.9 && falling && !sprint && !gliding;
        if crit { dmg *= 1.5; }
        let smash = held.id == MACE && fall > 1.5 && !gliding;
        if smash {
            let f = fall;
            let bonus = if f <= 3.0 { 4.0 * f } else if f <= 8.0 { 12.0 + 2.0 * (f - 3.0) } else { 22.0 + (f - 8.0) };
            dmg += bonus + 0.5 * held.ench[DENSITY] as f32 * f;
        }
        let breach = if held.id == MACE { held.ench[BREACH] } else { 0 };
        let tpos = self.players[t].pos + v3(0.0, 1.0, 0.0);
        let strong = sprint && charge > 0.9;
        let remote = self.players[t].puppet;
        if !remote && self.shield_blocks(t, self.players[a].pos, held.id == AXE, dmg) {
            let dir = fwd_h(yaw); let tp = &mut self.players[t]; tp.vel.x += dir.x * 0.25; tp.vel.z += dir.z * 0.25;
            if smash { let ap = &mut self.players[a]; ap.fall = 0.0; ap.launch_y = None; }
            return;
        }
        let (dealt, full) = if remote {
            // online: their game applies the hit (armour, totems, knockback) when this message arrives
            let dir = fwd_h(yaw);
            self.net_events.extend_from_slice(&[NET_HIT, dmg, breach as f32, dir.x, dir.z, strong as u32 as f32 + if smash { 2.0 } else { 0.0 }, held.id as f32, 0.0]);
            (dmg, true)
        } else {
            let Some(r) = self.hurt(t, dmg, Kind::Melee, Some(a), breach) else { return; };
            r
        };
        if full && self.players[t].alive {
            if !remote { self.knock(t, fwd_h(yaw), strong, smash); }
            if strong {
                let ap = &mut self.players[a];
                ap.vel.x *= 0.6; ap.vel.z *= 0.6; ap.sprinting = false; ap.sprint_lock = true;
            }
        }
        {
            let ap = &mut self.players[a];
            ap.combo += 1; ap.dealt_total += dealt; ap.exh += 0.1;
            ap.stats.hits += 1; if crit { ap.stats.crits += 1; }
            if smash { ap.stats.smashes += 1; ap.stats.best_smash = ap.stats.best_smash.max(dealt); ap.stats.best_fall = ap.stats.best_fall.max(fall); }
        }
        if crit { self.ev(EV_CRIT, tpos, dealt, t as f32); self.spawn(tpos, 10, (1.0, 1.0, 0.85), crate::tex::T_STAR, 0.12, 0.25, 0.02, 12.0); }
        if smash {
            self.ev(EV_SMASH, tpos, dealt, fall);
            let ground = self.players[t].pos;
            self.rubble(ground, fall);
            let ap = &mut self.players[a];
            ap.fall = 0.0; ap.launch_y = None; ap.vel.y = 0.01;
            let wb = held.ench[WIND_BURST];
            if wb > 0 {
                // wind burst: launch the attacker up
                let launch = [0.0, 1.22, 1.52, 1.78][wb.min(3) as usize];
                ap.vel.y = launch; ap.on_ground = false; ap.launch_y = Some(ap.pos.y);
                let apos = ap.pos;
                self.ev(EV_BURST, apos, wb as f32, a as f32);
                self.spawn(apos + v3(0.0, 0.3, 0.0), 22, (0.9, 0.97, 1.0), crate::tex::T_RING, 0.3, 0.2, -0.01, 14.0);
            }
            // anyone else near the smash gets knocked away
            let centre = self.players[t].pos;
            for j in 0..self.players.len() {
                if j == a || j == t || !self.players[j].alive { continue; }
                let o = &mut self.players[j];
                let off = o.pos - centre; let dist = off.len();
                if dist < 3.5 { let dir = v3(off.x, 0.0, off.z).norm(); let k = (3.5 - dist) * 0.35 * (1.0 - 0.1 * o.armor_pieces() as f32); o.vel += dir * k + v3(0.0, 0.35, 0.0); }
            }
        }
        if !crit && !smash { self.spawn(tpos, 4, (0.85, 0.85, 0.9), crate::tex::T_STAR, 0.08, 0.15, 0.02, 8.0); }
        // weapon wear
        let unb = held.ench[UNBREAKING];
        if held.id != EMPTY && def(held.id).dur > 0 && (unb == 0 || self.rng.int(unb as u32 + 1) == 0) {
            let sel = self.players[a].sel;
            let ap = &mut self.players[a];
            ap.inv[sel].used += if held.id == MACE || held.id == SWORD || held.id == AXE { 1 } else { 2 };
            if ap.inv[sel].used >= def(held.id).dur { ap.inv[sel] = Stack::default(); let pos = ap.eye(); self.ev(EV_BREAK, pos, held.id as f32, a as f32); }
        }
    }

    /// Knockback from a melee hit (shared with hits that arrive from an online opponent).
    pub fn knock(&mut self, t: usize, dir: V3, strong: bool, smash: bool) {
        let kbres = 0.1 * self.players[t].armor_pieces() as f32;
        let tick = self.tick;
        let tp = &mut self.players[t];
        let k = 0.4 * (1.0 - kbres);
        tp.vel.x = tp.vel.x * 0.5 + dir.x * k; tp.vel.z = tp.vel.z * 0.5 + dir.z * k;
        if tp.on_ground { tp.vel.y = (tp.vel.y * 0.5 + 0.4).min(0.4); }
        if strong {
            let k2 = 0.5 * (1.0 - kbres);
            tp.vel.x = tp.vel.x * 0.5 + dir.x * k2; tp.vel.z = tp.vel.z * 0.5 + dir.z * k2;
            if tp.on_ground { tp.vel.y = (tp.vel.y * 0.5 + 0.4).min(0.4); }
        }
        if smash { tp.vel.x += dir.x * 0.3; tp.vel.z += dir.z * 0.3; tp.vel.y = tp.vel.y.max(0.25); }
        tp.hit_at = tick;
        if tp.gliding && smash { tp.gliding = false; }
    }

    /// A hit from the online opponent landed on you.
    pub fn net_hit(&mut self, dmg: f32, breach: u8, dir: V3, strong: bool, smash: bool, axe: bool) {
        if !dmg.is_finite() || self.players.len() < 2 || self.mode != MODE_ONLINE { return; }
        let dmg = dmg.clamp(0.0, 120.0);
        if self.shield_blocks(0, self.players[1].pos, axe, dmg) { return; }
        let pos = self.players[0].pos + v3(0.0, 1.0, 0.0);
        if smash { self.ev(EV_SMASH, pos, dmg, 0.0); }
        if let Some((_, true)) = self.hurt(0, dmg, Kind::Melee, Some(1), breach.min(4)) {
            if self.players[0].alive { self.knock(0, v3(dir.x, 0.0, dir.z).norm(), strong, smash); }
        }
    }

    /// The online opponent moves only by their messages: glide toward where they said they are.
    fn puppet_tick(&mut self, i: usize) {
        let p = &mut self.players[i];
        p.since_swing = p.since_swing.saturating_add(1);
        if p.swing > 0 { p.swing -= 1; }
        if p.hurt > 0 { p.hurt -= 1; }
        let to = p.net_to - p.pos;
        p.pos = if to.len() > 6.0 { p.net_to } else { p.pos + to * 0.5 };
        p.net_to += p.vel; // keep moving between messages
    }

    /// Deal damage. Returns (damage taken, whether it was a fresh hit that causes knockback).
    pub fn hurt(&mut self, i: usize, amount: f32, kind: Kind, _src: Option<usize>, breach: u8) -> Option<(f32, bool)> {
        if !self.players[i].alive || self.state == 2 || self.players[i].puppet { return None; }
        if let Some(s) = _src { if s != i { self.players[i].killer = Some(s); } }
        let mut full = true;
        let mut amt = amount;
        {
            let p = &mut self.players[i];
            if kind == Kind::Melee || kind == Kind::Wind || kind == Kind::Arrow {
                if p.invul > 10 {
                    if amt <= p.last_dmg { return None; }
                    full = false; let diff = amt - p.last_dmg; p.last_dmg = amt; amt = diff;
                } else { p.last_dmg = amt; p.invul = 20; }
            }
            p.hurt = 10;
            if kind != Kind::Starve { p.exh += 0.1; }
        }
        // armour
        if kind == Kind::Melee || kind == Kind::Wind || kind == Kind::Arrow {
            let p = &self.players[i];
            let mut armor = 0.0; let mut tough = 0.0;
            for k in 0..4 { let s = p.inv[ARMOR + k]; if !s.is_empty() { armor += def(s.id).armor; tough += def(s.id).tough; } }
            if armor > 0.0 {
                let red = clamp(armor - amt / (2.0 + tough / 4.0), armor * 0.2, 20.0) / 25.0 * (1.0 - 0.15 * breach as f32);
                amt *= 1.0 - red;
            }
            let wear = (amount / 4.0).floor().max(1.0) as u16;
            for k in 0..4 {
                let s = self.players[i].inv[ARMOR + k];
                if s.is_empty() || def(s.id).armor == 0.0 { continue; }
                let unb = s.ench[UNBREAKING] as u32;
                let take = unb == 0 || self.rng.f() < 0.6 + 0.4 / (unb as f32 + 1.0);
                if take {
                    let p = &mut self.players[i];
                    p.inv[ARMOR + k].used = p.inv[ARMOR + k].used.saturating_add(wear);
                    if p.inv[ARMOR + k].used >= def(s.id).dur { p.inv[ARMOR + k] = Stack::default(); let pos = p.eye(); self.ev(EV_BREAK, pos, s.id as f32, i as f32); }
                }
            }
        }
        // protection (and feather falling for falls and pearls)
        if kind != Kind::Void && kind != Kind::Starve {
            let p = &self.players[i];
            let mut epf = 0.0;
            for k in 0..4 { let s = p.inv[ARMOR + k]; if !s.is_empty() { epf += s.ench[PROTECTION] as f32; if kind == Kind::Fall || kind == Kind::Pearl { epf += 3.0 * s.ench[FEATHER] as f32; } } }
            amt *= 1.0 - epf.min(20.0) * 0.04;
        }
        let dealt = amt;
        let p = &mut self.players[i];
        p.stats.taken += dealt;
        let soak = p.absorption.min(amt); p.absorption -= soak; amt -= soak;
        p.health -= amt;
        let pos = p.pos + v3(0.0, 1.9, 0.0);
        self.ev(EV_HIT, pos, dealt, i as f32);
        if self.players[i].health <= 0.0 { self.lethal(i, kind); }
        Some((dealt, full))
    }

    fn lethal(&mut self, i: usize, kind: Kind) {
        let sel = self.players[i].sel;
        let slot = if self.players[i].inv[sel].id == TOTEM { Some(sel) } else if self.players[i].inv[OFFHAND].id == TOTEM { Some(OFFHAND) } else { None };
        if let (Some(s), true) = (slot, kind != Kind::Void) {
            let p = &mut self.players[i];
            p.inv[s].take_one();
            p.health = 1.0; p.fx = Fx::default(); p.fx.regen = (2, 900); p.fx.absorb = 100; p.absorption = 8.0; p.pops += 1;
            let pos = p.pos + v3(0.0, 1.0, 0.0);
            self.ev(EV_TOTEM, pos, 0.0, i as f32);
            self.spawn(pos, 40, (0.95, 0.85, 0.25), crate::tex::T_STAR, 0.35, 0.45, 0.03, 26.0);
            self.spawn(pos, 30, (0.35, 0.9, 0.45), crate::tex::T_STAR, 0.35, 0.4, 0.03, 26.0);
            return;
        }
        if self.players[i].dummy {
            let p = &mut self.players[i];
            p.health = 20.0; p.absorption = 0.0; p.fx = Fx::default();
            let pos = p.pos + v3(0.0, 1.0, 0.0);
            self.ev(EV_DUMMY_RESET, pos, 0.0, i as f32);
            return;
        }
        if self.mode == MODE_DUMMY || self.mode == MODE_FREE {
            // practice: come straight back with a fresh kit
            let pos = self.players[i].pos;
            self.ev(EV_DEATH, pos, 0.0, i as f32);
            let p = &mut self.players[i];
            p.health = 20.0; p.absorption = 0.0; p.fx = Fx::default(); p.pos = spawn_in(&self.world, MODE_DUMMY, 0, 1).0; p.prev = p.pos; p.vel = V3::default(); p.fall = 0.0;
            p.inv = mace_kit(); arrange(&mut p.inv, &self.layout);
            return;
        }
        self.kill(i);
    }

    fn kill(&mut self, i: usize) {
        if !self.players[i].alive || self.state == 2 { return; }
        let pos = self.players[i].pos + v3(0.0, 1.0, 0.0);
        self.players[i].alive = false; self.players[i].health = 0.0;
        self.ev(EV_DEATH, pos, 0.0, i as f32);
        if self.mode == MODE_ONLINE && i == 0 { self.net_events.extend_from_slice(&[NET_DIED, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0]); }
        if i == 0 { self.last_killer = self.players[0].killer.map_or(-1, |k| k as i32); }
        self.spawn(pos, 30, (0.6, 0.6, 0.6), crate::tex::T_PUFF, 0.25, 0.2, -0.005, 20.0);
        let alive = |g: &Game, f: &dyn Fn(&Player) -> bool| g.players.iter().any(|p| p.alive && f(p));
        let winner = match self.mode {
            // 2v2: the round goes on until a whole team is down
            MODE_2V2 => if !alive(self, &|p| p.team == 0) { 1 } else if !alive(self, &|p| p.team == 1) { 0 } else { return; },
            // free-for-all: you lose when you die, win when you're the last one standing
            MODE_FFA => if i == 0 { 1 } else if !alive(self, &|p| p.team != 0) { 0 } else { return; },
            MODE_SPECTATE => if i == 1 { 1 } else { 0 },
            _ => if i == 0 { 1 } else { 0 },
        };
        if winner < self.score.len() { self.score[winner] += 1; }
        self.winner = winner as i32;
        self.state = 2; self.state_t = 70;
        self.ev(EV_ROUND, pos, winner as f32, 0.0);
    }

    // ------------------------------------------------------------------ projectiles
    fn update_projs(&mut self) {
        let mut impacts: Vec<(usize, V3, Option<usize>, V3)> = vec![];
        for k in 0..self.projs.len() {
            let pr = &self.projs[k];
            if !pr.alive { continue; }
            let seg = pr.vel; let len = seg.len();
            if len < 1e-6 { continue; }
            let dir = seg * (1.0 / len);
            let mut best: Option<(f32, Option<usize>, V3)> = None;
            if let Some((t, _pt, n)) = self.world.raycast(pr.pos, dir, len) { best = Some((t, None, n)); }
            for (j, p) in self.players.iter().enumerate() {
                if !p.alive || (j == pr.owner && !pr.left_owner) { continue; }
                let bx = p.hitbox().grow(0.3);
                if let Some(t) = bx.ray(pr.pos, dir) { if t <= len && best.map_or(true, |b| t < b.0) { best = Some((t, Some(j), -dir)); } }
            }
            if let Some((t, who, n)) = best { impacts.push((k, pr.pos + dir * t, who, n)); continue; }
            let owner_box = self.players.get(pr.owner).map(|o| o.hitbox().grow(0.3));
            let pr = &mut self.projs[k];
            pr.prev = pr.pos; pr.pos += pr.vel; pr.age += 1;
            let (drag, grav) = match pr.kind { PEARL => (0.99, 0.03), WIND => (1.0, 0.0), XP => (0.99, 0.07), ARROW => (0.99, 0.05), _ => (0.99, 0.05) };
            pr.vel *= drag; pr.vel.y -= grav;
            if !pr.left_owner { if let Some(b) = owner_box { if !b.contains(pr.pos) { pr.left_owner = true; } } }
            if pr.age > 200 || pr.pos.y < -40.0 { pr.alive = false; }
            let (kind, age, at) = (pr.kind, pr.age, pr.pos);
            if kind == PEARL && age % 2 == 0 { self.spawn(at, 1, (0.6, 0.35, 0.9), crate::tex::T_PUFF, 0.0, 0.02, 0.0, 8.0); }
            if kind == WIND { self.spawn(at, 1, (0.85, 0.95, 1.0), crate::tex::T_PUFF, 0.02, 0.02, 0.0, 6.0); }
        }
        for (k, at, who, n) in impacts { self.impact(k, at, who, n); }
        // a wind charge bursts when it passes close to another projectile, so it can push a pearl mid-air
        for k in 0..self.projs.len() {
            let pk = &self.projs[k];
            if !pk.alive || pk.kind != WIND || pk.age < 2 { continue; }
            let mut hit: Option<(V3, usize)> = None;
            for j in 0..self.projs.len() {
                let pj = &self.projs[j];
                if j == k || !pj.alive { continue; }
                // first moment this tick the two come within reach of each other, so the burst
                // happens on the side the charge came from and knocks the pearl along its path
                let r = if pj.kind == PEARL { 1.5 } else { 1.0 };
                let r0 = pk.prev - pj.prev; let dv = (pk.pos - pk.prev) - (pj.pos - pj.prev);
                let (a, b, c) = (dv.dot(dv), r0.dot(dv), r0.dot(r0) - r * r);
                let t = if c <= 0.0 { Some(0.0) } else if a < 1e-6 { None } else {
                    let disc = b * b - a * c;
                    if disc < 0.0 { None } else { let t = (-b - disc.sqrt()) / a; if (0.0..=1.0).contains(&t) { Some(t) } else { None } }
                };
                if let Some(t) = t { hit = Some((pk.prev + (pk.pos - pk.prev) * t, j)); break; }
            }
            if let Some((at, j)) = hit {
                self.projs[k].alive = false;
                if self.projs[j].kind == PEARL { self.impact(j, at, None, v3(0.0, 1.0, 0.0)); }
                self.wind_burst(at, k);
            }
        }
        self.projs.retain(|p| p.alive);
    }

    fn impact(&mut self, k: usize, at: V3, who: Option<usize>, n: V3) {
        let (kind, owner, vel) = { let p = &mut self.projs[k]; p.alive = false; p.pos = at; (p.kind, p.owner, p.vel) };
        match kind {
            PEARL => {
                if owner >= self.players.len() || !self.players[owner].alive || self.players[owner].puppet { return; }
                let mut dest = match who {
                    Some(j) => v3(at.x, self.players[j].pos.y, at.z),
                    None => if n.y > 0.5 { at + v3(0.0, 0.01, 0.0) } else if n.y < -0.5 { at - v3(0.0, PH + 0.05, 0.0) } else { v3(at.x + n.x * 0.31, at.y - 0.4, at.z + n.z * 0.31) },
                };
                // find room for the player's body
                for _ in 0..12 { if !self.world.box_hits(Aabb::player(dest, HW, PH)) { break; } dest.y += 0.25; }
                let from = self.players[owner].pos;
                {
                    let p = &mut self.players[owner];
                    p.pos = dest; p.prev = dest; p.fall = 0.0; p.launch_y = None; p.gliding = false;
                }
                self.ev(EV_PEARL, dest, 0.0, owner as f32);
                self.spawn(from + v3(0.0, 1.0, 0.0), 16, (0.55, 0.3, 0.85), crate::tex::T_PUFF, 0.3, 0.12, 0.0, 14.0);
                self.spawn(dest + v3(0.0, 1.0, 0.0), 16, (0.55, 0.3, 0.85), crate::tex::T_PUFF, 0.3, 0.12, 0.0, 14.0);
                self.hurt(owner, 5.0, Kind::Pearl, None, 0);
            }
            WIND => {
                if let Some(j) = who { self.hurt(j, 1.0, Kind::Wind, Some(owner), 0); }
                let p = at - vel.norm() * 0.05;
                self.wind_burst(p, k);
            }
            STRENGTH | SPEED => {
                for j in 0..self.players.len() {
                    if !self.players[j].alive { continue; }
                    let c = self.players[j].pos + v3(0.0, 0.9, 0.0);
                    let d = (c - at).len();
                    if d < 4.0 {
                        let f = if Some(j) == who { 1.0 } else { 1.0 - d / 4.0 * 0.75 };
                        let ticks = (1800.0 * f) as u32;
                        let fx = &mut self.players[j].fx;
                        if kind == STRENGTH { if ticks > fx.strength.1 || fx.strength.0 < 2 { fx.strength = (2, ticks); } }
                        else if ticks > fx.speed.1 || fx.speed.0 < 2 { fx.speed = (2, ticks); }
                    }
                }
                let col = if kind == STRENGTH { (0.85, 0.2, 0.25) } else { (0.4, 0.75, 0.98) };
                self.ev(EV_SPLASH, at, kind as f32, owner as f32);
                self.spawn(at, 30, col, crate::tex::T_PUFF, 0.25, 0.18, 0.02, 16.0);
            }
            ARROW => {
                let Some(j) = who else { return; };
                if owner < self.players.len() && self.players[owner].team == self.players[j].team { return; }
                let dmg = (9.0 * vel.len() / 3.15).clamp(1.0, 11.0).ceil();
                if self.shield_blocks(j, at - vel * 4.0, false, dmg) { return; }
                if let Some((dealt, true)) = self.hurt(j, dmg, Kind::Arrow, Some(owner), 0) {
                    let d = v3(vel.x, 0.0, vel.z).norm(); let p = &mut self.players[j]; p.vel.x += d.x * 0.3; p.vel.z += d.z * 0.3;
                    self.ev(EV_ARROW, at, dealt, owner as f32);
                }
            }
            XP => {
                let amount = 3 + self.rng.int(9);
                // the XP goes to whoever is nearest the bottle
                let mut best = None; let mut bd = 3.5f32;
                for (j, p) in self.players.iter().enumerate() { if !p.alive { continue; } let d = (p.pos + v3(0.0, 0.9, 0.0) - at).len(); if d < bd { bd = d; best = Some(j); } }
                self.spawn(at, 14, (0.5, 0.95, 0.35), crate::tex::T_STAR, 0.2, 0.2, 0.03, 18.0);
                if let Some(j) = best { self.give_xp(j, amount); }
                self.ev(EV_XP, at, amount as f32, owner as f32);
            }
            _ => {}
        }
    }

    pub fn wind_burst(&mut self, at: V3, skip_proj: usize) {
        const R: f32 = 2.4;
        const POWER: f32 = 1.75;
        for j in 0..self.players.len() {
            let p = &mut self.players[j];
            if !p.alive || p.puppet { continue; }
            let c = p.pos + v3(0.0, 0.9, 0.0);
            let off = c - at; let d = off.len();
            if d >= R { continue; }
            let dir = if d < 1e-3 { v3(0.0, 1.0, 0.0) } else { off * (1.0 / d) };
            p.vel += dir * ((1.0 - d / R) * POWER);
            p.on_ground = false; p.fall = 0.0; p.launch_y = Some(at.y);
        }
        for (k, pr) in self.projs.iter_mut().enumerate() {
            if k == skip_proj || !pr.alive { continue; }
            let off = pr.pos - at; let d = off.len();
            if d < R { pr.vel += off.norm() * ((1.0 - d / R) * POWER * 0.8); }
        }
        self.ev(EV_WIND, at, 0.0, 0.0);
        self.gust(at);
    }

    pub fn give_xp(&mut self, j: usize, amount: u32) {
        let mut left = amount;
        // mending repairs worn gear first: 2 durability per point
        while left > 0 {
            let p = &self.players[j];
            let mut cands: Vec<usize> = vec![];
            for s in [p.sel, OFFHAND, ARMOR, ARMOR + 1, ARMOR + 2, ARMOR + 3] { let st = p.inv[s]; if !st.is_empty() && st.ench[MENDING] > 0 && st.used > 0 { cands.push(s); } }
            if cands.is_empty() { break; }
            let s = cands[self.rng.int(cands.len() as u32) as usize];
            let st = &mut self.players[j].inv[s]; st.used = st.used.saturating_sub(2); left -= 1;
        }
        self.players[j].xp_points += left;
        loop {
            let p = &mut self.players[j];
            let need = xp_need(p.xp_level);
            if p.xp_points >= need { p.xp_points -= need; p.xp_level += 1; let pos = p.pos; self.ev(EV_LEVEL, pos, 0.0, j as f32); } else { break; }
        }
    }

    // ------------------------------------------------------------------ particles
    /// Mace smash: chunks of the ground block fly up, plus a ring of dust rolling out along the ground.
    fn rubble(&mut self, at: V3, fall: f32) {
        if !self.particles_on { return; }
        let b = self.world.get(at.x.floor() as i32, (at.y - 0.5).floor() as i32, at.z.floor() as i32);
        let tile = if b == crate::world::AIR { crate::tex::T_WHITE } else { crate::world::face_tile(b, 2) };
        let n = (18.0 + fall * 3.0).min(48.0) as u32;
        for k in 0..n {
            let r = &mut self.rng;
            let a = k as f32 / n as f32 * core::f32::consts::TAU + r.range(-0.2, 0.2);
            let out = r.range(0.08, 0.22) + fall.min(12.0) * 0.008;
            let vel = v3(a.sin() * out, r.range(0.25, 0.55), a.cos() * out);
            let pos = at + v3(a.sin() * 0.4, 0.15, a.cos() * 0.4); let l = r.range(16.0, 28.0);
            self.parts.push(Particle { pos, prev: pos, vel, life: l, max: l, col: (1.0, 1.0, 1.0), size: r.range(0.1, 0.2), tile, grav: 0.06 });
        }
        for k in 0..24 {
            let a = k as f32 / 24.0 * core::f32::consts::TAU; let r = &mut self.rng;
            let pos = at + v3(0.0, 0.1, 0.0); let l = r.range(10.0, 16.0);
            self.parts.push(Particle { pos, prev: pos, vel: v3(a.sin() * 0.32, 0.02, a.cos() * 0.32), life: l, max: l, col: (0.72, 0.66, 0.58), size: 0.3, tile: crate::tex::T_PUFF, grav: 0.0 });
        }
    }
    /// Wind charge burst: a flat ring of air rushing out and a swirl spinning upward.
    fn gust(&mut self, at: V3) {
        if !self.particles_on { return; }
        for k in 0..28 {
            let a = k as f32 / 28.0 * core::f32::consts::TAU; let r = &mut self.rng;
            let l = r.range(8.0, 12.0);
            self.parts.push(Particle { pos: at, prev: at, vel: v3(a.sin() * 0.55, r.range(-0.03, 0.05), a.cos() * 0.55), life: l, max: l, col: (0.9, 0.96, 1.0), size: 0.28, tile: crate::tex::T_PUFF, grav: 0.0 });
        }
        for k in 0..18 {
            let a = k as f32 * 0.9; let h = k as f32 * 0.06; let r = &mut self.rng;
            let pos = at + v3(a.sin() * 0.6, h, a.cos() * 0.6); let l = r.range(10.0, 15.0);
            // tangent to the circle plus a lift: the puffs swirl round and up
            self.parts.push(Particle { pos, prev: pos, vel: v3(a.cos() * 0.22, 0.12, -a.sin() * 0.22), life: l, max: l, col: (0.82, 0.92, 1.0), size: 0.22, tile: crate::tex::T_PUFF, grav: -0.004 });
        }
        self.spawn(at, 6, (0.92, 0.97, 1.0), crate::tex::T_RING, 0.3, 0.12, 0.0, 9.0);
    }

    pub fn spawn(&mut self, at: V3, n: u32, col: (f32, f32, f32), tile: u32, spread: f32, speed: f32, grav: f32, life: f32) {
        if !self.particles_on { return; }
        for _ in 0..n {
            let r = &mut self.rng;
            let off = v3(r.range(-1.0, 1.0), r.range(-1.0, 1.0), r.range(-1.0, 1.0)) * spread;
            let vel = v3(r.range(-1.0, 1.0), r.range(-0.4, 1.0), r.range(-1.0, 1.0)).norm() * (speed * r.range(0.3, 1.0));
            let l = life * r.range(0.6, 1.2);
            let pos = at + off;
            let size = if tile == crate::tex::T_RING { 0.45 } else { r.range(0.07, 0.16) };
            self.parts.push(Particle { pos, prev: pos, vel, life: l, max: l, col, size, tile, grav });
        }
        if self.parts.len() > 1500 { let extra = self.parts.len() - 1500; self.parts.drain(0..extra); }
    }

    fn update_parts(&mut self) {
        for p in self.parts.iter_mut() { p.pos += p.vel; p.vel *= 0.9; p.vel.y -= p.grav; p.life -= 1.0; }
        self.parts.retain(|p| p.life > 0.0);
    }
}

pub fn xp_need(level: u32) -> u32 { if level < 16 { 2 * level + 7 } else if level < 31 { 5 * level - 38 } else { 9 * level - 158 } }

/// Put a fresh kit's stacks into the slots a saved layout asks for; anything left over fills the gaps.
pub fn arrange(inv: &mut [Stack; SLOTS], layout: &[(u8, u32); 41]) {
    if layout.iter().all(|x| x.0 == 0) { return; }
    let mut pool: Vec<(usize, Stack)> = (0..41).filter(|&k| !inv[k].is_empty()).map(|k| (k, inv[k])).collect();
    for s in inv[..41].iter_mut() { *s = Stack::default(); }
    // same item with the same enchantments first, then the same item at all
    for exact in [true, false] {
        for (slot, &(id, ench)) in layout.iter().enumerate() {
            if id == 0 || !inv[slot].is_empty() { continue; }
            if let Some(k) = pool.iter().position(|(_, s)| s.id == id && (!exact || s.pack()[1] == ench)) { inv[slot] = pool.remove(k).1; }
        }
    }
    // the rest go back where the kit had them, or the first free inventory slot
    for (home, s) in pool {
        if let Some(e) = core::iter::once(home).chain(0..36).find(|&k| inv[k].is_empty()) { inv[e] = s; }
    }
}

impl Game {
    /// Online: take the opponent's latest state message (see lib.rs net_state for the layout).
    /// `who` is the puppet it moves: 1 in a match, 1 or 2 when spectating.
    pub fn net_state(&mut self, s: &[f32], who: usize) {
        if !self.net_ok(who) || s.len() < 24 || s.iter().any(|v| !v.is_finite()) { return; }
        let ev_pos = self.players[who].pos + v3(0.0, 1.0, 0.0);
        let mut popped = false;
        {
            let p = &mut self.players[who];
            let c = |v: f32, lo: f32, hi: f32| v.clamp(lo, hi);
            p.net_to = v3(c(s[0], -50.0, 100.0), c(s[1], -80.0, 200.0), c(s[2], -50.0, 100.0));
            p.vel = v3(c(s[3], -4.0, 4.0), c(s[4], -4.0, 4.0), c(s[5], -4.0, 4.0));
            p.yaw = s[6]; p.pitch = c(s[7], -1.6, 1.6); p.body_yaw = s[8];
            let f = s[9] as u32;
            p.on_ground = f & 1 != 0; p.sneaking = f & 2 != 0; p.sprinting = f & 4 != 0; p.gliding = f & 8 != 0; p.using = f & 16 != 0; p.blocking = f & 64 != 0;
            let alive = f & 32 != 0; if p.alive && !alive { p.alive = false; } else if alive && self.state != 2 { p.alive = true; }
            let item = |id: f32, ench: f32| { let mut st = Stack::new((id as u8).min(N_ITEMS as u8 - 1), 1); for k in 0..N_ENCH { st.ench[k] = ((ench as u32 >> (k * 3)) & 7) as u8; } if st.id == EMPTY { Stack::default() } else { st } };
            p.sel = 0; p.inv[0] = item(s[10], s[11]);
            if s[12] as u32 > p.swing { p.swing = s[12] as u32; p.since_swing = 0; }
            p.health = c(s[13], 0.0, 20.0); p.absorption = c(s[14], 0.0, 20.0);
            if s[15] as u32 > p.pops { popped = true; } p.pops = s[15] as u32;
            for k in 0..4 { p.inv[ARMOR + k] = item(s[16 + k], 0.0); }
            p.inv[OFFHAND] = item(s[20], 0.0);
            if s[21] as u32 > p.hurt { p.hurt = s[21] as u32; }
            p.walk = s[22]; p.food = c(s[23], 0.0, 20.0);
        }
        if popped { self.ev(EV_TOTEM, ev_pos, 0.0, who as f32); self.spawn(ev_pos, 40, (0.95, 0.85, 0.25), crate::tex::T_STAR, 0.35, 0.45, 0.03, 26.0); }
    }
    /// Online: the opponent threw something; fly it here too, so it can hit you.
    pub fn net_throw(&mut self, kind: u8, pos: V3, vel: V3, who: usize) {
        if !self.net_ok(who) || !matches!(kind, PEARL | WIND | STRENGTH | SPEED | XP | ARROW) || !(pos.len() + vel.len()).is_finite() || vel.len() > 6.0 { return; }
        self.projs.push(Proj { kind, pos, prev: pos, vel, owner: who, age: 0, left_owner: false, alive: true });
    }
    /// Online: the opponent died on their screen, so you win the round.
    pub fn net_died(&mut self, who: usize) { if self.net_ok(who) { self.kill(who); } }
    /// Online: a web or water was placed or removed on the other screen.
    pub fn net_block(&mut self, x: f32, y: f32, z: f32, block: f32) {
        if !(self.mode == MODE_ONLINE || self.mode == MODE_SPECTATE) || !(x + y + z).is_finite() { return; }
        let b = block as u8;
        if matches!(b, AIR | WEB | WATER | PLANKS) { self.world.place(x as i32, y as i32, z as i32, b); }
    }
    fn net_ok(&self, who: usize) -> bool {
        match self.mode { MODE_ONLINE => who == 1 && self.players.len() > 1, MODE_SPECTATE => (1..=2).contains(&who) && self.players.len() > 2, _ => false }
    }
    /// Your state for the opponent: 24 floats in the layout net_state reads.
    pub fn net_mine(&self, out: &mut Vec<f32>) {
        let p = &self.players[0];
        let h = p.held();
        let flags = p.on_ground as u32 | (p.sneaking as u32) << 1 | (p.sprinting as u32) << 2 | (p.gliding as u32) << 3 | (p.using as u32) << 4 | (p.alive as u32) << 5 | (p.blocking as u32) << 6;
        out.extend_from_slice(&[p.pos.x, p.pos.y, p.pos.z, p.vel.x, p.vel.y, p.vel.z, p.yaw, p.pitch, p.body_yaw, flags as f32, h.id as f32, h.pack()[1] as f32,
            p.swing as f32, p.health, p.absorption, p.pops as f32]);
        for k in 0..4 { out.push(p.inv[ARMOR + k].id as f32); }
        out.extend_from_slice(&[p.inv[OFFHAND].id as f32, p.hurt as f32, p.walk, p.food]);
    }
}
