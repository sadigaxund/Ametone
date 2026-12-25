import { useRef } from "react";
import { Check, RefreshCw, SkipForward, X } from "lucide-react";
import { Button } from "my-you-eye";
import { Island } from "@/app/Island";
import { AdvancedPopover } from "@/features/metadata/AdvancedPopover";
import { useSource } from "@/stores/downloadSource";
import { useEditTrack } from "@/stores/editTrack";
import { usePhoneImport } from "@/stores/phoneImport";
import { usePipeline } from "@/stores/pipelineStore";
import { useImportPrefs } from "@/stores/importPrefs";
import { canDeleteOriginals } from "../phone/deleteOriginals";
import { savePhoneFile } from "../phone/phoneImport";
import { cancelPhoneFile, nextPhoneFile } from "../phone/phonePlay";
import { EditButtons } from "../pipeline/EditButtons";
import { ExportFields } from "../pipeline/ExportFields";
import { ImportButton } from "../pipeline/ImportButton";
import { startSave } from "../pipeline/saveFlow";
import { cancelReview, skipReviewItem, useReviewPlace } from "../review";
import { cancelUpload, startNew } from "../source/actions";
import { CoverPlay } from "./CoverPlay";
import { useScrollAway } from "./useScrollAway";

/** The line on the island's top edge: getting the source in green, then the save in the accent colour. */
function ProgressLine() {
  const { cache, pct, saving, savePct } = usePipeline();
  const got = cache === "done" ? 100 : Math.min(100, pct * 2);
  const at = Math.round(saving ? savePct : got);
  return (
    <div role="progressbar" aria-label="Export progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={at} className="absolute inset-x-0 top-0 h-0.5">
      <span className="absolute inset-y-0 left-0 bg-success transition-[width]" style={{ width: `${got}%` }} />
      {saving && <span className="absolute inset-y-0 left-0 bg-primary transition-[width]" style={{ width: `${savePct}%` }} />}
    </div>
  );
}

/** Import's island while a song is open, in the player's place: its cover with Play, the file name (on a computer),
 *  Advanced, New and Save (Cancel and Save while a library track is edited). */
export function ImportIsland({ phone, mobile }: { phone: boolean; mobile: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useScrollAway(ref, mobile);
  const btn = mobile ? "min-w-0 flex-1 px-2" : "lg:min-w-32";
  return (
    <Island ref={ref} aria-label="Import" className={mobile ? "gap-1.5!" : ""} data-island="import">
      {!phone && <ProgressLine />}
      <CoverPlay phone={phone} />
      {mobile || phone ? null : <div className="flex min-w-0 flex-1 items-center gap-2"><ExportFields /></div>}
      <div className={`flex min-w-0 items-center ${mobile ? "flex-1 gap-1.5" : "ml-auto gap-3"}`}>
        {phone ? <PhoneButtons className={btn} mobile={mobile} /> : <SongButtons className={btn} mobile={mobile} />}
      </div>
    </Island>
  );
}

function Place({ at, n, mobile }: { at: number; n: number; mobile: boolean }) {
  return <span className="shrink-0 text-xs text-muted" aria-live="polite" aria-label={`Reviewing ${at} of ${n}`}>{mobile ? `${at} of ${n}` : `Reviewing ${at} of ${n}`}</span>;
}

interface Row { className: string; mobile: boolean }

function SongButtons({ className, mobile }: Row) {
  const saving = usePipeline((s) => s.saving);
  const uploading = useSource((s) => s.uploadPct !== null);
  const editing = useEditTrack((s) => !!s.editing);
  const canDelete = useImportPrefs((s) => s.origin.some(Boolean)) && canDeleteOriginals();
  const review = useReviewPlace();
  if (editing) return <><AdvancedPopover /><EditButtons className={className} compact={mobile} /></>;
  const cancels = !!review || uploading;
  return (
    <>
      <AdvancedPopover deleteAfter={canDelete} />
      {review && <Place {...review} mobile={mobile} />}
      <Button type="button" variant="secondary" size="sm" className={review && mobile ? "shrink-0" : className} aria-label={cancels ? "Cancel" : "New"} onClick={() => { cancelUpload(); void cancelReview(); startNew(); }}>
        {cancels ? <X aria-hidden /> : <RefreshCw aria-hidden />}{review && mobile ? null : cancels ? " Cancel" : " New"}
      </Button>
      {review && <Button type="button" variant="secondary" size="sm" className={className} disabled={saving} onClick={() => void skipReviewItem()}><SkipForward aria-hidden /> Skip</Button>}
      <ImportButton className={className} saving={saving} onClick={() => void startSave()} />
    </>
  );
}

/** A file on this phone: copied into the Music Folder on Save, or a phone track whose details are written into its file. */
function PhoneButtons({ className, mobile }: Row) {
  const track = useEditTrack((s) => !!s.editing?.phone);
  const saving = usePhoneImport((s) => s.saving);
  const review = useReviewPlace();
  if (track) return <EditButtons className={className} compact={mobile} />;
  return (
    <>
      <AdvancedPopover deleteAfter separator={false} />
      {review && <Place {...review} mobile={mobile} />}
      <Button variant="secondary" size="sm" className={review && mobile ? "shrink-0" : className} aria-label="Cancel" disabled={saving} onClick={cancelPhoneFile}><X aria-hidden />{review && mobile ? null : " Cancel"}</Button>
      {review && <Button variant="secondary" size="sm" className={className} disabled={saving} onClick={() => nextPhoneFile(true)}><SkipForward aria-hidden /> Skip</Button>}
      <Button size="sm" className={className} loading={saving} data-save onClick={() => void savePhoneFile().then((ok) => ok && review && nextPhoneFile())}><Check aria-hidden /> Save</Button>
    </>
  );
}
