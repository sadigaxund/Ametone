import { ShareBackground, bgDraft, saveShareBackground, type BgDraft } from "./ShareBackground";
import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ImagePlus, Link2, RotateCcw } from "lucide-react";
import { replaceWith, useRoute } from "@/app/router";
import { paths } from "@/features/library/route";
import { Button, Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, Image, Input } from "my-you-eye";
import { shareBackgroundUrl, editShare, putShareImage, shareBase, shareImageUrl, sharesKey, type LibraryItem, type PlaylistSummary, type ShareLink } from "@/api";
import { toastFail } from "@/app/toastFail";
import { AddTracksDialog } from "@/features/library/AddTracksDialog";
import { AdjustButton } from "@/features/picture/AdjustButton";
import { adjustPicture } from "@/features/picture/AdjustPicture";
import { choosePicture, keepWhole } from "@/features/picture/whole";
import { useSharedDialogs } from "./actions";
import { SwitchLine } from "./ShareDialog";
import { useShareLinks } from "./links";
import { followText } from "./follow";
import { NewSharedList } from "./NewSharedList";
import { useFollowSources } from "./useFollowSources";

/** The Shared list dialogs (New Shared List, Edit, Add Tracks), mounted once beside the Library. */
export function SharedDialogs({ items, playlists }: { items: LibraryItem[]; playlists: PlaylistSummary[] }) {
  useFollowSources(items, playlists);
  const { edit, add } = useSharedDialogs();
  const links = useShareLinks();
  const e = links.find((s) => s.token === edit);
  const a = links.find((s) => s.token === add);
  return (
    <>
      <NewSharedList items={items} playlists={playlists} />
      {e && <EditShared key={e.token} s={e} onClose={() => useSharedDialogs.setState({ edit: null })} />}
      {a && <AddTracks key={a.token} s={a} onClose={() => useSharedDialogs.setState({ add: null })} />}
    </>
  );
}

/** Edit a Shared list: name, image (its own, or back to the copy of its source's), Keep Up to Date and the options. The
 *  name and the image of a list that keeps up to date are its source's, so they wait greyed out until it is switched off. */
function EditShared({ s, onClose }: { s: ShareLink; onClose: () => void }) {
  const qc = useQueryClient();
  const [title, setTitle] = useState(s.title);
  const [slug, setSlug] = useState(s.token);
  const route = useRoute();
  const moved = !!slug && slug !== s.token;
  const [follow, setFollow] = useState(!!s.follow);
  const [allowSave, setAllowSave] = useState(s.allow_save);
  const [hearts, setHearts] = useState(s.show_hearts);
  const [bg, setBg] = useState<BgDraft>(() => bgDraft(s.bg));
  const [image, setImage] = useState<{ base64: string | null; preview: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const shown = image && !follow ? image.preview : shareImageUrl(s, 300);
  const pick = async (f: File | undefined) => {
    if (!f) return;
    try {
      const r = await choosePicture(f, 600);
      setImage({ base64: r.base64, preview: r.dataUrl });
    } catch (e) {
      toastFail("Could not read that image", "Image read failed", e);
    }
  };
  const adjust = async () => {
    const r = await adjustPicture({ base64: image?.base64, of: !image && s.image_v ? { kind: "share", id: s.token } : null, src: shown ?? "" }, 600);
    if (r) setImage({ base64: r.base64, preview: r.dataUrl });
  };
  const save = async () => {
    setBusy(true);
    try {
      const token = (await editShare(s.token, { ...(follow ? {} : { title: title.trim() }), ...(follow !== !!s.follow ? { follow } : {}), allow_save: allowSave, show_hearts: hearts, ...(moved ? { slug } : {}) })).token;
      if (image && !follow) {
        await putShareImage(token, image.base64);
        await keepWhole({ kind: "share", id: token }, image.base64);
      }
      await saveShareBackground(token, bg, s.bg);
      if (token !== s.token && route.rest.join("/") === paths.shared(s.token).replace(/^library\//, "")) replaceWith(paths.shared(token));
      await qc.invalidateQueries({ queryKey: sharesKey });
      onClose();
    } catch (e) {
      toastFail("Could not save the changes", "Edit share failed", e);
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
        <DialogBody className="flex flex-col gap-4">
          {/* E1: the name and the image buttons beside the image, close together, centred on it. */}
          <div className="flex items-center gap-4">
            <div className="relative shrink-0">
            <Image src={shown ?? ""} alt="" aspect="square" radius="sm" fallback={<span className="grid size-full place-items-center bg-primary-soft text-primary"><Link2 aria-hidden className="size-1/3" /></span>} className="size-24" />
            {shown && <AdjustButton disabled={follow} onClick={() => void adjust()} />}
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <Input label="Name" value={follow && s.follow ? s.title : title} disabled={follow} onChange={(e) => setTitle(e.target.value)} />
              <div className="grid grid-cols-2 gap-2">
                <Button variant="secondary" size="sm" className={s.image_v || image?.base64 ? "w-full" : "col-span-2 w-full"} disabled={follow} onClick={() => file.current?.click()}><ImagePlus aria-hidden /> {s.image_v || image?.base64 ? "Change" : "Choose Image"}</Button>
                {(s.image_v || image?.base64) && (
                  <Button variant="secondary" size="sm" className="w-full" disabled={follow} aria-label="Back to the first image" onClick={() => setImage({ base64: null, preview: shareImageUrl({ ...s, image_v: "" }, 300) })}><RotateCcw aria-hidden /> Reset</Button>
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
          {s.can_follow && <SwitchLine label="Keep Up to Date" hint={followText(s)} checked={follow} onChange={setFollow} />}
          <SwitchLine label="Allow Download" hint="People with the link can save the files, not only listen." checked={allowSave} onChange={setAllowSave} />
          <SwitchLine label="Show Hearts" hint="People with the link can heart tracks, and you see how many did." checked={hearts} onChange={setHearts} />
          <ShareBackground value={bg} onChange={setBg} pictureUrl={s.bg?.image ? shareBackgroundUrl(s.token, s.bg.image.v) : null} />
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={busy} disabled={!title.trim() || (moved && slug.length < 3)} onClick={() => void save()}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Add Tracks (＋) to a Shared list. */
function AddTracks({ s, onClose }: { s: ShareLink; onClose: () => void }) {
  const qc = useQueryClient();
  return (
    <AddTracksDialog
      title={s.title} has={s.track_ids} already="Already in this Shared list" onClose={onClose}
      onAdd={async (ids) => {
        await editShare(s.token, { add: ids });
        await qc.invalidateQueries({ queryKey: sharesKey });
      }}
    />
  );
}
