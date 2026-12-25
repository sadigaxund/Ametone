import { useMemo } from "react";
import { Button, Separator, AutocompleteInput, TagInput } from "my-you-eye";
import { Copy, Plus, X } from "lucide-react";
import { fieldSuggest, tagKeySuggest } from "./suggest";

import type { TagRow } from "./tags";
import { useSeparators } from "@/stores/downloadMeta";

interface RowProps {
  row: TagRow;
  onUpdate: (id: number, p: Partial<Omit<TagRow, "id">>) => void;
  onRemove: (id: number) => void;
}

export function Row({ row, onUpdate, onRemove }: RowProps) {
  const seps = useSeparators();
  // Values are suggested from the library values stored under this row's key.
  const key = row.key.trim();
  const suggest = useMemo(() => fieldSuggest(key), [key]);
  return (
    <li data-tag-row="" className="flex min-w-0 items-stretch rounded-ui border border-border bg-bg">
      <div data-tag-name="" className="w-[33%] min-w-0 shrink-0">
        <AutocompleteInput
          size="sm" aria-label="Tag key" placeholder="Name" value={row.key}
          onValueChange={(v) => onUpdate(row.id, { key: v })} suggest={tagKeySuggest} suggestOnEmpty={false}
        />
        {/* The name as it reads: a long one wraps, and the row grows with it. The field's own text shows while it is typed in. */}
        <span aria-hidden data-tag-text="">{row.key}</span>
      </div>
      <div className="min-w-0 flex-1">
        <TagInput
          size="sm" aria-label={`Values for ${key || "tag"}`} placeholder="Value" value={row.values} separators={seps}
          onChange={(values) => onUpdate(row.id, { values })} suggest={suggest} suggestOnEmpty={false}
        />
      </div>
      <Button type="button" variant="ghost" size="sm" className="h-auto w-8 shrink-0 px-0" aria-label={`Remove tag ${key || "row"}`} onClick={() => onRemove(row.id)}>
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

/** Divider, "Custom tags" heading with Copy from… / + Add on the same line, then one box per tag: key (33%) | values | remove. */
export function CustomTagRows({ rows, onAdd, onUpdate, onRemove, onCopyFrom }: Props) {
  return (
    <section aria-label="Custom tags" className="flex min-w-0 flex-col gap-3">
      <Separator />
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <h3 className="m-0 text-sm font-semibold">Custom Tags</h3>
        <div className="flex items-center gap-2">
          {onCopyFrom && (
            <Button type="button" variant="secondary" size="sm" onClick={onCopyFrom}>
              <Copy aria-hidden /> Copy from…
            </Button>
          )}
          <Button type="button" variant="secondary" size="sm" onClick={onAdd}>
            <Plus aria-hidden /> Add
          </Button>
        </div>
      </div>
      {rows.length > 0 && (
        <ul className="m-0 flex min-w-0 list-none flex-col gap-2 p-0">
          {rows.map((r) => <Row key={r.id} row={r} onUpdate={onUpdate} onRemove={onRemove} />)}
        </ul>
      )}
    </section>
  );
}
