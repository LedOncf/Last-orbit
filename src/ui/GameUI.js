import { LAUNCH_DELAY_MS, MAX_DAYS, RESOURCE_MAX, VICTORY_SCIENCE, TYPEWRITER_INTERVAL_MS, TYPEWRITER_SLOW_INTERVAL_MS } from '../utils/constants.js';
import { typeText, typeSequence, skipTyping, cancelTyping, onTypingChange } from './Typewriter.js';
import { catastropheData } from '../data/catastropheData.js';
import { PREPARE_MISSION_TEXT } from '../data/introData.js';
import { eventsData, MAGNETIC_STORM_ID } from '../data/eventsData.js';
import { loadoutData } from '../data/loadoutData.js';
import { initialResources } from '../data/initialResources.js';
import { getImage } from '../data/assetsData.js';
import { startLaunch as startLaunchTimer, cancelLaunch as cancelLaunchTimer } from './LaunchTimer.js';

const $ = id => document.getElementById(id);
const L = { energy: 'Energy', lifeSupport: 'Life Support', integrity: 'Integrity', science: 'Science' };
let gm, onConfirmLoadout, toastTimer;
let selectedShip = null, selectedArtifact = null;
let selectedCrew = [], flippedCards = new Set(), currentLoadoutRound = 1;
const sign = v => (v > 0 ? '+' : '') + v;

const RES_KEYS = ['science', 'energy', 'lifeSupport', 'integrity'];
const setText = (id, text) => { const el = $(id); if (el) el.textContent = text ?? ''; };
const showError = (id, message) => {
    const el = $(id);
    if (!el) return;
    el.textContent = message ?? '';
    el.hidden = !message;
};
const setHidden = (id, hidden) => { const el = $(id); if (el) el.hidden = hidden; };
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// Removes the alt-text box a failed image left behind and restores the image element.
const clearAltBox = img => {
    if (img.__altBox) { img.__altBox.remove(); img.__altBox = null; }
};
// Shows the alt text inside the same box in place of a failed image.
const showAltFallback = (img, alt) => {
    clearAltBox(img);
    img.hidden = true;
    const box = document.createElement('div');
    box.className = 'image-box__alt';
    box.textContent = alt;
    img.after(box);
    img.__altBox = box;
};
// Sets an Asset_Map image on an <img>. Unknown ids hide it; a load error shows the alt text. Never throws.
const setImage = (img, kind, id) => {
    try {
        if (!img) return false;
        clearAltBox(img);
        const entry = getImage(kind, id);
        if (!entry) {
            img.onerror = null;
            img.removeAttribute('src');
            img.alt = '';
            img.hidden = true;
            return false;
        }
        img.onerror = () => showAltFallback(img, entry.alt);
        img.alt = entry.alt;
        img.hidden = false;
        img.src = entry.src;
        return true;
    } catch {
        return false;
    }
};
const clearImage = img => {
    if (!img) return;
    clearAltBox(img);
    img.onerror = null;
    img.removeAttribute('src');
    img.alt = '';
    img.hidden = true;
};
const STAGE_IMAGE_IDS = ['catastrophe-image', 'day-image', 'dilemma-image', 'ending-image', 'launch-image'];
const placeholderHtml = name => `<span class="asset-slot__placeholder"><span>IMAGE SLOT</span><strong>${escapeHtml(name)}</strong></span>`;
// Visual block of a loadout card: image for crew and ships, placeholder for artifacts or failed images.
const cardVisual = (category, item) => {
    const entry = category === 'crew' ? getImage('crew', item.id) : category === 'ship' ? getImage('ships', item.id) : null;
    return entry
        ? `<img class="asset-slot__image" data-fallback="${escapeHtml(item.name)}" src="${escapeHtml(entry.src)}" alt="${escapeHtml(entry.alt)}">`
        : placeholderHtml(item.name);
};
let skipBound = false;
// Per-Day render state (reset by renderDay).
let introDone = false, resolutionShown = false, autoPending = false;
let resolutionSeq = 0;
// Replaces a button with a clean clone so earlier listeners cannot stack up.
const freshButton = id => {
    const old = $(id);
    if (!old) return null;
    const fresh = old.cloneNode(true);
    fresh.disabled = false;
    old.replaceWith(fresh);
    return fresh;
};

