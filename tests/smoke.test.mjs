import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const load = (rel) => import(pathToFileURL(path.join(ROOT, rel)).href);

// Requirements 3.3: the 9 Catastrophe damage rows
test('Catastrophe damage table has the 9 GDD rows', async () => {
    const { catastropheData } = await load('src/data/catastropheData.js');
    const expected = {
        lynceus: { pegaso: [2, 3], hercules: [1, 1], talos: [1, 2] },
        phoebus: { pegaso: [4, 5], hercules: [2, 3], talos: [3, 3] },
        prometheus: { pegaso: [7, 7], hercules: [4, 4], talos: [6, 7] }
    };
    assert.deepEqual(Object.keys(catastropheData).sort(), Object.keys(expected).sort());
    let rows = 0;
    for (const [artifact, ships] of Object.entries(expected)) {
        for (const [ship, [integrity, lifeSupport]] of Object.entries(ships)) {
            assert.deepEqual(catastropheData[artifact].damage[ship], { integrity, lifeSupport }, `${artifact}/${ship}`);
            rows++;
        }
    }
    assert.equal(rows, 9);
});

// Requirements 8.6, 8.7, 8.8, 8.9
test('Ending texts and visuals match the GDD', async () => {
    const { endingsData } = await load('src/data/endingsData.js');
    assert.equal(endingsData.defeat.title, 'NO SIGNAL — GAME OVER');
    assert.equal(endingsData.defeat.visual, 'terminal');
    assert.equal(endingsData.professionalFailure.text,
        'The press begins to question whether giving you command of such a critical mission was a mistake. The data you recovered proved barely useful, and your work fades into obscurity.');
    assert.equal(endingsData.professionalFailure.visual, 'image');
    assert.equal(endingsData.scientificSuccess.text,
        'You are praised by critics for proving your ability to lead an expedition of this magnitude; every major science magazine wants your exclusive report.');
    assert.equal(endingsData.scientificSuccess.visual, 'image');
    assert.equal(endingsData.historicDiscovery.title, 'Discovery of the Century');
    assert.equal(endingsData.historicDiscovery.text,
        'You proved that 3I/Nyx was not what it seemed—confirming we are not alone...');
    assert.equal(endingsData.historicDiscovery.visual, 'image');
});

// Requirement 9.2
test('index.html has no card tray elements', () => {
    const html = read('index.html');
    for (const s of ['card-tray', 'card-hand', 'plays-left']) {
        assert.ok(!html.includes(s), `index.html contains "${s}"`);
    }
});

// Requirement 11.1
test('src/core/ShipSelection.js is absent', () => {
    assert.equal(fs.existsSync(path.join(ROOT, 'src/core/ShipSelection.js')), false);
});

// Requirement 10.9
test('only allowed files under src/ reference document or window', () => {
    const allowed = (rel) =>
        rel.startsWith('src/ui/') || rel.startsWith('src/minigames/') ||
        rel === 'src/core/ScreenManager.js' || rel === 'src/core/ComicPages.js' || rel === 'src/main.js';
    const files = [];
    const walk = (dir) => {
        for (const entry of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
            const rel = `${dir}/${entry.name}`;
            if (entry.isDirectory()) walk(rel);
            else if (rel.endsWith('.js')) files.push(rel);
        }
    };
    walk('src');
    const offenders = files.filter((rel) => !allowed(rel) && /\b(document|window)\b/.test(read(rel)));
    assert.deepEqual(offenders, []);
});

// Requirements 10.1, 10.12, 13.4: imports removed from the run flow
test('main.js does not import ComicPages, MinigameManager or minigamesData; GameUI does not import LoadoutEffects', () => {
    const imports = (rel) => read(rel).split('\n').filter((l) => /^\s*import\b/.test(l)).join('\n');
    for (const name of ['ComicPages', 'MinigameManager', 'minigamesData']) {
        assert.ok(!imports('src/main.js').includes(name), `main.js imports ${name}`);
    }
    assert.ok(!imports('src/ui/GameUI.js').includes('LoadoutEffects'));
});

