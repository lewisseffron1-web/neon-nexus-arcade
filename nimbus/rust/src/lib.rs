//! Nimbus Nine: golf on floating islands, written in Rust for the browser.
//! The browser shell (nimbus/web/nimbus.js) calls these functions and reads the buffers they point to.
#![allow(static_mut_refs)]
pub mod ball;
pub mod course;
pub mod game;
pub mod math;
pub mod render;

use course::{COURSES, HOLES};
use game::*;
use math::*;

struct State { g: Game, field: render::Field, puffs: Vec<u8>, world: render::Mesh, moving: render::Mesh, map: (usize, usize, Vec<u8>), light: (M4, f32, f32), acc: f32, time: f32, out: [f32; 192], info: String }
static mut S: Option<State> = None;
fn st() -> &'static mut State { unsafe { S.as_mut().expect("init first") } }

#[no_mangle] pub extern "C" fn init() {
    let list = |f: fn(&course::Hole) -> String| HOLES.iter().map(f).collect::<Vec<_>>().join(",");
    let info = format!("{{\"kit\":{:?},\"courses\":{:?},\"holes\":[{}],\"clubs\":[{}]}}", render::KIT, COURSES, list(|h| format!("{{\"name\":\"{}\",\"tip\":\"{}\",\"par\":{}}}", h.name, h.tip, h.par)),
        ball::CLUBS.iter().map(|c| format!("\"{}\"", c.name)).collect::<Vec<_>>().join(","));
    let g = Game::new();
    let world = render::world(&g.course);
    let map = render::map(&g.course);
    let field = render::field(&g.course, &world.props);
    let light = render::light(&g.course);
    unsafe { S = Some(State { g, field, puffs: render::puffs(), world, map, light, moving: render::Mesh::default(), acc: 0.0, time: 0.0, out: [0.0; 192], info }); }
}
#[no_mangle] pub extern "C" fn load_hole(i: u32, seed: i32) { let s = st(); s.g.load(i as usize, seed); s.world = render::world(&s.g.course); s.field = render::field(&s.g.course, &s.world.props); s.map = render::map(&s.g.course); s.light = render::light(&s.g.course); s.acc = 0.0; }
/// The most strokes this hole can cost. Loading a hole puts it back to ten.
#[no_mangle] pub extern "C" fn limit(n: u32) { st().g.limit = n.clamp(1, MAX_STROKES); }
#[no_mangle] pub extern "C" fn time_up() { st().g.time_up(); }
/// How strong the wind is with this seed, so a host can pick a day they like.
#[no_mangle] pub extern "C" fn wind_of(seed: i32) -> f32 { wind(seed).len() }
#[no_mangle] pub extern "C" fn turn(by: f32) { let g = &mut st().g; if g.phase == Phase::Aim && g.swing.is_none() { g.yaw += by; g.overview = false; } }
#[no_mangle] pub extern "C" fn set_club(i: u32) { let g = &mut st().g; if g.phase == Phase::Aim { g.set_club(i as usize); } }
/// How far a club goes from where the ball is.
#[no_mangle] pub extern "C" fn range_of(i: u32) -> f32 { let g = &mut st().g; let was = g.club; g.club = (i as usize).min(ball::PUTTER); let r = g.range(); g.club = was; r }
#[no_mangle] pub extern "C" fn set_strike(x: f32, y: f32) { let g = &mut st().g; let k = x.hypot(y).max(1.0); if g.phase == Phase::Aim { g.strike = (x / k, y / k); } }
#[no_mangle] pub extern "C" fn overview(on: u32) { let g = &mut st().g; g.overview = on != 0 && g.phase == Phase::Aim; }
#[no_mangle] pub extern "C" fn zoom(k: f32) { st().g.zoom = k.clamp(0.5, 3.0); }
/// Another player's ball in an online game. on = 0 takes it away.
#[no_mangle] pub extern "C" fn other(seat: u32, on: u32, x: f32, y: f32, z: f32) {
    if let Some(o) = st().g.others.get_mut(seat as usize) { let p = v3(x, y, z); *o = (on != 0 && p.len() < 5000.0).then(|| (o.map_or(p, |q| q.0), p)); }
}
/// Look from higher or lower.
#[no_mangle] pub extern "C" fn tilt(by: f32) { let g = &mut st().g; g.tilt = (g.tilt * by.exp()).clamp(0.45, 6.0); }
/// The menu's slow look around the green.
#[no_mangle] pub extern "C" fn showcase(on: u32) { st().g.showcase = on != 0; }
/// Draw the club back, 0 to 1.
#[no_mangle] pub extern "C" fn pull(power: f32) { let g = &mut st().g; if g.phase == Phase::Aim && g.swing.is_none() { g.pull = power.clamp(0.0, 1.0); if g.pull > 0.0 { g.overview = false; } } }
#[no_mangle] pub extern "C" fn release(power: f32) { st().g.release(power.clamp(0.0, 1.0)); }
/// Use this power-up on the next shot, or put it back if it was already picked.
#[no_mangle] pub extern "C" fn arm(slot: u32) { let g = &mut st().g; let i = slot as usize; if g.phase == Phase::Aim && g.swing.is_none() && i < g.bag.len() { g.armed = if g.armed == Some(i) { None } else { Some(i) }; } }
/// The colour of your own ball, 0 to 1 each.
#[no_mangle] pub extern "C" fn paint(r: f32, g: f32, b: f32) { st().g.paint = [r, g, b].map(|c| c.clamp(0.0, 1.0)); }
/// A new round starts with nothing in the bag.
#[no_mangle] pub extern "C" fn empty_bag() { let g = &mut st().g; g.bag.clear(); g.armed = None; }

