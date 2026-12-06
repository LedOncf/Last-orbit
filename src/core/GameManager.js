import { GameState } from './GameState.js';
import { ResourceManager } from '../systems/ResourceManager.js';
import { CrewManager } from '../systems/CrewManager.js';
import { EventManager } from '../systems/EventManager.js';
import { CrewMember } from '../models/CrewMember.js';
import { crewData } from '../data/crewData.js';
import { shipsData } from '../data/shipsData.js';
import { artifactsData } from '../data/artifactsData.js';
import { initialResources } from '../data/initialResources.js';
import { minigamesData } from '../data/minigamesData.js';
import { eventsData, MAGNETIC_STORM_ID } from '../data/eventsData.js';
import { catastropheData, CATASTROPHE_ALERT_TEXT } from '../data/catastropheData.js';
import { endingsData } from '../data/endingsData.js';
import { SCIENCE_THRESHOLDS } from '../utils/constants.js';

export class GameManager {
    constructor() { this.reset(); }

    reset() {
        this.state = new GameState();
        this.resources = new ResourceManager(this.state);
        this.crew = new CrewManager(this.state);
        this.events = new EventManager(this.state, this.resources);
        this._drawnDay = 0; // day whose Daily_Event was already drawn
        this._stageStart = null; // resources snapshot at the start of the current day stage (after the passive)
        this._passiveDay = 0; // day whose ship passive was already applied
        this._dayStart = { startChanges: {}, startResources: null }; // Day_Start_Changes of the current day
    }

    startGame(loadout) {
        if (this.state.status !== 'preparation') return false;
        const ship = shipsData[loadout?.ship?.id];
        const artifact = artifactsData[loadout?.artifact?.id];
        const crewIds = (loadout?.crew ?? []).map(member => member?.id);
        if (!ship || !artifact) return false;
        if (crewIds.length !== ship.crewCapacity || new Set(crewIds).size !== crewIds.length) return false;
        if (!crewIds.every(id => crewData.some(c => c.id === id))) return false;
        if (ship.defaultCrew && !crewIds.includes(ship.defaultCrew)) return false;
        this.state.ship = ship.id;
        this.state.artifact = artifact.id;
        this.state.selectedCrew = crewIds;
        // Travel and extraction costs are applied as Stage_Changes when the catastrophe stage begins.
        this.state.resources = { ...initialResources };
        crewIds.forEach(id => this.crew.addCrewMember(new CrewMember(crewData.find(c => c.id === id))));
        this.state.phase = null;
        this.state.status = 'active';
        this.state.addHistory('The expedition has begun.');
        return true;
    }
    // ── Effects (pre-survival minigame rewards) ──
    applyEffect(effect = {}, target = 'all') {
        for (const [k, v] of Object.entries(effect.resources ?? {})) this.resources.modifyResource(k, v);
        if (effect.crew) {
            const members = target === 'weakest' ? [this.crew.getWeakest()].filter(Boolean) : this.crew.getAlive();
            members.forEach(m => {
                if (effect.crew.health) m.modifyHealth(effect.crew.health);
                if (effect.crew.mentalHealth) m.modifyMentalHealth(effect.crew.mentalHealth);
            });
        }
    }
    applyMinigameReward(page, ratio) {
        const def = minigamesData[page];
        const scale = obj => Object.fromEntries(Object.entries(obj ?? {}).map(([k, v]) => [k, Math.round(v * ratio)]));
        this.applyEffect({ resources: scale(def.reward.resources), crew: scale(def.reward.crew) });
        this.state.addHistory(`Minigame ${page}: ${Math.round(ratio * 100)}%`);
        return `${def.title}: ${Math.round(ratio * 100)}%`;
    }
    // ── Survival flow (no DOM; every failure is a { ok: false, error } result) ──
    _ending() { return { ok: true, screen: 'ending', ending: this.state.endingType }; }

    // Applies the ship passive (Talos-IA: +1 science). Callers decide the timing.
    _applyShipPassive() {
        const bonus = shipsData[this.state.ship]?.dailyScience ?? 0;
        if (bonus) this.resources.modifyResource('science', bonus);
    }

    _snapshot() { return { ...this.state.resources }; }

    // Signed net change per resource since `before`; zero entries are omitted.
    _changesSince(before) {
        const changes = {};
        for (const [k, v] of Object.entries(this.state.resources)) {
            const d = v - (before[k] ?? 0);
            if (d !== 0) changes[k] = d;
        }
        return changes;
    }

    _withStage(result, before) {
        return { ...result, resources: this._snapshot(), changes: this._changesSince(before) };
    }

    beginCatastrophe() {
        const s = this.state;
        if (s.status !== 'active' || s.phase !== null) return { ok: false, error: 'invalid-phase' };
        const ship = shipsData[s.ship], artifact = artifactsData[s.artifact];
        const entry = catastropheData[s.artifact];
        const damage = entry?.damage?.[s.ship];
        if (!ship || !artifact || !entry || !damage) return { ok: false, error: 'invalid-loadout' };
        const values = [ship.travelEnergyCost, artifact.extractionEnergyCost, artifact.scienceGain, damage.integrity, damage.lifeSupport];
        if (!values.every(Number.isInteger)) return { ok: false, error: 'invalid-stage-data' };
        const before = this._snapshot();
        const steps = [
            ['energy', -ship.travelEnergyCost], ['energy', -artifact.extractionEnergyCost], ['science', artifact.scienceGain],
            ['integrity', -damage.integrity], ['lifeSupport', -damage.lifeSupport]
        ];
        for (const [resource, amount] of steps) {
            this.resources.modifyResource(resource, amount);
            if (this._checkDefeat()) {
                s.addHistory(`Catastrophe: ${entry.scenarioText}`);
                return this._withStage(this._ending(), before);
            }
        }
        s.addHistory(`Catastrophe: ${entry.scenarioText}`);
        s.phase = 'day';
        s.day = 1;
        this._drawnDay = 0;
        return this._withStage({ ok: true, screen: 'catastrophe', alertText: CATASTROPHE_ALERT_TEXT, scenarioText: entry.scenarioText, damage: { ...damage } }, before);
    }

