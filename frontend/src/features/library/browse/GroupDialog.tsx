import { useRef, useState } from "react";
import { create } from "zustand";
import { ImagePlus, Music, Trash2, User } from "lucide-react";
import { Button, Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, Image, Input } from "my-you-eye";
import { toastFail } from "@/app/toastFail";
import { groupPicture } from "@/api";
import { AdjustButton } from "@/features/picture/AdjustButton";
import { adjustPicture } from "@/features/picture/AdjustPicture";
import { choosePicture, keepWhole } from "@/features/picture/whole";
import { useLibrary } from "../data";
import { facetsFor, itemsForFacet, kindLabel } from "./facets";
import { setKept, useKeptGroups, withKept } from "./keptGroups";
import { useFacetCoverEdit } from "./useFacetCoverEdit";
import { useFacetCovers } from "./useFacetCovers";

/** A new group of this field, or the picture of one that is there. */
const useGroupDialog = create<{ at: { field: string; value: string | null } | null }>(() => ({ at: null }));
export const openNewGroup = (field: string) => useGroupDialog.setState({ at: { field, value: null } });
export const openGroupImage = (field: string, value: string) => useGroupDialog.setState({ at: { field, value } });

export function GroupDialog() {
  const at = useGroupDialog((s) => s.at);
  return at ? <Body key={`${at.field}\n${at.value ?? ""}`} field={at.field} value={at.value} /> : null;
}

const COVER_MAX = 600;

function Body({ field, value }: { field: string; value: string | null }) {
  const close = () => useGroupDialog.setState({ at: null });
  const { items } = useLibrary();
  const kept = useKeptGroups();
  const { has, cover } = useFacetCovers();
  const edit = useFacetCoverEdit(field);
  const file = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  /** undefined: as it is; null: back to the first track's cover. */
  const [picture, setPicture] = useState<{ base64: string; dataUrl: string } | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const kind = kindLabel(field), typed = name.trim();
  const own = value !== null && has(field, value);
  const taken = value === null && typed ? withKept(facetsFor(items, field), field, kept).find((g) => g.value.toLowerCase() === typed.toLowerCase()) : undefined;
  const first = value === null ? undefined : itemsForFacet(items, field, value)[0];
  const today = value === null ? "" : cover(field, { value, first }, picture === null);
  const pick = async (f: File | undefined) => {
    if (!f) return;
    try {
      setPicture(await choosePicture(f, COVER_MAX));
    } catch (e) {
      toastFail("Could not read that image", "Image read failed", e);
    }
  };
  const adjust = async () => {
    const r = await adjustPicture({ base64: picture?.base64, of: own && picture === undefined ? groupPicture(field, value) : null, src: today }, COVER_MAX, field === "artist");
    if (r) setPicture(r);
  };
  const save = async () => {
    setBusy(true);
    const group = value ?? typed;
    const made = value !== null || (await setKept({ field, value: group }, true));
    const done = made && (picture ? await edit.put(group, picture.base64) : picture === null && own ? await edit.remove(group) : true);
    if (done && picture) await keepWhole(groupPicture(field, group), picture.base64);
    setBusy(false);
    if (done || (made && value === null)) close(); // the group is there, its picture can be tried again
  };
  return (
    <Dialog open onOpenChange={(o) => !o && close()}>
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>{value === null ? `New ${kind}` : "Change Image"}</DialogTitle>
          <DialogDescription className={value === null ? "sr-only" : undefined}>{value ?? `A ${kind.toLowerCase()} for Browse, with or without a picture.`}</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <form id="group-form" className="flex items-center gap-4" onSubmit={(e) => { e.preventDefault(); if (value !== null || (typed && !taken)) void save(); }}>
            <div className="relative shrink-0">
            <Image src={picture ? picture.dataUrl : today} alt="" aspect="square" radius={field === "artist" ? "full" : "sm"} fallback={<span className="grid size-full place-items-center bg-primary-soft text-primary [&>svg]:size-1/3">{field === "artist" ? <User aria-hidden /> : <Music aria-hidden />}</span>} className="size-24" />
            {(picture || today) && <AdjustButton onClick={() => void adjust()} />}
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              {value === null && <Input label="Name" autoFocus value={name} maxLength={200} onChange={(e) => setName(e.target.value)}
                invalid={!!taken} aria-describedby={taken ? "group-taken" : undefined} />}
              {taken && <p id="group-taken" className="m-0 text-sm text-warning">{taken.value} is already in Browse.</p>}
              <div className="grid grid-cols-2 gap-2">
                <Button type="button" variant="secondary" size="sm" aria-label="Choose Image" className={`w-full ${value === null ? "col-span-2" : ""}`} onClick={() => file.current?.click()}><ImagePlus aria-hidden /> {value === null ? "Choose Image" : "Choose"}</Button>
                {value !== null && <Button type="button" variant="secondary" size="sm" className="w-full" disabled={picture ? false : picture === null || !own} aria-label="Remove Image" onClick={() => setPicture(null)}><Trash2 aria-hidden /> Remove</Button>}
              </div>
            </div>
          </form>
          <input ref={file} type="file" accept="image/*" className="hidden" aria-label="Cover image file" onChange={(e) => void pick(e.target.files?.[0]).then(() => { e.target.value = ""; })} />
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={close}>Cancel</Button>
          <Button type="submit" form="group-form" variant="primary" loading={busy} disabled={value === null ? !typed || !!taken : picture === undefined || (picture === null && !own)}>{value === null ? "Create" : "Save"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
