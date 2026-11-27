import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, FormField, Input } from "my-you-eye";
import { Tags } from "lucide-react";
import type { LibraryItemDetail } from "@/api";
import { useServerSaveMode } from "@/app/configStore";
import { useMeta } from "@/stores/downloadMeta";
import { useSource } from "@/stores/downloadSource";
import { CopyMetaDialog } from "@/features/metadata/CopyMetaDialog";
import { CoverUploader } from "@/features/metadata/CoverUploader";
import { CustomTagRows } from "@/features/metadata/CustomTagRows";
import { MetadataFields } from "@/features/metadata/MetadataFields";
import { rowsFromFields } from "@/features/metadata/tags";

/** Fill artists/genres/albums/year/custom fields from a saved track (title and cover stay). */
function applyCopied(d: LibraryItemDetail) {
  useMeta.getState().patch({
    artists: [...(d.artists ?? [])],
    genres: [...(d.genres ?? [])],
    albums: d.albums && d.albums.length ? [...d.albums] : d.album ? [d.album] : [],
    year: d.year == null ? "" : String(d.year),
    tags: rowsFromFields(d.custom_fields),
  });
}

export function MetadataPanel() {
  const m = useMeta();
  const originalThumb = useSource((s) => s.originalThumb);
  const serverSave = useServerSaveMode();
  const [copyOpen, setCopyOpen] = useState(false);
  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Tags aria-hidden className="size-4" />
          Metadata &amp; file
        </CardTitle>
      </CardHeader>
      <CardContent className="flex min-w-0 flex-col gap-4">
        <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-[8.25rem_minmax(0,1fr)]">
          <div className="flex min-w-0 flex-col gap-3">
            <CoverUploader
              src={m.thumbSrc}
              onPick={(thumbSrc, thumbBase64) => m.patch({ thumbSrc, thumbBase64 })}
              onReset={() => m.patch({ thumbSrc: originalThumb, thumbBase64: null })}
            />
            <FormField label="Tag separator" hint="Between values of multi-value tags.">
              <Input size="sm" maxLength={5} autoComplete="off" value={m.delimiter} onChange={(e) => m.patch({ delimiter: e.target.value })} />
            </FormField>
          </div>
          <MetadataFields value={m} onChange={m.patch} history />
        </div>
        <CustomTagRows
          rows={m.tags} onAdd={m.addTag} onUpdate={m.updateTag} onRemove={m.removeTag}
          onCopyFrom={serverSave ? () => setCopyOpen(true) : undefined}
        />
        <CopyMetaDialog open={copyOpen} onOpenChange={setCopyOpen} onPick={applyCopied} />
      </CardContent>
    </Card>
  );
}
