//! Checks every hole can be played, by having a simple bot play it.
use nimbus::ball::*;
use nimbus::course::*;
use nimbus::game::*;

/// Try many swings from here and keep the one that ends nearest the target.
fn best(g: &Game) -> (usize, f32, f32) {
    let t = g.target();
    let straight = (t.0 - g.ball.p.x).atan2(t.1 - g.ball.p.z);
    let on_green = g.lie() == Ground::Green;
    let mut top = (f32::MAX, (0, 0.0, 0.0));
    for club in if on_green { PUTTER..CLUBS.len() } else { 0..PUTTER } { for turn in -6..=6 { for power in 1..=25 {
        let yaw = straight + turn as f32 * if on_green { 0.035 } else { 0.03 };
        let mut b = g.ball;
        b.hit(club, yaw, power as f32 / 25.0, (0., 0.), lie(g.lie(), club), None);
        let mut end = 0;
        while b.moving { end = b.step(&g.course, g.wind); }
        let score = if end & HOLED != 0 { -1.0 } else if end & LOST != 0 { 1e6 } else { (b.p.x - t.0).hypot(b.p.z - t.1) };
        if score < top.0 { top = (score, (club, yaw, power as f32 / 25.0)); }
    } } }
    top.1
}

#[test] fn a_bot_can_finish_every_hole() {
    let next = std::sync::atomic::AtomicUsize::new(0);
    std::thread::scope(|s| for _ in 0..4 { s.spawn(|| loop {
        let i = next.fetch_add(1, std::sync::atomic::Ordering::Relaxed); if i >= HOLES.len() { break; }
        let mut g = Game::new(); g.load(i, 8);
        let mut log = vec![];
        while g.phase != Phase::Done {
            let (club, yaw, power) = best(&g);
            g.club = club; g.yaw = yaw; g.shoot(power);
            while matches!(g.phase, Phase::Moving | Phase::Lost) { g.tick(); }
            log.push(format!("{} {:.0}% -> {:.1}m left", CLUBS[club].name, power * 100.0, g.to_pin()));
        }
        println!("{} par {}: {} {:?}", i + 1, HOLES[i].par, g.strokes, log);
        assert!(g.strokes <= HOLES[i].par + 1, "hole {} took {}", i + 1, g.strokes);
    }); });
}
#[test] fn tees_pins_and_stops_are_on_land() {
    for i in 0..HOLES.len() {
        let c = Course::new(i);
        assert_eq!(c.ground(0., 0.), Ground::Fairway, "tee {}", i + 1);
        assert_eq!(c.ground(c.pin.x, c.pin.z), Ground::Green);
        assert!(c.edge(c.pin.x, c.pin.z) < -10.0);
        for v in c.hole.via { assert!(c.edge(v.0, v.1) < -5.0 && c.ground(v.0, v.1) != Ground::Water, "hole {} via {:?}", i + 1, v); }
        assert_eq!(c.trees.len() as u32, c.hole.trees, "hole {} trees", i + 1);
    }
}
#[test] fn clubs_get_shorter_and_a_lost_ball_costs_a_stroke() {
    let r = reaches(); println!("{r:?}");
    assert!(r[..PUTTER].windows(2).all(|w| w[0] > w[1] * 1.06));
    let mut g = Game::new();
    let tee = g.ball.p;
    g.club = 0; g.yaw = 1.6; g.shoot(1.0);
    while g.phase != Phase::Aim { g.tick(); }
    assert_eq!((g.strokes, g.ball.p), (2, tee));
}
#[test] fn wind_and_strike_bend_the_ball() {
    let c = Course::new(5);
    let land = |strike: (f32, f32), wind: f32| { let mut b = Ball::at(&c, 0., 0.); b.hit(2, 0.0, 1.0, strike, 1.0, None); while b.step(&c, nimbus::math::v3(wind, 0., 0.)) == 0 && b.p.y > -20.0 {} b.p.x };
    assert!(land((0.8, 0.), 0.0) > 5.0 && land((-0.8, 0.), 0.0) < -5.0 && land((0., 0.), 5.0) > 3.0);
}
#[test] fn meshes_are_sound() {
    for i in 0..HOLES.len() { let m = nimbus::render::world(&Course::new(i)); let n = (m.v.len() / 12) as u32; println!("{} verts {} tris", n, m.i.len() / 3); assert!(m.i.iter().all(|&k| k < n) && m.v.iter().all(|x| x.is_finite())); }
}
#[test] fn water_costs_a_stroke_and_puts_you_back() {
    let mut g = Game::new(); g.load(9, 1);
    let tee = g.ball.p;
    g.club = 6; g.yaw = 0.0; g.shoot(0.85);
    let mut seen = 0;
    while g.phase != Phase::Aim { g.tick(); seen |= g.events; }
    assert!(seen & WATER != 0 && seen & LOST != 0);
    assert_eq!((g.strokes, g.ball.p), (2, tee));
}
#[test] fn the_ground_is_smooth() { // no steps or cliffs to trip a rolling ball
    for i in 0..HOLES.len() { let c = Course::new(i); let (x0, z0, x1, z1) = c.bounds();
        for k in 0..20000 { let (x, z) = (x0 + (x1 - x0) * nimbus::math::hash(k, 1), z0 + (z1 - z0) * nimbus::math::hash(k, 2));
            if c.edge(x, z) < -0.5 { let n = c.normal(x, z); assert!(c.height(x, z) < c.top - 0.5); assert!(n.y > 0.72, "hole {} is too steep at {x:.0},{z:.0}: {:.2}", i + 1, n.y); } } }
}
/// What a new player does: take the club and direction offered, and stop the bar on the white mark.
#[test] fn following_the_white_mark_keeps_the_first_shot_safe() {
    let mut bad = vec![];
    for i in 0..HOLES.len() {
        let mut g = Game::new(); g.load(i, 8); g.wind = Default::default();
        let p = g.mark; g.shoot(p);
        while g.phase == Phase::Moving { g.tick(); }
        if g.phase == Phase::Lost { bad.push(format!("{} {} {:.0}% ended at {:.0},{:.0}", i + 1, CLUBS[g.club].name, p * 100., g.ball.p.x, g.ball.p.z)); }
    }
    assert!(bad.is_empty(), "{bad:#?}");
    // and carrying on that way finishes the hole
    for i in 0..HOLES.len() {
        let mut g = Game::new(); g.load(i, 8); g.wind = Default::default();
        while g.phase != Phase::Done { let p = g.mark; g.shoot(p); while matches!(g.phase, Phase::Moving | Phase::Lost) { g.tick(); } }
        println!("hole {} par {}: {}", i + 1, HOLES[i].par, g.strokes);
        assert!(g.strokes <= HOLES[i].par + 3, "hole {} took {}", i + 1, g.strokes);
    }
}
/// A good shot from the tee goes through the first ring, and the power-up works once.
#[test] fn rings_give_a_power_up_that_is_spent_on_the_next_shot() {
    let mut got = 0;
    for i in 0..HOLES.len() {
        let mut g = Game::new(); g.load(i, 8); g.wind = Default::default();
        assert!(g.rings.len() >= 2, "hole {} rings", i + 1);
        let p = g.mark; g.release(p); let mut seen = 0;
        while g.swing.is_some() || g.phase == Phase::Moving { g.tick(); seen |= g.events; }
        if seen & RING != 0 { got += 1; assert_eq!(g.bag.len(), g.rings.iter().filter(|r| !r.on).count()); }
    }
    println!("{got} of 27 first shots win a ring"); assert!(got > 8);
    for club in [0, 4, 7] {
        let (plain, rocket, glide) = (carry(club, None), carry(club, Some(Boost::Rocket)), carry(club, Some(Boost::Glide)));
        println!("{}: {plain:.0} m, Rocket {rocket:.0} m, Glide {glide:.0} m", CLUBS[club].name);
        assert!(rocket > plain * 1.12 && glide > plain * 1.04);
    }
    let mut g = Game::new(); g.load(10, 8); g.bag = vec![Boost::Rocket, Boost::Calm]; g.armed = Some(0); g.shoot(0.5);
    assert_eq!((g.ball.boost, g.bag.as_slice(), g.armed), (Some(Boost::Rocket), &[Boost::Calm][..], None));
}
/// On a straight part of the green, the suggested putt goes in.
#[test] fn the_suggested_putt_has_the_pace() {
    let (mut sunk, mut short) = (0, vec![]);
    for i in 0..HOLES.len() { for k in 0..8 {
        let mut g = Game::new(); g.load(i, 8); g.wind = Default::default(); let a = k as f32 * 0.785; let d = 1.0 + (k % 4) as f32 * 1.5;
        g.ball = Ball::at(&g.course, g.course.pin.x + a.cos() * d, g.course.pin.z + a.sin() * d);
        g.yaw = (g.course.pin.x - g.ball.p.x).atan2(g.course.pin.z - g.ball.p.z); g.set_club(PUTTER); g.shoot(g.mark);
        let (mut near, from) = (f32::MAX, g.ball.p); while g.phase == Phase::Moving { g.tick(); near = near.min(d - (g.ball.p - from).hlen()); }
        if g.phase == Phase::Done { sunk += 1 } else if near > 0.0 { short.push((i + 1, k, near)); }
    } }
    println!("{sunk} of 216 go straight in; short: {short:?}"); assert!(short.is_empty() && sunk > 80);
}
#[test] fn the_shot_clock_costs_strokes_up_to_the_limit() {
    let mut g = Game::new();
    g.load(0, 1); g.limit = 6;
    let (club, yaw) = (g.club, g.yaw);
    for n in 1..6 { g.time_up(); assert_eq!((g.strokes, g.phase, g.club, g.yaw), (n, Phase::Aim, club, yaw)); }
    g.release(0.5); g.time_up(); assert_eq!(g.strokes, 5, "too late to run out once you have let go");
    while g.phase != Phase::Done { g.tick(); }
    assert_eq!(g.strokes, 6);
    g.load(1, 1); assert_eq!(g.limit, MAX_STROKES);
}
#[test] fn every_kind_of_wind_turns_up() { // the host tries seeds until one fits, so none may be rare
    for (low, high) in [(0.0, 1.0), (1.0, 2.5), (2.5, 4.0), (4.0, 9.0)] { assert!((0..1000).filter(|&s| (low..high).contains(&wind(s * 7919).len())).count() > 50); }
}
/// Roll at the hole at this speed, this far off its middle. Gives where the ball ended up, and what happened.
fn roll_at(speed: f32, off: f32, putt: bool) -> (Ball, u32, Course) {
    let c = Course::new(0); let mut b = Ball::at(&c, c.pin.x + off, c.pin.z - 0.4);
    b.v.z = speed; b.rolling = true; b.moving = true; b.putt = putt;
    let mut ev = 0; while b.moving { ev |= b.step(&c, Default::default()); }
    (b, ev, c)
}
#[test] fn a_gentle_putt_drops_and_a_hard_one_skips_over() {
    for speed in [1.0, 1.5, 2.0, 2.5] {
        let (b, ev, c) = roll_at(speed, 0.0, true); assert!(ev & HOLED != 0 && ev & LIP == 0, "{speed} m/s should drop");
        assert!((b.p.y - (c.pin.y - DEPTH)).abs() < 1e-3 && (b.p - c.pin).hlen() <= CUP - RADIUS + 1e-3, "it lies on the bottom, inside the walls");
    }
    for speed in [4.0, 6.0, 9.0] { let (b, ev, c) = roll_at(speed, 0.0, true); assert!(ev & HOLED == 0 && ev & LIP != 0 && (b.p - c.pin).hlen() > 2.0, "{speed} m/s should run on"); }
    // off to one side there is less hole to fall into, so it has to be slower
    let most = |off: f32| (4..50).map(|k| k as f32 * 0.1).filter(|&s| roll_at(s, off, true).1 & HOLED != 0).fold(0.0, f32::max);
    println!("fastest that drops: middle {:.1}, 8 cm off {:.1}, 14 cm off {:.1}", most(0.0), most(0.08), most(0.14)); assert!(most(0.0) > most(0.14) && most(0.14) > 0.5);
    assert!(roll_at(5.0, 0.0, false).1 & HOLED != 0, "a chip hits the flagstick and drops");
}
#[test] fn a_ball_can_drop_straight_in_from_the_air() {
    for down in [3.0, 12.0, 30.0] { let c = Course::new(0); let mut b = Ball::at(&c, c.pin.x + 0.05, c.pin.z); b.p.y += 2.0; b.v.y = -down; b.moving = true;
        let mut ev = 0; while b.moving { ev |= b.step(&c, Default::default()); } assert!(ev & HOLED != 0, "{down} m/s"); }
}
