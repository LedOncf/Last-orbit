# Implementation Plan: Survival Narrative Core

## Overview

The plan follows the approved design (vanilla JavaScript ES modules, no framework, no DOM in `GameManager`/`EventManager`/`ResourceManager`). Order: constants and data files, then the Node-testable core flow, then UI and screens, then legacy cleanup (`MAX_TURNS`, `ShipSelection.js`, steering update), then the Node verification script and the native-Node tests.

Working assumptions confirmed by the user: the 5 pre-survival minigames give no resource rewards, and `CardManager.js`, `Card.js`, `cardsData.js` and `cards.css` stay in the repository untouched and unreferenced by the survival flow.

Tests use only native Node (`node:test`, `node:assert/strict`, plain `.mjs` ES modules) with a hand-written seeded generator (mulberry32) for randomized cases. There is no `package.json`, no `npm install` and no third-party library, consistent with `.kiro/steering/tech.md`.

All player-facing text is English. Numbers live in `src/data/` or `src/utils/constants.js`.

## Tasks

- [x] 1. Constants and data layer
  - [x] 1.1 Add new constants to `src/utils/constants.js`
    - Add `MAX_DAYS = 3`, `DAILY_CONSUMPTION` (all four resources 0), `SCIENCE_THRESHOLDS = { success: 5, historic: 10 }`
    - Add `SCREENS.CATASTROPHE`, `SCREENS.DAY`, `SCREENS.DILEMMA`
    - Keep `MAX_TURNS` and `TURN_CONSUMPTION` for now so the code still loads; they are removed in task 5.1
    - _Requirements: 1.2, 2.1, 8.10, 10.2_

  - [x] 1.2 Create `src/data/catastropheData.js`
    - Export `CATASTROPHE_ALERT_TEXT` and `catastropheData` keyed by artifact id (`lynceus`, `phoebus`, `prometheus`) with GDD scenario text and the 9-row damage table per ship (`pegaso`, `hercules`, `talos`)
    - Read the scenario texts from `docs/GDD_LAST_ORBIT.md`
    - _Requirements: 3.2, 3.3, 3.4, 3.5_

  - [x] 1.3 Rewrite `src/data/eventsData.js`
    - Replace the 6 placeholder events with the 5 Event_Pool events and the Magnetic Storm, using the exact intro, automatic-resolution, success and failure texts and deltas from requirements 5, 6 and 7
    - Export `EVENT_POOL_IDS` and `MAGNETIC_STORM_ID`
    - Include `mitigatingCrew`, `needsResolutionInput`, `resolveAuto`, `resolveInput` and the storm `options`
    - _Requirements: 4.1, 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 6.4, 6.5, 6.6, 6.7, 6.8, 6.9, 7.1, 7.3, 7.4_

  - [x] 1.4 Create `src/data/endingsData.js`
    - Define `defeat`, `professionalFailure`, `scientificSuccess`, `historicDiscovery` with title, exact GDD text and `visual` (`terminal | newspaper | magazine | museum`)
    - _Requirements: 8.6, 8.7, 8.8, 8.9_

  - [x] 1.5 Remove resource rewards from `src/data/minigamesData.js`
    - Set each page's `reward.resources` to `{}`; keep non-resource effects such as page 5's `mentalHealth`
    - Confirm the survival phase starts from the GDD numbers
    - _Requirements: 2.1, 3.3_

- [x] 2. Node-testable core flow
  - [x] 2.1 Amend `src/core/GameState.js`
    - Replace `turn`/`maxTurns` with `day` (1..3) and `maxDays` from `MAX_DAYS`
    - Add `phase`, `usedEventIds`, `stormDrawn`, `pendingEvent`, `endingType`
    - _Requirements: 1.1, 1.2, 1.6_

  - [x] 2.2 Amend `src/systems/ResourceManager.js`
    - Rename `consumeTurnResources()` to `consumeDailyConsumption()` reading `DAILY_CONSUMPTION`
    - Keep clamping: critical resources 0 to 10, `science` minimum 0 with no upper bound
    - _Requirements: 2.1, 2.2, 2.9_

  - [x] 2.3 Rewrite `src/systems/EventManager.js`
    - Implement the constructor with an injectable random source, `pickCandidate`, `getCandidatesForDay`, `drawDailyEvent`, `crewAboard` (with try/catch fallback), `resolveEvent`, `submitResolutionInput`, `resolveFinalDilemma` and `_applyOutcome`
    - Return `{ ok: false, error }` for invalid random value, exhausted pool, invalid day, invalid dilemma option and no pending event, without mutating state
    - Add one English history entry per resolved event
    - _Requirements: 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 4.9, 4.10, 5.8, 5.9, 5.10, 6.1, 6.2, 6.3, 6.12, 7.3, 7.4, 7.5_

  - [x] 2.4 Rewrite the flow methods in `src/core/GameManager.js`
    - Add `beginCatastrophe`, `beginDay`, `submitResolutionInput`, `resolveFinalDilemma`, `endDay`, `_checkDefeat`, `_determineEnding`, and update `getEnding` to use `endingsData`
    - Apply the Talos-IA passive at the end of Days 1 and 2 (after consumption) and right after the Day 3 draw
    - Check defeat immediately after every resource change and never throw: return error results for out-of-sequence calls
    - Update `startGame()` to stop calling `CardManager` and set `phase = null`; do not import `CardManager` in the survival flow
    - Leave the card files untouched
    - _Requirements: 1.3, 1.4, 1.5, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8, 3.1, 3.6, 3.7, 7.2, 7.6, 7.7, 7.8, 8.1, 8.2, 8.3, 8.4, 8.5, 9.1, 9.3, 9.4, 9.5, 9.6, 10.10, 10.11_

- [x] 3. Checkpoint - Core flow
  - Ensure all tests pass, ask the user if questions arise.

