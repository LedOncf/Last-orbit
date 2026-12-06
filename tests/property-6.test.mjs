import { test } from 'node:test';
import assert from 'node:assert/strict';
import { catastropheData } from '../src/data/catastropheData.js';
import { EVENT_POOL_IDS } from '../src/data/eventsData.js';
import { SHIPS, ARTIFACTS, mulberry32, pick, seeds, validRosters, buildGame } from './helpers/helpers.mjs';

const CASES = 250;
const FULL = { energy: 10, lifeSupport: 10, integrity: 10, science: 10 };

function snapshot(game) {
    return JSON.stringify({ state: game.getState(), ending: game.getEnding() });
}

// Picks a random loadout whose roster satisfies `rosterOk`; retries with new draws.
function randomLoadout(rng, rosterOk = () => true) {
    for (let i = 0; i < 500; i++) {
        const ship = pick(rng, SHIPS);
        const artifact = pick(rng, ARTIFACTS);
        const roster = pick(rng, validRosters(ship));
        if (rosterOk(roster, ship)) return { ship, artifact, roster };
    }
    throw new Error('no loadout satisfies the roster condition');
}

function setResources(g, values) {
    Object.assign(g.game.getState().resources, FULL, values);
}

// Asserts the terminal-defeat contract after the call that caused defeat.
function assertTerminalDefeat(g, result, ctx, expectedDay) {
    const state = g.game.getState();
    assert.deepEqual([result.ok, result.screen, result.ending], [true, 'ending', 'defeat'], `${ctx}: result ${JSON.stringify(result)}`);
    assert.equal(state.status, 'defeat', ctx);
    assert.equal(state.endingType, 'defeat', ctx);
    assert.equal(state.day, expectedDay, `${ctx}: day advanced`);
    assert.ok(['energy', 'lifeSupport', 'integrity'].some(r => state.resources[r] === 0), `${ctx}: no critical resource at 0`);
    const ending = g.game.getEnding();
    assert.equal(ending.type, 'defeat', `${ctx}: ending must be defeat regardless of science`);

    const before = snapshot(g.game);
    const later = [
        g.beginCatastrophe(),
        g.beginDay(0.5),
        g.beginDay(0),
        g.submitResolutionInput('success'),
        g.submitResolutionInput('failure'),
        g.resolveFinalDilemma('playItSafe'),
        g.resolveFinalDilemma('riskIt'),
        g.endDay()
    ];
    for (const r of later) {
        assert.equal(r.ok, false, `${ctx}: later call succeeded ${JSON.stringify(r)}`);
        assert.equal(typeof r.error, 'string', ctx);
    }
    assert.equal(snapshot(g.game), before, `${ctx}: later calls mutated state`);
}

// Feature: survival-narrative-core, Property 6: Defeat is checked immediately and is terminal
// **Validates: Requirements 1.5, 2.7, 7.6, 8.1**
test('Property 6: Catastrophe that depletes a critical resource ends the run in defeat at once', () => {
    for (const seed of seeds(CASES)) {
        const rng = mulberry32(seed);
        const { ship, artifact, roster } = randomLoadout(rng);
        const g = buildGame(ship, artifact, roster);
        assert.equal(g.started, true);
        const dmg = catastropheData[artifact].damage[ship];
        const target = rng() < 0.5 ? 'integrity' : 'lifeSupport';
        setResources(g, { [target]: Math.floor(rng() * (dmg[target] + 1)), science: 5 + Math.floor(rng() * 50) });
        const ctx = `seed ${seed} ${ship}/${artifact}/${roster.join('+')} target ${target}`;
        const res = g.beginCatastrophe();
        assertTerminalDefeat(g, res, ctx, 1);
    }
});

// Feature: survival-narrative-core, Property 6: Defeat is checked immediately and is terminal
// **Validates: Requirements 1.5, 2.7, 7.6, 8.1**
test('Property 6: automatic Daily_Event damage that reaches 0 ends the run in defeat at once', () => {
    for (const seed of seeds(CASES)) {
        const rng = mulberry32(seed * 31);
        // Cabin Stress with Dr. Candy absent: lifeSupport -2.
        const { ship, artifact, roster } = randomLoadout(rng, r => !r.includes('candy'));
        const g = buildGame(ship, artifact, roster);
        const ctx = `seed ${seed} ${ship}/${artifact}/${roster.join('+')}`;
        assert.equal(g.beginCatastrophe().ok, true, ctx);
        if (g.game.getState().status !== 'active') continue;
        setResources(g, { lifeSupport: Math.floor(rng() * 3), science: Math.floor(rng() * 40) });
        const idx = EVENT_POOL_IDS.indexOf('cabinStress');
        const res = g.beginDay((idx + 0.5) / EVENT_POOL_IDS.length);
        assert.equal(res.ok, true, ctx);
        assertTerminalDefeat(g, res, ctx, 1);
    }
});

