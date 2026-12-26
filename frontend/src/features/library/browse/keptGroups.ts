import { useQuery } from "@tanstack/react-query";
import { getKeptGroups, putKeptGroup, type GroupRef } from "@/api";
import { isPhoneLibrary } from "@/api/server";
import { useCanEdit, useFeature } from "@/app/configStore";
import { confirm } from "@/app/confirm";
import { queryClient } from "@/app/queryClient";
import { replaceWith } from "@/app/router";
import { toastFail } from "@/app/toastFail";
import { togglePin, isPinned } from "../pins";
import { paths } from "../route";
import type { Facet } from "./facets";

const keptKey = ["facets", "kept"] as const;
const NONE: GroupRef[] = [];

/** The groups that stay in Browse without songs. */
export function useKeptGroups(): GroupRef[] {
  const here = useFeature("kept-groups");
  return useQuery({ queryKey: keptKey, queryFn: getKeptGroups, refetchOnMount: "always", enabled: here }).data?.items ?? NONE;
}

/** Making and removing groups: for editors, on a server that can keep them. */
export function useCanKeepGroups(): boolean {
  const canEdit = useCanEdit(), here = useFeature("kept-groups");
  return canEdit && here;
}
/** Group pictures are the server's. */
export const useCanPicture = () => useCanEdit() && !isPhoneLibrary();

const sameField = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
export const isKeptGroup = (kept: GroupRef[], field: string, value: string) => kept.some((k) => sameField(k.field, field) && k.value === value);

/** A field's groups with the kept ones that have no songs, last. */
export function withKept(groups: Facet[], field: string, kept: GroupRef[]): Facet[] {
  const there = new Set(groups.map((g) => g.value));
  const empty = kept.filter((k) => sameField(k.field, field) && !there.has(k.value)).map((k) => ({ value: k.value, count: 0, coverId: 0, updated: "" }));
  return empty.length ? [...groups, ...empty.sort((a, b) => a.value.localeCompare(b.value))] : groups;
}

/** Shown at once, put back if the server refuses. */
export async function setKept(g: GroupRef, keep: boolean): Promise<boolean> {
  const before = queryClient.getQueryData<{ items: GroupRef[] }>(keptKey);
  const others = (before?.items ?? []).filter((k) => k.field !== g.field || k.value !== g.value);
  queryClient.setQueryData(keptKey, { items: keep ? [...others, g] : others });
  try {
    queryClient.setQueryData(keptKey, await putKeptGroup(g, keep));
    return true;
  } catch (e) {
    queryClient.setQueryData(keptKey, before);
    toastFail(keep ? "Could not add it to Browse" : "Could not remove it from Browse", "Browse group failed", e);
    return false;
  }
}

/** Remove from Browse: only for a group without songs. */
export async function removeGroup(g: GroupRef) {
  const ok = await confirm({ title: `Remove "${g.value}" from Browse?`, description: "It has no tracks. Its picture goes with it.", confirmLabel: "Remove", destructive: true });
  if (!ok) return;
  if (window.location.hash === `#/${paths.facet(g.field, g.value)}`) replaceWith(paths.all);
  if ((await setKept(g, false)) && isPinned(g)) togglePin(g);
}
