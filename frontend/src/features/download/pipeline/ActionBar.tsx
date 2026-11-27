import { Download, RefreshCw } from "lucide-react";
import { Button, Card } from "my-you-eye";
import { ProgressLine } from "@/components/local";
import { AdvancedPopover } from "@/features/metadata/AdvancedPopover";
import { usePipeline } from "@/stores/pipelineStore";
import { resetToSearch } from "../source/actions";
import { ExportFields } from "./ExportFields";
import { startSave } from "./saveFlow";

/**
 * The Download view's bottom action bar (plan R5), sticky above the mini player / dock:
 * [format | file name | status | Advanced | New | Download], all one control height, progress line on the top edge
 * (cache half success, process half primary). Phone: two rows (format + name, then the rest).
 */
export function ActionBar() {
  const { visible, cache, process, pct, label, saving, success } = usePipeline();
  const cachePct = Math.min(100, pct * 2);
  const processPct = Math.max(0, (pct - 50) * 2);
  const status = success ? "Saved successfully!" : visible ? label : "Ready";
  return (
    <Card
      role="region"
      aria-label="Export"
      className="sticky bottom-[var(--player-bar-h)] z-10 min-w-0 overflow-hidden"
    >
      <ProgressLine
        aria-label="Export progress"
        segments={[
          { value: cache === "done" ? 100 : cachePct, tone: "success" },
          { value: process === "done" ? 100 : processPct, tone: "primary" },
        ]}
      />
      <div className="flex min-w-0 flex-wrap items-center gap-2 p-3 md:flex-nowrap md:gap-3">
        <div className="flex min-w-0 flex-1 basis-full items-center gap-2 md:basis-auto md:gap-3">
          <ExportFields />
        </div>
        <div className="flex min-w-0 flex-1 basis-full flex-wrap items-center gap-2 md:flex-none md:basis-auto md:flex-nowrap md:gap-3">
          {visible || success ? (
            <p role="status" aria-label="Download progress" className="m-0 min-w-0 basis-full truncate text-xs text-muted md:w-40 md:basis-auto" title={status}>
              {status}
            </p>
          ) : (
            <p className="m-0 hidden min-w-0 truncate text-xs text-muted md:block md:w-40">{status}</p>
          )}
          <AdvancedPopover side="top" />
          <Button type="button" variant="secondary" size="sm" className="flex-1 md:w-32 md:flex-none" onClick={resetToSearch}>
            <RefreshCw aria-hidden /> New
          </Button>
          <Button type="button" size="sm" className="flex-1 md:w-32 md:flex-none" loading={saving} onClick={() => void startSave()}>
            <Download aria-hidden /> Download
          </Button>
        </div>
      </div>
    </Card>
  );
}
