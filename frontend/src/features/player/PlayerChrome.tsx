import { useEffect } from "react";
import { useRoute } from "@/app/router";
import { useServerSaveMode } from "@/app/configStore";
import { usePlayer } from "@/stores/playerStore";
import { useIsMobile, useMinWidthRem } from "@/util/useMediaQuery";

const PANEL_MIN_REM = 72;
import { initPlayer } from "./events";
import { startReports } from "./reports";
import { startShared } from "./stream";
import { playOpenedFile, useOpenedFile } from "./openedFile";
import { startKeepingList } from "./keepList";
import { startModes } from "./modes";
import { restoreResume } from "./restore";
import { controlReady } from "./controlling";
import { MiniBar } from "./MiniBar";
import { NowPlayingPanel } from "./NowPlayingPanel";
import { PlayerSheet } from "./PlayerSheet";
import { FullPlayer } from "./FullPlayer";
import { IdleCover } from "./IdleCover";
import { StudyFull } from "@/features/study/StudyFull";
import { StudyIsland } from "@/features/study/StudyIsland";
import { useStudyIsland } from "@/features/study/study";
import { useImportOpen } from "@/features/download/island/importOpen";
import { ImportIsland } from "@/features/download/island/ImportIsland";

const set = (name: string, value: string | null) => {
  const root = document.documentElement;
  if (value === null) root.removeAttribute(name);
  else root.setAttribute(name, value);
};

/** The player's UI, mounted once in the shell. Phone: island and sheet. Desktop: the panel in the library, the island
 *  elsewhere; both open the full player. */
export function PlayerChrome() {
  const { view } = useRoute();
  const mobile = useIsMobile();
  const serverSave = useServerSaveMode();
  const hasTrack = usePlayer((s) => s.track !== null);
  const expanded = usePlayer((s) => s.expanded);
  const patch = usePlayer((s) => s.patch);

  useEffect(() => {
    initPlayer();
    startModes();
  }, []);
  useEffect(() => {
    if (!serverSave) return;
    // Shared playback across devices: follow the server, report while this device plays.
    startShared();
    startReports();
    startKeepingList();
    void restoreResume().finally(controlReady);
  }, [serverSave]);
  const opened = useOpenedFile((s) => s.uri);
  useEffect(() => {
    if (!opened) return;
    useOpenedFile.setState({ uri: null });
    void playOpenedFile(opened);
  }, [opened]);

  // The panel needs room for a usable list beside it (sidebar 14rem + list 30rem + panel); else the bottom bar.
  const roomForPanel = useMinWidthRem(PANEL_MIN_REM);
  const showPanel = !mobile && roomForPanel && view === "library";
  const open = useImportOpen(); // a song open in Import: the island is that song's
  const study = useStudyIsland(); // a session runs: the island is Study's, in the library beside the panel too
  const showBar = open ? open !== "wait" : study || (hasTrack && !showPanel);
  // Layout hooks for the shell: bottom inset under the bar, right inset beside the panel.
  useEffect(() => {
    set("data-player-bar", showBar ? "" : null);
    set("data-player-island", showBar && mobile ? "" : null);
    set("data-player-panel", showPanel ? "" : null);
    return () => {
      set("data-player-bar", null);
      set("data-player-island", null);
      set("data-player-panel", null);
    };
  }, [showBar, showPanel, mobile]);
  useEffect(() => {
    if (expanded && !hasTrack) patch({ expanded: false });
  }, [expanded, hasTrack, patch]);

  const importing = showBar && open ? <ImportIsland phone={open === "phone"} mobile={mobile} /> : null;
  const studying = study ? <StudyIsland mobile={mobile} /> : null;
  if (!mobile) {
    return (
      <>
        {showPanel && (
          <div data-np-panel="" className="fixed top-[calc(var(--topbar-h)+var(--spacing-safe-top)+1.5rem)] right-[var(--np-panel-right)] z-[var(--z-base)] max-h-[calc(100dvh-var(--topbar-h)-var(--spacing-safe-top)-3rem)] w-[var(--np-panel-w)] flex flex-col overflow-y-auto">
            <NowPlayingPanel onOpen={() => patch({ expanded: true })} />
          </div>
        )}
        <StudyFull>{importing ?? studying ?? (showBar && <MiniBar variant="dock" onOpen={() => patch({ expanded: true })} />)}</StudyFull>
        <FullPlayer />
        <IdleCover />
      </>
    );
  }
  if (importing || studying || !showBar) return <><StudyFull>{importing ?? studying}</StudyFull><IdleCover /></>;
  return (
    <>
      <IdleCover />
      <StudyFull><MiniBar variant="sheet" onOpen={() => patch({ expanded: true })} /></StudyFull>
      <PlayerSheet />
    </>
  );
}
