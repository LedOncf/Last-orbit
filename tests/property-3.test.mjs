import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mulberry32, pick, seeds, SHIPS, ARTIFACTS, validRosters, buildGame } from './helpers/helpers.mjs';

// Feature: survival-narrative-core, Property 3: Candidate index mapping is exact
// **Validates: Requirements 4.6, 4.9**

const INVALID_VALUES = [NaN, null, undefined, '0.5', '', {}, [], true, -0.1, -0, -Infinity, 1, 1.0000001, 2, Infinity];
// -0 is a valid number in [0, 1) numerically (-0 >= 0), so it is a valid input, not an invalid one.
const INVALID = INVALID_VALUES.filter(v => !Object.is(v, -0));

function newEvents(rng) {
    const ship = pick(rng, SHIPS);
    const artifact = pick(rng, ARTIFACTS);
    const crew = pick(rng, validRosters(ship));
    const { game } = buildGame(ship, artifact, crew);
    return { game, events: game.events };
}

test('valid r in [0,1) picks the candidate at floor(r * n)', () => {
    for (const seed of seeds(200)) {
        const rng = mulberry32(seed);
        const { game, events } = newEvents(rng);
        const n = 1 + Math.floor(rng() * 6);
        const candidates = Array.from({ length: n }, (_, i) => `c${seed}-${i}`);
        const r = rng();
        const before = JSON.stringify({ u: game.state.usedEventIds, s: game.state.stormDrawn });
        const res = events.pickCandidate(candidates, r);
        assert.equal(res.ok, true, `seed ${seed}`);
        assert.equal(res.id, candidates[Math.floor(r * n)], `seed ${seed}, r=${r}, n=${n}`);
        assert.equal(JSON.stringify({ u: game.state.usedEventIds, s: game.state.stormDrawn }), before);
    }
});

test('boundary values map exactly (0, -0, just below 1)', () => {
    const { events } = newEvents(mulberry32(1));
    for (let n = 1; n <= 6; n++) {
        const c = Array.from({ length: n }, (_, i) => i);
        assert.equal(events.pickCandidate(c, 0).id, 0);
        assert.equal(events.pickCandidate(c, -0).id, 0);
        assert.equal(events.pickCandidate(c, 1 - Number.EPSILON).id, Math.floor((1 - Number.EPSILON) * n));
        for (let i = 0; i < n; i++) assert.equal(events.pickCandidate(c, i / n).id, Math.floor((i / n) * n));
    }
});

test('invalid r returns invalid-random-value without mutating state', () => {
    for (const seed of seeds(200)) {
        const rng = mulberry32(seed);
        const { game, events } = newEvents(rng);
        const bad = pick(rng, INVALID);
        const candidates = ['a', 'b', 'c'];
        const before = JSON.stringify({ u: game.state.usedEventIds, s: game.state.stormDrawn, p: game.state.pendingEvent });

        const res = events.pickCandidate(candidates, bad);
        assert.deepEqual(res, { ok: false, error: 'invalid-random-value' }, `seed ${seed}, value ${String(bad)}`);

        // drawDailyEvent(day, undefined) intentionally falls back to the injected random source, so skip undefined there.
        if (bad !== undefined) {
            const day = 1 + Math.floor(rng() * 3);
            const drawn = events.drawDailyEvent(day, bad);
            assert.deepEqual(drawn, { ok: false, error: 'invalid-random-value' }, `seed ${seed}, day ${day}`);
        }

        assert.equal(JSON.stringify({ u: game.state.usedEventIds, s: game.state.stormDrawn, p: game.state.pendingEvent }), before);
    }
});

test('random out-of-range floats are rejected', () => {
    for (const seed of seeds(200)) {
        const rng = mulberry32(seed);
        const { game, events } = newEvents(rng);
        const bad = rng() < 0.5 ? -(rng() + 1e-9) : 1 + rng() * 100;
        const res = events.pickCandidate(['a', 'b'], bad);
        assert.equal(res.error, 'invalid-random-value', `seed ${seed}, r=${bad}`);
        assert.deepEqual(game.state.usedEventIds, []);
        assert.equal(game.state.stormDrawn, false);
    }
});
