---
paths:
  - 'packages/ocr-vision/**'
---

# Sidecar Python (OCR, vision, fichiers)

- Interpréteur : le venv `packages/ocr-vision/.venv` créé par
  `scripts/setup.ps1` (`.\.venv\Scripts\python.exe`), pas le Python système.
- Gardes de dépendances : `deps.py::require`, ne pas en réécrire une.
- La CI vérifie aussi la syntaxe et les imports de tous les modules, depuis
  `packages/ocr-vision` : `python -m compileall -q main.py vision ocr audio files`.
