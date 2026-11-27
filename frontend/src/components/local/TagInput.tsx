// Local stand-in until my-you-eye ships TagInput.
// Upstream: sadigaxund/my-you-eye#55
import { useCallback, useId, useRef, useState, type ClipboardEvent, type KeyboardEvent } from "react";
import { X } from "lucide-react";
import { Badge, Button, cn, inputVariants, type BadgeProps } from "my-you-eye";
import { FOCUS_RING, SR_ONLY } from "./internal";
import { SuggestPopover, optionId } from "./SuggestPopover";
import { useSuggest, type SuggestFn } from "./useSuggest";

export type TagTone = NonNullable<BadgeProps["variant"]>;

export interface TagInputProps {
  value: string[];
  onChange: (next: string[]) => void;
  /** Async suggestions for the current draft text (called with "" on focus). */
  suggest?: SuggestFn;
  /** Extra text that commits the draft when typed or pasted. Default `[","]`. */
  separators?: string[];
  /** Transform a value before it is added (e.g. Title Case). */
  normalize?: (value: string) => string;
  /** When false, only suggestions can be added. Default true. */
  creatable?: boolean;
  /** Commit pending text on blur. Default true. */
  commitOnBlur?: boolean;
  tone?: TagTone;
  size?: "sm" | "md";
  placeholder?: string;
  disabled?: boolean;
  debounceMs?: number;
  maxSuggestions?: number;
  className?: string;
  id?: string;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function TagInput({
  value, onChange, suggest, separators = [","], normalize, creatable = true, commitOnBlur = true,
  tone = "neutral", size = "md", placeholder, disabled, debounceMs = 150, maxSuggestions = 10,
  className, id, ...aria
}: TagInputProps) {
  const [draft, setDraft] = useState("");
  const [status, setStatus] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const accept = useCallback((s: string) => !value.some((v) => v.toLowerCase() === s.toLowerCase()), [value]);
  const sg = useSuggest({ query: draft, suggest, debounceMs, maxSuggestions, accept });

  const sepRe = separators.length ? new RegExp(separators.map(escapeRe).join("|")) : null;

  /** Add several raw strings at once (dedupe case-insensitively); returns how many were added. */
  const add = (raws: string[], base: string[] = value): number => {
    const seen = new Set(base.map((v) => v.toLowerCase()));
    const next = [...base];
    for (const raw of raws) {
      const t = (normalize ? normalize(raw.trim()) : raw.trim()).trim();
      if (!t || seen.has(t.toLowerCase())) continue;
      seen.add(t.toLowerCase());
      next.push(t);
    }
    if (next.length === base.length) return 0;
    onChange(next);
    setStatus(`Added ${next.slice(base.length).join(", ")}`);
    return next.length - base.length;
  };

  const commitDraft = () => {
    if (!creatable || !draft.trim()) return;
    add([draft]);
    setDraft("");
    sg.touch();
  };

  const pick = (item: string) => {
    add([item]);
    setDraft("");
    sg.touch();
    inputRef.current?.focus();
  };

  const removeAt = (i: number) => {
    setStatus(`Removed ${value[i]}`);
    onChange(value.filter((_, j) => j !== i));
  };

  const editAt = (i: number) => {
    const text = value[i] ?? "";
    const rest = value.filter((_, j) => j !== i);
    if (!(draft.trim() && creatable && add([draft], rest) > 0)) onChange(rest);
    setDraft(text);
    inputRef.current?.focus();
  };

  const onType = (text: string) => {
    sg.touch();
    if (creatable && sepRe && sepRe.test(text)) {
      const parts = text.split(sepRe);
      const tail = parts.pop() ?? "";
      add(parts);
      setDraft(tail);
      return;
    }
    setDraft(text);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (sg.navKey(e)) return;
    const highlighted = sg.activeIndex >= 0 ? sg.items[sg.activeIndex] : undefined;
    if (e.key === "Enter" || (e.key === "Tab" && !e.shiftKey && (draft.trim() || highlighted))) {
      if (highlighted) {
        e.preventDefault();
        pick(highlighted);
      } else if (draft.trim() && creatable) {
        e.preventDefault();
        commitDraft();
      } else if (e.key === "Enter" && draft.trim()) {
        e.preventDefault();
      }
    } else if (e.key === "Backspace" && draft === "" && value.length) {
      e.preventDefault();
      removeAt(value.length - 1);
    }
  };

  const onPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData("text");
    if (!creatable || !sepRe || !sepRe.test(text)) return;
    e.preventDefault();
    add([...(draft + text).split(sepRe)]);
    setDraft("");
  };

  const chipKey = (e: KeyboardEvent<HTMLElement>, i: number) => {
    if (e.key === "Backspace" || e.key === "Delete") {
      e.preventDefault();
      removeAt(i);
      inputRef.current?.focus();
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
      <div
        onClick={(e) => e.target === e.currentTarget && inputRef.current?.focus()}
        onFocus={sg.focus}
        onBlur={(e) => {
          if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
          sg.blur();
          if (commitOnBlur && draft.trim()) commitDraft();
        }}
        className={cn(
          inputVariants({ size }),
          "h-auto min-h-8 flex-wrap items-center gap-1.5 py-1",
          size === "md" && "min-h-10",
          "focus-ring-within focus-within:ring-[length:var(--focus-ring-width)] focus-within:ring-ring",
          disabled && "pointer-events-none opacity-50",
          className,
        )}
      >
        {value.map((v, i) => (
          <Badge key={v.toLowerCase()} variant={tone} tone="soft" className="items-center gap-0.5 py-0 pr-0.5">
            <button
              type="button"
              title={v}
              disabled={disabled}
              aria-label={`Edit ${v}`}
              onClick={() => editAt(i)}
              onKeyDown={(e) => chipKey(e, i)}
              className={cn("min-w-0 max-w-56 cursor-text truncate rounded-ui-sm bg-transparent text-left", FOCUS_RING)}
            >
              {v}
            </button>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              disabled={disabled}
              aria-label={`Remove ${v}`}
              onClick={() => {
                removeAt(i);
                inputRef.current?.focus();
              }}
            >
              <X aria-hidden className="size-3" />
            </Button>
          </Badge>
        ))}
        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          aria-expanded={sg.open}
          aria-controls={sg.open ? listId : undefined}
          aria-activedescendant={sg.activeIndex >= 0 ? optionId(listId, sg.activeIndex) : undefined}
          aria-autocomplete="list"
          aria-label={aria["aria-label"]}
          aria-labelledby={aria["aria-labelledby"]}
          aria-describedby={aria["aria-describedby"]}
          aria-invalid={aria["aria-invalid"]}
          autoComplete="off"
          disabled={disabled}
          value={draft}
          placeholder={value.length ? undefined : placeholder}
          onChange={(e) => onType(e.target.value)}
          onKeyDown={onKeyDown}
          onPaste={onPaste}
          className="min-w-24 flex-1 bg-transparent text-fg outline-none placeholder:text-muted"
        />
        <span role="status" aria-live="polite" className={SR_ONLY}>
          {status}
        </span>
      </div>
    </SuggestPopover>
  );
}
