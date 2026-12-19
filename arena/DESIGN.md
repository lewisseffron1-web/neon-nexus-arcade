# Block Arena: design plan

An original blocky PvP practice arena for Neon Nexus. The game is written in Rust and compiled to WebAssembly. It has its own art and item names, built around heavy smash weapon combat.

## 1. How it is split

| Part | Where | What it does |
|---|---|---|
| World, physics, combat, items, inventory, bots, rounds | **Rust** (`arena/rust`) | The whole game simulation, at a fixed 20 ticks a second |
| Block textures, item icons, player skins | **Rust** (`tex.rs`) | Pixel art drawn in code into one 256×256 texture sheet, with no image files |
| Arena mesh with ambient occlusion, player models, particles, camera | **Rust** (`mesh.rs`, `render.rs`) | Writes vertex buffers and matrices into wasm memory |
| WebGL draw calls, mouse and keyboard, HUD, inventory screen, menus, settings, sounds | **JS** (`arena/web/arena.js`) | A thin shell that reads Rust's buffers and sends input back in |

Rust exports plain functions (`init`, `step`, `render`, `look`, `action`, `inv_click`, ...) and pointers to its buffers: world mesh, moving mesh, matrices, HUD numbers, inventory slots and events. JS reads these straight from wasm memory, with no extra libraries.

Rendering and simulation run separately. The simulation runs at 20 ticks a second and drawing runs at the screen's refresh rate, with positions blended between ticks so movement stays smooth.

## 2. The arena

- 48 × 48 blocks. A flat grass fighting floor about 21 blocks across sits in the middle.
- Stepped grass terraces rise in rings around it (+1, +2, +4 and +6 blocks), up to a 9-block grass rim wall. The edges of each step show the layers underneath: grass, then dirt, then stone.
- Four trees stand on the terraces. Two stone towers give height for smash dives.
- The arena floats on an island. Falling into the void loses the round.

## 3. Movement (per tick, 20 a second)

- Gravity 0.08, vertical drag 0.98, ground friction 0.546, air drag 0.91.
- Walking acceleration 0.1. Sprinting is ×1.3, Swiftness adds +20% per level, sneaking is ×0.3 and using an item is ×0.2.
- In the air, acceleration is 0.02, or 0.026 when sprinting.
- A jump gives 0.42 upward. A sprint-jump also adds 0.2 forward.
- Sneaking stops you walking off edges.
- **Sprint reset (W-tap / S-tap):** a sprint hit ends your sprint. You can't sprint again until you let go of forward or press sprint again.
- **Jump reset:** jumping within 2 ticks of being hit while on the ground cuts the knockback to 60%.
- **Strafing:** full air and ground control, and the bot strafes too.

## 4. Combat

- Players are 0.6 × 1.8 blocks with eyes at 1.62. Hits are a ray from the eyes with 3 blocks of reach, and blocks get in the way.
- Attack cooldown is 20 ticks divided by attack speed. Damage is multiplied by 0.2 + 0.8 × charge².
- A critical hit (falling, fully charged, not sprinting, not gliding) does ×1.5.
- **Knockback:** the target's velocity is halved, then they're pushed 0.4 in the attacker's facing direction with 0.4 upward if on the ground. A sprint hit adds 0.5 more. Armour knockback resistance (0.1 per piece) reduces it.
- **Invulnerability:** 20 ticks after a hit. A bigger hit in the second half only deals the difference.
- **Armour:** reduction is clamp(armour − damage ÷ (2 + toughness ÷ 4), 20% of armour, 20) ÷ 25. Protection takes off 4% per level, up to 80% in total. Each hit wears every armour piece by damage ÷ 4.
- **Weapons:**
  - Mace: 6 damage, speed 0.6.
  - Blade (sword): 8 damage, speed 1.6.
  - Axe: 10 damage, speed 1.0.
  - Fist: 1 damage.

### Smash weapon (mace)
- A **smash hit** needs a fall of more than 1.5 blocks and no gliding.
- Bonus damage is +4 per block for the first 3 blocks, then +2 per block up to 8 blocks, then +1 per block after that.
- After a smash, the attacker's fall is cancelled: no fall damage, and they bounce up slightly.
- **Density** (density): +0.5 damage per level for each block fallen, up to V.
- **Breach** (breach): armour works 15% less per level, up to IV. Density and Breach can't go on the same weapon.
- **Wind Burst** (wind burst): a smash hit launches the attacker up, about 8, 12 or 16 blocks for I, II or III. The target is knocked away.
- Any other players within 3.5 blocks of a smash hit get knocked back.

## 5. Items in the smash kit

