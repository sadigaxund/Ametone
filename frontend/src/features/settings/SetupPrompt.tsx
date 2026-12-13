import { useState } from "react";
import { Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "my-you-eye";
import { FolderOpen, Library, Server, X } from "lucide-react";
import { useConfig } from "@/app/configStore";
import { desktop } from "@/app/desktop";
import { navigate } from "@/app/router";
import { toastFail } from "@/app/toastFail";

// Desktop app without a library (no folder, no server): a dialog on the very first start (F1), then a banner on the
// Download view (F2) until a library is set. Both can be skipped; the banner's × hides it until the next start.
const ASKED = "ametone.setupAsked";
const HIDDEN = "ametone.setupBannerHidden";

const store = {
  get: (s: Storage, k: string) => { try { return s.getItem(k) === "1"; } catch { return false; } },
  set: (s: Storage, k: string) => { try { s.setItem(k, "1"); } catch { /* blocked: asks again */ } },
};

const useNeedsSetup = () => useConfig((s) => desktop !== undefined && s.status === "ready" && s.config?.library?.mode === "none");

async function chooseFolder() {
  try {
    const dir = await desktop!.chooseFolder();
    if (dir) await desktop!.setLibrary(dir); // restarts the backend; the window reloads on Settings
  } catch (e) {
    toastFail("Could not use that folder", "Choose library folder failed", e);
  }
}

const toServer = () => navigate("settings");

function Choice({ icon, title, text, onClick }: { icon: React.ReactNode; title: string; text: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick}
      className="focus-ring flex min-w-0 flex-1 flex-col gap-1 rounded-ui border border-border bg-surface p-4 text-left transition-colors hover:bg-secondary">
      <span className="flex items-center gap-2 whitespace-nowrap font-semibold text-fg">{icon}{title}</span>
      <span className="text-sm text-muted">{text}</span>
    </button>
  );
}

export function SetupDialog() {
  const needs = useNeedsSetup();
  const [open, setOpen] = useState(() => !store.get(localStorage, ASKED));
  const close = () => {
    store.set(localStorage, ASKED);
    setOpen(false);
  };
  if (!needs) return null;
  return (
    <Dialog open={open} onOpenChange={(o) => (o ? setOpen(true) : close())}>
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>Where should your library be?</DialogTitle>
          <DialogDescription>You can change this later in Settings.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Choice icon={<FolderOpen aria-hidden className="size-4" />} title="This computer"
            text="Tracks and playlists are saved in a folder you choose." onClick={() => { close(); void chooseFolder(); }} />
          <Choice icon={<Server aria-hidden className="size-4" />} title="Ametone server"
            text="Use the library on your NAS. Saves are uploaded to it." onClick={() => { close(); toServer(); }} />
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={close}>Not now</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function SetupBanner() {
  const needs = useNeedsSetup();
  const [hidden, setHidden] = useState(() => store.get(localStorage, HIDDEN));
  if (!needs || hidden || !store.get(localStorage, ASKED)) return null;
  return (
    <div role="region" aria-label="Set up your library"
      className="flex min-w-0 flex-wrap items-center gap-3 rounded-ui border border-border bg-surface px-4 py-3">
      <Library aria-hidden className="size-5 shrink-0 text-muted" />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="text-sm font-semibold">Set up your library</span>
        <span className="text-sm text-muted">Without one, downloads are only saved as files.</span>
      </div>
      <div className="flex items-center gap-2">
        <Button size="sm" variant="secondary" onClick={() => void chooseFolder()}>Folder on this computer</Button>
        <Button size="sm" variant="secondary" onClick={toServer}>Ametone server</Button>
        {/* Hidden for good: Settings › Library is always there (it survives updates, like every choice here). */}
        <Button size="icon-sm" variant="ghost" aria-label="Don't show again"
          onClick={() => { store.set(localStorage, HIDDEN); setHidden(true); }}>
          <X aria-hidden />
        </Button>
      </div>
    </div>
  );
}
