// Resume across reloads (ametone_resume in localStorage): remember what was playing + where. Its list: keepList.ts.
import { GUEST } from "@/app/guest";

const KEY = GUEST ? `ametone_resume.${GUEST}` : "ametone_resume";

export interface ResumeState {
  id: number;
  /** track_id: numeric ids are renumbered when the server rebuilds its index, so this is what finds the track. */
  key?: string;
  t: number;
}

export function saveResume(id: number, key: string, t: number) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ id, key, t }));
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
    return saved && typeof saved.id === "number" ? { id: saved.id, key: saved.key, t: Number(saved.t) || 0 } : null;
  } catch {
    return null;
  }
}
