# Design Document

## Overview

This feature replaces the provisional 5-turn card-based survival loop with the GDD-defined survival phase: one Catastrophe, three Days (one random event each, drawn from a shrinking pool), an optional Final Dilemma on Day 3 (Magnetic Storm), and one of four endings.

The pre-survival comic pages and their minigames are skipped for now. When the player confirms the loadout, the game goes straight to the Catastrophe screen. `ComicPages.js`, `MinigameManager.js`, the minigame classes, `minigamesData.js` and the dormant `#screen-game` markup stay in the repository, but `src/main.js` no longer imports or calls them. A later spec restores the Comic_Phase.

The run starts at `energy` 10, `lifeSupport` 10, `integrity` 10 and `science` 0, whatever the loadout. Ship travel cost, artifact extraction cost and science gain, and Catastrophe damage are applied stage by stage, inside the Catastrophe stage. The previous precomputation (`LoadoutEffects.getStartingResources`) is removed.

The central design move is to give `GameManager` a small set of flow methods that are pure state transitions over `GameState`. They are callable from Node with no DOM, return a result object instead of throwing, and check defeat immediately after every individual resource change. Every stage result also carries `resources` (the four values after the stage) and `changes` (the signed net change per resource, zero entries omitted), so the UI renders both without computing anything. `GameUI` and `ScreenManager` call these methods and render their results; they hold all the DOM access. `src/scripts/verify-survival.mjs` drives the same flow methods to simulate full matches (Requirement 12).

This spec also removes the card system and dead code (Requirements 11 and 14). See the Cleanup Plan section.

**Change request after browser playtest** (Requirements 2, 7.10, 8, 10.7, 12, 13.6 changed; Requirements 15 to 18 added). The design changes in five places, each described in its own section below:
1. The Talos-IA passive moves to the start of every Day. `beginDay` applies it before the draw and returns it as `startChanges`, separate from the event `changes` (see `GameManager`).
2. The Ending screens drop the resource lists, and the newspaper and screen layout stops clipping text (see Ending and layout fixes).
3. The intro call modal gets the console look (see Intro call modal).
4. A reusable `Typewriter` in `src/ui/` writes all narrative text progressively (see Typewriter).
5. Two story screens and the Day, Catastrophe and Dilemma screens use the Typewriter, with larger text (see UI Plan).

**Change request after image integration** (Requirements 8, 10, 12 changed; Requirements 19 to 24 added). The design changes in six places, each described in its own section below:
1. A new data file `src/data/assetsData.js` (the Asset_Map) holds every image path and alt text, with a safe `getImage(kind, id)` lookup. `loadoutData.js` reads from it and `LOADOUT_IMAGE_PATHS` is removed (see Asset_Map).
2. Loadout cards show crew and ship images and an artifact placeholder, with an `onerror` fallback (see Loadout card images).
3. A new `#screen-launch` shows only `launch.png` between the Loadout and the Catastrophe, driven by a pure `LaunchTimer` (see Launch screen).
4. The Catastrophe, Day and Dilemma screens show a Stage_Image (see Stage images).
5. The Professional Failure, Scientific Success and Historic Discovery Endings become image-only and all newspaper, magazine and museum CSS is deleted. The Defeat Ending keeps its terminal (see Ending and layout fixes, now image-only).
6. Image paths are validated by one shared Node module used by a native test and by the Verification_Script (see Image path validation).

**Working assumptions** (to confirm later if wrong):
1. The comic-page minigames are not run, so no minigame reward is ever applied. `minigamesData.js` and `applyMinigameReward` stay unchanged and unused by the flow.
2. The label "Begin Catastrophe →" in `ComicPages.js` stays as is. It is dormant, and the later Comic_Phase spec defines that control (Requirements, Open Question 2).
3. The Talos-IA passive (+1 `science`) is applied once at the start of each Day (1, 2 and 3), before the event is drawn, and is reported as the Day_Start_Changes of that Day. It is never part of the Resolution_Changes and `endDay` no longer applies it (Requirement 2.3, 2.10). This replaces the previous end-of-day timing for Days 1 and 2 and the "right after the Day 3 draw" timing.
4. `PREPARE_MISSION_AUTO_ADVANCE_MS` is 0: the Prepare Mission screen starts its transition to the Loadout as soon as its text completes or is skipped, so the only delay is the 500 ms fade of `ScreenManager` (`TRANSITION_MS`). This sits exactly at the limit of Requirement 17.5. If a stricter reading is needed, `TRANSITION_MS` must be lowered in a later change.
5. `LAUNCH_DELAY_MS` is 2500 (inside the 1500 to 4000 range of Requirement 21.6). The Launch_Screen has no typed text, so the Typewriter is not used there.
6. `startGame` and `beginCatastrophe` still run at Loadout confirm, before the Launch_Screen is shown, so the Launch_Screen has no code path that changes a Resource (Requirement 21.2). The Catastrophe screen is rendered only after the Launch_Screen advances, because its Typewriter must start after the screen swap.
7. If `beginCatastrophe` ends in defeat (Requirement 3.6), the Launch_Screen is skipped and the Defeat Ending is shown directly, since Requirement 10.4 requires the Defeat Ending within 500 ms of the condition.
8. Artifact cards keep a placeholder that shows the text "IMAGE SLOT" and the artifact name. The line "PATH NOT ASSIGNED" is removed because it reads as an error to the player. The placeholder gets a dashed border so it looks intentional.
9. The comet image of the story screen (`assets/img/img2.png`, set in `src/main.js`) stays where it is. It is reachable from the run flow, so the path check covers it. Requirement 19.5 forbids `assets/img/` only in `src/ui/` and `ScreenManager.js`.
10. The three non-defeat Ending screens use `data-visual="image"`. `endingsData.js` keeps `visual: 'terminal'` for defeat and changes the other three to `visual: 'image'`. Their title and text stay in the data file and become the alt text (Requirement 8.13).

## Architecture

```mermaid
flowchart TD
    subgraph UI_Layer["src/ui + src/core/ScreenManager.js + src/main.js wiring (DOM only)"]
        GameUI
        ScreenManager
        TW[Typewriter.js pure core + DOM writer]
        LT[LaunchTimer.js pure core, injectable scheduler and listener]
    end
    subgraph Core["src/core/GameManager.js (flow methods, no DOM)"]
        GM[GameManager]
    end
    subgraph Systems["src/systems/* (no DOM)"]
        RM[ResourceManager]
        CM[CrewManager]
        EM[EventManager]
    end
    subgraph Data["src/data/* (no DOM, no logic)"]
        ShipD[shipsData.js travelEnergyCost]
        ArtD[artifactsData.js extraction cost and science gain]
        CatD[catastropheData.js damage table and texts]
        InitD[initialResources.js 10/10/10/0]
        EvD[eventsData.js]
        EndD[endingsData.js]
        AssetD[assetsData.js Asset_Map + getImage]
        LoadD[loadoutData.js]
    end
    GameUI --> GM
    GameUI --> TW
    GameUI --> LT
    GameUI --> AssetD
    LoadD --> AssetD
    GameUI --> LoadD
    ScreenManager -->|cancelTyping and cancelLaunch on screen change| TW
    ScreenManager -->|cancelLaunch| LT
    ScreenManager -.screen ids.-> GameUI
    GM --> RM
    GM --> CM
    GM --> EM
    EM --> EvD
    GM --> ShipD
    GM --> ArtD
    GM --> CatD
    GM --> InitD
    GM --> EndD
    Verify[src/scripts/verify-survival.mjs] --> GM
    Verify --> ImgChk[src/scripts/imagePaths.mjs Node only]
    ImgChk --> AssetD
    AssetsTest[tests/assets.test.mjs] --> ImgChk
```

Screen sequence (Requirement 10.2). The Final Dilemma is skipped unless the storm is drawn on Day 3. The intro screens before the Loadout (call modal, post-call story screen, Prepare Mission text screen) are narrative only and do not touch `GameManager`.

```mermaid
flowchart LR
    CallModal --> StoryComet --> PrepareMission --> Loadout
    Loadout --> Launch --> Catastrophe --> Day1 --> Day2 --> Day3 --> Dilemma
    Day3 --> Ending
    Dilemma --> Ending
    Loadout -.defeat in catastrophe stage.-> Ending
    Catastrophe -.defeat.-> Ending
    Day1 -.defeat.-> Ending
    Day2 -.defeat.-> Ending
    Day3 -.defeat.-> Ending
    Dilemma -.defeat.-> Ending
```

Key decision: model the survival phase as an explicit **step sequence** rather than a generic state machine library. `GameState.phase` holds one of `null | 'catastrophe' | 'day' | 'resolution-pending' | 'dilemma' | 'ending'`, and `GameManager` exposes one method per transition (`startGame`, `beginCatastrophe`, `beginDay`, `submitResolutionInput`, `resolveFinalDilemma`, `endDay`). Each method:
- validates it is being called in the right phase/state,
- returns `{ ok: false, error: '<code>' }` without mutating state on invalid input (Requirement 10.11),
- otherwise mutates `GameState` through `ResourceManager`/`CrewManager`/`EventManager`, checks defeat after each individual change, and returns `{ ok: true, screen, resources, changes, ... }`.

The stack is vanilla JS with no dependencies (`tech.md`), so a hand-written step sequence is simpler than a library, and it keeps the Node verification script trivial.

## Components and Interfaces

### `src/utils/constants.js` (amended)

Already in place from the previous iteration: `MAX_DAYS = 3`, `DAILY_CONSUMPTION` (all 0), `SCIENCE_THRESHOLDS = { success: 5, historic: 10 }`, and `SCREENS.CATASTROPHE | DAY | DILEMMA`. In this iteration:
- Remove `HAND_SIZE` and `PLAYS_PER_TURN` (Requirement 14.6).
- Keep `SCREENS.GAME` and `SCREENS.STORY` (the dormant comic screen and the observatory story screen still exist in `index.html`). `VICTORY_SCIENCE` stays; the loadout meter uses it as the science bar scale.
- Add the Typewriter constants (Requirements 16.2, 17.3, 17.6):
  ```js
  export const TYPEWRITER_INTERVAL_MS = 25;        // normal speed: story text after the call, Daily_Event text, intro modal
  export const TYPEWRITER_SLOW_INTERVAL_MS = 45;   // slow speed: Prepare Mission text and Catastrophe text
  export const PREPARE_MISSION_AUTO_ADVANCE_MS = 0; // delay between the end of the Prepare Mission text and the transition to the Loadout
  ```
- Add the Launch_Screen constants (Requirements 21.4, 21.6):
  ```js
  export const LAUNCH_DELAY_MS = 2500;   // Launch_Delay: integer between 1500 and 4000
  // SCREENS gains: LAUNCH: 'screen-launch'
  ```
  `LAUNCH_DELAY_MS` is independent of `TRANSITION_MS`. The 500 ms limit of Requirements 21.4 and 21.5 is the fade time of `ScreenManager`.
  `NARRATIVE_FONT_SIZE` is not a JS constant: it is the CSS variable `--narrative-size` in `styles/main.css` (see Narrative text size).
- Add no other constants. The starting values live in `src/data/initialResources.js`, and the Travel_Cost and Extraction_Effect values already live in `shipsData.travelEnergyCost` and `artifactsData.extractionEnergyCost` / `scienceGain` (Requirements 13.9, 3.5).

### Data files used by the Catastrophe stage (Requirements 3.5, 13.9)

| Data | File | Content |
| --- | --- | --- |
| Starting resources | `src/data/initialResources.js` | `{ energy: 10, lifeSupport: 10, integrity: 10, science: 0 }` |
| Travel_Cost | `src/data/shipsData.js` | `travelEnergyCost`: pegaso 2, hercules 3, talos 2 |
| Extraction_Effect | `src/data/artifactsData.js` | `extractionEnergyCost` / `scienceGain`: lynceus 1 / 2, phoebus 2 / 3, prometheus 3 / 5 |
| Damage table and texts | `src/data/catastropheData.js` | `catastropheData[artifact].damage[ship]`, `scenarioText` and `emphasisPhrase` (Requirement 17.9), plus `CATASTROPHE_ALERT_TEXT` |
| Intro texts | `src/data/introData.js` (new) | `STORY_TEXT` and `PREPARE_MISSION_TEXT` |
| Image paths and alt texts | `src/data/assetsData.js` (new) | The Asset_Map and `getImage` (see Asset_Map) |

`catastropheData.js` keeps its shape. Only its Spanish header comment is translated (see Cleanup Plan). Its damage comment changes from "losses applied to a starting value of 10" to "losses applied to the resource value current when the Catastrophe damage step runs".

### `src/data/eventsData.js` (unchanged from the previous iteration)

Five GDD Event_Pool entries plus the Magnetic Storm, keyed by id, carrying the GDD intro text, automatic-resolution rules, and stand-in resolution deltas:

