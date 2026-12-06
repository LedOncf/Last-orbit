import test from 'node:test';
import assert from 'node:assert/strict';
import { SHIPS, ARTIFACTS, mulberry32, pick, seeds, validRosters, buildGame } from './helpers/helpers.mjs';
import { shipsData } from '../src/data/shipsData.js';
import { artifactsData } from '../src/data/artifactsData.js';
import { catastropheData } from '../src/data/catastropheData.js';



// Feature: survival-narrative-core, Property 14: Invalid or out-of-sequence flow calls never mutate state
// **Validates: Requirements 4.8, 4.9, 4.10, 10.11**

const snapshot = (g) => {
    const s = g.game.state;
    return JSON.stringify({
        status: s.status, day: s.day, phase: s.phase, resources: s.resources,
        usedEventIds: s.usedEventIds, stormDrawn: s.stormDrawn, pendingEvent: s.pendingEvent,
        endingType: s.endingType, crew: s.crew.map(m => [m.id, m.health]), history: s.history.length
    });
};

const BAD_RANDOM = [-0.1, 1, 1.5, NaN, Infinity, -Infinity, '0.5', null, {}, [], true];
const BAD_INPUT = [undefined, null, '', 'Success', 'SUCCESS', 'fail', 0, 1, true, {}, [], 'success ', 'playItSafe'];
const BAD_OPTION = [undefined, null, '', 'PlayItSafe', 'toString', '__proto__', 'constructor', 'hasOwnProperty', 0, {}, [], 'success'];
const BAD_DAY = [0, 4, -1, 1.5, NaN, '1', null, undefined, {}, Infinity];

// Calls fn and asserts it neither throws nor mutates state, and returns { ok: false, error }.
function expectRejected(g, label, fn) {
    const before = snapshot(g);
    let res;
    try { res = fn(); } catch (e) { assert.fail(`${label} threw: ${e && e.message}`); }
    assert.equal(res.ok, false, `${label}: expected ok:false`);
    assert.equal(typeof res.error, 'string', `${label}: expected error string`);
    assert.ok(res.error.length > 0, label);
    assert.equal(snapshot(g), before, `${label}: state mutated`);
}

// Invalid calls available at the current point of the flow.
function probe(g, rng, tracker) {
    const { phase, status } = g.game.state;
    const em = g.game.events;
    const calls = [];
    const inPlay = status === 'active';
    const drawn = tracker.drawn;
    // Direct EventManager calls that are always invalid.
    for (const d of BAD_DAY) calls.push([`drawDailyEvent(day=${String(d)})`, () => em.drawDailyEvent(d, 0.5)]);
    for (const r of BAD_RANDOM) calls.push([`drawDailyEvent(r=${String(r)})`, () => em.drawDailyEvent(g.game.state.day, r)]);
    for (const o of BAD_OPTION) calls.push([`events.resolveFinalDilemma(${String(o)})`, () => em.resolveFinalDilemma(o)]);
    if (g.game.state.pendingEvent === null) {
        for (const i of ['success', 'failure', ...BAD_INPUT]) calls.push([`events.submitResolutionInput(${String(i)}) no pending`, () => em.submitResolutionInput(i)]);
    } else {
        for (const i of BAD_INPUT) calls.push([`events.submitResolutionInput(${String(i)}) bad value`, () => em.submitResolutionInput(i)]);
    }
    // GameManager calls by phase.
    if (!inPlay || phase !== null) calls.push(['beginCatastrophe out of phase', () => g.beginCatastrophe()]);
    if (!inPlay || phase !== 'day' || drawn) {
        calls.push(['beginDay out of phase', () => g.beginDay(rng())]);
        calls.push(['beginDay out of phase (default random)', () => g.game.beginDay()]);
    }
    if (inPlay && phase === 'day' && !drawn) {
        calls.push(['endDay before event resolved', () => g.endDay()]);
    }
    if (!inPlay || phase !== 'day' || !drawn) calls.push(['endDay out of phase', () => g.endDay()]);
    if (!inPlay || phase !== 'resolution-pending') {
        calls.push(['submitResolutionInput no pending', () => g.submitResolutionInput('success')]);
        calls.push(['submitResolutionInput no pending (failure)', () => g.submitResolutionInput('failure')]);
    } else {
        for (const i of BAD_INPUT) calls.push([`submitResolutionInput(${String(i)}) invalid`, () => g.submitResolutionInput(i)]);
    }
    if (!inPlay || phase !== 'dilemma') {
        calls.push(['resolveFinalDilemma outside dilemma', () => g.resolveFinalDilemma('playItSafe')]);
        calls.push(['resolveFinalDilemma outside dilemma (riskIt)', () => g.resolveFinalDilemma('riskIt')]);
    } else {
        for (const o of BAD_OPTION) calls.push([`resolveFinalDilemma(${String(o)}) invalid`, () => g.resolveFinalDilemma(o)]);
    }
    if (inPlay && phase === 'day') {
        for (const r of BAD_RANDOM) {
            if (!drawn) calls.push([`beginDay(bad random ${String(r)})`, () => g.beginDay(r)]);
        }
    }
    // Run a random subset (at least 8) of the applicable invalid calls.
    const n = Math.min(calls.length, 8 + Math.floor(rng() * 8));
    for (let i = 0; i < n; i++) {
        const [label, fn] = pick(rng, calls);
        expectRejected(g, label, fn);
    }
    return n;
}

