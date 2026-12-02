# Desi Kanchay — Match Rules

This is the reference specification for the game's rules. Any version of the
game — this HTML5 build or a future 3D build — should behave as described here.
Numeric values are defaults from `src/core/MatchRules.ts` and can be configured.

## Setup

- Two players (default: **Ahmed** and **Ayesha**), each with their own striker marble.
- **7 target marbles** are placed inside a chalk circle, arranged in one of three layouts:
  - **Classic** — a plus-shaped cross around the gaddha.
  - **Gate** — two rows forming a gate in front of the gaddha, with one guard behind it.
  - **Split** — a diamond of four on the left and a triangle of three on the right.
- The **gaddha** (a small hole) is at the centre of the circle.

## Turns and shots

- The match has **12 shared shots**. Players alternate every shot (6 each). **Ahmed shoots first.**
- Scoring does **not** give an extra shot; the turn always passes to the other player.
- Before each shot, the active player places their striker anywhere on the
  **shooting ring**, just outside the chalk circle.
- Only the active player's striker is in play.
- A shot ends only when every marble has stopped moving. No new shot can start before then.
- A shot that touches nothing is valid; it simply uses up the shot.

## Scoring

| Event | Points |
|---|---|
| Target marble comes to rest with its centre **outside** the chalk circle (knockout) | **+1** |
| Target marble drops into the **gaddha** | **+3** |

- Scored marbles are removed from play.
- One shot can score several marbles; each scores separately.
- A marble can never be scored twice.

## Fouls

- **Striker falls into the gaddha:** foul. The shot is used up and nothing scored on that shot counts.

## End of the match

1. A player who reaches **5 points** wins immediately.
2. If every target marble has been cleared, the higher score wins.
3. If all 12 shots are used, the higher score wins.
4. If the scores are level when the shots run out: **sudden death**, with one shot each
   (Ahmed first) until one player leads after a pair of shots.

## Open details to settle during Milestone 3

- Sudden death if no target marbles remain while scores are tied (proposed: declare a draw).
- Knocked-out marbles that roll back into the circle before stopping are judged by where they finally stop (proposed).
