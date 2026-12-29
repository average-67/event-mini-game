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
| Colour | Sees a picture in grey and hits its real colour among 5 | 1,000; on the harder levels 400 for the shade next to it |
| Skin | Sees a close-up and hits its name among 4; a pack can ask for characters, abilities, items and maps the same way | 1,000 |
| Drill | One of the ten skills below | 0 to 1,000, by how well it was done |

| Mode | Calls | Clock per call | Gets harder by |
| -- | -- | -- | -- |
| Ten skills | 10 drills | up to 13.5 s | Does not get harder, so two runs can be compared |
| Mix | 7, the last one double | 8 to 22 s | Level 1 to 5, one answer to several, with one light call before the end |
| Shoot | 7, the last one double | 12 to 14 s | Level 1 to 5, one wolf to four |
| Type it | 6, the last one double | 16 to 28 s | Level 1 to 5, one answer to three |
| Secret | 3, the last one double | 45 to 55 s | Better known answers first, any answer at the end |
| Eye test | 7, the last one double | 10 to 12 s | Shades closer together, close-ups cut tighter |

Six modes and no more, on purpose: a visitor in a queue has to choose within seconds. A daily, a chase, a hunt, hiding and a duel were built and taken out again; hunting and hiding live on as calls of the mix.

The rules are pure functions in [game.py](../backend/src/offmeta/game.py): no database and no clock, so tests cover them directly.

## Ten skills

Each kind of game has ten drills. Before a drill the screen says what to do and why it matters in a match. After the last one a profile shows ten bars, the strongest skill and the one to train next.

| MOBA | What the drill measures | Why it matters |
| -- | -- | -- |
| Dodging | Reaction time to a jump | A quarter of a second decides if the hook lands |
| Skillshots | Hits on a moving wolf with a snowball that needs time to land | You hit where they are going, not where they stand |
| Last hits | Hits in the short moment when the health is under the mark | Gold comes from the last hit |
| Map awareness | Places remembered from one short look | One glance at the small map has to be enough |
| Cooldowns | Clock sums under time | Fight while their escape is still down |
| Target choice | Order from the lowest health to the highest, and speed | One enemy fewer beats three that are hurt |
| Kiting | Hits in the rhythm of closing rings, one place after another | Moving between attacks saves your life |
| Teamfight clicks | Time to find and hit one wolf in a flock | You have to click the right one in a pile of bodies |
| Securing the objective | One hit on health that drops in jumps | Both teams wait for the same last blow |
| Reading pictures | Names given to three pictures | You can only answer what you recognise in time |

| Tactical shooter | What the drill measures | Why it matters |
| -- | -- | -- |
| Holding an angle | Reaction time to a wolf behind a wall | Who shoots first wins the duel |
| Flicks | Time from target to target, far apart | The enemy is rarely where the crosshair is |
| Small corrections | The same with small targets close together | Most missed heads are missed by a finger's width |
| Tracking | Share of the time on a wolf that keeps turning | A spray only works while you stay on the target |
| Holding fire | Wolves hit and sheep spared | A shot at a friend gives your place away |
| Crosshair placement | Time to hit what steps out of a marked edge | Aim at the corner before anyone is there |
| Minimap memory | Places remembered from one short look | The last sighting tells you where to look |
| The bomb clock | Distance from seven seconds, counted in the head | You have to feel if there is time for a full defuse |
| Economy | Buying sums under time | One wrong buy costs the round after it too |
| Reading pictures | Names given to three pictures | You can only answer what you recognise in time |

Two things to know about the numbers. What counts as good in each drill is our own estimate and has not been tested with players yet. And the browser measures the drills, because only it sees the pointer: the server checks the shape of the result and refuses a run that is faster than anyone can play, but it cannot check the hits. The other modes keep their answers on the server.

The aim drills need a mouse or a finger. The drills that ask a question work with the keyboard as well.

The code is in [skills.ts](../frontend/src/lib/skills.ts) (names, reasons, marks) and [drills/](../frontend/src/components/drills) (the drills).

## Why it is built this way

- **Typing is the hard part.** Targets show the right answers, so a player only has to recognise them. An empty line asks what they know. A miss costs time and nothing else, so people keep trying.
- **It rises, then lets go, then rises again.** Each call of a mix is harder than the last, one light question comes sixth, and the hardest comes at the end for double points.
- **The rule turns around.** After four calls of avoiding the crowd, Hide asks for the crowd. It is the same knowledge used the other way.
- **The eye test asks nothing to read.** It is the mode for somebody who plays the game but does not know its numbers: a colour is there or it is not. The card says how many people see it right. Our own packs have drawings in one colour each, so every call is about a colour; a pack with pictures alternates colours and skins.
- **Secret turns knowledge into deduction.** A guess says what it has in common with the hidden answer: "that can fly" yes, "that starts with D" no. Names are offered while typing, so a player who knows little can still reason. In a simulation somebody who only guesses what still fits needs two to four guesses.

## What a pick pays

- **Rarity, 100 to 1,000.** Of the right answers in play, the one most people pick gives 100 and the rarest 1,000. The others lie between, on a logarithmic scale.
- **Hand, up to 200.** 100 for a hit in the centre, 100 for speed; typed answers have speed only. Except when shooting, it shrinks with the points of the answer, so being fast at the wrong thing pays nothing.

