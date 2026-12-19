//! Block Arena: a blocky PvP practice arena, written in Rust for the browser.
//! The browser shell (arena/web/arena.js) calls these functions and reads the buffers they point to.
#![allow(static_mut_refs)]
pub mod bot;
pub mod game;
pub mod items;
pub mod math;
pub mod mesh;
pub mod render;
pub mod tex;
pub mod world;

use game::*;
use items::*;
use math::*;

pub struct State {
    pub game: Game,
    pub view: render::View,
    pub world_mesh: Vec<f32>,
    pub world_ver: u32,
    pub atlas: Vec<u8>,
    pub hud: [f32; 80],
    pub inv: [u32; (SLOTS + 1) * 2],
    pub events_out: Vec<f32>,
    pub acc: f32,
    pub ao: bool,
    pub defs: String,
    /// replay: which recorded tick is showing, and the view mode to go back to
    pub replay: Option<(usize, u32)>,
    /// kill cam: the replay is seen through this player's eyes
    pub killcam: Option<usize>,
    pub net_out: Vec<f32>,
    pub net_in: [f32; 32],
}

static mut S: Option<State> = None;
fn st() -> &'static mut State { unsafe { S.as_mut().expect("init first") } }

fn defs_json() -> String {
    let mut s = String::from("{\"items\":[");
    for (i, d) in DEFS.iter().enumerate() {
        if i > 0 { s.push(','); }
        s.push_str(&format!("{{\"name\":\"{}\",\"stack\":{},\"dur\":{},\"armor\":{}}}", d.name, d.stack, d.dur, d.armor));
    }
    s.push_str("],\"ench\":[");
    for (i, n) in ENCH_NAMES.iter().enumerate() { if i > 0 { s.push(','); } s.push_str(&format!("\"{}\"", n)); }
    s.push_str("]}");
    s
}

#[no_mangle] pub extern "C" fn init(seed: u32) {
    let game = Game::new(seed.max(1));
    let world_mesh = mesh::build_world(&game.world, true);
    let atlas = tex::build().px;
    let view = render::View::new(&atlas);
    unsafe { S = Some(State { game, view, world_mesh, world_ver: 1, atlas, hud: [0.0; 80], inv: [0; (SLOTS + 1) * 2], events_out: vec![], acc: 0.0, ao: true, defs: defs_json(), replay: None, killcam: None, net_out: vec![], net_in: [0.0; 32] }); }
}

#[no_mangle] pub extern "C" fn start(mode: u32, difficulty: u32) { let s = st(); s.replay = None; s.game.paused = false; s.game.start(mode, difficulty); s.acc = 0.0; }

/// Run the simulation for this many milliseconds (at 20 ticks a second). Returns ticks run.
#[no_mangle] pub extern "C" fn step(ms: f32) -> u32 {
    let s = st();
    s.events_out.clear();
    if s.game.paused { return 0; }
    s.acc += ms.min(250.0);
    let mut n = 0;
    while s.acc >= 50.0 { s.acc -= 50.0; s.game.step(); n += 1; }
    if s.game.world.dirty { s.game.world.dirty = false; s.world_mesh = mesh::build_world(&s.game.world, s.ao); s.world_ver += 1; }
    s.events_out.extend_from_slice(&s.game.events); s.game.events.clear();
    n
}

/// Mouse look in radians.
#[no_mangle] pub extern "C" fn look(dyaw: f32, dpitch: f32) {
    let p = &mut st().game.players[0];
    p.yaw = wrap_angle(p.yaw + dyaw);
    p.pitch = clamp(p.pitch + dpitch, -1.5705, 1.5705);
}

/// bits: 1 forward, 2 back, 4 left, 8 right, 16 jump, 32 sneak, 64 sprint, 128 use (right mouse held), 256 attack held
#[no_mangle] pub extern "C" fn set_input(bits: u32) {
    let p = &mut st().game.players[0];
    let b = |k: u32| bits & k != 0;
    p.input.fwd = (b(1) as i32 - b(2) as i32) as f32;
    p.input.strafe = (b(8) as i32 - b(4) as i32) as f32;
    p.input.jump = b(16); p.input.sneak = b(32); p.input.sprint = b(64); p.input.use_held = b(128); p.input.attack_held = b(256);
}

