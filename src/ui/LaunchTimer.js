// Pure Launch timer: no imports, no DOM. Timer and input source are injected.
// listen(handler) subscribes handler to player input and returns an unsubscribe function.
export function createLaunchTimer({ delay, onAdvance, listen, scheduler = { setTimeout, clearTimeout } }) {
    let state = 'idle'; // idle | armed | advanced | cancelled
    let timerId = null, unlisten = null;
    const teardown = () => {
        if (timerId !== null) { scheduler.clearTimeout(timerId); timerId = null; }
        if (unlisten) { const u = unlisten; unlisten = null; u(); }
    };
    const advance = () => {
        if (state !== 'armed') return false;
        state = 'advanced'; teardown(); onAdvance(); return true;
    };
    return {
        start() {
            if (state !== 'idle') return false;
            state = 'armed';
            unlisten = listen ? listen(advance) : null;
            timerId = scheduler.setTimeout(advance, delay);
            return true;
        },
        trigger: advance,
        cancel() { if (state !== 'armed') return false; state = 'cancelled'; teardown(); return true; },
        get state() { return state; }
    };
}
// Module-level holder: at most one active launch timer.
let active = null;
export function startLaunch(options) { cancelLaunch(); active = createLaunchTimer(options); active.start(); return active; }
export function cancelLaunch() { if (active) { const a = active; active = null; a.cancel(); } }
