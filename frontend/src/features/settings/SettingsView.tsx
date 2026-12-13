import { useEffect, useRef, useState, type ReactNode } from "react";
import { AudioLines, Blend, HardDriveDownload, Library, Monitor, Puzzle, Server, UserRound, Share2 } from "lucide-react";
import { Card, CardContent, NavList, NavListItem } from "my-you-eye";
import { useConfig, useIsServerAdmin, useRemoteLibrary, useServerSaveMode } from "@/app/configStore";
import { desktop } from "@/app/desktop";
import { useCompactChrome } from "@/app/topbarFit";
import { AmbienceSection } from "@/features/ambient/AmbienceSection";
import { PlaybackSection } from "./PlaybackSection";
import { DisplaySection } from "./DisplaySection";
import { LibrarySection } from "./LibrarySection";
import { PluginsSection } from "./PluginsSection";
import { AccountSection } from "./AccountSection";
import { PhoneLibrarySection } from "./PhoneLibrarySection";
import { SharingSection } from "./SharingSection";
import { APP_BUILD } from "@/app/appBuild";
import { isPhoneLibrary } from "@/api/server";
import { ServerStorageSection } from "./ServerStorageSection";
import { StorageSection } from "./StorageSection";

interface Entry {
  id: string;
  label: string;
  icon: ReactNode;
  body: ReactNode;
}

/**
 * `#/settings` (Settings rework): one card per section; an index on the left that scrolls to a section and marks the
 * one in view; on a phone the index is a row of chips. Sections that do not apply here are left out.
 */
/** Quiet version line at the end of Settings (SET-49): this app or page, then the server its library is on. Without a
 *  server (the phone's own library, the desktop app's own folder) only the first. */
function VersionLine() {
  const server = useConfig((s) => {
    const c = s.config;
    if (!c) return undefined;
    return c.owner_version ?? c.server_version ?? (desktop || isPhoneLibrary() ? undefined : c.version);
  });
  return (
    <p className="m-0 text-center text-xs text-muted tabular-nums">
      Client {__AMETONE_VERSION__}{server ? ` · Server ${server}` : ""}
    </p>
  );
}

export function SettingsView() {
  const loaded = useConfig((s) => s.status === "ready" || s.status === "failed"); // failed: shown as before (server address, sign-in)
  // Nothing until the server's config is here: its sections depend on it, and so do the header's tabs, which decide
  // whether the side index shows (before, a phone's first start showed the index for a moment, 2026-12-07).
  return loaded ? <SettingsPage /> : null;
}

