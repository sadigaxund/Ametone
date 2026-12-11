import { useEffect } from "react";
import { CloudOff } from "lucide-react";
import { Button, Card, CardContent } from "my-you-eye";
import { retryServer, SERVER_BACK_EVENT, SERVER_FRESH_EVENT, useAway } from "@/api/away";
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
      void useConfig.getState().load();
      // full-refetch: the lists shown came from this device's memory; the server's own answer replaces them once.
      void queryClient.invalidateQueries();
    };
    window.addEventListener(SERVER_BACK_EVENT, back);
    window.addEventListener(SERVER_FRESH_EVENT, fresh);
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
