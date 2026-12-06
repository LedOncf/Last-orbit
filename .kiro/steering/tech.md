# Tech Stack

- Vanilla JavaScript (ES modules), HTML and CSS. No framework, no bundler, no package manager, no dependencies. Do not introduce React, Zustand or any state library. Game state lives in the `GameState` class (`src/core/GameState.js`), owned by `GameManager`.
- Entry point: `index.html` loads `src/main.js` via `<script type="module">`. Styles: `styles/main.css`.
- Hosting: Azure Static Web Apps. `.github/workflows/azure-deploy.yml` deploys the repo root on push to `main`. There is no build step.

## Commands
- No build or lint tooling exists. Do not add any unless asked.
- Verify survival rules without a browser: `node src/scripts/verify-survival.mjs` (prints `{passed}/{total} checks passed`, exits 1 on failure).
- Run the tests (native `node:test`, no npm): `node --test` from the repo root. Do not pass `tests/`; it fails on Node 24.
- Run locally: ES modules need HTTP, not `file://`. Use `python3 -m http.server 8000` in the repo root, then open `http://localhost:8000`.

## Code conventions
- Use ES module `import`/`export` with explicit `.js` extensions in relative paths.
- 4-space indent, single quotes, semicolons.
- Classes are PascalCase and live in files with the same name (`ResourceManager.js`). Static data tables are camelCase objects exported from `src/data/*Data.js`.
- Put tunable numbers and IDs (screen names, day counts, resource caps) in `src/utils/constants.js`. Do not hardcode them elsewhere.
- Keep game data (crew, events, ships, minigames) in `src/data/`, separate from logic.
- Systems receive the shared game state via the constructor (`new ResourceManager(state)`) and mutate it through methods. Clamp resource changes through `ResourceManager.modifyResource`.
- Keep DOM access in `src/ui/` and `src/core/ScreenManager.js`. Keep game logic in `src/systems/` and `src/core/`.
- Keep CSS timings in `constants.js` (`TRANSITION_MS`, `FADE_MS`) in sync with the CSS transitions.
- Everything is in English: player-facing text, code comments, error messages and history entries. When touching a file that still has Spanish text, translate it.
- Resource model (official, from the GDD): `energy`, `lifeSupport`, `integrity` (0-10) and `science` (uncapped counter), all stored in `state.resources`. Caps live in `RESOURCE_MAX`. Do not add other resources. Effects use `{ resources: {...}, crew: { health, mentalHealth } }`.
- Loadout rules live in data, not in the UI. `shipsData.js` (ships), `artifactsData.js` (artifacts) and `crewData.js` (crew) are the single source of truth for ids, names and numbers. `loadoutData.js` only adds presentation text. Use the ids `pegaso`, `hercules`, `talos`, `lynceus`, `phoebus`, `prometheus`, `danko`, `candy`, `jan`, `najo`.
- Typed text goes through `src/ui/Typewriter.js` (`typeText`, `typeSequence`, `cancelTyping`); `ScreenManager` cancels typing on every transition. Intervals and `--narrative-size` are tunable in `constants.js` and `main.css`. It honors `prefers-reduced-motion`.
- Reference images with relative paths such as `assets/img/...`.
- Image file names are case-sensitive (Azure and Linux). Every path in `assetsData.js`, `index.html`, `styles/main.css` and `src/main.js` must match the file in `assets/img/` exactly, with spaces percent-encoded in `src`. Real names are used as-is, including the odd ones: `professional failure.jpeg` (written `professional%20failure.jpeg`) and `scientificSucces.jpeg` (typo kept). Ship id `pegaso` uses `pegasus.jpeg`. Do not rename files to fix this. `node src/scripts/verify-survival.mjs` and `node --test` check it through `src/scripts/imagePaths.mjs`.
- Stage images come from the Asset_Map (`getImage(kind, id)`), never hardcoded in `GameUI.js`. A failed load shows the alt text in the same box. Artifact images are pending: loadout artifact cards show an "IMAGE SLOT" placeholder.
