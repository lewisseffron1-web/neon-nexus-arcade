//! Items, enchantments, kits and the inventory rules.

pub const EMPTY: u8 = 0;
pub const MACE: u8 = 1;
pub const SWORD: u8 = 2;
pub const AXE: u8 = 3;
pub const HELMET: u8 = 4;
pub const CHESTPLATE: u8 = 5;
pub const LEGGINGS: u8 = 6;
pub const BOOTS: u8 = 7;
pub const WINGS: u8 = 8;
pub const PEARL: u8 = 9;
pub const WIND: u8 = 10;
pub const TOTEM: u8 = 11;
pub const APPLE: u8 = 12;
pub const STRENGTH: u8 = 13;
pub const SPEED: u8 = 14;
pub const XP: u8 = 15;
pub const ROCKET: u8 = 16;
pub const STEAK: u8 = 17;
pub const SHIELD: u8 = 18;
pub const CROSSBOW: u8 = 19;
pub const ARROW: u8 = 20;
pub const COBWEB: u8 = 21;
pub const WATER_BUCKET: u8 = 22;
pub const BUCKET: u8 = 23;
/// places a planks block (world::PLANKS)
pub const PLANKS_ITEM: u8 = 24;
pub const N_ITEMS: usize = 25;

// enchantments
pub const SHARPNESS: usize = 0;
pub const DENSITY: usize = 1;
pub const BREACH: usize = 2;
pub const WIND_BURST: usize = 3;
pub const PROTECTION: usize = 4;
pub const FEATHER: usize = 5;
pub const UNBREAKING: usize = 6;
pub const MENDING: usize = 7;
pub const MULTISHOT: usize = 8;
pub const QUICK_CHARGE: usize = 9;
pub const N_ENCH: usize = 10;
pub const ENCH_NAMES: [&str; N_ENCH] = ["Sharpness", "Density", "Breach", "Wind Burst", "Protection", "Feather Falling", "Unbreaking", "Mending", "Multishot", "Quick Charge"];