- [x] 4. UI and screens
  - [x] 4.1 Update `index.html`
    - Add `#screen-catastrophe`, `#screen-day` and `#screen-dilemma` as `.screen` siblings of `#screen-ending`, reusing the `.story-screen`/`.story-console` layout
    - Remove the card tray markup (`.card-tray`, `#card-hand`, `#plays-left`) from the survival path
    - _Requirements: 9.2, 10.1, 10.2_

  - [x] 4.2 Extend `src/ui/GameUI.js`
    - Update the HUD to use `day`/`maxDays` and drop `renderHand`/card wiring from the survival path
    - Add `renderCatastrophe`, `renderDay`, `renderDailyEventResult` (text plus signed deltas, End Day disabled until both are shown), `renderResolutionButtons` (exactly "Succeed"/"Fail", one-shot via `{ once: true }`), `renderDilemma` (both buttons disabled after the first choice), `showTransitionError`
    - Rewrite `renderEnding` to set `dataset.visual` and show the four resource values, with negative values shown as 0
    - _Requirements: 3.4, 5.7, 6.10, 6.11, 7.1, 7.7, 8.11, 9.2, 10.6, 10.7, 10.8_

  - [x] 4.3 Update `src/core/ScreenManager.js` and `src/core/ComicPages.js`
    - Register the new screen ids in `ScreenManager`; keep `goToScreen` returning `false` on failure
    - Change the last comic page button label to "Begin Catastrophe →"
    - _Requirements: 10.1, 10.8, 10.9_

  - [x] 4.4 Wire the survival flow in `src/main.js`
    - On the last comic page, call `gm.beginCatastrophe()` and show the Catastrophe screen; show an inline error on `invalid-loadout`
    - Add a day driver: `beginDay(Math.random())`, resolution buttons, dilemma buttons, End Day → `endDay()` and Ending routing
    - Check `goToScreen` return values and call `showTransitionError()` on failure
    - Keep `document`/`window` out of every file except `src/ui/` and `ScreenManager.js`
    - _Requirements: 1.3, 1.4, 1.5, 3.4, 3.7, 7.8, 10.1, 10.2, 10.3, 10.4, 10.5, 10.8, 10.9_

  - [x] 4.5 Add ending visual styles in `styles/main.css`
    - Add one rule block per `data-visual` value: `terminal`, `newspaper`, `magazine`, `museum`
    - Reuse the existing `#screen-ending` layout with no new DOM elements
    - _Requirements: 8.6, 8.7, 8.8, 8.9_

- [x] 5. Legacy cleanup
  - [x] 5.1 Remove `MAX_TURNS` and `TURN_CONSUMPTION`
    - Delete both from `src/utils/constants.js` and remove every remaining reference to them and to the turn counter (`grep -rn "MAX_TURNS\|TURN_CONSUMPTION\|\.turn\b"` over `src/` and `index.html`)
    - Remove `VICTORY_SCIENCE` if unused after the ending logic change
    - _Requirements: 1.6, 2.1_

  - [x] 5.2 Remove `src/core/ShipSelection.js` and update steering
    - Re-run `grep -rn "ShipSelection"` and delete the file only if no import, `import()` or `<script>` reference exists; otherwise report each referencing file as blocked
    - Remove "ShipSelection" from the core/ line in `.kiro/steering/structure.md`
    - _Requirements: 11.1, 11.2, 11.3, 11.4_

- [x] 6. Checkpoint - Game boots and plays through
  - Ensure all tests pass, ask the user if questions arise.

- [x] 7. Verification script and tests
  - [x] 7.1 Create `src/scripts/verify-survival.mjs`
    - Run with plain `node`, with no `window`/`document`; use an injected deterministic random source
    - Implement checks for requirements 12.2 to 12.11: defeat mid-day, Play it Safe (including Talos passive timing), Risk It, normal Day 3 with no dilemma, the three non-defeat endings, the full 9-row Catastrophe table, the 4-case crew × Resolution_Input matrix per Event_Pool event, storm never on Days 1 and 2 and no repeated events, Talos +3 total, zero daily consumption
    - Run every check even after failures, print failing names with expected and actual values, exit 1 on any failure, otherwise print "{passed}/{total} checks passed" and exit 0
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 12.7, 12.8, 12.9, 12.10, 12.11, 12.12, 12.13_

  - [x] 7.2 Create the shared native-Node test helper
    - Add `tests/helpers/helpers.mjs` (`.mjs` so plain ES modules work with no `package.json`); import only `node:` built-ins and project files
    - Export a small seeded pseudo-random generator `mulberry32(seed)` returning floats in `[0, 1)`, plus helpers to pick items and build random float sequences, so each test runs many randomized but reproducible cases (for example 200 seeds per property)
    - Export a builder that creates a `GameManager` from a ship, artifact, crew roster and random-value array without a DOM
    - No `package.json`, no `npm install`, no third-party libraries
    - _Requirements: 10.10, 12.1_

  - [x]* 7.3 Write property test for Magnetic Storm exclusion on Days 1 and 2
    - **Property 1: Magnetic Storm is excluded from Days 1 and 2**
    - **Validates: Requirements 4.3, 4.4**
    - Write in `tests/property-1.test.mjs` using `node:test` and `node:assert/strict`, looping over many cases from the seeded `mulberry32` helper

  - [x]* 7.4 Write property test for no repeated Event_Pool event
    - **Property 2: No Event_Pool event repeats within a run**
    - **Validates: Requirements 4.2, 4.5, 12.9**
    - Write in `tests/property-2.test.mjs` using `node:test` and `node:assert/strict`, looping over many cases from the seeded `mulberry32` helper

  - [x]* 7.5 Write property test for candidate index mapping
    - **Property 3: Candidate index mapping is exact**
    - **Validates: Requirements 4.6, 4.9**
    - Write in `tests/property-3.test.mjs` using `node:test` and `node:assert/strict`, looping over many cases from the seeded `mulberry32` helper

  - [x]* 7.6 Write property test for the Day 3 candidate set
    - **Property 4: Day 3 candidate set has exactly 4 members when Days 1-2 drew normal events**
    - **Validates: Requirements 4.3, 12.9**
    - Write in `tests/property-4.test.mjs` using `node:test` and `node:assert/strict`, looping over many cases from the seeded `mulberry32` helper

  - [x]* 7.7 Write property test for resource clamping
    - **Property 5: Critical resources stay within 0 and 10 after any change**
    - **Validates: Requirements 1.5, 2.9, 3.6**
    - Write in `tests/property-5.test.mjs` using `node:test` and `node:assert/strict`, looping over many cases from the seeded `mulberry32` helper

  - [x]* 7.8 Write property test for immediate terminal defeat
    - **Property 6: Defeat is checked immediately and is terminal**
    - **Validates: Requirements 1.5, 2.7, 7.6, 8.1**
    - Write in `tests/property-6.test.mjs` using `node:test` and `node:assert/strict`, looping over many cases from the seeded `mulberry32` helper

  - [x]* 7.9 Write property test for the Talos-IA passive
    - **Property 7: Talos-IA passive totals exactly 3 science per run, at the specified timings**
    - **Validates: Requirements 2.3, 2.4, 2.5, 2.6, 12.10**
    - Write in `tests/property-7.test.mjs` using `node:test` and `node:assert/strict`, looping over many cases from the seeded `mulberry32` helper

  - [x]* 7.10 Write property test for zero daily consumption
    - **Property 8: Daily consumption is a no-op**
    - **Validates: Requirements 2.1, 12.11**
    - Write in `tests/property-8.test.mjs` using `node:test` and `node:assert/strict`, looping over many cases from the seeded `mulberry32` helper

  - [x]* 7.11 Write property test for the Catastrophe table
    - **Property 9: Catastrophe damage matches the table exactly**
    - **Validates: Requirements 3.3, 3.6, 3.7, 12.7**
    - Write in `tests/property-9.test.mjs` using `node:test` and `node:assert/strict`, looping over many cases from the seeded `mulberry32` helper

  - [x]* 7.12 Write property test for crew-gated events
    - **Property 10: Crew-gated events resolve consistently with crew presence**
    - **Validates: Requirements 5.2, 5.3, 5.4, 5.5, 5.6, 5.9, 6.1, 6.2, 6.3**
    - Write in `tests/property-10.test.mjs` using `node:test` and `node:assert/strict`, looping over many cases from the seeded `mulberry32` helper

  - [x]* 7.13 Write property test for Resolution_Input outcomes
    - **Property 11: Resolution_Input outcomes match the event definition exactly**
    - **Validates: Requirements 6.4, 6.5, 6.6, 6.7, 6.8, 6.9, 12.8**
    - Write in `tests/property-11.test.mjs` using `node:test` and `node:assert/strict`, looping over many cases from the seeded `mulberry32` helper

  - [x]* 7.14 Write property test for Final Dilemma outcomes
    - **Property 12: Final Dilemma outcomes match the GDD deltas, with the Risk It defeat edge case**
    - **Validates: Requirements 7.3, 7.4, 7.5, 7.6, 12.3, 12.4**
    - Write in `tests/property-12.test.mjs` using `node:test` and `node:assert/strict`, looping over many cases from the seeded `mulberry32` helper

  - [x]* 7.15 Write property test for ending determination
    - **Property 13: Ending is a pure function of final resources**
    - **Validates: Requirements 8.1, 8.2, 8.3, 8.4, 8.5, 12.5, 12.6**
    - Write in `tests/property-13.test.mjs` using `node:test` and `node:assert/strict`, looping over many cases from the seeded `mulberry32` helper

  - [x]* 7.16 Write property test for invalid calls
    - **Property 14: Invalid or out-of-sequence flow calls never mutate state**
    - **Validates: Requirements 4.8, 4.9, 4.10, 10.11**
    - Write in `tests/property-14.test.mjs` using `node:test` and `node:assert/strict`, looping over many cases from the seeded `mulberry32` helper

  - [x]* 7.17 Write unit and smoke tests
    - Check the 9 Catastrophe rows, the 4 ending texts and visuals, the "Begin Catastrophe →" label, 0 card-tray elements in the survival screens of `index.html`, and that `src/core/ShipSelection.js` is absent
    - Check that no file under `src/` other than `src/ui/` and `ScreenManager.js` references `document` or `window`
    - Write in `tests/smoke.test.mjs` using `node:test`, `node:assert/strict` and `node:fs` only (string checks on `index.html`, no jsdom)
    - _Requirements: 3.3, 8.6, 8.7, 8.8, 8.9, 9.2, 10.1, 10.9, 11.1_

