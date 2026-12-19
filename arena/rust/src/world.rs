//! The block world: the grass arena with layered terraces, and block collision.
use crate::math::*;

pub const WX: i32 = 48;
pub const WY: i32 = 40;
pub const WZ: i32 = 48;

pub const AIR: u8 = 0;
pub const GRASS: u8 = 1;
pub const DIRT: u8 = 2;
pub const STONE: u8 = 3;
pub const COBBLE: u8 = 4;
pub const LOG: u8 = 5;
pub const LEAVES: u8 = 6;
pub const PLANKS: u8 = 7;
pub const BASALT: u8 = 8;
pub const GRAVEL: u8 = 9;
pub const MOSSY: u8 = 10;
pub const SAND: u8 = 11;
/// tall grass: drawn as two crossed planes, nothing collides with it
pub const PLANT: u8 = 12;
/// placed by players during a round, cleared when it ends
pub const WEB: u8 = 13;
pub const WATER: u8 = 14;

// texture sheet tiles for blocks (row 0)
pub const T_GRASS_TOP: u32 = 0;
pub const T_GRASS_SIDE: u32 = 1;
pub const T_DIRT: u32 = 2;
pub const T_STONE: u32 = 3;
pub const T_COBBLE: u32 = 4;
pub const T_LOG_SIDE: u32 = 5;
pub const T_LOG_TOP: u32 = 6;
pub const T_LEAVES: u32 = 7;
pub const T_PLANKS: u32 = 8;
pub const T_BASALT: u32 = 9;
pub const T_GRAVEL: u32 = 10;
pub const T_MOSSY: u32 = 11;
pub const T_SAND: u32 = 12;
pub const T_PLANT: u32 = 13;
pub const T_WEB: u32 = 14;
pub const T_WATER: u32 = 15;

/// Ticks of holding attack to break a block by hand (an axe chops wood 4x faster).
pub fn hardness(b: u8, axe: bool) -> u32 {
    let t = match b { LEAVES | PLANT | WEB => 4, GRASS | DIRT | SAND | GRAVEL => 12, LOG | PLANKS => 30, BASALT => 70, _ => 40 };
    if axe && matches!(b, LOG | PLANKS) { t / 4 } else { t }
}

/// face: 0 top, 1 bottom, 2..5 sides
pub fn face_tile(b: u8, face: usize) -> u32 {
    match b {
        GRASS => match face { 0 => T_GRASS_TOP, 1 => T_DIRT, _ => T_GRASS_SIDE },
        DIRT => T_DIRT,
        STONE => T_STONE,
        COBBLE => T_COBBLE,
        LOG => if face < 2 { T_LOG_TOP } else { T_LOG_SIDE },
        LEAVES => T_LEAVES,
        PLANKS => T_PLANKS,
        BASALT => T_BASALT,
        GRAVEL => T_GRAVEL,
        MOSSY => T_MOSSY,
        SAND => T_SAND,
        PLANT => T_PLANT,
        WEB => T_WEB,
        WATER => T_WATER,
        _ => T_STONE,
    }
}

/// `base` is the map as built; `dirty` tells the shell to rebuild the mesh after a block changed.
/// `lvl` is the water level of each cell: 0 a source, 1-7 flowing (7 = thinnest), 8 falling.
/// `flowing` is true while water may still spread or dry up.
pub struct World { pub b: Vec<u8>, pub map: u32, pub base: Vec<u8>, pub dirty: bool, pub lvl: Vec<u8>, pub flowing: bool }

pub const MAP_ISLAND: u32 = 0;
pub const MAP_FLAT: u32 = 1;
pub const MAP_CLIFFS: u32 = 2;
pub const MAP_PIT: u32 = 3;
pub const MAP_NAMES: [&str; 4] = ["Floating Island", "Flat Field", "Cliffs", "Sword Pit"];

pub const CENTER: V3 = v3(24.0, 9.0, 24.0);
pub const FLOOR_Y: f32 = 9.0;

