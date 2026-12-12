import { useQuery } from "@tanstack/react-query";
import { Button, Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "my-you-eye";
import { getPluginLog } from "@/api";
import { toastError, toastInfo } from "@/app/toast";
import { copyText } from "@/util/copyText";

/** Details of a failed plugin: the full pip or load log, with Copy. */
export function PluginLogDialog({ pkg, onClose }: { pkg: string | null; onClose: () => void }) {
  const { data } = useQuery({ queryKey: ["plugins", "log", pkg], queryFn: () => getPluginLog(pkg!), enabled: !!pkg });
  const text = data?.log || (pkg ? "Loading…" : "");
  return (
    <Dialog open={!!pkg} onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="lg">
        <DialogHeader><DialogTitle>{pkg}</DialogTitle></DialogHeader>
        <pre className="m-0 max-h-[60vh] overflow-auto whitespace-pre-wrap break-words rounded-ui border border-border p-3 text-xs text-muted">{text}</pre>
        <DialogFooter>
          <Button variant="secondary" onClick={() => void copyText(data?.log ?? "").then(() => toastInfo("Log copied"), () => toastError("Could not copy, select the log instead"))}>Copy</Button>
          <Button variant="primary" onClick={onClose}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
