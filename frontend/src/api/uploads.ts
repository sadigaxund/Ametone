import { apiPost, apiPut, ApiError } from "./client";
import { apiUrl, authHeaders } from "./server";

/** Files over this go up in pieces first: a tunnel such as Cloudflare's takes at most 100 MB per request. */
export const PIECES_ABOVE = 90 * 1024 * 1024;

/** Upload `file` in pieces (POST /uploads, then PUT each piece in order); resolves to the staged id.
 *  `library`: for POST /library/import, so the pieces go to the server that has the library. */
export async function uploadInPieces(file: File, name?: string, onProgress?: (sent: number, total: number) => void, signal?: AbortSignal, library?: 1): Promise<string> {
  const { id, piece } = await apiPost<{ id: string; piece: number }>("/uploads", { name: name ?? file.name, size: file.size }, { query: { library }, signal });
  let offset = 0;
  while (offset < file.size) {
    const end = Math.min(file.size, offset + piece);
    let tries = 0;
    for (;;) {
      try {
        await apiPut(`/uploads/${id}`, file.slice(offset, end), { query: { offset, library }, signal });
        break;
      } catch (e) {
        const m = e instanceof ApiError && e.status === 409 ? /at (\d+)/.exec(e.message) : null;
        if (m) { // the server has more than we thought (a piece that arrived but whose answer was lost)
          const have = Number(m[1]);
          if (have >= end) { offset = have; break; }
          offset = have;
          continue;
        }
        if (e instanceof ApiError && e.status >= 400 && e.status < 500 && e.status !== 408 && e.status !== 429) throw e;
        if (++tries >= 3) throw e;
      }
    }
    if (offset < end) offset = end;
    onProgress?.(offset, file.size);
  }
  return id;
}

/** A form for POST /library/import: small files as they are, big ones staged in pieces first (`staged`, repeated). */
export async function importForm(entries: { file: File; name?: string }[], onProgress?: (sent: number, total: number) => void, later = false): Promise<FormData> {
  const fd = new FormData();
  if (later) fd.append("later", "true");
  const total = entries.reduce((a, e) => a + (e.file.size > PIECES_ABOVE ? e.file.size : 0), 0);
  let done = 0;
  for (const { file, name } of entries) {
    if (file.size > PIECES_ABOVE) {
      const base = done;
      fd.append("staged", await uploadInPieces(file, name ?? file.name, (s) => onProgress?.(base + s, total), undefined, 1));
      done += file.size;
    } else if (name) fd.append("files", file, name);
    else fd.append("files", file);
  }
  return fd;
}

/** POST a form with the upload's progress (fetch has none): `onProgress(sent, total)` while the bytes go up; `signal` aborts. */
export function postFormProgress<T>(path: string, fd: FormData, onProgress: (sent: number, total: number) => void, signal?: AbortSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open("POST", apiUrl(path));
    for (const [k, v] of Object.entries(authHeaders())) x.setRequestHeader(k, v);
    x.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(e.loaded, e.total); };
    x.onload = () => {
      if (x.status >= 200 && x.status < 300) return resolve(JSON.parse(x.responseText) as T);
      let msg = x.responseText || `${x.status} ${x.statusText}`;
      try { const d = (JSON.parse(x.responseText) as { detail?: unknown }).detail; if (d !== undefined) msg = typeof d === "string" ? d : JSON.stringify(d); } catch { /* not JSON */ }
      reject(new ApiError(x.status, msg));
    };
    x.onerror = () => reject(new ApiError(0, "The upload did not reach the server."));
    const stop = () => { x.abort(); reject(new DOMException("Aborted", "AbortError")); };
    if (signal?.aborted) return stop();
    signal?.addEventListener("abort", stop, { once: true });
    x.send(fd);
  });
}
