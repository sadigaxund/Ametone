import { useState } from "react";
import { create } from "zustand";
import { useQueryClient } from "@tanstack/react-query";
import { Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, FormField, Input, SegmentedControl, Switch } from "my-you-eye";
import { createShare, shareIsLocal, shareUrl, sharesKey, type ShareDuration, type ShareKind, type ShareLink } from "@/api";
import { toastError, toastInfo } from "@/app/toast";

export interface ShareTarget {
  kind: ShareKind;
  ref: string;
  title: string;
}

/** Which list or track the Share dialog is for; null: closed. */
export const useShareDialog = create<{ target: ShareTarget | null }>(() => ({ target: null }));
export const openShare = (target: ShareTarget) => useShareDialog.setState({ target });

export const DURATIONS = [
  { value: "once", label: "Once" }, { value: "15m", label: "15 min" }, { value: "1h", label: "1 h" },
  { value: "24h", label: "24 h" }, { value: "7d", label: "7 days" }, { value: "forever", label: "Forever" },
] as const satisfies readonly { value: ShareDuration; label: string }[];

export function worksFor(d: ShareDuration) {
  return d === "forever" ? "Works until you end it." : d === "once" ? "Works for one visit." : `Works for ${DURATIONS.find((x) => x.value === d)!.label} from now.`;
}

export async function copyLink(token: string) {
  try {
    await navigator.clipboard.writeText(shareUrl(token));
    toastInfo("Link copied");
  } catch {
    toastError("Could not copy; select the link instead.");
  }
}

/** Share a playlist, Favorites or a track (mock 4): how long, an optional ending, saving files, hearts. */
export function ShareDialog() {
  const qc = useQueryClient();
  const target = useShareDialog((s) => s.target);
  const [duration, setDuration] = useState<ShareDuration>("24h");
  const [slug, setSlug] = useState("");
  const [allowSave, setAllowSave] = useState(false);
  const [hearts, setHearts] = useState(true);
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<ShareLink | null>(null);
  const close = () => {
    useShareDialog.setState({ target: null });
    setMade(null);
    setSlug("");
  };

  async function make() {
    if (!target) return;
    setBusy(true);
    try {
      const s = await createShare({ ...target, duration, slug: slug.trim() || undefined, allow_save: allowSave, show_hearts: hearts });
      setMade(s);
      void qc.invalidateQueries({ queryKey: sharesKey });
    } catch (e) {
      toastError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={!!target} onOpenChange={(o) => !o && close()}>
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>Share “{target?.title}”</DialogTitle>
          <DialogDescription>Anyone with the link can listen, without an account.</DialogDescription>
        </DialogHeader>
        {made ? (
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <Input readOnly value={shareUrl(made.token)} aria-label="Link" onFocus={(e) => e.currentTarget.select()} />
              <Button variant="primary" onClick={() => void copyLink(made.token)}>Copy</Button>
            </div>
            <p className="m-0 text-sm text-muted">
              {worksFor(made.duration)}
              {shareIsLocal() && " This address only works inside your network: set a Public Address in Settings › Sharing."}
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <FormField label="Link Works For" hint="When it ends, anyone mid-song still hears that song out.">
              <SegmentedControl<ShareDuration> size="sm" fullWidth aria-label="Link works for" options={DURATIONS} value={duration} onValueChange={setDuration} />
            </FormField>
            <FormField label="Link Ending" hint="Leave empty for a random one.">
              <div className="flex items-center gap-1 text-sm text-muted">
                <span className="whitespace-nowrap">/share/</span>
                <Input value={slug} placeholder="late-night" aria-label="Link ending" onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))} />
              </div>
            </FormField>
            <label className="flex items-start justify-between gap-4 text-sm">
              <span className="flex flex-col"><span className="font-medium">Let Listeners Save Files</span><span className="text-muted">Off keeps it to listening. Sharing files is the legally risky part.</span></span>
              <Switch size="sm" checked={allowSave} onCheckedChange={setAllowSave} aria-label="Let listeners save files" />
            </label>
            <label className="flex items-start justify-between gap-4 text-sm">
              <span className="flex flex-col"><span className="font-medium">Show Hearts</span><span className="text-muted">Listeners can heart tracks; you see the count.</span></span>
              <Switch size="sm" checked={hearts} onCheckedChange={setHearts} aria-label="Show hearts" />
            </label>
          </div>
        )}
        <DialogFooter>
          {made ? <Button onClick={close}>Done</Button> : (
            <>
              <Button variant="ghost" onClick={close}>Cancel</Button>
              <Button variant="primary" loading={busy} onClick={() => void make()}>Create Link</Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
