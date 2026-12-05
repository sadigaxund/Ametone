import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Check, ChevronRight, Copy, Info } from "lucide-react";
import { Button, SegmentedControl, Slider, Switch, Tooltip } from "my-you-eye";
import { editShare, putShareBackground, type ShareBg, type ShareDisplay, type ShareLook } from "@/api";
import { rainLevel } from "@/app/rain";
import { OptionSelect } from "@/features/download/effects/OptionSelect";
import { deviceImageFile } from "@/features/backdrop/deviceImage";
import { useBackdrop } from "@/features/backdrop/prefs";
import { accentColour, RAIN_BLUE_HUE } from "@/features/backdrop/accent";
import { SharePreview } from "./SharePreview";

const LOOK_OPTIONS: { value: ShareLook; label: string }[] = [
  { value: "fog", label: "Fog" }, { value: "aurora", label: "Aurora" }, { value: "motes", label: "Motes" },
  { value: "waves", label: "Waves" }, { value: "image", label: "Picture" }, { value: "none", label: "None" },
];
const MOVING: ShareLook[] = ["fog", "aurora", "motes", "waves"];
const DEFAULTS = { fog: "mist", colours: "rain", react: "gently", rain: "steady", ripples: true, accent: "image", accentHue: 300, blur: 0, dim: 0.2 } as const;
const SETTING_KEYS = ["fog", "colours", "react", "rain", "ripples", "accent", "accentHue", "fit", "focusX", "focusY", "zoom", "blur", "dim", "readability", "bandStart", "bandEase", "bandRound", "bandDark"] as const;
const opts = <T extends string>(...p: [T, string][]) => p.map(([value, label]) => ({ value, label }));

/** The dialogs' choice: the look and its settings, and the picture (undefined = as it is, null = remove, a File = new). */
export interface BgDraft {
  look: ShareLook;
  settings: ShareDisplay;
  picture?: File | null;
}

export const bgDraft = (bg?: ShareBg): BgDraft => ({
  look: bg?.look ?? "fog",
  settings: bg
    ? (Object.fromEntries(SETTING_KEYS.filter((k) => bg[k] !== undefined).map((k) => [k, bg[k]])) as ShareDisplay)
    : ownAccent(),
});

/** A new link starts with your own custom accent, if you use one, so the dialog opens in the colour you're in. */
function ownAccent(): ShareDisplay {
  const d = useBackdrop.getState();
  return d.accent === "custom" ? { accent: "custom", accentHue: d.accentHue } : {};
}

const toBase64 = (f: File) =>
  new Promise<string>((ok, fail) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(",")[1] ?? "");
    r.onerror = () => fail(r.error);
    r.readAsDataURL(f);
  });

/** Store a draft on a link (after Create Link, or Save in Edit). */
export async function saveShareBackground(token: string, d: BgDraft, was?: ShareBg) {
  const before = bgDraft(was);
  if (!was || d.look !== before.look || JSON.stringify(d.settings) !== JSON.stringify(before.settings)) {
    await editShare(token, { bg: { look: d.look, settings: d.settings } });
  }
  if (d.picture !== undefined) await putShareBackground(token, d.picture ? await toBase64(d.picture) : null);
}

/**
 * Share dialog and Edit: what guests see behind the list (owner, 2026-12-05, display mock section 1). A line that opens
 * (closed: a summary), then a large preview, the look beside Copy My Display (your current Display, picture included,
 * into every row; each row stays changeable), and the look's settings with their labels above them.
 */
