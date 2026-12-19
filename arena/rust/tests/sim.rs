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

#[test]
fn hunger_and_saturation() {
    let mut g = Game::new(8); g.start(MODE_FREE, 1); settle(&mut g);
    let p = &mut g.players[0];
    assert_eq!((p.food, p.sat), (20.0, 5.0));
    // exhaustion uses saturation first, then food
    p.exh = 4.0; g.step(); assert_eq!((g.players[0].food, g.players[0].sat), (20.0, 4.0));
    g.players[0].sat = 0.0; g.players[0].exh = 4.0; g.step(); assert_eq!(g.players[0].food, 19.0);
    // full food + saturation heals fast and spends it
    g.players[0].food = 20.0; g.players[0].sat = 6.0; g.players[0].health = 10.0;
    for _ in 0..10 { g.step(); }
    assert!(g.players[0].health >= 10.9 && g.players[0].exh > 5.0);
    // too hungry to sprint
    g.players[0].food = 6.0; g.players[0].input.fwd = 1.0; g.players[0].input.sprint = true; g.step();
    assert!(!g.players[0].sprinting);
    // steak: +8 food, +12.8 saturation (capped at food)
    let k = (0..41).find(|&k| g.players[0].inv[k].id == STEAK).unwrap(); g.players[0].inv.swap(0, k); g.players[0].sel = 0;
    g.players[0].input = Default::default(); g.players[0].input.use_held = true;
    for _ in 0..33 { g.step(); }
    assert_eq!(g.players[0].food, 14.0); assert!(g.players[0].sat <= 14.0 && g.players[0].sat > 10.0);
}

#[test]
fn every_map_spawns_on_ground() {
    for m in 0..4 {
        let mut g = Game::new(3); g.world = arena::world::World::new(m, 3); g.start(MODE_MACE_BOT, 1);
        for _ in 0..40 { g.step(); }
        for p in &g.players { assert!(p.on_ground && p.pos.y > 5.0, "map {m} player at {:?}", p.pos); }
    }
}

#[test]
fn online_two_games_talk() {
    let (mut a, mut b) = (Game::new(1), Game::new(2));
    a.start(MODE_ONLINE, 1); b.start(MODE_ONLINE, 1);
    for _ in 0..70 { a.step(); b.step(); }
    let sync = |from: &mut Game, to: &mut Game| {
        let mut v = vec![]; from.net_mine(&mut v); let ev: Vec<f32> = from.net_events.drain(..).collect(); to.net_state(&v, 1);
        for m in ev.chunks(8) { match m[0] as u32 { 1 => to.net_hit(m[1], m[2] as u8, v3(m[3], 0.0, m[4]), m[5] as u32 & 1 != 0, m[5] as u32 & 2 != 0, m[6] as u8 == AXE), 2 => to.net_throw(m[1] as u8, v3(m[2], m[3], m[4]), v3(m[5], m[6], m[7]), 1), 3 => to.net_died(1), 4 => to.net_block(m[1], m[2], m[3], m[4]), _ => {} } }
    };
    // b walks up to a's spot; a sees b arrive
    let at = a.players[0].pos + v3(0.0, 0.0, 1.5); b.players[0].pos = at; b.players[0].yaw = core::f32::consts::PI;
    for _ in 0..5 { sync(&mut b, &mut a); a.step(); b.step(); }
    assert!((a.players[1].pos - at).len() < 1.0, "puppet followed: {:?}", a.players[1].pos);
    // a hits b: b's own game takes the damage
    a.players[0].yaw = 0.0; a.players[0].pitch = 0.2; a.players[0].sel = 0; a.players[0].since_swing = 100; a.players[0].want_attack = true; a.step();
    let hp = b.players[0].health; sync(&mut a, &mut b); assert!(b.players[0].health < hp, "hit arrived");
    assert!(a.players[1].health > 0.0); // a never changes b's health itself
}

#[test]
fn replay_keeps_ten_seconds() {
    let mut g = Game::new(2); g.start(MODE_FREE, 1);
    for _ in 0..300 { g.step(); }
    assert_eq!(g.rec.len(), REPLAY_TICKS);
}

