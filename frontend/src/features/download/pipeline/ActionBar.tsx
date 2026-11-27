import { Alert, Button } from "my-you-eye";
import { Download, RefreshCw } from "lucide-react";
import { usePipeline } from "@/stores/pipelineStore";
import { resetToSearch } from "../source/actions";
import { PipelineProgress } from "./PipelineProgress";
import { startSave } from "./saveFlow";

/** Progress + the view's one primary action (Download) and New. */
export function ActionBar() {
  const saving = usePipeline((s) => s.saving);
  const success = usePipeline((s) => s.success);
  return (
    <div className="flex min-w-0 flex-col gap-3 border-t border-border pt-4">
      <PipelineProgress />
      {success && <Alert variant="success" title="Saved successfully!" />}
      <div className="flex gap-2">
        <Button type="button" className="flex-1" loading={saving} onClick={() => void startSave()}>
          <Download aria-hidden /> Download
        </Button>
        <Button type="button" variant="secondary" className="flex-1" onClick={resetToSearch}>
          <RefreshCw aria-hidden /> New
        </Button>
      </div>
    </div>
  );
}