```js
export const eventsData = {
  quietDay: {
    id: 'quietDay', title: 'Quiet Day',
    introText: 'The day passes smoothly; we remain on standby for the return burn.',
    isStorm: false,
    resolve: () => ({ delta: {}, text: 'The day passes smoothly; we remain on standby for the return burn.' })
  },
  cabinStress: {
    id: 'cabinStress', title: 'Cabin Stress Crisis',
    introText: 'Stress levels spike, and the crew begins blaming each other for the catastrophe.',
    isStorm: false,
    mitigatingCrew: 'candy',
    resolve: (crewAboard) => crewAboard.candy
      ? { delta: {}, text: 'Dr. Candy kept the situation under control before it could escalate.' }
      : { delta: { lifeSupport: -2 }, text: 'The argument escalated out of control; the tension never left the cabin.' }
  },
  radiationLeak: {
    id: 'radiationLeak', title: 'Radiation Leak',
    introText: 'An air filter collapses, allowing radiation to leak in. Although the bulkhead was sealed in time, one crew member fell ill.',
    isStorm: false,
    mitigatingCrew: 'jan',
    needsResolutionInput: true,
    resolveAuto: () => ({ delta: {}, text: 'Jan quickly synthesized and administered the exact dose to keep the crew member stable until return to Earth.' }),
    resolveInput: { success: { delta: {}, text: 'You did it—the crew member has stabilized.' },
                    failure: { delta: { lifeSupport: -2 }, text: 'The incorrect dosage failed to improve their condition; they will remain isolated from the rest.' } }
  },
  fuelLeak: { /* Eng. Najo, energy -1 / -2, analogous shape */ },
  signalLoss: { /* Eng. Danko unless ship === 'talos', energy -2 on failure, analogous shape */ },
  magneticStorm: {
    id: 'magneticStorm', title: 'Magnetic Storm', isStorm: true,
    introText: 'A magnetic storm blocks our exit vector, and the main engines lack the power to burn for home while simultaneously powering the antenna to transmit our findings.',
    options: {
      playItSafe: { delta: { science: -4, energy: 2 }, text: 'Shutting down transmissions and diverting power to the thrusters.' },
      riskIt:     { delta: { science: 2, energy: -2 }, text: 'Sending a massive burst transmission of all gathered data.' }
    }
  }
};
export const EVENT_POOL_IDS = ['quietDay', 'cabinStress', 'radiationLeak', 'fuelLeak', 'signalLoss'];
export const MAGNETIC_STORM_ID = 'magneticStorm';
```

The `delta` in each outcome is the nominal event delta. The UI never shows it directly: it shows `changes`, the net difference of the four resources, which accounts for clamping (for example Fuel Leak at `energy` 0 is a defeat, and Play it Safe at `science` 2 only loses 2).

### `src/data/endingsData.js` (amended: `visual` values only)

Titles and texts are unchanged (Requirement 8.13). The three non-defeat entries change `visual` from `'newspaper'`, `'magazine'` and `'museum'` to `'image'`. Their `title` and `text` are no longer displayed. `text` becomes the alt text of the Ending_Image (see Asset_Map).

```js
export const endingsData = {
  defeat: { title: 'NO SIGNAL — GAME OVER', text: '', visual: 'terminal' },
  professionalFailure: { title: 'Professional Failure', text: 'The press begins to question whether giving you command of such a critical mission was a mistake. The data you recovered proved barely useful, and your work fades into obscurity.', visual: 'image' },
  scientificSuccess: { title: 'Scientific Success', text: 'You are praised by critics for proving your ability to lead an expedition of this magnitude; every major science magazine wants your exclusive report.', visual: 'image' },
  historicDiscovery: { title: 'Discovery of the Century', text: 'You proved that 3I/Nyx was not what it seemed—confirming we are not alone...', visual: 'image' }
};
```

### `src/data/assetsData.js` (new, Requirements 19 and 23)

One module with no DOM access and no logic beyond the lookup. Paths are relative (no leading slash), and a file name with a space is percent-encoded. The file names are the real names in `assets/img/`, including `scientificSucces.jpeg` (one "s" after "Succes") and the ship id `pegaso` mapped to `pegasus.jpeg`. No file is renamed.

```js
import { endingsData } from './endingsData.js';
// Asset_Map. Each entry: { src, alt }. Alt texts are non-empty English text.
export const assetsData = {
  crew: {
    danko:  { src: 'assets/img/danko.jpeg',  alt: 'Eng. Danko, deep space telemetry and propulsion specialist' },
    candy:  { src: 'assets/img/candy.jpeg',  alt: 'Dr. Candy, space medicine and crew psychology specialist' },
    jan:    { src: 'assets/img/jan.jpeg',    alt: 'Chem. Jan, astrochemistry and toxicology specialist' },
    najo:   { src: 'assets/img/najo.jpeg',   alt: 'Eng. Najo, orbital mechanics and EVA specialist' }
  },
  ships: {
    pegaso:   { src: 'assets/img/pegasus.jpeg',  alt: 'Pegaso-I, high-velocity interceptor' },
    hercules: { src: 'assets/img/hercules.jpeg', alt: 'Hércules-IV, heavy deep-space cruiser' },
    talos:    { src: 'assets/img/talos.jpeg',    alt: 'Talos-IA, autonomous-assisted research vessel' }
  },
  events: {
    quietDay:      { src: 'assets/img/quietDay.jpeg',                alt: 'A quiet day aboard the ship' },
    cabinStress:   { src: 'assets/img/stress.jpeg',                  alt: 'Crew members arguing under stress in the cabin' },
    radiationLeak: { src: 'assets/img/radiation.jpeg',               alt: 'A radiation leak inside the ship' },
    fuelLeak:      { src: 'assets/img/fuelLeak.jpeg',                alt: 'Fuel leaking from a damaged tank' },
    signalLoss:    { src: 'assets/img/lostConnectionWithEarth.jpeg', alt: 'Communication with Earth lost' },
    magneticStorm: { src: 'assets/img/storm.jpeg',                   alt: 'A magnetic storm blocking the exit vector' }
  },
  endings: {   // alt texts equal the GDD ending texts (Requirements 8.13 and 22.9); keys equal the keys of endingsData
    professionalFailure: { src: 'assets/img/professional%20failure.jpeg', alt: endingsData.professionalFailure.text },
    scientificSuccess:   { src: 'assets/img/scientificSucces.jpeg',       alt: endingsData.scientificSuccess.text },
    historicDiscovery:   { src: 'assets/img/historicDiscovery.jpeg',      alt: endingsData.historicDiscovery.text }
  },
  scenes: {
    launch:      { src: 'assets/img/launch.png',       alt: 'The ship launching toward comet 3I/Nyx' },
    catastrophe: { src: 'assets/img/catastrophe.jpeg', alt: 'Alarms and damage as the catastrophe strikes the ship' }
  }
};
// No entries for artifacts (Requirement 19.3) and none for the Defeat Ending.

// Safe lookup (Requirement 19.6): never throws; unknown kind, unknown id or a malformed entry gives null.
export function getImage(kind, id) {
  const entry = Object.hasOwn(assetsData, kind) && typeof id === 'string' && Object.hasOwn(assetsData[kind], id)
    ? assetsData[kind][id] : null;
  return entry && typeof entry.src === 'string' && entry.src && typeof entry.alt === 'string' && entry.alt
    ? { src: entry.src, alt: entry.alt } : null;
}
```

- `kind` is one of `crew`, `ships`, `events`, `endings`, `scenes`. `Object.hasOwn` prevents ids such as `constructor` or `__proto__` from matching.
- The Asset_Map imports `endingsData` for the three alt texts, so the GDD text lives in one place. `endingsData.js` imports nothing, so there is no cycle.
- Event ids are the keys of `eventsData` (`quietDay`, `cabinStress`, `radiationLeak`, `fuelLeak`, `signalLoss`, `magneticStorm`). The UI calls `getImage('events', eventId)` with the `eventId` of the flow result.
- The placeholder alt texts above are the working text and can be reworded without a design change, as long as they are non-empty.

### `src/data/loadoutData.js` (amended)

`LOADOUT_IMAGE_PATHS` is deleted. `imagePath` and `imageAlt` are filled by the merge step from `getImage`, so each card item carries its image or `null`:

```js
import { getImage } from './assetsData.js';
const withImage = (kind, items) => items.map(item => {
  const image = getImage(kind, item.id);              // artifacts: kind 'artifacts' does not exist, so null
  return { ...item, imagePath: image?.src ?? '', imageAlt: image?.alt ?? '' };
});
export const loadoutData = {
  ships: withImage('ships', merge(shipsData, ui.ships)),
  artifacts: withImage('artifacts', merge(artifactsData, ui.artifacts)),
  crew: withImage('crew', merge(Object.fromEntries(crewData.map(c => [c.id, c])), ui.crew))
};
```

- The `imagePath: LOADOUT_IMAGE_PATHS...` lines of each ship and artifact entry are removed, and so is the `emblem` field of each crew entry (the text emblem is replaced by the image).
- An artifact id added to `assetsData.artifacts` later shows its image with no UI change (Requirement 20.4), because the empty `artifacts` kind is not defined today and `getImage` returns null for it. To enable it, the later change adds the `artifacts` group to the Asset_Map.

### `src/core/GameState.js` (unchanged)

```js
this.status = 'preparation';      // preparation | active | defeat | evaluation | complete
this.phase = null;                // null | 'catastrophe' | 'day' | 'resolution-pending' | 'dilemma' | 'ending'
this.day = 1;                     // 1..3
this.maxDays = MAX_DAYS;
this.usedEventIds = [];           // Event_Pool ids already drawn this run
this.stormDrawn = false;
this.pendingEvent = null;         // event id awaiting a Resolution_Input
this.endingType = null;           // set once an ending is determined
```

### `src/systems/ResourceManager.js` (unchanged)

`modifyResource` clamps each Critical_Resource to 0 to 10 and `science` to a minimum of 0 with no cap (Requirement 2.9). `consumeDailyConsumption()` reads `DAILY_CONSUMPTION`. `checkCriticalResources()` reports any Critical_Resource at 0 or below.

### `src/systems/LoadoutEffects.js` (deleted)

Its only callers were `GameManager.startGame` and `GameUI.renderLoadout`. Both are updated, and the file is deleted (Requirement 13.4).

### `src/systems/EventManager.js` (unchanged)

`pickCandidate`, `getCandidatesForDay`, `drawDailyEvent`, `crewAboard`, `resolveEvent`, `submitResolutionInput`, `resolveFinalDilemma` and `_applyOutcome` keep the behavior described in Requirements 4 to 7. The injectable random source remains the constructor parameter (default `Math.random`).

### `src/core/GameManager.js` (amended)

**`startGame` and `beginCatastrophe` stay separate.** `startGame(loadout)` keeps its boolean return and its loadout validation, so every Node test that builds a game through `buildGame` keeps working. `beginCatastrophe()` stays the stage that spends resources. `main.js` calls them back to back. A combined `launchMission` was rejected: it would need a new return shape and would force every test helper and the verification script to change for no behavioral gain.

Changes to `startGame`:
- It no longer imports or calls `getStartingResources`. It sets `this.state.resources = { ...initialResources }` (imported from `src/data/initialResources.js`), so the run starts at 10/10/10/0 regardless of ship, artifact and crew (Requirement 13.1).
- Everything else is unchanged: ship, artifact and crew validation, `selectedCrew`, crew members added, `phase = null`, `status = 'active'`, history entry.

New `beginCatastrophe` (Requirements 3 and 13):

```js
beginCatastrophe() {
  const s = this.state;
  if (s.status !== 'active' || s.phase !== null) return { ok: false, error: 'invalid-phase' };
  const entry = catastropheData[s.artifact];
  const damage = entry?.damage?.[s.ship];
  const ship = shipsData[s.ship], artifact = artifactsData[s.artifact];
  if (!entry || !damage || !ship || !artifact) return { ok: false, error: 'invalid-loadout' };

  // Stage plan, applied in this exact order, one resource change at a time.
  const steps = [
    ['energy', -ship.travelEnergyCost],          // 1. Travel_Cost
    ['energy', -artifact.extractionEnergyCost],  // 2. Extraction_Effect: energy cost ...
    ['science', artifact.scienceGain],           //    ... then science gain
    ['integrity', -damage.integrity],            // 3. Catastrophe damage
    ['lifeSupport', -damage.lifeSupport]
  ];
  // Requirement 13.10: validate every value before applying any change.
  if (!steps.every(([, amount]) => Number.isInteger(amount))) return { ok: false, error: 'invalid-stage-data' };

  const before = this._snapshot();
  for (const [key, amount] of steps) {
    this.resources.modifyResource(key, amount);
    if (this._checkDefeat()) {                   // Requirement 13.8: skip the remaining steps
      s.addHistory('Catastrophe: the ship was lost.');
      return { ...this._ending(), resources: this._snapshot(), changes: this._changesSince(before) };
    }
  }
  s.addHistory(`Catastrophe: ${entry.scenarioText}`);
  s.phase = 'day'; s.day = 1; this._drawnDay = 0;
  return { ok: true, screen: 'catastrophe', alertText: CATASTROPHE_ALERT_TEXT, scenarioText: entry.scenarioText,
           resources: this._snapshot(), changes: this._changesSince(before) };
}
```

Shared helpers:

```js
_snapshot() { return { ...this.state.resources }; }
// Signed net change per resource since `before`; zero entries are omitted (Requirement 13.5).
_changesSince(before) {
  const now = this.state.resources, changes = {};
  for (const key of Object.keys(before)) if (now[key] !== before[key]) changes[key] = now[key] - before[key];
  return changes;
}
```

**Day start and the Talos-IA passive (Requirements 2.3 to 2.10, 7.10, 13.6).** `beginDay` now has three consecutive parts, each with its own snapshot, so the two change lists never overlap:

```js
beginDay(randomValue) {
  const s = this.state;
  if (s.status !== 'active' || s.phase !== 'day' || this._drawnDay === s.day) return { ok: false, error: 'invalid-phase' };

  // Part 1: Day_Start_Changes. At most once per Day (tracked in _passiveDay), before the draw.
  const startBefore = this._snapshot();
  const passiveApplied = this._passiveDay !== s.day;
  if (passiveApplied) { this._passiveDay = s.day; this._applyShipPassive(); }
  if (this._checkDefeat()) {                       // Requirement 2.7: defeat right after the day-start changes
    return { ...this._ending(), resources: this._snapshot(), startChanges: this._changesSince(startBefore), changes: {} };
  }
  const startChanges = this._changesSince(startBefore);   // {} on every ship except Talos-IA
  const startResources = this._snapshot();

  // Part 2: draw. The stage snapshot is taken AFTER the passive, so _stageStart excludes it.
  const before = startResources;
  const drawn = randomValue === undefined ? this.events.drawDailyEvent(s.day) : this.events.drawDailyEvent(s.day, randomValue);
  if (!drawn.ok) {                                  // invalid call: undo the passive so the state is unchanged (Property 14)
    this.state.resources = { ...startBefore }; if (passiveApplied) this._passiveDay = 0;
    return drawn;
  }
  this._drawnDay = s.day;
  this._stageStart = before;

  // Part 3: event resolution (unchanged except that every result also carries startChanges and startResources).
  ...
  return { ...stageResult, startChanges, startResources, resources: this._snapshot(), changes: this._changesSince(before) };
}
```

