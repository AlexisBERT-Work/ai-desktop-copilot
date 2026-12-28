#!/usr/bin/env python3
"""
CatDesk OCR/Vision Sidecar
JSON-RPC 2.0 over stdin/stdout
"""

import os
import sys
import json
import traceback
import logging
from typing import Any

class JsonLogFormatter(logging.Formatter):
    """Une ligne JSON par entree, comme les logs de l'agent Node.

    L'ancien format etait un gabarit de chaine : un message contenant un
    guillemet ou un saut de ligne (une trace d'exception, un chemin Windows
    echappe) produisait du JSON invalide. `ensure_ascii` (defaut de json.dumps)
    garde la sortie en ASCII : stderr redirige vers Node est en cp1252 sous
    Windows, un caractere non encodable y ferait echouer l'ecriture.
    """

    def format(self, record: logging.LogRecord) -> str:
        return json.dumps(
            {
                "ts": self.formatTime(record),
                "level": record.levelname,
                "ns": "ocr:main",
                "msg": record.getMessage(),
            }
        )


# Configure logging to stderr to keep stdout clean for JSON-RPC
_handler = logging.StreamHandler(sys.stderr)
_handler.setFormatter(JsonLogFormatter())
logging.basicConfig(level=logging.INFO, handlers=[_handler])
log = logging.getLogger(__name__)

# Lazy imports (loaded only when first used)
_screenshot = None
_ocr_engine = None
_audio_transcriber = None


def get_screenshot_module():
    global _screenshot
    if _screenshot is None:
        from vision.screenshot import ScreenshotCapture
        _screenshot = ScreenshotCapture()
    return _screenshot


def get_ocr_engine():
    global _ocr_engine
    if _ocr_engine is None:
        from ocr.tesseract_engine import TesseractEngine
        _ocr_engine = TesseractEngine()
    return _ocr_engine


def get_audio_transcriber():
    global _audio_transcriber
    if _audio_transcriber is None:
        from audio.transcriber import AudioTranscriber
        _audio_transcriber = AudioTranscriber()
    return _audio_transcriber


# Codes JSON-RPC 2.0 standards. Doivent rester alignes sur le cote TypeScript
# (ipc/StdinBridge.ts), qui les utilise deja correctement.
METHOD_NOT_FOUND = -32601
INVALID_PARAMS = -32602
INTERNAL_ERROR = -32603


class UnknownMethod(Exception):
    """Methode absente du dispatch (-32601, pas une erreur interne)."""


def _error(req_id: Any, code: int, message: str) -> dict:
    return {"jsonrpc": "2.0", "id": req_id, "error": {"code": code, "message": message}}


def handle_request(request: dict) -> dict:
    method = request.get("method", "")
    params = request.get("params", {})
    req_id = request.get("id")

    log.info(f"Handling method: {method}")

    try:
        result = dispatch(method, params)
        return {"jsonrpc": "2.0", "id": req_id, "result": result}
    except UnknownMethod as e:
        log.warning(str(e))
        return _error(req_id, METHOD_NOT_FOUND, str(e))
    except KeyError as e:
        # Un parametre requis manque : c'est la faute de l'appelant, pas une
        # erreur interne. Le cote TypeScript utilise deja -32602 pour ce cas.
        log.warning(f"Missing param in {method}: {e}")
        return _error(req_id, INVALID_PARAMS, f"Parametre requis manquant: {e}")
    except Exception as e:
        log.error(f"Error in {method}: {traceback.format_exc()}")
        return _error(req_id, INTERNAL_ERROR, str(e))


def dispatch(method: str, params: dict) -> Any:
    match method:
        case "health.check":
            return {"status": "ok", "pid": os.getpid()}

        case "ocr.capture_and_read":
            return capture_and_ocr(params)

        case "ocr.from_image":
            return ocr_from_base64(params)

        case "screen.capture":
            return capture_screen(params)

        case "screen.active_window":
            return get_active_window()

        case "audio.transcribe":
            return transcribe_audio(params)

        case "files.parse_pdf":
            return parse_pdf(params)

        case "files.parse_docx":
            return parse_docx(params)

        case "files.parse_csv":
            return parse_csv(params)

        case "files.parse_pptx":
            return parse_office(params, "pptx")

        case "files.parse_xlsx":
            return parse_office(params, "xlsx")

        case "files.parse_odf":
            return parse_office(params, "odf")

        case "files.inspect_leaks":
            from files.leak_inspector import inspect_file_leaks
            return inspect_file_leaks(params["path"])

        case "system.analyze_storage":
            # Aucun parametre, par choix : l'appelant ne designe pas de chemin.
            from files.storage_scan import analyze_storage
            return analyze_storage()

        case "files.analyze_data":
            return analyze_data(params)

        case "files.export_document":
            return export_document_rpc(params)

        case "files.read_calendar":
            return read_calendar_rpc(params)

        case _:
            raise UnknownMethod(f"Unknown method: {method}")


