# Tasks

Work through the phases in order and stop at each checkpoint for review. Check a task only after it is done and tested; tasks are mapped to `docs/plan.md`.

### Phase 1 — MVP

Requirements covered: `requirements.md` — What to Build; Core Capabilities; What Judges Look For. See [plan §1](plan.md).

- [ ] 1.1 Implement round rules and scoring as plain TypeScript modules (frontend): done when gameplay rules and scoring have no React or Phaser imports and define a complete round under three minutes (plan §1)
- [ ] 1.2 Test rules and scoring (frontend): done when unit tests cover hits, misses, score changes, round expiry and boundary conditions without a browser (plan §1)
- [ ] 1.3 Build the start screen and gameplay scene (frontend): done when a new player can start from concise English instructions and play using only the mouse (plan §1)
- [ ] 1.4 Connect gameplay, timer and HUD (frontend): done when score and remaining time update during play, the round ends at its limit, and later clicks cannot change the final score (plan §1)
- [ ] 1.5 Build results and replay flow (frontend): done when the final score is shown and replay starts a fresh round with no previous player state (plan §1)
- [ ] 1.6 Create and document original game assets (frontend): done when every used asset has a recorded source and license, game names, art, audio and presentation are original, and no Riot IP or close imitation of Riot games' style or function is used (plan §1)
- [ ] 1.7 Verify repeated MVP sessions (frontend): done when ten consecutive rounds, including a timed-out round and immediate replay, complete without stale score, timer or target state (plan §1)
- [ ] 1.8 MVP checkpoint (frontend): done when tasks 1.1–1.7 are complete, relevant tests and the production build pass, and the full start-play-results-replay loop is demonstrated (plan §1)

### Phase 2 — Next-level booth features

Requirements covered: `requirements.md` — Taking it to the next level; Core Capabilities (Booth-Ready); What Judges Look For. See [plan §2](plan.md).

- [ ] 2.1 Verify the gamer-skill focus (frontend): done when a playtest confirms accurate or quick mouse aiming meaningfully drives the score and the game states which aim/reaction skill the round tests (plan §2)
- [ ] 2.2 Persist leaderboard entries in IndexedDB (frontend): done when scores survive reloads and only leaderboard data—not active session or player state—persists between rounds (plan §2)
- [ ] 2.3 Implement and test daily ranking logic (frontend): done when plain TypeScript tests verify ordering, ties and the local-day boundary (plan §2)
- [ ] 2.4 Build the live second-window leaderboard (frontend): done when a same-origin monitor window shows daily rankings and reflects a newly submitted score without a manual reload (plan §2)
- [ ] 2.5 Verify offline booth operation (frontend): done when the game and monitor both work from the local static build with Wi-Fi unavailable and the local leaderboard remains usable (plan §2)
- [ ] 2.6 Verify sustained booth use (frontend): done when twenty consecutive rounds complete without a page reload, the UI remains responsive, and the leaderboard stays correct (plan §2)
- [ ] 2.7 Booth-features checkpoint (frontend): done when tasks 2.1–2.6 and their relevant tests pass, including the offline and repeated-play checks (plan §2)

### Phase 3 — Release and submission readiness

Requirements covered: `requirements.md` — What to Submit; Key dates; original-assets and video restrictions. See [plan §3](plan.md).

- [ ] 3.1 Publish the judge-facing static build (frontend): done when the public URL works without sign-in and an owner is assigned to keep it free and available through judging, ending February 3, 2027 at 15:00 PT (plan §3)
- [ ] 3.2 Verify the public repository and run instructions (frontend): done when the root open-source license is present and a clean checkout can install, build and run by following the English instructions (plan §3)
- [ ] 3.3 Prepare submission text and methodology (frontend): done when all written submission materials are in English and the description explains the game, features, JetBrains tools used and what they did, plus the development approach (plan §3)
- [ ] 3.4 Produce the demo video (frontend): done when a public video under three minutes, in English, shows the complete game loop and clean reset, with permission documented for any third-party trademarks or copyrighted material/music (plan §3)
- [ ] 3.5 Recheck the offline release build (frontend): done when the exact published build also runs from the booth computer's local server without Wi-Fi and the same-origin leaderboard works across windows (plan §3)
- [ ] 3.6 Optional: prepare the AI workflow story (frontend): done when a short case study or video documents JetBrains AI tools' contribution and a direct link is ready for submission, or the team explicitly defers this bonus (plan §3)
- [ ] 3.7 Release checkpoint (frontend): done when tasks 3.1–3.5 are complete, all required submission links and materials are verified, and task 3.6 is completed or explicitly deferred (plan §3)