    beginDay(randomValue) {
        const s = this.state;
        if (s.status !== 'active' || s.phase !== 'day' || this._drawnDay === s.day) return { ok: false, error: 'invalid-phase' };
        // Part 1: Day_Start_Changes (ship passive), at most once per Day, before the draw.
        const startBefore = this._snapshot();
        const prevPassiveDay = this._passiveDay;
        const passiveApplied = prevPassiveDay !== s.day;
        if (passiveApplied) { this._passiveDay = s.day; this._applyShipPassive(); }
        const startChanges = this._changesSince(startBefore);
        if (this._checkDefeat()) {
            return { ...this._ending(), startChanges, startResources: this._snapshot(), resources: this._snapshot(), changes: {} };
        }
        const startResources = this._snapshot();
        // Part 2: draw. The stage snapshot is taken after the passive.
        const before = startResources;
        const drawn = randomValue === undefined
            ? this.events.drawDailyEvent(s.day)
            : this.events.drawDailyEvent(s.day, randomValue);
        if (!drawn.ok) { // invalid call: undo the passive so the state is unchanged
            s.resources = { ...startBefore };
            this._passiveDay = prevPassiveDay;
            return drawn;
        }
        this._drawnDay = s.day;
        this._stageStart = before;
        this._dayStart = { startChanges, startResources };
        const withStart = result => ({ ...this._withStage(result, before), startChanges: { ...startChanges }, startResources: { ...startResources } });
        // Part 3: event resolution.
        const def = eventsData[drawn.eventId];
        if (drawn.eventId === MAGNETIC_STORM_ID) {
            s.phase = 'dilemma';
            return withStart({ ok: true, screen: 'dilemma', day: s.day, eventId: drawn.eventId, introText: def.introText, options: Object.keys(def.options) });
        }
        const result = this.events.resolveEvent(drawn.eventId);
        const base = { day: s.day, eventId: drawn.eventId, introText: def.introText };
        if (result.pending) {
            s.phase = 'resolution-pending';
            return withStart({ ok: true, screen: 'resolution-pending', pending: true, ...base });
        }
        if (this._checkDefeat()) return withStart(this._ending());
        return withStart({ ok: true, screen: 'day', pending: false, text: result.text, delta: result.delta, ...base });
    }
    submitResolutionInput(input) {
        const s = this.state;
        if (s.status !== 'active' || s.phase !== 'resolution-pending') return { ok: false, error: 'invalid-phase' };
        const result = this.events.submitResolutionInput(input);
        if (!result.ok) return result;
        const before = this._stageStart ?? this._snapshot();
        s.phase = 'day';
        const start = { startChanges: { ...this._dayStart.startChanges }, startResources: this._dayStart.startResources ? { ...this._dayStart.startResources } : null };
        if (this._checkDefeat()) return { ...this._withStage(this._ending(), before), ...start };
        return { ...this._withStage({ ok: true, screen: 'day', pending: false, day: s.day, eventId: result.eventId, text: result.text, delta: result.delta }, before), ...start };
    }
    resolveFinalDilemma(option) {
        const s = this.state;
        if (s.status !== 'active' || s.phase !== 'dilemma') return { ok: false, error: 'invalid-phase' };
        const before = this._snapshot();
        const result = this.events.resolveFinalDilemma(option);
        if (!result.ok) return result;
        s.phase = 'day';
        if (this._checkDefeat()) return this._withStage({ ...this._ending(), text: result.text, delta: result.delta }, before);
        const ended = this.endDay();
        return ended.ok ? this._withStage({ ...ended, text: result.text, delta: result.delta }, before) : ended;
    }

    endDay() {
        const s = this.state;
        if (s.status !== 'active' || s.phase !== 'day' || this._drawnDay !== s.day) return { ok: false, error: 'invalid-phase' };
        this.resources.consumeDailyConsumption();
        if (this._checkDefeat()) return { ...this._ending(), resources: this._snapshot() };
        if (s.day < s.maxDays) {
            s.day++;
            return { ok: true, screen: 'day', day: s.day, resources: this._snapshot() };
        }
        return { ...this._determineEnding(), resources: this._snapshot() };
    }

    // Terminal on any depleted critical resource or a dead crew.
    _checkDefeat() {
        if (!this.resources.checkCriticalResources() && !this.crew.isCrewDead()) return false;
        this.state.status = 'defeat';
        this.state.phase = 'ending';
        this.state.endingType = 'defeat';
        return true;
    }

    _determineEnding() {
        const science = Math.max(0, this.state.resources.science);
        this.state.endingType = science >= SCIENCE_THRESHOLDS.historic ? 'historicDiscovery'
            : science >= SCIENCE_THRESHOLDS.success ? 'scientificSuccess' : 'professionalFailure';
        this.state.status = 'evaluation';
        this.state.phase = 'ending';
        return this._ending();
    }

    getEnding() {
        const type = this.state.endingType;
        if (!type || !endingsData[type]) return null;
        return { type, ...endingsData[type] };
    }
    getState() { return this.state; }
}
