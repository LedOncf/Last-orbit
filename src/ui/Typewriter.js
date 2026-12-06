import { TYPEWRITER_INTERVAL_MS } from '../utils/constants.js';

// ---------- Pure layer (no DOM) ----------
export const normalizeText = v => (typeof v === 'string' ? v : '');

export function toSegments(text, phrase) {
  const t = normalizeText(text);
  if (!t) return [];
  const i = typeof phrase === 'string' && phrase ? t.indexOf(phrase) : -1;
  if (i < 0) return [{ text: t, emphasis: false }];
  return [
    { text: t.slice(0, i), emphasis: false },
    { text: phrase, emphasis: true },
    { text: t.slice(i + phrase.length), emphasis: false }
  ].filter(seg => seg.text !== '');
}

export const segmentsText = segs => segs.map(s => s.text).join('');
export const segmentsLength = segs => segs.reduce((n, s) => n + Array.from(s.text).length, 0);

export function visibleSegments(segs, step) {
  let left = Math.max(0, Math.floor(Number(step)) || 0);
  const out = [];
  for (const seg of segs) {
    if (left <= 0) break;
    const chars = Array.from(seg.text);
    if (chars.length <= left) {
      out.push({ text: seg.text, emphasis: seg.emphasis });
      left -= chars.length;
    } else {
      out.push({ text: chars.slice(0, left).join(''), emphasis: seg.emphasis });
      left = 0;
    }
  }
  return out;
}

export const visiblePrefix = (text, step) =>
  Array.from(normalizeText(text)).slice(0, Math.max(0, step)).join('');

// ---------- Core state machine (no DOM) ----------
const defaultScheduler = () => ({
  setInterval: (fn, ms) => globalThis.setInterval(fn, ms),
  clearInterval: id => globalThis.clearInterval(id)
});

export function createTypewriter({ segments = [], interval = TYPEWRITER_INTERVAL_MS, write = () => {}, onDone, scheduler, reducedMotion = false } = {}) {
  const sched = scheduler || defaultScheduler();
  const segs = Array.isArray(segments) ? segments : [];
  const total = segmentsLength(segs);
  let state = 'idle';
  let timer = null;
  let step = 0;

  const clear = () => {
    if (timer !== null) { const t = timer; timer = null; sched.clearInterval(t); }
  };
  const finish = next => {
    state = next;
    if (typeof onDone === 'function') onDone();
  };
  const tick = () => {
    if (state !== 'running') return;
    step += 1;
    write(visibleSegments(segs, step));
    if (step >= total) { clear(); finish('done'); }
  };

  return {
    get state() { return state; },
    start() {
      if (state !== 'idle') return;
      if (total === 0 || reducedMotion) {
        write(segs);
        finish('done');
        return;
      }
      state = 'running';
      write([]);
      timer = sched.setInterval(tick, interval);
    },
    tick,
    skip() {
      if (state !== 'running') return;
      clear();
      write(segs);
      finish('skipped');
    },
    cancel() {
      if (state !== 'running') return;
      clear();
      state = 'cancelled';
    }
  };
}

// ---------- Manager (module-level state, no DOM) ----------
let current = null;
const listeners = new Set();
const notify = running => { for (const cb of [...listeners]) { try { cb(running); } catch { /* listener errors never break typing */ } } };

const prefersReducedMotion = () => {
  try {
    return typeof globalThis.matchMedia === 'function' && !!globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch { return false; }
};

export function startTyping({ segments, write, interval, onDone, scheduler, reducedMotion } = {}) {
  cancelTyping();
  let tw;
  tw = createTypewriter({
    segments, interval, scheduler, write,
    reducedMotion: reducedMotion ?? prefersReducedMotion(),
    onDone: () => {
      if (current === tw) { current = null; notify(false); }
      if (typeof onDone === 'function') onDone();
    }
  });
  current = tw;
  notify(true);
  tw.start();
  return { skip: () => tw.skip(), cancel: () => { if (current === tw) cancelTyping(); else tw.cancel(); } };
}

export const skipTyping = () => { if (current) current.skip(); };

export function cancelTyping() {
  if (!current) return;
  const c = current;
  current = null;
  c.cancel();
  notify(false);
}

export const isTyping = () => current !== null;

export const onTypingChange = cb => { listeners.add(cb); return () => listeners.delete(cb); };

// ---------- DOM layer (document is looked up lazily) ----------
function makeWriter(el) {
  return segs => {
    const doc = el.ownerDocument || globalThis.document;
    el.replaceChildren(...segs.map(s => {
      if (!s.emphasis) return doc.createTextNode(s.text);
      const span = doc.createElement('span');
      span.className = 'emphasis';
      span.textContent = s.text;
      return span;
    }));
  };
}

export function typeText(el, text, { interval = TYPEWRITER_INTERVAL_MS, onDone, phrase, scheduler, reducedMotion } = {}) {
  if (el && el.classList) el.classList.add('typing-target');
  return startTyping({
    segments: toSegments(text, phrase),
    write: el ? makeWriter(el) : () => {},
    interval, onDone, scheduler, reducedMotion
  });
}

// Types several elements one after another. Registers a single handle in `current`.
export function typeSequence(items, { onDone, scheduler, reducedMotion } = {}) {
  cancelTyping();
  const list = Array.isArray(items) ? items.filter(Boolean) : [];
  const reduced = reducedMotion ?? prefersReducedMotion();
  let state = 'running';
  let idx = 0;
  let active = null; // typewriter of the running item

  const prep = it => {
    if (it.el && it.el.classList) it.el.classList.add('typing-target');
    return { segments: toSegments(it.text, it.phrase), write: it.el ? makeWriter(it.el) : () => {} };
  };
  const end = () => {
    if (current === handle) { current = null; notify(false); }
    if (typeof onDone === 'function') onDone();
  };
  const next = () => {
    if (state !== 'running') return;
    if (idx >= list.length) { state = 'done'; end(); return; }
    const it = list[idx++];
    const { segments, write } = prep(it);
    active = createTypewriter({ segments, write, interval: it.interval ?? TYPEWRITER_INTERVAL_MS, scheduler, reducedMotion: reduced, onDone: next });
    active.start();
  };
  const handle = {
    skip() {
      if (state !== 'running') return;
      state = 'skipping';
      if (active) active.cancel();
      // show the running item and every remaining one in full, with no timer
      const from = Math.max(0, idx - 1);
      for (let i = from; i < list.length; i++) { const { segments, write } = prep(list[i]); write(segments); }
      idx = list.length;
      state = 'done';
      end();
    },
    cancel() {
      if (state !== 'running') return;
      state = 'cancelled';
      if (active) active.cancel();
    }
  };
  current = handle;
  notify(true);
  next();
  return {
    skip: () => handle.skip(),
    cancel: () => { if (current === handle) cancelTyping(); else handle.cancel(); }
  };
}