/// 1 attack, 2 select hotbar slot (arg), 3 swap main hand and off hand, 4 refill kit, 5 scroll (arg = +1/-1), 6 pause (arg 1/0)
#[no_mangle] pub extern "C" fn action(kind: u32, arg: i32) {
    let s = st();
    match kind {
        1 => { if s.game.players[0].alive { s.game.players[0].want_attack = true; } }
        2 => { let p = &mut s.game.players[0]; if (0..9).contains(&arg) && p.sel != arg as usize { p.sel = arg as usize; p.using = false; p.use_ticks = 0; } }
        3 => { let p = &mut s.game.players[0]; let sel = p.sel; let a = p.inv[sel]; p.inv[sel] = p.inv[OFFHAND]; p.inv[OFFHAND] = a; }
        4 => { s.game.refill(0); }
        5 => { let p = &mut s.game.players[0]; p.sel = ((p.sel as i32 + arg).rem_euclid(9)) as usize; p.using = false; p.use_ticks = 0; }
        6 => { s.game.paused = arg != 0; }
        _ => {}
    }
}

#[no_mangle] pub extern "C" fn inv_click(slot: u32, button: u32, shift: u32) {
    let p = &mut st().game.players[0];
    let mut cur = p.cursor; items::click(&mut p.inv, &mut cur, slot as usize, button, shift != 0); p.cursor = cur;
}
#[no_mangle] pub extern "C" fn inv_hotkey(slot: u32, target: u32) { let p = &mut st().game.players[0]; items::hotkey(&mut p.inv, slot as usize, target as usize); }
#[no_mangle] pub extern "C" fn inv_close() { let p = &mut st().game.players[0]; let mut cur = p.cursor; items::close(&mut p.inv, &mut cur); p.cursor = cur; }

/// 9 number of practice dummies (1-5), 10 map (0 island, 1 flat, 2 cliffs, 3 sword pit)
/// 1 smooth lighting, 2 particles, 3 dummy armour, 4 dummy strafes, 5 render distance, 6 view bobbing, 7 camera view (0/1/2), 8 screen shake
#[no_mangle] pub extern "C" fn set_option(key: u32, val: f32) {
    let s = st();
    match key {
        1 => { let on = val != 0.0; if on != s.ao { s.ao = on; s.world_mesh = mesh::build_world(&s.game.world, on); s.world_ver += 1; } }
        2 => { s.game.particles_on = val != 0.0; if val == 0.0 { s.game.parts.clear(); } }
        3 => { s.game.dummy_armor = val != 0.0; if s.game.mode == MODE_DUMMY { s.game.reset_round(); } }
        4 => { s.game.dummy_moves = val != 0.0; }
        5 => { s.view.fog = val.clamp(16.0, 200.0); }
        6 => { s.view.bob = val != 0.0; }
        7 => { s.view.view_mode = (val as u32) % 3; }
        8 => { s.view.screen_shake = val != 0.0; }
        10 => {
            // map: rebuild the world and restart the current mode on it
            let m = (val as u32).min(3);
            if m != s.game.world.map { s.game.world = world::World::new(m, (s.game.rng.0 % 100000) | 1); s.world_mesh = mesh::build_world(&s.game.world, s.ao); s.world_ver += 1; let (md, d) = (s.game.mode, s.game.difficulty); s.game.start(md, d); }
        }
        9 => { s.game.dummies = (val as usize).clamp(1, 5); if s.game.mode == MODE_DUMMY { let d = s.game.difficulty; s.game.start(MODE_DUMMY, d); } }
        _ => {}
    }
}

