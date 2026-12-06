// Node verification of complete survival matches (spec survival-narrative-core, Requirement 12).
// Run: node src/scripts/verify-survival.mjs   (no DOM, no dependencies)
import { GameManager } from '../core/GameManager.js';
import { DAILY_CONSUMPTION } from '../utils/constants.js';
import { shipsData } from '../data/shipsData.js';
import { crewData } from '../data/crewData.js';
import { eventsData } from '../data/eventsData.js';
import { assetsData, getImage } from '../data/assetsData.js';
import { fileURLToPath } from 'node:url';
import { checkImagePaths, collectReachableImagePaths, checkAssetMapCoverage } from './imagePaths.mjs';

// ── Harness ──
const checks = [];
const check = (name, fn) => checks.push({ name, fn });
const ids = { 'MIS-Lynceus': 'lynceus', 'SAL-Phoebus': 'phoebus', 'D2C2-Prometheus': 'prometheus', 'Pegaso-I': 'pegaso', 'Hércules-IV': 'hercules', 'Talos-IA': 'talos' };
const DEFAULT_CREW = { pegaso: ['candy', 'jan'], hercules: ['najo'], talos: ['danko', 'najo'] };

function newGame(ship, artifact, crew = DEFAULT_CREW[ship]) {
    const gm = new GameManager();
    const started = gm.startGame({ ship: { id: ship }, artifact: { id: artifact }, crew: crew.map(id => ({ id })) });
    if (!started) throw new Error(`startGame rejected ${ship}/${artifact}/${crew}`);
    const r = gm.state.resources;
    if (r.energy !== 10 || r.lifeSupport !== 10 || r.integrity !== 10 || r.science !== 0) throw new Error(`started state is not 10/10/10/0: ${JSON.stringify(r)}`);
    return gm;
}

// Deterministic random value that selects eventId from the current day's ordered candidate list.
function valueFor(gm, eventId) {
    const candidates = gm.events.getCandidatesForDay(gm.state.day);
    const index = candidates.indexOf(eventId);
    if (index < 0) throw new Error(`${eventId} is not a candidate on day ${gm.state.day}`);
    return (index + 0.5) / candidates.length;
}

// Plays a full match. picks: event id per day. inputs: Resolution_Input per day. dilemma: option for the storm.
function playMatch({ ship, artifact, crew, picks, inputs = {}, dilemma }) {
    const gm = newGame(ship, artifact, crew);
    const log = { gm, dilemmaPresented: false, scienceAfterDraw: {}, startChanges: {}, changes: {}, steps: [], final: null };
    log.catastrophe = gm.beginCatastrophe();
    for (let day = 1; day <= 3; day++) {
        const drawn = gm.beginDay(valueFor(gm, picks[day - 1]));
        log.steps.push(drawn.screen);
        log.startChanges[day] = drawn.startChanges;
        log.changes[day] = drawn.changes;
        log.scienceAfterDraw[day] = gm.state.resources.science;
        if (drawn.screen === 'ending') { log.final = drawn; return log; }
        if (drawn.screen === 'dilemma') {
            log.dilemmaPresented = true;
            log.final = gm.resolveFinalDilemma(dilemma);
            return log;
        }
        if (drawn.pending) gm.submitResolutionInput(inputs[day] ?? 'success');
        if (gm.state.status !== 'active') { log.final = { screen: 'ending' }; return log; }
        const ended = gm.endDay();
        log.steps.push(ended.screen);
        if (day === 3) log.final = ended;
    }
    return log;
}

const snap = gm => ({ ...gm.state.resources });

