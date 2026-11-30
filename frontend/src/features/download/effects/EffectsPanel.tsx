import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, Tabs, TabsContent, TabsList, TabsTrigger } from "my-you-eye";
import { Sparkles } from "lucide-react";
import { FX_GROUPS, useEffects, type FxGroup } from "@/stores/downloadEffects";
import { useFxPresets } from "@/stores/fxPresets";
import { setOriginal } from "./fxActions";
import { LabeledSwitch } from "./LabeledSwitch";
import { LooksRow } from "./LooksRow";
import { PillsRow } from "./PillsRow";
import { GroupMark } from "./GroupMark";
import { EnhanceTab } from "./tabs/EnhanceTab";
import { OutputTab } from "./tabs/OutputTab";
import { SpaceTab } from "./tabs/SpaceTab";
import { SpeedTab } from "./tabs/SpeedTab";
import { ToneTab } from "./tabs/ToneTab";

const TITLES: Record<FxGroup, string> = { tone: "Tone", enhance: "Enhance", space: "Space", speed: "Speed", output: "Output" };
const BODY: Record<FxGroup, () => React.JSX.Element> = {
  tone: ToneTab, enhance: EnhanceTab, space: SpaceTab, speed: SpeedTab, output: OutputTab,
};

/** Layout A: looks, active-effect pills, then one tab per effect group. */
export function EffectsPanel() {
  const fx = useEffects();
  const [tab, setTab] = useState<FxGroup>("tone");
  const loadPresets = useFxPresets((s) => s.load);
  useEffect(loadPresets, [loadPresets]); // your EQ profiles and Looks
  return (
    <Card data-card="effects" className="flex min-w-0 flex-col">
      <CardHeader size="lg" className="flex flex-row items-center justify-between gap-3">
        <CardTitle className="flex items-center gap-2">
          <Sparkles aria-hidden className="size-4" />
          Audio effects
        </CardTitle>
        <LabeledSwitch label="Original" hint="Play without any effect (settings are kept)" checked={fx.original} onChange={setOriginal} />
      </CardHeader>
      <CardContent size="lg" className="@container flex min-w-0 flex-1 flex-col gap-3">
        <LooksRow />
        <PillsRow />
        <Tabs value={tab} onValueChange={(v) => setTab(v as FxGroup)}>
          {/* Mock T1: five equal tabs across the full width (each tab's wrapper grows equally; TabsList has no
              fullWidth, sadigaxund/my-you-eye#128); scrolling stays as the fallback for a very narrow card. */}
          <TabsList aria-label="Effect groups" scrollable className="w-full [&_[data-tab-wrapper]]:flex-1">
            {FX_GROUPS.map((g) => (
              <TabsTrigger key={g} value={g} className="w-full" trailing={<GroupMark group={g} name={TITLES[g]} />}>
                {TITLES[g]}
              </TabsTrigger>
            ))}
          </TabsList>
          {/* Every group is laid out in one grid cell, the others invisible, so the card keeps the height of the
              tallest group and nothing below jumps when you switch tabs. */}
          <div className="grid">
            {FX_GROUPS.map((g) => {
              const Body = BODY[g];
              return g === tab ? (
                <TabsContent key={g} value={g} className="col-start-1 row-start-1 mt-4"><Body /></TabsContent>
              ) : (
                <div key={g} aria-hidden inert className="invisible col-start-1 row-start-1 mt-4"><Body /></div>
              );
            })}
          </div>
        </Tabs>
      </CardContent>
    </Card>
  );
}
