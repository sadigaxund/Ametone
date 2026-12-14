import { PillToaster, usePillToasts } from "@/components/local/Toaster";
import { friendlyError } from "@/util/friendlyError";

/** Every toast leaves after exactly 3 s (owner 2026-12-11); nothing pauses it. */
const SHOW_MS = 3000;

/** Mounted once at the root (App, GuestApp): the pills under the top bar. */
export function ToastHost() {
  const toasts = usePillToasts((s) => s.toasts);
  const dismiss = usePillToasts((s) => s.dismiss);
  return <PillToaster toasts={toasts} onDismiss={dismiss} top="calc(var(--topbar-h) + var(--spacing-safe-top) + 0.5rem)" />;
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

/** Error toast. Never cut with an ellipsis (owner 2026-12-11): texts are written to fit three lines. */
export function toastError(message: string) {
  const text = friendlyError(message);
  if (import.meta.env.DEV && text.length > 90) console.warn(`Toast longer than 90 characters (${text.length}): ${text}`);
  if (!fresh(`e:${text}`, SHOW_MS)) return;
  usePillToasts.getState().push({ title: text, tone: "danger" }, { duration: SHOW_MS });
}

/** Info/success toast: one sentence of at most 90 characters (docs/spec VIS-22). */
export function toastInfo(title: string) {
  if (import.meta.env.DEV && title.length > 90) console.warn(`Toast longer than 90 characters (${title.length}): ${title}`);
  if (!fresh(`i:${title}`, SHOW_MS)) return;
  usePillToasts.getState().push({ title, tone: "success" }, { duration: SHOW_MS });
}
