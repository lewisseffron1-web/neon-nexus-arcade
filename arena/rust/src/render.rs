//! Builds everything that moves each frame (players, items, projectiles, particles, the first-person hand)
//! plus the camera matrices.
use crate::game::*;
use crate::items::*;
use crate::math::*;
use crate::mesh::*;
use crate::tex::*;

pub struct View {
    pub mesh: Mesh,
    pub hand_start: usize,
    pub mats: [f32; 48],
    pub labels: Vec<f32>,
    pub fov_mul: f32,
    pub bob: bool,
    pub screen_shake: bool,
    pub view_mode: u32, // 0 first person, 1 behind, 2 in front, 3 replay camera circling you
    pub orbit: (f32, f32, f32), // replay camera yaw, pitch, distance
    pub pano: Option<f32>, // title screen: a camera in the middle of the map slowly turning (yaw)
    pub fog: f32,
    pub masks: Vec<Mask>,
}

impl View {
    pub fn new(atlas: &[u8]) -> View {
        let masks = (0..N_ITEMS as u32).map(|id| tile_mask(atlas, 16 + id)).collect();
        View { mesh: Mesh::default(), hand_start: 0, mats: [0.0; 48], labels: vec![], fov_mul: 1.0, bob: true, screen_shake: true, view_mode: 0, orbit: (0.6, 0.35, 6.0), pano: None, fog: 64.0, masks }
    }
}

/// Vertex alpha above 2 tells the shader to draw the enchantment glint.
fn glint(s: &Stack) -> f32 { if !s.is_empty() && s.ench.iter().any(|&e| e > 0) { 3.0 } else { 1.0 } }

fn held_item(m: &mut Mesh, xf: &Xf, center: V3, size: f32, s: &Stack, masks: &[Mask]) {
    let id = (s.id as usize).min(masks.len() - 1);
    icon_solid(m, xf, center, size, 16 + s.id as u32, &masks[id], (1.0, 1.0, 1.0, glint(s)));
}

fn ilerp(a: V3, b: V3, t: f32) -> V3 { a.lerp(b, t) }

