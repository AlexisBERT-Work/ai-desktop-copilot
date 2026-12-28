"""PDF file parser using pypdf, with an OCR fallback for scanned pages.

Repli OCR (veille du 27/11, d'après les critères de zh-book-pipeline) : une page
dont la couche texte est vide, illisible ou bien plus maigre que le reste du
document est relue par Tesseract, à partir de l'image embarquée dans la page.
Un PDF scanné porte une image par page : aucune dépendance de rendu n'est
nécessaire. Une page abîmée sans image (police sans table Unicode) est dite
illisible plutôt que rendue en charabia.
"""

import re
import statistics
import unicodedata
from typing import Any, Callable, Dict, List, Optional, Tuple

from deps import require

# Moins de caractères visibles que ça : la couche texte est considérée vide.
MIN_TEXT_CHARS = 20
# Part de caractères illisibles au-delà de laquelle la couche est abîmée.
MAX_BAD_RATIO = 0.3
# Page bien plus maigre que la médiane du document : moins de 10 % d'elle.
THIN_PAGE_RATIO = 0.1
# Médiane en dessous de laquelle le critère de volume ne veut rien dire.
MIN_MEDIAN_FOR_THIN = 200
# Plus petit côté d'une image pour qu'elle vaille d'être relue.
MIN_IMAGE_SIDE = 300
# Tesseract sur le CPU coûte quelques secondes par page : plafond par appel.
DEFAULT_MAX_OCR_PAGES = 6
# Confiance moyenne sous laquelle le texte OCR est signalé peu fiable.
LOW_CONFIDENCE = 0.5

_CID = re.compile(r"\(cid:\d+\)")

OcrReader = Callable[[Any], Tuple[str, float]]


def _visible(text: str) -> str:
    return "".join(ch for ch in text if not ch.isspace())


def bad_char_ratio(text: str) -> float:
    """Part des caractères visibles qui trahissent une couche texte abîmée.

    Comptent comme illisibles : le caractère de remplacement, les zones à usage
    privé et les caractères de contrôle (polices sans table Unicode), les
    marques « (cid:N) », et les lettres hors de l'alphabet latin (une police mal
    décodée rend souvent des idéogrammes au hasard).
    """
    cid_chars = sum(len(m) for m in _CID.findall(text))
    visible = _visible(_CID.sub("", text))
    total = len(visible) + cid_chars
    if total == 0:
        return 0.0
    bad = cid_chars
    for ch in visible:
        if ch == "�":
            bad += 1
            continue
        cat = unicodedata.category(ch)
        if cat in ("Co", "Cc", "Cf", "Cn"):
            bad += 1
        elif cat.startswith("L") and not unicodedata.name(ch, "").startswith("LATIN"):
            bad += 1
    return bad / total


def ocr_reason(text: str, median_chars: float, has_image: bool) -> Optional[str]:
    """Pourquoi relire cette page par OCR, ou None si sa couche texte suffit."""
    visible = len(_visible(text))
    if visible >= MIN_TEXT_CHARS and bad_char_ratio(text) > MAX_BAD_RATIO:
        return "damaged"
    if not has_image:
        # Sans image, une page vide est une page blanche, et une page maigre
        # une fin de chapitre : rien à relire.
        return None
    if visible < MIN_TEXT_CHARS:
        return "empty"
    if median_chars >= MIN_MEDIAN_FOR_THIN and visible < THIN_PAGE_RATIO * median_chars:
        return "thin"
    return None


def largest_image(page: Any) -> Any:
    """La plus grande image de la page assez grande pour être lue, ou None."""
    best = None
    best_area = 0
    try:
        images = list(page.images)
    except Exception:  # noqa: BLE001 — filtre d'image non pris en charge par pypdf
        return None
    for img in images:
        try:
            pil = img.image
        except Exception:  # noqa: BLE001 — JBIG2 sans décodeur, image corrompue…
            continue
        if pil is None:
            continue
        w, h = pil.size
        if min(w, h) < MIN_IMAGE_SIDE:
            continue
        if w * h > best_area:
            best, best_area = pil, w * h
    return best


def _has_image(page: Any) -> bool:
    try:
        resources = page.get("/Resources") or {}
        xobjects = resources.get("/XObject") or {}
        for ref in xobjects.values():
            obj = ref.get_object() if hasattr(ref, "get_object") else ref
            if obj.get("/Subtype") == "/Image":
                return True
    except Exception:  # noqa: BLE001 — ressources mal formées : pas d'image exploitable
        return False
    return False


