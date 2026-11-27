import { useState } from "react";
import { Button } from "my-you-eye";
import { Save } from "lucide-react";
import type { LibraryItemDetail } from "@/api";
import { CopyMetaDialog } from "@/features/metadata/CopyMetaDialog";
import { CoverUploader } from "@/features/metadata/CoverUploader";
import { CustomTagRows } from "@/features/metadata/CustomTagRows";
import { MetadataFields } from "@/features/metadata/MetadataFields";
import { newTagRow, rowsFromFields } from "@/features/metadata/tags";
import { albumsOf, type MetaDraft } from "./draft";

interface Props {
  draft: MetaDraft;
  onChange: (p: Partial<MetaDraft>) => void;
  /** The track's own cover (the Reset target). */
  ownCover: string;
  saving: boolean;
  onSave: () => void;
  trackId: number;
}

/** Metadata pane: cover | standard fields + custom tags (same inputs as the Download form). */
export function MetaTab({ draft, onChange, ownCover, saving, onSave, trackId }: Props) {
  const [copyOpen, setCopyOpen] = useState(false);
  const setTag = (id: number, p: Partial<{ key: string; values: string[] }>) =>
    onChange({ tags: draft.tags.map((t) => (t.id === id ? { ...t, ...p } : t)) });

   // Copy from… keeps the title and cover.
  const copy = (d: LibraryItemDetail) =>
    onChange({
      artists: [...(d.artists ?? [])],
      genres: [...(d.genres ?? [])],
      albums: albumsOf(d),
      year: d.year == null ? "" : String(d.year),
      tags: rowsFromFields(d.custom_fields),
    });

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-[13.75rem_minmax(0,1fr)]">
        <CoverUploader
          src={draft.coverSrc}
          onPick={(coverSrc, coverBase64) => onChange({ coverSrc, coverBase64 })}
          onReset={() => onChange({ coverSrc: ownCover, coverBase64: null })}
        />
        <MetadataFields value={draft} onChange={onChange} />
      </div>
      <CustomTagRows
        rows={draft.tags}
        onAdd={() => onChange({ tags: [...draft.tags, newTagRow()] })}
        onUpdate={setTag}
        onRemove={(id) => onChange({ tags: draft.tags.filter((t) => t.id !== id) })}
        onCopyFrom={() => setCopyOpen(true)}
      />
      <CopyMetaDialog open={copyOpen} onOpenChange={setCopyOpen} onPick={copy} excludeId={trackId} />
      <div className="flex justify-end">
        <Button variant="primary" loading={saving} onClick={onSave}>
          <Save aria-hidden /> Save metadata
        </Button>
      </div>
    </div>
  );
}