pub fn frame(g: &Game, v: &mut View, alpha: f32, aspect: f32, fov_deg: f32) {
    v.mesh.v.clear(); v.labels.clear();
    let me = &g.players[0];
    let pos = ilerp(me.prev, me.pos, alpha);
    let yaw = lerp_angle(me.prev_yaw, me.yaw, alpha);
    let pitch = me.prev_pitch + (me.pitch - me.prev_pitch) * alpha;
    let mut eye = pos + v3(0.0, if me.sneaking { SNEAK_EYE } else { EYE }, 0.0);
    let look = look_dir(yaw, pitch);
    // walking bob
    let walk = me.prev_walk + (me.walk - me.prev_walk) * alpha;
    let speed = (me.walk - me.prev_walk).min(0.35) / 0.35;
    if v.bob && v.view_mode == 0 && me.on_ground {
        let ph = walk * core::f32::consts::PI * 1.25;
        eye += right_h(yaw) * (ph.sin() * 0.04 * speed);
        eye.y += -(ph.cos().abs()) * 0.05 * speed;
    }
    // field of view widens with sprint and speed
    let mut want = 1.0;
    if me.sprinting { want *= 1.12; }
    if me.fx.speed.0 > 0 { want *= 1.0 + 0.05 * me.fx.speed.0 as f32; }
    if me.gliding { want *= 1.08; }
    v.fov_mul += (want - v.fov_mul) * 0.12;
    let fov = (fov_deg * v.fov_mul).to_radians().min(2.6);

    let mut cam = eye; let mut target = eye + look;
    if v.view_mode == 3 {
        let d = look_dir(v.orbit.0, v.orbit.1);
        let dist = g.world.raycast(eye, -d, v.orbit.2).map(|h| (h.0 - 0.2).max(0.5)).unwrap_or(v.orbit.2);
        cam = eye - d * dist; target = eye;
    } else if v.view_mode == 1 || v.view_mode == 2 {
        let dir = if v.view_mode == 1 { -look } else { look };
        let dist = g.world.raycast(eye, dir, 4.0).map(|h| (h.0 - 0.2).max(0.3)).unwrap_or(4.0);
        cam = eye + dir * dist; target = eye;
    }
    if let Some(yaw) = v.pano {
        let (cx, cz) = (crate::world::WX as f32 / 2.0, crate::world::WZ as f32 / 2.0);
        cam = v3(cx, g.world.ground_at(cx, crate::world::WY as f32, cz) + 1.8, cz);
        target = cam + look_dir(yaw, -0.1 + (yaw * 0.7).sin() * 0.04);
    }
    // camera tilt when hurt (stronger shake for bigger hits)
    let mut up = v3(0.0, 1.0, 0.0);
    if me.hurt > 0 && v.screen_shake {
        let t = (me.hurt as f32 - alpha) / 10.0;
        let intensity = 0.14 + (me.last_dmg / 20.0).min(0.5) * 0.12;
        let roll = (t * core::f32::consts::PI).sin() * intensity;
        let fwd = (target - cam).norm(); let right = fwd.cross(up).norm();
        up = up * roll.cos() + right * roll.sin();
        // slight downward pitch on big hits
        let pitch_kick = t * (1.0 - t) * 0.08 * (me.last_dmg / 10.0).min(1.0);
        cam.y -= pitch_kick; target.y -= pitch_kick;
    }
    let proj = perspective(fov, aspect, 0.05, 220.0);
    let view = look_at(cam, target, up);
    let vp = mul(&proj, &view);
    v.mats[..16].copy_from_slice(&vp);
    let hand = perspective(70f32.to_radians(), aspect, 0.01, 10.0);
    v.mats[16..32].copy_from_slice(&hand);
    v.mats[32] = cam.x; v.mats[33] = cam.y; v.mats[34] = cam.z; v.mats[35] = v.fog;
    let fwd = (target - cam).norm(); let cam_right = fwd.cross(v3(0.0, 1.0, 0.0)).norm(); let cam_up = cam_right.cross(fwd).norm();

    // players
    for (i, p) in g.players.iter().enumerate() {
        if !p.alive { continue; }
        if v.pano.is_some() || (i == 0 && v.view_mode == 0) { continue; }
        draw_player(&mut v.mesh, p, alpha, &v.masks);
        if i != 0 {
            let at = ilerp(p.prev, p.pos, alpha) + v3(0.0, 2.15, 0.0);
            v.labels.extend_from_slice(&[at.x, at.y, at.z, p.health, p.absorption, p.pops as f32, if p.dummy { 1.0 } else { 0.0 }, p.count(TOTEM) as f32, p.team as f32, i as f32]);
        }
    }
    // projectiles: shown as their item icon, facing the camera
    for pr in &g.projs {
        let at = ilerp(pr.prev, pr.pos, alpha);
        v.mesh.billboard(at, cam_right, cam_up, 0.22, 16 + pr.kind as u32, (1.0, 1.0, 1.0, 1.0));
    }
    // particles
    for pa in &g.parts {
        let at = ilerp(pa.prev, pa.pos, alpha);
        let life = (pa.life / pa.max).clamp(0.0, 1.0);
        let size = if pa.tile == T_RING { pa.size * (1.0 + (1.0 - life) * 2.5) } else { pa.size };
        v.mesh.billboard(at, cam_right, cam_up, size, pa.tile, (pa.col.0, pa.col.1, pa.col.2, life.min(0.9) + 0.1));
    }
    // the block you're looking at: thin dark outline, plus cracks while you break it
    if v.view_mode != 3 && v.pano.is_none() && me.alive {
        if let Some((_, pt, n)) = g.world.raycast(eye, look, BLOCK_REACH) {
            let c = ((pt.x - n.x * 0.01).floor(), (pt.y - n.y * 0.01).floor(), (pt.z - n.z * 0.01).floor());
            block_outline(&mut v.mesh, v3(c.0, c.1, c.2));
            if me.dig == Some((c.0 as i32, c.1 as i32, c.2 as i32)) {
                let b = g.world.get(c.0 as i32, c.1 as i32, c.2 as i32);
                let stage = (me.dig_t * 10 / crate::world::hardness(b, me.held().id == AXE).max(1)).min(9);
                let xf = Xf { origin: v3(c.0 - 0.002, c.1 - 0.002, c.2 - 0.002), rot: M3::ident(), scale: 1.004 };
                cuboid(&mut v.mesh, &xf, V3::default(), v3(1.0, 1.0, 1.0), [T_CRACK + stage; 6], (1.0, 1.0, 1.0), 1.0);
            }
        }
    }
    v.hand_start = v.mesh.count();
    if v.view_mode == 0 && me.alive && v.pano.is_none() { draw_hand(&mut v.mesh, me, alpha, &v.masks); }
}

