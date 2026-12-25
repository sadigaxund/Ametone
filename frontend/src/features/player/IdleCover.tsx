import { createPortal } from "react-dom";
import { useIdleStop } from "./idleStop";

/** The page darkening while the music fades out after the idle time, then black. */
export function IdleCover() {
  const phase = useIdleStop((s) => s.phase);
  return phase === "off" ? null : createPortal(<div aria-hidden data-idle-cover={phase} />, document.body);
}
