import { useRef, useState } from "react";
import { ImagePlus, Move, Trash2 } from "lucide-react";
import { Button, SegmentedControl, SettingsRow, Slider } from "my-you-eye";
import { toastFail } from "@/app/toastFail";
import { removeDeviceImage, setDeviceImage, useImageInfo } from "@/features/backdrop/deviceImage";
import { setImagePrefs, useBackdrop, type ImageFit, type Readability } from "@/features/backdrop/prefs";
import { minDim, useReadFloor } from "@/features/backdrop/readability";
import { AdjustImage } from "./AdjustImage";
import { Desc } from "./Desc";
import { InfoLabel } from "./InfoLabel";

const FIT_OPTIONS = [{ value: "fill", label: "Fill" }, { value: "fit", label: "Whole Image" }] as const satisfies readonly { value: ImageFit; label: string }[];
const READ_OPTIONS = [
  { value: "band", label: "Band" }, { value: "auto", label: "Soft Shade" }, { value: "both", label: "Both" }, { value: "off", label: "Off" },
] as const satisfies readonly { value: Readability; label: string }[];
const pct = (v: number) => `${Math.round(v * 100)}%`;

const FIT_INFO = "• Fill: covers the whole screen. Adjust picks which part you see.\n• Whole Image: shows all of the picture.";
const READ_INFO =
  "Darkens the picture behind text so it is easier to read.\n• Band: the middle of the screen.\n• Soft Shade: around the content, fading out slowly.\n• Both: the two together.";

/** Settings › Display, when Your Image is the background. */
export function ImageRows() {
  const p = useBackdrop((s) => s.image);
  const data = useImageInfo();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [adjusting, setAdjusting] = useState(false);
  const choose = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      await setDeviceImage(file);
    } catch (e) {
      toastFail("Could not use that picture", "Background image failed", e);
    } finally {
      setBusy(false);
    }
  };
  const floor = minDim(data.brightness);
  // Auto only: the least Darkness this picture needs (the image layer measures it).
  const readFloor = useReadFloor((s) => (p.readability === "auto" || p.readability === "both" ? s.floor : 0));
  return (
    <>
      <SettingsRow controlSize="wide" label="Image" description={<Desc>Kept on this device.</Desc>}>
        {/* Two equal halves the width of the controls below. */}
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" size="sm" className={data.has ? "w-full" : "col-span-2 w-full"} loading={busy} onClick={() => input.current?.click()}><ImagePlus aria-hidden /> {data.has ? "Change" : "Choose Image"}</Button>
          {data.has && (
            <Button variant="secondary" size="sm" className="w-full" onClick={() => void removeDeviceImage()}><Trash2 aria-hidden /> Remove</Button>
          )}
          <input ref={input} type="file" accept="image/*" hidden onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ""; }} />
        </div>
      </SettingsRow>
      {data.has && (
        <>
          <SettingsRow label={<InfoLabel info={FIT_INFO}>Fit</InfoLabel>} description={<Desc>How it covers the screen.</Desc>}>
            <SegmentedControl<ImageFit> fullWidth size="sm" aria-label="Fit" options={FIT_OPTIONS} value={p.fit} onValueChange={(fit) => setImagePrefs({ fit })} />
          </SettingsRow>
          {p.fit === "fill" && (
            <SettingsRow controlSize="wide" label="Position" description={<Desc>{p.zoom > 1.01 || p.zoom < 0.99 ? `Zoomed ${p.zoom > 1 ? p.zoom.toFixed(1) : p.zoom.toFixed(2)}×.` : "The part of the image in view."}</Desc>}>
              <Button variant="secondary" size="sm" className="w-full" onClick={() => setAdjusting(true)}><Move aria-hidden /> Adjust…</Button>
            </SettingsRow>
          )}
          {adjusting && <AdjustImage info={data} onClose={() => setAdjusting(false)} />}
          <SettingsRow controlSize="wide" label="Blur" description={<Desc>Softens the picture.</Desc>}>
            <Slider size="sm" aria-label="Blur" min={0} max={40} step={2} value={p.blur} onValueCommit={(blur) => setImagePrefs({ blur })} />
          </SettingsRow>
          <SettingsRow controlSize="wide" label={<InfoLabel info="Makes the picture darker. A very light picture always stays a little dark, so rain can be seen on it.">Dim</InfoLabel>} description={<Desc>{floor > 0 ? `At least ${pct(floor)} for this picture.` : "Darkens the whole picture."}</Desc>}>
            <Slider size="sm" aria-label="Dim" min={0} max={0.9} step={0.05} value={Math.max(p.dim, floor)} formatValue={pct} onValueChange={(dim) => setImagePrefs({ dim: Math.max(dim, floor) })} />
          </SettingsRow>
          <SettingsRow label={<InfoLabel info={READ_INFO}>Readability</InfoLabel>} description={<Desc>Dark behind the content.</Desc>}>
            <SegmentedControl<Readability> fullWidth size="sm" aria-label="Readability" options={READ_OPTIONS} value={p.readability} onValueChange={(readability) => setImagePrefs({ readability })} />
          </SettingsRow>
          {p.readability !== "off" && (
            <SettingsRow controlSize="wide" label={<InfoLabel info="How dark it gets behind text. The line below says when your picture needs more.">Darkness</InfoLabel>}
              description={<Desc>{readFloor > p.bandDark + 0.001 ? `Grey text needs ${pct(readFloor)} on this picture.` : "At its darkest."}</Desc>}>
              <Slider size="sm" aria-label="Darkness" min={0.2} max={1} step={0.05} value={p.bandDark} formatValue={pct} onValueChange={(bandDark) => setImagePrefs({ bandDark })} />
            </SettingsRow>
          )}
          {(p.readability === "band" || p.readability === "both") && (
            <>
              <SettingsRow controlSize="wide" label="Fade Starts" description={<Desc>From the centre towards the edges.</Desc>}>
                <Slider size="sm" aria-label="Fade starts" min={0.1} max={1} step={0.05} value={p.bandStart} formatValue={pct} onValueChange={(bandStart) => setImagePrefs({ bandStart })} />
              </SettingsRow>
              <SettingsRow controlSize="wide" label="Fade" description={<Desc>Straight to soft.</Desc>}>
                <Slider size="sm" aria-label="Fade" min={0} max={1} step={0.05} value={p.bandEase} formatValue={pct} onValueChange={(bandEase) => setImagePrefs({ bandEase })} />
              </SettingsRow>
              <SettingsRow controlSize="wide" label="Corners" description={<Desc>A straight band to an oval.</Desc>}>
                <Slider size="sm" aria-label="Corners" min={0} max={1} step={0.05} value={p.bandRound} formatValue={pct} onValueChange={(bandRound) => setImagePrefs({ bandRound })} />
              </SettingsRow>
            </>
          )}
        </>
      )}
    </>
  );
}
