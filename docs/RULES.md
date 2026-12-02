# Desi Kanchay — Match Rules

This is the reference specification for the game's rules. Any version of the
game — this HTML5 build or a future 3D build — should behave as described here.
Numeric values are defaults from `src/core/MatchRules.ts` and can be configured;
the setting that controls each rule is shown in `code`.

## Setup

- Two players (default: **Shan** and **Asfand**), each with their own striker marble.
- **7 target marbles** are placed inside a chalk circle, arranged in one of three layouts:
  - **Classic** — a plus-shaped cross around the gaddha.
  - **Gate** — two rows forming a gate in front of the gaddha, with one guard behind it.
  - **Split** — a diamond of four on the left and a triangle of three on the right.
- The **gaddha** (a small hole) is at the centre of the circle.

## Turns and shots

- The match has **12 shared shots** (`sharedShots`). Players alternate every shot (6 each).
- **Alternate break:** Shan shoots first in the first match; after every finished match
  the other player shoots first in the next one.
- Scoring does **not** give an extra shot; the turn always passes to the other player
  (`extraShotOnScore: false`).
- **Where you shoot from:** for their first shot, each player places their striker
  anywhere on the **shooting ring**, just outside the chalk circle.
- After that, a player shoots from **wherever their striker stopped**, however far
  away. The striker leaving the circle is never a penalty and never scores; a long
  way out simply makes the next shot harder.
- A striker that stops **inside the shooting ring** (including inside the chalk
  circle) is moved straight back out onto the ring, at the same angle, so nobody ever
  shoots from among the marbles. (`src/core/strikerStart.ts`)
- After a **foul** the striker goes back onto the ring and may be placed again; after a
  **re-rack** both players place their strikers on the ring again.
- Only the active player's striker is in play. The other player's striker is shown,
  faded, where they will shoot from, but it is not an obstacle.
- A shot ends only when every marble has stopped moving. No new shot can start before then.
- A shot that touches nothing is valid; it simply uses up the shot.

## Scoring

| Event | Points |
|---|---|
| Target marble comes to rest with its centre **outside** the chalk circle (knockout) | **+1** (`knockoutPoints`) |
| Target marble drops into the **gaddha** | **+3** (`gaddhaPoints`) |

- Knockouts are judged where the marble **finally stops**: one that leaves the circle
  and rolls back in does not count.
- A marble exactly on the chalk line is still in.
- Scored marbles are removed from play.
- One shot can score several marbles; each scores separately.
- A marble can never earn points twice.

## The gaddha

- The gaddha is a shallow bowl: the hole plus a sloped rim. A marble that stops on the
  rim rolls in.
- Marbles that drop in **stay in the bowl**, in view, until the marbles are re-racked
  (or until they go back into the circle after a foul).
- A marble whose centre passes over the hole drops in if it is moving slowly;
  a fast marble skips across. (Tuning: `GADDHA_PHYSICS` in `src/config/gameConfig.ts`.)

## Fouls

- **Striker falls into the gaddha:** foul (`strikerInGaddhaIsFoul`). The shot is used up
  and nothing scored on that shot counts.
- Target marbles knocked out or sunk on a foul shot **go back into the circle**
  (`foulReturnsMarbles`): each returns to its starting spot, or to the nearest free spot
  if another marble is there. Returned marbles are never placed on the gaddha's rim.
  *Why:* otherwise a leading player could foul on purpose to clear marbles and run out the game.

## End of the match

1. **Winning score.** Reaching **5 points** (`winningScore`) wins, with **equal turns**
   (`equalTurns`): if the player who reached 5 has taken one more shot than the opponent,
   the opponent first gets a **reply shot**. The higher score after the reply wins;
   if the reply levels the scores, the match goes to sudden death.
   No reply is possible if the winning shot cleared the last marble.
2. **Marbles cleared.** If every target marble has been cleared, the higher score wins.
   With the default points this can never be level (7 marbles worth 1 or 3 always add up
   to an odd total). With custom rules, a level clear **re-racks** all 7 marbles and
   play continues — regular shots if any remain, otherwise sudden death.
3. **Shots used up.** If all 12 shots are used, the higher score wins.
4. **Sudden death** (`tieBreak: 'sudden-death'`) when the scores are level: one shot each,
   the match's first shooter first, until one player leads after a complete pair.
   Sudden death never gives extra shots. If the marbles run out during sudden death,
   a player who is ahead wins; if level, the marbles are re-racked.

With `tieBreak: 'draw'`, any level finish is a draw instead of sudden death or a re-rack.

## Design notes (Milestone 3)

These decisions were checked by simulating hundreds of matches headlessly with the real
physics and a computer player with human-like aim (a few degrees of error):

- **Scoring pace:** matches last about 9 shots; roughly half of all shots score, with about
  one gaddha per match. Most matches end by someone reaching 5. The agreed values
  (5 to win, +1, +3) give a good pace and were kept.
- **First-shooter edge:** the player who shoots first wins about 51–55% of matches,
  because they always face a slightly fuller table each round. The **alternate break**
  evens this out over a session. **Equal turns** makes sure both players get the same
  number of shots when someone wins on points; in the simulation it made no measurable
  difference to who wins, but it is the fairer rule and creates a "last chance" moment.
