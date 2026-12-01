import { confirm } from "@/app/confirm";
import { desktop } from "@/app/desktop";
import { keptKey } from "./plan";
import { sameKept, useOfflinePrefs, type KeptItem } from "./prefs";
import { useOffline } from "./store";

/** Removing a kept item asks first when it frees at least this much. */
const ASK_FROM_BYTES = 500 * 1024 ** 2;

const fmtGb = (b: number) => (b >= 1024 ** 3 ? `${(b / 1024 ** 3).toFixed(1)} GB` : `${Math.max(1, Math.round(b / 1024 ** 2))} MB`);

/** Keep Offline is offered where the browser can store files (not the desktop app, which keeps its own copy). */
export const useKeepAvailable = () => useOffline((s) => s.supported) && !desktop;

export function useIsKept(kind: KeptItem["kind"], key: string): boolean {
  return useOfflinePrefs((s) => s.kept.some((k) => sameKept(k, { kind, key })));
}

/** Per kept item: tracks stored / total, still waiting, bytes it needs. */
export const useKeptProgress = (kind: KeptItem["kind"], key: string) => useOffline((s) => s.kept[keptKey({ kind, key })]);

/** 0..1 of a kept item downloaded, by bytes (a one-track list moves as its track downloads, not 0% then done). */
export const useKeptFraction = (kind: KeptItem["kind"], key: string) =>
  useOffline((s) => {
    const k = s.kept[keptKey({ kind, key })];
    if (!k?.ids.length) return 0;
    let have = 0;
    let all = 0;
    for (const id of k.ids) {
      const w = s.sizes[id] || 1;
      const t = s.byTrack[id];
      all += w;
      have += w * (t?.state === "stored" ? 1 : t?.state === "downloading" ? t.progress : 0);
    }
    return all ? have / all : 0;
  });

/** Add the item to this device's kept list, or remove it (asking first when that frees a lot). */
export async function toggleKeep(item: KeptItem): Promise<void> {
  const prefs = useOfflinePrefs.getState();
  if (!prefs.kept.some((k) => sameKept(k, item))) {
    prefs.set({ kept: [...prefs.kept, item] });
    return;
  }
  const bytes = useOffline.getState().kept[keptKey(item)]?.bytes ?? 0;
  if (bytes >= ASK_FROM_BYTES) {
    const ok = await confirm({
      title: `Stop keeping "${item.name}" offline?`,
      description: `Frees up to ${fmtGb(bytes)} on this device. Tracks that are also kept another way stay.`,
      confirmLabel: "Stop keeping",
      destructive: true,
    });
    if (!ok) return;
  }
  prefs.set({ kept: prefs.kept.filter((k) => !sameKept(k, item)) });
}
