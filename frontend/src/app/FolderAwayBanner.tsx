import { useState } from "react";
import { HardDrive } from "lucide-react";
import { Button, Card, CardContent } from "my-you-eye";
import { useConfig, useFolderAway } from "./configStore";
import { chooseFolder } from "@/features/connect/ConnectDialog";
import { desktop } from "./desktop";
import { useFolderWatch } from "./serverBack";

/** The desktop app started and its music folder is not there (LIB-63): a card on the otherwise empty page, with the way to
 *  another folder. Later on the pill says it (StatusPill.tsx). */
export function FolderAwayBanner() {
  const away = useFolderAway();
  const [busy, setBusy] = useState(false);
  useFolderWatch(away);
  if (!away) return null;
  return (
    <Card variant="outlined" className="mb-4">
      <CardContent className="flex flex-wrap items-center gap-3">
        <HardDrive aria-hidden className="size-5 shrink-0 text-muted" />
        <span className="min-w-0 flex-1 text-sm font-semibold">The music folder can't be reached.</span>
        {/* The desktop app started without its folder has no other way out: that drive may never come back. */}
        {desktop && <Button variant="ghost" size="sm" className="shrink-0" onClick={() => void chooseFolder()}>Choose Another Folder</Button>}
        <Button variant="secondary" size="sm" className="shrink-0" loading={busy}
          onClick={() => { setBusy(true); void useConfig.getState().load().finally(() => setBusy(false)); }}>
          Try Again
        </Button>
      </CardContent>
    </Card>
  );
}
