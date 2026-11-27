import { useMemo, useState } from "react";
import { ArrowLeft, Pencil } from "lucide-react";
import {
  Button, Card, CardContent, CardHeader, CardTitle, EmptyState, FormField, Input, Select, SelectContent, SelectItem,
  SelectTrigger, SelectValue,
} from "my-you-eye";
import { batchEdit, type BatchEditBody } from "@/api";
import { confirm } from "@/app/confirm";
import { queryClient } from "@/app/queryClient";
import { useRoute } from "@/app/router";
import { toastError, toastInfo } from "@/app/toast";
import { useLibraryUi } from "@/stores/libraryUi";
import { AutocompleteInput } from "@/components/local";
import { fieldSuggest } from "@/features/metadata/suggest";
import { affectedCount, BATCH_OPS, batchFields, plural, VERBS, type BatchOp } from "./batch";
import { libraryKey, useLibrary } from "./data";
import { fieldLabel } from "./filter";

/** `#/library/batch`: find-match-alter across the whole library (resolved tracks only). */
export function BatchScreen() {
  const { go } = useRoute();
  const returnPath = useLibraryUi((st) => st.returnPath);
  const { items, status } = useLibrary();
  const [op, setOp] = useState<BatchOp>("replace_value");
  const [pick, setPick] = useState("");
  const [match, setMatch] = useState("");
  const [replace, setReplace] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();

  const fields = useMemo(() => batchFields(items, op), [items, op]);
  const field = fields.includes(pick) ? pick : (fields[0] ?? "");
  const keyOp = op !== "replace_value";
  const n = useMemo(() => affectedCount(items, op, field, match), [items, op, field, match]);
  // Batch edit needs the whole value space visible, not a top 10.
  const suggest = useMemo(() => fieldSuggest(field, 500), [field]);

  const apply = async () => {
    const m = match.trim();
    const r = replace.trim();
    if (!field) return;
    const fail = (msg: string) => { setProblem(msg); toastError(msg); };
    if (op === "replace_value" && !m) return fail("Enter a value to match.");
    if (op === "rename_key" && !r) return fail("Enter the new key name.");
    if (n === 0) return fail("Nothing matches.");
    setProblem(undefined);
    const ok = await confirm({
      title: `${VERBS[op]} ${plural(n)}?`,
      description: "This rewrites the tags of those files.",
      confirmLabel: "Apply",
      destructive: op !== "rename_key",
    });
    if (!ok) return;
    const body: BatchEditBody =
      op === "replace_value" ? { op, field, match: m, replace: r } : op === "rename_key" ? { op, key: field, new_key: r } : { op, key: field };
    setBusy(true);
    try {
      const res = await batchEdit(body);
      toastInfo(`Updated ${plural(res.affected)}`);
      await queryClient.invalidateQueries({ queryKey: libraryKey });
    } catch (e) {
      toastError(`Batch edit failed: ${e instanceof Error ? e.message : "failed"}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="min-w-0 max-w-xl">
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle className="flex min-w-0 items-center gap-2"><Pencil aria-hidden className="size-4 shrink-0" /> Batch edit metadata</CardTitle>
        <Button variant="ghost" size="sm" onClick={() => go(returnPath)}><ArrowLeft aria-hidden /> Back</Button>
      </CardHeader>
      <CardContent className="flex min-w-0 flex-col gap-3">
        <FormField label="Operation">
          <Select value={op} onValueChange={(v) => { setOp(v as BatchOp); setProblem(undefined); }}>
            <SelectTrigger size="sm" aria-label="Operation"><SelectValue /></SelectTrigger>
            <SelectContent>{BATCH_OPS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
          </Select>
        </FormField>
        {fields.length === 0 && status !== "pending" ? (
          <EmptyState title="No custom keys in the library." description="Add a custom tag to a track first." />
        ) : (
          <>
            <FormField label={keyOp ? "Custom key" : "Field"}>
              <Select value={field} onValueChange={setPick}>
                <SelectTrigger size="sm" aria-label="Field"><SelectValue /></SelectTrigger>
                <SelectContent>{fields.map((f) => <SelectItem key={f} value={f}>{fieldLabel(f)}</SelectItem>)}</SelectContent>
              </Select>
            </FormField>
            {!keyOp && (
              <FormField label="Match" error={problem === "Enter a value to match." ? problem : undefined}>
                <AutocompleteInput size="sm" placeholder="value to match…" value={match} onValueChange={setMatch} suggest={suggest} maxSuggestions={500} />
              </FormField>
            )}
            {op !== "delete_key" && (
              <FormField label={op === "rename_key" ? "New key name" : "Replace with"} error={problem === "Enter the new key name." ? problem : undefined}>
                <Input
                  size="sm" autoComplete="off" value={replace} onChange={(e) => setReplace(e.target.value)}
                  placeholder={op === "rename_key" ? "new key name…" : "replace with… (empty = remove)"}
                />
              </FormField>
            )}
            <p className="m-0 text-sm text-muted" aria-live="polite">{field ? `${plural(n)} affected` : "No custom keys in the library."}</p>
            <Button variant="primary" loading={busy} disabled={!field} onClick={() => void apply()}>Apply</Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}
