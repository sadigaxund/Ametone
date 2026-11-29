/**
 * SegmentedControl spanning its row with equal segments (instead of hugging the left and leaving the row empty).
 * Workaround for a my-you-eye gap (no full-width mode); see .dev/port/my-you-eye-notes.md, SegmentedControl.
 */
export const FILL = "flex w-full [&>*]:flex-1";
