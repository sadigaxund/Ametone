// A server without a library, used by the Android app for Import: the server's sources, preview and effects do the work,
// and a saved track lands in the Music Folder.
import { phoneFetch } from "./local";
import { apiUrl, authHeaders } from "./server";

/** `/config` on such a server: the phone library's, with the server's sources, sign-in, id and version. A server that does
 *  not answer or wants a sign-in answers as itself. */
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