/// Twelve thin dark bars along the edges of the block at `at`.
fn block_outline(m: &mut Mesh, at: V3) {
    let (e, w) = (0.002, 0.005);
    let xf = Xf { origin: at, rot: M3::ident(), scale: 1.0 };
    for a in 0..3 { for (i, j) in [(0.0, 0.0), (0.0, 1.0), (1.0, 0.0), (1.0, 1.0)] {
        // the bar runs along axis a; i and j pick which edge on the other two axes
        let mut lo = [0.0f32; 3]; let mut hi = [0.0f32; 3];
        let (b, c) = ((a + 1) % 3, (a + 2) % 3);
        lo[a] = -e; hi[a] = 1.0 + e;
        lo[b] = i - e - w * (1.0 - i); hi[b] = i + e + w * i;
        lo[c] = j - e - w * (1.0 - j); hi[c] = j + e + w * j;
        cuboid(m, &xf, v3(lo[0], lo[1], lo[2]), v3(hi[0], hi[1], hi[2]), [T_WHITE; 6], (0.0, 0.0, 0.0), 1.0);
    }}
}

fn tint_of(p: &Player, base: (f32, f32, f32)) -> (f32, f32, f32) { if p.hurt > 0 { (base.0, base.1 * 0.45, base.2 * 0.45) } else { base } }

