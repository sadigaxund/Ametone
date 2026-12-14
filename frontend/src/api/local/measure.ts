// A track whose tags carry no duration would show 0:00 (PHN-05). After a scan the page measures it from the audio
// itself (an Audio element's loadedmetadata), two at a time in the background, and keeps the length in the document.
import { queryClient } from "@/app/queryClient";
import type { PhoneDoc, PhoneTrack } from "./db";
import { saveSoon } from "./db";
import { fileSrc } from "./native";

const AT_ONCE = 2;
const TIMEOUT_MS = 20_000;
const tried = new Set<string>();

function lengthOf(uri: string): Promise<number> {
  return new Promise((resolve) => {
    const a = new Audio();
    let done = false;
    const finish = (n: number) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      a.removeAttribute("src");
      a.load();
      resolve(n);
    };
    const timer = setTimeout(() => finish(0), TIMEOUT_MS);
    a.preload = "metadata";
    a.onloadedmetadata = () => finish(Number.isFinite(a.duration) ? Math.round(a.duration) : 0);
    a.onerror = () => finish(0);
    a.src = fileSrc(uri);
  });
}

/** Measure every track of the document that has no duration; never blocks, each file is tried once a session. */
export function measureMissing(d: PhoneDoc): void {
  const todo: PhoneTrack[] = d.tracks.filter((t) => !t.duration && !t.missing && !tried.has(t.uri));
  if (!todo.length) return;
  let changed = 0;
  const flush = () => {
    if (!changed) return;
    changed = 0;
    saveSoon();
    // full-refetch: the phone's own library (read on the device, no download): many tracks' lengths were measured.
    void queryClient.invalidateQueries({ queryKey: ["library"] });
  };
  const worker = async () => {
    for (let t = todo.shift(); t; t = todo.shift()) {
      tried.add(t.uri);
      const n = await lengthOf(t.uri);
      if (n > 0 && d.tracks.includes(t)) {
        t.duration = n;
        if (++changed >= 20) flush();
      }
    }
  };
  void Promise.all(Array.from({ length: AT_ONCE }, worker)).then(flush);
}
