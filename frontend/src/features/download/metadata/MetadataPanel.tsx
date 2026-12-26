import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "my-you-eye";
import { Tags } from "lucide-react";
import type { LibraryItemDetail } from "@/api";
import { useServerSaveMode } from "@/app/configStore";
import { useMeta } from "@/stores/downloadMeta";
import { useSource } from "@/stores/downloadSource";
import { useEditTrack } from "@/stores/editTrack";
import { CopyMetaDialog } from "@/features/metadata/CopyMetaDialog";
import { CustomTagRows } from "@/features/metadata/CustomTagRows";
import { useIsMobile } from "@/util/useMediaQuery";
import { CardButtons } from "@/features/details/CardButtons";
import { ExportFields } from "../pipeline/ExportFields";
import { FillerRows } from "./FillerRows";
import { MetadataFields } from "@/features/metadata/MetadataFields";
import { rowsFromFields } from "@/features/metadata/tags";

/** Fill artists/genres/albums/year/custom fields from a saved track (title and cover stay). */
function applyCopied(d: LibraryItemDetail) {
  useMeta.getState().patch({
    artists: [...(d.artists ?? [])],
    genres: [...(d.genres ?? [])],
    albums: d.albums && d.albums.length ? [...d.albums] : d.album ? [d.album] : [],
    year: d.year == null ? "" : String(d.year),
    tags: rowsFromFields(d.custom_fields, d.delimiter),
  });
}

/** `fileName`: on a phone the file's name is a field here (on a computer it is in the island). */
export function MetadataPanel({ fileName = false }: { fileName?: boolean }) {
  const mobile = useIsMobile();
  const m = useMeta();
  const originalThumb = useSource((s) => s.originalThumb);
  const link = useSource((s) => s.url), editing = useEditTrack((s) => s.editing);
  const serverSave = useServerSaveMode();
  const [copyOpen, setCopyOpen] = useState(false);
  return (
    <Card data-card="metadata" className="flex min-w-0 flex-col">
      <CardHeader size="lg" className="flex-row items-center">
        <CardTitle className="flex items-center gap-2">
          <Tags aria-hidden className="size-4" />
          Metadata
        </CardTitle>
        <CardButtons />
      </CardHeader>
      <CardContent size="lg" className="flex min-w-0 flex-1 flex-col gap-4">
        <MetadataFields
          value={m} onChange={m.patch} history
          cover={{
            src: m.thumbSrc,
            shown: { base64: m.thumbBase64, of: editing ? { kind: "track", id: editing.detail.id } : null, link: editing ? undefined : link },
            onPick: (thumbSrc, thumbBase64) => m.patch({ thumbSrc, thumbBase64 }),
            onReset: () => m.patch({ thumbSrc: originalThumb, thumbBase64: null }),
          }}
        />
        {fileName && mobile && <div className="-mt-1 flex min-w-0 items-center gap-2"><ExportFields label /></div>}
        <div className="flex min-w-0 flex-1 flex-col">
          <CustomTagRows
            rows={m.tags} onAdd={m.addTag} onUpdate={m.updateTag} onRemove={m.removeTag}
            onCopyFrom={serverSave ? () => setCopyOpen(true) : undefined}
          />
          <FillerRows onAdd={m.addTag} />
        </div>
        <CopyMetaDialog open={copyOpen} onOpenChange={setCopyOpen} onPick={applyCopied} />
      </CardContent>
    </Card>
  );
}
