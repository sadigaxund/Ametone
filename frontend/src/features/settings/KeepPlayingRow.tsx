import { useEffect, useState } from "react";
import { SettingsRow, Switch } from "my-you-eye";
import { desktop } from "@/app/desktop";
import { Desc } from "./Desc";
import { InfoLabel } from "./InfoLabel";

const INFO = "Closing the window only hides it. Ametone's icon in your desktop's bar opens a small player (on GNOME with a double click, or from its menu). Quit in the icon's menu ends the app. Starting Ametone again brings the window back.";

/** Settings › Playback in the desktop app (DSK-25). */
export function KeepPlayingRow() {
  const [st, setSt] = useState<{ on: boolean; can: boolean } | null>(null);
  useEffect(() => { void desktop?.getKeepPlaying?.().then(setSt); }, []);
  if (!desktop?.getKeepPlaying) return null;
  const can = st?.can !== false;
  return (
    <SettingsRow
      label={<InfoLabel info={INFO}>Keep Playing When Closed</InfoLabel>} controlWidth="auto"
      description={<Desc>{!can ? "Your desktop shows no app icons in its bar. GNOME needs the AppIndicator extension." : st?.on ? "The music plays on; the icon opens a small player." : "Off: closing the window ends Ametone."}</Desc>}
    >
      <Switch
        aria-label="Keep Playing When Closed" size="sm" checked={!!st?.on} disabled={!st || (!can && !st.on)}
        onCheckedChange={(on) => { setSt((s) => s && { ...s, on }); void desktop!.setKeepPlaying!(on); }}
      />
    </SettingsRow>
  );
}
