import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Progress, SettingsSection, Skeleton } from "my-you-eye";
import { getHotCacheStatus } from "@/api";
import { fmtBytes, plural } from "./format";
import { SettingRow } from "./SettingRow";

const statusKey = ["cache", "status"] as const;

/** Server Storage (only where the library lives): three meters together, then the two size settings. */
export function ServerStorageSection() {
  const qc = useQueryClient();
  const { data, isPending } = useQuery({ queryKey: statusKey, queryFn: getHotCacheStatus, refetchInterval: 30_000 });
  const refresh = () => setTimeout(() => void qc.invalidateQueries({ queryKey: statusKey }), 1500); // the server re-syncs in the background
  const meters = data
    ? [
        { label: "Hot Tier", used: data.used, budget: data.budget, right: `${fmtBytes(data.used)} of ${fmtBytes(data.budget)} · ${plural(data.tracks, "track")}` },
        ...(data.compact?.available
          ? [{ label: "Compact Copies", used: data.compact.tracks, budget: data.compact.total, right: `${fmtBytes(data.compact.used)} · ${data.compact.tracks} of ${data.compact.total} tracks` }]
          : []),
        ...(data.preview ? [{ label: "Preview Cache", used: data.preview.used, budget: data.preview.budget, right: `${fmtBytes(data.preview.used)} of ${fmtBytes(data.preview.budget)}` }] : []),
      ]
    : [];
  return (
    <SettingsSection title="Server Storage" description="On the machine that holds the library.">
      <div className="flex min-w-0 flex-col gap-3 py-3">
        {isPending && <Skeleton shape="rect" height="6rem" />}
        {meters.map((m) => (
          <div key={m.label} className="flex min-w-0 flex-col gap-1.5">
            <div className="flex min-w-0 items-baseline justify-between gap-3 text-sm">
              <span className="font-medium">{m.label}</span>
              <span className="truncate text-xs tabular-nums text-muted">{m.right}</span>
            </div>
            <Progress size="sm" showLabel={false} label={`${m.label} used`} value={m.budget > 0 ? Math.min(100, (m.used / m.budget) * 100) : 0} />
          </div>
        ))}
      </div>
      <SettingRow settingKey="hot_cache_gb" label="Hot Tier Size" help="SSD copies, so the HDD stays idle." onSaved={refresh} short />
      <SettingRow settingKey="preview_cache_gb" label="Preview Cache Size" help="Oldest previews go first." onSaved={refresh} short />
      <SettingRow settingKey="library_write_delay" label="Library Write Delay" help="Minutes small edits wait on the SSD before reaching the HDD together. 0 writes at once." onSaved={refresh} short />
    </SettingsSection>
  );
}

