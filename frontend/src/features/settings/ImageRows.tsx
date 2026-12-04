import { useRef, useState } from "react";
import { ImagePlus, Trash2 } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button, SegmentedControl, SettingsRow, Slider } from "my-you-eye";
import { deleteBackground, putBackground } from "@/api/background";
import { isPhoneLibrary } from "@/api/server";
import { toastError } from "@/app/toast";
import { useBackgroundInfo } from "@/features/backdrop/ImageLayer";
import { setImagePrefs, useBackdrop, type ImageFit, type Readability } from "@/features/backdrop/prefs";
import { minDim } from "@/features/backdrop/readability";
import { Desc } from "./Desc";
import { InfoLabel } from "./InfoLabel";

const FIT_OPTIONS = [{ value: "fill", label: "Fill" }, { value: "fit", label: "Fit" }, { value: "centre", label: "Centre" }] as const satisfies readonly { value: ImageFit; label: string }[];
const READ_OPTIONS = [
  { value: "band", label: "Band" }, { value: "auto", label: "Auto" }, { value: "both", label: "Both" }, { value: "off", label: "Off" },
] as const satisfies readonly { value: Readability; label: string }[];
const SCHEME_OPTIONS = [{ value: "rain", label: "Rain Blue" }, { value: "image", label: "From the Image" }] as const;
const pct = (v: number) => `${Math.round(v * 100)}%`;

/** A picture as a JPEG of at most 3840 px on its long side, base64 (big photos travel small). */
async function shrink(file: File): Promise<string> {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, 3840 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext("2d")?.drawImage(bmp, 0, 0, c.width, c.height);
  const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", 0.9));
  if (!blob) throw new Error("Could not read that image.");
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/** Settings › Display, when Your Image is the background (docs/plan.md phase 11). */
export function ImageRows() {
  const p = useBackdrop((s) => s.image);
  const { data } = useBackgroundInfo();
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  if (isPhoneLibrary()) {
    return <SettingsRow label="Image" controlWidth="auto" description={<Desc>Your image is kept on an Ametone server: connect one in Settings › Library.</Desc>}><span /></SettingsRow>;
  }
  const choose = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      qc.setQueryData(["background"], await putBackground(await shrink(file)));
    } catch (e) {
      toastError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const floor = minDim(data?.brightness);
  return (
    <>
      <SettingsRow label="Image" controlWidth="auto" description={<Desc>Kept with your account on the server.</Desc>}>
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" loading={busy} onClick={() => input.current?.click()}><ImagePlus aria-hidden /> {data?.has ? "Change" : "Choose Image"}</Button>
          {data?.has && (
            <Button variant="ghost" size="icon-sm" aria-label="Remove image" onClick={() => void deleteBackground().then((r) => qc.setQueryData(["background"], { ...data, ...r }))}><Trash2 aria-hidden /></Button>
          )}
          <input ref={input} type="file" accept="image/*" hidden onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ""; }} />
        </div>
      </SettingsRow>
      {data?.has && (
        <>
          <SettingsRow label={<InfoLabel info="Fill covers the screen and keeps the focus point in view; Fit shows all of it; Centre shows it at its own size.">Fit</InfoLabel>} controlWidth="auto" description={<Desc>How it covers the screen.</Desc>}>
            <SegmentedControl<ImageFit> size="sm" aria-label="Fit" options={FIT_OPTIONS} value={p.fit} onValueChange={(fit) => setImagePrefs({ fit })} />
          </SettingsRow>
          {p.fit === "fill" && (
            <>
              <SettingsRow label="Focus Across" description={<Desc>The part kept in view, left to right.</Desc>}>
                <Slider size="sm" aria-label="Focus across" min={0} max={100} step={1} value={p.focusX} onValueChange={(focusX) => setImagePrefs({ focusX })} />
              </SettingsRow>
              <SettingsRow label="Focus Down" description={<Desc>Top to bottom.</Desc>}>
                <Slider size="sm" aria-label="Focus down" min={0} max={100} step={1} value={p.focusY} onValueChange={(focusY) => setImagePrefs({ focusY })} />
              </SettingsRow>
            </>
          )}
          <SettingsRow label={<InfoLabel info="Made once on the server for each strength, so it costs nothing while you use the app.">Blur</InfoLabel>} description={<Desc>Softens the picture.</Desc>}>
            <Slider size="sm" aria-label="Blur" min={0} max={40} step={2} value={p.blur} onValueCommit={(blur) => setImagePrefs({ blur })} />
          </SettingsRow>
          <SettingsRow label={<InfoLabel info="A light picture is never dimmed less than it needs for rain and ripples to show on it.">Dim</InfoLabel>} description={<Desc>{floor > 0 ? `At least ${pct(floor)} for this picture.` : "Darkens the whole picture."}</Desc>}>
            <Slider size="sm" aria-label="Dim" min={0} max={0.9} step={0.05} value={Math.max(p.dim, floor)} formatValue={pct} onValueChange={(dim) => setImagePrefs({ dim: Math.max(dim, floor) })} />
          </SettingsRow>
          <SettingsRow label={<InfoLabel info="Band: dark behind the middle of the screen, the picture vivid at the sides. Auto: dark only behind the cards. Both: the two together.">Readability</InfoLabel>} controlWidth="auto" description={<Desc>Dark behind the content.</Desc>}>
            <SegmentedControl<Readability> size="sm" aria-label="Readability" options={READ_OPTIONS} value={p.readability} onValueChange={(readability) => setImagePrefs({ readability })} />
          </SettingsRow>
          {p.readability !== "off" && (
            <SettingsRow label="Darkness" description={<Desc>At its darkest.</Desc>}>
              <Slider size="sm" aria-label="Darkness" min={0.2} max={1} step={0.05} value={p.bandDark} formatValue={pct} onValueChange={(bandDark) => setImagePrefs({ bandDark })} />
            </SettingsRow>
          )}
          {(p.readability === "band" || p.readability === "both") && (
            <>
              <SettingsRow label="Fade Starts" description={<Desc>From the centre towards the edges.</Desc>}>
                <Slider size="sm" aria-label="Fade starts" min={0.1} max={1} step={0.05} value={p.bandStart} formatValue={pct} onValueChange={(bandStart) => setImagePrefs({ bandStart })} />
              </SettingsRow>
              <SettingsRow label="Fade" description={<Desc>Straight to soft.</Desc>}>
                <Slider size="sm" aria-label="Fade" min={0} max={1} step={0.05} value={p.bandEase} formatValue={pct} onValueChange={(bandEase) => setImagePrefs({ bandEase })} />
              </SettingsRow>
              <SettingsRow label="Corners" description={<Desc>A straight band to an oval.</Desc>}>
                <Slider size="sm" aria-label="Corners" min={0} max={1} step={0.05} value={p.bandRound} formatValue={pct} onValueChange={(bandRound) => setImagePrefs({ bandRound })} />
              </SettingsRow>
            </>
          )}
          <SettingsRow label={<InfoLabel info="From the Image takes its main hue; lightness stays ours, so text on the accent always reads. A colourless picture keeps Rain Blue.">Accent</InfoLabel>} controlWidth="auto" description={<Desc>The app&apos;s highlight colour.</Desc>}>
            <SegmentedControl<"rain" | "image"> size="sm" aria-label="Accent" options={SCHEME_OPTIONS} value={p.scheme} onValueChange={(scheme) => setImagePrefs({ scheme })} />
          </SettingsRow>
        </>
      )}
    </>
  );
}
