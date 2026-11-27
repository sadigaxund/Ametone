import { ArrowLeft, Hammer } from "lucide-react";
import { Button, EmptyState } from "my-you-eye";
import { useRoute } from "@/app/router";
import { paths } from "./route";

/** Stand-in for the library sub-screens that arrive in step 5b (browse, unresolved, edit, batch edit). */
export function ScreenPlaceholder({ title }: { title: string }) {
  const { go } = useRoute();
  return (
    <EmptyState
      icon={<Hammer aria-hidden />}
      title={title}
      description="This screen is being ported to the new interface."
      action={
        <Button variant="secondary" onClick={() => go(paths.all)}>
          <ArrowLeft aria-hidden /> Back to all tracks
        </Button>
      }
    />
  );
}
