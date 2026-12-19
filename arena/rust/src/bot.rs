//! The practice dummy and the fighting bot.
use crate::game::*;
use crate::items::*;
use crate::math::*;

#[derive(Clone, Default)]
pub struct Bot {
    pub level: u32,
    strafe: f32, strafe_t: u32, wtap: u32, state: u32, state_t: u32, refill_t: u32,
    jit: (f32, f32), last_combo: u32, potion_done: bool, fight_t: u32, stuck_t: u32,
    /// how close this bot waits to get before its next swing (picked fresh after each swing)
    reach: f32,
}

const S_FIGHT: u32 = 0;
const S_ORB: u32 = 1;
const S_RISE: u32 = 2;
const S_EAT: u32 = 3;
const S_PEARL: u32 = 4;
const S_POTION: u32 = 5;
const S_GLIDE: u32 = 6; // wind-charge up, wings on, glide over, wings off, smash
const S_CATCH: u32 = 7; // throw a pearl up and pop it with a wind charge to escape

impl Bot {
    pub fn new(level: u32) -> Bot { Bot { level, strafe: 1.0, ..Default::default() } }
    pub fn reset(&mut self) { let l = self.level; *self = Bot::new(l); }
}

fn hotbar_find(p: &Player, id: u8) -> Option<usize> { (0..9).find(|&k| p.inv[k].id == id && !p.inv[k].is_empty()) }

fn turn_to(p: &mut Player, yaw: f32, pitch: f32, speed: f32) {
    let dy = wrap_angle(yaw - p.yaw);
    p.yaw = wrap_angle(p.yaw + clamp(dy, -speed, speed));
    let dp = pitch - p.pitch;
    p.pitch = clamp(p.pitch + clamp(dp, -speed, speed), -1.55, 1.55);
}

