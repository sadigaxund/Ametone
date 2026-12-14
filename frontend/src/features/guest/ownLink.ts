// Your own share link, opened in the app (SHR-25): it is your own Shared list, never a guest's visit, so it costs no
// open, no listener and no "once", and what you hear counts in your own stats.
import { listShares, sharesKey } from "@/api";
import { serverLink } from "@/api/server";
import { useConfig } from "@/app/configStore";
import { queryClient } from "@/app/queryClient";
import type { GuestLink } from "./link";

const origin = (address: string | null | undefined): string => {
  try {
    return address ? new URL(address).origin : "";
  } catch {
    return "";
  }
};

/** Is the link on your own server (any address it has)? */
export function onOwnServer(l: GuestLink): boolean {
  const c = useConfig.getState().config;
  const s = serverLink();
  return [...s.addresses, s.base, c?.public_url, c?.share_base, location.origin].some((a) => origin(a) === l.base);
}

/** Did you make this link? Another account's on the same server, signed out, or no answer: no. */
export async function isOwnLink(l: GuestLink): Promise<boolean> {
  const mode = useConfig.getState().config?.library?.mode;
  if ((mode !== "local" && mode !== "remote") || !onOwnServer(l)) return false;
  try {
    const d = await queryClient.fetchQuery({ queryKey: sharesKey, queryFn: listShares, retry: false, staleTime: 0 });
    return d.shares.some((s) => s.token === l.token);
  } catch {
    return false;
  }
}
