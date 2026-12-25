import { useState } from "react";
import { Music, Pause } from "lucide-react";
import { Spinner } from "my-you-eye";
import { PlayIcon } from "@/features/player/PlayIcon";
import { useMeta } from "@/stores/downloadMeta";
import { useSource, waitingFor } from "@/stores/downloadSource";
import { usePreview } from "@/stores/previewStore";
import { togglePreview } from "../preview/controller";
import { togglePhonePlay, usePhonePlay } from "../phone/phonePlay";

/** The open song's cover with Play on it: Import's preview with its effects, or the phone file itself. */
export function CoverPlay({ phone }: { phone: boolean }) {
  const src = useMeta((s) => s.thumbSrc);
  const [missing, setMissing] = useState("");
  const cover = src !== missing && src;
  const preview = usePreview((s) => s.playing);
  const loading = usePreview((s) => s.loading);
  const canPreview = useSource((s) => s.canPreview);
  const waits = useSource((s) => !!waitingFor(s));
  const own = usePhonePlay((s) => s.playing);
  const playing = phone ? own : preview;
  const busy = !phone && (loading || waits);
  return (
    <button
      type="button" aria-label={playing ? "Pause" : "Play"} aria-busy={busy} disabled={!phone && !canPreview} data-keys-first=""
      onClick={phone ? togglePhonePlay : togglePreview}
      className="island-cover relative cursor-pointer overflow-hidden rounded-ui-lg bg-secondary text-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring disabled:cursor-default"
    >
      {cover ? <img src={cover} alt="" onError={() => setMissing(cover)} className="size-full object-cover" /> : <Music aria-hidden className="absolute inset-0 m-auto size-5 opacity-40" />}
      <span className="absolute inset-0 grid place-items-center bg-bg/45 text-fg [&_svg]:size-5">
        {busy ? <Spinner size="sm" aria-hidden /> : playing ? <Pause aria-hidden className="fill-current" /> : <PlayIcon />}
      </span>
    </button>
  );
}
