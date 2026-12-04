import { useQuery } from "@tanstack/react-query";
import { APP_BUILD } from "@/app/appBuild";
import { phoneDoc } from "@/api/local/db";
import { asItem, folderKey } from "@/api/local/library";
import type { LibraryItem } from "@/api";

export interface FolderEntry { key: string; uri: string; name: string; count: number }

/** The phone's folders (docs/plan.md 9b / 9c: the Folders group); empty outside the app. */
export function usePhoneFolders(): FolderEntry[] {
  // In the app, on a server or not (docs/plan.md 9c: the phone's folders stay visible while connected).
  const phone = APP_BUILD;
  const { data } = useQuery({
    queryKey: ["phone-folders", "list"],
    enabled: phone,
    queryFn: async () => {
      const d = await phoneDoc();
      return d.folders.map((f) => ({ key: folderKey(f.uri), uri: f.uri, name: f.name, count: d.tracks.filter((t) => t.folder === f.uri).length }));
    },
  });
  return phone ? (data ?? []) : [];
}

/** The phone's tracks as library rows beside a server's library (docs/plan.md 9c): negative ids, so they never mix
 *  with the server's; calls about them are answered from the phone (api/local phoneSide). */
export function usePhoneItems(enabled: boolean): LibraryItem[] {
  const { data } = useQuery({
    queryKey: ["phone-folders", "items"],
    enabled,
    queryFn: async () => (await phoneDoc()).tracks.map((t) => ({ ...asItem(t), id: -t.id, unresolved: false })),
  });
  return enabled ? (data ?? []) : [];
}
