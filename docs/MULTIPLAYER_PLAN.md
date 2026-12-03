# Desi Kanchay — Online Play Plan

**Goal:** two friends, each on their own phone or computer, anywhere, play a match together.
One makes a room and sends a link (for example on WhatsApp); the other opens it and they play.

**Status:** plan only, written 2026-12-03. Nothing is built yet. Section 12 lists the choices
to agree. Once they are agreed (or changed), work starts at milestone O1.

**In short:**

- A tiny room server on **Cloudflare Workers + Durable Objects** passes each shot between
  the two players and keeps the official score. It is free up to about 3,000 matches a day.
  Above that, the paid plan is **$5 a month**.
- The game itself stays a static website, as it is today.
- No accounts, no passwords and no emails. Only the names the players type are used.
- Much of the code needed already exists, because the computer opponent already plays
  "through the same controls as a person". An online friend plugs in the same way.

---

## 1. What the players get

1. On the start screen, *Opponent* gets a new choice: **Friend online**. The existing
   choices stay: *Friend on this device* and *Computer*.
2. **Make a room** shows a link such as `https://…/?room=K7QP4M`. Next to it are
   **Copy** and **Share** buttons; Share opens WhatsApp, SMS and the like on phones.
3. The friend opens the link, types a name, picks their striker and its look, and presses
   **Join**. The room maker sees "Asfand joined" and presses **Play**.
4. During the match, each player sees the other one:
   - put the striker down,
   - pull back (the pull is shown live, like the computer's),
   - and shoot.

   The marbles roll on both screens. Scores, bonus shots, fouls and the tie-break work
   exactly as in [RULES.md](RULES.md).
5. Only the player whose turn it is can touch the striker. The other sees
   "Shan's turn…".
6. If a phone loses signal, the game reconnects by itself and carries on from the same
   point. If the friend is gone for long, the player still there can claim the win (see
   section 12).
7. At the end: **Play again** in the same room. The first shot alternates, as it already does.

## 2. Requirements

| # | Requirement | How the plan meets it |
|---|---|---|
| R1 | Works on phones and computers, Android, iPhone and desktop browsers | Plain WebSocket (a connection that stays open so messages arrive at once); every modern browser has it |
| R2 | Works on Wi-Fi and mobile data, through home routers | The server relays every message; no direct phone-to-phone connection is needed |
| R3 | Both screens always agree on positions and score | The shooter's device sends the final positions; the server keeps the official score (section 5) |
| R4 | A shot looks live on the friend's screen | The shot itself (place, angle, power) is sent the moment it is released; the friend's device plays the same physics at once |
| R5 | Survives a dropped connection or a reloaded page | The room stores the match record; a returning player gets the full state back |
| R6 | Low cost | $0 at the start (section 4) |
| R7 | No personal data | Display names only; rooms are deleted 24 hours after last use; no accounts, emails or logs of players |
| R8 | Fits the games-portal plan (S3, leaderboards) | The game stays static with relative paths; the server address is a setting; match records match the `MatchRecord` idea in [KANCHAY_3D_HANDOFF.md](KANCHAY_3D_HANDOFF.md) §10.3 |
| R9 | Kanchay 3D can reuse it | Message formats and the room client are kept free of Phaser and Matter.js, enforced by the architecture test |
| R10 | One device or computer play still works with no internet | Online code loads only when *Friend online* is chosen |

## 3. Options compared

| Option | Cost to start | Good | Problems |
|---|---|---|---|
| **A. Cloudflare Workers + Durable Objects** (chosen) | **$0**, then $5/month | No server to look after; WebSockets built in; written in TypeScript like the game; each room keeps its own state; can also host the game files for free | Needs a Cloudflare account; wrangler (their tool) needs Node 22.12 or newer |
| B. Phone-to-phone (WebRTC, e.g. PeerJS) | $0 | No game server | Some mobile networks block direct connections, which then need a paid relay (a "TURN" server); nowhere to keep the match if a phone drops; no path to leaderboards |
| C. Firebase Realtime Database / Supabase Realtime | $0 on free tiers | Hosted, well known | Built for storing data, not for turns: checking whose turn it is becomes complicated security rules; adds a large SDK to the download; Supabase pauses free projects after a week without use |
| D. Own Node server (Colyseus or plain `ws`) on a small VPS | about $4–6/month | Full control | A machine to update, secure and restart; costs money from day one |
| E. AWS API Gateway WebSockets + Lambda + DynamoDB | pennies at low use | Same cloud as the S3 portal plan | Three services and their permissions to set up and connect; more work for the same result; a good move *later* if the portal goes all-AWS |

**Why A:**

- It is the cheapest: $0, with no machine to run.
- It is the simplest to keep running.
- It matches what the game needs: a turn-based room that remembers its match.

The room logic is written as a plain class (section 8), so it could later move to option D
or E without changing the game.

## 4. Cost

| Item | Free plan | When it starts costing |
|---|---|---|
| Room server (Workers + Durable Objects) | 100,000 requests per day; a match uses about 25 (see below) | Over about 3,000 matches a day: Workers Paid, **$5/month** (includes 10 million requests a month) |
| Hosting the game files on the same Worker | Requests for static files are free and unlimited | Never |
| Room storage | A few kB per room, deleted after 24 h | Not in practice |
| Domain name (optional) | Uses a free `*.workers.dev` address | About $10/year for your own name |

How a match comes to about 25 requests:

- Opening a connection counts as 1 request, so the two players cost 2.
- Messages from the players count as 1 request for every 20. A match has about 12 shots.
  Each shot sends about 30 messages (the live pull at 8 updates a second, placing, the shot
  and its result), so a match is about 360 messages, or about 18 requests.
- Messages from the server to the players are free.
- The room is built with Cloudflare's "hibernation" feature: it sleeps between messages, so
  waiting time is not charged.

Prices are from Cloudflare's pricing pages on 2026-12-03; check them again when signing up.

## 5. How it works

```
 Shan's phone                     Cloudflare                     Asfand's phone
 (game, static)            Worker  ──►  Room "K7QP4M"            (game, static)
                                   (a Durable Object: one
     ── place / pull ──────────►   small program + storage  ───────► shown live
     ── SHOT (spot, angle, power) ►  per room)  ─────────────────► plays the same shot
     plays the shot                                               plays the shot
     marbles stop
     ── RESULT (final positions,
        marbles in the gaddha,  ►  checks it, updates the  ───────► moves any marble that
        striker in or out)          official score (core/Match)      differs by a hair to
                                    and stores it                    the official spot
     ◄──────────── TURN (whose turn, scores, bonus shot) ───────────►
```

- **The shooter's device judges its own shot.** Browsers can round some maths (such as
  `Math.sin`) very slightly differently. After a long roll, two phones could then end a
  marble a hair apart, or once in a while one phone could see a marble drop and the other
  not. So both play the shot for the animation, and the shooter's final positions are the
  official ones. The friend's screen snaps to them: usually by nothing, at most by a
  fraction of a millimetre.
