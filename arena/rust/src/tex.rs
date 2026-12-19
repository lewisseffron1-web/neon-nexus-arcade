//! Every texture in the game, drawn in code into one 256x256 sheet of 16x16 tiles.
//! Row 0: blocks. Row 1: item icons (tile 16 + item id). Row 3: player parts and particles.
use crate::math::*;

pub const SIZE: usize = 256;
pub const T_SKIN: u32 = 48;
pub const T_FACE: u32 = 49;
pub const T_HAIR: u32 = 50;
pub const T_SHIRT: u32 = 51;
pub const T_PANTS: u32 = 52;
pub const T_SHOES: u32 = 53;
pub const T_ARMOR: u32 = 54;
pub const T_WINGS: u32 = 55;
pub const T_HELM_FRONT: u32 = 56;
pub const T_WHITE: u32 = 57;
pub const T_STAR: u32 = 58;
pub const T_PUFF: u32 = 59;
pub const T_HEAD_SIDE: u32 = 60;
pub const T_HEAD_BACK: u32 = 61;
pub const T_SLEEVE: u32 = 62;
pub const T_RING: u32 = 63;

pub struct Sheet { pub px: Vec<u8> }

type C = (u8, u8, u8, u8);
fn c(r: i32, g: i32, b: i32) -> C { (r.clamp(0, 255) as u8, g.clamp(0, 255) as u8, b.clamp(0, 255) as u8, 255) }

impl Sheet {
    fn put(&mut self, tile: u32, x: i32, y: i32, col: C) {
        if !(0..16).contains(&x) || !(0..16).contains(&y) { return; }
        let tx = (tile % 16) as usize * 16 + x as usize; let ty = (tile / 16) as usize * 16 + y as usize;
        let i = (ty * SIZE + tx) * 4;
        self.px[i] = col.0; self.px[i + 1] = col.1; self.px[i + 2] = col.2; self.px[i + 3] = col.3;
    }
    fn get(&self, tile: u32, x: i32, y: i32) -> C {
        let tx = (tile % 16) as usize * 16 + x as usize; let ty = (tile / 16) as usize * 16 + y as usize;
        let i = (ty * SIZE + tx) * 4; (self.px[i], self.px[i + 1], self.px[i + 2], self.px[i + 3])
    }
    /// fill a tile with a base colour and per-pixel brightness noise
    fn noise(&mut self, tile: u32, base: (i32, i32, i32), amt: i32, seed: u32) {
        for y in 0..16 { for x in 0..16 {
            let n = (hashf(x, y, tile as i32, seed) * 2.0 - 1.0) * amt as f32;
            let m = (hashf(x / 3, y / 3, tile as i32, seed ^ 7) * 2.0 - 1.0) * amt as f32 * 0.5;
            let d = (n + m) as i32;
            self.put(tile, x, y, c(base.0 + d, base.1 + d, base.2 + d));
        }}
    }
    /// fill a tile from a palette: thresholds split a clumpy hash into shade bands (pal.len() = th.len() + 1)
    fn shades(&mut self, tile: u32, pal: &[C], seed: u32, th: &[f32]) {
        for y in 0..16 { for x in 0..16 {
            let v = hashf(x, y, tile as i32, seed) * 0.7 + hashf(x / 2, y / 2, tile as i32, seed ^ 5) * 0.3;
            let k = th.iter().take_while(|&&t| v > t).count();
            self.put(tile, x, y, pal[k]);
        }}
    }
    fn art(&mut self, tile: u32, rows: &[&str], pal: &[(char, C)]) {
        for (y, row) in rows.iter().enumerate() {
            for (x, ch) in row.chars().enumerate() {
                if ch == '.' { continue; }
                if let Some(&(_, col)) = pal.iter().find(|(k, _)| *k == ch) { self.put(tile, x as i32, y as i32, col); }
            }
        }
    }
}

const K: C = (34, 28, 40, 255); // outline

