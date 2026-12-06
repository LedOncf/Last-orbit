# Project Structure

```
index.html            Single page. Declares all screens and loads src/main.js
README.md             Overview and link to the live game
docs/GDD_LAST_ORBIT.md  Game design document (mechanics, balance, narrative)
assets/img/           Game images (crew, ships, events, scenes, endings) plus comic pages and intro art. File names are case-sensitive (see tech.md)
tests/                Native node:test suites (*.test.mjs, property tests, helpers/). Run with `node --test`
styles/               main.css (layout, screens, loadout, survival screens)
.github/workflows/    Azure Static Web Apps deploy on push to main
src/
  main.js             Bootstrap and wiring (Intro -> comet story -> #screen-prepare -> Loadout -> #screen-launch -> Catastrophe (beginCatastrophe runs on Loadout confirm) -> days -> dilemma -> endings)
  core/               GameManager (orchestrator), GameState, ScreenManager, ComicPages (kept, unused by the flow)
  systems/            CrewManager, EventManager, ResourceManager
  models/             CrewMember
  data/               Static data: crew, events, ships, artifacts, loadout (UI text only), minigames (kept, unused), initial resources, catastropheData.js (catastrophe origins), endingsData.js (endings, no stats; `visual` is `terminal` for defeat and `image` for the other three), introData.js (STORY_TEXT and PREPARE_MISSION_TEXT), assetsData.js (Asset_Map: image src and alt for crew, ships, events, endings, scenes; `getImage(kind, id)`; no artifact entries yet, no defeat image)
  minigames/          Kept but unused by the flow: Minigame (base class), MinigameManager, AsteroidDodge, Calibration, DebrisShooter, SignalMemory, Tracking
  ui/                 GameUI (rendering, toasts, loadout UI), Typewriter.js (typed text, skip, emphasis phrase; no DOM at import time), LaunchTimer.js (pure timer for `#screen-launch`: advances once on delay, click or key)
  scripts/            verify-survival.mjs (Node simulation of full survival matches and image path checks), imagePaths.mjs (shared checker: every reachable `assets/img/` path must exist with exact case)
  utils/constants.js  Shared constants (SCREENS, turn counts, resource caps)
```

## Where changes go
- New event, crew member or ship: add it to the matching `src/data/*Data.js` file. Add logic only if a new effect type is needed.
- New screen: add a section in `index.html`, add its ID to `SCREENS` in `constants.js`, and navigate with `ScreenManager.goToScreen`.
- Game flow is `GameManager` driving `systems/*`, with `GameUI` rendering the results.