// ── 12.3 Defeat in the middle of a day ──
check('12.3 defeat mid-day ends the run immediately and skips the rest of the day', () => {
    const gm = newGame('pegaso', 'prometheus', ['danko', 'najo']); // lifeSupport 3 after the Catastrophe
    gm.beginCatastrophe();
    gm.beginDay(valueFor(gm, 'cabinStress')); // no Candy: lifeSupport 1
    gm.endDay();
    gm.beginDay(valueFor(gm, 'radiationLeak')); // no Jan: pending
    const result = gm.submitResolutionInput('failure'); // lifeSupport -2 -> 0
    const before = snap(gm);
    const endDay = gm.endDay();
    const nextDay = gm.beginDay(0);
    return {
        expected: { screen: 'ending', ending: 'defeat', status: 'defeat', day: 2, lifeSupport: 0, endDayOk: false, beginDayOk: false, unchanged: true },
        actual: {
            screen: result.screen, ending: result.ending, status: gm.state.status, day: gm.state.day, lifeSupport: gm.state.resources.lifeSupport,
            endDayOk: endDay.ok, beginDayOk: nextDay.ok, unchanged: JSON.stringify(before) === JSON.stringify(snap(gm))
        }
    };
});

check('12.3 defeat from Risk It with energy 2 or less', () => {
    const gm = newGame('hercules', 'prometheus', ['najo']); // energy 4
    gm.beginCatastrophe();
    gm.beginDay(valueFor(gm, 'quietDay')); gm.endDay();
    gm.beginDay(valueFor(gm, 'fuelLeak')); gm.endDay(); // Najo aboard: automatic, energy stays 4
    gm.beginDay(valueFor(gm, 'magneticStorm'));
    gm.state.resources.energy = 2; // fixture: energy 2 is the Risk It defeat boundary
    const result = gm.resolveFinalDilemma('riskIt');
    return { expected: { ending: 'defeat', energy: 0, science: 7 }, actual: { ending: result.ending, energy: gm.state.resources.energy, science: gm.state.resources.science } };
});

// ── 12.4 Play it Safe (Talos-IA passive applied before the dilemma) ──
check('12.4 Play it Safe on Talos-IA: Day 3 passive before the dilemma, then -4 science +2 energy', () => {
    // phoebus/talos: energy 6, science 3, integrity 7, lifeSupport 7. Passive: +1 on Days 1, 2, 3 -> science 6 before the choice.
    const log = playMatch({ ship: 'talos', artifact: 'phoebus', crew: ['danko', 'candy'], picks: ['quietDay', 'cabinStress', 'magneticStorm'], dilemma: 'playItSafe' });
    return {
        expected: { dilemma: true, scienceBeforeChoice: 6, resources: { energy: 8, lifeSupport: 7, integrity: 7, science: 2 }, ending: 'professionalFailure' },
        actual: { dilemma: log.dilemmaPresented, scienceBeforeChoice: log.scienceAfterDraw[3], resources: snap(log.gm), ending: log.final.ending }
    };
});

check('12.4 Play it Safe on a non-Talos ship: no passive, science floors at 0', () => {
    const log = playMatch({ ship: 'hercules', artifact: 'phoebus', crew: ['candy'], picks: ['quietDay', 'cabinStress', 'magneticStorm'], dilemma: 'playItSafe' });
    return {
        expected: { scienceBeforeChoice: 3, resources: { energy: 7, lifeSupport: 7, integrity: 8, science: 0 }, ending: 'professionalFailure' },
        actual: { scienceBeforeChoice: log.scienceAfterDraw[3], resources: snap(log.gm), ending: log.final.ending }
    };
});

// ── 12.5 Risk It ──
check('12.5 Risk It: +2 science, -2 energy, Scientific Success', () => {
    const log = playMatch({ ship: 'hercules', artifact: 'phoebus', crew: ['candy'], picks: ['quietDay', 'cabinStress', 'magneticStorm'], dilemma: 'riskIt' });
    return {
        expected: { dilemma: true, resources: { energy: 3, lifeSupport: 7, integrity: 8, science: 5 }, ending: 'scientificSuccess' },
        actual: { dilemma: log.dilemmaPresented, resources: snap(log.gm), ending: log.final.ending }
    };
});

// ── 12.6 Normal Day 3 ──
check('12.6 normal event on Day 3: no dilemma, ending right after Day 3', () => {
    const log = playMatch({ ship: 'hercules', artifact: 'lynceus', crew: ['jan'], picks: ['quietDay', 'cabinStress', 'radiationLeak'] });
    return {
        expected: { dilemma: false, screen: 'ending', ending: 'professionalFailure', day: 3, phase: 'ending', stormDrawn: false },
        actual: { dilemma: log.dilemmaPresented, screen: log.final.screen, ending: log.final.ending, day: log.gm.state.day, phase: log.gm.state.phase, stormDrawn: log.gm.state.stormDrawn }
    };
});

