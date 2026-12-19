import { useEffect } from "react";
import { Toaster, useToast } from "my-you-eye";
import { friendlyError } from "@/util/friendlyError";

/** Every toast leaves after exactly 3 s; nothing pauses it. */
const SHOW_MS = 3000;

let show: ReturnType<typeof useToast>["toast"] | null = null;
/** Lets code outside React show a toast. */
function Bridge() {
  const { toast } = useToast();
  useEffect(() => {
    show = toast;
    return () => { show = null; };
  }, [toast]);
  return null;
}

/** Mounted once at the root (App, GuestApp): pills under the top bar, at most three. A tap or a swipe up dismisses one. */
export function ToastHost() {
  return (
    <Toaster
      shape="pill" placement="top-right" limit={3} duration={SHOW_MS} dismissOnTap pauseOnHover={false} pauseOnFocus={false} pauseOnWindowBlur={false}
      offset={{ top: "calc(var(--topbar-h) + var(--toast-shift, 0rem))" }}
    >
      <Bridge />
    </Toaster>
  );
}

/** The same message again while its toast is still up is dropped (a failing action retried would stack copies). */
const recent = new Map<string, number>();
function fresh(key: string, ms: number): boolean {
  const now = Date.now();
  const until = recent.get(key) ?? 0;
  if (now < until) return false;
  recent.set(key, now + ms);
  return true;
}

/** Error toast. Never cut with an ellipsis: texts are written to fit three lines. */
export function toastError(message: string) {
  const text = friendlyError(message);
  if (import.meta.env.DEV && text.length > 90) console.warn(`Toast longer than 90 characters (${text.length}): ${text}`);
  if (!fresh(`e:${text}`, SHOW_MS)) return;
  show?.({ title: text, variant: "danger", politeness: "assertive" });
}

/** Info/success toast: one sentence of at most 90 characters (docs/spec VIS-22). */
export function toastInfo(title: string) {
  if (import.meta.env.DEV && title.length > 90) console.warn(`Toast longer than 90 characters (${title.length}): ${title}`);
  if (!fresh(`i:${title}`, SHOW_MS)) return;
  show?.({ title, variant: "success", politeness: "polite" });
}
