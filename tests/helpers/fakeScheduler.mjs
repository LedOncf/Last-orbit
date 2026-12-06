// Deterministic scheduler and minimal DOM element for Typewriter tests. Node built-ins only.
// createFakeScheduler() matches the { setInterval, clearInterval } shape Typewriter.js accepts.
export function createFakeScheduler() {
    let nextId = 1;
    const active = new Map(); // id -> { fn, ms }
    let created = 0;
    const timers = new Map(); // id -> { fn, at }
    let now = 0;
    let seq = 0;
    const api = {
        setTimeout(fn, ms = 0) {
            const id = nextId++;
            timers.set(id, { fn, at: now + Math.max(0, Number(ms) || 0), seq: seq++ });
            return id;
        },
        clearTimeout(id) { timers.delete(id); },
        // Live timeouts as [{ id, at }].
        get timeouts() { return [...timers].map(([id, t]) => ({ id, at: t.at })); },
        // Current fake time in ms.
        get now() { return now; },
        // Moves time forward, firing due timeouts in time order (including ones created while advancing).
        advance(ms) {
            const target = now + ms;
            for (;;) {
                let nextId_ = null, next = null;
                for (const [id, t] of timers) {
                    if (t.at <= target && (next === null || t.at < next.at || (t.at === next.at && t.seq < next.seq))) { next = t; nextId_ = id; }
                }
                if (next === null) break;
                timers.delete(nextId_);
                now = Math.max(now, next.at);
                next.fn();
            }
            now = target;
        },
        setInterval(fn, ms) {
            const id = nextId++;
            active.set(id, { fn, ms });
            created++;
            return id;
        },
        clearInterval(id) { active.delete(id); },
        // Number of intervals currently live.
        get count() { return active.size; },
        // Total intervals ever created.
        get created() { return created; },
        // Fires every live interval once, n times in a row (intervals cleared meanwhile stop firing).
        tick(n = 1) {
            for (let i = 0; i < n; i++) {
                for (const [id, entry] of [...active]) if (active.has(id)) entry.fn();
            }
        },
        // Fires live intervals until none remain (bounded to avoid endless loops).
        fireAll(limit = 100000) {
            let guard = 0;
            while (active.size > 0 && guard++ < limit) api.tick(1);
            if (active.size > 0) throw new Error('fakeScheduler.fireAll: intervals still live after limit');
        }
    };
    return api;
}
// Minimal element that works with Typewriter's DOM layer (replaceChildren, classList, ownerDocument).
export function createFakeElement() {
    const doc = {
        createTextNode: (text) => ({ kind: 'text', text }),
        createElement: () => ({ kind: 'span', className: '', textContent: '' })
    };
    const classes = new Set();
    const el = {
        ownerDocument: doc,
        classList: { add: (c) => classes.add(c), contains: (c) => classes.has(c) },
        children: [],
        replaceChildren(...nodes) { el.children = nodes; },
        // Plain text currently shown.
        get text() { return el.children.map((n) => (n.kind === 'text' ? n.text : n.textContent)).join(''); },
        // Text inside emphasis spans.
        get emphasized() { return el.children.filter((n) => n.kind === 'span').map((n) => n.textContent).join(''); }
    };
    return el;
}
// Minimal fake input source: listen(handler) subscribes, returns an unsubscribe function.
export function createFakeInput() {
    const handlers = new Set();
    return {
        listen(handler) { handlers.add(handler); return () => handlers.delete(handler); },
        get listeners() { return handlers.size; },
        click() { for (const h of [...handlers]) h({ type: 'click' }); },
        key(key = 'Enter') { for (const h of [...handlers]) h({ type: 'keydown', key }); }
    };
}
