use arena::game::*;
use arena::items::*;
use arena::math::*;

fn settle(g: &mut Game) { for _ in 0..40 { g.step(); } }

#[test]
fn movement_and_mechanics() {
    let mut g = Game::new(7);
    g.start(MODE_FREE, 1);
    settle(&mut g);
    let p0 = g.players[0].pos;
    println!("standing at {:?} on_ground={}", p0, g.players[0].on_ground);
    assert!(g.players[0].on_ground);
    // jump height
    let y0 = g.players[0].pos.y; let mut top = y0;
    g.players[0].input.jump = true; g.step(); g.players[0].input.jump = false;
    for _ in 0..20 { g.step(); top = top.max(g.players[0].pos.y); }
    println!("jump height {:.3}", top - y0);
    // sprint speed
    g.players[0].input = Input { fwd: 1.0, sprint: true, ..Default::default() };
    for _ in 0..30 { g.step(); }
    let a = g.players[0].pos; for _ in 0..10 { g.step(); } let b = g.players[0].pos;
    println!("sprint speed {:.2} blocks/s", (b - a).hlen() * 2.0);
    g.players[0].input = Input { fwd: 1.0, ..Default::default() };
    for _ in 0..30 { g.step(); }
    let a = g.players[0].pos; for _ in 0..10 { g.step(); } let b = g.players[0].pos;
    println!("walk speed {:.2} blocks/s", (b - a).hlen() * 2.0);
    g.players[0].input = Input::default();
    settle(&mut g);
    // wind charge at the feet
    g.players[0].pitch = 1.5705; g.players[0].sel = 3; g.players[0].input.use_held = true;
    let y0 = g.players[0].pos.y; let mut top = y0;
    g.step(); g.players[0].input.use_held = false;
    for _ in 0..40 { g.step(); top = top.max(g.players[0].pos.y); }
    println!("wind charge jump height {:.2}", top - y0);
    settle(&mut g);
}

#[test]
fn wind_burst_heights() {
    for lvl in 1..=3u8 {
        let mut g = Game::new(7); g.start(MODE_FREE, 1); settle(&mut g);
        let y0 = g.players[0].pos.y;
        g.players[0].vel.y = [0.0, 1.22, 1.52, 1.78][lvl as usize]; g.players[0].on_ground = false;
        let mut top = y0; for _ in 0..60 { g.step(); top = top.max(g.players[0].pos.y); }
        println!("wind burst {} height {:.2}", lvl, top - y0);
    }
}

#[test]
fn smash_damage_and_totems() {
    let mut g = Game::new(7); g.start(MODE_MACE_BOT, 1);
    for _ in 0..65 { g.step(); }
    // put both players face to face, attacker falling from 7 blocks with the density mace
    let mut target = g.players[1].clone(); target.bot = None; target.pos = v3(24.0, 9.0, 24.0); target.prev = target.pos;
    g.players[1] = target;
    for (fall, slot) in [(7.0f32, 2usize), (7.0, 1), (12.0, 1)] {
        g.players[1].pos = v3(24.0, 9.0, 24.0); g.players[1].prev = g.players[1].pos; g.players[1].vel = V3::default(); g.players[1].health = 20.0; g.players[1].absorption = 0.0; g.players[1].invul = 0; g.players[1].inv = mace_kit();
        let a = &mut g.players[0];
        a.pos = v3(24.0, 10.5, 22.2); a.prev = a.pos; a.yaw = 0.0; a.pitch = 0.95; a.sel = slot; a.fall = fall; a.on_ground = false; a.vel = v3(0.0, -0.5, 0.0); a.since_swing = 100;
        let t = g.aim_target(0);
        a_attack(&mut g);
        let p1 = &g.players[1];
        println!("fall {fall} slot {slot} target {:?}: health {:.1} absorption {:.1} pops {} attacker vy {:.2}", t, p1.health, p1.absorption, p1.pops, g.players[0].vel.y);
    }
}

fn a_attack(g: &mut Game) { g.players[0].want_attack = true; g.players[0].input = Input::default(); g.step(); }

#[test]
fn bot_fights() {
    let mut g = Game::new(9); g.start(MODE_MACE_BOT, 2);
    let mut events = 0;
    for _ in 0..20 * 60 { g.step(); events += g.events.len() / 6; g.events.clear(); }
    println!("after a minute vs hard bot: score {:?} player hp {:.1} pops {} bot pops {} events {}", g.score, g.players[0].health, g.players[0].pops, g.players[1].pops, events);
}

#[test]
fn wind_charge_straight_down() {
    let mut g = Game::new(5); g.start(MODE_FREE, 1); settle(&mut g);
    g.players[0].pitch = 1.5705; g.players[0].sel = 3;
    for t in 0..6 {
        g.players[0].input.use_held = t < 3;
        g.step();
        let pr: Vec<String> = g.projs.iter().map(|p| format!("{:.2},{:.2},{:.2} v{:.2},{:.2},{:.2}", p.pos.x, p.pos.y, p.pos.z, p.vel.x, p.vel.y, p.vel.z)).collect();
        println!("tick {t}: player {:.2},{:.2},{:.2} projs {:?} events {:?}", g.players[0].pos.x, g.players[0].pos.y, g.players[0].pos.z, pr, g.events.chunks(6).map(|c| c.to_vec()).collect::<Vec<_>>());
        g.events.clear();
    }
}

#[test]
fn wind_charge_pushes_pearl_midair() {
    let mut g = Game::new(9); g.start(MODE_FREE, 1); settle(&mut g);
    let base = g.players[0].pos + v3(0.0, 6.0, 0.0);
    let pearl = Proj { kind: PEARL, pos: base, prev: base, vel: v3(0.0, 0.2, 0.0), owner: 0, age: 5, left_owner: true, alive: true };
    let from = base + v3(0.0, 0.0, -4.0);
    let wind = Proj { kind: WIND, pos: from, prev: from, vel: v3(0.0, 0.0, 1.5), owner: 0, age: 5, left_owner: true, alive: true };
    g.projs.push(pearl); g.projs.push(wind);
    let mut burst = false;
    for _ in 0..6 {
        g.step();
        for e in g.events.chunks(6) { if e[0] == EV_WIND { burst = true; println!("burst at {:?}, pearl started at {:?}", &e[1..4], base); } }
        g.events.clear();
        if burst { break; }
    }
    assert!(burst, "the wind charge should burst next to the pearl");
    let p = g.projs.iter().find(|p| p.kind == PEARL).expect("pearl still flying");
    println!("pearl velocity after the burst {:?}", p.vel);
    assert!(p.vel.z > 0.5, "the pearl should be knocked along the wind charge's path");
    assert!(g.projs.iter().all(|p| p.kind != WIND));
}
