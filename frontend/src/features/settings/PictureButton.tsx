import { useRef, useState } from "react";
import { ImageUp, Pencil, Trash2 } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "my-you-eye";
import { putPicture } from "@/api";
import { AccountAvatar } from "@/app/AccountAvatar";
import { confirm } from "@/app/confirm";
import { useConfig } from "@/app/configStore";
import { toastFail } from "@/app/toastFail";
import { resizeImageFile } from "@/util/image";

/** Your picture as a button (Settings › Account); without a photo the header shows your initial. */
export function PictureButton() {
  const me = useConfig((s) => s.config?.auth?.user);
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  if (!me) return null;
  const set = async (base64: string | null) => {
    setBusy(true);
    try {
      await putPicture(base64);
      await useConfig.getState().load();
    } catch (e) {
      toastFail("Could not save the picture", "Picture failed", e);
    } finally {
      setBusy(false);
    }
  };
  const pick = async (f: File | undefined) => {
    if (!f) return;
    try {
      await set((await resizeImageFile(f, 256)).base64);
    } catch (e) {
      toastFail("Could not read that image", "Image read failed", e);
    }
  };
  const remove = () => void confirm({ title: "Remove your photo?", description: "Your initial shows in its place.", confirmLabel: "Remove", destructive: true }).then((ok) => { if (ok) void set(null); });
  return (
    <>
      {/* 1C: the picture is the button. A pencil shows over it on hover; where there is no hover
          (phones) a small pencil badge stays on its corner. */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button" aria-label="Change picture" disabled={busy}
            className="group relative cursor-pointer rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-wait">
            <AccountAvatar size="md" />
            <span aria-hidden className="absolute inset-0 hidden place-items-center rounded-full bg-bg/60 text-fg opacity-0 transition-opacity duration-(--duration-fast) group-hover:opacity-100 group-focus-visible:opacity-100 [@media(hover:hover)]:grid [&>svg]:size-4">
              <Pencil />
            </span>
            <span aria-hidden className="absolute -bottom-0.5 -right-0.5 grid size-5 place-items-center rounded-full border-2 border-surface bg-secondary text-fg [@media(hover:hover)]:hidden [&>svg]:size-2.5">
              <Pencil />
            </span>
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => file.current?.click()}><ImageUp aria-hidden /> Choose Photo</DropdownMenuItem>
          {me.picture && <DropdownMenuItem destructive onSelect={remove}><Trash2 aria-hidden /> Remove Photo</DropdownMenuItem>}
        </DropdownMenuContent>
      </DropdownMenu>
      <input ref={file} type="file" accept="image/*" className="hidden" aria-label="Picture file" onChange={(e) => void pick(e.target.files?.[0]).then(() => { e.target.value = ""; })} />
    </>
  );
}