- `reset()` initializes `this._passiveDay = 0`.
- `_applyShipPassive()` keeps reading `shipsData[ship].dailyScience`. It is called from `beginDay` only. The Day 3 special case ("right after the Day 3 draw") is removed, because the passive now runs on all three Days before the draw.
- `startChanges` holds only the passive (`{ science: 1 }` on Talos-IA, `{}` elsewhere). `changes` holds only the event resolution, computed from the snapshot taken after the passive. For a `resolution-pending` result `changes` is `{}`, and for a `dilemma` result `changes` is `{}` as well.
- `startResources` is the four values after the passive and before the event. The UI shows it when the Day screen is entered. `resources` is the four values after the stage (equal to `startResources` while an input is pending or on the dilemma).
- Results with `screen: 'ending'` returned by `beginDay` (defeat) carry `startChanges` and `changes`. `startChanges` may be non-empty when the defeat comes from the event.
- `submitResolutionInput` returns `resources` and `changes` relative to `this._stageStart` (already after the passive), so its `changes` contain the resolution only. It also repeats `startChanges` and `startResources` from the day, stored in `this._dayStart = { startChanges, startResources }`, so a renderer can redraw both lists from one result.
- `resolveFinalDilemma` takes its own snapshot before applying the choice, so its `changes` show only the choice. The result also carries `text`, `resources` and, because it calls `endDay()`, the daily consumption is applied after the choice. The dilemma screen opens with `resources` that include the Day 3 +1 (Requirement 7.10).
- `endDay` applies daily consumption only and returns `resources`. It no longer calls `_applyShipPassive` and never changes `science` on any ship. Its defeat check stays (Requirement 2.7).

The methods `submitResolutionInput`, `resolveFinalDilemma`, `endDay`, `_checkDefeat`, `_determineEnding` and `getEnding` otherwise keep the behavior of the previous design (immediate defeat checks, ending thresholds from `SCIENCE_THRESHOLDS`).

**`getEnding` (Requirements 8.11, 8.12).** The method still returns `{ type, title, text, visual }` and no longer returns `stats`, since the UI must not read resource values to render an Ending. The `clamp0` helper is removed with it. The science clamp at 0 used to choose the Ending stays in `_determineEnding`.

`canAfford` does not exist any more; `applyEffect` and `applyMinigameReward` are kept unchanged but nothing in the flow calls them. `GameManager` has no card API and imports no Card_System module (Requirement 9.4).

### `src/main.js` (flow wiring)

`main.js` no longer imports `ComicPages`, `MinigameManager` or `minigamesData`, and no longer wires `#btn-next-page`.

`startRun` keeps its existing guards (the `launching` flag, the `stuckScreen` reset and the two loadout error messages for `invalid-loadout` and `invalid-stage-data`, Requirements 3.7 and 13.10). It now routes through the Launch_Screen:

```js
async function startRun() {
    ...                                  // guards, gm.reset(), gm.startGame(...) unchanged
    const result = gm.beginCatastrophe();
    if (!result.ok) { /* unchanged: loadout error, stay on the Loadout */ return; }
    if (result.screen === 'ending') return await showEnding();     // defeat: skip the Launch_Screen (assumption 7)
    GameUI.renderAll();
    await showLaunch(result);
}

// Launch_Screen: shows launch.png, then goes to the Catastrophe once (timer, click or key).
async function showLaunch(catastropheResult, attempt = 0) {
    const reached = await navigate(SCREENS.LAUNCH, () => GameUI.renderLaunch());   // sets the image; no text, no Typewriter
    if (!reached) return;                                                          // navigate already showed the transition error
    GameUI.startLaunch(async () => {                                                // called exactly once per started launch
        const ok = await navigate(SCREENS.CATASTROPHE, () => GameUI.renderCatastrophe(catastropheResult));
        if (!ok && attempt < 3) showLaunch(catastropheResult, attempt + 1);        // re-arm a fresh timer; stuckScreen also covers onContinue
    });
}
```

- `GameUI.renderCatastrophe(result)` moves from before the transition to the render callback of `navigate(SCREENS.CATASTROPHE, ...)`, so the Catastrophe Typewriter starts after the screen swap (`ScreenManager` cancels typing at the start of every transition).
- `showLaunch` is reached only from `startRun`. The retry re-enters the Launch_Screen only when `ScreenManager.getCurrentScreen()` is still the Launch_Screen (`navigate` reports `reached` immediately in that case) and arms a new timer, so a failed transition never leaves the player on a screen with no way forward (Requirement 10.8).
- `onRestart` calls `GameUI.cancelLaunch()` next to `GameUI.cancelTyping()` (Requirement 21.8) and `GameUI.resetEnding()` before the screen change (Requirement 22.11).
- `main.js` no longer calls `GameUI.renderCatastrophe` outside the render callback, and its ending call stays `GameUI.renderEnding(gm.getEnding())`.

- `onNextPage`, `startPageMinigame`, `setNextEnabled` and `setHint` calls are removed from the flow. `GameUI.renderAll()` is not called at run start (the HUD belongs to the dormant `#screen-game`).
- `onRestart` drops `MinigameManager.stop()` and `ComicPages.reset()`; it still calls `gm.reset()`, `GameUI.resetLoadout()` and returns to `SCREENS.INTRO`.
- The `navigate` / `retryStuck` mechanism (Requirement 10.8) is unchanged. If the transition to the Catastrophe screen fails, the player stays on the loadout screen with the transition error, and the run state is already at the Catastrophe result.
- `showFlowResult` passes the whole result to `GameUI.renderDay(result)` for `day` and `resolution-pending` results (the Day screen reads `startResources`, `startChanges`, `introText`, and for an auto-resolved event `text`, `changes`, `resources`). When the dilemma choice returns, `onDilemmaChoice` first calls `GameUI.renderDilemmaResult(result)` (refresh values and Stage_Changes on the dilemma screen), then routes the result: the Ending, or the Day screen in the (unreachable today) case of another Day.
- **Resolution_Input.** `onResolutionInput(input)` calls `gm.submitResolutionInput(input)`. For an ending result it calls `showEnding()`. Otherwise it calls `GameUI.showResolution(result)`, which types only the resolution text and does not re-run `renderDay` (so the introduction text is not typed a second time).
- **Intro story flow** (Requirements 15, 17.2 to 17.5). The imports of `STORY_TEXT` and `PREPARE_MISSION_TEXT` come from a new data file `src/data/introData.js` (player-facing text stays out of UI code, as with the other data files).

  ```js
  async function showObservatoryImage() {            // screen 5a: comet image + typed text
      GameUI.renderStoryComet(STORY_TEXT);             // sets title, art, button; starts typeText at TYPEWRITER_INTERVAL_MS
      await ScreenManager.goToScreen(SCREENS.STORY);
      $('btn-prepare-mission').addEventListener('click', showPrepareMission);
  }
  async function showPrepareMission() {              // screen 5b: text only, slow, auto-advance
      GameUI.resetLoadout();
      GameUI.renderPrepareMission(PREPARE_MISSION_TEXT, () => {   // onDone runs on completion and on skip
          setTimeout(() => ScreenManager.goToScreen(SCREENS.LOADOUT), PREPARE_MISSION_AUTO_ADVANCE_MS);
      });
      await ScreenManager.goToScreen(SCREENS.PREPARE);
  }
  ```

  `renderPrepareMission` starts the Typewriter after the screen swap (`goToScreen` resolves after the swap), so no characters are typed on a hidden screen. The screen is a new `#screen-prepare` rather than a reuse of `#screen-story`, because `ScreenManager.goToScreen` returns `false` when the target equals the current screen, and the transition STORY to STORY would be rejected.
- **Typewriter lifecycle** (Requirements 16.7, 18.10). `ScreenManager` calls `cancelTyping()` at the start of every transition, so no character is appended while the old screen fades out. `onRestart`, `showEnding` (defeat and every other ending) and `onEndDay` call `cancelTyping()` explicitly too, because a failed transition must not leave a running Typewriter behind. `GameUI.init` binds the Skip_Control.

### `src/ui/GameUI.js` (amended)

- **Loadout meters (Requirement 13.2).** `renderLoadout` no longer imports or calls `getStartingResources`. It renders the meters from `initialResources` (10/10/10/0), so selecting a ship, artifact or crew never changes them. The science bar width is `0`.
- **Catastrophe screen.** `renderCatastrophe(result)` fills the four values `catastrophe-res-*` and the Stage_Changes list `catastrophe-deltas` at once (signed integers, zero entries omitted, "No resource change" when empty), disables `btn-catastrophe-continue`, then calls `typeSequence` on two items: `catastrophe-alert-text` (`CATASTROPHE_ALERT_TEXT`) and `catastrophe-scenario-text` (scenario text with the Emphasized_Phrase), both at `TYPEWRITER_SLOW_INTERVAL_MS`. The sequence `onDone` (completion or skip) enables the continue button. The phrase comes from the new field `emphasisPhrase` of each `catastropheData` entry (`Survive for three days`, `Stay alive for 3 days`, `hold out for 3 days`) and `toSegments` wraps it as `<span class="emphasis">` (Requirements 17.9 to 17.11; a missing phrase gives one plain segment and no error). On an `ok: false` result it is not called by `main.js`; the loadout screen shows the error through `showLoadoutError`.
- **Day screen, two change lists** (Requirements 2.4, 13.6, 18). The screen has two lists, each with a label:
  - `#day-start-deltas` (new, label `#day-start-label` "Day start"): the Day_Start_Changes. `renderDay(result)` fills it from `result.startChanges` and the four values from `result.startResources` within one synchronous call, before any Typewriter starts and before the Daily_Event text is shown (Requirement 18.7).
  - `#day-deltas` (existing, new label `#day-resolution-label` "Event result"): the Resolution_Changes. It stays empty (and its label hidden) until the resolution is shown.
  - Both lists use `renderChangeList`, so an empty `startChanges` (non-Talos ships) shows "No resource change".
- **Day screen, sequence of states.** `renderDay(result)` clears the resolution area, disables End Day, shows the start list, then types `day-event-intro` with `TYPEWRITER_INTERVAL_MS`. The next step depends on the result:
  1. *Input event* (`screen: 'resolution-pending'`): "Succeed" and "Fail" are rendered at once but disabled. The intro `onDone` (completion or skip) enables them within 100 ms. A click delivers the input and `main.js` calls `showResolution(result)`.
  2. *Auto-resolved event* (`screen: 'day'`, including Quiet Day, where `changes` is `{}`): the intro `onDone` calls `showResolution(result)` directly.
  - `showResolution({ text, changes, resources })` sets the four values to `resources`, fills `#day-deltas` from `changes` (on Quiet Day this renders the single "No resource change" item, so the resolution list is shown and empty of resources), shows its label, then types `day-resolution-text`. Its `onDone` calls `setEndDayEnabled(true)`.
  - **End Day gating:** disabled by `renderDay`, and enabled only by the `onDone` of the resolution Typewriter, which runs after the resolution changes are displayed (Requirements 10.7, 18.5, 18.6). `setEndDayEnabled(true)` is guarded by `resolutionShown`, a module flag set by `showResolution`, so no other call path can enable it early. `onEndDay` calls `cancelTyping()` before `gm.endDay()` (Requirement 18.10).
  - If the run ends in defeat while the intro is typing (not possible in the normal flow, since defeat is decided before the screen is rendered) the Ending path cancels the Typewriter.
- **Story and prepare screens.** `renderStoryComet(text)` fills `story-title`, shows `story-art-frame`, and types `story-text`. `renderPrepareMission(text, onDone)` types `prepare-text` at `TYPEWRITER_SLOW_INTERVAL_MS` and passes `onDone` through. Both leave the Skip_Control to the shared handler.
- **Skip_Control.** `init` binds (a) a click on `#skip-typing` and (b) a click on any element with the class `typing-target` (added by `typeText` to the element it types, so clicks on buttons never skip) to `skipTyping()`, which does nothing when no Typewriter is running (Requirement 18.9). `onTypingChange(running)` toggles `#skip-typing.hidden`.
- **Ending (Requirements 8.11, 8.12, 22).** `renderEnding(e)` never receives or reads a resource value. It rebuilds the content of `#ending-body` on every call (see Image-only Endings below). The `VISUALS` constant becomes `['terminal', 'image']`, and an unknown `visual` falls back to `'terminal'`. `resetEnding()` (new) empties `#ending-body` and removes `data-visual` and `data-result`; `main.js` calls it on restart.
- **Image helper (Requirements 19.5, 19.6, 22.6, 23.3).** `GameUI` imports `getImage` and holds the only image code of the UI, in one helper:
  ```js
  // Fills <img> `img` from the Asset_Map. A missing entry hides the img and keeps its box.
  function setImage(img, kind, id) {
    const image = getImage(kind, id);
    const box = img.parentElement;                       // .image-box (fixed-size box, see CSS)
    box.classList.remove('is-broken');
    box.querySelector('.image-box__alt')?.remove();
    if (!image) { img.hidden = true; img.removeAttribute('src'); return false; }
    img.hidden = false; img.alt = image.alt;
    img.onerror = () => showAltFallback(img, image.alt);  // keeps the box size; alt text shown inside it
    img.src = image.src;
    return true;
  }
  // showAltFallback: img.hidden = true, box.classList.add('is-broken'), append <span class="image-box__alt"> with createTextNode(alt)
  ```
  No file under `src/ui/` writes the text `assets/img/`. Every `<img>` the UI creates or fills has a non-empty `alt` from the map.
