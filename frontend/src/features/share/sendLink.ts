import { shareUrl } from "@/api";
import { toastError, toastInfo } from "@/app/toast";

type NativeShare = { share(o: { title: string; url: string }): Promise<void> };
const native = () => (globalThis as { Capacitor?: { Plugins?: { AmetonePlayback?: Partial<NativeShare> } } }).Capacitor?.Plugins?.AmetonePlayback;

/** A phone (touch first): the link goes to the system share sheet (K1), which has Copy too. */
const phone = () => matchMedia("(pointer: coarse)").matches;

/**
 * Copy Link. On a phone it opens the system share sheet instead (the Android app's own, or the browser's), so no
 * clipboard preview pops over the app; on a computer, or when no sheet is there, the link is copied.
 */
export async function copyLink(token: string, title = "Ametone") {
  const url = shareUrl(token);
  if (phone()) {
    const n = native();
    try {
      if (n?.share) return await n.share({ title, url });
      if (navigator.share) return await navigator.share({ title, url });
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return; // closed the sheet
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    toastInfo("Link copied");
  } catch {
    toastError("Could not copy; select the link instead.");
  }
}
