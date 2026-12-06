import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { assetsData, getImage } from '../src/data/assetsData.js';
import { checkImagePaths } from '../src/scripts/imagePaths.mjs';
import { mulberry32, pick, seeds } from './helpers/helpers.mjs';

const listing = fs.readdirSync('assets/img');
const KINDS = [...Object.keys(assetsData), 'artifacts', 'defeat', '', '__proto__', 'constructor', 'toString', 'hasOwnProperty'];
const HOSTILE_IDS = ['constructor', '__proto__', 'toString', '', 'lynceus', 'defeat', 'valueOf', 'hasOwnProperty'];
const NON_STRINGS = [undefined, null, 0, 7, NaN, true, {}, [], () => 'x', Symbol('s')];
const ALPHABET = 'abcdefghijklmnopqrstuvwxyzABC_ -./%0123456789';
const randomString = (rng) => Array.from({ length: Math.floor(rng() * 12) }, () => ALPHABET[Math.floor(rng() * ALPHABET.length)]).join('');
const allEntries = Object.entries(assetsData).flatMap(([kind, g]) => Object.keys(g).map(id => [kind, id]));

// Feature: survival-narrative-core, Property 19: Every Asset_Map path resolves to an existing file with exact case
// **Validates: Requirements 19.1, 19.2, 19.3, 19.6, 21.4, 21.5, 21.6, 21.7, 21.8, 21.9, 21.10, 22.9, 23.1, 23.2, 23.3, 24.2, 24.3, 24.4, 24.5**
test('Property 19: getImage never throws; valid ids resolve to existing files, others give null (300 seeded cases)', () => {
    for (const seed of seeds(300)) {
        const rng = mulberry32(seed);
        const mode = rng();
        let kind, id;
        if (mode < 0.4) [kind, id] = pick(rng, allEntries);
        else if (mode < 0.6) { kind = pick(rng, KINDS); id = pick(rng, [...HOSTILE_IDS, ...allEntries.map(e => e[1])]); }
        else if (mode < 0.8) { kind = randomString(rng); id = randomString(rng); }
        else { kind = pick(rng, [...NON_STRINGS, 'crew']); id = pick(rng, [...NON_STRINGS, 'danko']); }
        let result;
        assert.doesNotThrow(() => { result = getImage(kind, id); }, `seed ${seed}`);
        const valid = typeof kind === 'string' && typeof id === 'string' && Object.hasOwn(assetsData, kind) && Object.hasOwn(assetsData[kind], id);
        if (!valid) { assert.equal(result, null, `seed ${seed}: ${String(kind)}/${String(id)}`); continue; }
        assert.ok(result, `seed ${seed}`);
        assert.ok(result.alt.trim() !== '', `seed ${seed}`);
        assert.ok(!result.src.startsWith('/'), `seed ${seed}`);
        assert.ok(listing.includes(decodeURIComponent(result.src.replace('assets/img/', ''))), `seed ${seed}: ${result.src}`);
    }
});

test('Property 19: changing the case of a random path in a copy is reported with the closest real name (200 seeded cases)', () => {
    for (const seed of seeds(200)) {
        const rng = mulberry32(seed * 7);
        const [kind, id] = pick(rng, allEntries);
        const original = assetsData[kind][id].src;
        const name = decodeURIComponent(original.replace('assets/img/', ''));
        const swapped = name === name.toUpperCase() ? name.toLowerCase() : name.toUpperCase();
        const broken = { ...assetsData, [kind]: { ...assetsData[kind], [id]: { ...assetsData[kind][id], src: 'assets/img/' + encodeURIComponent(swapped).replace(/%2F/g, '/') } } };
        const failures = checkImagePaths(process.cwd(), broken).failures.filter(f => f.source.startsWith('assetsData:'));
        assert.equal(failures.length, 1, `seed ${seed}: ${swapped}`);
        assert.equal(failures[0].source, `assetsData:${kind}.${id}`);
        assert.equal(failures[0].reason, 'missing');
        assert.equal(failures[0].closest, name, `seed ${seed}`);
    }
});
