import { useEffect, useState } from "react";
import type { CoverSize } from "@/api";

/** The size of the picture at `src`; null until it is loaded, or when there is none. */
export function useCoverSize(src: string): CoverSize {
  const [size, setSize] = useState<{ src: string; size: CoverSize }>({ src: "", size: null });
  useEffect(() => {
    if (!src || src === "data:,") return;
    const img = new Image();
    img.onload = () => setSize({ src, size: [img.naturalWidth, img.naturalHeight] });
    img.src = src;
    return () => { img.onload = null; };
  }, [src]);
  return size.src === src ? size.size : null;
}

/** A picture at an address of ours as the editor and an edit take it. */
export async function pictureData(url: string): Promise<{ base64: string; dataUrl: string }> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`picture: ${r.status}`);
  const blob = await r.blob();
  const dataUrl = await new Promise<string>((ok, no) => {
    const f = new FileReader();
    f.onload = () => ok(String(f.result));
    f.onerror = () => no(new Error("picture: unreadable"));
    f.readAsDataURL(blob);
  });
  return { base64: dataUrl.slice(dataUrl.indexOf(",") + 1), dataUrl };
}
