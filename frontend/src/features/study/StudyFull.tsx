import { useRef } from "react";
import { ChevronDown } from "lucide-react";
import { Drawer, DrawerContent, DrawerTitle } from "my-you-eye";
import { selectBar } from "@/app/keys/start";
import { useBackToClose } from "@/util/useBackToClose";
import { usePicture } from "./PicturePanel";
import { setFull, useStudy } from "./session";
import { SongLine } from "./SongLine";
import { Timer } from "./Timer";

/** The big view: the picture over the whole window with the timer and the sound's line. It slides up and back down like
 *  the full player (the arrow, Esc, Back, a drag down); the timer runs on. */
export function StudyFull() {
  const open = useStudy((s) => s.full);
  const from = useRef<HTMLElement | null>(null);
  const url = usePicture();
  const close = () => setFull(false);
  useBackToClose(open, close);
  return (
    <Drawer open={open} onOpenChange={(o) => { if (!o) close(); }}>
      <DrawerContent
        data-study-full=""
        side="bottom" dragArea="content" size="screen" showClose={false} grabber={false} aria-describedby={undefined}
        onOpenAutoFocus={(e) => {
          from.current = document.activeElement as HTMLElement | null;
          e.preventDefault();
          (e.currentTarget as HTMLElement).focus();
        }}
        onCloseAutoFocus={(e) => {
          if (selectBar()) return e.preventDefault();
          if (!from.current?.isConnected) return;
          e.preventDefault();
          from.current.focus();
        }}
      >
        <DrawerTitle className="sr-only">Study</DrawerTitle>
        <div className="study-picture study-full" style={{ backgroundImage: `url("${url}")` }}>
          <button type="button" aria-label="Leave Full Screen" title="Leave Full Screen" className="study-leave" onClick={close}><ChevronDown aria-hidden /></button>
          <Timer><SongLine /></Timer>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
