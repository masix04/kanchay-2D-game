# Desi Kanchay — Match Rules

This is the reference specification for the game's rules. Any version of the
game — this HTML5 build or a future 3D build — should behave as described here.
Numeric values are defaults from `src/core/MatchRules.ts` and can be configured;
the setting that controls each rule is shown in `code`.

## Setup

- Two players (default: **Shan** and **Asfand**), or one player against the **computer**
  (Easy, Medium or Hard). The computer is always player 2.
- Each player has their own **striker** marble and picks its type before the match:

  | Striker | Size (radius) | Weight | Launch speed | In short |
  |---|---|---|---|---|
  | **All-round** | 1.45 cm | 8 | ×1.00 | Balanced |
  | **Heavy** | 1.75 cm | 13 | ×0.90 | Hits harder, rolls less far |
  | **Light** | 1.20 cm | 5 | ×1.12 | Rolls farther, hits softer |

  (A target marble has a radius of 1.2 cm and weighs 5. Values are in `src/config/strikers.ts`.)
- Each player also picks how their striker **looks**: Classic (their own colour), Tiger eye,
  Ocean swirl, Candy stripe, Pearl, Night sky or Emerald (`src/config/strikerDesigns.ts`).
  The look changes nothing in play.
- The **gaddha** (the pit) is at the centre of the courtyard.
- **7 target marbles** are placed around it, in one of three layouts:
  - **Classic** — a plus-shaped cross around the gaddha.
  - **Gate** — two rows forming a gate in front of the gaddha, with one guard behind it.
  - **Split** — a diamond of four on the left and a triangle of three on the right.
- The **ground** is one of (`src/config/grounds.ts`):
  - **Open** — nothing in the way.
  - **Stone & bumps** (default) — one small stone off to the side, and two low bumps.
  - **Bricks** — three bricks and two sticks.
- There is no chalk circle or ring. The only mark on the ground is the straight
  **throwing line** on the near side, close to the marbles.

## Turns and shots

- The match has **24 shared turns** (`sharedShots`). Players alternate.
- **Bonus shot:** a shot that sinks a marble lets the same player shoot again
  (`extraShotOnScore`). The bonus shot does not use up one of the 24 turns, and it is
  played from further off (see below).
- **Alternate break:** player 1 shoots first in the first match; after every finished
  match the other player shoots first in the next one.
- **First shot:** each player's first shot is from the **throwing line**; they slide their
  striker anywhere along it (by dragging the striker itself).
- **After that**, on every turn (turns after a foul included), the player picks their
  striker up and puts it down **close beside any marble**: at most **6 cm** between the
  striker and the marble (`PLACEMENT.nearReach` in `src/config/gameConfig.ts`), on any
  side. It may not touch a marble, and may not be put on the gaddha's bowl, a stone, a
  brick, a stick or a bump. The game starts it beside the marble nearest to where it
  last stopped.
- **On a bonus shot** the striker goes down **one hand-span** from the marbles instead:
  the gap to the nearest marble must be between **18 and 20 cm** (`PLACEMENT.handSpan`,
  `PLACEMENT.handBand`). It may not be closer than that to any marble. The game shows two
  faint rings round each marble; the striker goes between them.
  *Why:* with the striker right beside a marble, nearly every shot scores, and the first
  player usually won in one run of bonus shots (see the pacing notes below).
- After a **re-rack**, and when the **tie-break** starts, both players shoot from the line
  again.
- Only the active player's striker is in play; the other player's striker is off the ground.
- A shot ends only when every marble has stopped moving. No new shot can start before then.
- A shot that touches nothing is valid; it simply uses up the turn.

## Scoring

**The gaddha is the only way to score.** Each target marble that drops into it is
**+1** (`gaddhaPoints`).

- A marble knocked far away does not score. It stays where it stops and can be played at again.
- Sunk marbles are removed from play.
- One shot can sink several marbles; each scores separately.
- A marble can never earn points twice.

## The gaddha

- The gaddha is a shallow bowl: the hole plus a sloped rim. A marble that stops on the
  rim rolls in.
- A marble whose centre passes over the hole drops in if it is moving slowly enough;
  a fast marble skips across. (Tuning: `GADDHA_PHYSICS` in `src/config/gameConfig.ts`.)
- Marbles that drop in **stay in the bowl**, in view, until the marbles are re-racked
  (or until they come back out after a foul).

## Stones, bricks, sticks and bumps

- They never move.
- Marbles and strikers bounce off stones, bricks and sticks, so these can block a shot or
  be used for a bank shot.