// Requirements 3.4, 7.1, 10.7, 13.2, 13.5, 13.6, 13.7
test('index.html has the stage value, delta and loadout error elements', () => {
    const html = read('index.html');
    const ids = ['loadout-error', 'catastrophe-deltas', 'dilemma-result-text', 'dilemma-deltas'];
    for (const r of ['science', 'energy', 'lifeSupport', 'integrity']) ids.push(`catastrophe-res-${r}`, `dilemma-res-${r}`);
    for (const id of ids) assert.ok(html.includes(`id="${id}"`), `missing id ${id}`);
});

test('index.html loadout meters show 10/10/10/0', () => {
    const html = read('index.html');
    for (const r of ['energy', 'integrity', 'lifeSupport']) {
        assert.match(html, new RegExp(`id="meter-${r}-value">10 / 10<`), r);
    }
    assert.match(html, /id="meter-science-value">0</);
    assert.match(html, /id="meter-science-fill" style="width:0"/);
});

// Requirements 14.2, 14.5, 14.6, 14.8, 11.3
test('card code, LoadoutEffects, ShipSelection and cards.css are gone', () => {
    assert.ok(!/cards\.css/.test(read('index.html')), 'index.html links cards.css');
    for (const rel of [
        'src/systems/CardManager.js', 'src/data/cardsData.js', 'src/models/Card.js',
        'src/systems/LoadoutEffects.js', 'src/core/ShipSelection.js', 'styles/cards.css'
    ]) assert.equal(fs.existsSync(path.join(ROOT, rel)), false, `${rel} still exists`);
    const constants = read('src/utils/constants.js');
    assert.ok(!constants.includes('HAND_SIZE') && !constants.includes('PLAYS_PER_TURN'));
});

// Requirement 14.11, 11.4
test('README and steering files use the new names', () => {
    assert.ok(!read('README.md').includes('D2C2-Prometeo'));
    for (const rel of ['.kiro/steering/structure.md', '.kiro/steering/tech.md']) {
        const text = read(rel);
        for (const name of ['CardManager', 'cardsData', 'cards.css', 'LoadoutEffects', 'Card.js']) {
            assert.ok(!text.includes(name), `${rel} mentions ${name}`);
        }
    }
});
// ---------- Narrative polish (Requirements 8.11-8.13, 15, 16, 17, 18) ----------
const css = () => read('styles/main.css');
// Returns the body of every rule whose selector list matches `selectorRe` (flat rules; @media blocks are scanned too).
const ruleBodies = (source, selectorRe) => {
    const out = [];
    const re = /([^{}]+)\{([^{}]*)\}/g;
    let m;
    while ((m = re.exec(source))) if (selectorRe.test(m[1].trim())) out.push(m[2]);
    return out;
};
// Values of the declarations named `prop` (exact property name) in a rule body.
const decls = (body, prop) => body.split(';').map((d) => d.trim()).filter((d) => d.startsWith(`${prop}:`) || d.startsWith(`${prop} :`)).map((d) => d.slice(d.indexOf(':') + 1).trim());
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

// Requirements 8.11, 8.12
test('no ending-resources or ending-stats in index.html, CSS or GameUI.js', () => {
    assert.ok(!/ending-(resources|stats)/.test(read('index.html')));
    assert.ok(!/ending-(resources|stats)/.test(css()));
    assert.ok(!/ending-(resources|stats)/.test(read('src/ui/GameUI.js')));
    assert.ok(!/id="ending-(science|energy|lifeSupport|integrity)"/.test(read('index.html')));
});

