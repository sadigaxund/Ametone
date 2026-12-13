// Several addresses of one server in the Android app (docs/plan.md 17.6): home and public, say. The app uses the first
// that answers, in the owner's order, and only an address that answers with this server's id (`server_id` in
// /config), so its sign-in never goes to another server. Checked when the app starts, every minute, and at once when
// the address in use stops answering (before the app falls back to what it remembered). The same sign-in works at
// every address. A switch back to an earlier address waits while music plays from a working one.
import { create } from "zustand";
import { REMOTE_PAGE } from "@/app/appBuild";
import { extraHeadersFor } from "./extraHeaders";
import { isPhoneLibrary, serverLink, setServerLink } from "./server";

export interface AddressCheck {
  ok: boolean | null;
  ms: number;
  /** Why it is not used: no answer, or another server. */
  error?: string;
}

export const useAddresses = create<{ checks: Record<string, AddressCheck>; base: string }>(() => ({ checks: {}, base: "" }));

/** Something is playing from the address in use (the player says so; set by the player, avoids an import cycle). */
let busy: () => boolean = () => false;
export const setAddressBusy = (fn: () => boolean) => void (busy = fn);
/** Called after a switch, so whatever holds an address of the old one can move (the playing track). */
const moved = new Set<() => void>();
export const onAddressSwitch = (fn: () => void) => (moved.add(fn), () => void moved.delete(fn));

/** One address's /config, without the sign-in (it is sent only once the id matches). */
export async function probeAddress(url: string, timeout = 4000): Promise<AddressCheck & { id?: string }> {
  const t0 = performance.now();
  try {
    const r = await fetch(`${url}/config`, { headers: extraHeadersFor(url), signal: AbortSignal.timeout(timeout) });
    const ms = Math.round(performance.now() - t0);
    if (!r.ok) return { ok: false, ms, error: `Answers ${r.status}` };
    const c = (await r.json()) as { server_id?: string; version?: string; client?: boolean };
    if (!c.version) return { ok: false, ms, error: "Not an Ametone server" };
    if (c.client) return { ok: false, ms, error: "An Ametone client, not a server" };
    return { ok: true, ms, id: c.server_id };
  } catch {
    return { ok: false, ms: 0, error: "No answer" };
  }
}

let running: Promise<boolean> | null = null;

/**
 * Check every address and use the first that answers as this server. `failing`: the one in use just stopped
 * answering (switch even while playing). Answers whether the address in use changed.
 */
export function pickAddress(failing = false): Promise<boolean> {
  running ??= run(failing).finally(() => (running = null));
  return running;
}

async function run(failing: boolean): Promise<boolean> {
  const link = serverLink();
  if (!REMOTE_PAGE || isPhoneLibrary() || link.addresses.length < 1) return false;
  const results = await Promise.all(link.addresses.map(async (u) => [u, await probeAddress(u)] as const));
  // The id is learnt from the address in use the first time (older servers have none: any Ametone server then).
  const mine = link.serverId || results.find(([u, r]) => u === link.base && r.ok)?.[1].id || "";
  if (mine && mine !== link.serverId) setServerLink({ serverId: mine });
  const checks: Record<string, AddressCheck> = {};
  for (const [u, r] of results) {
    const other = r.ok && mine && r.id && r.id !== mine;
    checks[u] = other ? { ok: false, ms: r.ms, error: "Another server" } : { ok: r.ok, ms: r.ms, error: r.error };
  }
  const best = link.addresses.find((u) => checks[u]?.ok);
  useAddresses.setState({ checks, base: link.base });
  if (!best || best === link.base) return false;
  const current = checks[link.base];
  // Moving up while music plays from a working address waits for a quiet moment (the next check).
  if (current?.ok && !failing && busy()) return false;
  setServerLink({ base: best });
  useAddresses.setState({ base: best });
  moved.forEach((fn) => fn());
  return true;
}

/** Add an address: it must answer as this server. Resolves an error to show, or null when it was added. */
export async function addAddress(raw: string): Promise<string | null> {
  const url = raw.trim().replace(/\/+$/, "");
  if (!/^https?:\/\/[^/\s]+/.test(url)) return "Type a full address, starting with http:// or https://.";
  const link = serverLink();
  if (link.addresses.includes(url)) return "That address is already in the list.";
  const r = await probeAddress(url, 8000);
  if (!r.ok) return `${r.error ?? "No answer"} at this address.`;
  const mine = link.serverId || (await probeAddress(link.base)).id || "";
  if (mine && r.id && r.id !== mine) return "This address leads to another Ametone server.";
  setServerLink({ addresses: [...link.addresses, url], serverId: mine || r.id || "" });
  useAddresses.setState((s) => ({ checks: { ...s.checks, [url]: { ok: true, ms: r.ms } } }));
  return null;
}

/** Remove an address (never the last one; the one in use moves to the next that answers). */
export function removeAddress(url: string) {
  const link = serverLink();
  if (link.addresses.length < 2) return;
  const addresses = link.addresses.filter((u) => u !== url);
  setServerLink({ addresses });
  if (url === link.base) {
    setServerLink({ base: addresses[0]! });
    useAddresses.setState({ base: addresses[0]! });
    moved.forEach((fn) => fn());
    void pickAddress(true);
  }
}

/** The order to try them in. */
export function moveAddress(from: number, to: number) {
  const next = [...serverLink().addresses];
  const [m] = next.splice(from, 1);
  next.splice(to, 0, m!);
  setServerLink({ addresses: next });
  void pickAddress();
}

let timer: ReturnType<typeof setInterval> | undefined;
/** Check at start and every minute (the app only). */
export function watchAddresses() {
  if (!REMOTE_PAGE || timer) return;
  void pickAddress();
  timer = setInterval(() => void (serverLink().addresses.length > 1 && pickAddress()), 60_000);
}
