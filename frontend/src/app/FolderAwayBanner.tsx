import { useEffect, useState } from "react";
import { HardDrive } from "lucide-react";
import { Button, Card, CardContent } from "my-you-eye";
import { useConfig, useFolderAway } from "./configStore";
import { chooseFolder } from "@/features/connect/ConnectDialog";
import { desktop } from "./desktop";
import { queryClient } from "./queryClient";

/**
 * The server's whole music folder cannot be read (a drive that is not connected, LIB-63): one line with Try Again.
 * Nothing is marked missing. The server looks for it by itself, and the page hears of it (features/player/shared.ts)
 * or asks every 15 seconds.
 */
export function FolderAwayBanner() {
  const away = useFolderAway();
  const waiting = useConfig((s) => s.waiting);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!away) return;
    const t = setInterval(() => void useConfig.getState().load(), 15_000);
    return () => {
      clearInterval(t);
      // full-refetch: the music folder is back: lists that could not be read until now.
      void queryClient.invalidateQueries();
    };
  }, [away]);
  if (!away) return null;
  return (
    <Card variant="outlined" className="mb-4">
      <CardContent className="flex flex-wrap items-center gap-3">
        <HardDrive aria-hidden className="size-5 shrink-0 text-muted" />
        <span className="min-w-0 flex-1 text-sm font-semibold">The music folder can't be reached.</span>
        {/* The desktop app started without its folder has no other way out: that drive may never come back. */}
        {desktop && waiting && <Button variant="ghost" size="sm" className="shrink-0" onClick={() => void chooseFolder()}>Choose Another Folder</Button>}
        <Button variant="secondary" size="sm" className="shrink-0" loading={busy}
          onClick={() => { setBusy(true); void useConfig.getState().load().finally(() => setBusy(false)); }}>
          Try Again
        </Button>
      </CardContent>
    </Card>
  );
}
