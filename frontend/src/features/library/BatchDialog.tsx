import { useMemo, useState } from "react";
import { ArrowRight, ChevronDown } from "lucide-react";
import {
  AutocompleteInput, Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, FormField, Input,
  SegmentedControl,
} from "my-you-eye";
import { batchEdit, trackTitle, type BatchEditBody } from "@/api";
import { confirm } from "@/app/confirm";
import { queryClient } from "@/app/queryClient";
import { toastInfo } from "@/app/toast";
import { toastFail } from "@/app/toastFail";
import { GroupedPicker, type PickerGroup } from "@/components/local/GroupedPicker";
import { fieldSuggest } from "@/features/metadata/suggest";
import { affectedItems, BATCH_OPS, BUILT_IN_FIELDS, batchFields, valueOp, plural, type BatchOp } from "./batch";
import { libraryKey, useLibrary } from "./data";
import { fieldLabel } from "./filter";

const PREVIEW = 3;

/**
 * Batch Edit Metadata (mock BE1): one centred dialog over the library. Operation as a segmented control, the field
 * from the field picker, Find → Replace With side by side, a preview naming the first tracks that will change, and
 * an Apply button that says how many. Every operation has the same rows, so the dialog keeps its size.
 */
export function BatchDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { items } = useLibrary();
  const [op, setOp] = useState<BatchOp>("replace_value");
  const [pick, setPick] = useState("");
  const [match, setMatch] = useState("");
  const [replace, setReplace] = useState("");
  const [busy, setBusy] = useState(false);

  const fields = useMemo(() => batchFields(items, op), [items, op]);
  const field = fields.includes(pick) ? pick : (fields[0] ?? "");
  const keyOp = !valueOp(op);
  const hit = useMemo(() => affectedItems(items, op, field, match), [items, op, field, match]);
  const n = hit.length;
  // Batch edit needs the whole value space visible, not a top 10.
  const suggest = useMemo(() => fieldSuggest(field, 500), [field]);
  const groups: PickerGroup[] = useMemo(() => {
    const custom = fields.filter((f) => !BUILT_IN_FIELDS.includes(f)).map((f) => ({ value: f, label: fieldLabel(f) }));
    if (keyOp) return [{ options: custom }];
    return [
      { options: fields.filter((f) => BUILT_IN_FIELDS.includes(f)).map((f) => ({ value: f, label: fieldLabel(f) })) },
      ...(custom.length ? [{ label: "Custom Tags", collapsible: true, options: custom }] : []),
    ];
  }, [fields, keyOp]);

  const problem =
    !field ? "No custom keys in the library yet. Add a custom tag to a track first."
    : !keyOp && !match.trim() ? "Type the value to find."
    : op === "rename_key" && !replace.trim() ? "Type the new key name."
    : n === 0 ? "Nothing matches."
    : null;

  const apply = async () => {
    if (problem) return;
    if (op === "delete_key" || op === "remove_value") {
      const ok = await confirm({
        title: op === "delete_key" ? `Delete "${field}" from ${plural(n)}?` : `Remove "${match.trim()}" from ${fieldLabel(field)} on ${plural(n)}?`,
        description: "This rewrites the tags of those files.",
        confirmLabel: op === "delete_key" ? "Delete" : "Remove",
        destructive: true,
      });
      if (!ok) return;
    }
    const m = match.trim();
    const r = replace.trim();
    const body: BatchEditBody =
      op === "replace_value" ? { op, field, match: m, replace: r }
      // Remove Value is a Replace with nothing (the server drops an emptied value).
      : op === "remove_value" ? { op: "replace_value", field, match: m, replace: "" }
      : op === "rename_key" ? { op, key: field, new_key: r } : { op, key: field };
    setBusy(true);
    try {
      const res = await batchEdit(body);
      toastInfo(`Updated ${plural(res.affected)}`);
      // full-refetch: a batch edit changes any number of tracks on the server.
      await queryClient.invalidateQueries({ queryKey: libraryKey });
      setMatch("");
      setReplace("");
    } catch (e) {
      toastFail("The change did not work", "Batch edit failed", e);
    } finally {
      setBusy(false);
    }
  };

  const names = hit.slice(0, PREVIEW).map((it) => trackTitle(it));
  const verb = op === "delete_key" || op === "remove_value" ? "Remove from" : "Apply to";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>Batch Edit Metadata</DialogTitle>
          <DialogDescription>Changes the tags of every matching track at once.</DialogDescription>
        </DialogHeader>
        <div className="flex min-w-0 flex-col gap-4">
          <SegmentedControl<BatchOp>
            size="sm"
            fullWidth
            aria-label="Operation"
            options={BATCH_OPS}
            value={op}
            onValueChange={setOp}
          />
          <FormField label={keyOp ? "Custom Key" : "Field"}>
            <GroupedPicker groups={groups} value={field} onValueChange={setPick} searchPlaceholder="Find a field…" searchLabel="Batch field">
              <Button variant="secondary" size="sm" className="w-full justify-between" disabled={!field} aria-label={`Field: ${field ? fieldLabel(field) : "none"}`}>
                <span className="min-w-0 truncate">{field ? fieldLabel(field) : "No custom keys"}</span>
                <ChevronDown aria-hidden />
              </Button>
            </GroupedPicker>
          </FormField>
          {/* One row in every operation, so switching never resizes the dialog. */}
          {op === "replace_value" ? (
            <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-end gap-2">
              <FormField label="Find">
                <AutocompleteInput size="sm" placeholder="Text to find" value={match} onValueChange={setMatch} suggest={suggest} maxSuggestions={500} />
              </FormField>
              <ArrowRight aria-hidden className="mb-2 size-4 text-muted" />
              <FormField label="Replace With">
                <Input size="sm" autoComplete="off" placeholder="Leave empty to remove" value={replace} onChange={(e) => setReplace(e.target.value)} />
              </FormField>
            </div>
          ) : op === "remove_value" ? (
            <FormField label="Value to Remove">
              <AutocompleteInput size="sm" placeholder="The value, as it is written" value={match} onValueChange={setMatch} suggest={suggest} maxSuggestions={500} />
            </FormField>
          ) : op === "rename_key" ? (
            <FormField label="New Key Name">
              <Input size="sm" autoComplete="off" placeholder="New name" value={replace} onChange={(e) => setReplace(e.target.value)} />
            </FormField>
          ) : (
            <FormField label="Effect">
              <p className="m-0 flex min-h-8 items-center text-sm text-muted">Removes this key from every track.</p>
            </FormField>
          )}
          <div className="flex min-h-16 min-w-0 flex-col justify-center gap-0.5 rounded-ui border border-border px-3 py-2" aria-live="polite">
            <span className="text-sm font-semibold">{n > 0 ? `${plural(n)} will change` : "No tracks will change"}</span>
            <span className="truncate text-xs text-muted">
              {n > 0 ? `${names.join(" · ")}${n > PREVIEW ? ` · +${n - PREVIEW}` : ""}` : (problem ?? "")}
            </span>
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant={op === "delete_key" || op === "remove_value" ? "danger" : "primary"} loading={busy} disabled={!!problem} onClick={() => void apply()}>
            {n > 0 ? `${verb} ${plural(n).replace("track", "Track")}` : verb === "Apply to" ? "Apply" : "Remove"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