// Requirements 8.13, 21.x: Professional Failure text stays exact (now used as alt text); no newspaper/magazine/museum rules remain
test('Professional Failure text is the exact GDD text, used as alt text, and no newspaper/magazine/museum/column rules remain', async () => {
    const GDD = 'The press begins to question whether giving you command of such a critical mission was a mistake. The data you recovered proved barely useful, and your work fades into obscurity.';
    const { endingsData } = await load('src/data/endingsData.js');
    const { assetsData } = await load('src/data/assetsData.js');
    assert.equal(endingsData.professionalFailure.text, GDD);
    assert.equal(assetsData.endings.professionalFailure.alt, GDD);
    const source = css();
    for (const word of ['newspaper', 'magazine', 'museum', 'column-count']) {
        assert.ok(!source.toLowerCase().includes(word), `main.css contains "${word}"`);
    }
    for (const s of ['THE DAILY ORBIT', 'SCIENCE & SPACE', 'ON DISPLAY']) assert.ok(!source.includes(s), s);
    const rules = ruleBodies(source, /#screen-ending/);
    assert.ok(rules.length > 0);
    for (const body of rules) {
        assert.ok(!/(^|[\s;])columns\s*:/.test(body), 'columns shorthand');
        assert.ok(!/line-clamp/.test(body), 'line-clamp');
    }
});

// Requirements 19.x, 21.x, 22.x: image-only screens in index.html
test('index.html has the image elements, an empty launch screen and a minimal ending screen', () => {
    const html = read('index.html');
    for (const id of ['screen-launch', 'launch-image', 'catastrophe-image', 'day-image', 'dilemma-image', 'ending-body']) {
        assert.ok(html.includes(`id="${id}"`), `missing id ${id}`);
    }
    assert.ok(!/id="ending-(title|text)"/.test(html));
    const start = html.indexOf('id="screen-launch"');
    const open = html.lastIndexOf('<div', start);
    let depth = 0, end = -1;
    for (const m of html.slice(open).matchAll(/<(\/?)div\b/g)) {
        depth += m[1] ? -1 : 1;
        if (depth === 0) { end = open + m.index + m[0].length; break; }
    }
    const launch = html.slice(open, end + 1);
    const inner = launch.replace(/<[^>]*>/g, '').trim();
    assert.match(launch, /id="launch-image"/);
    for (const tag of ['<p', '<h1', '<h2', '<button']) assert.ok(!launch.includes(tag), `launch has ${tag}`);
    assert.equal(inner, '', 'launch screen has text');
    const ending = html.slice(html.indexOf('id="screen-ending"'), html.indexOf('<button id="skip-typing"'));
    assert.equal((ending.match(/<button\b/g) || []).length, 1);
    assert.equal((ending.match(/class="[^"]*\bbtn-restart\b|id="btn-restart"/g) || []).length >= 1, true);
    assert.ok(!/<(p|h1|h2|h3)\b/.test(ending), 'static title/text in ending');
});

// Requirements 21.x, 22.x: CSS for image screens
test('main.css: image ending uses object-fit contain, stage box is capped at 40vh, launch screen has no animation', () => {
    const source = css();
    const ending = ruleBodies(source, /#screen-ending\[data-visual="image"\]\s+#ending-image/).join('\n');
    assert.match(ending, /object-fit\s*:\s*contain/);
    const stage = ruleBodies(source, /^\.image-box--stage$/).join('\n');
    const h = decls(stage, 'height').join(' ');
    const vh = [...h.matchAll(/([\d.]+)vh/g)].map((m) => Number(m[1]));
    assert.ok(vh.length > 0 && Math.max(...vh) <= 40, `.image-box--stage height "${h}"`);
    const launch = ruleBodies(source, /^\.launch-screen$/).join('\n');
    assert.ok(launch.length > 0, '.launch-screen rule missing');
    assert.ok(!/animation|transition/.test(launch));
});

// Requirement 19.5: no hardcoded image paths in UI code or ScreenManager
test('no assets/img/ text under src/ui/ or in ScreenManager.js', () => {
    const files = fs.readdirSync(path.join(ROOT, 'src/ui')).map((f) => `src/ui/${f}`).concat('src/core/ScreenManager.js');
    for (const rel of files) assert.ok(!read(rel).includes('assets/img/'), `${rel} contains assets/img/`);
});

// Requirements 20.x, 22.x: launch wiring and constants
test('ScreenManager imports and calls cancelLaunch; LAUNCH_DELAY_MS and SCREENS.LAUNCH are valid', async () => {
    const source = read('src/core/ScreenManager.js');
    assert.match(source, /import\s*\{[^}]*\bcancelLaunch\b[^}]*\}\s*from\s*'\.\.\/ui\/LaunchTimer\.js'/);
    assert.match(source, /\bcancelLaunch\(\)/);
    const c = await load('src/utils/constants.js');
    assert.ok(Number.isInteger(c.LAUNCH_DELAY_MS) && c.LAUNCH_DELAY_MS >= 1500 && c.LAUNCH_DELAY_MS <= 4000);
    assert.equal(c.SCREENS.LAUNCH, 'screen-launch');
});

