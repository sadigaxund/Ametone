import { useEffect } from "react";
import { paths } from "../route";
import { endReview, nextInReview, useReviewQueue } from "@/stores/reviewQueue";
import { useQuery } from "@tanstack/react-query";
import { CircleAlert } from "lucide-react";
import { Button, EmptyState } from "my-you-eye";
import { getTrack } from "@/api";
import { closeTo, openedFrom, replaceWith } from "@/app/router";
import { useCanEdit } from "@/app/configStore";
import { useLibraryUi } from "@/stores/libraryUi";
import { EditForm } from "./EditForm";
import { EditSkeleton } from "./EditSkeleton";

/**
 * `#/library/edit/<id>` where the Library keeps its own editor: the phone's tracks, and the Android app. Everywhere
 * else the address shows Import's editor (app/router.ts, features/download/ImportPage.tsx).
 */
export function EditScreen({ id }: { id: number }) {
  const canEdit = useCanEdit();
  const returnPath = useLibraryUi((s) => s.returnPath);
  const refused = id > 0 && !canEdit; // a listener cannot edit a server track: back to the Library
  useEffect(() => {
    if (refused) replaceWith(returnPath);
  }, [refused, returnPath]);
  return refused ? <EditSkeleton /> : <LibraryEditor id={id} />;
}

function LibraryEditor({ id }: { id: number }) {
  const returnPath = useLibraryUi((s) => s.returnPath);
  const query = useQuery({ queryKey: ["library", "detail", id], queryFn: () => getTrack(id), gcTime: 0, staleTime: Infinity });
  // Review One by One (mock I3): saving (or Skip) moves to the next picked track.
  const reviewAt = useReviewQueue((s) => s.at);
  const reviewN = useReviewQueue((s) => (s.ids[s.at] === id ? s.ids.length : 0)); // left by Back, another track is no part of it
  const review = reviewN ? { at: reviewAt + 1, n: reviewN } : null;
  const next = () => { const n = nextInReview(); if (n == null) void closeTo(useReviewQueue.getState().back); else replaceWith(paths.edit(n)); };
  const close = () => (review ? next() : void closeTo(openedFrom() ?? returnPath));
  if (query.status === "pending") return <EditSkeleton />;
  if (query.status === "error" || !query.data) {
    return (
      <EmptyState
        icon={<CircleAlert aria-hidden />}
        title="Track not found"
        description="It may have been deleted."
        action={<Button variant="secondary" onClick={close}>Back to the library</Button>}
      />
    );
  }
  return (
    <>
      {review && (
        <div className="mb-3 flex items-center gap-3" aria-live="polite">
          <span className="min-w-0 flex-1 text-sm text-muted">Reviewing {review.at} of {review.n}</span>
          <Button variant="ghost" size="sm" onClick={() => { endReview(); void closeTo(useReviewQueue.getState().back); }}>Stop</Button>
          <Button variant="secondary" size="sm" onClick={next}>Skip</Button>
        </div>
      )}
      <EditForm key={query.data.id} detail={query.data} onClose={close} />
    </>
  );
}
