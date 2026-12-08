/*
 * Ametone service worker: offline audio + app shell.
 *
 * Audio: /library/{id}/audio is answered from the offline folder (OPFS `tracks/`) when a complete copy of that
 * version is stored there; otherwise it goes to the network untouched. The page's offline engine
 * (src/features/offline) decides what is stored and downloads it in the background; this worker never starts a
 * download itself, so it never competes with playback. The one exception it handles: a big batch the page handed to
 * Background Fetch (Chromium; the browser finishes it even with the page closed) is written to the same folder here. File names must match
 * src/features/offline/names.ts: `k<fnv(t)>_<fnv(v)>_<quality>` (t = track_id, v = the audio version, both in the URL),
 * plus `<name>.ok` (JSON: type, size) once complete.
 * Range requests slice the stored File, which reads only the bytes asked for.
 *
 * Shell: the document (/) is network-first, so a deploy is never masked by a
 * stale index.html; the cached copy only answers when the network fails.
 * Hashed /assets/* files are immutable, so they are cache-first. Entries not
 * referenced by the newest index.html are dropped.
 *
 * Ambience: /ambient/*.ogg?v=N (Background Sound) is cache-first in its own cache and kept across deploys.
 *
 * Only registered on HTTPS or localhost (browsers refuse SWs elsewhere).
 */
const SHELL = 'ametone-shell-v1';
const SOUNDS = 'ametone-ambient';
const KEEP = [SHELL, SOUNDS];
const AUDIO_RE = /^\/library\/(\d+)\/audio$/;
const ASSET_RE = /^\/assets\//;
const AMBIENT_RE = /^\/ambient\/[^/]+\.ogg$/;
const ROOT = '/';
const OFFLINE_DIR = 'tracks';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
    for (const key of await caches.keys()) {
        if (key.startsWith('ametone-') && !KEEP.includes(key)) await caches.delete(key);
    }
    await self.clients.claim();
})()));

function fnv(s) {
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h.toString(36);
}

/** The stored copy of this exact track version (any quality), or null. */
async function stored(url) {
    if (!self.navigator.storage || !self.navigator.storage.getDirectory) return null;
    const t = url.searchParams.get('t');
    if (!t) return null;
    const v = url.searchParams.get('v') || '';
    const want = url.searchParams.get('q') === 'compact' ? ['compact', 'original'] : ['original', 'compact'];
    let dir;
    try {
        dir = await (await self.navigator.storage.getDirectory()).getDirectoryHandle(OFFLINE_DIR);
    } catch (err) {
        return null;
    }
    for (const q of want) {
        const base = `k${fnv(t)}_${fnv(v)}_${q}`;
        try {
            const meta = JSON.parse(await (await (await dir.getFileHandle(base + '.ok')).getFile()).text());
            const file = await (await dir.getFileHandle(base)).getFile();
            if (file.size === meta.size) return { file, type: meta.type || 'audio/mpeg' };
        } catch (err) { /* not stored in this quality */ }
    }
    return null;
}

// A range is read from the stored file into memory before answering (at most 8 MB; the player asks for the rest), so
// a copy that cannot be read (removed or rewritten meanwhile) falls back to the server instead of breaking the
// player mid-stream. `net=1` (the player's one retry, src/features/player/recover.ts) always goes to the server.
const RANGE_MAX = 8 * 1024 * 1024;

