# Requirements Document

## Introduction

This feature replaces the provisional 5-turn survival loop of Last Orbit with the survival phase defined in `docs/GDD_LAST_ORBIT.md` sections 3, 4 and 5. For now the pre-survival comic pages and their minigames are skipped: when the player confirms the loadout and launches the mission, the game shows the Launch_Screen and then goes to the Catastrophe. The run then consists of the Catastrophe stage, three Days with one random event each, an optional Final Dilemma (the Magnetic Storm, which can only be drawn on Day 3), and one of four endings. The flow order is: Loadout, Launch, Catastrophe, Day 1, Day 2, Day 3, optional Final Dilemma, Ending. The feature also removes the card system and the unused `src/core/ShipSelection.js` file, cleans up leftover Spanish comments, and adds a Node-based verification of complete matches.

Decisions confirmed by the user:

- The comic-page screen (5 pages) and its minigames are NOT entered and NOT shown. The comic-page code and minigame code stay in the repository, unreferenced by the flow, and are restored in a later spec.
- A run starts with `energy`, `lifeSupport` and `integrity` at 10 and `science` at 0 (the GDD starting values). No reduced or precomputed value is shown at the start. Resources change stage by stage: the Catastrophe stage applies the ship travel energy cost, the artifact extraction cost and science gain, and the Catastrophe damage, in that order. The UI shows the updated values after each stage.
- No card hand, card tray or card plays exist in the game, so the resource balance is exactly the GDD 0 to 10 balance.
- Daily consumption is 0 for every resource.
- The temporary "Succeed" and "Fail" buttons stand in for the Dosage, Fuel Pipe and Telemetry minigames. The real minigames are implemented in a later spec.

Change request after browser playtest (Requirements 2, 7, 8, 10, 12, 13 modified; Requirements 15 to 18 added):

- The Talos-IA passive (+1 `science`) is applied at the start of every Day (Days 1, 2 and 3), before the Daily_Event is drawn, and is shown immediately in the Day screen. Each Day therefore has two separate change lists: the Day_Start_Changes and the Resolution_Changes.
- The Ending screens no longer show the final resource values, and the Professional Failure text must be fully visible.
- The intro call modal is redesigned to match the console look of the story and loadout screens.
- Narrative text is larger and is written progressively by a reusable Typewriter, with a skip control and a reduced-motion fallback.

Change request after image integration (Requirements 8, 10 and 12 modified; Requirements 19 to 24 added):

- The images already stored in `assets/img/` are integrated: crew and ship images on the Loadout cards, a Launch_Screen with `launch.png` between the Loadout and the Catastrophe, one image on the Catastrophe screen, one image per Daily_Event, `storm.jpeg` on the Final_Dilemma, and one image per Ending.
- The Professional Failure, Scientific Success and Historic Discovery Ending screens show only their image and the "Play Again" button. The CSS-only newspaper, magazine and museum visuals, the titles and the text paragraphs are no longer displayed on those three screens. The GDD texts stay in `src/data/endingsData.js` as data and as image alt text. The Defeat Ending stays unchanged.
- Every image path lives in `src/data/`, and a native Node test and the Verification_Script check that every path reachable from the run flow exists on disk with exact case and extension.

Out of scope: the Radiation Leak dosage, Fuel Leak pipe and Loss of Signal telemetry minigames (see Requirement 6), and the pre-survival comic pages and minigames.

All player-facing text is English. Numbers come from the GDD and live in `src/data/` or `src/utils/constants.js`, not in UI code.

## Glossary

- **Game_Manager**: The `GameManager` class in `src/core/GameManager.js` that orchestrates a run.
- **Game_State**: The `GameState` object holding resources, crew, ship, artifact, day and status.
- **Resource_Manager**: The `ResourceManager` class that changes and clamps resources.
- **Event_Manager**: The `EventManager` class that selects and resolves survival events.
- **Card_System**: The removed card hand code from the previous survival loop: `src/systems/CardManager.js`, `src/models/Card.js`, `src/data/cardsData.js`, `styles/cards.css`, the Card_Tray and the `HAND_SIZE` and `PLAYS_PER_TURN` constants.
- **Card_Tray**: The UI area that showed the card hand in the previous survival loop.
- **Loadout_Screen**: The screen where the player chooses ship, artifact and crew and launches the mission.
- **Mission_Start**: The moment the player confirms the loadout and launches the mission.
- **Stage**: One step of the run that changes Resources: the Catastrophe stage, a Day, or the Final_Dilemma.
- **Stage_Changes**: The signed integer change applied to each Resource during one Stage.
- **Comic_Phase**: The 5 comic pages and their minigames, skipped by the current flow.
- **Travel_Cost**: The energy cost of reaching the comet, by ship: Pegaso-I 2, Hércules-IV 3, Talos-IA 2.
- **Extraction_Effect**: The energy cost and science gain of the artifact: MIS-Lynceus 1 and +2, SAL-Phoebus 2 and +3, D2C2-Prometheus 3 and +5.
- **Game_UI**: The rendering layer in `src/ui/GameUI.js` and `src/core/ScreenManager.js`.
- **Resources**: `energy`, `lifeSupport` and `integrity` (each 0 to 10) and `science` (uncapped, minimum 0).
- **Critical_Resource**: Any of `energy`, `lifeSupport` or `integrity`.
- **Day**: One of the three survival days, numbered 1 to 3.
- **Catastrophe**: The first Stage of the run, selected by the chosen artifact, that applies the Travel_Cost, the Extraction_Effect and then damages `integrity` and `lifeSupport` according to the chosen ship.
- **Daily_Event**: The single event resolved during a Day, drawn at random.
- **Event_Pool**: The five normal GDD events: Quiet Day, Cabin Stress Crisis, Radiation Leak, Fuel Leak and Loss of Signal with Earth.
- **Magnetic_Storm**: The sixth GDD event. It is the Final_Dilemma, and it is a candidate only on Day 3.
- **Final_Dilemma**: The Magnetic Storm choice with the options Play it Safe and Risk It. It is presented only when the Magnetic_Storm is drawn on Day 3.
- **Day_3_Candidates**: The Event_Pool events not yet used in the run plus the Magnetic_Storm.
- **Resolution_Input**: A success or failure value supplied to resolve an event whose minigame is not implemented.
- **Ending**: One of Defeat, Professional Failure, Scientific Success or Historic Discovery.
- **Mitigating_Crew**: The crew member who resolves an event automatically: Dr. Candy for Cabin Stress Crisis, Chem. Jan for Radiation Leak, Eng. Najo for Fuel Leak, Eng. Danko for Loss of Signal (unless the ship is Talos-IA).
- **Verification_Script**: The Node script that simulates complete matches.
- **Day_Start_Changes**: The signed integer change applied to each Resource when a Day screen is entered, before the Daily_Event is drawn. The only source is the Talos-IA passive (+1 `science`). The list is empty on other ships.
- **Resolution_Changes**: The signed integer change applied to each Resource by the resolution of the Daily_Event of one Day, excluding the Day_Start_Changes.
- **Typewriter**: The reusable helper in `src/ui/` that writes a text progressively into an element, returns a handle to skip or cancel it, and clears all of its timers on completion, skip, cancel, screen change or start of another Typewriter.
- **Skip_Control**: The control (a visible "Skip" button or a click on the text area) that completes the current Typewriter text immediately.
- **Emphasized_Phrase**: The "survive three days" phrase of a Catastrophe scenario text, wrapped for strong visual styling without changing the GDD text.
- **Intro_Call_Modal**: The `modal-intro` window shown after the player answers the call.
- **Reduced_Motion**: The user preference `prefers-reduced-motion: reduce`.
- **Asset_Map**: The data file `src/data/assetsData.js` that maps each entity id (crew id, ship id, artifact id, event id, ending key, and the keys `launch` and `catastrophe`) to one Image_Path, and one alt text per entry.
- **Image_Path**: A relative URL string in the Asset_Map, in the form `assets/img/<file name>`, where the file name matches the file on disk exactly in case and extension and spaces are percent-encoded (for example `assets/img/professional%20failure.jpeg`).
- **Launch_Screen**: The screen shown after the Loadout_Screen is confirmed and before the Catastrophe, showing `launch.png` and no typed text.
- **Launch_Delay**: The duration in milliseconds, defined as a named constant in `src/utils/constants.js`, after which the Launch_Screen advances automatically to the Catastrophe.
- **Stage_Image**: The image shown on the Catastrophe screen, on a Day screen (the image of the Daily_Event) or on the Final_Dilemma screen.
- **Ending_Image**: The image of an Ending: `professional failure.jpeg`, `scientificSucces.jpeg` or `historicDiscovery.jpeg`.
- **Image_Only_Ending**: The Professional Failure, Scientific Success or Historic Discovery Ending screen, which shows only its Ending_Image and the "Play Again" button.
- **Artifact_Placeholder**: The placeholder slot of an artifact card that has no Image_Path.
- **Reachable_Image_Set**: The set of Image_Path values used by the run flow: every Image_Path in the Asset_Map, every `assets/img/` URL in `index.html` and every `url(...)` to `assets/img/` in `styles/main.css`, excluding the comic-page and minigame images (`ComicPages.js`, `src/minigames/`), which are unreferenced by the flow.

