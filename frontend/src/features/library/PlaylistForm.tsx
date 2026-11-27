import { useMemo, useRef, useState } from "react";
import { ImagePlus, Plus } from "lucide-react";
import {
  Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, FormField, Input,
  SegmentedControl, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Toolbar, Tooltip,
} from "my-you-eye";
import {
  createPlaylist, updatePlaylist, type LibraryItem, type PlaylistBody, type PlaylistFilter, type PlaylistSummary,
} from "@/api";
import { toastError } from "@/app/toast";
import { AutocompleteInput } from "@/components/local";
import { fieldSuggest } from "@/features/download/metadata/suggest";
import { resizeImageFile } from "@/util/image";
import { fieldLabel, fieldOptions } from "./filter";

const COVER_MAX = 600;
const KINDS = [{ value: "manual", label: "Manual" }, { value: "dynamic", label: "Dynamic" }] as const;

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Set to edit an existing playlist; otherwise the form creates one. */
  playlist: PlaylistSummary | null;
  items: LibraryItem[];
  onSaved: (id: string) => void;
}

/** Create / edit playlist (legacy inline sidebar form). Mount fresh per open so state resets. */
export function PlaylistForm({ open, onOpenChange, playlist, items, onSaved }: Props) {
  const [name, setName] = useState(playlist?.name ?? "");
  const [kind, setKind] = useState<"manual" | "dynamic">(playlist?.kind ?? "manual");
  const [filters, setFilters] = useState<PlaylistFilter[]>(playlist?.filters ?? []);
  const [field, setField] = useState("title");
  const [value, setValue] = useState("");
  const [cover, setCover] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const editing = playlist !== null;
  const suggest = useMemo(() => fieldSuggest(field), [field]);

  const addFilter = () => {
    const v = value.trim();
    if (!v) return;
    setFilters((f) => [...f, { field, value: v }]);
    setValue("");
  };

  const save = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setNameError("Name the playlist");
      return;
    }
    const body: PlaylistBody = { name: trimmed, kind, filters: kind === "dynamic" ? filters : [] };
    if (cover) body.cover_base64 = cover;
    setBusy(true);
    try {
      const saved = editing ? await updatePlaylist(playlist.id, body) : await createPlaylist(body);
      onOpenChange(false);
      onSaved(editing ? playlist.id : saved.id);
    } catch (e) {
      toastError(`Save failed: ${e instanceof Error ? e.message : "unknown error"}`);
    } finally {
      setBusy(false);
    }
  };

  const pickCover = async (f: File | undefined) => {
    if (!f) return;
    try {
      setCover((await resizeImageFile(f, COVER_MAX)).base64);
    } catch (e) {
      toastError(e instanceof Error ? e.message : "Could not read that image");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>{editing ? "Edit playlist" : "New playlist"}</DialogTitle>
          <DialogDescription>
            {kind === "dynamic" ? "A dynamic playlist always shows the tracks matching its filters." : "A manual playlist holds the tracks you add to it."}
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex min-w-0 flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <FormField label="Name" error={nameError}>
            <Input
              autoFocus
              autoComplete="off"
              placeholder="Playlist name"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setNameError(undefined);
              }}
            />
          </FormField>
          <SegmentedControl
            aria-label="Playlist kind"
            size="sm"
            options={[...KINDS]}
            value={kind}
            onValueChange={setKind}
          />
          {kind === "dynamic" && (
            <div className="flex min-w-0 flex-col gap-2">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <Select value={field} onValueChange={setField}>
                  <SelectTrigger size="sm" aria-label="Filter field" className="w-32">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {fieldOptions(items).map((f) => <SelectItem key={f} value={f}>{fieldLabel(f)}</SelectItem>)}
                  </SelectContent>
                </Select>
                {/* Enter adds the chip unless the suggestion list consumed it (picking a suggestion). */}
                <div
                  className="min-w-0 flex-1"
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.defaultPrevented) {
                      e.preventDefault();
                      addFilter();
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
                  <Button type="button" variant="secondary" size="icon-sm" aria-label="Add filter" onClick={addFilter}>
                    <Plus aria-hidden />
                  </Button>
                </Tooltip>
              </div>
              <Toolbar
                chips={filters.map((f, i) => ({
                  key: `${f.field}:${f.value}:${i}`,
                  label: `${f.field}: ${f.value}`,
                  onRemove: () => setFilters((l) => l.filter((_, j) => j !== i)),
                }))}
                resultCount={filters.length === 0 ? "No filters yet: every track matches." : undefined}
              />
            </div>
          )}
          <input
            ref={file}
            type="file"
            accept="image/*"
            className="hidden"
            aria-label="Playlist cover file"
            onChange={(e) => {
              void pickCover(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <div>
            <Button type="button" variant="secondary" size="sm" onClick={() => file.current?.click()}>
              <ImagePlus aria-hidden />
              {cover ? "Cover selected" : playlist?.has_cover ? "Change cover" : "Cover image (optional)"}
            </Button>
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" variant="primary" loading={busy}>{editing ? "Save" : "Create"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
