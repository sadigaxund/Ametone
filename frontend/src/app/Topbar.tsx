import { useLayoutEffect, useRef, type ReactNode } from "react";
import { useSelecting } from "@/stores/selection";
import { SelectionBar } from "@/features/library/select/SelectionBar";
import { BookOpen, ChartColumn, Import, Library, Settings as SettingsIcon } from "lucide-react";
import { NavList, NavListItem } from "my-you-eye";
import { NowPlayingLogo } from "./NowPlayingLogo";
import { useCanEdit, useServerSaveMode, useSettingsAvailable } from "./configStore";
import type { ViewId } from "./router";
import { UI_SCALE_EVENT } from "@/util/useMediaQuery";
import { layoutBar } from "./topbarGlide";
import { startHash, useStartView } from "@/features/library/startView";
import { pageToTop } from "./pageScroll";
import { AccountButton } from "./AccountButton";
import { useEditTrack } from "@/stores/editTrack";
import { paths } from "@/features/library/route";

/** Sets `data-fit` on the bar to the widest of FITS that fits, measured, so the tabs are always whole. The classes below
 *  follow the attribute, without a React render. */
function useFit(box: React.RefObject<HTMLDivElement | null>, key: string) {
  const laid = useRef(false);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => layoutBar(el, false);
    layoutBar(el, laid.current); // a new tab or a new set of tabs animates; the first layout does not
    laid.current = true;
    let w = el.clientWidth;
    const ro = new ResizeObserver(() => {
      if (el.clientWidth !== w) {
        w = el.clientWidth;
        fit();
      }
    });
    ro.observe(el);
    window.addEventListener(UI_SCALE_EVENT, fit);
    // The display font arriving widens the wordmark. Only while it is still loading: once ready, this would run
    // straight after every tab change and cut its animation short.
    if (document.fonts && document.fonts.status !== "loaded") void document.fonts.ready.then(fit);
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
  const canEdit = useCanEdit();
  const tabs: Tab[] = [
    // In the Android app too. A listener has none (SET-45).
    ...(canEdit ? [{ id: "import" as const, label: "Import", icon: <Import aria-hidden className="size-4" /> }] : []),
    ...(serverSave ? [{ id: "library" as const, label: "Library", icon: <Library aria-hidden className="size-4" /> }] : []),
    { id: "study" as const, label: "Study", icon: <BookOpen aria-hidden className="size-4" /> },
    ...(serverSave ? [{ id: "stats" as const, label: "Stats", icon: <ChartColumn aria-hidden className="size-4" /> }] : []),
    ...(settings ? [{ id: "settings" as const, label: "Settings", icon: <SettingsIcon aria-hidden className="size-4" /> }] : []),
  ];
  // With a track open in the editor, Import is that track's page (it stays open until Save or Cancel).
  const editing = useEditTrack((s) => s.editing?.detail.id);
  const home = startHash(useStartView((s) => s.view));
  const box = useRef<HTMLDivElement>(null);
  const selecting = useSelecting();
  // The selection bar replaces the tabs: lay the bar out again either way.
  useFit(box, `${view}:${tabs.length}:${selecting}`);
  return (
    <header data-pane="bar" className="pt-safe-top fixed inset-x-0 top-0 z-[var(--z-dropdown)] border-b border-border bg-surface-opaque">
      <div ref={box} data-fit="full" data-topbar="" className="group/bar relative mx-auto flex h-[var(--topbar-h)] max-w-[var(--shell-max-w)] items-center gap-3 px-3 sm:gap-6 sm:px-6">
        {/* Tracks selected: the bar turns into the selection bar. */}
        {selecting ? <SelectionBar /> : <>
        {/* Every label fits: the two sides share the rest equally, so the tabs stand in the middle. */}
        <div className="flex shrink-0 items-center gap-2.5 group-data-[fit=full]/bar:flex-1">
          {/* 36 px, the drop alone: at 24 px in its tile the bars blurred together. Its bars show what
              plays; a tap pauses and resumes everything. */}
          <NowPlayingLogo home={home} className="size-9" />
          <a href={home} className="font-display text-lg font-extrabold text-fg no-underline group-data-[fit=icons]/bar:sr-only group-data-[fit=tight]/bar:sr-only">Ametone</a>
        </div>
        {/* Compact: at the right end. */}
        <NavList orientation="horizontal" indicator="slide" indicatorRounded aria-label="Main" className="ml-auto min-w-0">
          {tabs.map((t) => {
            const on = view === t.id;
            return (
              // Equal widths when every label fits; otherwise inactive tabs are icon-only and the active one keeps its
              // label (that goes too only when even this does not fit).
              <NavListItem
                key={t.id} onClick={on ? pageToTop : undefined} href={`#/${t.id === "import" && editing ? paths.edit(editing) : t.id}`} current={on} icon={t.icon} aria-label={t.label} title={t.label}
                className={`flex-none overflow-hidden justify-start px-3.5 group-data-[fit=full]/bar:w-32 group-data-[fit=full]/bar:justify-center ${on ? "" : "w-11"}`}
              >
                <span data-label="" className={`whitespace-nowrap ${on ? "group-data-[fit=icons]/bar:sr-only" : "sr-only group-data-[fit=full]/bar:not-sr-only"}`}>{t.label}</span>
              </NavListItem>
            );
          })}
        </NavList>
        <div className="contents group-data-[fit=full]/bar:flex group-data-[fit=full]/bar:flex-1 group-data-[fit=full]/bar:justify-end"><AccountButton /></div>
        </>}
      </div>
    </header>
  );
}
