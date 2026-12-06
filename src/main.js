import { SCREENS, TRANSITION_MS, PREPARE_MISSION_AUTO_ADVANCE_MS } from './utils/constants.js';
import { ScreenManager } from './core/ScreenManager.js';
import { GameManager } from './core/GameManager.js';
import { GameUI } from './ui/GameUI.js';
import { STORY_TEXT, PREPARE_MISSION_TEXT } from './data/introData.js';

const gm = new GameManager();

let storyBusy = false;
let prepareTimer = null;
let prepareToken = 0;

// Comet story after the call. "Prepare Mission" is always available; clicking it during typing cancels the typing.
async function showObservatoryImage() {
    storyBusy = false;
    $('story-title').textContent = 'OBSERVATORY IMAGE RECOVERED';
    $('story-text').textContent = '';
    $('story-day').textContent = '';
    $('story-art').src = 'assets/img/img2.png';
    $('story-art-frame').hidden = false;
    $('story-actions').innerHTML = '<button id="btn-prepare-mission" class="btn-next">Prepare Mission</button>';
    $('btn-prepare-mission').addEventListener('click', async () => {
        if (storyBusy) return;
        storyBusy = true;
        GameUI.cancelTyping();
        if (!(await showPrepareMission())) storyBusy = false;
    });
    return navigate(SCREENS.STORY, () => GameUI.renderStory(STORY_TEXT));
}

function clearPrepareTimer() {
    prepareToken++;
    if (prepareTimer !== null) { clearTimeout(prepareTimer); prepareTimer = null; }
}

// Text-only Prepare Mission screen; goes to the Loadout automatically when its text is done or skipped.
async function showPrepareMission() {
    clearPrepareTimer();
    const token = prepareToken;
    GameUI.resetLoadout();
    const onDone = () => {
        if (token !== prepareToken || prepareTimer !== null) return;
        prepareTimer = setTimeout(() => { prepareTimer = null; advanceToLoadout(token, 0); }, PREPARE_MISSION_AUTO_ADVANCE_MS);
    };
    return navigate(SCREENS.PREPARE, () => GameUI.renderPrepareMission(PREPARE_MISSION_TEXT, onDone));
}

async function advanceToLoadout(token, attempt) {
    if (token !== prepareToken || ScreenManager.getCurrentScreen() !== SCREENS.PREPARE) return;
    if (await navigate(SCREENS.LOADOUT)) return;
    if (attempt < 3 && token === prepareToken) {
        prepareTimer = setTimeout(() => { prepareTimer = null; advanceToLoadout(token, attempt + 1); }, TRANSITION_MS);
    }
}

const STAGE_DATA_ERROR = 'Stage data is invalid: the catastrophe could not be calculated for this loadout.';
const LOADOUT_ERROR = 'The selected loadout is not valid. Review your selection and try again.';
let launching = false;

// Loadout confirm: reset, start, then apply the catastrophe stage. Failures keep the player on the loadout screen.
async function startRun() {
    if (launching) return;
    launching = true;
    try {
        stuckScreen = null;
        GameUI.showLoadoutError('');
        gm.reset();
        if (!gm.startGame(GameUI.getLoadout())) {
            GameUI.showLoadoutError(LOADOUT_ERROR);
            return;
        }
        const result = gm.beginCatastrophe();
        if (!result.ok) {
            GameUI.showLoadoutError(result.error === 'invalid-stage-data' ? STAGE_DATA_ERROR : LOADOUT_ERROR);
            return;
        }
        if (result.screen === 'ending') return await showEnding();
        GameUI.renderAll();
        await showLaunch(result);
    } finally {
        launching = false;
    }
}

let launchToken = 0;
let launchRetryTimer = null;
const LAUNCH_MAX_RETRIES = 3;

function clearLaunchFlow() {
    launchToken++;
    if (launchRetryTimer !== null) { clearTimeout(launchRetryTimer); launchRetryTimer = null; }
    GameUI.cancelLaunch();
}

// Launch screen (image only), then a single advance to the Catastrophe. Resources are not touched here.
async function showLaunch(result) {
    clearLaunchFlow();
    const token = launchToken;
    const arm = attempt => GameUI.startLaunch(() => advanceToCatastrophe(result, token, attempt));
    const shown = await navigate(SCREENS.LAUNCH, () => { if (token === launchToken) arm(0); });
    if (!shown && token === launchToken) await advanceToCatastrophe(result, token, 0);
}

