// Local stand-in until my-you-eye ships Button `pressed` (toggle) state. Upstream: sadigaxund/my-you-eye#65
import { forwardRef, type MouseEvent } from "react";
import { Button, cn, type ButtonProps } from "my-you-eye";

export interface ToggleButtonProps extends Omit<ButtonProps, "aria-pressed"> {
  pressed: boolean;
  onPressedChange?: (pressed: boolean) => void;
  /** Variant when pressed (default `secondary`); `variant` applies when not pressed (default `ghost`). */
  pressedVariant?: ButtonProps["variant"];
}

export const ToggleButton = forwardRef<HTMLButtonElement, ToggleButtonProps>(function ToggleButton(
  { pressed, onPressedChange, variant = "ghost", pressedVariant = "secondary", onClick, className, ...rest },
  ref,
) {
  return (
    <Button
      ref={ref}
      type="button"
      {...rest}
      variant={pressed ? pressedVariant : variant}
      aria-pressed={pressed}
      data-pressed={pressed || undefined}
      className={cn(pressed && "text-primary", className)}
      onClick={(e: MouseEvent<HTMLButtonElement>) => {
        onClick?.(e);
        if (!e.defaultPrevented) onPressedChange?.(!pressed);
      }}
    />
  );
});
