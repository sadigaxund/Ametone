export const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`);
/** 1.1 -> "1.1×", 0.85 -> "0.85×", 1 -> "1×". */
export const times = (n: number) => `${Number(n.toFixed(2))}×`;
/** Seconds per turn for a rotation in Hz ("Off" at 0). */
export const perTurn = (hz: number) => (hz > 0 ? `${Number((1 / hz).toFixed(1))} s/turn` : "Off");
export const balanceText = (v: number) => (v === 0 ? "Centre" : v < 0 ? `L ${-v}` : `R ${v}`);
