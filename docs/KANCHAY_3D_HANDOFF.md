# Kanchay 3D: build handoff

**Audience:** an AI coding agent (or developer) building **Kanchay 3D**, a Three.js version of
*Desi Kanchay*, plus the project owner reviewing the plan.
**Status:** plan only. Nothing here is built yet. Written 2026-12-02 against Desi Kanchay 2D at
Milestone 5; updated 2026-12-03 for the new rules (pit-only scoring, throwing line, computer
player, ground obstacles, striker types, and the striker put down beside any marble after
each player's first shot, or a hand-span away on a bonus shot; one stone and two bumps on the
default ground; a choice of striker looks).

Kanchay 3D is a **separate game** with its own build, URL and listing. It must play by
**exactly the same rules and the same physics** as Desi Kanchay 2D, so a shot played in either
game gives the same result. The 2D game is the reference. The 3D game adds a 3D view, 3D
cameras and 3D art; it never re-implements the game itself.

Read this whole document before writing code. Then read, in the 2D repository:
`docs/RULES.md`, `README.md`, `src/core/`, `src/simulation/PhysicsWorld.ts`,
`src/presentation/GameUiPort.ts` and `src/presentation/scenes/GameScene.ts`.

---

## 1. Ground rules (do not break these)

1. **One source of truth for rules and physics.** Rules, scoring, turns, fouls, striker
   placement and physics come from the shared code described in §3. Never copy them into the 3D
   project and edit them there. If the 3D game needs a rule change, change the shared code, and
   both games get it, with tests.
2. **The physics stays 2D.** Marbles roll on a flat floor, so the simulation runs on the ground
   plane (X/Z) with Matter.js through the `PhysicsWorld` contract, at a fixed 240 Hz step. The 3D
   game *draws* that simulation in 3D. Do **not** add a 3D physics engine (Rapier, Cannon,
   Ammo): it would play differently from the 2D game and break shared results and leaderboards.
3. **Units and axes.** Use centimetres everywhere. The ground is the X/Z plane, with +X to the
   right and +Z towards the players (the "near" side). In Three.js, use **1 unit = 1 cm** and Y
   up. A simulation point `{x, z}` is the Three.js position `(x, radius, z)` for a marble on the
   floor. Do not rescale anywhere else.
4. **The renderer never decides anything.** Who scored, whose turn it is and where the striker
   goes are decided only by `Match`, `judgeShot`, `TableKeeper` and the shared match flow (§5).
   The 3D scene only reports what physically happened (`ShotEvidence`) and shows the result.
5. **Every input becomes a `ShotCommand`** (`origin`, unit `direction` on the ground, `power`
   0..1). Touch, mouse, keyboard and the computer player all produce the same command.
6. **The UI goes through `GameUiPort`.** The HTML HUD and menus from the 2D game (`src/ui/`) are
   reused. The 3D scene implements `GameControls` and calls `GameUiPort`, exactly like the 2D
   `GameScene`. The 3D scene does not touch the DOM for HUD or menus.
7. **Tests guard all of this.** The shared package keeps all of its current unit tests. Add an
   architecture test so that shared code can never import `three`, `phaser` or the DOM.

---

## 2. What the 2D game already provides

