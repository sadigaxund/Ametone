import { Input, AutocompleteInput, TagInput } from "my-you-eye";
import { CoverUploader, type CoverProps } from "./CoverUploader";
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
 * Compact metadata grid (option C, approved 2026-11-29): each field carries its label inside the box. Columns
 * [cover | fields]: the cover spans Title and Artist; then Album and Year share a row (2:1); Genre takes a full row.
 */
export function MetadataFields({ value: v, onChange, history = false, cover }: Props) {
  return (
    <div className="grid min-w-0 grid-cols-[7rem_minmax(0,1fr)] gap-3">
      <CoverUploader {...cover} />
      <Input label="Title" className="col-start-2 row-start-1" placeholder="Track title…" value={v.title} onChange={(e) => onChange({ title: e.target.value })} />
      <TagInput
        label="Artist" className="col-start-2 row-start-2" tone="neutral" placeholder="Artist… (Enter to add)" value={v.artists}
        suggest={history ? artistSuggest : artistLib}
        onChange={(next) => {
          if (history) rememberAdded(ARTISTS_KEY, v.artists, next);
          onChange({ artists: next });
        }}
      />
      <div className="col-span-2 grid min-w-0 grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-3">
        <TagInput label="Album" placeholder="Album name…" value={v.albums} suggest={albumSuggest} onChange={(albums) => onChange({ albums })} />
        <AutocompleteInput label="Year" inputMode="numeric" placeholder="Year…" value={v.year} onValueChange={(year) => onChange({ year })} suggest={yearSuggest} />
      </div>
      <TagInput
        label="Genre" className="col-span-2" tone="primary" placeholder="Type genre…" value={v.genres}
        suggest={history ? genreSuggest : genreLib} normalize={history ? toTitleCase : undefined}
        onChange={(next) => {
          if (history) rememberAdded(GENRES_KEY, v.genres, next);
          onChange({ genres: next });
        }}
      />
    </div>
  );
}
