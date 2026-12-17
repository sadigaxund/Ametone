import { useState } from "react";
import { create } from "zustand";
import { Button, Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, Input } from "my-you-eye";
import { toastFail } from "@/app/toastFail";

const usePrompt = create<{ title: string; onCreate: ((name: string) => Promise<unknown>) | null }>(() => ({ title: "", onCreate: null }));

/** New Playlist from a track's Add To on a computer: a name, then the playlist is made with the track in it. */
export const askNewPlaylist = (title: string, onCreate: (name: string) => Promise<unknown>) => usePrompt.setState({ title, onCreate });

export function NewPlaylistName() {
  const { title, onCreate } = usePrompt();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const close = () => {
    usePrompt.setState({ onCreate: null });
    setName("");
  };
  const create = async () => {
    if (!onCreate || !name.trim()) return;
    setBusy(true);
    try {
      await onCreate(name.trim());
      close();
    } catch (e) {
      toastFail("Could not make the playlist", "New playlist failed", e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={!!onCreate} onOpenChange={(o) => !o && close()}>
      <DialogContent size="sm" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <form id="new-playlist-name" onSubmit={(e) => { e.preventDefault(); void create(); }}>
          <Input autoFocus aria-label="New playlist name" placeholder="Playlist name" value={name} onChange={(e) => setName(e.target.value)} />
        </form>
        <DialogFooter>
          <Button type="button" variant="secondary" size="sm" onClick={close}>Cancel</Button>
          <Button type="submit" form="new-playlist-name" size="sm" loading={busy} disabled={!name.trim()}>Create</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