| Area | 2D location | Engine-free? | Reuse in 3D |
|---|---|---|---|
| Rules: turns, scoring, bonus shot, tie-break, re-rack | `src/core/Match.ts`, `MatchRules.ts` | Yes | As is |
| Judging a shot (gaddha, fouls) | `src/core/ShotJudge.ts` | Yes | As is |
| Where the striker is played from (line, beside a marble, or a hand-span away on a bonus shot) | `src/core/strikerStart.ts`, `PLACEMENT` in `src/config/gameConfig.ts` | Yes | As is |
| Striker looks (Classic, Tiger eye, Ocean swirl, Candy stripe, Pearl, Night sky, Emerald) | `src/config/strikerDesigns.ts` | Yes | As is; paint the same patterns into the marble's glass material |
| Computer player | `src/ai/ShotPlanner.ts`, `strikerSpots.ts`, `src/config/computer.ts` | Yes | As is |
| Stones, bricks, sticks and bumps; striker types | `src/core/obstacles.ts`, `src/config/grounds.ts`, `strikers.ts` | Yes | As is; draw them as 3D meshes (a bump as a low mound in the floor mesh) |
| Putting marbles back (foul, re-rack) | `src/core/respot.ts`, `src/simulation/TableKeeper.ts` | Yes | As is |
| Shot power curve, `ShotCommand` | `src/core/shot.ts`, `src/core/types.ts` | Yes | As is |
| Table size, marbles, physics tuning, layouts, players | `src/config/` | Yes | As is |
| Physics contract and the Matter.js implementation | `src/simulation/PhysicsWorld.ts`, `MatterPhysicsWorld.ts`, `holes.ts`, `bumps.ts` | Yes (Matter only) | As is |
| Aim gesture and striker placement logic | `src/input/AimModel.ts`, `StrikerControl.ts` | Yes | As is |
| HUD, menus, settings, icons | `src/ui/` | Yes (DOM only) | As is, with its own settings key |
| UI contract | `src/presentation/GameUiPort.ts` | Yes | As is |
| Bowl slot positions | `src/presentation/bowl.ts` | Yes | As is |
| Procedural courtyard painting (Canvas 2D) | `src/presentation/art/` | Yes (Canvas only) | As the ground texture |
| Scene flow (phases, timers, banners, hints) | `src/presentation/scenes/GameScene.ts` | No (Phaser) | Port the logic; see §5 |
| Pointer input | `src/input/PointerInput.ts` | No (Phaser) | Rewrite with raycasting |
| Views, effects, camera framing | `src/presentation/views/`, `framing.ts` | No (Phaser) | Rewrite in Three.js |

`GameScene.ts` mixes the match flow (phases: ready → rolling → settling → resolving → over)
with Phaser drawing. In phase 0 (§3), pull the flow into an engine-free class so that both games
run the same flow. See §5.

---

## 3. Phase 0: share the code (do this first, in the 2D repository)

Recommended layout: a single repository using npm workspaces.

```
kanchay/                        (monorepo root)
  packages/
    kanchay-core/               shared, engine-free, published as @kanchay/core
      src/core/  src/config/  src/ai/  src/simulation/  src/input/{AimModel,StrikerControl}.ts
      src/flow/MatchFlow.ts     the scene flow pulled out of GameScene (see §5)
      src/ui/                   the HTML UI and GameUiPort (DOM only, no engine)
      src/art/                  canvas painters, bowl slots
      tests/                    every existing core, ai, simulation, input, ui and art test
    portal-sdk/                 later: see §10
  apps/
    desi-kanchay-2d/            the current Phaser game, importing @kanchay/core
    kanchay-3d/                 the new Three.js game, importing @kanchay/core
```

Steps and acceptance criteria:

1. Move the engine-free folders into `packages/kanchay-core` **without changing behaviour**.
   Update imports in the 2D app only.
2. All existing tests pass unchanged; only their import paths change. The 2D game plays
   identically; check it with the existing headless match test and a manual play-through.
3. Add an architecture test in the core package. It fails if any file imports `phaser`,
   `three`, `matter-js` outside `simulation/MatterPhysicsWorld.ts`, or uses `window` /
   `document` outside `ui/`.
4. Version the core package. Both apps depend on the **same version**. A change to the rules
   bumps the version, and both games are rebuilt and released together.

If a monorepo is not wanted, publish `@kanchay/core` to a private npm registry (or GitHub
Packages) and pin an exact version in both games. **Do not use copy-paste or git submodules
that drift.**

---

## 4. 3D scene structure (Three.js)

Use Three.js r16x (pin an exact version) and Vite + TypeScript, matching the 2D tooling
(Vitest for tests).

```
apps/kanchay-3d/src/
  main.ts                  creates the renderer, the GameUi and Game3D; handles resize, DPR cap 2, context loss
  Game3D.ts                implements GameControls; owns MatchFlow, the PhysicsWorld, views and the camera rig
  render/
    Stage.ts               renderer, scene, lights, shadows, quality tier
    GroundView.ts          courtyard plane (painted texture) with a real bowl cut for the gaddha
    MarbleMesh.ts          one marble: sphere, material, rolling rotation, shadow
    BowlView.ts            marbles resting in the gaddha bowl
    ObstacleMeshes.ts      stones, bricks, sticks and bumps from the chosen ground
    AimGuide3D.ts          pull band, power ring, direction guide on the floor
    StrikerGuide3D.ts      lit throwing line, or rings round the marbles the striker may be put beside (two on a bonus shot)
    Effects3D.ts           dust, soil puffs, clack flashes (pooled)
  input/
    GroundPicker.ts        pointer → ground point {x, z} (raycast), feeds StrikerControl
  camera/
    CameraRig.ts           views, smooth transitions, freeze while dragging
```

