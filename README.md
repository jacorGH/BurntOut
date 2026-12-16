# BURNT OUT IN OLD TOWN — vertical slice

A mobile-first HD-2D arcade rail shooter crossed with a Zelda-style open district.
You explore a rain-soaked Old Town in a tilted HD-2D view. When you step onto a red
sigil, the camera drops behind real cover (taxis, dumpsters, crates, a fountain) and
the fight plays like a light-gun arcade game: pop up, shoot, duck, shield and cast.

## The slice
- **Old Town district**: talk to Detective Marrow and Teodor, find three tonics, burn the
  thorn alley with FLARE to reach a Heart Charm (+1 max heart).
- **Rook Street ambush (west)** and **Night Market ambush (east)**: each has two cover
  stages on a rail, then a blood anchor to destroy. Clearing the first one teaches GALE.
- **The Blood Ward**: falls once both anchors are broken.
- **St. Varna Plaza**: boss fight with Mother Sanguine (volleys, summons and, in phase 2,
  the Crimson Lance, which goes through cover and must be parried or dodged by switching cover).

## Places and events
- **Long alleys**: The Narrows (off Rook Street) and the Canal Walk (off the Night Market) open up
  once you've cleared those ambushes. Each area shows its name as you walk in.
- **Trapped**: walk into Tanner's Yard and thorns seal the way out until you win.
- **Work the event to move on**: in the Old Ironworks, snuff three blood candles (each one is a fight)
  to break the seal on the foundry vault.
- **Free to leave**: hauntings linger in the alleys. Tap FIGHT to take one on, or just walk past.
- The minimap now follows you and marks ambushes, hauntings, candles and lore pages.

## Act II: The Wharf (opens after Mother Sanguine)
- St. Varna's front door now leads through the church onto **Bell Street**, down to the river and the **Iron Bridge** (a trap fight: the way back seals behind you).
- **The Wharf**: Wharf Road, the Fish Market, Pier Lane, Warehouse Row and **Warehouse 9** (another trap fight), a river haunting, and the **Black Pier**, where **Count Vesper** waits in front of his black barge.
- **New enemy:** the Drowned, who climb out of the river and spit brine from range.
- **New spell:** BIND chains an enemy in place for a few seconds (bosses only briefly). Two new boons build on it.
- **Side quest:** Sister Agnes in the Fish Market lost her rosary in Warehouse 9.
- New townsfolk (Sister Agnes, Grub the ferryman), three new lore pages, two new bestiary entries.

## Character building
- **Levels**: kills earn XP. Every level-up and every ambush you clear lets you pick 1 of 3 **boons**
  from three paths: Gunslinger (gun), Warden (shield) and Evoker (magic). Some boons have two ranks.
- **Lore pages**: eight pages are hidden around Old Town (two only reachable after clearing an ambush).
  Read and **study** them in the **GRIMOIRE** for lasting perks, like bullets that wound wraiths or
  vampires that can't mist away.
- **RECALL**: once you've studied a page, you get a RECALL charge in each fight. It slows the world and
  enlarges weak spots for a few seconds.
- **Bestiary**: each creature type becomes Studied at 3 kills (+20% damage) and Mastered at 8 (+40%).
- Hits coming from off-screen now wind up a little longer, and the Hunter's Sense boon slows time when they do.

## Exploring and saving
- Drag on the left of the screen to walk; drag on the right to swing the camera round Cole (Q/E on a keyboard).
- The game saves itself in this browser every few seconds while you explore, right after each fight, and when you leave the app.
  It never saves mid-fight, so a fight you quit is waiting where you left it. The title screen offers CONTINUE or NEW GAME
  (tap NEW GAME twice to erase the save).

## Fights: street plus cover
Fights happen in the street, in the same view you explore in, and cover drops you into first person.
- **Left thumb** moves Cole. **Tap** an enemy to shoot it (tap near one and he locks on; tap empty ground to fire that way).
  Walls stop bullets; low cover doesn't.
