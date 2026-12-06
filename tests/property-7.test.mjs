import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SHIPS, ARTIFACTS, mulberry32, pick, seeds, validRosters, buildGame } from './helpers/helpers.mjs';

// Plays one full match with random draws and inputs. Instruments the passive and the surrounding steps
// to record when the passive fires (and what it adds to science), without altering behavior.
function playInstrumented(ship, artifact, roster, rng) {
    const g = buildGame(ship, artifact, roster);
    assert.equal(g.started, true, `startGame failed for ${ship}/${artifact}/${roster.join('+')}`);
    const gm = g.game;
    const log = []; // ordered markers
    const passives = []; // { day, delta, afterConsumption, beforeEvent }
    const science = () => gm.getState().resources.science;

    const origPassive = gm._applyShipPassive.bind(gm);
    gm._applyShipPassive = () => {
        const before = science();
        origPassive();
        const entry = { day: gm.getState().day, delta: science() - before, order: log.slice() };
        passives.push(entry);
        log.push('passive');
    };
    const origConsume = gm.resources.consumeDailyConsumption.bind(gm.resources);
    gm.resources.consumeDailyConsumption = () => { log.push('consumption'); return origConsume(); };
    const origResolve = gm.events.resolveEvent.bind(gm.events);
    gm.events.resolveEvent = (...a) => { log.push('resolveEvent'); return origResolve(...a); };
    const origDilemma = gm.events.resolveFinalDilemma.bind(gm.events);
    gm.events.resolveFinalDilemma = (...a) => { log.push('dilemma'); return origDilemma(...a); };
    const origDraw = gm.events.drawDailyEvent.bind(gm.events);
    gm.events.drawDailyEvent = (...a) => { log.push('draw'); return origDraw(...a); };

    // Per-endDay science delta captured around the call (days 1-2).
    const endDayDeltas = [];
    const origEnd = gm.endDay.bind(gm);
    gm.endDay = () => {
        const day = gm.getState().day;
        const before = science();
        const r = origEnd();
        endDayDeltas.push({ day, delta: science() - before, ok: r.ok });
        return r;
    };

    const dayResults = []; // every successful beginDay result
    const origBegin = gm.beginDay.bind(gm);
    gm.beginDay = (...a) => { const r = origBegin(...a); if (r.ok) dayResults.push(r); return r; };
    let step = g.beginCatastrophe();
    let guard = 0;
    while (step.ok && step.screen !== 'ending' && guard++ < 20) {
        if (step.screen === 'catastrophe' || (step.screen === 'day' && step.text === undefined)) {
            step = g.beginDay(rng());
        } else if (step.screen === 'resolution-pending') {
            step = g.submitResolutionInput(rng() < 0.5 ? 'success' : 'failure');
        } else if (step.screen === 'dilemma') {
            step = g.resolveFinalDilemma(rng() < 0.5 ? 'playItSafe' : 'riskIt');
        } else if (step.screen === 'day') {
            step = g.endDay();
        } else {
            assert.fail(`unexpected step ${JSON.stringify(step)}`);
        }
        assert.ok(step.ok, `flow error ${JSON.stringify(step)}`);
    }
    assert.equal(step.screen, 'ending');
    return { gm, passives, endDayDeltas, dayResults, ending: gm.getState().endingType, log };
}

