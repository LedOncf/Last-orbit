import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SHIPS, ARTIFACTS, mulberry32, pick, seeds, validRosters, buildGame, expectedCatastrophe, netChanges, STARTING_RESOURCES } from './helpers/helpers.mjs';

// Feature: survival-narrative-core, Property 9: Catastrophe applies travel, extraction and damage in order with the exact net effect
// **Validates: Requirements 3.3, 3.6, 3.7, 13.1, 13.3, 13.4, 13.8**

const PAIRS = SHIPS.flatMap(s => ARTIFACTS.map(a => [s, a]));

function run(ship, artifact, rng, override) {
    const b = buildGame(ship, artifact, pick(rng, validRosters(ship)));
    assert.equal(b.started, true);
    if (override) Object.assign(b.game.state.resources, override);
    const before = { ...b.game.state.resources };
    const res = b.beginCatastrophe();
    return { b, res, before, after: { ...b.game.state.resources } };
}

test('Property 9: beginCatastrophe matches the oracle for random pairs and rosters (250 seeded runs)', () => {
    for (const seed of seeds(250)) {
        const rng = mulberry32(seed);
        const [ship, artifact] = pick(rng, PAIRS);
        const { b, res, before, after } = run(ship, artifact, rng);
        const exp = expectedCatastrophe(ship, artifact);
        const ctx = `seed ${seed} ${ship}/${artifact}`;
        assert.deepEqual(before, STARTING_RESOURCES, ctx);
        assert.deepEqual(after, exp.resources, ctx);
        assert.deepEqual(res.resources, exp.resources, ctx);
        assert.deepEqual(res.changes, netChanges(before, exp.resources), ctx);
        assert.equal(b.game.state.status, exp.defeatedAt ? 'defeat' : 'active', ctx);
        assert.equal(res.ok, true, ctx);
        if (exp.defeatedAt) assert.equal(res.screen, 'ending', ctx);
        else assert.equal(res.screen, 'catastrophe', ctx);
    }
});

test('Property 9: each of the 9 rows gives the exact table result from 10/10/10/0', () => {
    const rng = mulberry32(9);
    for (const [ship, artifact] of PAIRS) {
        const { res, after } = run(ship, artifact, rng);
        assert.deepEqual(after, expectedCatastrophe(ship, artifact).resources, `${ship}/${artifact}`);
        assert.equal(res.ok, true);
    }
});

test('Property 9: defeat during travel skips extraction and damage', () => {
    for (const [ship, artifact] of PAIRS) {
        const travel = { pegaso: 2, hercules: 3, talos: 2 }[ship];
        const { b, res, after } = run(ship, artifact, mulberry32(1), { energy: travel });
        const exp = expectedCatastrophe(ship, artifact, { ...STARTING_RESOURCES, energy: travel });
        assert.equal(exp.defeatedAt, 'travel');
        assert.deepEqual(after, { energy: 0, lifeSupport: 10, integrity: 10, science: 0 }, `${ship}/${artifact}`);
        assert.deepEqual(after, exp.resources);
        assert.equal(b.game.state.status, 'defeat');
        assert.equal(res.screen, 'ending');
        assert.equal(res.ending, 'defeat');
        assert.deepEqual(res.changes, { energy: -travel });
        assert.equal(b.beginDay(0.5).ok, false);
    }
});

test('Property 9: defeat during extraction skips the science gain and damage', () => {
    for (const [ship, artifact] of PAIRS) {
        const travel = { pegaso: 2, hercules: 3, talos: 2 }[ship];
        const extract = { lynceus: 1, phoebus: 2, prometheus: 3 }[artifact];
        const { b, res, after } = run(ship, artifact, mulberry32(1), { energy: travel + extract });
        const exp = expectedCatastrophe(ship, artifact, { ...STARTING_RESOURCES, energy: travel + extract });
        assert.equal(exp.defeatedAt, 'extraction');
        assert.deepEqual(after, { energy: 0, lifeSupport: 10, integrity: 10, science: 0 }, `${ship}/${artifact}`);
        assert.deepEqual(after, exp.resources);
        assert.equal(b.game.state.status, 'defeat');
        assert.equal(res.ending, 'defeat');
        assert.deepEqual(res.changes, { energy: -(travel + extract) });
    }
});

test('Property 9: defeat during damage clamps at 0 and skips later damage; matches the oracle', () => {
    for (const seed of seeds(200)) {
        const rng = mulberry32(seed);
        const [ship, artifact] = pick(rng, PAIRS);
        const override = { integrity: 1 + Math.floor(rng() * 3), lifeSupport: 1 + Math.floor(rng() * 3) };
        const { b, res, after } = run(ship, artifact, rng, override);
        const exp = expectedCatastrophe(ship, artifact, { ...STARTING_RESOURCES, ...override });
        assert.deepEqual(after, exp.resources, `seed ${seed}`);
        assert.ok(['energy', 'lifeSupport', 'integrity'].every(k => after[k] >= 0 && after[k] <= 10));
        assert.equal(b.game.state.status, exp.defeatedAt ? 'defeat' : 'active', `seed ${seed}`);
        assert.equal(res.ok, true);
    }
});

test('Property 9: unknown artifact or ship returns invalid-loadout and leaves resources unchanged', () => {
    for (const seed of seeds(200)) {
        const rng = mulberry32(seed);
        const [ship, artifact] = pick(rng, PAIRS);
        const b = buildGame(ship, artifact, validRosters(ship)[0]);
        const mode = Math.floor(rng() * 3);
        if (mode !== 1) b.game.state.artifact = `UNKNOWN-${seed}`;
        if (mode !== 0) b.game.state.ship = `Ghost-${seed}`;
        const res = b.beginCatastrophe();
        assert.equal(res.ok, false, `seed ${seed}`);
        assert.equal(res.error, 'invalid-loadout', `seed ${seed}`);
        assert.deepEqual(b.game.state.resources, STARTING_RESOURCES, `seed ${seed}`);
        assert.equal(b.game.state.status, 'active');
    }
});
