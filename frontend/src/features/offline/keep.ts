import { toastInfo } from "@/app/toast";
import { confirm } from "@/app/confirm";
import { keptKey } from "./plan";
import { sameKept, useOfflinePrefs, type KeptItem } from "./prefs";
import { useOffline, type Why } from "./store";
import { isPhoneLibrary } from "@/api/server";
import { desktop } from "@/app/desktop";
import { useConfig } from "@/app/configStore";

/** Removing a kept item asks first when it frees at least this much. */
const ASK_FROM_BYTES = 500 * 1024 ** 2;

const fmtGb = (b: number) => (b >= 1024 ** 3 ? `${(b / 1024 ** 3).toFixed(1)} GB` : `${Math.max(1, Math.round(b / 1024 ** 2))} MB`);

/** The music is on this device already (the phone's own library, or the desktop app playing a folder): nothing is kept or
 *  copied, and rows carry no mark. */
export const filesHere = (mode: string | undefined) => isPhoneLibrary() || mode === "phone" || (!!desktop && mode === "local");

export const useFilesHere = () => filesHere(useConfig((s) => s.config?.library?.mode));

/** Keep Offline is offered where the page can store files: browsers on HTTPS or localhost, the desktop app, the Android
 *  app (which plays its copies itself, appCopy.ts). */
export const useKeepAvailable = () => {
  const supported = useOffline((s) => s.supported);
  const here = useFilesHere();
  return supported && !here;
};

export function useIsKept(kind: KeptItem["kind"], key: string): boolean {
  return useOfflinePrefs((s) => s.kept.some((k) => sameKept(k, { kind, key })));
}

/** The kept list, album, artist or Favorites that keeps this track (the first one), or undefined. */
export function useKeptWith(id: number): string | undefined {
  const items = useOfflinePrefs((s) => s.kept);
  return useOffline((s) => items.find((k) => k.kind !== "track" && s.kept[keptKey(k)]?.ids.includes(id))?.name);
}

/** Per kept item: tracks stored / total, still waiting, bytes it needs. */
export const useKeptProgress = (kind: KeptItem["kind"], key: string) => useOffline((s) => s.kept[keptKey({ kind, key })]);

/** What a kept item waits for: only when nothing of it is downloading now. */
export const useKeptWhy = (kind: KeptItem["kind"], key: string): Why | null =>
  useOffline((s) => {
    const all = (s.kept[keptKey({ kind, key })]?.ids ?? []).map((id) => s.byTrack[id]);
    return all.some((t) => t?.state === "downloading") ? null : (all.find((t) => t?.state === "waiting")?.why ?? null);
  });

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
    toastInfo(`${what(item)} will be kept offline`);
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
  toastInfo(`${what(item)} is no longer kept offline`);
}

/** How a kept item is named in a toast: its kind only, never its name (toasts carry no names, VIS-22). */
function what(item: KeptItem): string {
  switch (item.kind) {
    case "favorites": return "Favorites";
    case "artist": return "This artist";
    case "playlist": return "This playlist";
    case "album": return "This album";
    default: return "This track";
  }
}