impl World {
    fn idx(x: i32, y: i32, z: i32) -> usize { ((y * WZ + z) * WX + x) as usize }
    pub fn get(&self, x: i32, y: i32, z: i32) -> u8 {
        if x < 0 || y < 0 || z < 0 || x >= WX || y >= WY || z >= WZ { return AIR; }
        self.b[Self::idx(x, y, z)]
    }
    pub fn set(&mut self, x: i32, y: i32, z: i32, v: u8) {
        if x < 0 || y < 0 || z < 0 || x >= WX || y >= WY || z >= WZ { return; }
        self.b[Self::idx(x, y, z)] = v;
    }
    pub fn solid(&self, x: i32, y: i32, z: i32) -> bool { let b = self.get(x, y, z); b != AIR && b != PLANT && b != WEB && b != WATER }
    pub fn opaque(&self, x: i32, y: i32, z: i32) -> bool { let b = self.get(x, y, z); b != AIR && b != LEAVES && b != PLANT && b != WEB && b != WATER }
    /// Is any block of this kind inside the box?
    pub fn box_has(&self, b: Aabb, kind: u8) -> bool {
        let (x0, x1) = (b.min.x.floor() as i32, b.max.x.floor() as i32);
        let (y0, y1) = (b.min.y.floor() as i32, b.max.y.floor() as i32);
        let (z0, z1) = (b.min.z.floor() as i32, b.max.z.floor() as i32);
        for y in y0..=y1 { for z in z0..=z1 { for x in x0..=x1 { if self.get(x, y, z) == kind { return true; } } } }
        false
    }

    /// Terrace height for a column, or -1 for no ground (void).
    fn column_top(x: i32, z: i32, seed: u32) -> i32 {
        let dx = x as f32 + 0.5 - CENTER.x; let dz = z as f32 + 0.5 - CENTER.z;
        // gentle wobble so the rings look natural, not drawn with a compass
        let ang = dz.atan2(dx);
        let wob = (ang * 3.0 + (seed % 7) as f32).sin() * 0.55 + (ang * 7.0).cos() * 0.3 + (hashf(x, 0, z, seed) - 0.5) * 0.35;
        let d = (dx * dx + dz * dz).sqrt() + wob;
        if d < 10.8 { 8 } else if d < 13.0 { 9 } else if d < 15.2 { 10 } else if d < 17.3 { 12 } else if d < 19.3 { 14 } else if d < 22.6 { 17 } else { -1 }
    }

    pub fn new(map: u32, seed: u32) -> World {
        let mut w = match map { MAP_FLAT | MAP_PIT => Self::flat(map, seed), _ => Self::arena(seed) };
        w.map = map.min(3);
        if map == MAP_CLIFFS { w.cliffs(seed); }
        w.base = w.b.clone();
        w
    }
    /// Put back the map as built (removes placed webs and water).
    pub fn restore(&mut self) { if self.b != self.base { self.b.clone_from(&self.base); self.lvl.fill(0); self.flowing = false; self.dirty = true; } }
    /// Placed blocks (webs, planks) go into air, tall grass or water; a water source goes into air,
    /// tall grass or flowing water; AIR removes any block (digging).
    pub fn place(&mut self, x: i32, y: i32, z: i32, v: u8) -> bool {
        let here = self.get(x, y, z);
        let ok = match v {
            WEB | PLANKS => here == AIR || here == PLANT || here == WATER,
            WATER => here == AIR || here == PLANT || (here == WATER && self.level(x, y, z) != 0),
            AIR => here != AIR, _ => false };
        if ok && (0..WX).contains(&x) && (0..WY).contains(&y) && (0..WZ).contains(&z) {
            self.set(x, y, z, v); self.lvl[Self::idx(x, y, z)] = 0; self.dirty = true; self.flowing = true;
        }
        ok
    }
    pub fn level(&self, x: i32, y: i32, z: i32) -> u8 {
        if x < 0 || y < 0 || z < 0 || x >= WX || y >= WY || z >= WZ { return 0; }
        self.lvl[Self::idx(x, y, z)]
    }
    pub fn is_source(&self, x: i32, y: i32, z: i32) -> bool { self.get(x, y, z) == WATER && self.level(x, y, z) == 0 }
    /// Height of the water surface in a cell (0-1), for drawing: full under more water, lower as it thins out.
    pub fn water_h(&self, x: i32, y: i32, z: i32) -> Option<f32> {
        if self.get(x, y, z) != WATER { return None; }
        if self.get(x, y + 1, z) == WATER { return Some(1.0); }
        let l = self.level(x, y, z); let l = if l == 8 { 0 } else { l };
        Some((8 - l) as f32 / 9.0)
    }

