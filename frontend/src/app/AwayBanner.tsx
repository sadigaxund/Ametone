import { useEffect } from "react";
import { CloudOff } from "lucide-react";
import { Button, Card, CardContent } from "my-you-eye";
import { retryServer, SERVER_BACK_EVENT, useAway } from "@/api/away";
import { queryClient } from "./queryClient";
import { toastInfo } from "./toast";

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
      void queryClient.invalidateQueries();
      const notes = (e as CustomEvent<string[]>).detail ?? [];
      toastInfo("The server is back", notes.length ? notes.join(" ") : undefined);
    };
    window.addEventListener(SERVER_BACK_EVENT, back);
    return () => window.removeEventListener(SERVER_BACK_EVENT, back);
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
