"""Ce qui remplit le disque de Windows, en lecture seule (veille du 12/12).

Pas de parcours complet : sur le poste de mesure, C: compte plus de 2,7 millions
de fichiers. On mesure une liste FIGÉE d'emplacements connus (caches,
temporaires, corbeille, modèles, applications), puis les dossiers du profil,
pendant 15 s au plus. Ce qui n'a pas été mesuré est annoncé avec sa taille.

Sécurité (docs/SECURITE.md) : ces emplacements sortent de la liste blanche des
chemins. En échange, l'appelant ne fournit AUCUN chemin, et la sortie ne donne
que des tailles et des noms de dossiers, jamais un nom de fichier. Aucun
fichier n'est ouvert : tout vient des listages de dossiers.

Couleurs : « vert » se recrée tout seul, « jaune » est une donnée ou n'est pas
connu (le doute va toujours là), « rouge » ne se supprime pas à la main.
"""

from __future__ import annotations

import ctypes
import itertools
import os
import queue
import shutil
import stat
import sys
import threading
import time
from dataclasses import dataclass, field
from typing import Any, Dict, Iterable, List, Optional

BUDGET_SECONDS = 15.0
WORKERS = 4
MAX_LINES = 15
# Un cache vert passe devant un plus gros dossier à partir de cette taille :
# c'est lui qui peut être vidé.
GREEN_MIN_BYTES = 512 * 1024**2
MIN_BYTES = 100 * 1024**2
GIB = 1024**3

GREEN, YELLOW, RED = "vert", "jaune", "rouge"

# Jonction et lien symbolique : jamais suivis. Un dossier OneDrive est lui aussi
# un point d'analyse, mais d'une autre étiquette (IO_REPARSE_TAG_CLOUD_*) : il
# contient de vrais fichiers et se parcourt.
_LINK_TAGS = {0xA0000003, 0xA000000C}
# FILE_ATTRIBUTE_OFFLINE | RECALL_ON_OPEN | RECALL_ON_DATA_ACCESS.
_ONLINE_ONLY = 0x1000 | 0x40000 | 0x400000
# FILE_ATTRIBUTE_SPARSE_FILE | COMPRESSED : la taille affichée dépasse la place prise.
_NOT_FULL_SIZE = 0x200 | 0x800



@dataclass
class Place:
    """Un emplacement mesuré : plusieurs dossiers peuvent former un seul poste."""

    name: str
    color: str
    advice: str
    roots: List[str]
    # Ordre de passage : le budget de temps va d'abord aux plus petits numéros.
    priority: int = 0
    size: int = 0
    pending: int = 0
    refused: int = 0
    lock: threading.Lock = field(default_factory=threading.Lock, repr=False)


def _key(path: str) -> str:
    return os.path.normcase(os.path.normpath(path))


def _is_link(st: os.stat_result) -> bool:
    return stat.S_ISLNK(st.st_mode) or getattr(st, "st_reparse_tag", 0) in _LINK_TAGS


def _subfolders(path: str) -> List[str]:
    """Sous-dossiers directs, liens exclus. Dossier absent ou refusé : aucun."""
    try:
        with os.scandir(path) as entries:
            return [
                e.path
                for e in entries
                if e.is_dir(follow_symlinks=False) and not _is_link(e.stat(follow_symlinks=False))
            ]
    except OSError:
        return []


def _size_on_disk(path: str, fallback: int) -> int:
    """Place réelle d'un fichier creux ou compressé (disque virtuel, par exemple)."""
    if sys.platform != "win32":
        return fallback
    get_size = ctypes.windll.kernel32.GetCompressedFileSizeW
    get_size.argtypes = [ctypes.c_wchar_p, ctypes.POINTER(ctypes.c_ulong)]
    get_size.restype = ctypes.c_ulong
    high = ctypes.c_ulong(0)
    ctypes.windll.kernel32.SetLastError(0)
    low = get_size(path, ctypes.byref(high))
    if low == 0xFFFFFFFF and ctypes.windll.kernel32.GetLastError() != 0:
        return fallback
    return min(fallback, (high.value << 32) | low)


