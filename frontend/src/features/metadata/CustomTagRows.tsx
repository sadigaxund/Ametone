import { useMemo } from "react";
import { Button, FormField } from "my-you-eye";
import { Copy, Plus, X } from "lucide-react";
import { AutocompleteInput, TagInput } from "@/components/local";
import { fieldSuggest, tagKeySuggest } from "./suggest";
import type { TagRow } from "./tags";

interface RowProps {
  row: TagRow;
  onUpdate: (id: number, p: Partial<Omit<TagRow, "id">>) => void;
  onRemove: (id: number) => void;
}

function Row({ row, onUpdate, onRemove }: RowProps) {
  // Values are suggested from the library values stored under this row's key.
  const key = row.key.trim();
  const suggest = useMemo(() => fieldSuggest(key), [key]);
  return (
    <li className="flex min-w-0 items-start gap-2">
      <div className="w-2/5 min-w-0 shrink-0 sm:w-[28%]">
        <AutocompleteInput
          size="sm" aria-label="Tag key" placeholder="Key" value={row.key}
          onValueChange={(v) => onUpdate(row.id, { key: v })} suggest={tagKeySuggest}
        />
      </div>
      <div className="min-w-0 flex-1">
        <TagInput
          size="sm" aria-label={`Values for ${key || "tag"}`} placeholder="value…" value={row.values}
          onChange={(values) => onUpdate(row.id, { values })} suggest={suggest}
        />
      </div>
      <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove tag ${key || "row"}`} onClick={() => onRemove(row.id)}>
        <X aria-hidden />
      </Button>
    </li>
  );
}

interface Props extends Pick<RowProps, "onUpdate" | "onRemove"> {
  rows: readonly TagRow[];
  onAdd: () => void;
  /** Shows the "Copy from…" button when given. */
  onCopyFrom?: () => void;
}

/** Key + multi-value rows of custom tags (Add / Copy from… / remove). */
export function CustomTagRows({ rows, onAdd, onUpdate, onRemove, onCopyFrom }: Props) {
  return (
    <FormField label="Custom tags">
      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex flex-wrap justify-end gap-2">
          {onCopyFrom && (
            <Button type="button" variant="secondary" size="sm" onClick={onCopyFrom}>
              <Copy aria-hidden /> Copy from…
            </Button>
          )}
          <Button type="button" variant="secondary" size="sm" onClick={onAdd}>
            <Plus aria-hidden /> Add
          </Button>
        </div>
        {rows.length > 0 && (
          <ul className="flex min-w-0 flex-col gap-2">
            {rows.map((r) => <Row key={r.id} row={r} onUpdate={onUpdate} onRemove={onRemove} />)}
          </ul>
        )}
      </div>
    </FormField>
  );
}
