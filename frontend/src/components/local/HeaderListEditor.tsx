// Local stand-in until my-you-eye ships HeaderListEditor.
// Upstream: none yet (see my-you-eye-notes)
import { Plus, X } from "lucide-react";
import { Button, Input } from "my-you-eye";

/** One name / value row. `saved`: a value is stored but never shown; leaving the field empty keeps it. */
export interface HeaderRow {
  name: string;
  value: string;
  saved?: boolean;
}

/** A chip that fills in a set of rows (names only; the values are typed). */
export interface HeaderPreset {
  label: string;
  names: string[];
}

interface Props {
  rows: HeaderRow[];
  onChange: (rows: HeaderRow[]) => void;
  presets?: HeaderPreset[];
  /** A value whose name matches is typed as dots and not shown again once saved. */
  isSecret?: (name: string) => boolean;
  /** Label of the chip that adds an empty row. */
  addLabel?: string;
}

const has = (rows: HeaderRow[], name: string) => rows.some((r) => r.name.toLowerCase() === name.toLowerCase());

/**
 * An editable list of name / value rows with preset chips and an add chip. A preset chip is on while all its names
 * are present; clicking it adds the missing rows or removes them. The value goes under the name on a narrow screen.
 */
export function HeaderListEditor({ rows, onChange, presets = [], isSecret = () => false, addLabel = "Header" }: Props) {
  const patch = (i: number, p: Partial<HeaderRow>) => onChange(rows.map((r, j) => (j === i ? { ...r, ...p } : r)));
  const toggle = (preset: HeaderPreset) => {
    if (preset.names.every((n) => has(rows, n))) {
      onChange(rows.filter((r) => !preset.names.some((n) => n.toLowerCase() === r.name.toLowerCase())));
    } else {
      onChange([...rows, ...preset.names.filter((n) => !has(rows, n)).map((name) => ({ name, value: "" }))]);
    }
  };
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex min-w-0 flex-wrap gap-2">
        {presets.map((p) => (
          <Button
            key={p.label} size="sm" variant="secondary" shape="round"
            pressed={p.names.every((n) => has(rows, n))} onPressedChange={() => toggle(p)}
          >
            {p.label}
          </Button>
        ))}
        <Button size="sm" variant="secondary" shape="round" onClick={() => onChange([...rows, { name: "", value: "" }])}>
          <Plus aria-hidden /> {addLabel}
        </Button>
      </div>
      {rows.map((r, i) => {
        const secret = isSecret(r.name);
        return (
          <div key={i} className="flex min-w-0 items-start gap-2">
            <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2">
              <Input
                size="sm" className="font-mono" aria-label="Header name" placeholder="Name" autoComplete="off" autoCapitalize="none" spellCheck={false}
                value={r.name} onChange={(e) => patch(i, { name: e.target.value, saved: false })}
              />
              <Input
                size="sm" className="font-mono" aria-label="Header value" autoComplete={secret ? "new-password" : "off"} autoCapitalize="none" spellCheck={false}
                type={secret ? "password" : "text"} placeholder={r.saved && secret ? "Saved" : "Value"}
                value={r.value} onChange={(e) => patch(i, { value: e.target.value })}
              />
            </div>
            <Button variant="ghost" size="icon-sm" aria-label={`Remove header ${r.name}`.trim()} onClick={() => onChange(rows.filter((_, j) => j !== i))}>
              <X aria-hidden />
            </Button>
          </div>
        );
      })}
    </div>
  );
}
