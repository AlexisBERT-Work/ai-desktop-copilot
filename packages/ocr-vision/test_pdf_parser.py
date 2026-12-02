"""parse_pdf_file : pages lues, start_page pour la suite d'un long PDF."""

from types import SimpleNamespace

import files.pdf_parser as pdf_parser


class _Page:
    def __init__(self, n: int):
        self.n = n

    def extract_text(self) -> str:
        return f"contenu {self.n}"


def _fake_pypdf(total: int):
    class PdfReader:
        def __init__(self, _path: str):
            self.pages = [_Page(i + 1) for i in range(total)]
            self.metadata = {"/Title": "Rapport"}

    return SimpleNamespace(PdfReader=PdfReader)


def test_reads_from_the_first_page_by_default(monkeypatch):
    monkeypatch.setattr(pdf_parser, "require", lambda _m: _fake_pypdf(5))
    out = pdf_parser.parse_pdf_file("x.pdf", max_pages=2)
    assert out["firstPage"] == 1 and out["lastPage"] == 2 and out["pagesRead"] == 2
    assert out["truncated"] is True
    assert out["text"].startswith("--- Page 1 ---")
    assert "contenu 3" not in out["text"]
    assert out["metadata"]["title"] == "Rapport"


def test_start_page_reads_the_rest(monkeypatch):
    monkeypatch.setattr(pdf_parser, "require", lambda _m: _fake_pypdf(5))
    out = pdf_parser.parse_pdf_file("x.pdf", max_pages=50, start_page=4)
    assert out["firstPage"] == 4 and out["lastPage"] == 5 and out["pagesRead"] == 2
    assert out["truncated"] is False
    assert "--- Page 4 ---" in out["text"] and "contenu 5" in out["text"]
    assert "contenu 3" not in out["text"]


def test_start_page_past_the_end_reads_nothing(monkeypatch):
    monkeypatch.setattr(pdf_parser, "require", lambda _m: _fake_pypdf(3))
    out = pdf_parser.parse_pdf_file("x.pdf", start_page=9)
    assert out["pagesRead"] == 0 and out["text"] == ""
    assert out["truncated"] is False


# --- Repli OCR des pages scannées (veille du 27/11) ---------------------------

from PIL import Image  # noqa: E402

LOREM = (
    "Madame, nous accusons réception de votre dossier n° 4512 et vous prions de "
    "trouver ci-joint le relevé de vos remboursements pour le mois d'octobre. "
)


class _RichPage:
    """Page factice : une couche texte et, au besoin, une image pleine page."""

    def __init__(self, text: str, image: "Image.Image | None" = None):
        self._text = text
        self._image = image

    def extract_text(self) -> str:
        return self._text

    def get(self, key: str):
        if key != "/Resources" or self._image is None:
            return None
        return {"/XObject": {"/Im0": {"/Subtype": "/Image"}}}

    @property
    def images(self):
        return [] if self._image is None else [SimpleNamespace(image=self._image)]


def _scan() -> "Image.Image":
    return Image.new("L", (1240, 1754), 255)


def _reader_with(pages):
    class PdfReader:
        def __init__(self, _path: str):
            self.pages = pages
            self.metadata = {}

    return SimpleNamespace(PdfReader=PdfReader)


class _FakeOcr:
    def __init__(self, text: str = "Texte relu par la reconnaissance optique, ligne un.", conf: float = 0.9):
        self.text = text
        self.conf = conf
        self.calls = 0

    def __call__(self, _image):
        self.calls += 1
        return self.text, self.conf


def _parse(monkeypatch, pages, **kw):
    monkeypatch.setattr(pdf_parser, "require", lambda _m: _reader_with(pages))
    return pdf_parser.parse_pdf_file("x.pdf", **kw)


def test_scanned_page_is_read_by_ocr(monkeypatch):
    ocr = _FakeOcr()
    out = _parse(monkeypatch, [_RichPage(LOREM * 3), _RichPage("", _scan())], ocr=ocr)
    assert ocr.calls == 1
    assert "--- Page 2 (lue par OCR) ---\nTexte relu" in out["text"]
    assert out["ocrPages"] == [2]
    assert "unreadablePages" not in out


