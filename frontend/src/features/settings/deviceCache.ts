import { useCallback, useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import { removeAllStored } from "@/features/offline/store";
import { scheduleSync } from "@/features/offline/sync";
import { fmtBytes } from "./format";

export interface DeviceCacheState {
  /** A service worker controls this page (browsers only allow that on HTTPS or localhost). */
  active: boolean;
  /** "<usage> used", "inactive" or "–", exactly like the legacy device stat. */
  stat: string;
  refresh: () => Promise<void>;
}

const hasSw = () => "serviceWorker" in navigator;
// The worker claims the page shortly after first install; `controllerchange` announces it.
const subscribe = (cb: () => void) => {
  if (!hasSw()) return () => {};
  navigator.serviceWorker.addEventListener("controllerchange", cb);
  return () => navigator.serviceWorker.removeEventListener("controllerchange", cb);
};
const controlled = () => hasSw() && navigator.serviceWorker.controller !== null;

async function readUsage(): Promise<string> {
  if (!navigator.storage?.estimate) return "–";
  try {
    return `${fmtBytes((await navigator.storage.estimate()).usage ?? 0)} used`;
  } catch {
    return "–";
  }
}

/** Device cache usage via `navigator.storage.estimate()` while the SW controls the page. */
export function useDeviceCache(): DeviceCacheState {
  const active = useSyncExternalStore(subscribe, controlled, () => false);
  const usage = useQuery({
    queryKey: ["device", "usage", active],
    queryFn: readUsage,
    enabled: active,
    refetchOnMount: "always",
    gcTime: 0,
  });
  const { refetch } = usage;
  const refresh = useCallback(async () => {
    if (controlled()) await refetch();
  }, [refetch]);
  return { active, stat: active ? (usage.data ?? "–") : "inactive", refresh };
}

/** Removes every stored track; the offline engine then downloads what this device keeps again. */
export async function clearDeviceCache(): Promise<void> {
  await removeAllStored();
  if (typeof caches !== "undefined") await caches.delete("youtify-audio-v1");
  scheduleSync(0);
}