## Requirements

### Requirement 1: Three-day survival cycle

**User Story:** As a player, I want the survival phase to last three days, so that the run follows the GDD structure.

#### Acceptance Criteria

1. THE Game_State SHALL store the current Day as an integer with a minimum of 1 and a maximum of 3.
2. WHEN a run starts, THE Game_Manager SHALL set the current Day to 1 and set the maximum number of Days to 3 from a constant in `src/utils/constants.js`.
3. WHEN a Day ends, the current Day is less than 3, and no Critical_Resource is 0, THE Game_Manager SHALL increase the current Day by 1 and display the new Day number in the UI within 500 ms.
4. WHEN Day 3 ends and no Critical_Resource is 0, THE Game_Manager SHALL determine the Ending within 1 second and SHALL keep the current Day at 3.
5. IF any Critical_Resource reaches 0 at any moment after Mission_Start, including during the Catastrophe stage, during a Day, during a Daily_Event resolution or during the Final_Dilemma, THEN THE Game_Manager SHALL end the run immediately, skip all remaining steps of that Day, SHALL NOT advance the current Day, and show the Defeat Ending.
6. THE Game_Manager SHALL use the Day constant and the Day counter in place of the `MAX_TURNS` constant and the turn counter, so that no reference to `MAX_TURNS` or the turn counter remains in the codebase.

### Requirement 2: Day processing and Talos-IA passive

**User Story:** As a player, I want consumption and ship bonuses applied consistently, so that the resource numbers match the GDD.

#### Acceptance Criteria

1. THE Game_Manager SHALL read the daily consumption from a constant in `src/utils/constants.js` whose value is 0 for `energy`, `lifeSupport`, `integrity` and `science`, replacing the placeholder `TURN_CONSUMPTION`.
2. WHEN a Day ends while the run status is active, THE Game_Manager SHALL reduce each resource listed in the daily consumption constant by its listed amount through the Resource_Manager, exactly once per Day.
3. WHEN a Day (1, 2 or 3) starts while the run status is active and the selected ship is Talos-IA, THE Game_Manager SHALL add 1 to `science` through the Resource_Manager when the Day screen is entered and before the Daily_Event of that Day is drawn, and SHALL record that change as the Day_Start_Changes of that Day.
4. WHEN the Day_Start_Changes of a Day are applied, THE Game_UI SHALL display them in the Day screen changes list within 500 ms of the Day screen being entered, before the Daily_Event text is shown and before any Resolution_Input is requested, on days with an event and on a Quiet Day alike.
5. WHEN a run is played with a ship that is not Talos-IA, THE Game_Manager SHALL leave `science` unchanged by any ship passive and SHALL produce empty Day_Start_Changes on every Day.
6. WHEN a run is played with Talos-IA, THE Game_Manager SHALL add exactly 1 science per Day from the passive at the start of the Day, with a cumulative total of 3 science across a run that completes Day 3 and at most one addition per Day.
7. WHEN the Day_Start_Changes of a Day are applied and at least one Critical_Resource equals 0 afterwards, or WHEN the effects in criterion 2 are applied and at least one Critical_Resource equals 0 afterwards, THE Game_Manager SHALL set the run status to defeat before any further step or Day starts.
8. WHEN the run status is not active at the moment a Day starts or a Day ends, THE Game_Manager SHALL NOT apply daily consumption or the Talos-IA passive, and SHALL leave all resource values and the run status unchanged.
9. THE Resource_Manager SHALL, after every change, clamp each Critical_Resource to a value from 0 to 10 inclusive and clamp `science` to a minimum of 0 with no upper bound.
10. THE Game_Manager SHALL keep the Day_Start_Changes and the Resolution_Changes of a Day as two separate lists, and THE Resolution_Changes SHALL contain only the effect of the Daily_Event resolution, with no copy, no delayed application and no duplicate of the Talos-IA +1 `science`.

### Requirement 3: The Catastrophe

**User Story:** As a player, I want a catastrophe matching my artifact and ship, so that my loadout choices have consequences.

#### Acceptance Criteria

1. WHEN Mission_Start occurs, THE Game_Manager SHALL run exactly one Catastrophe stage for the selected artifact and selected ship before Day 1 starts.
2. THE Game_Manager SHALL select the Catastrophe scenario by the selected artifact, where the artifact is exactly one of MIS-Lynceus, SAL-Phoebus or D2C2-Prometheus.
3. WHEN the Catastrophe stage runs, THE Game_Manager SHALL apply, in this order, (1) the Travel_Cost of the selected ship to `energy`, (2) the Extraction_Effect of the selected artifact (energy cost to `energy` and science gain to `science`), and (3) the loss amounts for the selected artifact and ship in the Catastrophe damage table below to `integrity` and `lifeSupport`, each starting from the Resource value current at that moment.
4. WHEN the Catastrophe is generated, THE Game_UI SHALL display the GDD alert text "Just as the ship aligns toward Earth, alarms begin to blare..." followed by the GDD scenario text for the selected artifact, both visible together on one screen until the player dismisses them.
5. THE Game_Manager SHALL store the Catastrophe damage table, the Travel_Cost values, the Extraction_Effect values and the scenario texts in files under `src/data/`.
6. WHEN the Catastrophe stage reduces a Critical_Resource to 0 or below, THE Game_Manager SHALL clamp the resource at 0, set the run status to defeat, skip the remaining steps of the Catastrophe stage and prevent Day 1 from starting.
7. IF the selected artifact or ship has no matching entry in the Catastrophe damage table, THEN THE Game_Manager SHALL leave all Resources unchanged, not start Day 1, and display an error message indicating that the loadout is invalid.

Catastrophe damage table (loss applied in step 3, to the Resource value current at that moment; `integrity` and `lifeSupport` are still 10 at that point):

| Artifact | Ship | integrity loss | lifeSupport loss |
| --- | --- | --- | --- |
| MIS-Lynceus | Pegaso-I | 2 | 3 |
| MIS-Lynceus | Hércules-IV | 1 | 1 |
| MIS-Lynceus | Talos-IA | 1 | 2 |
| SAL-Phoebus | Pegaso-I | 4 | 5 |
| SAL-Phoebus | Hércules-IV | 2 | 3 |
| SAL-Phoebus | Talos-IA | 3 | 3 |
| D2C2-Prometheus | Pegaso-I | 7 | 7 |
| D2C2-Prometheus | Hércules-IV | 4 | 4 |
| D2C2-Prometheus | Talos-IA | 6 | 7 |

### Requirement 4: Daily event selection

**User Story:** As a player, I want a different random event each day, so that the three days feel distinct and the Magnetic Storm stays uncertain until Day 3.

#### Acceptance Criteria

