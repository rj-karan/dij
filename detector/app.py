"""Run with python app.py. Use a WSGI server for deployment."""

import os
from pathlib import Path
import shutil
import tempfile
from threading import Lock

from flask import Flask, jsonify, request
from werkzeug.exceptions import BadRequest, RequestEntityTooLarge

from detector import Detector
from media import InvalidMedia

MAX_FILE_BYTES = 100 * 1024 * 1024


def create_app(detector=None):
    app = Flask(__name__)
    app.config.update(
        MAX_CONTENT_LENGTH=MAX_FILE_BYTES + 128 * 1024,
        MAX_FORM_MEMORY_SIZE=256 * 1024,
        MAX_FORM_PARTS=4,
    )
    app.extensions["detector"] = detector
    lock = Lock()
    origins = {
        item.strip() for item in os.getenv(
            "FRONTEND_ORIGINS", "https://lunar-pound-76400105.figma.site"
        ).split(",") if item.strip()
    }

    @app.after_request
    def cors(result):
        origin = request.headers.get("Origin")
        result.vary.add("Origin")
        if origin in origins:
            result.headers["Access-Control-Allow-Origin"] = origin
            result.headers["Access-Control-Allow-Methods"] = "POST, GET, OPTIONS"
            result.headers["Access-Control-Allow-Headers"] = "Content-Type"
        return result

    @app.errorhandler(RequestEntityTooLarge)
    def too_large(_error):
        return jsonify(error="Upload exceeds the request limit (100 MiB per file)"), 413

    @app.errorhandler(BadRequest)
    def bad_request(_error):
        return jsonify(error="Could not read the upload request"), 400

    @app.get("/health")
    def health():
        return jsonify(status="ok", models_loaded=app.extensions["detector"] is not None)

    @app.post("/api/analyze")
    def analyze():
        files = request.files.getlist("file")
        if len(files) != 1 or len(request.files) != 1 or not files[0].filename:
            return jsonify(error="Upload one image or video using the file field"), 400
        with tempfile.TemporaryDirectory(prefix="media-detector-") as folder:
            path = Path(folder) / "upload"
            with path.open("wb") as output:
                shutil.copyfileobj(files[0].stream, output, length=1024 * 1024)
            if path.stat().st_size > MAX_FILE_BYTES:
                raise RequestEntityTooLarge()
            if not path.stat().st_size:
                return jsonify(error="Uploaded file is empty"), 400
            with lock:
                try:
                    if app.extensions["detector"] is None:
                        app.extensions["detector"] = Detector()
                except Exception:
                    app.logger.exception("Model initialization failed")
                    return jsonify(error="Detector models are unavailable"), 503
                try:
                    return jsonify(app.extensions["detector"].analyze(path))
                except InvalidMedia as exc:
                    return jsonify(error=str(exc)), 422
                except Exception:
                    app.logger.exception("Media analysis failed")
                    return jsonify(error="Media analysis failed"), 500

    return app


app = create_app()

if __name__ == "__main__":
    app.run(host=os.getenv("HOST", "127.0.0.1"), port=int(os.getenv("PORT", "8000")))
