"""Banc du repli OCR de parse_document (veille du 27/11).

Fabrique un jeu de PDF dont on connaît le texte, puis les lit avec le vrai
parseur et le vrai Tesseract :

- 5 PDF natifs (couche texte propre, dont 2 avec une photo légendée) : aucune
  page ne doit partir à l'OCR ;
- 5 PDF scannés (une image par page, bruit et léger flou) : tous lus, taux
  d'erreur par caractère sous 5 % ;
- 5 PDF mixtes (pages natives et scannées dans le même document).

Lancer depuis packages/ocr-vision, avec le venv du sidecar :

    $env:TESSDATA_PREFIX = "$env:LOCALAPPDATA\\nd-tessdata"
    .venv\\Scripts\\python.exe bench\\pdf_ocr_bench.py

Rien n'est écrit hors du dossier temporaire. Sortie en ASCII (console cp1252).
"""

import os
import random
import sys
import tempfile
import time
import unicodedata
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from PIL import Image, ImageDraw, ImageFilter, ImageFont  # noqa: E402

from files.pdf_parser import parse_pdf_file  # noqa: E402

PARAGRAPHES = [
    "Madame, Monsieur, nous accusons réception de votre dossier n° 4512 reçu le "
    "14 novembre 2026. Le remboursement de 128,40 euros sera versé sous dix jours "
    "ouvrés sur le compte que vous nous avez indiqué.",
    "Conformément à l'article L. 113-2 du Code des assurances, toute modification "
    "de votre situation doit nous être déclarée dans un délai de quinze jours. "
    "À défaut, la garantie pourrait être réduite.",
    "Relevé du mois d'octobre : consultation du 3/10 (25,00 euros), pharmacie du "
    "12/10 (41,75 euros), radiologie du 27/10 (61,65 euros). Total pris en charge : "
    "128,40 euros, reste à votre charge : 0,00 euro.",
    "Pour toute question, notre service client répond du lundi au vendredi, de "
    "9 h à 18 h. Merci de rappeler la référence de votre contrat, CT-2026-0815, "
    "dans chacun de vos échanges.",
    "Le comité s'est réuni le jeudi 19 novembre pour examiner les trois devis "
    "reçus. L'entreprise retenue interviendra à partir du 7 décembre ; les "
    "travaux dureront environ cinq semaines, pour un montant de 18 950 euros.",
    "Ordre du jour : approbation du procès-verbal précédent, point sur la "
    "trésorerie, renouvellement du bureau, questions diverses. Chaque membre "
    "peut se faire représenter par un pouvoir écrit.",
]

A4_200DPI = (1654, 2339)
FONT = r"C:\Windows\Fonts\arial.ttf"


def page_text(seed: int) -> str:
    rnd = random.Random(seed)
    return "\n\n".join(rnd.sample(PARAGRAPHES, 3))


def wrap(text: str, font, width: int, draw) -> list:
    lines = []
    for para in text.split("\n\n"):
        current = ""
        for word in para.split():
            trial = f"{current} {word}".strip()
            if draw.textlength(trial, font=font) > width:
                lines.append(current)
                current = word
            else:
                current = trial
        lines.append(current)
        lines.append("")
    return lines


def scanned_image(text: str, seed: int) -> Image.Image:
    rnd = random.Random(seed)
    img = Image.new("L", A4_200DPI, 255)
    draw = ImageDraw.Draw(img)
    font = ImageFont.truetype(FONT, 30)
    y = 160
    for line in wrap(text, font, A4_200DPI[0] - 300, draw):
        draw.text((150, y), line, fill=20, font=font)
        y += 44
    # Un scan n'est pas net : léger flou, grain, rotation d'un demi-degré.
    img = img.filter(ImageFilter.GaussianBlur(0.6))
    px = img.load()
    for _ in range(25_000):
        x, yy = rnd.randrange(A4_200DPI[0]), rnd.randrange(A4_200DPI[1])
        px[x, yy] = rnd.choice((0, 255, 200))
    return img.rotate(rnd.uniform(-0.6, 0.6), fillcolor=255, expand=False)


