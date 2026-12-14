// Tracks whose file is not where it was (LIB-59 to LIB-62): what can be done about them.
import { lookForFiles, trackTitle, type LibraryItem } from "@/api";
import { isPhoneLibrary } from "@/api/server";
import { phoneDoc } from "@/api/local/db";
import { rescanAll } from "@/api/local/library";
import { confirm } from "@/app/confirm";
import { queryClient } from "@/app/queryClient";
import { toastError, toastInfo } from "@/app/toast";
import { toastFail } from "@/app/toastFail";
import { libraryKey } from "./data";
import { trashNow } from "./trashNow";

/** Look through the music folder again for the files of every track that lost them. */
export async function lookAgain(item: LibraryItem) {
  try {
    if (item.id < 0 || isPhoneLibrary()) {
      await rescanAll();
      void queryClient.invalidateQueries({ queryKey: ["phone-folders"] });
    } else if ((await lookForFiles()).away) return toastError("The music folder can't be reached");
    // full-refetch: any number of tracks can have their file back (the list is asked for as changes).
    await queryClient.refetchQueries({ queryKey: libraryKey });
    const now = item.id < 0 ? (await phoneDoc()).tracks.find((t) => t.id === -item.id)
      : queryClient.getQueryData<{ items: LibraryItem[] }>(libraryKey)?.items.find((t) => t.id === item.id);
    if (now?.missing) toastError("The file is still not found");
    else toastInfo("Found the file");
  } catch (e) {
    toastFail("Could not look for the file", "Look Again failed", e);
  }
}

/** Remove the track for good: there is no file to keep in the Trash. */
export async function removeMissing(item: LibraryItem) {
  const ok = await confirm({
    title: `Remove "${trackTitle(item)}" from the library?`,
    description: "Its plays, its Favorite and its place in playlists go too. This cannot be undone.",
    confirmLabel: "Remove",
    destructive: true,
  });
  if (!ok) return;
  if ((await trashNow([item])).length) toastError("Could not remove the track");
}
