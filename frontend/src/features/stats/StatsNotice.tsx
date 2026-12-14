import { useState } from "react";
import { TriangleAlert } from "lucide-react";
import { Button, Card, CardContent } from "my-you-eye";
import type { Stats } from "@/api";

const KEY = "ametone.stats.notice";
const day = (iso: string) => new Date(iso.length === 10 ? `${iso}T12:00` : iso).toLocaleDateString([], { day: "numeric", month: "long" });

/** The server could not read the stats file and kept it aside (stats.py `_open`): said here until it is dismissed on
 *  this device. The same plain card as the away banner. */
export function StatsNotice({ notice }: { notice: Stats["notice"] }) {
  const [seen, setSeen] = useState(() => localStorage.getItem(KEY));
  if (!notice || seen === notice.at) return null;
  const dismiss = () => {
    localStorage.setItem(KEY, notice.at);
    setSeen(notice.at);
  };
  return (
    <Card variant="outlined">
      <CardContent className="flex items-center gap-3">
        <TriangleAlert aria-hidden className="size-5 shrink-0 text-warning" />
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="text-sm font-semibold">{notice.restored ? "Stats Restored from a Copy" : "Stats Started Over"}</span>
          <span className="text-sm text-muted [overflow-wrap:anywhere]">
            {`On ${day(notice.at)} the server could not read its stats file. ${notice.restored ? `It went on from its copy of ${day(notice.restored)}.` : "There was no copy to go on from."}`}
            {notice.kept_as ? ` The old file is kept as ${notice.kept_as}.` : ""}
          </span>
        </div>
        <Button variant="secondary" size="sm" className="shrink-0" onClick={dismiss}>OK</Button>
      </CardContent>
    </Card>
  );
}
