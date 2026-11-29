import { useEffect, useRef } from "react";
import { NavList, NavListItem } from "my-you-eye";
import logoUrl from "@/assets/logo.svg";
import { useServerSaveMode, useSettingsAvailable } from "./configStore";
import type { ViewId } from "./router";

interface Props {
  view: ViewId;
}

export function Topbar({ view }: Props) {
  const serverSave = useServerSaveMode();
  const settings = useSettingsAvailable();
  const bar = useRef<HTMLElement>(null);
  // The nav scrolls on narrow screens: keep the current tab in view (e.g. Settings at 360 px).
  useEffect(() => {
    bar.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ inline: "nearest", block: "nearest" });
  }, [view, serverSave]);
  return (
    <header ref={bar} className="pt-safe-top fixed inset-x-0 top-0 z-[var(--z-dropdown)] border-b border-border bg-surface-opaque">
      <div className="mx-auto flex h-[var(--topbar-h)] max-w-6xl items-center gap-3 px-3 sm:gap-6 sm:px-6">
        <a href="#/download" className="flex shrink-0 items-center gap-2 text-fg no-underline">
          <img src={logoUrl} alt="" className="size-6" />
          <span className="font-display text-lg font-extrabold">Youtify</span>
        </a>
        <NavList
          orientation="horizontal"
          aria-label="Main"
          className="hide-scrollbar min-w-0 flex-1 overflow-x-auto"
        >
          <NavListItem href="#/download" current={view === "download"}>
            Download
          </NavListItem>
          {serverSave && (
            <NavListItem href="#/library" current={view === "library"}>
              Library
            </NavListItem>
          )}
          {settings && (
            <NavListItem href="#/settings" current={view === "settings"}>
              Settings
            </NavListItem>
          )}
        </NavList>
      </div>
    </header>
  );
}
