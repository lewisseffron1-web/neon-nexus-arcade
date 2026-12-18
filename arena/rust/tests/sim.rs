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
fn wind_charge_pops_pearl_and_launches_owner() {
    let mut g = Game::new(9); g.start(MODE_FREE, 1); settle(&mut g);
    let base = g.players[0].pos + v3(0.0, 6.0, 0.0);
    let pearl = Proj { kind: PEARL, pos: base, prev: base, vel: v3(0.0, 0.2, 0.0), owner: 0, age: 5, left_owner: true, alive: true };
    let from = base + v3(0.0, 0.0, -4.0);
    let wind = Proj { kind: WIND, pos: from, prev: from, vel: v3(0.0, 0.0, 1.5), owner: 0, age: 5, left_owner: true, alive: true };
    g.projs.push(pearl); g.projs.push(wind);
    let mut popped = false;
    for _ in 0..6 {
        g.step();
        if g.events.chunks(6).any(|e| e[0] == EV_PEARL) { popped = true; }
        g.events.clear();
        if popped { break; }
    }
    assert!(popped, "the wind charge should pop the pearl");
    assert!(g.projs.is_empty());
    let p = &g.players[0];
    println!("owner at {:?} vel {:?} (pearl was at {:?})", p.pos, p.vel, base);
    assert!((p.pos.y - base.y).abs() < 1.5, "owner arrives where the pearl was");
    assert!(p.vel.y > 0.6, "and the burst throws them up");
}

#[test]
fn projectile_paths() {
    // wind charges fly dead straight, pearls drop
    let mut g = Game::new(3); g.start(MODE_FREE, 1); settle(&mut g);
    let at = g.players[0].pos + v3(0.0, 20.0, 0.0);
    g.projs.push(Proj { kind: WIND, pos: at, prev: at, vel: v3(0.0, 0.0, 1.5), owner: 9, age: 5, left_owner: true, alive: true });
    g.projs.push(Proj { kind: PEARL, pos: at + v3(2.0, 0.0, 0.0), prev: at, vel: v3(0.0, 0.0, 1.5), owner: 9, age: 5, left_owner: true, alive: true });
    for _ in 0..8 { g.step(); }
    let w = g.projs.iter().find(|p| p.kind == WIND).unwrap(); let pe = g.projs.iter().find(|p| p.kind == PEARL).unwrap();
    assert!((w.pos.y - at.y).abs() < 1e-4 && (w.vel.len() - 1.5).abs() < 1e-4);
    assert!(pe.pos.y < at.y - 0.5);
}

#[test]
fn dummies_and_layout() {
    let mut g = Game::new(5); g.dummies = 3; g.start(MODE_DUMMY, 1);
    assert_eq!(g.players.len(), 4);
    let xs: Vec<f32> = g.players[1..].iter().map(|p| p.pos.x).collect();
    assert!(xs[0] != xs[1] && xs[1] != xs[2]);
    // saved layout: mace in slot 8
    let dens = mace_kit()[2].pack()[1]; g.layout[8] = (MACE, dens); g.start(MODE_MACE_BOT, 1);
    assert_eq!(g.players[0].inv[8].id, MACE);
    assert_eq!(g.players[0].inv[8].ench[WIND_BURST], 1);
    assert_eq!(g.players[0].inv.iter().filter(|s| s.id == MACE).count(), 2);
}

#[test]
fn elytra_on_and_off_midair() {
    let mut g = Game::new(4); g.start(MODE_FREE, 1); settle(&mut g);
    let wings = (0..41).find(|&k| g.players[0].inv[k].id == WINGS).unwrap();
    g.players[0].inv.swap(3, wings); g.players[0].sel = 3;
    g.players[0].pos.y += 30.0; g.players[0].vel.y = 0.3; // going UP still lets you open them
    let use_ = |g: &mut Game, on: bool| { g.players[0].input.use_held = on; g.step(); };
    use_(&mut g, true); for _ in 0..8 { use_(&mut g, true); } // held: swaps once only
    assert_eq!(g.players[0].inv[ARMOR + 1].id, WINGS);
    use_(&mut g, false);
    g.players[0].input.jump = true; g.step(); g.players[0].input.jump = false;
    assert!(g.players[0].gliding, "jump in the air opens the wings");
    g.players[0].pitch = 0.3; for _ in 0..20 { g.step(); }
    assert!(g.players[0].vel.hlen() > 0.3);
    use_(&mut g, true); // chestplate back on mid-air
    assert!(!g.players[0].gliding && g.players[0].inv[ARMOR + 1].id == CHESTPLATE);
    use_(&mut g, false); for _ in 0..15 { g.step(); }
    assert!(g.players[0].fall > 1.5, "falling again, ready to smash: {}", g.players[0].fall);
}

#[test]
fn potion_thrown_straight_up_never_goes_backwards() {
    let mut g = Game::new(6); g.start(MODE_FREE, 1); settle(&mut g);
    let p = &mut g.players[0]; p.pitch = -1.5705; p.yaw = 0.0;
    let si = (0..41).find(|&k| p.inv[k].id == STRENGTH).unwrap(); p.inv.swap(0, si); p.sel = 0;
    p.input.use_held = true; g.step(); g.players[0].input.use_held = false;
    let pr = g.projs.iter().find(|q| q.kind == STRENGTH).expect("thrown");
    println!("potion vel {:?}", pr.vel);
    assert!(pr.vel.y > 0.4 && pr.vel.z > -0.05, "goes up, not backwards");
}