// ── 12.7 Three non-defeat endings ──
check('12.7 Professional Failure match (science 2)', () => {
    const log = playMatch({ ship: 'hercules', artifact: 'lynceus', crew: ['candy'], picks: ['quietDay', 'cabinStress', 'fuelLeak'], inputs: { 3: 'success' } });
    return { expected: { ending: 'professionalFailure', science: 2 }, actual: { ending: log.final.ending, science: log.gm.state.resources.science } };
});
check('12.7 Scientific Success match (science 5)', () => {
    const log = playMatch({ ship: 'hercules', artifact: 'prometheus', crew: ['candy'], picks: ['quietDay', 'cabinStress', 'fuelLeak'], inputs: { 3: 'success' } });
    return { expected: { ending: 'scientificSuccess', science: 5 }, actual: { ending: log.final.ending, science: log.gm.state.resources.science } };
});
check('12.7 Historic Discovery match (science 10)', () => {
    // prometheus/talos: science 5 + 3 passive + 2 from Risk It = 10.
    const log = playMatch({ ship: 'talos', artifact: 'prometheus', crew: ['danko', 'candy'], picks: ['quietDay', 'cabinStress', 'magneticStorm'], dilemma: 'riskIt' });
    return { expected: { ending: 'historicDiscovery', science: 10 }, actual: { ending: log.final.ending, science: log.gm.state.resources.science } };
});

// ── 12.8 Catastrophe table (explicit expectations from Requirements 3 and 13) ──
const START = { energy: 10, lifeSupport: 10, integrity: 10, science: 0 };
const TRAVEL = { 'Pegaso-I': 2, 'Hércules-IV': 3, 'Talos-IA': 2 };
const EXTRACTION = { 'MIS-Lynceus': { cost: 1, gain: 2 }, 'SAL-Phoebus': { cost: 2, gain: 3 }, 'D2C2-Prometheus': { cost: 3, gain: 5 } };
const CATASTROPHE_TABLE = [
    ['MIS-Lynceus', 'Pegaso-I', 2, 3], ['MIS-Lynceus', 'Hércules-IV', 1, 1], ['MIS-Lynceus', 'Talos-IA', 1, 2],
    ['SAL-Phoebus', 'Pegaso-I', 4, 5], ['SAL-Phoebus', 'Hércules-IV', 2, 3], ['SAL-Phoebus', 'Talos-IA', 3, 3],
    ['D2C2-Prometheus', 'Pegaso-I', 7, 7], ['D2C2-Prometheus', 'Hércules-IV', 4, 4], ['D2C2-Prometheus', 'Talos-IA', 6, 7]
];
// Net signed difference per resource, zero entries omitted.
const netDiff = (before, after) => Object.fromEntries(Object.keys(after).filter(k => after[k] !== before[k]).map(k => [k, after[k] - before[k]]));
for (const [artifact, ship, integrityLoss, lifeSupportLoss] of CATASTROPHE_TABLE) {
    check(`12.8 Catastrophe ${artifact} / ${ship}`, () => {
        const gm = newGame(ids[ship], ids[artifact]);
        const started = snap(gm);
        const result = gm.beginCatastrophe();
        const expectedResources = {
            energy: 10 - TRAVEL[ship] - EXTRACTION[artifact].cost, lifeSupport: 10 - lifeSupportLoss,
            integrity: 10 - integrityLoss, science: EXTRACTION[artifact].gain
        };
        const expectedChanges = netDiff(START, expectedResources);
        return {
            expected: { started: START, ok: true, resources: expectedResources, resultResources: expectedResources, changes: expectedChanges, status: 'active' },
            actual: { started, ok: result.ok, resources: snap(gm), resultResources: result.resources, changes: result.changes, status: gm.state.status }
        };
    });
}
check('12.2/13.1 all nine ship/artifact pairs start at 10/10/10/0', () => {
    const actual = [];
    for (const artifact of Object.keys(EXTRACTION)) for (const ship of Object.keys(TRAVEL)) actual.push(snap(newGame(ids[ship], ids[artifact])));
    return { expected: actual.map(() => START), actual };
});

