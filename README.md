# Desi Kanchay

**Bantay / Marbles game.** The traditional Pakistani courtyard marbles game, also spelled
*Kanche*, for desktop and mobile browsers. Built with TypeScript, Phaser 3, Matter.js and Vite.

The name and taglines are defined once in `src/config/brand.ts`, and every screen reads them from there.

## Run it

```bash
npm install         # first time only
npm run dev         # http://localhost:5173
npm run dev:lan     # also reachable from a phone on the same Wi-Fi
npm test            # automated tests (headless, no browser needed)
npm run test:browser  # build, then play it in real Chrome on phone and desktop screens
npm run build       # production build → dist/
npm run preview     # serve the production build
npm run package     # build, then zip it → release/desi-kanchay-v<version>.zip
npm run deploy:s3   # build, then upload to Amazon S3 (needs the AWS CLI and S3_BUCKET)
```

The production build uses relative paths, so `dist/` works from any folder: Laragon at
`http://localhost/my-games/desi-kanchay/dist/`, an S3 prefix, or a page of a games portal.
**Exporting and hosting** (S3 + CloudFront, other hosts, embedding in a portal, installing as an app):
see [docs/DEPLOY.md](docs/DEPLOY.md).

## How to play

The game opens on a splash screen while it loads; tap, click or press a key to go on to the start screen. Choose who to play against (a friend on the same device, or the
computer on Easy, Medium or Hard), enter names, pick each player's striker (All-round, Heavy or
Light) and press the round striker picture to choose its look (Classic, Tiger eye, Ocean swirl, Candy
stripe, Pearl, Night sky or Emerald; the look does not change play). Then pick a marble layout and what
lies on the ground (Open, Stone & bumps, or Bricks), and press **Play**. Your choices are remembered on
this device.

Sink marbles in the **gaddha** (the pit) to score: **+1** each, and you **shoot again**. Knocking a
marble far away scores nothing. The first player to **4** of the 7 marbles wins. Your first shot is
from the **throwing line**. After that, every turn, you pick your striker up and put it down close
beside any marble (at most 6 cm away), then shoot. A bonus shot is played from further off: one
hand-span (18–20 cm) from the marbles. If your striker falls into the gaddha, it is a
foul: nothing counts and the marbles come back out. If the scores are level after 24 turns, each player gets one last shot from the line,
and the striker closest to the gaddha wins if neither takes the lead. See
[docs/RULES.md](docs/RULES.md) for the full rules.

| Action | Mouse / keyboard | Touch |
|---|---|---|
| Aim & shoot | Press anywhere **off** the striker, drag back, release (the striker shoots the opposite way) | Same, with a finger |
| Move the striker | Press **on** the striker and drag it (a grab cursor shows over it); chevrons beside it show which way it goes | Same, with a finger |
| Slide the striker (first shot) | Drag it along the throwing line, or `←` / `→` | Drag it along the line |
| Put the striker beside a marble (every later shot) | Drag it round the marbles, or click a marble to jump beside it; `←` / `→` round it, `↑` / `↓` next marble | Drag it, or touch a marble |
| Bonus shot: put the striker a hand-span away | Drag it to between the two faint rings; same keys | Drag it |
| Choose your striker's look | Start screen: click the round striker picture by your name | Tap the striker picture |
| Camera view (Auto / Whole yard / Close-up) | Camera button or `C` | Camera button |
| Controls guide (pictures of every control) | ? button or `H` | ? button |
| Sound on/off, volume, vibration | `M`, or Menu → Sound | Menu → Sound |
| Cancel aim | `Esc`, or release with almost no pull | Release with almost no pull |
| Menu (resume, restart, match setup, rules, full screen) | ☰ button or `Esc` | ☰ button |
| Restart / play again | `R` twice mid-match (once after it ends) | Menu → Restart match, or Play again |
| Full screen | `F` | Menu → Full screen (where the browser allows it) |

## Testing and performance (Milestone 7)

