import { useState } from "react";
import { FileAudio } from "lucide-react";
import { Button } from "my-you-eye";
import { phonePlugin } from "@/api/local/native";
import { NO_FOLDER_PICKER, usePickers } from "@/api/local/pickers";
import { isPhoneLibrary } from "@/api/server";
import { toastFail } from "@/app/toastFail";
import { DeleteAfterSwitch } from "./DeleteAfterSwitch";
import { ImportCard } from "../source/ImportCard";
import { SourceSearchCard } from "../source/SourceSearchCard";
import { openPhoneFile, reviewPhoneFiles } from "./phoneImport";

/** Import in the Android app: Search (This Phone beside the server's sources), then Files. One file opens the editor;
 *  several ask Add or Review. */
export function PhoneSourcePanel() {
  const p = phonePlugin();
  const [busy, setBusy] = useState(false);
  const { open, noFolder } = usePickers();
  // The phone's own library copies files into the Music Folder; a server takes them without one.
  const why = !open ? "This device has no file picker." : noFolder && isPhoneLibrary() ? `${NO_FOLDER_PICKER} Connect to a server to import music.` : null;
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try { await fn(); } catch (e) { toastFail("Could not read the phone's music", "Phone source failed", e); } finally { setBusy(false); }
  };
  const choose = () => run(async () => {
    const { files } = await p!.pickAudio({ multiple: true });
    if (files.length === 1) await openPhoneFile(files[0]!);
    else if (files.length > 1) await reviewPhoneFiles(files);
  });
  const filesInfo = isPhoneLibrary()
    ? "A file you pick is copied into your Music Folder with the details you give it. Several at once: add them, or review each in the editor."
    : "A file you pick goes to the server with its details and effects. Several at once: add them, or review each in the editor.";
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <SourceSearchCard />
      <ImportCard title="Files" info={why ?? filesInfo}>
        <Button variant="secondary" className="w-full" disabled={busy || !!why} onClick={() => void choose()}><FileAudio aria-hidden /> Choose Files</Button>
        <DeleteAfterSwitch className="w-full justify-between" />
      </ImportCard>
    </div>
  );
}
