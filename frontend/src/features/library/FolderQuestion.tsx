import { useQuery } from "@tanstack/react-query";
import { FolderOpen } from "lucide-react";
import { Button, Card, CardContent } from "my-you-eye";
import { answerFolder, folderQuestion } from "@/api/local/library";
import { phonePlugin } from "@/api/local/native";
import { navigate } from "@/app/router";
import { queryClient } from "@/app/queryClient";
import { toastError } from "@/app/toast";
import { paths } from "./route";

/**
 * A new Music Folder's first scan asks once, in place (owner, 2026-12-08): Add All to Library takes every track as
 * it is; Review Them First puts them all in Unresolved, where the selection bar adds or reviews them. No setting.
 */
export function FolderQuestion() {
  const q = useQuery({ queryKey: ["phone-folders", "ask"], queryFn: folderQuestion, enabled: !!phonePlugin() });
  const f = q.data;
  if (!f) return null;
  const answer = (addAll: boolean) =>
    void answerFolder(f.uri, addAll)
      .then(async () => {
        await queryClient.invalidateQueries();
        if (!addAll) navigate(paths.unresolved);
      })
      .catch((e: unknown) => toastError(e instanceof Error ? e.message : String(e)));
  return (
    <Card variant="outlined" className="mb-4">
      <CardContent className="flex flex-wrap items-center gap-3">
        <FolderOpen aria-hidden className="size-5 shrink-0 text-muted" />
        <div className="flex min-w-0 flex-1 basis-48 flex-col">
          <span className="text-sm font-semibold">{`${f.count} Track${f.count === 1 ? "" : "s"} in "${f.name}"`}</span>
          <span className="text-sm text-muted">Add them all as they are, or look at each one first in Unresolved.</span>
        </div>
        <span className="flex shrink-0 gap-2">
          <Button variant="secondary" size="sm" onClick={() => answer(false)}>Review Them First</Button>
          <Button size="sm" onClick={() => answer(true)}>Add All to Library</Button>
        </span>
      </CardContent>
    </Card>
  );
}
