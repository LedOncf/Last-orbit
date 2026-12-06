import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { typeText, typeSequence, cancelTyping, isTyping, skipTyping } from '../src/ui/Typewriter.js';
import { createFakeScheduler, createFakeElement } from './helpers/fakeScheduler.mjs';
beforeEach(() => cancelTyping());
// Requirements 16.x, 18.x: edge input
test('empty and non-string input run onDone exactly once and create no timer', () => {
    for (const input of ['', undefined, null, 42, {}, [], true]) {
        const sched = createFakeScheduler();
        const el = createFakeElement();
        let done = 0;
        typeText(el, input, { scheduler: sched, reducedMotion: false, onDone: () => done++ });
        assert.equal(done, 1, `onDone for ${String(input)}`);
        assert.equal(sched.created, 0, 'no timer');
        assert.equal(el.text, '');
        assert.equal(isTyping(), false);
    }
});
test('Reduced_Motion shows the full text at once with no timer', () => {
    const sched = createFakeScheduler();
    const el = createFakeElement();
    let done = 0;
    typeText(el, 'Hello 🚀 world', { scheduler: sched, reducedMotion: true, onDone: () => done++ });
    assert.equal(el.text, 'Hello 🚀 world');
    assert.equal(sched.created, 0);
    assert.equal(done, 1);
    assert.equal(isTyping(), false);
});
test('typing reveals one code point per tick and finishes with onDone once', () => {
    const sched = createFakeScheduler();
    const el = createFakeElement();
    let done = 0;
    typeText(el, 'a🚀b', { scheduler: sched, reducedMotion: false, onDone: () => done++ });
    assert.equal(isTyping(), true);
    assert.equal(el.text, '');
    sched.tick(1); assert.equal(el.text, 'a');
    sched.tick(1); assert.equal(el.text, 'a🚀');
    sched.tick(1); assert.equal(el.text, 'a🚀b');
    assert.equal(done, 1);
    assert.equal(sched.count, 0);
    assert.equal(isTyping(), false);
});
test('the emphasis phrase is rendered in an emphasis span', () => {
    const sched = createFakeScheduler();
    const el = createFakeElement();
    typeText(el, 'Go to Mars now', { phrase: 'Mars', scheduler: sched, reducedMotion: false });
    sched.fireAll();
    assert.equal(el.text, 'Go to Mars now');
    assert.equal(el.emphasized, 'Mars');
});
test('a second typeText cancels the first: its text stays partial and its onDone never runs', () => {
    const sched = createFakeScheduler();
    const a = createFakeElement(), b = createFakeElement();
    let doneA = 0, doneB = 0;
    typeText(a, 'first text', { scheduler: sched, reducedMotion: false, onDone: () => doneA++ });
    sched.tick(3);
    typeText(b, 'second', { scheduler: sched, reducedMotion: false, onDone: () => doneB++ });
    assert.equal(sched.count, 1);
    sched.fireAll();
    assert.equal(a.text, 'fir');
    assert.equal(b.text, 'second');
    assert.equal(doneA, 0);
    assert.equal(doneB, 1);
});
test('typeSequence skip writes every remaining item in full and finishes once', () => {
    const sched = createFakeScheduler();
    const els = [createFakeElement(), createFakeElement(), createFakeElement()];
    let done = 0;
    const handle = typeSequence([
        { el: els[0], text: 'one' }, { el: els[1], text: 'two' }, { el: els[2], text: 'three', phrase: 'hre' }
    ], { scheduler: sched, reducedMotion: false, onDone: () => done++ });
    sched.tick(2);
    assert.equal(els[0].text, 'on');
    handle.skip();
    assert.deepEqual(els.map((e) => e.text), ['one', 'two', 'three']);
    assert.equal(els[2].emphasized, 'hre');
    assert.equal(sched.count, 0);
    assert.equal(done, 1);
    skipTyping(); handle.skip();
    assert.equal(done, 1);
});
test('typeSequence without skip types items in order and finishes once', () => {
    const sched = createFakeScheduler();
    const els = [createFakeElement(), createFakeElement()];
    let done = 0;
    typeSequence([{ el: els[0], text: 'ab' }, { el: els[1], text: 'cd' }], { scheduler: sched, reducedMotion: false, onDone: () => done++ });
    sched.fireAll();
    assert.deepEqual(els.map((e) => e.text), ['ab', 'cd']);
    assert.equal(done, 1);
    assert.equal(isTyping(), false);
});
test('typeSequence cancel stops typing and never calls onDone', () => {
    const sched = createFakeScheduler();
    const el = createFakeElement();
    let done = 0;
    const h = typeSequence([{ el, text: 'abcdef' }], { scheduler: sched, reducedMotion: false, onDone: () => done++ });
    sched.tick(2);
    h.cancel();
    sched.fireAll();
    assert.equal(el.text, 'ab');
    assert.equal(done, 0);
    assert.equal(isTyping(), false);
});
