import { useMemo, useRef, useState } from "react";
import { ImagePlus, X } from "lucide-react";
import {
  Button, Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, Image, Input, SegmentedControl, Separator, Tooltip,
} from "my-you-eye";
import {
  createPlaylist, playlistCoverUrl, updatePlaylist, type LibraryItem, type PlaylistBody, type PlaylistFilter, type PlaylistSort, type PlaylistSummary,
} from "@/api";
import { toastFail } from "@/app/toastFail";
import { AdjustButton } from "@/features/picture/AdjustButton";
import { adjustPicture } from "@/features/picture/AdjustPicture";
import { choosePicture, keepWhole } from "@/features/picture/whole";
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
  /** The playlist as the server saved it. */
  onSaved: (saved: PlaylistSummary) => void;
}

/** New / Edit Playlist. Manual shows a hint where Dynamic has its filters, so switching keeps the dialog's size; the
 *  footer counts the matches. Mount it fresh on each open, so its state resets. */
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
      if (typeof cover === "string") await keepWhole({ kind: "playlist", id: saved.id }, cover);
      onOpenChange(false);
      onSaved(saved);
    } catch (e) {
      toastFail("Could not save the playlist", "Playlist save failed", e);
    } finally {
      setBusy(false);
    }
  };

  const adjust = async () => {
    const r = await adjustPicture({ base64: cover, of: playlist && { kind: "playlist", id: playlist.id }, src: coverSrc ?? "" }, COVER_MAX);
    if (r) setCover(r.base64);
  };

  const pickCover = async (f: File | undefined) => {
    if (!f) return;
    try {
      setCover((await choosePicture(f, COVER_MAX)).base64);
    } catch (e) {
      toastFail("Could not read that image", "Image read failed", e);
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
                    type="button" variant="secondary" shape="round" size="icon-xs" aria-label="Remove cover image"
                    className="absolute -right-1.5 -top-1.5" onClick={() => setCover(null)}
                  >
                    <X aria-hidden />
                  </Button>
                </Tooltip>
              )}
              {coverSrc && <AdjustButton onClick={() => void adjust()} />}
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
          {kind !== "manual" && (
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