### 4.1 Sync loop (every frame)

```ts
world.advance(deltaMs);                       // fixed 240 Hz steps inside, same as 2D
for (const m of world.getMarbles()) meshes.get(m.id)?.sync(m, dtSec);
flow.update(deltaMs);                         // phases and timers (shared, see §5)
cameraRig.update(deltaMs, flow.phase, control.mode);
renderer.render(scene, camera);
```

Never move a marble mesh from anywhere except `sync`, `BowlView` or the
pop-in/return animations, which run only while the marble is not in the physics world.

### 4.2 Rolling marbles

The simulation gives each marble a ground velocity; turn it into rolling without slipping:

```ts
const speed = Math.hypot(v.x, v.z);
if (speed > 0) {
  axis.set(v.z, 0, -v.x).normalize();          // perpendicular to motion, on the ground
  q.setFromAxisAngle(axis, (speed * dtSec) / radius);
  mesh.quaternion.premultiply(q);
}
```

### 4.3 The gaddha bowl

- Its radius is `gaddhaBowlRadius()` from config (the hole plus its sloped rim). Make it about
  1.5–2 cm deep, shaped as a smooth dish (a lathe geometry).
- Cut the hole in the ground: build the ground as a `THREE.Shape` with a circular hole path,
  or as a plane plus a bowl mesh with the painted gaddha left out of the ground texture. Add a
  `skipGaddha` option to the painter instead of painting over it.
- When `onCapture` fires, the marble has already left the physics world. Animate its mesh
  down into the bowl to `bowlSlot(center, index, spacing)` from `bowl.ts`, at a height below
  the floor so it rests on the dish. Keep it there until a re-rack, or until a foul returns
  it, exactly as the 2D game does.
- The bowl is visual only. Do not give it physics.

### 4.4 Ground

Paint the courtyard with the shared `paintCourtyard()` into an `OffscreenCanvas` / canvas,
then use it as a `CanvasTexture` on a plane the size of `VIEW` (172 × 96.75 cm). Use
`texture.colorSpace = SRGBColorSpace` and anisotropy up to 8. The ridge bounding the courtyard
should also be a low 3D lip mesh, so it casts a shadow.

---

## 5. Shared match flow (pull it out of `GameScene` in phase 0)

Create `MatchFlow` in the core package: an engine-free class that owns `Match`,
`TableKeeper`, `StrikerControl`, the striker starts, the bowl slots and the phase timers.
It talks to the outside world through two small interfaces:

```ts
interface FlowView {            // implemented by the Phaser scene and by Game3D
  spawnTarget(id: string, at: Vec2, delayMs: number): void;
  placeStriker(playerId: PlayerId, at: Vec2): void;
  showParkedStriker(playerId: PlayerId, at: Vec2 | null): void;
  dropIntoBowl(id: string, slot: Vec2, order: number): void;
  returnMarble(id: string, to: Vec2, delayMs: number): void;
  collect(id: string): void;
  scorePopup(at: Vec2, label: string, kind: 'gaddha' | 'void', delayMs: number): void;
  launched(origin: Vec2): void;
}
// plus the existing GameUiPort for the HUD and menus
```

Move the logic of `GameScene` into `MatchFlow` unchanged: `newMatch`, `beginTurn`, `fireShot`,
`startThinking`, `runComputer`, `advancePhase`, `resolveShot`, `rememberStrikerStart`,
`showShotResult`, `statusText`,
`turnHint` and the capture handling. Then make the 2D `GameScene` use it, and check that the
2D game behaves exactly as before. Only then build the 3D game on it. This guarantees that
both games run the same flow, including timings, banners, hints and the coach demo.

---

## 6. Input in 3D

- **Picking the ground:** raycast from the pointer through the camera onto the plane `y = 0`
  to get `{x, z}`, then call `StrikerControl.press / move / release` exactly as the 2D game
  does. Because the pull is measured from where the press started (`AimModel`), aiming works
  from any camera angle and at any screen edge.
