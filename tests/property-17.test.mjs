import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { toSegments, segmentsText, segmentsLength, visibleSegments, visiblePrefix, createTypewriter, cancelTyping } from '../src/ui/Typewriter.js';
import { createFakeScheduler } from './helpers/fakeScheduler.mjs';
import { mulberry32, pick, seeds } from './helpers/helpers.mjs';
beforeEach(() => cancelTyping());
const ALPHABET = [...'abcXYZ019 .,;:!?-—\'"()\n', '🚀', '👩‍🚀', 'é', 'ñ', '漢', '🌍', '\u200d', '😀'];
function randomText(rng) {
    const len = Math.floor(rng() * 60);
    let s = '';
    for (let i = 0; i < len; i++) s += pick(rng, ALPHABET);
    return s;
}
// Picks a phrase that exists in the text (or not) on code point boundaries.
function randomPhrase(rng, text) {
    const cps = Array.from(text);
    if (cps.length === 0 || rng() < 0.2) return rng() < 0.5 ? 'absent-phrase' : undefined;
    const a = Math.floor(rng() * cps.length);
    const b = a + 1 + Math.floor(rng() * (cps.length - a));
    return cps.slice(a, b).join('');
}
const hasLoneSurrogate = (s) => /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(s);
// Feature: survival-narrative-core, Property 17: Typewriter round trip
// **Validates: Requirements 16.1, 16.2, 16.3, 16.9, 16.10**
test('Property 17: the typed output is a code point prefix at every step and equals the text at the end (250 seeded strings)', () => {
    for (const seed of seeds(250)) {
        const rng = mulberry32(seed);
        const text = randomText(rng);
        const phrase = randomPhrase(rng, text);
        const segs = toSegments(text, phrase);
        const total = Array.from(text).length;
        const ctx = `seed ${seed} ${JSON.stringify(text)} phrase ${JSON.stringify(phrase)}`;
        assert.equal(segmentsText(segs), text, `${ctx}: segments lose text`);
        assert.equal(segmentsLength(segs), total, ctx);
        assert.ok(segs.filter((s) => s.emphasis).length <= 1, ctx);
        for (const s of segs) if (s.emphasis) assert.equal(s.text, phrase, ctx);
        // Pure layer: every step shows a prefix, without splitting a code point, and emphasis stays whole-or-prefix.
        let prevLen = 0;
        for (let step = 0; step <= total + 2; step++) {
            const shown = segmentsText(visibleSegments(segs, step));
            assert.equal(shown, visiblePrefix(text, step), `${ctx} step ${step}`);
            assert.ok(text.startsWith(shown), `${ctx} step ${step}: not a prefix`);
            assert.ok(!hasLoneSurrogate(shown), `${ctx} step ${step}: split code point`);
            const len = Array.from(shown).length;
            assert.equal(len, Math.min(step, total), `${ctx} step ${step}`);
            assert.ok(len >= prevLen, ctx);
            prevLen = len;
        }
        // State machine driven by a fake scheduler writes the same prefixes and ends with exactly the full text.
        const sched = createFakeScheduler();
        const writes = [];
        let done = 0;
        const tw = createTypewriter({ segments: segs, interval: 10, write: (s) => writes.push(s), onDone: () => done++, scheduler: sched, reducedMotion: false });
        tw.start();
        if (total > 0) {
            assert.equal(sched.count, 1, ctx);
            sched.fireAll();
        }
        assert.equal(done, 1, `${ctx}: onDone count`);
        assert.equal(sched.count, 0, ctx);
        const last = writes[writes.length - 1] ?? [];
        assert.equal(segmentsText(last), text, `${ctx}: final text`);
        assert.deepEqual(last.filter((s) => s.emphasis).map((s) => s.text), phrase && text.includes(phrase) ? [phrase] : [], `${ctx}: emphasis`);
        for (const w of writes) assert.ok(text.startsWith(segmentsText(w)), `${ctx}: written non-prefix`);
        assert.equal(writes.length, total === 0 ? 1 : total + 1, `${ctx}: one write per step plus the initial clear`);
    }
});
test('Property 17: skip at any step produces the full text', () => {
    for (const seed of seeds(200)) {
        const rng = mulberry32(seed * 7);
        const text = randomText(rng);
        const segs = toSegments(text, randomPhrase(rng, text));
        const total = Array.from(text).length;
        const sched = createFakeScheduler();
        let last = [];
        const tw = createTypewriter({ segments: segs, write: (s) => { last = s; }, scheduler: sched, reducedMotion: false });
        tw.start();
        sched.tick(Math.floor(rng() * (total + 1)));
        tw.skip();
        assert.equal(segmentsText(last), text, `seed ${seed}`);
        assert.equal(sched.count, 0);
    }
});
