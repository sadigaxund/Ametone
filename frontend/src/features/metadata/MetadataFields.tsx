import { Input, AutocompleteInput, TagInput } from "my-you-eye";
import { CoverUploader, type CoverProps } from "./CoverUploader";
import { toTitleCase } from "./genres";
import { ARTISTS_KEY, GENRES_KEY, rememberAdded } from "./history";
import { artistSuggest, fieldSuggest, genreSuggest } from "./suggest";

export interface CoreFields {
  title: string;
  subtitle: string;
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
 * Compact metadata grid, M1 (approved 2026-12-03): each field carries its label inside the box. The cover spans Title
 * and Subtitle; then Artist + Album, then Genre + Year (2:1 each).
 */
export function MetadataFields({ value: v, onChange, history = false, cover }: Props) {
  return (
    <div className="grid min-w-0 grid-cols-[7rem_minmax(0,1fr)] gap-3">
      <CoverUploader {...cover} />
      <Input label="Title" className="col-start-2 row-start-1" placeholder="e.g. Moonlight Sonata" value={v.title} onChange={(e) => onChange({ title: e.target.value })} />
      <Input label="Subtitle" className="col-start-2 row-start-2" placeholder="e.g. I. Adagio sostenuto" value={v.subtitle} onChange={(e) => onChange({ subtitle: e.target.value })} />
      <div className="col-span-2 grid min-w-0 grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-3">
        <TagInput
          label="Artist" tone="neutral" placeholder="e.g. Beethoven" value={v.artists}
          suggest={history ? artistSuggest : artistLib}
          onChange={(next) => {
            if (history) rememberAdded(ARTISTS_KEY, v.artists, next);
            onChange({ artists: next });
          }}
        />
        <TagInput label="Album" placeholder="e.g. Piano Sonatas" value={v.albums} suggest={albumSuggest} onChange={(albums) => onChange({ albums })} />
        <TagInput
          label="Genre" tone="primary" placeholder="e.g. Classical" value={v.genres}
          suggest={history ? genreSuggest : genreLib} normalize={history ? toTitleCase : undefined}
          onChange={(next) => {
            if (history) rememberAdded(GENRES_KEY, v.genres, next);
            onChange({ genres: next });
          }}
        />
        <AutocompleteInput label="Year" inputMode="numeric" placeholder="e.g. 1801" value={v.year} onValueChange={(year) => onChange({ year })} suggest={yearSuggest} />
      </div>
    </div>
  );
}
