# Desi Kanchay: notes for Claude

Desi Kanchay ("Bantay / Marbles game") is a traditional Pakistani courtyard marbles game for desktop and mobile browsers. It is built with TypeScript, Phaser 3.90, standalone Matter.js 0.20, Vite and Vitest. The name lives only in `src/config/brand.ts`; a Vite plugin in `vite.config.ts` copies it into `index.html` (%BRAND_TITLE% etc.) and the generated `manifest.webmanifest`. The default players are **Shan** (blue, `p1`) and **Asfand** (pink, `p2`).

## Workflow (the owner's rules)
- The work runs in 7 milestones: 1 Foundation, 2 Gameplay prototype, 3 Rules, 4 Environment and visuals, 5 UX, 6 Audio, 7 Testing and optimization.
- After each milestone, report what was built, the changed files, how to run and test it, and known limitations. Then **wait for approval** before starting the next one.
- Ask about any unclear match rules before settling them. Don't overwrite files without reading them first. Commit only when asked.
- **Status (2026-12-03):** all 7 milestones are done. After them, the owner asked for a gameplay update (pit-only scoring, throwing line, computer opponent, bonus shot, ground obstacles, striker types), then a second one (striker put down beside any marble each turn, one small stone plus two bumps, bonus shots from a hand-span away, a choice of striker looks). The owner asked for both to be committed and pushed. The owner has also asked about online play with friends on their own devices. It is not built yet. The plan is in `docs/MULTIPLAYER_PLAN.md`: Cloudflare Workers + Durable Objects, free to start, milestones O1–O4. Its section 12 lists the choices the owner must agree before O1 starts. That plan needs Node 22.12+ for wrangler; check `node -v` (this PC has shown both 20.20 and 24.11). A third update added a splash screen (inline in `index.html`, driven by `src/ui/splash.ts`; it waits for a tap, which also unlocks audio), app icons and a manifest (installable, full screen), and export tools (`npm run package`, `npm run deploy:s3`, `docs/DEPLOY.md`). Commit messages carry no Claude co-author or signature lines (the owner asked for this).

## Architecture rules
- `src/core/`, `src/config/` and `src/ai/` must stay free of Phaser and Matter.js imports. So must `src/input/AimModel.ts`, `src/input/StrikerControl.ts`, `src/presentation/art/` and `src/ui/`. A test in `tests/architecture/` enforces this, because a 3D port will reuse that code.
- The computer player (`src/ai/ShotPlanner.ts`) tries shots in private physics worlds, a few milliseconds per frame, and shoots through the same `StrikerControl` as a person.
- All units are cm on the X/Z ground plane, and +Z is the near side. Physics runs at a fixed 240 Hz step through the `PhysicsWorld` interface.
- The HTML UI (`src/ui/`) talks to the game only through `src/presentation/GameUiPort.ts`.
- The rules are in `docs/RULES.md`. The plan for the separate Three.js game, *Kanchay 3D*, is in `docs/KANCHAY_3D_HANDOFF.md`; a shared doc version is at https://claude.ai/artifact/RwiAEbpy8Wd4N8bb6TnFeK.

## Decisions made so far
- Only the gaddha (pit) scores: +1 per marble. Marbles knocked far away just stay there. There is no chalk circle or shooting ring.
- 7 targets, 24 shared turns, first to 4. A scoring shot earns a bonus shot that uses no turn. No reply shot (4 of 7 cannot be caught). The first shooter alternates each match.
- Level after the turns: one last shot each from the line; if neither takes the lead, the striker closest to the pit wins (both foul: one more each).
- A striker in the gaddha is a foul and the marbles go back.
- Each player's first shot is from a straight throwing line, close to the marbles. After that, every turn, the player puts the striker down close beside any marble (gap at most 6 cm, not touching, not on the gaddha or an obstacle): press a marble and drag round it. A bonus shot is from one hand-span away instead (gap to the nearest marble 18–20 cm), because right beside a marble the first shooter usually won in one run of bonus shots. Both players go back to the line after a re-rack and for the tie-break.
- Each player picks a striker look (`src/config/strikerDesigns.ts`: Classic in their own colour, plus six fixed looks). Looks are cosmetic only.
- Opponent: a friend or the computer (Easy, Medium, Hard). Ground: Open, Stone & bumps (default; id `stones`) or Bricks. Strikers: All-round, Heavy, Light. Bumps are low mounds marbles roll over; their slope bends paths.
- Moving and aiming are told apart by where the press starts: on the striker (a fingertip-sized area) drags it to a new place; anywhere else aims by dragging back (the owner found the striker hard to move when a press on it aimed). On `near` turns a press on a marble also puts the striker beside it. Mid-match, `R` must be pressed twice to restart. The gaddha is a bowl where sunk marbles stay visible.
- Camera views are Auto, Whole yard and Close-up.
- The owner's long-term goal is a games portal: hosting on S3, leaderboards and tournaments. Keep builds static, with relative paths.

## Commands
- `npm run dev`: start the dev server. `npm run dev:lan`: also reachable from a phone on the same Wi-Fi.
- `npm test`: run the tests (in PowerShell on Windows; Git Bash fails to run Vitest here).
- `npm run test:browser`: build, then drive real Chrome on phone and desktop sizes, and once against the computer (`scripts/smoke-test.mjs`; set `CHROME_PATH` if Chrome is not found).
- `npm run build`: typecheck and build.
- `npm run package`: build and zip `dist/` into `release/`. `npm run deploy:s3`: build and upload to S3 (AWS CLI, `S3_BUCKET`, optional `S3_PREFIX`, `CLOUDFRONT_ID`, `-- --dryrun`). `npm run icons`: repaint `public/icons/`.
- Visual checks: drive installed Chrome with puppeteer-core, using `--use-angle=d3d11` and `page.emulate` for phone sizes (390×844, 844×390).