    /// One step of water flow (run every 5 ticks), the way the real game does it:
    /// water falls straight down first; only water resting on something spreads sideways,
    /// one block per step, getting thinner (level +1) until level 7. Flowing water with
    /// nothing feeding it dries up. Sources never change. Returns true if anything changed.
    /// shortcut: water spreads evenly, not toward the nearest drop like the real game; add that if pools look wrong.
    pub fn flow(&mut self) -> bool {
        if !self.flowing { return false; }
        let (mut nb, mut nl) = (self.b.clone(), self.lvl.clone());
        let open = |b: u8| b == AIR || b == PLANT;
        for y in 0..WY { for z in 0..WZ { for x in 0..WX {
            let i = Self::idx(x, y, z);
            let here = self.b[i];
            if here == WATER && self.lvl[i] == 0 { continue; }
            if here != WATER && !open(here) { continue; }
            // what would feed this cell: water above (falling), or a resting neighbour beside it
            let mut want: Option<u8> = None;
            if self.get(x, y + 1, z) == WATER { want = Some(8); }
            else {
                for (dx, dz) in [(1, 0), (-1, 0), (0, 1), (0, -1)] {
                    let (ax, az) = (x + dx, z + dz);
                    if self.get(ax, y, az) != WATER { continue; }
                    // water only spreads sideways when it can't fall
                    if !(self.solid(ax, y - 1, az) || self.is_source(ax, y - 1, az)) { continue; }
                    let l = self.level(ax, y, az); let l = if l == 8 { 0 } else { l };
                    if l < 7 { want = Some(want.map_or(l + 1, |w: u8| if w == 8 { 8 } else { w.min(l + 1) })); }
                }
            }
            match want {
                Some(l) => { nb[i] = WATER; nl[i] = l; }
                None => if here == WATER { nb[i] = AIR; nl[i] = 0; },
            }
        }}}
        let changed = nb != self.b || nl != self.lvl;
        self.b = nb; self.lvl = nl;
        if changed { self.dirty = true; } else { self.flowing = false; }
        changed
    }
    /// Flat field (40x40), or a small walled pit for sword fights.
    fn flat(map: u32, seed: u32) -> World {
        let mut w = World { b: vec![AIR; (WX * WY * WZ) as usize], map, base: vec![], dirty: false, lvl: vec![0; (WX * WY * WZ) as usize], flowing: false };
        let half = if map == MAP_PIT { 9 } else { 20 };
        for z in 24 - half..24 + half { for x in 24 - half..24 + half {
            for y in 3..=8 { w.set(x, y, z, if y == 8 { GRASS } else if y >= 6 { DIRT } else { STONE }); }
            let edge = x == 24 - half || x == 24 + half - 1 || z == 24 - half || z == 24 + half - 1;
            if map == MAP_PIT && edge { for y in 9..13 { w.set(x, y, z, if hashf(x, y, z, seed) < 0.35 { MOSSY } else { COBBLE }); } }
            else if hashf(x, 8, z, seed ^ 0x6a55) < if map == MAP_PIT { 0.03 } else { 0.08 } { w.set(x, 9, z, PLANT); }
        }}
        w
    }
    /// The island with a tall stone mountain in the middle: climb it, jump off and glide.
    fn cliffs(&mut self, seed: u32) {
        for z in 0..WZ { for x in 0..WX {
            let dx = x as f32 + 0.5 - CENTER.x; let dz = z as f32 + 0.5 - CENTER.z;
            let d = (dx * dx + dz * dz).sqrt() + (hashf(x, 3, z, seed) - 0.5) * 1.2;
            if d > 8.0 { continue; }
            let top = (9.0 + (8.0 - d) * 3.4).min(WY as f32 - 3.0) as i32;
            for y in 8..=top { self.set(x, y, z, if y == top { GRASS } else if y > top - 2 { DIRT } else { STONE }); }
            if self.get(x, top + 1, z) == AIR && hashf(x, top, z, seed) < 0.2 { self.set(x, top + 1, z, PLANT); }
        }}
    }
    fn arena(seed: u32) -> World {
        let mut w = World { b: vec![AIR; (WX * WY * WZ) as usize], map: MAP_ISLAND, base: vec![], dirty: false, lvl: vec![0; (WX * WY * WZ) as usize], flowing: false };
        for z in 0..WZ { for x in 0..WX {
            let top = Self::column_top(x, z, seed);
            if top < 0 { continue; }
            let dx = x as f32 + 0.5 - CENTER.x; let dz = z as f32 + 0.5 - CENTER.z;
            let d = (dx * dx + dz * dz).sqrt();
            // rounded underside of the floating island
            let bottom = ((d - 9.0).max(0.0) * 0.55 + hashf(x, 1, z, seed) * 1.2) as i32;
            for y in bottom..=top {
                let depth = top - y;
                let r = hashf(x, y, z, seed);
                let b = if y == bottom && bottom <= 1 { BASALT }
                    else if depth == 0 { GRASS }
                    else if depth <= 2 + (r * 1.6) as i32 { DIRT }
                    else if r < 0.05 { GRAVEL }
                    else if r < 0.09 { COBBLE }
                    else { STONE };
                w.set(x, y, z, b);
            }
        }}
        // a sandy patch and a gravel path on the fighting floor
        for z in 0..WZ { for x in 0..WX {
            let dx = x as f32 + 0.5 - CENTER.x; let dz = z as f32 + 0.5 - CENTER.z;
            let d = (dx * dx + dz * dz).sqrt();
            if d < 10.0 && w.get(x, 8, z) == GRASS {
                let p = hashf(x, 8, z, seed ^ 99);
                if (dx - 4.0).abs() < 1.6 && dz < -5.0 && p < 0.8 { w.set(x, 8, z, GRAVEL); }
                else if p < 0.025 { w.set(x, 8, z, DIRT); }
            }
        }}
        // tufts of tall grass: thick on the terraces, sparse on the fighting floor
        for z in 0..WZ { for x in 0..WX { for y in 1..WY - 1 {
            if w.get(x, y, z) != GRASS || w.get(x, y + 1, z) != AIR { continue; }
            let dx = x as f32 + 0.5 - CENTER.x; let dz = z as f32 + 0.5 - CENTER.z;
            let chance = if (dx * dx + dz * dz).sqrt() < 10.0 { 0.06 } else { 0.22 };
            if hashf(x, y, z, seed ^ 0x6a55) < chance { w.set(x, y + 1, z, PLANT); }
        }}}
        // two stone towers for smash dives
        for &(tx, tz) in &[(24 - 12, 24), (24 + 11, 24)] {
            let base = Self::column_top(tx, tz, seed).max(9);
            for y in (base - 2)..(base + 6) { for ox in 0..2 { for oz in 0..2 {
                let r = hashf(tx + ox, y, tz + oz, seed);
                w.set(tx + ox, y, tz + oz, if r < 0.35 { MOSSY } else { COBBLE });
            }}}
            // planks platform on top
            for ox in -1..3 { for oz in -1..3 { w.set(tx + ox, base + 6, tz + oz, PLANKS); } }
        }
        // four trees on the terraces
        for i in 0..4 {
            let a = core::f32::consts::FRAC_PI_4 + i as f32 * core::f32::consts::FRAC_PI_2;
            let tx = (CENTER.x + a.cos() * 16.2) as i32; let tz = (CENTER.z + a.sin() * 16.2) as i32;
            let base = Self::column_top(tx, tz, seed) + 1;
            let h = 4 + (hash3(tx, 0, tz, seed) % 2) as i32;
            for y in base..base + h { w.set(tx, y, tz, LOG); }
            let top = base + h;
            for y in (top - 2)..=(top + 1) {
                let r: i32 = if y >= top { 1 } else { 2 };
                for ox in -r..=r { for oz in -r..=r {
                    if ox.abs() == r && oz.abs() == r && (y == top + 1 || hashf(tx + ox, y, tz + oz, seed) < 0.6) { continue; }
                    if w.get(tx + ox, y, tz + oz) == AIR { w.set(tx + ox, y, tz + oz, LEAVES); }
                }}
            }
        }
        w
    }

