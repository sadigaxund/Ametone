import { useEffect, useState } from "react";
import { usePipeline } from "@/stores/pipelineStore";

const SAVED_MS = 4000;

/**
 * The bar's status slot (R11): EMPTY when idle. Only "Downloading N%", "Processing N%", "Saved ✓" (fades after 4 s)
 * and "Failed" (danger tone; the error toast carries the reason).
 */
export function SaveStatus() {
  const { visible, pct, label, success, failed } = usePipeline();
  const saved = !failed && (success || (visible && pct >= 100));
  const [gone, setGone] = useState(false);
  const [prev, setPrev] = useState(saved);
  if (prev !== saved) {
    setPrev(saved);
    setGone(false);
  }
  useEffect(() => {
    if (!saved) return;
    const t = setTimeout(() => setGone(true), SAVED_MS);
    return () => clearTimeout(t);
  }, [saved]);

  const text = failed ? "Failed" : saved ? "Saved ✓" : visible ? label : "";
  return (
    <p
      role="status"
      aria-label="Download progress"
      data-testid="save-status"
      title={text}
      className={`m-0 min-w-0 basis-full truncate text-xs transition-opacity duration-[var(--duration-slow)] md:w-28 md:basis-auto ${
        failed ? "text-danger" : "text-muted"
      } ${saved && gone ? "opacity-0" : ""} ${text ? "" : "hidden md:block"}`}
    >
      {saved && gone ? "" : text}
    </p>
  );
}
