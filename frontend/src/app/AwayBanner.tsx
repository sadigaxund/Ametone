import { useEffect } from "react";
import { CloudOff } from "lucide-react";
import { Button, Card, CardContent } from "my-you-eye";
import { retryServer, SERVER_BACK_EVENT, SERVER_FRESH_EVENT, takeFresh, useAway } from "@/api/away";
import { useConfig } from "./configStore";
import { queryClient } from "./queryClient";

const when = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  const today = d.toDateString() === new Date().toDateString();
  return today ? d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : d.toLocaleDateString([], { day: "numeric", month: "short" });
};

/**
 * While the server is away (docs/plan.md 9b): what is shown and what waits, with Retry. When it answers again, every
 * list loads afresh and the changes it did not take are named.
 */
export function AwayBanner() {
  const { away, since, pending } = useAway();
  useEffect(() => {
    const back = (e: Event) => {
      // full-refetch: the server is back after being away: the changes that waited went to it and its own lists replace the remembered ones.
      void queryClient.invalidateQueries();
      const notes = (e as CustomEvent<string[]>).detail ?? [];
      if (notes.length) console.info("The server took these changes only in part:", notes);
    };
    // Opened from memory and the server answered (docs/plan.md 34): its config and lists again, in place.
    const fresh = () => {
      if (!takeFresh()) return; // already reloaded for this answer
      void useConfig.getState().load();
      // A list still loading from memory when the server answered is not loaded again by the invalidation below:
      // react-query joins the load already running (2026-12-12, Waydroid: the library list stayed the remembered one).
      // Load each of those again once its load is in.
      const cache = queryClient.getQueryCache();
      const loading = new Set(cache.findAll({ fetchStatus: "fetching" }).map((q) => q.queryHash));
      if (loading.size) {
        const stop = cache.subscribe((e) => {
          if (e.type !== "updated" || (e.action.type !== "success" && e.action.type !== "error") || !loading.delete(e.query.queryHash)) return;
          void queryClient.invalidateQueries({ queryKey: e.query.queryKey, exact: true });
          if (!loading.size) stop();
        });
      }
      // full-refetch: the lists shown came from this device's memory; the server's own answer replaces them once (the
      // library list as changes since the remembered one, docs/plan.md 36).
      void queryClient.invalidateQueries();
    };
    window.addEventListener(SERVER_BACK_EVENT, back);
    window.addEventListener(SERVER_FRESH_EVENT, fresh);
    fresh(); // the server may have answered before this mounted
    return () => {
      window.removeEventListener(SERVER_BACK_EVENT, back);
      window.removeEventListener(SERVER_FRESH_EVENT, fresh);
    };
  }, []);
  if (!away) return null;
  // A plain outlined card, no coloured side band (owner, 2026-12-06); short words.
  return (
    <Card variant="outlined" className="mb-4">
      <CardContent className="flex items-center gap-3">
        <CloudOff aria-hidden className="size-5 shrink-0 text-muted" />
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="text-sm font-semibold">Can't Reach the Server</span>
          <span className="text-sm text-muted">
            {`Showing your library ${since ? `from ${when(since)}` : "as last seen"}. Only tracks on this device play.`}
            {pending ? ` ${pending} change${pending === 1 ? "" : "s"} will be sent later.` : ""}
          </span>
        </div>
        <Button variant="secondary" size="sm" className="shrink-0" onClick={retryServer}>Retry</Button>
      </CardContent>
    </Card>
  );
}
