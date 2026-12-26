// Which of your tags a found detail is saved as: remembered for the library on the server.
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { detailNames, setDetailName } from "@/api";
import { queryClient } from "@/app/queryClient";
import { toastFail } from "@/app/toastFail";
import { useLibrary } from "@/features/library/data";
import { tagKeys } from "./plan";

const KEY = ["details", "names"];
const NONE: Record<string, string> = {};

export function useTagNames() {
  const { data } = useQuery({ queryKey: KEY, queryFn: detailNames, staleTime: 60_000 });
  const { items } = useLibrary();
  const keys = useMemo(() => tagKeys(items), [items]);
  return { names: data ?? NONE, keys };
}

export function rememberName(detail: string, name: string) {
  queryClient.setQueryData<Record<string, string>>(KEY, (n) => ({ ...n, [detail]: name }));
  void setDetailName(detail, name).then((n) => queryClient.setQueryData(KEY, n), (e) => toastFail("Could not remember the tag's name", "Tag name failed", e));
}
