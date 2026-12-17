"""Mesure du disque : tailles justes, rien compté deux fois, aucun nom de fichier rendu."""

import inspect
import json
import os
import sys

import pytest

from files import storage_scan as scan
from files.storage_scan import GIB, GREEN, RED, YELLOW, Place, Scanner

MIB = 1024**2
windows_only = pytest.mark.skipif(sys.platform != "win32", reason="Windows seulement")


def _file(path, size):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(b"x" * size)
    return path


def _place(name, *roots, **kwargs):
    return Place(name, kwargs.pop("color", YELLOW), "note", [str(r) for r in roots], **kwargs)


def _run(*places, budget=10.0):
    scanner = Scanner(places, budget)
    scanner.run()
    return scanner


def _env(home):
    return {
        "USERPROFILE": str(home),
        "LOCALAPPDATA": str(home / "AppData" / "Local"),
        "APPDATA": str(home / "AppData" / "Roaming"),
        "SystemRoot": str(home.parent / "Windows"),
        "ProgramFiles": str(home.parent / "Programmes"),
        "ProgramFiles(x86)": str(home.parent / "Programmes86"),
        "ProgramData": str(home.parent / "ProgramData"),
    }


def test_additionne_les_sous_dossiers_et_les_racines_d_un_poste(tmp_path):
    _file(tmp_path / "a" / "un.bin", 1000)
    _file(tmp_path / "a" / "b" / "c" / "deux.bin", 500)
    _file(tmp_path / "z" / "trois.bin", 7)
    place = _place("Tout", tmp_path / "a", tmp_path / "z")
    _run(place)
    assert (place.size, place.pending) == (1507, 0)


def test_un_emplacement_connu_n_est_pas_compte_dans_son_parent(tmp_path):
    _file(tmp_path / "ollama" / "models" / "blob", 900)
    _file(tmp_path / "ollama" / "historique", 10)
    models = _place("Modèles", tmp_path / "ollama" / "models")
    parent = _place("ollama", tmp_path / "ollama", priority=2)
    _run(models, parent)
    assert (models.size, parent.size) == (900, 10)


def test_budget_epuise_le_poste_est_partiel(tmp_path):
    _file(tmp_path / "a" / "un.bin", 1000)
    place = _place("Tout", tmp_path)
    _run(place, budget=0.0)
    assert place.pending > 0


def test_lien_symbolique_non_suivi(tmp_path):
    _file(tmp_path / "vrai" / "gros.bin", 4000)
    (tmp_path / "ici").mkdir()
    try:
        os.symlink(tmp_path / "vrai", tmp_path / "ici" / "lien", target_is_directory=True)
    except OSError:
        pytest.skip("création de lien symbolique refusée sur ce poste")
    place = _place("Ici", tmp_path / "ici")
    _run(place)
    assert place.size == 0


@windows_only
def test_jonction_non_suivie(tmp_path):
    import _winapi

    _file(tmp_path / "vrai" / "gros.bin", 4000)
    (tmp_path / "ici").mkdir()
    _winapi.CreateJunction(str(tmp_path / "vrai"), str(tmp_path / "ici" / "jonction"))
    place = _place("Ici", tmp_path / "ici")
    _run(place)
    assert place.size == 0


def test_pnpm_lie_au_cache_n_est_compte_qu_une_fois(tmp_path):
    blob = _file(tmp_path / "store" / "blob", 3000)
    linked = tmp_path / "projet" / "node_modules" / ".pnpm" / "pkg" / "index.js"
    linked.parent.mkdir(parents=True)
    os.link(blob, linked)
    _file(tmp_path / "projet" / "main.js", 20)
    store, project = _place("Cache", tmp_path / "store"), _place("projet", tmp_path / "projet")
    _run(store, project)
    assert (store.size, project.size) == (3000, 20)


def test_pnpm_copie_sans_lien_est_compte(tmp_path):
    _file(tmp_path / "projet" / "node_modules" / ".pnpm" / "pkg" / "index.js", 300)
    project = _place("projet", tmp_path / "projet")
    _run(project)
    assert project.size == 300


class _Entry:
    """Entrée de dossier factice : OneDrive ne se fabrique pas dans un test."""

    def __init__(self, name, size, attributes=0, tag=0, folder=False):
        self.name, self.path, self._folder = name, name, folder
        self._stat = type(
            "Stat",
            (),
            {
                "st_mode": 0o40000 if folder else 0o100000,
                "st_size": size,
                "st_file_attributes": attributes,
                "st_reparse_tag": tag,
            },
        )()

    def stat(self, follow_symlinks=True):
        assert follow_symlinks is False
        return self._stat

    def is_dir(self, follow_symlinks=True):
        return self._folder


