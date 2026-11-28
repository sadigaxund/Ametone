import { Heart, Pause, Play, SkipBack, SkipForward } from "lucide-react";
import { Button, Tooltip } from "my-you-eye";
import { usePlayer } from "@/stores/playerStore";
import { SleepMenu } from "./SleepMenu";
import { step, toggleFavorite, togglePlay } from "./playback";

export function PlayPauseButton({ size = "lg" }: { size?: "lg" | "icon-sm" }) {
  const playing = usePlayer((s) => s.playing);
  const loading = usePlayer((s) => s.loading && s.playing);
  const label = playing ? "Pause" : "Play";
  return (
    <Tooltip content={label}>
      <Button
        type="button"
        size={size}
        className={size === "lg" ? "w-14 px-0" : undefined}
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

/** Favorite, previous, play/pause, next, sleep (np-controls). */
export function Transport() {
  const favorite = usePlayer((s) => !!s.track?.favorite);
  const favLabel = favorite ? "Unfavorite" : "Favorite";
  return (
    <div className="flex items-center justify-center gap-3">
      <Tooltip content={favLabel}>
        <Button
          size="icon-sm"
          variant="ghost-soft"
          shape="round"
          pressedVariant="ghost-soft"
          pressed={favorite}
          aria-label={favLabel}
          onPressedChange={() => void toggleFavorite()}
        >
          <Heart aria-hidden className={favorite ? "fill-current" : undefined} />
        </Button>
      </Tooltip>
      <StepButtons>
        <PlayPauseButton />
      </StepButtons>
      <SleepMenu />
    </div>
  );
}
