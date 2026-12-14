/** Thin typed fetch client. Errors carry the backend `detail` when present. */
import { serverLink, apiUrl, authHeaders, isPhoneLibrary, isProcessing, phoneAnswers, SIGNED_OUT_EVENT } from "./server";
import { processingConfig } from "./processing";
import { phoneFetch, phoneSide, phoneSideFetch } from "./local";
import { remoteFetch } from "./away";

export class ApiError extends Error {
  readonly status: number;
  /** The server's whole music folder cannot be reached (backend folder.py). */
  readonly folderAway: boolean;
  constructor(status: number, message: string, folderAway = false) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.folderAway = folderAway;
  }
}

type Query = Record<string, string | number | boolean | null | undefined>;

export function withQuery(path: string, query?: Query): string {
  if (!query) return path;
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v !== undefined && v !== null) params.set(k, String(v));
  }
  const qs = params.toString();
  return qs ? `${path}${path.includes("?") ? "&" : "?"}${qs}` : path;
}

async function errorMessage(res: Response): Promise<string> {
  const text = await res.text().catch(() => "");
  try {
    const body: unknown = JSON.parse(text);
    if (body && typeof body === "object" && "detail" in body) {
      const d = (body as { detail: unknown }).detail;
      if (typeof d === "string") return d;
      return JSON.stringify(d);
    }
  } catch {
    /* not JSON */
  }
  return text || `${res.status} ${res.statusText}`;
}

export interface RequestOptions {
  query?: Query;
  signal?: AbortSignal;
  /** The server may need minutes for this answer (it fetches the track from its source first): no time limit. */
  patient?: boolean;
}

async function request<T>(
  method: string,
  path: string,
  body: unknown,
  opts: RequestOptions = {},
): Promise<T> {
  // A page talking to another address (the app): a wrong or unreachable address must fail in seconds, not hang until
  // the system gives up (minutes). Reads only: uploads and saves may take long.
  const full = withQuery(path, opts.query);
  const local = phoneAnswers(full);
  const signal = opts.signal ?? (serverLink().base && !local && method === "GET" && !opts.patient ? AbortSignal.timeout(path.startsWith("/auth/") || path.startsWith("/config") ? 6000 : 15000) : undefined);
  const init: RequestInit = { method, signal, headers: authHeaders() };
  if (body instanceof FormData || body instanceof Blob) {
    init.body = body; // raw bytes (an upload piece) or a form: never JSON
  } else if (body !== undefined) {
    init.headers = { ...authHeaders(), "Content-Type": "application/json" };
    init.body = JSON.stringify(body);
  }
  let res: Response;
  try {
    const side = isPhoneLibrary() ? null : phoneSide(full);
    res = isProcessing() && path === "/config"
      ? await processingConfig()
      : local
      ? await phoneFetch(method, full, body instanceof FormData || body instanceof Blob ? undefined : body)
      : side
      ? await phoneSideFetch(method, side, body instanceof FormData || body instanceof Blob ? undefined : body)
      : await remoteFetch(method, withQuery(path, opts.query), init, () => fetch(apiUrl(withQuery(path, opts.query)), init));
  } catch (e) {
    if (e instanceof DOMException && e.name === "TimeoutError") throw new ApiError(0, `No answer from ${serverLink().base || "the server"}.`);
    throw e;
  }
  if (res.status === 401 && !path.startsWith("/auth/")) window.dispatchEvent(new Event(SIGNED_OUT_EVENT));
  if (!res.ok) {
    const away = res.status === 503 || res.status === 504 ? await res.clone().json().then((d: { away?: boolean }) => !!d.away, () => false) : false;
    throw new ApiError(res.status, await errorMessage(res), away);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const apiGet = <T>(path: string, opts?: RequestOptions) =>
  request<T>("GET", path, undefined, opts);
export const apiPost = <T>(path: string, body?: unknown, opts?: RequestOptions) =>
  request<T>("POST", path, body, opts);
export const apiPatch = <T>(path: string, body?: unknown, opts?: RequestOptions) =>
  request<T>("PATCH", path, body, opts);
export const apiPut = <T>(path: string, body?: unknown, opts?: RequestOptions) =>
  request<T>("PUT", path, body, opts);
export const apiDelete = <T>(path: string, opts?: RequestOptions) =>
  request<T>("DELETE", path, undefined, opts);

/** Encodes a path or query part; spaces become %20, as in the addresses the server makes. */
export const enc = encodeURIComponent;