def _linked_to_store(path: str, tries: int = 20) -> bool:
    """Ce `node_modules/.pnpm` partage-t-il ses fichiers avec le cache de pnpm ?

    pnpm y pose des liens physiques : les mêmes octets, déjà comptés dans son
    cache. Lire le nombre de liens coûte ~0,3 ms par fichier, trop pour tous :
    les premiers suffisent à trancher.
    """
    for folder, _, files in os.walk(path):
        for name in files:
            try:
                if os.lstat(os.path.join(folder, name)).st_nlink > 1:
                    return True
            except OSError:
                pass
            tries -= 1
            if tries <= 0:
                return False
    return False


class Scanner:
    """Parcours en largeur, par priorité, arrêté net à l'échéance."""

    def __init__(self, places: Iterable[Place], budget: float = BUDGET_SECONDS) -> None:
        self.places = list(places)
        self.deadline = time.monotonic() + budget
        self.online_files = 0
        self.online_bytes = 0
        self._queue: "queue.PriorityQueue[tuple]" = queue.PriorityQueue()
        self._order = itertools.count()
        self._lock = threading.Lock()
        self._open = 0
        # Un emplacement connu n'est compté que dans son poste, pas une seconde
        # fois dans le dossier qui le contient.
        self._roots = {_key(r) for p in self.places for r in p.roots}

    def run(self) -> None:
        for place in self.places:
            for root in place.roots:
                self._push(place, root)
        threads = [threading.Thread(target=self._work, daemon=True) for _ in range(WORKERS)]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join()

    def _push(self, place: Place, path: str) -> None:
        with place.lock:
            place.pending += 1
        with self._lock:
            self._open += 1
        self._queue.put((place.priority, next(self._order), place, path))

    def _work(self) -> None:
        while time.monotonic() < self.deadline:
            try:
                _, _, place, path = self._queue.get(timeout=0.05)
            except queue.Empty:
                if self._open == 0:
                    return
                continue
            complete = self._folder(place, path)
            # Un dossier interrompu reste « en attente » : le poste est partiel.
            if complete:
                with place.lock:
                    place.pending -= 1
            with self._lock:
                self._open -= 1

    def _folder(self, place: Place, path: str) -> bool:
        size = online_files = online_bytes = 0
        complete = True
        try:
            with os.scandir(path) as entries:
                for index, entry in enumerate(entries):
                    if index % 1000 == 999 and time.monotonic() > self.deadline:
                        complete = False
                        break
                    try:
                        st = entry.stat(follow_symlinks=False)
                        if _is_link(st):
                            continue
                        if entry.is_dir(follow_symlinks=False):
                            self._descend(place, path, entry)
                            continue
                    except OSError:
                        continue
                    attributes = getattr(st, "st_file_attributes", 0)
                    if attributes & _ONLINE_ONLY:
                        online_files += 1
                        online_bytes += st.st_size
                    elif attributes & _NOT_FULL_SIZE:
                        size += _size_on_disk(entry.path, st.st_size)
                    else:
                        size += st.st_size
        except OSError:
            with place.lock:
                place.refused += 1
        with place.lock:
            place.size += size
        if online_files:
            with self._lock:
                self.online_files += online_files
                self.online_bytes += online_bytes
        return complete

    def _descend(self, place: Place, parent: str, entry: "os.DirEntry[str]") -> None:
        if _key(entry.path) in self._roots:
            return
        if (
            entry.name == ".pnpm"
            and os.path.basename(parent) == "node_modules"
            and _linked_to_store(entry.path)
        ):
            return
        self._push(place, entry.path)


def _browser_caches(user_data: str) -> List[str]:
    """Caches d'un navigateur Chromium, par profil. Ni historique ni mots de passe."""
    profiles = [
        p
        for p in _subfolders(user_data)
        if os.path.basename(p) == "Default" or os.path.basename(p).startswith("Profile ")
    ]
    return [os.path.join(p, c) for p in profiles for c in ("Cache", "Code Cache", "GPUCache")]