// Requirements 19.x, 22.x: GameUI fallbacks and removed placeholders
test('GameUI sets an onerror fallback, keeps IMAGE SLOT and has no PATH NOT ASSIGNED or crew-emblem', () => {
    const source = read('src/ui/GameUI.js');
    assert.match(source, /\.onerror\s*=\s*\(/);
    assert.ok(source.includes('IMAGE SLOT'));
    assert.ok(!source.includes('PATH NOT ASSIGNED'));
    assert.ok(!source.includes('crew-emblem'));
});

// Requirement 19.x: crew emblem field removed
test('loadoutData has no crew emblem field', () => {
    assert.ok(!/emblem/i.test(read('src/data/loadoutData.js')));
});

// Requirements 15.1-15.4
test('.modal-box uses the console look with no fixed height and no overflow hidden', () => {
    const body = ruleBodies(css(), /^\.modal-box$/).join('\n');
    assert.ok(body.length > 0, '.modal-box rule missing');
    assert.match(body, /var\(--console-bg\)/);
    assert.match(body, /var\(--console-border\)/);
    assert.match(body, /var\(--console-text\)/);
    assert.match(body, /font-family\s*:\s*var\(--console-font\)/);
    assert.ok(!/overflow(-y)?\s*:\s*hidden/.test(body));
    for (const v of decls(body, 'height')) assert.equal(v, 'auto', 'fixed height on .modal-box');
    for (const p of ['max-height', 'min-height']) assert.deepEqual(decls(body, p), [], p);
    for (const v of ['--console-bg', '--console-border', '--console-accent', '--console-text', '--console-font']) {
        assert.match(css(), new RegExp(`${v}\\s*:`), `${v} not defined`);
    }
});

// Requirement 16.9
test('--narrative-size is defined and used; .emphasis is at least 1.25em', () => {
    const source = css();
    assert.match(source, /--narrative-size\s*:/);
    assert.ok((source.match(/var\(--narrative-size\)/g) || []).length >= 2);
    const emphasis = ruleBodies(source, /^\.emphasis$/).join('\n');
    const size = /font-size\s*:\s*([\d.]+)em/.exec(emphasis);
    assert.ok(size && Number(size[1]) >= 1.25, 'emphasis font-size');
});

// Requirements 16.x, 17.x, 18.x: new elements
test('index.html has #screen-prepare, #skip-typing and #day-start-deltas', () => {
    const html = read('index.html');
    for (const id of ['screen-prepare', 'skip-typing', 'day-start-deltas', 'day-start-label', 'day-resolution-label']) {
        assert.ok(html.includes(`id="${id}"`), `missing id ${id}`);
    }
    assert.match(html, /id="screen-prepare"[^>]*story-screen--text-only/);
});

// Requirements 16.x, 17.5
test('typewriter constants exist and the Prepare Mission auto-advance fits in 500 ms', async () => {
    const c = await load('src/utils/constants.js');
    for (const k of ['TYPEWRITER_INTERVAL_MS', 'TYPEWRITER_SLOW_INTERVAL_MS', 'PREPARE_MISSION_AUTO_ADVANCE_MS']) {
        assert.ok(Number.isInteger(c[k]) && c[k] >= 0, `${k} must be a non-negative integer`);
    }
    assert.ok(c.TYPEWRITER_SLOW_INTERVAL_MS > c.TYPEWRITER_INTERVAL_MS);
    assert.ok(c.PREPARE_MISSION_AUTO_ADVANCE_MS + c.TRANSITION_MS <= 500);
});

// Requirement 18.x
test('ScreenManager imports and calls cancelTyping', () => {
    const source = read('src/core/ScreenManager.js');
    assert.match(source, /import\s*\{[^}]*\bcancelTyping\b[^}]*\}\s*from\s*'\.\.\/ui\/Typewriter\.js'/);
    assert.match(source, /\bcancelTyping\(\)/);
});

// Requirement 10.9 and safety
test('Typewriter.js has no top-level document/window use and no innerHTML', () => {
    const source = stripComments(read('src/ui/Typewriter.js'));
    assert.ok(!/innerHTML/.test(source), 'innerHTML');
    const stripped = source.replace(/globalThis\.document/g, '').replace(/ownerDocument/g, '');
    assert.ok(!/\b(document|window)\b/.test(stripped), 'bare document/window reference');
    // Importing the module under Node must not touch the DOM.
    return load('src/ui/Typewriter.js').then((m) => assert.equal(typeof m.typeText, 'function'));
});
