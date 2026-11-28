// What the preview engine needs from its host (the controller wires these to the stores).
export interface EngineHooks {
  rangeStart(): number;
  rangeEnd(): number;
  duration(): number;
  /** Active element emitted `playing`, or a handoff completed. */
  onPlaying(): void;
  onPause(): void;
  onTime(current: number): void;
  onLoadingChange(loading: boolean): void;
  onError(message: string): void;
  onSeekBlocked(t: number): void;
  /** `stopPlayback` finished resetting the audio side. */
  onStopped(): void;
  /** Seek outside what the playing tail holds: start a new tail at `t`; false when that is not possible. */
  onTailSeek(t: number): boolean;
  /** A tail stopped being audible (handed over or superseded): its server render can go. */
  onTailRetired(tailUrl: string): void;
}
