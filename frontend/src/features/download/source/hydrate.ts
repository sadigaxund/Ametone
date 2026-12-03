import type { SourceInfo, UploadInfo } from "@/api";
import { useConfig } from "@/app/configStore";
import { useMeta, newTagRow } from "@/stores/downloadMeta";
import { useSource } from "@/stores/downloadSource";
import { usePreview } from "@/stores/previewStore";
import { startCachePoll } from "../pipeline/cachePoll";
import { invalidateSilence, initRange, loadBars, resetPreviewSession, updateSilenceVisualization } from "../preview/controller";

const GENRE_SPLIT = /[|,;]/;

/**
 * `onSourceReady`: hydrate the editor and reveal preview/options for a resolved source,
 * either a link resolved by a source plugin (`/search`) or an uploaded file (`/upload`).
 */
export function onSourceReady(data: SourceInfo | UploadInfo, opts: { url?: string; isUpload?: boolean } = {}) {
  const upload = "is_upload" in data && data.is_upload ? (data as UploadInfo) : null;
  const isUpload = !!(opts.isUpload || upload);
  const src = useSource.getState();
  const thumb = data.thumbnail || "";
  const dataThumb = thumb.startsWith("data:");

  // Plan T7: offsets from the previous source never clamp the new one.
  invalidateSilence();
  usePreview.getState().reset();
  src.patch({
    loaded: true,
    videoId: data.video_id,
    sourceId: isUpload ? data.video_id : null,
    url: opts.url ?? "",
    lossless: !!(upload && upload.lossless),
    srcLabel: isUpload
      ? String((upload?.src_ext ?? "file")).toUpperCase()
      : useConfig.getState().config?.sources?.find((s) => s.id === (data as SourceInfo).source)?.name ?? "Link",
    originalThumb: thumb,
    dropHidden: true,
    results: [],
    canPreview: "can_preview" in data ? data.can_preview !== false : true,
    limitReason: "limit_reason" in data ? data.limit_reason ?? "" : "",
    duration: data.duration,
    isCached: isUpload,
  });

  const tags = [newTagRow("Emotion", [])];
  if (upload?.composer) tags.push(newTagRow("Composer", [upload.composer]));
  let year = "";
  if (upload) year = upload.year || "";
  else if ("upload_date" in data && data.upload_date && data.upload_date.length >= 4) year = data.upload_date.substring(0, 4);
  const genre = upload?.genre ? String(upload.genre).split(GENRE_SPLIT).map((g) => g.trim()).filter(Boolean) : [];

  useMeta.getState().patch({
    thumbSrc: thumb,
    // An uploaded embedded cover (data: URL) is re-embedded on save.
    thumbBase64: dataThumb ? thumb.split(",")[1] ?? null : null,
    title: data.title || "",
    subtitle: upload?.subtitle || "",
    artists: data.author ? [data.author] : [],
    albums: upload?.album ? [upload.album] : [],
    genres: genre,
    year,
    tags,
    fnameCustomOn: false,
    fnameCustom: "",
  });

  resetPreviewSession();
  initRange(data.duration);
  void loadBars();
  void updateSilenceVisualization();

  if (!isUpload && opts.url) startCachePoll(opts.url);
}
