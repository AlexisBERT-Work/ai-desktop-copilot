"""Tesseract OCR engine wrapper with preprocessing"""

import logging
from typing import Tuple
from PIL import Image, ImageFilter, ImageEnhance

log = logging.getLogger(__name__)


class TesseractEngine:
    def __init__(self):
        try:
            import pytesseract
            self._tesseract = pytesseract
            # Try to detect Tesseract on Windows
            import shutil
            if not shutil.which("tesseract"):
                # Common Windows install path
                pytesseract.pytesseract.tesseract_cmd = (
                    r"C:\Program Files\Tesseract-OCR\tesseract.exe"
                )
            log.info("Tesseract OCR engine initialized")
        except ImportError as exc:
            raise RuntimeError(
                "pytesseract n'est pas installé. Lance : pip install pytesseract"
            ) from exc

    def read(self, image: Image.Image, language: str = "fra+eng") -> Tuple[str, float]:
        """
        Extract text from image using Tesseract.
        Returns (text, confidence) tuple.
        """
        processed = self._preprocess(image)

        # Get detailed output with confidence
        data = self._tesseract.image_to_data(
            processed,
            lang=language,
            output_type=self._tesseract.Output.DICT,
        )

        # Filter confident words
        words = []
        confidences = []
        for i, conf in enumerate(data["conf"]):
            if isinstance(conf, int) and conf > 30:
                word = data["text"][i].strip()
                if word:
                    words.append(word)
                    confidences.append(conf)

        text = " ".join(words)
        avg_confidence = sum(confidences) / len(confidences) if confidences else 0.0

        return text, round(avg_confidence / 100.0, 3)

    def read_lines(self, image: Image.Image, language: str = "fra+eng") -> Tuple[str, float]:
        """Comme read(), mais garde les lignes et sépare les paragraphes.

        Pour une page de document (repli OCR de parse_document) : un courrier
        relu d'un seul bloc perd ses adresses, ses montants alignés, ses titres.
        """
        processed = self._preprocess(image)
        data = self._tesseract.image_to_data(
            processed,
            lang=language,
            output_type=self._tesseract.Output.DICT,
        )

        lines: dict = {}
        confidences = []
        for i, conf in enumerate(data["conf"]):
            word = data["text"][i].strip()
            if not word or not isinstance(conf, (int, float)) or conf <= 30:
                continue
            key = (data["block_num"][i], data["par_num"][i], data["line_num"][i])
            lines.setdefault(key, []).append(word)
            confidences.append(conf)

        parts = []
        previous_par = None
        # Ordre d'insertion = ordre de lecture de Tesseract : trier les
        # numéros de bloc remettrait une colonne ou un en-tête au mauvais endroit.
        for key in lines:
            par = key[:2]
            if previous_par is not None and par != previous_par:
                parts.append("")
            parts.append(" ".join(lines[key]))
            previous_par = par

        avg_confidence = sum(confidences) / len(confidences) if confidences else 0.0
        return "\n".join(parts), round(avg_confidence / 100.0, 3)

    def read_zones(self, image: Image.Image, language: str = "fra+eng") -> dict:
        """Texte de l'écran rangé par zone (veille du 25/11, d'après omma).

        qwen3:14b ne voit pas l'image : il lui faut savoir ce que dit une boîte
        de dialogue ET où elle est, sans charger minicpm-v. Les blocs de
        Tesseract sont filtrés (moins de 2 caractères alphanumériques ou
        confiance sous 40 : du bruit) puis rangés sur une grille de 3 × 3.
        """
        processed = self._preprocess(image)
        data = self._tesseract.image_to_data(
            processed,
            lang=language,
            output_type=self._tesseract.Output.DICT,
        )
        return zones_from_data(data, processed.size)

    def _preprocess(self, image: Image.Image) -> Image.Image:
        """Preprocess image for better OCR accuracy"""
        # Convert to grayscale
        if image.mode != "L":
            image = image.convert("L")

        # Increase contrast
        enhancer = ImageEnhance.Contrast(image)
        image = enhancer.enhance(2.0)

        # Sharpen
        image = image.filter(ImageFilter.SHARPEN)

        # Scale up if too small (Tesseract works better at 300 DPI)
        w, h = image.size
        if w < 1000 or h < 600:
            scale = max(1000 / w, 600 / h)
            image = image.resize((int(w * scale), int(h * scale)), Image.LANCZOS)

        return image


# --- Lecture par zones ---------------------------------------------------------