1. THE Event_Manager SHALL store exactly five Event_Pool events and one Magnetic_Storm definition in `src/data/eventsData.js`, with no placeholder events remaining in the file.
2. WHEN Day 1 or Day 2 begins, THE Event_Manager SHALL select exactly one Daily_Event at random, with equal probability for each event, from the Event_Pool events not yet used in the current run.
3. WHEN Day 3 begins, THE Event_Manager SHALL select exactly one Daily_Event at random, with equal probability for each candidate, from the Day_3_Candidates (the 3 unused Event_Pool events and the Magnetic_Storm, 4 candidates in total).
4. THE Event_Manager SHALL exclude the Magnetic_Storm from the candidates of Day 1 and Day 2.
5. THE Event_Manager SHALL NOT select the same Event_Pool event on two different Days of one run.
6. THE Event_Manager SHALL accept an injectable random source that returns a number from 0 (inclusive) to 1 (exclusive), and SHALL map that number to a candidate by selecting the candidate at index floor(random value × candidate count) within the ordered candidate list, so that the Verification_Script selects the same sequence of events on every execution when given the same random source values.
7. WHEN a Daily_Event is resolved, THE Event_Manager SHALL add exactly one English history entry to the history that contains the event name and the outcome of the resolution.
8. IF a Day begins and the candidate list for that Day is empty, THEN THE Event_Manager SHALL NOT select a Daily_Event, SHALL leave the set of used events unchanged, and SHALL report an error indicating that the Event_Pool is exhausted.
9. IF the injectable random source returns a value outside the range 0 (inclusive) to 1 (exclusive) or a non-numeric value, THEN THE Event_Manager SHALL NOT select a Daily_Event, SHALL leave the set of used events unchanged, and SHALL report an error indicating an invalid random value.
10. IF a Day value other than 1, 2, or 3 is supplied when beginning a Day, THEN THE Event_Manager SHALL NOT select a Daily_Event, SHALL leave the set of used events unchanged, and SHALL report an error indicating an invalid Day number.

### Requirement 5: Crew-dependent events with automatic resolution

**User Story:** As a player, I want my crew choices to matter, so that bringing the right specialist mitigates losses.

#### Acceptance Criteria

1. WHEN the Daily_Event is Quiet Day, THE Event_Manager SHALL show the text "The day passes smoothly; we remain on standby for the return burn." and leave all Resources unchanged.
2. WHEN the Daily_Event is Cabin Stress Crisis and Dr. Candy is aboard, THE Event_Manager SHALL leave all Resources unchanged and show "Dr. Candy kept the situation under control before it could escalate."
3. WHEN the Daily_Event is Cabin Stress Crisis and Dr. Candy is not aboard, THE Event_Manager SHALL reduce `lifeSupport` by exactly 2 (lower bound 0, so the value never goes below 0), leave `energy`, `integrity` and `science` unchanged, and show "The argument escalated out of control; the tension never left the cabin."
4. WHEN the Daily_Event is Radiation Leak and Chem. Jan is aboard, THE Event_Manager SHALL leave all Resources unchanged and show "Jan quickly synthesized and administered the exact dose to keep the crew member stable until return to Earth."
5. WHEN the Daily_Event is Fuel Leak and Eng. Najo is aboard, THE Event_Manager SHALL leave `energy` unchanged and show "Najo bypassed the fuel line just in time to transfer the remaining fuel into Tank 2."
6. WHEN the Daily_Event is Loss of Signal with Earth, Eng. Danko is aboard and the ship is not Talos-IA, THE Event_Manager SHALL leave `energy` unchanged and show "Danko immediately recalibrated the array and re-established communication with Houston."
7. WHEN the Daily_Event is Quiet Day, Cabin Stress Crisis, Radiation Leak, Fuel Leak or Loss of Signal with Earth, THE Event_Manager SHALL show that event's GDD section 4 introduction text, in full and unmodified, before the resolution text, and both texts SHALL be visible at the same time before the player can advance to the next phase.
8. THE Event_Manager SHALL determine crew presence by checking whether each of the crew ids `danko`, `candy`, `jan` and `najo` is present in the Game_State crew list, and SHALL treat any id not in that list as not aboard.
9. WHEN the Daily_Event is Radiation Leak, Fuel Leak or Loss of Signal with Earth and the required specialist (Chem. Jan, Eng. Najo, or Eng. Danko on a ship other than Talos-IA, respectively) is not aboard, THE Event_Manager SHALL NOT apply the automatic resolution, SHALL NOT show the automatic resolution text, and SHALL request a Resolution_Input as defined in Requirement 6 without changing any Resource before the Resolution_Input is received.
10. IF the crew list in Game_State is missing or cannot be read when the Event_Manager evaluates a crew-dependent event, THEN THE Event_Manager SHALL treat every crew member as not aboard, leave all Resources unchanged by the crew check itself, and show an error indication that crew data is unavailable.

### Requirement 6: Crew-dependent events with a stand-in resolution

**User Story:** As a developer, I want events to resolve without the missing minigames, so that the game is playable now and the minigames can be added in a later spec.

#### Acceptance Criteria

1. WHEN the Daily_Event is Radiation Leak and Chem. Jan is not aboard, THE Event_Manager SHALL request a Resolution_Input and SHALL NOT change any Resource until the Resolution_Input is received.
2. WHEN the Daily_Event is Fuel Leak and Eng. Najo is not aboard, THE Event_Manager SHALL request a Resolution_Input and SHALL NOT change any Resource until the Resolution_Input is received.
3. WHEN the Daily_Event is Loss of Signal with Earth and either Eng. Danko is not aboard or the ship is Talos-IA, THE Event_Manager SHALL request a Resolution_Input and SHALL NOT change any Resource until the Resolution_Input is received.
4. WHEN Radiation Leak receives a success Resolution_Input, THE Event_Manager SHALL leave Resources unchanged and show "You did it—the crew member has stabilized."
5. WHEN Radiation Leak receives a failure Resolution_Input, THE Event_Manager SHALL reduce `lifeSupport` by 2 and show "The incorrect dosage failed to improve their condition; they will remain isolated from the rest."
6. WHEN Fuel Leak receives a success Resolution_Input, THE Event_Manager SHALL reduce `energy` by 1 and show "Excellent, you recovered half of the fuel from the tank."
7. WHEN Fuel Leak receives a failure Resolution_Input, THE Event_Manager SHALL reduce `energy` by 2 and show "You couldn't complete the connection in time; we'll have to make do with the remaining tank."
8. WHEN Loss of Signal with Earth receives a success Resolution_Input, THE Event_Manager SHALL leave Resources unchanged and show "Excellent, we are back on radar."
9. WHEN Loss of Signal with Earth receives a failure Resolution_Input, THE Event_Manager SHALL reduce `energy` by 2 and show "Let's launch a micro-probe so ground control can track us again."
10. WHILE a Resolution_Input is pending, THE Game_UI SHALL show exactly two buttons labeled "Succeed" and "Fail" as a temporary stand-in for the minigame, and SHALL NOT allow the Daily_Event to be dismissed or the day to advance.
11. WHEN the player activates the "Succeed" or "Fail" button, THE Game_UI SHALL deliver one Resolution_Input to the Event_Manager, remove both buttons, and ignore any further activation for that event, so that each event is resolved exactly once.
12. THE Event_Manager SHALL isolate the Resolution_Input request behind one method so that a future minigame can supply the result without changing event data.

### Requirement 7: Final Dilemma (Magnetic Storm on Day 3)

**User Story:** As a player, I want a possible final choice between safety and science on Day 3, so that some runs end with a meaningful decision.

#### Acceptance Criteria

