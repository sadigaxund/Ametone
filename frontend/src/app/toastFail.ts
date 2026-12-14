import { toastError } from "./toast";

/** An error toast with our own sentence, chosen by what failed; the raw error goes to the console. */
export function toastFail(sentence: string, context: string, err?: unknown) {
  console.warn(context, err);
  // toast-passthrough: the sentence is a literal at every toastFail call (checked there)
  toastError(sentence);
}

/** Sign-in, account and settings answers only: a short 4xx sentence from the server may reach the toast, anything else
 *  becomes `fallback`. Mark every use `// toast-passthrough:` for the length check. */
export function serverSaid(e: unknown, fallback: string): string {
  console.warn(fallback, e);
  const err = e as { name?: string; status?: number; message?: string } | null;
  const ok = err?.name === "ApiError" && (err.status ?? 0) >= 400 && (err.status ?? 0) < 500 && (err.message ?? "").length <= 90;
  return ok ? (err!.message as string) : fallback;
}
