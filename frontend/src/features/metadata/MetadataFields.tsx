import { FormField, Input } from "my-you-eye";
import { CoverUploader, type CoverProps } from "./CoverUploader";
import { AutocompleteInput, TagInput } from "@/components/local";
import { toTitleCase } from "./genres";
import { ARTISTS_KEY, GENRES_KEY, rememberAdded } from "./history";
import { artistSuggest, fieldSuggest, genreSuggest } from "./suggest";

export interface CoreFields {
  title: string;
  artists: string[];
  genres: string[];
  albums: string[];
  year: string;
}

interface Props {
  value: CoreFields;
  onChange: (patch: Partial<CoreFields>) => void;
  /**
   * Download form behaviour: artists/genres are remembered in localStorage and offered back,
   * genres are Title-Cased and seeded. The library editor keeps plain library suggestions.
   */
  history?: boolean;
  cover: CoverProps;
}

const artistLib = fieldSuggest("artist");
const genreLib = fieldSuggest("genre");
const albumSuggest = fieldSuggest("album");
const yearSuggest = fieldSuggest("year");

/**
 * The aligned metadata grid (plan R3): columns [cover | fields]. The cover spans the Title and Artist rows,
 * Upload/Reset sit on the Album row, Year on the Genre row, and every item bottom-aligns with its right neighbour.
 * Rows are placed explicitly so the cover column items can come from one component.
 */
export function MetadataFields({ value: v, onChange, history = false, cover }: Props) {
  return (
    <div className="grid min-w-0 grid-cols-[7rem_minmax(0,1fr)] items-end gap-x-4 gap-y-3 sm:grid-cols-[150px_minmax(0,1fr)]">
      <CoverUploader {...cover} />
      <FormField label="Title" className="col-start-2 row-start-1">
        <Input size="sm" placeholder="Track title..." value={v.title} onChange={(e) => onChange({ title: e.target.value })} />
      </FormField>
      <FormField label="Artist" className="col-start-2 row-start-2">
        <TagInput
          size="sm" tone="neutral" placeholder="Artist… (Enter to add)" value={v.artists}
          suggest={history ? artistSuggest : artistLib}
          onChange={(next) => {
            if (history) rememberAdded(ARTISTS_KEY, v.artists, next);
            onChange({ artists: next });
          }}
        />
      </FormField>
      <FormField label="Album" className="col-start-2 row-start-3">
        <TagInput size="sm" placeholder="Album name…" value={v.albums} suggest={albumSuggest} onChange={(albums) => onChange({ albums })} />
      </FormField>
      <FormField label="Year" className="col-start-1 row-start-4">
        <AutocompleteInput size="sm" inputMode="numeric" placeholder="Year..." value={v.year} onValueChange={(year) => onChange({ year })} suggest={yearSuggest} />
      </FormField>
      <FormField label="Genre" className="col-start-2 row-start-4">
        <TagInput
          size="sm" tone="primary" placeholder="Type genre..." value={v.genres}
          suggest={history ? genreSuggest : genreLib} normalize={history ? toTitleCase : undefined}
          onChange={(next) => {
            if (history) rememberAdded(GENRES_KEY, v.genres, next);
            onChange({ genres: next });
          }}
        />
      </FormField>
    </div>
  );
}
