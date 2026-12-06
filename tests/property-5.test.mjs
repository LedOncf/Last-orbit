import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GameState } from '../src/core/GameState.js';
import { ResourceManager } from '../src/systems/ResourceManager.js';
import { SHIPS, ARTIFACTS, mulberry32, pick, seeds, validRosters, buildGame } from './helpers/helpers.mjs';

const CRITICAL = ['energy', 'lifeSupport', 'integrity'];

function assertInvariant(resources, context) {
    for (const r of CRITICAL) {
        assert.ok(Number.isFinite(resources[r]) && resources[r] >= 0 && resources[r] <= 10,
            `${context}: ${r} out of range (${resources[r]})`);
    }
    assert.ok(resources.science >= 0 && !Number.isNaN(resources.science), `${context}: science below 0 (${resources.science})`);
}

// Large mixed-sign delta: magnitudes from 0 up to ~1e6, sometimes fractional.
function randomDelta(rng) {
    const mag = Math.floor(rng() * 1e6) * (rng() < 0.3 ? 1 : 0.00001 * 1e5) + (rng() < 0.5 ? rng() * 20 : 0);
    return (rng() < 0.5 ? -1 : 1) * mag;
}

// Feature: survival-narrative-core, Property 5: Critical resources stay within 0 and 10 after any change
// **Validates: Requirements 1.5, 2.9, 3.6**
test('Property 5: modifyResource keeps critical resources in [0, 10] and science >= 0 (unbounded above)', () => {
    for (const seed of seeds(250)) {
        const rng = mulberry32(seed);
        const state = new GameState();
        state.resources = { energy: Math.floor(rng() * 11), lifeSupport: Math.floor(rng() * 11), integrity: Math.floor(rng() * 11), science: Math.floor(rng() * 20) };
        const rm = new ResourceManager(state);
        let sciencePeak = state.resources.science;
        for (let i = 0; i < 30; i++) {
            const res = pick(rng, [...CRITICAL, 'science']);
            const amount = randomDelta(rng);
            const before = state.resources[res];
            assert.equal(rm.modifyResource(res, amount), true);
            assertInvariant(state.resources, `seed ${seed} step ${i} (${res} ${amount})`);
            if (res === 'science') {
                // No upper bound: the value is exactly max(0, before + amount).
                assert.equal(state.resources.science, Math.max(0, before + amount));
                sciencePeak = Math.max(sciencePeak, state.resources.science);
            }
        }
        // Non-finite amounts are rejected and change nothing.
        const snapshot = { ...state.resources };
        for (const bad of [NaN, Infinity, -Infinity, undefined, 'x']) {
            assert.equal(rm.modifyResource('energy', bad), false);
        }
        assert.deepEqual(state.resources, snapshot);
    }
});

test('Property 5: science has no upper bound and critical resources saturate at 10', () => {
    const state = new GameState();
    const rm = new ResourceManager(state);
    rm.modifyResource('science', 1e9);
    assert.equal(state.resources.science, 1e9);
    rm.modifyResource('science', -1e12);
    assert.equal(state.resources.science, 0);
    for (const r of CRITICAL) {
        rm.modifyResource(r, 1e9);
        assert.equal(state.resources[r], 10);
        rm.modifyResource(r, -1e9);
        assert.equal(state.resources[r], 0);
    }
});

// Feature: survival-narrative-core, Property 5: Critical resources stay within 0 and 10 after any change
// **Validates: Requirements 1.5, 2.9, 3.6**
test('Property 5: invariant holds after every step of random full matches', () => {
    let played = 0;
    for (const seed of seeds(250)) {
        const rng = mulberry32(seed * 7919);
        const ship = pick(rng, SHIPS);
        const artifact = pick(rng, ARTIFACTS);
        const roster = pick(rng, validRosters(ship));
        const g = buildGame(ship, artifact, roster);
        const ctx = `seed ${seed} ${ship}/${artifact}/${roster.join('+')}`;
        assert.equal(g.started, true, `${ctx}: startGame failed`);
        const res = () => g.game.getState().resources;
        assertInvariant(res(), `${ctx} start`);

        let step = g.beginCatastrophe();
        assertInvariant(res(), `${ctx} catastrophe`);
        let guard = 0;
        while (step.ok && step.screen !== 'ending' && guard++ < 20) {
            const phase = g.game.getState().phase;
            if (step.screen === 'catastrophe' || (step.screen === 'day' && phase === 'day' && step.day !== undefined && step.text === undefined)) {
                step = g.beginDay(rng());
            } else if (step.screen === 'resolution-pending') {
                step = g.submitResolutionInput(rng() < 0.5 ? 'success' : 'failure');
            } else if (step.screen === 'dilemma') {
                step = g.resolveFinalDilemma(rng() < 0.5 ? 'playItSafe' : 'riskIt');
            } else if (step.screen === 'day') {
                step = g.endDay();
            } else {
                assert.fail(`${ctx}: unexpected step ${JSON.stringify(step)}`);
            }
            assert.ok(step.ok, `${ctx}: flow error ${JSON.stringify(step)}`);
            assertInvariant(res(), `${ctx} after ${step.screen}`);
        }
        assert.equal(step.screen, 'ending', `${ctx}: match did not reach an ending`);
        assertInvariant(res(), `${ctx} end`);
        // getEnding() carries no stats: the clamped values are read from the game state.
        assert.equal(g.game.getEnding().stats, undefined);
        const final = g.game.getState().resources;
        for (const v of Object.values(final)) assert.ok(v >= 0);
        for (const r of CRITICAL) assert.ok(final[r] <= 10);
        played++;
    }
    assert.equal(played, 250);
});