export const GameUI = {
    init(gameManager) {
        gm = gameManager;
        this.bindSkip();
    },

    // Binds the Skip control once: #skip-typing and clicks on any .typing-target.
    bindSkip() {
        if (skipBound || typeof document === 'undefined') return;
        skipBound = true;
        const btn = $('skip-typing');
        if (btn) btn.addEventListener('click', () => skipTyping());
        document.addEventListener('click', e => {
            if (e.target?.closest?.('.typing-target')) skipTyping();
        });
        onTypingChange(running => { const b = $('skip-typing'); if (b) b.hidden = !running; });
    },

    cancelTyping() { cancelTyping(); },

    // Typed story text for the comet screen. Returns the typing handle.
    renderStory(text, onDone) {
        setText('story-text', '');
        return typeText($('story-text'), text, { interval: TYPEWRITER_INTERVAL_MS, onDone });
    },
    renderStoryComet(text, onDone) { return this.renderStory(text, onDone); },

    // Types the Prepare Mission text at the slow interval; onDone runs on completion or skip.
    renderPrepareMission(text = PREPARE_MISSION_TEXT, onDone) {
        setText('prepare-text', '');
        return typeText($('prepare-text'), text, { interval: TYPEWRITER_SLOW_INTERVAL_MS, onDone });
    },
    renderPrepare(onDone) { return this.renderPrepareMission(PREPARE_MISSION_TEXT, onDone); },

    initLoadout(confirmHandler) {
        onConfirmLoadout = confirmHandler;
        this.renderLoadout();
    },

    getLoadout() {
        return {
            ship: loadoutData.ships.find(item => item.id === selectedShip),
            artifact: loadoutData.artifacts.find(item => item.id === selectedArtifact),
            crew: selectedCrew.map(id => loadoutData.crew.find(item => item.id === id))
        };
    },

    confirmLoadout() {
        const loadout = this.getLoadout();
        if (!loadout.ship || !loadout.artifact || loadout.crew.length !== loadout.ship.crewCapacity) return;
        onConfirmLoadout();
    },

    resetLoadout() {
        selectedShip = null;
        selectedArtifact = null;
        selectedCrew = [];
        flippedCards.clear();
        currentLoadoutRound = 1;
        this.renderLoadout();
    },

    nextLoadoutRound() {
        if (!this.isCurrentRoundComplete()) return;
        currentLoadoutRound = Math.min(3, currentLoadoutRound + 1);
        this.renderLoadout();
    },

    previousLoadoutRound() {
        currentLoadoutRound = Math.max(1, currentLoadoutRound - 1);
        this.renderLoadout();
    },

    isCurrentRoundComplete() {
        if (currentLoadoutRound === 1) return Boolean(selectedShip);
        if (currentLoadoutRound === 2) return Boolean(selectedArtifact);
        const ship = loadoutData.ships.find(item => item.id === selectedShip);
        return Boolean(ship && selectedArtifact && selectedCrew.length === ship.crewCapacity);
    },

    renderLoadout() {
        const ship = loadoutData.ships.find(item => item.id === selectedShip);
        const capacity = ship?.crewCapacity ?? 0;
        const loadout = this.getLoadout();
        const renderCards = (containerId, items, category, selectedItems, onSelect) => {
            $(containerId).innerHTML = items.map(item => {
                const active = selectedItems.includes(item.id);
                const locked = category === 'crew' && ship?.defaultCrew === item.id;
                const flipped = flippedCards.has(`${category}:${item.id}`);
                const asset = cardVisual(category, item);
                return `<button class="flip-card${active ? ' is-selected' : ''}${flipped ? ' is-flipped' : ''}${locked ? ' is-locked' : ''}" type="button" data-loadout-category="${category}" data-loadout-id="${item.id}" aria-pressed="${active}" aria-label="${item.name}: flip and select">
                    <span class="flip-card__inner">
                        <span class="flip-card__face flip-card__front">
                            <span class="flip-card__code">${item.code}</span>
                            <span class="flip-card__visual${category === 'crew' ? ' flip-card__visual--crew' : ''}${category === 'ship' ? ' flip-card__visual--ship' : ''}">${asset}</span>
                            <strong>${item.name}</strong><span class="flip-card__subtitle">${item.subtitle}</span>
                            ${locked ? '<span class="crew-lock-badge">DEFAULT // LOCKED</span>' : ''}
                        </span>
                        <span class="flip-card__face flip-card__back">
                            <span class="flip-card__code">${item.code} // BRIEF</span>
                            <strong>${item.name}</strong><span class="flip-card__subtitle">${item.subtitle}</span>
                            <span class="flip-card__description">${item.description}</span>
                            ${locked ? '<span class="crew-lock-badge">DEFAULT // LOCKED</span>' : ''}
                            ${active ? '<span class="selected-badge">SELECTED</span>' : ''}
                        </span>
                    </span>
                </button>`;
            }).join('');
            // Image errors do not bubble: capture them to swap a failed card image for the placeholder.
            if (!$(containerId).__imgErrorBound) {
                $(containerId).__imgErrorBound = true;
                $(containerId).addEventListener('error', e => {
                    const img = e.target;
                    if (!img || img.tagName !== 'IMG' || img.dataset?.fallback === undefined) return;
                    const holder = document.createElement('span');
                    holder.innerHTML = placeholderHtml(img.dataset.fallback);
                    img.replaceWith(...holder.childNodes);
                }, true);
            }
            $(containerId).querySelectorAll('.flip-card').forEach(button => {
                button.addEventListener('click', () => {
                    const key = `${category}:${button.dataset.loadoutId}`;
                    if (flippedCards.has(key)) flippedCards.delete(key);
                    else flippedCards.add(key);
                    onSelect(button.dataset.loadoutId);
                });
            });
        };

        renderCards('loadout-ships', loadoutData.ships, 'ship', selectedShip ? [selectedShip] : [], id => {
            if (selectedShip !== id) {
                selectedShip = id;
                selectedCrew = [];
                const selected = loadoutData.ships.find(item => item.id === id);
                if (selected.defaultCrew) selectedCrew = [selected.defaultCrew];
            }
            this.renderLoadout();
        });
        renderCards('loadout-artifacts', loadoutData.artifacts, 'artifact', selectedArtifact ? [selectedArtifact] : [], id => {
            selectedArtifact = id;
            this.renderLoadout();
        });
        renderCards('loadout-crew', loadoutData.crew, 'crew', selectedCrew, id => {
            const locked = ship?.defaultCrew === id;
            if (!locked && selectedCrew.includes(id)) selectedCrew = selectedCrew.filter(memberId => memberId !== id);
            else if (!locked && selectedCrew.length < capacity) selectedCrew = [...selectedCrew, id];
            this.renderLoadout();
        });

        $('ship-count').textContent = `${selectedShip ? 1 : 0} / 1`;
        $('artifact-count').textContent = `${selectedArtifact ? 1 : 0} / 1`;
        $('crew-count').textContent = `${selectedCrew.length} / ${capacity}`;
        $('loadout-round-rule').textContent = ship
            ? ship.defaultCrew
                ? 'CREW RULE // DANKO DEFAULT + 1 ADDITIONAL SPECIALIST'
                : `CREW RULE // SELECT EXACTLY ${capacity} ${capacity === 1 ? 'SPECIALIST' : 'SPECIALISTS'}`
            : 'Select a spacecraft to view crew capacity.';

        for (let round = 1; round <= 3; round++) {
            const panel = $(`loadout-round-${round}`);
            panel.hidden = round !== currentLoadoutRound;
            panel.classList.toggle('is-active', round === currentLoadoutRound);
            const indicator = document.querySelector(`[data-round-indicator="${round}"]`);
            indicator.classList.toggle('is-active', round === currentLoadoutRound);
            indicator.classList.toggle('is-complete', round < currentLoadoutRound);
            if (round === currentLoadoutRound) indicator.setAttribute('aria-current', 'step');
            else indicator.removeAttribute('aria-current');
        }

        const values = [
            ['VESSEL', loadout.ship?.name ?? 'UNASSIGNED'],
            ['ARTIFACT', loadout.artifact?.name ?? 'UNASSIGNED'],
            ['SPECIALISTS', loadout.crew.map(member => member.name).join(' / ') || 'UNASSIGNED']
        ];
        $('loadout-summary').innerHTML = values.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('');
        $('loadout-capacity').textContent = ship
            ? ship.defaultCrew
                ? 'CREW CAPACITY // DANKO DEFAULT + 1 SPECIALIST'
                : `CREW CAPACITY // ${capacity} ${capacity === 1 ? 'SPECIALIST' : 'SPECIALISTS'}`
            : 'CREW CAPACITY // SELECT A SPACECRAFT';
        $('btn-loadout-previous').disabled = currentLoadoutRound === 1;
        $('btn-loadout-next').hidden = currentLoadoutRound === 3;
        $('btn-loadout-next').disabled = !this.isCurrentRoundComplete();
        $('btn-confirm-loadout').hidden = currentLoadoutRound !== 3;
        $('btn-confirm-loadout').disabled = !this.isCurrentRoundComplete();
        const complete = Boolean(loadout.ship && loadout.artifact && loadout.crew.length === capacity);
        const start = initialResources;
        for (const key of ['energy', 'lifeSupport', 'integrity']) {
            $(`meter-${key}-value`).textContent = `${start[key]} / ${RESOURCE_MAX[key]}`;
            $(`meter-${key}-fill`).style.width = `${start[key] / RESOURCE_MAX[key] * 100}%`;
        }
        $('meter-science-value').textContent = start.science;
        $('meter-science-fill').style.width = `${Math.min(100, start.science / VICTORY_SCIENCE * 100)}%`;
        $('loadout-lock').textContent = complete ? 'CONFIGURATION VERIFIED // LAUNCH AUTHORIZED' : 'SELECT REQUIRED LOADOUT ITEMS TO CONTINUE';
        $('loadout-lock').classList.toggle('is-ready', complete);
    },

    renderAll() { this.renderHud(); },

    renderHud() {
        const s = gm.getState();
        $('hud-stats').innerHTML = Object.entries(s.resources).map(([key, value]) => {
            const max = RESOURCE_MAX[key];
            if (max === Infinity) return `<div class="stat"><span>${L[key]} ${value}</span></div>`;
            return `<div class="stat"><span>${L[key]} ${value}/${max}</span><div class="bar"><i class="${value / max <= 0.25 ? 'low' : ''}" style="width:${value / max * 100}%"></i></div></div>`;
        }).join('');
        $('hud-crew').innerHTML = s.crew.map(member => `<span class="chip ${member.status}" title="HP ${member.health} · Mind ${member.mentalHealth}">${member.name}</span>`).join('');
        $('hud-meta').textContent = `Day ${s.day} / ${s.maxDays ?? MAX_DAYS} · Science ${s.resources.science}`;
    },


    renderCatastrophe(result = {}) {
        if (result.ok === false) {
            showError('catastrophe-error', result.error === 'invalid-loadout'
                ? 'Invalid loadout: the ship and artifact combination has no catastrophe data.'
                : `Catastrophe could not start (${result.error ?? 'unknown error'}).`);
            setText('catastrophe-alert-text', '');
            setText('catastrophe-scenario-text', '');
            return;
        }
        showError('catastrophe-error', '');
        this.renderResourceList('catastrophe', result.resources ?? gm?.getState().resources ?? {});
        this.renderChangeList('catastrophe-deltas', result.changes ?? {});
        setText('catastrophe-title', result.title ?? 'CATASTROPHE');
        setImage($('catastrophe-image'), 'scenes', 'catastrophe');
        const cont = $('btn-catastrophe-continue');
        if (cont) cont.disabled = true;
        const phrase = result.emphasisPhrase ?? catastropheData[gm?.getState().artifact]?.emphasisPhrase;
        setText('catastrophe-alert-text', '');
        setText('catastrophe-scenario-text', '');
        return typeSequence([
            { el: $('catastrophe-alert-text'), text: result.alertText, interval: TYPEWRITER_SLOW_INTERVAL_MS },
            { el: $('catastrophe-scenario-text'), text: result.scenarioText, phrase, interval: TYPEWRITER_SLOW_INTERVAL_MS }
        ], { onDone: () => { const c = $('btn-catastrophe-continue'); if (c) c.disabled = false; } });
    },

    // Writes the four resource values into `${prefix}-res-{key}` elements.
    renderResourceList(prefix, resources = {}) {
        for (const key of RES_KEYS) setText(`${prefix}-res-${key}`, resources?.[key] ?? 0);
    },

    // Renders signed Stage_Changes into the list `listId`; "No resource change" when empty.
    renderChangeList(listId, changes = {}) {
        const box = $(listId);
        if (!box) return false;
        box.innerHTML = '';
        for (const key of RES_KEYS) {
            const value = changes?.[key];
            if (!value) continue;
            const li = document.createElement('li');
            li.className = value > 0 ? 'positive' : 'negative';
            li.textContent = `${L[key] ?? key} ${sign(value)}`;
            box.append(li);
        }
        if (!box.children.length) {
            const li = document.createElement('li');
            li.textContent = 'No resource change';
            box.append(li);
        }
        return true;
    },

    renderResources(resources = gm?.getState().resources ?? {}) {
        this.renderResourceList('day', resources);
    },

    showLoadoutError(message) { showError('loadout-error', message); },

    // result: beginDay result (startChanges/startResources, introText, pending, text, changes, resources).
    // Second argument: onResolutionInput callback for input events (or, legacy, a resources map).
    renderDay(result = {}, arg) {
        const onInput = typeof arg === 'function' ? arg : null;
        const legacyResources = onInput ? undefined : arg;
        const s = gm?.getState();
        const day = result.day ?? s?.day ?? 1;
        introDone = false; resolutionShown = false;
        resolutionSeq++;
        const auto = result.pending === false && typeof result.text === 'string';
        autoPending = auto;
        setText('day-indicator', `DAY ${day} / ${s?.maxDays ?? MAX_DAYS}`);
        this.renderResources(result.startResources ?? legacyResources ?? result.resources);
        this.renderChangeList('day-start-deltas', result.startChanges ?? {});
        setImage($('day-image'), 'events', result.eventId);
        setText('day-event-title', result.title ?? eventsData[result.eventId]?.title ?? '');
        setText('day-event-intro', '');
        setText('day-resolution-text', '');
        if ($('day-deltas')) { $('day-deltas').innerHTML = ''; $('day-deltas').hidden = true; }
        setHidden('day-resolution-label', true);
        this.clearResolutionButtons();
        showError('day-error', '');
        this.setEndDayEnabled(false);
        if (result.pending === true && onInput) this.renderResolutionButtons(onInput);
        const intro = result.introText ?? eventsData[result.eventId]?.introText ?? '';
        return typeText($('day-event-intro'), intro, {
            interval: TYPEWRITER_INTERVAL_MS,
            onDone: () => {
                introDone = true;
                document.querySelectorAll?.('#day-resolution-actions button').forEach(b => { b.disabled = false; });
                if (auto) { autoPending = false; this.showResolution(result); }
            }
        });
    },

    // Shows the resolution: values, changes list (never the passive), typed text. End Day unlocks when typing ends.
    showResolution({ text, changes = {}, resources } = {}) {
        if (resolutionShown) return null;
        resolutionShown = true;
        autoPending = false;
        const seq = ++resolutionSeq;
        this.renderResources(resources);
        if ($('day-deltas')) $('day-deltas').hidden = false;
        const shown = this.renderChangeList('day-deltas', changes);
        setHidden('day-resolution-label', false);
        setText('day-resolution-text', '');
        return typeText($('day-resolution-text'), text, {
            interval: TYPEWRITER_INTERVAL_MS,
            onDone: () => {
                if (seq !== resolutionSeq) return;
                this.setEndDayEnabled(shown);
            }
        });
    },

    // Legacy entry point: ignored when renderDay already scheduled the auto resolution.
    renderDailyEventResult(text, changes = {}, resources) {
        if (autoPending) return null;
        return this.showResolution({ text, changes, resources });
    },

    setEndDayEnabled(on) { const b = $('btn-end-day'); if (b) b.disabled = !on; },

    renderResolutionButtons(onResult) {
        const box = $('day-resolution-actions');
        box.innerHTML = '';
        this.setEndDayEnabled(false);
        const buttons = [['Succeed', 'success'], ['Fail', 'failure']].map(([label, value]) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'btn-nav';
            b.textContent = label;
            b.dataset.result = value;
            b.disabled = !introDone;
            return b;
        });
        buttons.forEach(b => b.addEventListener('click', () => {
            buttons.forEach(x => { x.disabled = true; });
            onResult(b.dataset.result);
        }, { once: true }));
        box.append(...buttons);
    },

    clearResolutionButtons() { if ($('day-resolution-actions')) $('day-resolution-actions').innerHTML = ''; },

    renderDilemma(result = {}, onChoice) {
        if (typeof result === 'function') { onChoice = result; result = {}; }
        setText('dilemma-title', eventsData[MAGNETIC_STORM_ID].title.toUpperCase());
        setText('dilemma-text', result.introText ?? eventsData[MAGNETIC_STORM_ID].introText);
        setImage($('dilemma-image'), 'events', MAGNETIC_STORM_ID);
        showError('dilemma-error', '');
        setText('dilemma-result-text', '');
        if ($('dilemma-deltas')) $('dilemma-deltas').innerHTML = '';
        this.renderResourceList('dilemma', result.resources ?? gm?.getState().resources ?? {});
        const safe = freshButton('btn-dilemma-safe');
        const risk = freshButton('btn-dilemma-risk');
        const pairs = [[safe, 'playItSafe'], [risk, 'riskIt']].filter(([b]) => b);
        pairs.forEach(([b, option]) => b.addEventListener('click', () => {
            pairs.forEach(([x]) => { x.disabled = true; });
            onChoice?.(option);
        }, { once: true }));
    },

    renderDilemmaResult({ text, resources, changes } = {}) {
        setText('dilemma-result-text', text);
        this.renderResourceList('dilemma', resources ?? gm?.getState().resources ?? {});
        this.renderChangeList('dilemma-deltas', changes ?? {});
    },

    showTransitionError(message = 'Screen transition failed. Please try again.') {
        const active = document.querySelector?.('.screen.active');
        const id = ({ 'screen-catastrophe': 'catastrophe-error', 'screen-day': 'day-error', 'screen-dilemma': 'dilemma-error' })[active?.id] ?? 'day-error';
        showError(id, message);
        this.toast(message);
    },

    // Sets the launch image. Image only: no text and no Typewriter.
    renderLaunch() { setImage($('launch-image'), 'scenes', 'launch'); },
    // Shows the launch screen image and advances once on timer, click on the screen or any key.
    startLaunch(onAdvance) {
        this.renderLaunch();
        const screen = $('screen-launch');
        return startLaunchTimer({
            delay: LAUNCH_DELAY_MS,
            onAdvance: () => onAdvance?.(),
            listen: handler => {
                screen?.addEventListener('click', handler);
                document.addEventListener('keydown', handler);
                return () => {
                    screen?.removeEventListener('click', handler);
                    document.removeEventListener('keydown', handler);
                };
            }
        });
    },
    cancelLaunch() { cancelLaunchTimer(); },
    renderEnding(e = {}) {
        const screen = $('screen-ending');
        const body = $('ending-body');
        const image = e.visual === 'image';
        screen.dataset.visual = image ? 'image' : 'terminal';
        if (e.type) screen.dataset.result = e.type;
        if (!body) return;
        body.replaceChildren();
        if (image) {
            const img = document.createElement('img');
            img.id = 'ending-image';
            body.append(img);
            if (!setImage(img, 'endings', e.type)) showAltFallback(img, e.text ?? '');
            return;
        }
        const title = document.createElement('h2');
        title.id = 'ending-title';
        title.textContent = e.title ?? '';
        const text = document.createElement('p');
        text.id = 'ending-text';
        text.textContent = e.text ?? '';
        body.append(title, text);
    },
    // Restart: empties the ending and clears every stage image.
    resetEnding() {
        const body = $('ending-body');
        if (body) body.replaceChildren();
        const screen = $('screen-ending');
        if (screen) { screen.dataset.visual = 'terminal'; delete screen.dataset.result; }
        STAGE_IMAGE_IDS.forEach(id => clearImage($(id)));
    },

    setNextEnabled(on) { $('btn-next-page').disabled = !on; },
    setHint(t) { $('minigame-hint').textContent = t; },

    toast(msg) {
        const el = $('toast');
        el.textContent = msg; el.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
    }
};
