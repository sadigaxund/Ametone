import type { Ref } from "react";
import { FolderOpen, Music } from "lucide-react";
import { MediaRow } from "my-you-eye";
import type { Pickable, SelectionContext } from "@/stores/selection";
import { RowContextMenu, RowMore } from "@/features/library/select/RowContextMenu";
import { SelectTick } from "@/features/library/select/RowParts";
import { useRowSelect } from "@/features/library/select/useRowSelect";

interface Props {
  item: Pickable;
  index: number;
  /** The list's selection; without it the row cannot be picked (a browser that only downloads). */
  ctx: SelectionContext | null;
  title: string;
  subtitle: string;
  cover: string | null;
  /** Length shown in the right column, already formatted ("3:05"), or "" when unknown. */
  length: string;
  /** Open in Import's editor: a tap, or Open in the row's menu. */
  onOpen: () => void;
  /** The row's outer element, for a lazy cover (This Phone looks it up once the row is seen). */
  boxRef?: Ref<HTMLDivElement>;
}

/**
 * One result in Import (owner 2026-12-11): This Phone files and plugin results share it. The cover (a music note
 * when there is none), the length in the right column, ⋮ with Select and Open; a long press, right-click or Select
 * starts picking several (mock S1), and the selection bar then offers the three import choices.
 */
export function ResultRow({ item, index, ctx, title, subtitle, cover, length, onOpen, boxRef }: Props) {
  const sel = useRowSelect(item, index, ctx ?? { kind: "results", list: [], inPlaylistId: null, manualPlaylists: [] });
  const can = !!ctx;
  const selecting = can && sel.selecting;
  const selected = selecting && sel.selected;
  const actions = [{ label: "Open", icon: <FolderOpen aria-hidden />, onSelect: onOpen }];
  return (
    <RowContextMenu onPick={can ? sel.pick : undefined} selecting={selecting} actions={actions}>
      <div ref={boxRef} role="listitem" className="group/row relative flex min-w-0 select-none [-webkit-touch-callout:none]" {...(can ? sel.rowProps : {})}>
        <MediaRow
          className="min-w-0 flex-1" active={selected}
          title={title} subtitle={subtitle} cover={cover}
          fallbackIcon={<Music aria-hidden />} meta={selecting || !length ? undefined : length} onSelect={selecting ? sel.pick : onOpen}
          actions={selecting ? <SelectTick selected={selected} onToggle={sel.pick} name={title} /> : <RowMore name={title} onPick={can ? sel.pick : undefined} actions={actions} />}
        />
      </div>
    </RowContextMenu>
  );
}
