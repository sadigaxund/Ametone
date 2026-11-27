import { Download, RefreshCw } from "lucide-react";
import { Button, Card } from "my-you-eye";
import { ProgressLine } from "@/components/local";
import { AdvancedPopover } from "@/features/metadata/AdvancedPopover";
import { usePipeline } from "@/stores/pipelineStore";
import { resetToSearch } from "../source/actions";
import { ExportFields } from "./ExportFields";
import { SaveStatus } from "./SaveStatus";
import { startSave } from "./saveFlow";

/**
 * The Download view's bottom action bar (plan R5), sticky above the mini player / dock:
 * [file name | .ext dropdown | status | Advanced | New | Download], all one control height, progress line on the top edge
 * (cache half success, process half primary). Phone: two rows (joined name control, then the rest).
 */
export function ActionBar() {
  const { cache, process, pct, saving } = usePipeline();
  const cachePct = Math.min(100, pct * 2);
  const processPct = Math.max(0, (pct - 50) * 2);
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
          <SaveStatus />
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
