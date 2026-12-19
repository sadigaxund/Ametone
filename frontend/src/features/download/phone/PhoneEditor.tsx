import { useEffect, useRef, useState } from "react";
import { Check, Pause, SkipForward, X } from "lucide-react";
import { PlayIcon } from "@/features/player/PlayIcon";
import { ActionBar, Button, Card, CardContent } from "my-you-eye";
import { fileSrc } from "@/api/local/native";
import { audioUrl, trackTitle } from "@/api";
import { isPhoneLibrary } from "@/api/server";
import { pauseAudio } from "@/features/player/engine";
import { useEditTrack } from "@/stores/editTrack";
import { EditButtons } from "../pipeline/EditButtons";
import { useMeta } from "@/stores/downloadMeta";
import { usePhoneImport } from "@/stores/phoneImport";
import { MetadataPanel } from "../metadata/MetadataPanel";
import { DeleteAfterSwitch } from "./DeleteAfterSwitch";
import { savePhoneFile } from "./phoneImport";
import { meterElement } from "./meter";
import { cancelReview, nextReviewItem, skipReviewItem, useReviewPlace } from "../review";

/** Import's editor for a file on this phone: play it, give it its details, Save. Picked in Import it is copied into the
 *  Music Folder; a phone track from the library gets its details written into the file. */
export function PhoneEditor() {
  const picked = usePhoneImport((s) => s.file);
  const track = useEditTrack((s) => (s.editing?.phone ? s.editing.detail : null));
  const file = track ? { uri: "", name: trackTitle(track) } : picked!;
  const src = track ? audioUrl(track) : fileSrc(file.uri);
  const saving = usePhoneImport((s) => s.saving);
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const meter = useRef<ReturnType<typeof meterElement> | null>(null);
  useEffect(() => () => { audio.current?.pause(); meter.current?.close(); }, []);
  const toggle = () => {
    if (!audio.current) {
      const el = (audio.current = new Audio(src));
      // The logo and the backdrop follow it; its own play / pause events keep the button true.
      meter.current = meterElement(el, () => void el.play());
      el.onplay = () => { setPlaying(true); pauseAudio(); }; // one player audible at a time
      el.onpause = el.onended = () => setPlaying(false);
    }
    if (playing) audio.current.pause();
    else void audio.current.play();
  };
  const cancel = () => { audio.current?.pause(); void cancelReview(); usePhoneImport.setState({ file: null }); useMeta.getState().resetFields(); };
  // Several picked in This Phone search: Skip and Save move to the next file.
  const review = useReviewPlace();
  const next = (skipped = false) => {
    audio.current?.pause();
    meter.current?.close();
    audio.current = meter.current = null; // the next file plays its own audio
    void (skipped ? skipReviewItem() : nextReviewItem());
  };
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <Card><CardContent className="flex items-center gap-3">
        <Button variant="secondary" size="icon" className="rounded-full" aria-label={playing ? "Pause" : "Play"} onClick={toggle}>
          {playing ? <Pause aria-hidden className="fill-current" /> : <PlayIcon />}
        </Button>
        <div className="flex min-w-0 flex-col">
          <span className="truncate text-sm font-medium">{file.name}</span>
          {isPhoneLibrary() && <span className="text-xs text-muted">Effects need an Ametone server.</span>}
        </div>
      </CardContent></Card>
      <MetadataPanel />
      <ActionBar aria-label="Import" position="static">
        <div className="flex w-full flex-wrap items-center gap-2">
          {track ? <span className="mr-auto" /> : <DeleteAfterSwitch className="mr-auto" />}
          {track ? <EditButtons /> : (
            <>
            {review && <span className="shrink-0 text-sm text-muted" aria-live="polite">Reviewing {review.at} of {review.n}</span>}
            <Button variant="secondary" size="sm" disabled={saving} onClick={cancel}><X aria-hidden /> Cancel</Button>
            {review && <Button variant="secondary" size="sm" disabled={saving} onClick={() => next(true)}><SkipForward aria-hidden /> Skip</Button>}
            <Button size="sm" loading={saving} data-save onClick={() => void savePhoneFile().then((ok) => ok && review && next())}><Check aria-hidden /> Save</Button>
            </>
          )}
        </div>
      </ActionBar>
    </div>
  );
}
