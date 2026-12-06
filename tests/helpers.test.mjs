import test from 'node:test';
import assert from 'node:assert/strict';
import { mulberry32, pick, randomSequence, validRosters, buildGame, SHIPS, ARTIFACTS, CREW_IDS, expectedCatastrophe, netChanges, STARTING_RESOURCES } from './helpers/helpers.mjs';

test('mulberry32 is deterministic and within [0, 1)', () => {
    const a = randomSequence(mulberry32(42), 100);
    const b = randomSequence(mulberry32(42), 100);
    assert.deepEqual(a, b);
    assert.ok(a.every(v => v >= 0 && v < 1));
    assert.notDeepEqual(a, randomSequence(mulberry32(43), 100));
    assert.ok(SHIPS.includes(pick(mulberry32(1), SHIPS)));
});

test('validRosters enumerates rosters per ship', () => {
    assert.equal(validRosters('hercules').length, 4);
    assert.ok(validRosters('pegaso').every(r => r.length === 2));
    assert.ok(validRosters('talos').every(r => r.length === 2 && r.includes('danko')));
    assert.equal(validRosters('talos').length, 3);
});

test('buildGame starts a game for every valid loadout and runs the first steps', () => {
    for (const ship of SHIPS) for (const artifact of ARTIFACTS) for (const roster of validRosters(ship)) {
        const g = buildGame(ship, artifact, roster, [0.5]);
        assert.equal(g.started, true);
        assert.equal(g.game.getState().status, 'active');
    }
    assert.equal(CREW_IDS.length, 4);
    const g = buildGame('pegaso', 'lynceus', ['candy', 'jan'], [0.1]);
    assert.equal(g.beginCatastrophe().ok, true);
    assert.equal(g.beginDay().ok, true);
});

test('expectedCatastrophe oracle matches two table rows', () => {
    // MIS-Lynceus on Pegaso-I: energy 10-2-1, science +2, integrity 10-2, lifeSupport 10-3.
    assert.deepEqual(expectedCatastrophe('pegaso', 'lynceus'),
        { resources: { energy: 7, lifeSupport: 7, integrity: 8, science: 2 }, defeatedAt: null });
    // D2C2-Prometheus on Talos-IA: energy 10-2-3, science +5, integrity 10-6, lifeSupport 10-7.
    assert.deepEqual(expectedCatastrophe('talos', 'prometheus'),
        { resources: { energy: 5, lifeSupport: 3, integrity: 4, science: 5 }, defeatedAt: null });
    assert.deepEqual(netChanges(STARTING_RESOURCES, { energy: 7, lifeSupport: 10, integrity: 8, science: 2 }),
        { science: 2, energy: -3, integrity: -2 });
});
