import { useEffect } from "react";
import { useToast } from "my-you-eye";
import { friendlyError } from "@/util/friendlyError";

type Push = ReturnType<typeof useToast>["toast"];
let push: Push | null = null;

/** Mounted inside <Toaster>; exposes the hook's `toast` to non-React callers. */
export function ToastBridge() {
  const { toast } = useToast();
  useEffect(() => {
    push = toast;
    return () => {
      if (push === toast) push = null;
    };
  }, [toast]);
  return null;
}

/** Toast look: `soft` = surface, thin border and a status icon (library default); `solid` = the old coloured fill. One-line switch. */
const TOAST_TONE: "soft" | "solid" = "soft";

const MAX_LEN = 220;
const clip = (s: string) => (s.length > MAX_LEN ? `${s.slice(0, MAX_LEN - 1)}…` : s);

/** Error toast, 7000 ms. */
export function toastError(message: string) {
  push?.({ title: "Error", description: clip(friendlyError(message)), variant: "danger", tone: TOAST_TONE, duration: 7000 });
}

/** Info/success toast, 6000 ms. `detail` is a secondary line (e.g. a saved path). */
export function toastInfo(title: string, detail?: string) {
  push?.({
    title,
    description: detail ? clip(detail) : undefined,
    variant: "default",
    tone: TOAST_TONE,
    duration: 6000,
  });
}
