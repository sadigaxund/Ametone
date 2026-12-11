import { useQuery, useQueryClient } from "@tanstack/react-query";
import { editShare, deleteShare, listShares, sharesKey, type ShareLink } from "@/api";
import { toastFail } from "@/app/toastFail";
import { useShareAvailable } from "./available";

/** The owner's share links (only where links can be made). */
export function useShareLinks() {
  const on = useShareAvailable();
  const q = useQuery({ queryKey: sharesKey, queryFn: listShares, enabled: on });
  return on ? (q.data?.shares ?? []) : [];
}

/** "23 h", "6 days", "∞", "1 visit", "ended": how long a link has left (the sidebar's count column). */
export function timeLeft(s: ShareLink): string {
  if (s.state === "ended") return "ended";
  if (s.duration === "once") return "1 visit";
  if (!s.expires) return "∞";
  const h = (s.expires * 1000 - Date.now()) / 3_600_000;
  return h < 1 ? `${Math.max(1, Math.round(h * 60))} min` : h < 48 ? `${Math.round(h)} h` : `${Math.round(h / 24)} days`;
}

export function endsText(s: ShareLink): string {
  const t = timeLeft(s);
  return t === "ended" ? "Ended" : t === "∞" ? "No end" : t === "1 visit" ? "One visit" : `Ends in ${t}`;
}

/** Run a change to a link and refresh the list (errors become a toast). */
export function useLinkAction() {
  const qc = useQueryClient();
  return async (fn: () => Promise<unknown>) => {
    try {
      await fn();
      await qc.invalidateQueries({ queryKey: sharesKey });
    } catch (e) {
      toastFail("That did not work", "Link action failed", e);
    }
  };
}

export { editShare, deleteShare };
