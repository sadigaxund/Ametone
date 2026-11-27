import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, EmptyState, FormField, Input, Skeleton,
} from "my-you-eye";
import { SearchX } from "lucide-react";
import { MediaRow } from "@/components/local";
import { getTrack, listLibrary, coverUrl, type LibraryItem, type LibraryItemDetail } from "@/api";
import { toastError } from "@/app/toast";

const MAX_ROWS = 50;

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPick: (detail: LibraryItemDetail) => void;
  /** A track to leave out of the list (the one being edited). */
  excludeId?: number;
}

const matches = (it: LibraryItem, q: string) =>
  !q || [it.title, (it.artists || []).join(" "), it.album].filter(Boolean).join(" ").toLowerCase().includes(q);

/** "Copy from…": search saved tracks, then copy their artists/genres/albums/year/custom fields. */
export function CopyMetaDialog({ open, onOpenChange, onPick, excludeId }: Props) {
  const [q, setQ] = useState("");
  const { data, isPending, isError } = useQuery({ queryKey: ["library", "copy-picker"], queryFn: listLibrary, enabled: open, staleTime: 0 });

  const items = (data?.items ?? []).filter((it) => it.id !== excludeId).filter((it) => matches(it, q.trim().toLowerCase())).slice(0, MAX_ROWS);

  const pick = async (id: number) => {
    try {
      onPick(await getTrack(id));
      onOpenChange(false);
    } catch (e) {
      toastError(e instanceof Error ? e.message : "Track not found");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>Copy metadata from…</DialogTitle>
          <DialogDescription>Artists, genres, albums, year and custom tags are copied. Title and cover are kept.</DialogDescription>
        </DialogHeader>
        <FormField label="Search tracks">
          <Input autoComplete="off" placeholder="Search tracks…" value={q} onChange={(e) => setQ(e.target.value)} />
        </FormField>
        <div className="flex max-h-[50vh] min-w-0 flex-col gap-1 overflow-y-auto">
          {isPending && Array.from({ length: 4 }, (_, i) => <Skeleton key={i} shape="rect" className="h-9 w-full" />)}
          {isError && <EmptyState icon={<SearchX aria-hidden />} title="Library unavailable" description="Saved tracks could not be loaded." />}
          {data && items.length === 0 && (
            <EmptyState icon={<SearchX aria-hidden />} title="No matching tracks." description="Try a different title, artist or album." />
          )}
          {items.map((it) => (
            <MediaRow
              key={it.id}
              size="sm"
              title={it.title || it.filename || String(it.id)}
              subtitle={(it.artists || []).join(", ")}
              cover={coverUrl(it.id, it.updated_at || "")}
              onSelect={() => void pick(it.id)}
            />
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
