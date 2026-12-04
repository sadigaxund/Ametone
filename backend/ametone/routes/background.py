"""
Your own background image (docs/plan.md phase 11): one per account, kept beside the account pictures. Stored resized
to the largest screen side (3840 px); blurred copies are made once per strength and kept. Its brightness is measured
when it arrives, so the page can keep a minimum dim that lets rain and ripples show on a light image.
"""
import base64
import io
import json
import os

from fastapi import APIRouter, Body, HTTPException, Query
from fastapi.responses import FileResponse

from .. import accounts, auth

router = APIRouter()
MAX_SIDE = 3840


def _who() -> str:
    return accounts.uid() or "owner"


def _dir():
    p = auth.picture_path("x")
    if not p:
        raise HTTPException(status_code=503, detail="No place to keep it.")
    return os.path.join(os.path.dirname(os.path.dirname(p)), "backgrounds")


def _base(who: str) -> str:
    if not who.replace("-", "").replace("_", "").isalnum():
        raise HTTPException(status_code=404)
    return os.path.join(_dir(), who)


def _info(who: str) -> dict:
    try:
        with open(_base(who) + ".json", encoding="utf-8") as fh:
            return json.load(fh)
    except (OSError, ValueError):
        return {}


@router.get("/background")
def info():
    """Yours: whether there is one, its version, size and brightness (0 dark .. 1 light)."""
    who = _who()
    i = _info(who)
    has = os.path.exists(_base(who) + ".jpg")
    return {"has": has, "who": who, **({k: i.get(k) for k in ("v", "width", "height", "brightness")} if has else {})}


@router.put("/background")
def put(body: dict = Body(...)):
    """A new image (`image_base64`): resized to at most 3840 px on its long side, kept as JPEG."""
    from PIL import Image, ImageOps, ImageStat
    try:
        img = ImageOps.exif_transpose(Image.open(io.BytesIO(base64.b64decode(body.get("image_base64") or ""))))
        img = img.convert("RGB")
    except Exception:
        raise HTTPException(status_code=422, detail="Could not read that image.")
    img.thumbnail((MAX_SIDE, MAX_SIDE), Image.LANCZOS)
    small = img.copy()
    small.thumbnail((64, 64))
    brightness = round(ImageStat.Stat(small.convert("L")).mean[0] / 255, 3)
    who = _who()
    base = _base(who)
    os.makedirs(os.path.dirname(base), exist_ok=True)
    for n in os.listdir(os.path.dirname(base)):
        if n.startswith(who + ".blur"):
            os.remove(os.path.join(os.path.dirname(base), n))
    img.save(base + ".jpg", "JPEG", quality=88, optimize=True)
    v = str(int(os.path.getmtime(base + ".jpg") * 1000))
    meta = {"v": v, "width": img.width, "height": img.height, "brightness": brightness}
    with open(base + ".json", "w", encoding="utf-8") as fh:
        json.dump(meta, fh)
    return {"has": True, "who": who, **meta}


@router.delete("/background")
def remove():
    who = _who()
    d = _dir()
    if os.path.isdir(d):
        for n in os.listdir(d):
            if n == who + ".jpg" or n == who + ".json" or n.startswith(who + ".blur"):
                os.remove(os.path.join(d, n))
    return {"has": False}


@router.get("/backgrounds/{who}/image")
def image(who: str, blur: int = Query(0)):
    """The image, or a copy blurred by `blur` (1-40, in pixels at 1920 wide), made once and kept."""
    base = _base(who)
    src = base + ".jpg"
    if not os.path.exists(src):
        raise HTTPException(status_code=404)
    path = src
    if blur:
        blur = max(1, min(40, blur))
        path = f"{base}.blur{blur}.jpg"
        if not os.path.exists(path) or os.path.getmtime(path) < os.path.getmtime(src):
            from PIL import Image, ImageFilter
            img = Image.open(src)
            # Blur at a working size of 1920 wide (the strength reads the same on any image size), then keep it at that
            # size: a blurred picture loses nothing by being smaller.
            if img.width > 1920:
                img = img.resize((1920, round(img.height * 1920 / img.width)), Image.LANCZOS)
            img.filter(ImageFilter.GaussianBlur(blur * img.width / 1920)).save(path, "JPEG", quality=85)
    return FileResponse(path, media_type="image/jpeg", headers={"Cache-Control": "private, max-age=31536000, immutable"})