- **Unit and integration tests** (`npm test`, 184 tests, a few seconds): rules, judging, physics, input,
  the computer player, framing, settings, audio mixing and architecture checks, plus a **soak test**. The soak
  test plays 36 complete random matches with the real physics (wild shots, fouls, re-racks) and checks that every match ends validly,
  nothing leaves the courtyard, and the board always matches the score. A **determinism test** replays the same
  shots and requires an identical result to the last decimal, which a future leaderboard server needs to verify scores.
- **Browser smoke test** (`npm run test:browser`): builds the game, serves it, and drives real Chrome on a portrait
  phone, a landscape phone and a desktop, and once against the computer. On each it waits for the splash screen and
  taps to start, checks the app manifest and icons, starts a match, plays a shot (and
  waits for the computer to take its turn), opens the menus, and fails on any
  error or failed request. It finds Chrome automatically, or uses `CHROME_PATH`.
- **Fast start:** the splash screen is part of the page itself, so it appears at once, before any script has
  downloaded, while the game engine loads behind it. A marble rolls along a chalk line as loading goes on; when
  the game is ready (about 1.4 s at the soonest, so the title can be read) it offers **Tap to start**. That
  first tap also starts the sound, as browsers require. If the download fails it offers **Reload**.
- **Caching:** the build splits Phaser (318 kB gzipped) and Matter.js (26 kB) from the game code (about 38 kB). An
  update to the game re-downloads only the small part.
- **Measured** at Milestone 7, before the computer player and ground obstacles were added, in Chrome (emulated
  phone, CPU slowed 4×):
  - a steady 60 fps while aiming, and about 53–56 fps during a hard break (a few slow frames, mostly when the
    first score of a match appears; see Known limitations)
  - memory flat over 25 restarts
  - recovers cleanly if the phone drops the graphics context

**Known limitations**

- The first score of a match stalls one frame by about 0.1 s in headless test Chrome. The time is spent inside
  the browser's own painting (the score card's pop animation), not in game code. It may be much smaller on a
  real phone's GPU; that is still to be measured on real devices.
- Frame rates are measured in emulation only; check on a real mid-range Android phone and an iPhone.
- The computer player works out its shot about 10 ms per frame, so the screen keeps drawing while it thinks. On
  a desktop it decides in about 0.2 s (Easy), 0.5 s (Medium) and 1 s (Hard); a slow phone may take a few times
  longer. This is not yet measured on a real device.

## Sound (Milestone 6)

Every sound is synthesised in code with the Web Audio API: no audio files to download or license.

- **Play:** glass clacks that are louder and brighter for harder hits, a thud on the soil ridge, stones and bricks, the thumb flick on a shot, rolling on packed earth that follows how fast the marbles move, and a hollow tok as a marble drops into the gaddha bowl.
- **Results:** a plucked note for a marble sunk, a bright arpeggio for several at once, a buzz for a foul, a scatter of clacks for a re-rack, a fanfare for a win, a soft tick for each new turn and each menu button.
- **Courtyard ambience:** a faint breeze and the odd bird in the neem tree.
- **Vibration** on hard hits, gaddha drops, fouls and wins, on phones that support it (Android; iPhone Safari does not allow it).
- **Settings** in the pause menu (sound on/off, volume, vibration), remembered on the device. Audio starts on the first tap, as browsers require; it pauses in background tabs and goes quiet while a menu is open.
- Like the art, `src/audio/` uses no game engine, so Kanchay 3D can reuse it.

## Screens and devices (Milestone 5)

- **Any screen, any orientation.** The canvas fills the window and draws at the device's pixel
  density (up to 2×), so it is sharp on phones. On large screens the whole courtyard is shown;
  on small ones the camera zooms in on the play area so the marbles stay big enough to see
  and touch. The HUD has three layouts: corners (desktop/tablet), top and bottom (portrait
  phones) and side columns (phones held sideways).
- **HTML interface** over the canvas: score cards, status, hints, banners and all menus.
  Real buttons and form fields, keyboard and screen-reader friendly (turn changes and
  scores are announced), with safe-area padding for notched phones.
- **Camera views:** *Auto* (the play area, widening to take in the striker and every marble
  wherever it lies), *Whole yard*, and *Close-up* (looks ahead of the striker while aiming and
  follows the moving marbles during a shot). The choice is remembered on the device.
