# The game

## Rules

|  | Climb and daily | Survival | Duel |
| -- | -- | -- | -- |
| Calls | 7 | up to 20 | 5 |
| Targets | 5 to 8 | 5 to 8 | 5 to 8 |
| Wolves among them | 1 to 4 | 1 to 4 | 1 to 4 |
| Clock | 12 to 14 s | 13 s, down to 7 s | 12 to 14 s |
| Last call | double |  | double |

The rules are pure functions in [game.py](../backend/src/offmeta/game.py): no database and no clock, so tests cover them directly.

## What a pick pays

- **Rarity, 100 to 1,000.** Of the right answers on the screen, the one most people pick gives 100 and the rarest 1,000. The others lie between, on a logarithmic scale.
- **Hand, up to 200.** 100 for a hit in the centre, 100 for speed. Too little to save a common answer, enough to split two good players. Duels leave it out.

How often an answer is picked is `(picks + 12 × guess) / (shown + 12)`. The guess is ours, from 4% to 60% by the answer's place in its list. After about a dozen showings real picks weigh more than it does, and each new showing makes the older ones count 2% less.

## Rating and ranks

A rating starts at 1,000 and moves towards `600 + 1,400 × share of a perfect run`: half the way in the first run, 30% in the next two, 15% after that. One lucky run does not make a rank, and a climb left in the middle counts as it stands. In a simulation of 3,000 runs per type of player, a player who shoots at random ends as a Stray, a casual one as a Maverick, a good one as a Black sheep and a very good one as Offmeta.

Flock 0, Stray 900, Drifter 1,050, Maverick 1,200, Outlaw 1,350, Black sheep 1,500, Offmeta 1,650.

## Questions

Each world has 14 topics in one file, such as [avenue.toml](../backend/src/offmeta/worlds/avenue.toml): right answers from the obvious to the rare, and wolves that sound right. [bank.py](../backend/src/offmeta/bank.py) adds conditions a program can check, such as "that starts with S", "with a double letter" or "with 7 letters or more". That is how 70 topics become more than 5,100 questions. Tests check that no answer is right and a wolf at once, and the lists went through a separate review for wolves that somebody could defend.

Questions go from level 1 (a plain topic) to level 6 (narrow conditions). A run does not repeat a topic within seven calls.

To add a topic, add it to a world's file and run `uv run pytest`.

## A fair board

The server holds the answers, the clock and the score. The browser gets the question and the targets, never which ones are wolves, and sends back only what was shot. It also reports the aim and the time of a shot, so a cheater could win at most those 200 points a call. There are no accounts, so somebody can look at the daily as one player and play it as another: give prizes for climbs, where every run asks something else. The player's id is a random secret of the browser and never leaves the server in an answer.

## Look and sound

- One black sheep, one flock, one kind of wolf: the same three figures explain the rules, show the result and carry the rank (the wool gets darker, and the top rank wears a crown).
- Near-black cards and one accent per world. The picture behind them is 480 × 270 pixels, drawn in code.
- Each world moves its targets in its own way: lanes that march, defenders that peek, signs that swing, parachutes, drones. They never overlap.
- A session stays under three minutes, and every answer can be skipped after 0.7 s.
- With reduced motion set in the system, targets stand still. Keys 1 to 8, Tab and Enter work without a mouse. The browser tests check every screen for accessibility.

## Parts

`backend/` is Python with FastAPI and one SQLite file. `frontend/` is React with TanStack Router and Query, Tailwind and Vite. The arena moves the targets itself, by one CSS transform per frame, so there is no game engine to load: the whole app is about 115 kB compressed, without the fonts.