#[test]
fn hard_bot_does_elytra_dive() {
    let mut g = Game::new(11); g.world = arena::world::World::new(arena::world::MAP_FLAT, 11); g.start(MODE_MACE_BOT, 2);
    for _ in 0..70 { g.step(); }
    let (mut glided, mut wings_off_midair) = (false, false);
    for _ in 0..900 {
        g.players[0].pos = v3(24.5, 9.0, 8.0); g.players[0].vel = V3::default(); // you stand far away
        g.step();
        let b = &g.players[1];
        if b.gliding { glided = true; }
        if glided && !b.gliding && !b.on_ground && b.inv[ARMOR + 1].id == CHESTPLATE { wings_off_midair = true; }
        if wings_off_midair { break; }
    }
    assert!(glided && wings_off_midair, "glided {glided}, took wings off mid-air {wings_off_midair}");
}

/// Two players face to face on flat ground, bots off: 0 at z 22, 1 at z 24.4 facing 0.
fn duel(mode: u32) -> Game {
    let mut g = Game::new(3); g.world = arena::world::World::new(arena::world::MAP_FLAT, 3); g.start(mode, 1);
    for _ in 0..70 { g.step(); }
    for p in g.players.iter_mut() { p.bot = None; p.input = Input::default(); }
    g.players[0].pos = v3(24.5, 9.0, 22.0); g.players[0].yaw = 0.0; g.players[0].pitch = 0.25;
    g.players[1].pos = v3(24.5, 9.0, 24.4); g.players[1].yaw = core::f32::consts::PI;
    for p in g.players.iter_mut() { p.prev = p.pos; p.vel = V3::default(); }
    settle(&mut g); g
}

#[test]
fn shield_blocks_and_axe_knocks_it_down() {
    let mut g = duel(MODE_SWORD_BOT);
    assert_eq!(g.players[1].inv[OFFHAND].id, SHIELD);
    g.players[1].input.use_held = true; for _ in 0..6 { g.step(); }
    assert!(g.players[1].blocking, "shield up after 5 ticks");
    let hp = g.players[1].health;
    g.players[0].sel = 0; g.players[0].since_swing = 100; a_attack(&mut g);
    assert_eq!(g.players[1].health, hp, "sword hit blocked");
    g.players[1].input.use_held = true;
    g.players[0].sel = 1; g.players[0].since_swing = 100; g.players[0].want_attack = true; g.step(); // axe
    assert!(!g.players[1].blocking && g.players[1].shield_cd > 90, "axe disables the shield");
    for _ in 0..12 { g.step(); }
    assert!(!g.players[1].blocking, "stays down while disabled");
    // hit from behind goes through
    let mut g = duel(MODE_SWORD_BOT);
    g.players[1].yaw = 0.0; g.players[1].input.use_held = true; for _ in 0..6 { g.step(); }
    let hp = g.players[1].health; g.players[0].sel = 0; g.players[0].since_swing = 100; a_attack(&mut g);
    assert!(g.players[1].health < hp, "shield doesn't cover your back");
}

#[test]
fn crossbow_loads_then_fires() {
    let mut g = duel(MODE_SWORD_BOT);
    let arrows = g.players[0].count(ARROW);
    g.players[0].sel = 8; g.players[0].pitch = 0.0; g.players[0].input.use_held = true;
    for _ in 0..26 { g.step(); }
    assert!(g.players[0].loaded && g.players[0].count(ARROW) == arrows - 1, "loaded with one arrow");
    g.players[0].input.use_held = false; g.step();
    let hp = g.players[1].health + g.players[1].absorption;
    g.players[0].input.use_held = true; g.step(); g.players[0].input.use_held = false;
    for _ in 0..5 { g.step(); }
    assert!(!g.players[0].loaded);
    assert!(g.players[1].health + g.players[1].absorption < hp, "arrow hit for {}", hp - g.players[1].health);
}

