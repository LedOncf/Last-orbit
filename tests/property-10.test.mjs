import test from 'node:test';
import assert from 'node:assert/strict';
import { SHIPS, ARTIFACTS, mulberry32, pick, seeds, validRosters, buildGame } from './helpers/helpers.mjs';

// Feature: survival-narrative-core, Property 10: Crew-gated events resolve consistently with crew presence
// **Validates: Requirements 5.2, 5.3, 5.4, 5.5, 5.6, 5.9, 6.1, 6.2, 6.3**

// Day 1 candidate order is the full Event_Pool in this order (see EventManager.getCandidatesForDay).
const ORDER = ['quietDay', 'cabinStress', 'radiationLeak', 'fuelLeak', 'signalLoss'];
const randomFor = (eventId) => (ORDER.indexOf(eventId) + 0.5) / ORDER.length;

const AUTO = {
    quietDay: 'The day passes smoothly; we remain on standby for the return burn.',
    cabinStress: 'Dr. Candy kept the situation under control before it could escalate.',
    radiationLeak: 'Jan quickly synthesized and administered the exact dose to keep the crew member stable until return to Earth.',
    fuelLeak: 'Najo bypassed the fuel line just in time to transfer the remaining fuel into Tank 2.',
    signalLoss: 'Danko immediately recalibrated the array and re-established communication with Houston.'
};
const CABIN_STRESS_NO_CANDY = 'The argument escalated out of control; the tension never left the cabin.';
const MITIGATOR = { cabinStress: 'candy', radiationLeak: 'jan', fuelLeak: 'najo', signalLoss: 'danko' };

function runCase(shipId, artifactId, roster, eventId) {
    const g = buildGame(shipId, artifactId, roster);
    assert.equal(g.started, true);
    const cat = g.beginCatastrophe();
    assert.equal(cat.ok, true);
    if (cat.screen === 'ending') return; // defeat from the catastrophe alone; no event to check
    const res = g.beginDay(randomFor(eventId));
    assert.equal(res.ok, true);
    // The Talos-IA +1 science passive is applied at the start of the Day, before the draw; compare from there.
    const before = { ...res.startResources };
    assert.deepEqual(res.startChanges, shipId === 'talos' ? { science: 1 } : {}, 'startChanges');
    assert.equal(res.eventId, eventId);
    const after = g.game.state.resources;
    const diff = (k) => after[k] - before[k];
    const unchanged = () => Object.keys(before).every(k => diff(k) === 0);

    const mitigator = MITIGATOR[eventId];
    const aboard = mitigator !== undefined && roster.includes(mitigator);
    const effective = aboard && !(eventId === 'signalLoss' && shipId === 'talos');
    const ctx = `${shipId}/${artifactId}/${roster.join('+')}/${eventId}`;

    if (eventId === 'quietDay') {
        assert.equal(res.pending, false, ctx);
        assert.equal(res.text, AUTO.quietDay, ctx);
        assert.ok(unchanged(), ctx);
    } else if (eventId === 'cabinStress') {
        assert.equal(res.pending, false, ctx);
        if (effective) {
            assert.equal(res.text, AUTO.cabinStress, ctx);
            assert.ok(unchanged(), ctx);
        } else {
            assert.equal(res.text, CABIN_STRESS_NO_CANDY, ctx);
            assert.equal(diff('lifeSupport'), -2, ctx);
            assert.equal(diff('energy'), 0, ctx);
            assert.equal(diff('science'), 0, ctx);
            assert.equal(diff('integrity'), 0, ctx);
        }
    } else if (effective) {
        assert.equal(res.pending, false, ctx);
        assert.equal(res.text, AUTO[eventId], ctx);
        assert.ok(unchanged(), ctx);
    } else {
        assert.equal(res.pending, true, ctx);
        assert.equal(res.screen, 'resolution-pending', ctx);
        assert.equal(g.game.state.pendingEvent, eventId, ctx);
        assert.ok(unchanged(), ctx);
    }
}

test('Property 10: seeded random loadouts and events (200 cases)', () => {
    for (const seed of seeds(200)) {
        const rng = mulberry32(seed);
        const shipId = pick(rng, SHIPS);
        const roster = pick(rng, validRosters(shipId));
        const artifactId = pick(rng, ARTIFACTS);
        const eventId = pick(rng, ORDER);
        runCase(shipId, artifactId, roster, eventId);
    }
});

test('Property 10: exhaustive ship x roster x event sweep', () => {
    for (const shipId of SHIPS) {
        for (const roster of validRosters(shipId)) {
            for (const eventId of ORDER) runCase(shipId, ARTIFACTS[0], roster, eventId);
        }
    }
});

test('Property 10: Danko aboard Talos-IA does not auto-resolve Loss of Signal', () => {
    const roster = validRosters('talos')[0];
    assert.ok(roster.includes('danko'));
    const g = buildGame('talos', ARTIFACTS[0], roster);
    g.beginCatastrophe();
    const res = g.beginDay(randomFor('signalLoss'));
    assert.equal(res.pending, true);
    assert.equal(res.screen, 'resolution-pending');
    assert.deepEqual(res.changes, {}, 'nothing but the start-of-day passive changed before the input');
});
