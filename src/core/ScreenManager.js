import { SCREENS, TRANSITION_MS } from '../utils/constants.js';
import { cancelTyping } from '../ui/Typewriter.js';
import { cancelLaunch } from '../ui/LaunchTimer.js';

const KNOWN = new Set(Object.values(SCREENS));
const history = [SCREENS.INTRO];
let busy = false;
const current = () => history[history.length - 1];

function transition(toId, afterSwap) {
    return new Promise(resolve => {
        try {
            if (busy || !KNOWN.has(toId)) return resolve(false);
            const from = document.getElementById(current());
            const to = document.getElementById(toId);
            if (!from || !to || from === to) return resolve(false);
            busy = true;
            cancelTyping();
            cancelLaunch();
            from.style.opacity = '0';
            setTimeout(() => {
                try {
                    from.classList.remove('active');
                    to.classList.add('active');
                    void to.offsetWidth;
                    to.style.opacity = '1';
                    afterSwap();
                    resolve(true);
                } catch (e) {
                    resolve(false);
                } finally {
                    busy = false;
                }
            }, TRANSITION_MS);
        } catch (e) {
            busy = false;
            resolve(false);
        }
    });
}

export const ScreenManager = {
    goToScreen: id => (id === current() ? Promise.resolve(false) : transition(id, () => history.push(id))),
    resetTo: id => transition(id, () => { history.length = 0; history.push(id); }),
    getCurrentScreen: current
};
