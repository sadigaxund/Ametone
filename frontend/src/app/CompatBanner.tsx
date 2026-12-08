import { CircleAlert } from "lucide-react";
import { Card, CardContent } from "my-you-eye";
import { compatOf } from "@/api/compat";
import { useConfig } from "./configStore";

const TEXT = {
  "server-old": ["This Server Needs an Update", "It is older than this app. Update Ametone on the server to use it here."],
  "app-old": ["Update This App", "This server is newer than this app. Update the app to use it."],
  "owner-old": ["The Library Server Needs an Update", "It is older than Ametone on this computer. Update Ametone on that server."],
  "owner-new": ["Update Ametone on This Computer", "The library server is newer than Ametone here. Update it to use that library."],
} as const;

/** The server and this app do not fit together (SRV-34, api/compat.ts): who needs the update. */
export function CompatBanner() {
  const c = useConfig((s) => compatOf(s.config));
  if (c === "ok") return null;
  const [title, line] = TEXT[c];
  return (
    <Card variant="outlined" className="mb-4">
      <CardContent className="flex items-center gap-3">
        <CircleAlert aria-hidden className="size-5 shrink-0 text-muted" />
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="text-sm font-semibold">{title}</span>
          <span className="text-sm text-muted">{line}</span>
        </div>
      </CardContent>
    </Card>
  );
}
