// Asset_Map and image path tests (spec survival-narrative-core, Requirements 19, 21, 23, 24). Node built-ins only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { assetsData, getImage } from '../src/data/assetsData.js';
import { crewData } from '../src/data/crewData.js';
import { shipsData } from '../src/data/shipsData.js';
import { eventsData } from '../src/data/eventsData.js';
import { endingsData } from '../src/data/endingsData.js';
import { loadoutData } from '../src/data/loadoutData.js';
import * as loadoutModule from '../src/data/loadoutData.js';
import { checkImagePaths, checkAssetMapCoverage, closestFileName, collectReachableImagePaths } from '../src/scripts/imagePaths.mjs';

const ROOT = process.cwd();
const listing = fs.readdirSync('assets/img');
const decodedSrcs = () => Object.entries(assetsData).flatMap(([k, g]) => Object.entries(g).map(([id, e]) => [`${k}.${id}`, e.src]));
const withEntry = (kind, id, src) => ({ ...assetsData, [kind]: { ...assetsData[kind], [id]: { src, alt: 'x' } } });
const mapFailures = (map) => checkImagePaths(ROOT, map).failures.filter(f => f.source.startsWith('assetsData:'));

test('every Asset_Map path (percent-decoded) exists with an exact case-sensitive name', () => {
    for (const [key, src] of decodedSrcs()) {
        assert.ok(src.startsWith('assets/img/'), key);
        const name = decodeURIComponent(src.slice('assets/img/'.length));
        assert.ok(listing.includes(name), `${key}: ${name} not in assets/img`);
    }
});

test('named files with odd names are present: professional failure, scientificSucces, pegasus', () => {
    for (const f of ['professional failure.jpeg', 'scientificSucces.jpeg', 'pegasus.jpeg']) assert.ok(listing.includes(f), f);
    assert.equal(assetsData.endings.professionalFailure.src, 'assets/img/professional%20failure.jpeg');
    assert.equal(assetsData.endings.scientificSuccess.src, 'assets/img/scientificSucces.jpeg');
    assert.equal(assetsData.ships.pegaso.src, 'assets/img/pegasus.jpeg');
});

test('checkImagePaths passes on the real project', () => {
    const r = checkImagePaths(ROOT);
    assert.deepEqual(r.failures, []);
    assert.ok(r.checked > 0);
});

test('checker detects wrong case, wrong extension and unencoded space, naming the closest file', () => {
    const wrongCase = mapFailures(withEntry('crew', 'danko', 'assets/img/Danko.jpeg'));
    assert.equal(wrongCase.length, 1);
    assert.equal(wrongCase[0].reason, 'missing');
    assert.equal(wrongCase[0].closest, 'danko.jpeg');

    const wrongExt = mapFailures(withEntry('crew', 'danko', 'assets/img/danko.jpg'));
    assert.equal(wrongExt.length, 1);
    assert.equal(wrongExt[0].reason, 'missing');
    assert.equal(wrongExt[0].closest, 'danko.jpeg');

    const space = mapFailures(withEntry('endings', 'professionalFailure', 'assets/img/professional failure.jpeg'));
    assert.equal(space.length, 1);
    assert.equal(space[0].reason, 'not-encoded');
    assert.equal(space[0].closest, 'professional failure.jpeg');
});

test('closestFileName finds the typo-corrected name and handles an empty listing', () => {
    assert.equal(closestFileName('scientificSuccess.jpeg', listing), 'scientificSucces.jpeg');
    assert.equal(closestFileName('x', []), null);
});

test('leading slash and non-string src are rejected', () => {
    assert.equal(mapFailures(withEntry('crew', 'danko', '/assets/img/danko.jpeg'))[0].reason, 'not-relative');
    assert.equal(mapFailures(withEntry('crew', 'danko', undefined))[0].reason, 'not-relative');
});