async function advanceToCatastrophe(result, token, attempt) {
    if (token !== launchToken) return;
    const render = () => { if (token === launchToken) GameUI.renderCatastrophe(result); };
    if (await navigate(SCREENS.CATASTROPHE, render)) return;
    if (attempt < LAUNCH_MAX_RETRIES && token === launchToken) {
        launchRetryTimer = setTimeout(() => {
            launchRetryTimer = null;
            if (token === launchToken) GameUI.startLaunch(() => advanceToCatastrophe(result, token, attempt + 1));
        }, TRANSITION_MS);
    }
}

// Screen the player must still reach after a failed transition (run state is already advanced).
// `render` runs after the screen is shown: ScreenManager cancels typing at the start of a transition.
let stuckScreen = null;
let stuckRender = null;
let flowBusy = false;

async function navigate(id, render) {
    const reached = ScreenManager.getCurrentScreen() === id || await ScreenManager.goToScreen(id);
    if (reached) {
        stuckScreen = null; stuckRender = null;
        if (render) render();
        return true;
    }
    stuckScreen = id; stuckRender = render ?? null;
    GameUI.showTransitionError();
    return false;
}

async function retryStuck() {
    if (!stuckScreen) return false;
    await navigate(stuckScreen, stuckRender);
    return true;
}

// Ignores re-entrant flow actions (double clicks) while a transition is running.
const guarded = fn => async (...args) => {
    if (flowBusy) return;
    flowBusy = true;
    try { return await fn(...args); } finally { flowBusy = false; }
};

async function showEnding() {
    GameUI.cancelTyping();
    GameUI.renderEnding(gm.getEnding());
    await navigate(SCREENS.ENDING);
}

async function showFlowResult(result) {
    if (!result?.ok) { GameUI.toast('Action not available right now.'); return; }
    if (result.screen === 'ending') return showEnding();
    if (result.screen === 'dilemma') {
        GameUI.cancelTyping();
        GameUI.renderDilemma(result, guarded(option => onDilemmaChoice(option)));
        return navigate(SCREENS.DILEMMA);
    }
    return navigate(SCREENS.DAY, () => GameUI.renderDay(result, guarded(input => onResolutionInput(input))));
}

const startDay = () => showFlowResult(gm.beginDay(Math.random()));

async function onResolutionInput(input) {
    const result = gm.submitResolutionInput(input);
    if (!result?.ok || result.screen === 'ending') return showFlowResult(result);
    GameUI.showResolution(result);
}

async function onDilemmaChoice(option) {
    const result = gm.resolveFinalDilemma(option);
    if (!result?.ok) return showFlowResult(result);
    GameUI.renderDilemmaResult(result);
    return showEnding();
}

const onContinue = guarded(async () => {
    if (await retryStuck()) return;
    await startDay();
});

const onEndDay = guarded(async () => {
    GameUI.cancelTyping();
    if (await retryStuck()) return;
    const result = gm.endDay();
    if (result.ok && result.screen === 'day') {
        // Next day: draw its event immediately and show it.
        await startDay();
        return;
    }
    await showFlowResult(result);
});

const onRestart = guarded(async () => {
    GameUI.cancelTyping();
    clearLaunchFlow();
    GameUI.resetEnding();
    clearPrepareTimer();
    gm.reset();
    GameUI.resetLoadout();
    GameUI.showLoadoutError('');
    stuckScreen = null; stuckRender = null;
    if (!(await ScreenManager.resetTo(SCREENS.INTRO))) GameUI.showTransitionError();
});

document.addEventListener('DOMContentLoaded', () => {
    GameUI.init(gm);
    GameUI.initLoadout(() => startRun());

    const modal = document.getElementById('modal-intro');
    document.getElementById('btn-start').addEventListener('click', () => modal.classList.remove('hidden'));
    document.getElementById('btn-next').addEventListener('click', async () => {
        modal.classList.add('hidden');
        $('story-art-frame').hidden = true;
        await showObservatoryImage();
    });
    document.getElementById('btn-loadout-back').addEventListener('click', async () => {
        if (await ScreenManager.goToScreen(SCREENS.INTRO)) modal.classList.remove('hidden');
    });
    document.getElementById('btn-loadout-previous').addEventListener('click', () => GameUI.previousLoadoutRound());
    document.getElementById('btn-loadout-next').addEventListener('click', () => GameUI.nextLoadoutRound());
    document.getElementById('btn-confirm-loadout').addEventListener('click', () => GameUI.confirmLoadout());
    document.getElementById('btn-catastrophe-continue').addEventListener('click', onContinue);
    document.getElementById('btn-end-day').addEventListener('click', onEndDay);
    document.getElementById('btn-restart').addEventListener('click', onRestart);
});

function $(id) { return document.getElementById(id); }
