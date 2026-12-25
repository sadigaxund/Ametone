import { useEffect, useState } from "react";
import { Heart, Import, ListMusic, Pause, SkipBack, SkipForward } from "lucide-react";
import { PlayIcon } from "./PlayIcon";
import { RoundPlay } from "./RoundPlay";
import { Button, Tooltip } from "my-you-eye";
import type { LibraryItem } from "@/api";
import { useCanEdit } from "@/app/configStore";
import { usePlayer } from "@/stores/playerStore";
import { DevicesMenu } from "./DevicesMenu";
import { importOpenedFile } from "./openedFile";
import { PlayerMenu } from "./PlayerMenu";
import { SleepMenu } from "./SleepMenu";
import { RepeatButton, ShuffleButton } from "./ModeButtons";
import { previousOrRestart, step, toggleFavorite, togglePlay } from "./playback";

/** `on` only once it has stayed true for `ms` (a quick seek on a cached file never flashes the spinner). */
function useLingering(on: boolean, ms: number): boolean {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!on) return;
    const t = setTimeout(() => setShown(true), ms);
    return () => {
      clearTimeout(t);
      setShown(false);
    };
  }, [on, ms]);
  return on && shown;
}

/** `bare`: the icon alone (the phone's island player): no fill, a light highlight when pressed. */
export function PlayPauseButton({ size = "lg", round, bare }: { size?: "lg" | "icon-sm"; round?: boolean; bare?: boolean }) {
  const playing = usePlayer((s) => s.playing);
  const loading = useLingering(usePlayer((s) => s.loading && s.playing), 250);
  const label = playing ? "Pause" : "Play";
  if (round) return <Tooltip content={label}><RoundPlay playing={playing} blur={false} loading={loading} aria-label={label} data-keys-first="" onClick={togglePlay} /></Tooltip>;
  return (
    <Tooltip content={label}>
      <Button
        type="button"
        variant={bare ? "ghost" : "secondary"}
        size={bare ? "icon" : size}
        className={size === "lg" && !bare ? "w-14 px-0" : undefined}
        blur={false}
        loading={loading}
        aria-label={label}
        data-keys-first=""
        onClick={togglePlay}
      >
        {playing ? <Pause aria-hidden className="fill-current" /> : <PlayIcon />}
      </Button>
    </Tooltip>
  );
}

export function StepButtons({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Tooltip content="Previous">
        <Button type="button" variant="ghost-soft" shape="round" size="icon-sm" aria-label="Previous" onClick={previousOrRestart}>
          <SkipBack aria-hidden />
        </Button>
      </Tooltip>
      {children}
      <Tooltip content="Next">
        <Button type="button" variant="ghost-soft" shape="round" size="icon-sm" aria-label="Next" onClick={() => step(1)}>
          <SkipForward aria-hidden />
        </Button>
      </Tooltip>
    </>
  );
}

/** Heart in the player and in track lists: outline when off, filled accent when on, no ring (player on/off rule). */
export function HeartIcon({ on }: { on: boolean }) {
  return <Heart aria-hidden className={on ? "fill-current text-primary" : undefined} />;
}

/** Heart for the playing track; sits beside the title. */
export function FavoriteButton() {
  const favorite = usePlayer((s) => !!s.track?.favorite);
  const label = favorite ? "Unfavorite" : "Favorite";
  return (
    <Tooltip content={label}>
      <Button size="icon-sm" variant="ghost-soft" shape="round" aria-pressed={favorite} aria-label={label} onClick={() => void toggleFavorite()}>
        <HeartIcon on={favorite} />
      </Button>
    </Tooltip>
  );
}

/** In the heart's place for a file opened with the app (PLY-47), for those who may import. */
export function ImportFileButton({ track }: { track: LibraryItem }) {
  const canEdit = useCanEdit();
  if (!canEdit) return null;
  return (
    <Tooltip content="Import">
      <Button size="icon-sm" variant="ghost-soft" shape="round" aria-label="Import" onClick={() => importOpenedFile(track)}>
        <Import aria-hidden />
      </Button>
    </Tooltip>
  );
}

/** Now Playing controls: shuffle, previous, play, next, repeat; sleep and "Up next" under them. `queue`: the full
 *  player's own Up Next panel; without it the button shows the queue under the controls. `onLeave` closes a player that covers the page. */
export function Transport({ queue, onLeave }: { queue?: { open: boolean; toggle: () => void }; onLeave?: () => void }) {
  const hasQueue = usePlayer((s) => s.queue.length > 0);
  const showQueue = usePlayer((s) => s.showQueue);
  const shown = queue ? queue.open : hasQueue && showQueue;
  const queueLabel = queue ? (queue.open ? "Hide up next" : "Show up next") : !hasQueue ? "Queue is empty" : showQueue ? "Hide up next" : "Show up next";
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between">
        <ShuffleButton />
        <StepButtons>
          <PlayPauseButton round />
        </StepButtons>
        <RepeatButton />
      </div>
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1">
          <PlayerMenu onLeave={onLeave} />
          <SleepMenu />
        </span>
        <span className="flex items-center gap-1">
          <DevicesMenu />
          <Tooltip content={queueLabel}>
          <Button
            size="icon-sm" variant="ghost-soft" shape="round" disabled={!queue && !hasQueue} aria-pressed={shown} aria-label={queueLabel}
            data-queue-toggle="" indicator={hasQueue}
            onClick={() => (queue ? queue.toggle() : usePlayer.getState().patch({ showQueue: !showQueue }))}
          >
            <ListMusic aria-hidden />
          </Button>
          </Tooltip>
        </span>
      </div>
    </div>
  );
}
