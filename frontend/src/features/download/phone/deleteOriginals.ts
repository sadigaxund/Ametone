// After an import is confirmed: delete the originals when Delete After Import is on (docs/plan.md 15.4d).
// Android: the phone's media asks once per batch (system dialog); files from the picker go at once. Desktop app: the
// files on disk (never inside the library folder). A browser cannot delete anything, so it never gets here.
import { phonePlugin } from "@/api/local/native";
import { desktop } from "@/app/desktop";
import { toastInfo } from "@/app/toast";
import { toastFail } from "@/app/toastFail";
import { useImportPrefs } from "@/stores/importPrefs";

/** Can this device delete originals at all (the Android app or the desktop app)? */
export const canDeleteOriginals = () => !!phonePlugin() || !!desktop?.deleteFiles;

/** `uris`: the originals (Android addresses, or desktop paths) of files whose copies are now in the library. */
export async function deleteOriginals(uris: string[]) {
  const p = phonePlugin();
  uris = uris.filter(Boolean);
  if (!uris.length || !useImportPrefs.getState().deleteAfter) return;
  try {
    if (!p && desktop?.deleteFiles) {
      const n = (await desktop.deleteFiles(uris)).deleted;
      if (n) toastInfo(`Deleted ${n} original${n === 1 ? "" : "s"}`);
      return;
    }
    if (!p) return;
    const r = await p.deleteFiles({ uris });
    if (r.deleted) toastInfo(`Deleted ${uris.length} original${uris.length === 1 ? "" : "s"}`);
  } catch (e) {
    toastFail("The originals were not deleted", "Delete originals failed", e);
  }
}

/** The file open in Import was imported: its original goes (when the setting is on). */
export function deleteOpenOriginal() {
  const { origin } = useImportPrefs.getState();
  useImportPrefs.setState({ origin: [] });
  void deleteOriginals(origin);
}