# Morceau de ligne écarté sous ce nombre de caractères alphanumériques ou cette confiance.
ZONE_MIN_ALNUM = 2
ZONE_MIN_CONFIDENCE = 40
# Plafonds : un écran chargé ne doit pas remplir la fenêtre du modèle
# (~1 500 tokens visés pour toute la sortie).
ZONE_MAX_BLOCKS = 60
ZONE_MAX_CHARS = 3000
# Confiance moyenne sous laquelle la sortie porte un avertissement.
ZONE_LOW_CONFIDENCE = 0.5
# Écart entre deux mots (part de la largeur) au-delà duquel une ligne est coupée.
ZONE_SPLIT_GAP = 0.04

_ROWS = ("en haut", "au milieu", "en bas")
_COLS = ("à gauche", "au centre", "à droite")


def position_label(cx: float, cy: float) -> str:
    """Étiquette d'une position relative (0..1) sur une grille de 3 × 3."""
    row = min(2, max(0, int(cy * 3)))
    col = min(2, max(0, int(cx * 3)))
    if row == 1 and col == 1:
        return "au centre"
    return f"{_ROWS[row]} {_COLS[col]}"


def zones_from_data(data: dict, size: tuple) -> dict:
    """Range la sortie `image_to_data` de Tesseract en zones nommées.

    Séparé de Tesseract pour être testé sans lui. Renvoie `zones` (une par case
    de la grille qui porte du texte, dans l'ordre de lecture : de haut en bas,
    de gauche à droite), `text` (tout le texte gardé), `confidence` et, au
    besoin, `warning`.

    L'unité est le morceau de ligne : Tesseract rend souvent deux colonnes
    comme une seule ligne très large, qui tomberait « au centre ». Une ligne
    est donc coupée là où deux mots sont très espacés.
    """
    width, height = max(1, size[0]), max(1, size[1])
    min_gap = ZONE_SPLIT_GAP * width

    segments = []
    current = None
    for i, word in enumerate(data["text"]):
        word = (word or "").strip()
        conf = data["conf"][i]
        if not word or not isinstance(conf, (int, float)) or conf < 0:
            continue
        key = (data["block_num"][i], data["par_num"][i], data["line_num"][i])
        left, top = data["left"][i], data["top"][i]
        right, bottom = left + data["width"][i], top + data["height"][i]
        gap_too_wide = current is not None and left - current["box"][2] > max(
            min_gap, 3 * data["height"][i]
        )
        if current is None or current["key"] != key or gap_too_wide:
            current = {"key": key, "words": [], "confs": [], "box": [left, top, right, bottom]}
            segments.append(current)
        current["words"].append(word)
        current["confs"].append(float(conf))
        box = current["box"]
        box[0], box[1] = min(box[0], left), min(box[1], top)
        box[2], box[3] = max(box[2], right), max(box[3], bottom)

    kept = []
    for seg in segments:
        text = " ".join(seg["words"])
        conf = sum(seg["confs"]) / len(seg["confs"])
        if sum(ch.isalnum() for ch in text) < ZONE_MIN_ALNUM or conf < ZONE_MIN_CONFIDENCE:
            continue
        x0, y0, x1, y1 = seg["box"]
        label = position_label((x0 + x1) / 2 / width, (y0 + y1) / 2 / height)
        kept.append((label, text, seg["confs"]))

    truncated = False
    if len(kept) > ZONE_MAX_BLOCKS:
        kept, truncated = kept[:ZONE_MAX_BLOCKS], True

    cells: dict = {}
    total = 0
    all_confs: list = []
    for label, text, confs in kept:
        if total + len(text) > ZONE_MAX_CHARS:
            truncated = True
            break
        total += len(text)
        cell = cells.setdefault(label, {"texts": [], "confs": []})
        cell["texts"].append(text)
        cell["confs"].extend(confs)
        all_confs.extend(confs)

    def grid_rank(label: str) -> tuple:
        if label == "au centre":
            return (1, 1)
        row = next(r for r, name in enumerate(_ROWS) if label.startswith(name))
        col = next(c for c, name in enumerate(_COLS) if label.endswith(name))
        return (row, col)

    zones = [
        {
            "position": label,
            "text": "\n".join(cell["texts"]),
            "confidence": round(sum(cell["confs"]) / len(cell["confs"]) / 100.0, 2),
        }
        for label, cell in sorted(cells.items(), key=lambda kv: grid_rank(kv[0]))
    ]
    confidence = round(sum(all_confs) / len(all_confs) / 100.0, 3) if all_confs else 0.0
    result: dict = {
        "zones": zones,
        "text": "\n\n".join(z["text"] for z in zones),
        "confidence": confidence,
    }
    if not zones or confidence < ZONE_LOW_CONFIDENCE:
        result["warning"] = (
            "ocr_low_confidence : peu de texte lisible ici. Ne rien deviner "
            "au-delà de ce qui est écrit."
        )
    if truncated:
        result["truncated"] = True
    return result
