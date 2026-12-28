import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';

/**
 * Binaire tiers que l'utilisateur pose lui-même (Kensaku, yt-dlp) et que
 * l'agent ne lance que si son SHA-256 est dans une table épinglée dans le
 * code. Le haché d'un exe de ~25 Mo coûte ~100 ms : il n'est refait que si la
 * date ou la taille du fichier change.
 */

export interface PinnedBinaryDeps {
  /** Chemins essayés dans l'ordre ; le premier fichier présent décide. */
  candidates: () => string[];
  stat: (path: string) => Promise<{ mtimeMs: number; size: number } | null>;
  sha256: (path: string) => Promise<string>;
}

export type PinnedLocation =
  | { path: string; version: string }
  | { skip: 'absent' | 'untrusted'; detail: string };

export async function sha256File(path: string): Promise<string> {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk as Buffer);
  return hash.digest('hex');
}

/** Taille et date d'un fichier ordinaire, ou null (absent, dossier, illisible). */
export async function statFile(path: string): Promise<{ mtimeMs: number; size: number } | null> {
  try {
    const s = await stat(path);
    return s.isFile() ? { mtimeMs: s.mtimeMs, size: s.size } : null;
  } catch {
    return null;
  }
}

interface Verdict {
  mtimeMs: number;
  size: number;
  version: string | null;
}

export class PinnedBinaryLocator {
  /** Empreinte vérifiée par chemin, tant que date et taille ne bougent pas. */
  private readonly verdicts = new Map<string, Verdict>();

  /**
   * @param label nom affiché dans le détail d'un refus (« kensaku-cli »)
   * @param pinned empreinte SHA-256 (minuscules) → version
   */
  constructor(
    private readonly label: string,
    private readonly pinned: Readonly<Record<string, string>>,
    private readonly deps: PinnedBinaryDeps,
  ) {}

  /** Le premier binaire présent, s'il est épinglé. Jamais lancé sinon. */
  async locate(): Promise<PinnedLocation> {
    for (const path of this.deps.candidates()) {
      const info = await this.deps.stat(path);
      if (info === null) continue;
      let verdict = this.verdicts.get(path);
      if (verdict?.mtimeMs !== info.mtimeMs || verdict.size !== info.size) {
        const digest = await this.deps.sha256(path).catch(() => '');
        verdict = { ...info, version: this.pinned[digest.toLowerCase()] ?? null };
        this.verdicts.set(path, verdict);
      }
      if (verdict.version === null) {
        return { skip: 'untrusted', detail: `empreinte inconnue, non lancé : ${path}` };
      }
      return { path, version: verdict.version };
    }
    return { skip: 'absent', detail: `${this.label} introuvable` };
  }
}
