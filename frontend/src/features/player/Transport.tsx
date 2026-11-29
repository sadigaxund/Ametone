import { useEffect, useState } from "react";
import { Heart, ListMusic, Pause, Play, SkipBack, SkipForward } from "lucide-react";
import { Button, Tooltip } from "my-you-eye";
import { usePlayer } from "@/stores/playerStore";
import { SleepMenu } from "./SleepMenu";
import { step, toggleFavorite, togglePlay } from "./playback";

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

export function PlayPauseButton({ size = "lg", round }: { size?: "lg" | "icon-sm"; round?: boolean }) {
  const playing = usePlayer((s) => s.playing);
  const loading = useLingering(usePlayer((s) => s.loading && s.playing), 250);
  const label = playing ? "Pause" : "Play";
  return (
    <Tooltip content={label}>
      <Button
        type="button"
        size={round ? "icon-lg" : size}
        shape={round ? "round" : "default"}
        className={size === "lg" && !round ? "w-14 px-0" : undefined}
        loading={loading}
        aria-label={label}
        onClick={togglePlay}
      >
        {playing ? <Pause aria-hidden /> : <Play aria-hidden />}
      </Button>
    </Tooltip>
  );
}

export function StepButtons({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Tooltip content="Previous">
        <Button type="button" variant="ghost-soft" shape="round" size="icon-sm" aria-label="Previous" onClick={() => step(-1)}>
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

/** Now Playing controls (layout A): previous / play / next, then heart, queue and sleep spread across a second row. */
export function Transport() {
  const favorite = usePlayer((s) => !!s.track?.favorite);
  const hasQueue = usePlayer((s) => s.queue.length > 0);
  const showQueue = usePlayer((s) => s.showQueue);
  const favLabel = favorite ? "Unfavorite" : "Favorite";
  const queueLabel = !hasQueue ? "Queue is empty" : showQueue ? "Hide up next" : "Show up next";
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-center gap-4">
        <StepButtons>
          <PlayPauseButton round />
        </StepButtons>
      </div>
      <div className="flex items-center justify-between">
        <Tooltip content={favLabel}>
          <Button size="icon-sm" variant="ghost-soft" shape="round" aria-pressed={favorite} aria-label={favLabel} onClick={() => void toggleFavorite()}>
            <HeartIcon on={favorite} />
          </Button>
        </Tooltip>
        <Tooltip content={queueLabel}>
          <Button
            size="icon-sm" variant="ghost-soft" shape="round" disabled={!hasQueue} aria-pressed={hasQueue && showQueue} aria-label={queueLabel}
            onClick={() => usePlayer.getState().patch({ showQueue: !showQueue })}
          >
            <ListMusic aria-hidden />
          </Button>
        </Tooltip>
        <SleepMenu />
      </div>
    </div>
  );
}
