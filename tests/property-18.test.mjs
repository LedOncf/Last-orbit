import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createTypewriter, typeText, typeSequence, skipTyping, cancelTyping, isTyping, onTypingChange, segmentsText, toSegments } from '../src/ui/Typewriter.js';
import { createFakeScheduler, createFakeElement } from './helpers/fakeScheduler.mjs';
import { mulberry32, pick, seeds } from './helpers/helpers.mjs';
beforeEach(() => cancelTyping());
const WORDS = ['alpha', 'Beta 🚀', 'gamma delta', 'e', '🌍🌍', 'The press begins to question', ''];
const randomText = (rng) => Array.from({ length: 1 + Math.floor(rng() * 4) }, () => pick(rng, WORDS)).join(' ');
const NON_STRINGS = [undefined, null, 0, 7, NaN, true, {}, [], () => 'x', Symbol('s')];
// Feature: survival-narrative-core, Property 18: Skip and cancel are idempotent and at most one Typewriter is active
// **Validates: Requirements 17.1, 17.5, 17.9, 17.10, 17.11, 18.8, 18.9, 18.10**
test('Property 18: skip is idempotent, shows the full text and completes exactly once (200 seeded cases)', () => {
    for (const seed of seeds(200)) {
        const rng = mulberry32(seed);
        const text = randomText(rng);
        const total = Array.from(text).length;
        const sched = createFakeScheduler();
        const el = createFakeElement();
        let done = 0;
        const h = typeText(el, text, { scheduler: sched, reducedMotion: false, onDone: () => done++ });
        sched.tick(Math.floor(rng() * (total + 2)));
        const repeats = 1 + Math.floor(rng() * 4);
        for (let i = 0; i < repeats; i++) { h.skip(); if (rng() < 0.5) skipTyping(); }
        sched.tick(5);
        h.cancel(); cancelTyping();
        assert.equal(el.text, text, `seed ${seed}`);
        assert.equal(done, 1, `seed ${seed}: onDone count`);
        assert.equal(sched.count, 0, `seed ${seed}`);
        assert.equal(isTyping(), false, `seed ${seed}`);
    }
});
test('Property 18: cancel is idempotent, stops the timer and never calls onDone (200 seeded cases)', () => {
    for (const seed of seeds(200)) {
        const rng = mulberry32(seed * 3);
        const text = 'x' + randomText(rng) + 'yz';
        const sched = createFakeScheduler();
        const el = createFakeElement();
        let done = 0;
        const h = typeText(el, text, { scheduler: sched, reducedMotion: false, onDone: () => done++ });
        const typed = Math.floor(rng() * (Array.from(text).length - 1));
        sched.tick(typed);
        const shown = el.text;
        for (let i = 0; i < 1 + Math.floor(rng() * 3); i++) { if (rng() < 0.5) h.cancel(); else cancelTyping(); }
        h.skip(); skipTyping();
        sched.tick(50);
        assert.equal(done, 0, `seed ${seed}: onDone after cancel`);
        assert.equal(el.text, shown, `seed ${seed}: text changed after cancel`);
        assert.equal(sched.count, 0, `seed ${seed}`);
        assert.equal(isTyping(), false, `seed ${seed}`);
    }
});
test('Property 18: at most one Typewriter is active; a replaced one never completes (200 seeded cases)', () => {
    for (const seed of seeds(200)) {
        const rng = mulberry32(seed * 5);
        const sched = createFakeScheduler();
        const doneCounts = [];
        const n = 2 + Math.floor(rng() * 4);
        const events = [];
        const off = onTypingChange((running) => events.push(running));
        for (let i = 0; i < n; i++) {
            doneCounts.push(0);
            const idx = i;
            const useSequence = rng() < 0.3;
            const text = 'item ' + randomText(rng) + ' end';
            if (useSequence) typeSequence([{ el: createFakeElement(), text }], { scheduler: sched, reducedMotion: false, onDone: () => doneCounts[idx]++ });
            else typeText(createFakeElement(), text, { scheduler: sched, reducedMotion: false, onDone: () => doneCounts[idx]++ });
            assert.ok(sched.count <= 1, `seed ${seed}: ${sched.count} live timers after start ${i}`);
            assert.equal(isTyping(), true);
            sched.tick(Math.floor(rng() * 3));
        }
        sched.fireAll();
        off();
        assert.deepEqual(doneCounts, [...Array(n - 1).fill(0), 1], `seed ${seed}: only the last typewriter may complete`);
        assert.equal(isTyping(), false);
        assert.equal(events[events.length - 1], false, `seed ${seed}: last notification`);
    }
});
test('Property 18: Reduced_Motion never creates a timer and completes once (200 seeded cases)', () => {
    for (const seed of seeds(200)) {
        const rng = mulberry32(seed * 11);
        const text = randomText(rng);
        const sched = createFakeScheduler();
        const el = createFakeElement();
        const els = [createFakeElement(), createFakeElement()];
        let done = 0, seqDone = 0;
        typeText(el, text, { scheduler: sched, reducedMotion: true, onDone: () => done++ });
        typeSequence([{ el: els[0], text }, { el: els[1], text: 'two' }], { scheduler: sched, reducedMotion: true, onDone: () => seqDone++ });
        assert.equal(sched.created, 0, `seed ${seed}`);
        assert.equal(el.text, text);
        assert.deepEqual(els.map((e) => e.text), [text, 'two']);
        assert.equal(done, 1);
        assert.equal(seqDone, 1);
        assert.equal(isTyping(), false);
    }
});
test('Property 18: empty and non-string input completes once with no timer and no active typewriter', () => {
    for (const seed of seeds(100)) {
        const rng = mulberry32(seed);
        const input = rng() < 0.3 ? '' : pick(rng, NON_STRINGS);
        const sched = createFakeScheduler();
        const el = createFakeElement();
        let done = 0;
        const h = typeText(el, input, { scheduler: sched, reducedMotion: false, onDone: () => done++ });
        h.skip(); h.cancel(); skipTyping(); cancelTyping();
        assert.equal(done, 1, `seed ${seed}: ${String(typeof input)}`);
        assert.equal(sched.created, 0);
        assert.equal(el.text, '');
        assert.equal(isTyping(), false);
        assert.deepEqual(toSegments(input), []);
        assert.equal(segmentsText(toSegments(input)), '');
    }
});
test('Property 18: the state machine ends in exactly one terminal state', () => {
    const sched = createFakeScheduler();
    let done = 0;
    const tw = createTypewriter({ segments: toSegments('abc'), scheduler: sched, reducedMotion: false, onDone: () => done++ });
    tw.start(); tw.start();
    assert.equal(sched.count, 1);
    tw.skip(); tw.skip(); tw.cancel(); tw.tick();
    assert.equal(tw.state, 'skipped');
    assert.equal(done, 1);
    const tw2 = createTypewriter({ segments: toSegments('abc'), scheduler: sched, reducedMotion: false, onDone: () => done++ });
    tw2.start(); tw2.cancel(); tw2.skip(); tw2.tick();
    assert.equal(tw2.state, 'cancelled');
    assert.equal(done, 1);
});