test('Asset_Map covers every crew, ship, event and the three image endings', () => {
    const ctx = {
        crewIds: crewData.map(c => c.id),
        shipIds: Object.keys(shipsData),
        eventIds: Object.keys(eventsData),
        endingKeys: ['professionalFailure', 'scientificSuccess', 'historicDiscovery']
    };
    assert.deepEqual(checkAssetMapCoverage(assetsData, ctx), []);
    for (const id of ctx.crewIds) assert.ok(getImage('crew', id), id);
    for (const id of ctx.shipIds) assert.ok(getImage('ships', id), id);
    for (const id of ctx.eventIds) assert.ok(getImage('events', id), id);
    for (const id of ctx.endingKeys) assert.ok(getImage('endings', id), id);
});

test('coverage check reports a missing entry and an empty alt', () => {
    const ctx = { crewIds: ['danko', 'ghost'], shipIds: [], eventIds: [], endingKeys: [] };
    const problems = checkAssetMapCoverage(withEntry('crew', 'jan', 'assets/img/jan.jpeg') && { crew: { danko: { src: 'a', alt: ' ' } } }, ctx);
    assert.ok(problems.some(p => p.includes('crew.ghost')));
    assert.ok(problems.some(p => p.includes('empty alt crew.danko')));
});

test('no artifacts group and no defeat entry; ending alts equal the ending texts', () => {
    assert.equal(Object.hasOwn(assetsData, 'artifacts'), false);
    assert.equal(Object.hasOwn(assetsData.endings, 'defeat'), false);
    assert.equal(getImage('endings', 'defeat'), null);
    for (const k of ['professionalFailure', 'scientificSuccess', 'historicDiscovery']) {
        assert.equal(assetsData.endings[k].alt, endingsData[k].text, k);
    }
});

test('all alts are non-empty and no src has a leading slash', () => {
    for (const group of Object.values(assetsData)) {
        for (const e of Object.values(group)) {
            assert.ok(typeof e.alt === 'string' && e.alt.trim() !== '');
            assert.ok(!e.src.startsWith('/'));
        }
    }
});

test('comic-only and minigame images are not part of the checked set', () => {
    const comicOnly = ['clean1.png', 'calibrate2.png', 'colors3.png', 'page_4.jpeg', 'page_5.jpeg'];
    const reachable = collectReachableImagePaths(ROOT).map(p => p.path);
    for (const name of comicOnly) assert.ok(!reachable.some(p => p.includes(name)), name);
    // A temp copy without those files still passes.
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'orbit-assets-'));
    try {
        fs.mkdirSync(path.join(tmp, 'assets/img'), { recursive: true });
        fs.mkdirSync(path.join(tmp, 'styles'));
        fs.mkdirSync(path.join(tmp, 'src'));
        for (const f of listing) if (!comicOnly.includes(f)) fs.writeFileSync(path.join(tmp, 'assets/img', f), '');
        for (const f of ['index.html', 'styles/main.css', 'src/main.js']) fs.copyFileSync(path.join(ROOT, f), path.join(tmp, f));
        assert.deepEqual(checkImagePaths(tmp).failures, []);
    } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
    }
});

test('getImage is safe for unknown kinds, ids, prototype names and non-strings', () => {
    for (const [k, i] of [['nope', 'danko'], ['crew', 'nope'], ['__proto__', 'x'], ['crew', '__proto__'], ['constructor', 'constructor'],
        ['crew', 'constructor'], ['crew', 'toString'], [undefined, undefined], [null, 'danko'], ['crew', 5], [{}, []], [Symbol('s'), 'x'], ['crew', '']]) {
        assert.equal(getImage(k, i), null, `${String(k)}/${String(i)}`);
    }
    assert.deepEqual(getImage('crew', 'danko'), { src: assetsData.crew.danko.src, alt: assetsData.crew.danko.alt });
});

test('loadoutData imagePath equals the map src for crew and ships and is empty for artifacts', () => {
    for (const c of loadoutData.crew) assert.equal(c.imagePath, assetsData.crew[c.id].src, c.id);
    for (const s of loadoutData.ships) assert.equal(s.imagePath, assetsData.ships[s.id].src, s.id);
    for (const a of loadoutData.artifacts) assert.equal(a.imagePath, '');
    assert.equal('LOADOUT_IMAGE_PATHS' in loadoutModule, false);
});
