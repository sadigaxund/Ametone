import { Crop } from "lucide-react";
import { Button, Tooltip } from "my-you-eye";

/** Adjust on a picture's corner, wherever a dialog lets you change one (LIB-77). The parent is `relative`. */
export function AdjustButton({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  return (
    <Tooltip content="Adjust">
      <Button type="button" variant="secondary" size="icon-xs" shape="round" aria-label="Adjust image" disabled={disabled} className="absolute -bottom-1.5 -right-1.5 after:absolute after:-inset-2" onClick={onClick}>
        <Crop aria-hidden />
      </Button>
    </Tooltip>
  );
}
