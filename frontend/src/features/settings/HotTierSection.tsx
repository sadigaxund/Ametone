import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, DataList, Progress, SettingsRow, SettingsSection, Skeleton } from "my-you-eye";
import { getHotCacheStatus, refreshHotCache } from "@/api";
import { toastError, toastInfo } from "@/app/toast";
import { fmtBytes } from "./format";
import { SettingRow } from "./SettingRow";

export const hotStatusKey = ["cache", "status"] as const;
/** Share of the budget above which the meter turns to a warning. */
const NEAR_FULL = 90;

/** Server SSD hot tier: usage vs budget, track count and a manual refresh (`POST /cache/refresh`). */
export function HotTierSection() {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const { data, isPending, isError } = useQuery({
    queryKey: hotStatusKey,
    queryFn: getHotCacheStatus,
    refetchOnMount: "always",
  });

  async function refresh() {
    setBusy(true);
    try {
      await refreshHotCache();
      await qc.invalidateQueries({ queryKey: hotStatusKey });
      toastInfo("Hot cache refreshed");
    } catch {
      toastError("Refresh failed");
    } finally {
      setBusy(false);
    }
  }

  const pct = data && data.budget > 0 ? Math.min(100, (data.used / data.budget) * 100) : 0;
  return (
    <SettingsSection
      title="Server cache (SSD hot tier)"
      description="Favorites, most played and recent tracks are mirrored to the server's SSD so the HDD stays idle during playback."
    >
      <SettingsRow
        label="Hot tier usage"
        description={isError ? "unavailable" : undefined}
        controlWidth="full"
      >
        {isPending ? (
          <Skeleton shape="rect" height="4.5rem" />
        ) : data ? (
          <div className="flex min-w-0 flex-col gap-3">
            <Progress
              value={pct}
              variant={pct >= NEAR_FULL ? "warning" : "default"}
              label={`${fmtBytes(data.used)} of ${fmtBytes(data.budget)}`}
            />
            <DataList
              density="compact"
              labelWidth="sm"
              items={[
                { label: "Used", value: fmtBytes(data.used) },
                { label: "Budget", value: fmtBytes(data.budget) },
                { label: "Tracks", value: String(data.tracks) },
              ]}
            />
          </div>
        ) : null}
      </SettingsRow>
      {/* The server re-syncs with the new budget in the background; refresh the meter once it has. */}
      <SettingRow settingKey="hot_cache_gb" onSaved={() => setTimeout(() => void qc.invalidateQueries({ queryKey: hotStatusKey }), 1500)} />
      <SettingsRow label="Refresh hot cache" description="Recompute the plan and sync the SSD tier now.">
        <Button variant="secondary" loading={busy} onClick={() => void refresh()}>
          Refresh now
        </Button>
      </SettingsRow>
    </SettingsSection>
  );
}