- **Low camera angles:** close to the horizon, a ray-to-plane hit moves very fast with small
  finger movements. When the camera's pitch is below about 30°, map screen drags to the ground
  with the camera's right and forward vectors (flattened onto the ground) instead of
  raycasting, scaled so 1 screen px ≈ a constant number of cm. Feed the same
  `StrikerControl` with those virtual ground points.
- **Never move the camera during a drag.** The 2D game freezes the camera while the
  `StrikerControl.mode` is not `'idle'`; do the same, or the pull shifts under the finger.
- **Camera gestures must not collide with aiming:** one finger is always the game (aim or
  slide). Change camera views with buttons and keys (as in 2D: camera button and `C`).
  Optional: two-finger orbit and pinch zoom, but only when no aim is in progress.
- Track only the first pointer, as `PointerInput` does, so a second finger cannot disturb a
  shot.
- Keep the gestures identical to 2D: a press **on** the striker drags it to a new place
  (`StrikerControl.isOnStriker`; keep the pick-up area fingertip-sized with
  `setPickRadius`), a press anywhere else aims, and the computer aims with `aimFrom`.
- Keep the keyboard map identical to 2D: ← → slide, `Esc` cancel aim / menu, `R` twice restart,
  `F` full screen, `C` camera, `H` controls guide.

---

## 7. Cameras

Give `CameraMode` the 3D views, with names shown in the HUD camera button:

| View | Description |
|---|---|
| **Top** | Straight down, framed like the 2D Auto view. Lets players compare with 2D. |
| **Overview** (default) | About 50° pitch from the near side, the throwing line and all marbles in view. |
| **Behind striker** | Low, behind the striker, looking along the current aim (or towards the gaddha before aiming). The signature 3D view. |
| **Follow** | During a shot, follows the fastest moving marbles, then returns. |

Rules for every view:

- Glide between framings (exponential smoothing, as `GameScene.updateCamera` does). Snap
  instantly if the device prefers reduced motion.
- Keep the striker, the gaddha and the HUD-free area in view (`GameUiPort.reservedInsets()`
  tells you what the HUD covers).
- In portrait, use a narrower field of view and pull back further. Test 390×844 and 844×390
  as well as desktop.
- Clamp camera height so it never goes below 4 cm or inside the ridge.

---

## 8. Look and performance

- **Light:** the sun is at the top-left in the 2D art, so put a directional light at about
  (-60, 120, -60) with soft shadows (PCFSoftShadowMap). Fit the shadow camera to the
  courtyard only. Add a warm hemisphere light for fill.
- **Marbles:** `MeshPhysicalMaterial` with clearcoat and an environment map for the glass
  look; add a coloured inner swirl (a second, smaller sphere or a painted texture with the same
  colours as `marblePainter.ts`). Glass transmission is expensive: use it only on the
  high-quality tier.
- **Quality tiers** chosen at start-up (and lowered automatically if the frame time stays
  above 20 ms for 2 seconds):

  | Tier | Shadows | Transmission | Pixel ratio | Use for |
  |---|---|---|---|---|
  | High | 2048 map | On | up to 2 | Desktop |
  | Medium | 1024 map | Off | up to 2 | Recent phones |
  | Low | Blob shadows (textured quads) | Off | 1 | Older phones |

- **Budget:** a steady 60 fps on a mid-range phone. Under 60 draw calls, no allocations per
  frame (reuse vectors, quaternions and particle pools), and textures under 30 MB of GPU memory.
- **Reliability:**
  - Handle `webglcontextlost` / `webglcontextrestored`: pause the game, rebuild textures, then
    resume.
  - Pause on `visibilitychange`.
  - Dispose geometries, materials and textures when leaving a match.
  - If WebGL 2 is unavailable, show a friendly message with a link to the 2D game.

---

## 9. Testing and acceptance

- **Same results as 2D (most important):** a test in the core package runs fixed sequences of
  `ShotCommand`s for each layout and ground through `MatchFlow` with no rendering, and stores the final
  positions, scores and winner as golden data. The 2D and 3D apps both run it in CI. Any
  difference fails the build.
- All existing core tests stay green; add tests for every new piece of pure logic, such as
  the drag mapping for low camera angles and the camera framing maths.
- Add browser smoke tests (Puppeteer) at 390×844, 844×390 and 1366×768:
  - load the game, start a match, play a shot with real touch events
  - check every camera view
  - check there are no console errors

  The 2D project's visual checks used `puppeteer-core` driving installed Chrome with
  `--use-angle=d3d11` (on Windows).
