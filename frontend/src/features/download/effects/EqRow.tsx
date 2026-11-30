import { ChevronDown, Save } from "lucide-react";
import { Button, Tooltip } from "my-you-eye";
import { confirm } from "@/app/confirm";
import { GroupedPicker, type PickerGroup } from "@/components/local/GroupedPicker";
import { useEffects } from "@/stores/downloadEffects";
import { useFxPresets } from "@/stores/fxPresets";
import { BANDS, BUILTIN_EQ, bandsFlat, findProfile, profileValues, toneChanged } from "./eqProfiles";
import { changeFx, setFx } from "./fxActions";
import { FxRow } from "./FxRow";
import { NamePopover } from "./NamePopover";

/**
 * The Tone tab's EQ row (mocks E1, P1, S): the profile chooser (your profiles, then built-ins; yours can be
 * deleted), a dot after the name once the sliders differ from the profile, and a save button in the row's slot that
 * stores the current sliders as a new profile.
 */
export function EqRow() {
  const fx = useEffects();
  const mine = useFxPresets((s) => s.doc.eq);
  const update = useFxPresets((s) => s.update);
  const list = [...mine, ...BUILTIN_EQ];
  const changed = toneChanged(fx, list);
  const current = findProfile(fx.eqProfile, list);
  const name = current ? current.name : bandsFlat(fx) && !fx.sub && !fx.air ? "Off" : "Custom";

  const remove = async (n: string) => {
    const ok = await confirm({ title: `Delete "${n}"?`, description: "The sliders keep their current values.", confirmLabel: "Delete", destructive: true });
    if (!ok) return;
    if (!(await update((d) => ({ ...d, eq: d.eq.filter((p) => p.name !== n) }))) && fx.eqProfile === n) setFx({ eqProfile: "" });
  };

  const groups: PickerGroup[] = [
    { options: [{ value: "", label: "Off" }] },
    ...(mine.length
      ? [{ label: "Your Profiles", options: mine.map((p) => ({ value: p.name, label: p.name, remove: { label: `Delete ${p.name}`, onRemove: () => void remove(p.name) } })) }]
      : []),
    { label: "Built-in", options: BUILTIN_EQ.map((p) => ({ value: p.name, label: p.name })) },
  ];

  return (
    <FxRow label="EQ" hint="A profile sets the sliders below; adjust them freely after" slot={<SaveProfile disabled={current ? !changed : name === "Off"} />}>
      <div className="pr-2">
        <GroupedPicker
          groups={groups} value={current ? current.name : ""} searchPlaceholder="Find a profile…" searchLabel="EQ profile"
          onValueChange={(v) => changeFx(profileValues(findProfile(v, list)))}
        >
          <Button
            type="button" variant="secondary" size="sm" className="w-full justify-between"
            aria-label={`EQ profile: ${name}${changed && current ? ", changed" : ""}`}
          >
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="truncate">{name}</span>
              {changed && current && (
                <Tooltip content={`Changed from ${current.name}`}>
                  <span aria-hidden className="block size-1.5 shrink-0 rounded-full bg-primary" />
                </Tooltip>
              )}
            </span>
            <ChevronDown aria-hidden />
          </Button>
        </GroupedPicker>
      </div>
    </FxRow>
  );
}

/** The save button: names the current sliders as a new profile and picks it. */
function SaveProfile({ disabled }: { disabled: boolean }) {
  const fx = useEffects();
  const update = useFxPresets((s) => s.update);
  const mine = useFxPresets((s) => s.doc.eq);
  const save = async (n: string) => {
    if ([...mine, ...BUILTIN_EQ].some((p) => p.name.toLowerCase() === n.toLowerCase())) return "That name is taken";
    const profile = { name: n, bands: BANDS.map((b) => fx[b.key]), sub: fx.sub, air: fx.air };
    const err = await update((d) => ({ ...d, eq: [profile, ...d.eq] }), { quiet: true });
    if (err) return `Not saved: ${err}`;
    setFx({ eqProfile: n });
  };
  return (
    <NamePopover title="Save as Profile" fieldLabel="Profile name" tooltip="Save as profile" onSave={save}>
      <Button type="button" variant="secondary" size="sm" className="w-10 px-0" aria-label="Save as profile" disabled={disabled}>
        <Save aria-hidden />
      </Button>
    </NamePopover>
  );
}