- **Loadout card images (Requirements 20.1 to 20.6).** In `renderLoadout` the `asset` string is built by one function `cardVisual(category, item)`:
  - crew and ships: `<img class="asset-slot__image" src="${item.imagePath}" alt="${item.imageAlt}" loading="lazy" data-fallback>` when `item.imagePath` is not empty. The crew emblem markup and `.crew-emblem` CSS are deleted, and `.flip-card__visual--crew` stays as an alias of the same box.
  - artifacts, or any item without an `imagePath`: `<span class="asset-slot__placeholder"><span>IMAGE SLOT</span><strong>${item.name}</strong></span>` (no "PATH NOT ASSIGNED" line, see assumption 8).
  - Because the cards are built with `innerHTML` and re-rendered on every selection, the fallback uses event capture: after `innerHTML` is set, `renderLoadout` binds `error` on each `img[data-fallback]` (the `error` event does not bubble, so a delegated listener on the container uses `capture: true`). On error the handler replaces the `<img>` with the placeholder markup, using the item name from `data-name`, so the card stays selectable and its layout does not change. Names are inserted with `textContent`, not markup.
  - `GameUI.js` has no HTML escaping helper today. `item.imageAlt` and `item.name` are interpolated into attributes, so `GameUI.js` gets a small `escapeHtml` (replaces `& < > " '`), used for those two values. The values come from repository data files, so this is a safeguard for the apostrophes and accents in names such as "Hércules-IV".
- **Launch screen (Requirement 21).** `renderLaunch()` calls `setImage($('launch-image'), 'scenes', 'launch')`. If the image fails, `showAltFallback` shows its alt text, and the screen still advances. `startLaunch(onAdvance)` creates a `LaunchTimer` (see Launch screen below) and stores it in a module variable. `cancelLaunch()` re-exports the cancel function of `LaunchTimer.js`.
- **Stage images (Requirements 22.1 to 22.6).**
  - `renderCatastrophe(result)` calls `setImage($('catastrophe-image'), 'scenes', 'catastrophe')`.
  - `renderDay(result, ...)` calls `setImage($('day-image'), 'events', result.eventId)`. The `eventId` is the id that `EventManager` already returns in the day result, which equals the key of `eventsData` and of the Asset_Map. The image is set once on entering the Day, before the Typewriter starts, and `showResolution` does not touch it.
  - `renderDilemma(result, onChoice)` calls `setImage($('dilemma-image'), 'events', 'magneticStorm')`.
  - None of these calls is on the path of a Resource value, a Typewriter or an enabled state, so a failed image changes no control (Requirement 22.6).
- **Dilemma screen (Requirements 7.9, 7.10, 13.7).** `renderDilemma(result, onChoice)` also fills the four values `dilemma-res-*` from `result.resources` (or the live state), so both buttons and the values are visible together. After a choice, `renderDilemmaResult({ text, resources, changes })` refreshes the four values, shows the choice text in `dilemma-result-text`, and lists the signed Stage_Changes in `dilemma-deltas`. Both buttons were already disabled by the `{ once: true }` listeners, so a second selection is impossible.
- Shared helpers: `renderResourceList(prefix, resources)` sets `${prefix}-res-${key}` for the four resources, and `renderChangeList(listId, changes)` builds the signed list. `renderResources` and `renderDailyEventResult` reuse them.
- **New:** `showLoadoutError(message)` toggles `#loadout-error`.
- `renderHud`, `renderAll`, `setNextEnabled` and `setHint` stay in the file for the dormant comic screen but no flow code calls them.

### `index.html` (amended)

- **Remove** `<link rel="stylesheet" href="styles/cards.css">` (Requirement 14.5).
- **Loadout screen:** add `<p id="loadout-error" class="story-error" role="alert" hidden></p>` near the confirm button. The four meters already show 10/10/10/0 as static markup.
- **Catastrophe screen:** add, below the scenario text, `<ul class="day-resources" id="catastrophe-resources">` with `<strong id="catastrophe-res-science">`, `catastrophe-res-energy`, `catastrophe-res-lifeSupport`, `catastrophe-res-integrity` (same markup as `#day-resources`), and `<ul class="day-deltas" id="catastrophe-deltas"></ul>`.
- **Dilemma screen:** add `<ul class="day-resources" id="dilemma-resources">` with `dilemma-res-science`, `dilemma-res-energy`, `dilemma-res-lifeSupport`, `dilemma-res-integrity`, plus `<p id="dilemma-result-text"></p>` and `<ul class="day-deltas" id="dilemma-deltas"></ul>`. They reuse the existing `.day-resources` and `.day-deltas` styles.
- **Day screen:** add `<p id="day-start-label" class="day-list-label">Day start</p>` and `<ul class="day-deltas" id="day-start-deltas"></ul>` directly under `#day-resources` (above `#day-event-title`), and `<p id="day-resolution-label" class="day-list-label" hidden>Event result</p>` right before the existing `#day-deltas`. The ids `day-res-*`, `day-deltas`, `day-resolution-actions` and `btn-end-day` stay.
- **Ending screen (Requirements 8.11, 22.7, 22.10):** the static `<h2 id="ending-title">` and `<p id="ending-text">` are removed from the markup. The screen becomes `<div id="screen-ending" class="screen"><div class="ending-content"><div id="ending-body"></div><button id="btn-restart" class="btn-nav btn-nav--highlight">Play Again</button></div></div>`. `renderEnding` fills `#ending-body` with `createElement` calls:
  - Defeat (`visual: 'terminal'`): `<h2 id="ending-title">` with the title, `<p id="ending-text">` with the text, and no image.
  - Image-only (`visual: 'image'`): exactly one `<img id="ending-image">` with `src` and `alt` from `getImage('endings', e.type)`, and nothing else. The button is outside `#ending-body`, so the screen has exactly 1 image and 1 button, 0 title elements, 0 paragraphs and 0 frame elements. If `getImage` returns null, the alt text is the `text` of `endingsData` and is shown in a `<div class="image-box__alt">` inside the same box, so the player still sees the ending text.
  - `btn-restart` keeps its single listener from `main.js`, because it is never rebuilt.
- **Launch screen (Requirement 21.3):** add after `#screen-loadout`: `<div id="screen-launch" class="screen launch-screen"><div class="image-box image-box--launch"><img id="launch-image" alt=""></div></div>`. It has no text node, no heading and no button. The `alt` is filled by `renderLaunch` from the Asset_Map, so `index.html` carries no `assets/img/` string for it.
- **Stage images (Requirements 22.1 to 22.3):** add one box as the first child of `.story-layout` in each of the three screens, before `.story-copy`: `<div class="image-box image-box--stage"><img id="catastrophe-image" alt="" hidden></div>`, and the same with `id="day-image"` in `#screen-day` and `id="dilemma-image"` in `#screen-dilemma`. The `hidden` attribute is removed by `setImage` when an entry exists.
- **Intro call modal:** the markup and text of `.modal-box` stay unchanged. The restyle is CSS-only (see Intro call modal).
- **Story screen:** the comet screen keeps `#screen-story`. The `story-text` element gets the class `narrative-text`.
- **New Prepare Mission screen:** after `#screen-story` add `<div id="screen-prepare" class="screen story-screen story-screen--text-only"><main class="story-console"><p id="prepare-text" class="narrative-text"></p></main></div>`. The `.story-screen--text-only` rule contains no kicker, title, telemetry or button elements by construction, and hides them if they are ever added (Requirement 17.4). Remove the `<p class="loadout-subtitle">…</p>` of the Loadout header, because its text now lives on the Prepare Mission screen (no duplication).
- **Skip_Control:** add once, before `#toast`: `<button id="skip-typing" class="btn-skip" type="button" hidden>Skip</button>`.
- **Catastrophe screen:** `#catastrophe-alert-text` and `#catastrophe-scenario-text` get the class `narrative-text`; the continue button starts with `disabled` in markup.
- **Day screen:** `#day-event-intro` and `#day-resolution-text` get the class `narrative-text`.
- `src/data/introData.js` (new) exports `STORY_TEXT` ("Luke, you know this is a once-in-a-lifetime opportunity before it vanishes into the void. I need you to intercept it so we can study it.") and `PREPARE_MISSION_TEXT` ("Commander Luke, allocate your vessel, scientific payload, and specialist crew before departure. Higher scientific capability demands stricter resource management.").
- `src/utils/constants.js`: `SCREENS.PREPARE = 'screen-prepare'`.
- `#screen-game`, `#btn-next-page`, `#minigame-hint` and the comic markup stay in the file, unreferenced by the flow (Requirement 10.12).

### `src/ui/Typewriter.js` (new, Requirements 16, 17, 18)

One module with two layers. The pure layer imports nothing and touches no DOM, so Node tests import it directly. The DOM layer is the only code that calls `document` or `matchMedia`, and both are looked up lazily inside functions, so importing the module in Node never throws. It lives in `src/ui/`, which is already on the DOM-access allowlist of the smoke test.

**Pure layer.** Steps count Unicode code points (`Array.from`), so a surrogate pair is never cut in half.

```js
export const normalizeText = v => (typeof v === 'string' ? v : '');            // Requirement 16.11
// Splits text into segments; the Emphasized_Phrase becomes its own { emphasis: true } segment (first occurrence).
export function toSegments(text, phrase) {
  const t = normalizeText(text);
  const i = typeof phrase === 'string' && phrase ? t.indexOf(phrase) : -1;
  if (!t) return [];
  if (i < 0) return [{ text: t, emphasis: false }];                            // Requirement 17.11: no emphasis, no error
  return [{ text: t.slice(0, i), emphasis: false }, { text: phrase, emphasis: true }, { text: t.slice(i + phrase.length), emphasis: false }]
    .filter(seg => seg.text !== '');
}
export const segmentsText = segs => segs.map(s => s.text).join('');
export const segmentsLength = segs => segs.reduce((n, s) => n + Array.from(s.text).length, 0);
// Prefix of the first `step` code points, keeping segment boundaries (and so the emphasis flag of every visible character).
export function visibleSegments(segs, step) { /* walks segments, slices the last partial one */ }
export const visiblePrefix = (text, step) => Array.from(normalizeText(text)).slice(0, Math.max(0, step)).join('');
```

**Typewriter core (no DOM).** `createTypewriter({ segments, interval, write, onDone, scheduler, reducedMotion })` is a small state machine `idle | running | done | skipped | cancelled`:
- `start()`: with an empty text or `reducedMotion` it calls `write(segments)` once, creates no timer and runs `onDone` once (Requirements 16.8, 16.11). Otherwise it calls `write([])` and `scheduler.setInterval(tick, interval)`.
- `tick()`: increments `step`, calls `write(visibleSegments(segments, step))`; at `step >= total` it clears the timer, moves to `done`, and runs `onDone` once.
- `skip()`: only in `running`: clears the timer, `write(segments)`, moves to `skipped`, runs `onDone` once (Requirement 16.3).
- `cancel()`: only in `running`: clears the timer, moves to `cancelled`, leaves the written text as is, never runs `onDone` (Requirement 16.4).
- `skip()` and `cancel()` in any other state return silently (Requirement 16.5).
- `scheduler` defaults to `{ setInterval, clearInterval }` of the global scope. Tests inject a fake scheduler that records live intervals and fires ticks by hand.

**Manager (module-level state, no DOM).**

```js
let current = null;                      // the only running handle (a typewriter or a sequence)
const listeners = new Set();             // onTypingChange(cb): cb(running:boolean)
export function startTyping({ segments, write, interval, onDone, scheduler, reducedMotion }) {
  cancelTyping();                        // Requirement 16.6: at most one set of timers
  const tw = createTypewriter({ segments, interval, scheduler, write,
    reducedMotion: reducedMotion ?? prefersReducedMotion(),
    onDone: () => { if (current === tw) { current = null; notify(false); } onDone?.(); } });
  current = tw; notify(true);
  tw.start();                            // may finish synchronously (reduced motion, empty text)
  return { skip: () => tw.skip(), cancel: () => tw.cancel() };
}
export const skipTyping = () => current?.skip();
export function cancelTyping() { if (!current) return; const c = current; current = null; c.cancel(); notify(false); }
export const isTyping = () => current !== null;
export const onTypingChange = cb => { listeners.add(cb); return () => listeners.delete(cb); };
const prefersReducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches; // false in Node
```

**DOM writer.** `typeText(el, text, { interval = TYPEWRITER_INTERVAL_MS, onDone, phrase })` is `startTyping` with `segments: toSegments(text, phrase)` and a `write` that rebuilds the element from the visible segments:

```js
const write = segs => el.replaceChildren(...segs.map(s => {
  if (!s.emphasis) return document.createTextNode(s.text);
  const span = document.createElement('span'); span.className = 'emphasis'; span.textContent = s.text; return span;
}));
```

- **No broken HTML.** Text is never concatenated into markup and `innerHTML` is never used. Each tick builds at most three nodes, from `textContent` and text nodes only, so a half-typed phrase is a `span.emphasis` holding the characters typed so far, and characters outside it are plain. Because the visible part is cut from pre-tokenised segments, the emphasis styling applies to each phrase character at the moment it appears (Requirement 17.10). The workflow's `html?` option is therefore not offered: markup is expressed as segments.
- `typeText` also adds the class `typing-target` to `el` (used by the click-to-skip handler).
- **`typeSequence(items, { onDone })`** types several elements one after another (the Catastrophe alert then scenario). It registers one handle in `current`: `skip()` skips the running item and writes every remaining item in full with no timer, then runs `onDone` once; `cancel()` cancels the running item and starts no further item; both are no-ops once the sequence has finished. Each item is `{ el, text, phrase?, interval? }`.
- The handle `{ skip, cancel }` is returned to the caller; `cancelTyping()` is what `ScreenManager` and `GameUI` call on screen change, restart and defeat.

**Skip_Control.** The button `#skip-typing` is shown by `onTypingChange(true)` and hidden by `onTypingChange(false)`. Activating it, or clicking an element with `.typing-target`, calls `skipTyping()`, which shows the full text synchronously (within the 100 ms of Requirements 16.9 and 18.8). With no running Typewriter the call does nothing.

### Narrative text size, intro call modal and Ending layout (CSS, `styles/main.css`)

