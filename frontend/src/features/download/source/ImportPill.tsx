// The import queue's pill under the top bar ("Importing 4 of 10") and its list: a panel on a computer, a sheet on a phone.
import { Music } from "lucide-react";
import { Button, Image, Progress, ProgressRing } from "my-you-eye";
import { toastFail } from "@/app/toastFail";
import { TopPill } from "@/app/TopPill";
import { clearFailed, queueCount, retryItem, stopQueue, useImportQueue, type QueueItem } from "./importQueue";

/** Rows drawn of a long list; the rest are counted. */
const SHOWN = 100;

const tracks = (n: number) => `${n} track${n === 1 ? "" : "s"}`;

function Row({ it, children }: { it: QueueItem; children?: React.ReactNode }) {
  const working = it.state === "working", failed = it.state === "failed" || it.state === "notfound";
  return (
    <li className="flex min-w-0 items-center gap-3 px-1 py-1.5">
      <Image src={it.thumbnail || "data:,"} alt="" aspect="square" radius="sm" fallback={<Music aria-hidden className="size-1/3" />} className="size-9 shrink-0" />
      <div className="min-w-0 flex-1 text-sm">
        <p className="m-0 truncate font-medium">{it.title || it.url}</p>
        <p className={`m-0 text-xs text-muted ${failed ? "" : "truncate"}`}>{failed ? it.reason : it.author}</p>
        {working && <Progress className="mt-1.5" size="xs" value={it.progress ?? 0} aria-label={`Importing ${it.title}`} />}
      </div>
      {children}
    </li>
  );
}

function Group({ title, items, render }: { title: string; items: QueueItem[]; render: (it: QueueItem) => React.ReactNode }) {
  if (!items.length) return null;
  return (
    <section aria-label={title} className="flex min-w-0 flex-col">
      <h3 className="m-0 px-1 pb-0.5 pt-2 text-xs font-medium text-muted">{title}</h3>
      <ul className="m-0 flex list-none flex-col p-0">{items.slice(0, SHOWN).map(render)}</ul>
      {items.length > SHOWN && <p className="m-0 px-1 py-1 text-xs text-muted">And {items.length - SHOWN} more</p>}
    </section>
  );
}

function Lists({ items }: { items: QueueItem[] }) {
  const of = (...s: QueueItem["state"][]) => items.filter((it) => s.includes(it.state));
  const waiting = of("waiting", "retrying"), failed = of("failed", "notfound");
  const note = (text: string) => <span className="shrink-0 text-xs tabular-nums text-muted">{text}</span>;
  const again = (id: string) => void retryItem(id).catch((e) => toastFail("Could not try this track again", "Import queue retry failed", e));
  return (
    <>
      <Group title="Now" items={of("working")} render={(it) => <Row key={it.id} it={it}>{note(`${it.progress ?? 0}%`)}</Row>} />
      <Group title={`Waiting · ${waiting.length}`} items={waiting} render={(it) => <Row key={it.id} it={it}>{note(it.state === "retrying" ? "Trying again soon" : "Waiting")}</Row>} />
      <Group title={`Not Imported · ${failed.length}`} items={failed} render={(it) => (
        <Row key={it.id} it={it}><Button type="button" variant="secondary" size="sm" className="shrink-0" onClick={() => again(it.id)}>Try Again</Button></Row>
      )} />
    </>
  );
}

/** Shown while the queue works, and after it while some could not be imported; `otherwise` when there is neither. */
export function ImportPill({ otherwise }: { otherwise?: React.ReactNode }) {
  const { items, active, lost } = useImportQueue();
  const failed = items.filter((it) => it.state === "failed" || it.state === "notfound").length;
  if (lost || !(active || failed > 0)) return otherwise;
  const { at, total, pct } = queueCount(items);
  const title = active ? `Importing ${at} of ${total}` : `${tracks(failed)} not imported`;
  const end = () => void (active ? stopQueue() : clearFailed()).catch((e) => toastFail("Could not change the import", "Import queue change failed", e));
  return (
    <TopPill
      kind="import" title={title} icon={<ProgressRing aria-hidden size="sm" value={active ? pct : 100} variant={active ? "default" : "danger"} />}
      action={<Button type="button" variant="ghost" size="sm" onClick={end}>{active ? "Stop" : "Clear"}</Button>}
    >
      <Lists items={items} />
    </TopPill>
  );
}
