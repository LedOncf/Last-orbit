import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GameState } from '../src/core/GameState.js';
import { ResourceManager } from '../src/systems/ResourceManager.js';
import { DAILY_CONSUMPTION } from '../src/utils/constants.js';
import { SHIPS, ARTIFACTS, mulberry32, pick, seeds, validRosters, buildGame } from './helpers/helpers.mjs';

const RESOURCES = ['energy', 'lifeSupport', 'integrity', 'science'];

// Feature: survival-narrative-core, Property 8: Daily consumption is a no-op
// **Validates: Requirements 2.1, 12.11**
test('Property 8: DAILY_CONSUMPTION is 0 for every resource', () => {
    for (const r of RESOURCES) assert.equal(DAILY_CONSUMPTION[r], 0, `${r} consumption`);
});

// Feature: survival-narrative-core, Property 8: Daily consumption is a no-op
// **Validates: Requirements 2.1, 12.11**
test('Property 8: consumeDailyConsumption leaves every resource unchanged for any starting state', () => {
    for (const seed of seeds(250)) {
        const rng = mulberry32(seed);
        const state = new GameState();
        state.resources = {
            energy: Math.floor(rng() * 11),
            lifeSupport: Math.floor(rng() * 11),
            integrity: Math.floor(rng() * 11),
            science: Math.floor(rng() * 30)
        };
        const before = { ...state.resources };
        new ResourceManager(state).consumeDailyConsumption();
        assert.deepEqual(state.resources, before, `seed ${seed}`);
    }
});

// Feature: survival-narrative-core, Property 8: Daily consumption is a no-op
// **Validates: Requirements 2.1, 12.11**
test('Property 8: endDay changes no resource on any ship, Talos-IA included (Days 1 and 2)', () => {
    let checkedDays = 0;
    for (const seed of seeds(250)) {
        const rng = mulberry32(seed);
        const ship = pick(rng, SHIPS);
        const artifact = pick(rng, ARTIFACTS);
        const crew = pick(rng, validRosters(ship));
        const g = buildGame(ship, artifact, crew);
        assert.ok(g.started, `seed ${seed}: startGame rejected ${ship}/${artifact}/${crew}`);
        g.beginCatastrophe();
        for (let day = 1; day <= 2; day++) {
            if (g.game.state.status !== 'active') break;
            const drawn = g.beginDay(rng());
            if (!drawn.ok || drawn.screen === 'ending') break;
            if (drawn.screen === 'resolution-pending') {
                const sub = g.submitResolutionInput(rng() < 0.5 ? 'success' : 'failure');
                if (!sub.ok || sub.screen === 'ending') break;
            }
            if (g.game.state.status !== 'active' || g.game.state.phase !== 'day') break;
            // Measured after beginDay, so the Talos-IA start-of-day passive is already included.
            const before = { ...g.game.state.resources };
            const ended = g.endDay();
            assert.equal(ended.ok, true, `seed ${seed} day ${day}: endDay rejected`);
            assert.deepEqual(g.game.state.resources, before, `seed ${seed} ${ship} day ${day}: resources changed at day end (the Talos-IA passive runs in beginDay, not here)`);
            checkedDays++;
        }
    }
    assert.ok(checkedDays >= 200, `only ${checkedDays} day-end steps were checked`);
});
