import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mulberry32, pick, seeds, buildGame, validRosters, SHIPS, ARTIFACTS } from './helpers/helpers.mjs';

const STORM = 'magneticStorm';

// Feature: survival-narrative-core, Property 1: Magnetic Storm is excluded from Days 1 and 2
// Validates: Requirements 4.3, 4.4
test('Property 1: drawDailyEvent never returns magneticStorm on Days 1 and 2 (direct EventManager)', () => {
    for (const seed of seeds(300)) {
        const rng = mulberry32(seed);
        const ship = pick(rng, SHIPS);
        const artifact = pick(rng, ARTIFACTS);
        const roster = pick(rng, validRosters(ship));
        const { game } = buildGame(ship, artifact, roster);
        for (const day of [1, 2]) {
            const candidates = game.events.getCandidatesForDay(day);
            assert.ok(!candidates.includes(STORM), `seed ${seed} day ${day}: storm in candidates`);
            const r = rng();
            const drawn = game.events.drawDailyEvent(day, r);
            assert.equal(drawn.ok, true, `seed ${seed} day ${day}`);
            assert.notEqual(drawn.eventId, STORM, `seed ${seed} day ${day} r=${r}`);
        }
    }
});

// Feature: survival-narrative-core, Property 1: Magnetic Storm is excluded from Days 1 and 2
// Validates: Requirements 4.3, 4.4
test('Property 1: beginDay never presents magneticStorm on Days 1 and 2 (GameManager runs)', () => {
    for (const seed of seeds(300)) {
        const rng = mulberry32(seed);
        const ship = pick(rng, SHIPS);
        const artifact = pick(rng, ARTIFACTS);
        const roster = pick(rng, validRosters(ship));
        const t = buildGame(ship, artifact, roster);
        const cat = t.beginCatastrophe();
        if (!cat.ok) continue; // run ended or loadout rejected before Day 1
        for (const day of [1, 2]) {
            const r = rng();
            const res = t.beginDay(r);
            if (!res.ok) break;
            assert.equal(res.day, day, `seed ${seed}`);
            assert.notEqual(res.eventId, STORM, `seed ${seed} day ${day} r=${r}`);
            assert.notEqual(res.screen, 'dilemma', `seed ${seed} day ${day}`);
            if (res.pending) {
                const input = t.submitResolutionInput(rng() < 0.5 ? 'success' : 'failure');
                if (input.screen === 'ending' || input.ok === false || t.game.state.status !== 'active') break;
            } else if (t.game.state.status !== 'active') break;
            const end = t.endDay();
            if (!end.ok || t.game.state.status !== 'active') break;
        }
    }
});
