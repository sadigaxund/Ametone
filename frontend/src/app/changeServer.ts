// Change Server (PHN-33): what goes when this device moves from one server to another. The same server at another
// address changes nothing; another server's copies, choices of what to keep and remembered lists go at once, after
// saying so. Changes still waiting for the old server stay, under its name, and go there when it is used again.
import { probeAddress } from "@/api/addresses";
import { forgetServer, waitingFor } from "@/api/away/store";
import { sendWaiting } from "@/api/away/send";
import { PHONE, serverLink, setServerLink } from "@/api/server";
import { fmtBytes, plural } from "@/features/settings/format";
import { flushListens } from "@/features/player/listen";
import { useOfflinePrefs } from "@/features/offline/prefs";
import { listStored, removeAllStored } from "@/features/offline/store";
import { stopOffline } from "@/features/offline/sync";
import { APP_BUILD } from "./appBuild";
import { confirm } from "./confirm";

/** Is the server at `base` the one this device used last (also when it answers at an address not seen before)? */
export async function isSameServer(base: string): Promise<boolean> {
  const was = serverLink();
  const known = was.addresses.includes(base);
  if (!was.serverId) return known;
  const { id } = await probeAddress(base);
  return id ? id === was.serverId : known;
}

/** The same server, at `base`: its other addresses and everything kept for it stay. */
export function sameServerAt(base: string, token: string, mediaKey: string) {
  const { addresses, serverId } = serverLink();
  setServerLink({ base, token, mediaKey, serverId, addresses: addresses.includes(base) ? addresses : [...addresses, base] });
}

/** Say what goes with the server used until now. True: nothing goes, or the person agreed. */
export async function agreeToLeave(): Promise<boolean> {
  const was = serverLink();
  if (!was.addresses.length) return true; // the first server of this device
  if (was.base && was.base !== PHONE) {
    // What waits goes to the old server while it is still the one in use (a server that is gone is not waited for).
    await Promise.race([Promise.all([sendWaiting(), flushListens()]), new Promise((r) => setTimeout(r, 8000))]).catch(() => {});
  }
  const bytes = (await listStored().catch(() => [])).reduce((n, f) => n + f.have, 0);
  const waiting = was.serverId ? await waitingFor(was.serverId) : 0;
  if (!bytes && !waiting) return true;
  const host = was.addresses[0]!.replace(/^https?:\/\//, "");
  const device = APP_BUILD ? "phone" : "device";
  const says = [
    bytes ? `Offline copies from ${host} are removed from this ${device} (${fmtBytes(bytes)}).` : "",
    waiting ? `${plural(waiting, "change")} could not be sent to ${host}. ${waiting === 1 ? "It waits" : "They wait"} on this ${device} and ${waiting === 1 ? "goes" : "go"} there when you connect to it again.` : "",
  ];
  return confirm({ title: "Change server?", description: says.filter(Boolean).join(" "), confirmLabel: "Change Server" });
}

/** Remove what was kept from the server used until now. Before the link changes: its lists are named by its address. */
export async function forgetOldServer(): Promise<void> {
  const { addresses } = serverLink();
  if (!addresses.length) return;
  stopOffline();
  useOfflinePrefs.getState().set({ kept: [] });
  await removeAllStored();
  await forgetServer(addresses);
}