// Feature: survival-narrative-core, Property 7: Talos-IA passive totals exactly 3 science per run, at the specified timings
// **Validates: Requirements 2.3, 2.4, 2.5, 2.6, 12.10**
test('Property 7: Talos-IA passive runs inside beginDay before the draw, once per Day; total 3 unless cut short', () => {
    let fullRuns = 0;
    for (const seed of seeds(250)) {
        const rng = mulberry32(seed * 104729);
        const artifact = pick(rng, ARTIFACTS);
        const roster = pick(rng, validRosters('talos')); // always includes Danko
        assert.ok(roster.includes('danko'));
        const ctx = `seed ${seed} talos/${artifact}/${roster.join('+')}`;
        const r = playInstrumented('talos', artifact, roster, rng);
        // At most one passive per day, only on days 1..3, each adding exactly +1.
        const days = r.passives.map(p => p.day);
        assert.equal(new Set(days).size, days.length, `${ctx}: more than one passive in a day (${days})`);
        for (const p of r.passives) {
            assert.ok([1, 2, 3].includes(p.day), `${ctx}: passive on day ${p.day}`);
            assert.equal(p.delta, 1, `${ctx}: passive delta ${p.delta}`);
            // The passive precedes this Day's draw: exactly (day - 1) draws happened before it.
            const draws = p.order.filter(m => m === 'draw').length;
            assert.equal(draws, p.day - 1, `${ctx}: Day ${p.day} passive after its own draw (${p.order})`);
            // No event or dilemma resolution of this Day happened before it.
            const resolutions = p.order.filter(m => m === 'resolveEvent' || m === 'dilemma').length;
            assert.ok(resolutions <= p.day - 1, `${ctx}: Day ${p.day} passive after an event resolution`);
        }
        // Every Day reported by beginDay carries startChanges { science: 1 } and a startResources snapshot.
        for (const d of r.dayResults) {
            assert.deepEqual(d.startChanges, { science: 1 }, `${ctx}: startChanges`);
            assert.equal(typeof d.startResources.science, 'number', ctx);
        }
        // endDay never changes science: the passive does not run there.
        for (const e of r.endDayDeltas) assert.equal(e.delta, 0, `${ctx}: endDay day ${e.day} science delta ${e.delta}`);
        // 'consumption' is never followed by a passive before the next draw.
        for (const p of r.passives) {
            const lastDraw = p.order.lastIndexOf('draw');
            assert.ok(!p.order.slice(lastDraw + 1).includes('passive'), `${ctx}: two passives between draws`);
        }
        if (r.ending !== 'defeat') {
            assert.deepEqual(days, [1, 2, 3], `${ctx}: passive days`);
            assert.equal(r.passives.reduce((a, p) => a + p.delta, 0), 3, `${ctx}: total passive`);
            assert.equal(r.dayResults.length, 3, ctx);
            assert.equal(r.dayResults.reduce((a, d) => a + (d.startChanges.science ?? 0), 0), 3, `${ctx}: total startChanges`);
            fullRuns++;
        } else {
            assert.ok(r.passives.reduce((a, p) => a + p.delta, 0) <= 3);
        }
    }
    assert.ok(fullRuns > 0, 'no full (non-defeat) Talos-IA runs were exercised');
});
// Feature: survival-narrative-core, Property 7: Talos-IA passive totals exactly 3 science per run, at the specified timings
// **Validates: Requirements 2.3, 2.4, 2.5, 2.6, 12.10**
test('Property 7: Day 3 passive is already applied when the dilemma is presented', () => {
    const roster = validRosters('talos')[0];
    const g = buildGame('talos', ARTIFACTS[0], roster);
    assert.equal(g.beginCatastrophe().ok, true);
    const state = g.game.getState();
    state.resources = { energy: 10, lifeSupport: 10, integrity: 10, science: 2 };
    state.usedEventIds = ['quietDay', 'cabinStress'];
    state.day = 3;
    g.game._drawnDay = 2;
    g.game._passiveDay = 2;
    const candidates = g.game.events.getCandidatesForDay(3);
    const res = g.beginDay((candidates.indexOf('magneticStorm') + 0.5) / candidates.length);
    assert.equal(res.screen, 'dilemma');
    assert.deepEqual(res.startChanges, { science: 1 });
    assert.equal(res.startResources.science, 3);
    assert.equal(state.resources.science, 3);
    assert.deepEqual(res.changes, {}, 'the passive is not part of the stage changes');
});
// Feature: survival-narrative-core, Property 7: Talos-IA passive totals exactly 3 science per run, at the specified timings
// **Validates: Requirements 2.3, 2.4, 2.5, 2.6, 12.10**
test('Property 7: other ships get no passive science and startChanges is empty', () => {
    const others = SHIPS.filter(s => s !== 'talos');
    for (const seed of seeds(250)) {
        const rng = mulberry32(seed * 15485863);
        const ship = pick(rng, others);
        const artifact = pick(rng, ARTIFACTS);
        const roster = pick(rng, validRosters(ship));
        const ctx = `seed ${seed} ${ship}/${artifact}/${roster.join('+')}`;
        const r = playInstrumented(ship, artifact, roster, rng);
        for (const p of r.passives) assert.equal(p.delta, 0, `${ctx}: passive added ${p.delta} on day ${p.day}`);
        for (const e of r.endDayDeltas) assert.equal(e.delta, 0, `${ctx}: endDay day ${e.day} changed science by ${e.delta}`);
        for (const d of r.dayResults) assert.deepEqual(d.startChanges, {}, `${ctx}: startChanges`);
    }
});
// Same loadout and same draw sequence: the passive is the only +3 source that differs between Talos-IA and a baseline.
// Feature: survival-narrative-core, Property 7: Talos-IA passive totals exactly 3 science per run, at the specified timings
// **Validates: Requirements 2.3, 2.4, 2.5, 2.6, 12.10**
test('Property 7: against a non-Talos baseline the passive accounts for exactly +3 science', () => {
    let compared = 0;
    for (const seed of seeds(250)) {
        const artifact = pick(mulberry32(seed), ARTIFACTS);
        const roster = pick(mulberry32(seed + 1), validRosters('talos'));
        const base = pick(mulberry32(seed + 2), ['pegaso', 'hercules']);
        const baseRoster = pick(mulberry32(seed + 3), validRosters(base));
        const t = playInstrumented('talos', artifact, roster, mulberry32(seed * 31));
        const b = playInstrumented(base, artifact, baseRoster, mulberry32(seed * 31));
        if (t.ending === 'defeat') continue;
        assert.equal(t.passives.reduce((a, p) => a + p.delta, 0), 3, `seed ${seed}`);
        assert.equal(b.passives.reduce((a, p) => a + p.delta, 0), 0, `seed ${seed}`);
        compared++;
    }
    assert.ok(compared > 0);
});
