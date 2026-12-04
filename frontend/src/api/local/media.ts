import { loadedDoc } from "./db";
import { fileSrc } from "./native";

/** Media addresses of the phone library: a track's file and cover through Capacitor's local server. */
export function phoneMedia(path: string): string {
  const m = /^\/library\/(\d+)\/(audio|cover)/.exec(path);
  const t = m ? loadedDoc()?.tracks.find((x) => x.id === Number(m[1])) : undefined;
  if (!t) return "data:,";
  if (m![2] === "audio") return fileSrc(t.uri);
  return t.cover_edit || (t.cover ? fileSrc(t.cover) : "data:,");
}
