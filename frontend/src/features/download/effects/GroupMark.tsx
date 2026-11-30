import { Circle, CircleCheck } from "lucide-react";
import { Button, Tooltip } from "my-you-eye";
import { useEffects, type FxGroup } from "@/stores/downloadEffects";
import { useIsMobile } from "@/util/useMediaQuery";
import { setGroup } from "./fxActions";
import { groupHasSettings } from "./pills";

/**
 * The on/off mark after a tab's name (approved 2026-11-29, option B): accent tick when the group plays, empty ring
 * when it is switched off (its settings stay); on a phone a dot (filled / hollow). No mark while nothing is set in
 * the group. Rendered in the tab's
 * `trailing` slot (a sibling of the trigger, so no button in a button).
 */
export function GroupMark({ group, name }: { group: FxGroup; name: string }) {
  const on = useEffects((s) => s.groupOn[group]);
  const has = useEffects((s) => groupHasSettings(s, group));
  const mobile = useIsMobile();
  if (!has) return null;
  // Phone (mock T1): a small dot keeps five tabs on one row; the group's own switch in its pane turns it off.
  if (mobile) return <span aria-hidden className={`block size-1.5 rounded-full ${on ? "bg-primary" : "border border-muted"}`} />;
  const label = on ? `Turn ${name} off (settings are kept)` : `Turn ${name} on`;
  return (
    <Tooltip content={label}>
      <Button
        type="button" size="xs" variant="ghost" shape="round" aria-label={label} aria-pressed={on}
        onClick={() => setGroup(group, !on)}
      >
        {on ? <CircleCheck aria-hidden className="text-primary" /> : <Circle aria-hidden className="text-muted" />}
      </Button>
    </Tooltip>
  );
}
