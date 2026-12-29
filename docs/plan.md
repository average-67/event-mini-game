# Plan

How we build it, derived from `docs/requirements.md`. Junie drafted the first version for an aim trainer; it changed on 2026-12-29, see the key choices.

## Key choices

- **Reading the meta, with aim.** Aim trainers are the obvious answer to this category, which makes them the wrong one for us. The skill esports is really about is knowing what everybody else will do. Offmeta trains that and keeps the flick shot as the way to answer.
- **Multiple moving targets, no typing.** A booth game needs one hand and no explanation, and no spelling.
- **A server with one file.** Points depend on what earlier players picked, so the crowd's picks need one place. It is one process and one SQLite file: the same thing runs offline on the booth computer and hosted for judges.
- **The server keeps the score.** A public board with scores from the browser would not last a day.
- **No game engine.** At most eight targets and 26 sheep move at once; the browser does that by itself, and text stays sharp and readable for screen readers.
- **Original worlds.** The five worlds stand for genres, with our own names, pictures and sound. See "Riot IP and assets" in the requirements.

## Phases

1. **Playable loop:** start, play, result, again; rules with tests; five worlds with their questions.
1. **Booth:** second screen, booth mode, ratings and ranks, daily, survival and duel, offline play.
1. **Release:** hosting, submission text, video, a playtest with real players.

`docs/tasks.md` has the list.
