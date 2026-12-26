// The pill of Search Details for several songs: how far it is, then that it waits for Save or Discard (docs/spec/notices.md).
import { useEffect, useState, type ReactNode } from "react";
import { Search } from "lucide-react";
import { ProgressRing } from "my-you-eye";
import { TopPill } from "@/app/TopPill";
import { openManyDetails } from "../window";
import { usePending } from "./pending";

/** Whole for this long, then only its icon. */
const WHOLE_MS = 5000;

export function DetailsPill({ otherwise }: { otherwise?: ReactNode }) {
  const { ids, waiting, saving } = usePending();
  const phase = saving ? "saving" : waiting ? "searching" : "done";
  return ids.length ? <Pill key={phase} phase={phase} total={ids.length} left={waiting} /> : otherwise;
}

function Pill({ phase, total, left }: { phase: "saving" | "searching" | "done"; total: number; left: number }) {
  const [small, setSmall] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSmall(true), WHOLE_MS);
    return () => clearTimeout(t);
  }, []);
  const title = phase === "saving" ? "Saving Details" : phase === "searching" ? `Searching ${Math.min(total, total - left + 1)} of ${total}` : `${total} Song${total === 1 ? "" : "s"} Searched`;
  return (
    <TopPill
      kind="details" title={title} small={small} onOpen={openManyDetails}
      icon={phase === "done" ? <Search aria-hidden className="size-[1.125rem] text-success" /> : <ProgressRing aria-hidden size="sm" value={phase === "saving" ? 100 : ((total - left) / total) * 100} />}
    />
  );
}
