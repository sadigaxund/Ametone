/** Bytes as text: GB with 2 decimals from 1 GiB up, otherwise whole MB, at least 1; 0 => "0 MB". */
export function fmtBytes(n: number): string {
  if (!n) return "0 MB";
  return n >= 1024 ** 3 ? `${(n / 1024 ** 3).toFixed(2)} GB` : `${Math.max(1, Math.round(n / 1024 ** 2))} MB`;
}

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
