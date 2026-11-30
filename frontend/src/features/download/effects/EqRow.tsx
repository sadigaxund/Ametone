import { useState } from "react";
import { ChevronDown, Save } from "lucide-react";
import { Button, Input, Popover, PopoverContent, PopoverTrigger, Tooltip } from "my-you-eye";
import { confirm } from "@/app/confirm";
import { GroupedPicker, type PickerGroup } from "@/components/local/GroupedPicker";
import { useEffects } from "@/stores/downloadEffects";
import { useFxPresets } from "@/stores/fxPresets";
import { BANDS, BUILTIN_EQ, bandsFlat, findProfile, profileValues, toneChanged } from "./eqProfiles";
import { changeFx, setFx } from "./fxActions";
import { FxRow } from "./FxRow";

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
    if (await update((d) => ({ ...d, eq: d.eq.filter((p) => p.name !== n) })) && fx.eqProfile === n) setFx({ eqProfile: "" });
  };

  const groups: PickerGroup[] = [
    { options: [{ value: "", label: "Off" }] },
    ...(mine.length
      ? [{ label: "Your Profiles", options: mine.map((p) => ({ value: p.name, label: p.name, remove: { label: `Delete ${p.name}`, onRemove: () => void remove(p.name) } })) }]
      : []),
    { label: "Built-in", options: BUILTIN_EQ.map((p) => ({ value: p.name, label: p.name })) },
  ];

  return (
    <FxRow label="EQ" slot={<SaveProfile disabled={current ? !changed : name === "Off"} />}>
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

/** The save button and its name popover. */
function SaveProfile({ disabled }: { disabled: boolean }) {
  const fx = useEffects();
  const update = useFxPresets((s) => s.update);
  const mine = useFxPresets((s) => s.doc.eq);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState<string>();

  const save = async () => {
    const n = name.trim().replace(/\s+/g, " ");
    if (!n) return setError("Name the profile");
    if ([...mine, ...BUILTIN_EQ].some((p) => p.name.toLowerCase() === n.toLowerCase())) return setError("That name is taken");
    const profile = { name: n, bands: BANDS.map((b) => fx[b.key]), sub: fx.sub, air: fx.air };
    if (await update((d) => ({ ...d, eq: [profile, ...d.eq] }))) {
      setFx({ eqProfile: n });
      setOpen(false);
    }
  };

  return (
    <Popover open={open} onOpenChange={(o) => { setOpen(o); if (o) { setName(""); setError(undefined); } }}>
      <Tooltip content="Save as profile">
        <PopoverTrigger asChild>
          <Button type="button" variant="secondary" size="sm" className="w-10 px-0" aria-label="Save as profile" disabled={disabled}>
            <Save aria-hidden />
          </Button>
        </PopoverTrigger>
      </Tooltip>
      <PopoverContent align="end" className="flex w-72 max-w-[calc(100vw-2rem)] flex-col gap-3">
        <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void save(); }}>
          <span className="text-sm font-semibold">Save as Profile</span>
          <Input
            autoFocus autoComplete="off" label="Name" aria-label="Profile name" invalid={!!error} value={name}
            onChange={(e) => { setName(e.target.value); setError(undefined); }}
          />
          {error && <p className="m-0 text-xs text-danger" role="alert">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" size="sm">Save</Button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  );
}