// Feature: survival-narrative-core, Property 6: Defeat is checked immediately and is terminal
// **Validates: Requirements 1.5, 2.7, 7.6, 8.1**
test('Property 6: a failed Resolution_Input that reaches 0 ends the run in defeat at once', () => {
    const cases = [
        { id: 'radiationLeak', resource: 'lifeSupport', absent: (r) => !r.includes('jan') },
        { id: 'fuelLeak', resource: 'energy', absent: (r) => !r.includes('najo') },
        { id: 'signalLoss', resource: 'energy', absent: (r, ship) => ship === 'talos' || !r.includes('danko') }
    ];
    for (const seed of seeds(CASES)) {
        const rng = mulberry32(seed * 17);
        const c = pick(rng, cases);
        const { ship, artifact, roster } = randomLoadout(rng, c.absent);
        const g = buildGame(ship, artifact, roster);
        const ctx = `seed ${seed} ${c.id} ${ship}/${artifact}/${roster.join('+')}`;
        g.beginCatastrophe();
        if (g.game.getState().status !== 'active') continue;
        // 1..2 so the day-start defeat check passes and the failure (-2) is what reaches 0.
        setResources(g, { [c.resource]: 1 + Math.floor(rng() * 2), science: Math.floor(rng() * 40) });
        const idx = EVENT_POOL_IDS.indexOf(c.id);
        const drawn = g.beginDay((idx + 0.5) / EVENT_POOL_IDS.length);
        assert.equal(drawn.screen, 'resolution-pending', `${ctx}: ${JSON.stringify(drawn)}`);
        assert.equal(g.game.getState().status, 'active', `${ctx}: defeat before the input`);
        // Pending state with the resource already at 0 must not be defeat until the failure applies.
        const res = g.submitResolutionInput('failure');
        assertTerminalDefeat(g, res, ctx, 1);
    }
});

// Feature: survival-narrative-core, Property 6: Defeat is checked immediately and is terminal
// **Validates: Requirements 1.5, 2.7, 7.6, 8.1**
test('Property 6: dilemma Risk It that reaches 0 energy ends the run in defeat on Day 3, regardless of science', () => {
    for (const seed of seeds(CASES)) {
        const rng = mulberry32(seed * 101);
        const { ship, artifact, roster } = randomLoadout(rng);
        const g = buildGame(ship, artifact, roster);
        const ctx = `seed ${seed} ${ship}/${artifact}/${roster.join('+')}`;
        g.beginCatastrophe();
        if (g.game.getState().status !== 'active') continue;
        // Day 1: quietDay (index 0). Day 2: cabinStress (index 0 of the remainder), no input needed.
        setResources(g, {});
        assert.equal(g.beginDay(0).eventId, 'quietDay', ctx);
        assert.equal(g.endDay().ok, true, ctx);
        setResources(g, {});
        assert.equal(g.beginDay(0).eventId, 'cabinStress', ctx);
        assert.equal(g.endDay().ok, true, ctx);
        // Day 3: the storm is the last of four candidates.
        // energy 1..2 so beginDay does not end the run; Risk It (-2) then reaches 0.
        setResources(g, { energy: 1 + Math.floor(rng() * 2), science: 10 + Math.floor(rng() * 90) });
        const storm = g.beginDay(0.999);
        assert.equal(storm.screen, 'dilemma', `${ctx}: ${JSON.stringify(storm)}`);
        assert.equal(g.game.getState().status, 'active', ctx);
        const res = g.resolveFinalDilemma('riskIt');
        assertTerminalDefeat(g, res, ctx, 3);
    }
});

// Feature: survival-narrative-core, Property 6: Defeat is checked immediately and is terminal
// **Validates: Requirements 1.5, 2.7, 7.6, 8.1**
test('Property 6: a critical resource at 0 when the Day starts ends the run in defeat before the draw', () => {
    for (const seed of seeds(CASES)) {
        const rng = mulberry32(seed * 53);
        const { ship, artifact, roster } = randomLoadout(rng);
        const g = buildGame(ship, artifact, roster);
        const ctx = `seed ${seed} ${ship}/${artifact}/${roster.join('+')}`;
        g.beginCatastrophe();
        if (g.game.getState().status !== 'active') continue;
        const target = pick(rng, ['energy', 'lifeSupport', 'integrity']);
        setResources(g, { [target]: 0, science: Math.floor(rng() * 40) });
        const res = g.beginDay(rng());
        assertTerminalDefeat(g, res, ctx, 1);
        assert.equal(g.game.getState().pendingEvent, null, `${ctx}: an event was drawn`);
        assert.deepEqual(res.changes, {}, ctx);
    }
});
// Feature: survival-narrative-core, Property 6: Defeat is checked immediately and is terminal
// **Validates: Requirements 1.5, 2.7, 7.6, 8.1**
test('Property 6: control: without a depleted resource the run is not in defeat', () => {
    const g = buildGame('pegaso', 'lynceus', validRosters('pegaso')[0]);
    assert.equal(g.beginCatastrophe().screen, 'catastrophe');
    setResources(g, { lifeSupport: 5 });
    const res = g.beginDay(0);
    assert.equal(res.ok, true);
    assert.notEqual(res.screen, 'ending');
    assert.equal(g.game.getState().status, 'active');
});
