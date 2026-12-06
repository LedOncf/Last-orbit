import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SHIPS, ARTIFACTS, mulberry32, pick, seeds, validRosters, buildGame } from './helpers/helpers.mjs';

// Feature: survival-narrative-core, Property 12: Final Dilemma outcomes match the GDD deltas, with the Risk It defeat edge case
// **Validates: Requirements 7.3, 7.4, 7.5, 7.6, 12.3, 12.4**

const SAFE_TEXT = 'Shutting down transmissions and diverting power to the thrusters.';
const RISK_TEXT = 'Sending a massive burst transmission of all gathered data.';
const POOL = ['quietDay', 'cabinStress', 'radiationLeak', 'fuelLeak', 'signalLoss'];

// Builds a game on Day 3 (before the draw) with random resources and forces the storm draw.
function setupStorm(seed) {
    const rng = mulberry32(seed);
    const shipId = pick(rng, SHIPS);
    const artifactId = pick(rng, ARTIFACTS);
    const roster = pick(rng, validRosters(shipId));
    const g = buildGame(shipId, artifactId, roster);
    assert.equal(g.beginCatastrophe().ok, true);

    const state = g.game.state;
    const before = {
        science: Math.floor(rng() * 13),            // 0..12
        energy: 1 + Math.floor(rng() * 10),         // 1..10
        lifeSupport: 1 + Math.floor(rng() * 10),
        integrity: 1 + Math.floor(rng() * 10)
    };
    state.resources = { ...before };
    // Days 1 and 2 already drew two distinct pool events.
    const pool = [...POOL];
    const used = [];
    for (let i = 0; i < 2; i++) used.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
    state.usedEventIds = used;
    state.day = 3;
    g.game._drawnDay = 2;

    // Random value selecting the storm: it is the last of the ordered Day 3 candidates.
    const candidates = g.game.events.getCandidatesForDay(3);
    const stormIndex = candidates.indexOf('magneticStorm');
    assert.equal(stormIndex, candidates.length - 1);
    const r = (stormIndex + 0.5) / candidates.length;

    const draw = g.beginDay(r);
    assert.equal(draw.ok, true);
    assert.equal(draw.screen, 'dilemma');
    assert.equal(draw.eventId, 'magneticStorm');
    const passive = shipId === 'talos' ? 1 : 0;
    // Talos-IA +1 science is applied at the start of Day 3 (inside beginDay, before the draw), so the dilemma sees it.
    assert.deepEqual(draw.startChanges, passive ? { science: 1 } : {});
    assert.equal(state.resources.science, before.science + passive);
    assert.equal(state.resources.energy, before.energy);
    return { g, state, before, passive };
}

const ending = s => (s >= 10 ? 'historicDiscovery' : s >= 5 ? 'scientificSuccess' : 'professionalFailure');

test('Property 12: Play it Safe applies science -4 (floor 0) and energy +2 (cap 10)', () => {
    for (const seed of seeds(250)) {
        const { g, state, before, passive } = setupStorm(seed);
        const scienceBefore = before.science + passive;
        const res = g.resolveFinalDilemma('playItSafe');
        assert.equal(res.ok, true, `seed ${seed}`);
        assert.equal(res.text, SAFE_TEXT, `seed ${seed}`);
        assert.deepEqual(res.delta, { science: -4, energy: 2 }, `seed ${seed}`);
        assert.equal(state.resources.science, Math.max(0, scienceBefore - 4), `seed ${seed}`);
        assert.equal(state.resources.energy, Math.min(10, before.energy + 2), `seed ${seed}`);
        assert.equal(state.resources.lifeSupport, before.lifeSupport, `seed ${seed}`);
        assert.equal(state.resources.integrity, before.integrity, `seed ${seed}`);
        // Not a defeat: the ending follows from the resulting resources.
        assert.notEqual(state.status, 'defeat', `seed ${seed}`);
        assert.equal(state.status, 'evaluation', `seed ${seed}`);
        assert.equal(state.endingType, ending(state.resources.science), `seed ${seed}`);
        assert.equal(res.screen, 'ending', `seed ${seed}`);
        assert.equal(res.ending, state.endingType, `seed ${seed}`);
    }
});

test('Property 12: Risk It applies science +2 and energy -2; energy <= 2 floors to 0 and is defeat', () => {
    for (const seed of seeds(250)) {
        const { g, state, before, passive } = setupStorm(seed);
        const scienceBefore = before.science + passive;
        const res = g.resolveFinalDilemma('riskIt');
        assert.equal(res.ok, true, `seed ${seed}`);
        assert.equal(res.text, RISK_TEXT, `seed ${seed}`);
        assert.deepEqual(res.delta, { science: 2, energy: -2 }, `seed ${seed}`);
        assert.equal(state.resources.science, scienceBefore + 2, `seed ${seed}`);
        assert.equal(state.resources.lifeSupport, before.lifeSupport, `seed ${seed}`);
        assert.equal(state.resources.integrity, before.integrity, `seed ${seed}`);
        if (before.energy <= 2) {
            assert.equal(state.resources.energy, 0, `seed ${seed}`);
            assert.equal(state.status, 'defeat', `seed ${seed}`);
            assert.equal(state.endingType, 'defeat', `seed ${seed}`);
            assert.equal(res.screen, 'ending', `seed ${seed}`);
            assert.equal(res.ending, 'defeat', `seed ${seed}`);
        } else {
            assert.equal(state.resources.energy, before.energy - 2, `seed ${seed}`);
            assert.equal(state.status, 'evaluation', `seed ${seed}`);
            assert.equal(state.endingType, ending(scienceBefore + 2), `seed ${seed}`);
            assert.equal(res.ending, state.endingType, `seed ${seed}`);
        }
    }
});

test('Property 12: a second Final Dilemma choice is rejected without changing anything', () => {
    for (const seed of seeds(200)) {
        const { g, state } = setupStorm(seed);
        const first = seed % 2 === 0 ? 'playItSafe' : 'riskIt';
        const second = seed % 3 === 0 ? first : (first === 'riskIt' ? 'playItSafe' : 'riskIt');
        assert.equal(g.resolveFinalDilemma(first).ok, true, `seed ${seed}`);
        const snapshot = JSON.stringify({
            resources: state.resources, status: state.status, phase: state.phase,
            ending: state.endingType, day: state.day, history: state.history
        });
        const again = g.resolveFinalDilemma(second);
        assert.equal(again.ok, false, `seed ${seed}`);
        assert.equal(JSON.stringify({
            resources: state.resources, status: state.status, phase: state.phase,
            ending: state.endingType, day: state.day, history: state.history
        }), snapshot, `seed ${seed}`);
    }
});
