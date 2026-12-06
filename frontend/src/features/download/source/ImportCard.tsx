import type { ReactNode } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "my-you-eye";
import { InfoLabel } from "@/features/settings/InfoLabel";

/**
 * One of Import's two cards (owner, 2026-12-06, mock https://claude.ai/artifact/QrnnZPcPubsr2YfEe6xWj1): Files on top,
 * Search under it, the same on a computer and a phone. The explanation sits in the title's (i).
 */
export function ImportCard({ title, info, label, children }: { title: string; info: string; label?: string; children: ReactNode }) {
  return (
    <Card aria-label={label ?? title} className="min-w-0">
      <CardHeader>
        <CardTitle><InfoLabel info={info}>{title}</InfoLabel></CardTitle>
      </CardHeader>
      <CardContent className="flex min-w-0 flex-col gap-3">{children}</CardContent>
    </Card>
  );
}
