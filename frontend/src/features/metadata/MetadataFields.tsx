import { FormField, Input } from "my-you-eye";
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
}

const artistLib = fieldSuggest("artist");
const genreLib = fieldSuggest("genre");
const albumSuggest = fieldSuggest("album");
const yearSuggest = fieldSuggest("year");

/** Title, artist / genre / album chip inputs and year (the standard tag fields). */
export function MetadataFields({ value: v, onChange, history = false }: Props) {
  return (
    <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
      <FormField label="Title" className="sm:col-span-2">
        <Input size="sm" placeholder="Track title..." value={v.title} onChange={(e) => onChange({ title: e.target.value })} />
      </FormField>
      <FormField label="Artist" className="sm:col-span-2">
        <TagInput
          size="sm" tone="neutral" placeholder="Artist… (Enter to add)" value={v.artists}
          suggest={history ? artistSuggest : artistLib}
          onChange={(next) => {
            if (history) rememberAdded(ARTISTS_KEY, v.artists, next);
            onChange({ artists: next });
          }}
        />
      </FormField>
      <FormField label="Genre" className="sm:col-span-2">
        <TagInput
          size="sm" tone="primary" placeholder="Type genre..." value={v.genres}
          suggest={history ? genreSuggest : genreLib} normalize={history ? toTitleCase : undefined}
          onChange={(next) => {
            if (history) rememberAdded(GENRES_KEY, v.genres, next);
            onChange({ genres: next });
          }}
        />
      </FormField>
      <FormField label="Year">
        <AutocompleteInput size="sm" inputMode="numeric" placeholder="Year..." value={v.year} onValueChange={(year) => onChange({ year })} suggest={yearSuggest} />
      </FormField>
      <FormField label="Album">
        <TagInput size="sm" placeholder="Album name…" value={v.albums} suggest={albumSuggest} onChange={(albums) => onChange({ albums })} />
      </FormField>
    </div>
  );
}
