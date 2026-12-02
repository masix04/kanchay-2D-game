# Desi Kanchay: notes for Claude

Desi Kanchay ("Bantay / Marbles game") is a traditional Pakistani courtyard marbles game for desktop and mobile browsers. It is built with TypeScript, Phaser 3.90, standalone Matter.js 0.20, Vite and Vitest. The name lives only in `src/config/brand.ts`. The default players are **Shan** (blue, `p1`) and **Asfand** (pink, `p2`).

## Workflow (the owner's rules)
- The work runs in 7 milestones: 1 Foundation, 2 Gameplay prototype, 3 Rules, 4 Environment and visuals, 5 UX, 6 Audio, 7 Testing and optimization.
- After each milestone, report what was built, the changed files, how to run and test it, and known limitations. Then **wait for approval** before starting the next one.
- Ask about any unclear match rules before settling them. Don't overwrite files without reading them first. Commit only when asked.
- **Status (2026-12-02):** all 7 milestones are done. Commit messages carry no Claude co-author or signature lines (the owner asked for this).

## Architecture rules
- `src/core/` and `src/config/` must stay free of Phaser and Matter.js imports. So must `src/input/AimModel.ts`, `src/input/StrikerControl.ts`, `src/presentation/art/` and `src/ui/`. A test in `tests/architecture/` enforces this, because a 3D port will reuse that code.
- All units are cm on the X/Z ground plane, and +Z is the near side. Physics runs at a fixed 240 Hz step through the `PhysicsWorld` interface.
- The HTML UI (`src/ui/`) talks to the game only through `src/presentation/GameUiPort.ts`.
- The rules are in `docs/RULES.md`. The plan for the separate Three.js game, *Kanchay 3D*, is in `docs/KANCHAY_3D_HANDOFF.md`; a shared doc version is at https://claude.ai/artifact/RwiAEbpy8Wd4N8bb6TnFeK.

## Decisions made so far
- 7 targets, 12 shared shots, +1 knockout, +3 gaddha, first to 5.
- Equal turns: the opponent gets a reply shot. Sudden death on a tie. The first shooter alternates each match.
- A striker in the gaddha is a foul and the marbles go back. A level clear re-racks the marbles.
- The striker is played from where it stops. If it stops inside the shooting ring, it is pushed out onto the ring. It is placed freely on the ring for the first shot, after a foul and after a re-rack.
- Aim works by dragging back from anywhere. The gaddha is a bowl where sunk marbles stay visible.
- Camera views are Auto, Whole yard and Close-up.
- The owner's long-term goal is a games portal: hosting on S3, leaderboards and tournaments. Keep builds static, with relative paths.

## Commands
- `npm run dev`: start the dev server. `npm run dev:lan`: also reachable from a phone on the same Wi-Fi.
- `npm test`: run the tests (in PowerShell on Windows; Git Bash fails to run Vitest here).
- `npm run test:browser`: build, then drive real Chrome on phone and desktop sizes (`scripts/smoke-test.mjs`; set `CHROME_PATH` if Chrome is not found).
- `npm run build`: typecheck and build.
- Visual checks: drive installed Chrome with puppeteer-core, using `--use-angle=d3d11` and `page.emulate` for phone sizes (390×844, 844×390).
