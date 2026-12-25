import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Progress, SettingsRow, SettingsSection, Skeleton } from "my-you-eye";
import { getHotCacheStatus } from "@/api";
import { fmtBytes, plural } from "./format";
import { Desc } from "./Desc";
import { InfoLabel } from "./InfoLabel";
import { SettingRow } from "./SettingRow";
import { MaintenanceRows } from "./MaintenanceRows";

const statusKey = ["cache", "status"] as const;

/** Server Storage (only where the library lives): three meters together, then the two size settings. */
export function ServerStorageSection() {
  const qc = useQueryClient();
  const { data, isPending } = useQuery({ queryKey: statusKey, queryFn: getHotCacheStatus, refetchInterval: 30_000 });
  const refresh = () => setTimeout(() => void qc.invalidateQueries({ queryKey: statusKey }), 1500); // the server re-syncs in the background
  const meters = data
    ? [
        // On the library's own drive there are none: the row below says so.
        ...(data.same_drive ? [] : [{ label: "Hot Copies", info: "Copies of the tracks you play most, on the faster drive. They start at once and the music drive can rest.", used: data.used, budget: data.budget, right: `${fmtBytes(data.used)} of ${fmtBytes(data.budget)} · ${plural(data.tracks, "track")}` }]),
        ...(data.compact?.available
          ? [{ label: "Compact Copies", info: "A smaller copy of every track, for slow connections and to save space on your devices. Your own files are never changed.", used: data.compact.tracks, budget: data.compact.total, right: `${fmtBytes(data.compact.used)} · ${data.compact.tracks} of ${data.compact.total} tracks` }]
          : []),
        ...(data.preview ? [{ label: "Preview Cache", info: "What you heard while trying effects, kept so you can go back to it at once. The oldest goes first. Nothing is lost when it is emptied.", used: data.preview.used, budget: data.preview.budget, right: `${fmtBytes(data.preview.used)} of ${fmtBytes(data.preview.budget)}` }] : []),
      ]
    : [];
  return (
    <SettingsSection align="center" controlSize="auto" title="Server Storage" description="On the machine that holds the library.">
      {/* The meters and the first size row share one block: no divider between them. */}
      <div>
      <div className="flex min-w-0 flex-col gap-3 py-3">
        {isPending && <Skeleton shape="rect" height="6rem" />}
        {meters.map((m) => (
          <div key={m.label} className="flex min-w-0 flex-col gap-1.5">
            <div className="flex min-w-0 items-baseline justify-between gap-3 text-sm">
              <span className="font-medium"><InfoLabel info={m.info}>{m.label}</InfoLabel></span>
              <span className="truncate text-xs tabular-nums text-muted">{m.right}</span>
            </div>
            <Progress size="sm" showLabel={false} label={`${m.label} used`} value={m.budget > 0 ? Math.min(100, (m.used / m.budget) * 100) : 0} />
          </div>
        ))}
      </div>
      {data?.same_drive ? (
        <SettingsRow label={<InfoLabel info="Copies of the tracks you play most, on a faster drive. The cache is on the same drive as the library, so they would not help.">Hot Copies</InfoLabel>} controlWidth="auto" description={<Desc>The cache is on the library&apos;s drive.</Desc>}><span className="text-sm text-muted">Off</span></SettingsRow>
      ) : (
        <SettingRow settingKey="hot_cache_gb" label="Hot Copies" help="Copies in the Cache, so the library drive can sleep." onSaved={refresh} short />
      )}
      </div>
      <SettingRow settingKey="preview_cache_gb" label="Preview Cache Size" help="Oldest previews go first." onSaved={refresh} short />
      <SettingRow settingKey="upload_max_gb" label="Largest Upload" help="The largest file this server takes in one upload." onSaved={refresh} short />
      <SettingRow settingKey="library_write_delay" label="Library Write Delay" help="Lets the library drive sleep." info="Changes are saved right away and written to the music drive together a little later, so it can rest. This is the longest they wait. 0 writes each one at once." onSaved={refresh} short />
      <MaintenanceRows />
    </SettingsSection>
  );
}

