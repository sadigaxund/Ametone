import { useState } from "react";
import { FileAudio } from "lucide-react";
import { Button } from "my-you-eye";
import { phonePlugin } from "@/api/local/native";
import { isPhoneLibrary } from "@/api/server";
import { toastFail } from "@/app/toastFail";
import { DeleteAfterSwitch } from "./DeleteAfterSwitch";
import { ImportCard } from "../source/ImportCard";
import { SourceSearchCard } from "../source/SourceSearchCard";
import { openPhoneFile, reviewPhoneFiles } from "./phoneImport";

/**
 * Import in the Android app (docs/plan.md 15.4), the computer's order (owner, 2026-12-08): Search (the source picker
 * holds This Phone beside the server's sources, plan 32), then Files (the system picker, Delete After Import). One
 * file opens in the editor; several ask: Add as They Are or Review One by One.
 */
export function PhoneSourcePanel() {
  const p = phonePlugin();
  const [busy, setBusy] = useState(false);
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
    ? "A file you pick is copied into your Music Folder with the details you give it. Several at once: add them as they are, or review them one by one."
    : "A file you pick goes to the server with its details and effects. Several at once: add them as they are, or review them one by one.";
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <SourceSearchCard />
      <ImportCard title="Files" info={filesInfo}>
        <Button variant="secondary" className="w-full" disabled={busy} onClick={() => void choose()}><FileAudio aria-hidden /> Choose Files</Button>
        <DeleteAfterSwitch className="w-full justify-between" />
      </ImportCard>
    </div>
  );
}
