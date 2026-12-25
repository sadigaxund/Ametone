import { CloudRain, ListMusic, Pause, Radio, SkipBack, SkipForward, Square, VolumeX, type LucideIcon } from "lucide-react";
import { Button, Spinner, Tooltip } from "my-you-eye";
import { Island } from "@/app/Island";
import { OpenArea } from "@/features/player/MiniBar";
import { PlayerCover } from "@/features/player/PlayerCover";
import { PlayIcon } from "@/features/player/PlayIcon";
import { TitleMarquee } from "@/features/player/TitleMarquee";
import { useStudyPrefs, type SoundKind } from "./prefs";
import { setFull, stopSession } from "./session";
import { stepSound, toggleSound, useStudySound } from "./sound";
import { useSoundText } from "./useSoundText";

export const KIND_ICON: Record<SoundKind, LucideIcon> = { radio: Radio, playlist: ListMusic, ambience: CloudRain, none: VolumeX };

/** The island during a session: Study's sound with back, pause and next, and on a computer Stop, which ends the session. */
export function StudyIsland({ mobile }: { mobile: boolean }) {
  const s = useStudySound();
  const { title, sub, none } = useSoundText();
  const Icon = KIND_ICON[useStudyPrefs((p) => p.sound)], on = s.playing || s.loading;
  const size = mobile ? "icon" : "icon-sm";
  return (
    <Island aria-label="Study" data-study-island="">
      <div className={`island-lead ${none ? "opacity-60" : ""}`}>
        {s.track
          ? <PlayerCover track={s.track} radius="lg" className="island-cover" />
          : <span aria-hidden className="island-cover grid place-items-center rounded-ui-lg bg-primary-soft text-primary"><Icon className="size-5" /></span>}
        <div className="pointer-events-none relative flex min-w-0 flex-1 flex-col">
          <TitleMarquee className="text-sm font-semibold">{title}</TitleMarquee>
          <TitleMarquee className="text-xs text-fg/80">{sub}</TitleMarquee>
        </div>
        <OpenArea label="Open Study" onClick={() => setFull(true)} />
      </div>
      <div className="relative flex shrink-0 items-center gap-1 sm:gap-2">
        <Button type="button" variant="ghost-soft" shape="round" size={size} aria-label="Previous" disabled={none} onClick={() => stepSound(-1)}><SkipBack aria-hidden /></Button>
        <Button type="button" variant={mobile ? "ghost" : "secondary"} size={size} aria-label={on ? "Pause Sound" : "Play Sound"} disabled={none} onClick={toggleSound}>
          {s.loading ? <Spinner size="sm" /> : on ? <Pause aria-hidden className="fill-current" /> : <PlayIcon />}
        </Button>
        <Button type="button" variant="ghost-soft" shape="round" size={size} aria-label="Next" disabled={none} onClick={() => stepSound(1)}><SkipForward aria-hidden /></Button>
        {!mobile && (
          <span data-island-end="" className="flex items-center gap-2">
            <span aria-hidden className="mx-1 h-6 w-px bg-border" />
            <Tooltip content="Stop Session">
              <Button type="button" variant="ghost-soft" shape="round" size="icon-sm" aria-label="Stop Session" onClick={stopSession}><Square aria-hidden className="fill-current" /></Button>
            </Tooltip>
          </span>
        )}
      </div>
    </Island>
  );
}
