// The small player's window: opened by this page and drawn from it, so it is the same player and needs no copy of its state.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { desktop } from "@/app/desktop";
import { noteUse } from "@/features/player/idleStop";
import { sameLook } from "./styles";
import { MiniPlayer } from "./MiniPlayer";

export function MiniWindow() {
  const [win, setWin] = useState<Window | null>(null);
  const [asked, setAsked] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    desktop?.onMini?.(() => {
      setWin((w) => (w && !w.closed ? w : window.open("about:blank", "ametone-mini")));
      setAsked((n) => n + 1);
    });
  }, []);
  useLayoutEffect(() => (win ? sameLook(win) : undefined), [win]);
  useEffect(() => {
    if (!win) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") void desktop?.hideMini?.(); };
    const used = () => void noteUse();
    const gone = () => win.close(); // this page goes (a reload): its window with it
    win.addEventListener("keydown", esc);
    for (const t of ["pointerdown", "keydown", "wheel"]) win.addEventListener(t, used, { passive: true });
    window.addEventListener("pagehide", gone);
    return () => window.removeEventListener("pagehide", gone);
  }, [win]);
  // Shown once it is drawn, in its own height; a longer or shorter content sizes it again.
  useEffect(() => {
    if (!win || !asked) return;
    const fit = () => { if (box.current) void desktop?.showMini?.(Math.ceil(box.current.getBoundingClientRect().height)); };
    const t = setTimeout(fit, 120);
    const seen = new (win as Window & typeof globalThis).ResizeObserver(() => { if (win.document.visibilityState === "visible") fit(); });
    if (box.current) seen.observe(box.current);
    return () => { clearTimeout(t); seen.disconnect(); };
  }, [win, asked]);
  return win && createPortal(<div ref={box}><MiniPlayer /></div>, win.document.body);
}
