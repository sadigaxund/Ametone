import { SegmentedControl, SettingsRow, Slider } from "my-you-eye";
import { canBend, setSurface, useSurface, type Surface } from "@/features/surface/prefs";
import { Desc } from "./Desc";
import { InfoLabel } from "./InfoLabel";

const INFO =
  "How the bars, menus, buttons and the player look.\n• Solid: plain.\n• Frosted: blurs what is behind.\n• Clear: thick glass that bends what is behind. Only on computers, in Chrome or the desktop app.\n• Tinted: glass in the Colour chosen above, and the page takes a little of it.";
const OPTIONS = [
  { value: "solid", label: "Solid" }, { value: "frosted", label: "Frosted" },
  { value: "clear", label: "Clear", disabled: !canBend }, { value: "tint", label: "Tinted" },
] satisfies { value: Surface; label: string; disabled?: boolean }[];

/** Settings › Display › Surfaces: Solid, Frosted, Clear or Tinted, and how dark the glass is. */
export function SurfaceRows() {
  const { surface, dark } = useSurface();
  return (
    <>
      <SettingsRow label={<InfoLabel info={INFO}>Surfaces</InfoLabel>} description={<Desc>How bars, menus and buttons look.</Desc>}>
        <SegmentedControl<Surface> fullWidth size="sm" aria-label="Surfaces" options={OPTIONS} value={surface} onValueChange={(s) => setSurface({ surface: s })} />
      </SettingsRow>
      {surface !== "solid" && (
        <SettingsRow label="Glass Darkness" description={<Desc>It is always dark enough to read.</Desc>}>
          <Slider size="sm" snap="release" aria-label="Glass darkness" min={0} max={1} step={0.05} value={dark} formatValue={(v) => `${Math.round(v * 100)}%`} onValueChange={(d) => setSurface({ dark: d })} />
        </SettingsRow>
      )}
    </>
  );
}