- Measure the frame rate on at least one real mid-range Android phone and one iPhone before
  calling a milestone done.

### Suggested milestones (report and wait for approval after each)

0. Shared core package and `MatchFlow` extracted. The 2D game is unchanged and all its tests pass.
1. A 3D stage with the ground, the ridge and marbles synced from the simulation, viewed from the Top camera.
2. Raycast input, the aim guide in 3D, and full matches playable.
3. Cameras: all four views, smooth, portrait and landscape.
4. Art: the bowl, glass marbles, lighting and shadows, effects and quality tiers.
5. UI integration and polish on phones, using the shared HUD, menus and controls guide.
6. Audio, shared with the 2D game's Milestone 6 sounds.
7. Performance on real devices, context-loss handling, the golden tests in CI, and the production build.

---

## 10. Getting ready for the games portal

These are the owner's plans: host the games on S3 (or similar), list them on a portal with
many games, and add leaderboards and tournaments. Both games should be built so this is easy
later.

### 10.1 Static hosting

- Each game builds to static files with **relative paths** (the 2D game already uses
  `base: './'`), so it works from any folder, e.g. `s3://bucket/games/desi-kanchay/1.4.0/` and
  `s3://bucket/games/kanchay-3d/1.0.0/`.
- Serve through a CDN (CloudFront):
  - Hashed assets: `Cache-Control: public, max-age=31536000, immutable`.
  - `index.html` and the manifest: `no-cache`.
  - Turn on Brotli/gzip.
- Ship a `game.json` manifest next to `index.html`: `id`, `title`, `version`,
  `entry: "index.html"`, `thumbnail`, `orientations: ["landscape", "portrait"]`,
  `input: ["touch", "mouse", "keyboard"]`, `minWebGL`, `sdkVersion`.

### 10.2 Talking to the portal

- Add a `PortalPort` interface to the core package, using the same pattern as `GameUiPort`:

  ```ts
  interface PortalPort {
    player(): Promise<{ id: string; displayName: string } | null>;   // null = guest
    context(): Promise<{ mode: 'casual' | 'ranked' | 'tournament'; tournamentId?: string }>;
    submitMatch(record: MatchRecord): Promise<void>;
    event(name: string, data?: Record<string, unknown>): void;     // analytics
  }
  ```

- Provide a no-op adapter so each game still runs on its own, and a `postMessage` adapter
  for running inside the portal's sandboxed `<iframe>`. Check `event.origin` against an
  allow-list.
- The game never sees passwords or tokens. The portal page owns sign-in.

### 10.3 Leaderboards and tournaments that cannot be faked

- **Never trust a score sent by the browser.** Instead, the game sends a `MatchRecord`:
  - layout, ground, striker types, rules version and core package version
  - player ids
  - the ordered list of `ShotCommand`s
- The server replays the record with the same `@kanchay/core` package in Node, headless (the
  2D project's tests already run matches this way), and computes the result itself.
- Floating-point maths such as `Math.sin` and `Math.atan2` can differ very slightly between
  browsers, so the **server's replay is the official result**. The game should show the
  server's verdict when it differs, which should be very rare.
- Store records so disputed results can be replayed later.
- Today both games are two players on one device. Leaderboards need solo or online modes,
  for example:
  - **Score attack:** most marbles sunk in a fixed number of solo shots.
  - **Trick-shot challenges:** fixed layouts with a target.
  - **Vs computer:** already in the 2D game (`ShotPlanner`). For ranked play, record the
    computer's shots in the `MatchRecord` too, because its aiming mistakes are random.
  - **Asynchronous online matches:** each shot is a command, the server replays it, and the
    opponent takes their turn later.
  - **Live online matches with a friend:** planned for the 2D game in
    [MULTIPLAYER_PLAN.md](MULTIPLAYER_PLAN.md). Its messages and room client are kept engine-free
    so this game can reuse them.

  Tournaments fit naturally on top of the asynchronous matches.

### 10.4 Open questions for the owner

- Monorepo (recommended) or a private npm package for the shared core?
- Which solo or online mode should come first for leaderboards?
- Which portal and identity system: your own, or a hosted one such as AWS Cognito? Which
  backend for replays and leaderboards (for example, AWS Lambda + DynamoDB)?
- Should Kanchay 3D and Desi Kanchay 2D share player profiles and leaderboards, or keep them
  separate?
