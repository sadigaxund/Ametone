// A processing-only server (docs/plan.md, 2026-12-08; mock https://claude.ai/artifact/KukJ28hGFCwqhc93gtH7CM part 2):
// a server without a library, used by the Android app for Import. The phone keeps its own library; the server's
// sources, preview, effects and rendering do the work, and a saved track lands in the Music Folder.
import { phoneFetch } from "./local";
import { apiUrl, authHeaders } from "./server";

/**
 * `/config` while on a processing-only server: the phone library's, plus the server's sources, sign-in, id and
 * version. The library is the phone's (`browser_download_mode` off, as in the phone library); a save on the server
 * hands the file back (`browser_download` in its progress) and the app keeps it (keepProcessed.ts).
 * A server that stops answering, or wants a sign-in, answers as itself (the page shows why, or the sign-in).
 */
export async function processingConfig(): Promise<Response> {
  const phone = (await (await phoneFetch("GET", "/config", undefined)).json()) as Record<string, unknown>;
  const r = await fetch(apiUrl("/config"), { headers: authHeaders(), signal: AbortSignal.timeout(6000) });
  if (!r.ok) return r;
  const srv = (await r.json()) as Record<string, unknown> & { library?: { mode?: string } };
  return new Response(JSON.stringify({
    ...phone,
    sources: srv.sources ?? [],
    auth: srv.auth ?? { enabled: false, user: null },
    server_id: srv.server_id,
    server_version: srv.version,
    api: srv.api, // the server's compatibility (api/compat.ts), not the phone's
    features: srv.features,
    // A server that has a library now (set up since): the page moves over to it (configStore).
    server_library: srv.library?.mode,
    processing: true,
  }), { status: 200, headers: { "content-type": "application/json" } });
}
