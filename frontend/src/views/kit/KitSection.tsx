import type { ReactNode } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "my-you-eye";

interface Props {
  title: string;
  note?: string;
  children: ReactNode;
}

export function KitSection({ title, note, children }: Props) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {note && <p className="m-0 min-w-0 text-sm text-muted">{note}</p>}
      </CardHeader>
      <CardContent className="flex min-w-0 flex-col gap-4">{children}</CardContent>
    </Card>
  );
}

export function Case({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="text-xs font-medium uppercase tracking-wide text-muted">{label}</span>
      {children}
    </div>
  );
}