    /// True if the box overlaps any solid block.
    pub fn box_hits(&self, b: Aabb) -> bool {
        let e = 1e-4;
        let (x0, x1) = ((b.min.x + e).floor() as i32, (b.max.x - e).floor() as i32);
        let (y0, y1) = ((b.min.y + e).floor() as i32, (b.max.y - e).floor() as i32);
        let (z0, z1) = ((b.min.z + e).floor() as i32, (b.max.z - e).floor() as i32);
        for y in y0..=y1 { for z in z0..=z1 { for x in x0..=x1 { if self.solid(x, y, z) { return true; } } } }
        false
    }

    /// Move a player-sized box along one axis, stopping at blocks. Returns true if it hit something.
    pub fn move_axis(&self, pos: &mut V3, hw: f32, h: f32, axis: usize, delta: f32) -> bool {
        if delta == 0.0 { return false; }
        let steps = (delta.abs() / 0.4).ceil().max(1.0) as i32;
        let d = delta / steps as f32;
        for _ in 0..steps {
            let old = pos.get(axis);
            pos.set(axis, old + d);
            if self.box_hits(Aabb::player(*pos, hw, h)) {
                let (lo_ext, hi_ext) = if axis == 1 { (0.0, h) } else { (hw, hw) };
                let v = if d > 0.0 { (old + hi_ext + d).floor() - hi_ext - 1e-3 } else { (old - lo_ext + d).floor() + 1.0 + lo_ext + 1e-3 };
                pos.set(axis, if d > 0.0 { v.max(old) } else { v.min(old) });
                if self.box_hits(Aabb::player(*pos, hw, h)) { pos.set(axis, old); }
                return true;
            }
        }
        false
    }

