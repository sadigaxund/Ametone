import { useState } from "react";
import { Button, Input, FormField, Collapsible, Marquee, AmbientBackdrop } from "my-you-eye";
import { Heart, Moon } from "lucide-react";
import { BottomSheet, ToggleButton } from "@/components/local";
import { LONG } from "./data";
import { Case, KitSection } from "./KitSection";

const COVERS = ["/icon-192.png", "/icon-rounded-512.png", "/icon-512.png"];

export function MiscKit() {
  const [open, setOpen] = useState(true);
  const [cover, setCover] = useState(0);
  const [none, setNone] = useState(false);
  const [fav, setFav] = useState(true);
  const [sleep, setSleep] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [full, setFull] = useState(false);
  return (
    <>
      <KitSection title="Collapsible" note="Closed content is inert (not tabbable).">
        <Collapsible title="Export options (closed by default)">
          <div className="flex flex-col gap-3 p-3">
            <FormField label="Filename"><Input defaultValue="Daft Punk - Around the World.mp3" /></FormField>
          </div>
        </Collapsible>
        <Collapsible title={LONG} open={open} onOpenChange={setOpen}>
          <p className="m-0 p-3 text-sm text-muted">Controlled by the page: {open ? "open" : "closed"}.</p>
        </Collapsible>
        <Collapsible title="Disabled" disabled><p>Hidden</p></Collapsible>
      </KitSection>
      <KitSection title="AmbientBackdrop" note="Cross-fades when the image changes; renders nothing without a url.">
        <div className="min-w-0 overflow-hidden rounded-ui-lg border border-border">
          <AmbientBackdrop src={none ? null : COVERS[cover]} className="flex min-h-40 min-w-0 flex-col justify-end gap-3 p-4">
          <div className="relative min-w-0">
            <p className="m-0 truncate text-lg font-semibold">Now playing</p>
            <p className="m-0 truncate text-sm text-muted">Text stays readable over the blur</p>
          </div>
          <div className="relative flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={() => setCover((c) => (c + 1) % COVERS.length)}>Next cover</Button>
            <Button size="sm" variant="secondary" onClick={() => setNone((n) => !n)}>{none ? "Show image" : "Remove image"}</Button>
          </div>
          </AmbientBackdrop>
        </div>
      </KitSection>
      <KitSection title="Marquee" note="Scrolls only when clipped; pauses on hover or focus; ellipsis under reduced motion.">
        <Case label="Overflowing (220 chars) in a narrow box"><div className="w-56 max-w-full"><Marquee>{LONG}</Marquee></div></Case>
        <Case label="Overflowing with spaces"><div className="w-56 max-w-full"><Marquee>Around the World (Remastered 2021) - Daft Punk feat. Many Guests</Marquee></div></Case>
        <Case label="Fits: stays static"><div className="w-56 max-w-full"><Marquee>Nightcall</Marquee></div></Case>
      </KitSection>
      <KitSection title="ToggleButton and BottomSheet">
        <div className="flex flex-wrap items-center gap-2">
          <ToggleButton size="icon-sm" pressed={fav} onPressedChange={setFav} aria-label="Favorite"><Heart aria-hidden className={fav ? "fill-current" : ""} /></ToggleButton>
          <ToggleButton size="icon-sm" pressed={sleep} onPressedChange={setSleep} aria-label="Sleep timer"><Moon aria-hidden /></ToggleButton>
          <ToggleButton size="lg" pressed={fav} onPressedChange={setFav} aria-label="Favorite (lg)"><Heart aria-hidden className={fav ? "fill-current" : ""} /></ToggleButton>
          <ToggleButton size="sm" pressed={sleep} onPressedChange={setSleep}>Favorites only</ToggleButton>
          <ToggleButton size="sm" pressed disabled>Disabled</ToggleButton>
          <Button size="sm" onClick={() => setSheet(true)}>Open sheet</Button>
          <Button size="sm" variant="secondary" onClick={() => setFull(true)}>Open full sheet</Button>
        </div>
        <BottomSheet open={sheet} onOpenChange={setSheet} title="Add to playlist" description="Pick a destination. Swipe the handle down to close.">
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {["Late night drive", "Focus", LONG].map((n) => (
              <li key={n} className="min-w-0 truncate rounded-ui border border-border px-3 py-2 text-sm">{n}</li>
            ))}
          </ul>
        </BottomSheet>
        <BottomSheet open={full} onOpenChange={setFull} title="Now playing" hideTitle size="full">
          <div className="flex flex-col gap-3">
            {Array.from({ length: 30 }, (_, i) => <p key={i} className="m-0 text-sm">Queue item {i + 1}</p>)}
          </div>
        </BottomSheet>
      </KitSection>
    </>
  );
}