- [x] 8. Final checkpoint - Ensure all tests pass
  - Run `node src/scripts/verify-survival.mjs` and `node --test` (native Node only; no `npm` commands).
  - Ensure all tests pass, ask the user if questions arise.

- [x] 9. Flow change, stage-time resources and cleanup
  - All sub-tasks in this section are required, including the test tasks, because the change request asks for the tests to be updated and passing. Tests use native Node only (`node:test`, `node:assert/strict`, plain `.mjs`), with no `package.json` and no third-party library.

  - [x] 9.1 Core: stage-time resources and Stage_Changes in `GameManager`
    - In `src/core/GameManager.js`, make `startGame` set `state.resources = { ...initialResources }` (imported from `src/data/initialResources.js`, 10/10/10/0) and stop importing `getStartingResources`; keep its boolean return and loadout validation
    - Rewrite `beginCatastrophe` to validate every stage value first (return `{ ok: false, error: 'invalid-stage-data' }` with no mutation if any is missing or not an integer), then apply in order: ship `travelEnergyCost`, artifact `extractionEnergyCost`, artifact `scienceGain`, damage to `integrity`, damage to `lifeSupport`, with a defeat check after each step that skips the remaining steps
    - Add `_snapshot()` and `_changesSince(before)` helpers (signed net change per resource, zero entries omitted)
    - Include `resources` and `changes` in the results of `beginCatastrophe`, `beginDay` (store the snapshot in `_stageStart`), `submitResolutionInput` (relative to `_stageStart`), `resolveFinalDilemma` (own snapshot, also returns `text`) and `endDay` (`resources` only)
    - Delete `src/systems/LoadoutEffects.js` after removing its imports from `GameManager.js` and `GameUI.js`
    - _Requirements: 3.1, 3.2, 3.3, 3.5, 3.6, 3.7, 7.3, 7.4, 7.6, 10.7, 10.11, 13.1, 13.3, 13.4, 13.5, 13.6, 13.7, 13.8, 13.9, 13.10_

  - [x] 9.2 UI and HTML: loadout meters, Catastrophe and Dilemma values, Day deltas
    - In `index.html`, keep the static loadout meters at 10/10/10/0, add `<p id="loadout-error" class="story-error" role="alert" hidden>`, add `catastrophe-res-{science,energy,lifeSupport,integrity}` and `#catastrophe-deltas` to the Catastrophe screen, and add `dilemma-res-{science,energy,lifeSupport,integrity}`, `#dilemma-result-text` and `#dilemma-deltas` to the Dilemma screen
    - In `src/ui/GameUI.js`, make `renderLoadout` read `initialResources` (science bar width 0), add `showLoadoutError(message)`, add shared `renderResourceList(prefix, resources)` and `renderChangeList(listId, changes)`, update `renderCatastrophe` to show values and Stage_Changes ("No resource change" when empty), make `renderDilemma` show the four values, add `renderDilemmaResult({ text, resources, changes })`, and make `renderDailyEventResult` use `changes` instead of the nominal delta
    - _Requirements: 3.4, 7.1, 7.9, 7.10, 10.6, 10.7, 13.2, 13.5, 13.6, 13.7_

  - [x] 9.3 Wiring in `src/main.js`
    - Loadout confirm calls `gm.reset()`, `gm.startGame(loadout)`, then `gm.beginCatastrophe()`; on `ok: false` stay on the loadout screen and call `GameUI.showLoadoutError` (stage-data message for `invalid-stage-data`); on success render and navigate to `SCREENS.CATASTROPHE`, or go to the Ending on defeat
    - Remove the `ComicPages`, `MinigameManager` and `minigamesData` imports and calls, `#btn-next-page` wiring and any use of `SCREENS.GAME` from the run flow
    - After the dilemma choice call `GameUI.renderDilemmaResult(result)` before routing to the Ending
    - Make restart call `gm.reset()` and `GameUI.resetLoadout()` and return to `SCREENS.INTRO`, with no minigame or comic reset
    - Keep `navigate`/`retryStuck` behavior and check `goToScreen` return values
    - _Requirements: 3.4, 3.7, 7.8, 10.1, 10.2, 10.3, 10.4, 10.5, 10.8, 10.12, 13.10_

  - [x] 9.4 Cleanup of card code
    - Search `src/`, `tests/`, `index.html` and `styles/` for references to `CardManager.js`, `cardsData.js` and `cards.css`; if any unexpected reference exists, keep the files and report the blocked removal with path and line
    - Append every non-card rule of `styles/cards.css` (HUD, event banner, toast, ending, comic-page and ship-card rules) to the end of `styles/main.css`, in the same order and unchanged, dropping only `.card-tray`, `#plays-left`, `.card-hand`, `.card` and its variants
    - Remove the `<link rel="stylesheet" href="styles/cards.css">` from `index.html`
    - Delete `src/systems/CardManager.js`, `src/data/cardsData.js` and `styles/cards.css`; delete `src/models/Card.js` if no reference remains and report "0 remaining references"
    - Remove `HAND_SIZE` and `PLAYS_PER_TURN` from `src/utils/constants.js` and confirm no reference remains in `src/` or `tests/`
    - Create no git commit
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 14.1, 14.2, 14.3, 14.4, 14.5, 14.6, 14.7, 14.8, 14.14_

  - [x] 9.5 Text and steering cleanup
    - Translate the Spanish comments to English in `src/minigames/MinigameManager.js`, `styles/main.css` (including migrated rules) and `src/data/catastropheData.js` (also update its damage comment to "applied to the value current when the damage step runs")
    - In `.kiro/specs/survival-narrative-core/design.md`, change the property-test command `node --test tests/` to `node --test`
    - In `README.md`, replace every `D2C2-Prometeo` with `D2C2-Prometheus`
    - Update `.kiro/steering/structure.md`, `tech.md` and `product.md` to remove `CardManager`, `cardsData`, `cards.css`, `Card` and `LoadoutEffects`, and describe the new flow (Catastrophe, Days, Dilemma, Endings; travel and extraction applied in `beginCatastrophe`; `ComicPages` and `minigames/` kept but unused)
    - Grep the touched files for accented characters and common Spanish words
    - _Requirements: 11.3, 11.4, 14.9, 14.10, 14.11_

  - [x] 9.6 Update `src/scripts/verify-survival.mjs` for the new flow
    - Start every match at `beginCatastrophe` with no Comic_Phase step, and assert the started state is exactly 10/10/10/0 before the Catastrophe
    - Change the 9-row Catastrophe checks to expect `energy = 10 - travel - extraction`, `science = gain`, `integrity = 10 - loss`, `lifeSupport = 10 - loss` and the expected `changes`
    - Add checks for defeat during travel and during extraction (remaining steps skipped), identical starting resources for all nine pairs, `changes` equal to the net difference for the Catastrophe, a Day and the dilemma, and the `invalid-stage-data` error with no mutation
    - Keep the other checks and the run-all, exit-code and `{passed}/{total} checks passed` behavior
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 12.7, 12.8, 12.9, 12.10, 12.11, 12.12, 12.13, 12.14_

  - [x] 9.7 Update helpers, property tests and smoke test
    - In `tests/helpers/helpers.mjs`, add `STARTING_RESOURCES`, the `expectedCatastrophe(shipId, artifactId)` oracle (returns `{ resources, defeatedAt }`, does not call `GameManager`) and `netChanges(before, after)`; keep `buildGame` calling `startGame` only; add oracle checks against two table rows in `tests/helpers.test.mjs`
    - Rewrite `tests/property-9.test.mjs` (**Property 9: Catastrophe applies travel, extraction and damage in order with the exact net effect**) against the oracle, with fixtures for defeat during travel and during extraction
    - Update `tests/property-14.test.mjs` (**Property 14: Invalid or out-of-sequence flow calls never mutate state**) with the `invalid-stage-data` case
    - Review `tests/property-6.test.mjs` and other tests that read `energy` or `science` between `startGame` and `beginCatastrophe`, and fix them to expect 10/10/10/0
    - Create `tests/property-15.test.mjs` (**Property 15: Starting resources are always 10/10/10/0**) and `tests/property-16.test.mjs` (**Property 16: Stage_Changes equal the net difference of the four resources**), each looping over many cases from the seeded `mulberry32` helper
    - Update `tests/smoke.test.mjs`: remove the "Begin Catastrophe →" check; assert `main.js` does not import `ComicPages`, `MinigameManager` or `minigamesData`, and `GameUI.js` does not import `LoadoutEffects`; assert the new element ids and the 10/10/10/0 loadout meters in `index.html`, no `cards.css` link, absence of `CardManager.js`, `cardsData.js`, `Card.js`, `LoadoutEffects.js`, `ShipSelection.js` and `styles/cards.css`, no `HAND_SIZE`/`PLAYS_PER_TURN`, no `D2C2-Prometeo` in `README.md`, and no card or `LoadoutEffects` names in `structure.md`/`tech.md`
    - Use `node:test`, `node:assert/strict` and `node:fs` only, with string checks and no jsdom
    - **Validates: Requirements 3.3, 3.6, 3.7, 4.8, 4.9, 4.10, 10.7, 10.11, 11.3, 11.4, 13.1, 13.2, 13.3, 13.4, 13.5, 13.6, 13.7, 13.10, 14.2, 14.5, 14.6, 14.8, 14.11**

  - [x] 9.8 Checkpoint - Run all checks
    - Run `node --test` and `node src/scripts/verify-survival.mjs` (native Node only; no `npm` commands) and confirm both pass
    - Confirm with `git status`/`git log` that no commit was made
    - Ensure all tests pass, ask the user if questions arise.

