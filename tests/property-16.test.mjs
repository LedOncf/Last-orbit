import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SHIPS, ARTIFACTS, mulberry32, pick, seeds, validRosters, buildGame, netChanges } from './helpers/helpers.mjs';

// Feature: survival-narrative-core, Property 16: Stage_Changes equal the net difference of the four resources
// **Validates: Requirements 13.5, 13.6, 13.7, 10.7**

const shipPassive = ship => (ship === 'talos' ? { science: 1 } : {});
const KEYS = ['science', 'energy', 'lifeSupport', 'integrity'];

// Checks `res` carries resources equal to the state and changes equal to the net difference from `before`.
function check(g, res, before, ctx) {
    const state = g.game.getState().resources;
    assert.deepEqual(res.resources, state, `${ctx}: resources`);
    assert.deepEqual(res.changes, netChanges(before, state), `${ctx}: changes`);
    for (const k of KEYS) {
        assert.equal(res.changes[k] === undefined ? 0 : res.changes[k], state[k] - before[k], `${ctx}: ${k}`);
        assert.notEqual(res.changes[k], 0, `${ctx}: zero entry for ${k}`);
    }
}

test('Property 16: Catastrophe, Day and Dilemma stages report the exact net change (250 seeded runs)', () => {
    let stages = 0;
    for (const seed of seeds(250)) {
        const rng = mulberry32(seed);
        const ship = pick(rng, SHIPS);
        const g = buildGame(ship, pick(rng, ARTIFACTS), pick(rng, validRosters(ship)));
        // Randomly lowered resources exercise clamping and defeat inside stages.
        if (rng() < 0.4) for (const k of ['energy', 'lifeSupport', 'integrity']) g.game.state.resources[k] = 1 + Math.floor(rng() * 10);
        const s = g.game.getState();
        let before = { ...s.resources };
        let res = g.beginCatastrophe();
        check(g, res, before, `seed ${seed} catastrophe`); stages++;
        for (let guard = 0; guard < 10 && s.status === 'active'; guard++) {
            const ctx = `seed ${seed} day ${s.day}`;
            const preCall = { ...s.resources };
            res = g.beginDay(rng());
            assert.equal(res.ok, true, ctx);
            // startChanges is measured from the pre-call value; changes from startResources (the passive is excluded).
            assert.deepEqual(res.startChanges, netChanges(preCall, res.startResources), `${ctx}: startChanges`);
            assert.deepEqual(res.startChanges, shipPassive(s.ship), `${ctx}: startChanges equals the passive`);
            check(g, res, res.startResources, `${ctx} beginDay`); stages++;
            // startChanges + changes equals the whole-call difference, per resource.
            const whole = netChanges(preCall, s.resources);
            for (const k of KEYS) {
                assert.equal((res.startChanges[k] ?? 0) + (res.changes[k] ?? 0), whole[k] ?? 0, `${ctx} ${k}: startChanges + changes`);
            }
            const dayStart = res.startResources;
            if (s.status !== 'active') break;
            if (res.screen === 'resolution-pending') {
                res = g.submitResolutionInput(pick(rng, ['success', 'failure']));
                check(g, res, dayStart, `${ctx} resolution`); stages++;
                if (s.status !== 'active') break;
            }
            if (res.screen === 'dilemma') {
                before = { ...s.resources };
                res = g.resolveFinalDilemma(pick(rng, ['playItSafe', 'riskIt']));
                assert.equal(res.ok, true, ctx);
                check(g, res, before, `${ctx} dilemma`); stages++;
                continue;
            }
            before = { ...s.resources };
            res = g.endDay();
            assert.equal(res.ok, true, ctx);
            assert.deepEqual(res.resources, s.resources, `${ctx} endDay resources`);
        }
    }
    assert.ok(stages >= 250);
});

test('Property 16: zero net change is omitted (netChanges helper and Quiet-style stages)', () => {
    assert.deepEqual(netChanges({ science: 1, energy: 5, lifeSupport: 5, integrity: 5 }, { science: 1, energy: 5, lifeSupport: 5, integrity: 5 }), {});
});
