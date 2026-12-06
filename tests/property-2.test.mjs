// Feature: survival-narrative-core, Property 2: No Event_Pool event repeats within a run
// **Validates: Requirements 4.2, 4.5, 12.9**
import test from 'node:test';
import assert from 'node:assert/strict';
import { mulberry32, pick, seeds, buildGame, validRosters, SHIPS, ARTIFACTS } from './helpers/helpers.mjs';

const STORM = 'magneticStorm';

test('Property 2: no Event_Pool event repeats within a run', () => {
    let fullRuns = 0;
    const cases = seeds(300);
    for (const seed of cases) {
        const rng = mulberry32(seed);
        const ship = pick(rng, SHIPS);
        const artifact = pick(rng, ARTIFACTS);
        const crew = pick(rng, validRosters(ship));
        const ctx = `seed=${seed} ship=${ship} artifact=${artifact} crew=${crew}`;
        const g = buildGame(ship, artifact, crew);
        assert.ok(g.started.ok !== false, `startGame failed: ${ctx}`);

        const cat = g.beginCatastrophe();
        if (!cat.ok) continue; // run ended at catastrophe: nothing to draw

        const drawn = [];
        for (let day = 1; day <= 3; day++) {
            const res = g.beginDay(rng());
            assert.ok(res.ok, `draw failed on day ${day}: ${JSON.stringify(res)} ${ctx}`);
            // A defeat right after the draw returns an ending without eventId; read it from state.
            drawn.push(res.eventId ?? g.game.getState().usedEventIds.at(-1));
            if (res.screen === 'ending') break;
            let next;
            if (res.screen === 'resolution-pending') {
                next = g.submitResolutionInput(rng() < 0.5 ? 'success' : 'failure');
                if (next.screen === 'ending') break;
                next = g.endDay();
            } else if (res.screen === 'dilemma') {
                assert.equal(day, 3, `storm drawn before day 3: ${ctx}`);
                next = g.resolveFinalDilemma(res.options[Math.floor(rng() * res.options.length)]);
            } else {
                next = g.endDay();
            }
            if (next.screen === 'ending') break;
        }

        const poolDrawn = drawn.filter(id => id !== STORM);
        assert.equal(new Set(poolDrawn).size, poolDrawn.length, `repeated event ${JSON.stringify(drawn)} ${ctx}`);
        const used = g.game.getState().usedEventIds;
        assert.equal(new Set(used).size, used.length, `usedEventIds has duplicates ${JSON.stringify(used)} ${ctx}`);
        assert.deepEqual(used, poolDrawn, `usedEventIds differs from drawn pool events ${ctx}`);
        assert.ok(!used.includes(STORM), `storm recorded as pool event ${ctx}`);
        if (drawn.length === 3) fullRuns++;
    }
    assert.ok(fullRuns > 0, 'no run reached three draws');
});