- A **bump** is a low mound of earth. Marbles roll over it, but its slopes push them
  away from its top, so it bends a marble rolling past and turns back a slow one rolling
  straight at it. A marble left on a bump's side rolls off.
- A marble or striker that is put down on the ground is never placed on any of them.

## Fouls

- **Striker falls into the gaddha:** foul (`strikerInGaddhaIsFoul`). The turn is used up,
  nothing sunk on that shot counts, and there is no bonus shot. The striker comes back out
  for the player's next turn.
- Target marbles sunk on a foul shot **come back out** (`foulReturnsMarbles`): each returns
  to its starting spot, or to the nearest free spot if something is there. Returned marbles
  are never placed on the gaddha's rim.
  *Why:* otherwise a leading player could foul on purpose to use up marbles and end the game.

## End of the match

1. **Winning score.** Reaching **4 points** (`winningScore`) wins at once. That is more
   than half of the 7 marbles, so the opponent could never catch up.
2. **Turns used up.** After all 24 turns, the player with more marbles wins.
3. **Tie-break** (`tieBreak: 'closest-striker'`) when the scores are level after the turns:
   - Both strikers go back to the throwing line and each player gets **one last shot**,
     the player who shot first in this match going first. There are no bonus shots.
   - If one player now has more marbles, they win.
   - Otherwise the player whose **striker stopped closest to the gaddha** wins.
   - A striker that fouled counts as the farthest possible. If both foul, each player
     shoots once more.
   - If the marbles run out during the tie-break, a player who is ahead wins; if level,
     the marbles are re-racked.

### Other settings

These are not used by default, but the rules engine supports them:

- `tieBreak: 'sudden-death'` plays pairs of shots until someone has more marbles.
  `tieBreak: 'draw'` ends a level match as a draw.
- `extraShotOnScore: false` passes the turn after every shot. Only then may `equalTurns`
  be turned on, which gives the opponent a **reply shot** when someone reaches the
  winning score having shot once more than them.
- If a custom setup lets all the marbles be cleared with the scores level, they are
  **re-racked** and play continues.

## The computer player

The computer plays by the same rules and the same physics. It chooses a few places to put
its striker (behind each marble as seen from the gaddha, and a little to either side; a
hand-span back on a bonus shot; or places along the line), tries many shots from them "in its head", picks the best one,
then adds a small mistake to its aim and power
(`src/config/computer.ts`):

| Level | Shots it tries | Typical aim mistake | Typical power mistake |
|---|---|---|---|
| Easy | 30 | 3.5° | 10% |
| Medium | 80 | 1.8° | 5% |
| Hard | 170 | 0.6° | 2% |

In the tie-break it also knows that a striker stopping near the gaddha can win.

## Design notes

- **Why first to 4:** 4 is more than half of the 7 marbles, so once a player has 4 the
  opponent cannot catch up. The match can stop right there, and no reply shot is needed.
- **Why the first shooter alternates:** shooting first is an advantage (see below), so
  the break passes to the other player after each match to even it out over a session.
- **Measured pacing** (2026-12-03). The computer played itself, covering every layout and
  ground. "Shots" includes bonus shots. Every match finished.

  With the striker right beside a marble on **every** shot, bonus shots included (36 matches
  per level), nearly every shot scored and the first shooter usually won in one run of bonus
  shots:

  | Level | Shots per match | Marbles sunk | First shooter wins | Reached 4 / turns used up / closest striker |
  |---|---|---|---|---|
  | Easy | 4.6 | 4.2 | 81% | 36 / 0 / 0 |
  | Medium | 4.1 | 4.1 | 75% | 36 / 0 / 0 |
  | Hard | 3.7 | 4.2 | 86% | 36 / 0 / 0 |

  With **bonus shots from a hand-span away** (the current rule; 18 matches per level):

  | Level | Shots per match | Marbles sunk | Fouls per match | First shooter wins | Reached 4 / turns used up / closest striker |
  |---|---|---|---|---|---|
  | Easy | 8.8 | 5.2 | 0.2 | 78% | 18 / 0 / 0 |
  | Medium | 6.9 | 5.1 | 0 | 61% | 18 / 0 / 0 |
  | Hard | 5.1 | 4.6 | 0 | 56% | 18 / 0 / 0 |

  The hand-span rule breaks up the runs: at Medium and Hard the first shooter's edge is much
  smaller. Matches are still short, because a turn's first shot, from right beside a marble,
  nearly always scores. (Under the earliest rule, where the striker was played from where it
  stopped, matches took 19–26 shots.) The samples are small, and people miss more than the
  computer does. Longer matches would need a further change, such as a larger gap on every
  turn; that is for the owner to decide.
