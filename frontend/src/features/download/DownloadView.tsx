import { useSource } from "@/stores/downloadSource";
import { MetadataPanel } from "./metadata/MetadataPanel";
import { EffectsPanel } from "./effects/EffectsPanel";
import { OutputPanel } from "./output/OutputPanel";
import { ActionBar } from "./pipeline/ActionBar";
import { PreviewPanel } from "./preview/PreviewPanel";
import { usePreviewEngine } from "./preview/usePreviewEngine";
import { SourcePanel } from "./source/SourcePanel";

/** `#/download`: pick a source, preview effects, edit metadata, export. */
export function DownloadView() {
  const loaded = useSource((s) => s.loaded);

  // Leaving the view stops the preview (the form state lives in the stores and survives).
  usePreviewEngine();

  if (!loaded) return <SourcePanel />;
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <PreviewPanel />
      <div className="grid min-w-0 grid-cols-1 items-start gap-4 md:grid-cols-2">
        <EffectsPanel />
        <MetadataPanel />
      </div>
      <OutputPanel />
      <ActionBar />
    </div>
  );
}
