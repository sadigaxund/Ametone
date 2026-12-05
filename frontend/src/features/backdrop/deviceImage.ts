// Your background image, kept on this device like the rest of Display (owner, 2026-12-04: a device's look is not
// the account's). In this browser's IndexedDB, one per account that uses this browser (app/accountPrefs.ts). Works in
// the phone library too, where there is no server. Blurred copies are made here, once per strength per visit.
import { useEffect, useState, useSyncExternalStore } from "react";

export interface ImageInfo {
  has: boolean;
  /** Changes with every new image (addresses and colour picks follow it). */
  v?: string;
  width?: number;
  height?: number;
  /** 0 dark .. 1 light, measured when it was chosen. */
  brightness?: number;
}

interface Saved {
  blob: Blob;
  info: ImageInfo;
}

const DB = "ametone-background";
const STORE = "images";
const MAX_SIDE = 3840;
const who = () => {
  try {
    return localStorage.getItem("ametone.account") || "";
  } catch {
    return "";
  }
};

function open(): Promise<IDBDatabase> {
  return new Promise((ok, fail) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => ok(r.result);
    r.onerror = () => fail(r.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise<T>((ok, fail) => {
    const r = fn(db.transaction(STORE, mode).objectStore(STORE));
    r.onsuccess = () => ok(r.result);
    r.onerror = () => fail(r.error);
  }).finally(() => db.close());
}

let state: { info: ImageInfo; blob: Blob | null } = { info: { has: false }, blob: null };
let loading: Promise<void> | null = null;
const urls = new Map<number, Promise<string>>(); // blur strength -> object address
const listeners = new Set<() => void>();

function set(next: typeof state) {
  for (const u of urls.values()) void u.then((a) => a && URL.revokeObjectURL(a));
  urls.clear();
  state = next;
  listeners.forEach((l) => l());
}

function load() {
  loading ??= tx<Saved | undefined>("readonly", (s) => s.get(who()) as IDBRequest<Saved | undefined>)
    .then((saved) => { if (saved) set({ info: saved.info, blob: saved.blob }); })
    .catch(() => {}); // storage refused: no image
  return loading;
}

/** Whether there is an image and its details. */
export function useImageInfo(): ImageInfo {
  useEffect(() => { void load(); }, []);
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => state.info);
}

const canvas = (w: number, h: number) => Object.assign(document.createElement("canvas"), { width: w, height: h });
const toBlob = (c: HTMLCanvasElement) =>
  new Promise<Blob>((ok, fail) => c.toBlob((b) => (b ? ok(b) : fail(new Error("Could not read that image."))), "image/jpeg", 0.9));

/** The image softened by `blur` (pixels at 1920 wide; 0 = sharp), as an address for CSS. "" while there is none. */
export function imageUrl(blur: number): Promise<string> {
  const blob = state.blob;
  if (!blob) return Promise.resolve("");
  let u = urls.get(blur);
  if (!u) {
    u = (async () => {
      if (!blur) return URL.createObjectURL(blob);
      const bmp = await createImageBitmap(blob);
      const k = Math.min(1, 1920 / bmp.width), w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
      const c = canvas(w, h), x = c.getContext("2d");
      if (!x || !("filter" in x)) return URL.createObjectURL(blob); // a browser without canvas filters shows it sharp
      const px = blur * (w / 1920), m = px * 2; // drawn a little larger, so the blur never darkens the edges
      x.filter = `blur(${px}px)`;
      x.drawImage(bmp, -m, -m, w + 2 * m, h + 2 * m);
      return URL.createObjectURL(await toBlob(c));
    })().catch(() => "");
    urls.set(blur, u);
  }
  return u;
}

/** imageUrl as a hook: "" until it is ready. */
export function useImageUrl(blur: number): string {
  const info = useImageInfo();
  const [url, setUrl] = useState("");
  useEffect(() => {
    let live = true;
    void imageUrl(blur).then((u) => live && setUrl(u));
    return () => { live = false; };
  }, [blur, info.v]);
  return info.has ? url : "";
}

/** Keep a newly chosen picture: at most 3840 px on its long side, its brightness measured. */
export async function setDeviceImage(file: File): Promise<void> {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  const c = canvas(Math.round(bmp.width * k), Math.round(bmp.height * k));
  c.getContext("2d")?.drawImage(bmp, 0, 0, c.width, c.height);
  const blob = await toBlob(c);
  const s = canvas(32, 32), sx = s.getContext("2d");
  let brightness = 0.5;
  if (sx) {
    sx.drawImage(bmp, 0, 0, 32, 32);
    const d = sx.getImageData(0, 0, 32, 32).data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 4) sum += 0.299 * d[i]! + 0.587 * d[i + 1]! + 0.114 * d[i + 2]!;
    brightness = Math.round((sum / (d.length / 4) / 255) * 1000) / 1000;
  }
  const info: ImageInfo = { has: true, v: Date.now().toString(36), width: c.width, height: c.height, brightness };
  await tx("readwrite", (st) => st.put({ blob, info } satisfies Saved, who()));
  set({ info, blob });
}

/** Show a picture for this visit only, never stored (a Shared list's own background, for its guests). */
export function showImage(blob: Blob, info: ImageInfo) {
  loading = Promise.resolve(); // nothing of this device's own is read over it
  set({ info, blob });
}

/** This device's own picture as a file (Copy My Display puts it on a Shared list); null when there is none. */
export async function deviceImageFile(): Promise<File | null> {
  await load();
  return state.blob ? new File([state.blob], "background.jpg", { type: state.blob.type || "image/jpeg" }) : null;
}

export async function removeDeviceImage(): Promise<void> {
  await tx("readwrite", (st) => st.delete(who()));
  set({ info: { has: false }, blob: null });
}
