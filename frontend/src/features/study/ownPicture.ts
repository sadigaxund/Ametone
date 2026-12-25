// Your own Study picture, kept on this device in IndexedDB, one per account using this browser.
import { create } from "zustand";

const DB = "ametone-study", STORE = "pictures", MAX_SIDE = 2560;
const who = () => {
  try {
    return localStorage.getItem("ametone.account") || "";
  } catch {
    return "";
  }
};

function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((ok, fail) => {
    const o = indexedDB.open(DB, 1);
    o.onupgradeneeded = () => o.result.createObjectStore(STORE);
    o.onerror = () => fail(o.error);
    o.onsuccess = () => {
      const r = fn(o.result.transaction(STORE, mode).objectStore(STORE));
      r.onsuccess = () => { ok(r.result); o.result.close(); };
      r.onerror = () => { fail(r.error); o.result.close(); };
    };
  });
}

/** The picture's address, or null while there is none. */
export const useOwnPicture = create<{ url: string | null }>(() => ({ url: null }));

function show(blob: Blob) {
  const old = useOwnPicture.getState().url;
  useOwnPicture.setState({ url: URL.createObjectURL(blob) });
  if (old) URL.revokeObjectURL(old);
}

let asked = false;
export function loadOwnPicture() {
  if (asked) return;
  asked = true;
  void tx<Blob | undefined>("readonly", (s) => s.get(who()) as IDBRequest<Blob | undefined>).then((b) => b && show(b)).catch(() => {});
}

export async function setOwnPicture(file: Blob) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  const c = Object.assign(document.createElement("canvas"), { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) });
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  const blob = await new Promise<Blob>((ok, fail) => c.toBlob((b) => (b ? ok(b) : fail(new Error("Could not read that picture."))), "image/jpeg", 0.88));
  show(blob);
  await tx("readwrite", (s) => s.put(blob, who()));
}