def native_pdf(path: Path, pages: list, photo: bool = False) -> None:
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.utils import ImageReader
    from reportlab.pdfbase import pdfmetrics
    from reportlab.pdfbase.ttfonts import TTFont
    from reportlab.pdfgen import canvas

    pdfmetrics.registerFont(TTFont("Arial", FONT))
    c = canvas.Canvas(str(path), pagesize=A4)
    for kind, payload in pages:
        if kind == "native":
            c.setFont("Arial", 11)
            text = c.beginText(60, 780)
            for line in wrap(payload, ImageFont.truetype(FONT, 11), 470, ImageDraw.Draw(Image.new("L", (1, 1)))):
                text.textLine(line)
            c.drawText(text)
            if photo:
                rnd = random.Random(len(payload))
                pic = Image.new("RGB", (900, 600), (rnd.randrange(255), 120, 90))
                c.drawImage(ImageReader(pic), 60, 200, width=450, height=300)
                c.drawString(60, 185, "Photo : la façade après travaux")
        else:
            c.drawImage(ImageReader(payload), 0, 0, width=A4[0], height=A4[1])
        c.showPage()
    c.save()


def normalize(text: str) -> str:
    text = unicodedata.normalize("NFC", text)
    return " ".join(text.split())


def cer(ref: str, hyp: str) -> float:
    ref, hyp = normalize(ref), normalize(hyp)
    if not ref:
        return 0.0 if not hyp else 1.0
    prev = list(range(len(hyp) + 1))
    for i, rc in enumerate(ref, 1):
        cur = [i] + [0] * len(hyp)
        for j, hc in enumerate(hyp, 1):
            cur[j] = min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (rc != hc))
        prev = cur
    return prev[-1] / len(ref)


def page_bodies(text: str) -> dict:
    out = {}
    for chunk in text.split("--- Page ")[1:]:
        head, _, body = chunk.partition("\n")
        out[int(head.split()[0])] = body
    return out


def main() -> int:
    if not os.environ.get("TESSDATA_PREFIX"):
        os.environ["TESSDATA_PREFIX"] = str(Path(os.environ.get("LOCALAPPDATA", "")) / "nd-tessdata")
    tmp = Path(tempfile.mkdtemp(prefix="pdf-ocr-bench-"))
    cases = []
    seed = 0
    for i in range(5):
        pages = [("native", page_text(seed := seed + 1)) for _ in range(3)]
        cases.append(("natif", i, pages, i >= 3))
    for i in range(5):
        pages = []
        for _ in range(2):
            t = page_text(seed := seed + 1)
            pages.append(("scan", (t, scanned_image(t, seed))))
        cases.append(("scanne", i, pages, False))
    for i in range(5):
        t1, t2, t3 = (page_text(seed := seed + 1) for _ in range(3))
        pages = [("native", t1), ("scan", (t2, scanned_image(t2, seed))), ("native", t3)]
        cases.append(("mixte", i, pages, False))

    native_to_ocr = 0
    native_pages = 0
    scanned_ok = 0
    scanned_total = 0
    cers = []
    ocr_seconds = []
    print(f"{'cas':<10} {'pages OCR':<12} {'CER max':<8} {'s/page OCR':<10}")
    for kind, i, pages, photo in cases:
        path = tmp / f"{kind}-{i}.pdf"
        native_pdf(path, [(k, p[1] if k == "scan" else p) for k, p in pages], photo=photo)
        t0 = time.perf_counter()
        out = parse_pdf_file(str(path))
        elapsed = time.perf_counter() - t0
        ocr_pages = out.get("ocrPages", [])
        bodies = page_bodies(out["text"])
        worst = 0.0
        for n, (k, p) in enumerate(pages, 1):
            if k == "native":
                native_pages += 1
                native_to_ocr += n in ocr_pages
            else:
                scanned_total += 1
                if n in ocr_pages:
                    c = cer(p[0], bodies.get(n, ""))
                    cers.append(c)
                    worst = max(worst, c)
                    scanned_ok += c < 0.05
        per_page = elapsed / len(ocr_pages) if ocr_pages else 0.0
        if ocr_pages:
            ocr_seconds.append(per_page)
        print(f"{kind}-{i:<4} {str(ocr_pages):<12} {worst:<8.3f} {per_page:<10.2f}")

    print()
    print(f"Pages natives envoyees a l'OCR : {native_to_ocr}/{native_pages} (cible 0)")
    print(f"Pages scannees lues, CER < 5 % : {scanned_ok}/{scanned_total}")
    if cers:
        cers.sort()
        print(f"CER median {cers[len(cers) // 2]:.3f}, max {cers[-1]:.3f}")
    if ocr_seconds:
        print(f"Temps par page OCR : median {sorted(ocr_seconds)[len(ocr_seconds) // 2]:.2f} s")
    return 0 if native_to_ocr == 0 and scanned_ok == scanned_total else 1


if __name__ == "__main__":
    sys.exit(main())
