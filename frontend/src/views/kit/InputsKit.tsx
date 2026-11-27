import { useMemo, useState } from "react";
import { FormField } from "my-you-eye";
import { AutocompleteInput, TagInput } from "@/components/local";
import { ARTISTS, GENRES, KEYS, LONG, fakeSuggest } from "./data";
import { Case, KitSection } from "./KitSection";

const titleCase = (s: string) => s.replace(/\w\S*/g, (w) => w[0]!.toUpperCase() + w.slice(1).toLowerCase());

export function InputsKit() {
  const [artists, setArtists] = useState(["Daft Punk", "Justice"]);
  const [genres, setGenres] = useState(GENRES);
  const [custom, setCustom] = useState(["calm", "late night", LONG]);
  const [sep, setSep] = useState(["a", "b"]);
  const [small, setSmall] = useState<string[]>([]);
  const [year, setYear] = useState("");
  const [key, setKey] = useState("Em");
  const [long, setLong] = useState(LONG);
  const artistSuggest = useMemo(() => fakeSuggest(ARTISTS), []);
  const genreSuggest = useMemo(() => fakeSuggest(GENRES), []);
  const keySuggest = useMemo(() => fakeSuggest(KEYS), []);
  const years = useMemo(() => fakeSuggest(["2024", "2023", "2022", "2021", "2020", "1999"]), []);

  return (
    <KitSection
      title="TagInput and AutocompleteInput"
      note="Type, Enter / comma / Tab to add, Backspace to remove last, click a chip to edit it, arrows to pick a suggestion."
    >
      <div className="grid min-w-0 gap-4 md:grid-cols-2">
        <FormField label="Artists" hint="Suggestions load after 150 ms">
          <TagInput value={artists} onChange={setArtists} suggest={artistSuggest} placeholder="Add artist" aria-label="Artists" />
        </FormField>
        <FormField label="Genres (Title Case, 24 chips)">
          <TagInput value={genres} onChange={setGenres} suggest={genreSuggest} normalize={titleCase} tone="primary" aria-label="Genres" />
        </FormField>
        <FormField label="Custom values (220-char chip)">
          <TagInput value={custom} onChange={setCustom} tone="success" placeholder="Add value" aria-label="Custom values" />
        </FormField>
        <FormField label="Separators: comma, semicolon, pipe">
          <TagInput value={sep} onChange={setSep} separators={[",", ";", "|"]} tone="warning" aria-label="Multi separator" />
        </FormField>
        <FormField label="Small, empty, creatable off (suggestions only)">
          <TagInput value={small} onChange={setSmall} suggest={genreSuggest} creatable={false} size="sm" placeholder="Pick a genre" aria-label="Pick genres" />
        </FormField>
        <FormField label="Disabled">
          <TagInput value={["Locked", "Read only"]} onChange={() => {}} disabled aria-label="Disabled tags" />
        </FormField>
        <FormField label="Invalid" error="At least one artist is required">
          <TagInput value={[]} onChange={() => {}} tone="danger" placeholder="Add artist" aria-label="Required artists" />
        </FormField>
      </div>
      <div className="grid min-w-0 gap-4 md:grid-cols-3">
        <Case label="Year (free text)">
          <AutocompleteInput value={year} onValueChange={setYear} suggest={years} placeholder="e.g. 2024" aria-label="Year" inputMode="numeric" />
        </Case>
        <Case label="Custom tag key">
          <AutocompleteInput value={key} onValueChange={setKey} suggest={keySuggest} aria-label="Tag key" />
        </Case>
        <Case label="220-char value, size sm">
          <AutocompleteInput value={long} onValueChange={setLong} size="sm" aria-label="Long value" />
        </Case>
      </div>
    </KitSection>
  );
}
