// Local stand-in until my-you-eye ships Pill toasts.
// Upstream: sadigaxund/my-you-eye#TBD (not filed yet; the owner decides what is filed)
// A small pill centred under the page's top bar, as wide as its text, with a status mark centred on the text and no
// close button. Each pill leaves by itself after `duration` and never pauses (hover, focus, tap, a blurred window);
// a tap or a swipe up dismisses it early. The text wraps (never cut); it drops in and leaves upward.
import { useRef, type KeyboardEvent, type PointerEvent } from "react";
import { create } from "zustand";

export type PillTone = "success" | "danger";

export interface PillToast {
  id: number;
  title: string;
  detail?: string;
  tone: PillTone;
  /** Set while it plays its leaving motion. */
  leaving?: boolean;
}

interface PillStore {
  toasts: PillToast[];
  push: (t: Omit<PillToast, "id" | "leaving">, opts?: { duration?: number; max?: number }) => void;
  dismiss: (id: number) => void;
}

const LEAVE_MS = 300; // = --duration-slow
let nextId = 1;

export const usePillToasts = create<PillStore>((set, get) => ({
  toasts: [],
  push: (t, opts) => {
    const id = nextId++;
    const max = opts?.max ?? 3;
    // Over the limit, the oldest leave with their own motion (never vanish).
    const live = get().toasts.filter((x) => !x.leaving);
    live.slice(0, Math.max(0, live.length + 1 - max)).forEach((x) => get().dismiss(x.id));
    set((s) => ({ toasts: [...s.toasts, { ...t, id }] }));
    // A plain timer: nothing pauses it.
    setTimeout(() => get().dismiss(id), opts?.duration ?? 3000);
  },
  dismiss: (id) => {
    const cur = get().toasts.find((x) => x.id === id);
    if (!cur || cur.leaving) return;
    set((s) => ({ toasts: s.toasts.map((x) => (x.id === id ? { ...x, leaving: true } : x)) }));
    setTimeout(() => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })), LEAVE_MS);
  },
}));

function Mark({ tone }: { tone: PillTone }) {
  return (
    <span
      aria-hidden
      className={`flex size-5 shrink-0 items-center justify-center rounded-full ${tone === "danger" ? "bg-danger text-danger-fg" : "bg-success text-success-fg"}`}
    >
      {tone === "danger" ? (
        <svg viewBox="0 0 20 20" className="size-3" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
          <path d="M10 4.5v6.5M10 15.2v.1" />
        </svg>
      ) : (
        <svg viewBox="0 0 20 20" className="size-3" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4.5 10.5l3.5 3.5 7.5-8" />
        </svg>
      )}
    </span>
  );
}

function Pill({ toast, onDismiss }: { toast: PillToast; onDismiss: (id: number) => void }) {
  const start = useRef<{ y: number; done: boolean } | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const down = (e: PointerEvent) => {
    start.current = { y: e.clientY, done: false };
    ref.current?.setPointerCapture?.(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    const s = start.current;
    if (s && !s.done && e.clientY - s.y < -16) {
      s.done = true;
      onDismiss(toast.id);
    }
  };
  const up = (e: PointerEvent) => {
    const s = start.current;
    start.current = null;
    if (s && !s.done && Math.abs(e.clientY - s.y) < 10) onDismiss(toast.id);
  };
  const key = (e: KeyboardEvent) => {
    if (e.key === "Escape" || e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onDismiss(toast.id);
    }
  };
  return (
    <div
      ref={ref}
      role={toast.tone === "danger" ? "alert" : "status"}
      aria-live={toast.tone === "danger" ? "assertive" : "polite"}
      tabIndex={0}
      data-toast-tone={toast.tone}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={() => (start.current = null)}
      onKeyDown={key}
      className={`pointer-events-auto flex w-fit max-w-[min(92vw,28rem)] touch-none select-none items-center gap-2.5 rounded-full border border-border bg-surface-opaque px-4 py-2 text-sm text-fg shadow-elevated outline-none focus-visible:ring-2 focus-visible:ring-primary ${toast.leaving ? "pill-toast-out" : "pill-toast-in"}`}
    >
      <Mark tone={toast.tone} />
      <span className="min-w-0 break-words text-left">
        <span className="font-medium">{toast.title}</span>
        {toast.detail ? <span className="block text-muted">{toast.detail}</span> : null}
      </span>
    </div>
  );
}

/** Mount once near the root. `top` is the offset of the first pill from the viewport's top edge (a CSS length). */
export function PillToaster({ toasts, onDismiss, top }: { toasts: PillToast[]; onDismiss: (id: number) => void; top: string }) {
  return (
    <div
      className="pointer-events-none fixed inset-x-0 z-[var(--z-toast)] flex flex-col items-center"
      style={{ top }}
    >
      {/* Each pill sits in a slot whose height closes as it leaves, so the ones below slide up instead of jumping. */}
      {toasts.map((t) => (
        <div key={t.id} className={`pill-toast-slot ${t.leaving ? "pill-toast-slot-closing" : ""}`}>
          <div className="pill-toast-slot-inner">
            <Pill toast={t} onDismiss={onDismiss} />
          </div>
        </div>
      ))}
    </div>
  );
}
