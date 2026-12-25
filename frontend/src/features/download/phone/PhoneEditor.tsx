import { useEffect } from "react";
import { Pause } from "lucide-react";
import { PlayIcon } from "@/features/player/PlayIcon";
import { Button, Card, CardContent } from "my-you-eye";
import { trackTitle } from "@/api";
import { isPhoneLibrary } from "@/api/server";
import { useEditTrack } from "@/stores/editTrack";
import { usePhoneImport } from "@/stores/phoneImport";
import { MetadataPanel } from "../metadata/MetadataPanel";
import { stopPhonePlay, togglePhonePlay, usePhonePlay } from "./phonePlay";

/** Import's editor for a file on this phone: play it, give it its details; Save is in the island. Picked in Import it is
 *  copied into the Music Folder; a phone track from the library gets its details written into the file. */
export function PhoneEditor() {
  const picked = usePhoneImport((s) => s.file);
  const track = useEditTrack((s) => (s.editing?.phone ? s.editing.detail : null));
  const playing = usePhonePlay((s) => s.playing);
  useEffect(() => stopPhonePlay, []);
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <Card><CardContent className="flex items-center gap-3">
        <Button variant="secondary" size="icon" className="rounded-full" aria-label={playing ? "Pause" : "Play"} onClick={togglePhonePlay}>
          {playing ? <Pause aria-hidden className="fill-current" /> : <PlayIcon />}
        </Button>
        <div className="flex min-w-0 flex-col">
          <span className="truncate text-sm font-medium">{track ? trackTitle(track) : picked?.name}</span>
          {isPhoneLibrary() && <span className="text-xs text-muted">Effects need an Ametone server.</span>}
        </div>
      </CardContent></Card>
      <MetadataPanel />
    </div>
  );
}
