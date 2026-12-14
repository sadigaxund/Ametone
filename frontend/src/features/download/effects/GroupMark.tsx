import { Circle, CircleCheck } from "lucide-react";
import { Button, Tooltip } from "my-you-eye";
import { useEffects, type FxGroup } from "@/stores/downloadEffects";
import { useIsMobile } from "@/util/useMediaQuery";
import { setGroup } from "./fxActions";
import { groupHasSettings } from "./pills";

/** The mark after a tab's name: a tick while the group plays, a ring while it is off, a dot on a phone; none while
 *  nothing is set. Rendered in the tab's `trailing` slot. */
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
