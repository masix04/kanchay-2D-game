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
npm run build       # production build → dist/
npm run preview     # serve the production build
```

The production build uses relative paths, so `dist/` also works through Laragon at
`http://localhost/my-games/desi-kanchay/dist/`.

## How to play (Milestone 3)

Two players share one device and alternate for 12 shots; the first shooter swaps every match.
Knock a marble out of the chalk circle for **+1**, or sink it in the gaddha for **+3**.
Reach 5 points to win (if you got there first, your opponent gets one reply shot).
If your striker falls into the gaddha, it is a foul: no points, and the marbles go back.
See [docs/RULES.md](docs/RULES.md) for the full rules.

| Action | Mouse / keyboard | Touch |
|---|---|---|
| Aim & shoot | Press on your striker, drag back, release | Same, with a finger |
| Move the striker | Press anywhere along the dashed ring and drag, or `←` / `→` | Press along the ring and drag |
| Cancel aim | `Esc`, or release with almost no pull | Release with almost no pull |
| New match | `R` (or tap after a match ends) | Tap after a match ends |
| New match on another layout | `1` Classic · `2` Gate · `3` Split | — |
| Fullscreen | `F` | — |

## Architecture

```
src/
  core/          Engine-free rules: Match (turns, scoring, winning), ShotJudge, respot, geometry
  config/        Table size, marble specs, physics feel, layouts, players
  simulation/    PhysicsWorld interface, gaddha maths, TableKeeper, MatterPhysicsWorld (only Matter.js user)
  input/         AimModel + StrikerControl (pure gesture logic), PointerInput (Phaser adapter)
  presentation/  Phaser scenes, views (marbles, HUD, environment, effects), Viewport (cm ↔ px)
    art/         Procedural painters (plain Canvas 2D): courtyard, marbles, atmosphere
tests/           Vitest suites; physics runs headlessly in Node
docs/RULES.md    The rules specification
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
