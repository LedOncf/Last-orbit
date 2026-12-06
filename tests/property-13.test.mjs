import test from 'node:test';
import assert from 'node:assert/strict';
import { SHIPS, ARTIFACTS, mulberry32, pick, seeds, validRosters, buildGame } from './helpers/helpers.mjs';
import { SCIENCE_THRESHOLDS } from '../src/utils/constants.js';

// Feature: survival-narrative-core, Property 13: Ending is a pure function of final resources
// **Validates: Requirements 8.1, 8.2, 8.3, 8.4, 8.5, 12.5, 12.6**

// Expected texts written explicitly (GDD).
const EXPECTED = {
    defeat: { title: 'NO SIGNAL — GAME OVER', visual: 'terminal' },
    professionalFailure: {
        title: 'Professional Failure', visual: 'image',
        text: 'The press begins to question whether giving you command of such a critical mission was a mistake. The data you recovered proved barely useful, and your work fades into obscurity.'
    },
    scientificSuccess: {
        title: 'Scientific Success', visual: 'image',
        text: 'You are praised by critics for proving your ability to lead an expedition of this magnitude; every major science magazine wants your exclusive report.'
    },
    historicDiscovery: {
        title: 'Discovery of the Century', visual: 'image',
        text: 'You proved that 3I/Nyx was not what it seemed—confirming we are not alone...'
    }
};

// Independent oracle using the literal thresholds 5 and 10.
function oracle(r) {
    if (r.energy <= 0 || r.lifeSupport <= 0 || r.integrity <= 0) return 'defeat';
    const s = Math.max(0, r.science);
    return s >= 10 ? 'historicDiscovery' : s >= 5 ? 'scientificSuccess' : 'professionalFailure';
}

function assertEnding(ending, type, ctx) {
    assert.ok(ending, `${ctx}: ending missing`);
    assert.equal(ending.type, type, ctx);
    assert.equal(ending.title, EXPECTED[type].title, ctx);
    assert.equal(ending.visual, EXPECTED[type].visual, ctx);
    if (type !== 'defeat') assert.equal(ending.text, EXPECTED[type].text, ctx);
}

const rosterOf = (rng) => {
    const ship = pick(rng, SHIPS);
    return { ship, artifact: pick(rng, ARTIFACTS), roster: pick(rng, validRosters(ship)) };
};

// Applies the real end-of-survival decision path to a fixture state.
function endingFor(seed, resources) {
    const rng = mulberry32(seed);
    const { ship, artifact, roster } = rosterOf(rng);
    const g = buildGame(ship, artifact, roster);
    assert.equal(g.started, true);
    Object.assign(g.game.state.resources, resources);
    if (!g.game._checkDefeat()) g.game._determineEnding();
    return g.game.getEnding();
}

function randomResources(rng) {
    const pickVal = () => (rng() < 0.3 ? Math.floor(rng() * 3) - 1 : 1 + Math.floor(rng() * 10)); // -1..1 or 1..10
    const sci = rng() < 0.4 ? Math.floor(rng() * 14) - 3 : pick(rng, [-1, 0, 4, 5, 9, 10, 11]);
    return { energy: pickVal(), lifeSupport: pickVal(), integrity: pickVal(), science: sci };
}

test('thresholds come from SCIENCE_THRESHOLDS and equal 5 and 10', () => {
    assert.equal(SCIENCE_THRESHOLDS.success, 5);
    assert.equal(SCIENCE_THRESHOLDS.historic, 10);
});

test('Property 13: ending matches the oracle for random final resources (fixtures)', () => {
    const seen = new Set();
    for (const seed of seeds(300)) {
        const res = randomResources(mulberry32(seed * 7919));
        const type = oracle(res);
        const ending = endingFor(seed, res);
        assertEnding(ending, type, `seed ${seed} ${JSON.stringify(res)}`);
        seen.add(type);
        // Determinism: same inputs, same ending.
        assert.deepEqual(endingFor(seed, res), ending, `seed ${seed} not deterministic`);
    }
    assert.equal(seen.size, 4, `all four endings covered, saw ${[...seen]}`);
});

test('Property 13: boundaries 4/5/9/10, negative science and defeat regardless of science', () => {
    const cases = [
        [-5, 'professionalFailure'], [0, 'professionalFailure'], [4, 'professionalFailure'],
        [5, 'scientificSuccess'], [9, 'scientificSuccess'],
        [10, 'historicDiscovery'], [11, 'historicDiscovery'], [50, 'historicDiscovery']
    ];
    for (const [science, type] of cases) {
        assertEnding(endingFor(1, { energy: 5, lifeSupport: 5, integrity: 5, science }), type, `science ${science}`);
    }
    for (const key of ['energy', 'lifeSupport', 'integrity']) {
        for (const science of [-3, 0, 5, 10, 20]) {
            for (const v of [0, -2]) {
                const res = { energy: 5, lifeSupport: 5, integrity: 5, science, [key]: v };
                assertEnding(endingFor(2, res), 'defeat', `${key}=${v} science=${science}`);
            }
        }
    }
});

// Plays a real match to its ending. `steer` optionally sets science before the last day's final step.
function playMatch(seed, steerScience) {
    const rng = mulberry32(seed);
    const { ship, artifact, roster } = rosterOf(rng);
    const g = buildGame(ship, artifact, roster);
    assert.equal(g.started, true);
    let r = g.beginCatastrophe();
    for (let guard = 0; r.screen !== 'ending' && guard < 20; guard++) {
        const day = g.game.state.day;
        // Keep survival resources comfortably positive when steering, so only science decides.
        if (steerScience !== undefined) {
            for (const k of ['energy', 'lifeSupport', 'integrity']) g.game.state.resources[k] = Math.max(g.game.state.resources[k], 6);
        }
        r = g.beginDay(rng());
        if (r.screen === 'ending') break;
        if (steerScience !== undefined && day === 3 && r.screen !== 'dilemma') g.game.state.resources.science = steerScience;
        if (r.screen === 'resolution-pending') {
            r = g.submitResolutionInput(rng() < 0.5 ? 'success' : 'failure');
            if (r.screen === 'ending') break;
        }
        if (r.screen === 'dilemma') {
            if (steerScience !== undefined) for (const k of ['energy', 'lifeSupport', 'integrity']) g.game.state.resources[k] = Math.max(g.game.state.resources[k], 6);
            r = g.resolveFinalDilemma(rng() < 0.5 ? 'playItSafe' : 'riskIt');
        } else {
            r = g.endDay();
        }
        assert.equal(r.ok, true);
    }
    assert.equal(r.screen, 'ending');
    return g.game;
}

test('Property 13: real matches end with the ending dictated by final resources', () => {
    const seen = new Set();
    const targets = [undefined, 0, 3, 5, 7, 12];
    for (const seed of seeds(240)) {
        const steer = targets[seed % targets.length];
        const game = playMatch(seed, steer);
        const res = { ...game.state.resources };
        const type = oracle(res);
        const ending = game.getEnding();
        assertEnding(ending, type, `real seed ${seed} steer ${steer} ${JSON.stringify(res)}`);
        assert.equal(game.state.status, type === 'defeat' ? 'defeat' : 'evaluation');
        seen.add(type);
    }
    for (const t of ['professionalFailure', 'scientificSuccess', 'historicDiscovery']) {
        assert.ok(seen.has(t), `real matches never reached ${t}; saw ${[...seen]}`);
    }
});