pub fn build() -> Sheet {
    let mut s = Sheet { px: vec![0; SIZE * SIZE * 4] };
    use crate::world::*;
    // ---- blocks ----
    // Blocky "pixel noise" look: every pixel is one of a few set shades, picked by a hash with a
    // little clumping, so tiles read crisp from far away. All drawn here, no image files.
    // grass top: meadow green in five shades
    let gpal = [c(78, 128, 52), c(92, 148, 60), c(106, 164, 70), c(120, 178, 80), c(136, 192, 92)];
    s.shades(T_GRASS_TOP, &gpal, 11, &[0.12, 0.30, 0.62, 0.88]);
    // dirt: brown, with dark and light specks
    let dpal = [c(94, 66, 44), c(118, 84, 58), c(134, 96, 67), c(150, 110, 78), c(170, 128, 92)];
    s.shades(T_DIRT, &dpal, 21, &[0.10, 0.34, 0.74, 0.92]);
    // grass side: dirt under a green lip that hangs down unevenly
    for y in 0..16 { for x in 0..16 { let p = s.get(T_DIRT, x, y); s.put(T_GRASS_SIDE, x, y, p); } }
    for x in 0..16 {
        let hang = 3 + (hash3(x, 0, 0, 77) % 3) as i32 + if hash3(x, 1, 0, 77) % 4 == 0 { 2 } else { 0 };
        for y in 0..hang { s.put(T_GRASS_SIDE, x, y, s.get(T_GRASS_TOP, x, y)); }
        // darker tip where grass meets dirt
        s.put(T_GRASS_SIDE, x, hang - 1, gpal[0]);
    }
    // stone: grey in four shades with soft darker smears running sideways
    let spal = [c(104, 104, 104), c(116, 116, 116), c(126, 126, 126), c(140, 140, 140)];
    s.shades(T_STONE, &spal, 31, &[0.14, 0.42, 0.86]);
    for i in 0..7 {
        let y = (hash3(i, 0, 1, 31) % 16) as i32; let x0 = (hash3(i, 1, 1, 31) % 16) as i32;
        let len = 2 + (hash3(i, 2, 1, 31) % 4) as i32;
        for d in 0..len { s.put(T_STONE, (x0 + d) % 16, y, spal[0]); if d > 0 && d < len - 1 { s.put(T_STONE, (x0 + d) % 16, (y + 1) % 16, spal[1]); } }
    }
    // tall grass: thin blades of different heights, see-through between them
    for b in 0..9 {
        let x0 = 1 + (b * 7 + (hash3(b, 0, 0, 13) % 3) as i32) % 14;
        let top = 2 + (hash3(b, 1, 0, 13) % 8) as i32;
        let lean = if hash3(b, 2, 0, 13) % 2 == 0 { 1 } else { -1 };
        for y in top..16 {
            let x = x0 + if y < top + 4 { lean * ((top + 4 - y) / 2) } else { 0 };
            let t = (y - top) as f32 / (16 - top) as f32;
            let col = if t < 0.2 { gpal[4] } else if t < 0.55 { gpal[3] } else if t < 0.8 { gpal[2] } else { gpal[1] };
            s.put(T_PLANT, x, y, col);
            if y > top + 3 && b % 3 == 0 { s.put(T_PLANT, x + 1, y, gpal[1]); }
        }
    }
    // cobble: rounded stones (nearest-seed cells), darker gaps
    let cells: Vec<(i32, i32)> = (0..11).map(|i| ((hash3(i, 0, 2, 41) % 16) as i32, (hash3(i, 1, 2, 41) % 16) as i32)).collect();
    let cobble = |s: &mut Sheet, tile: u32, moss: bool| {
        for y in 0..16 { for x in 0..16 {
            let mut best = (999, 999, 0usize);
            for (k, &(cx, cy)) in cells.iter().enumerate() {
                let dx = (x - cx).abs().min(16 - (x - cx).abs()); let dy = (y - cy).abs().min(16 - (y - cy).abs());
                let d = dx * dx + dy * dy;
                if d < best.0 { best = (d, best.0, k); } else if d < best.1 { best.1 = d; }
            }
            let edge = (best.1 as f32).sqrt() - (best.0 as f32).sqrt() < 1.2;
            let shade = (hash3(best.2 as i32, 0, 0, 5) % 40) as i32 - 20 + (hashf(x, y, 9, 2) * 10.0) as i32;
            let mut col = if edge { c(78, 78, 84) } else { c(132 + shade, 132 + shade, 136 + shade) };
            if moss && hashf(x / 2, y / 2, 3, 12) < 0.42 && !edge { let n = (hashf(x, y, 4, 1) * 20.0) as i32; col = c(78 + n, 122 + n, 62 + n); }
            s.put(tile, x, y, col);
        }}
    };
    cobble(&mut s, T_COBBLE, false);
    cobble(&mut s, T_MOSSY, true);
    // log side: vertical bark with ridges and knots
    for y in 0..16 { for x in 0..16 {
        let stripe = if (x + (hash3(x, y / 4, 0, 51) % 2) as i32) % 4 == 0 { -26 } else { 0 };
        let n = (hashf(x, y, 0, 52) * 16.0) as i32 - 8;
        let ridge = if (y + (hash3(x / 3, 0, 0, 53) % 3) as i32) % 6 == 0 { -14 } else { 0 };
        s.put(T_LOG_SIDE, x, y, c(104 + stripe + n + ridge, 78 + stripe + n + ridge, 48 + stripe + n + ridge));
    }}
    // bark knots
    for i in 0..2 { let kx = (hash3(i, 7, 0, 54) % 12 + 2) as i32; let ky = (hash3(i, 8, 0, 54) % 12 + 2) as i32;
        for dy in -1..=1i32 { for dx in -1..=1i32 { if dx.abs() + dy.abs() > 1 { continue; } s.put(T_LOG_SIDE, kx + dx, ky + dy, c(76, 56, 34)); } }
        s.put(T_LOG_SIDE, kx, ky, c(62, 44, 28));
    }
    // log top: growth rings
    for y in 0..16 { for x in 0..16 {
        let d = ((x as f32 - 7.5).powi(2) + (y as f32 - 7.5).powi(2)).sqrt();
        let col = if d > 6.8 { c(96, 72, 44) } else if (d as i32) % 2 == 0 { c(176, 140, 90) } else { c(152, 116, 72) };
        s.put(T_LOG_TOP, x, y, col);
    }}
    // leaves: green with gaps, depth shading and bright highlights
    for y in 0..16 { for x in 0..16 {
        let h = hashf(x, y, 0, 61);
        if h < 0.18 { s.put(T_LEAVES, x, y, (0, 0, 0, 0)); continue; }
        let n = (hashf(x, y, 1, 62) * 40.0) as i32 - 20;
        let depth = (hashf(x / 2, y / 2, 2, 63) * 30.0) as i32 - 15;
        let bright = if hashf(x, y, 3, 64) > 0.88 { 30 } else { 0 };
        s.put(T_LEAVES, x, y, c(58 + n + depth + bright, 128 + n + depth + bright, 50 + n + depth));
    }}
    // planks: four boards with seams, grain and nails
    for y in 0..16 { for x in 0..16 {
        let board = y / 4; let off = (hash3(board, 0, 0, 71) % 16) as i32;
        let seam = y % 4 == 3 || (x + off) % 16 == 0;
        let grain = if (x + (hash3(board, 1, 0, 73) % 3) as i32) % 7 == 0 { -10 } else { 0 };
        let n = (hashf(x, y, 0, 72) * 14.0) as i32 - 7 + (board % 2) * 6 + grain;
        s.put(T_PLANKS, x, y, if seam { c(112, 82, 50) } else { c(172 + n, 134 + n, 84 + n) });
    }}
    // nail heads
    for i in 0..4 { let nx = (hash3(i, 2, 0, 74) % 14 + 1) as i32; s.put(T_PLANKS, nx, i * 4 + 1, c(90, 86, 94)); }
    // basalt: dark volcanic with columnar streaks
    s.noise(T_BASALT, (56, 52, 60), 10, 81);
    for i in 0..4 { let x = (hash3(i, 0, 1, 82) % 14 + 1) as i32; for y in 0..16 { if (y + (hash3(x, i, 0, 83) % 3) as i32) % 5 == 0 { s.put(T_BASALT, x, y, c(40, 36, 46)); } } }
    for i in 0..3 { let x = (hash3(i, 2, 1, 84) % 16) as i32; let y = (hash3(i, 3, 1, 84) % 16) as i32; s.put(T_BASALT, x, y, c(76, 70, 82)); }
    // gravel: mixed pebbles
    for y in 0..16 { for x in 0..16 {
        let h = hashf(x / 2, y / 2, 0, 91); let n = (hashf(x, y, 1, 92) * 20.0) as i32;
        let col = if h < 0.33 { c(110 + n, 104 + n, 100 + n) } else if h < 0.66 { c(140 + n, 132 + n, 126 + n) } else { c(92 + n, 86 + n, 84 + n) };
        s.put(T_GRAVEL, x, y, col);
    }}
    // sand: warm yellow with wind ripples
    s.noise(T_SAND, (218, 204, 152), 9, 101);
    for y in 0..16 { for x in 0..16 { let wave = ((x as f32 * 0.6 + y as f32 * 0.4).sin() * 8.0) as i32; if wave > 5 { let p = s.get(T_SAND, x, y); s.put(T_SAND, x, y, c(p.0 as i32 + 8, p.1 as i32 + 6, p.2 as i32 + 4)); } } }
    for i in 0..4 { let x = (hash3(i, 1, 3, 102) % 16) as i32; let y = (hash3(i, 2, 3, 102) % 16) as i32; s.put(T_SAND, x, y, c(198, 184, 132)); }

    // ---- item icons (tile 16 + item id) ----
    let blade = [('k', K), ('W', c(196, 190, 222)), ('b', c(112, 98, 148)), ('g', c(70, 62, 92)), ('h', c(92, 64, 44)), ('H', c(132, 96, 64))];
    // 1 mace: wooden handle, heavy flanged metal head with spikes
    s.art(17, &[
        "................",
        "..........sks...",
        ".........kMMMk..",
        ".......skMWWMks.",
        "......skMMmmMMks",
        ".......kMmWWmMk.",
        "......skMMmmMMks",
        ".......skMWWMks.",
        ".........kMMMk..",
        "........s.kkk...",
        ".......kHk......",
        "......kHhk......",
        ".....kHhk.......",
        "....kHhk........",
        "...kddk.........",
        "....kk..........",
    ], &[('k', K), ('M', c(150, 150, 168)), ('m', c(96, 96, 114)), ('W', c(220, 220, 235)), ('s', c(200, 200, 214)), ('h', c(92, 64, 44)), ('H', c(140, 102, 66)), ('d', c(60, 52, 70))]);
    // 2 sword
    s.art(18, &[
        ".............kk.",
        "............kWk.",
        "...........kWbk.",
        "..........kWbk..",
        ".........kWbk...",
        "........kWbk....",
        ".......kWbk.....",
        "..kk..kWbk......",
        "..kgkkWbk.......",
        "...kggbk........",
        "....kgk.........",
        "...khkgk........",
        "..khk.kgk.......",
        ".kHk...kk.......",
        ".kk.............",
        "................",
    ], &blade);
    // 3 axe
    s.art(19, &[
        "................",
        "......kkkk......",
        ".....kWWbbk.....",
        "....kWbbbbbk....",
        "....kWbbbbkhk...",
        ".....kbbbkhk....",
        "......kkkhk.....",
        ".......khk......",
        "......khk.......",
        ".....khk........",
        "....khk.........",
        "...kHk..........",
        "..kHk...........",
        "..kk............",
        "................",
        "................",
    ], &blade);
    let armor = [('k', K), ('W', c(150, 140, 170)), ('b', c(84, 76, 98)), ('d', c(58, 52, 70)), ('r', c(176, 150, 210))];
    s.art(20, &[
        "................", "................", "................",
        "....kkkkkkkk....",
        "...kWWbbbbbbk...",
        "..kWbbrbbbbbdk..",
        "..kWbbbbbbbbdk..",
        "..kbbbkkkkbbdk..",
        "..kbbk....kbdk..",
        "..kbbk....kbdk..",
        "..kkkk....kkkk..",
    ], &armor);
    s.art(21, &[
        "................",
        "...kkkk..kkkk...",
        "..kWbbbkkbbbdk..",
        "..kWbbbbbbbbdk..",
        "..kbbbbrrbbbdk..",
        "...kkbbbbbbkk...",
        "....kWbbbbdk....",
        "....kWbbbbdk....",
        "....kbbrrbdk....",
        "....kbbbbbdk....",
        "....kbbbbbdk....",
        "....kkkkkkkk....",
    ], &armor);
    s.art(22, &[
        "................",
        "...kkkkkkkkkk...",
        "...kWbbrrbbdk...",
        "...kWbbbbbbdk...",
        "...kbbbkkbbdk...",
        "...kbbk..kbdk...",
        "...kWbk..kWdk...",
        "...kbbk..kbdk...",
        "...kbbk..kbdk...",
        "...kbbk..kbdk...",
        "...kbbk..kbdk...",
        "...kkkk..kkkk...",
    ], &armor);
    s.art(23, &[
        "................", "................", "................", "................",
        "....kkk...kkk...",
        "....kWk...kWk...",
        "....kbk...kbk...",
        "....kbk...kbk...",
        "...kWbk..kWbk...",
        "..kbbbk.kbbbk...",
        "..kdddk.kdddk...",
        "..kkkkk.kkkkk...",
    ], &armor);
    // 8 glider wings: two pale grey wings
    s.art(24, &[
        "................",
        "..kk........kk..",
        ".kWWk......kWWk.",
        ".kWbbk....kbbWk.",
        ".kWbbbk..kbbbWk.",
        ".kWbbbbkkbbbbWk.",
        ".kWbbbbbbbbbbWk.",
        "..kbbdbbbbdbbk..",
        "..kbbbkkkkbbbk..",
        "...kdk....kdk...",
        "...kbk....kbk...",
        "....k......k....",
    ], &[('k', K), ('W', c(232, 230, 240)), ('b', c(168, 164, 182)), ('d', c(120, 116, 136))]);
    // 9 warp pearl: glowing violet orb
    s.art(25, &[
        "................", "................", "................",
        ".....kkkkkk.....",
        "....kppPPppk....",
        "...kppPWPpppk...",
        "...kpPWWPpppk...",
        "...kppPPppppk...",
        "...kpppppppdk...",
        "...kpppppppdk...",
        "....kpppppdk....",
        ".....kkkkkk.....",
    ], &[('k', K), ('p', c(118, 64, 178)), ('P', c(178, 126, 236)), ('W', c(246, 240, 255)), ('d', c(74, 38, 112))]);
    // 10 wind charge: pale swirl ball
    s.art(26, &[
        "................", "................",
        ".....kkkkkk.....",
        "....kcCCCcck....",
        "...kcCWWCccck...",
        "...kCWcccWCck...",
        "...kCcckkcCck...",
        "...kCckWWkcCk...",
        "...kCcWccWcck...",
        "...kcCcccCcck...",
        "....kccCCcck....",
        ".....kkkkkk.....",
    ], &[('k', (40, 60, 80, 255)), ('c', c(126, 196, 222)), ('C', c(186, 232, 246)), ('W', c(250, 255, 255))]);
    // 11 revive totem: a small golden figure with green eyes
    s.art(27, &[
        "................",
        "......kkkk......",
        ".....kYYYYk.....",
        ".....kYgYgk.....",
        ".....kyYYyk.....",
        "...kkkyyyykkk...",
        "..kYYkyYYykYYk..",
        "..kyyky..ykyyk..",
        "...kkkyYYykkk...",
        ".....kyyyyk.....",
        ".....kyGGyk.....",
        ".....kyyyyk.....",
        ".....kykkyk.....",
        "......k..k......",
    ], &[('k', (70, 46, 20, 255)), ('Y', c(250, 214, 92)), ('y', c(204, 158, 50)), ('g', c(70, 210, 120)), ('G', c(40, 160, 90))]);
    // 12 golden apple
    s.art(28, &[
        "................",
        ".......kk.......",
        "........kllk....",
        ".....kkkkkkk....",
        "....kyYYyyyyk...",
        "...kyYWYyyyyyk..",
        "...kyYYyyyyyyk..",
        "...kyyyyyyyyyk..",
        "...kyyyyyyyyok..",
        "...kyyyyyyyook..",
        "....kyyyyyook...",
        ".....kkk.kkk....",
    ], &[('k', (90, 60, 20, 255)), ('Y', c(255, 232, 120)), ('y', c(232, 186, 54)), ('o', c(190, 136, 30)), ('W', c(255, 252, 220)), ('l', c(80, 160, 60))]);
    // 13/14/15 potions and bottle (same shape, different liquid)
    let bottle = [
        "................",
        "......kkkk......",
        "......kwwk......",
        ".......kk.......",
        "......kggk......",
        "......kggk......",
        "....kkgggkk.....",
        "...kgLLLLLgk....",
        "...kgLWLLLLgk...",
        "...kgLLLLLLgk...",
        "...kgLLLLLLgk...",
        "....kgLLLLgk....",
        ".....kkkkkk.....",
    ];
    for (tile, liq) in [(29u32, c(196, 44, 52)), (30, c(92, 176, 236)), (31, c(110, 214, 82))] {
        s.art(tile, &bottle, &[('k', K), ('w', c(150, 110, 70)), ('g', (210, 226, 236, 230)), ('L', liq), ('W', c(255, 255, 255))]);
    }
    // 16 rocket
    let rocket_tile = 16 + crate::items::ROCKET as u32;
    s.art(rocket_tile, &[
        "................",
        "...........kk...",
        "..........kWWk..",
        ".........krrrk..",
        "........krrRk...",
        ".......krrRk....",
        "......krrRk.....",
        ".....krrRk......",
        "....kkrRk.......",
        "...ykkkk........",
        "..y.y...........",
        ".y..............",
    ], &[('k', K), ('r', c(190, 50, 56)), ('R', c(236, 96, 96)), ('W', c(244, 244, 244)), ('y', c(255, 200, 80))]);
    // 17 steak
    s.art(16 + crate::items::STEAK as u32, &[
        "................",
        "......kkkk......",
        "....kkbbbbkk....",
        "...kbbBBBbbbk...",
        "..kbBBrrrBBbbk..",
        "..kbBrrRrrBbbk..",
        "..kbBrRRRrBbbk..",
        "...kbBrrrBBbk...",
        "...kbbBBBbbk....",
        "....kbbbbbkWk...",
        ".....kkkkkWWWk..",
        "..........kWk...",
        "...........k....",
    ], &[('k', K), ('b', c(110, 62, 34)), ('B', c(150, 88, 48)), ('r', c(196, 120, 80)), ('R', c(222, 156, 112)), ('W', c(236, 232, 220))]);

    // 18 shield: planks in an iron rim with a centre boss
    s.art(16 + crate::items::SHIELD as u32, &[
        "...kkkkkkkkkk...",
        "...kiiiiiiiik...",
        "...kiwWwwWwik...",
        "...kiwWwwWwik...",
        "...kiwWwwWwik...",
        "...kiwWIIWwik...",
        "...kiwWIIWwik...",
        "...kiwWwwWwik...",
        "...kiwWwwWwik...",
        "....kiwwwWik....",
        "....kiwwwWik....",
        ".....kiwWik.....",
        "......kiik......",
        ".......kk.......",
    ], &[('k', K), ('i', c(150, 150, 160)), ('I', c(205, 205, 215)), ('w', c(150, 108, 62)), ('W', c(118, 82, 44))]);
    // 19 crossbow: wooden stock, bow across the top, string
    s.art(16 + crate::items::CROSSBOW as u32, &[
        "................",
        ".kkkk...........",
        ".kiiwk..........",
        ".kiwwsk.........",
        ".kwwkwsk........",
        "..kk.kwsk.......",
        "......kwsk......",
        ".......kwsk.....",
        "........kwwk....",
        ".........kwwk...",
        "..........kwwk..",
        "...........kwbk.",
        "............kbk.",
        ".............k..",
    ], &[('k', K), ('i', c(160, 160, 170)), ('w', c(140, 98, 56)), ('s', c(220, 220, 210)), ('b', c(100, 70, 40))]);
    // 20 arrow
    s.art(16 + crate::items::ARROW as u32, &[
        "................",
        "...........kkk..",
        "..........kIIk..",
        ".........kIIk...",
        "........kwkk....",
        ".......kwk......",
        "......kwk.......",
        ".....kwk........",
        "....kwk.........",
        "..fkwk..........",
        "..ffk...........",
        ".fff.f..........",
        "..f.............",
    ], &[('k', K), ('I', c(190, 196, 204)), ('w', c(150, 110, 66)), ('f', c(236, 236, 236))]);
    // cobweb (block tile 14 and the item 21): thin white threads, see-through between them
    let web = [
        "w......w......w.",
        ".w.....w.....w..",
        "..w....w....w...",
        "...wwwwwwwww....",
        "....w..w..w.....",
        "....w..w..w.....",
        ".....wwwwww.....",
        "wwwwwww.wwwwwwww",
        ".....wwwwww.....",
        "....w..w..w.....",
        "....w..w..w.....",
        "...wwwwwwwww....",
        "..w....w....w...",
        ".w.....w.....w..",
        "w......w......w.",
        "................",
    ];
    for t in [T_WEB, 16 + crate::items::COBWEB as u32] { s.art(t, &web, &[('w', (235, 235, 240, 255))]); }
    // water (block tile 15): blue ripples; the mesh makes it see-through
    s.shades(T_WATER, &[c(40, 84, 200), c(52, 100, 214), c(66, 118, 226), c(96, 150, 240)], 77, &[0.35, 0.6, 0.85]);
    // 22/23 bucket, with and without water
    let bucket = [
        "................",
        "................",
        "....kkkkkkkk....",
        "...k........k...",
        "..kiLLLLLLLLik..",
        "..kiLLLLLLLLik..",
        "..kiIiiiiiiIik..",
        "...kiIiiiiIik...",
        "...kiIiiiiIik...",
        "....kiiiiiik....",
        "....kiiiiiik....",
        ".....kkkkkk.....",
    ];
    s.art(16 + crate::items::WATER_BUCKET as u32, &bucket, &[('k', K), ('i', c(150, 150, 160)), ('I', c(205, 205, 215)), ('L', c(60, 110, 220))]);
    s.art(16 + crate::items::BUCKET as u32, &bucket, &[('k', K), ('i', c(150, 150, 160)), ('I', c(205, 205, 215)), ('L', c(70, 70, 80))]);

    // ---- player parts ----
    s.noise(T_SKIN, (206, 156, 124), 6, 111);
    for y in 0..16 { for x in 0..16 { let p = s.get(T_SKIN, x, y); s.put(T_FACE, x, y, p); s.put(T_HEAD_SIDE, x, y, p); } }
    for y in 0..16 { for x in 0..16 { let n = (hashf(x, y, 3, 1) * 14.0) as i32; let hair = c(70 + n, 48 + n, 32 + n);
        s.put(T_HAIR, x, y, hair);
        if y < 4 || (y < 6 && (x < 2 || x > 13)) { s.put(T_FACE, x, y, hair); }
        if y < 5 || (y < 8 && x > 9) { s.put(T_HEAD_SIDE, x, y, hair); }
        s.put(T_HEAD_BACK, x, y, if y < 12 { hair } else { s.get(T_SKIN, x, y) });
    }}
    for &(x, y, col) in &[(3, 8, c(255, 255, 255)), (4, 8, c(40, 70, 140)), (11, 8, c(40, 70, 140)), (12, 8, c(255, 255, 255)),
        (3, 9, c(255, 255, 255)), (4, 9, c(30, 50, 110)), (11, 9, c(30, 50, 110)), (12, 9, c(255, 255, 255))] { s.put(T_FACE, x, y, col); }
    for x in 6..10 { s.put(T_FACE, x, 12, c(150, 96, 80)); }
    // shirt is near-white so the team colour tints it
    s.noise(T_SHIRT, (236, 236, 236), 8, 121);
    for x in 5..11 { s.put(T_SHIRT, x, 0, c(190, 190, 190)); s.put(T_SHIRT, x, 1, c(205, 205, 205)); }
    for y in 0..16 { for x in 0..16 { let p = if y < 6 { s.get(T_SHIRT, x, y) } else { s.get(T_SKIN, x, y) }; s.put(T_SLEEVE, x, y, p); } }
    s.noise(T_PANTS, (60, 64, 92), 8, 131);
    s.noise(T_SHOES, (48, 44, 50), 6, 141);
    // shadowsteel plate
    for y in 0..16 { for x in 0..16 {
        let n = (hashf(x, y, 0, 151) * 14.0) as i32 - 7;
        let edge = x == 0 || y == 0 || x == 15 || y == 15;
        let col = if edge { c(48, 42, 58) } else if (x == 2 || x == 13) && (y == 2 || y == 13) { c(170, 150, 200) } else { c(82 + n, 74 + n, 96 + n) };
        s.put(T_ARMOR, x, y, col);
        s.put(T_HELM_FRONT, x, y, if (6..9).contains(&y) && (2..14).contains(&x) && x != 7 && x != 8 { c(24, 20, 30) } else { col });
    }}
    for y in 0..16 { for x in 0..16 {
        let a = if x as f32 > 2.0 + y as f32 * 0.6 { 255 } else { 0 };
        let n = (hashf(x, y, 0, 161) * 18.0) as i32;
        let col = if y % 5 == 0 { c(150, 146, 166) } else { c(206 + n / 2, 204 + n / 2, 220 + n / 2) };
        s.put(T_WINGS, x, y, (col.0, col.1, col.2, a));
    }}
    for y in 0..16 { for x in 0..16 { s.put(T_WHITE, x, y, (255, 255, 255, 255)); } }
    for i in 0..16 { s.put(T_STAR, 7, i, (255, 255, 255, 255)); s.put(T_STAR, 8, i, (255, 255, 255, 255)); s.put(T_STAR, i, 7, (255, 255, 255, 255)); s.put(T_STAR, i, 8, (255, 255, 255, 255)); }
    for y in 0..16 { for x in 0..16 {
        let d = ((x as f32 - 7.5).powi(2) + (y as f32 - 7.5).powi(2)).sqrt();
        if d < 7.0 { s.put(T_PUFF, x, y, (255, 255, 255, 255)); }
        if (5.5..7.5).contains(&d) { s.put(T_RING, x, y, (255, 255, 255, 255)); }
    }}
    s
}
