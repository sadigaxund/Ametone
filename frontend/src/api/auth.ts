import { apiDelete, apiGet, apiPatch, apiPost, apiPut } from "./client";
import { mediaUrl } from "./server";

export interface AuthUser {
  id: string;
  name: string;
  role: "admin" | "member";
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
export const setupAuth = (name: string, password: string, app = false) => apiPost<SignedIn>("/auth/setup", { name, password, app });
export const signIn = (name: string, password: string, app = false, label = "") =>
  apiPost<SignedIn>("/auth/login", { name, password, app, label });
/** Sign-in by pairing (docs/plan.md 15.8): a short code for another device (5 minutes, single use)… */
export const pairCode = () => apiPost<{ code: string; expires: number }>("/auth/pair");
/** …which that device trades for its own app session. */
export const claimPairCode = (code: string, label = "") => apiPost<SignedIn>("/auth/pair/claim", { code, label });
/** Your picture (base64 JPEG/PNG); null goes back to the initial. */
export const putPicture = (coverBase64: string | null) => apiPut<{ picture: string }>("/auth/picture", { cover_base64: coverBase64 });
export const pictureUrl = (uid: string, version: string) => mediaUrl(`/users/${encodeURIComponent(uid)}/picture?v=${encodeURIComponent(version)}`);
export const signOut = () => apiPost<{ ok: boolean }>("/auth/logout");
export const changePassword = (current: string, next: string, app = false) =>
  apiPost<SignedIn>("/auth/password", { current, new: next, app });
export const listSessions = () => apiGet<{ current: string; sessions: SessionInfo[] }>("/auth/sessions");
export const endSession = (id: string) => apiDelete<{ ok: boolean }>(`/auth/sessions/${encodeURIComponent(id)}`);
export const listUsers = () => apiGet<{ users: AuthUser[] }>("/auth/users");
export const addUser = (name: string, password: string, role: AuthUser["role"]) => apiPost<AuthUser>("/auth/users", { name, password, role });
export const editUser = (id: string, patch: { role?: AuthUser["role"]; password?: string }) =>
  apiPatch<AuthUser>(`/auth/users/${encodeURIComponent(id)}`, patch);
export const removeUser = (id: string) => apiDelete<{ ok: boolean }>(`/auth/users/${encodeURIComponent(id)}`);
