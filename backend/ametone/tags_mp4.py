"""M4A tags: the same details as the ID3 and Vorbis writers, in the atoms iTunes, Picard and Jellyfin read; the rest
in freeform `----:com.apple.iTunes:<NAME>` atoms."""
import base64
import logging
from typing import Optional

log = logging.getLogger("ametone.render")

FREE = "----:com.apple.iTunes:"


def _free(value) -> list:
    from mutagen.mp4 import MP4FreeForm
    values = value if isinstance(value, list) else [value]
    return [MP4FreeForm(str(v).encode("utf-8")) for v in values if str(v).strip()]


def _number(value: str):
    try:
        return [(int(str(value).split("/")[0]), 0)]
    except ValueError:
        return None


def embed_mp4_metadata(audio_path: str, source_url: str, eq_preset: Optional[str] = None, mbc_preset: Optional[str] = None,
                       normalize: bool = False, normalize_i: float = -16.0, enhance_mode: Optional[str] = None,
                       trim_silence: bool = False, original: bool = False, thumbnail_path: Optional[str] = None,
                       user_metadata: Optional[dict] = None, replace: bool = True):
    from mutagen.mp4 import MP4, MP4Cover
    from .render import _JELLYFIN_KEYS, _artist_list, _jellyfin_fields, _processing_summary, normalize_cover, write_folder_cover

    md = user_metadata or {}
    delim = md.get("delimiter", "|") or "|"
    split = lambda s: [x.strip() for x in str(s or "").split(delim) if x.strip()]  # noqa: E731
    try:
        audio = MP4(audio_path)
        if audio.tags is None:
            audio.add_tags()
        tags = audio.tags
        carried = None
        if replace:
            if not (md.get("thumbnail_base64") or md.get("source_cover")) and tags.get("covr"):
                carried = tags["covr"][0]
            tags.clear()

        def put(key, value):
            if value:
                tags[key] = value if isinstance(value, list) else [str(value)]

        put("\xa9nam", md.get("title"))
        names = _artist_list(md)
        put("\xa9ART", names)  # one value per artist
        if len(names) > 1:
            tags[FREE + "ARTISTS"] = _free(names)
            tags[FREE + "DISPLAY ARTIST"] = _free(md.get("artist"))
        album_artist, track_no, disc_no = _jellyfin_fields(md)
        put("aART", album_artist)
        if track_no and _number(track_no):
            tags["trkn"] = _number(track_no)
        if disc_no and _number(disc_no):
            tags["disk"] = _number(disc_no)
        albums = split(md.get("album"))
        put("\xa9alb", albums[:1])
        if len(albums) > 1:
            tags[FREE + "ALBUMS"] = _free(albums)
        put("\xa9gen", [g.title() for g in split(md.get("genre"))])
        put("\xa9day", md.get("year"))
        put("\xa9wrt", md.get("composer"))
        if md.get("subtitle"):
            tags[FREE + "SUBTITLE"] = _free(md["subtitle"])
        info = _processing_summary(eq_preset, mbc_preset, normalize, normalize_i, enhance_mode, trim_silence, original)
        if info != "No processing":
            put("\xa9cmt", f"Processing: {info}")
        if source_url:
            tags[FREE + "source_url"] = _free(source_url)
        for tag in md.get("custom_tags") or []:
            key, value = str(tag.get("key") or "").strip(), str(tag.get("value") or "").strip()
            if not key or not value or key.lower() in _JELLYFIN_KEYS:
                continue
            if key.lower() == "composer":
                put("\xa9wrt", value)
            else:
                tags[FREE + key] = _free(value)

        raw = None
        if md.get("thumbnail_base64"):
            try:
                raw = base64.b64decode(md["thumbnail_base64"])
            except Exception:
                raw = None
        raw = raw or md.get("source_cover")
        if raw:
            data, mime = normalize_cover(raw)
            if data:
                fmt = MP4Cover.FORMAT_PNG if mime == "image/png" else MP4Cover.FORMAT_JPEG
                tags["covr"] = [MP4Cover(data, imageformat=fmt)]
                write_folder_cover(audio_path, data)
        elif md.get("kept_cover"):
            data, mime = md["kept_cover"]
            tags["covr"] = [MP4Cover(data, imageformat=MP4Cover.FORMAT_PNG if mime == "image/png" else MP4Cover.FORMAT_JPEG)]
        elif carried is not None:
            tags["covr"] = [carried]
        audio.save()
        log.debug("Tags written: %s", audio_path)
    except Exception as e:
        from .render import TagsNotWritten
        log.error("Tags not written to %s: %s", audio_path, e)
        raise TagsNotWritten(str(e)) from e