1. WHEN the Magnetic_Storm is drawn on Day 3, THE Game_UI SHALL present the Final_Dilemma showing the text "A magnetic storm blocks our exit vector, and the main engines lack the power to burn for home while simultaneously powering the antenna to transmit our findings." and exactly two enabled buttons labeled "Play it Safe" and "Risk It" within 500 ms of the draw.
2. WHEN Day 3 ends without the Magnetic_Storm having been drawn, THE Game_Manager SHALL NOT present the Final_Dilemma and SHALL determine the Ending directly from the resulting Resources.
3. WHEN the player selects Play it Safe, THE Game_Manager SHALL show "Shutting down transmissions and diverting power to the thrusters." and THE Resource_Manager SHALL reduce `science` by 4 and increase `energy` by 2 within 500 ms of the selection.
4. WHEN the player selects Risk It, THE Game_Manager SHALL show "Sending a massive burst transmission of all gathered data." and THE Resource_Manager SHALL increase `science` by 2 and reduce `energy` by 2 within 500 ms of the selection.
5. IF the player selects Play it Safe and `science` is below 4 before the reduction, THEN THE Resource_Manager SHALL set `science` to 0 instead of a negative value and SHALL still increase `energy` by 2.
6. IF the player selects Risk It and `energy` is 2 or less before the reduction, THEN THE Resource_Manager SHALL set `energy` to 0, SHALL still increase `science` by 2, and THE Game_Manager SHALL set the run status to defeat and display the Defeat Ending within 500 ms of the selection.
7. WHEN the player has chosen a Final_Dilemma option, THE Game_UI SHALL disable both buttons and THE Game_Manager SHALL ignore any further Final_Dilemma selection for that run without changing any resource value.
8. WHEN the Final_Dilemma choice has been applied and the run status is not defeat, THE Game_Manager SHALL determine the Ending from the resulting resource values and display it within 500 ms of the choice being applied.
9. WHEN the Final_Dilemma is presented, THE Game_UI SHALL display the current integer values of `energy`, `lifeSupport`, `integrity` and `science` on the dilemma screen, so that both choice buttons and the four values are visible together.
10. THE Final_Dilemma values SHALL equal the Resource values in Game_State after the Day_Start_Changes of Day 3 (the Talos-IA passive of criterion 3 of Requirement 2) are applied and after the Day 3 draw, and THE Game_UI SHALL update the displayed values within 500 ms of the choice being applied.

### Requirement 8: Endings

**User Story:** As a player, I want the ending to reflect how I played, so that survival and science both matter.

#### Acceptance Criteria

1. IF `energy`, `lifeSupport` or `integrity` is 0 or less at any point after Mission_Start, THEN THE Game_Manager SHALL end the game immediately, return the Defeat Ending regardless of the `science` value, and ignore any further player actions except restarting the game.
2. WHEN the survival phase has completed (the Final_Dilemma choice has been applied, or Day 3 has ended without the Magnetic_Storm) AND no Critical_Resource is 0 or less AND `science` is an integer from 0 to 4 inclusive, THE Game_Manager SHALL return the Professional Failure Ending.
3. WHEN the survival phase has completed AND no Critical_Resource is 0 or less AND `science` is an integer from 5 to 9 inclusive, THE Game_Manager SHALL return the Scientific Success Ending.
4. WHEN the survival phase has completed AND no Critical_Resource is 0 or less AND `science` is 10 or more, THE Game_Manager SHALL return the Historic Discovery Ending.
5. IF `science` is below 0 when the Game_Manager determines the ending, THEN THE Game_Manager SHALL treat `science` as 0 and return the Professional Failure Ending, provided no Critical_Resource is 0 or less.
6. WHEN the Game_Manager returns the Defeat Ending, THE Game_UI SHALL show a black terminal screen with the text "NO SIGNAL — GAME OVER".
7. WHEN the Game_Manager returns the Professional Failure Ending, THE Game_UI SHALL show the Image_Only_Ending screen with the Ending_Image `professional failure.jpeg`, as specified in Requirement 22.
8. WHEN the Game_Manager returns the Scientific Success Ending, THE Game_UI SHALL show the Image_Only_Ending screen with the Ending_Image `scientificSucces.jpeg`, as specified in Requirement 22.
9. WHEN the Game_Manager returns the Historic Discovery Ending, THE Game_UI SHALL show the Image_Only_Ending screen with the Ending_Image `historicDiscovery.jpeg`, as specified in Requirement 22.
10. THE Game_Manager SHALL use the threshold constants 5 and 10 from `src/utils/constants.js` to select between the Professional Failure, Scientific Success and Historic Discovery Endings.
11. THE Game_UI SHALL NOT display the final values of `science`, `energy`, `lifeSupport` and `integrity` on any Ending screen, and the DOM SHALL contain 0 elements with the ids `ending-resources` and `ending-stats`.
12. THE `GameUI.renderEnding` method SHALL render the Ending screen without reading or writing any Resource value.
13. THE `src/data/endingsData.js` file SHALL keep, for each of the Professional Failure, Scientific Success and Historic Discovery Endings, the GDD text unchanged (Professional Failure: "The press begins to question whether giving you command of such a critical mission was a mistake. The data you recovered proved barely useful, and your work fades into obscurity."; Scientific Success: "You are praised by critics for proving your ability to lead an expedition of this magnitude; every major science magazine wants your exclusive report."; Historic Discovery: title "Discovery of the Century" and text "You proved that 3I/Nyx was not what it seemed—confirming we are not alone..."), and THE Game_UI SHALL use that text only as the alt text of the Ending_Image.

### Requirement 9: No card hand in the game

**User Story:** As a player, I want the survival phase to use only the GDD resources and events, so that the 0 to 10 balance is exact and no extra mechanics interfere.

#### Acceptance Criteria

1. THE repository SHALL contain 0 files of the Card_System, as defined in Requirement 14.
2. WHILE the Catastrophe, a Day or the Final_Dilemma is in progress, THE Game_UI SHALL NOT display the Card_Tray, and the DOM SHALL contain 0 Card_Tray elements.
3. IF a card play is requested during the survival phase, THEN THE Game_Manager SHALL ignore the request, leave every Resource value unchanged, and leave the current Day and current screen unchanged.
4. THE Game_Manager SHALL run the survival flow with a hand size of 0 and 0 cards dealt, with no import of any Card_System module.
5. WHEN a Resource value changes during the survival phase, THE Game_Manager SHALL apply the change only from one of these sources: the Catastrophe stage (Travel_Cost, Extraction_Effect and Catastrophe damage), the daily consumption, the Talos-IA passive, a Daily_Event or the Final_Dilemma.
6. IF a Resource change is requested during the survival phase from a source not listed in criterion 5, THEN THE Game_Manager SHALL reject the change and keep every Resource value within the 0 to 10 range and unchanged by that request.

### Requirement 10: Game flow and screens

**User Story:** As a player, I want the screens to follow the narrative order, so that the story reads as the GDD describes.

#### Acceptance Criteria

1. WHEN the player confirms the loadout and launches the mission, THE Game_UI SHALL present the Launch_Screen as the next screen, and SHALL NOT enter or show the Comic_Phase.
2. WHEN the player launches the mission, THE Game_UI SHALL present the screens in this order: the Loadout_Screen, the Launch_Screen, the Catastrophe, Day 1, Day 2, Day 3, the Final_Dilemma and the Ending, and SHALL present each of them at most once and in no other order during that run.
3. WHEN the Magnetic_Storm is not drawn on Day 3, THE Game_UI SHALL skip the Final_Dilemma screen and present the Ending screen immediately after Day 3.
4. IF a Defeat condition occurs, THEN THE Game_UI SHALL present the Defeat Ending screen within 500 ms of the condition occurring and SHALL NOT present any remaining screen of the sequence.
5. WHEN the player completes a screen, THE Game_UI SHALL display the next screen in the sequence within 500 ms of the completion action.
6. WHILE a Day is in progress, THE Game_UI SHALL show the current Day number (1, 2 or 3) and the current integer value of each of the four Resources, and SHALL update each displayed value within 500 ms of that Resource changing.
7. WHEN a Daily_Event resolves, THE Game_UI SHALL show the resolution text and the signed integer change applied to each affected Resource (for example +2 or -3), and SHALL keep the control that ends the Day disabled until both are displayed, where the signed integer changes shown are the Resolution_Changes only.
8. IF a screen fails to load or the requested screen is not in the sequence, THEN THE Game_UI SHALL stay on the current screen, show an error indication that the transition failed within 500 ms, and leave the current Day number, Resource values and sequence position unchanged.
9. THE Game_UI SHALL keep all DOM access in `src/ui/` and `src/core/ScreenManager.js`, so that no other file under `src/` references `document` or `window`.
10. THE Game_Manager SHALL expose the flow operations (start run, advance screen, resolve Daily_Event, end Day) as methods that run in Node without a DOM, and each method SHALL return the resulting screen or state without throwing when called with valid input.
11. IF a Game_Manager flow method is called with invalid input or out of sequence, THEN THE Game_Manager SHALL return an error result identifying the failed operation, SHALL NOT throw, and SHALL leave the run state unchanged.
12. THE Game_UI SHALL keep the comic-page code and the minigame code in the repository without referencing them from the run flow, so that a later spec can restore the Comic_Phase.
13. WHEN the Catastrophe screen is shown, THE Game_UI SHALL not display any comic-page "Begin Catastrophe" control, and SHALL display a single dismiss control that leads to Day 1.

