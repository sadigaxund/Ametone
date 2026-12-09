import { openShareLink } from "./openLinks";
// Links shared to the installed app (Android share sheet; manifest.json `share_target`): the system opens
// `/?url=…&text=…&title=…`. The first web link found opens the Import tab and resolves there (when the server has a source plugin), as if pasted.
// YouTube's share puts the link inside `text`, so every field is searched.
import { runSearch } from "@/features/download/source/actions";
import { useSource } from "@/stores/downloadSource";

const LINK = /https?:\/\/[^\s<>"']+/i;

export function takeSharedLink() {
  const q = new URLSearchParams(window.location.search);
  if (!q.has("url") && !q.has("text") && !q.has("title")) return;
  const link = ["url", "text", "title"].map((k) => q.get(k)?.match(LINK)?.[0]).find(Boolean);
  // Drop the query either way, so a reload does not take the same share again.
  history.replaceState(null, "", window.location.pathname + (link ? "#/import" : window.location.hash));
  if (!link) return;
  if (openShareLink(link)) return; // an Ametone share link opens as a guest page
  useSource.getState().patch({ urlText: link });
  // After the first render: the Import view and its server config are up by then.
  setTimeout(() => void runSearch(link), 0);
}
