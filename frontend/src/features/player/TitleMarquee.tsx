import { Marquee } from "my-you-eye";

/** A player title or artist line: loops one way when clipped, with the agreed seam (option D: faded edges and a
 * small accent dot between the end and the repeat). */
export function TitleMarquee({ children, className }: { children: string; className?: string }) {
  return (
    <Marquee mode="loop" fadeEdges className={className} separator={<span aria-hidden className="block size-[0.3em] rounded-full bg-primary" />}>
      {children}
    </Marquee>
  );
}
