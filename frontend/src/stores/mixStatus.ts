import { create } from "zustand";
import type { RenderStatus } from "@/api";

export interface MixRender {
  status: RenderStatus["status"];
  percent: number;
}

interface MixStatusState {
  /** Server-side render state per mix snapshot id (R8 row indicators). */
  byId: Record<number, MixRender>;
  set: (id: number, r: MixRender) => void;
  prune: (keep: number[]) => void;
}

export const useMixStatus = create<MixStatusState>((set) => ({
  byId: {},
  set: (id, r) =>
    set((s) => {
      const cur = s.byId[id];
      return cur && cur.status === r.status && cur.percent === r.percent ? s : { byId: { ...s.byId, [id]: r } };
    }),
  prune: (keep) =>
    set((s) => {
      const ids = Object.keys(s.byId);
      if (ids.every((k) => keep.includes(Number(k)))) return s;
      return { byId: Object.fromEntries(ids.filter((k) => keep.includes(Number(k))).map((k) => [k, s.byId[Number(k)]!])) };
    }),
}));
