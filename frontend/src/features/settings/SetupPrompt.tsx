import { useEffect, useRef, useState } from "react";
import { Button } from "my-you-eye";
import { Library, X } from "lucide-react";
import { useConfig } from "@/app/configStore";
import { desktop } from "@/app/desktop";
import { chooseFolder, ConnectDialog } from "@/features/connect/ConnectDialog";
import { askWhere, connectToServer, signInAgain, useConnectServer } from "@/features/connect/store";

// Desktop app without a library (no folder, no server): Where Is Your Music? on the very first start, then a banner on
// the Import view until a library is set. Both can be skipped, and the banner's × hides it.
const ASKED = "ametone.setupAsked";
const HIDDEN = "ametone.setupBannerHidden";

const store = {
  get: (s: Storage, k: string) => { try { return s.getItem(k) === "1"; } catch { return false; } },
  set: (s: Storage, k: string) => { try { s.setItem(k, "1"); } catch { /* blocked: asks again */ } },
};

const useNeedsSetup = () => useConfig((s) => desktop !== undefined && s.status === "ready" && s.config?.library?.mode === "none");
/** The server in use wants a sign-in and this computer has none (any more). */
const useSignedOutThere = () => useConfig((s) =>
  desktop !== undefined && s.config?.library?.mode === "remote" && s.config.library.online && !!s.config.owner_auth?.enabled && !s.config.owner_auth.user);

/** Mounted once: opens the connect dialog when the app needs it. */
export function SetupDialog() {
  const needs = useNeedsSetup(), out = useSignedOutThere();
  const open = useConnectServer((s) => s.open);
  const was = useRef(open);
  useEffect(() => {
    if (needs && !store.get(localStorage, ASKED)) askWhere();
  }, [needs]);
  useEffect(() => {
    if (out) signInAgain(); // the password changed, or this computer was removed there
  }, [out]);
  useEffect(() => {
    if (was.current && !open) store.set(localStorage, ASKED);
    was.current = open;
  }, [open]);
  return <ConnectDialog />;
}

export function SetupBanner() {
  const needs = useNeedsSetup();
  const asking = useConnectServer((s) => s.open); // it shows once the dialog is closed
  const [hidden, setHidden] = useState(() => store.get(localStorage, HIDDEN));
  if (!needs || hidden || asking) return null;
  return (
    <div role="region" aria-label="Set up your library"
      className="flex min-w-0 flex-wrap items-center gap-3 rounded-ui border border-border bg-surface px-4 py-3">
      <Library aria-hidden className="size-5 shrink-0 text-muted" />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="text-sm font-semibold">Set up your library</span>
        <span className="text-sm text-muted">Without one, downloads are only saved as files.</span>
      </div>
      <div className="flex items-center gap-2">
        <Button size="sm" variant="secondary" onClick={() => void chooseFolder()}>Folder on This Computer</Button>
        <Button size="sm" variant="secondary" onClick={() => connectToServer()}>Ametone Server</Button>
        {/* Hidden for good: Settings › Library is always there (it survives updates, like every choice here). */}
        <Button size="icon-sm" variant="ghost" aria-label="Don't show again"
          onClick={() => { store.set(localStorage, HIDDEN); setHidden(true); }}>
          <X aria-hidden />
        </Button>
      </div>
    </div>
  );
}
