import { Switch, Tooltip } from "my-you-eye";
import { setDeleteAfter, useImportPrefs } from "@/stores/importPrefs";

/** Delete After Import (docs/plan.md 15.4d): off by default; only where the device can delete files at all. */
export function DeleteAfterSwitch({ className }: { className?: string }) {
  const on = useImportPrefs((s) => s.deleteAfter);
  return (
    <Tooltip content="Once a file's copy is in the library, the original goes. Never a file inside the library folder.">
      <label className={`flex shrink-0 items-center gap-2 whitespace-nowrap text-sm ${className ?? ""}`}>
        Delete After Import
        <Switch size="sm" checked={on} onCheckedChange={setDeleteAfter} aria-label="Delete after import" />
      </label>
    </Tooltip>
  );
}