def _known_folder(guid: str, default: str) -> str:
    """Dossier connu de Windows : Téléchargements peut avoir été déplacé."""
    try:
        import winreg

        key = r"Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders"
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, key) as handle:
            return os.path.expandvars(str(winreg.QueryValueEx(handle, guid)[0]))
    except (ImportError, OSError):
        return default


def known_places(env: Dict[str, str], drive: str) -> List[Place]:
    """La liste figée. Tout ajout ici se relit avec docs/SECURITE.md."""
    home = env["USERPROFILE"]
    local = env.get("LOCALAPPDATA") or os.path.join(home, "AppData", "Local")
    roaming = env.get("APPDATA") or os.path.join(home, "AppData", "Roaming")
    windows = env.get("SystemRoot") or os.path.join(drive, "Windows")
    programs = env.get("ProgramFiles") or os.path.join(drive, "Program Files")
    programs_x86 = env.get("ProgramFiles(x86)") or os.path.join(drive, "Program Files (x86)")
    firefox = [
        os.path.join(p, "cache2")
        for p in _subfolders(os.path.join(local, "Mozilla", "Firefox", "Profiles"))
    ]
    return [
        Place(
            "Fichiers temporaires",
            GREEN,
            "à vider par Paramètres › Système › Stockage",
            [os.path.join(local, "Temp"), os.path.join(windows, "Temp")],
        ),
        Place(
            "Mises à jour Windows téléchargées",
            GREEN,
            "à vider par Paramètres › Système › Stockage",
            [os.path.join(windows, "SoftwareDistribution", "Download")],
        ),
        Place(
            "Caches des navigateurs (Edge, Chrome, Firefox)",
            GREEN,
            "à vider depuis le navigateur",
            [
                *_browser_caches(os.path.join(local, "Microsoft", "Edge", "User Data")),
                *_browser_caches(os.path.join(local, "Google", "Chrome", "User Data")),
                *firefox,
            ],
        ),
        Place(
            "Caches de développement (npm, pnpm, pip)",
            GREEN,
            "retéléchargés au besoin",
            [
                os.path.join(local, "npm-cache"),
                os.path.join(local, "pnpm", "store"),
                os.path.join(local, "pip", "Cache"),
            ],
        ),
        Place(
            "Modèles Ollama",
            RED,
            "l'IA locale de CatDesk : sans eux, il ne répond plus",
            [env.get("OLLAMA_MODELS") or os.path.join(home, ".ollama", "models")],
        ),
        Place(
            "CatDesk (données et voix)",
            RED,
            "mémoire et voix de CatDesk",
            [os.path.join(roaming, "com.catdesk.app"), os.path.join(local, "nd-voice-models")],
        ),
        Place(
            "Téléchargements",
            YELLOW,
            "à trier",
            [
                _known_folder(
                    "{374DE290-123F-4565-9164-39C4925E467B}", os.path.join(home, "Downloads")
                )
            ],
        ),
        Place("Vidéos", YELLOW, "à trier", [_known_folder("My Video", os.path.join(home, "Videos"))]),
        Place(
            "Ancienne version de Windows",
            YELLOW,
            "sert à revenir en arrière",
            [os.path.join(drive, "Windows.old")],
        ),
        Place(
            "Jeux Steam",
            YELLOW,
            "à désinstaller depuis Steam",
            [os.path.join(programs_x86, "Steam", "steamapps")],
            priority=1,
        ),
        Place(
            "Jeux Epic Games",
            YELLOW,
            "à désinstaller depuis Epic Games",
            [os.path.join(programs, "Epic Games")],
            priority=1,
        ),
        Place(
            "Jeux Xbox",
            YELLOW,
            "à désinstaller depuis l'application Xbox",
            [os.path.join(drive, "XboxGames")],
            priority=1,
        ),
        Place(
            "Applications installées",
            RED,
            "à désinstaller par Paramètres › Applications",
            [programs, programs_x86, env.get("ProgramData") or os.path.join(drive, "ProgramData")],
            priority=1,
        ),
    ]


