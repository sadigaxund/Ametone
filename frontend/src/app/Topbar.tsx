import type { ReactNode } from "react";
import { ChartColumn, Download, Library, Settings as SettingsIcon } from "lucide-react";
import { NavList, NavListItem } from "my-you-eye";
import logoUrl from "@/assets/logo-mark.svg"; // the drop alone: the dark tile vanishes on the dark bar
import { useServerSaveMode, useSettingsAvailable } from "./configStore";
import type { ViewId } from "./router";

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
  return (
    <header className="pt-safe-top fixed inset-x-0 top-0 z-[var(--z-dropdown)] border-b border-border bg-surface-opaque">
      <div className="mx-auto flex h-[var(--topbar-h)] max-w-6xl items-center gap-3 px-3 sm:gap-6 sm:px-6">
        <a href="#/library" aria-label="Ametone, go to the Library" className="flex shrink-0 items-center gap-2.5 text-fg no-underline">
          {/* 36 px, the drop alone: at 24 px in its tile the bars blurred together (user 2026-12-02). */}
          <img src={logoUrl} alt="" className="size-9" />
          <span className="font-display text-lg font-extrabold">Ametone</span>
        </a>
        <NavList orientation="horizontal" aria-label="Main" className="min-w-0 flex-1">
          {tabs.map((t) => {
            const on = view === t.id;
            return (
              // Equal widths; on a phone inactive tabs are icon-only and the active one takes the spare width.
              <NavListItem
                key={t.id} href={`#/${t.id}`} current={on} icon={t.icon} aria-label={t.label} title={t.label}
                className={`justify-center sm:w-32 sm:flex-none ${on ? "max-sm:flex-1" : "max-sm:w-11 max-sm:flex-none"}`}
              >
                <span className={on ? "whitespace-nowrap" : "whitespace-nowrap max-sm:sr-only"}>{t.label}</span>
              </NavListItem>
            );
          })}
        </NavList>
      </div>
    </header>
  );
}
