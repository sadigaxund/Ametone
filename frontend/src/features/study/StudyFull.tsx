import { useEffect, useRef, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { useBackToClose } from "@/util/useBackToClose";
import { usePicture } from "./PicturePanel";
import { setFull, useStudy } from "./session";
import { Timer } from "./Timer";

const LAYER = "[data-radix-popper-content-wrapper], [role=dialog]:not([data-study-full]), [role=alertdialog]";

/** The big view while a session runs: the picture over the whole window, the timer and the island (`children`). The arrow,
 *  Esc and Back leave it; the timer runs on. */
export function StudyFull({ children }: { children: ReactNode }) {
  const open = useStudy((s) => s.full && !!s.s);
  const box = useRef<HTMLDivElement>(null);
  const url = usePicture();
  const close = () => setFull(false);
  useBackToClose(open, close);
  useEffect(() => {
    if (!open) return;
    const from = document.activeElement as HTMLElement | null, root = document.documentElement;
    const behind = [document.getElementById("app-main"), document.querySelector<HTMLElement>("header[data-pane=bar]"), document.querySelector<HTMLElement>("[data-np-panel]")];
    behind.forEach((e) => e && (e.inert = true));
    root.setAttribute("data-study-full", "");
    box.current?.focus();
    const key = (e: KeyboardEvent) => { if (e.key === "Escape" && !e.defaultPrevented && !document.querySelector(LAYER)) close(); };
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("keydown", key);
      root.removeAttribute("data-study-full");
      behind.forEach((e) => e && (e.inert = false));
      if (from?.isConnected) from.focus();
    };
  }, [open]);
  if (!open) return children;
  return (
    <div ref={box} role="dialog" aria-modal="true" aria-label="Study" data-study-full tabIndex={-1} className="study-full study-picture" style={{ backgroundImage: `url("${url}")` }}>
      <button type="button" aria-label="Leave Full Screen" title="Leave Full Screen" className="study-leave" onClick={close}><ChevronDown aria-hidden /></button>
      <Timer />
      {children}
    </div>
  );
}
