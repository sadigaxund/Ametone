import { Input, AutocompleteInput, TagInput } from "my-you-eye";
import { CoverUploader, type CoverProps } from "./CoverUploader";
import { toTitleCase } from "./genres";
import { useSeparators } from "@/stores/downloadMeta";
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
  /** Import only: artists and genres are remembered in localStorage and offered again, and genres get Title Case. */
  history?: boolean;
  cover: CoverProps;
}

const artistLib = fieldSuggest("artist");
const genreLib = fieldSuggest("genre");
const albumSuggest = fieldSuggest("album");
const yearSuggest = fieldSuggest("year");

/** The metadata grid: the cover (square: as wide as the two fields are tall) beside Title and Subtitle, Artist on its own line, Album beside Year (2:1), Genre on its
 *  own line. */
export function MetadataFields({ value: v, onChange, history = false, cover }: Props) {
  const seps = useSeparators();
  return (
    <div className="grid min-w-0 grid-cols-[7.25rem_minmax(0,1fr)] gap-3">
      <CoverUploader {...cover} />
      <Input label="Title" className="col-start-2 row-start-1" placeholder="e.g. Moonlight Sonata" value={v.title} onChange={(e) => onChange({ title: e.target.value })} />
      <Input label="Subtitle" className="col-start-2 row-start-2" placeholder="e.g. I. Adagio sostenuto" value={v.subtitle} onChange={(e) => onChange({ subtitle: e.target.value })} />
      <div className="col-span-2 grid min-w-0 grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-3">
        <TagInput
          className="col-span-2" separators={seps}
          label="Artist" tone="neutral" placeholder="e.g. Beethoven" value={v.artists}
          suggest={history ? artistSuggest : artistLib} suggestOnEmpty={false}
          onChange={(next) => {
            if (history) rememberAdded(ARTISTS_KEY, v.artists, next);
            onChange({ artists: next });
          }}
        />
        <TagInput label="Album" separators={seps} placeholder="e.g. Piano Sonatas" value={v.albums} suggest={albumSuggest} suggestOnEmpty={false} onChange={(albums) => onChange({ albums })} />
        <AutocompleteInput label="Year" inputMode="numeric" placeholder="e.g. 1801" value={v.year} onValueChange={(year) => onChange({ year })} suggest={yearSuggest} suggestOnEmpty={false} />
        <TagInput
          className="col-span-2 row-start-3" separators={seps}
          label="Genre" tone="primary" placeholder="e.g. Classical" value={v.genres}
          suggest={history ? genreSuggest : genreLib} suggestOnEmpty={false} normalize={history ? toTitleCase : undefined}
          onChange={(next) => {
            if (history) rememberAdded(GENRES_KEY, v.genres, next);
            onChange({ genres: next });
          }}
        />
      </div>
    </div>
  );
}
