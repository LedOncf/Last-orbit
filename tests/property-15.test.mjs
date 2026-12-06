import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SHIPS, ARTIFACTS, mulberry32, pick, seeds, validRosters, buildGame, STARTING_RESOURCES } from './helpers/helpers.mjs';

// Feature: survival-narrative-core, Property 15: Starting resources are always 10/10/10/0
// **Validates: Requirements 12.2, 13.1, 13.2, 13.4**

test('Property 15: a started game has 10/10/10/0 and status active for any loadout (250 seeded runs)', () => {
    for (const seed of seeds(250)) {
        const rng = mulberry32(seed);
        const ship = pick(rng, SHIPS);
        const artifact = pick(rng, ARTIFACTS);
        const roster = pick(rng, validRosters(ship));
        const b = buildGame(ship, artifact, roster);
        const ctx = `seed ${seed} ${ship}/${artifact}/${roster}`;
        assert.equal(b.started, true, ctx);
        const s = b.game.getState();
        assert.deepEqual(s.resources, STARTING_RESOURCES, ctx);
        assert.equal(s.status, 'active', ctx);
        assert.equal(s.phase, null, ctx);
    }
});

test('Property 15: all nine ship and artifact pairs start identically, for every roster', () => {
    for (const ship of SHIPS) for (const artifact of ARTIFACTS) for (const roster of validRosters(ship)) {
        const b = buildGame(ship, artifact, roster);
        assert.deepEqual(b.game.getState().resources, { energy: 10, lifeSupport: 10, integrity: 10, science: 0 });
    }
});

test('Property 15: the starting resources are a copy, not shared between games', () => {
    const a = buildGame('pegaso', 'lynceus', ['candy', 'jan']);
    a.game.getState().resources.energy = 1;
    const b = buildGame('pegaso', 'lynceus', ['candy', 'jan']);
    assert.deepEqual(b.game.getState().resources, STARTING_RESOURCES);
});