**Narrative text size (Requirement 17.1).** Add one variable in a new `:root` block at the top of `main.css`:

```css
:root { --narrative-size: clamp(1.25rem, 1rem + 0.9vw, 1.5rem); }   /* previous size: 1rem, so the minimum is exactly 125% */
.narrative-text, .modal-text { font-size: var(--narrative-size); line-height: 1.7; }
.emphasis { font-size: 1.25em; color: #d6a64f; font-weight: 700; }   /* 125% of the surrounding text, accent color */
```

`.story-copy` currently sets `font-size: 1rem` (line 692) and `.modal-text` sets `1rem`. The narrative paragraphs carry the class `narrative-text` (set in `index.html`) and `.modal-text` uses the variable, so their computed size is at least 20 px against the former 16 px. The change lists, error messages, buttons and telemetry text keep their sizes, because they are not narrative text. The Intro_Call_Modal, the story text, the Loadout intro text (now on the Prepare Mission screen), the Catastrophe text and the Daily_Event text all use the variable.

**Intro call modal (Requirement 15).** `.modal-box` is restyled with the declarations of `.story-console` and shared custom properties, so the two never drift apart:

```css
:root { --console-bg: rgba(10, 17, 14, .97); --console-border: #45584a; --console-accent: #d6a64f; --console-text: #c3cec4; --console-font: "Courier New", monospace; }
.story-console { border: 1px solid var(--console-border); border-top: 2px solid var(--console-accent); background: var(--console-bg); }  /* existing rule, values moved to variables */
.modal-overlay { background: rgba(0, 0, 0, .8); overflow-y: auto; padding: 14px; }
.modal-box {
    width: min(680px, 100%); max-height: none; margin: auto;           /* margin: auto keeps the top reachable on small screens */
    padding: clamp(20px, 4vw, 40px); box-sizing: border-box;
    font-family: var(--console-font); color: var(--console-text);
    background: var(--console-bg); border: 1px solid var(--console-border); border-top: 2px solid var(--console-accent); border-radius: 0;
}
.modal-text { color: var(--console-text); overflow-wrap: anywhere; }     /* no overflow: hidden, no fixed height */
```

The existing `.story-screen`, `.story-console`, `.story-kicker` and loadout rules read the same variables, so the modal and these screens share the palette and the border style. The `.btn-next` button keeps its look. The text of the modal is untouched and is not typed, so it is complete the moment the modal opens (Requirement 15.3, 15.4).

**Ending layout (Requirements 8.11, 22.7 to 22.12).** The three non-defeat Endings no longer show text, so the clipping problem of the newspaper layout disappears with the layout. Findings from the current `styles/main.css`: the `#screen-ending[data-visual="newspaper"|"magazine"|"museum"]` rules (about lines 397 to 498), their `::before` frames ("THE DAILY ORBIT", "SCIENCE & SPACE", "ON DISPLAY"), the `#btn-restart` colour variants of those three visuals, and the `#screen-ending[data-visual="newspaper"] #ending-text` rule in the `max-width: 480px` media block (line 501) exist only for them.

Delete from `styles/main.css`:
- every rule whose selector contains `[data-visual="newspaper"]`, `[data-visual="magazine"]` or `[data-visual="museum"]`, including the `::before` rules and the `#btn-restart` and `#btn-restart:hover` variants (Requirement 22.12);
- the same selectors in the `@media (max-width: 480px)` block, keeping `#screen-ending .ending-content { padding: 16px 12px; }` and the title size rule used by the terminal.

Keep the `terminal` rules and `@keyframes ending-blink` unchanged (Defeat Ending, Requirement 22.10).

Add the image-only layout. It is a flex column whose height is the viewport, so the image takes exactly the space the button leaves:

```css
#screen-ending[data-visual="image"] { background: #05070a; justify-content: center; align-items: stretch; overflow: hidden; }
#screen-ending[data-visual="image"] .ending-content {
    flex: 1 1 auto; min-height: 0; width: 100%; height: 100dvh; margin: 0; padding: 12px; box-sizing: border-box;
    display: flex; flex-direction: column; align-items: center; gap: 12px;
}
#screen-ending[data-visual="image"] #ending-body { flex: 1 1 auto; min-height: 0; width: 100%; display: flex; align-items: center; justify-content: center; }
#screen-ending[data-visual="image"] #ending-image { max-width: 100%; max-height: 100%; width: auto; height: auto; object-fit: contain; }
#screen-ending[data-visual="image"] #btn-restart { flex: none; }
```

- `.ending-content` has a fixed height (`100dvh`) and `#ending-body` has `min-height: 0`, so the image shrinks before the button leaves the viewport. The screen has no vertical scrolling and the image keeps its aspect ratio (`object-fit: contain` with `max-width` and `max-height` of 100% of its box), at 360 px and 1280 px (Requirements 22.7 and 22.8). The earlier `#screen-ending .ending-content { margin: auto; height: auto; overflow: visible }` rule is scoped to the terminal visual so it does not apply to the image visual (`#screen-ending[data-visual="terminal"] .ending-content`).
- `.image-box__alt` inside `#ending-body` shows the alt text with `color: #d9e3dd; padding: 16px; text-align: center; overflow-wrap: anywhere` when the image fails (Requirement 22.9).
- The smoke test checks the CSS text for these declarations. A manual browser check at 360 px and 1280 px stays in the checklist, because `node --test` has no layout engine.

**Image boxes (Requirements 20.5, 20.6, 21, 22.4 to 22.6).**

```css
.image-box { position: relative; display: grid; place-items: center; overflow: hidden; background: #101713; border: 1px solid #526653; }
.image-box img { display: block; max-width: 100%; max-height: 100%; width: 100%; height: 100%; object-fit: contain; }
.image-box__alt { padding: 12px; color: #9ca99e; font: .8rem "Courier New", monospace; text-align: center; overflow-wrap: anywhere; }
.image-box--stage { width: 100%; height: min(40vh, 360px); }     /* fixed box: a failed image changes no dimension (22.6); 40vh is the maximum of 22.5 */
.image-box--launch { width: 100vw; height: 100dvh; border: 0; background: #000; }
.launch-screen { align-items: center; justify-content: center; background: #000; cursor: pointer; }
```

- `.image-box--stage` has a fixed height inside the limit of Requirement 22.5, so the box does not resize when the image loads, fails or is missing. `object-fit: contain` shows 100% of the image without cropping.
- `.story-layout` is a two-column grid above 700 px (`1.3fr .7fr`) and one column below. The image box is the first child, so it lands in the first column on desktop and above the text on mobile. To keep the larger text column, `.story-layout:has(.image-box--stage)` swaps the columns to `minmax(0, .8fr) minmax(0, 1.2fr)` above 700 px. Below 700 px the box height is `min(32vh, 360px)` so the Typewriter text, resource lists and buttons fit with the existing vertical scroll of `.story-screen` (`overflow-y: auto`). No horizontal scroll appears because every box has `width: 100%` and `max-width: 100%`.
- Loadout cards: the existing `.flip-card__visual` box keeps `width: 100%; height: 155px; overflow: hidden`, so the card width does not change (Requirement 20.5). `.asset-slot__image` keeps `object-fit: cover` for crew portraits and uses `contain` for ship images (`.flip-card__visual--ship .asset-slot__image { object-fit: contain }`, with `renderLoadout` adding the class `flip-card__visual--ship` for the ships category), because ship pictures are wide and portraits are tall. The placeholder gets `border: 1px dashed #34463a` and loses its third line. `.crew-emblem` rules are deleted.
- Launch screen: no `animation`, no `transition` on `.launch-screen` or its image, and no `@keyframes` for it. The only motion is the 500 ms fade of `.screen`, which `@media (prefers-reduced-motion: reduce)` already removes. The Launch_Delay is the same in both modes (Requirement 21.9).

**Reduced motion.** `@media (prefers-reduced-motion: reduce)` also disables the blinking cursor of the terminal Ending and the fade of `.screen` (`transition: none`), in line with Requirement 16.8.

### `src/ui/LaunchTimer.js` (new, Requirement 21)

Same layering as `Typewriter.js`: a pure core that imports nothing and touches no DOM, so Node tests import it directly, and a thin DOM binding in `GameUI`. Both timer and input source are injected.

```js
// listen(handler) subscribes handler to the player input (click on #screen-launch and keydown on document)
// and returns an unsubscribe function. scheduler = { setTimeout, clearTimeout }, defaulting to the globals.
export function createLaunchTimer({ delay, onAdvance, listen, scheduler = { setTimeout, clearTimeout } }) {
  let state = 'idle';                     // idle | armed | advanced | cancelled
  let timerId = null, unlisten = null;
  const teardown = () => {                // clears the timer and the listener; safe to call repeatedly
    if (timerId !== null) { scheduler.clearTimeout(timerId); timerId = null; }
    if (unlisten) { const u = unlisten; unlisten = null; u(); }
  };
  const advance = () => {                 // single advance guard (Requirement 21.7)
    if (state !== 'armed') return false;
    state = 'advanced'; teardown(); onAdvance(); return true;
  };
  return {
    start() { if (state !== 'idle') return false; state = 'armed'; unlisten = listen(advance); timerId = scheduler.setTimeout(advance, delay); return true; },
    trigger: advance,                     // click or key
    cancel() { if (state !== 'armed') return false; state = 'cancelled'; teardown(); return true; },   // never calls onAdvance
    get state() { return state; }
  };
}
// Module-level holder, like the Typewriter manager: at most one active launch timer.
let active = null;
export function startLaunch(options) { cancelLaunch(); active = createLaunchTimer(options); active.start(); return active; }
export function cancelLaunch() { if (active) { const a = active; active = null; a.cancel(); } }
```

- **Single advance.** `advance` runs only in the `armed` state and moves to `advanced` before calling `onAdvance`, so a timer expiry, a click and a key press in the same 500 ms cause exactly one `onAdvance` call (Requirements 21.4, 21.5, 21.7). The timer and the listener are removed in the same call, so no later event can reach it.
- **Cleanup.** `cancel()` clears both and never calls `onAdvance` (Requirement 21.8). `ScreenManager.transition` calls `cancelLaunch()` right after `cancelTyping()`, so any screen change (including the transition made by `advance` itself, which is harmless because the timer is already `advanced`) clears the timer and the listener. `onRestart` also calls `GameUI.cancelLaunch()`. A `cancelLaunch()` with no active timer does nothing.
- **DOM binding** (in `GameUI.startLaunch(onAdvance)`): `listen = handler => { screen.addEventListener('click', handler); document.addEventListener('keydown', handler); return () => { screen.removeEventListener('click', handler); document.removeEventListener('keydown', handler); }; }` and `delay = LAUNCH_DELAY_MS`. `keydown` is bound on `document` so any key advances (Requirement 21.5). The `delay` is read from the constant, not from `matchMedia`, so Reduced_Motion has the same delay (Requirement 21.9).
- **Image failure.** `renderLaunch` runs before `startLaunch`, and neither depends on the image result, so a failed `launch.png` shows its alt text and the screen still advances on the timer, a click or a key (Requirement 21.10).
- **Resources.** `LaunchTimer` and `GameUI.startLaunch` never read or write `GameState`, so Resource values are the values of the moment the loadout was confirmed (Requirement 21.2).

### Image path validation (Requirements 12.16, 24)

`src/scripts/imagePaths.mjs` (new, Node only, `node:fs` and `node:path` only, no DOM) is shared by `tests/assets.test.mjs` and `src/scripts/verify-survival.mjs`, so both run the same checks (Requirement 24.6).

```js
export function collectReachableImagePaths(root)   // -> [{ source, path }]
export function checkImagePaths(root)              // -> { checked: number, failures: [{ source, path, reason, closest }] }
export function closestFileName(name, listing)     // case-insensitive match first, else the smallest edit distance
```

- **Sources of the Reachable_Image_Set** (Requirement 24.1): (a) every `src` of `assetsData`; (b) every `assets/img/...` URL of `index.html` outside the dormant comic block, which starts at `<div id="screen-game"` and ends before `<div id="screen-catastrophe"`; (c) every `url(...)` to `assets/img/` in `styles/main.css`, excluding the five rules whose selector starts with `.comic-page[`; (d) every `assets/img/...` literal in `src/main.js` (the story comet image `img2.png`). Files `src/core/ComicPages.js` and `src/minigames/*` are not scanned (Requirement 24.5), so renaming their images never fails the check.
- **Resolution** (Requirement 24.2): a path is stripped of a leading `../` (CSS) and a query, then `decodeURIComponent` is applied, then the decoded file name is compared with `fs.readdirSync('assets/img')` by strict string equality. `fs.existsSync` is not used, because it is case-insensitive on macOS and Windows and would hide a case error that fails on the Linux host of Azure.
- **Failure report** (Requirement 24.3): `{ source, path, reason: 'missing' | 'not-encoded' | 'invalid-encoding', closest }`, printed as `<source>: <path> (closest: <name>)`. `not-encoded` is reported when the raw path contains a space, because Requirement 23.2 requires percent-encoding. `invalid-encoding` covers a malformed `%` sequence, which makes `decodeURIComponent` throw and is caught.
- **Relative URL** (Requirement 23.1): a path starting with `/` or containing `://` is reported as `not-relative`.
- **Coverage check** (Requirement 24.4) lives in `tests/assets.test.mjs`: the Asset_Map has an entry for every id of `crewData`, `shipsData`, `eventsData` and for the three Image_Only_Ending keys of `endingsData`, has no `artifacts` group, no `defeat` ending key, and every alt text is a non-empty string.
- The Verification_Script counts each path as one check (Requirement 12.16), named `24.x image path <path>`.

## UI Plan

All DOM access stays in `src/ui/GameUI.js`, `src/core/ScreenManager.js`, and the existing wiring in `src/main.js` (as before, `main.js` is on the allowed list of the DOM-access smoke test; the new logic is in `GameManager`).