- **The server keeps the official score.** It runs the same `src/core/Match.ts` the game
  uses. It has no physics, so it fits Cloudflare's free CPU limit. It feeds the reported
  results in, so it always knows whose turn it is and who has won. A device can never send
  a shot out of turn.
- **If the shooter's result never arrives** (the phone died mid-shot), the friend's device
  sends its own result after 15 seconds, and the server accepts that one.
- **Live pull:** while a player aims, their device sends the pull about 8 times a second.
  The friend's device draws it through `StrikerControl`, exactly as the computer's pull is
  drawn today.
- **Reconnecting:** each device keeps a random player key in `localStorage`. On return,
  the server sends the room's record:
  - the setup,
  - every shot result so far,
  - the current marble positions.

  The game rebuilds the match by replaying those results into a new `Match` (no physics
  needed) and puts the marbles where they lie.
- **Cheating:** the shooter could fake a result. That is acceptable between friends. Ranked
  play later uses the server replay described in the handoff (§10.3).

## 6. Messages

All messages are small JSON. Each carries the version of the message format, so an old
game and a new server can tell they don't match.

| From | Message | Contents |
|---|---|---|
| Player | `hello` | name, striker type, striker look, player key |
| Server | `room` | room code, your seat (`p1` or `p2`), both players, setup, connected or not |
| Room maker | `start` | layout, ground (the maker's choice) |
| Server | `match` | setup, who shoots first |
| Active player | `place` | striker spot (x, z in cm) |
| Active player | `aim` | direction, pull (0–1); 8 per second at most |
| Active player | `shot` | shot number, spot, direction, power |
| Shooter (or fallback) | `result` | shot number, every marble's final x, z; ids in the gaddha; striker in the gaddha?; striker distance to the gaddha |
| Server | `turn` | official scores, next player, bonus shot?, match result if over |
| Server | `away` / `back` | the friend lost connection / returned |
| Either | `rematch`, `claim-win`, `leave` | |
| Server | `error` | `room-full`, `not-your-turn`, `bad-message`, `room-gone`, `old-version` |

**The server rejects:**

- a third player (`room-full`; watching may come later);
- a move from the player who is not shooting;
- numbers out of range: power outside 0–1, a spot outside the courtyard, an unknown marble id;
- messages over 2 kB, or more than 30 a second;
- connections from a web address not on its allow-list.

## 7. Rules that only matter online

These are proposals: confirm them in section 12.

- The room maker is player 1 (blue) and chooses the layout and ground. The friend is
  player 2 (pink). Each player types their own name and picks their own striker and look.
- The room maker shoots first in the first match. After that the first shot alternates
  (the existing rule).
- **Shot timer:** 60 seconds per shot, with a warning at 10 seconds left. If time runs
  out, the turn is used up as if the shot touched nothing. This stops a player stalling
  forever.
- **Friend away:**
  - Their turn timer pauses while they reconnect.
  - After 2 minutes away, the other player may **Claim the win**, or keep waiting.
- A room is deleted 24 hours after it was last used.

## 8. Code changes

New code is kept free of Phaser and Matter.js wherever it can be, so Kanchay 3D can reuse it.

**New files**

| File | What it does |
|---|---|
| `src/net/protocol.ts` | Message types and a checker that rejects bad messages; used by both the game and the server |
| `src/net/RoomClient.ts` | Connects to a room, reconnects by itself, sends and receives messages |
| `src/net/roomCode.ts` | Room codes: 6 characters from `23456789ABCDEFGHJKMNPQRSTUVWXYZ` (no 0/O, 1/I/L) |
| `src/core/matchReplay.ts` | Rebuilds a `Match` from its list of shot results (server, and reconnecting players) |
| `src/config/online.ts` | Server address (`VITE_ROOM_SERVER`), timers, limits |
| `src/ui/onlineLobby.ts` | Make room / share link / waiting / join panels |
| `server/src/RoomLogic.ts` | The room as a plain class: seats, turn checks, score via `core/Match`, records. All the rules, easy to test |
| `server/src/Room.ts` | Cloudflare's Durable Object: a thin wrapper that connects `RoomLogic` to WebSockets, storage and a timer that deletes the room after 24 h |
| `server/src/worker.ts` | Entry point: `POST /api/rooms` makes a room; `GET /api/rooms/:code` opens the connection; all other paths serve the game files |
| `wrangler.jsonc` | Cloudflare settings: the Worker, the Room class, the `dist/` folder of game files |

**Changed files**

| File | Change |
|---|---|
| `src/presentation/scenes/GameScene.ts` | Opponent `online`. A **remote turn**, built like today's computer turn, drives `StrikerControl` from `place` / `aim` / `shot` messages. Local shots are sent. `resolveShot` waits for the official result and moves marbles to it. Resume from a room record |
| `src/presentation/GameUiPort.ts` | `OpponentId` gains `online`; the UI can show the room link, the connection state, "friend away" and the shot timer |
| `src/ui/GameUi.ts`, `src/ui/settings.ts`, `src/ui/ui.css` | Start-screen choice, lobby, HUD connection dot and timer, *Claim the win* |
| `tests/architecture/engineIndependence.test.ts` | Adds `src/net/` and `server/` to the engine-free list |
| `package.json` | Scripts `server:dev`, `deploy`; the new dependencies below |
| `docs/RULES.md`, `README.md`, `CLAUDE.md` | A "Playing online" section, once it is built |

## 9. Tools (exact)

| Tool | Version (2026-12-03) | Used for |
|---|---|---|
| **Node.js 24 LTS** | 24.x | Needed: wrangler needs Node 22.12 or newer, and this PC has Node 20.20. Vite 8, Vitest and the game work on Node 24 too |
| **wrangler** (dev dependency) | 4.170 | Runs the server locally (`wrangler dev`) and publishes it (`wrangler deploy`) |
| **@cloudflare/workers-types** (dev dependency) | 5.20261201 | TypeScript types for the server |
| **partysocket** (dependency, small) | 1.3 | WebSocket client that reconnects by itself, maintained by Cloudflare |
| Cloudflare **Durable Objects**, SQLite storage, WebSocket hibernation | — | One room per object; free plan |
| Existing: TypeScript, Vite, Vitest, puppeteer-core with Edge or Chrome | as now | Build and tests |

No other services and no other paid tools.

## 10. What the owner needs to do

1. Install **Node.js 24 LTS** from nodejs.org (replaces Node 20).
2. Make a free **Cloudflare account** (dash.cloudflare.com). No card is needed for the free
   plan.
3. Once, in the project folder, run `npx wrangler login`. It opens the browser to allow
   access. Claude cannot do this sign-in.
4. Say **"agreed"** to section 12, or change any line.

## 11. Build plan

Same way of working as before: after each milestone, a report (what was built, changed
files, how to test, limits). Then wait for approval.

| Milestone | Builds | Done when |
|---|---|---|
| **O1 Room server** | `protocol`, `roomCode`, `matchReplay`, `RoomLogic`, the Worker and Room; tests | Tests pass; two scripted test players finish a whole match against `npm run server:dev` on this PC |
| **O2 Online match in the game** | Remote turns in `GameScene`, sending shots and results, moving marbles to the official result, resuming after a reload | Two browser windows on this PC play a full match; a test plays a match where one device's physics is deliberately nudged and both still end with identical positions and scores |
| **O3 Lobby and rough edges** | Make / join / share link, waiting screen, connection dot, friend away and claim the win, shot timer, play again; phone layouts | The browser smoke test drives two pages through a shot; switching a phone to airplane mode for 20 s and back resumes the match |
| **O4 Go live** | `npm run deploy` to `https://desi-kanchay.<account>.workers.dev`; tests on real phones: Android + iPhone, Wi-Fi + mobile data, different cities if possible; docs | A full match between two real phones on different networks; RULES, README and CLAUDE.md updated; commit and push when asked |

**Tests added:**

- message checks (good and bad messages);
- every `RoomLogic` rule (seats, turns, timer, away, claim, rematch, fallback result,
  deleting the room);
- the match rebuild from a record;
- the two-device integration test (O2);
- the two-page browser smoke test (O3).

All existing tests must keep passing.

## 12. Choices to agree

Reply "agreed" to accept all of these, or change any line.

| # | Choice | Recommended |
|---|---|---|
| 1 | Room server | Cloudflare Workers + Durable Objects (free) |
| 2 | Where the online game is hosted | On the same Cloudflare Worker, for free, at a `*.workers.dev` address. The S3 plan stays possible later, because the server address is a setting |
| 3 | Who picks layout and ground | The room maker |
| 4 | Seats | Room maker = player 1 (blue) and shoots first in the first match; friend = player 2 (pink) |
| 5 | Shot timer | 60 s per shot; when time runs out, the turn is used up |
| 6 | Friend disconnected | Wait; after 2 minutes the other player may claim the win |
| 7 | Room life | Deleted 24 h after last use |
| 8 | Not in the first version | Watching a match, chat or emojis, playing a stranger (matchmaking), accounts, leaderboards |

## 13. Risks

| Risk | What happens | Handling |
|---|---|---|
| Two browsers' physics differ slightly | A marble ends a hair apart | Official positions from the shooter (section 5); covered by the O2 test |
| Slow network | The friend sees the shot start 0.1–0.3 s late | Turn-based, so it doesn't matter; the result always matches |
| Free daily limit reached | New connections fail until midnight UTC | Very unlikely at first; Cloudflare's dashboard shows usage; switch to the $5 plan if it gets close |
| iPhone Safari closes the connection when the screen locks | Player shows as away | Reconnects on return; the timer pauses while away |
| Cloudflare changes its prices | Higher cost | The room logic is a plain class and can move to a small server or AWS (option D or E) |

## 14. Later

- **Leaderboards and ranked play:** the room already stores each match record. A ranked
  room can replay it on a server in Node with the same physics and publish the server's
  result, as planned in the handoff (§10.3).
- **Playing a stranger:** a waiting list that pairs two players into a room.
- **Watching a match:** extra connections that only receive messages.
- **Kanchay 3D:** reuses `src/net/`, `matchReplay` and the same server unchanged.
