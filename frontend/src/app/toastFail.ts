import { toastError } from "./toast";

/**
 * An error toast with OUR sentence, chosen by what failed (docs/spec: toasts never show forwarded text). The raw
 * error goes to the log: the browser console, or renderer.log in the desktop app.
 */
export function toastFail(sentence: string, context: string, err?: unknown) {
  console.warn(context, err);
  // toast-passthrough: the sentence is a literal at every toastFail call (checked there)
  toastError(sentence);
}

/**
 * The one case where the server's own sentence may reach a toast: sign-in, account and settings answers, where it
 * says what to fix ("A password has at least 8 characters."). Only a short answer to a client mistake (4xx) passes;
 * anything else becomes `fallback`. Every use is marked `// toast-passthrough:` for the length check.
 */
export function serverSaid(e: unknown, fallback: string): string {
  console.warn(fallback, e);
  const err = e as { name?: string; status?: number; message?: string } | null;
  const ok = err?.name === "ApiError" && (err.status ?? 0) >= 400 && (err.status ?? 0) < 500 && (err.message ?? "").length <= 90;
  return ok ? (err!.message as string) : fallback;
}