async function audio(e) {
    const url = new URL(e.request.url);
    if (url.searchParams.has('net')) return fetch(e.request);
    const hit = await stored(url);
    if (!hit) return fetch(e.request);
    const { file, type } = hit;
    const m = /bytes=(\d+)-(\d*)/.exec(e.request.headers.get('range') || '');
    if (!m) {
        return new Response(file, { status: 200, headers: { 'Content-Type': type, 'Content-Length': String(file.size), 'Accept-Ranges': 'bytes' } });
    }
    const start = +m[1];
    if (start >= file.size) {
        return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${file.size}` } });
    }
    const end = Math.min(m[2] ? +m[2] : file.size - 1, file.size - 1, start + RANGE_MAX - 1);
    let body;
    try {
        body = await file.slice(start, end + 1).arrayBuffer();
    } catch (err) {
        return fetch(e.request); // the stored copy went away or changed: the server has it
    }
    return new Response(body, {
        status: 206,
        headers: {
            'Content-Type': type,
            'Content-Range': `bytes ${start}-${end}/${file.size}`,
            'Content-Length': String(body.byteLength),
            'Accept-Ranges': 'bytes',
        },
    });
}

// Keep only the assets the newest index.html references; warm them for offline.
async function syncAssets(html) {
    const wanted = new Set([...html.matchAll(/["'(](\/assets\/[^"')\s]+)/g)]
        .map(m => new URL(m[1], self.location.origin).href));
    const cache = await caches.open(SHELL);
    for (const req of await cache.keys()) {
        if (ASSET_RE.test(new URL(req.url).pathname) && !wanted.has(req.url)) await cache.delete(req);
    }
    for (const url of wanted) {
        try { if (!(await cache.match(url))) await cache.add(url); } catch (err) { /* keep going */ }
    }
}

// Network-first: always the freshest shell; cache only as the offline fallback.
async function document_(e) {
    const cache = await caches.open(SHELL);
    try {
        const res = await fetch(e.request);
        if (res.ok) {
            const copy = res.clone();
            e.waitUntil((async () => {
                await cache.put(ROOT, copy.clone());
                await syncAssets(await copy.text());
            })().catch(() => { }));
        }
        return res;
    } catch (err) {
        const hit = await cache.match(ROOT);
        if (hit) return hit;
        throw err;
    }
}

// Background Sound files, kept for good: loaded once, then offline too. The page asks with ?v=<AMBIENT_VERSION>
// (src/features/ambient/mixes.ts), so a changed file has a new address; storing it drops the older copy.
async function sound(e, u) {
    const cache = await caches.open(SOUNDS);
    const hit = await cache.match(e.request.url);
    if (hit) return hit;
    const res = await fetch(e.request);
    if (res.ok) e.waitUntil((async () => {
        for (const req of await cache.keys()) if (new URL(req.url).pathname === u.pathname) await cache.delete(req);
        await cache.put(e.request.url, res.clone());
    })().catch(() => { }));
    return res;
}

// Cache-first: /assets/* are content-hashed, so a hit is never stale.
async function asset(e) {
    const cache = await caches.open(SHELL);
    const hit = await cache.match(e.request.url);
    if (hit) return hit;
    const res = await fetch(e.request);
    if (res.ok) e.waitUntil(cache.put(e.request.url, res.clone()).catch(() => { }));
    return res;
}

self.addEventListener('fetch', e => {
    const u = new URL(e.request.url);
    if (e.request.method !== 'GET') return;
    // Track audio may live on another address (the web client hosted apart from its server, docs/plan.md phase 12):
    // stored copies belong to this page's address and answer for it too. Everything else is this address's only.
    if (AUDIO_RE.test(u.pathname) && u.searchParams.has('t')) return e.respondWith(audio(e));
    if (u.origin !== self.location.origin) return;
    if (AUDIO_RE.test(u.pathname)) e.respondWith(audio(e));
    else if (ASSET_RE.test(u.pathname)) e.respondWith(asset(e));
    else if (AMBIENT_RE.test(u.pathname) && u.searchParams.has('v')) e.respondWith(sound(e, u));
    else if (e.request.mode === 'navigate' && u.pathname === ROOT) e.respondWith(document_(e));
});

// ------------------------------------------------------------------------------------------- Background Fetch
// The page (src/features/offline/background.ts) starts it for big batches on phones; full files, no ranges.
const BG_ID = 'ametone-offline';

async function tell(msg) {
    for (const c of await self.clients.matchAll({ includeUncontrolled: true })) c.postMessage(msg);
}

async function storeBatch(e) {
    let stored = 0;
    try {
        const dir = await (await self.navigator.storage.getDirectory()).getDirectoryHandle(OFFLINE_DIR, { create: true });
        for (const rec of await e.registration.matchAll()) {
            const res = await rec.responseReady.catch(() => null);
            if (!res || !res.ok || !res.body) continue;
            const url = new URL(rec.request.url);
            const q = url.searchParams.get('q') === 'compact' ? 'compact' : 'original';
            // Until the Compact copy is made the server answers with the original: the page asks again later.
            if (q === 'compact' && res.headers.get('x-ametone-quality') !== 'compact') continue;
            const base = `k${fnv(url.searchParams.get('t') || '')}_${fnv(url.searchParams.get('v') || '')}_${q}`;
            try {
                const fh = await dir.getFileHandle(base, { create: true });
                await res.body.pipeTo(await fh.createWritable());
                const size = (await fh.getFile()).size;
                const ok = await (await dir.getFileHandle(base + '.ok', { create: true })).createWritable();
                await ok.write(JSON.stringify({ type: (res.headers.get('content-type') || 'audio/mpeg').split(';')[0], size }));
                await ok.close();
                stored++;
            } catch (err) { /* the page's own download finishes this one */ }
        }
    } finally {
        await tell({ type: 'offline-bg', stored });
    }
    return stored;
}

self.addEventListener('backgroundfetchsuccess', e => e.waitUntil((async () => {
    const n = await storeBatch(e);
    await e.updateUI({ title: `${n} track${n === 1 ? '' : 's'} ready offline` }).catch(() => { });
})()));
// A failed batch keeps what did arrive; the page downloads the rest itself.
self.addEventListener('backgroundfetchfail', e => e.waitUntil(storeBatch(e)));
self.addEventListener('backgroundfetchabort', e => e.waitUntil(tell({ type: 'offline-bg', stored: 0 })));
self.addEventListener('backgroundfetchclick', e => e.waitUntil(self.clients.openWindow('/#/settings')));
