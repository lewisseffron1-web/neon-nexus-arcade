# Undercut: 3D racing for LS Arcade

**Why:** race friends on the same Wi-Fi, with bots filling the grid, in a game that looks good and where tyres, rain and crashes decide races.

**Chosen by Lewis:** realistic handling; an F1-style car and a GT car modelled in Blender; crashes can end your race; two tracks first, Seaside (sunny) and Forest Mountain.

## What you get
- Race alone against bots, or with up to 8 people. 4 to 12 cars. Free for all, or two teams (2v2 up to 6v6), with points deciding the team win.
- Races on your Wi-Fi are listed with no code needed. A five-letter code or link works too.
- Damage per part: each wheel, front wing, rear wing, engine. A bent wheel pulls the car, a broken one comes off, a hurt engine turns on the check engine light and loses power. A very big crash, or two lost wheels, puts you out.
- Tyres: soft, medium, hard, intermediate, wet, each with grip, wear and temperature. Weather: dry, rain, or changeable, with a forecast.
- Pit stops: pick a tyre, drive into the pit lane, the car is driven to its box, tyres are changed and damage repaired.
- Keyboard, gamepad and touch. Driving help: full, some, off.

## Approaches
1. **Three.js and plain JavaScript, cars talk directly to each other (chosen).** Car paint, shadows and model loading come with the library. The physics is plain JavaScript, so the same file runs in tests.
2. Rust to WebAssembly with a hand-written renderer, like Nimbus Nine. Consistent, but it would mean writing shadows, reflections and a model loader first.
3. Server runs the race. Fairest, but adds delay and would use up the free Cloudflare plan.

## How it works
- Every player's browser simulates their own car, so steering is instant. The host (lowest seat) simulates the bots, and any car whose driver has left. If the host leaves, the next player takes over.
- Car positions go straight between browsers over WebRTC (no outside servers: same Wi-Fi only). When that is blocked, positions go through the site at a lower rate.
- Lobby, start and results use the existing `/api/play` rooms and EventSource.
- Weather comes from a seed and the race clock, so everyone sees the same rain.

## Not included
DRS and battery boost, manual gears, championships, saved lap records online, car tuning, track editor.
