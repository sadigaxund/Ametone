import { useSource } from "@/stores/downloadSource";
import { useEditTrack } from "@/stores/editTrack";
import { usePhoneImport } from "@/stores/phoneImport";
import { APP_BUILD } from "@/app/appBuild";
import { isPhoneLibrary, isProcessing } from "@/api/server";
import { PhoneEditor } from "./phone/PhoneEditor";
import { PhoneSourcePanel } from "./phone/PhoneSourcePanel";
import { MetadataPanel } from "./metadata/MetadataPanel";
import { EffectsPanel } from "./effects/EffectsPanel";
import { ActionBar } from "./pipeline/ActionBar";
import { PreviewPanel } from "./preview/PreviewPanel";
import { usePreviewEngine } from "./preview/usePreviewEngine";
import { SourcePanel } from "./source/SourcePanel";
import { SetupBanner } from "@/features/settings/SetupPrompt";

/** `#/download`: pick a source, preview effects, edit metadata, export. */
export function DownloadView() {
  const loaded = useSource((s) => s.loaded);
  // Editing a track that has no original: its details only (the effects card stays visible, not usable).
  const waiting = useSource((s) => s.uploadPct !== null); // the picked file is still going up (IMP-66)
  const noFx = useEditTrack((s) => !!s.editing && !s.editing.hasOriginal) || waiting;

  // Leaving the view stops the preview (the form state lives in the stores and survives).
  usePreviewEngine();

  const phoneFile = usePhoneImport((s) => !!s.file);
  // A track that is a file on this phone, open from the library: the phone editor, without effects (IMP-40).
  const phoneTrack = useEditTrack((s) => !!s.editing?.phone);
  if (phoneTrack) return <PhoneEditor />;
  // The Android app (docs/plan.md 15.4): This Phone and the system picker; the phone's own library edits without effects.
  // A processing-only server gives the phone's library the server's editor (sources, effects; saved into the folder).
  if (APP_BUILD && isPhoneLibrary() && !isProcessing()) return phoneFile ? <PhoneEditor /> : <PhoneSourcePanel />;
  if (!loaded) return APP_BUILD ? <PhoneSourcePanel /> : <SourcePanel />;
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <SetupBanner />
      <PreviewPanel />
      {/* LAYOUT RULE (locked): the two cards are always equal height — see AGENTS.md "Layout rules" and
          frontend/tests/layout-equal-height.mjs. Do not use items-start here. */}
      <div className="grid min-w-0 grid-cols-1 items-stretch gap-4 md:grid-cols-2">
        {noFx ? <div inert className="flex min-w-0 flex-col opacity-50 [&>*]:flex-1"><EffectsPanel /></div> : <EffectsPanel />}
        <MetadataPanel />
      </div>
      <ActionBar />
    </div>
  );
}
