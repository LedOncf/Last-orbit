import { eventsData, EVENT_POOL_IDS, MAGNETIC_STORM_ID } from '../data/eventsData.js';

const CREW_IDS = ['danko', 'candy', 'jan', 'najo'];
const TALOS_SHIP_ID = 'talos';

// Selects and resolves survival events. No DOM access; every failure is a { ok: false, error } result.
export class EventManager {
    constructor(state, resources, randomSource = Math.random) {
        this.state = state;
        this.resources = resources;
        this.random = randomSource;
        this.crewDataUnavailable = false; // set by crewAboard() when the crew list cannot be read
    }

    // index = floor(r * count); r must be a number in [0, 1).
    pickCandidate(candidates, r) {
        if (typeof r !== 'number' || !Number.isFinite(r) || r < 0 || r >= 1) return { ok: false, error: 'invalid-random-value' };
        if (!Array.isArray(candidates) || candidates.length === 0) return { ok: false, error: 'event-pool-exhausted' };
        return { ok: true, id: candidates[Math.floor(r * candidates.length)] };
    }

    // Ordered candidate ids for a day, or null for an invalid day.
    getCandidatesForDay(day) {
        if (day !== 1 && day !== 2 && day !== 3) return null;
        const unused = EVENT_POOL_IDS.filter(id => !this.state.usedEventIds.includes(id));
        return day === 3 ? [...unused, MAGNETIC_STORM_ID] : unused;
    }

    // Draws (does not resolve) the Daily_Event. Uses the injected random source when r is omitted.
    drawDailyEvent(day, r = this.random()) {
        const candidates = this.getCandidatesForDay(day);
        if (candidates === null) return { ok: false, error: 'invalid-day' };
        const picked = this.pickCandidate(candidates, r);
        if (!picked.ok) return picked;
        if (picked.id === MAGNETIC_STORM_ID) this.state.stormDrawn = true;
        else this.state.usedEventIds.push(picked.id);
        return { ok: true, eventId: picked.id };
    }

    // Which crew ids are aboard. An unreadable crew list means nobody is aboard.
    crewAboard() {
        this.crewDataUnavailable = false;
        try {
            if (!Array.isArray(this.state.crew)) throw new Error('crew list unavailable');
            return Object.fromEntries(CREW_IDS.map(id => [id, this.state.crew.some(
                m => m.id === id && (typeof m.isAlive !== 'function' || m.isAlive()))]));
        } catch {
            this.crewDataUnavailable = true;
            return Object.fromEntries(CREW_IDS.map(id => [id, false]));
        }
    }

    // Automatic or stand-in resolution. Returns { pending: true } when a Resolution_Input is required.
    resolveEvent(eventId) {
        const def = eventsData[eventId];
        if (!def || def.isStorm) return { ok: false, error: 'invalid-event' };
        const aboard = this.crewAboard();
        const crewError = this.crewDataUnavailable;
        let result;
        if (def.needsResolutionInput) {
            const mitigated = def.mitigatingCrew === 'danko'
                ? aboard.danko && this.state.ship !== TALOS_SHIP_ID
                : aboard[def.mitigatingCrew];
            if (!mitigated) {
                this.state.pendingEvent = eventId; // no resource change until the input arrives
                return { ok: true, pending: true, eventId, crewDataUnavailable: crewError };
            }
            result = this._applyOutcome(def.resolveAuto(), def.title);
        } else {
            result = this._applyOutcome(def.resolve(aboard), def.title);
        }
        return { ...result, eventId, crewDataUnavailable: crewError };
    }

    // The single entry point a future minigame uses instead of the stand-in buttons.
    submitResolutionInput(result) {
        const eventId = this.state.pendingEvent;
        const def = eventId ? eventsData[eventId] : null;
        if (!def || (result !== 'success' && result !== 'failure')) return { ok: false, error: 'no-pending-event' };
        this.state.pendingEvent = null;
        return { ...this._applyOutcome(def.resolveInput[result], def.title), eventId };
    }

    resolveFinalDilemma(option) {
        const options = eventsData[MAGNETIC_STORM_ID].options;
        if (typeof option !== 'string' || !Object.prototype.hasOwnProperty.call(options, option)) {
            return { ok: false, error: 'invalid-dilemma-option' };
        }
        return this._applyOutcome(options[option], eventsData[MAGNETIC_STORM_ID].title);
    }

    _applyOutcome({ delta, text }, title) {
        for (const [k, v] of Object.entries(delta)) this.resources.modifyResource(k, v);
        this.state.addHistory(`${title}: ${text}`);
        return { ok: true, pending: false, text, delta };
    }
}
