import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildGame, mulberry32, pick, validRosters, SHIPS, ARTIFACTS, seeds } from './helpers/helpers.mjs';
import { EVENT_POOL_IDS, MAGNETIC_STORM_ID } from '../src/data/eventsData.js';

// Feature: survival-narrative-core, Property 4: Day 3 candidate set has exactly 4 members when Days 1-2 drew normal events
// **Validates: Requirements 4.3, 12.9**
test('Property 4: Day 3 candidates are the 3 unused pool events plus the Magnetic Storm', () => {
    let checked = 0;
    for (const seed of seeds(300)) {
        const rng = mulberry32(seed);
        const ship = pick(rng, SHIPS);
        const artifact = pick(rng, ARTIFACTS);
        const crew = pick(rng, validRosters(ship));
        const g = buildGame(ship, artifact, crew);
        const gm = g.game;
        const ctx = `seed ${seed} (${ship}/${artifact}/${crew.join(',')})`;
        g.beginCatastrophe();

        const drawn = [];
        let aborted = false;
        for (const day of [1, 2]) {
            const candidates = gm.events.getCandidatesForDay(day);
            assert.ok(!candidates.includes(MAGNETIC_STORM_ID), `storm offered on day ${day}, ${ctx}`);
            const result = g.beginDay(rng());
            if (!result.ok || gm.state.status !== 'active' || result.screen === 'ending') { aborted = true; break; }
            const id = gm.state.usedEventIds.at(-1);
            assert.ok(EVENT_POOL_IDS.includes(id), `day ${day} drew non-pool event ${id}, ${ctx}`);
            drawn.push(id);
            if (result.pending) g.submitResolutionInput('success');
            if (gm.state.status !== 'active') { aborted = true; break; }
            g.endDay();
            if (gm.state.status !== 'active') { aborted = true; break; }
        }
        if (aborted) continue; // run ended early; the property concerns runs reaching Day 3

        assert.equal(new Set(drawn).size, 2, `Days 1-2 repeated an event, ${ctx}`);
        const day3 = gm.events.getCandidatesForDay(3);
        const expected = [...EVENT_POOL_IDS.filter(id => !drawn.includes(id)), MAGNETIC_STORM_ID];
        assert.equal(day3.length, 4, `Day 3 candidate count, ${ctx}`);
        assert.deepEqual([...day3].sort(), [...expected].sort(), `Day 3 candidate ids, ${ctx}`);
        checked++;
    }
    assert.ok(checked >= 200, `only ${checked} cases reached Day 3`);
});
