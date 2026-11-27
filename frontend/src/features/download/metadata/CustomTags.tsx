import { useMemo } from "react";
import { Button, FormField } from "my-you-eye";
import { Copy, Plus, X } from "lucide-react";
import { AutocompleteInput, TagInput } from "@/components/local";
import { useServerSaveMode } from "@/app/configStore";
import { useMeta, type TagRow } from "@/stores/downloadMeta";
import { fieldSuggest, tagKeySuggest } from "./suggest";

function Row({ row }: { row: TagRow }) {
  const updateTag = useMeta((s) => s.updateTag);
  const removeTag = useMeta((s) => s.removeTag);
  // Values are suggested from the library values stored under this row's key.
  const key = row.key.trim();
  const suggest = useMemo(() => fieldSuggest(key), [key]);
  return (
    <li className="flex min-w-0 items-start gap-2">
      <div className="w-2/5 min-w-0 shrink-0 sm:w-[28%]">
        <AutocompleteInput
          size="sm"
          aria-label="Tag key"
          placeholder="Key"
          value={row.key}
          onValueChange={(v) => updateTag(row.id, { key: v })}
          suggest={tagKeySuggest}
        />
      </div>
      <div className="min-w-0 flex-1">
        <TagInput
          size="sm"
          aria-label={`Values for ${key || "tag"}`}
          placeholder="value…"
          value={row.values}
          onChange={(values) => updateTag(row.id, { values })}
          suggest={suggest}
        />
      </div>
      <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove tag ${key || "row"}`} onClick={() => removeTag(row.id)}>
        <X aria-hidden />
      </Button>
    </li>
  );
}

interface Props {
  onCopyFrom: () => void;
}

export function CustomTags({ onCopyFrom }: Props) {
  const tags = useMeta((s) => s.tags);
  const addTag = useMeta((s) => s.addTag);
  const serverSave = useServerSaveMode();
  return (
    <FormField label="Custom tags">
      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex flex-wrap justify-end gap-2">
          {serverSave && (
            <Button type="button" variant="secondary" size="sm" onClick={onCopyFrom}>
              <Copy aria-hidden /> Copy from…
            </Button>
          )}
          <Button type="button" variant="secondary" size="sm" onClick={addTag}>
            <Plus aria-hidden /> Add
          </Button>
        </div>
        {tags.length > 0 && (
          <ul className="flex min-w-0 flex-col gap-2">
            {tags.map((r) => (
              <Row key={r.id} row={r} />
            ))}
          </ul>
        )}
      </div>
    </FormField>
  );
}