def capture_and_ocr(params: dict) -> dict:
    screenshot_mod = get_screenshot_module()
    ocr_engine = get_ocr_engine()

    region = params.get("region")
    active_only = params.get("activeWindowOnly", False)

    image = screenshot_mod.capture(region=region, active_window_only=active_only)
    language = params.get("language", "fra+eng")
    if params.get("layout"):
        # Zones nommées (« en haut à droite ») pour un modèle qui ne voit pas
        # l'image ; pas de capture renvoyée : personne ne la lit.
        return ocr_engine.read_zones(image, language=language)

    text, confidence = ocr_engine.read(image, language=language)

    return {
        "text": text,
        "confidence": confidence,
        "imageBase64": screenshot_mod.to_base64(image)
    }


def ocr_from_base64(params: dict) -> dict:
    import base64
    from PIL import Image
    import io

    ocr_engine = get_ocr_engine()
    image_data = base64.b64decode(params["imageBase64"])
    image = Image.open(io.BytesIO(image_data))
    text, confidence = ocr_engine.read(image, language=params.get("language", "fra+eng"))

    return {"text": text, "confidence": confidence}


def capture_screen(params: dict) -> dict:
    screenshot_mod = get_screenshot_module()
    region = params.get("region")
    active_only = params.get("activeWindowOnly", False)

    image = screenshot_mod.capture(region=region, active_window_only=active_only)
    return {"imageBase64": screenshot_mod.to_base64(image)}


def get_active_window() -> dict:
    try:
        import win32gui
        hwnd = win32gui.GetForegroundWindow()
        title = win32gui.GetWindowText(hwnd)
        return {"title": title, "hwnd": hwnd}
    except ImportError:
        return {"title": "unknown", "hwnd": 0}


def transcribe_audio(params: dict) -> dict:
    transcriber = get_audio_transcriber()
    return transcriber.transcribe(
        path=params["path"],
        model_size=params.get("model", "base"),
        language=params.get("language"),
        task=params.get("task", "transcribe"),
    )


def parse_pdf(params: dict) -> dict:
    from files.pdf_parser import parse_pdf_file
    return parse_pdf_file(
        params["path"],
        max_pages=params.get("maxPages", 50),
        start_page=params.get("startPage", 1),
        max_ocr_pages=params.get("maxOcrPages", 6),
    )


def parse_docx(params: dict) -> dict:
    from files.docx_parser import parse_docx_file
    return parse_docx_file(params["path"])


def parse_csv(params: dict) -> dict:
    from files.csv_parser import parse_csv_file
    return parse_csv_file(params["path"], max_rows=params.get("maxRows", 1000))


def parse_office(params: dict, kind: str) -> dict:
    from files import office_parser as office

    max_chars = int(params.get("maxChars", office.DEFAULT_MAX_CHARS))
    max_rows = int(params.get("maxRows", office.DEFAULT_MAX_ROWS))
    if kind == "pptx":
        return office.parse_pptx_file(params["path"], max_chars=max_chars)
    if kind == "xlsx":
        return office.parse_xlsx_file(params["path"], max_chars=max_chars, max_rows=max_rows)
    return office.parse_odf_file(params["path"], max_chars=max_chars, max_rows=max_rows)


def analyze_data(params: dict) -> dict:
    from files.data_analyzer import analyze_dataframe
    return analyze_dataframe(
        params["path"],
        operation=params.get("operation", "profile"),
        sheet=params.get("sheet"),
        max_rows=params.get("maxRows", 100_000),
        group_by=params.get("groupBy"),
        value_column=params.get("valueColumn"),
        agg=params.get("agg", "sum"),
    )


def export_document_rpc(params: dict) -> dict:
    from files.document_exporter import export_document
    return export_document(
        params["content"],
        params["path"],
        fmt=params.get("format"),
        title=params.get("title"),
    )


def read_calendar_rpc(params: dict) -> dict:
    from files.calendar_reader import read_calendar
    return read_calendar(
        params["path"],
        start=params.get("from"),
        end=params.get("to"),
        days=params.get("days", 30),
        limit=params.get("limit", 50),
    )


def main():
    log.info("CatDesk OCR sidecar started")

    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue

        try:
            request = json.loads(line)
        except json.JSONDecodeError as e:
            log.warning(f"Invalid JSON: {e}")
            continue

        response = handle_request(request)
        sys.stdout.write(json.dumps(response) + "\n")
        sys.stdout.flush()

    log.info("stdin closed — shutting down")


if __name__ == "__main__":
    main()
