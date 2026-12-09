import { useMediaQuery } from "@/util/useMediaQuery";
import { ShareBackground, bgDraft, saveShareBackground, type BgDraft } from "./ShareBackground";
import { InfoTip } from "@/features/settings/InfoLabel";
import { useState } from "react";
import { create } from "zustand";
import { useQueryClient } from "@tanstack/react-query";
import { Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, Input, SegmentedControl, Switch } from "my-you-eye";
import { createShare, shareBase, shareIsLocal, shareUrl, sharesKey, type ShareDuration, type ShareKind, type ShareLink } from "@/api";
import { toastError } from "@/app/toast";
import { canShareLink, copyLink, shareLink } from "./sendLink";

export { copyLink };

export interface ShareTarget {
  kind: ShareKind;
  ref: string;
  title: string;
  /** A Browse group's tracks (its grouping lives in the page), sent as the new list's tracks. */
  trackIds?: string[];
}

/** Which list or track the Share dialog is for; null: closed. */
export const useShareDialog = create<{ target: ShareTarget | null }>(() => ({ target: null }));
export const openShare = (target: ShareTarget) => useShareDialog.setState({ target });

export const DURATIONS = [
  { value: "once", label: "Once" }, { value: "15m", label: "15 min" }, { value: "1h", label: "1 h" },
  { value: "24h", label: "24 h" }, { value: "7d", label: "7 days" }, { value: "forever", label: "Forever" },
] as const satisfies readonly { value: ShareDuration; label: string }[];

/** Phone labels: room for whole words in two rows (mock D1, owner 2026-12-08). */
const PHONE_LABEL: Partial<Record<ShareDuration, string>> = { "1h": "1 hour", "24h": "24 hours" };

/** How long the link works: one row on a computer; on a phone two rows of three (one row cut its labels). */
function DurationChooser({ value, onChange }: { value: ShareDuration; onChange: (d: ShareDuration) => void }) {
  const phone = useMediaQuery("(max-width: 40rem)");
  if (!phone) return <SegmentedControl<ShareDuration> size="sm" fullWidth aria-label="How long the link works" options={DURATIONS} value={value} onValueChange={onChange} />;
  const opts = DURATIONS.map((d) => ({ value: d.value, label: PHONE_LABEL[d.value] ?? d.label }));
  const row = (part: typeof opts, n: number) => {
    const here = part.some((o) => o.value === value);
    return <SegmentedControl<ShareDuration> size="sm" fullWidth aria-label={`How long the link works (${n} of 2)`} options={part} value={here ? value : undefined} onValueChange={onChange} />;
  };
  return <div className="flex flex-col gap-2">{row(opts.slice(0, 3), 1)}{row(opts.slice(3), 2)}</div>;
}

export function worksFor(d: ShareDuration) {
  return d === "forever" ? "Works until you end it." : d === "once" ? "Works for the first person to play it." : `Works for ${DURATIONS.find((x) => x.value === d)!.label} from now.`;
}

/** Share a playlist, Favorites or a track (mock 4): how long, an optional ending, saving files, hearts. */
export function ShareDialog() {
  const qc = useQueryClient();
  const target = useShareDialog((s) => s.target);
  const [duration, setDuration] = useState<ShareDuration>("24h");
  const [slug, setSlug] = useState("");
  const [allowSave, setAllowSave] = useState(false);
  const [hearts, setHearts] = useState(true);
  const [bg, setBg] = useState<BgDraft>(() => bgDraft());
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<ShareLink | null>(null);
  const close = () => {
    useShareDialog.setState({ target: null });
    setMade(null);
    setSlug("");
    setBg(bgDraft());
  };

  async function make() {
    if (!target) return;
    setBusy(true);
    try {
      const { trackIds, ...what } = target;
      const s = await createShare({ ...what, track_ids: trackIds, duration, slug: slug.trim() || undefined, allow_save: allowSave, show_hearts: hearts });
      await saveShareBackground(s.token, bg, s.bg);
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
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>Share “{target?.title}”</DialogTitle>
          <DialogDescription className="sr-only">Anyone with the link can listen, without an account. When it ends, anyone mid-song hears that song out.</DialogDescription>
        </DialogHeader>
        {made ? (
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <Input readOnly value={shareUrl(made.token)} aria-label="Link" onFocus={(e) => e.currentTarget.select()} />
              <Button variant="primary" onClick={() => void copyLink(made.token)}>Copy</Button>
              {canShareLink() && <Button variant="secondary" onClick={() => void shareLink(made.token, made.title)}>Share</Button>}
            </div>
            <p className="m-0 text-sm text-muted">
              {worksFor(made.duration)}
              {shareIsLocal() && (/^https?:\/\/(127\.|localhost)/.test(shareBase())
                ? " This address only works on this computer: set a Public Address in Settings › Sharing (a tunnel to this app) to share it."
                : " This address only works inside your network: set a Public Address in Settings › Sharing.")}
            </p>
          </div>
        ) : (
          <div className="flex max-h-[calc(100dvh-12rem)] min-w-0 flex-col gap-4 overflow-y-auto -mx-1 px-1 py-1">
            {/* The dialog has no scrolling body (my-you-eye gap, .dev/port/my-you-eye-notes.md): the title and buttons stay, this scrolls. */}
            <DurationChooser value={duration} onChange={setDuration} />
            <Input
              aria-label="Link ending (empty: random)"
              leading={<span aria-hidden className="whitespace-nowrap text-sm text-muted">{shareBase().replace(/^https?:\/\//, "")}/share/</span>}
              placeholder="random"
              value={slug}
              onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
            />
            <SwitchLine label="Allow Download" hint="Off keeps it to listening; sharing files is the legally risky part." checked={allowSave} onChange={setAllowSave} />
            <SwitchLine label="Show Hearts" hint="Listeners can heart tracks; you see the count." checked={hearts} onChange={setHearts} />
            <ShareBackground value={bg} onChange={setBg} />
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

/** A switch with its label and an (i) hint (S1: no help text in view). */
export function SwitchLine({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <div className="flex items-center justify-between gap-4 text-sm">
      <span className="flex items-center gap-1.5">
        {label}
        <InfoTip info={hint} />
      </span>
      <Switch size="sm" checked={checked} onCheckedChange={onChange} aria-label={label} />
    </div>
  );
}
