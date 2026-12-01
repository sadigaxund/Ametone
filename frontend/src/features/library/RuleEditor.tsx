import { useMemo, useState } from "react";
import { ChevronDown, Plus } from "lucide-react";
import { AutocompleteInput, Button, FormField, Input, SegmentedControl } from "my-you-eye";
import type { LibraryItem, PlaylistFilter } from "@/api";
import { GroupedPicker } from "@/components/local/GroupedPicker";
import { fieldSuggest } from "@/features/metadata/suggest";
import { FILTER_OPTIONS, fieldGroups, fieldLabel } from "./filter";
import { fieldKind, opsFor, parseDuration, UNITS, type RuleOp, type RuleUnit } from "./rules";

const YES_NO = [{ value: "yes", label: "Yes" }, { value: "no", label: "No" }] as const;

/**
 * One rule's inputs (design "Listening fields", mock 2): the field, then a comparison that follows the field's kind
 * (text: contains / doesn't; numbers and times: at least / at most; dates: in the last / not in the last / never),
 * then the value and Add. Shared by the Filter popover and the dynamic playlist form.
 */
export function RuleEditor({ items, onAdd, initialField = "genre" }: { items: LibraryItem[]; onAdd: (f: PlaylistFilter) => void; initialField?: string }) {
  const [field, setField] = useState(initialField);
  const [opPick, setOp] = useState<RuleOp>();
  const [value, setValue] = useState("");
  const [unit, setUnit] = useState<RuleUnit>("w");
  const [yes, setYes] = useState<"yes" | "no">("yes");
  const [error, setError] = useState<string>();
  const groups = useMemo(() => fieldGroups(FILTER_OPTIONS, items, true), [items]);
  const suggest = useMemo(() => fieldSuggest(field), [field]);
  const kind = fieldKind(field);
  const ops = opsFor(field);
  const op = opPick && ops.some((o) => o.value === opPick) ? opPick : ops[0]?.value;

  const add = () => {
    const v = value.trim();
    let rule: PlaylistFilter | null;
    if (kind === "bool") rule = { field, value: yes };
    else if (kind === "text") rule = v ? { field, value: v, ...(op === "not" ? { op } : {}) } : null; // "contains" stays op-less, as before
    else if (kind === "date" && op === "never") rule = { field, op, value: "" };
    else if (kind === "date") rule = /^\d+$/.test(v) && Number(v) > 0 ? { field, op, value: v, unit } : null;
    else if (kind === "duration") {
      const s = parseDuration(v);
      rule = s !== null ? { field, op, value: String(s) } : null;
    } else rule = v && Number.isFinite(Number(v)) ? { field, op, value: String(Number(v)) } : null;
    if (!rule) {
      setError(kind === "text" ? "Type something to match" : kind === "duration" ? 'A time, like "1 h" or "30 min"' : "A number");
      return;
    }
    onAdd(rule);
    setValue("");
    setError(undefined);
  };
  const onEnter = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.defaultPrevented) {
      e.preventDefault();
      add();
    }
  };
  const valueInput =
    kind === "text" ? (
      <AutocompleteInput size="sm" aria-label={`Value for ${fieldLabel(field)}`} placeholder="contains…" value={value} onValueChange={setValue} suggest={suggest} />
    ) : (
      <Input
        size="sm" aria-label={`Value for ${fieldLabel(field)}`} inputMode={kind === "duration" ? "text" : "numeric"} invalid={!!error}
        placeholder={kind === "duration" ? "1 h 30 min" : kind === "date" ? "2" : "10"} value={value}
        onChange={(e) => { setValue(e.target.value); setError(undefined); }}
      />
    );
  return (
    <div className="flex min-w-0 flex-col gap-3" onKeyDown={onEnter}>
      <FormField label="Field">
        <GroupedPicker groups={groups} value={field} onValueChange={(f) => { setField(f); setValue(""); setError(undefined); }} searchPlaceholder="Find a field…" searchLabel="Filter field">
          <Button type="button" variant="secondary" size="sm" className="w-full justify-between" aria-label={`Filter field: ${fieldLabel(field)}`}>
            <span className="min-w-0 truncate">{fieldLabel(field)}</span>
            <ChevronDown aria-hidden />
          </Button>
        </GroupedPicker>
      </FormField>
      {kind === "bool" ? (
        <SegmentedControl size="sm" fullWidth aria-label={fieldLabel(field)} options={[...YES_NO]} value={yes} onValueChange={setYes} />
      ) : (
        <SegmentedControl size="sm" fullWidth aria-label="Comparison" options={ops} value={op} onValueChange={setOp} />
      )}
      <div className="flex min-w-0 items-start gap-2">
        {kind !== "bool" && !(kind === "date" && op === "never") && (
          <div className={kind === "date" ? "w-16 shrink-0" : "min-w-0 flex-1"}>{valueInput}</div>
        )}
        {kind === "date" && op !== "never" && (
          <SegmentedControl size="sm" fullWidth className="min-w-0 flex-1" aria-label="Unit" options={UNITS} value={unit} onValueChange={setUnit} />
        )}
        <Button type="button" variant="secondary" size="sm" className="ms-auto shrink-0" aria-label="Add filter" onClick={add}><Plus aria-hidden /> Add</Button>
      </div>
      {error && <p className="m-0 -mt-1 text-xs text-danger" role="alert">{error}</p>}
    </div>
  );
}
