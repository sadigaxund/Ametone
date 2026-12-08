import { useEffect, useRef, useState } from "react";
import { paths } from "../route";
import { endReview, nextInReview, useReviewQueue } from "@/stores/reviewQueue";
import { useQuery } from "@tanstack/react-query";
import { CircleAlert } from "lucide-react";
import { Button, EmptyState, Skeleton } from "my-you-eye";
import { getTrack } from "@/api";
import { useRoute } from "@/app/router";
import { useCanEdit } from "@/app/configStore";
import { isPhoneLibrary } from "@/api/server";
import { APP_BUILD } from "@/app/appBuild";
import { openInImport } from "@/features/download/edit/editMode";
import { useLibraryUi } from "@/stores/libraryUi";
import { EditForm } from "./EditForm";

function EditSkeleton() {
  return (
    <div className="flex min-w-0 flex-col gap-4" aria-busy="true" aria-label="Loading track">
      <Skeleton shape="text" width="40%" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-[13.75rem_minmax(0,1fr)]">
        <Skeleton shape="rect" className="aspect-square w-full" />
        <Skeleton shape="rect" className="h-56 w-full" />
      </div>
    </div>
  );
}

/**
 * `#/library/edit/<id>`. A server track opens in Import (docs/plan.md 15.2: one editor); the phone's own tracks keep
 * this editor until Import comes to the phone (15.4).
 */
export function EditScreen({ id }: { id: number }) {
  const canEdit = useCanEdit();
  const { go } = useRoute();
  const returnPath = useLibraryUi((s) => s.returnPath);
  const refused = id > 0 && !canEdit; // a listener cannot edit a server track: back to the Library
  useEffect(() => {
    if (refused) go(returnPath);
  }, [refused, returnPath, go]);
  if (refused) return <EditSkeleton />;
  const inImport = id > 0 && !isPhoneLibrary() && !APP_BUILD;
  return inImport ? <ToImport id={id} /> : <LibraryEditor id={id} />;
}

function ToImport({ id }: { id: number }) {
  const { go } = useRoute();
  const returnPath = useLibraryUi((s) => s.returnPath);
  const [failed, setFailed] = useState(false);
  const opened = useRef(0);
  useEffect(() => {
    if (opened.current === id) return; // once per track, however often this renders
    opened.current = id;
    // The return path is taken now: once the route moves to Import, the library view may overwrite it.
    void openInImport(id, useLibraryUi.getState().returnPath).then((ok) => (ok ? go("import") : setFailed(true)));
  }, [id, go]);
  if (!failed) return <EditSkeleton />;
  return <EmptyState icon={<CircleAlert aria-hidden />} title="Track not found" description="It may have been deleted." action={<Button variant="secondary" onClick={() => go(returnPath)}>Back to the library</Button>} />;
}

function LibraryEditor({ id }: { id: number }) {
  const { go } = useRoute();
  const returnPath = useLibraryUi((s) => s.returnPath);
  const query = useQuery({ queryKey: ["library", "detail", id], queryFn: () => getTrack(id), gcTime: 0, staleTime: Infinity });
  // Review One by One (mock I3): saving (or Skip) moves to the next picked track.
  const reviewAt = useReviewQueue((s) => s.at);
  const reviewN = useReviewQueue((s) => s.ids.length);
  const review = reviewN ? { at: reviewAt + 1, n: reviewN } : null;
  const next = () => { const n = nextInReview(); go(n == null ? useReviewQueue.getState().back : paths.edit(n)); };
  const close = () => (review ? next() : go(returnPath));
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
          <Button variant="ghost" size="sm" onClick={() => { endReview(); go(useReviewQueue.getState().back); }}>Stop</Button>
          <Button variant="secondary" size="sm" onClick={next}>Skip</Button>
        </div>
      )}
      <EditForm key={query.data.id} detail={query.data} onClose={close} />
    </>
  );
}