- [x] 10. Gameplay, visual and narrative adjustments
  - All sub-tasks in this section are required, including the test tasks. Tests use native Node only (`node:test`, `node:assert/strict`, plain `.mjs`), with no `package.json` and no third-party library. Tasks 1 to 9 stay unchanged.

  - [x] 10.1 Core: Talos-IA passive at Day start and Ending without stats
    - In `src/core/GameManager.js`, make `beginDay` apply `_applyShipPassive()` first, once per Day (tracked by `_passiveDay`, initialized to 0 in `reset()`), before `drawDailyEvent`; check defeat right after it and return the Ending with `startChanges` and `changes: {}`
    - Take `_stageStart` after the passive so `changes` holds only the event resolution; return `startChanges` (passive only), `startResources` and `resources`/`changes` in every Day result (`day`, `resolution-pending`, `dilemma`, `ending`)
    - If the draw fails, restore the resources from before the passive and reset `_passiveDay`, so the state is unchanged and a later valid call applies the passive exactly once
    - Store `_dayStart = { startChanges, startResources }` and repeat both in the result of `submitResolutionInput`
    - Remove the passive from `endDay` and remove the Day 3 "right after the draw" special case; `endDay` never changes `science`
    - Remove `stats` and the `clamp0` helper from `getEnding()`; keep the `science` floor at 0 inside `_determineEnding`
    - _Requirements: 2.3, 2.4, 2.5, 2.6, 2.7, 2.10, 7.10, 8.11, 8.12, 10.7, 10.11, 13.6_

  - [x] 10.2 Typewriter module, constants and intro data
    - Create `src/ui/Typewriter.js` with the pure layer (`normalizeText`, `toSegments`, `segmentsText`, `segmentsLength`, `visibleSegments`, `visiblePrefix`, counting code points with `Array.from`), the `createTypewriter` state machine (`idle | running | done | skipped | cancelled`, injectable `scheduler`, `reducedMotion`, `onDone` at most once), and the manager (`startTyping`, `skipTyping`, `cancelTyping`, `isTyping`, `onTypingChange`) with at most one running handle
    - Add the DOM layer: `typeText(el, text, { interval, onDone, phrase })` building text nodes and `span.emphasis` with `replaceChildren` (no `innerHTML`, adds class `typing-target`) and `typeSequence(items, { onDone })`; `document` and `matchMedia` are looked up lazily so importing the module in Node never throws
    - In `src/utils/constants.js`, add `TYPEWRITER_INTERVAL_MS = 25`, `TYPEWRITER_SLOW_INTERVAL_MS = 45`, `PREPARE_MISSION_AUTO_ADVANCE_MS = 0` and `SCREENS.PREPARE = 'screen-prepare'`
    - Create `src/data/introData.js` exporting `STORY_TEXT` and `PREPARE_MISSION_TEXT` with the exact texts of the design
    - Add `emphasisPhrase` to each `catastropheData` entry (`Survive for three days`, `Stay alive for 3 days`, `hold out for 3 days`) and check each phrase appears in its `scenarioText`
    - _Requirements: 16.1, 16.2, 16.3, 16.4, 16.5, 16.6, 16.7, 16.8, 16.10, 16.11, 17.2, 17.3, 17.6, 17.9, 17.10, 17.11, 18.8, 18.9, 18.10_

  - [x] 10.3 HTML and CSS
    - In `styles/main.css`, add `:root` variables `--narrative-size` (`clamp(1.25rem, 1rem + 0.9vw, 1.5rem)`) and `--console-bg|border|accent|text|font`; add `.narrative-text`, `.emphasis` (`font-size: 1.25em`, accent color), `.btn-skip`, `.day-list-label`, `.story-screen--text-only`; make `.story-console` read the shared variables
    - Restyle `.modal-overlay` and `.modal-box` with the console variables (monospace font, square corners, accent top border, no `overflow: hidden`, no fixed height, `margin: auto`, `overflow-wrap: anywhere`); leave the modal text unchanged
    - Ending layout: top-anchored `#screen-ending` with scroll (`justify-content: flex-start`, `.ending-content { margin: auto; height: auto; overflow: visible }`), newspaper `column-count: 1` with left alignment, magazine `overflow: visible`; delete every `#ending-resources` and `#ending-stats` rule and move the museum "ON DISPLAY" frame to `#ending-text`
    - Add `@media (prefers-reduced-motion: reduce)` rules that stop the terminal cursor blink and the `.screen` fade
    - In `index.html`, add `#screen-prepare` (class `story-screen story-screen--text-only`, with `#prepare-text`), `#skip-typing` (hidden), `#day-start-label`, `#day-start-deltas`, `#day-resolution-label` (hidden); add class `narrative-text` to `story-text`, `catastrophe-alert-text`, `catastrophe-scenario-text`, `day-event-intro` and `day-resolution-text`; start `btn-catastrophe-continue` as `disabled`; remove the Loadout `loadout-subtitle` paragraph and delete `#ending-resources` and `#ending-stats` with their children
    - _Requirements: 8.11, 8.13, 15.1, 15.2, 15.3, 15.4, 16.8, 16.9, 17.1, 17.4, 17.5, 17.7, 17.8, 17.9, 18.1, 18.2_

  - [x] 10.4 GameUI and ScreenManager
    - In `src/ui/GameUI.js`, add `renderStoryComet(text)`, `renderPrepareMission(text, onDone)` (slow interval), and rewrite `renderCatastrophe(result)` to show values and Stage_Changes at once, type alert then scenario with `typeSequence` at the slow interval using `emphasisPhrase`, and enable `btn-catastrophe-continue` in the sequence `onDone`
    - Rewrite `renderDay(result)`: fill `#day-start-deltas` and the four values from `startResources`/`startChanges` synchronously before any typing, clear and hide the resolution list, disable End Day, type the introduction; for `resolution-pending` render "Succeed"/"Fail" disabled and enable them in the intro `onDone`; for an auto-resolved event call `showResolution(result)` in `onDone`
    - Add `showResolution({ text, changes, resources })`: update the values, fill `#day-deltas` (single "No resource change" item when empty), show the label, type the resolution text, and enable End Day only in its `onDone` (guarded by a `resolutionShown` flag)
    - Bind `#skip-typing` and `.typing-target` clicks to `skipTyping`, toggle `#skip-typing` with `onTypingChange`, and make `renderEnding` set only `data-visual`, `data-result`, title and text (delete `finalValue` and every `ending-${key}` and `ending-stats` write)
    - In `src/core/ScreenManager.js`, call `cancelTyping()` at the start of every transition and register `SCREENS.PREPARE`
    - _Requirements: 2.4, 8.11, 8.12, 10.7, 13.6, 16.3, 16.7, 16.9, 17.2, 17.3, 17.6, 17.9, 17.10, 18.1, 18.2, 18.3, 18.4, 18.5, 18.6, 18.7, 18.8, 18.9, 18.10_

  - [x] 10.5 Wiring in `src/main.js`
    - Replace the post-call flow with `showObservatoryImage()` (typed comet story, "Prepare Mission" button always available) and `showPrepareMission()` (`GameUI.resetLoadout()`, `renderPrepareMission` with an `onDone` that navigates to `SCREENS.LOADOUT` after `PREPARE_MISSION_AUTO_ADVANCE_MS`); import the texts from `src/data/introData.js`
    - Pass the whole result to `GameUI.renderDay(result)`; `onResolutionInput` calls `GameUI.showResolution(result)` and does not re-run `renderDay`; keep the `renderDilemmaResult` call before the Ending
    - Call `cancelTyping()` in `onEndDay`, `onRestart` and `showEnding` (defeat and every other ending), and keep `navigate`/`retryStuck` behavior
    - _Requirements: 10.2, 10.7, 10.8, 15.3, 16.7, 17.2, 17.3, 17.4, 17.5, 17.6, 18.5, 18.6, 18.10_

  - [x] 10.6 Update `src/scripts/verify-survival.mjs`
    - Rewrite the Talos-IA timing check to assert +1 inside `startChanges` at the start of Days 1, 2 and 3, before the draw, absent from `changes`, and no science change in `endDay`; keep the total of +3
    - Extend the net-difference check with `startChanges`; add checks that a non-Talos match has empty `startChanges` on every Day, that a Quiet Day on Talos-IA has `changes` `{}` and `startChanges` `{ science: 1 }`, and that `getEnding()` has no `stats` key
    - Renumber the check labels to the current Requirement 12 numbering; keep the run-all, exit-code and `{passed}/{total} checks passed` behavior
    - _Requirements: 2.3, 2.4, 2.10, 8.12, 12.1, 12.3, 12.4, 12.5, 12.6, 12.7, 12.8, 12.9, 12.10, 12.11, 12.12, 12.13, 12.14, 13.6_

  - [x] 10.7 Update existing tests and add Typewriter tests
    - Create `tests/helpers/fakeScheduler.mjs` exporting `createFakeScheduler()` (`setInterval`, `clearInterval`, live interval count, `tick(n)`, `fireAll()`) and use it in the Typewriter tests
    - Update `tests/property-7.test.mjs` (**Property 7: Talos-IA passive totals exactly 3 science per run, at the specified timings**): passive runs inside `beginDay` before the draw, once per Day, never in `endDay`, `startChanges` is `{ science: 1 }` on Talos-IA and `{}` elsewhere
    - Update `tests/property-8.test.mjs` (**Property 8: Daily consumption is a no-op**) to include Talos-IA, `tests/property-12.test.mjs` (**Property 12**) comments and expected values, `tests/property-14.test.mjs` (**Property 14**) with an invalid-random-value `beginDay` on Talos-IA that leaves `science` and `_passiveDay` unchanged, and `tests/property-16.test.mjs` (**Property 16**) to measure `changes` from `startResources` and `startChanges` from the pre-call value, checking `startChanges + changes` equals the whole-call difference
    - Update `tests/property-5.test.mjs` to read clamped values from `getState().resources` instead of `getEnding().stats`
    - Create `tests/property-17.test.mjs` (**Property 17: Typewriter round trip**) and `tests/property-18.test.mjs` (**Property 18: Skip and cancel are idempotent and at most one Typewriter is active**), each with at least 100 seeded cases from `mulberry32`, importing `src/ui/Typewriter.js` directly
    - Create `tests/typewriter.test.mjs` (example-based): empty and non-string input run `onDone` once, Reduced_Motion creates no timer, a second `typeText` cancels the first, `typeSequence` skip writes every remaining item
    - Extend `tests/smoke.test.mjs` with the checks listed in the design (no `ending-resources`/`ending-stats` ids, selectors or `GameUI.js` references; newspaper `column-count: 1`; `.ending-content` overflow visible and no fixed height; `.modal-box` uses `var(--console-*)`, no `overflow: hidden`; Typewriter constants and `PREPARE_MISSION_AUTO_ADVANCE_MS + TRANSITION_MS <= 500`; `--narrative-size` and `.emphasis` size; new ids in `index.html`; `Typewriter.js` has no `innerHTML`; DOM-access allowlist still passes)
    - _Requirements: 2.3, 2.4, 2.5, 2.6, 2.10, 7.10, 8.11, 8.12, 8.13, 10.11, 12.1, 13.6, 15.1, 15.2, 15.4, 16.1, 16.2, 16.3, 16.4, 16.5, 16.6, 16.7, 16.8, 16.10, 16.11, 17.1, 17.5, 17.9, 17.10, 17.11, 18.8, 18.9, 18.10_

  - [x] 10.8 Checkpoint - Run all checks
    - Run `node --test` and `node src/scripts/verify-survival.mjs` (native Node only; no `npm` commands) and confirm both pass
    - Run a stub-DOM boot check that imports `src/main.js` and `src/ui/Typewriter.js` under Node with minimal `document`/`window` stubs and confirms no module-resolution or import-time error
    - Confirm with `git log -1` and `git status` that HEAD is unchanged and no commit was made
    - Manual browser check for the user at 360 px and 1280 px: Professional Failure Ending fully visible and scrollable from its top, intro call modal not clipped, Typewriter at normal and slow speed, Skip button and click-to-skip, Prepare Mission auto-advance to the Loadout, Day start list on entry, End Day enabled only after the resolution, Reduced_Motion with the OS setting on
    - Ensure all tests pass, ask the user if questions arise.

