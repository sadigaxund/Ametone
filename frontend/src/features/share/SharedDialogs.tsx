import { ShareBackground, bgDraft, saveShareBackground, type BgDraft } from "./ShareBackground";
import { useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Check, ImagePlus, Link2, RotateCcw, Search } from "lucide-react";
import { navigate, useRoute } from "@/app/router";
import { paths } from "@/features/library/route";
import { Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, Image, Input, MediaRow } from "my-you-eye";
import { coverUrl, shareBackgroundUrl, editShare, putShareImage, rowTitle, shareBase, shareImageUrl, sharesKey, type LibraryItem, type ShareLink } from "@/api";
import { toastError } from "@/app/toast";
import { useLibrary } from "@/features/library/data";
import { resizeImageFile } from "@/util/image";
import { useSharedDialogs } from "./actions";
import { SwitchLine } from "./ShareDialog";
import { useShareLinks } from "./links";

/** Both Shared list dialogs (Edit; Add Tracks), mounted once beside the Library. */
export function SharedDialogs() {
  const { edit, add } = useSharedDialogs();
  const links = useShareLinks();
  const e = links.find((s) => s.token === edit);
  const a = links.find((s) => s.token === add);
  return (
    <>
      {e && <EditShared key={e.token} s={e} onClose={() => useSharedDialogs.setState({ edit: null })} />}
      {a && <AddTracks key={a.token} s={a} onClose={() => useSharedDialogs.setState({ add: null })} />}
    </>
  );
}