### Requirement 11: Remove the orphan ShipSelection module

**User Story:** As a developer, I want unused code removed, so that the codebase stays accurate.

#### Acceptance Criteria

1. IF no file in the repository, excluding `src/core/ShipSelection.js` itself, contains an import statement, dynamic `import()` call, or HTML `<script>` reference to `src/core/ShipSelection.js`, THEN THE repository SHALL not contain the file `src/core/ShipSelection.js`.
2. IF any file in the repository, excluding `src/core/ShipSelection.js` itself, contains an import statement, dynamic `import()` call, or HTML `<script>` reference to `src/core/ShipSelection.js`, THEN THE repository SHALL retain `src/core/ShipSelection.js` and the removal SHALL be reported as blocked, listing each referencing file.
3. WHEN `src/core/ShipSelection.js` is removed, THE `.kiro/steering/structure.md` file SHALL contain zero occurrences of the text "ShipSelection", matched case-insensitively.
4. WHEN the Card_System files are removed (Requirement 14), THE `.kiro/steering/structure.md` and `.kiro/steering/tech.md` files SHALL contain zero occurrences of "CardManager", "cardsData", "cards.css" and "Card" as a module name, and `structure.md` SHALL describe the stage-time application of ship and artifact effects instead of starting resources computed by `LoadoutEffects`.
5. WHEN `src/core/ShipSelection.js` is removed, THE game SHALL load `index.html` and reach the Loadout_Screen with zero module-resolution errors in the browser console.

### Requirement 12: Node verification of complete matches

**User Story:** As a developer, I want a scripted simulation of full matches and an updated test suite, so that I can confirm the rules without playing manually.

#### Acceptance Criteria

1. WHEN the developer runs `node src/scripts/verify-survival.mjs`, THE Verification_Script SHALL execute to completion without requiring a DOM, a browser, or any global browser object (`window`, `document`).
2. THE Verification_Script SHALL simulate every match from Mission_Start through the Launch_Screen into the Catastrophe, with no Comic_Phase step, and with the Launch_Screen changing no Resource, starting from `energy` 10, `lifeSupport` 10, `integrity` 10 and `science` 0.
3. WHEN the Verification_Script runs, THE Verification_Script SHALL simulate one complete match in which a Critical_Resource reaches 0 during a Day, and SHALL check that the match ends immediately with the Defeat outcome and that the remaining steps of that Day are skipped.
4. WHEN the Verification_Script runs, THE Verification_Script SHALL simulate one complete match in which the Magnetic_Storm is drawn on Day 3 and the player selects Play it Safe, and SHALL check that the resulting Resources and final outcome match the Play it Safe rules, including the Talos-IA passive applied in the Day_Start_Changes of Day 3, before the draw and the dilemma, when the ship is Talos-IA.
5. WHEN the Verification_Script runs, THE Verification_Script SHALL simulate one complete match in which the Magnetic_Storm is drawn on Day 3 and the player selects Risk It, and SHALL check that the resulting Resources and final outcome match the Risk It rules.
6. WHEN the Verification_Script runs, THE Verification_Script SHALL simulate one complete match in which a normal event is drawn on Day 3, and SHALL check that no Final_Dilemma is presented and that the Ending is determined directly after Day 3.
7. WHEN the Verification_Script runs, THE Verification_Script SHALL simulate three separate complete matches, one ending in Professional Failure, one in Scientific Success and one in Historic Discovery, and SHALL check that each match ends with its expected outcome.
8. WHEN the Verification_Script runs, THE Verification_Script SHALL apply the Catastrophe stage for every artifact and ship combination (9 rows) starting from 10/10/10/0, and SHALL check that each resulting Resources value equals the Travel_Cost, Extraction_Effect and damage table effects specified for that row.
9. WHEN the Verification_Script runs, THE Verification_Script SHALL execute every event in the Event_Pool in four cases (crew present with each Resolution_Input value, and crew absent with each Resolution_Input value), and SHALL check that the resulting Resources in each case match the event definition.
10. WHEN the Verification_Script runs, THE Verification_Script SHALL run a set of matches with different random source values and SHALL check that the Magnetic_Storm is never drawn on Day 1 or Day 2, that no Event_Pool event is drawn twice in one run, and that the Day 3 candidate list contains exactly 4 candidates when Day 1 and Day 2 used normal events.
11. WHEN the Verification_Script simulates a full match with the Talos-IA passive active, THE Verification_Script SHALL check that the passive adds a total of exactly 3 science over the match, compared with the same match without the passive, and that the addition of each Day appears in that Day's Day_Start_Changes, happens before the Daily_Event of that Day is drawn, and never appears in the Resolution_Changes.
12. WHEN the Verification_Script runs, THE Verification_Script SHALL check that the daily consumption constant has the value 0 for every resource and that no resource changes at the end of a Day on a ship other than Talos-IA.
13. IF any check fails, THEN THE Verification_Script SHALL print the name of each failing case with its expected and actual values, continue running the remaining checks, and exit with a non-zero exit code after all checks have run.
14. WHEN all checks pass, THE Verification_Script SHALL print a summary stating the number of checks run and the number passed, and SHALL exit with code 0.
15. WHEN the developer runs `node --test` from the repository root, THE test suite SHALL reflect the flow without a Comic_Phase, the stage-time initialization, the Talos-IA Day_Start_Changes timing, the Ending screens without resource values, the Typewriter helper logic (Requirement 16), the Launch_Screen sequence (Requirement 21) and the image path checks (Requirement 24), and all tests SHALL pass. No git commit SHALL be created.
16. WHEN the Verification_Script runs, THE Verification_Script SHALL check every Image_Path of the Reachable_Image_Set as specified in Requirement 24, count each path as one check, and print the name, expected path and actual result of each failing path.

### Requirement 13: Mission start resources and stage updates

**User Story:** As a player, I want to start with the full GDD resources and see them change as each stage happens, so that I understand the cost of my ship, artifact and events.

#### Acceptance Criteria

1. WHEN Mission_Start occurs, THE Game_State SHALL set `energy` to 10, `lifeSupport` to 10, `integrity` to 10 and `science` to 0, regardless of the selected ship, artifact and crew.
2. WHILE the Loadout_Screen is shown, THE Game_UI SHALL display the preview meters as `energy` 10, `lifeSupport` 10, `integrity` 10 and `science` 0, and SHALL keep those values unchanged when the player changes the ship, artifact or crew selection.
3. WHEN the Catastrophe stage runs, THE Game_Manager SHALL apply the Travel_Cost, then the Extraction_Effect, then the Catastrophe damage, in that order, through the Resource_Manager, and SHALL apply each of the three changes exactly once per run.
4. THE Game_Manager SHALL NOT compute reduced starting Resource values from ship and artifact before the Catastrophe stage, replacing the previous `LoadoutEffects` and `getStartingResources` precomputation with the stage-time application of criterion 3.
5. WHEN the Catastrophe stage completes without defeat, THE Game_UI SHALL display on the Catastrophe screen the four Resource values after the stage and the Stage_Changes of that stage as signed integers (for example `energy` -5, `science` +2), within 500 ms of the stage completing, and SHALL omit from the Stage_Changes any Resource whose net change is 0.
6. WHEN a Day screen is entered without defeat, THE Game_UI SHALL display the four Resource values after the Day_Start_Changes and the Day_Start_Changes as signed integers, within 500 ms; WHEN the Daily_Event then resolves without defeat, THE Game_UI SHALL display the four Resource values after the event and the Resolution_Changes as signed integers, within 500 ms of the event resolving, keeping the Day_Start_Changes and the Resolution_Changes as two separate lists and omitting from each list any Resource whose net change is 0.
7. WHEN the Final_Dilemma choice is applied without defeat, THE Game_UI SHALL display the four Resource values after the choice and the Stage_Changes of the choice as signed integers, within 500 ms of the choice being applied.
8. IF, after any individual Resource change of a Stage (including the Travel_Cost and the Extraction_Effect), any Critical_Resource is 0 or less, THEN THE Game_Manager SHALL set the run status to defeat, skip the remaining changes of that Stage, and show the Defeat Ending within 500 ms, retaining the Resource values reached at the moment of defeat.
9. THE Game_Manager SHALL read the Travel_Cost, Extraction_Effect and Catastrophe damage values from `src/data/`, with the Travel_Cost values Pegaso-I 2, Hércules-IV 3 and Talos-IA 2.
10. IF a Travel_Cost, Extraction_Effect or Catastrophe damage value is missing or is not an integer in `src/data/` when the Catastrophe stage runs, THEN THE Game_Manager SHALL NOT apply any change of that stage, SHALL leave the four Resource values unchanged, and SHALL display an error indicating that the stage data is invalid.