- **Intro sequence:** Answer, then the call modal (console look, full text at once), then the comet story screen (image visible, text typed at the normal interval, "Prepare Mission" button available at all times), then the Prepare Mission text-only screen (typed at the slow interval, no button except Skip), then the Loadout within 500 ms of completion or skip.
- **Loadout cards:** crew and ship cards show their picture instead of the emblem. Artifact cards show a dashed "IMAGE SLOT" placeholder with the artifact name. A picture that fails to load turns into the same placeholder. Card sizes do not change.
- **Loadout to Launch to Catastrophe:** confirming the loadout runs `startRun()` above, and the next screen is the Launch_Screen within 500 ms (the screen transition time `TRANSITION_MS`). It shows only `launch.png` and advances to the Catastrophe after `LAUNCH_DELAY_MS`, or on a click or any key. No comic page or minigame is shown.
- **Stage images:** the Catastrophe, Day (one picture per event) and Final Dilemma screens show a picture in a fixed box of at most 40% of the viewport height, next to the text on wide screens and above it on narrow ones.
- **Catastrophe screen:** the alert text then the scenario text are typed slowly, with the Emphasized_Phrase in a `span.emphasis`. The four resource values after the stage and the Stage_Changes (for example `Energy -5`, `Science +2`) are shown at once. One button, "Continue to Day 1", stays disabled until the typing completes or is skipped. There is no "Begin Catastrophe" control.
- **Day screen:** on entry the Day number, the Day start list and the four values after the passive are shown. Then the introduction is typed. An auto-resolved event then types its resolution and shows the resolution list. An input event shows "Succeed" and "Fail" (disabled while the introduction types), and the resolution is typed after the click. End Day is enabled only when the resolution has been typed or skipped and the resolution list is displayed. On Quiet Day the Day start list shows the passive (or "No resource change") and the resolution list shows "No resource change".
- **Final Dilemma screen:** the GDD storm text, the four current resource values (which include the Day 3 +1 on Talos-IA), and two buttons, "Play it Safe" and "Risk It". After a choice, both buttons are disabled, the four values and Stage_Changes refresh, and the Ending follows within 500 ms.
- **Ending screens:** the Defeat Ending keeps the terminal visual with its title. The other three show only their image and "Play Again", with the image fitting the viewport without scrolling at 360 px and 1280 px. No resource value is shown (see Ending layout).
- **Card tray:** `index.html` has no card-tray markup and `styles/cards.css` is gone, so the DOM has 0 Card_Tray elements by construction (Requirement 9.2).
- **Transition failures:** unchanged (`navigate` returns `false`, `GameUI.showTransitionError()` shows an inline message and a toast, the run state is not rolled back).

## Cleanup Plan

Requirements 11 and 14. No git commit is created (Requirement 14.14). Order of work:

1. **Reference search (Requirement 14.1).** Search `src/`, `tests/`, `index.html` and `styles/` for references to `src/systems/CardManager.js`, `src/data/cardsData.js` and `styles/cards.css`. A search of the current tree finds: `CardManager.js` imports `models/Card.js`, `cardsData.js` and the two card constants; `index.html` line 8 links `styles/cards.css`. There is no other reference, and `tests/` has none. If a search ever finds a reference, the three files stay and the removal is reported as blocked with file path and line number (Requirement 14.3).
2. **Migrate non-card CSS (Requirement 14.4).** `styles/cards.css` also holds rules that are not card styles: HUD (`.hud`, `.hud-stats`, `.stat`, `.bar`, `.chip`), event banner, `.toast`, `.ending-content` and `#screen-ending` result colors, `.comic-page` backgrounds and panel positions, and the `#screen-selection` / `.ship-card` rules. Only the card rules are dropped: `.card-tray`, `#plays-left`, `.card-hand`, `.card` and its variants (`.card:hover`, `.card:disabled`, `.card small`, `.card em`, `.card--tech`, `--supply`, `--medical`, `--science`, `--risk`). Every other rule is appended to the end of `styles/main.css`, in the same relative order, with selectors and declarations unchanged. Appending at the end preserves the cascade, because `cards.css` was loaded after `main.css` and its rules won on conflicts. Comments in the migrated rules are translated to English.
3. **Delete files.** Delete `src/systems/CardManager.js`, `src/data/cardsData.js` and `styles/cards.css`. Remove the `<link>` from `index.html` (Requirement 14.5).
4. **`src/models/Card.js` (Requirements 14.7, 14.8).** After step 3, nothing imports it (only `CardManager.js` did), so the remaining reference count is 0 and the file is deleted. The cleanup report states "0 remaining references".
5. **Constants (Requirement 14.6).** Remove `HAND_SIZE` and `PLAYS_PER_TURN` from `constants.js`. A search of `src/` and `tests/` for either name must return nothing.
6. **`LoadoutEffects.js` (Requirement 13.4).** Delete `src/systems/LoadoutEffects.js` after `GameManager.js` and `GameUI.js` stop importing it.
7. **`ShipSelection.js` (Requirement 11).** The file is already absent, and a search shows no `import`, `import()` or `<script>` reference to it. The smoke test keeps asserting that the file is absent. `structure.md` must contain no "ShipSelection" (already true).
8. **Spanish comments (Requirement 14.9).** Translate each comment to English with the same meaning:
   - `src/minigames/MinigameManager.js` line 7: "One minigame per page. To change one, change the class here."
   - `src/data/catastropheData.js` header: "(GDD section 3, "Critical Event: The Catastrophe")".
   - `styles/main.css`: the comments at lines 44 ("Background for the animation: covers the whole screen"), 88, 98, 187, 207, 239, 245, 271, 295 and 304, plus any comment migrated from `cards.css`. A final check greps these three files for accented characters and common Spanish words.
9. **README (Requirement 14.11).** Replace every "D2C2-Prometeo" with "D2C2-Prometheus" (the current match is line 18).
10. **Spec document (Requirement 14.10).** The property-test command in the Testing Strategy of this document reads `node --test` with no `tests/` argument.
11. **Steering files (Requirement 11.4).**
    - `structure.md`: the `styles/` line becomes "main.css (layout, screens, HUD, comic pages, endings)"; the `main.js` line becomes "Bootstrap, wiring, run flow (loadout, catastrophe, days, dilemma, endings)"; the `systems/` line becomes "CrewManager, EventManager, ResourceManager"; the `models/` line becomes "CrewMember"; the `data/` line drops "cards". A line states that ship travel cost and artifact extraction are applied at Catastrophe stage time by `GameManager.beginCatastrophe`, using `shipsData`, `artifactsData` and `catastropheData`, and that `ComicPages` and `minigames/` are kept but not used by the current flow. The "Where changes go" bullet "New card, event, crew member or ship" becomes "New event, crew member or ship".
    - `tech.md`: "Styles: `styles/main.css`" only; "Keep game data (crew, events, ships, minigames)".
    - A final grep of both files for `CardManager`, `cardsData`, `cards.css`, `Card` and `LoadoutEffects` must return nothing.
12. **Final checks (Requirements 14.12, 14.13, 11.5).** `node --test` and `node src/scripts/verify-survival.mjs` exit with 0. In the browser, `index.html` loads with no module-resolution error and no failed stylesheet request, and reaches the Loadout screen.

## Data Models

```mermaid
classDiagram
    class GameState {
      status: preparation|active|defeat|evaluation|complete
      phase: null|catastrophe|day|resolution-pending|dilemma|ending
      day: 1..3
      maxDays: 3
      resources: energy,lifeSupport,integrity,science
      usedEventIds: string[]
      stormDrawn: boolean
      pendingEvent: string|null
      endingType: string|null
      ship, artifact, selectedCrew, crew, history
    }
    class GameManager {
      startGame(loadout) boolean
      beginCatastrophe() Result
      beginDay(randomValue) Result
      submitResolutionInput(input) Result
      resolveFinalDilemma(option) Result
      endDay() Result
      getEnding() Ending
    }
    class EventManager {
      drawDailyEvent(day, r) Result
      resolveEvent(eventId) Result
      submitResolutionInput(result) Result
      resolveFinalDilemma(option) Result
    }
    class ResourceManager {
      modifyResource(resource, amount) boolean
      consumeDailyConsumption()
      checkCriticalResources() boolean
    }
    GameManager --> GameState
    GameManager --> EventManager
    GameManager --> ResourceManager
    EventManager --> GameState
```

`Result` shape used by every flow method: `{ ok: true, screen, resources?, changes?, ...extra } | { ok: false, error: '<code>' }`. `beginDay` results (and the `day` result of `submitResolutionInput`) also carry `startChanges` (Day_Start_Changes, passive only) and `startResources` (values after the passive, before the event).
- `resources`: the four resource values after the stage, `{ energy, lifeSupport, integrity, science }`.
- `changes`: signed net change per resource over the stage, zero entries omitted, for example `{ energy: -5, science: 2 }`.
- Error codes: `invalid-phase`, `invalid-loadout`, `invalid-stage-data`, `invalid-day`, `invalid-random-value`, `event-pool-exhausted`, `invalid-dilemma-option`, `no-pending-event`. No flow method throws, and every error leaves the state unchanged (Requirement 10.11).

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system—essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Magnetic Storm is excluded from Days 1 and 2

For all sequences of random values driving `beginDay`, when `drawDailyEvent` is called with day 1 or day 2, the returned `eventId` is never `magneticStorm`.

**Validates: Requirements 4.3, 4.4**

### Property 2: No Event_Pool event repeats within a run

For all sequences of three successful day draws in one run, the three Event_Pool ids actually consumed by `usedEventIds` are pairwise distinct.

**Validates: Requirements 4.2, 4.5, 12.10**

### Property 3: Candidate index mapping is exact

For all candidate lists of length n ≥ 1 and all r in [0, 1), `pickCandidate(candidates, r)` returns the candidate at index `floor(r * n)`, and for all r outside [0, 1) or non-numeric r, it returns an `invalid-random-value` error without mutating `usedEventIds` or `stormDrawn`.

**Validates: Requirements 4.6, 4.9**

### Property 4: Day 3 candidate set has exactly 4 members when Days 1-2 drew normal events

For all runs where Day 1 and Day 2 each drew an Event_Pool event, `getCandidatesForDay(3)` returns exactly the 3 unused Event_Pool ids plus `magneticStorm` (4 total).

**Validates: Requirements 4.3, 12.10**

### Property 5: Critical resources stay within 0 and 10 after any change

For all sequences of calls to `modifyResource` on `energy`, `lifeSupport` or `integrity` with any finite amount, the resulting value is always between 0 and 10 inclusive; `science` is always ≥ 0 with no upper bound.

**Validates: Requirements 1.5, 2.9, 3.6**

### Property 6: Defeat is checked after every change and is terminal

For all flow method calls (`beginCatastrophe`, `beginDay`, `submitResolutionInput`, `resolveFinalDilemma`, `endDay`) in which a Critical_Resource reaches 0, the run status becomes `defeat` and the Ending screen is returned from that same call. All remaining changes of that stage are skipped, so every resource keeps the value it had at the moment of defeat (clamped at 0). Once `status` is `defeat`, no further flow method changes any resource.

**Validates: Requirements 1.5, 2.7, 3.6, 7.6, 8.1, 12.3, 13.8**

### Property 7: Talos-IA passive totals exactly 3 science per run, at the specified timings

For all complete runs played with the Talos-IA ship and no defeat, the passive adds exactly 1 science at the start of each of Days 1, 2 and 3 (3 in total), at most once per Day, before the Daily_Event of that Day is drawn. In each `beginDay` result `startChanges` equals `{ science: 1 }` and `changes` (the event resolution) never contains the passive: `changes.science` equals the net science difference measured from the snapshot taken after the passive. `endDay` never changes `science` on any ship, and the Final_Dilemma screen opens with `science` that already includes the Day 3 +1. For all runs with a different ship, `startChanges` is `{}` on every Day and the passive adds 0 science.

**Validates: Requirements 2.3, 2.4, 2.5, 2.6, 2.10, 7.10, 12.4, 12.11, 13.6**

### Property 8: Daily consumption is a no-op

For all Days ended while the run is active and for all ships (including Talos-IA), `endDay()` changes no resource value, because every entry in `DAILY_CONSUMPTION` is 0 and the ship passive is applied at the start of the Day, not at its end.

**Validates: Requirements 2.1, 12.12**

### Property 9: The Catastrophe stage applies travel, extraction and damage in order, with the exact net effect

For all valid (ship, artifact) pairs and all valid crew rosters, starting from 10/10/10/0, `beginCatastrophe` applies, in this order, the ship `travelEnergyCost` to `energy`, the artifact `extractionEnergyCost` to `energy`, the artifact `scienceGain` to `science`, and the table losses to `integrity` and `lifeSupport`. When no step reaches a depleted Critical_Resource, the final resources equal `energy = 10 - travelEnergyCost - extractionEnergyCost`, `science = scienceGain`, `integrity = 10 - damage.integrity`, `lifeSupport = 10 - damage.lifeSupport` (each Critical_Resource clamped at 0). For all (ship, artifact) pairs absent from the damage table, and for all stage data that is missing or not an integer, `beginCatastrophe` returns an error without changing any resource.

**Validates: Requirements 3.1, 3.2, 3.3, 3.6, 3.7, 12.8, 13.3, 13.8, 13.9, 13.10**

### Property 10: Crew-gated events resolve consistently with crew presence

For all of Cabin Stress Crisis, Radiation Leak, Fuel Leak and Loss of Signal with Earth, and for all crew rosters, resolving the event yields the automatic-resolution text and a zero resource delta when and only when the mitigating specialist is aboard (and, for Loss of Signal, the ship is not Talos-IA); otherwise it requests a Resolution_Input and leaves all resources unchanged until the input arrives.

**Validates: Requirements 5.2, 5.3, 5.4, 5.5, 5.6, 5.9, 6.1, 6.2, 6.3**

### Property 11: Resolution_Input outcomes match the event definition exactly

