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

## Controls (Milestone 1 sandbox)

| Action | Mouse / keyboard | Touch |
|---|---|---|
| Aim & shoot | Press on the striker, drag back, release | Same, with a finger |
| Cancel aim | `Esc`, or release with almost no pull | Release with almost no pull |
| Reset marbles | `R` | — |
| Switch layout | `1` Classic · `2` Gate · `3` Split | — |
| Fullscreen | `F` | — |

## Architecture

```
src/
  core/          Engine-free rules and data: vectors (cm, ground plane X/Z), rules, shot model
  config/        Table size, marble specs, physics feel, layouts, players
  simulation/    PhysicsWorld interface + MatterPhysicsWorld (the only file that imports Matter.js)
  input/         AimModel (pure gesture math) + PointerInput (Phaser mouse/touch adapter)
  presentation/  Phaser scenes, views, procedural textures, Viewport (cm ↔ px)
tests/           Vitest suites; physics runs headlessly in Node
docs/RULES.md    The rules specification
```

**3D portability:** `core/`, `config/` and `input/AimModel.ts` contain no
Phaser or Matter.js code. A test in `tests/architecture/` enforces this. All gameplay
values are in centimetres on the X/Z ground plane, the same convention 3D engines such as Unity use.