| Item | Based on | Behaviour |
|---|---|---|
| Ender Pearl ×16 | | Thrown at speed 1.5 with gravity 0.03. On landing it teleports you and deals 5 damage. 1 s cooldown. Has a real hitbox: it can hit players, including you once it has left your body (**pearl catching** resets your fall). Wind charges push pearls mid-air (projectile-projectile collision). |
| Wind Charge ×64 | | Thrown at speed 1.5 with no gravity. It bursts on impact (radius 2.4) and launches everyone near it, which is how you wind-jump about 7 blocks. A direct hit deals 1 damage. 0.5 s cooldown. Resets fall distance. Fall damage afterwards only counts from below the burst height. |
| Totem of Undying | | In the main or off hand when a hit would kill you: you go to 1 HP, all effects clear, then Regeneration II 45 s and Absorption II 5 s. |
| Golden Apple | | 1.6 s to eat. Gives Regeneration II 5 s and Absorption (4 HP) 2 min. |
| Strength Potion (splash) | | Strength II (+6 damage) for 90 s, shorter the further you are from the splash. |
| Speed Potion (splash) | | Swiftness II for 90 s. |
| XP Bottle | | 3 to 11 XP. **Mending** repairs 2 durability per XP. |
| Elytra | | Worn in the chest slot. Jump while falling to glide, using elytra-style glide physics. Swap to the chestplate mid-air (right-click it) to dive and smash. |
| Rocket | | Speed boost while gliding. |
| Netherite armour | | Protection IV, Unbreaking III and Mending. The boots also have Feather Falling IV. |

**Smash kit hotbar:** Sword (Sharpness V) · Breach IV mace · Density V + Wind Burst III mace · Wind Charges · Ender Pearls · Golden Apples · Totem of Undying · XP Bottles · Strength Potion. The off hand holds a Totem of Undying. Backpack: more totems, pearls, potions, elytra and rockets.

**Sword kit:** Blade, axe, armour and apples.

### Blocks
- Hold attack on a block (not a player) within 4.5 blocks to break it. Ticks by hand: leaves 4, grass/dirt/sand/gravel 12, wood 30, stone 40, basalt 70. An axe chops wood 4× faster. Cracks show the progress, and looking away starts over.
- Oak Planks (64 in each kit's backpack, in place of the spare wind charges in the mace kit): right-click to place one on the face you're looking at. Holding right-click keeps placing every 4 ticks, for bridging and clutching. A block can't go where a player stands.
- Water flows: a placed source spreads one block every 5 ticks along the ground, thinner each block, up to 7 blocks, and its surface slopes down. It falls straight down off edges and spreads again at the bottom. Take the source away and the flowing water dries up. Only a source can be picked up with a bucket.
- A thin dark outline marks the block you're looking at. Every broken or placed block comes back at the next round. Online, both players' changes are sent to each other.

## 6. Inventory (works like the real thing)
- 9 hotbar slots, 27 backpack slots, 4 armour slots and an off-hand slot.
- A 2×2 crafting grid that holds items but has no recipes yet.
- Left click picks up or places a stack, right click splits it or places one, and shift-click moves a stack across.
- Number keys over a slot swap it with that hotbar slot, and F swaps with the off hand.
- Closing the screen puts carried items back.

## 7. Bots
- **Practice dummy:** stands still or strafes. It never dies and shows the damage of each hit. Its armour can be turned on or off.
- **Fighting bot** (Easy / Normal / Hard):
  - Aim wobbles more than a player's hitbox at fighting range, and the bot swings when roughly facing you, so some swings miss (about 55% / 60% / 75% land on Easy / Normal / Hard). It picks a new reach before each swing instead of always hitting from the edge of reach. Mace smashes still wait for a sure hit, so a whiff doesn't drop the bot off the map.
  - Fights: aims with a turn-speed limit, sprints, strafes, W-taps after hits, jump-crits with the blade and jump-resets.
  - Mace combo: wind charge at its feet, switch to the Wind Burst mace, smash on the way down.
  - Items: pearls in when far away, eats apples when low, puts a new totem in its off hand after a pop, throws Strength at the start.

## 8. Rounds
A 3-2-1 countdown, then the fight. A death or falling into the void ends the round, and the score is kept. Kits and positions reset after 3 seconds. R refills your kit in practice mode.

## 9. Settings and binds (saved in the browser)
- Time of day: day and night (a 10-minute cycle with a moving sun, a moon and stars), always day, always sunset or always night.
- Graphics: field of view, render distance (fog), smooth lighting (AO), particles, view bobbing, resolution scale, GUI scale and FPS counter.
- Controls: mouse sensitivity, invert Y and toggle sprint. Every key can be rebound: move, jump, sneak, sprint, inventory, off-hand swap, hotbar 1-9, camera view, kit refill, attack and use.

## 10. Later
- Online 1v1 against a friend, through the site's existing online rooms.
- A survival mode.
- Shields and axe shield-breaking.
- More arenas.
