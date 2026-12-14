import { apiDelete, apiGet, apiPatch, apiPost, apiPut } from "./client";
import { deviceId } from "./deviceId";
import { extraHeadersFor } from "./extraHeaders";
import { mediaUrl } from "./server";

/** Roles (docs/plan.md 20): admin changes the server; editor changes the shared library; listener plays. */
export type Role = "admin" | "editor" | "listener";
export const roleOf = (r: string | undefined | null): Role => (r === "admin" || r === "listener" ? r : r === "editor" || r === "member" ? "editor" : "listener");

export interface AuthUser {
  id: string;
  name: string;
  /** "member" comes from servers before 3.11 and means editor (`roleOf`). */
  role: Role | "member";
  created?: number;
  /** Version of the account's picture; empty: none (the initial shows). */
  picture?: string;
}

/** A new session. Browsers keep it as a cookie; an app keeps `token` and `media_key` (api/server.ts). */
export interface SignedIn {
  token: string;
  media_key: string;
  user: AuthUser;
  expires: number;
  session: string;
}

export interface SessionInfo {
  id: string;
  kind: "browser" | "app";
  label: string;
  created: number;
  last: number;
  expires: number;
}

export const authStatus = () => apiGet<{ enabled: boolean; user: AuthUser | null }>("/auth/status");
/** The first start's "Continue without accounts" (needs the setup code, like the first admin). */
export const openServer = (code: string) => apiPost<{ open: boolean }>("/auth/open", { code });
export const setupAuth = (name: string, password: string, app = false, code = "") => apiPost<SignedIn>("/auth/setup", { name, password, app, code, device: deviceId() });
export const signIn = (name: string, password: string, app = false, label = "") =>
  apiPost<SignedIn>("/auth/login", { name, password, app, label, device: deviceId() });
/** Sign-in by pairing (docs/plan.md 15.8): a short code for another device (5 minutes, single use)… */
export const pairCode = () => apiPost<{ code: string; expires: number }>("/auth/pair");
/** …which that device trades for its own app session. */
export const claimPairCode = (code: string, label = "") => apiPost<SignedIn>("/auth/pair/claim", { code, label, device: deviceId() });
/** Ask an address this page does not use (yet): the server in use stays as it is until the new one worked. */
export async function askAt<T>(base: string, path: string, body?: unknown): Promise<T> {
  const r = await fetch(base + path, {
    method: body ? "POST" : "GET", headers: { ...extraHeadersFor(base), ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify({ ...body, device: deviceId() }) : undefined, signal: AbortSignal.timeout(body ? 15000 : 6000),
  });
  const d = (await r.json().catch(() => ({}))) as T & { detail?: string };
  if (!r.ok) throw new Error(d.detail || `The server answered ${r.status}.`);
  return d;
}
/** Your picture (base64 JPEG/PNG); null goes back to the initial. */
export const putPicture = (coverBase64: string | null) => apiPut<{ picture: string }>("/auth/picture", { cover_base64: coverBase64 });
export const pictureUrl = (uid: string, version: string) => mediaUrl(`/users/${encodeURIComponent(uid)}/picture?v=${encodeURIComponent(version)}`);
export const signOut = () => apiPost<{ ok: boolean }>("/auth/logout");
export const changePassword = (current: string, next: string, app = false) =>
  apiPost<SignedIn>("/auth/password", { current, new: next, app, label: app ? "Ametone for Android" : "", device: deviceId() });

const SAID = "ametone.device.said";
/** Signed in before devices had an id: say it once for this server's account (an older server answers 404). */
export async function sayDevice(server: string, user: string) {
  const what = `${server}|${user}|${deviceId()}`;
  try {
    if (localStorage.getItem(SAID) === what) return;
    await apiPost("/auth/device", { device: deviceId() });
    localStorage.setItem(SAID, what);
  } catch {
    /* an older server, or away: the next start asks again */
  }
}
export const listSessions = () => apiGet<{ current: string; sessions: SessionInfo[] }>("/auth/sessions");
export const endSession = (id: string) => apiDelete<{ ok: boolean }>(`/auth/sessions/${encodeURIComponent(id)}`);
export const listUsers = () => apiGet<{ users: AuthUser[] }>("/auth/users");
export const addUser = (name: string, password: string, role: Role) => apiPost<AuthUser>("/auth/users", { name, password, role });
export const editUser = (id: string, patch: { role?: Role; password?: string }) =>
  apiPatch<AuthUser>(`/auth/users/${encodeURIComponent(id)}`, patch);
export const removeUser = (id: string) => apiDelete<{ ok: boolean }>(`/auth/users/${encodeURIComponent(id)}`);
