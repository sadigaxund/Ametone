import { canEdit, useConfig } from "./configStore";
import { openShareLink } from "./openLinks";
// Links shared to the installed web app (manifest.json `share_target`, `/?url=…&text=…&title=…`): the first web link in
// any field opens Import and is looked up there, as if pasted.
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
  // Once the server's config is here: a listener has no Import (SET-45), so for them the link opens nothing.
  const take = () => {
    if (!canEdit()) return;
    useSource.getState().patch({ urlText: link });
    void runSearch(link);
  };
  if (useConfig.getState().status === "ready") return void setTimeout(take, 0);
  const off = useConfig.subscribe((s) => {
    if (s.status !== "ready" || (s.config?.auth?.enabled && !s.config.auth.user)) return; // signed out: after the sign-in
    off();
    setTimeout(take, 0);
  });
}
