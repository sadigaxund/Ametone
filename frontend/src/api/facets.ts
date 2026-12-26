import { apiDelete, apiGet, apiPut, enc, withQuery } from "./client";
import { mediaUrl } from "./server";

/** `{field: [values that have a custom cover]}` */
export type FacetCovers = Record<string, string[]>;

export const getFacets = () => apiGet<FacetCovers>("/facets");
export const facetCoverUrl = (field: string, value: string, version: string | number, size?: number) =>
  mediaUrl(withQuery(`/facets/${enc(field)}/${enc(value)}/cover`, size ? { v: version, s: size } : { v: version }));
export const putFacetCover = (field: string, value: string, coverBase64: string) =>
  apiPut<{ status: string }>(`/facets/${enc(field)}/${enc(value)}/cover`, {
    cover_base64: coverBase64,
  });
export const deleteFacetCover = (field: string, value: string) =>
  apiDelete<{ status: string }>(`/facets/${enc(field)}/${enc(value)}/cover`);

export interface GroupRef {
  field: string;
  value: string;
}
/** Browse groups that stay without songs (servers with the feature "kept-groups"). */
export const getKeptGroups = () => apiGet<{ items: GroupRef[] }>("/facets/kept");
export const putKeptGroup = (g: GroupRef, keep: boolean) => apiPut<{ items: GroupRef[] }>("/facets/kept", { ...g, keep });
