import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, FormField, Input } from "my-you-eye";
import { Tags } from "lucide-react";
import { AutocompleteInput, TagInput } from "@/components/local";
import type { LibraryItemDetail } from "@/api";
import { newTagRow, useMeta } from "@/stores/downloadMeta";
import { CopyMetaDialog } from "./CopyMetaDialog";
import { CoverField } from "./CoverField";
import { CustomTags } from "./CustomTags";
import { toTitleCase } from "./genres";
import { ARTISTS_KEY, GENRES_KEY, rememberAdded } from "./history";
import { artistSuggest, fieldSuggest, genreSuggest } from "./suggest";

const albumSuggest = fieldSuggest("album");
const yearSuggest = fieldSuggest("year");
const TAG_VALUE_SPLIT = /[|,;]/;

/** Fill artists/genres/albums/year/custom fields from a saved track (title and cover stay). */
function applyCopied(d: LibraryItemDetail) {
  const tags = Object.entries(d.custom_fields ?? {}).map(([k, v]) => {
    const raw = Array.isArray(v) ? v : String(v ?? "").split(TAG_VALUE_SPLIT);
    return newTagRow(k, raw.map((s) => s.trim()).filter(Boolean));
  });
  useMeta.getState().patch({
    artists: [...(d.artists ?? [])],
    genres: [...(d.genres ?? [])],
    albums: d.albums && d.albums.length ? [...d.albums] : d.album ? [d.album] : [],
    year: d.year == null ? "" : String(d.year),
    tags,
  });
}

export function MetadataPanel() {
  const m = useMeta();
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
            <CoverField />
            <FormField label="Tag separator" hint="Between values of multi-value tags.">
              <Input size="sm" maxLength={5} autoComplete="off" value={m.delimiter} onChange={(e) => m.patch({ delimiter: e.target.value })} />
            </FormField>
          </div>
          <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label="Title" className="sm:col-span-2">
              <Input size="sm" placeholder="Track title..." value={m.title} onChange={(e) => m.patch({ title: e.target.value })} />
            </FormField>
            <FormField label="Artist" className="sm:col-span-2">
              <TagInput
                size="sm" tone="neutral" placeholder="Artist… (Enter to add)" value={m.artists} suggest={artistSuggest}
                onChange={(next) => {
                  rememberAdded(ARTISTS_KEY, m.artists, next);
                  m.patch({ artists: next });
                }}
              />
            </FormField>
            <FormField label="Genre" className="sm:col-span-2">
              <TagInput
                size="sm" tone="primary" placeholder="Type genre..." value={m.genres} suggest={genreSuggest} normalize={toTitleCase}
                onChange={(next) => {
                  rememberAdded(GENRES_KEY, m.genres, next);
                  m.patch({ genres: next });
                }}
              />
            </FormField>
            <FormField label="Year">
              <AutocompleteInput size="sm" placeholder="Year..." value={m.year} onValueChange={(year) => m.patch({ year })} suggest={yearSuggest} />
            </FormField>
            <FormField label="Album">
              <TagInput size="sm" placeholder="Album name…" value={m.albums} suggest={albumSuggest} onChange={(albums) => m.patch({ albums })} />
            </FormField>
          </div>
        </div>
        <CustomTags onCopyFrom={() => setCopyOpen(true)} />
        <CopyMetaDialog open={copyOpen} onOpenChange={setCopyOpen} onPick={applyCopied} />
      </CardContent>
    </Card>
  );
}