pub fn draw_player(m: &mut Mesh, p: &Player, alpha: f32, masks: &[Mask]) {
    let pos = p.prev.lerp(p.pos, alpha);
    let body_yaw = lerp_angle(p.prev_body_yaw, p.body_yaw, alpha);
    let yaw = lerp_angle(p.prev_yaw, p.yaw, alpha);
    let pitch = p.prev_pitch + (p.pitch - p.prev_pitch) * alpha;
    let walk = p.prev_walk + (p.walk - p.prev_walk) * alpha;
    let amt = ((p.walk - p.prev_walk) * 4.0).min(1.0);
    let swing_leg = (walk * 2.6).sin() * 0.9 * amt;
    let s = 1.8 / 32.0;
    let body = Xf { origin: pos, rot: M3::rot_y(body_yaw), scale: s };
    let w = (1.0, 1.0, 1.0);
    let skin = tint_of(p, w);
    // your own skin has its colours painted in; the shared one is white and takes the team colour
    let shirt = if p.custom_skin { skin } else { tint_of(p, p.color) };
    let o = if p.custom_skin { SKIN_OFF } else { 0 };
    let sneak = if p.sneaking { 0.45 } else { 0.0 };
    let glide = p.gliding;
    let torso = body.child(v3(0.0, 12.0, 0.0), if glide { M3::rot_x(1.35) } else { M3::rot_x(sneak) });
    // legs
    for side in [-1.0f32, 1.0] {
        let a = if glide { 0.0 } else { swing_leg * side };
        let leg = body.child(v3(2.0 * side, 12.0, if p.sneaking { 3.0 } else { 0.0 }), if glide { M3::rot_x(1.35) } else { M3::rot_x(a) });
        let leg = if glide { torso.child(v3(2.0 * side, 0.0, 0.0), M3::ident()) } else { leg };
        cuboid(m, &leg, v3(-2.0, -12.0, -2.0), v3(2.0, 0.0, 2.0), [T_PANTS + o, T_SHOES + o, T_PANTS + o, T_PANTS + o, T_PANTS + o, T_PANTS + o], skin, 1.0);
        if !p.inv[ARMOR + 2].is_empty() { cuboid(m, &leg, v3(-2.4, -9.0, -2.4), v3(2.4, 0.4, 2.4), [T_LEGGINGS; 6], tint_of(p, w), glint(&p.inv[ARMOR + 2])); }
        if !p.inv[ARMOR + 3].is_empty() { cuboid(m, &leg, v3(-2.6, -12.3, -2.6), v3(2.6, -7.0, 2.6), [T_BOOTS; 6], tint_of(p, (0.9, 0.9, 0.95)), glint(&p.inv[ARMOR + 3])); }
    }
    // torso
    cuboid(m, &torso, v3(-4.0, 0.0, -2.0), v3(4.0, 12.0, 2.0), [T_SHIRT + o; 6], shirt, 1.0);
    let chest = p.inv[ARMOR + 1];
    if !chest.is_empty() && chest.id == CHESTPLATE { cuboid(m, &torso, v3(-4.5, -0.3, -2.5), v3(4.5, 12.4, 2.5), [T_ARMOR; 6], tint_of(p, w), glint(&chest)); }
    if chest.id == WINGS {
        let spread = if glide { 1.15 } else { 0.25 };
        for side in [-1.0f32, 1.0] {
            let wing = torso.child(v3(1.5 * side, 11.5, -2.4), M3::rot_z(-spread * side).mul(&M3::rot_x(if glide { 0.2 } else { 0.3 })));
            cuboid(m, &wing, v3(if side < 0.0 { -10.0 } else { 0.0 }, -20.0, -0.5), v3(if side < 0.0 { 0.0 } else { 10.0 }, 0.0, 0.5), [T_WINGS; 6], (0.95, 0.95, 1.0), glint(&chest));
        }
    }
    // arms
    let swing_t = if p.swing > 0 { 1.0 - (p.swing as f32 - alpha).max(0.0) / 6.0 } else { 0.0 };
    for side in [-1.0f32, 1.0] {
        let mut a = if glide { 0.0 } else { -swing_leg * side * 0.8 };
        let mut roll = 0.0;
        if side < 0.0 {
            if p.swing > 0 { a = -(swing_t * core::f32::consts::PI).sin() * 1.9 - 0.35; roll = (swing_t * core::f32::consts::PI).sin() * 0.4; }
            else if p.using { a = -1.1; }
            else if !p.held().is_empty() { a = a * 0.5 - 0.3; }
        }
        // shield up: that arm comes across the chest
        let shield_side = if p.held().id == SHIELD { -1.0 } else { 1.0 };
        if p.blocking && side == shield_side && p.swing == 0 { a = -0.95; roll = 0.45 * side; }
        let arm = torso.child(v3(6.0 * side, 10.0, 0.0), M3::rot_x(a).mul(&M3::rot_z(roll + 0.05 * side)));
        cuboid(m, &arm, v3(-2.0, -12.0, -2.0), v3(2.0, 2.0, 2.0), [T_SHIRT + o, T_SKIN + o, T_SLEEVE + o, T_SLEEVE + o, T_SLEEVE + o, T_SLEEVE + o], skin, 1.0);
        if chest.id == CHESTPLATE { cuboid(m, &arm, v3(-2.5, -4.0, -2.5), v3(2.5, 2.5, 2.5), [T_ARMOR; 6], tint_of(p, w), glint(&chest)); }
        let item = if side < 0.0 { p.held() } else { p.inv[OFFHAND] };
        if !item.is_empty() { held_item(m, &arm, v3(0.0, -11.0, 5.0), 11.0, &item, masks); }
    }
    // head
    let head = torso.child(v3(0.0, 12.0, 0.0), M3::rot_y(wrap_angle(yaw - body_yaw)).mul(&M3::rot_x(if glide { -1.0 } else { pitch - sneak })));
    cuboid(m, &head, v3(-4.0, 0.0, -4.0), v3(4.0, 8.0, 4.0), [T_HAIR + o, T_SKIN + o, T_HEAD_SIDE + o, T_HEAD_SIDE + o, T_FACE + o, T_HEAD_BACK + o], skin, 1.0);
    if !p.inv[ARMOR].is_empty() { cuboid(m, &head, v3(-4.6, 2.2, -4.6), v3(4.6, 8.7, 4.6), [T_HELM_SIDE, T_HELM_SIDE, T_HELM_SIDE, T_HELM_SIDE, T_HELM_FRONT, T_HELM_SIDE], tint_of(p, w), glint(&p.inv[ARMOR])); }
}

