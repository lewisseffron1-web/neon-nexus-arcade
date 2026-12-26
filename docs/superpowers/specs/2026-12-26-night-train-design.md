# Night Train

A co-op game for 1 to 4 people on phones and computers, at `/nighttrain/`. You are the crew of the last train out. The Dark is behind you, and you have to reach Morning.

## Why
The site has racing, golf and a duel. It has nothing where friends work together. Approved from three ideas in chat ("build Night Train"): run between carriages, feed the engine, fix holes, aim the lamp, fire the guns, choose an upgrade at each station, about 15 minutes, room code, solo too, phones too.

## The one rule everything hangs on
**Speed.** The Dark follows at a steady pace. A cold boiler, holes, fires and things holding on all slow the train. When the Dark catches up it swallows the last carriage. When only the tender and engine are left and it catches up again, the run is over. There is no other way to lose.

## The train (back to front)
| Carriage | Inside | On the roof |
|---|---|---|
| Guard's van | | Tail gun |
| Stores | Planks | Lamp |
| Saloon | Tea (stand there to get your strength back) | Middle gun |
| Tender | Water, coal | |
| Engine | Boiler | Nose gun |

If the stores van is lost, the planks move to the next carriage. Each carriage has one ladder.

## What you do
Walk, climb, and one button that does what makes sense where you stand: take coal, stoke, take a plank, mend (hold), take water, throw it, help someone up (hold), hit something with the shovel, take a gun or the lamp. A second button lets go of a gun.
- Coal raises pressure, pressure is speed. Too much coal blows the safety valve.
- Creatures in the dark shrug off most shots. In the lamp's beam, near the train, or in lightning they take full damage, and the beam slows them. So lamp and guns belong together.
- Guns overheat. Knocked-out crew get up by themselves after a while, sooner with help.

## What comes for you
Moths (bite holes in the roof), runners (climb in at the back and walk through the train), lantern jellies (spit fire), the Hand (holds the train back), rocks on the line, and at the end the Black Engine on the next track: three cannons, then its firebox.

## The run
Six legs of about two minutes: pines, a foggy fen, a viaduct in a storm, snow (the boiler cools faster), burnt hills, the last plain and the Black Engine. The sky goes from dusk to night to sunrise. At the five stations between them everything is mended and the crew votes for one of three upgrades (12 in all, plus "couple on a new carriage" if one was lost). Three difficulties.

## Alone or with friends
- Bot mates fill the crew if you want them (0 to 3). They play by the same rules and controls. A friend who drops out is played by a bot until they are back.
- A room code or link, or the list of trains started on the same Wi-Fi. People can join part-way.
- The host's browser runs the world. Everyone runs their own person and their own shots, so your own hands never lag. If the host leaves, the next one carries on from the last thing it heard.
- Positions go straight between browsers on the same network. Otherwise they go through the site: over one WebSocket per person where the site has them (Cloudflare), because 20 messages there count as one request, and otherwise by 4 posts a second as Undercut does now.

## Look
A 1930s night-express poster: hard geometric shapes shaded with an airbrush, light as something solid. Not neon, not pixel art.
- Colours: ink `#13213f`, petrol `#1c5561`, plum `#5a3155`, lamplight `#ffd27a`, enamel `#f3e6c8`, signal red `#d63f2e`. The Dark is the only true black in the game.
- Lettering: Poller One for the title and station names, Hammersmith One for everything else.
- The signature: a small plan of your own train at the top of the screen, with the Dark creeping up on it. It shows crew, holes, fires and creatures by carriage, so it is also the most useful thing on the screen.
- Menus are laid out like a poster: the train running behind, words on the left, no cards.
- Reduced motion: no shake, no lightning flashes.

## Approaches considered
1. **Side view with the train cut open, 2D canvas (chosen).** You see everybody's jobs at once, it runs on phones, and light can be painted like a poster.
2. 3D with the three.js already here. Prettier in stills, but you can't see your friends through carriage walls, and it is heavy on phones.
3. Seen from above. Easy to aim, but a train from above is a row of boxes.

## Not in it
Accounts or leaderboards, an endless mode, chat, gamepad rumble, saving a half-finished run.
