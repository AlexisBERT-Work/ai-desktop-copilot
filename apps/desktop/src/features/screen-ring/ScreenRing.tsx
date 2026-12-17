import { MousePointerClick } from 'lucide-react';
import type { ScreenRingData } from './screenRingData';

/**
 * Anneau « c'est ici » — une fenêtre `screen-ring-N` par demande, créée par Rust
 * (`core/screen_ring.rs`) à la bonne place et détruite après 8 s. Jamais
 * focalisable, traversée par la souris, aucune permission Tauri : elle affiche
 * ce qu'on lui a donné à sa création, et rien d'autre.
 */
export function ScreenRing({ data }: { data: ScreenRingData | null }) {
  if (!data) return null;
  const { ring, note, noteAbove } = data;
  return (
    <div className="relative h-screen w-screen overflow-hidden">
      <div
        data-testid="ring"
        className="absolute rounded-lg border-4 border-orange-500 shadow-[inset_0_0_0_1px_rgba(0,0,0,0.5)] motion-safe:animate-pulse"
        style={{ left: ring.x, top: ring.y, width: ring.width, height: ring.height }}
      />
      <div
        className="absolute inset-x-0 flex justify-center px-2"
        style={
          noteAbove ? { bottom: `calc(100% - ${ring.y - 6}px)` } : { top: ring.y + ring.height + 6 }
        }
      >
        {/* Signé CatDesk : la phrase vient du modèle, pas de l'appli montrée. */}
        <p className="flex max-w-full items-center gap-2 rounded-xl border border-orange-400/50 bg-neutral-900 px-3 py-1.5 text-xs font-medium text-white shadow-lg">
          <MousePointerClick className="h-4 w-4 shrink-0 text-orange-300" aria-hidden />
          <span className="line-clamp-2">
            <span className="text-orange-300">CatDesk : </span>
            {note || 'c’est ici'}
          </span>
        </p>
      </div>
    </div>
  );
}