pub fn think(g: &mut Game, i: usize) {
    let tick = g.tick;
    // the nearest player on another team
    let me = &g.players[i];
    let target = (0..g.players.len()).filter(|&j| j != i && g.players[j].alive && g.players[j].team != me.team)
        .min_by(|&a, &b| (g.players[a].pos - me.pos).len().total_cmp(&(g.players[b].pos - me.pos).len()));
    let state = g.state;
    let dummy_moves = g.dummy_moves;
    let r1 = g.rng.f(); let r2 = g.rng.f(); let r3 = g.rng.f();
    let aimed = g.aim_target(i).map(|t| t.0);
    // where this bot's own pearl will be in two ticks (for pearl catches)
    let my_pearl = g.projs.iter().find(|q| q.owner == i && q.kind == PEARL && q.alive).map(|q| q.pos + q.vel * 2.0);
    let mut equip_ev = false;
    let Some(t) = target else { g.players[i].input = Input::default(); return; };
    let tp = g.players[t].clone();
    let p = &mut g.players[i];
    let mut bot = p.bot.take().unwrap_or_default();
    let mut inp = Input::default();
    let level = bot.level.min(2) as usize;
    let lead = if level == 0 { 0.0 } else { 2.0 };
    let aim_at = tp.pos + tp.vel * lead + v3(0.0, 1.2, 0.0);
    let to = aim_at - p.eye();
    let hd = v3(tp.pos.x - p.pos.x, 0.0, tp.pos.z - p.pos.z).len();
    let want_yaw = to.x.atan2(to.z);
    let want_pitch = (-to.y).atan2(to.hlen().max(0.01));
    let turn = [0.14, 0.28, 0.5][level];
    // aim wobble: bigger than a player's hitbox at fighting range, so bots miss some swings
    let jitter = [0.3, 0.24, 0.19][level];
    if tick % 6 == 0 { bot.jit = ((r1 - 0.5) * jitter * 2.0, (r2 - 0.5) * jitter * 2.0); }

    if p.dummy {
        // practice dummy: faces you, and can strafe from side to side
        turn_to(p, want_yaw, want_pitch.min(0.4), 0.2);
        if dummy_moves { inp.strafe = if (tick / 30) % 2 == 0 { 1.0 } else { -1.0 }; if tick % 50 == 0 { inp.jump = true; } }
        p.input = inp; p.bot = Some(bot); return;
    }
    if state != 1 { turn_to(p, want_yaw, want_pitch, turn); p.input = inp; p.bot = Some(bot); return; }
    bot.fight_t += 1;

    // put a new totem in the off hand after a pop
    if p.inv[OFFHAND].is_empty() {
        if bot.refill_t == 0 { bot.refill_t = [45, 22, 9][level]; }
        bot.refill_t -= 1;
        if bot.refill_t == 0 { if let Some(k) = (0..CRAFT).find(|&k| k != OFFHAND && p.inv[k].id == TOTEM) { p.inv[OFFHAND] = p.inv[k]; p.inv[k] = Stack::default(); } }
    }
    let mace_kit = hotbar_find(p, MACE).is_some();
    let sword = hotbar_find(p, SWORD).unwrap_or(0);
    let hp = p.health + p.absorption;

    // pick a plan
    if bot.state == S_FIGHT {
        if !bot.potion_done && bot.fight_t > 3 { bot.potion_done = true; if hotbar_find(p, STRENGTH).is_some() && level > 0 { bot.state = S_POTION; bot.state_t = 0; } }
        else if hp < 9.0 && (hd > 5.0 || r3 < 0.03) && hotbar_find(p, APPLE).is_some() && level > 0 { bot.state = S_EAT; bot.state_t = 0; }
        else if p.food <= 14.0 && hd > 6.0 && (0..CRAFT).any(|k| p.inv[k].id == STEAK) { bot.state = S_EAT; bot.state_t = 0; }
        else if level == 2 && hp < 8.0 && hd < 4.0 && p.on_ground && p.cd_pearl == 0 && p.cd_wind == 0 && hotbar_find(p, PEARL).is_some() && hotbar_find(p, WIND).is_some() && r3 < 0.08 { bot.state = S_CATCH; bot.state_t = 0; }
        else if mace_kit && level > 0 && hd > 12.0 && p.on_ground && p.cd_wind == 0 && hotbar_find(p, WIND).is_some() && (0..CRAFT).any(|k| p.inv[k].id == WINGS) && r3 < [0.0, 0.02, 0.06][level] { bot.state = S_GLIDE; bot.state_t = 0; }
        else if hd > 13.0 && p.cd_pearl == 0 && hotbar_find(p, PEARL).is_some() && level > 0 && p.on_ground { bot.state = S_PEARL; bot.state_t = 0; }
        else if mace_kit && p.on_ground && p.cd_wind == 0 && hd < 4.6 && hd > 1.2 && hotbar_find(p, WIND).is_some() && r3 < [0.015, 0.045, 0.08][level] { bot.state = S_ORB; bot.state_t = 0; }
    }
    bot.state_t += 1;
    // swing when roughly facing them (the wobble decides if it lands), not only on a sure hit
    let near = wrap_angle(want_yaw - p.yaw).abs() < 0.4 && (want_pitch - p.pitch).abs() < 0.6;
    if bot.reach == 0.0 { bot.reach = [2.0, 2.2, 2.4][level] + r1 * [0.8, 0.8, 0.7][level]; }
    let mut aim_yaw = want_yaw + bot.jit.0; let mut aim_pitch = want_pitch + bot.jit.1;

    match bot.state {
        S_POTION => {
            if let Some(k) = hotbar_find(p, STRENGTH) { p.sel = k; }
            aim_pitch = 1.5;
            if p.pitch > 1.3 { inp.use_held = true; }
            if bot.state_t > 14 { bot.state = S_FIGHT; p.sel = sword; }
        }
        S_EAT => {
            // low health: golden apple; just hungry: steak (moved to the hotbar if it's in the backpack)
            let want = if hp < 9.0 { APPLE } else { STEAK };
            if hotbar_find(p, want).is_none() { if let Some(k) = (9..CRAFT).find(|&k| p.inv[k].id == want) { let s = p.sel; p.inv.swap(s, k); } }
            if let Some(k) = hotbar_find(p, want) { p.sel = k; inp.use_held = true; } else { bot.state = S_FIGHT; }
            inp.fwd = -1.0; inp.strafe = bot.strafe;
            if bot.state_t > 36 || (hd < 3.0 && hp > 6.0) { bot.state = S_FIGHT; p.sel = sword; }
        }
        S_PEARL => {
            if let Some(k) = hotbar_find(p, PEARL) { p.sel = k; }
            aim_pitch = want_pitch - (hd * 0.018).min(0.5);
            if bot.state_t > 4 && wrap_angle(aim_yaw - p.yaw).abs() < 0.1 { inp.use_held = true; }
            if bot.state_t > 7 { bot.state = S_FIGHT; p.sel = sword; }
        }
        S_CATCH => {
            // pearl straight up and away, then a wind charge into it: pop, land up there, get thrown higher
            if bot.state_t < 6 {
                if let Some(k) = hotbar_find(p, PEARL) { p.sel = k; }
                aim_yaw = want_yaw + core::f32::consts::PI; aim_pitch = -1.25;
                if bot.state_t >= 4 && p.pitch < -1.1 && my_pearl.is_none() { inp.use_held = true; }
            } else if let Some(at) = my_pearl {
                if let Some(k) = hotbar_find(p, WIND) { p.sel = k; }
                let d = at - p.eye();
                aim_yaw = d.x.atan2(d.z); aim_pitch = (-d.y).atan2(d.hlen().max(0.01));
                if bot.state_t >= 8 { inp.use_held = true; }
            }
            if bot.state_t > 18 { bot.state = S_FIGHT; p.sel = sword; }
        }
        S_GLIDE => {
            let wings_on = p.inv[ARMOR + 1].id == WINGS;
            let swap_chest = |p: &mut Player, want: u8| if let Some(k) = (0..CRAFT).find(|&k| p.inv[k].id == want) { let w = p.inv[k]; p.inv[k] = p.inv[ARMOR + 1]; p.inv[ARMOR + 1] = w; true } else { false };
            if p.on_ground && !wings_on {
                // 1: wind charge at the feet
                if let Some(k) = hotbar_find(p, WIND) { p.sel = k; }
                aim_pitch = 1.52;
                if p.pitch > 1.35 { inp.use_held = true; }
                if bot.state_t > 20 { bot.state = S_FIGHT; }
            } else if !p.on_ground && !wings_on && !p.gliding && p.fall < 0.1 && p.vel.y > 0.0 {
                // 2: rising: wings on
                if swap_chest(p, WINGS) { equip_ev = true; }
            } else if wings_on && !p.gliding {
                // 3: jump in the air to open them
                inp.jump = bot.state_t % 2 == 0;
                if p.on_ground { swap_chest(p, CHESTPLATE); equip_ev = true; bot.state = S_FIGHT; }
            } else if p.gliding {
                // 4: fly at a point above the target, rocket when slow
                let over = tp.pos + v3(0.0, 7.0, 0.0) - p.eye();
                aim_yaw = over.x.atan2(over.z); aim_pitch = ((-over.y).atan2(over.hlen().max(0.01))).clamp(-0.5, 0.5);
                if p.vel.len() < 0.9 && p.rocket == 0 { if let Some(k) = (0..CRAFT).find(|&k| p.inv[k].id == ROCKET) { p.inv[k].take_one(); p.rocket = 22; } }
                if hd < 3.0 && p.pos.y > tp.pos.y + 3.0 {
                    // 5: wings off right above them, mace out, smash on the way down
                    swap_chest(p, CHESTPLATE); equip_ev = true; p.gliding = false;
                    bot.state = S_RISE; bot.state_t = 0;
                }
                if bot.state_t > 220 || p.health < 6.0 { swap_chest(p, CHESTPLATE); equip_ev = true; p.gliding = false; bot.state = S_FIGHT; }
            }
            if bot.state_t > 300 { bot.state = S_FIGHT; }
        }
        S_ORB => {
            // wind charge at the feet, then smash on the way down
            if let Some(k) = hotbar_find(p, WIND) { p.sel = k; }
            aim_pitch = 1.52; inp.fwd = 1.0;
            if p.pitch > 1.35 && p.on_ground { inp.use_held = true; }
            if !p.on_ground && p.vel.y > 0.2 { bot.state = S_RISE; bot.state_t = 0; }
            if bot.state_t > 16 { bot.state = S_FIGHT; }
        }
        S_RISE => {
            let mace = (0..9).find(|&k| p.inv[k].id == MACE && p.inv[k].ench[WIND_BURST] > 0).or_else(|| hotbar_find(p, MACE));
            if let Some(k) = mace { p.sel = k; }
            // steer over the target while in the air
            inp.fwd = if hd > 0.8 { 1.0 } else { 0.0 };
            // steadier aim in a dive, so a wobble doesn't carry the bot off the map
            aim_yaw = want_yaw + bot.jit.0 * 0.3;
            aim_pitch = want_pitch.max(0.3) + bot.jit.1 * 0.3;
            // smashes wait for a sure hit: a whiffed smash would drop the bot off the map
            if p.fall > 1.5 && aimed == Some(t) && p.vel.y < 0.0 { p.want_attack = true; }
            if p.on_ground && bot.state_t > 3 { bot.state = S_FIGHT; p.sel = sword; }
            if p.vel.y > 0.5 && bot.state_t > 6 { /* launched again by wind burst */ }
            if bot.state_t > 80 { bot.state = S_FIGHT; }
        }
        _ => {
            // normal fighting: sprint in, strafe, W-tap after hits, jump-crits
            if !mace_kit || p.on_ground { p.sel = if mace_kit && p.fall > 1.5 { hotbar_find(p, MACE).unwrap_or(sword) } else { sword }; }
            if mace_kit && p.fall > 1.5 { if let Some(k) = hotbar_find(p, MACE) { p.sel = k; } }
            bot.strafe_t = bot.strafe_t.saturating_sub(1);
            if bot.strafe_t == 0 { bot.strafe = if r1 < 0.5 { -1.0 } else { 1.0 }; bot.strafe_t = 22 + (r2 * 40.0) as u32; }
            inp.fwd = if hd > 2.4 { 1.0 } else if hd < 1.6 { -0.6 } else { 1.0 };
            inp.sprint = true;
            // gentle side steps (full-speed strafing made bots too hard to hit), less while closing in
            inp.strafe = bot.strafe * [0.3, 0.5, 0.75][level] * if hd > 5.0 { 0.4 } else { 1.0 };
            if p.combo != bot.last_combo { bot.last_combo = p.combo; if r2 < [0.1, 0.65, 0.95][level] { bot.wtap = 3 + (r3 * 3.0) as u32; } }
            if bot.wtap > 0 { bot.wtap -= 1; inp.fwd = 0.0; }
            let charge = p.charge();
            let need = [0.65, 0.9, 0.95][level];
            // their shield is up: Normal and Hard switch to the axe to knock it down
            if tp.blocking && level > 0 && hd < 3.6 { if let Some(k) = hotbar_find(p, AXE) { p.sel = k; } }
            // raise our own shield (off hand) when they're about to swing and ours isn't ready
            let has_shield = p.inv[OFFHAND].id == SHIELD && p.shield_cd == 0;
            if has_shield && level > 0 && hd < 3.4 && charge < 0.55 && tp.charge() > 0.85 && r2 < [0.0, 0.35, 0.6][level] { inp.use_held = true; inp.sprint = false; }
            if near && charge >= need && hd < bot.reach && r3 < [0.35, 0.8, 1.0][level] && !inp.use_held { p.want_attack = true; bot.reach = 0.0; }
            if aimed == Some(t) && mace_kit && p.fall > 1.5 { p.want_attack = true; }
            // jump for crits when the swing is nearly ready
            if level > 0 && p.on_ground && hd < 3.4 && charge > 0.7 && charge < 0.9 && r1 < 0.5 { inp.jump = true; inp.sprint = false; }
            // jump reset
            if p.hit_at > 0 && tick - p.hit_at <= 1 && p.on_ground && r2 < [0.0, 0.45, 0.85][level] { inp.jump = true; }
            // unstick from walls
            if p.vel.hlen() < 0.02 && hd > 3.0 { bot.stuck_t += 1; if bot.stuck_t > 6 { inp.jump = true; bot.stuck_t = 0; } } else { bot.stuck_t = 0; }
        }
    }
    let _ = &mut aim_yaw;
    turn_to(p, aim_yaw, aim_pitch, turn);
    p.input = inp;
    p.bot = Some(bot);
    if equip_ev { let pos = g.players[i].eye(); g.ev(EV_EQUIP, pos, WINGS as f32, i as f32); }
}
