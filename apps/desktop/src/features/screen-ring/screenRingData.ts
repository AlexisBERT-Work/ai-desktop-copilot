export const SCREEN_RING_LABEL_PREFIX = 'screen-ring-';

/** Ce que Rust pose dans `window.__CATDESK_RING__` (pixels CSS de la fenêtre). */
export interface ScreenRingData {
  note: string;
  noteAbove: boolean;
  ring: { x: number; y: number; width: number; height: number };
}

declare global {
  interface Window {
    __CATDESK_RING__?: ScreenRingData;
  }
}

export function readScreenRing(): ScreenRingData | null {
  return window.__CATDESK_RING__ ?? null;
}
