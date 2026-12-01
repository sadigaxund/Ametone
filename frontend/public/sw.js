/*
 * Youtify service worker: offline audio + app shell.
 *
 * Audio: /library/{id}/audio is answered from the offline folder (OPFS `tracks/`) when a complete copy of that
 * version is stored there; otherwise it goes to the network untouched. The page's offline engine
 * (src/features/offline) decides what is stored and downloads it in the background; this worker never
 * downloads anything itself, so it never competes with playback. File names must match
 * src/features/offline/names.ts: `t<id>_<fnv(v)>_<quality>`, plus `<name>.ok` (JSON: type, size) once complete.
 * Range requests slice the stored File, which reads only the bytes asked for.
 *
 * Shell: the document (/) is network-first, so a deploy is never masked by a
 * stale index.html; the cached copy only answers when the network fails.
 * Hashed /assets/* files are immutable, so they are cache-first. Entries not
 * referenced by the newest index.html are dropped.
 *
 * Only registered on HTTPS or localhost (browsers refuse SWs elsewhere).
 */
const SHELL = 'youtify-shell-v1';
// The old audio cache is left for the page to move into OPFS (src/features/offline/migrate.ts), then it deletes it.
const KEEP = [SHELL, 'youtify-audio-v1'];
const AUDIO_RE = /^\/library\/(\d+)\/audio$/;
const ASSET_RE = /^\/assets\//;
const ROOT = '/';
const OFFLINE_DIR = 'tracks';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
    for (const key of await caches.keys()) {
        if (key.startsWith('youtify-') && !KEEP.includes(key)) await caches.delete(key);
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
    const id = AUDIO_RE.exec(url.pathname)[1];
    const v = url.searchParams.get('v') || '';
    const want = url.searchParams.get('q') === 'compact' ? ['compact', 'original'] : ['original', 'compact'];
    let dir;
    try {
        dir = await (await self.navigator.storage.getDirectory()).getDirectoryHandle(OFFLINE_DIR);
    } catch (err) {
        return null;
    }
    for (const q of want) {
        const base = `t${id}_${fnv(v)}_${q}`;
        try {
            const meta = JSON.parse(await (await (await dir.getFileHandle(base + '.ok')).getFile()).text());
            const file = await (await dir.getFileHandle(base)).getFile();
            if (file.size === meta.size) return { file, type: meta.type || 'audio/mpeg' };
        } catch (err) { /* not stored in this quality */ }
    }
    return null;
}

async function audio(e) {
    const url = new URL(e.request.url);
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
    const end = m[2] ? Math.min(+m[2], file.size - 1) : file.size - 1;
    return new Response(file.slice(start, end + 1), {
        status: 206,
        headers: {
            'Content-Type': type,
            'Content-Range': `bytes ${start}-${end}/${file.size}`,
            'Content-Length': String(end - start + 1),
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
    if (e.request.method !== 'GET' || u.origin !== self.location.origin) return;
    if (AUDIO_RE.test(u.pathname)) e.respondWith(audio(e));
    else if (ASSET_RE.test(u.pathname)) e.respondWith(asset(e));
    else if (e.request.mode === 'navigate' && u.pathname === ROOT) e.respondWith(document_(e));
});
