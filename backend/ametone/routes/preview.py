"""Effects preview: mix info, focus, 2 s segments, preview cache."""
import asyncio
import os
import subprocess
from fastapi import APIRouter, HTTPException, Query, Response
from typing import Optional
from .. import envelope, preview_chunks
from .. import sources
from ..fx_chain import Fx
from ..config import CACHE_DIR, ensure_cache_dirs, log
from ..jobs import friendly_download_error, resolve_source

router = APIRouter()


def _preview_mix(url: Optional[str], source_id: Optional[str], fx_json: Optional[str]) -> "preview_chunks.Mix":
    try:
        fx = Fx.from_json(fx_json)
    except (ValueError, TypeError) as e:
        log.warning("preview: bad effect settings: %s", e)
        raise HTTPException(status_code=400, detail="These effect settings are not valid.")
    ensure_cache_dirs()
    video_id, source_path = resolve_source(url, source_id)
    try:
        cached = source_path or sources.fetch_to_cache(url, CACHE_DIR)
    except Exception as e:
        raise HTTPException(status_code=400, detail=friendly_download_error(e, "fetch"))
    mix = preview_chunks.Mix(video_id, cached, fx)
    mix.prepare()
    return mix


@router.get("/preview/info")
def preview_info(url: Optional[str] = Query(None), source_id: Optional[str] = Query(None),
                 fx: Optional[str] = Query(None)):
    """Length of a mix in mix time, its speed against the song, and which chunks are ready."""
    mix = _preview_mix(url, source_id, fx)
    return {
        "samples": mix.samples, "sample_rate": preview_chunks.SR, "seconds": mix.samples / preview_chunks.SR,
        "eff": mix.fx.eff, "segment_seconds": preview_chunks.SEG_S, "chunk_seconds": preview_chunks.CHUNK_S,
        "ready": [c for c in range(mix.chunks) if mix.has(c)], "key": mix.key,
        **preview_chunks.capabilities(),
    }


_env_cache: dict = {}


@router.get("/preview/envelope")
def preview_envelope(url: Optional[str] = Query(None), source_id: Optional[str] = Query(None)):
    """The source's loudness (dBFS every 50 ms, full band): the preview's "Before" bars, and the scale "After" is drawn on."""
    mix = _preview_mix(url, source_id, None)
    path = mix.src
    key = (path, os.path.getmtime(path))
    data = _env_cache.get(key)
    if data is None:
        try:
            data = {"hz": envelope.HZ, "db": envelope.measure_db(path)}
        except (subprocess.SubprocessError, OSError) as e:
            log.warning("preview: measuring failed: %s", e, exc_info=True)
            raise HTTPException(status_code=503, detail="Could not measure the track.")
        if len(_env_cache) > 16:
            _env_cache.clear()
        _env_cache[key] = data
    return data


@router.post("/preview/focus")
def preview_focus(url: Optional[str] = Query(None), source_id: Optional[str] = Query(None),
                  fx: Optional[str] = Query(None)):
    """This mix is the one being heard: other mixes of the source stop prefetching."""
    preview_chunks.focus(_preview_mix(url, source_id, fx))
    return {"ok": True}


@router.get("/preview/segment")
async def preview_segment(i: int = Query(..., ge=0), url: Optional[str] = Query(None),
                          source_id: Optional[str] = Query(None), fx: Optional[str] = Query(None),
                          start: float = Query(0.0, ge=0), end: Optional[float] = Query(None),
                          fmt: str = Query("flac"), prefetch: bool = Query(False)):
    """Segment i (2 s of mix time) of a mix, rendering its chunk first if needed. 416 past the end."""
    mix = await asyncio.to_thread(_preview_mix, url, source_id, fx)
    if i * preview_chunks.SEG >= mix.samples:
        raise HTTPException(status_code=416, detail="Past the end of the mix.")
    c = i // preview_chunks.SEGS_PER_CHUNK
    ev = preview_chunks.request(mix, c, 1 if prefetch else 0)
    if c + 1 < mix.chunks:
        preview_chunks.request(mix, c + 1, 1)
    if mix.fx.uses_rubberband and c > 0 and i % preview_chunks.SEGS_PER_CHUNK == 0:
        preview_chunks.request(mix, c - 1, 1)     # the join blend needs the previous chunk's overlap
    ok = await asyncio.to_thread(ev.wait, 60)
    if not ok or not mix.has(c):
        raise HTTPException(status_code=503, detail=preview_chunks.error_for(mix, c) or "The preview did not finish.")
    pcm = await asyncio.to_thread(mix.segment, i, mix.fx.fade_in, mix.fx.fade_out, start, end)
    body = await asyncio.to_thread(preview_chunks.encode, pcm, "wav" if fmt == "wav" else "flac")
    return Response(content=body, media_type="audio/wav" if fmt == "wav" else "audio/flac",
                    headers={"Cache-Control": "no-store", "X-Mix-Samples": str(mix.samples), "X-Mix-Eff": f"{mix.fx.eff:.6f}"})


@router.post("/preview-cache/clear")
def clear_preview_cache(url: Optional[str] = Query(None)):
    """Drop stored preview chunks (called on unload). With ?url=, only that video's; otherwise all."""
    try:
        if url:
            try:
                vid = sources.item_id(url)
            except Exception:
                return {"removed": 0}
            return {"removed": preview_chunks.clear(vid)}
        return {"removed": preview_chunks.clear()}
    except Exception:
        return {"removed": 0}