def profile_places(env: Dict[str, str]) -> List[Place]:
    """Un poste par dossier du profil ; OneDrive et AppData sont détaillés d'un cran."""
    home = env["USERPROFILE"]
    places: List[Place] = []
    for folder in _subfolders(home):
        name = os.path.basename(folder)
        if name == "AppData":
            for branch in ("Local", "Roaming", "LocalLow"):
                for app in _subfolders(os.path.join(folder, branch)):
                    label = f"AppData › {branch} › {os.path.basename(app)}"
                    places.append(Place(label, YELLOW, "données de l'application, pas un cache", [app], priority=2))
        elif name.startswith("OneDrive"):
            for child in _subfolders(folder):
                label = f"{name} › {os.path.basename(child)}"
                places.append(Place(label, YELLOW, "", [child], priority=2))
        else:
            places.append(Place(name, YELLOW, "", [folder], priority=2))
    return places


def _on_drive(places: List[Place], drive: str) -> List[Place]:
    """Garde les dossiers présents sur ce disque : un Téléchargements déplacé sur D: n'occupe pas C:."""
    kept: List[Place] = []
    seen: set = set()
    for place in places:
        roots = []
        for root in place.roots:
            key = _key(root)
            if key in seen or not key.startswith(_key(drive)) or not os.path.isdir(root):
                continue
            try:
                if _is_link(os.lstat(root)):
                    continue
            except OSError:
                continue
            seen.add(key)
            roots.append(root)
        if roots:
            place.roots = roots
            kept.append(place)
    return kept


def _recycle_bin(drive: str) -> int:
    """Taille de la corbeille, donnée par Windows sans en lire le contenu."""

    class Info(ctypes.Structure):
        _fields_ = [
            ("cbSize", ctypes.c_ulong),
            ("i64Size", ctypes.c_longlong),
            ("i64NumItems", ctypes.c_longlong),
        ]

    info = Info()
    info.cbSize = ctypes.sizeof(Info)
    query = ctypes.windll.shell32.SHQueryRecycleBinW
    query.argtypes = [ctypes.c_wchar_p, ctypes.c_void_p]
    return info.i64Size if query(drive, ctypes.byref(info)) == 0 else 0


def _paging_files(drive: str) -> int:
    """Mémoire virtuelle et veille prolongée : des fichiers système à la racine."""
    wanted = {"pagefile.sys", "hiberfil.sys", "swapfile.sys"}
    try:
        with os.scandir(drive) as entries:
            return sum(
                e.stat(follow_symlinks=False).st_size for e in entries if e.name.lower() in wanted
            )
    except OSError:
        return 0


def _go(size: float) -> float:
    return round(size / GIB, 1)


def _fr(size: float) -> str:
    return f"{_go(size):g} Go".replace(".", ",")


def _line(place: Place) -> str:
    prefix = "au moins " if place.pending else ""
    note = f" ({place.advice})" if place.advice else ""
    return f"{place.name} : {prefix}{_fr(place.size)}{note}"