- **Flick** on the right side of the screen to **dodge-roll**. You can't be hit mid-roll.
- **Cover snap**: run into a crate, car or dumpster (or tap **TAKE COVER** when you're beside one) and Cole snaps to it.
  The camera drops into the first-person view over that cover: pop up to shoot, hold **COVER** to duck and reload, drag to
  look, parry with SHIELD. Tap **MOVE** (or press WASD) to get back on your feet and the camera lifts back to the street.
- **SHIELD** in the street raises a bubble round Cole that blocks everything; the parry timing works as before.
- **Red rings** under an enemy mean a swipe is coming; a **red lane** means a throw; a ring where you stand means a ghoul
  is about to pounce there; **purple circles** mark a boss summoning.
- **Oil barrels** explode when shot, burning everything nearby (Cole too, if he's standing next to one without his shield).
  They're back after the fight.
- **BURN OUT**: hits, kills and especially parries fill the ring at the bottom. When it glows, tap it: for 7 seconds every
  bullet is a fire round (wraiths can be shot, vampires take double), the gun never needs reloading and Will refills.
- Walk over dropped hearts to pick them up. Walk well away from an ordinary fight to leave it (it resets).
  Sealed traps and boss arenas hold you in.
- Cole shows as a cyan outline when a car or wall stands between him and the camera.

## Boss fights: open arena, then a final stand
Mother Sanguine and Count Vesper start as open arena fights: Cole steps into the plaza or onto the pier, the camera pulls
back to keep the boss in view, and ground lanes warn of each volley and lance (purple circles mark where she or he summons).
Boss arenas are sealed. At 40% health the boss pins Cole down and the fight switches to the first-person rail style for a
**FINAL STAND** behind cover, which is where the rail shooter lives on as a set piece.
The ring menu has **FIGHTS: OPEN / RAIL** to play every fight in rail style if you prefer it.

## Rail fight controls (touch)
- **Tap** an enemy to shoot (6 rounds; headshots deal double).
- **Hold COVER** to duck. Ducking reloads and stops thrown blood bolts.
- **Hold SHIELD** to block anything, including melee. Raise it just as a hit lands to **PARRY**
  and send the bolt back at whoever threw it.
- **FLARE**: tap the button, then tap a target (or drag from the button onto a target).
  Fire wrecks vampires, and it's the only thing that hurts wraiths.
- **GALE**: pushes back everything in front of you and clears bolts out of the air.
- **◀ ▶**: corner to another piece of cover for a new angle.
- **Drag** anywhere to look around; red arrows point at threats off-screen.
- Shoot bolts out of the air, and shoot dropped hearts to collect them.

Keyboard for desktop testing: WASD walk, Q/E turn the camera, F talk. In open fights: click to shoot, Space + direction to dodge, Shift for the shield. In fights: click to shoot, Space cover,
Shift shield, Q flare, E gale, A/D switch cover, R reload.

## Art
- `assets/sprites/`: hand-made sprite sheets, each with a `-glow` sheet for glowing eyes, runes and lanterns, plus `sprites.json` (frame sizes):
  Cole (24 frames: 6-frame walks front/back/side, idle breathing, hurt, cast), zombie, vampire, ghoul, wraith, the Drowned,
  Mother Sanguine, Count Vesper, `towns` (Marrow, Teodor), `folk` (Maggie, Finn), `chapel` (Sister Agnes, Grub).
- `assets/hud/`: Cole's first-person hands (gun idle, recoil, rune hand, shield, casting).
- `assets/fx/`: effect sprites (muzzle spark, shield ripple, fire burst, mist, ash, blood, brine, bats), 8 rows x 4 frames.
- `assets/tiles/`: wall and ground textures (brick, plaster, shop fronts, asphalt, sidewalk, cobbles, pier planks, slate, corrugated iron, river water).
- `assets/props/`: drawn faces for dumpsters, crates, fish crates, barrels, the newsstand, the police car and the hearse.
- `assets/icons/`: 42 HUD icons (icon sheets 1 to 3).
- `assets/portraits/`: dialog portraits (Cole, Marrow, Teodor, Agnes, Maggie, Finn, Grub, Mother Sanguine, Count Vesper).
- `assets/ui/`: key art behind the title (`keyart.jpg`), feature art behind the Act II ending (`feature.jpg`), title logo, dialog frame, boon card frame, Grimoire book (`grim.png` is the book with the spine painted out).
- `assets/world/`: St. Varna church front (+ glow), blood-ward pattern, four sigils (red zones, gold cleared, cyan hauntings, violet pier), night sky.
- Wharf props in `assets/props/`: rope post, net, bollard, lantern post, lobster pots, boat, barge side, FERRY CLOSED sign.
- Anything missing falls back to the code-painted version, so the game still runs.
- The art plan with ChatGPT prompts for the next sheets lives in the "Burnt Out in Old Town — Art Plan" doc.

## Icons
- `icons/`: app icon in every size the web app and stores need (1024 store icon, 512/192 for the manifest, 180 for iPhone home screen, 32 favicon).

## Files
- `index.html`, `style.css`: page and HUD
- `js/main.js`: game loop, explore mode, encounters, enemies, boss
- `js/rpg.js`: levels, boons, lore pages, bestiary, Grimoire and boon-picker screens
- `js/world.js`: the city (buildings, props, lamps, ward, plaza)
- `js/sprites.js`: loads the sheets, plus code-painted fallbacks
- `js/audio.js`: synthesized sound and music
- `vendor/`: Three.js (MIT, see `vendor/three-LICENSE.txt`), bundled so the game works offline

© 2026 Jacob Cooper. All rights reserved.
