# Plan

How we build it, derived from `docs/requirements.md`. Junie drafted the first version for an aim trainer; it changed on 2026-12-29, see the key choices.

## Key choices

- **Reading the meta, first with words, then with aim.** Aim trainers are the obvious answer to this category, which makes them the wrong one for us. The skill esports is really about is knowing what everybody else will do. Offmeta trains that. Shooting is one of six ways to answer. Since the category asks for a useful gamer skill, a mode with ten short drills for each kind of game stands beside it.
- **Several kinds of call, explained in one line each.** Targets need one hand and no explanation, so a mix starts with them. Typing is harder and more personal, so it comes second and grows; spelling mistakes are forgiven.
- **A server with one file.** Points depend on what earlier players picked, so the crowd's picks need one place. It is one process and one SQLite file: the same thing runs offline on the booth computer and hosted for judges.
- **The server keeps the score.** A public board with scores from the browser would not last a day.
- **No game engine.** At most nine targets and 26 sheep move at once; the browser does that by itself, and text stays sharp and readable for screen readers.
- **Original worlds.** The two bundles are named after genres and have our own pictures and sound. See "Riot IP and assets" in the requirements.

## Phases

1. **Playable loop:** start, play, result, again; rules with tests; two worlds with their questions.
1. **Booth:** second screen, booth mode, a rank for every run, offline play.
1. **Release:** hosting, submission text, video, a playtest with real players.

`docs/tasks.md` has the list.
