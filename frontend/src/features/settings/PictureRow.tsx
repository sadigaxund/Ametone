import { useRef, useState } from "react";
import { Button, SettingsRow } from "my-you-eye";
import { putPicture } from "@/api";
import { AccountAvatar } from "@/app/AccountMenu";
import { useConfig } from "@/app/configStore";
import { toastError } from "@/app/toast";
import { resizeImageFile } from "@/util/image";
import { Desc } from "./Desc";

/** Settings › Account › Picture: a photo for the header, any time; without one the header shows your initial. */
export function PictureRow() {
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
      toastError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const pick = async (f: File | undefined) => {
    if (!f) return;
    try {
      await set((await resizeImageFile(f, 256)).base64);
    } catch {
      toastError("Could not read that image");
    }
  };
  return (
    <SettingsRow label="Picture" controlWidth="auto" description={<Desc>Shown in the header; your initial without one.</Desc>}>
      <span className="flex items-center gap-2">
        <AccountAvatar size="md" />
        <Button variant="secondary" size="sm" loading={busy} onClick={() => file.current?.click()}>Choose Photo</Button>
        {me.picture && <Button variant="ghost" size="sm" disabled={busy} onClick={() => void set(null)}>Remove</Button>}
        <input ref={file} type="file" accept="image/*" className="hidden" aria-label="Picture file" onChange={(e) => void pick(e.target.files?.[0]).then(() => { e.target.value = ""; })} />
      </span>
    </SettingsRow>
  );
}
