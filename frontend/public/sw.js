/*
 * Youtify service worker: offline/instant audio cache + app shell.
 *
 * Audio: cache-first for /library/{id}/audio. Cached tracks play from local
 * disk (Range requests answered by slicing the stored blob); uncached tracks
 * stream from the network while a full copy is fetched in the background
 * ("cache on play"). The page additionally prefetches the server's
 * /cache-plan (favorites / most played / recent) via postMessage.
 *
 * Shell: the document (/) is network-first, so a deploy is never masked by a
 * stale index.html; the cached copy only answers when the network fails.
 * Hashed /assets/* files are immutable, so they are cache-first. Entries not
 * referenced by the newest index.html are dropped.
 *
 * Only registered on HTTPS or localhost (browsers refuse SWs elsewhere).
 */
const CACHE = 'youtify-audio-v1';
const SHELL = 'youtify-shell-v1';
const KEEP = [CACHE, SHELL];
const AUDIO_RE = /^\/library\/\d+\/audio$/;
const ASSET_RE = /^\/assets\//;
const ROOT = '/';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
    // Evict caches from older worker versions.
    for (const key of await caches.keys()) {
        if (key.startsWith('youtify-') && !KEEP.includes(key)) await caches.delete(key);
    }
    await self.clients.claim();
})()));

async function cacheFull(url) {
    const cache = await caches.open(CACHE);
    if (await cache.match(url)) return;
    // Plain fetch (no Range header) so we store the complete file.
    const res = await fetch(url);
    if (res.ok && res.status === 200) await cache.put(url, res);
}

async function fromCache(req) {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req.url);
    if (!hit) return null;
    const range = req.headers.get('range');
    if (!range) return hit.clone();
    const m = /bytes=(\d+)-(\d*)/.exec(range);
    if (!m) return hit.clone();
    const blob = await hit.blob();
    const start = +m[1];
    const end = m[2] ? Math.min(+m[2], blob.size - 1) : blob.size - 1;
    if (start >= blob.size) return hit.clone();
    return new Response(blob.slice(start, end + 1), {
        status: 206,
        headers: {
            'Content-Type': hit.headers.get('Content-Type') || 'audio/mpeg',
            'Content-Range': `bytes ${start}-${end}/${blob.size}`,
            'Content-Length': String(end - start + 1),
            'Accept-Ranges': 'bytes',
        },
    });
}

async function audio(e) {
    const cached = await fromCache(e.request);
    if (cached) return cached;
    // Cache-on-play: full copy fetched in the background, network serves now.
    e.waitUntil(cacheFull(e.request.url).catch(() => { }));
    return fetch(e.request);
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

self.addEventListener('message', e => {
    const msg = e.data || {};
    if (msg.type === 'prefetch' && Array.isArray(msg.urls)) {
        e.waitUntil((async () => {
            const cache = await caches.open(CACHE);
            const wanted = new Set(msg.urls.map(u => new URL(u, self.location.origin).href));
            const wantedBases = new Set([...wanted].map(u => u.split('?')[0]));
            // Drop stale versions of planned tracks (updated_at changed).
            for (const req of await cache.keys()) {
                if (wantedBases.has(req.url.split('?')[0]) && !wanted.has(req.url)) {
                    await cache.delete(req);
                }
            }
            for (const url of wanted) {
                try { await cacheFull(url); } catch (err) { /* keep going */ }
            }
        })());
    } else if (msg.type === 'clear') {
        e.waitUntil(caches.delete(CACHE));
    }
});
