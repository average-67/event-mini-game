# The game

## Rules

| Kind of call | What the player does | What it pays |
| -- | -- | -- |
| Type | Types 1 to 3 answers of their own | The rarity of each, averaged |
| Shoot | Hits one rare answer among 5 to 8 moving targets | Its rarity, a wolf pays 0 |
| Hunt | Hits the 2 to 5 answers that do not fit | An equal part of 1,000 for each wolf |
| Hide | Hits the three favourites of the flock among 6 | 300 each, and 100 more if the first is the top one |
| Take | Takes one of two sides | The smaller side pays more |
| Secret | Finds one hidden answer in up to six guesses | 1,000, less 120 for each guess after the first |

| Mode | Calls | Clock per call | Gets harder by |
| -- | -- | -- | -- |
| Mix, daily | 7, the last one double | 8 to 22 s | Level 1 to 5, one answer to several, with one light call before the end |
| Type it | 6, the last one double | 16 to 28 s | Level 1 to 5, one answer to three |
| Shoot | 7, the last one double | 12 to 14 s | Level 1 to 5, one wolf to four |
| Secret | 3, the last one double | 45 to 55 s | Better known answers first, any answer at the end |
| Wolf hunt | 6, the last one double | 10 to 14 s | Level 1 to 5, two wolves to five |
| Hide | 6, the last one double | 12 s down to 10 s | Level 1 to 3 |
| Chase | up to 20, three lives | 13 s down to 7 s | The points a call needs: 150, then 50 more each time, up to 800 |
| Two players | 6 | 13 to 14 s | Level 1 to 5, in pairs, so that both are the sheep on the same level |

The rules are pure functions in [game.py](../backend/src/offmeta/game.py): no database and no clock, so tests cover them directly.

## Why it is built this way

- **Typing is the hard part.** Targets show the right answers, so a player only has to recognise them. An empty line asks what they know. A miss costs time and nothing else, so people keep trying.
- **It rises, then lets go, then rises again.** Each call of a mix is harder than the last, one light question comes sixth, and the hardest comes at the end for double points.
- **The rule turns around.** After four calls of avoiding the crowd, Hide asks for the crowd. It is the same knowledge used the other way.
- **Secret turns knowledge into deduction.** A guess says what it has in common with the hidden answer: "that can fly" yes, "that starts with D" no. Names are offered while typing, so a player who knows little can still reason. In a simulation somebody who only guesses what still fits needs two to four guesses.
- **Chase meets every player at their level.** It starts easy and rises until it is too much. In a simulation a weak player lasts about 7 calls and a very good one about 19.
- **Two players play each other.** The wolf wins by reading the person beside them, not by knowing more.

## What a pick pays

- **Rarity, 100 to 1,000.** Of the right answers in play, the one most people pick gives 100 and the rarest 1,000. The others lie between, on a logarithmic scale.
- **Hand, up to 200.** 100 for a hit in the centre, 100 for speed; typed answers have speed only. Except when shooting, it shrinks with the points of the answer, so being fast at the wrong thing pays nothing. Duels leave it out.

How often an answer is picked is `(picks + 12 × guess) / (shown + 12)`. The guess is ours, from 4% to 60% by the answer's place in its list. After about a dozen showings real picks weigh more than it does, and each new showing makes the older ones count 2% less. After each call the card says whether a share is still our guess or from how many answers it comes. Hunts, hiding and secrets do not count as picks, because there the player is not saying what they would choose. Typed answers are counted apart from shot ones.

## Rating and ranks

A rating starts at 1,000 and moves towards `600 + 1,400 × share of a perfect run`: half the way in the first run, 30% in the next two, 15% after that. One lucky run does not make a rank, and a ranked run left in the middle counts as it stands. In a simulation, knowing more always gives a higher rating: from about 1,150 to 1,700 in the mix, 840 to 1,530 when typing and 1,250 to 1,880 when shooting. Chase, hunt, hide and duels are practice and do not move the rating.

Each world has its own rating and its own rank, because knowing one game says little about another. Until the first ranked run the player is unranked there. [ladder.py](../backend/src/offmeta/ladder.py) spreads the ranks evenly between 700 and 1,700 and shows 0 to 99 points to the next step. Ours has seven ranks: Flock, Stray, Drifter, Maverick, Outlaw, Black sheep, Offmeta. A pack can bring its own `[ladder]` with names, colours, divisions and the name of the points.

## Questions

Each world has 19 topics and 14 either-or questions in one file, such as [avenue.toml](../backend/src/offmeta/worlds/avenue.toml): right answers from the obvious to the rare, and wolves that sound right. [bank.py](../backend/src/offmeta/bank.py) adds conditions a program can check, such as "that starts with S" or "with 7 letters or more". That is how 95 topics become more than 5,000 questions. Typed answers are matched without regard to case, articles and plurals, and one wrong letter is forgiven in longer words. Most topics also have a list of further right answers, so that a good answer is rarely refused. Tests check that no answer is right and a wolf at once, and the lists went through a separate review for wolves that somebody could defend.

Questions have five levels, from what everybody knows to what few do. The card shows the hardness as a rank of the world's ladder, so a player sees at once what a question is made for. A run does not repeat a topic within a few calls.

`OFFMETA_PACKS` names a folder with other packs. These can be tables of facts instead of word lists: each answer has tags, and [facts.py](../backend/src/offmeta/facts.py) asks for one fact ("A planet made of rock") or two at once, takes answers that are half right as wolves, and sorts everything into five levels of 200 questions. A table marked `secret = true` can hide one of its answers.

To add a topic, add it to a world's file and run `uv run pytest`.

## A fair board

The server holds the answers, the clock and the score. The browser gets the question and the targets, never which ones are wolves, and sends back only what was shot. It also reports the aim and the time of a shot. The time is checked against the server's own clock, less four seconds for reading and the network; the aim cannot be checked, so a cheater could win about 130 points a call. A ranked run that is left counts as it stands once the player starts another, so bad runs cannot be thrown away. The one thing that is free is leaving at the first question. There are no accounts, so somebody can look at the daily as one player and play it as another: give prizes for the mix, where every run asks something else. The player's id is a random secret of the browser and never leaves the server in an answer.

## Look and sound

- One black sheep, one flock, one wolf: the same three figures explain the rules, show the result and carry the rank (each world has a badge in its own shape; the upper ranks get wings, the top a crown). Each world gives the wolf a name and a hat of its own, such as the Stalker or the Bounty Hunter. They are our own archetypes, not characters of any game.
- Near-black cards and one accent per world. Each world cuts its cards in its own shape: carved, sliced, deco, stencilled or riveted. Browsers without `corner-shape` show plain round corners. The picture behind them is 480 × 270 pixels, drawn in code.
- The bar at the bottom is laid out the way players of each kind of game know it: a portrait with round slots, a big health number beside the ammunition, plates over the cash. It shows the same everywhere: health (what the run can still be worth, or the lives in a chase), the dog, the shots left and the score.
- Each world moves its targets in its own way, and draws what carries them: lane troops that march, crates to peek from, signs on a cable, parachutes, drones. They never overlap.
- A session stays under three minutes, and every answer can be skipped after 0.7 s.
- With reduced motion set in the system, targets stand still. Number keys, Tab and Enter work without a mouse. The browser tests check every screen for accessibility.

## Parts

`backend/` is Python with FastAPI and one SQLite file. `frontend/` is React with TanStack Router and Query, Tailwind and Vite. The arena moves the targets itself, by one CSS transform per frame, so there is no game engine to load: the whole app is about 115 kB compressed, without the fonts.