#[test]
fn multishot_fires_three_and_quick_charge_loads_fast() {
    let mut g = duel(MODE_SWORD_BOT);
    let arrows = g.players[0].count(ARROW);
    g.players[0].sel = 8; g.players[0].pitch = 0.0; g.players[0].input.use_held = true;
    for _ in 0..11 { g.step(); }
    assert!(g.players[0].loaded, "Quick Charge III loads in 10 ticks");
    g.players[0].input.use_held = false; g.step();
    g.events.clear();
    g.players[0].input.use_held = true; g.step();
    let shot = g.events.chunks(6).filter(|e| e[0] == EV_THROW && e[4] == ARROW as f32).count();
    assert_eq!(shot, 3, "three arrows");
    assert_eq!(g.players[0].count(ARROW), arrows - 1, "only one arrow used");
}

#[test]
fn water_saves_a_fall_and_webs_hold_you() {
    // fall from 20 blocks onto water placed at the landing spot
    let mut g = duel(MODE_SWORD_BOT);
    g.world.place(24, 9, 22, arena::world::WATER);
    let p = &mut g.players[0]; p.pos = v3(24.5, 29.0, 22.5); p.prev = p.pos; p.vel = V3::default(); p.on_ground = false;
    let hp = g.players[0].health;
    for _ in 0..60 { g.step(); }
    assert_eq!(g.players[0].health, hp, "no fall damage into water");
    // placing water with the bucket, looking down
    let mut g = duel(MODE_SWORD_BOT);
    g.players[0].sel = 6; g.players[0].pitch = 1.5; g.players[0].input.use_held = true; g.step(); g.players[0].input.use_held = false;
    assert_eq!(g.players[0].inv[6].id, BUCKET, "bucket emptied");
    g.step(); g.players[0].input.use_held = true; g.step(); g.players[0].input.use_held = false;
    assert_eq!(g.players[0].inv[6].id, WATER_BUCKET, "picked the water back up");
    // a web: you hardly move through it, and the next round clears it
    let mut g = duel(MODE_SWORD_BOT);
    g.players[0].sel = 7; g.players[0].pitch = 1.0; g.players[0].input.use_held = true; g.step(); g.players[0].input.use_held = false;
    assert!(g.world.b != g.world.base, "web placed");
    let (x, z) = (24, 22);
    g.world.place(x, 9, z, arena::world::WEB);
    g.players[0].input = Input { fwd: 1.0, ..Default::default() };
    let a = g.players[0].pos; for _ in 0..20 { g.step(); } let moved = (g.players[0].pos - a).hlen();
    assert!(moved < 1.2, "web slows you: moved {moved}");
    g.reset_round(); assert!(g.world.b == g.world.base, "round reset clears placed blocks");
}

#[test]
fn two_v_two_needs_a_whole_team_down() {
    let mut g = Game::new(5); g.start(MODE_2V2, 1);
    assert_eq!(g.players.len(), 4);
    assert_eq!((g.players[1].team, g.players[2].team, g.players[3].team), (0, 1, 1));
    for _ in 0..70 { g.step(); }
    g.players[2].health = 0.5; g.players[2].inv = [Stack::default(); SLOTS];
    let hurt = g.hurt(2, 5.0, Kind::Fall, None, 0); assert!(hurt.is_some());
    assert_eq!(g.state, 1, "one enemy down, round goes on");
    g.players[3].health = 0.5; g.players[3].inv = [Stack::default(); SLOTS]; g.hurt(3, 5.0, Kind::Fall, None, 0);
    assert_eq!((g.state, g.score[0]), (2, 1), "both enemies down: your team wins");
    // your ally fights the enemies; nobody can hurt their own team
    let mut g = Game::new(6); g.start(MODE_2V2, 2);
    for _ in 0..600 { g.step(); g.players[0].pos = v3(24.5, 30.0, 10.0); g.players[0].vel = V3::default(); g.players[0].health = 20.0; }
    assert!(g.players[1].stats.hits > 0, "ally landed hits");
    let mut g = duel(MODE_2V2); g.players[1].team = 0;
    let hp = g.players[1].health; g.players[0].sel = 0; g.players[0].since_swing = 100; a_attack(&mut g);
    assert_eq!(g.players[1].health, hp, "no friendly fire");
}

