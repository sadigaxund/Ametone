import { useState } from "react";
import { Check, ChevronDown, Music, Plus } from "lucide-react";
import { Button, Image, Input, Skeleton } from "my-you-eye";
import type { DetailChoice } from "@/api";
import { OptionList, Two } from "./Choices";
import { listOf, sizeText, type DetailRow } from "./plan";

const valueText = (r: DetailRow, i = r.at) => {
  const a = r.answers[i];
  return !a ? "" : r.field === "Cover" ? sizeText([a.w ?? 0, a.h ?? 0]) : listOf(a.v).join(", ");
};
const yours = (r: DetailRow) => r.mine.join(", ");

/** The second line: what the tick does, else what you have, and who says it. */
function Under({ r }: { r: DetailRow }) {
  const by = r.answers[r.at]?.s.join(", ");
  if (!by) return <>Not in any source</>;
  if (r.same) return <>Same as yours</>;
  if (r.on) return <><span className="font-medium text-primary">{r.does === "Fills" ? "Fills" : `${r.does} ${yours(r)}`}</span> · {by}</>;
  return <>{r.mine.length ? `Yours: ${yours(r)} · ` : ""}{by}</>;
}

/** A tag's name: one of yours, the source's, or a new one typed in place. */
function TagName({ r, keys, onName }: { r: DetailRow; keys: readonly string[]; onName: (name: string) => void }) {
  const [typing, setTyping] = useState(false);
  if (typing) {
    const done = (v: string) => { setTyping(false); if (v.trim()) onName(v.trim()); };
    return (
      <Input
        size="sm" autoFocus aria-label={`Name for ${r.field}`} defaultValue={r.name} maxLength={100} className="w-24 shrink-0 @md:w-28"
        onKeyDown={(e) => { if (e.key === "Enter") done(e.currentTarget.value); if (e.key === "Escape") { e.stopPropagation(); setTyping(false); } }}
        onBlur={(e) => done(e.currentTarget.value)}
      />
    );
  }
  const others = keys.filter((k) => k.toLowerCase() !== r.field.toLowerCase());
  return (
    <OptionList
      label="Save As" align="start"
      options={[
        { key: "\u0000own", a: r.field, b: "The source's name", on: r.name === r.field, onSelect: () => onName(r.field) },
        ...others.map((k) => ({ key: k, a: k, b: "Your tag", on: r.name === k, onSelect: () => onName(k) })),
        { key: "\u0000new", a: "New Name", b: "Type your own", on: false, onSelect: () => setTimeout(() => setTyping(true), 50) },
      ]}
      trigger={
        <button type="button" aria-label={`Save ${r.field} as ${r.name}`} className="focus-ring flex h-9 w-20 shrink-0 cursor-pointer items-center gap-1 rounded-ui-sm text-start text-xs text-muted @md:w-28">
          <span className="truncate">{r.name}</span><ChevronDown aria-hidden className="size-3 shrink-0" />
        </button>
      }
    />
  );
}

interface Props {
  rows: DetailRow[];
  /** Sources are still being asked: a row without an answer waits, and other answers may still join. */
  busy?: boolean;
  /** Your library's tag names. */
  keys: readonly string[];
  onChoose: (field: string, c: DetailChoice) => void;
  onName: (field: string, name: string) => void;
}

function Row({ r, busy, keys, onChoose, onName }: Omit<Props, "rows"> & { r: DetailRow }) {
  const none = r.answers.length === 0, pic = r.field === "Cover" ? r.answers[r.at]?.thumb : undefined;
  return (
    <li data-detail={r.field} className="flex min-h-12 min-w-0 items-center gap-2 border-b border-border-subtle pl-3 last:border-0">
      {r.tag ? <TagName r={r} keys={keys} onName={(n) => onName(r.field, n)} /> : <span className="w-20 shrink-0 text-xs text-muted @md:w-28">{r.name}</span>}
      <span className="flex min-w-0 flex-1 items-center gap-3 py-1.5">
        {pic && <Image src={pic} alt="" aspect="square" radius="sm" className="size-8 shrink-0" />}
        {none && busy
          ? <Skeleton shape="rect" className="h-3 w-40 max-w-full rounded-ui-sm" />
          : <Two a={<span className={r.same || none ? "text-muted" : ""}>{none ? yours(r) || "Empty" : valueText(r)}</span>} b={<Under r={r} />} />}
      </span>
      <OptionList
        label={`Answers for ${r.name}`}
        options={r.answers.map((a, i) => ({ key: String(i), a: valueText(r, i), b: a.s.join(", "), on: i === r.at, onSelect: () => onChoose(r.field, { at: i }) }))}
        trigger={<Button type="button" variant="ghost" size="icon-sm" disabled={busy || r.answers.length < 2} aria-label={`Other answers for ${r.name}`} className="shrink-0"><ChevronDown aria-hidden /></Button>}
      />
      <Button
        type="button" variant="ghost" size="icon-sm" disabled={none || r.same} aria-pressed={r.on} aria-label={`Use ${r.name}`} className="shrink-0"
        onClick={() => onChoose(r.field, { on: !r.on })}
      >
        {r.on ? <Check aria-hidden className="text-primary" /> : <Plus aria-hidden />}
      </Button>
    </li>
  );
}

export function DetailRows({ rows, ...on }: Props) {
  const tags = rows.filter((r) => r.tag);
  return (
    <ul className="m-0 list-none p-0 pb-6">
      {rows.filter((r) => !r.tag).map((r) => <Row key={r.field} r={r} {...on} />)}
      {tags.length > 0 && <li className="flex h-8 items-end pb-1 pl-3 text-xs font-semibold">Custom Tags</li>}
      {tags.map((r) => <Row key={r.field} r={r} {...on} />)}
    </ul>
  );
}

/** The rows while the sources are asked. */
export const RowsLoading = () => (
  <ul aria-label="Searching" className="m-0 list-none p-0">
    {["Cover", "Title", "Subtitle", "Artist", "Album", "Year", "Genre"].map((n) => (
      <li key={n} className="flex min-h-12 items-center gap-2 border-b border-border-subtle pl-3 last:border-0">
        <span className="w-20 shrink-0 text-xs text-muted @md:w-28">{n}</span><Skeleton shape="rect" className="h-3 w-40 max-w-full rounded-ui-sm" />
      </li>
    ))}
  </ul>
);

export const Cover = ({ src, size = "size-11" }: { src?: string; size?: string }) => (
  <Image src={src || "data:,"} alt="" aspect="square" radius="sm" fallback={<Music aria-hidden className="size-1/3" />} className={`${size} shrink-0`} />
);