function SettingsPage() {
  const library = useServerSaveMode();
  const remote = useRemoteLibrary();
  const admin = useIsServerAdmin(); // what only an admin can change, only an admin sees (SET-45)
  const libMode = useConfig((s) => s.config?.library?.mode);
  const phone = libMode === "phone";
  // The app on a processing-only server: the phone's library, plus that server's plugins and sign-in.
  const processing = useConfig((s) => !!s.config?.processing);
  const onServer = !APP_BUILD || !phone || processing;
  // Compact together with the header: a side index beside a narrow column leaves the sections cramped.
  const mobile = useCompactChrome();
  const entries: Entry[] = [
    // Display and Ambience first: the ones changed most (user 2026-12-02).
    { id: "display", label: "Display", icon: <Monitor aria-hidden className="size-4" />, body: <DisplaySection /> },
    { id: "ambience", label: "Ambience", icon: <AudioLines aria-hidden className="size-4" />, body: <AmbienceSection /> },
    // No library, no player and nothing to keep offline (a plugin-only server's page).
    ...(library || desktop ? [{ id: "playback", label: "Playback", icon: <Blend aria-hidden className="size-4" />, body: <PlaybackSection /> }] : []),
    ...(desktop || libMode === "remote" || (library && !APP_BUILD) ? [{ id: "library", label: "Library", icon: <Library aria-hidden className="size-4" />, body: <LibrarySection /> }] : []),
    // The desktop app with its own music folder needs no offline storage (its tracks are already on this computer).
    // The Android app beside a server keeps copies too (docs/plan.md 15.8); its own phone library needs none.
    ...((library || remote) && (!desktop || remote) && !(APP_BUILD && phone)
      ? [{ id: "storage", label: "Storage & Offline", icon: <HardDriveDownload aria-hidden className="size-4" />, body: <StorageSection /> }]
      : []),
    ...(APP_BUILD ? [{ id: "phone", label: "Library", icon: <Library aria-hidden className="size-4" />, body: <PhoneLibrarySection /> }] : []),
    ...(admin && library && !remote && !phone ? [{ id: "server", label: "Server Storage", icon: <Server aria-hidden className="size-4" />, body: <ServerStorageSection /> }] : []),
    ...(admin && library && !remote && !phone ? [{ id: "sharing", label: "Sharing", icon: <Share2 aria-hidden className="size-4" />, body: <SharingSection /> }] : []),
    // The Android app shows plugin sources too (owner, 2026-12-08), so it manages a server's plugins as well.
    ...(admin && onServer ? [{ id: "plugins", label: "Plugins", icon: <Puzzle aria-hidden className="size-4" />, body: <PluginsSection /> }] : []),
    // The desktop app talks to its own local server (closed to all but its window); sign-in does not apply there yet.
    ...(!desktop && (!phone || processing) ? [{ id: "account", label: "Account", icon: <UserRound aria-hidden className="size-4" />, body: <AccountSection /> }] : []),
  ];
  const [current, pick] = useSectionInView(entries.map((e) => e.id));
  const go = (id: string) => {
    pick(id); // the clicked section stays marked while the page scrolls (and when it cannot scroll that far)
    document.getElementById(`settings-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const nav = (
    <NavList aria-label="Settings sections" orientation="vertical">
      {entries.map((e) => (
        <NavListItem key={e.id} icon={e.icon} current={current === e.id} currentType="true" onSelect={() => go(e.id)}>
          <span className="whitespace-nowrap">{e.label}</span>
        </NavListItem>
      ))}
    </NavList>
  );
  return (
    // The sections are centred on the page and the index hangs to their left, so the eye stays in the middle; when the
    // window is too narrow for that, the index keeps its 11rem and the sections move right only as much as needed.
    <div className={mobile ? "mx-auto flex min-w-0 max-w-3xl flex-col gap-4" : "grid grid-cols-[minmax(12.5rem,1fr)_minmax(0,44rem)_minmax(0,1fr)] items-start"}>
      {/* The index only beside the sections; compact, the sections just follow one another (user 2026-12-02). */}
      {!mobile && <aside className="sticky top-[calc(var(--topbar-h)+var(--spacing-safe-top)+1.5rem)] mr-6 w-44 justify-self-end">{nav}</aside>}
      <div className="flex min-w-0 flex-col gap-4">
        <h1 className="m-0 font-display text-xl font-bold">Settings</h1>
        {entries.map((e) => (
          <Card key={e.id} id={`settings-${e.id}`} className="min-w-0 scroll-mt-[calc(var(--topbar-h)+1rem)]">
            <CardContent size="lg" className="min-w-0">{e.body}</CardContent>
          </Card>
        ))}
        <VersionLine />
      </div>
    </div>
  );
}

/** Which section the reader is at: the last one whose top has passed a line 30% down the window. */
function useSectionInView(ids: string[]): [string | null, (id: string) => void] {
  const [current, setCurrent] = useState<string | null>(ids[0] ?? null);
  const picked = useRef<{ id: string; until: number } | null>(null);
  const key = ids.join(",");
  useEffect(() => {
    const list = key.split(",").filter(Boolean);
    const onScroll = () => {
      // After a click the picked section wins until the user scrolls by hand (or 1.5 s of smooth scrolling pass).
      const p = picked.current;
      if (p && performance.now() < p.until) return setCurrent(p.id);
      picked.current = null;
      const line = window.innerHeight * 0.3;
      let found = list[0] ?? null;
      for (const id of list) {
        const el = document.getElementById(`settings-${id}`);
        if (el && el.getBoundingClientRect().top <= line) found = id;
      }
      // At the very bottom the last section counts, even when it is too short to reach the line.
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) found = list[list.length - 1] ?? found;
      setCurrent(found);
    };
    const byHand = () => (picked.current = null);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    window.addEventListener("wheel", byHand, { passive: true });
    window.addEventListener("touchmove", byHand, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      window.removeEventListener("wheel", byHand);
      window.removeEventListener("touchmove", byHand);
    };
  }, [key]);
  const pick = (id: string) => {
    picked.current = { id, until: performance.now() + 1500 };
    setCurrent(id);
  };
  return [current, pick];
}
