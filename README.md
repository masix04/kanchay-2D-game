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
```

The production build uses relative paths, so `dist/` also works through Laragon at
`http://localhost/my-games/desi-kanchay/dist/`.

## How to play

The game opens on a start screen: enter both players' names (remembered on this device),
pick a marble layout and press **Play**. Two players share one device and alternate for 12
shots; the first shooter swaps every match. Knock a marble out of the chalk circle for **+1**,
or sink it in the gaddha for **+3**. Reach 5 points to win (if you got there first, your
opponent gets one reply shot). After your first shot you shoot from wherever your
striker stopped. Marbles sunk in the gaddha stay visible in its bowl. If your striker falls
into the gaddha, it is a foul: no points, and the marbles go back. See [docs/RULES.md](docs/RULES.md) for the full rules.

| Action | Mouse / keyboard | Touch |
|---|---|---|
| Aim & shoot | Press anywhere, drag back, release (the striker shoots the opposite way) | Same, with a finger |
| Move the striker (first shot, or after a foul) | Press along the dashed ring and drag, or `←` / `→` | Press along the ring and drag |
| Camera view (Auto / Whole yard / Close-up) | Camera button or `C` | Camera button |
| Controls guide (pictures of every control) | ? button or `H` | ? button |
| Sound on/off, volume, vibration | `M`, or Menu → Sound | Menu → Sound |
| Cancel aim | `Esc`, or release with almost no pull | Release with almost no pull |
| Menu (resume, restart, players & layout, rules, full screen) | ☰ button or `Esc` | ☰ button |
| Restart / play again | `R` | Menu → Restart match, or Play again |
| Full screen | `F` | Menu → Full screen (where the browser allows it) |

## Testing and performance (Milestone 7)

- **Unit and integration tests** (`npm test`, 151 tests, a few seconds): rules, judging, physics, input,
  framing, settings, audio mixing and architecture checks, plus a **soak test**. The soak test plays 36 complete
  random matches with the real physics (wild shots, fouls, re-racks) and checks that every match ends validly,
  nothing leaves the courtyard, and the board always matches the score. A **determinism test** replays the same
  shots and requires an identical result to the last decimal, which a future leaderboard server needs to verify scores.
- **Browser smoke test** (`npm run test:browser`): builds the game, serves it, and drives real Chrome on a portrait
  phone, a landscape phone and a desktop. On each it starts a match, plays a shot, opens the menus, and fails on any
  error or failed request. It finds Chrome automatically, or uses `CHROME_PATH`.
- **Fast start:** the start screen is plain HTML and appears at once (about 0.3 s; 0.8 s on a slow phone on 3G), while
  the game engine loads behind it. **Play** shows "Loading…" until the game is ready, and offers **Reload** if the
  download fails.
- **Caching:** the build splits Phaser (318 kB gzipped) and Matter.js (26 kB) from the game code (about 31 kB). An
  update to the game re-downloads only the small part.
- **Measured** in Chrome (emulated phone, CPU slowed 4×):
  - a steady 60 fps while aiming, and about 53–56 fps during a hard break (a few slow frames, mostly when the
    first score of a match appears; see Known limitations)
  - memory flat over 25 restarts
  - recovers cleanly if the phone drops the graphics context

**Known limitations**

- The first score of a match stalls one frame by about 0.1 s in headless test Chrome. The time is spent inside
  the browser's own painting (the score card's pop animation), not in game code. It may be much smaller on a
  real phone's GPU; that is still to be measured on real devices.
- Frame rates are measured in emulation only; check on a real mid-range Android phone and an iPhone.

## Sound (Milestone 6)

Every sound is synthesised in code with the Web Audio API: no audio files to download or license.

- **Play:** glass clacks that are louder and brighter for harder hits, a thud on the soil ridge, the thumb flick on a shot, rolling on packed earth that follows how fast the marbles move, a hollow tok as a marble drops into the gaddha bowl, and a whisper of chalk.
- **Results:** a plucked +1, a bright arpeggio for +3, a buzz for a foul, a scatter of clacks for a re-rack, a fanfare for a win, a soft tick for each new turn and each menu button.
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
- **Camera views:** *Auto* (the play area, widening to follow the striker and any marble
  rolling out of it), *Whole yard*, and *Close-up* (looks ahead of the striker while aiming and
  follows the moving marbles during a shot). The choice is remembered on the device.
- **Built-in guidance:** the hint bar shows an icon for each thing you can do right now; every
  HUD button shows its keyboard shortcut on computers; the ? button opens a picture guide to
  the controls; and new players see an animated finger demonstrating the first shot.
- **Drag from anywhere:** the pull is measured from where the finger first presses, so a
  striker at the edge of the screen can still get a full-power shot.
- **Start screen** with player names and a layout picker; **pause menu**; **how to play**;
  **game-over** screen with *Play again* and *Players & layout*.

## Architecture

```
src/
  core/          Engine-free rules: Match (turns, scoring, winning), ShotJudge, respot, geometry
  config/        Table size, marble specs, physics feel, layouts, players
  simulation/    PhysicsWorld interface, gaddha maths, TableKeeper, MatterPhysicsWorld (only Matter.js user)
  input/         AimModel + StrikerControl (pure gesture logic), PointerInput (Phaser adapter)
  presentation/  Phaser scenes, views (marbles, environment, effects), camera framing, GameUiPort
    art/         Procedural painters (plain Canvas 2D): courtyard, marbles, atmosphere
  ui/            HTML interface (HUD, menus, settings); talks to the game only through GameUiPort
tests/           Vitest suites; physics runs headlessly in Node
docs/RULES.md    The rules specification
docs/KANCHAY_3D_HANDOFF.md  Plan for Kanchay 3D (Three.js), shared code and portal readiness
```

## Look and feel (Milestone 4)

All artwork is painted in code at startup — no image files to download or license, and the
same on every device (seeded randomness). The static courtyard is painted once into a single
texture, so it costs one draw per frame.

- **Courtyard:** packed-earth floor with broom-sweep arcs, a worn patch where players kneel,
  dried-mud cracks, pebbles, fallen neem leaves and twigs, and a soil ridge that bounds play.
- **Markings:** a grainy hand-drawn chalk circle, a shooting ring scratched with a stick, and a
  dug gaddha with loose soil around it.
- **Light:** sun from the top-left everywhere. A wall shadow across the top, a neem tree's
  dappled shadow swaying in the top-right, and a warm vignette.
- **Marbles:** the glass core rolls while highlights stay fixed, with soft shadows and coloured
  caustics (sunlight focused through the glass).
- **Effects:** glass-clack flashes, dust trails, chalk dust when a marble crosses the line, a soil
  puff at the gaddha, and marbles popping into place at the start of a match.
- **Reduced motion:** if the device asks for it, the tree sway and screen shake are switched off.

**3D portability:** `core/`, `config/`, `input/AimModel.ts` and `input/StrikerControl.ts` contain no
Phaser or Matter.js code. A test in `tests/architecture/` enforces this. All gameplay
values are in centimetres on the X/Z ground plane, the same convention 3D engines such as Unity use.