#[test]
fn free_for_all_last_one_standing() {
    let mut g = Game::new(8); g.start(MODE_FFA, 1);
    assert_eq!(g.players.len(), 5);
    for _ in 0..70 { g.step(); }
    for k in 1..4 { g.players[k].inv = [Stack::default(); SLOTS]; g.players[k].health = 0.5; g.hurt(k, 5.0, Kind::Fall, None, 0); assert_eq!(g.state, 1); }
    g.players[4].inv = [Stack::default(); SLOTS]; g.players[4].health = 0.5; g.hurt(4, 5.0, Kind::Fall, None, 0);
    assert_eq!((g.state, g.score[0]), (2, 1), "last one standing wins");
    // bots really do fight each other
    let mut g = Game::new(9); g.start(MODE_FFA, 2);
    for _ in 0..800 { g.step(); g.players[0].pos = v3(24.5, 30.0, 24.5); g.players[0].vel = V3::default(); g.players[0].health = 20.0; }
    let hits: u32 = g.players[1..].iter().map(|p| p.stats.hits).sum();
    assert!(hits > 0, "bots hit each other");
}

#[test]
fn killer_is_remembered_for_the_kill_cam() {
    let mut g = duel(MODE_SWORD_BOT);
    g.players[0].inv = [Stack::default(); SLOTS]; g.players[0].health = 1.0;
    g.players[1].sel = 0; g.players[1].since_swing = 100; g.players[1].pitch = 0.25; g.players[1].want_attack = true; g.step();
    assert_eq!((g.state, g.last_killer), (2, 1));
}

#[test]
fn spectator_follows_both_fighters() {
    let mut a = Game::new(1); a.start(MODE_ONLINE, 1);
    let mut w = Game::new(3); w.start(MODE_SPECTATE, 1);
    assert!(!w.players[0].alive && w.players[1].puppet && w.players[2].puppet);
    for _ in 0..70 { a.step(); w.step(); }
    a.players[0].pos = v3(20.0, 9.0, 20.0);
    let mut v = vec![]; a.net_mine(&mut v); w.net_state(&v, 1);
    for _ in 0..5 { w.step(); }
    assert!((w.players[1].pos - v3(20.0, 9.0, 20.0)).len() < 1.0);
    assert!((w.players[0].pos - w.players[1].pos).len() < 1.0, "camera follows fighter 1");
    w.net_died(2); assert_eq!((w.state, w.score[0]), (2, 1), "seat 1 died, seat 0 wins");
}

#[test]
fn break_and_place_blocks() {
    use arena::world::*;
    // hold attack looking straight down: the grass under you breaks after its hardness, not before
    let mut g = duel(MODE_SWORD_BOT);
    g.players[0].sel = 0; g.players[0].pitch = 1.5;
    let p = g.players[0].pos; let (x, y, z) = (p.x.floor() as i32, p.y.floor() as i32 - 1, p.z.floor() as i32);
    let b = g.world.get(x, y, z); assert!(b != AIR, "standing on a block");
    g.players[0].input = Input { attack_held: true, ..Default::default() };
    for _ in 0..hardness(b, false) - 1 { g.step(); }
    assert_eq!(g.world.get(x, y, z), b, "not broken yet");
    g.step();
    assert_eq!(g.world.get(x, y, z), AIR, "broken");
    assert!(g.events.chunks(6).any(|e| e[0] == EV_DIG && e[5] == 1.0), "break event");
    // planks: can't go inside yourself, but go on the block in front, and hold to keep placing
    let mut g = duel(MODE_SWORD_BOT);
    let k = (0..36).find(|&k| g.players[0].inv[k].id == PLANKS_ITEM).expect("planks in the kit");
    g.players[0].inv.swap(0, k); g.players[0].sel = 0;
    let n = g.players[0].inv[0].count;
    g.players[0].pitch = 1.5; g.players[0].input = Input { use_held: true, ..Default::default() }; g.step();
    assert_eq!(g.players[0].inv[0].count, n, "no block placed where you stand");
    g.players[0].input = Input::default(); g.step();
    g.players[0].yaw = 1.5708; g.players[0].pitch = 0.6; g.players[0].input = Input { use_held: true, ..Default::default() };
    for _ in 0..12 { g.step(); }
    let used = n - g.players[0].inv[0].count;
    assert!(used >= 2, "holding right-click keeps placing: {used}");
    assert!(g.world.b.iter().filter(|&&v| v == PLANKS).count() > g.world.base.iter().filter(|&&v| v == PLANKS).count(), "planks in the world");
    g.reset_round(); assert!(g.world.b == g.world.base, "round reset puts the map back");
    // an axe chops wood faster
    assert!(hardness(PLANKS, true) < hardness(PLANKS, false));
}

