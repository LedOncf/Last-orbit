import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLaunchTimer, startLaunch, cancelLaunch } from '../src/ui/LaunchTimer.js';
import { createFakeScheduler, createFakeInput } from './helpers/fakeScheduler.mjs';
import { mulberry32, pick, seeds } from './helpers/helpers.mjs';

const DELAY = 2500;
function setup() {
    const sched = createFakeScheduler();
    const input = createFakeInput();
    let advances = 0;
    const timer = createLaunchTimer({ delay: DELAY, onAdvance: () => advances++, listen: input.listen, scheduler: sched });
    return { sched, input, timer, get advances() { return advances; } };
}
const clean = (ctx, msg) => {
    assert.equal(ctx.sched.timeouts.length, 0, `${msg}: live timers`);
    assert.equal(ctx.input.listeners, 0, `${msg}: live listeners`);
};

// Feature: survival-narrative-core, Property 20: Launch advances exactly once and clears timers
// **Validates: Requirements 21.1, 21.2, 21.3, 21.4, 21.5, 23.1, 23.2**
test('Property 20: random interleavings give exactly one advance unless cancelled first, and leave nothing live (300 seeded cases)', () => {
    const OPS = ['advance', 'click', 'key', 'cancel', 'trigger', 'start'];
    for (const seed of seeds(300)) {
        const rng = mulberry32(seed);
        const ctx = setup();
        ctx.timer.start();
        let cancelledFirst = false, advancedFirst = false;
        const steps = 1 + Math.floor(rng() * 10);
        for (let i = 0; i < steps; i++) {
            const op = pick(rng, OPS);
            if (op === 'advance') ctx.sched.advance(Math.floor(rng() * 2 * DELAY));
            else if (op === 'click') ctx.input.click();
            else if (op === 'key') ctx.input.key();
            else if (op === 'cancel') ctx.timer.cancel();
            else if (op === 'trigger') ctx.timer.trigger();
            else ctx.timer.start();
            if (!cancelledFirst && !advancedFirst) {
                if (ctx.timer.state === 'cancelled') cancelledFirst = true;
                if (ctx.timer.state === 'advanced') advancedFirst = true;
            }
        }
        ctx.sched.advance(DELAY * 2); // let any remaining timer expire
        assert.equal(ctx.advances, cancelledFirst ? 0 : 1, `seed ${seed}: advances`);
        clean(ctx, `seed ${seed}`);
        // Repeated calls are idempotent.
        ctx.timer.cancel(); ctx.timer.trigger(); ctx.input.click(); ctx.input.key(); ctx.sched.advance(DELAY);
        assert.equal(ctx.advances, cancelledFirst ? 0 : 1, `seed ${seed}: after repeats`);
        clean(ctx, `seed ${seed} after`);
    }
});

test('Property 20: cancel before or after advance behaves consistently (200 seeded cases)', () => {
    for (const seed of seeds(200)) {
        const rng = mulberry32(seed * 11);
        const ctx = setup();
        ctx.timer.start();
        const cancelBefore = rng() < 0.5;
        const via = pick(rng, ['time', 'click', 'key']);
        const fire = () => { if (via === 'time') ctx.sched.advance(DELAY); else if (via === 'click') ctx.input.click(); else ctx.input.key(); };
        if (cancelBefore) { assert.equal(ctx.timer.cancel(), true); fire(); assert.equal(ctx.advances, 0, `seed ${seed}`); }
        else { fire(); assert.equal(ctx.advances, 1, `seed ${seed}`); assert.equal(ctx.timer.cancel(), false); fire(); assert.equal(ctx.advances, 1, `seed ${seed}`); }
        clean(ctx, `seed ${seed}`);
    }
});

test('delay elapses: advances once, clears the listener', () => {
    const ctx = setup();
    ctx.timer.start();
    ctx.sched.advance(DELAY - 1);
    assert.equal(ctx.advances, 0);
    ctx.sched.advance(1);
    assert.equal(ctx.advances, 1);
    assert.equal(ctx.timer.state, 'advanced');
    clean(ctx, 'expiry');
});

test('click first advances once and clears the timer', () => {
    const ctx = setup();
    ctx.timer.start();
    ctx.input.click();
    assert.equal(ctx.advances, 1);
    ctx.sched.advance(DELAY * 3);
    assert.equal(ctx.advances, 1);
    clean(ctx, 'click');
});

test('key first advances once and clears the timer', () => {
    const ctx = setup();
    ctx.timer.start();
    ctx.input.key('Enter');
    ctx.input.click();
    ctx.sched.advance(DELAY * 3);
    assert.equal(ctx.advances, 1);
    clean(ctx, 'key');
});

test('cancel on screen change: no advance, nothing live; second start is ignored', () => {
    const ctx = setup();
    assert.equal(ctx.timer.start(), true);
    assert.equal(ctx.timer.start(), false);
    assert.equal(ctx.sched.timeouts.length, 1);
    assert.equal(ctx.input.listeners, 1);
    ctx.timer.cancel();
    ctx.input.click(); ctx.sched.advance(DELAY * 2);
    assert.equal(ctx.advances, 0);
    assert.equal(ctx.timer.state, 'cancelled');
    clean(ctx, 'cancel');
});

test('module holder: startLaunch replaces the active timer and cancelLaunch clears it', () => {
    const sched = createFakeScheduler();
    const input = createFakeInput();
    let a = 0, b = 0;
    startLaunch({ delay: DELAY, onAdvance: () => a++, listen: input.listen, scheduler: sched });
    startLaunch({ delay: DELAY, onAdvance: () => b++, listen: input.listen, scheduler: sched });
    assert.equal(sched.timeouts.length, 1);
    assert.equal(input.listeners, 1);
    sched.advance(DELAY);
    assert.deepEqual([a, b], [0, 1]);
    startLaunch({ delay: DELAY, onAdvance: () => a++, listen: input.listen, scheduler: sched });
    cancelLaunch(); cancelLaunch();
    input.click(); sched.advance(DELAY * 2);
    assert.deepEqual([a, b], [0, 1]);
    assert.equal(sched.timeouts.length, 0);
    assert.equal(input.listeners, 0);
});

test('fake scheduler: timeouts fire in time order, including ones created while advancing; intervals unaffected', () => {
    const s = createFakeScheduler();
    const order = [];
    s.setTimeout(() => { order.push('b'); s.setTimeout(() => order.push('c'), 10); }, 20);
    s.setTimeout(() => order.push('a'), 5);
    const cancelled = s.setTimeout(() => order.push('x'), 6);
    s.clearTimeout(cancelled);
    s.advance(30);
    assert.deepEqual(order, ['a', 'b', 'c']);
    assert.equal(s.timeouts.length, 0);
    s.setInterval(() => {}, 10);
    assert.equal(s.count, 1);
});