How often an answer is picked is `(picks + 12 × guess) / (shown + 12)`. The guess is ours, from 4% to 60% by the answer's place in its list. After about a dozen showings real picks weigh more than it does, and each new showing makes the older ones count 2% less. After each call the card says whether a share is still our guess or from how many answers it comes. Hunts, hiding and secrets do not count as picks, because there the player is not saying what they would choose. Typed answers are counted apart from shot ones.

## Ranks

Every run gets a rank for how it was played: `600 + 1,400 × share of a perfect run`, placed on a ladder from 700 to 1,700. There is no rating that lasts from run to run. At a booth everybody plays once or twice, so a rating would mostly show who had time to play more; a rank per run is fair to the first visitor and the last. The start screen keeps the best rank of a player, and a bad run takes nothing away. In a simulation, knowing more always gives a higher value: from about 1,150 to 1,700 in the mix, 840 to 1,530 when typing and 1,250 to 1,880 when shooting.

Each world has its own ladder, because knowing one game says little about another. [ladder.py](../backend/src/offmeta/ladder.py) spreads the ranks evenly and shows 0 to 99 points to the next step. Ours has seven ranks: Flock, Stray, Drifter, Maverick, Outlaw, Black sheep, Offmeta. A pack can bring its own `[ladder]` with names, colours, divisions and the name of the points.

## Questions

Each world has 19 topics and 14 either-or questions in one file, such as [site.toml](../backend/src/offmeta/worlds/site.toml): right answers from the obvious to the rare, and wolves that sound right. [bank.py](../backend/src/offmeta/bank.py) adds conditions a program can check, such as "that starts with S" or "with 7 letters or more". That is how 38 topics become more than 2,000 questions. Typed answers are matched without regard to case, articles and plurals, and one wrong letter is forgiven in longer words. Most topics also have a list of further right answers, so that a good answer is rarely refused. Tests check that no answer is right and a wolf at once, and the lists went through a separate review for wolves that somebody could defend.

Questions have five levels, from what everybody knows to what few do. The card shows the hardness as a rank of the world's ladder, so a player sees at once what a question is made for. A run does not repeat a topic within a few calls.

`OFFMETA_PACKS` names a folder with other packs. These can be tables of facts instead of word lists: each answer has tags, and [facts.py](../backend/src/offmeta/facts.py) asks for one fact ("A planet made of rock") or two at once, takes answers that are half right as wolves, and sorts everything into five levels of 200 questions. A table marked `secret = true` can hide one of its answers. A pack can also bring pictures: for the cards, for single answers and for the eye test. The background is always our own drawing. It can name teams too: a player then picks one, and its picture stands beside the name on the board. While a call is open, the targets show pictures only if every one of them has one, because a missing picture would point at a wolf.

To add a topic, add it to a world's file and run `uv run pytest`.

## A fair board

This is about the five modes with questions; the drills are explained under [Ten skills](#ten-skills). The server holds the answers, the clock and the score. The browser gets the question and the targets, never which ones are wolves, and sends back only what was shot. It also reports the aim and the time of a shot. The time is checked against the server's own clock, less four seconds for reading and the network; the aim cannot be checked, so a cheater could win about 130 points a call. A run that is left does not reach the board. There are no accounts, and every run asks something else. The player's id is a random secret of the browser and never leaves the server in an answer.

## Look and sound

- One black sheep, one flock, one wolf: the same three figures explain the rules, show the result and carry the rank (each world has a badge in its own shape; the upper ranks get wings, the top a crown). They are our own drawings, not characters of any game.
- Dark, light or the setting of the system, picked in the settings menu together with sound, less motion and more contrast; the browser remembers it. By day both pictures get a sun and clouds. Where the accent of a world is red, a right answer is green.
- Snow, by itself from December to February and a switch in the settings menu: snow on every roof and branch, firs and strings with lights, flakes that give way to the pointer, a snowman with a penguin, and red hats for a few sheep. The snowman and the penguin are our own drawings from Lookout and Vantage.
- One accent per world. Each world cuts its cards in its own shape: carved or sliced. Browsers without `corner-shape` show plain round corners. The picture behind them is 480 × 270 pixels, drawn in code.
- The bar at the bottom is laid out the way players of each kind of game know it: a portrait with slots, or a big health number beside the ammunition. It shows the same everywhere: health (what the run can still be worth), the dog, the shots left and the score.
- Each world moves its targets in its own way, and draws what carries them: lane troops that march, crates to peek from. They never overlap.
- A session stays under three minutes even if somebody lets every clock run out (a test adds it up), and every answer can be skipped after 0.7 s.
- With reduced motion set in the system, targets stand still. Number keys, Tab and Enter work without a mouse. The browser tests check every screen for accessibility.

## Parts

`backend/` is Python with FastAPI and one SQLite file. `frontend/` is React with TanStack Router and Query, Tailwind and Vite. The arena moves the targets itself, by one CSS transform per frame, so there is no game engine to load: the whole app is about 115 kB compressed, without the fonts.
