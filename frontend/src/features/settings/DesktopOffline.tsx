import { useQuery, useQueryClient } from "@tanstack/react-query";
import { SettingsSection } from "my-you-eye";
import { getHotCacheStatus } from "@/api";
import { OfflineMeter } from "./OfflineMeter";
import { SettingRow } from "./SettingRow";

/**
 * Storage & Offline in the desktop app with a remote library: its backend keeps an offline copy on this computer
 * (favorites, most played, recent) in real files, so the browser's offline engine stays off here.
 */
export function DesktopOffline() {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ["cache", "status"], queryFn: getHotCacheStatus, refetchInterval: 30_000 });
  return (
    <SettingsSection title="Storage & Offline" description="This computer only.">
      {data && <OfflineMeter kept={0} auto={data.used} budget={data.budget} diskFree={null} />}
      <SettingRow
        settingKey="hot_cache_gb" label="Offline Budget" help="Favorites, most played and recent tracks, kept here." short
        onSaved={() => setTimeout(() => void qc.invalidateQueries({ queryKey: ["cache", "status"] }), 1500)}
      />
    </SettingsSection>
  );
}