/// Run the game for this many seconds and build the picture. Returns what happened, as the bits in ball.rs.
#[no_mangle] pub extern "C" fn frame(seconds: f32, aspect: f32) -> u32 {
    let s = st();
    let dt = seconds.clamp(0.0, 0.1);
    s.time += dt;
    if s.g.showcase { s.acc = 0.0; } else { s.acc += dt; }
    while s.acc >= ball::DT { s.acc -= ball::DT; s.g.tick(); }
    s.g.move_camera(dt, s.acc);
    let now = s.g.shown(s.acc);
    s.moving = render::moving(&s.g, s.time, now);
    let g = &s.g;
    // a tall phone screen needs a wider view up and down to see the same width
    let fov = (2.0 * (0.62 / aspect.max(0.2)).atan()).clamp(0.85, 1.2);
    let vp = mul(&perspective(fov, aspect, 0.2, 1800.0), &look_at(g.eye, g.at));
    let (r, u, f) = basis(g.eye, g.at);
    let t = (fov * 0.5).tan();
    let (r, u) = (r * (t * aspect), u * t);
    let p = g.course.pin + v3(0., 4.6, 0.);
    let to_clip = |p: V3| -> [f32; 4] { core::array::from_fn(|i| vp[i] * p.x + vp[4 + i] * p.y + vp[8 + i] * p.z + vp[12 + i]) };
    let clip = to_clip(p);
    let side = v3(-g.yaw.cos(), 0., g.yaw.sin());
    let ahead = v3(g.yaw.sin(), 0., g.yaw.cos());
    s.out[..16].copy_from_slice(&vp);
    s.out[16..56].copy_from_slice(&[
        g.eye.x, g.eye.y, g.eye.z, s.time, r.x, r.y, r.z, 0., u.x, u.y, u.z, 0., f.x, f.y, f.z, 0.,
        g.phase as u32 as f32, g.strokes as f32, g.hole as f32, g.club as f32, g.to_pin(), g.course.pin.y - g.ball.p.y, g.lie() as u32 as f32, g.range(),
        g.wind.dot(side), g.wind.dot(ahead), g.wind.len(), g.strike.0, g.strike.1, g.last, clip[0] / clip[3], clip[1] / clip[3], clip[3], g.overview as u32 as f32, g.course.pin.x, g.course.pin.z, g.ball.p.x, g.ball.p.y, g.ball.p.z, g.yaw,
    ]);
    let (x0, z0, x1, z1) = g.course.bounds();
    s.out[56..64].copy_from_slice(&[x0, z0, x1, z1, 0., 0., g.mark, 0.]);
    for (k, o) in g.others.iter().enumerate() { // name tags: x and y on screen, then 0 if it's behind you, then where on the map
        let (p, on) = o.map_or((V3::default(), 0.0), |o| (o.0, 1.0));
        let q = to_clip(p + v3(0., 0.9, 0.));
        s.out[64 + k * 6..70 + k * 6].copy_from_slice(&[q[0] / q[3], q[1] / q[3], if on > 0.0 { q[3] } else { 0.0 }, p.x, p.z, on]);
    }
    let size = if g.ball.cup { ball::RADIUS } else { render::ball_size((now - g.eye).len()) };
    let b = to_clip(now + v3(0., size, 0.));
    let l = render::sun(g.course.look);
    let slot = |i: usize| g.bag.get(i).map_or(0.0, |b| *b as u32 as f32 + 1.0);
    s.out[112..128].copy_from_slice(&s.light.0);
    s.out[128..150].copy_from_slice(&[b[0] / b[3], b[1] / b[3], b[3], g.pull, g.armed.map_or(-1.0, |i| i as f32), slot(0), slot(1), slot(2), s.light.1, s.light.2, l.x, l.y, l.z, now.x, now.y + size, now.z, size, (now - g.from).hlen(), g.swing.is_some() as u32 as f32, g.course.look as f32, g.ball.boost.map_or(0.0, |b| b as u32 as f32 + 1.0), 0.]);
    for k in 0..5 { let r = g.rings.get(k); s.out[150 + k * 4..154 + k * 4].copy_from_slice(&r.map_or([0.0; 4], |r| [r.on as u32 as f32, r.p.x, r.p.z, r.gives as u32 as f32])); }
    core::mem::take(&mut s.g.events)
}
#[no_mangle] pub extern "C" fn out_ptr() -> *const f32 { st().out.as_ptr() }
#[no_mangle] pub extern "C" fn props_ptr(which: u32) -> *const f32 { mesh(which).props.as_ptr() }
#[no_mangle] pub extern "C" fn props_len(which: u32) -> usize { mesh(which).props.len() }
#[no_mangle] pub extern "C" fn field_w() -> usize { st().field.w }
#[no_mangle] pub extern "C" fn field_h() -> usize { st().field.h }
#[no_mangle] pub extern "C" fn ground_ptr() -> *const f32 { st().field.ground.as_ptr() }
#[no_mangle] pub extern "C" fn light_ptr() -> *const u8 { st().field.light.as_ptr() }
#[no_mangle] pub extern "C" fn puffs_ptr() -> *const u8 { st().puffs.as_ptr() }
#[no_mangle] pub extern "C" fn map_ptr() -> *const u8 { st().map.2.as_ptr() }
#[no_mangle] pub extern "C" fn map_w() -> usize { st().map.0 }
#[no_mangle] pub extern "C" fn map_h() -> usize { st().map.1 }
#[no_mangle] pub extern "C" fn info_ptr() -> *const u8 { st().info.as_ptr() }
#[no_mangle] pub extern "C" fn info_len() -> usize { st().info.len() }
fn mesh(which: u32) -> &'static render::Mesh { if which == 0 { &st().world } else { &st().moving } }
#[no_mangle] pub extern "C" fn verts_ptr(which: u32) -> *const f32 { mesh(which).v.as_ptr() }
#[no_mangle] pub extern "C" fn verts_len(which: u32) -> usize { mesh(which).v.len() }
#[no_mangle] pub extern "C" fn index_ptr(which: u32) -> *const u32 { mesh(which).i.as_ptr() }
#[no_mangle] pub extern "C" fn index_len(which: u32) -> usize { mesh(which).i.len() }
