import test from 'node:test';
import assert from 'node:assert/strict';
import { SHIPS, ARTIFACTS, mulberry32, pick, seeds, validRosters, buildGame } from './helpers/helpers.mjs';

// Feature: survival-narrative-core, Property 11: Resolution_Input outcomes match the event definition exactly
// **Validates: Requirements 6.4, 6.5, 6.6, 6.7, 6.8, 6.9, 12.8**

// Day 1 candidate order is the full Event_Pool in this order (see EventManager.getCandidatesForDay).
const ORDER = ['quietDay', 'cabinStress', 'radiationLeak', 'fuelLeak', 'signalLoss'];
const randomFor = (eventId) => (ORDER.indexOf(eventId) + 0.5) / ORDER.length;

const MITIGATOR = { radiationLeak: 'jan', fuelLeak: 'najo', signalLoss: 'danko' };

// Expected outcomes written explicitly from Requirement 6 (deltas are resource changes).
const EXPECTED = {
    radiationLeak: {
        success: { delta: {}, text: 'You did it—the crew member has stabilized.' },
        failure: { delta: { lifeSupport: -2 }, text: 'The incorrect dosage failed to improve their condition; they will remain isolated from the rest.' }
    },
    fuelLeak: {
        success: { delta: { energy: -1 }, text: 'Excellent, you recovered half of the fuel from the tank.' },
        failure: { delta: { energy: -2 }, text: "You couldn't complete the connection in time; we'll have to make do with the remaining tank." }
    },
    signalLoss: {
        success: { delta: {}, text: 'Excellent, we are back on radar.' },
        failure: { delta: { energy: -2 }, text: "Let's launch a micro-probe so ground control can track us again." }
    }
};
const KEYS = ['energy', 'lifeSupport', 'integrity', 'science'];

// Returns a case where the mitigating crew member is not effective, or null.
function pendingCase(rng) {
    const eventId = pick(rng, Object.keys(MITIGATOR));
    const shipId = pick(rng, SHIPS);
    const rosters = validRosters(shipId).filter(r => {
        const aboard = r.includes(MITIGATOR[eventId]);
        return !aboard || (eventId === 'signalLoss' && shipId === 'talos');
    });
    if (rosters.length === 0) return null;
    return { eventId, shipId, roster: pick(rng, rosters), artifactId: pick(rng, ARTIFACTS), input: pick(rng, ['success', 'failure']) };
}

function runCase(c, rng) {
    const { eventId, shipId, roster, artifactId, input } = c;
    const ctx = `${shipId}/${artifactId}/${roster.join('+')}/${eventId}/${input}`;
    const g = buildGame(shipId, artifactId, roster);
    assert.equal(g.started, true, ctx);
    const cat = g.beginCatastrophe();
    assert.equal(cat.ok, true, ctx);
    if (cat.screen === 'ending') return false; // defeat from the catastrophe alone
    const day = g.beginDay(randomFor(eventId));
    assert.equal(day.ok, true, ctx);
    assert.equal(day.pending, true, ctx);
    assert.equal(g.game.state.pendingEvent, eventId, ctx);

    // Random starting resources (0..9), set through the state fixture while the event is pending.
    const start = {};
    for (const k of KEYS) start[k] = Math.floor(rng() * 10);
    Object.assign(g.game.state.resources, start);
    const historyBefore = g.game.state.history.length;

    const exp = EXPECTED[eventId][input];
    const res = g.submitResolutionInput(input);
    assert.equal(res.ok, true, ctx);
    assert.equal(g.game.state.pendingEvent, null, ctx);

    // Exact clamped resource result.
    const after = g.game.state.resources;
    for (const k of KEYS) {
        assert.equal(after[k], Math.max(0, start[k] + (exp.delta[k] ?? 0)), `${ctx} ${k}`);
    }

    // Exactly one history entry carrying the exact text.
    const history = g.game.state.history;
    assert.equal(history.length, historyBefore + 1, ctx);
    assert.ok(history[history.length - 1].endsWith(exp.text), ctx);

    const defeated = KEYS.some(k => ['energy', 'lifeSupport', 'integrity'].includes(k) && after[k] === 0)
        || g.game.state.status === 'defeat';
    if (g.game.state.status === 'active') {
        assert.equal(res.screen, 'day', ctx);
        assert.equal(res.text, exp.text, ctx);
        assert.equal(res.eventId, eventId, ctx);
    } else {
        assert.equal(g.game.state.status, 'defeat', ctx);
        assert.ok(defeated, ctx);
    }

    // A second input is rejected without any change.
    const snapshot = JSON.stringify({ r: after, h: history, p: g.game.state.pendingEvent, s: g.game.state.status, ph: g.game.state.phase });
    for (const again of ['success', 'failure']) {
        const second = g.submitResolutionInput(again);
        assert.equal(second.ok, false, ctx);
    }
    const snapshotAfter = JSON.stringify({ r: g.game.state.resources, h: g.game.state.history, p: g.game.state.pendingEvent, s: g.game.state.status, ph: g.game.state.phase });
    assert.equal(snapshotAfter, snapshot, ctx);
    return true;
}

test('Property 11: seeded random pending events and inputs (200 cases)', () => {
    let ran = 0;
    for (const seed of seeds(400)) {
        if (ran >= 200) break;
        const rng = mulberry32(seed);
        const c = pendingCase(rng);
        if (!c) continue;
        if (runCase(c, rng)) ran++;
    }
    assert.ok(ran >= 200, `only ${ran} cases ran`);
});

test('Property 11: Loss of Signal on Talos-IA with Danko aboard still needs input', () => {
    const roster = validRosters('talos').find(r => r.includes('danko'));
    assert.ok(roster);
    for (const input of ['success', 'failure']) {
        runCase({ eventId: 'signalLoss', shipId: 'talos', roster, artifactId: ARTIFACTS[0], input }, mulberry32(7));
    }
});

test('Property 11: invalid input values are rejected and the event stays pending', () => {
    const shipId = SHIPS.find(s => validRosters(s).some(r => !r.includes('jan')));
    const roster = validRosters(shipId).find(r => !r.includes('jan'));
    const g = buildGame(shipId, ARTIFACTS[0], roster);
    g.beginCatastrophe();
    g.beginDay(randomFor('radiationLeak'));
    const before = JSON.stringify(g.game.state.resources);
    for (const bad of ['maybe', undefined, null, 1]) {
        assert.equal(g.submitResolutionInput(bad).ok, false);
    }
    assert.equal(JSON.stringify(g.game.state.resources), before);
    assert.equal(g.game.state.pendingEvent, 'radiationLeak');
});
