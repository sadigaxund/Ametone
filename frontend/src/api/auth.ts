import { apiDelete, apiGet, apiPatch, apiPost } from "./client";

export interface AuthUser {
  id: string;
  name: string;
  role: "admin" | "member";
  created?: number;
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
