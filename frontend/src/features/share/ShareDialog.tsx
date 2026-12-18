import { useMediaQuery } from "@/util/useMediaQuery";
import { ShareBackground, bgDraft, saveShareBackground, type BgDraft } from "./ShareBackground";
import { InfoTip } from "@/features/settings/InfoLabel";
import { useState } from "react";
import { create } from "zustand";
import { useQueryClient } from "@tanstack/react-query";
import { Button, Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, Input, SegmentedControl, Switch } from "my-you-eye";
import { createShare, shareBase, shareIsLocal, shareUrl, sharesKey, type ShareDuration, type ShareKind, type ShareLink } from "@/api";
import { toastFail } from "@/app/toastFail";
import { canShareLink, copyLink, shareLink } from "./sendLink";
import { useShareFollow } from "./available";
import { BackTitle } from "@/features/library/AddTracksDialog";
import { followText, followsAList } from "./follow";

export { copyLink };

export interface ShareTarget {
  kind: ShareKind;
  ref: string;
  title: string;
  /** A Browse group's tracks as the page shows them, or tracks picked one by one. */
  trackIds?: string[];
}

/** Which list or track the Share dialog is for; null: closed. `back`: it was opened from New Shared List. */
export const useShareDialog = create<{ target: ShareTarget | null; back?: () => void }>(() => ({ target: null }));
export const openShare = (target: ShareTarget, back?: () => void) => useShareDialog.setState({ target, back });

export const DURATIONS = [
  { value: "once", label: "Once" }, { value: "15m", label: "15 min" }, { value: "1h", label: "1 h" },
  { value: "24h", label: "24 h" }, { value: "7d", label: "7 days" }, { value: "forever", label: "Forever" },
] as const satisfies readonly { value: ShareDuration; label: string }[];

/** Phone labels: room for whole words in two rows. */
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

/** Share a list or a track: how long, an optional ending, Keep Up to Date, saving files, hearts, the display. */
export function ShareDialog() {
  const qc = useQueryClient();
  const { target, back } = useShareDialog();
  // Tracks picked one by one have no name of their own yet.
  const [name, setName] = useState<string | null>(null);
  const [follow, setFollow] = useState(false);
  const canFollow = useShareFollow() && !!target && followsAList(target.kind);
  const picked = target?.kind === "tracks";
  const title = picked ? name ?? target.title : target?.title ?? "";
  const [duration, setDuration] = useState<ShareDuration>("24h");
  const [slug, setSlug] = useState("");
  const [allowSave, setAllowSave] = useState(false);
  const [hearts, setHearts] = useState(true);
  const [bg, setBg] = useState<BgDraft>(() => bgDraft());
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<ShareLink | null>(null);
  const close = () => {
    useShareDialog.setState({ target: null, back: undefined });
    setName(null);
    setFollow(false);
    setMade(null);
    setSlug("");
    setBg(bgDraft());
  };

  async function make() {
    if (!target) return;
    setBusy(true);
    try {
      const { trackIds, ...what } = target;
      const s = await createShare({ ...what, title: title.trim(), track_ids: trackIds, ...(canFollow && follow ? { follow } : {}), duration, slug: slug.trim() || undefined, allow_save: allowSave, show_hearts: hearts });
      await saveShareBackground(s.token, bg, s.bg);
      setMade(s);
      void qc.invalidateQueries({ queryKey: sharesKey });
    } catch (e) {
      toastFail("Could not make the link", "Create share failed", e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={!!target} onOpenChange={(o) => !o && close()}>
      <DialogContent
        size="lg"
        // The first focus goes to the picked duration; by itself it lands on "Once", which looks picked too. Upstream: sadigaxund/my-you-eye#206
        onOpenAutoFocus={(e) => {
          const on = picked ? null : (e.currentTarget as HTMLElement).querySelector<HTMLInputElement>("input[type=radio]:checked");
          if (!on) return;
          e.preventDefault();
          on.focus();
        }}
      >
        <DialogHeader>
          <BackTitle onBack={back && !made ? () => { close(); back(); } : undefined}>Share “{title}”</BackTitle>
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
          <DialogBody className="flex flex-col gap-4">
            {picked && <Input label="Name" value={title} onChange={(e) => setName(e.target.value)} />}
            <DurationChooser value={duration} onChange={setDuration} />
            <Input
              aria-label="Link ending (empty: random)"
              leading={<span aria-hidden className="whitespace-nowrap text-sm text-muted">{shareBase().replace(/^https?:\/\//, "")}/share/</span>}
              placeholder="random"
              value={slug}
              onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
            />
            {canFollow && <SwitchLine label="Keep Up to Date" hint={followText(target)} checked={follow} onChange={setFollow} />}
            <SwitchLine label="Allow Download" hint="People with the link can save the files, not only listen." checked={allowSave} onChange={setAllowSave} />
            <SwitchLine label="Show Hearts" hint="People with the link can heart tracks, and you see how many did." checked={hearts} onChange={setHearts} />
            <ShareBackground value={bg} onChange={setBg} />
          </DialogBody>
        )}
        <DialogFooter>
          {made ? <Button onClick={close}>Done</Button> : (
            <>
              <Button variant="ghost" onClick={close}>Cancel</Button>
              <Button variant="primary" loading={busy} disabled={!title.trim()} onClick={() => void make()}>Create Link</Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** A switch with its label and an (i) hint (no help text in view). */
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
