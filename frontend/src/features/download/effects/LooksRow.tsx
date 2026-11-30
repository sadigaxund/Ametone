import { useState } from "react";
import { Plus, Settings2 } from "lucide-react";
import { Button, ScrollArea, Tooltip } from "my-you-eye";
import { useEffects } from "@/stores/downloadEffects";
import { useFxPresets } from "@/stores/fxPresets";
import { onEffectChange } from "../preview/controller";
import { captureLook, lookKeys, lookMatches, nameTaken, orderedLooks } from "./looks";
import { ManageLooks } from "./ManageLooks";
import { NamePopover } from "./NamePopover";

/**
 * One-click Looks on one line across the card (mock L1): "+" saves the current settings of every tab as a Look,
 * then the Looks in your order (yours first by default, hidden built-ins left out), then Manage to reorder, rename,
 * delete or hide. The chip whose values are currently set shows pressed. The row scrolls sideways.
 */
export function LooksRow() {
  const fx = useEffects();
  const doc = useFxPresets((s) => s.doc);
  const update = useFxPresets((s) => s.update);
  const [manage, setManage] = useState(false);
  const looks = orderedLooks(doc).filter((l) => !l.hidden);
  // One pressed chip: your Look wins over a built-in it contains (Nightcore + Quiet output is yours, not Nightcore).
  const pressed = (looks.find((l) => l.mine && lookMatches(fx, l)) ?? looks.find((l) => lookMatches(fx, l)))?.name;

  const save = async (name: string) => {
    if (nameTaken(doc, name)) return "That name is taken";
    const look = { name, values: captureLook(fx) as Record<string, string | number | boolean> };
    const err = await update((d) => ({ ...d, looks: [look, ...d.looks], looks_order: d.looks_order.length ? [name, ...d.looks_order] : [] }), { quiet: true });
    return err && `Not saved: ${err}`;
  };

  return (
    // items-start: the chips' scroller keeps room for its scrollbar below them, so centring would sit "+" and Manage
    // lower than the chips; tops line up instead (all three are 32px tall).
    <div className="flex min-w-0 items-start gap-2">
      <NamePopover title="Save as Look" note="Keeps the settings of every tab." fieldLabel="Look name" align="start" tooltip="Save as Look" onSave={save}>
        <Button type="button" variant="secondary" size="sm" className="w-8 shrink-0 px-0" aria-label="Save as Look">
          <Plus aria-hidden />
        </Button>
      </NamePopover>
      <ScrollArea orientation="horizontal" fade className="min-w-0 flex-1">
        <div className="flex w-max items-center gap-2 pb-1" role="group" aria-label="Presets">
          {looks.map((l) => (
            <Button
              key={l.name} type="button" size="sm" variant="secondary" pressedVariant="primary"
              pressed={l.name === pressed}
              onClick={() => { fx.applyLook(l.values, lookKeys(l)); onEffectChange(); }}
            >
              {l.name}
            </Button>
          ))}
        </div>
      </ScrollArea>
      <Tooltip content="Manage Looks: reorder, rename, hide">
        <Button type="button" variant="secondary" size="sm" className="w-8 shrink-0 px-0" aria-label="Manage Looks" onClick={() => setManage(true)}>
          <Settings2 aria-hidden />
        </Button>
      </Tooltip>
      {manage && <ManageLooks open={manage} onOpenChange={setManage} />}
    </div>
  );
}
