import { create } from "zustand";
import { ConfirmDialog } from "my-you-eye";

export interface ConfirmOptions {
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
}

interface Pending extends ConfirmOptions {
  resolve: (ok: boolean) => void;
}

const usePending = create<{ pending: Pending | null }>(() => ({ pending: null }));

/** Promise-based replacement for native `confirm()`. Resolves false on cancel/dismiss. */
export function confirm(options: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => {
    usePending.getState().pending?.resolve(false);
    usePending.setState({ pending: { ...options, resolve } });
  });
}

function settle(ok: boolean) {
  const { pending } = usePending.getState();
  if (!pending) return;
  usePending.setState({ pending: null });
  pending.resolve(ok);
}

export function ConfirmHost() {
  const pending = usePending((s) => s.pending);
  return (
    <ConfirmDialog
      open={pending !== null}
      title={pending?.title}
      description={pending?.description}
      confirmLabel={pending?.confirmLabel}
      cancelLabel={pending?.cancelLabel}
      destructive={pending?.destructive}
      showClose={false}
      onConfirm={() => settle(true)}
      onCancel={() => settle(false)}
      onOpenChange={(open) => {
        if (!open) settle(false);
      }}
    />
  );
}
