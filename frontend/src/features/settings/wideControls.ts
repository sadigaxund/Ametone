// Rows whose controls are wider than a phone's label column allows (Users, Change Password). Between the library's
// stacking point and 40rem, the controls wrap inside a column of 55% of the row, so the label keeps room;
// below the stacking point the row stacks and they take the full width. (my-you-eye SettingsRow keeps the control at
// its natural width beside the label: noted in .dev/port/my-you-eye-notes.md.)
/** Change Password: on a narrow row the two fields and the button stack as one column of full-width rows. */
export const STACK_NARROW =
  "@max-[40rem]/settings-row:grid @max-[40rem]/settings-row:w-[55cqw] @max-[40rem]/settings-row:grid-cols-1 @max-sm/settings-row:w-full";

export const WRAP_NARROW =
  "@max-[40rem]/settings-row:flex @max-[40rem]/settings-row:w-[55cqw] @max-[40rem]/settings-row:flex-wrap @max-[40rem]/settings-row:justify-end @max-sm/settings-row:w-full @max-sm/settings-row:justify-start";