/// Build this frame's moving geometry and matrices, and fill the HUD and inventory buffers.
#[no_mangle] pub extern "C" fn frame(aspect: f32, fov_deg: f32) {
    let s = st();
    let alpha = if s.game.paused { 1.0 } else { (s.acc / 50.0).clamp(0.0, 1.0) };
    if let Some((k, _)) = s.replay {
        // draw a recorded tick instead of the live game
        if let Some((pl, pr)) = s.game.rec.get(k).cloned() {
            let mut pl = pl;
            let cam = s.killcam.filter(|&k| k < pl.len());
            if let Some(k) = cam { pl.swap(0, k); } // the killer's view: render them as "you"
            let live = (core::mem::replace(&mut s.game.players, pl), core::mem::replace(&mut s.game.projs, pr));
            let saved = s.view.view_mode; s.view.view_mode = if cam.is_some() { 0 } else { 3 };
            render::frame(&s.game, &mut s.view, 1.0, aspect, fov_deg);
            s.view.view_mode = saved;
            s.game.players = live.0; s.game.projs = live.1;
        }
    } else if s.game.mode == MODE_SPECTATE {
        let saved = s.view.view_mode; s.view.view_mode = 3;
        render::frame(&s.game, &mut s.view, alpha, aspect, fov_deg);
        s.view.view_mode = saved;
    } else { render::frame(&s.game, &mut s.view, alpha, aspect, fov_deg); }
    let g = &s.game;
    let me = &g.players[0];
    let h = &mut s.hud;
    let opp = g.players.get(1);
    let need = xp_need(me.xp_level) as f32;
    let vals: [f32; 48] = [
        me.health, me.absorption, me.armor_points(), me.xp_level as f32, me.xp_points as f32 / need, me.sel as f32, me.charge(),
        me.cd_pearl as f32 / 20.0, me.cd_wind as f32 / 10.0, me.use_ticks as f32 / 32.0, me.fall, me.gliding as u32 as f32,
        g.state as f32, g.state_t as f32, g.score[0] as f32, g.score[1] as f32, g.winner as f32, g.mode as f32,
        me.fx.strength.0 as f32, me.fx.strength.1 as f32, me.fx.speed.0 as f32, me.fx.speed.1 as f32, me.fx.regen.0 as f32, me.fx.regen.1 as f32, me.fx.absorb as f32,
        me.hurt as f32, me.alive as u32 as f32,
        opp.map_or(0.0, |o| o.health), opp.map_or(0.0, |o| o.absorption), opp.map_or(0.0, |o| o.pops as f32), me.pops as f32, me.count(TOTEM) as f32,
        me.sprinting as u32 as f32, me.on_ground as u32 as f32, me.vel.hlen() * 20.0, g.aim_target(0).is_some() as u32 as f32, me.dealt_total,
        me.pos.x, me.pos.y, me.pos.z, me.vel.y, opp.map_or(0.0, |o| o.count(TOTEM) as f32), opp.map_or(0.0, |o| o.alive as u32 as f32),
        g.difficulty as f32, s.view.hand_start as f32, s.view.mesh.count() as f32, g.tick as f32, me.combo as f32,
    ];
    h[..48].copy_from_slice(&vals);
    h[48] = me.yaw; h[49] = me.pitch;
    let st_ = me.stats;
    let tail = [me.food, me.sat, me.exh, st_.hits as f32, st_.crits as f32, st_.smashes as f32, st_.best_smash, st_.best_fall, st_.taken, g.round_t as f32, g.world.map as f32,
        g.rec.len() as f32, s.replay.map_or(-1.0, |r| r.0 as f32), opp.map_or(0.0, |o| o.stats.hits as f32)];
    h[50..64].copy_from_slice(&tail);
    let enemies = g.players.iter().filter(|p| p.alive && p.team != me.team).count();
    let allies = g.players.iter().skip(1).filter(|p| p.alive && p.team == me.team).count();
    let pl = |k: usize| g.players.get(k).map_or([0.0; 3], |p| [p.health, p.absorption, p.pops as f32]);
    let (a, b) = (pl(1), pl(2));
    let more = [me.loaded as u32 as f32, me.shield_cd as f32, me.blocking as u32 as f32, enemies as f32, allies as f32, g.follow as f32,
        a[0], a[1], a[2], b[0], b[1], b[2], g.last_killer as f32, s.killcam.map_or(-1.0, |k| k as f32), 0.0, 0.0];
    h[64..80].copy_from_slice(&more);
    for i in 0..SLOTS { let pk = me.inv[i].pack(); s.inv[i * 2] = pk[0]; s.inv[i * 2 + 1] = pk[1]; }
    let pk = me.cursor.pack(); s.inv[SLOTS * 2] = pk[0]; s.inv[SLOTS * 2 + 1] = pk[1];
}