    /// First block hit along a segment: (distance, point, face normal).
    pub fn raycast(&self, o: V3, dir: V3, maxd: f32) -> Option<(f32, V3, V3)> { self.raycast_by(o, dir, maxd, |w, x, y, z| w.solid(x, y, z)) }
    /// First block along a segment that `hit` accepts.
    pub fn raycast_by(&self, o: V3, dir: V3, maxd: f32, hit: impl Fn(&World, i32, i32, i32) -> bool) -> Option<(f32, V3, V3)> {
        let d = dir.norm();
        let (mut x, mut y, mut z) = (o.x.floor() as i32, o.y.floor() as i32, o.z.floor() as i32);
        let step = |v: f32| if v > 0.0 { 1 } else { -1 };
        let (sx, sy, sz) = (step(d.x), step(d.y), step(d.z));
        let inv = |v: f32| if v.abs() < 1e-9 { f32::MAX } else { 1.0 / v.abs() };
        let (dx, dy, dz) = (inv(d.x), inv(d.y), inv(d.z));
        let first = |p: f32, c: i32, s: i32, dd: f32| if dd == f32::MAX { f32::MAX } else if s > 0 { (c as f32 + 1.0 - p) * dd } else { (p - c as f32) * dd };
        let (mut tx, mut ty, mut tz) = (first(o.x, x, sx, dx), first(o.y, y, sy, dy), first(o.z, z, sz, dz));
        if hit(self, x, y, z) { return Some((0.0, o, -d)); }
        let mut t;
        loop {
            let n;
            if tx < ty && tx < tz { t = tx; x += sx; tx += dx; n = v3(-sx as f32, 0.0, 0.0); }
            else if ty < tz { t = ty; y += sy; ty += dy; n = v3(0.0, -sy as f32, 0.0); }
            else { t = tz; z += sz; tz += dz; n = v3(0.0, 0.0, -sz as f32); }
            if t > maxd { return None; }
            if hit(self, x, y, z) { return Some((t, o + d * t, n)); }
        }
    }

    /// Ground height under a point (top of highest solid block at or below y), for spawn placement.
    pub fn ground_at(&self, x: f32, y: f32, z: f32) -> f32 {
        let (bx, bz) = (x.floor() as i32, z.floor() as i32);
        let mut yy = (y.floor() as i32).min(WY - 1);
        while yy >= 0 { if self.solid(bx, yy, bz) { return yy as f32 + 1.0; } yy -= 1; }
        y
    }
}
