import { Skeleton } from "my-you-eye";

/** An editor on its way: the cover's square and the fields beside it. */
export function EditSkeleton() {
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
