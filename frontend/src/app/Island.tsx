import type { ComponentProps, Ref } from "react";

/** The floating island at the bottom of the page: the player's, Import's and Study's. Its place and size are `.island` in
 *  styles/app.css, which also gives the page its room under the last card. */
export function Island({ className = "", ref, ...rest }: ComponentProps<"div"> & { ref?: Ref<HTMLDivElement> }) {
  return (
    <div
      role="region" data-player-bar data-pane="island" ref={ref} {...rest}
      className={`island backdrop-blur-ui fixed z-[var(--z-dropdown)] flex items-center overflow-hidden rounded-[var(--radius-island)] border border-border/80 bg-surface-opaque/85 shadow-lg ${className}`}
    />
  );
}
