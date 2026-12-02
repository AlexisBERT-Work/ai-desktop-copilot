"""Banc de la lecture de l'écran par zones (veille du 25/11).

Fabrique 20 captures 1920 x 1080 dont on connaît le texte et sa place (boîte
de dialogue, message d'erreur, menus, barre d'état, deux colonnes, écrans
sans texte), puis les lit avec le vrai Tesseract :

- texte attendu retrouvé dans la bonne zone (« où est le bouton Annuler ? ») ;
- avertissement présent sur les écrans sans texte, et rien d'inventé ;
- taille de la sortie (cible : 1 500 tokens au plus) et temps par capture.

    $env:TESSDATA_PREFIX = "$env:LOCALAPPDATA\\nd-tessdata"
    .venv\\Scripts\\python.exe bench\\screen_zones_bench.py

Sortie en ASCII (console cp1252).
"""

import json
import os
import random
import sys
import time
import unicodedata
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from PIL import Image, ImageDraw, ImageFont  # noqa: E402

from ocr.tesseract_engine import TesseractEngine  # noqa: E402

W, H = 1920, 1080
FONT = r"C:\Windows\Fonts\segoeui.ttf"

MESSAGES = [
    ("Erreur", "Le fichier rapport-2026.docx est introuvable."),
    ("Enregistrer les modifications ?", "Vos changements seront perdus si vous fermez."),
    ("Mise à jour disponible", "La version 0.2.1 est prête à être installée."),
    ("Accès refusé", "Vous n'avez pas l'autorisation d'ouvrir ce dossier."),
    ("Connexion perdue", "Vérifiez votre réseau puis réessayez."),
]
BUTTONS = [("OK", "Annuler"), ("Enregistrer", "Ne pas enregistrer"), ("Installer", "Plus tard"),
           ("Fermer", "Aide"), ("Réessayer", "Annuler")]


def font(size: int):
    return ImageFont.truetype(FONT, size)


def dialog_screen(i: int):
    """Boîte de dialogue au centre, menus en haut à gauche, heure en bas à droite."""
    img = Image.new("RGB", (W, H), (236, 238, 241))
    d = ImageDraw.Draw(img)
    d.text((24, 12), "Fichier   Édition   Affichage   Aide", fill=(30, 30, 30), font=font(22))
    d.text((W - 140, H - 40), "14:32", fill=(30, 30, 30), font=font(22))
    title, body = MESSAGES[i % 5]
    ok, cancel = BUTTONS[i % 5]
    x0, y0, x1, y1 = 660, 400, 1260, 680
    d.rectangle((x0, y0, x1, y1), fill=(255, 255, 255), outline=(150, 150, 150), width=2)
    d.text((x0 + 30, y0 + 30), title, fill=(0, 0, 0), font=font(30))
    d.text((x0 + 30, y0 + 90), body, fill=(40, 40, 40), font=font(20))
    d.rectangle((x1 - 360, y1 - 70, x1 - 200, y1 - 25), outline=(0, 100, 200), width=2)
    d.text((x1 - 345, y1 - 64), ok, fill=(0, 0, 0), font=font(20))
    d.rectangle((x1 - 180, y1 - 70, x1 - 20, y1 - 25), outline=(120, 120, 120), width=2)
    d.text((x1 - 165, y1 - 64), cancel, fill=(0, 0, 0), font=font(20))
    expected = [(title, "au centre"), (ok, "au centre"), ("Fichier", "en haut à gauche"),
                ("14:32", "en bas à droite")]
    return img, expected


