// Resume across reloads (youtify_resume in localStorage): remember what was playing + where.
const KEY = "youtify_resume";

export interface ResumeState {
  id: number;
  t: number;
}

export function saveResume(id: number, t: number) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ id, t }));
  } catch {
    /* storage blocked */
  }
}

export function clearResume() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* storage blocked */
  }
}

export function readResume(): ResumeState | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "null") as Partial<ResumeState> | null;
    return saved && typeof saved.id === "number" ? { id: saved.id, t: Number(saved.t) || 0 } : null;
  } catch {
    return null;
  }
}
