import { InputsKit } from "./kit/InputsKit";
import { MediaKit } from "./kit/MediaKit";
import { MiscKit } from "./kit/MiscKit";
import { RangeKit } from "./kit/RangeKit";
import { SortKit } from "./kit/SortKit";

/** Dev-only gallery of the local stand-in components in realistic and edge-case states. */
export function KitView() {
  return (
    <div className="flex min-w-0 flex-col gap-6" data-testid="kit">
      <h1 className="m-0 text-2xl font-semibold">Component kit</h1>
      <InputsKit />
      <RangeKit />
      <MediaKit />
      <SortKit />
      <MiscKit />
    </div>
  );
}