- [x] 11. Image integration
  - All sub-tasks in this section are required, including the test tasks. Tests use native Node only (`node:test`, `node:assert/strict`, plain `.mjs`), with no `package.json` and no third-party library. Tasks 1 to 10 stay unchanged. No git commit is created.

  - [x] 11.1 Data and pure modules: Asset_Map, constants, LaunchTimer
    - Create `src/data/assetsData.js` with the Asset_Map (`crew`, `ships`, `events`, `endings`, `scenes`; no `artifacts` group and no `defeat` entry) using the real file names of `assets/img/` (`pegasus.jpeg`, `scientificSucces.jpeg`, `professional%20failure.jpeg`, `lostConnectionWithEarth.jpeg`), non-empty English alt texts, ending alt texts taken from `endingsData`, and the safe `getImage(kind, id)` (uses `Object.hasOwn`, returns `null` for unknown kind, id or malformed entry, never throws)
    - In `src/data/endingsData.js`, change `visual` to `'image'` for `professionalFailure`, `scientificSuccess` and `historicDiscovery`; keep `'terminal'` for `defeat` and keep every title and text unchanged
    - In `src/data/loadoutData.js`, delete `LOADOUT_IMAGE_PATHS` and the crew `emblem` field, and fill `imagePath` and `imageAlt` from `getImage` (empty strings for artifacts)
    - In `src/utils/constants.js`, add `LAUNCH_DELAY_MS = 2500` and `SCREENS.LAUNCH = 'screen-launch'`
    - Create `src/ui/LaunchTimer.js` with `createLaunchTimer({ delay, onAdvance, listen, scheduler })` (states `idle | armed | advanced | cancelled`, single advance guard, `start`, `trigger`, `cancel`, teardown of timer and listener) and the module-level `startLaunch` / `cancelLaunch`; the file imports nothing and touches no DOM
    - _Requirements: 8.13, 19.1, 19.2, 19.3, 19.4, 19.6, 20.4, 21.4, 21.5, 21.6, 21.7, 21.8, 21.9, 22.9, 23.1, 23.2, 23.3_

  - [x] 11.2 HTML and CSS
    - In `index.html`, add `#screen-launch` (class `screen launch-screen`) after `#screen-loadout` containing only `.image-box--launch` with `<img id="launch-image" alt="">` (no text, heading or button); add an `.image-box.image-box--stage` as first child of `.story-layout` in the Catastrophe, Day and Dilemma screens with `catastrophe-image`, `day-image` and `dilemma-image` (`hidden`, empty `alt`); replace the Ending title and text elements by `<div id="ending-body"></div>` inside `.ending-content`, keeping `#btn-restart` outside it; write no `assets/img/` path in the new markup
    - In `styles/main.css`, delete every rule whose selector contains `data-visual="newspaper"`, `"magazine"` or `"museum"` (frames, `::before` text, `#btn-restart` variants, the 480 px media rule), keeping the terminal rules and `@keyframes ending-blink`; scope the existing `#screen-ending .ending-content` rule to `[data-visual="terminal"]`
    - Add the image-only Ending layout (`#screen-ending[data-visual="image"]`, `.ending-content` at `100dvh`, `#ending-body` with `min-height: 0`, `#ending-image` with `object-fit: contain`), `.image-box`, `.image-box__alt`, `.image-box--stage` (fixed height `min(40vh, 360px)`, `min(32vh, 360px)` below 700 px), `.image-box--launch`, `.launch-screen` (no `animation` or `transition`), the `.story-layout:has(.image-box--stage)` column swap, card image rules (`.asset-slot__image` cover, `.flip-card__visual--ship` contain, dashed `.asset-slot__placeholder`), and delete `.crew-emblem` rules
    - Check by reading the CSS that nothing causes horizontal scroll or clipped controls at 360 px and 1280 px
    - _Requirements: 8.11, 20.3, 20.5, 21.3, 21.9, 22.1, 22.2, 22.3, 22.4, 22.5, 22.6, 22.7, 22.8, 22.9, 22.10, 22.12_

  - [x] 11.3 GameUI and ScreenManager
    - In `src/ui/GameUI.js`, add the `setImage(img, kind, id)` helper (uses `getImage`, hides the `<img>` when no entry, `onerror` shows the alt text inside the same box via `showAltFallback`) and an `escapeHtml` helper; write no `assets/img/` text in any file under `src/ui/`
    - Update `renderLoadout` with `cardVisual(category, item)`: `<img data-fallback>` for crew and ships with `imagePath`, "IMAGE SLOT" placeholder with the item name for artifacts (no "PATH NOT ASSIGNED"), `flip-card__visual--ship` for ships, and an error handler (capture) that swaps a failed image for the placeholder without changing the card size or its selectability
    - Add `renderLaunch()` (image only), `startLaunch(onAdvance)` (binds click on `#screen-launch` and `keydown` on `document`, delay `LAUNCH_DELAY_MS`, independent of Reduced_Motion) and `cancelLaunch()`; call `setImage` in `renderCatastrophe` (scene `catastrophe`), `renderDay` (event id of the result, once on entry) and `renderDilemma` (event `magneticStorm`), none of them on the path of a Typewriter, resource value or enabled state
    - Rewrite `renderEnding(e)` to rebuild `#ending-body` with `createElement`: terminal visual gives `#ending-title` and `#ending-text`; image visual gives exactly one `#ending-image` from `getImage('endings', e.type)` (fallback: alt text in a `.image-box__alt`); unknown `visual` falls back to `'terminal'`; add `resetEnding()`
    - In `src/core/ScreenManager.js`, import and call `cancelLaunch()` right after `cancelTyping()` at the start of every transition and register `SCREENS.LAUNCH`
    - _Requirements: 8.11, 8.13, 19.5, 19.6, 20.1, 20.2, 20.3, 20.6, 21.1, 21.2, 21.5, 21.8, 21.9, 21.10, 22.1, 22.2, 22.3, 22.6, 22.7, 22.9, 22.10, 22.11_

  - [x] 11.4 Wiring in `src/main.js`
    - Update `startRun`: after `gm.startGame` and `gm.beginCatastrophe()`, a defeat result goes straight to `showEnding()` (Launch_Screen skipped); otherwise call `showLaunch(result)`, which navigates to `SCREENS.LAUNCH` with `GameUI.renderLaunch()` and arms `GameUI.startLaunch` whose single `onAdvance` navigates to `SCREENS.CATASTROPHE` with `GameUI.renderCatastrophe(result)` inside the render callback (so the Typewriter starts after the screen swap)
    - If the transition to the Catastrophe fails, show the transition error and re-arm a fresh launch timer up to 3 times, so the player is never left without a way forward
    - Make `onRestart` call `GameUI.cancelLaunch()` next to `GameUI.cancelTyping()` and `GameUI.resetEnding()` before returning to `SCREENS.INTRO`
    - Keep `GameUI.renderEnding(gm.getEnding())` as the only ending call and keep the story comet image path in `main.js`
    - _Requirements: 10.2, 10.4, 10.8, 21.1, 21.2, 21.4, 21.5, 21.7, 21.8, 22.11_

  - [x] 11.5 Image path checker and Verification_Script
    - Create `src/scripts/imagePaths.mjs` (Node only, `node:fs` and `node:path` only) exporting `collectReachableImagePaths(root)`, `checkImagePaths(root)` and `closestFileName(name, listing)`; sources are the Asset_Map, `index.html` outside the block from `<div id="screen-game"` to `<div id="screen-catastrophe"`, `url(...)` in `styles/main.css` except the `.comic-page[` rules, and `assets/img/` literals in `src/main.js`; `ComicPages.js` and `src/minigames/*` are not scanned
    - Resolve each path with `decodeURIComponent` and compare strictly and case-sensitively against `fs.readdirSync('assets/img')` (not `fs.existsSync`); report `{ source, path, reason, closest }` with reasons `missing`, `not-encoded`, `invalid-encoding`, `not-relative`
    - In `src/scripts/verify-survival.mjs`, add one check per reachable path named `24.x image path <path>`, a check `24.4 Asset_Map coverage` (every crew, ship and event id and the three ending keys present; `getImage('artifacts', 'lynceus')` and `getImage('endings', 'defeat')` are null), an assertion that the resources after `startGame` and `beginCatastrophe` equal the Catastrophe result `resources` (the Launch_Screen changes none), and `getEnding()` checks that the three non-defeat endings keep their GDD text with `visual: 'image'` and defeat keeps `'terminal'`; keep the run-all, exit-code and `{passed}/{total} checks passed` behavior
    - _Requirements: 12.2, 12.15, 12.16, 19.2, 19.3, 23.1, 23.2, 24.1, 24.2, 24.3, 24.4, 24.5, 24.6_

  - [x] 11.6 Tests: properties, assets, launch timer
    - Extend `tests/helpers/fakeScheduler.mjs` with `setTimeout`, `clearTimeout`, `advance(ms)` (fires due timeouts in time order, including ones created while advancing) and a `timeouts` getter; keep the interval API unchanged
    - Create `tests/property-19.test.mjs` (**Property 19: Asset_Map paths resolve to existing files with exact case, and lookups are safe**) with at least 100 seeded cases over every map entry, random strings and hostile ids (`constructor`, `__proto__`, `toString`, empty string, `lynceus`, `defeat`), plus a negative case that changes the case of one path in a copy and expects `checkImagePaths` to report it with the closest name
    - Create `tests/property-20.test.mjs` (**Property 20: Launch advances exactly once and always clears its timer and listener**) importing `createLaunchTimer` only, with a fake scheduler and a fake input source driving random sequences (advance time, click, key, cancel, second `start`, new timer), the same-step case of expiry plus input, and the example cases of expiry, click, key, cancel before expiry and restart
    - Create `tests/assets.test.mjs`: every reachable path passes `checkImagePaths`; `closestFileName('scientificSuccess.jpeg', listing)` is `scientificSucces.jpeg`; `professional%20failure.jpeg` resolves and `professional failure.jpeg` is `not-encoded`; map coverage of crew, ships, events and the three ending keys, no `artifacts` group, no `defeat` entry, the exact path list of Requirement 19.2, non-empty alt texts; ending alt texts equal the `endingsData` texts; comic-page and minigame images are excluded; `loadoutData` `imagePath` equals the map `src` for crew and ships and is empty for artifacts; `LOADOUT_IMAGE_PATHS` is gone
    - **Validates: Requirements 19.1, 19.2, 19.3, 19.6, 21.4, 21.5, 21.6, 21.7, 21.8, 21.9, 21.10, 22.9, 23.1, 23.2, 23.3, 24.2, 24.3, 24.4, 24.5**

  - [x] 11.7 Smoke test changes and fixes to existing tests
    - In `tests/smoke.test.mjs`, remove every expectation about the newspaper, magazine and museum visuals, their frames and their `#btn-restart` variants, and the ending `visual` expectations that are now `'image'`; keep the `defeat` terminal expectations and the exact GDD ending texts
    - Add: `index.html` has `screen-launch`, `launch-image`, `catastrophe-image`, `day-image`, `dilemma-image` and `ending-body`, and no static `ending-title` or `ending-text`; the `#screen-launch` block has no `<p`, `<h1`, `<h2`, `<button` or text node; `main.css` has no `newspaper`, `magazine` or `museum` selector and none of "THE DAILY ORBIT", "SCIENCE & SPACE", "ON DISPLAY", has `#screen-ending[data-visual="image"]` with `object-fit: contain`, `.image-box--stage` height not above `40vh`, and `.launch-screen` without `animation` or `transition`; no file under `src/ui/` and not `src/core/ScreenManager.js` contains `assets/img/`; `constants.js` exports `LAUNCH_DELAY_MS` between 1500 and 4000 and `SCREENS.LAUNCH === 'screen-launch'`; `GameUI.js` has no "PATH NOT ASSIGNED" or `crew-emblem` and contains `IMAGE SLOT`; `ScreenManager.js` imports and calls `cancelLaunch`; the DOM-access allowlist test still passes
    - Run `node --test` and fix every existing test that breaks because of the changed Ending markup, `visual` values, `loadoutData` fields or `LOADOUT_IMAGE_PATHS` removal, without weakening its assertions
    - _Requirements: 8.11, 8.13, 19.5, 20.3, 21.3, 21.6, 21.8, 21.9, 22.1, 22.2, 22.3, 22.5, 22.7, 22.10, 22.12_

  - [x] 11.8 Checkpoint - Image integration verified
    - Run `node --test` and `node src/scripts/verify-survival.mjs` (native Node only; no `npm` commands) and confirm both pass, including every `24.x image path` check
    - Run a stub-DOM boot check that imports `src/main.js`, `src/ui/GameUI.js`, `src/ui/LaunchTimer.js` and `src/ui/Typewriter.js` under Node with minimal `document`/`window` stubs, confirms no import-time error, and confirms every reachable image path exists with exact case
    - Update `.kiro/steering/structure.md`, `tech.md` and `product.md` if stale (new `assetsData.js`, `LaunchTimer.js`, `imagePaths.mjs`, Launch screen in the flow, image-only Endings, no newspaper/magazine/museum visuals); grep them for `newspaper`, `magazine`, `museum`, `LOADOUT_IMAGE_PATHS` and `emblem`
    - Confirm with `git log -1` and `git status` that HEAD is unchanged and no commit was made
    - Manual browser check for the user at 360 px and 1280 px: Launch screen shows only the image, advances after about 2.5 s, on click and on any key, once only; Reduced_Motion keeps the same delay; a renamed `launch.png` shows the alt text and still advances; loadout cards show crew and ship images and the dashed artifact placeholder with unchanged card sizes; each stage image keeps text and controls visible; each image-only Ending fits without scrolling; Defeat Ending still shows the terminal; no failed image request in the network log
    - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate universal correctness properties; unit tests cover concrete examples
