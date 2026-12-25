import { APP_BUILD } from "@/app/appBuild";
import { useRoute } from "@/app/router";
import { isPhoneLibrary, isProcessing } from "@/api/server";
import { useSource } from "@/stores/downloadSource";
import { useEditTrack } from "@/stores/editTrack";
import { usePhoneImport } from "@/stores/phoneImport";

/** What Import has open: a song in the full editor, a phone file in the phone's editor, a track on its way ("wait"), or
 *  nothing (then the player keeps its island). */
export function useImportOpen(): "full" | "phone" | "wait" | null {
  const { view, rest } = useRoute();
  const loaded = useSource((s) => s.loaded);
  const phoneFile = usePhoneImport((s) => !!s.file);
  const phoneTrack = useEditTrack((s) => !!s.editing?.phone);
  const editing = useEditTrack((s) => !!s.editing);
  if (view !== "import") return null;
  if (phoneTrack) return "phone";
  if (rest[0] === "edit" && !editing) return "wait";
  if (APP_BUILD && isPhoneLibrary() && !isProcessing()) return phoneFile ? "phone" : null;
  return loaded ? "full" : null;
}
