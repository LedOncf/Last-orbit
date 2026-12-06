export const SCREENS = { INTRO: 'screen-intro', LOADOUT: 'screen-loadout', GAME: 'screen-game', STORY: 'screen-story', CATASTROPHE: 'screen-catastrophe', DAY: 'screen-day', DILEMMA: 'screen-dilemma', PREPARE: 'screen-prepare', ENDING: 'screen-ending', LAUNCH: 'screen-launch' };
export const TRANSITION_MS = 500;   // = transition de .screen
export const FADE_MS = 400;         // = transition de .comic-page
export const MAX_DAYS = 3;          // survival days after the Catastrophe
export const MISSION_HOURS = 72;
export const VICTORY_SCIENCE = 10;   // GDD: science >= 10 is the historic ending
export const RESOURCE_MAX = { energy: 10, lifeSupport: 10, integrity: 10, science: Infinity };
export const DAILY_CONSUMPTION = { energy: 0, lifeSupport: 0, integrity: 0, science: 0 }; // GDD: no passive drain per day
export const SCIENCE_THRESHOLDS = { success: 5, historic: 10 };
export const TYPEWRITER_INTERVAL_MS = 25;        // normal speed: story text, Daily_Event text, intro modal
export const TYPEWRITER_SLOW_INTERVAL_MS = 45;   // slow speed: Prepare Mission and Catastrophe text
export const PREPARE_MISSION_AUTO_ADVANCE_MS = 0; // delay after the Prepare Mission text; + TRANSITION_MS (500) must stay <= 500 (Requirement 17.5)
export const LAUNCH_DELAY_MS = 2500;   // Launch_Delay: integer between 1500 and 4000