// ── 13.8 Defeat during the Catastrophe: remaining steps skipped ──
check('13.8 defeat during travel skips extraction and damage', () => {
    const gm = newGame('pegaso', 'prometheus');
    gm.state.resources.energy = 2; // fixture: travel cost 2 empties energy
    const result = gm.beginCatastrophe();
    const day = gm.beginDay(0);
    return {
        expected: { screen: 'ending', ending: 'defeat', status: 'defeat', resources: { energy: 0, lifeSupport: 10, integrity: 10, science: 0 }, changes: { energy: -2 }, dayOk: false },
        actual: { screen: result.screen, ending: result.ending, status: gm.state.status, resources: snap(gm), changes: result.changes, dayOk: day.ok }
    };
});
check('13.8 defeat during extraction skips science gain and damage', () => {
    const gm = newGame('pegaso', 'lynceus');
    gm.state.resources.energy = 3; // fixture: travel 2 leaves 1, extraction cost 1 empties energy
    const result = gm.beginCatastrophe();
    const day = gm.beginDay(0);
    return {
        expected: { screen: 'ending', ending: 'defeat', status: 'defeat', resources: { energy: 0, lifeSupport: 10, integrity: 10, science: 0 }, changes: { energy: -3 }, dayOk: false },
        actual: { screen: result.screen, ending: result.ending, status: gm.state.status, resources: snap(gm), changes: result.changes, dayOk: day.ok }
    };
});

// ── 13.10 Invalid stage data: no mutation ──
check('13.10 invalid stage data returns invalid-stage-data and changes nothing', () => {
    const gm = newGame('pegaso', 'lynceus');
    const before = snap(gm);
    const original = shipsData.pegaso.travelEnergyCost;
    let result;
    try {
        shipsData.pegaso.travelEnergyCost = undefined; // fixture: missing travel cost
        result = gm.beginCatastrophe();
    } finally {
        shipsData.pegaso.travelEnergyCost = original;
    }
    return {
        expected: { ok: false, error: 'invalid-stage-data', resources: before, status: 'active', phase: null },
        actual: { ok: result.ok, error: result.error, resources: snap(gm), status: gm.state.status, phase: gm.state.phase }
    };
});

const sortKeys = o => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));
// ── 13.5 to 13.7 changes equal the net difference ──
check('13.5-13.7 changes equal the net difference for the Catastrophe, a Day and the dilemma', () => {
    const gm = newGame('hercules', 'phoebus', ['candy']);
    let before = snap(gm);
    const cat = gm.beginCatastrophe();
    let after = snap(gm);
    const catRow = { changes: cat.changes, diff: netDiff(before, after) };
    before = snap(gm);
    const day1 = gm.beginDay(valueFor(gm, 'quietDay')); gm.endDay();
    const quiet = { changes: day1.changes, diff: netDiff(before, snap(gm)) };
    before = snap(gm);
    const day2 = gm.beginDay(valueFor(gm, 'fuelLeak')); // Candy aboard, no Najo: pending
    const pendingNoChange = JSON.stringify(day2.changes);
    const day2done = gm.submitResolutionInput('failure'); gm.endDay();
    const fuel = { changes: day2done.changes, diff: netDiff(before, snap(gm)), pendingNoChange };
    before = snap(gm);
    gm.beginDay(valueFor(gm, 'magneticStorm'));
    const dilemma = gm.resolveFinalDilemma('riskIt');
    const storm = { changes: dilemma.changes, diff: netDiff(before, snap(gm)) };
    const expected = [catRow.diff, quiet.diff, fuel.diff, storm.diff].map(sortKeys);
    return {
        expected: { rows: expected, pending: '{}', fuelDiff: { energy: -2 }, stormDiff: sortKeys({ energy: -2, science: 2 }) },
        actual: { rows: [catRow.changes, quiet.changes, fuel.changes, storm.changes].map(sortKeys), pending: fuel.pendingNoChange, fuelDiff: fuel.diff, stormDiff: sortKeys(storm.diff) }
    };
});

