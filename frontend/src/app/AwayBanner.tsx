import { useEffect } from "react";
import { CloudOff } from "lucide-react";
import { Alert, Button } from "my-you-eye";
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
  return (
    <Alert variant="note" size="sm" icon={<CloudOff aria-hidden />} title="The server is not answering" className="mb-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span>
          {`The library as of ${when(since)}. Tracks kept on this device play; the rest are greyed.`}
          {pending ? ` ${pending} change${pending === 1 ? "" : "s"} will be sent when it answers.` : ""}
        </span>
        <Button variant="secondary" size="sm" onClick={retryServer}>Retry</Button>
      </div>
    </Alert>
  );
}