/// First-person arm and held item, in camera space.
fn draw_hand(m: &mut Mesh, p: &Player, alpha: f32, masks: &[Mask]) {
    let swing_t = if p.swing > 0 { 1.0 - (p.swing as f32 - alpha).max(0.0) / 6.0 } else { 0.0 };
    let sw = (swing_t * core::f32::consts::PI).sin();
    let sw2 = (swing_t.sqrt() * core::f32::consts::PI).sin();
    let walk = p.prev_walk + (p.walk - p.prev_walk) * alpha;
    let amt = ((p.walk - p.prev_walk) * 3.0).min(1.0);
    let bob = v3((walk * 4.0).sin() * 0.014 * amt, -(walk * 8.0).sin().abs() * 0.014 * amt, 0.0);
    // only food bobs at the mouth; a raised shield or a loading crossbow keeps the main hand still
    let eat = if p.using && matches!(p.held().id, APPLE | STEAK) { let t = p.use_ticks as f32 + alpha; v3(-0.18, 0.12 + (t * 0.8).sin().abs() * 0.025, 0.12) } else { V3::default() };
    let base = v3(0.36, -0.42, -0.62) + bob + eat + v3(-sw2 * 0.22, sw * 0.16 - sw2 * 0.06, -sw * 0.18);
    let rot = M3::rot_y(-0.35 - sw * 0.75).mul(&M3::rot_x(-1.35 + sw * 0.85)).mul(&M3::rot_z(-0.1 - sw2 * 0.15));
    let arm = Xf { origin: base, rot, scale: 1.0 / 26.0 };
    let skin = tint_of(p, (1.0, 1.0, 1.0));
    let o = if p.custom_skin { SKIN_OFF } else { 0 };
    let held = p.held();
    cuboid(m, &arm, v3(-2.0, -12.0, -2.0), v3(2.0, 2.0, 2.0), [T_SHIRT + o, T_SKIN + o, T_SLEEVE + o, T_SLEEVE + o, T_SLEEVE + o, T_SLEEVE + o], skin, 1.0);
    if p.inv[ARMOR + 1].id == CHESTPLATE { cuboid(m, &arm, v3(-2.5, -4.0, -2.5), v3(2.5, 2.5, 2.5), [T_ARMOR; 6], skin, glint(&p.inv[ARMOR + 1])); }
    if !held.is_empty() {
        let item = Xf { origin: base + v3(-0.04, 0.12, -0.12), rot: M3::rot_y(-1.25 - sw * 0.5).mul(&M3::rot_z(0.15 + sw2 * 0.1)), scale: 1.0 };
        held_item(m, &item, V3::default(), 0.3, &held, masks);
    }
    let off = p.inv[OFFHAND];
    if !off.is_empty() {
        let up = p.blocking && off.id == SHIELD;
        let item = if up { Xf { origin: v3(-0.24, -0.3, -0.55) + bob, rot: M3::rot_y(1.45), scale: 1.0 } }
            else { Xf { origin: v3(-0.44, -0.4, -0.78) + bob, rot: M3::rot_y(1.2).mul(&M3::rot_z(-0.1)), scale: 1.0 } };
        held_item(m, &item, V3::default(), 0.2, &off, masks);
    }
}