#[no_mangle] pub extern "C" fn world_ptr() -> *const f32 { st().world_mesh.as_ptr() }
#[no_mangle] pub extern "C" fn world_len() -> u32 { st().world_mesh.len() as u32 }
#[no_mangle] pub extern "C" fn world_version() -> u32 { st().world_ver }
#[no_mangle] pub extern "C" fn dyn_ptr() -> *const f32 { st().view.mesh.v.as_ptr() }
#[no_mangle] pub extern "C" fn dyn_len() -> u32 { st().view.mesh.v.len() as u32 }
#[no_mangle] pub extern "C" fn hand_start() -> u32 { st().view.hand_start as u32 }
#[no_mangle] pub extern "C" fn mats_ptr() -> *const f32 { st().view.mats.as_ptr() }
#[no_mangle] pub extern "C" fn atlas_ptr() -> *const u8 { st().atlas.as_ptr() }
#[no_mangle] pub extern "C" fn hud_ptr() -> *const f32 { st().hud.as_ptr() }
#[no_mangle] pub extern "C" fn inv_ptr() -> *const u32 { st().inv.as_ptr() }
#[no_mangle] pub extern "C" fn events_ptr() -> *const f32 { st().events_out.as_ptr() }
#[no_mangle] pub extern "C" fn events_len() -> u32 { st().events_out.len() as u32 }
#[no_mangle] pub extern "C" fn labels_ptr() -> *const f32 { st().view.labels.as_ptr() }
#[no_mangle] pub extern "C" fn labels_len() -> u32 { st().view.labels.len() as u32 }
#[no_mangle] pub extern "C" fn defs_ptr() -> *const u8 { st().defs.as_ptr() }
#[no_mangle] pub extern "C" fn defs_len() -> u32 { st().defs.len() as u32 }

/// Saved kit layout: the item (id and packed enchantments, as in the inventory buffer) wanted in slot 0-40. Slot 255 clears it.
#[no_mangle] pub extern "C" fn set_layout(slot: u32, id: u32, ench: u32) {
    let l = &mut st().game.layout;
    if slot == 255 { *l = [(0, 0); 41]; } else if (slot as usize) < 41 { l[slot as usize] = (id as u8, ench); }
}

/// Replay of the last 10 seconds. start: pause and show the oldest recorded tick (returns how many
/// ticks there are); seek: show tick k; orbit: camera angle and distance; stop: back to the game.
#[no_mangle] pub extern "C" fn replay_start() -> u32 { let s = st(); if s.game.rec.is_empty() { return 0; } s.killcam = None; s.replay = Some((0, s.view.view_mode)); s.game.paused = true; s.game.rec.len() as u32 }
/// Kill cam: the last `ticks` before you died, through your killer's eyes. Returns the first tick to
/// show (seek from there to the end), or -1 if there's nothing to show.
#[no_mangle] pub extern "C" fn killcam_start(ticks: u32) -> i32 {
    let s = st(); let k = s.game.last_killer;
    if s.game.rec.is_empty() || k < 1 || k as usize >= s.game.players.len() { return -1; }
    let from = s.game.rec.len().saturating_sub(ticks as usize);
    s.killcam = Some(k as usize); s.replay = Some((from, s.view.view_mode)); s.game.paused = true;
    from as i32
}
#[no_mangle] pub extern "C" fn replay_seek(k: u32) { let s = st(); if let Some(r) = s.replay.as_mut() { r.0 = (k as usize).min(s.game.rec.len().saturating_sub(1)); } }
#[no_mangle] pub extern "C" fn replay_orbit(yaw: f32, pitch: f32, dist: f32) { st().view.orbit = (yaw, pitch.clamp(-1.4, 1.4), dist.clamp(2.0, 20.0)); }
#[no_mangle] pub extern "C" fn replay_stop() { let s = st(); s.replay = None; s.killcam = None; s.game.paused = false; }