def _default_ocr() -> Optional[OcrReader]:
    """Le moteur Tesseract du sidecar, ou None s'il manque (pytesseract, binaire)."""
    try:
        from ocr.tesseract_engine import TesseractEngine

        engine = TesseractEngine()
    except Exception:  # noqa: BLE001 — l'OCR est un repli : son absence ne casse pas le PDF
        return None
    return lambda image: engine.read_lines(image)


def parse_pdf_file(
    path: str,
    max_pages: int = 50,
    start_page: int = 1,
    max_ocr_pages: int = DEFAULT_MAX_OCR_PAGES,
    ocr: Optional[OcrReader] = None,
) -> Dict[str, Any]:
    """Texte des pages start_page à start_page + max_pages - 1 (numérotées à partir de 1).

    start_page permet à l'agent de lire la suite d'un long PDF : sa sortie est
    réduite pour tenir dans la fenêtre du modèle, et les en-têtes de page lui
    disent où elle s'arrête. Une page scannée est relue par OCR (au plus
    `max_ocr_pages` par appel) et son en-tête le dit.
    """
    PdfReader = require("pypdf").PdfReader

    reader = PdfReader(path)
    total_pages = len(reader.pages)
    first = max(1, int(start_page))
    last = min(total_pages, first + max(0, int(max_pages)) - 1)

    pages = [reader.pages[i] for i in range(first - 1, last)]
    texts = [(page.extract_text() or "") for page in pages]
    counts = [len(_visible(t)) for t in texts if len(_visible(t)) >= MIN_TEXT_CHARS]
    median_chars = statistics.median(counts) if counts else 0.0

    ocr_reader = ocr
    ocr_loaded = ocr is not None
    ocr_pages: List[int] = []
    unreadable: List[int] = []
    skipped: List[int] = []
    low_confidence: List[int] = []

    text_parts = []
    for offset, (page, text) in enumerate(zip(pages, texts)):
        number = first + offset
        header = f"--- Page {number} ---"
        reason = ocr_reason(text, median_chars, _has_image(page))
        if reason is not None:
            damaged = reason == "damaged"
            if len(ocr_pages) >= max(0, int(max_ocr_pages)):
                skipped.append(number)
                header = f"--- Page {number} (scannée, non lue : plafond de {max_ocr_pages} pages OCR par appel) ---"
                text = ""
            else:
                if not ocr_loaded:
                    ocr_reader = _default_ocr()
                    ocr_loaded = True
                image = largest_image(page) if ocr_reader is not None else None
                if image is None:
                    if damaged or len(_visible(text)) < MIN_TEXT_CHARS:
                        unreadable.append(number)
                        why = "OCR indisponible" if ocr_reader is None else "aucune image à relire"
                        header = f"--- Page {number} (illisible : couche texte {'abîmée' if damaged else 'vide'}, {why}) ---"
                        text = ""
                else:
                    try:
                        ocr_text, confidence = ocr_reader(image)  # type: ignore[misc]
                    except Exception:  # noqa: BLE001 — Tesseract absent ou image refusée
                        ocr_text, confidence = "", 0.0
                    # L'OCR ne remplace la couche texte que s'il lit davantage :
                    # une photo légendée garde sa légende.
                    if damaged or len(_visible(ocr_text)) > len(_visible(text)):
                        if len(_visible(ocr_text)) >= MIN_TEXT_CHARS:
                            ocr_pages.append(number)
                            note = "lue par OCR"
                            if confidence < LOW_CONFIDENCE:
                                low_confidence.append(number)
                                note += ", peu fiable"
                            header = f"--- Page {number} ({note}) ---"
                            text = ocr_text
                        else:
                            unreadable.append(number)
                            header = f"--- Page {number} (illisible : rien de lisible sur l'image) ---"
                            text = ""
        text_parts.append(f"{header}\n{text}")

    metadata = reader.metadata or {}

    result: Dict[str, Any] = {
        "text": "\n\n".join(text_parts),
        "totalPages": total_pages,
        "firstPage": first,
        "lastPage": last,
        "pagesRead": max(0, last - first + 1),
        "truncated": last < total_pages,
        "metadata": {
            "title": str(metadata.get("/Title", "")),
            "author": str(metadata.get("/Author", "")),
            "subject": str(metadata.get("/Subject", "")),
        },
    }
    # Champs présents seulement s'ils disent quelque chose : la sortie d'un PDF
    # natif ne grossit pas d'un token.
    if ocr_pages:
        result["ocrPages"] = ocr_pages
    if low_confidence:
        result["ocrLowConfidencePages"] = low_confidence
    if unreadable:
        result["unreadablePages"] = unreadable
    if skipped:
        result["ocrSkippedPages"] = skipped
    return result


__all__ = ["parse_pdf_file", "ocr_reason", "bad_char_ratio", "largest_image"]