export function ShareBackground({ value, onChange, pictureUrl }: { value: BgDraft; onChange: (d: BgDraft) => void; pictureUrl?: string | null }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const local = useMemo(() => (value.picture ? URL.createObjectURL(value.picture) : ""), [value.picture]);
  useEffect(() => () => { if (local) URL.revokeObjectURL(local); }, [local]);
  const picture = value.picture === undefined ? pictureUrl ?? "" : local;
  const s = { ...DEFAULTS, ...value.settings };
  const set = (patch: ShareDisplay) => onChange({ ...value, settings: { ...value.settings, ...patch } });
  const moving = MOVING.includes(value.look), pic = value.look === "image";
  // The dialog itself takes the link's accent while it is open (owner, 2026-12-05: the Hue slider shows its colour on
  // the dialog's own controls). From Image keeps the app's: its hue comes from the picture on the guest's page.
  const root = useRef<HTMLDivElement>(null);
  // Only while Display is open: a closed section changes nothing on screen (owner, 2026-12-05: no flash of another colour).
  const linkAccent = !open ? null : s.accent === "custom" ? accentColour(s.accentHue) : s.accent === "rain" || !pic ? accentColour(RAIN_BLUE_HUE) : null;
  useEffect(() => {
    const dialog = root.current?.closest<HTMLElement>("[role=dialog]");
    if (!dialog) return;
    const vars = ["--color-primary", "--color-ring"];
    if (linkAccent) vars.forEach((v) => dialog.style.setProperty(v, linkAccent));
    else vars.forEach((v) => dialog.style.removeProperty(v));
    return () => vars.forEach((v) => dialog.style.removeProperty(v));
  }, [linkAccent]);

  const copy = async () => {
    const d = useBackdrop.getState();
    const im = d.image;
    const settings: ShareDisplay = {
      fog: d.fog, colours: d.colours, react: d.react, rain: rainLevel(), ripples: d.ripples, accent: d.accent, accentHue: d.accentHue,
      fit: im.fit, focusX: im.focusX, focusY: im.focusY, zoom: im.zoom, blur: im.blur, dim: im.dim, readability: im.readability,
      bandStart: im.bandStart, bandEase: im.bandEase, bandRound: im.bandRound, bandDark: im.bandDark,
    };
    const own = d.look === "image" ? await deviceImageFile() : null;
    onChange({ look: d.look, settings, picture: own ?? value.picture });
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };
  const summary = [
    LOOK_OPTIONS.find((o) => o.value === value.look)?.label,
    moving && { off: "Still", gently: "Gently", bands: "Bands" }[s.react],
    { off: "No Rain", drizzle: "Drizzle", steady: "Steady Rain" }[s.rain],
    { rain: "Rain Blue", image: pic ? "From Image" : "Rain Blue", custom: "Custom Accent" }[s.accent],
  ].filter(Boolean).join(" · ");

  return (
    <div ref={root} className="flex flex-col gap-3.5 border-t border-border pt-3.5">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-w-0 cursor-pointer items-center gap-2 text-left text-sm">
        <ChevronRight aria-hidden className={`size-4 shrink-0 text-muted transition-transform ${open ? "rotate-90" : ""}`} />
        <span className="shrink-0">Display</span>
        {!open && <span className="ml-auto min-w-0 truncate text-sm text-muted">{summary}</span>}
      </button>
      {open && (
        <>
          <SharePreview look={value.look} s={s} picture={picture} accent={accentColour(s.accent === "custom" ? s.accentHue : RAIN_BLUE_HUE)} onPick={() => file.current?.click()} onRemove={() => onChange({ ...value, picture: null })} />
          <input ref={file} type="file" accept="image/*" className="hidden" aria-label="Background picture" onChange={(e) => { const f = e.target.files?.[0]; if (f) onChange({ ...value, picture: f }); e.target.value = ""; }} />
          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
            <OptionSelect label="Background" className="w-full" options={LOOK_OPTIONS} value={value.look} onChange={(look) => onChange({ ...value, look: look as ShareLook })} />
            <Button variant="secondary" size="sm" className="min-w-40" onClick={() => void copy()}>
              {copied ? <><Check aria-hidden /> Copied</> : <><Copy aria-hidden /> Copy My Display</>}
            </Button>
          </div>
          {value.look === "fog" && (
            <Stacked label="Fog Style"><SegmentedControl fullWidth size="sm" aria-label="Fog style" options={opts<NonNullable<ShareDisplay["fog"]>>(["still", "Still"], ["glow", "Glow"], ["mist", "Mist"])} value={s.fog} onValueChange={(fog) => set({ fog })} /></Stacked>
          )}
          {moving && (
            <Stacked label="Reacts To Music"><SegmentedControl fullWidth size="sm" aria-label="Reacts to music" options={opts<NonNullable<ShareDisplay["react"]>>(["off", "Off"], ["gently", "Gently"], ["bands", "Bands"])} value={s.react} onValueChange={(react) => set({ react })} /></Stacked>
          )}
          {moving && (
            <Stacked label="Colours"><SegmentedControl fullWidth size="sm" aria-label="Colours" options={opts<NonNullable<ShareDisplay["colours"]>>(["rain", "Rain Blue"], ["cover", "From the Cover"])} value={s.colours} onValueChange={(colours) => set({ colours })} /></Stacked>
          )}
          {/* Ripples beside the rain they belong to (owner, 2026-12-05): a toggle at the row's end, off with no rain. */}
          <Stacked label="Rain">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
              <SegmentedControl fullWidth size="sm" aria-label="Rain" options={opts<NonNullable<ShareDisplay["rain"]>>(["off", "Off"], ["drizzle", "Drizzle"], ["steady", "Steady"])} value={s.rain} onValueChange={(rain) => set({ rain })} />
              <label className={`flex h-8 cursor-pointer items-center gap-2.5 rounded-ui border border-border px-3 text-sm ${s.rain === "off" ? "opacity-50" : ""}`}>
                Ripples
                <Switch size="sm" aria-label="Ripples" checked={s.ripples && s.rain !== "off"} disabled={s.rain === "off"} onCheckedChange={(ripples) => set({ ripples })} />
              </label>
            </div>
          </Stacked>
          {pic && <Stacked label="Blur"><Slider size="sm" aria-label="Blur" min={0} max={40} step={2} value={s.blur} onValueChange={(blur) => set({ blur })} /></Stacked>}
          {pic && <Stacked label="Dim"><Slider size="sm" aria-label="Dim" min={0} max={0.9} step={0.05} value={s.dim} formatValue={(v) => `${Math.round(v * 100)}%`} onValueChange={(dim) => set({ dim })} /></Stacked>}
          <Stacked label="Accent">
            <SegmentedControl fullWidth size="sm" aria-label="Accent" value={pic || s.accent !== "image" ? s.accent : "rain"} onValueChange={(accent) => set({ accent })}
              options={pic ? opts<"rain" | "image" | "custom">(["rain", "Rain Blue"], ["image", "From Image"], ["custom", "Custom"]) : opts<"rain" | "image" | "custom">(["rain", "Rain Blue"], ["custom", "Custom"])} />
          </Stacked>
          {s.accent === "custom" && (
            <Stacked label="Hue" reveal>
              <Slider size="sm" aria-label="Accent hue" min={0} max={359} step={1} value={s.accentHue} formatValue={(v) => `${Math.round(v)}°`} onValueChange={(accentHue) => set({ accentHue })} />
            </Stacked>
          )}
        </>
      )}
    </div>
  );
}

/** A label above its control (the dialog's Display rows, at every width). */
function Stacked({ label, children, reveal }: { label: string; children: ReactNode; reveal?: boolean }) {
  // `reveal`: a row that appears below the fold on a choice (Hue after Custom) scrolls itself into view.
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!reveal) return;
    // After the row has its full height (two frames), so the scroll is measured to its real bottom edge.
    let id = requestAnimationFrame(() => { id = requestAnimationFrame(() => ref.current?.scrollIntoView({ block: "end", behavior: "smooth" })); });
    return () => cancelAnimationFrame(id);
  }, [reveal]);
  return (
    <div ref={ref} className="flex min-w-0 scroll-mb-3 flex-col gap-1.5">
      <span className="text-sm">{label}</span>
      {children}
    </div>
  );
}

/** A switch line of the dialogs (S1): a label with an (i) hint, the control at the end. */
export function HintLine({ label, hint, children }: { label: string; hint: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 text-sm">
      <span className="flex items-center gap-1.5">
        {label}
        <Tooltip content={hint}>
          <span tabIndex={0} role="img" aria-label={hint} className="inline-flex text-muted"><Info aria-hidden className="size-3.5" /></span>
        </Tooltip>
      </span>
      {children}
    </div>
  );
}