### Requirement 14: Code and documentation cleanup

**User Story:** As a developer, I want unused card code removed and the text unified in English, so that the repository matches the current game.

#### Acceptance Criteria

1. WHEN the cleanup starts, THE developer SHALL search every file under `src/`, `tests/`, `index.html` and `styles/` for references to `src/systems/CardManager.js`, `src/data/cardsData.js` and `styles/cards.css` (import statements, HTML `<link>` tags, HTML `<script>` tags, CSS `@import` rules), excluding the three files themselves.
2. IF the search of criterion 1 finds zero references, THEN THE repository SHALL not contain `src/systems/CardManager.js`, `src/data/cardsData.js` or `styles/cards.css`.
3. IF the search of criterion 1 finds one or more references, THEN THE developer SHALL keep all three files unchanged and report the removal as blocked, listing each referencing file path and line number.
4. WHEN `styles/cards.css` is removed, THE `styles/main.css` file SHALL contain every rule of `styles/cards.css` that does not style a card element (including the comic-page background rules), with selectors and declarations unchanged.
5. WHEN `styles/cards.css` is removed, THE `index.html` file SHALL contain zero `<link>` tags that reference `styles/cards.css`.
6. WHEN the cleanup is complete, THE `src/utils/constants.js` file SHALL contain zero occurrences of `HAND_SIZE` and `PLAYS_PER_TURN`, and zero files under `src/` or `tests/` SHALL contain either identifier.
7. WHEN the three files of criterion 1 are removed, THE developer report SHALL state the number of remaining references to `src/models/Card.js` and list each referencing file path.
8. IF the number of remaining references to `src/models/Card.js` is zero, THEN THE repository SHALL not contain `src/models/Card.js`.
9. WHEN the cleanup is complete, THE files `src/minigames/MinigameManager.js`, `styles/main.css` and `src/data/catastropheData.js` SHALL contain zero comments written in Spanish, and each former Spanish comment SHALL be replaced by an English comment with the same meaning.
10. WHEN the cleanup is complete, THE property-test command in `.kiro/specs/survival-narrative-core/design.md` SHALL read `node --test` with no `tests/` argument.
11. WHEN the cleanup is complete, THE `README.md` file SHALL contain zero occurrences of "D2C2-Prometeo" and SHALL contain "D2C2-Prometheus" at every location that previously contained "D2C2-Prometeo".
12. WHEN the cleanup is complete, THE game SHALL load `index.html` in a browser with zero module-resolution errors and zero failed stylesheet requests in the browser console and network log.
13. WHEN the cleanup is complete, THE commands `node --test` and `node src/scripts/verify-survival.mjs` SHALL each exit with code 0.
14. THE cleanup SHALL NOT create any git commit, so the `git log` output is identical before and after the cleanup.

### Requirement 15: Redesigned intro call text window

**User Story:** As a player, I want the intro call window to look like the rest of the game, so that the opening feels consistent.

#### Acceptance Criteria

1. WHEN the player answers the call, THE Game_UI SHALL show the Intro_Call_Modal with the text "Hello!! Luke, congratulations..." styled with the console look of the story and loadout screens: monospace typography, the same border style, the same color palette and the same text contrast.
2. THE Intro_Call_Modal SHALL use only colors, fonts and border styles defined as CSS variables or classes shared with the story and loadout screens, so that no style value of the Intro_Call_Modal differs from them without a defined reason.
3. THE Intro_Call_Modal SHALL keep the full call text visible without clipping or hidden overflow at viewport widths of 360 px and 1280 px.
4. THE Game_UI SHALL keep the text of the Intro_Call_Modal in English and unchanged from its current wording.

### Requirement 16: Reusable Typewriter helper

**User Story:** As a developer, I want one reusable typewriter helper, so that every narrative text is written the same way and timers never conflict.

#### Acceptance Criteria

1. THE Typewriter SHALL reside in `src/ui/`, SHALL implement its progression logic (a function that, given a text and a step number from 0 to the text length, returns the visible prefix of that text) in functions that import no DOM objects and run in Node, and SHALL confine all DOM access to files in `src/ui/`.
2. WHEN a Typewriter starts on a text, THE Typewriter SHALL reveal the text progressively, one character per interval, using an interval in milliseconds defined as a named constant in `src/utils/constants.js`, and SHALL return a handle exposing a `skip` operation and a `cancel` operation.
3. WHEN `skip` is called on a running Typewriter, THE Typewriter SHALL show the complete text at once, clear all of its timers and run the completion callback exactly once.
4. WHEN `cancel` is called on a running Typewriter, THE Typewriter SHALL clear all of its timers, SHALL leave the text already shown unchanged, and SHALL NOT run the completion callback.
5. IF `skip` or `cancel` is called on a Typewriter that has already completed, been skipped or been cancelled, THEN THE Typewriter SHALL ignore the call, SHALL NOT throw, and SHALL NOT run the completion callback again.
6. WHEN a new Typewriter starts while another Typewriter is running, THE Typewriter helper SHALL cancel the running Typewriter before starting the new one, so that at most one set of Typewriter timers exists at any time.
7. WHEN the screen changes, the game restarts or the run ends in defeat, THE Game_UI SHALL cancel the running Typewriter, clear all of its timers, and SHALL NOT run its completion callback.
8. WHILE Reduced_Motion is active, THE Typewriter SHALL show the complete text immediately without creating any timer and SHALL run the completion callback exactly once.
9. WHILE a Typewriter is running, THE Game_UI SHALL display a Skip_Control, and WHEN the player activates the Skip_Control, THE Game_UI SHALL call `skip` so that the complete text is shown within 100 ms of the activation.
10. FOR ALL text strings of 0 to 5,000 characters, THE Typewriter SHALL ensure that the final text shown after completion or `skip` equals the input text exactly, including the markup of any Emphasized_Phrase (round-trip property).
11. IF the text passed to the Typewriter is an empty string or is not a string, THEN THE Typewriter SHALL show an empty text, run the completion callback exactly once, and SHALL NOT throw.

### Requirement 17: Larger narrative text and typed story screens

**User Story:** As a player, I want large, slowly written story text, so that the narrative is easy to read and has impact.

#### Acceptance Criteria

1. THE Game_UI SHALL display narrative text (Intro_Call_Modal text, story text, Loadout intro text, Catastrophe text and Daily_Event text) at a font size defined by one shared CSS variable, whose computed value is at least 125% of the font size used for that text before this requirement.
2. WHEN the story text "Luke, you know this is a once-in-a-lifetime opportunity before it vanishes into the void. I need you to intercept it so we can study it." is shown after the call, THE Game_UI SHALL type it with the Typewriter at the shared CSS variable font size, with the comet image visible for the full duration of the typing.
3. WHEN the player accepts "Prepare Mission", THE Game_UI SHALL show a screen containing only the text "Commander Luke, allocate your vessel, scientific payload, and specialist crew before departure. Higher scientific capability demands stricter resource management." at the shared CSS variable font size, written by the Typewriter at the slow interval defined in `src/utils/constants.js`.
4. WHILE the Prepare Mission text screen is shown, THE Game_UI SHALL omit the kicker, the title, the telemetry footer and every button other than the Skip_Control.
5. WHEN the Typewriter of the Prepare Mission text completes or is skipped, THE Game_UI SHALL show the Loadout_Screen within 500 ms, without further player input.
6. WHEN the Catastrophe screen is shown, THE Game_UI SHALL type the alert text and the scenario text with the Typewriter at the slow interval defined in `src/utils/constants.js`.
7. WHILE the Typewriter is typing the Catastrophe alert text or scenario text, THE Game_UI SHALL keep the dismiss control of Requirement 10 criterion 13 disabled until typing completes or is skipped.
8. WHEN the Typewriter of the Catastrophe screen completes or is skipped, THE Game_UI SHALL enable the dismiss control of Requirement 10 criterion 13 within 500 ms.
9. THE Game_UI SHALL wrap the Emphasized_Phrase of each Catastrophe scenario text in an element styled with a font size at least 125% of the surrounding text and an accent color, without changing, adding or removing any character of the GDD text. The phrases are: for MIS-Lynceus "Survive for three days"; for SAL-Phoebus "Stay alive for 3 days"; for D2C2-Prometheus "hold out for 3 days".
10. WHILE the Typewriter writes a Catastrophe scenario text, THE Game_UI SHALL apply the Emphasized_Phrase styling to each character of the phrase at the moment that character appears.
11. IF the Emphasized_Phrase of a scenario is not found in its scenario text, THEN THE Game_UI SHALL show the full scenario text without emphasis, without displaying an error to the player, and without interrupting the Typewriter.

