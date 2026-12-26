// The desktop's small player (DSK-25): the large picture, the line and five buttons; a Study session shows its own.
import type { FocusEvent, PointerEvent, ReactNode } from "react";
import { AppWindow, Music, SkipBack, SkipForward } from "lucide-react";
import { Image } from "my-you-eye";
import { artistText, trackPicture, trackTitle } from "@/api";
import { desktop } from "@/app/desktop";
import { usePerformance } from "@/app/performance";
import { NowPlayingCover } from "@/features/player/NowPlayingBody";
import { PlayerButton, PlayerRow } from "@/features/player/PlayerFrame";
import { RoundPlay } from "@/features/player/RoundPlay";
import { SeekBar } from "@/features/player/SeekBar";
import { TitleMarquee } from "@/features/player/TitleMarquee";
import { FavoriteButton, PlayPauseButton, StepButtons } from "@/features/player/Transport";
import { RepeatButton, ShuffleButton } from "@/features/player/ModeButtons";
import { useStudyEntry } from "@/features/study/media";
import { usePlayer } from "@/stores/playerStore";

const OpenApp = () => <PlayerButton label="Open Ametone" onClick={() => void desktop?.showApp?.()}><AppWindow aria-hidden /></PlayerButton>;

function Head({ title, sub, heart }: { title: string; sub: string; heart?: ReactNode }) {
  return (
    <div className="flex min-w-0 items-center gap-1">
      <div className="flex min-w-0 flex-1 flex-col">
        <TitleMarquee className="text-base font-semibold">{title}</TitleMarquee>
        <TitleMarquee className="text-sm text-muted">{sub}</TitleMarquee>
      </div>
      {heart}
      <OpenApp />
    </div>
  );
}

const Blank = () => <div className="grid aspect-square w-full place-items-center rounded-ui bg-secondary text-muted"><Music aria-hidden className="size-1/4" /></div>;

/** The library's tooltips are drawn in the app's own window: here a button's name is the system's tooltip instead. */
const ownNames = (e: PointerEvent | FocusEvent) => {
  const button = (e.target as Element).closest("button");
  if (!button || ("buttons" in e && e.buttons)) return;
  e.stopPropagation();
  button.title = button.getAttribute("aria-label") ?? "";
};

export function MiniPlayer() {
  const track = usePlayer((s) => s.track);
  const study = useStudyEntry((s) => s.entry);
  const calm = usePerformance((s) => s.on);
  const back = study ? study.picture ?? (study.track ? trackPicture(study.track, 300) : "") : track ? trackPicture(track, 300) : "";
  return (
    <div data-mini-player="" onPointerMoveCapture={ownNames} onFocusCapture={ownNames} className="relative isolate w-full select-none overflow-hidden rounded-ui-lg border border-border bg-surface-opaque text-fg">
      {back && !calm && (
        <div aria-hidden className="mini-back absolute inset-0 -z-10 overflow-hidden"><div style={{ backgroundImage: `url(${JSON.stringify(back)})` }} /></div>
      )}
      <div className="flex flex-col gap-3 p-4">
        {study ? (
          <>
            <Image src={back} alt="" aspect="square" radius="md" loading="eager" fallback={<Music aria-hidden className="size-1/4" />} className="w-full" />
            <Head title={study.title} sub={study.sub} />
            <PlayerRow>
              <span className="size-control" />
              <PlayerButton label="Previous" disabled={!study.on.step} onClick={() => study.on.step?.(-1)}><SkipBack aria-hidden /></PlayerButton>
              <RoundPlay playing={study.playing} aria-label={study.playing ? "Pause" : "Play"} onClick={study.playing ? study.on.pause : study.on.play} />
              <PlayerButton label="Next" disabled={!study.on.step} onClick={() => study.on.step?.(1)}><SkipForward aria-hidden /></PlayerButton>
              <span className="size-control" />
            </PlayerRow>
          </>
        ) : track ? (
          <>
            <NowPlayingCover track={track} fade={false} />
            <Head title={trackTitle(track)} sub={artistText(track)} heart={!track.file && !track.share && !track.unresolved && <FavoriteButton />} />
            <SeekBar />
            <PlayerRow><ShuffleButton /><StepButtons><PlayPauseButton round /></StepButtons><RepeatButton /></PlayerRow>
          </>
        ) : (
          <><Blank /><Head title="Nothing Playing" sub="Pick a track in Ametone" /></>
        )}
      </div>
    </div>
  );
}