// ── 12.9 Crew x Resolution_Input matrix per Event_Pool event ──
// mitigator: crew id that resolves the event automatically (null: no crew effect).
const EVENT_CASES = {
    quietDay: { mitigator: null, absent: { success: {}, failure: {} }, present: {} },
    cabinStress: { mitigator: 'candy', absent: { success: { lifeSupport: -2 }, failure: { lifeSupport: -2 } }, present: {} },
    radiationLeak: { mitigator: 'jan', absent: { success: {}, failure: { lifeSupport: -2 } }, present: {} },
    fuelLeak: { mitigator: 'najo', absent: { success: { energy: -1 }, failure: { energy: -2 } }, present: {} },
    signalLoss: { mitigator: 'danko', absent: { success: {}, failure: { energy: -2 } }, present: {} }
};
for (const [eventId, def] of Object.entries(EVENT_CASES)) {
    for (const crewState of ['present', 'absent']) {
        for (const input of ['success', 'failure']) {
            check(`12.9 ${eventId}, crew ${crewState}, input ${input}`, () => {
                const crewId = crewState === 'present' && def.mitigator ? def.mitigator : ['najo', 'candy', 'jan', 'danko'].find(c => c !== def.mitigator);
                const gm = newGame('hercules', 'lynceus', [crewId]);
                gm.beginCatastrophe();
                const start = snap(gm);
                const drawn = gm.beginDay(valueFor(gm, eventId));
                const afterDraw = snap(gm);
                const expectedDelta = crewState === 'present' && def.mitigator ? def.present : def.absent[input];
                const needsInput = crewState === 'absent' && ['radiationLeak', 'fuelLeak', 'signalLoss'].includes(eventId);
                const late = gm.submitResolutionInput(input); // accepted only when the event was pending
                const expected = { ...start };
                for (const [k, v] of Object.entries(expectedDelta)) expected[k] = Math.max(0, expected[k] + v);
                return {
                    expected: { pending: needsInput, unchangedBeforeInput: true, resources: expected, lateInputAccepted: needsInput },
                    actual: { pending: !!drawn.pending, unchangedBeforeInput: JSON.stringify(afterDraw) === JSON.stringify(drawn.pending ? start : afterDraw), resources: snap(gm), lateInputAccepted: !!late.ok }
                };
            });
        }
    }
}
check('12.9 signalLoss on Talos-IA with Danko aboard still asks for a Resolution_Input', () => {
    const gm = newGame('talos', 'lynceus', ['danko', 'najo']);
    gm.beginCatastrophe();
    const start = snap(gm);
    const drawn = gm.beginDay(valueFor(gm, 'signalLoss'));
    // Talos-IA passive (+1 science) is applied at the Day start, before the draw.
    return {
        expected: { pending: true, resources: { ...start, science: start.science + 1 }, startChanges: { science: 1 }, changes: {} },
        actual: { pending: !!drawn.pending, resources: snap(gm), startChanges: drawn.startChanges, changes: drawn.changes }
    };
});

