import { Widest } from "@/app/Widest";
import { GroupedPicker, PickerField, type PickerGroup } from "@/components/local/GroupedPicker";
import { BROWSE_FIELDS } from "@/features/library/browse/facets";
import { usePlaylists } from "@/features/library/data";
import { usePhoneFolders } from "@/features/library/phoneFolders";
import { usePins } from "@/features/library/pins";
import { useCanEdit } from "@/app/configStore";
import { setStartView } from "@/features/library/startView";
import { useKeepAvailable } from "@/features/offline/keep";

/**
 * Settings › Display › Library Opens On: the Library sidebar's places in its own sections (built-ins, the phone's
 * folders, playlists, pinned groups; not Shared lists). Something deleted since reads as Browse.
 */
export function StartViewPicker({ value }: { value: string }) {
  const { playlists } = usePlaylists();
  const folders = usePhoneFolders();
  const pins = usePins();
  const canEdit = useCanEdit();
  const canKeep = useKeepAvailable();
  const field = (f: string) => BROWSE_FIELDS.find((x) => x.field === f)?.label ?? f;
  const groups: PickerGroup[] = [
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
    <GroupedPicker groups={groups} value={shown.value} onValueChange={setStartView} searchPlaceholder="Find a place…" searchLabel="Library opens on" align="end">
      {/* data-wide: on a phone it takes the row's full line (layout A, app.css), like the other choosers. */}
      <PickerField data-wide aria-label={`Library opens on: ${shown.label}`} className="w-auto max-w-full @max-[36rem]/settings-row:w-full">
        <Widest labels={all.map((o) => o.label)}>{shown.label}</Widest>
      </PickerField>
    </GroupedPicker>
  );
}
