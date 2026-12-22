import { useEffect, useState } from "react";
import { FolderLock } from "lucide-react";
import { Button, Card, CardContent } from "my-you-eye";
import { chooseMusicFolder, lostMusicFolder } from "@/api/local/library";
import { phonePlugin } from "@/api/local/native";
import { NO_FOLDER_PICKER, usePickers } from "@/api/local/pickers";
import { queryClient } from "@/app/queryClient";
import { toastInfo } from "@/app/toast";
import { toastFail } from "@/app/toastFail";

/** The Music Folder's permission is gone (after a reinstall, say): Allow Again opens the picker at that folder.
 *  Favorites, plays and edits stay; the files are scanned again. */
export function FolderAccessBanner() {
  const [lost, setLost] = useState<{ uri: string; name: string } | null>(null);
  const canChoose = usePickers((p) => p.folder);
  useEffect(() => {
    if (!phonePlugin()) return;
    const check = () => void lostMusicFolder().then(setLost);
    check();
    // Coming back to the app (the permission may have been given or taken in system settings meanwhile).
    const vis = () => { if (document.visibilityState === "visible") check(); };
    document.addEventListener("visibilitychange", vis);
    return () => document.removeEventListener("visibilitychange", vis);
  }, []);
  if (!lost) return null;
  const allow = () =>
    void chooseMusicFolder(lost.uri)
      .then(async (n) => {
        if (n === null) return;
        setLost(await lostMusicFolder());
        toastInfo(n ? `Music Folder open again, ${n} track${n === 1 ? "" : "s"} read` : "Music Folder open again");
        // full-refetch: the Music Folder is readable again: any number of the phone's tracks came back (read on the device).
        await queryClient.invalidateQueries();
      })
      .catch((e: unknown) => toastFail("Could not use that folder", "Folder access failed", e));
  return (
    <Card variant="outlined" className="mb-4">
      <CardContent className="flex items-center gap-3">
        <FolderLock aria-hidden className="size-5 shrink-0 text-muted" />
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="text-sm font-semibold">Can't Open Your Music Folder</span>
          <span className="text-sm text-muted">{canChoose ? `Android asks again for "${lost.name}" after the app is reinstalled. Your tracks and Favorites are kept.` : `${NO_FOLDER_PICKER} "${lost.name}" cannot be opened again here.`}</span>
        </div>
        <Button variant="secondary" size="sm" className="shrink-0" disabled={!canChoose} onClick={allow}>Allow Again</Button>
      </CardContent>
    </Card>
  );
}