### Requirement 18: Typed Daily_Event text

**User Story:** As a player, I want each day's event text written progressively, so that the day reads like a story without blocking me.

#### Acceptance Criteria

1. WHEN a Daily_Event is shown, THE Game_UI SHALL type its introduction text with the Typewriter, starting within 100 ms of the Daily_Event being shown.
2. WHEN the resolution text of a Daily_Event becomes available (immediately after the introduction text finishes or is skipped for an automatically resolved event, or after the player activates "Succeed" or "Fail" for an event that requested a Resolution_Input), THE Game_UI SHALL type the resolution text with the Typewriter within 100 ms.
3. WHILE the introduction text of a Daily_Event is being typed, THE Game_UI SHALL keep the "Succeed" and "Fail" buttons disabled.
4. WHEN the introduction text of a Daily_Event finishes typing or is skipped, THE Game_UI SHALL enable the "Succeed" and "Fail" buttons within 100 ms.
5. WHILE the resolution text of a Daily_Event is being typed, THE Game_UI SHALL keep the End Day control disabled.
6. WHEN the resolution text of a Daily_Event finishes typing or is skipped and the Resolution_Changes are displayed, THE Game_UI SHALL enable the End Day control within 100 ms.
7. WHEN the Day screen is entered, THE Game_UI SHALL display the Day_Start_Changes within 100 ms, without waiting for any Typewriter to start or finish.
8. WHEN the player activates the Skip_Control or clicks the text area while a Typewriter text is being typed, THE Game_UI SHALL display the full text of that Typewriter within 100 ms.
9. WHEN the player activates the Skip_Control or clicks the text area while no Typewriter text is being typed, THE Game_UI SHALL leave the displayed text and the state of the "Succeed", "Fail" and End Day controls unchanged.
10. WHEN a Day ends, the run restarts or the run ends in defeat, THE Game_UI SHALL cancel the running Daily_Event Typewriter, with no further characters appended, before the next screen is shown.

### Requirement 19: Image path data

**User Story:** As a developer, I want every image path stored in data, so that the UI code contains no hardcoded file names.

#### Acceptance Criteria

1. THE Asset_Map SHALL contain exactly one Image_Path and one non-empty English alt text for each of: the crew ids `danko`, `candy`, `jan` and `najo`; the ship ids `pegaso`, `hercules` and `talos`; the event ids `quietDay`, `cabinStress`, `radiationLeak`, `fuelLeak`, `signalLoss` and `magneticStorm`; the ending keys `professionalFailure`, `scientificSuccess` and `historicDiscovery`; and the keys `launch` and `catastrophe`.
2. THE Asset_Map SHALL use these Image_Path values: `assets/img/danko.jpeg`, `assets/img/candy.jpeg`, `assets/img/jan.jpeg`, `assets/img/najo.jpeg`, `assets/img/pegasus.jpeg` (ship id `pegaso`), `assets/img/hercules.jpeg`, `assets/img/talos.jpeg`, `assets/img/quietDay.jpeg`, `assets/img/stress.jpeg`, `assets/img/radiation.jpeg`, `assets/img/fuelLeak.jpeg`, `assets/img/lostConnectionWithEarth.jpeg`, `assets/img/storm.jpeg`, `assets/img/professional%20failure.jpeg`, `assets/img/scientificSucces.jpeg`, `assets/img/historicDiscovery.jpeg`, `assets/img/launch.png` and `assets/img/catastrophe.jpeg`.
3. THE Asset_Map SHALL contain no Image_Path for the artifact ids `lynceus`, `phoebus` and `prometheus`, and no Image_Path for the Defeat Ending.
4. THE repository SHALL keep every existing file in `assets/img/` under its current name, including `professional failure.jpeg` and `scientificSucces.jpeg`, and SHALL reference the file with the space through the percent-encoded Image_Path of criterion 2.
5. THE Game_UI SHALL read every Image_Path and alt text from the Asset_Map, so that no file under `src/ui/` and not `src/core/ScreenManager.js` contains the text `assets/img/`.
6. IF the Game_UI requests an Image_Path for an id that is not in the Asset_Map, THEN THE Game_UI SHALL render the same element without an image, SHALL NOT throw, and SHALL keep all text and controls of the screen working.

### Requirement 20: Images on Loadout cards

**User Story:** As a player, I want to see the crew and the ships, so that I can recognize my choices.

#### Acceptance Criteria

1. THE Game_UI SHALL show on each crew card of the Loadout_Screen the crew image from the Asset_Map, replacing the text emblem, together with the crew name and specialty.
2. THE Game_UI SHALL show on each ship card of the Loadout_Screen the ship image from the Asset_Map, together with the existing ship text.
3. THE Game_UI SHALL show on each artifact card of the Loadout_Screen an Artifact_Placeholder of the same size as the image slot of the ship cards, containing no `<img>` element and no broken image icon.
4. WHEN an artifact id is added to the Asset_Map in a later change, THE Game_UI SHALL show its image in the artifact slot without a change to UI code.
5. THE Game_UI SHALL keep every card image inside its card without changing the card width at viewport widths of 360 px and 1280 px, and SHALL keep the existing selection behavior, capacity rules and card text unchanged.
6. IF a card image fails to load, THEN THE Game_UI SHALL show the Artifact_Placeholder style in that slot with the alt text, SHALL keep the card selectable, and SHALL NOT change the card layout.

### Requirement 21: Launch screen

**User Story:** As a player, I want to see the ship launch, so that the departure feels like a scene before the catastrophe.

#### Acceptance Criteria

1. WHEN the player confirms the loadout, THE Game_UI SHALL show the Launch_Screen with the image `launch.png` from the Asset_Map within 500 ms.
2. WHILE the Launch_Screen is shown, THE Game_Manager SHALL keep every Resource value unchanged from its value at the moment the player confirmed the loadout.
3. THE Launch_Screen SHALL contain only the launch image, with no typed text, no kicker, no title and no button.
4. WHEN the Launch_Delay elapses on the Launch_Screen, THE Game_UI SHALL show the Catastrophe screen within 500 ms.
5. WHEN the player clicks the Launch_Screen or presses any key while the Launch_Screen is shown, THE Game_UI SHALL show the Catastrophe screen within 500 ms and SHALL clear the Launch_Delay timer.
6. THE `src/utils/constants.js` file SHALL define the Launch_Delay as a named constant with an integer value between 1500 and 4000 milliseconds.
7. WHEN the Launch_Screen advances to the Catastrophe, THE Game_UI SHALL clear the Launch_Delay timer and the key listener, so that the Launch_Screen advances exactly once, even if the Launch_Delay elapses, a click and a key press occur within the same 500 ms.
8. WHEN the screen changes or the game restarts while the Launch_Screen is shown, THE Game_UI SHALL clear the Launch_Delay timer and the key listener, cancel any running Typewriter, and SHALL NOT show the Catastrophe screen because of that timer.
9. WHILE Reduced_Motion is active, THE Game_UI SHALL show the Launch_Screen for the same Launch_Delay as when Reduced_Motion is inactive, with no CSS animation or transition running on the Launch_Screen.
10. IF the `launch.png` image fails to load, THEN THE Game_UI SHALL show the image's non-empty alt text on the Launch_Screen, SHALL keep all Resource values unchanged, and SHALL still advance to the Catastrophe screen when the Launch_Delay elapses, the player clicks, or the player presses any key.