/** Edit a Shared list: name, image (its own, or back to the default), and the two options. */
function EditShared({ s, onClose }: { s: ShareLink; onClose: () => void }) {
  const qc = useQueryClient();
  const [title, setTitle] = useState(s.title);
  const [slug, setSlug] = useState(s.token);
  const route = useRoute();
  const moved = !!slug && slug !== s.token;
  const [allowSave, setAllowSave] = useState(s.allow_save);
  const [hearts, setHearts] = useState(s.show_hearts);
  const [bg, setBg] = useState<BgDraft>(() => bgDraft(s.bg));
  const [image, setImage] = useState<{ base64: string | null; preview: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const shown = image ? image.preview : shareImageUrl(s, 300);
  const pick = async (f: File | undefined) => {
    if (!f) return;
    try {
      const r = await resizeImageFile(f, 600);
      setImage({ base64: r.base64, preview: r.dataUrl });
    } catch {
      toastError("Could not read that image");
    }
  };
  const save = async () => {
    setBusy(true);
    try {
      const token = (await editShare(s.token, { title: title.trim(), allow_save: allowSave, show_hearts: hearts, ...(moved ? { slug } : {}) })).token;
      if (image) await putShareImage(token, image.base64);
      await saveShareBackground(token, bg, s.bg);
      if (token !== s.token && route.rest.join("/") === paths.shared(s.token).replace(/^library\//, "")) navigate(paths.shared(token));
      await qc.invalidateQueries({ queryKey: sharesKey });
      onClose();
    } catch (e) {
      toastError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>Edit Shared List</DialogTitle>
          <DialogDescription className="sr-only">Name, image and options of this Shared list.</DialogDescription>
        </DialogHeader>
        {/* The dialog has no scrolling body (my-you-eye gap, .dev/port/my-you-eye-notes.md): the title and buttons stay, this scrolls. */}
        <div className="flex max-h-[calc(100dvh-12rem)] min-w-0 flex-col gap-4 overflow-y-auto -mx-1 px-1 py-1">
          {/* E1 (owner, 2026-12-05): the name and the image buttons beside the image, close together, centred on it. */}
          <div className="flex items-center gap-4">
            <Image src={shown ?? ""} alt="" aspect="square" radius="sm" fallback={<span className="grid size-full place-items-center bg-primary-soft text-primary"><Link2 aria-hidden className="size-1/3" /></span>} className="size-24 shrink-0" />
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <Input label="Name" value={title} onChange={(e) => setTitle(e.target.value)} />
              <div className="grid grid-cols-2 gap-2">
                <Button variant="secondary" size="sm" className={s.image_v || image?.base64 ? "w-full" : "col-span-2 w-full"} onClick={() => file.current?.click()}><ImagePlus aria-hidden /> {s.image_v || image?.base64 ? "Change" : "Choose Image"}</Button>
                {(s.image_v || image?.base64) && (
                  <Button variant="secondary" size="sm" className="w-full" aria-label="Back to the default image" onClick={() => setImage({ base64: null, preview: null })}><RotateCcw aria-hidden /> Reset</Button>
                )}
              </div>
            </div>
            <input ref={file} type="file" accept="image/*" className="hidden" aria-label="Image file" onChange={(e) => void pick(e.target.files?.[0]).then(() => { e.target.value = ""; })} />
          </div>
          <div className="flex flex-col gap-2">
            <Input
              aria-label="Link ending"
              leading={<span aria-hidden className="whitespace-nowrap text-sm text-muted">{shareBase().replace(/^https?:\/\//, "")}/share/</span>}
              value={slug}
              onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
            />
            {moved && <p className="m-0 text-sm text-warning">The old address stops working when you save. Send the new one to your listeners.</p>}
          </div>
          <SwitchLine label="Allow Download" hint="Off keeps it to listening; sharing files is the legally risky part." checked={allowSave} onChange={setAllowSave} />
          <SwitchLine label="Show Hearts" hint="Listeners can heart tracks; you see the count." checked={hearts} onChange={setHearts} />
          <ShareBackground value={bg} onChange={setBg} pictureUrl={s.bg?.image ? shareBackgroundUrl(s.token, s.bg.image.v) : null} />
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={busy} disabled={!title.trim() || (moved && slug.length < 3)} onClick={() => void save()}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Add Tracks (＋): pick tracks from the library; those already in the list show a check and can't be added twice. */
function AddTracks({ s, onClose }: { s: ShareLink; onClose: () => void }) {
  const qc = useQueryClient();
  const { items } = useLibrary();
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const has = useMemo(() => new Set(s.track_ids), [s.track_ids]);
  const key = (it: LibraryItem) => it.track_id || it.youtube_id;
  const shown = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return items.filter((it) => {
      const text = `${it.title} ${it.subtitle ?? ""} ${it.artists.join(" ")} ${it.album ?? ""}`.toLowerCase();
      return words.every((w) => text.includes(w));
    }).slice(0, 200);
  }, [items, q]);
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const add = async () => {
    setBusy(true);
    try {
      await editShare(s.token, { add: picked });
      await qc.invalidateQueries({ queryKey: sharesKey });
      onClose();
    } catch (e) {
      toastError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>Add Tracks to “{s.title}”</DialogTitle>
          <DialogDescription className="sr-only">Pick tracks from your library.</DialogDescription>
        </DialogHeader>
        <Input aria-label="Find a track" placeholder="Find a track" leading={<Search aria-hidden className="size-4" />} value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="flex max-h-[min(24rem,55vh)] min-h-0 flex-col gap-0.5 overflow-y-auto">
          {shown.map((it) => {
            const id = key(it);
            const inList = has.has(id);
            const on = inList || picked.includes(id);
            return (
              <MediaRow
                key={it.id} size="sm" title={rowTitle(it)} subtitle={it.artists.join(", ")} cover={coverUrl(it.id, it.updated_at, 96)}
                active={on} onSelect={inList ? undefined : () => toggle(id)}
                hint={inList ? "Already in this Shared list" : undefined}
                meta={on ? <Check aria-hidden className="size-4 text-primary" /> : undefined}
              />
            );
          })}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={busy} disabled={!picked.length} onClick={() => void add()}>
            {picked.length ? `Add ${picked.length} Track${picked.length === 1 ? "" : "s"}` : "Add Tracks"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
