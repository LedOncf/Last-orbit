// Shared image path checker (spec survival-narrative-core, Requirements 23 and 24).
// Node only (node:fs, node:path), no DOM, no dependencies. Used by the Verification_Script and the tests.
import fs from 'node:fs';
import path from 'node:path';
import { assetsData } from '../data/assetsData.js';

const IMG_DIR = 'assets/img/';
const IMG_MARKER = 'assets/img/';

const read = (root, file) => fs.readFileSync(path.join(root, file), 'utf8');

// Collects every Asset_Map src: { source, path }.
function fromAssetMap(assetMap) {
    const found = [];
    for (const [kind, group] of Object.entries(assetMap)) {
        for (const [id, entry] of Object.entries(group)) found.push({ source: `assetsData:${kind}.${id}`, path: entry?.src });
    }
    return found;
}

// Every quoted or url(...) literal that contains assets/img/ in `text`.
function literals(text, source) {
    const found = [];
    const re = /["'(]([^"'()<>\n]*assets\/img\/[^"'()<>\n]*)["')]/g;
    let m;
    while ((m = re.exec(text)) !== null) found.push({ source, path: m[1].trim() });
    return found;
}

// index.html outside the block from `<div id="screen-game"` to `<div id="screen-catastrophe"`.
function fromIndexHtml(root) {
    const html = read(root, 'index.html');
    const start = html.indexOf('<div id="screen-game"');
    const end = html.indexOf('<div id="screen-catastrophe"');
    const kept = start >= 0 && end > start ? html.slice(0, start) + html.slice(end) : html;
    return literals(kept, 'index.html');
}

// url(...) in styles/main.css except the `.comic-page[...]` rules.
function fromCss(root) {
    const css = read(root, 'styles/main.css').replace(/\.comic-page\[[^{]*\{[^}]*\}/g, '');
    return literals(css, 'styles/main.css');
}

// assets/img/ literals in src/main.js.
function fromMain(root) {
    return literals(read(root, 'src/main.js'), 'src/main.js');
}

// Reachable_Image_Set as a list of { source, path }. ComicPages.js and src/minigames/* are not scanned.
export function collectReachableImagePaths(root = process.cwd(), assetMap = assetsData) {
    return [...fromAssetMap(assetMap), ...fromIndexHtml(root), ...fromCss(root), ...fromMain(root)];
}

function editDistance(a, b) {
    let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
        const row = [i];
        for (let j = 1; j <= b.length; j++) row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        prev = row;
    }
    return prev[b.length];
}

// Closest file name in `listing`: a case-insensitive match first, then the smallest edit distance. null for an empty listing.
export function closestFileName(name, listing) {
    if (!Array.isArray(listing) || listing.length === 0) return null;
    const lower = String(name).toLowerCase();
    const sameCase = listing.find(f => f.toLowerCase() === lower);
    if (sameCase) return sameCase;
    let best = null, bestDistance = Infinity;
    for (const f of listing) {
        const d = editDistance(lower, f.toLowerCase());
        if (d < bestDistance) { best = f; bestDistance = d; }
    }
    return best;
}

// Checks one path. Returns null when valid, otherwise { reason, closest }.
function checkOne(p, listing) {
    if (typeof p !== 'string' || p === '' || p.startsWith('/') || /^[a-z][a-z0-9+.-]*:/i.test(p)) return { reason: 'not-relative', closest: null };
    const at = p.indexOf(IMG_MARKER);
    const tail = at >= 0 ? p.slice(at + IMG_DIR.length) : p;
    if (/\s/.test(tail)) return { reason: 'not-encoded', closest: closestFileName(tail.replace(/\s/g, ' '), listing) };
    let decoded;
    try { decoded = decodeURIComponent(tail); } catch { return { reason: 'invalid-encoding', closest: null }; }
    // Case-sensitive exact match against the directory listing (never fs.existsSync).
    if (!listing.includes(decoded)) return { reason: 'missing', closest: closestFileName(decoded, listing) };
    return null;
}

// Runs the path checks. Returns { checked, failures: [{ source, path, reason, closest }] }; one check per collected path.
export function checkImagePaths(root = process.cwd(), assetMap = assetsData) {
    const listing = fs.readdirSync(path.join(root, 'assets/img'));
    const paths = collectReachableImagePaths(root, assetMap);
    const failures = [];
    for (const { source, path: p } of paths) {
        const problem = checkOne(p, listing);
        if (problem) failures.push({ source, path: p, ...problem });
    }
    return { checked: paths.length, failures };
}

// Asset_Map coverage (Requirement 24.4) and alt texts. Returns a list of problem strings (empty when fine).
export function checkAssetMapCoverage(assetMap, { crewIds, shipIds, eventIds, endingKeys }) {
    const problems = [];
    const need = (kind, ids) => {
        for (const id of ids) {
            const entry = assetMap?.[kind] && Object.hasOwn(assetMap[kind], id) ? assetMap[kind][id] : null;
            if (!entry) problems.push(`missing entry ${kind}.${id}`);
        }
    };
    need('crew', crewIds); need('ships', shipIds); need('events', eventIds); need('endings', endingKeys);
    for (const [kind, group] of Object.entries(assetMap ?? {})) {
        for (const [id, entry] of Object.entries(group)) {
            if (typeof entry?.alt !== 'string' || entry.alt.trim() === '') problems.push(`empty alt ${kind}.${id}`);
            if (typeof entry?.src !== 'string' || entry.src === '') problems.push(`empty src ${kind}.${id}`);
        }
    }
    return problems;
}
