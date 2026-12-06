import { toastInfo } from "@/app/toast";
import { confirm } from "@/app/confirm";
import { keptKey } from "./plan";
import { sameKept, useOfflinePrefs, type KeptItem } from "./prefs";
import { useOffline } from "./store";
import { isPhoneLibrary } from "@/api/server";
import { desktop } from "@/app/desktop";
import { useConfig } from "@/app/configStore";
import { APP_BUILD } from "@/app/appBuild";

/** Removing a kept item asks first when it frees at least this much. */
const ASK_FROM_BYTES = 500 * 1024 ** 2;

const fmtGb = (b: number) => (b >= 1024 ** 3 ? `${(b / 1024 ** 3).toFixed(1)} GB` : `${Math.max(1, Math.round(b / 1024 ** 2))} MB`);

/** Keep Offline is offered where the page can store files (browsers on HTTPS or localhost, and the desktop app). */
/**
 * The music is already on this device: the phone's own library, or the desktop app playing a folder on this computer.
 * Nothing is kept or copied there, and rows carry no offline mark.
 */
export const filesHere = (mode: string | undefined) => isPhoneLibrary() || mode === "phone" || (!!desktop && mode === "local");

export const useFilesHere = () => filesHere(useConfig((s) => s.config?.library?.mode));

/** The Android app has no offline engine (no service worker, the engine is not started: main.tsx); its music on the
 *  phone is the Music Folder. */
export const useKeepAvailable = () => {
  const supported = useOffline((s) => s.supported);
  const here = useFilesHere();
  return supported && !here && !APP_BUILD;
};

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
    toastInfo(`${what(item)} will be kept offline`, "Downloads in the background while the app is open.");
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

/** How a kept item is named in a toast: "Late Night" playlist, Favorites, tracks by an artist. */
function what(item: KeptItem): string {
  switch (item.kind) {
    case "favorites": return "Favorites";
    case "artist": return `Tracks by ${item.name}`;
    case "playlist": return `Playlist "${item.name}"`;
    case "album": return `Album "${item.name}"`;
    default: return `"${item.name}"`;
  }
}
