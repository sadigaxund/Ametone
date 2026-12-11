import { useEffect, useRef, useState } from "react";
import { FolderOpen, Music } from "lucide-react";
import { MediaRow } from "my-you-eye";
import { phonePlugin } from "@/api/local/native";
import type { SelectionContext } from "@/stores/selection";
import { RowContextMenu, RowMore } from "@/features/library/select/RowContextMenu";
import { SelectTick } from "@/features/library/select/RowParts";
import type { PhoneRow } from "@/features/library/select/PhoneBar";
import { useRowSelect } from "@/features/library/select/useRowSelect";

const time = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

// Pictures already looked up (a repeated search shows them at once); "" = the file has none.
const thumbs = new Map<string, string>();

/**
 * One This Phone search result. Its picture is looked up only once the row scrolls into view (owner, 2026-12-08):
 * a search can list 200 files, and reading every file's cover up front would make the list wait. Several can be picked
 * (mock S1): a long-press, then Add as They Are or Review One by One in the selection bar.
 */
export function PhoneAudioRow({ r, index, ctx, onSelect }: { r: PhoneRow; index: number; ctx: SelectionContext; onSelect: () => void }) {
  const { selecting, selected, pick, rowProps } = useRowSelect(r, index, ctx);
  const box = useRef<HTMLDivElement>(null);
  const [cover, setCover] = useState<string | null>(thumbs.get(r.uri) || null);
  useEffect(() => {
    const el = box.current;
    const p = phonePlugin();
    if (!el || !p?.thumb || thumbs.has(r.uri)) return;
    let gone = false;
    const io = new IntersectionObserver((seen) => {
      if (!seen.some((e) => e.isIntersecting)) return;
      io.disconnect();
      void p.thumb!({ uri: r.uri, size: 96 }).then((t) => {
        thumbs.set(r.uri, t.url);
        if (!gone && t.url) setCover(t.url);
      }).catch(() => thumbs.set(r.uri, ""));
    }, { rootMargin: "200px" });
    io.observe(el);
    return () => { gone = true; io.disconnect(); };
  }, [r.uri]);
  const actions = [{ label: "Open", icon: <FolderOpen aria-hidden />, onSelect }];
  return (
    <RowContextMenu onPick={pick} selecting={selecting} actions={actions}>
    <div ref={box} role="listitem" className="group/row relative flex min-w-0 select-none [-webkit-touch-callout:none]" {...rowProps}>
      <MediaRow
        className="min-w-0 flex-1" active={selecting && selected}
        title={r.title || r.name} subtitle={[r.artist, r.where].filter(Boolean).join(" · ")} cover={cover}
        fallbackIcon={<Music aria-hidden />} meta={selecting ? undefined : time(r.duration)} onSelect={selecting ? pick : onSelect}
        actions={selecting ? <SelectTick selected={selected} onToggle={pick} name={r.title || r.name} /> : <RowMore name={r.title || r.name} onPick={pick} actions={actions} />}
      />
    </div>
    </RowContextMenu>
  );
}
