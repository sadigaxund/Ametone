import { useEffect, useRef } from "react";
import { Image as ImageIcon, ImagePlus } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "my-you-eye";
import { toastFail } from "@/app/toastFail";
import { loadOwnPicture, setOwnPicture, useOwnPicture } from "./ownPicture";
import { PICTURES } from "./pictures";
import { setStudyPrefs, useStudyPrefs } from "./prefs";

/** The address of the chosen picture. */
export function usePicture(): string {
  const id = useStudyPrefs((s) => s.picture), own = useOwnPicture((s) => s.url);
  useEffect(loadOwnPicture, []);
  return id === "own" && own ? own : (PICTURES.find((p) => p.id === id) ?? PICTURES[0]).url;
}

function PictureCard({ name, small, on, onPick }: { name: string; small: string | null; on: boolean; onPick: () => void }) {
  return (
    <button type="button" aria-pressed={on} data-on={on ? "" : undefined} onClick={onPick} className="study-tile flex min-w-0 flex-col overflow-hidden text-xs">
      {small ? <img src={small} alt="" className="block h-16 w-full object-cover" /> : <span className="grid h-16 w-full place-items-center text-muted"><ImagePlus aria-hidden className="size-5" /></span>}
      <span className="w-full truncate px-1.5 py-2 text-center">{name}</span>
    </button>
  );
}

/** The small button in the picture's corner: the five pictures and your own. */
export function PicturePanel() {
  const id = useStudyPrefs((s) => s.picture), own = useOwnPicture((s) => s.url);
  const input = useRef<HTMLInputElement>(null);
  const choose = async (file: File | undefined) => {
    if (!file) return;
    try {
      await setOwnPicture(file);
      setStudyPrefs({ picture: "own" });
    } catch (e) {
      toastFail("Could not use that picture", "Study picture failed", e);
    }
  };
  const pickOwn = () => (own && id !== "own" ? setStudyPrefs({ picture: "own" }) : input.current?.click());
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" aria-label="Choose Picture" title="Choose Picture" className="study-btn absolute bottom-4 right-4"><ImageIcon aria-hidden /></button>
      </PopoverTrigger>
      <PopoverContent side="top" align="end" className="w-96 max-w-[calc(100vw-2rem)]">
        <div role="group" aria-label="Picture" className="grid grid-cols-3 gap-2.5">
          {PICTURES.map((p) => <PictureCard key={p.id} name={p.name} small={p.small} on={id === p.id} onPick={() => setStudyPrefs({ picture: p.id })} />)}
          <PictureCard name="Your Own" small={own} on={id === "own"} onPick={pickOwn} />
        </div>
        <input ref={input} type="file" accept="image/*" hidden onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ""; }} />
      </PopoverContent>
    </Popover>
  );
}
