// Local stand-in until my-you-eye ships AutocompleteInput.
// Upstream: sadigaxund/my-you-eye#56
import { forwardRef, useCallback, useId, type KeyboardEvent } from "react";
import { Input, type InputProps } from "my-you-eye";
import { SuggestPopover, optionId } from "./SuggestPopover";
import { useSuggest, type SuggestFn } from "./useSuggest";

export interface AutocompleteInputProps extends Omit<InputProps, "value" | "defaultValue" | "onChange" | "role"> {
  value: string;
  onValueChange: (value: string) => void;
  /** Async suggestions for the current text (also called with "" on focus). */
  suggest?: SuggestFn;
  /** Fired when a suggestion is chosen (after `onValueChange`). */
  onPick?: (value: string) => void;
  debounceMs?: number;
  maxSuggestions?: number;
}

export const AutocompleteInput = forwardRef<HTMLInputElement, AutocompleteInputProps>(function AutocompleteInput(
  { value, onValueChange, suggest, onPick, debounceMs = 150, maxSuggestions = 10, onKeyDown, onFocus, onBlur, ...rest },
  ref,
) {
  const listId = useId();
  const accept = useCallback(() => true, []);
  const sg = useSuggest({ query: value, suggest, debounceMs, maxSuggestions, accept });

  const pick = (item: string) => {
    onValueChange(item);
    onPick?.(item);
    sg.close();
  };

  const keyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    onKeyDown?.(e);
    if (e.defaultPrevented || sg.navKey(e)) return;
    if (e.key === "Enter" && sg.activeIndex >= 0) {
      e.preventDefault();
      pick(sg.items[sg.activeIndex] ?? "");
    }
  };

  return (
    <SuggestPopover
      open={sg.open}
      items={sg.items}
      activeIndex={sg.activeIndex}
      listId={listId}
      onPick={pick}
      onHover={sg.setActive}
      onDismiss={sg.close}
    >
      <Input
        {...rest}
        ref={ref}
        value={value}
        role="combobox"
        autoComplete="off"
        aria-expanded={sg.open}
        aria-controls={sg.open ? listId : undefined}
        aria-activedescendant={sg.activeIndex >= 0 ? optionId(listId, sg.activeIndex) : undefined}
        aria-autocomplete="list"
        onChange={(e) => {
          sg.touch();
          onValueChange(e.target.value);
        }}
        onKeyDown={keyDown}
        onFocus={(e) => {
          sg.focus();
          onFocus?.(e);
        }}
        onBlur={(e) => {
          sg.blur();
          onBlur?.(e);
        }}
      />
    </SuggestPopover>
  );
});