pub struct Def { pub name: &'static str, pub stack: u8, pub dur: u16, pub dmg: f32, pub speed: f32, pub armor: f32, pub tough: f32, pub slot: i8 }
const fn d(name: &'static str, stack: u8, dur: u16, dmg: f32, speed: f32, armor: f32, tough: f32, slot: i8) -> Def { Def { name, stack, dur, dmg, speed, armor, tough, slot } }

pub const DEFS: [Def; N_ITEMS] = [
    d("", 0, 0, 1.0, 4.0, 0.0, 0.0, -1),
    d("Mace", 1, 500, 6.0, 0.6, 0.0, 0.0, -1),
    d("Netherite Sword", 1, 2031, 8.0, 1.6, 0.0, 0.0, -1),
    d("Netherite Axe", 1, 2031, 10.0, 1.0, 0.0, 0.0, -1),
    d("Netherite Helmet", 1, 407, 0.0, 0.0, 3.0, 3.0, 0),
    d("Netherite Chestplate", 1, 592, 0.0, 0.0, 8.0, 3.0, 1),
    d("Netherite Leggings", 1, 555, 0.0, 0.0, 6.0, 3.0, 2),
    d("Netherite Boots", 1, 481, 0.0, 0.0, 3.0, 3.0, 3),
    d("Elytra", 1, 432, 0.0, 0.0, 0.0, 0.0, 1),
    d("Ender Pearl", 16, 0, 1.0, 4.0, 0.0, 0.0, -1),
    d("Wind Charge", 64, 0, 1.0, 4.0, 0.0, 0.0, -1),
    d("Totem of Undying", 1, 0, 1.0, 4.0, 0.0, 0.0, -1),
    d("Golden Apple", 64, 0, 1.0, 4.0, 0.0, 0.0, -1),
    d("Splash Strength Potion", 1, 0, 1.0, 4.0, 0.0, 0.0, -1),
    d("Splash Speed Potion", 1, 0, 1.0, 4.0, 0.0, 0.0, -1),
    d("XP Bottle", 64, 0, 1.0, 4.0, 0.0, 0.0, -1),
    d("Rocket", 64, 0, 1.0, 4.0, 0.0, 0.0, -1),
    d("Steak", 64, 0, 1.0, 4.0, 0.0, 0.0, -1),
    d("Shield", 1, 336, 1.0, 4.0, 0.0, 0.0, -1),
    d("Crossbow", 1, 465, 1.0, 4.0, 0.0, 0.0, -1),
    d("Arrow", 64, 0, 1.0, 4.0, 0.0, 0.0, -1),
    d("Cobweb", 64, 0, 1.0, 4.0, 0.0, 0.0, -1),
    d("Water Bucket", 1, 0, 1.0, 4.0, 0.0, 0.0, -1),
    d("Bucket", 1, 0, 1.0, 4.0, 0.0, 0.0, -1),
    d("Oak Planks", 64, 0, 1.0, 4.0, 0.0, 0.0, -1),
];

pub fn def(id: u8) -> &'static Def { &DEFS[(id as usize).min(N_ITEMS - 1)] }

#[derive(Clone, Copy, Default, PartialEq, Debug)]
pub struct Stack { pub id: u8, pub count: u8, pub used: u16, pub ench: [u8; N_ENCH] }
impl Stack {
    pub fn new(id: u8, count: u8) -> Stack { Stack { id, count, used: 0, ench: [0; N_ENCH] } }
    pub fn with(mut self, e: usize, lvl: u8) -> Stack { self.ench[e] = lvl; self }
    pub fn is_empty(&self) -> bool { self.id == EMPTY || self.count == 0 }
    pub fn take_one(&mut self) { if self.count > 1 { self.count -= 1; } else { *self = Stack::default(); } }
    pub fn same_kind(&self, o: &Stack) -> bool { self.id == o.id && self.used == o.used && self.ench == o.ench }
    /// pack for the browser: [id | count<<8 | used<<16, ench nibbles]
    pub fn pack(&self) -> [u32; 2] {
        let mut e = 0u32; for i in 0..N_ENCH { e |= ((self.ench[i] as u32) & 7) << (i * 3); } // 3 bits each: every level is 5 or less
        [self.id as u32 | (self.count as u32) << 8 | (self.used as u32) << 16, e]
    }
}

// inventory layout
pub const HOTBAR: usize = 0;
pub const MAIN: usize = 9;
pub const ARMOR: usize = 36; // helmet, chest, legs, boots
pub const OFFHAND: usize = 40;
pub const CRAFT: usize = 41; // 41..45 grid, 45 result
pub const SLOTS: usize = 46;

pub type Inv = [Stack; SLOTS];

fn gear(id: u8) -> Stack { Stack::new(id, 1).with(PROTECTION, 4).with(UNBREAKING, 3).with(MENDING, 1) }

pub fn armor_set(inv: &mut Inv) {
    inv[ARMOR] = gear(HELMET);
    inv[ARMOR + 1] = gear(CHESTPLATE);
    inv[ARMOR + 2] = gear(LEGGINGS);
    inv[ARMOR + 3] = gear(BOOTS).with(FEATHER, 4);
}

pub fn sword() -> Stack { Stack::new(SWORD, 1).with(SHARPNESS, 5).with(UNBREAKING, 3).with(MENDING, 1) }

/// The mace kit, laid out the way mace players usually set their hotbar.
pub fn mace_kit() -> Inv {
    let mut inv: Inv = [Stack::default(); SLOTS];
    armor_set(&mut inv);
    inv[0] = sword();
    inv[1] = Stack::new(MACE, 1).with(BREACH, 4).with(UNBREAKING, 3).with(MENDING, 1);
    inv[2] = Stack::new(MACE, 1).with(DENSITY, 5).with(WIND_BURST, 1).with(UNBREAKING, 3).with(MENDING, 1);
    inv[3] = Stack::new(WIND, 64);
    inv[4] = Stack::new(PEARL, 16);
    inv[5] = Stack::new(APPLE, 64);
    inv[6] = Stack::new(TOTEM, 1);
    inv[7] = Stack::new(XP, 64);
    inv[8] = Stack::new(STRENGTH, 1);
    inv[OFFHAND] = Stack::new(TOTEM, 1);
    // backpack: spares, potions, wings and rockets
    for i in 0..7 { inv[MAIN + i] = Stack::new(TOTEM, 1); }
    inv[MAIN + 7] = Stack::new(PEARL, 16);
    inv[MAIN + 8] = Stack::new(PLANKS_ITEM, 64);
    for i in 0..4 { inv[MAIN + 9 + i] = Stack::new(STRENGTH, 1); inv[MAIN + 13 + i] = Stack::new(SPEED, 1); }
    inv[MAIN + 17] = Stack::new(WINGS, 1).with(UNBREAKING, 3).with(MENDING, 1);
    inv[MAIN + 18] = Stack::new(ROCKET, 64);
    inv[MAIN + 19] = Stack::new(XP, 64);
    inv[MAIN + 20] = Stack::new(APPLE, 64);
    inv[MAIN + 22] = Stack::new(STEAK, 64);
    inv[MAIN + 21] = Stack::new(AXE, 1).with(SHARPNESS, 5).with(UNBREAKING, 3).with(MENDING, 1);
    inv[MAIN + 23] = Stack::new(SHIELD, 1).with(UNBREAKING, 3).with(MENDING, 1);
    inv[MAIN + 24] = Stack::new(CROSSBOW, 1).with(UNBREAKING, 3).with(MULTISHOT, 1).with(QUICK_CHARGE, 3);
    inv[MAIN + 25] = Stack::new(ARROW, 64);
    inv[MAIN + 26] = Stack::new(COBWEB, 64);
    inv
}

pub fn sword_kit() -> Inv {
    let mut inv: Inv = [Stack::default(); SLOTS];
    armor_set(&mut inv);
    inv[0] = sword();
    inv[1] = Stack::new(AXE, 1).with(SHARPNESS, 5).with(UNBREAKING, 3);
    inv[2] = Stack::new(APPLE, 12);
    inv[3] = Stack::new(SPEED, 1);
    inv[4] = Stack::new(STRENGTH, 1);
    inv[5] = Stack::new(STEAK, 64);
    inv[6] = Stack::new(WATER_BUCKET, 1);
    inv[7] = Stack::new(COBWEB, 16);
    inv[8] = Stack::new(CROSSBOW, 1).with(UNBREAKING, 3).with(MULTISHOT, 1).with(QUICK_CHARGE, 3);
    inv[MAIN] = Stack::new(ARROW, 64);
    inv[MAIN + 1] = Stack::new(PLANKS_ITEM, 64);
    inv[OFFHAND] = Stack::new(SHIELD, 1).with(UNBREAKING, 3);
    inv
}

pub fn max_stack(id: u8) -> u8 { def(id).stack.max(1) }

/// Can this item go in this slot?
pub fn fits(slot: usize, s: &Stack) -> bool {
    if s.is_empty() { return true; }
    if (ARMOR..ARMOR + 4).contains(&slot) { return def(s.id).slot == (slot - ARMOR) as i8; }
    slot != CRAFT + 4
}

/// Put a stack into the inventory (merge, then empty slots). Returns what didn't fit.
pub fn insert(inv: &mut Inv, mut s: Stack, order: &[usize]) -> Stack {
    for &i in order { if s.is_empty() { break; }
        if !inv[i].is_empty() && inv[i].same_kind(&s) { let room = max_stack(s.id).saturating_sub(inv[i].count); let n = room.min(s.count); inv[i].count += n; s.count -= n; }
    }
    for &i in order { if s.is_empty() { break; }
        if inv[i].is_empty() { inv[i] = s; s = Stack::default(); }
    }
    if s.count == 0 { Stack::default() } else { s }
}

pub fn order_main_first() -> Vec<usize> { (MAIN..ARMOR).chain(HOTBAR..MAIN).collect() }
pub fn order_hotbar_first() -> Vec<usize> { (HOTBAR..MAIN).chain(MAIN..ARMOR).collect() }

/// A click in the inventory screen. button: 0 left, 1 right. shift: quick move.
pub fn click(inv: &mut Inv, cursor: &mut Stack, slot: usize, button: u32, shift: bool) {
    if slot >= SLOTS || slot == CRAFT + 4 { return; }
    if shift {
        let s = inv[slot]; if s.is_empty() { return; }
        inv[slot] = Stack::default();
        let armor_slot = def(s.id).slot;
        let mut rest = s;
        if slot < ARMOR && armor_slot >= 0 && inv[ARMOR + armor_slot as usize].is_empty() { inv[ARMOR + armor_slot as usize] = s; return; }
        let order: Vec<usize> = if slot < MAIN { (MAIN..ARMOR).collect() } else if slot < ARMOR { (HOTBAR..MAIN).collect() } else { order_main_first() };
        rest = insert(inv, rest, &order);
        if !rest.is_empty() { inv[slot] = rest; }
        return;
    }
    let here = inv[slot];
    if button == 0 {
        if cursor.is_empty() { *cursor = here; inv[slot] = Stack::default(); }
        else if here.is_empty() { if fits(slot, cursor) { inv[slot] = *cursor; *cursor = Stack::default(); } }
        else if here.same_kind(cursor) { let room = max_stack(here.id).saturating_sub(here.count); let n = room.min(cursor.count); inv[slot].count += n; cursor.count -= n; if cursor.count == 0 { *cursor = Stack::default(); } }
        else if fits(slot, cursor) { inv[slot] = *cursor; *cursor = here; }
    } else {
        if cursor.is_empty() { if here.is_empty() { return; } let take = (here.count + 1) / 2; *cursor = here; cursor.count = take; inv[slot].count -= take; if inv[slot].count == 0 { inv[slot] = Stack::default(); } }
        else if here.is_empty() { if fits(slot, cursor) { inv[slot] = *cursor; inv[slot].count = 1; cursor.take_one(); } }
        else if here.same_kind(cursor) && here.count < max_stack(here.id) { inv[slot].count += 1; cursor.take_one(); }
        else if fits(slot, cursor) { inv[slot] = *cursor; *cursor = here; }
    }
}

/// Number key (or F for the offhand) while hovering a slot: swap with that hotbar slot.
pub fn hotkey(inv: &mut Inv, slot: usize, target: usize) {
    if slot >= SLOTS || target >= SLOTS || slot == target || slot == CRAFT + 4 { return; }
    let (a, b) = (inv[slot], inv[target]);
    if fits(slot, &b) && fits(target, &a) { inv[slot] = b; inv[target] = a; }
}

/// Closing the screen: carried items and the crafting grid go back into the inventory.
pub fn close(inv: &mut Inv, cursor: &mut Stack) {
    let order = order_hotbar_first();
    let c = *cursor; *cursor = Stack::default();
    let left = insert(inv, c, &order);
    let _ = left; // a full inventory just loses the item, like dropping it
    for i in CRAFT..CRAFT + 4 { let s = inv[i]; inv[i] = Stack::default(); insert(inv, s, &order); }
}
