import { useState } from "react";
import { EmptyState, Button } from "my-you-eye";
import { Disc3, Heart, MoreVertical, Play, UserRound } from "lucide-react";
import { MediaCard, MediaGrid, MediaRow, ToggleButton } from "@/components/local";
import { LONG, TRACKS } from "./data";
import { Case, KitSection } from "./KitSection";

export function MediaKit() {
  const [current, setCurrent] = useState("t2");
  const [favs, setFavs] = useState<Set<string>>(new Set(["t1"]));
  const [last, setLast] = useState("nothing yet");
  const toggleFav = (id: string) =>
    setFavs((s) => {
      const n = new Set(s);
      if (!n.delete(id)) n.add(id);
      return n;
    });
  return (
    <KitSection title="MediaRow, MediaCard, MediaGrid" note={`Last action: ${last}`}>
      <Case label="Rows: active + playing (t2), index, broken cover, no cover, 220-char title, actions do not select">
        <div className="flex min-w-0 flex-col gap-1">
          {TRACKS.map((t, i) => (
            <MediaRow
              key={t.id}
              index={i + 1}
              title={t.title}
              subtitle={t.artist}
              cover={t.cover}
              meta={t.duration}
              active={current === t.id}
              playing={current === t.id}
              onSelect={() => { setCurrent(t.id); setLast(`select ${t.id}`); }}
              actions={
                <>
                  <ToggleButton
                    size="icon-sm" pressed={favs.has(t.id)} onPressedChange={() => toggleFav(t.id)}
                    aria-label={favs.has(t.id) ? `Unfavorite ${t.title}` : `Favorite ${t.title}`}
                  >
                    <Heart aria-hidden className={favs.has(t.id) ? "fill-current" : ""} />
                  </ToggleButton>
                  <Button variant="ghost" size="icon-sm" aria-label={`More for ${t.title}`} onClick={() => setLast(`menu ${t.id}`)}>
                    <MoreVertical aria-hidden />
                  </Button>
                </>
              }
            />
          ))}
        </div>
      </Case>
      <Case label="Small size, static (no onSelect), circle cover">
        <div className="flex min-w-0 flex-col gap-1">
          <MediaRow size="sm" title="Queue item" subtitle="Static row" cover="/icon-192.png?c=9" />
          <MediaRow size="sm" coverShape="circle" title={LONG} subtitle="Artist row" fallbackIcon={<UserRound aria-hidden />} />
        </div>
      </Case>
      <Case label="Empty list">
        <EmptyState icon={<Disc3 aria-hidden />} title="No tracks match" description="Try a different search or clear the filters." />
      </Case>
      <Case label="Grid: square, circle (artist), long title, missing cover, overlay Play">
        <MediaGrid>
          {TRACKS.map((t, i) => (
            <MediaCard
              key={t.id}
              title={t.title}
              subtitle={`${i + 1} tracks`}
              cover={t.cover}
              shape={i % 3 === 1 ? "circle" : "square"}
              active={current === t.id}
              onSelect={() => setLast(`open card ${t.id}`)}
              overlayAction={
                <Button size="icon-sm" aria-label={`Play ${t.title}`} onClick={() => { setCurrent(t.id); setLast(`play ${t.id}`); }}>
                  <Play aria-hidden />
                </Button>
              }
            />
          ))}
          <MediaCard title="Not clickable" subtitle="static card" cover="/icon-192.png?c=11" />
        </MediaGrid>
      </Case>
      <Case label="Empty grid">
        <MediaGrid empty={<EmptyState icon={<Disc3 aria-hidden />} title="Nothing to browse yet" />} />
      </Case>
    </KitSection>
  );
}
