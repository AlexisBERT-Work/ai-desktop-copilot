"""Lecture de l'écran par zones (veille du 25/11) : sans Tesseract."""

from ocr.tesseract_engine import position_label, zones_from_data


def _data(words):
    """words : (texte, conf, bloc, par, ligne, left, top, width, height)."""
    keys = ("text", "conf", "block_num", "par_num", "line_num", "left", "top", "width", "height")
    return {k: [w[i] for w in words] for i, k in enumerate(keys)}


SIZE = (1200, 900)


def test_position_labels_cover_the_grid():
    assert position_label(0.1, 0.1) == "en haut à gauche"
    assert position_label(0.5, 0.5) == "au centre"
    assert position_label(0.9, 0.95) == "en bas à droite"
    assert position_label(0.1, 0.5) == "au milieu à gauche"
    assert position_label(1.0, 1.0) == "en bas à droite"


def test_dialog_and_button_are_placed():
    out = zones_from_data(
        _data(
            [
                ("Erreur", 95, 1, 1, 1, 500, 380, 120, 30),
                ("Fichier", 92, 1, 1, 2, 450, 420, 100, 30),
                ("introuvable", 90, 1, 1, 2, 560, 420, 160, 30),
                ("Annuler", 91, 2, 1, 1, 1000, 820, 120, 30),
            ]
        ),
        SIZE,
    )
    assert out["zones"] == [
        {"position": "au centre", "text": "Erreur\nFichier introuvable", "confidence": 0.92},
        {"position": "en bas à droite", "text": "Annuler", "confidence": 0.91},
    ]
    assert "warning" not in out and "truncated" not in out
    assert out["text"] == "Erreur\nFichier introuvable\n\nAnnuler"


def test_noise_blocks_are_dropped():
    out = zones_from_data(
        _data(
            [
                ("|", 80, 1, 1, 1, 10, 10, 5, 20),  # moins de 2 alphanumériques
                ("Rapport", 30, 2, 1, 1, 600, 10, 100, 20),  # confiance sous 40
                ("Enregistrer", 88, 3, 1, 1, 100, 800, 150, 30),
                ("", -1, 3, 1, 1, 0, 0, 0, 0),
            ]
        ),
        SIZE,
    )
    assert [z["position"] for z in out["zones"]] == ["en bas à gauche"]


def test_empty_screen_warns_instead_of_inventing():
    out = zones_from_data(_data([("", -1, 1, 1, 1, 0, 0, 0, 0)]), SIZE)
    assert out["zones"] == [] and out["text"] == ""
    assert out["warning"].startswith("ocr_low_confidence")


def test_low_confidence_warns():
    out = zones_from_data(_data([("Facture", 45, 1, 1, 1, 100, 100, 100, 20)]), SIZE)
    assert out["confidence"] == 0.45
    assert "warning" in out


def test_busy_screen_is_capped():
    words = [(f"Ligne{i} texte", 90, i, 1, 1, 50, i * 20, 300, 18) for i in range(200)]
    out = zones_from_data(_data(words), SIZE)
    assert out["truncated"] is True
    assert sum(len(z["text"]) for z in out["zones"]) <= 3000


def test_two_columns_on_one_tesseract_line_are_split():
    # Tesseract rend souvent deux colonnes comme une seule ligne très large.
    out = zones_from_data(
        _data(
            [
                ("Ordre", 92, 1, 1, 1, 100, 200, 90, 30),
                ("du", 92, 1, 1, 1, 200, 200, 40, 30),
                ("jour", 92, 1, 1, 1, 250, 200, 70, 30),
                ("Participants", 92, 1, 1, 1, 900, 200, 180, 30),
            ]
        ),
        SIZE,
    )
    assert [(z["position"], z["text"]) for z in out["zones"]] == [
        ("en haut à gauche", "Ordre du jour"),
        ("en haut à droite", "Participants"),
    ]
