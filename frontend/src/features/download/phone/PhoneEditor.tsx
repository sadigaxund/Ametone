import { useEffect, useRef, useState } from "react";
import { Check, Pause, Play, X } from "lucide-react";
import { ActionBar, Button, Card, CardContent } from "my-you-eye";
import { fileSrc } from "@/api/local/native";
import { useMeta } from "@/stores/downloadMeta";
import { usePhoneImport } from "@/stores/phoneImport";
import { MetadataPanel } from "../metadata/MetadataPanel";
import { DeleteAfterSwitch } from "./DeleteAfterSwitch";
import { savePhoneFile } from "./phoneImport";

/**
 * Import's editor in the phone's own library (docs/plan.md 15.4c): no server, so no effects; listen to the file, give
 * it its details, Save to Library copies it into the music folder.
 */
export function PhoneEditor() {
  const file = usePhoneImport((s) => s.file)!;
  const saving = usePhoneImport((s) => s.saving);
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  useEffect(() => () => audio.current?.pause(), []);
  const toggle = () => {
    audio.current ??= Object.assign(new Audio(fileSrc(file.uri)), { onended: () => setPlaying(false) });
    if (playing) audio.current.pause();
    else void audio.current.play();
    setPlaying(!playing);
  };
  const cancel = () => { audio.current?.pause(); usePhoneImport.setState({ file: null }); useMeta.getState().resetFields(); };
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <Card><CardContent className="flex items-center gap-3">
        <Button variant="secondary" size="icon" className="rounded-full" aria-label={playing ? "Pause" : "Play"} onClick={toggle}>
          {playing ? <Pause aria-hidden className="fill-current" /> : <Play aria-hidden className="fill-current" />}
        </Button>
        <div className="flex min-w-0 flex-col">
          <span className="truncate text-sm font-medium">{file.name}</span>
          <span className="text-xs text-muted">Effects need an Ametone server.</span>
        </div>
      </CardContent></Card>
      <MetadataPanel />
      <ActionBar aria-label="Import" className="relative!">
        <div className="flex w-full flex-wrap items-center gap-2">
          <DeleteAfterSwitch className="mr-auto" />
          <Button variant="secondary" size="sm" disabled={saving} onClick={cancel}><X aria-hidden /> Cancel</Button>
          <Button size="sm" loading={saving} onClick={() => void savePhoneFile()}><Check aria-hidden /> Save to Library</Button>
        </div>
      </ActionBar>
    </div>
  );
}