- `src/systems/CardManager.js`, `src/models/Card.js`, `src/data/cardsData.js` and `styles/cards.css` were removed in task 9.4

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "1.3", "1.4", "1.5"] },
    { "id": 1, "tasks": ["2.1", "2.2"] },
    { "id": 2, "tasks": ["2.3"] },
    { "id": 3, "tasks": ["2.4"] },
    { "id": 4, "tasks": ["3"] },
    { "id": 5, "tasks": ["4.1", "4.3", "4.5"] },
    { "id": 6, "tasks": ["4.2"] },
    { "id": 7, "tasks": ["4.4"] },
    { "id": 8, "tasks": ["5.1", "5.2"] },
    { "id": 9, "tasks": ["6"] },
    { "id": 10, "tasks": ["7.1", "7.2"] },
    { "id": 11, "tasks": ["7.3", "7.4", "7.5", "7.6", "7.7", "7.8", "7.9", "7.10", "7.11", "7.12", "7.13", "7.14", "7.15", "7.16", "7.17"] },
    { "id": 12, "tasks": ["8"] },
    { "id": 13, "tasks": ["9.1"] },
    { "id": 14, "tasks": ["9.2"] },
    { "id": 15, "tasks": ["9.3"] },
    { "id": 16, "tasks": ["9.4"] },
    { "id": 17, "tasks": ["9.5"] },
    { "id": 18, "tasks": ["9.6", "9.7"] },
    { "id": 19, "tasks": ["9.8"] },
    { "id": 20, "tasks": ["10.1", "10.2"] },
    { "id": 21, "tasks": ["10.3"] },
    { "id": 22, "tasks": ["10.4"] },
    { "id": 23, "tasks": ["10.5"] },
    { "id": 24, "tasks": ["10.6", "10.7"] },
    { "id": 25, "tasks": ["10.8"] },
    { "id": 26, "tasks": ["11.1"] },
    { "id": 27, "tasks": ["11.2", "11.5"] },
    { "id": 28, "tasks": ["11.3"] },
    { "id": 29, "tasks": ["11.4"] },
    { "id": 30, "tasks": ["11.6"] },
    { "id": 31, "tasks": ["11.7"] },
    { "id": 32, "tasks": ["11.8"] }
  ]
}
```
