import { EmptyState } from "my-you-eye";
import { Hammer } from "lucide-react";

interface Props {
  name: string;
}

export function PlaceholderView({ name }: Props) {
  return (
    <EmptyState
      icon={<Hammer aria-hidden />}
      title={name}
      description="This view is being ported to the new interface."
    />
  );
}
