"""The built React UI: index, root files (manifest, icons) and the service worker."""
import os
from fastapi import APIRouter
from fastapi.responses import FileResponse
from ..config import DIST_DIR, SERVE_UI, UI_DIR, _ROOT_UI_FILES

router = APIRouter()


@router.api_route("/", methods=["GET", "HEAD"])
async def serve_ui():
    """Serves the main UI"""
    from fastapi.responses import JSONResponse
    if not SERVE_UI:
        return JSONResponse({"message": "Ametone server. The web app is turned off here (SERVE_UI=0). Use the Ametone apps."})
    index_path = os.path.join(UI_DIR, "index.html")
    if os.path.exists(index_path):
        return FileResponse(index_path)
    from fastapi.responses import JSONResponse
    return JSONResponse({
        "message": "Ametone API is running, but the web UI is not built.",
        "ui_status": "frontend/dist/index.html not found. Run `npm ci && npm run build` in frontend/ and restart.",
    }, status_code=503)


def _make_root_file_route(name: str):
    def serve():
        return FileResponse(os.path.join(UI_DIR, name))
    return serve


for _name in _ROOT_UI_FILES if SERVE_UI else ():
    if os.path.isfile(os.path.join(DIST_DIR, _name)):
        router.add_api_route("/" + _name, _make_root_file_route(_name),
                          methods=["GET", "HEAD"], include_in_schema=False)


@router.get("/sw.js")
def service_worker():
    """Service worker must be served from the root path to get '/' scope."""
    if not SERVE_UI:
        from fastapi import HTTPException
        raise HTTPException(status_code=404)
    return FileResponse(os.path.join(UI_DIR, "sw.js"),
                        media_type="application/javascript",
                        headers={"Cache-Control": "no-cache"})
