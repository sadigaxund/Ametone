export const LOOKAHEAD = 1.2; // seconds of audio scheduled ahead
export const START_DELAY = 0.06; // a scheduled change lands this far after "now"
export const SEEK_FADE = 0.005;
export const TICK_MS = 40;

export interface PlayerHooks {
  range(): { start: number; end: number };
  onTime(songSeconds: number): void;
  onPlaying(playing: boolean): void;
  onWaiting(waiting: boolean): void;
  onError(message: string): void;
}
