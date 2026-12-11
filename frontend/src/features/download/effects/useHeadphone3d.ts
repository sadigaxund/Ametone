import { useEffect, useState } from "react";
import { getMixInfo } from "@/api/preview";
import { useSource } from "@/stores/downloadSource";
import { sourceParam } from "../preview/mixFx";

/** Whether the server can render Headphone 3D (asked once per loaded source; false until known). */
export function useHeadphone3d(): boolean {
  const loaded = useSource((s) => s.loaded);
  const key = useSource((s) => s.sourceId ?? s.url);
  const [ok, setOk] = useState(false);
  useEffect(() => {
    if (!loaded || !key) return;
    const ac = new AbortController();
    getMixInfo(sourceParam(), {}, ac.signal)
      .then((i) => setOk(Boolean(i.headphone_3d)))
      .catch(() => {});
    return () => ac.abort();
  }, [loaded, key]);
  return ok;
}