### Requirement 22: Stage images and image-only endings

**User Story:** As a player, I want each stage and ending to show its picture, so that the story is easier to follow.

#### Acceptance Criteria

1. WHEN the Catastrophe screen is shown, THE Game_UI SHALL show the `catastrophe` image from the Asset_Map together with the Catastrophe text and the dismiss control.
2. WHEN a Daily_Event is shown, THE Game_UI SHALL show the image of that event from the Asset_Map on the Day screen: `quietDay.jpeg` for Quiet Day, `stress.jpeg` for Cabin Stress Crisis, `radiation.jpeg` for Radiation Leak, `fuelLeak.jpeg` for Fuel Leak and `lostConnectionWithEarth.jpeg` for Loss of Signal with Earth.
3. WHEN the Final_Dilemma is presented, THE Game_UI SHALL show `storm.jpeg` from the Asset_Map together with the dilemma text, the four Resource values and the two dilemma buttons.
4. WHILE a Stage_Image is shown, THE Game_UI SHALL keep the typed text, the Skip_Control, the four Resource values, the "Succeed" and "Fail" buttons, the End Day control, the dismiss control and the dilemma buttons visible and operable, at viewport widths of 360 px and 1280 px, with 0 px of overlap between the image box and any of those elements and with the page's scroll width equal to its client width (no horizontal scrolling).
5. THE Game_UI SHALL scale each Stage_Image with `object-fit: contain` inside a box whose maximum height is 40% of the viewport height, so that 100% of the image area is visible without clipping or cropping.
6. IF a Stage_Image fails to load, THEN THE Game_UI SHALL show its alt text in the image box, SHALL keep the image box dimensions and the position of every other element on the screen unchanged, SHALL keep the Typewriter running, and SHALL keep all controls operable.
7. WHEN the Game_Manager returns the Professional Failure, Scientific Success or Historic Discovery Ending, THE Game_UI SHALL show an Image_Only_Ending containing exactly 1 image (the Ending_Image of that Ending) and exactly 1 "Play Again" button, with 0 title elements, 0 text paragraphs and 0 newspaper, magazine or museum frame elements.
8. THE Game_UI SHALL show the Ending_Image of an Image_Only_Ending with `object-fit: contain`, with 0 px of clipping and 0 px of cropping, at viewport widths of 360 px and 1280 px, and SHALL keep the "Play Again" button inside the visible viewport without any vertical scrolling and without moving the image partly out of view.
9. IF the Ending_Image fails to load, THEN THE Game_UI SHALL show the alt text of that Ending, which equals the GDD text of the Ending, in the image box, and SHALL keep the "Play Again" button visible and operable.
10. WHEN the Game_Manager returns the Defeat Ending, THE Game_UI SHALL show the existing black terminal screen with the text "NO SIGNAL — GAME OVER" and SHALL show 0 images.
11. WHEN the player activates "Play Again", THE Game_UI SHALL restart the game and SHALL leave 0 Stage_Image elements and 0 Ending_Image elements in the DOM before the first new screen is rendered.
12. THE `styles/main.css` file SHALL contain 0 rules for the newspaper, magazine and museum Ending visuals after the change.

### Requirement 23: Image loading in production

**User Story:** As a developer, I want image URLs that work on the case-sensitive Azure Linux host, so that no image breaks after deployment.

#### Acceptance Criteria

1. THE Image_Path values SHALL be relative URLs without a leading slash, so that the images load when the game is served from a subpath.
2. THE Image_Path of every file name that contains a space SHALL be percent-encoded, and the decoded file name SHALL match the file on disk exactly.
3. THE Game_UI SHALL set a non-empty `alt` attribute on every `<img>` element it creates, taken from the Asset_Map.
4. WHEN the game loads `index.html` in a browser, THE Game_UI SHALL produce zero failed image requests in the browser network log for the images of the run flow.

### Requirement 24: Image path validation

**User Story:** As a developer, I want automatic checks of image paths, so that a wrong case, extension or typo is found before deployment.

#### Acceptance Criteria

1. THE repository SHALL contain a native Node test (using `node:test`, with no new dependency) that reads every Image_Path of the Asset_Map, every `assets/img/` URL found in `index.html` and every `assets/img/` `url(...)` found in `styles/main.css`.
2. WHEN the test runs, THE test SHALL decode each Image_Path with percent-decoding and SHALL check that the file exists in `assets/img/` with a case-sensitive comparison of the file name against the directory listing, not by a case-insensitive file system lookup.
3. IF an Image_Path does not match a file name in `assets/img/` exactly, including case and extension, THEN THE test SHALL fail and print the Image_Path and the closest file name found.
4. THE test SHALL check that the Asset_Map contains an entry for every crew id in `src/data/crewData.js`, every ship id in `src/data/shipsData.js`, every event id in `src/data/eventsData.js` and the three Image_Only_Ending keys in `src/data/endingsData.js`.
5. THE test SHALL exclude from the Reachable_Image_Set the comic-page and minigame images (`ComicPages.js`, `src/minigames/`), and SHALL pass when those images are missing or renamed.
6. THE Verification_Script SHALL run the same path checks as the test without a DOM and SHALL exit with a non-zero code if any path of the Reachable_Image_Set is missing.
7. WHEN the developer runs `node --test` and `node src/scripts/verify-survival.mjs`, THE two commands SHALL each exit with code 0, and no git commit SHALL be created.

## Open Questions and Follow-ups

1. **Follow-up feature: minigames.** Build the Dosage, Fuel Pipe and Telemetry minigames and replace the Succeed/Fail buttons (confirmed as a later spec).
2. **Follow-up feature: Comic_Phase restoration.** Restore the 5 comic pages and their minigames before the Catastrophe in a later spec. The pre-survival minigame rewards proposal is superseded: the Comic_Phase is skipped and the starting resources are 10/10/10/0, with travel and extraction costs applied in the Catastrophe stage. That spec must also define the "Begin Catastrophe" control of the last comic page.
3. **Assumption: emphasized phrase.** The "survive three days" phrase of each scenario is interpreted as the exact substrings "Survive for three days" (MIS-Lynceus), "Stay alive for 3 days" (SAL-Phoebus) and "hold out for 3 days" (D2C2-Prometheus). The GDD text stays unchanged, and only the styling wrapper is added.
4. **Assumption: skip control.** Every Typewriter text can be completed by a visible "Skip" button or a click on the text area, and Reduced_Motion shows text immediately. The exact intervals (normal and slow) are chosen in design and stored in `src/utils/constants.js`.
5. **Assumption: no file renaming.** The files `professional failure.jpeg` (with a space) and `scientificSucces.jpeg` (one 's') and `pegasus.jpeg` (ship id `pegaso`) keep their names. The Asset_Map maps ids to the real file names, and the space is percent-encoded. Renaming is a later, optional cleanup.
6. **Assumption: launch auto-advance.** The Launch_Screen advances after the Launch_Delay (between 1500 and 4000 ms, exact value chosen in design) or on click or key press. No typed text is shown.
7. **Assumption: Defeat unchanged.** The Defeat Ending keeps the black terminal screen and has no image.
8. **Assumption: artifact images pending.** Artifact cards keep the Artifact_Placeholder until artifact images are added to `assets/img/` and to the Asset_Map.
9. **Assumption: checked image set.** The path check covers the Reachable_Image_Set. Old comic-page and minigame images (`img2.png` to `img12.png`, `page_4.jpeg`, `page_5.jpeg`, `telefonoApagado.png`, `TelefonoPrendido.png`, `calibrate2.png`, `clean1.png`, `colors3.png`) are out of scope. Images that the story or call screens in `index.html` already reference are checked because they are reachable from the run flow.
10. **Design decisions left open.** The exact Launch_Delay value, the image box height for Stage_Images and whether card images use `cover` or `contain` are decided in design.
11. **GDD language.** The GDD headings and notes are in Spanish. Player-facing strings in this spec are the English UI texts only.