For all of Radiation Leak, Fuel Leak and Loss of Signal with Earth, and for both `success` and `failure` inputs, `submitResolutionInput` applies exactly the resource delta and text defined for that (event, result) pair, and a second call with no pending event returns a `no-pending-event` error without changing resources.

**Validates: Requirements 6.4, 6.5, 6.6, 6.7, 6.8, 6.9, 12.9**

### Property 12: Final Dilemma outcomes match the GDD deltas, with the Risk It defeat edge case

For all pre-dilemma `energy`/`science` values (on Talos-IA the `science` value already includes the three day-start passives), selecting Play it Safe reduces `science` by 4 (floored at 0) and increases `energy` by 2; selecting Risk It increases `science` by 2 and reduces `energy` by 2 (floored at 0), and when pre-dilemma `energy` is ≤ 2, the run ends in defeat immediately after the choice.

**Validates: Requirements 7.3, 7.4, 7.5, 7.6, 12.3, 12.4, 12.5**

### Property 13: Ending is a pure function of final resources

For all final resource states reached without an earlier defeat, the Ending is `defeat` if any Critical_Resource is ≤ 0, else `professionalFailure` if `science` (floored at 0) is 0-4, `scientificSuccess` if 5-9, `historicDiscovery` if ≥ 10 — depending only on the final resource values, not on the path taken to reach them.

**Validates: Requirements 8.1, 8.2, 8.3, 8.4, 8.5, 12.6, 12.7**

### Property 14: Invalid or out-of-sequence flow calls never mutate state

For all flow method calls made with an invalid phase, invalid day, invalid random value, invalid dilemma option, no pending event, or invalid stage data, the method returns `{ ok: false, error }` without throwing, and the full `GameState` (resources, day, phase, usedEventIds, pendingEvent, history) and the day-start tracking are unchanged after the call. This includes a `beginDay` call with an invalid random value on Talos-IA: the passive is rolled back, so a later valid call applies it exactly once.

**Validates: Requirements 4.8, 4.9, 4.10, 10.11, 13.10**

### Property 15: Starting resources are always 10/10/10/0

For all ships, artifacts and valid crew rosters, a game that has just been started with `startGame` and has not yet run the Catastrophe has `energy` 10, `lifeSupport` 10, `integrity` 10 and `science` 0, and the status is `active`.

**Validates: Requirements 12.2, 13.1, 13.2, 13.4**

### Property 16: Stage_Changes equal the net difference of the four resources

