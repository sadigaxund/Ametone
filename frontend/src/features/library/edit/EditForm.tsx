import { useState } from "react";
import { mergeRow } from "../rows";
import { ArrowLeft, Trash2 } from "lucide-react";
import { Button, Tabs, TabsContent, TabsList, TabsTrigger, Tooltip } from "my-you-eye";
import { isPhoneLibrary } from "@/api/server";
import { ApiError, coverUrl, patchTrack, reprocessTrack, trackTitle, type LibraryItem, type LibraryItemDetail } from "@/api";
import { toastInfo } from "@/app/toast";
import { toastFail } from "@/app/toastFail";
import { updateTrack } from "@/features/player";
import { useMeta } from "@/stores/downloadMeta";
import { deleteItem } from "../trackActions";
import { metaFrom, toPatch, type MetaDraft } from "./draft";
import { stateFromTrack } from "./fxSwap";
import { currentFx } from "@/features/download/preview/mixFx";
import type { EffectsState } from "@/stores/downloadEffects";
import { FxTab } from "./FxTab";
import { MetaTab } from "./MetaTab";

interface Props {
  detail: LibraryItemDetail;
  /** Leave the editor (back, after save / rebuild / delete). */
  onClose: () => void;
}

/** Everything the player holds for a track follows the saved detail at once (before the list refetch). */
function syncPlayer(d: LibraryItemDetail) {
  updateTrack(d.id, (t: LibraryItem) => ({ ...t, ...d }));
}

/** Editor body: header, Metadata / Effects tabs, Save, Rebuild and Delete. Mount fresh per track. */
export function EditForm({ detail, onClose }: Props) {
  const ownCover = coverUrl(detail.id, detail.updated_at);
  const [meta, setMeta] = useState<MetaDraft>(() => metaFrom(detail, ownCover));
  const [fx, setFx] = useState<EffectsState>(() => stateFromTrack(detail.effects));
  const [saving, setSaving] = useState(false);
  const [rebuilding, setRebuilding] = useState(false);
  const [noOriginal, setNoOriginal] = useState(false);
  const [tab, setTab] = useState("meta");

  const done = (d: LibraryItemDetail) => {
    syncPlayer(d);
    // Into the library list from the server's answer (VIS-25), a new picture without its old address.
    mergeRow(d, typeof meta.coverBase64 === "string");
    onClose();
  };

  const save = async () => {
    setSaving(true);
    try {
      // The delimiter is the global tag separator of the Download form.
      done(await patchTrack(detail.id, toPatch(meta, useMeta.getState().delimiter)));
      toastInfo("Metadata saved");
    } catch (e) {
      toastFail("Could not save this track", "Edit save failed", e);
    } finally {
      setSaving(false);
    }
  };

  const rebuild = async () => {
    setRebuilding(true);
    setNoOriginal(false);
    try {
      // The card is open while Rebuild is clicked: the store holds this track's settings.
      done(await reprocessTrack(detail.id, { fx: currentFx() }));
      toastInfo("File rebuilt");
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) setNoOriginal(true);
      toastFail("Could not rebuild this file", "Reprocess failed", e);
    } finally {
      setRebuilding(false);
    }
  };

  const phone = isPhoneLibrary() || detail.id < 0; // a phone track, also when shown beside a server (9c)
  const metaTab = (
    <MetaTab
      draft={meta} onChange={(p) => setMeta((m) => ({ ...m, ...p }))} ownCover={ownCover}
      saving={saving} onSave={() => void save()} trackId={detail.id}
    />
  );
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex min-w-0 items-center gap-2">
        <Tooltip content="Back">
          <Button variant="ghost" size="icon-sm" aria-label="Back" onClick={onClose}><ArrowLeft aria-hidden /></Button>
        </Tooltip>
        <h2 className="m-0 min-w-0 flex-1 truncate font-display text-lg font-bold" title={trackTitle(detail)}>
          {trackTitle(detail) || "Edit"}
        </h2>
        {/* A phone file leaves with its folder (Settings › Library). */}
        {!phone && (
          <Button variant="danger" size="sm" onClick={() => void deleteItem(detail).then((gone) => gone && onClose())}>
            <Trash2 aria-hidden /> Delete
          </Button>
        )}
      </div>
      {/* No effects on the phone (docs/plan.md 9b): its editor is the Metadata tab alone. */}
      {phone ? metaTab : (
      <Tabs variant="pills" value={tab} onValueChange={setTab}>
        <TabsList variant="pills" aria-label="Editor sections">
          <TabsTrigger variant="pills" value="meta">Metadata</TabsTrigger>
          <TabsTrigger variant="pills" value="fx">Effects</TabsTrigger>
        </TabsList>
        <TabsContent variant="pills" value="meta" className="mt-4">{metaTab}</TabsContent>
        <TabsContent variant="pills" value="fx" className="mt-4">
          <FxTab draft={fx} onLeave={setFx} rebuilding={rebuilding} noOriginal={noOriginal} onRebuild={() => void rebuild()} />
        </TabsContent>
      </Tabs>
      )}
    </div>
  );
}