// ── 12.10 Event selection invariants over many seeded random sequences ──
function mulberry32(seed) {
    return () => {
        seed = (seed + 0x6D2B79F5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
// Plays a match using only the random source for event choice; successes only. Returns what was drawn.
function randomMatch(seed) {
    const rand = mulberry32(seed);
    const ship = ['pegaso', 'hercules', 'talos'][seed % 3];
    const gm = newGame(ship, 'lynceus');
    gm.events.random = rand; // injected deterministic source
    gm.beginCatastrophe();
    const drawn = [];
    let day3Candidates = null;
    for (let day = 1; day <= 3; day++) {
        if (day === 3) day3Candidates = gm.events.getCandidatesForDay(3).length;
        const result = gm.beginDay();
        if (!result.ok) { drawn.push({ day, error: result.error }); break; }
        drawn.push({ day, id: result.eventId ?? gm.state.usedEventIds.at(-1), storm: result.screen === 'dilemma' });
        if (result.screen === 'ending') break;
        if (result.screen === 'dilemma') break;
        if (result.pending) gm.submitResolutionInput('success');
        if (gm.state.status !== 'active') break;
        gm.endDay();
    }
    return { drawn, day3Candidates };
}
const SEEDS = Array.from({ length: 300 }, (_, i) => i + 1);
check('12.10 Magnetic Storm is never drawn on Day 1 or Day 2 (300 seeds)', () => {
    const bad = SEEDS.filter(s => randomMatch(s).drawn.some(d => d.day < 3 && (d.storm || d.id === 'magneticStorm')));
    return { expected: [], actual: bad };
});
check('12.10 no Event_Pool event is drawn twice in one run (300 seeds)', () => {
    const bad = SEEDS.filter(s => {
        const poolIds = randomMatch(s).drawn.filter(d => d.id && d.id !== 'magneticStorm').map(d => d.id);
        return new Set(poolIds).size !== poolIds.length;
    });
    return { expected: [], actual: bad };
});
check('12.10 Day 3 has exactly 4 candidates after two normal events (300 seeds)', () => {
    const bad = SEEDS.filter(s => { const m = randomMatch(s); return m.drawn.length >= 2 && m.day3Candidates !== null && m.day3Candidates !== 4; });
    return { expected: [], actual: bad };
});
check('12.10 the storm is drawn on Day 3 for some seeds and normal events for others', () => {
    const outcomes = new Set(SEEDS.map(s => { const d = randomMatch(s).drawn.find(x => x.day === 3); return d ? (d.storm ? 'storm' : 'normal') : 'none'; }));
    return { expected: ['normal', 'storm'], actual: [...outcomes].filter(o => o !== 'none').sort() };
});
check('12.10 same random values give the same event sequence', () => {
    return { expected: JSON.stringify(randomMatch(7)), actual: JSON.stringify(randomMatch(7)) };
});

// ── 12.11 Talos-IA passive: +3 total ──
check('12.11 Talos-IA adds exactly 3 science over a match compared with a non-Talos ship', () => {
    const match = ship => playMatch({ ship, artifact: 'lynceus', crew: ['danko', 'jan'], picks: ['quietDay', 'cabinStress', 'radiationLeak'] });
    const talos = match('talos'), pegaso = match('pegaso');
    return {
        expected: { diff: 3, ending: 'scientificSuccess' },
        actual: { diff: talos.gm.state.resources.science - pegaso.gm.state.resources.science, ending: talos.final.ending }
    };
});
check('12.11 Talos-IA passive: +1 in startChanges at the start of Days 1, 2 and 3, before the draw, never in changes or endDay', () => {
    const gm = newGame('talos', 'lynceus', ['danko', 'jan']);
    gm.beginCatastrophe();
    const s0 = gm.state.resources.science;
    const rows = [];
    for (const [day, id] of [[1, 'quietDay'], [2, 'cabinStress'], [3, 'magneticStorm']]) {
        const beforeDay = gm.state.resources.science;
        const drawn = gm.beginDay(valueFor(gm, id));
        const afterDraw = gm.state.resources.science;
        const row = {
            day,
            startChanges: drawn.startChanges, startScience: drawn.startResources?.science, expectedStart: beforeDay + 1,
            changesHasScience: 'science' in (drawn.changes ?? {}), afterDraw
        };
        if (day < 3) { // Quiet Day and Cabin Stress (Jan/Danko aboard, no Candy) have no science effect
            const endBefore = gm.state.resources.science;
            const ended = gm.endDay();
            row.endDayScienceUnchanged = gm.state.resources.science === endBefore && !('science' in (ended.changes ?? {}));
        } else row.screen = drawn.screen;
        rows.push(row);
    }
    const expected = [
        { day: 1, startChanges: { science: 1 }, startScience: s0 + 1, expectedStart: s0 + 1, changesHasScience: false, afterDraw: s0 + 1, endDayScienceUnchanged: true },
        { day: 2, startChanges: { science: 1 }, startScience: s0 + 2, expectedStart: s0 + 2, changesHasScience: false, afterDraw: s0 + 2, endDayScienceUnchanged: true },
        { day: 3, startChanges: { science: 1 }, startScience: s0 + 3, expectedStart: s0 + 3, changesHasScience: false, afterDraw: s0 + 3, screen: 'dilemma' }
    ];
    return { expected, actual: rows };
});
check('12.11 Talos-IA total is exactly +3 in startChanges over Days 1-3 and 0 on every other ship', () => {
    const total = ship => {
        const log = playMatch({ ship, artifact: 'lynceus', crew: DEFAULT_CREW[ship], picks: ['quietDay', 'cabinStress', 'radiationLeak'] });
        return Object.values(log.startChanges).reduce((n, c) => n + (c?.science ?? 0), 0);
    };
    return { expected: { talos: 3, pegaso: 0, hercules: 0 }, actual: { talos: total('talos'), pegaso: total('pegaso'), hercules: total('hercules') } };
});
check('12.11 non-Talos match has empty startChanges on every Day', () => {
    const log = playMatch({ ship: 'hercules', artifact: 'lynceus', crew: ['candy'], picks: ['quietDay', 'cabinStress', 'fuelLeak'], inputs: { 3: 'success' } });
    return { expected: { 1: {}, 2: {}, 3: {} }, actual: log.startChanges };
});
check('12.11 Quiet Day on Talos-IA: changes {} and startChanges { science: 1 }', () => {
    const gm = newGame('talos', 'lynceus', ['danko', 'najo']);
    gm.beginCatastrophe();
    const before = snap(gm);
    const day = gm.beginDay(valueFor(gm, 'quietDay'));
    return {
        expected: { changes: {}, startChanges: { science: 1 }, resources: { ...before, science: before.science + 1 } },
        actual: { changes: day.changes, startChanges: day.startChanges, resources: snap(gm) }
    };
});
check('12.11 Talos-IA net difference of a Day equals startChanges plus changes', () => {
    const gm = newGame('talos', 'lynceus', ['danko', 'jan']);
    gm.beginCatastrophe();
    gm.beginDay(valueFor(gm, 'quietDay')); gm.endDay();
    const before = snap(gm);
    const drawn = gm.beginDay(valueFor(gm, 'cabinStress')); // no Candy: lifeSupport -2
    const summed = { ...drawn.startChanges };
    for (const [k, v] of Object.entries(drawn.changes)) summed[k] = (summed[k] ?? 0) + v;
    const ended = gm.endDay();
    return {
        expected: { net: sortKeys(netDiff(before, snap(gm))), startChanges: { science: 1 }, changes: { lifeSupport: -2 }, endDayResources: snap(gm) },
        actual: { net: sortKeys(summed), startChanges: drawn.startChanges, changes: drawn.changes, endDayResources: ended.resources }
    };
});
check('12.11 getEnding() has no stats key', () => {
    const log = playMatch({ ship: 'hercules', artifact: 'lynceus', crew: ['candy'], picks: ['quietDay', 'cabinStress', 'fuelLeak'], inputs: { 3: 'success' } });
    const ending = log.gm.getEnding();
    return { expected: { hasEnding: true, hasStats: false }, actual: { hasEnding: !!ending, hasStats: !!ending && 'stats' in ending } };
});

// ── 12.12 Zero daily consumption ──
check('12.12 daily consumption constant is 0 for every resource', () => ({
    expected: { energy: 0, lifeSupport: 0, integrity: 0, science: 0 }, actual: { ...DAILY_CONSUMPTION }
}));
check('12.12 no resource changes at the end of a Day on non-Talos ships', () => {
    const diffs = [];
    for (const ship of ['pegaso', 'hercules']) {
        const gm = newGame(ship, 'lynceus', ship === 'pegaso' ? ['candy', 'jan'] : ['candy']);
        gm.beginCatastrophe();
        for (const [day, id] of [[1, 'quietDay'], [2, 'cabinStress'], [3, 'fuelLeak']]) {
            gm.beginDay(valueFor(gm, id));
            if (gm.state.phase === 'resolution-pending') gm.submitResolutionInput('success');
            const before = snap(gm);
            gm.endDay();
            const after = snap(gm);
            if (JSON.stringify(before) !== JSON.stringify(after)) diffs.push({ ship, day, before, after });
        }
    }
    return { expected: [], actual: diffs };
});

// ── 24 Image paths (same checks as the node:test suite, no DOM) ──
const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const imageReport = checkImagePaths(ROOT);
for (const { source, path: imagePath } of collectReachableImagePaths(ROOT)) {
    check(`24.2 image path ${imagePath} (${source})`, () => {
        const failure = imageReport.failures.find(f => f.source === source && f.path === imagePath);
        return {
            expected: { path: imagePath, ok: true },
            actual: failure ? { path: imagePath, ok: false, reason: failure.reason, closest: failure.closest } : { path: imagePath, ok: true }
        };
    });
}
check('24.4 Asset_Map coverage', () => {
    const problems = checkAssetMapCoverage(assetsData, {
        crewIds: crewData.map(c => c.id), shipIds: Object.keys(shipsData), eventIds: Object.keys(eventsData),
        endingKeys: ['professionalFailure', 'scientificSuccess', 'historicDiscovery']
    });
    return {
        expected: { problems: [], artifact: null, defeat: null, anyArtifactsGroup: false },
        actual: { problems, artifact: getImage('artifacts', 'lynceus'), defeat: getImage('endings', 'defeat'), anyArtifactsGroup: 'artifacts' in assetsData }
    };
});
check('23.1 no Image_Path has a leading slash or an unencoded space', () => {
    const bad = collectReachableImagePaths(ROOT).filter(p => p.path.startsWith('/') || /\s/.test(p.path)).map(p => p.path);
    return { expected: [], actual: bad };
});
check('12.2/24 Launch_Screen changes no resource: startGame + beginCatastrophe equals the Catastrophe resources', () => {
    const gm = newGame('hercules', 'phoebus', ['candy']);
    const result = gm.beginCatastrophe();
    return { expected: snap(gm), actual: result.resources };
});
const ENDING_TEXTS = {
    professionalFailure: 'The press begins to question whether giving you command of such a critical mission was a mistake. The data you recovered proved barely useful, and your work fades into obscurity.',
    scientificSuccess: 'You are praised by critics for proving your ability to lead an expedition of this magnitude; every major science magazine wants your exclusive report.',
    historicDiscovery: 'You proved that 3I/Nyx was not what it seemed—confirming we are not alone...'
};
check('19.2/19.3 getEnding(): three endings keep their GDD text with visual image, defeat keeps terminal', () => {
    const actual = {};
    for (const type of [...Object.keys(ENDING_TEXTS), 'defeat']) {
        const gm = newGame('hercules', 'lynceus', ['candy']);
        gm.state.endingType = type; // fixture: select the ending directly
        const e = gm.getEnding();
        actual[type] = { text: e?.text, visual: e?.visual };
    }
    const expected = Object.fromEntries([...Object.entries(ENDING_TEXTS).map(([k, text]) => [k, { text, visual: 'image' }]), ['defeat', { text: '', visual: 'terminal' }]]);
    return { expected, actual };
});

// ── Runner ──
let passed = 0;
const failures = [];
for (const { name, fn } of checks) {
    let result;
    try {
        const { expected, actual } = fn();
        result = { name, pass: JSON.stringify(expected) === JSON.stringify(actual), expected, actual };
    } catch (error) {
        result = { name, pass: false, expected: 'no exception', actual: String(error?.stack ?? error) };
    }
    if (result.pass) passed++; else failures.push(result);
}
for (const f of failures) {
    console.log(`FAIL ${f.name}\n  expected: ${JSON.stringify(f.expected)}\n  actual:   ${JSON.stringify(f.actual)}`);
}
if (failures.length > 0) {
    console.log(`${passed}/${checks.length} checks passed`);
    process.exit(1);
}
console.log(`${passed}/${checks.length} checks passed`);
