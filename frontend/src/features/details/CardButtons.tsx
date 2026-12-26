import { History, Search } from "lucide-react";
import { Button, Tooltip } from "my-you-eye";
import { useCanEdit, useFeature } from "@/app/configStore";
import { openEditorDetails } from "./window";

/** Search and History at the right of the Metadata card's name; none on a server without them. */
export function CardButtons() {
  const there = useFeature("details"), may = useCanEdit();
  if (!there || !may) return null;
  return (
    <span className="-my-2 ml-auto flex shrink-0 items-center gap-2">
      <Button type="button" variant="secondary" size="sm" onClick={() => openEditorDetails("search")}><Search aria-hidden /> Search</Button>
      <Tooltip content="History"><Button type="button" variant="secondary" size="icon-sm" className="size-8" aria-label="History" onClick={() => openEditorDetails("history")}><History aria-hidden /></Button></Tooltip>
    </span>
  );
}
