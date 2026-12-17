import { useEffect, useState } from "react";
import { usePipeline } from "@/stores/pipelineStore";

const SHOWN_MS = 4000;

/** What the save is doing, for the bar's status slot and the phone's Save button. "Saved ✓" and "Failed" stay 4 s. */
export function useSaveStatus() {
  const { visible, pct, label, success, failed } = usePipeline();
  const saved = !failed && (success || (visible && pct >= 100));
  const done = saved || failed;
  const [gone, setGone] = useState(false);
  const [prev, setPrev] = useState(done);
  if (prev !== done) {
    setPrev(done);
    setGone(false);
  }
  useEffect(() => {
    if (!done) return;
    const t = setTimeout(() => setGone(true), SHOWN_MS);
    return () => clearTimeout(t);
  }, [done]);
  const state: "idle" | "working" | "saved" | "failed" = done ? (gone ? "idle" : failed ? "failed" : "saved") : visible ? "working" : "idle";
  return { state, pct: Math.round(pct), label };
}

/** The bar's status slot (R11), computers only: empty when idle; "Downloading N%", "Processing N%", "Saved ✓", "Failed". */
export function SaveStatus() {
  const { state, label } = useSaveStatus();
  const text = state === "failed" ? "Failed" : state === "saved" ? "Saved ✓" : state === "working" ? label : "";
  return (
    <p
      role="status"
      aria-label="Download progress"
      data-testid="save-status"
      title={text}
      className={`m-0 hidden w-28 min-w-0 truncate text-xs md:block ${state === "failed" ? "text-danger" : state === "saved" ? "text-success" : "text-muted"}`}
    >
      {text}
    </p>
  );
}
