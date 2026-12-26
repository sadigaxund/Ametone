// The Details window: Search and History, for the song in the editor or one of the library (LIB-75, LIB-76).
import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, Tabs, TabsList, TabsTrigger } from "my-you-eye";
import { mediaUrl, type CoverSize, type LibraryItem } from "@/api";
import { toastFail } from "@/app/toastFail";
import { savedDelimiter, useMeta } from "@/stores/downloadMeta";
import { useEditTrack } from "@/stores/editTrack";
import { usePreview } from "@/stores/previewStore";
import { useBackToClose } from "@/util/useBackToClose";
import { bringBack, inEditor, valueIsNow } from "./bringBack";
import { pictureData, useCoverSize } from "./coverSize";
import { HistoryTab } from "./HistoryTab";
import type { HistoryChange } from "./historyText";
import { ManyDialog } from "./many/ManyDialog";
import { mineOfTrack, patchOf, type Mine } from "./plan";
import { SearchTab } from "./SearchTab";
import { mineOfEditor, saveFound, saveTrack, takeIntoEditor } from "./take";
import { editorSong } from "./editorSong";
import { closeDetails, useDetailsWindow, type DetailsTab } from "./window";

export function DetailsWindow() {
  const open = useDetailsWindow((s) => s.open);
  if (!open) return null;
  if (open.kind === "many") return <ManyDialog />;
  return open.kind === "editor" ? <Editor tab={open.tab} /> : <Track item={open.item} tab={open.tab} />;
}

function Frame({ tab, search, history }: { tab: DetailsTab; search: React.ReactNode; history: React.ReactNode }) {
  const [at, setAt] = useState(tab);
  // Search starts when its tab is first seen, and stays as it is behind History.
  const [seen, setSeen] = useState(tab === "search");
  useBackToClose(true, closeDetails);
  return (
    <Dialog open onOpenChange={(o) => !o && closeDetails()}>
      <DialogContent size="lg" aria-describedby={undefined} onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogHeader><DialogTitle>Details</DialogTitle></DialogHeader>
        <div className="@container flex min-w-0 flex-col gap-3">
          <Tabs value={at} onValueChange={(v) => { setAt(v as DetailsTab); if (v === "search") setSeen(true); }}>
            <TabsList fullWidth aria-label="Details"><TabsTrigger value="search">Search</TabsTrigger><TabsTrigger value="history">History</TabsTrigger></TabsList>
          </Tabs>
          {seen && <div hidden={at !== "search"}>{search}</div>}
          {at === "history" && <div>{history}</div>}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Editor({ tab }: { tab: DetailsTab }) {
  const m = useMeta();
  const ed = useEditTrack((s) => s.editing);
  const { start, end, duration } = usePreview();
  const cover: CoverSize = useCoverSize(m.thumbSrc);
  // A new picture is not in the library track yet, so the server compares with the file's only while it is unchanged.
  const id = ed && !ed.phone && ed.detail.id > 0 ? ed.detail.id : undefined;
  const length = Math.round((end > start ? end - start : duration) || ed?.detail.duration || 0);
  const mine: Mine = { ...mineOfEditor(m), cover };
  return (
    <Frame
      tab={tab}
      search={
        <SearchTab
          keep={editorSong()} verb="Use" mine={mine} song={{ title: m.title, subtitle: m.subtitle, artists: m.artists, length, track: m.thumbBase64 ? undefined : id }}
          onCancel={closeDetails} onTake={async (rows) => { if (await takeIntoEditor(rows)) closeDetails(); }}
        />
      }
      history={<HistoryTab id={id} can={(c) => inEditor(c)} isNow={(c) => valueIsNow(c, mine)} onBack={(cs) => void bringBack(cs)} />}
    />
  );
}

function Track({ item, tab }: { item: LibraryItem; tab: DetailsTab }) {
  const [picked, setPicked] = useState<HistoryChange[]>([]);
  const was = mineOfTrack(item);
  const now = picked.reduce((m, c) => valueIsNow.put(m, c), was);
  const cover = picked.find((c) => c.field === "cover");
  const save = async () => {
    let base64: string | undefined;
    try {
      if (cover) base64 = (await pictureData(mediaUrl(`/covers/${String(cover.old)}`))).base64;
    } catch (e) {
      return toastFail("This picture is no longer kept", "Old cover failed", e);
    }
    if (await saveTrack(item, patchOf(was, now, item.delimiter || savedDelimiter()), base64)) closeDetails();
  };
  return (
    <Frame
      tab={tab}
      search={
        <SearchTab
          verb="Save" mine={was} song={{ title: item.title ?? "", subtitle: item.subtitle ?? "", artists: item.artists ?? [], length: Math.round(item.duration ?? 0), track: item.id > 0 ? item.id : undefined }}
          onCancel={closeDetails} onTake={async (rows) => { if (await saveFound(item, rows)) closeDetails(); }}
        />
      }
      history={
        <HistoryTab
          id={item.id > 0 ? item.id : undefined} can={(c) => c.field !== "cut" && c.field !== "effects" && (c.field !== "cover" || !!c.old)}
          isNow={(c) => (c.field === "cover" ? cover === c : valueIsNow(c, now))}
          onBack={(cs) => setPicked((p) => [...p.filter((x) => !cs.some((c) => c.field === x.field)), ...cs])}
          save={{ n: picked.length, run: save, cancel: closeDetails }}
        />
      }
    />
  );
}
