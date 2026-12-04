import { useQuery } from "@tanstack/react-query";
import { isPhoneLibrary } from "@/api/server";
import { phoneDoc } from "@/api/local/db";
import { folderKey } from "@/api/local/library";

export interface FolderEntry { key: string; uri: string; name: string; count: number }

/** The phone library's folders (docs/plan.md 9b: the Folders group); empty when the app is on a server. */
export function usePhoneFolders(): FolderEntry[] {
  const phone = isPhoneLibrary();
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
