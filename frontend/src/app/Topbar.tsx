import { useLayoutEffect, useRef, type ReactNode } from "react";
import { ChartColumn, Download, Library, Settings as SettingsIcon } from "lucide-react";
import { NavList, NavListItem } from "my-you-eye";
import logoUrl from "@/assets/logo-mark.svg"; // the drop alone: the dark tile vanishes on the dark bar
import { useServerSaveMode, useSettingsAvailable } from "./configStore";
import type { ViewId } from "./router";
import { UI_SCALE_EVENT } from "@/util/useMediaQuery";
import { publishTopbarFit } from "./topbarFit";
import { startHash, useStartView } from "@/features/library/startView";

/** How much the bar shows, widest first: every label; only the active label; that without the wordmark; icons only. */
const FITS = ["full", "active", "tight", "icons"] as const;

/** Try each fit, widest first, and keep the first under which nothing overflows (each try is one layout read). */
function fitBar(el: HTMLElement) {
  const nav = el.querySelector("nav");
  for (const f of FITS) {
    el.setAttribute("data-fit", f);
    if (el.scrollWidth <= el.clientWidth + 1 && (!nav || nav.scrollWidth <= nav.clientWidth + 1)) return publishTopbarFit(f);
  }
  publishTopbarFit("icons");
}

/**
 * Sets `data-fit` on the bar to the widest of FITS that fits, measured (not a breakpoint): the tabs must always be
 * whole, whatever the window width, Interface Size or font. The classes below follow the attribute, so trying each
 * fit is a synchronous layout read, no React render.
 */
function useFit(box: React.RefObject<HTMLDivElement | null>, key: string) {
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => fitBar(el);
    fit();
    let w = el.clientWidth;
    const ro = new ResizeObserver(() => {
      if (el.clientWidth !== w) {
        w = el.clientWidth;
        fit();
      }
    });
    ro.observe(el);
    window.addEventListener(UI_SCALE_EVENT, fit);
    void document.fonts?.ready.then(fit); // the display font arriving widens the wordmark
    return () => {
      ro.disconnect();
      window.removeEventListener(UI_SCALE_EVENT, fit);
    };
  }, [box, key]);
}

interface Props {
  view: ViewId;
}

interface Tab {
  id: ViewId;
  label: string;
  icon: ReactNode;
}

export function Topbar({ view }: Props) {
  const serverSave = useServerSaveMode();
  const settings = useSettingsAvailable();
  const tabs: Tab[] = [
    { id: "download", label: "Download", icon: <Download aria-hidden className="size-4" /> },
    ...(serverSave
      ? [
          { id: "library" as const, label: "Library", icon: <Library aria-hidden className="size-4" /> },
          { id: "stats" as const, label: "Stats", icon: <ChartColumn aria-hidden className="size-4" /> },
        ]
      : []),
    ...(settings ? [{ id: "settings" as const, label: "Settings", icon: <SettingsIcon aria-hidden className="size-4" /> }] : []),
  ];
  const home = startHash(useStartView((s) => s.view));
  const box = useRef<HTMLDivElement>(null);
  useFit(box, `${view}:${tabs.length}`);
  return (
    <header className="pt-safe-top fixed inset-x-0 top-0 z-[var(--z-dropdown)] border-b border-border bg-surface-opaque">
      <div ref={box} data-fit="full" className="group/bar mx-auto flex h-[var(--topbar-h)] max-w-6xl items-center gap-3 px-3 sm:gap-6 sm:px-6">
        <a href={home} aria-label="Ametone, go to the Library" className="flex shrink-0 items-center gap-2.5 text-fg no-underline">
          {/* 36 px, the drop alone: at 24 px in its tile the bars blurred together (user 2026-12-02). */}
          <img src={logoUrl} alt="" className="size-9" />
          <span className="font-display text-lg font-extrabold group-data-[fit=icons]/bar:sr-only group-data-[fit=tight]/bar:sr-only">Ametone</span>
        </a>
        {/* Right-aligned in the same centred column as the logo, so both sit the same distance from the edges. */}
        <NavList orientation="horizontal" aria-label="Main" className="ml-auto min-w-0">
          {tabs.map((t) => {
            const on = view === t.id;
            return (
              // Equal widths when every label fits; otherwise inactive tabs are icon-only and the active one keeps its
              // label (that goes too only when even this does not fit).
              <NavListItem
                key={t.id} href={`#/${t.id}`} current={on} icon={t.icon} aria-label={t.label} title={t.label}
                className={`justify-center group-data-[fit=full]/bar:w-32 group-data-[fit=full]/bar:flex-none ${on ? "flex-none" : "w-11 flex-none"}`}
              >
                <span className={`whitespace-nowrap ${on ? "group-data-[fit=icons]/bar:sr-only" : "sr-only group-data-[fit=full]/bar:not-sr-only"}`}>{t.label}</span>
              </NavListItem>
            );
          })}
        </NavList>
      </div>
    </header>
  );
}
