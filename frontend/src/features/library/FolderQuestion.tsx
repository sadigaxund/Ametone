import { useQuery } from "@tanstack/react-query";
import { FolderOpen } from "lucide-react";
import { Button, Card, CardContent } from "my-you-eye";
import { answerFolder, folderQuestion } from "@/api/local/library";
import { phonePlugin } from "@/api/local/native";
import { navigate } from "@/app/router";
import { queryClient } from "@/app/queryClient";
import { startReview } from "@/stores/reviewQueue";
import { toastFail } from "@/app/toastFail";
import { paths } from "./route";

/**
 * A new Music Folder's first scan asks once, in place (owner, 2026-12-08; the three choices of every import, 2026-12-11):
 * Add as They Are takes every track as it is; Review One by One opens each in the editor (they wait in Unresolved
 * meanwhile); Review Later puts them all in Unresolved. No setting.
 */
export function FolderQuestion() {
  const q = useQuery({ queryKey: ["phone-folders", "ask"], queryFn: folderQuestion, enabled: !!phonePlugin() });
  const f = q.data;
  if (!f) return null;
  const answer = (how: "asIs" | "each" | "later") =>
    void answerFolder(f.uri, how === "asIs")
      .then(async (held) => {
        // full-refetch: a new Music Folder's files all changed state at once (the phone's lists, read on the device).
        await queryClient.invalidateQueries();
        if (how === "each" && held.length) {
          startReview(held, "library");
          navigate(paths.edit(held[0]!));
        } else if (how === "later") navigate(paths.unresolved);
      })
      .catch((e: unknown) => toastFail("Could not add that folder", "Folder question failed", e));
  return (
    <Card variant="outlined" className="mb-4">
      <CardContent className="flex flex-wrap items-center gap-3">
        <FolderOpen aria-hidden className="size-5 shrink-0 text-muted" />
        <div className="flex min-w-0 flex-1 basis-48 flex-col">
          <span className="text-sm font-semibold">{`${f.count} Track${f.count === 1 ? "" : "s"} in "${f.name}"`}</span>
          <span className="text-sm text-muted">Add them as they are, go through them one by one, or leave them in Unresolved for later.</span>
        </div>
        <span className="flex w-full shrink-0 flex-col gap-2 sm:w-auto sm:flex-row">
          <Button variant="secondary" size="sm" className="w-full sm:w-auto" onClick={() => answer("later")}>Review Later</Button>
          <Button variant="secondary" size="sm" className="w-full sm:w-auto" onClick={() => answer("each")}>Review One by One</Button>
          <Button size="sm" className="w-full sm:w-auto" onClick={() => answer("asIs")}>Add as They Are</Button>
        </span>
      </CardContent>
    </Card>
  );
}
