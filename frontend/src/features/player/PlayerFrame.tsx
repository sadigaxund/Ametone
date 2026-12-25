import type { ComponentProps, ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { Button, Tooltip } from "my-you-eye";

/** A small round button of a player: beside Play and in the footer. */
export function PlayerButton({ label, ...rest }: { label: string } & Omit<ComponentProps<typeof Button>, "variant" | "shape" | "size" | "aria-label">) {
  return <Tooltip content={label}><Button type="button" variant="ghost-soft" shape="round" size="icon-sm" aria-label={label} data-player-button="" {...rest} /></Tooltip>;
}

/** The row of five, and the footer's two groups under it: the same in every player. */
export const PlayerRow = ({ children }: { children: ReactNode }) => <div className="player-row">{children}</div>;
export const PlayerFoot = ({ left, right }: { left: ReactNode; right: ReactNode }) => (
  <div className="player-row player-foot"><span className="player-side">{left}</span><span className="player-side">{right}</span></div>
);

interface Props {
  /** The cover or the time; it takes the height the rest leaves. */
  top: ReactNode;
  info: ReactNode;
  line: ReactNode;
  row: ReactNode;
  left: ReactNode;
  right: ReactNode;
  /** Lies over the top's right side and ends above the controls. */
  over?: ReactNode;
  /** A press on the top. */
  onTop?: () => void;
  /** Over the whole window: larger time, and the ⌄ that leaves it. */
  close?: { label: string; run: () => void };
  /** It lies on a picture: white in every theme. */
  picture?: boolean;
}

/** The layout of the full player and of Study. Its own width decides the shape (styles/player-frame.css): a column, or
 *  with room the line over the full width and the footer's groups in the corners. */
export function PlayerFrame({ top, info, line, row, left, right, over, onTop, close, picture }: Props) {
  return (
    <div className="player-frame" data-picture={picture ? "" : undefined} data-big={close ? "" : undefined}>
      <div className="player-top" data-press={onTop ? "" : undefined} onClick={onTop}>{top}{over}</div>
      <div className="player-low">
        <div className="player-info">{info}</div>
        <div className="player-line">{line}</div>
        <PlayerRow>{row}</PlayerRow>
        <PlayerFoot left={left} right={right} />
      </div>
      {close && (
        <div className="pt-safe-top absolute left-3 top-3 z-[1]">
          <Tooltip content={close.label}>
            <Button type="button" variant="ghost-soft" shape="round" size="icon" aria-label={close.label} data-player-button="" onClick={close.run}><ChevronDown aria-hidden /></Button>
          </Tooltip>
        </div>
      )}
    </div>
  );
}
