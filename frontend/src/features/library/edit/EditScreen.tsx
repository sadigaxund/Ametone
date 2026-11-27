import { useQuery } from "@tanstack/react-query";
import { CircleAlert } from "lucide-react";
import { Button, EmptyState, Skeleton } from "my-you-eye";
import { getTrack } from "@/api";
import { useRoute } from "@/app/router";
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

/** `#/library/edit/<id>`: metadata + effects editor of one track (also resolves unresolved stubs). */
export function EditScreen({ id }: { id: number }) {
  const { go } = useRoute();
  const returnPath = useLibraryUi((s) => s.returnPath);
  const query = useQuery({ queryKey: ["library", "detail", id], queryFn: () => getTrack(id), gcTime: 0, staleTime: Infinity });
  const close = () => go(returnPath);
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
  return <EditForm key={query.data.id} detail={query.data} onClose={close} />;
}