For all runs and all stages that return `changes` (Catastrophe, a Day's event resolution, the Final Dilemma choice), `changes[key]` equals the value of that resource after the stage minus its value before the stage, for each of the four resources. For a Day, "before" is the snapshot taken after the day-start passive, and `startChanges[key]` equals the net difference caused by the passive alone, so that for each resource `startChanges[key] + changes[key]` equals the net difference over the whole `beginDay` call (missing entries count as 0). A resource whose net difference is 0 has no entry in either list, and `resources` equals the `GameState` resources after the stage.

**Validates: Requirements 13.5, 13.6, 13.7, 10.7, 2.10**

### Property 17: Typewriter round trip

For all strings of 0 to 5,000 characters (including empty, whitespace-only, non-BMP and markup-like strings), all non-string inputs, and all choices of Emphasized_Phrase (a substring of the text, a string that is not in the text, or none): the concatenation of the segment texts of `toSegments(text, phrase)` equals `normalizeText(text)`; at most one segment has `emphasis: true` and its text equals the phrase; for every step n from 0 to the text length, the text of `visibleSegments(segments, n)` equals `visiblePrefix(text, n)` and keeps the emphasis flag of every visible character; and the text written after running a Typewriter to completion, or after `skip()`, equals `normalizeText(text)` exactly.

**Validates: Requirements 16.1, 16.3, 16.10, 16.11, 17.9, 17.10, 17.11**

### Property 18: Skip and cancel are idempotent and at most one Typewriter is active

For all sequences of operations (start a Typewriter, tick, `skip`, `cancel`, start another one, `cancelTyping`) driven through a fake scheduler: `onDone` runs exactly once for each Typewriter that completes or is skipped and never for one that is cancelled; `skip` or `cancel` on a Typewriter that is already done, skipped or cancelled does nothing (no throw, no write, no second `onDone`); a `skip` shows the full text and leaves no live timer; with Reduced_Motion, no timer is ever created and `onDone` runs once; and the number of live timers in the scheduler never exceeds 1, and equals 0 after `cancelTyping()`.

**Validates: Requirements 16.2, 16.3, 16.4, 16.5, 16.6, 16.7, 16.8, 18.9, 18.10**

### Property 19: Asset_Map paths resolve to existing files with exact case, and lookups are safe

For all (kind, id) pairs, where kind and id range over every entry of the Asset_Map and over arbitrary strings (including empty strings, `constructor`, `__proto__`, and the artifact and defeat ids), `getImage(kind, id)` returns either `null` or an object `{ src, alt }` with non-empty strings and never throws; and for every non-null result, `src` is a relative URL that, after percent-decoding, equals a file name in the `assets/img/` directory listing under strict, case-sensitive string comparison, with every file name that contains a space percent-encoded in `src`. For all ids of the crew, ships, events and the three Image_Only_Ending keys, `getImage` returns a non-null result, and for the artifact ids and the Defeat Ending it returns `null`.

**Validates: Requirements 19.1, 19.2, 19.3, 19.6, 23.1, 23.2, 23.3, 24.2, 24.3, 24.4**

### Property 20: Launch advances exactly once and always clears its timer and listener

For all sequences of operations on a Launch timer driven by a fake scheduler and a fake input source (elapse any amount of time, click, key press, cancel, call `start` again, restart with a new timer), at most one `onAdvance` call happens per timer and it happens exactly once if and only if the timer was started, was not cancelled before, and either `LAUNCH_DELAY_MS` elapsed or an input arrived; `onAdvance` never runs after `cancel`; and after the timer advances or is cancelled, the number of live timeouts and the number of live listeners are both 0. For all delays in the allowed range, a timeout expiry and an input in the same step still cause exactly one `onAdvance`.

**Validates: Requirements 21.4, 21.5, 21.6, 21.7, 21.8, 21.9, 21.10**

## Error Handling

- **Invalid loadout at Catastrophe time** (Requirement 3.7): `beginCatastrophe` returns `{ ok: false, error: 'invalid-loadout' }` and changes nothing. `startRun` stays on the loadout screen and shows "Invalid loadout: the mission cannot start." in `#loadout-error`. Day 1 does not start.
- **Invalid stage data** (Requirement 13.10): when `travelEnergyCost`, `extractionEnergyCost`, `scienceGain` or a damage value is missing or not an integer, `beginCatastrophe` returns `{ ok: false, error: 'invalid-stage-data' }` before applying any change, and the loadout screen shows "Stage data is invalid; the mission cannot start."
- **Defeat in the Catastrophe stage** (Requirements 3.6, 13.8): the stage stops at the first change that depletes a Critical_Resource. The remaining steps are skipped, the resources keep the values reached (clamped at 0), and the Defeat Ending is returned with `resources` and `changes`.
- **Event pool exhausted** (Requirement 4.8) / **invalid day** (Requirement 4.10) / **invalid random value** (Requirement 4.9): surfaced as `Result.error` from `EventManager`/`GameManager`. Under normal play the day counter and pool size make them unreachable, but the verification script exercises them directly with bad input.
- **Unreadable crew list** (Requirement 5.10): `crewAboard()` wraps the lookup in `try/catch` and defaults every id to `false`.
- **Card play requested during survival** (Requirement 9.3): no card API exists on `GameManager`, no card markup exists in `index.html`, and no card module exists in the repository, so there is no code path that can receive a card play.
- **Resource change from a disallowed source** (Requirements 9.5, 9.6): the only code that calls `ResourceManager.modifyResource` during the survival phase is in `beginCatastrophe` (travel, extraction, damage), `endDay` (consumption and passive), `beginDay` (Day 3 passive), and `EventManager._applyOutcome` (Daily_Event and Final Dilemma). `applyEffect` and `applyMinigameReward` are not reachable from any flow method.
- **Transition failure** (Requirement 10.8): `navigate` records the target in `stuckScreen`, shows the error, and does not change the Day, resources or sequence position. The next click on a flow control retries the transition.
- **`ShipSelection.js`** (Requirement 11): already removed; see Cleanup Plan step 7.
- **Missing Asset_Map entry** (Requirement 19.6): `getImage` returns `null` for an unknown kind or id, a prototype key or a malformed entry. `setImage` hides the `<img>`, keeps its box, and the text and controls of the screen keep working.
- **Image fails to load** (Requirements 20.6, 21.10, 22.6, 22.9): the `error` event replaces the card image with the placeholder, or shows the alt text inside the same fixed-size box on the Launch, stage and Ending screens. No dimension, Typewriter or control state depends on the image result.
- **Failed Launch transition** (Requirement 10.8): if the transition from the Launch_Screen to the Catastrophe fails, `navigate` shows the transition error and `showLaunch` arms a fresh timer, up to 3 times. The run state is not rolled back. A click or key press during the retry advances the new timer, so the player is never stuck without input.
- **Defeat in the Catastrophe stage** (Requirement 10.4): the Launch_Screen is skipped and the Defeat Ending is shown directly. Any launch timer is cancelled by the transition.
- **Invalid image path in data** (Requirement 24): caught by `tests/assets.test.mjs` and by the Verification_Script before deployment, not at run time.

## Testing Strategy

PBT is appropriate for this feature: `GameManager`, `EventManager` and `ResourceManager` are state transformers over `GameState` with no DOM and a clear input/output contract (Result objects), and behavior varies meaningfully with ship, artifact, crew and random-value combinations. UI rendering (`GameUI`, `ScreenManager`, `index.html`) is excluded from PBT and covered by example-based and string-based smoke tests.

**Property-based tests** (one test file per design property, `tests/property-N.test.mjs`, using only native Node: `node:test`, `node:assert/strict` and plain `.mjs` ES modules, run with `node --test`; no `package.json` and no third-party library, in line with `tech.md`). Each test loops over at least 100 randomized cases produced by the hand-written seeded generator (`mulberry32`) in `tests/helpers/helpers.mjs`, so failures are reproducible from the seed:
- Tag format: `// Feature: survival-narrative-core, Property {n}: {property text}`
- Generators: random ship/artifact/crew-roster combinations from the 3 ships × 3 artifacts × valid rosters; random float sequences in `[0, 1)` and out-of-range values for Property 3; random valid/invalid phase and input combinations for Property 14.
- Properties 1 to 4 exercise `EventManager` directly with an injected deterministic random source.
- Properties 5 to 9 and 12, 13, 15, 16 exercise `GameManager`/`ResourceManager` by driving full or partial runs.
- Properties 10 and 11 exercise `EventManager.resolveEvent`/`submitResolutionInput` with generated rosters.
- Property 14 exercises every flow method with out-of-sequence calls and corrupted stage data (set through the data modules in a copy, or by fixture on the state).

**Changes to `tests/helpers/helpers.mjs`:**
- `buildGame(ship, artifact, crew, randomValues)` keeps its signature and still calls `startGame` only. `started` stays a boolean, and `beginCatastrophe` is still a separate call, which matches the `startGame` / `beginCatastrophe` split in `main.js`.
- Add `STARTING_RESOURCES = { energy: 10, lifeSupport: 10, integrity: 10, science: 0 }`.
- Add `expectedCatastrophe(shipId, artifactId)`: an independent oracle that applies the five stage steps in order to a copy of `STARTING_RESOURCES`, clamping Critical_Resources at 0, and returns `{ resources, defeatedAt }`. It reads the values from `shipsData`, `artifactsData` and `catastropheData`, but does not call `GameManager`.
- Add `netChanges(before, after)`: the signed net difference per resource with zero entries omitted, used by Property 16.

**Test changes by file:**
- `property-9.test.mjs` is rewritten for the new Property 9: it compares `beginCatastrophe` against `expectedCatastrophe` over random pairs and rosters, and adds fixtures for defeat during travel (`energy` set to the ship `travelEnergyCost`; expect `energy` 0, and `science`, `integrity`, `lifeSupport` unchanged) and during extraction (`energy` set to travel plus extraction cost; expect `energy` 0 and `science` still 0 because the gain is skipped). It no longer reads precomputed starting energy or science.
- New `property-15.test.mjs` (starting resources) and `property-16.test.mjs` (Stage_Changes net difference).
- `property-6.test.mjs` is reviewed: its fixtures that lower a Critical_Resource before `beginCatastrophe` still end in defeat, but with the new step order the first depleted resource can be `energy` from travel or extraction, so assertions about which resource reached 0 are made against the oracle.
- `property-14.test.mjs` adds the `invalid-stage-data` case.
- Every other property test that calls `buildGame` then `beginCatastrophe` keeps working, because only the moment the energy and science changes happen has moved, not the final values. Any assertion that reads `energy` or `science` between `startGame` and `beginCatastrophe` is changed to expect the 10/10/10/0 start.
- `helpers.test.mjs` adds a check of the helper oracle against two table rows.

**`tests/smoke.test.mjs` changes (example-based, string-based, no jsdom):**
- Remove the test that `ComicPages.js` contains "Begin Catastrophe →" (that control is not part of the flow).
- Add: `src/main.js` does not import `ComicPages`, `MinigameManager` or `minigamesData`, and `GameUI.js` does not import `LoadoutEffects` (Requirements 10.1, 10.12, 13.4).
- Add: `index.html` contains the ids `loadout-error`, `catastrophe-res-{science,energy,lifeSupport,integrity}`, `catastrophe-deltas`, `dilemma-res-{science,energy,lifeSupport,integrity}`, `dilemma-result-text` and `dilemma-deltas`, and contains no `cards.css` link (Requirements 7.9, 13.5, 14.5).
- Add: the loadout meters in `index.html` show `10 / 10`, `10 / 10`, `10 / 10` and `0`.
- Add: `CardManager.js`, `cardsData.js`, `Card.js`, `LoadoutEffects.js`, `ShipSelection.js` and `styles/cards.css` are absent, and `constants.js` has no `HAND_SIZE` or `PLAYS_PER_TURN` (Requirements 9.1, 11.1, 14.2, 14.6, 14.8).
- Keep: the 9-row damage table test, the ending texts test, the no-card-tray test, and the DOM-access allowlist test.
- Add: `README.md` has no "D2C2-Prometeo", and `structure.md` / `tech.md` contain none of `CardManager`, `cardsData`, `cards.css`, `LoadoutEffects`, `ShipSelection` (Requirements 11.3, 11.4, 14.11).

**Node verification script `src/scripts/verify-survival.mjs`:**
- Runs with plain `node src/scripts/verify-survival.mjs`, importing `GameManager` directly. It uses no DOM and no `window` or `document` (Requirement 12.1).
- Structure unchanged: named checks returning `{ expected, actual }`, a runner that runs every check even after a failure, prints each failing case with expected and actual values, exits `1` on any failure, and otherwise prints `{passed}/{total} checks passed` and exits `0` (Requirements 12.13, 12.14).
- `newGame` asserts the started state is exactly 10/10/10/0 before the Catastrophe (Requirement 12.2), and every match starts at `beginCatastrophe` with no Comic_Phase step.
- The Catastrophe table checks (Requirement 12.8) change: each of the 9 rows starts from 10/10/10/0 and expects the full result `energy = 10 - travel - extraction`, `science = gain`, `integrity = 10 - loss`, `lifeSupport = 10 - loss`, and the expected `changes` object. The old expectation `energy: before.energy` is removed.
- New checks: defeat during travel and defeat during extraction (fixtures on `energy`, with the remaining steps skipped and the Defeat Ending returned); starting resources are the same for all nine (ship, artifact) pairs; `changes` equals the net difference for the Catastrophe, a Day and the dilemma; an invalid-stage-data case returns the error without changing resources.
- The existing mid-day defeat, Play it Safe, Risk It, normal Day 3, three-ending, event matrix, selection invariant, Talos +3 and zero-consumption checks keep their expected values, because the final values after the Catastrophe are the same as the old precomputed starting values plus the damage.

**Additions for the playtest change request (Requirements 2, 7.10, 8, 10.7, 12, 13.6, 15 to 18).**

New properties and files:
- Properties 17 and 18 apply to the pure part of `src/ui/Typewriter.js` plus `createTypewriter` / `startTyping` with an injected fake scheduler (`{ setInterval, clearInterval }` that records live intervals and fires ticks on demand) and a fake `write` that records its arguments. No DOM and no timers of the real clock are used. New files: `tests/property-17.test.mjs` (round trip over strings from `mulberry32`: random lengths 0 to 5,000, random code points including surrogate pairs, markup-like text, a phrase cut from the text or absent, non-string inputs) and `tests/property-18.test.mjs` (random operation sequences, seeded). Both tag their tests `// Feature: survival-narrative-core, Property 17|18: …` and run at least 100 cases.
- `tests/helpers/helpers.mjs` gains `createFakeScheduler()` (live interval count, `tick(n)`, `fireAll()`), used only by Properties 17 and 18.
- `tests/typewriter.test.mjs` (example-based): empty string and non-string run `onDone` once; Reduced_Motion creates no timer; a second `typeText` cancels the first; `typeSequence` skip writes every remaining item.

Existing tests and checks that change:
- `property-7.test.mjs`: `playInstrumented` still wraps `_applyShipPassive`, but now asserts that the passive runs inside `beginDay`, before `drawDailyEvent` (log order `passive` then `draw`), once on each of Days 1, 2 and 3, never inside `endDay` (`endDayDeltas` all 0), and that for each `beginDay` result `startChanges` is `{ science: 1 }` on Talos-IA and `{}` otherwise and `changes` has no extra science from the passive. The "+3 against a non-Talos baseline" test keeps its expectation. The test titles and the old comments about "Day 1 end, Day 2 end and right after the Day 3 draw" are rewritten.
- `property-8.test.mjs`: the Talos-IA case is added to the "`endDay` changes no resource" test.
- `property-12.test.mjs`: the comment and the expected-resources computation for the dilemma keep the same totals (three passives by Day 3), but the passive is no longer attributed to the Day 3 draw.
- `property-14.test.mjs`: adds a Talos-IA `beginDay` with an invalid random value that must leave `science` and `_passiveDay` unchanged.
- `property-16.test.mjs`: the Day check takes `before` after the passive: it asserts `res.changes` against the net difference from `res.startResources` and `res.startChanges` against the net difference from the value before the call, and that `startChanges + changes` equals the whole-call difference. The `dayStart` snapshot variable is replaced by these two baselines.
- `property-5.test.mjs` (lines 104 to 106) reads the clamped values from `game.getState().resources` instead of `getEnding().stats`, because `getEnding` no longer returns `stats`. `property-6.test.mjs` and `property-13.test.mjs` call `getEnding()` only for `type`, title and text, so they keep working.
- `smoke.test.mjs`: add (a) `index.html` has no element with id `ending-resources`, `ending-stats` or `ending-science|energy|lifeSupport|integrity`, and `GameUI.js` does not contain `ending-resources` or `ending-stats` (Requirements 8.11, 8.12); (b) `main.css` has no `#ending-resources` or `#ending-stats` selector; (c) superseded by the image-integration change: `main.css` has no selector containing `data-visual="newspaper"`, `"magazine"` or `"museum"` and no text "THE DAILY ORBIT", "SCIENCE & SPACE" or "ON DISPLAY" (Requirement 22.12); (d) the `.modal-box` rule uses `var(--console-*)` custom properties and `font-family: var(--console-font)`, has no `overflow: hidden` and no fixed `height`, and the modal text in `index.html` is unchanged (Requirements 15.1 to 15.4); (e) `constants.js` exports `TYPEWRITER_INTERVAL_MS`, `TYPEWRITER_SLOW_INTERVAL_MS` and `PREPARE_MISSION_AUTO_ADVANCE_MS` as non-negative integers with the slow interval greater than the normal one, and `PREPARE_MISSION_AUTO_ADVANCE_MS + TRANSITION_MS <= 500`; (f) `main.css` defines `--narrative-size` and `.emphasis` uses `font-size: 1.25em` or more; (g) `index.html` has `#skip-typing`, `#screen-prepare` with the class `story-screen--text-only`, `#day-start-deltas`, `#day-start-label`, `#day-resolution-label`, and contains the Prepare Mission text 0 times (it lives in `introData.js`); (h) `Typewriter.js` does not use `innerHTML`; (i) the DOM-access allowlist test still passes, because `Typewriter.js` is under `src/ui/`.
- `src/scripts/verify-survival.mjs`: the check "Talos-IA passive: +1 after Day 1 end, +1 after Day 2 end, +1 at the Day 3 draw" is rewritten to assert +1 at the start of Days 1, 2 and 3 (inside `startChanges`, before the draw, absent from `changes`, and 0 science change in `endDay`). The check "Talos-IA adds exactly 3 science over a match" keeps its total. The "Play it Safe on Talos-IA" check keeps its numbers (science 6 before the choice), and its comment now says the passives come from the day starts. The "changes equal the net difference" check is extended with `startChanges`. New checks: a non-Talos match has empty `startChanges` on every Day; a Quiet Day result has `changes` `{}` and a non-empty `startChanges` on Talos-IA; `getEnding()` has no `stats` key. The labels of all checks are renumbered to the current Requirement 12 numbering (12.3 defeat, 12.4 Play it Safe, 12.5 Risk It, 12.6 normal Day 3, 12.7 three endings, 12.8 table, 12.9 event matrix, 12.10 selection invariants, 12.11 Talos, 12.12 consumption).
- Manual browser check (not automated): viewports of 360 px and 1280 px for the three image-only Endings, the stage images, the Loadout cards and the intro modal, the Typewriter at normal and slow speed, the Skip button and text click, Reduced_Motion with the OS setting on, and the Prepare Mission auto-advance.

**Additions for the image integration change request (Requirements 8, 10, 12, 19 to 24).**

PBT applies to the Asset_Map lookup (a pure function over strings plus a finite table) and to `LaunchTimer` (a pure state machine with injected scheduler and input source). It does not apply to the card, stage and ending rendering or to the CSS, which use example-based and string-based smoke tests, plus a manual browser check.

New files and the property tests (native Node, `node:test`, seeded `mulberry32`, at least 100 cases, tag `// Feature: survival-narrative-core, Property {n}: {text}`):
- `tests/property-19.test.mjs` (Property 19): imports `assetsData`, `getImage` and `checkImagePaths`. Generators: every (kind, id) pair of the map, random strings, and the hostile ids `constructor`, `__proto__`, `toString`, `''`, `lynceus`, `defeat`. It asserts the null-or-valid shape, no throw, and strict case-sensitive existence of each decoded path against `fs.readdirSync('assets/img')`. A negative case mutates the case of one path in a copy and asserts that `checkImagePaths` reports it with the closest file name.
- `tests/property-20.test.mjs` (Property 20): imports `createLaunchTimer` only. A fake scheduler (see below) and a fake input source (`listen` that records live handlers and exposes `fire()`) drive random operation sequences (advance time by a random number of ms, click, key, cancel, second `start`, new timer). It asserts at most one `onAdvance` per timer, exactly one under the stated condition, none after `cancel`, and 0 live timeouts and 0 live listeners after the timer ends. It includes the same-step case: time reaches `LAUNCH_DELAY_MS` and an input fires in the same step.
- `tests/helpers/fakeScheduler.mjs` gains a timeout API next to the interval API: `setTimeout(fn, ms)`, `clearTimeout(id)`, `advance(ms)` (fires due timeouts in time order, including ones created while advancing), and a `timeouts` getter with the number of live timeouts. The interval functions used by Properties 17 and 18 are unchanged.
- `tests/assets.test.mjs` (example-based): (a) every path of `collectReachableImagePaths` passes `checkImagePaths`; (b) the case-sensitive comparison uses the directory listing, with a fixture that asserts `closestFileName('scientificSuccess.jpeg', listing)` is `scientificSucces.jpeg` and that a wrong-case path is reported; (c) percent-decoding: `professional%20failure.jpeg` resolves and `professional failure.jpeg` is reported as `not-encoded`; (d) Asset_Map coverage of all crew, ship and event ids and the three ending keys, no `artifacts` group, no `defeat` entry, the exact path list of Requirement 19.2, and non-empty alt texts; (e) the ending alt texts equal `endingsData` texts; (f) the comic-page and minigame images are excluded: renaming them in a fixture directory does not change the result (Requirement 24.5); (g) `loadoutData` has `imagePath` equal to the Asset_Map `src` for every crew and ship, and an empty `imagePath` for every artifact; (h) `LOADOUT_IMAGE_PATHS` no longer exists.
- `tests/launch.test.mjs` is not needed: `property-20.test.mjs` also contains the example cases (timer expiry, click, key, cancel before expiry, restart).

Changes to `tests/smoke.test.mjs`:
- `index.html` contains `id="screen-launch"` with `id="launch-image"`, `id="catastrophe-image"`, `id="day-image"`, `id="dilemma-image"` and `id="ending-body"`, contains no `id="ending-title"` and no `id="ending-text"` (they are created by `renderEnding` for the Defeat Ending only), and `GameUI.js` creates `ending-image` (Requirements 21.3, 22.1 to 22.3, 22.7).
- The `#screen-launch` block contains no `<p`, `<h1`, `<h2`, `<button` and no text node (Requirement 21.3).
- `main.css` has no `newspaper`, `magazine` or `museum` selector, has `#screen-ending[data-visual="image"]` with `object-fit: contain`, has `.image-box--stage` with `height: min(40vh` or a height not greater than `40vh`, and `.launch-screen` has no `animation` or `transition` property (Requirements 21.9, 22.5, 22.12).
- No file under `src/ui/` and not `src/core/ScreenManager.js` contains `assets/img/` (Requirement 19.5). `main.js` is excluded because it holds the comet story path.
- `constants.js` exports `LAUNCH_DELAY_MS` as an integer between 1500 and 4000 and `SCREENS.LAUNCH === 'screen-launch'` (Requirement 21.6).
- `GameUI.js` does not contain "PATH NOT ASSIGNED" or `crew-emblem`, and contains `IMAGE SLOT` (Requirement 20.3).
- `endingsData.js` keeps the exact three GDD texts and uses `visual: 'image'` for them and `'terminal'` for defeat.
- `ScreenManager.js` imports and calls `cancelLaunch` (Requirement 21.8). The DOM-access allowlist test still passes, because `LaunchTimer.js` is under `src/ui/` and `imagePaths.mjs` is under `src/scripts/` and uses no `document` or `window`.

Changes to `src/scripts/verify-survival.mjs` (Requirements 12.2, 12.15, 12.16):
- The 12.2 check also asserts that the stage result used by the Launch_Screen path leaves Resources unchanged: after `startGame` and `beginCatastrophe` the resources equal the Catastrophe result `resources`, and no flow method is called between that result and `beginDay` by the launch path (the Launch_Screen is UI only).
- New checks `24.x image path <path>`: one check per entry of `collectReachableImagePaths(root)`, run through `checkImagePaths`, printing the name, expected path and actual result of each failure. The script exits non-zero if any path is missing, using the existing runner (all checks run, then exit code 1).
- New check `24.4 Asset_Map coverage`: every crew, ship and event id and the three ending keys have an entry; `getImage('artifacts', 'lynceus')` and `getImage('endings', 'defeat')` are null.
- The `getEnding()` check also asserts that the three non-defeat endings keep their GDD `text` and that `visual` is `'image'` for them and `'terminal'` for defeat.

Manual browser checks (not automated): the Launch_Screen advances after about 2.5 s, on click and on any key, once only; Reduced_Motion has the same delay with no animation; a renamed `launch.png` shows the alt text and still advances; each stage image keeps controls visible at 360 px and 1280 px; each image-only Ending fits without scrolling at both widths; no failed image request in the network log.

