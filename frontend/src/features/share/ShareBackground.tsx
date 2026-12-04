import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { ImagePlus, Info, Trash2 } from "lucide-react";
import { Button, Tooltip } from "my-you-eye";
import { editShare, putShareBackground, type ShareBg, type ShareLook } from "@/api";
import { MIXES } from "@/features/ambient/mixes";
import { OptionSelect } from "@/features/download/effects/OptionSelect";

const LOOK_OPTIONS: { value: ShareLook; label: string }[] = [
  { value: "fog", label: "Fog" }, { value: "aurora", label: "Aurora" }, { value: "motes", label: "Motes" },
  { value: "waves", label: "Waves" }, { value: "image", label: "Picture" }, { value: "none", label: "None" },
];
const SOUND_OPTIONS = [{ value: "", label: "Off" }, ...MIXES.map((m) => ({ value: m.id, label: m.name }))];

/** The dialogs' choice: look and sound, and the picture (undefined = as it is, null = remove, a File = new). */
export interface BgDraft {
  look: ShareLook;
  sound: string;
  picture?: File | null;
}

export const bgDraft = (bg?: ShareBg): BgDraft => ({ look: bg?.look ?? "fog", sound: bg?.sound ?? "" });

const toBase64 = (f: File) =>
  new Promise<string>((ok, fail) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(",")[1] ?? "");
    r.onerror = () => fail(r.error);
    r.readAsDataURL(f);
  });

/** Store a draft on a link (after Create Link, or Save in Edit). */
export async function saveShareBackground(token: string, d: BgDraft, was?: ShareBg) {
  if (!was || d.look !== was.look || d.sound !== was.sound) await editShare(token, { bg: { look: d.look, sound: d.sound } });
  if (d.picture !== undefined) await putShareBackground(token, d.picture ? await toBase64(d.picture) : null);
}

/**
 * Share dialog and Edit: what guests see and hear behind the list (docs/plan.md 15.6, owner 2026-12-04: one look or
 * picture and one sound per link, nothing else). Lines like the dialog's switches (S1): a label with an (i) hint, the
 * control at the end, no help text in view.
 */
export function ShareBackground({ value, onChange, hasPicture }: { value: BgDraft; onChange: (d: BgDraft) => void; hasPicture: boolean }) {
  const file = useRef<HTMLInputElement>(null);
  const preview = useMemo(() => (value.picture ? URL.createObjectURL(value.picture) : ""), [value.picture]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  const picture = value.picture === undefined ? hasPicture : !!value.picture;
  return (
    <>
      <Line label="Background" hint="What listeners see behind the list. Picture: one of your own, with its colour as the accent.">
        <OptionSelect label="Background" className="w-36" options={LOOK_OPTIONS} value={value.look} onChange={(look) => onChange({ ...value, look: look as ShareLook })} />
      </Line>
      {value.look === "image" && (
        <div className="flex items-center justify-end gap-2">
          {preview && <img src={preview} alt="" className="mr-auto h-10 w-16 shrink-0 rounded-ui object-cover" />}
          <Button variant="secondary" size="sm" onClick={() => file.current?.click()}><ImagePlus aria-hidden /> {picture ? "Change Picture" : "Choose Picture"}</Button>
          {picture && <Button variant="ghost" size="icon-sm" aria-label="Remove picture" onClick={() => onChange({ ...value, picture: null })}><Trash2 aria-hidden /></Button>}
          <input ref={file} type="file" accept="image/*" className="hidden" aria-label="Background picture" onChange={(e) => { const f = e.target.files?.[0]; if (f) onChange({ ...value, picture: f }); e.target.value = ""; }} />
        </div>
      )}
      <Line label="Background Sound" hint="Rain or water for listeners, while no track plays.">
        <OptionSelect label="Background sound" className="w-36" options={SOUND_OPTIONS} value={value.sound} onChange={(sound) => onChange({ ...value, sound })} />
      </Line>
    </>
  );
}

function Line({ label, hint, children }: { label: string; hint: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 text-sm">
      <span className="flex items-center gap-1.5">
        {label}
        <Tooltip content={hint}>
          <span tabIndex={0} role="img" aria-label={hint} className="inline-flex text-muted"><Info aria-hidden className="size-3.5" /></span>
        </Tooltip>
      </span>
      {children}
    </div>
  );
}
