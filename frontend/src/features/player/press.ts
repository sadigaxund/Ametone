// When Play was last pressed on this device. Two devices that played apart compare it, and the newest goes on (PLY-45).
let at = 0;
export const notePress = () => void (at = Date.now());
/** Milliseconds since the epoch on this device's clock; 0 when nothing was pressed. */
export const pressedAt = () => at;
export const clearPress = () => void (at = 0);
