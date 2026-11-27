import { Badge, Progress } from "my-you-eye";
import { ArrowRight, CheckCircle2, Cpu, DownloadCloud, Loader2 } from "lucide-react";
import { usePipeline, type StepState } from "@/stores/pipelineStore";

const VARIANT = { idle: "neutral", active: "primary", done: "success" } as const;

function Step({ state, idle, active, done, icon }: { state: StepState; idle: string; active: string; done: string; icon: "cache" | "process" }) {
  const Idle = icon === "cache" ? DownloadCloud : Cpu;
  return (
    <Badge variant={VARIANT[state]} tone="soft" className="min-h-10 w-full justify-center gap-2 text-sm" aria-live="polite">
      {state === "active" ? <Loader2 aria-hidden className="size-4 animate-spin" /> : state === "done" ? <CheckCircle2 aria-hidden className="size-4" /> : <Idle aria-hidden className="size-4" />}
      {state === "active" ? active : state === "done" ? done : idle}
    </Badge>
  );
}

/** Two-step Cache -> Process status with one bar (0-50 % cache, 50-100 % process). */
export function PipelineProgress() {
  const { visible, cache, process, connectorDone, pct, label } = usePipeline();
  if (!visible) return null;
  return (
    <div className="flex min-w-0 flex-col gap-2" role="status" aria-label="Download progress">
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
        <Step state={cache} idle="Cache" active="Caching…" done="Cached" icon="cache" />
        <ArrowRight aria-hidden className={connectorDone ? "size-4 text-success" : "size-4 text-muted"} />
        <Step state={process} idle="Process" active="Processing…" done="Done" icon="process" />
      </div>
      <Progress value={pct} label={label} variant={process === "done" ? "success" : "default"} />
    </div>
  );
}
