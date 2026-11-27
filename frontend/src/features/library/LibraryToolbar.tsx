import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Heart, Pencil, Plus, Search } from "lucide-react";
import {
  Button, Input, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Toolbar, Tooltip,
} from "my-you-eye";
import { useRoute } from "@/app/router";
import { AutocompleteInput, ToggleButton, type SuggestFn } from "@/components/local";
import { fieldSuggest } from "@/features/download/metadata/suggest";
import { useLibraryUi } from "@/stores/libraryUi";
import { fieldLabel, fieldOptions, PLAYLIST_ORDER, SORT_OPTIONS } from "./filter";
import { paths } from "./route";
import type { Visible } from "./useVisible";
import type { LibraryItem } from "@/api";

interface Props {
  items: LibraryItem[];
  v: Visible;
  /** Allow "Playlist order" in the sort menu (manual playlist open). */
  manualPlaylist: boolean;
}

/** Search, `field=value` filter chips, sort and favorites-only (legacy `.lib-toolbar`). */
export function LibraryToolbar({ items, v, manualPlaylist }: Props) {
  const { go, rest } = useRoute();
  const onFavRoute = rest[0] === "favorites";
  const ui = useLibraryUi();
  const [field, setField] = useState("title");
  const [value, setValue] = useState("");
  const fields = fieldOptions(items);
  const suggest: SuggestFn = useMemo(() => fieldSuggest(field), [field]);

  const add = () => {
    const val = value.trim();
    if (!field || !val) return;
    ui.patch({ filters: [...ui.filters, { field, value: val }] });
    setValue("");
  };
  const sortOptions = manualPlaylist ? [{ value: PLAYLIST_ORDER, label: "Playlist order" }, ...SORT_OPTIONS] : SORT_OPTIONS;
  const favOn = v.favOnly;
  const dirLocked = v.sortField === PLAYLIST_ORDER;

  return (
    <Toolbar
      search={
        <Input
          size="sm"
          type="search"
          aria-label="Search the library"
          placeholder="Search title, artist, genre…"
          leading={<Search aria-hidden className="relative z-[1] size-4" />}
          value={ui.search}
          onChange={(e) => ui.patch({ search: e.target.value })}
        />
      }
      filters={
        <>
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="w-12 shrink-0 text-xs text-muted">Filter</span>
            <Select value={field} onValueChange={setField}>
              <SelectTrigger size="sm" aria-label="Filter field" className="w-32">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {fields.map((f) => <SelectItem key={f} value={f}>{fieldLabel(f)}</SelectItem>)}
              </SelectContent>
            </Select>
            {/* Enter adds the chip unless the suggestion list consumed it (picking a suggestion). */}
            <div
              className="min-w-32 flex-1 basis-40 min-[901px]:w-44 min-[901px]:flex-none"
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.defaultPrevented) {
                  e.preventDefault();
                  add();
                }
              }}
            >
              <AutocompleteInput
                size="sm"
                aria-label={`Filter value for ${field}`}
                placeholder="contains…"
                value={value}
                onValueChange={setValue}
                suggest={suggest}
              />
            </div>
            <Tooltip content="Add filter">
              <Button variant="secondary" size="icon-sm" aria-label="Add filter" onClick={add}><Plus aria-hidden /></Button>
            </Tooltip>
            <Tooltip content="Batch edit metadata">
              <Button variant="ghost" size="icon-sm" aria-label="Batch edit metadata" onClick={() => go(paths.batch)}>
                <Pencil aria-hidden />
              </Button>
            </Tooltip>
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="w-12 shrink-0 text-xs text-muted">Sort</span>
            <Select value={v.sortField} onValueChange={(f) => ui.patch({ sortField: f })}>
              <SelectTrigger size="sm" aria-label="Sort by" className="w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {sortOptions.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
              </SelectContent>
            </Select>
            <Tooltip content={ui.sortDir < 0 ? "Descending" : "Ascending"}>
              <Button
                variant="ghost"
                size="icon-sm"
                disabled={dirLocked}
                aria-label={ui.sortDir < 0 ? "Sort direction: descending" : "Sort direction: ascending"}
                onClick={() => ui.patch({ sortDir: ui.sortDir < 0 ? 1 : -1 })}
              >
                {ui.sortDir < 0 ? <ArrowDown aria-hidden /> : <ArrowUp aria-hidden />}
              </Button>
            </Tooltip>
            <Tooltip content="Show favorites only">
              <ToggleButton
                size="icon-sm"
                pressed={favOn}
                aria-label="Show favorites only"
                onPressedChange={(on) => {
                  if (!on && onFavRoute) go(paths.all);
                  ui.patch({ favOnly: on && !onFavRoute });
                }}
              >
                <Heart aria-hidden className={favOn ? "fill-current" : undefined} />
              </ToggleButton>
            </Tooltip>
          </div>
        </>
      }
      chips={ui.filters.map((f, i) => ({
        key: `${f.field}:${f.value}:${i}`,
        label: `${f.field}: ${f.value}`,
        onRemove: () => ui.patch({ filters: ui.filters.filter((_, j) => j !== i) }),
      }))}
      onClearAll={() => ui.patch({ filters: [] })}
      resultCount={`${v.visible.length} track${v.visible.length === 1 ? "" : "s"}`}
    />
  );
}
