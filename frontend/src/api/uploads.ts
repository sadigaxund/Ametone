import { apiPost, apiPut, ApiError } from "./client";

/** Files over this go up in pieces first: a tunnel such as Cloudflare's takes at most 100 MB per request. */
export const PIECES_ABOVE = 90 * 1024 * 1024;

/** Upload `file` in pieces (POST /uploads, then PUT each piece in order); resolves to the staged id. */
export async function uploadInPieces(file: File, name?: string, onProgress?: (sent: number, total: number) => void): Promise<string> {
  const { id, piece } = await apiPost<{ id: string; piece: number }>("/uploads", { name: name ?? file.name, size: file.size });
  let offset = 0;
  while (offset < file.size) {
    const end = Math.min(file.size, offset + piece);
    let tries = 0;
    for (;;) {
      try {
        await apiPut(`/uploads/${id}`, file.slice(offset, end), { query: { offset } });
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
      fd.append("staged", await uploadInPieces(file, name ?? file.name, (s) => onProgress?.(base + s, total)));
      done += file.size;
    } else if (name) fd.append("files", file, name);
    else fd.append("files", file);
  }
  return fd;
}
