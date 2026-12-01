import { useMemo, useRef, useState } from "react";
import { ImagePlus, X } from "lucide-react";
import {
  Button, Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, Image, Input, SegmentedControl, Separator, Tooltip,
} from "my-you-eye";
import {
  createPlaylist, playlistCoverUrl, updatePlaylist, type LibraryItem, type PlaylistBody, type PlaylistFilter, type PlaylistSort, type PlaylistSummary,
} from "@/api";
import { toastError } from "@/app/toast";
import { resizeImageFile } from "@/util/image";
import { dynamicTracks } from "./filter";
import { DynamicRules, PRESETS, type Preset } from "./DynamicRules";
import { plural } from "./batch";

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

/**
 * New / Edit Playlist (mock D4). Cover tile beside the inset Name field; Type; one row that is a hint for Manual and
 * the filter row for Dynamic, so switching type never resizes the dialog (only adding filter chips grows it); the
 * live match count sits in the footer. Mount fresh per open so state resets.
 */
export function PlaylistForm({ open, onOpenChange, playlist, items, onSaved }: Props) {
  const [name, setName] = useState(playlist?.name ?? "");
  const [kind, setKind] = useState<"manual" | "dynamic">(playlist?.kind ?? "manual");
  const [filters, setFilters] = useState<PlaylistFilter[]>(playlist?.filters ?? []);
  const [sort, setSort] = useState<PlaylistSort>(playlist?.sort ?? {});
  // undefined: keep the current cover; null: remove it; string: the new image (base64).
  const [cover, setCover] = useState<string | null | undefined>(undefined);
  const [nameError, setNameError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const editing = playlist !== null;
  const matching = useMemo(() => dynamicTracks(items, filters, sort).length, [items, filters, sort]);
  const coverSrc =
    typeof cover === "string" ? `data:image/jpeg;base64,${cover}`
    : cover === null ? null
    : playlist?.has_cover ? playlistCoverUrl(playlist.id, playlist.updated_at)
    : null;

  // A starting point fills the rules, the sort and the limit, and the name while it is empty or another preset's.
  const usePreset = (p: Preset) => {
    setFilters(p.filters);
    setSort(p.sort);
    if (!name.trim() || PRESETS.some((x) => x.name === name.trim())) setName(p.name);
  };

  const save = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setNameError("Name the playlist");
      return;
    }
    const body: PlaylistBody = { name: trimmed, kind, filters: kind === "dynamic" ? filters : [], ...(kind === "dynamic" ? { sort } : {}) };
    if (typeof cover === "string") body.cover_base64 = cover;
    else if (cover === null && editing) body.cover_base64 = null;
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
      <DialogContent size="md" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{editing ? "Edit Playlist" : "New Playlist"}</DialogTitle>
        </DialogHeader>
        <form
          className="flex min-w-0 flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          {/* Cover tile spanning Name and Type: 3.25rem inset field + 0.5rem gap + 2.5rem Type = 6.25rem square. */}
          <div className="grid min-w-0 grid-cols-[6.25rem_minmax(0,1fr)] gap-x-3 gap-y-2">
            <div className="relative row-span-2 size-[6.25rem]">
              <button
                type="button"
                aria-label={coverSrc ? "Change cover image" : "Add cover image"}
                className="flex size-full cursor-pointer flex-col items-center justify-center overflow-hidden rounded-ui border border-dashed border-border gap-1 text-xs text-muted hover:bg-secondary hover:text-secondary-fg focus-visible:outline-2 focus-visible:outline-ring"
                onClick={() => file.current?.click()}
              >
                {coverSrc ? (
                  <Image src={coverSrc} alt="" aspect="square" fit="cover" radius="none" className="size-full" />
                ) : (
                  <>
                    <ImagePlus aria-hidden className="size-5" />
                    Cover
                  </>
                )}
              </button>
              {coverSrc && (
                <Tooltip content="Remove cover">
                  <Button
                    type="button" variant="secondary" shape="round" size="xs" aria-label="Remove cover image"
                    className="absolute -right-1.5 -top-1.5" onClick={() => setCover(null)}
                  >
                    <X aria-hidden />
                  </Button>
                </Tooltip>
              )}
            </div>
            <Input
              autoFocus
              autoComplete="off"
              label="Name"
              aria-label="Name"
              invalid={!!nameError}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setNameError(undefined);
              }}
            />
            <SegmentedControl aria-label="Playlist kind" size="lg" fullWidth options={[...KINDS]} value={kind} onValueChange={setKind} />
          </div>
          {nameError && <p className="m-0 text-xs text-danger" role="alert">{nameError}</p>}
          {kind === "manual" ? (
            <p className="m-0 flex min-h-10 items-center text-sm text-muted">Add tracks from any track's ⋮ menu.</p>
          ) : (
            <DynamicRules items={items} filters={filters} onFilters={setFilters} sort={sort} onSort={setSort} onPreset={usePreset} />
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
          {/* The footer is its own bar: a line above it, the match count anchored at its left. */}
          <Separator className="mt-1" />
          <DialogFooter className="mt-0 items-center">
            {kind === "dynamic" && (
              <span className="mr-auto text-xs text-muted" aria-live="polite">
                {filters.length || sort.limit ? `${plural(matching)} now · updates as you listen` : "Every track matches"}
              </span>
            )}
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" variant="primary" loading={busy}>{editing ? "Save" : "Create"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
