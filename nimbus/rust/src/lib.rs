//! Nimbus Nine: golf on floating islands, written in Rust for the browser.
//! The browser shell (nimbus/web/nimbus.js) calls these functions and reads the buffers they point to.
#![allow(static_mut_refs)]
pub mod ball;
pub mod course;
pub mod game;
pub mod math;
pub mod render;

use course::HOLES;
use game::*;
use math::*;

struct State { g: Game, world: render::Mesh, moving: render::Mesh, acc: f32, time: f32, out: [f32; 64], info: String }
static mut S: Option<State> = None;
fn st() -> &'static mut State { unsafe { S.as_mut().expect("init first") } }

#[no_mangle] pub extern "C" fn init(seed: i32) {
    let list = |f: fn(&course::Hole) -> String| HOLES.iter().map(f).collect::<Vec<_>>().join(",");
    let info = format!("{{\"holes\":[{}],\"clubs\":[{}]}}", list(|h| format!("{{\"name\":\"{}\",\"tip\":\"{}\",\"par\":{}}}", h.name, h.tip, h.par)),
        ball::CLUBS.iter().map(|c| format!("\"{}\"", c.name)).collect::<Vec<_>>().join(","));
    let g = Game::new(seed);
    let world = render::world(&g.course);
    unsafe { S = Some(State { g, world, moving: render::Mesh::default(), acc: 0.0, time: 0.0, out: [0.0; 64], info }); }
}
#[no_mangle] pub extern "C" fn load_hole(i: u32) { let s = st(); s.g.load(i as usize); s.world = render::world(&s.g.course); s.acc = 0.0; }
#[no_mangle] pub extern "C" fn turn(by: f32) { let g = &mut st().g; if g.phase == Phase::Aim { g.yaw += by; g.overview = false; } }
#[no_mangle] pub extern "C" fn set_club(i: u32) { let g = &mut st().g; if g.phase == Phase::Aim { g.club = (i as usize).min(ball::PUTTER); } }
#[no_mangle] pub extern "C" fn set_strike(x: f32, y: f32) { let g = &mut st().g; let k = x.hypot(y).max(1.0); if g.phase == Phase::Aim { g.strike = (x / k, y / k); } }
#[no_mangle] pub extern "C" fn overview(on: u32) { let g = &mut st().g; g.overview = on != 0 && g.phase == Phase::Aim; }
#[no_mangle] pub extern "C" fn shoot(power: f32) { st().g.shoot(power); }

/// Run the game for this many seconds and build the picture. Returns what happened, as the bits in ball.rs.
#[no_mangle] pub extern "C" fn frame(seconds: f32, aspect: f32, aiming: u32) -> u32 {
    let s = st();
    let dt = seconds.clamp(0.0, 0.1);
    s.acc += dt; s.time += dt;
    while s.acc >= ball::DT { s.acc -= ball::DT; s.g.tick(); }
    s.g.move_camera(dt);
    s.moving = render::moving(&s.g, s.time, aiming != 0);
    let g = &s.g;
    // a tall phone screen needs a wider view up and down to see the same width
    let fov = (2.0 * (0.62 / aspect.max(0.2)).atan()).clamp(0.85, 1.25);
    let vp = mul(&perspective(fov, aspect, 0.15, 1500.0), &look_at(g.eye, g.at));
    let (r, u, f) = basis(g.eye, g.at);
    let t = (fov * 0.5).tan();
    let (r, u) = (r * (t * aspect), u * t);
    let p = g.course.pin + v3(0., 4.6, 0.);
    let clip: [f32; 4] = core::array::from_fn(|i| vp[i] * p.x + vp[4 + i] * p.y + vp[8 + i] * p.z + vp[12 + i]);
    let side = v3(-g.yaw.cos(), 0., g.yaw.sin());
    let ahead = v3(g.yaw.sin(), 0., g.yaw.cos());
    let lie = ball::lie(g.lie(), g.club);
    s.out[..16].copy_from_slice(&vp);
    s.out[16..56].copy_from_slice(&[
        g.eye.x, g.eye.y, g.eye.z, s.time, r.x, r.y, r.z, 0., u.x, u.y, u.z, 0., f.x, f.y, f.z, 0.,
        g.phase as u32 as f32, g.strokes as f32, g.hole as f32, g.club as f32, g.to_pin(), g.course.pin.y - g.ball.p.y, g.lie() as u32 as f32, g.reach[g.club] * lie,
        g.wind.dot(side), g.wind.dot(ahead), g.wind.len(), g.strike.0, g.strike.1, g.last, clip[0] / clip[3], clip[1] / clip[3], clip[3], g.overview as u32 as f32, g.course.pin.x, g.course.pin.z, 0., 0., 0., 0.,
    ]);
    core::mem::take(&mut s.g.events)
}
#[no_mangle] pub extern "C" fn out_ptr() -> *const f32 { st().out.as_ptr() }
#[no_mangle] pub extern "C" fn info_ptr() -> *const u8 { st().info.as_ptr() }
#[no_mangle] pub extern "C" fn info_len() -> usize { st().info.len() }
fn mesh(which: u32) -> &'static render::Mesh { if which == 0 { &st().world } else { &st().moving } }
#[no_mangle] pub extern "C" fn verts_ptr(which: u32) -> *const f32 { mesh(which).v.as_ptr() }
#[no_mangle] pub extern "C" fn verts_len(which: u32) -> usize { mesh(which).v.len() }
#[no_mangle] pub extern "C" fn index_ptr(which: u32) -> *const u32 { mesh(which).i.as_ptr() }
#[no_mangle] pub extern "C" fn index_len(which: u32) -> usize { mesh(which).i.len() }
