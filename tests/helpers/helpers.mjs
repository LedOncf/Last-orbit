// Shared test helper. Only node: built-ins and project files; no third-party libraries.
import { GameManager } from '../../src/core/GameManager.js';
import { shipsData } from '../../src/data/shipsData.js';
import { artifactsData } from '../../src/data/artifactsData.js';
import { crewData } from '../../src/data/crewData.js';

export const SHIPS = Object.keys(shipsData);
export const ARTIFACTS = Object.keys(artifactsData);
export const CREW_IDS = crewData.map(c => c.id);

// Seeded PRNG returning floats in [0, 1).
export function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// Picks one item from a non-empty list using the given generator.
export function pick(rng, list) {
    return list[Math.floor(rng() * list.length)];
}

// Builds an array of n floats in [0, 1).
export function randomSequence(rng, n) {
    return Array.from({ length: n }, () => rng());
}

// Returns n seeds (1..n) for running many reproducible cases per property.
export function seeds(n = 200) {
    return Array.from({ length: n }, (_, i) => i + 1);
}

// Every valid crew roster (arrays of crew ids) for a ship id.
export function validRosters(shipId) {
    const ship = shipsData[shipId];
    if (!ship) return [];
    const others = CREW_IDS.filter(id => id !== ship.defaultCrew);
    if (ship.defaultCrew) {
        // Mandatory member plus (capacity - 1) others.
        return others.map(id => [ship.defaultCrew, id]).slice(0, Infinity)
            .filter(r => r.length === ship.crewCapacity);
    }
    if (ship.crewCapacity === 1) return others.map(id => [id]);
    const rosters = [];
    for (let i = 0; i < others.length; i++) {
        for (let j = i + 1; j < others.length; j++) rosters.push([others[i], others[j]]);
    }
    return rosters;
}

// Creates a started GameManager (no DOM) and play helpers.
// randomValues: array consumed in order by beginDay(); when exhausted, beginDay uses undefined (injected default).
export function buildGame(shipId, artifactId, crewIds, randomValues = []) {
    const game = new GameManager();
    const loadout = {
        ship: { id: shipId },
        artifact: { id: artifactId },
        crew: crewIds.map(id => ({ id }))
    };
    const started = game.startGame(loadout);
    let cursor = 0;
    const nextRandom = () => (cursor < randomValues.length ? randomValues[cursor++] : undefined);
    return {
        game,
        started,
        loadout,
        beginCatastrophe: () => game.beginCatastrophe(),
        beginDay: (value) => game.beginDay(value === undefined ? nextRandom() : value),
        submitResolutionInput: (input) => game.submitResolutionInput(input),
        resolveFinalDilemma: (option) => game.resolveFinalDilemma(option),
        endDay: () => game.endDay(),
        nextRandom
    };
}

// ── Independent oracle (written from the requirements, not read from src/data) ──
export const STARTING_RESOURCES = Object.freeze({ energy: 10, lifeSupport: 10, integrity: 10, science: 0 });
const TRAVEL_COST = { pegaso: 2, hercules: 3, talos: 2 };
const EXTRACTION = { lynceus: [1, 2], phoebus: [2, 3], prometheus: [3, 5] }; // [energy cost, science gain]
const DAMAGE = { // [integrity loss, lifeSupport loss]
    lynceus: { pegaso: [2, 3], hercules: [1, 1], talos: [1, 2] },
    phoebus: { pegaso: [4, 5], hercules: [2, 3], talos: [3, 3] },
    prometheus: { pegaso: [7, 7], hercules: [4, 4], talos: [6, 7] }
};

// Applies travel, extraction and damage in order, clamping critical resources at 0 and stopping at
// the first depletion. `start` lets fixtures begin from other values. defeatedAt is 'travel',
// 'extraction', 'damage' or null.
export function expectedCatastrophe(shipId, artifactId, start = STARTING_RESOURCES) {
    const r = { ...start };
    const [extractCost, gain] = EXTRACTION[artifactId];
    const [intLoss, lifeLoss] = DAMAGE[artifactId][shipId];
    const steps = [
        ['travel', 'energy', -TRAVEL_COST[shipId]],
        ['extraction', 'energy', -extractCost],
        ['extraction', 'science', gain],
        ['damage', 'integrity', -intLoss],
        ['damage', 'lifeSupport', -lifeLoss]
    ];
    for (const [stage, key, amount] of steps) {
        r[key] = key === 'science' ? Math.max(0, r[key] + amount) : Math.min(10, Math.max(0, r[key] + amount));
        if (key !== 'science' && r[key] === 0) return { resources: r, defeatedAt: stage };
    }
    return { resources: r, defeatedAt: null };
}

// Signed net difference per resource, zero entries omitted.
export function netChanges(before, after) {
    const out = {};
    for (const k of ['science', 'energy', 'lifeSupport', 'integrity']) {
        const d = after[k] - before[k];
        if (d !== 0) out[k] = d;
    }
    return out;
}