// Advances the flow by one valid step; returns false when the run has ended.
function advance(g, rng, tracker) {
    const s = g.game.state;
    if (s.status !== 'active') return false;
    let res;
    if (s.phase === null) res = g.beginCatastrophe();
    else if (s.phase === 'day' && !tracker.drawn) {
        res = g.beginDay(rng());
        if (res.ok) tracker.drawn = true;
    } else if (s.phase === 'day') {
        res = g.endDay();
        if (res.ok && res.screen === 'day') tracker.drawn = false;
    } else if (s.phase === 'resolution-pending') res = g.submitResolutionInput(pick(rng, ['success', 'failure']));
    else if (s.phase === 'dilemma') {
        res = g.resolveFinalDilemma(pick(rng, ['playItSafe', 'riskIt']));
        if (res.ok && res.screen === 'day') tracker.drawn = false;
    } else return false;
    assert.equal(res.ok, true, `valid step failed in phase ${s.phase}`);
    return true;
}

test('Property 14: invalid or out-of-sequence calls never mutate state (250 seeded runs)', () => {
    let probes = 0;
    for (const seed of seeds(250)) {
        const rng = mulberry32(seed);
        const shipId = pick(rng, SHIPS);
        const roster = pick(rng, validRosters(shipId));
        const artifactId = pick(rng, ARTIFACTS);
        const g = buildGame(shipId, artifactId, roster);
        assert.equal(g.started, true);
        const tracker = { drawn: false };
        probes += probe(g, rng, tracker);
        // Walk the flow, probing invalid calls at every reachable point, including terminal states.
        for (let step = 0; step < 20; step++) {
            if (!advance(g, rng, tracker)) break;
            probes += probe(g, rng, tracker);
        }
        probes += probe(g, rng, tracker);
    }
    assert.ok(probes >= 200);
});

test('Property 14: explicit out-of-sequence scenarios', () => {
    const roster = validRosters('talos')[0];
    const g = buildGame('talos', ARTIFACTS[0], roster);
    expectRejected(g, 'beginDay before beginCatastrophe', () => g.beginDay(0.1));
    expectRejected(g, 'endDay before beginCatastrophe', () => g.endDay());
    assert.equal(g.beginCatastrophe().ok, true);
    expectRejected(g, 'beginCatastrophe twice', () => g.beginCatastrophe());
    expectRejected(g, 'endDay before the event is resolved', () => g.endDay());
    expectRejected(g, 'submitResolutionInput with no pending event', () => g.submitResolutionInput('success'));
    expectRejected(g, 'resolveFinalDilemma outside the dilemma', () => g.resolveFinalDilemma('riskIt'));
    // Signal Loss is not mitigated on Talos-IA (Day 1 order: quietDay, cabinStress, radiationLeak, fuelLeak, signalLoss).
    const res = g.beginDay(0.9);
    assert.equal(res.ok, true);
    expectRejected(g, 'beginDay twice in one day', () => g.beginDay(0.1));
    if (res.pending) {
        expectRejected(g, 'endDay while pending', () => g.endDay());
        for (const bad of BAD_INPUT) expectRejected(g, `invalid input ${String(bad)}`, () => g.submitResolutionInput(bad));
        assert.equal(g.submitResolutionInput('success').ok, true);
        expectRejected(g, 'submitResolutionInput twice', () => g.submitResolutionInput('success'));
    }
});

// Requirement 13.10: missing or non-integer stage data is rejected before any change.
test('Property 14: invalid-stage-data is returned without mutating state (200 seeded cases)', () => {
    const BAD_VALUES = [undefined, null, NaN, Infinity, 1.5, '2', {}, [], true];
    for (const seed of seeds(200)) {
        const rng = mulberry32(seed);
        const shipId = pick(rng, SHIPS);
        const artifactId = pick(rng, ARTIFACTS);
        const g = buildGame(shipId, artifactId, pick(rng, validRosters(shipId)));
        assert.equal(g.started, true);
        const targets = [
            [shipsData[shipId], 'travelEnergyCost'],
            [artifactsData[artifactId], 'extractionEnergyCost'],
            [artifactsData[artifactId], 'scienceGain'],
            [catastropheData[artifactId].damage[shipId], 'integrity'],
            [catastropheData[artifactId].damage[shipId], 'lifeSupport']
        ];
        const [obj, key] = pick(rng, targets);
        const original = obj[key];
        obj[key] = pick(rng, BAD_VALUES);
        try {
            expectRejected(g, `beginCatastrophe with bad ${key}`, () => g.beginCatastrophe());
            assert.equal(g.beginCatastrophe().error, 'invalid-stage-data');
            assert.deepEqual(g.game.state.resources, { energy: 10, lifeSupport: 10, integrity: 10, science: 0 });
        } finally {
            obj[key] = original;
        }
        assert.equal(g.beginCatastrophe().ok, true, 'valid data works again after restore');
    }
});

// Requirement 2.3, 10.11: an invalid random value on Talos-IA must roll the start-of-day passive back.
test('Property 14: beginDay with an invalid random value on Talos-IA leaves science and _passiveDay unchanged', () => {
    for (const seed of seeds(100)) {
        const rng = mulberry32(seed);
        const g = buildGame('talos', pick(rng, ARTIFACTS), pick(rng, validRosters('talos')));
        assert.equal(g.beginCatastrophe().ok, true);
        if (g.game.getState().status !== 'active') continue;
        const scienceBefore = g.game.getState().resources.science;
        const passiveDayBefore = g.game._passiveDay;
        for (const bad of BAD_RANDOM) {
            expectRejected(g, `Talos beginDay(${String(bad)})`, () => g.beginDay(bad));
            assert.equal(g.game.getState().resources.science, scienceBefore, `seed ${seed}: science changed`);
            assert.equal(g.game._passiveDay, passiveDayBefore, `seed ${seed}: _passiveDay changed`);
        }
        // A later valid call still gets its passive exactly once.
        const ok = g.beginDay(0.1);
        assert.equal(ok.ok, true);
        assert.deepEqual(ok.startChanges, { science: 1 });
    }
});