def test_onedrive_en_ligne_compte_a_part_et_dossier_onedrive_parcouru(monkeypatch):
    cloud_tag = 0x9000601A
    tree = {
        "racine": [
            _Entry("Documents", 0, tag=cloud_tag, folder=True),
            _Entry("ailleurs", 0, tag=0xA0000003, folder=True),
        ],
        "Documents": [
            _Entry("local.docx", 40, attributes=0x20, tag=cloud_tag),
            _Entry("en-ligne.mp4", 5000, attributes=0x400000 | 0x200, tag=cloud_tag),
        ],
    }

    class Listing(list):
        def __enter__(self):
            return iter(self)

        def __exit__(self, *_):
            return False

    monkeypatch.setattr(scan.os, "scandir", lambda path: Listing(tree[path]))
    place = _place("OneDrive", "racine")
    scanner = _run(place)
    assert place.size == 40
    assert (scanner.online_files, scanner.online_bytes) == (1, 5000)


def test_couleurs_seuls_les_caches_connus_sont_verts(tmp_path):
    home = tmp_path / "Moi"
    for folder in (
        "Documents",
        "Cache",
        "cache-photos",
        "Temp",
        "AppData/Local/Temp",
        "AppData/Local/npm-cache",
        "AppData/Local/Google/Chrome/User Data/Default/Cache",
        "AppData/Local/Google/Chrome/User Data/Default/IndexedDB",
        "AppData/Local/UneAppli/Cache",
        "AppData/Roaming/Thunderbird",
        "OneDrive/Photos",
        ".ollama/models",
    ):
        (home / folder).mkdir(parents=True)
    env = _env(home)
    places = scan.known_places(env, str(tmp_path)) + scan.profile_places(env)
    green = sorted(
        os.path.relpath(r, home).replace("\\", "/")
        for p in places
        if p.color == GREEN
        for r in p.roots
        if os.path.isdir(r)
    )
    assert green == [
        "AppData/Local/Google/Chrome/User Data/Default/Cache",
        "AppData/Local/Temp",
        "AppData/Local/npm-cache",
    ]
    assert all(p.color == YELLOW for p in scan.profile_places(env))
    assert {p.name for p in places if p.color == RED} == {
        "Modèles Ollama",
        "CatDesk (données et voix)",
        "Applications installées",
    }


def test_dossier_deplace_sur_un_autre_disque_est_ecarte(tmp_path):
    (tmp_path / "c" / "Documents").mkdir(parents=True)
    (tmp_path / "d" / "Videos").mkdir(parents=True)
    here, elsewhere = tmp_path / "c" / "Documents", tmp_path / "d" / "Videos"
    kept = scan._on_drive([_place("Ici", here), _place("Là-bas", elsewhere)], str(tmp_path / "c"))
    assert [p.name for p in kept] == ["Ici"]


def test_rapport_quinze_lignes_caches_gardes_et_reste_annonce():
    places = [_place(f"Dossier {i}", size=(100 - i) * GIB) for i in range(30)]
    places.append(_place("Petit cache", color=GREEN, size=1 * GIB))
    places.append(_place("Miette", size=3 * MIB))
    places[0].pending = 2
    scanner = Scanner(places)
    used = 4000 * GIB
    report = scan.build_report(scanner, 5000 * GIB, used, 1000 * GIB, "C:\\", 15.0)
    green = report["vert_caches_qui_se_recreent"]
    yellow = report["jaune_les_effacer_fait_perdre_des_donnees"]
    assert (len(green), len(yellow)) == (1, 14)
    assert green == ["Petit cache : 1 Go (note)"]
    assert yellow[:2] == ["Dossier 0 : au moins 100 Go (note)", "Dossier 1 : 99 Go (note)"]
    assert "Miette" not in json.dumps(report)
    assert report["resume"].startswith("C: 4000 Go utilisés sur 5000 Go, 1000 Go libres.")
    assert "Caches qui se recréent : 1 Go." in report["resume"]
    assert "perd des données" in report["attention"]
    # 30 dossiers de 100 à 71 Go, dont 14 montrés (1 309 Go) ; le reste est annoncé.
    assert report["autres_dossiers_mesures"] == "1256 Go"
    assert report["pas_mesure"].startswith("1434 Go (Windows")
    # ~4 caractères par jeton : le plan vise 1 500 jetons au plus.
    assert len(json.dumps(report, ensure_ascii=False)) < 4500


def test_aucun_chemin_en_entree():
    from main import dispatch

    assert list(inspect.signature(scan.analyze_storage).parameters) == ["budget", "env"]
    source = inspect.getsource(dispatch)
    assert "return analyze_storage()" in source


@windows_only
def test_vrai_poste_aucun_nom_de_fichier_rendu(tmp_path, monkeypatch):
    monkeypatch.setattr(scan, "MIN_BYTES", 1000)
    monkeypatch.setattr(scan, "GREEN_MIN_BYTES", 1000)
    home = tmp_path / "Moi"
    _file(home / "Secrets" / "mot-de-passe.txt", 2000)
    _file(home / "AppData" / "Local" / "Temp" / "jeton-prive.tmp", 3000)
    report = scan.analyze_storage(budget=10.0, env=_env(home))
    text = json.dumps(report, ensure_ascii=False)
    assert "Secrets" in text and "Fichiers temporaires" in text
    assert "mot-de-passe" not in text and "jeton-prive" not in text
    assert str(home) not in text
