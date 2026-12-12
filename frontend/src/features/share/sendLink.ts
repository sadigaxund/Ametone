import { shareUrl } from "@/api";
import { toastError, toastInfo } from "@/app/toast";
import { toastFail } from "@/app/toastFail";
import { copyText } from "@/util/copyText";

type NativeShare = { share(o: { title: string; url: string }): Promise<void> };
const native = () => (globalThis as { Capacitor?: { Plugins?: { AmetonePlayback?: Partial<NativeShare> } } }).Capacitor?.Plugins?.AmetonePlayback;

/** Whether this device has a system share sheet (the Android app's own, or the browser's). */
export function canShareLink(): boolean {
  return !!native()?.share || typeof navigator.share === "function";
}

/** Copy Link: always the clipboard (owner, 2026-12-09: a copy is a copy; the sheet is Share Link beside it). */
export async function copyLink(token: string) {
  try {
    await copyText(shareUrl(token));
    toastInfo("Link copied");
  } catch {
    toastError("Could not copy, select the link instead");
  }
}

/** Share Link: the system share sheet (other apps, nearby devices); copies when there is none. */
export async function shareLink(token: string, title = "Ametone") {
  const url = shareUrl(token);
  const n = native();
  try {
    if (n?.share) return await n.share({ title, url });
    if (navigator.share) return await navigator.share({ title, url });
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") return; // closed the sheet
    toastFail("Could not share the link", "Share sheet failed", e);
    return;
  }
  await copyLink(token);
}
