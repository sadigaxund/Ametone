import { useEffect, useRef, useState } from "react";
import { Music } from "lucide-react";
import { MediaRow } from "my-you-eye";
import { phonePlugin, type PhoneAudio } from "@/api/local/native";

const time = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

// Pictures already looked up (a repeated search shows them at once); "" = the file has none.
const thumbs = new Map<string, string>();

/**
 * One This Phone search result. Its picture is looked up only once the row scrolls into view (owner, 2026-12-08):
 * a search can list 200 files, and reading every file's cover up front would make the list wait.
 */
export function PhoneAudioRow({ r, onSelect }: { r: PhoneAudio; onSelect: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [cover, setCover] = useState<string | null>(thumbs.get(r.uri) || null);
  useEffect(() => {
    const el = box.current;
    const p = phonePlugin();
    if (!el || !p?.thumb || thumbs.has(r.uri)) return;
    let gone = false;
    const io = new IntersectionObserver((seen) => {
      if (!seen.some((e) => e.isIntersecting)) return;
      io.disconnect();
      void p.thumb!({ uri: r.uri, size: 96 }).then((t) => {
        thumbs.set(r.uri, t.url);
        if (!gone && t.url) setCover(t.url);
      }).catch(() => thumbs.set(r.uri, ""));
    }, { rootMargin: "200px" });
    io.observe(el);
    return () => { gone = true; io.disconnect(); };
  }, [r.uri]);
  return (
    <div ref={box} role="listitem" className="min-w-0">
      <MediaRow
        title={r.title || r.name} subtitle={[r.artist, r.where].filter(Boolean).join(" · ")} cover={cover}
        fallbackIcon={<Music aria-hidden />} meta={time(r.duration)} onSelect={onSelect}
      />
    </div>
  );
}