/// Bots fight a player who strafes side to side. Returns (swings, hits, average distance of hits).
fn bot_accuracy(level: u32) -> (u32, u32, f32) {
    let mut g = Game::new(7); g.world = arena::world::World::new(arena::world::MAP_FLAT, 7); g.start(MODE_SWORD_BOT, level);
    for _ in 0..70 { g.step(); }
    g.players[0].bot = None;
    let (mut swings, mut hits, mut dist) = (0, 0, 0.0);
    for t in 0..2400u32 {
        let p = &mut g.players[0];
        p.health = 20.0; p.food = 20.0;
        let to = g.players[1].pos - g.players[0].pos;
        let p = &mut g.players[0];
        p.yaw = to.x.atan2(to.z);
        p.input = Input { strafe: if (t / 15) % 2 == 0 { 1.0 } else { -1.0 }, fwd: if to.hlen() > 3.0 { 1.0 } else { -0.5 }, ..Default::default() };
        let before = g.players[1].since_swing;
        g.step();
        if g.players[1].since_swing < before { swings += 1; }
        for e in g.events.chunks(6) { if e[0] == EV_HIT && e[5] == 0.0 { hits += 1; dist += (g.players[1].pos - g.players[0].pos).hlen(); } }
        g.events.clear();
        g.players[1].health = 20.0;
    }
    (swings, hits, dist / hits.max(1) as f32)
}

#[test]
fn bots_miss_some_swings() {
    for level in 0..3 {
        let (s, h, d) = bot_accuracy(level);
        let rate = h as f32 / s.max(1) as f32;
        println!("level {level}: {s} swings, {h} hits ({:.0}%), avg hit distance {d:.2}", rate * 100.0);
        assert!(rate > 0.3 && rate < 0.82, "level {level} lands {:.0}% of swings", rate * 100.0);
        assert!(d < 2.7, "level {level} hits from {d:.2} blocks on average: always at max reach");
    }
}

#[test]
fn water_flows_and_dries_up() {
    use arena::world::*;
    let mut w = World::new(MAP_FLAT, 3);
    let (x, y, z) = (24, 9, 24);
    for dx in -9..=9 { for dz in -9..=9 { w.set(x + dx, y, z + dz, AIR); } } // clear tall grass
    assert!(w.place(x, y, z, WATER));
    for _ in 0..20 { w.flow(); }
    // spreads 7 blocks along the ground, thinner each block, and no further
    for d in 1..=7 { assert_eq!((w.get(x + d, y, z), w.level(x + d, y, z)), (WATER, d as u8), "{d} blocks out"); }
    assert_eq!(w.get(x + 8, y, z), AIR, "stops after 7");
    assert!(w.water_h(x, y, z).unwrap() > w.water_h(x + 5, y, z).unwrap(), "surface slopes down");
    assert!(!w.flow(), "settled");
    // falls straight down off a ledge and spreads again at the bottom
    let mut w2 = World::new(MAP_FLAT, 3);
    for k in 0..4 { w2.set(x, y + k, z, PLANKS); } // a 4-block pillar
    assert!(w2.place(x, y + 4, z, WATER));
    for _ in 0..30 { w2.flow(); }
    assert_eq!((w2.get(x + 1, y + 3, z), w2.level(x + 1, y + 3, z)), (WATER, 8), "falling beside the pillar");
    assert_eq!(w2.get(x + 1, y, z), WATER, "reached the ground");
    assert_eq!((w2.get(x + 2, y, z), w2.level(x + 2, y, z)), (WATER, 1), "spreads out at the bottom");
    // take the source away: all the flowing water dries up
    w.place(x, y, z, AIR);
    for _ in 0..20 { w.flow(); }
    assert!(!w.b.contains(&WATER), "dried up");
}