/// Online: your state (24 floats) followed by messages (8 floats each) to send. Clears the messages.
#[no_mangle] pub extern "C" fn net_take() -> u32 {
    let s = st(); s.net_out.clear();
    if s.game.players.is_empty() { return 0; }
    s.game.net_mine(&mut s.net_out); s.net_out.extend_from_slice(&s.game.net_events); s.game.net_events.clear();
    s.net_out.len() as u32
}
#[no_mangle] pub extern "C" fn net_out_ptr() -> *const f32 { st().net_out.as_ptr() }
#[no_mangle] pub extern "C" fn net_in_ptr() -> *mut f32 { st().net_in.as_mut_ptr() }
/// Online: the browser wrote a message from the opponent into net_in. kind 0 = state, else an 8-float message.
#[no_mangle] pub extern "C" fn net_recv(kind: u32) {
    let s = st();
    net_apply(s, kind, 1);
}
/// Spectating: a message from fighter `seat` (0 or 1).
#[no_mangle] pub extern "C" fn net_watch(seat: u32, kind: u32) { let s = st(); if seat < 2 { net_apply(s, kind, seat as usize + 1); } }
fn net_apply(s: &mut State, kind: u32, who: usize) {
    let m = s.net_in;
    if kind == 0 { s.game.net_state(&m[..24], who); return; }
    let v = |a: usize| v3(m[a], m[a + 1], m[a + 2]);
    match m[0] as u32 {
        1 if who == 1 && s.game.mode == MODE_ONLINE => s.game.net_hit(m[1], m[2] as u8, v3(m[3], 0.0, m[4]), (m[5] as u32) & 1 != 0, (m[5] as u32) & 2 != 0, m[6] as u8 == AXE),
        2 => s.game.net_throw(m[1] as u8, v(2), v(5), who),
        3 => s.game.net_died(who),
        4 => s.game.net_block(m[1], m[2], m[3], m[4]),
        _ => {}
    }
}
/// Skin maker: colours as 0xRRGGBB for skin, hair, eyes, shirt, trousers, shoes, and a hair style
/// (0 short, 1 long, 2 buzz). Repaints your own skin tiles; the browser then re-uploads the atlas.
#[no_mangle] pub extern "C" fn set_skin(skin: u32, hair: u32, eyes: u32, shirt: u32, pants: u32, shoes: u32, style: u32) {
    let rgb = |v: u32| (((v >> 16) & 255) as i32, ((v >> 8) & 255) as i32, (v & 255) as i32);
    let s = st();
    let mut sheet = tex::Sheet { px: core::mem::take(&mut s.atlas) };
    tex::body(&mut sheet, tex::SKIN_OFF, &tex::Skin { skin: rgb(skin), hair: rgb(hair), eyes: rgb(eyes), shirt: rgb(shirt), pants: rgb(pants), shoes: rgb(shoes), style: style.min(2) });
    s.atlas = sheet.px;
}
/// Title screen panorama: on = 1 turns the camera to `yaw` in the middle of the map, 0 goes back to normal.
#[no_mangle] pub extern "C" fn panorama(on: u32, yaw: f32) { st().view.pano = if on != 0 { Some(yaw) } else { None }; }
/// Spectating: follow the other fighter.
#[no_mangle] pub extern "C" fn spectate_switch() { let g = &mut st().game; g.follow = if g.follow == 1 { 2 } else { 1 }; }
