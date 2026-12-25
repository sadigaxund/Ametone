// A link shared to the app (Android's share sheet, the installed web app): Import opens and looks it up, as if pasted.
import { cancelReview, reviewing } from "@/features/download/review";
import { closeEdit, editChanged } from "@/features/download/edit/editMode";
import { cancelPhoneFile } from "@/features/download/phone/phonePlay";
import { cancelUpload, openLink } from "@/features/download/source/actions";
import { useSource } from "@/stores/downloadSource";
import { useEditTrack } from "@/stores/editTrack";
import { usePhoneImport } from "@/stores/phoneImport";
import { usePipeline } from "@/stores/pipelineStore";
import { endReview } from "@/stores/reviewQueue";
import { canEdit, useConfig } from "./configStore";
import { confirm } from "./confirm";
import { openShareLink } from "./openLinks";
import { navigate } from "./router";
import { toastError } from "./toast";

const LINK = /https?:\/\/[^\s<>"']+/i;

/** The first web link in a shared text, without the sentence's own punctuation. */
export const linkIn = (text: string) => LINK.exec(text)?.[0].replace(/[.,;:!?)\]]+$/, "");

/** What a new link would drop, in words, or null. */
function openWork(): string | null {
  if (reviewing()) return "You are in the middle of a review. What is left of it goes to Unresolved.";
  if (editChanged()) return "A track is still open in the editor with changes that are not saved.";
  const song = useSource.getState().loaded && !useEditTrack.getState().editing && !usePipeline.getState().success;
  return song || usePhoneImport.getState().file ? "A song is still open in Import and not saved." : null;
}

async function open(link: string) {
  if (!canEdit()) return void toastError("Your account can only listen, so it cannot import links");
  const lost = openWork();
  if (lost && !(await confirm({ title: "Discard your changes?", description: lost, confirmLabel: "Discard Changes", cancelLabel: "Keep Editing", destructive: true }))) return;
  if (useEditTrack.getState().editing) {
    endReview();
    await closeEdit("import");
  }
  cancelUpload();
  if (usePhoneImport.getState().file) cancelPhoneFile();
  else void cancelReview();
  navigate("import");
  openLink(link);
}

/** Take a shared link once the server's config is here (signed out: after the sign-in). */
export function takeLink(link: string) {
  if (openShareLink(link)) return; // an Ametone share link opens as a guest page
  const ready = (s = useConfig.getState()) => s.status === "ready" && !(s.config?.auth?.enabled && !s.config.auth.user);
  if (ready()) return void setTimeout(() => void open(link), 0);
  const off = useConfig.subscribe((s) => {
    if (!ready(s)) return;
    off();
    setTimeout(() => void open(link), 0);
  });
}

/** Text from the share sheet, or the address of the app icon's Import shortcut. */
export function takeSharedText(text: string) {
  if (text === "ametone://import") return navigate("import");
  const link = linkIn(text);
  if (link) takeLink(link);
  else toastError("There is no link in what was shared");
}