def test_native_pdf_never_calls_ocr_nor_grows(monkeypatch):
    ocr = _FakeOcr()
    out = _parse(monkeypatch, [_RichPage(LOREM * 3, _scan()), _RichPage(LOREM * 2)], ocr=ocr)
    assert ocr.calls == 0
    assert set(out) == {"text", "totalPages", "firstPage", "lastPage", "pagesRead", "truncated", "metadata"}


def test_blank_page_without_image_is_left_alone(monkeypatch):
    ocr = _FakeOcr()
    out = _parse(monkeypatch, [_RichPage(LOREM * 3), _RichPage("")], ocr=ocr)
    assert ocr.calls == 0
    assert "--- Page 2 ---" in out["text"]
    assert "unreadablePages" not in out


def test_damaged_text_layer_is_replaced_by_ocr(monkeypatch):
    garbage = "".join(chr(0xE000 + i % 200) for i in range(120))
    ocr = _FakeOcr()
    out = _parse(monkeypatch, [_RichPage(garbage, _scan())], ocr=ocr)
    assert out["ocrPages"] == [1]
    assert chr(0xE001) not in out["text"]


def test_damaged_page_without_image_is_said_unreadable(monkeypatch):
    garbage = "�" * 80
    out = _parse(monkeypatch, [_RichPage(garbage)], ocr=_FakeOcr())
    assert out["unreadablePages"] == [1]
    assert "illisible : couche texte abîmée, aucune image à relire" in out["text"]
    assert "�" not in out["text"]


def test_thin_page_with_image_is_reread(monkeypatch):
    pages = [_RichPage(LOREM * 4), _RichPage(LOREM * 4), _RichPage("Page 3", _scan())]
    ocr = _FakeOcr(text=LOREM * 3)
    out = _parse(monkeypatch, pages, ocr=ocr)
    assert out["ocrPages"] == [3]


def test_photo_caption_is_kept_when_ocr_reads_less(monkeypatch):
    pages = [_RichPage(LOREM * 4), _RichPage(LOREM * 4), _RichPage("Figure 3 : la façade", _scan())]
    out = _parse(monkeypatch, pages, ocr=_FakeOcr(text="ab"))
    assert "ocrPages" not in out and "unreadablePages" not in out
    assert "Figure 3 : la façade" in out["text"]


def test_ocr_is_capped_per_call_and_says_so(monkeypatch):
    pages = [_RichPage("", _scan()) for _ in range(3)]
    ocr = _FakeOcr()
    out = _parse(monkeypatch, pages, ocr=ocr, max_ocr_pages=2)
    assert ocr.calls == 2
    assert out["ocrPages"] == [1, 2] and out["ocrSkippedPages"] == [3]
    assert "--- Page 3 (scannée, non lue : plafond de 2 pages OCR par appel) ---" in out["text"]


def test_low_confidence_is_flagged(monkeypatch):
    out = _parse(monkeypatch, [_RichPage("", _scan())], ocr=_FakeOcr(conf=0.31))
    assert "(lue par OCR, peu fiable)" in out["text"]
    assert out["ocrLowConfidencePages"] == [1]


def test_missing_ocr_engine_says_unreadable(monkeypatch):
    monkeypatch.setattr(pdf_parser, "_default_ocr", lambda: None)
    out = _parse(monkeypatch, [_RichPage("", _scan())])
    assert out["unreadablePages"] == [1]
    assert "OCR indisponible" in out["text"]


def test_tiny_images_are_ignored():
    page = _RichPage("", Image.new("L", (120, 80), 255))
    assert pdf_parser.largest_image(page) is None


def test_bad_char_ratio():
    assert pdf_parser.bad_char_ratio(LOREM) == 0.0
    assert pdf_parser.bad_char_ratio("") == 1.0
    assert pdf_parser.bad_char_ratio("(cid:12)(cid:7)") == 1.0
    assert pdf_parser.bad_char_ratio("") == 0.0