- **Built-in guidance:** the hint bar shows an icon for each thing you can do right now; every
  HUD button shows its keyboard shortcut on computers; the ? button opens a picture guide to
  the controls; and new players see an animated finger demonstrating the first shot.
- **Move or aim, by where you press:** press on the striker to drag it to a new place; press
  anywhere else to aim. The pull is measured from where the finger first presses, so a striker at
  the edge of the screen can still get a full-power shot. On small screens the striker's touch
  area grows to fingertip size. New players see a ghost finger show both gestures.
- **Splash screen** with the name in English and Urdu, marbles round a gaddha, a loading line and the version
  number. **Installable**: added to a phone's home screen, the game opens full screen from its own icon.
- **Start screen** with opponent, player names, strikers and their looks, layout and ground pickers; **pause
  menu**; **how to play**; **game-over** screen with *Play again* and *Match setup*.

## Architecture

```
src/
  core/          Engine-free rules: Match (turns, scoring, winning), ShotJudge, respot, obstacles
  config/        Table size, marble specs, physics feel, layouts, grounds, strikers, computer levels
  ai/            The computer player (ShotPlanner): tries shots in a private physics world
  simulation/    PhysicsWorld interface, gaddha maths, TableKeeper, MatterPhysicsWorld (only Matter.js user)
  input/         AimModel + StrikerControl (pure gesture logic), PointerInput (Phaser adapter)
  presentation/  Phaser scenes, views (marbles, environment, effects), camera framing, GameUiPort
    art/         Procedural painters (plain Canvas 2D): courtyard, marbles, atmosphere
  ui/            HTML interface (HUD, menus, settings); talks to the game only through GameUiPort
tests/           Vitest suites; physics runs headlessly in Node
docs/RULES.md    The rules specification
docs/KANCHAY_3D_HANDOFF.md  Plan for Kanchay 3D (Three.js), shared code and portal readiness
docs/MULTIPLAYER_PLAN.md    Plan for online play with friends on their own devices (not built yet)
docs/DEPLOY.md              Exporting the build and hosting it (S3 + CloudFront, other hosts, a portal)
public/icons/  App and browser icons (painted by scripts/make-icons.mjs)
scripts/       Browser smoke test, zip packaging, S3 upload, icon painting
```

**Online play** (two friends, each on their own device) is planned but not built yet. The plan covers
requirements, tools, cost (free to start) and milestones: see [docs/MULTIPLAYER_PLAN.md](docs/MULTIPLAYER_PLAN.md).

## Look and feel (Milestone 4)

All artwork is painted in code at startup — no image files to download or license, and the
same on every device (seeded randomness). The static courtyard is painted once into a single
texture, so it costs one draw per frame.

- **Courtyard:** packed-earth floor with broom-sweep arcs, a worn patch where players kneel,
  dried-mud cracks, pebbles, fallen neem leaves and twigs, and a soil ridge that bounds play.
- **Markings and objects:** a grainy hand-drawn chalk throwing line, a dug gaddha with loose
  soil around it, and the stones, bricks, sticks and low earth bumps.
- **Light:** sun from the top-left everywhere. A wall shadow across the top, a neem tree's
  dappled shadow swaying in the top-right, and a warm vignette.
- **Marbles:** the glass core rolls while highlights stay fixed, with soft shadows and coloured
  caustics (sunlight focused through the glass). Strikers come in seven painted looks: cat's-eye,
  swirl, candy stripes, milky pearl and a starry night sky.
- **Effects:** glass-clack flashes, dust trails, a soil puff at the gaddha, and marbles popping
  into place at the start of a match.
- **Reduced motion:** if the device asks for it, the tree sway and screen shake are switched off.

**3D portability:** `core/`, `config/`, `ai/`, `input/AimModel.ts` and `input/StrikerControl.ts` contain no
Phaser or Matter.js code. A test in `tests/architecture/` enforces this. All gameplay
values are in centimetres on the X/Z ground plane, the same convention 3D engines such as Unity use.
