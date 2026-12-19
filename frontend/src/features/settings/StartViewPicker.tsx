import { FieldTrigger, type ComboboxGroup } from "my-you-eye";
import { Picker } from "@/app/Picker";
import { BROWSE_FIELDS } from "@/features/library/browse/facets";
import { usePlaylists } from "@/features/library/data";
import { usePhoneFolders } from "@/features/library/phoneFolders";
import { usePins } from "@/features/library/pins";
import { useCanEdit } from "@/app/configStore";
import { setStartView } from "@/features/library/startView";
import { useKeepAvailable } from "@/features/offline/keep";

/** Library Opens On: the sidebar's places in their sections, without Shared lists. A place deleted since reads as Browse. */
export function StartViewPicker({ value }: { value: string }) {
  const { playlists } = usePlaylists();
  const folders = usePhoneFolders();
  const pins = usePins();
  const canEdit = useCanEdit();
  const canKeep = useKeepAvailable();
  const field = (f: string) => BROWSE_FIELDS.find((x) => x.field === f)?.label ?? f;
  const groups: ComboboxGroup[] = [
    {
      options: [
        { value: "all", label: "Browse" },
        { value: "favorites", label: "Favorites" },
        ...(canKeep ? [{ value: "offline", label: "Kept Offline" }] : []),
        ...(canEdit ? [{ value: "unresolved", label: "Unresolved" }] : []),
      ],
    },
    ...(folders.length ? [{ label: "Folders", options: folders.map((f) => ({ value: `folder:${f.key}`, label: f.name })) }] : []),
    ...(playlists.length ? [{ label: "Playlists", options: playlists.map((p) => ({ value: `playlist:${p.id}`, label: p.name })) }] : []),
    ...(pins.length ? [{ label: "Pinned", options: pins.map((p) => ({ value: `pin:${p.field}\u0000${p.value}`, label: `${p.value} · ${field(p.field)}` })) }] : []),
  ];
  const all = groups.flatMap((g) => g.options);
  const shown = all.find((o) => o.value === value) ?? all[0]!;
  return (
    <Picker groups={groups} value={shown.value} onValueChange={setStartView} searchPlaceholder="Find a place…" align="end">
      {/* data-wide: on a phone it takes the row's full line (layout A), like the other choosers. */}
      <FieldTrigger size="sm" data-wide value={shown.label} fitOptions={all.map((o) => o.label)} aria-label={`Library opens on: ${shown.label}`} className="w-auto max-w-full @max-[36rem]/settings-row:w-full" />
    </Picker>
  );
}