def corner_toast(i: int):
    """Notification en bas à droite, titre de fenêtre en haut au centre."""
    img = Image.new("RGB", (W, H), (250, 250, 250))
    d = ImageDraw.Draw(img)
    d.text((W // 2 - 160, 14), "Tableau de bord - CatDesk", fill=(20, 20, 20), font=font(24))
    title, body = MESSAGES[(i + 2) % 5]
    d.rectangle((W - 520, H - 220, W - 20, H - 60), fill=(40, 44, 52))
    d.text((W - 500, H - 200), title, fill=(255, 255, 255), font=font(26))
    d.text((W - 500, H - 150), body[:40], fill=(220, 220, 220), font=font(18))
    expected = [("Tableau de bord", "en haut au centre"), (title.split()[0], "en bas à droite")]
    return img, expected


def two_columns(i: int):
    rnd = random.Random(i)
    img = Image.new("RGB", (W, H), (255, 255, 255))
    d = ImageDraw.Draw(img)
    left = ["Ordre du jour", "Approbation du budget", "Point sur les travaux", "Questions diverses"]
    right = ["Participants", "Claire Martin", "Hugo Bernard", "Inès Petit"]
    rnd.shuffle(left[1:])
    for k, line in enumerate(left):
        d.text((120, 200 + k * 50), line, fill=(0, 0, 0), font=font(28))
    for k, line in enumerate(right):
        d.text((1300, 200 + k * 50), line, fill=(0, 0, 0), font=font(28))
    expected = [("Ordre du jour", "en haut à gauche"), ("Participants", "en haut à droite")]
    return img, expected


def blank(i: int):
    rnd = random.Random(i)
    img = Image.new("RGB", (W, H), (rnd.randrange(255), rnd.randrange(255), rnd.randrange(255)))
    d = ImageDraw.Draw(img)
    for _ in range(12):
        x, y = rnd.randrange(W), rnd.randrange(H)
        d.ellipse((x, y, x + rnd.randrange(40, 300), y + rnd.randrange(40, 300)),
                  fill=(rnd.randrange(255), rnd.randrange(255), rnd.randrange(255)))
    return img, []


def fold(text: str) -> str:
    """Sans accents ni casse : on mesure la place du texte, pas l'orthographe
    de Tesseract (« Mise a jour », « Accés »), comptée à part."""
    decomposed = unicodedata.normalize("NFD", text.lower())
    return "".join(ch for ch in decomposed if not unicodedata.combining(ch))


def tokens(text: str) -> int:
    """Même estimation que llm/contextBudget.ts : un chiffre = un token, 2,7 car./token."""
    digits = sum(ch.isdigit() for ch in text)
    rest = sum(1 for ch in text if not ch.isspace() and not ch.isdigit())
    return digits + round(rest / 2.7)


def main() -> int:
    if not os.environ.get("TESSDATA_PREFIX"):
        os.environ["TESSDATA_PREFIX"] = str(Path(os.environ.get("LOCALAPPDATA", "")) / "nd-tessdata")
    engine = TesseractEngine()
    screens = ([dialog_screen(i) for i in range(8)] + [corner_toast(i) for i in range(4)]
               + [two_columns(i) for i in range(3)] + [blank(i) for i in range(5)])
    found = total = exact = 0
    blank_ok = blank_total = 0
    max_tokens = 0
    seconds = []
    for n, (img, expected) in enumerate(screens):
        t0 = time.perf_counter()
        out = engine.read_zones(img)
        seconds.append(time.perf_counter() - t0)
        model_view = {"zones": out["zones"], "confidence": out["confidence"],
                      **({"warning": out["warning"]} if "warning" in out else {})}
        max_tokens = max(max_tokens, tokens(json.dumps(model_view, ensure_ascii=False)))
        by_pos = {z["position"]: fold(z["text"]) for z in out["zones"]}
        if not expected:
            blank_total += 1
            blank_ok += "warning" in out and not out["zones"]
            status = "ok" if "warning" in out and not out["zones"] else f"zones={list(by_pos)}"
        else:
            hits = [fold(want) in by_pos.get(pos, "") for want, pos in expected]
            exact += sum(want in z["text"] for want, _ in expected for z in out["zones"])
            found += sum(hits)
            total += len(expected)
            missed = [f"{w}@{p}" for (w, p), h in zip(expected, hits) if not h]
            status = "ok" if not missed else "manque " + ", ".join(missed)
        print(f"ecran {n:>2} : {status}".encode("ascii", "replace").decode())

    print()
    print(f"Texte retrouve dans la bonne zone : {found}/{total} (accents exacts : {exact}/{total})")
    print(f"Ecrans sans texte avertis, rien d'invente : {blank_ok}/{blank_total}")
    print(f"Sortie la plus longue : ~{max_tokens} tokens (cible 1 500)")
    print(f"Temps par capture : median {sorted(seconds)[len(seconds) // 2]:.2f} s, max {max(seconds):.2f} s")
    return 0


if __name__ == "__main__":
    sys.exit(main())