def build_report(
    scanner: Scanner, total: int, used: int, free: int, drive: str, elapsed: float
) -> Dict[str, Any]:
    """Quinze lignes au plus, rangées par ce qu'on risque à les vider.

    Rangées, et non une couleur par ligne : `qwen3:8b` conseillait de supprimer
    les jeux d'abord et disait des caches « rien à faire, ils se recréent ». Le
    champ `attention` est là parce qu'il disait aussi du dossier de Docker qu'il
    se vide « sans perdre de données ».
    """
    places = [p for p in scanner.places if p.size >= MIN_BYTES]
    places.sort(key=lambda p: -p.size)
    shown = [p for p in places if p.color == GREEN and p.size >= GREEN_MIN_BYTES]
    shown += [p for p in places if p not in shown][: max(0, MAX_LINES - len(shown))]
    shown = sorted(shown[:MAX_LINES], key=lambda p: -p.size)

    measured = sum(p.size for p in scanner.places)
    green = sum(p.size for p in scanner.places if p.color == GREEN)
    others = measured - sum(p.size for p in shown)
    name = drive.rstrip("\\/")
    biggest = ", ".join(f"{p.name} ({_fr(p.size)})" for p in shown[:3]) or "aucun"

    def group(color: str) -> List[str]:
        return [_line(p) for p in shown if p.color == color]

    report: Dict[str, Any] = {
        "resume": f"{name} {_fr(used)} utilisés sur {_fr(total)}, {_fr(free)} libres. "
        f"Les plus gros : {biggest}. Caches qui se recréent : {_fr(green)}.",
        "vert_caches_qui_se_recreent": group(GREEN),
        "jaune_les_effacer_fait_perdre_des_donnees": group(YELLOW),
        "rouge_ne_pas_supprimer_a_la_main": group(RED),
        "attention": "Seuls les postes verts se vident sans perte. Effacer un poste jaune perd des "
        "données pour de bon, même dans AppData : ce ne sont pas des fichiers temporaires.",
        "autres_dossiers_mesures": _fr(others),
        "pas_mesure": f"{_fr(max(0, used - measured))} (Windows, dossiers protégés, autres comptes"
        + (
            ", dossiers pas finis dans le temps imparti)"
            if any(p.pending for p in scanner.places)
            else ")"
        ),
        "nettoyage": "Rien n'a été supprimé. CatDesk ne sait ni supprimer ni planifier un nettoyage : "
        "ne pas le proposer. L'utilisateur peut vider lui-même : Paramètres › Système › Stockage › Fichiers temporaires.",
        "duree_s": round(elapsed, 1),
    }
    if scanner.online_files:
        report["onedrive_en_ligne"] = (
            f"{scanner.online_files} fichiers ({_fr(scanner.online_bytes)}) seulement en ligne : "
            "ils ne prennent pas de place ici"
        )
    refused = [p.name for p in scanner.places if p.refused and p.priority == 0]
    if refused:
        report["acces_refuse_en_partie"] = refused
    return report


def _other_drives(drive: str) -> List[str]:
    """Place libre des autres disques fixes, sans les parcourir."""
    others = []
    for letter in "ABCDEFGHIJKLMNOPQRSTUVWXYZ":
        root = f"{letter}:\\"
        # 3 = DRIVE_FIXED : ni clé USB, ni lecteur réseau (lent à répondre).
        if _key(root) == _key(drive) or ctypes.windll.kernel32.GetDriveTypeW(root) != 3:
            continue
        try:
            usage = shutil.disk_usage(root)
        except OSError:
            continue
        others.append(f"{letter}: {_fr(usage.free)} libres sur {_fr(usage.total)}")
    return others


def analyze_storage(budget: float = BUDGET_SECONDS, env: Optional[Dict[str, str]] = None) -> Dict[str, Any]:
    """Mesure le disque de Windows. Aucun chemin en entrée, aucune écriture."""
    if sys.platform != "win32":
        raise RuntimeError("analyze_storage ne fonctionne que sous Windows")
    env = dict(os.environ) if env is None else env
    started = time.monotonic()
    drive = (env.get("SystemDrive") or "C:") + "\\"
    usage = shutil.disk_usage(drive)

    scanner = Scanner(_on_drive(known_places(env, drive) + profile_places(env), drive), budget)
    scanner.run()
    # Connus d'un bloc, sans parcours.
    scanner.places += [
        Place("Corbeille", YELLOW, "à regarder avant de la vider", [], size=_recycle_bin(drive)),
        Place(
            "Mémoire virtuelle et veille",
            RED,
            "gérées par Windows",
            [],
            size=_paging_files(drive),
        ),
    ]
    report = build_report(
        scanner, usage.total, usage.used, usage.free, drive, time.monotonic() - started
    )
    others = _other_drives(drive)
    if others:
        report["autres_disques"] = others
    return report


if __name__ == "__main__":
    import json

    print(json.dumps(analyze_storage(), ensure_ascii=True, indent=1))
