//! Anneau « c'est ici » : entoure un élément à l'écran et affiche une phrase,
//! à la demande de l'outil `show_on_screen`. CatDesk montre, l'utilisateur clique.
//!
//! Même règle que la pastille de dictée (`core/voice/pill.rs`) : ne **jamais**
//! prendre le focus, et laisser passer la souris. Ce qui change :
//! - une fenêtre **par demande**, détruite après [`VISIBLE_FOR`] ou à la demande
//!   suivante. Rien ne reste en mémoire entre deux, et il n'y a pas de `show()`,
//!   qui activerait la fenêtre ;
//! - son contenu arrive par un script d'initialisation : pas d'événement, donc
//!   **aucune** capacité Tauri (aucun fichier dans `capabilities/`) ;
//! - exclue des captures d'écran : CatDesk ne relit pas son propre anneau.

use std::sync::atomic::{AtomicU64, Ordering};
use std::time::Duration;

use serde_json::json;
use tauri::{AppHandle, Manager, PhysicalPosition, PhysicalSize, WebviewUrl, WebviewWindowBuilder};

use crate::core::desktop::ScreenRect;

/// Préfixe du label (`main.tsx` s'en sert pour choisir la vue).
const LABEL_PREFIX: &str = "screen-ring-";
/// Durée d'affichage, annoncée au modèle par `core::desktop`.
const VISIBLE_FOR: Duration = Duration::from_secs(8);
/// Espace entre l'élément et le bord extérieur du trait, en pixels logiques.
const PADDING: f64 = 8.0;
/// Place de la phrase, au-dessus ou au-dessous de l'anneau (pixels logiques).
const NOTE_HEIGHT: f64 = 64.0;
/// Largeur minimale de la fenêtre, pour que la phrase tienne.
const MIN_WIDTH: f64 = 340.0;

static NEXT: AtomicU64 = AtomicU64::new(1);

/// Un écran : zone en pixels physiques, échelle.
#[derive(Debug, Clone, Copy)]
struct Screen {
    area: ScreenRect,
    scale: f64,
}

/// Fenêtre en pixels physiques, anneau en pixels CSS dans cette fenêtre.
#[derive(Debug, Clone, Copy, PartialEq)]
struct Layout {
    x: i32,
    y: i32,
    width: u32,
    height: u32,
    ring: (f64, f64, f64, f64),
    note_above: bool,
}

/// Place l'anneau autour de `target`, et la phrase dessous (dessus s'il n'y a
/// pas la place). Tout reste dans l'écran : un élément plus grand que lui donne
/// un anneau au bord.
fn layout(target: ScreenRect, screen: Screen) -> Layout {
    let scale = if screen.scale > 0.0 {
        screen.scale
    } else {
        1.0
    };
    let px = |logical: f64| (logical * scale).round() as i32;
    let area = screen.area;
    let left = (target.left - px(PADDING)).max(area.left);
    let top = (target.top - px(PADDING)).max(area.top);
    let right = (target.right + px(PADDING)).min(area.right);
    let bottom = (target.bottom + px(PADDING)).min(area.bottom);

    let width = (right - left)
        .max(px(MIN_WIDTH))
        .min(area.right - area.left);
    let x = (left + (right - left - width) / 2).clamp(area.left, area.right - width);
    let note = px(NOTE_HEIGHT);
    let fits_below = bottom + note <= area.bottom;
    let note_above = !fits_below && top - note >= area.top;
    let y = if note_above { top - note } else { top };
    let end = if fits_below { bottom + note } else { bottom };
    let css = |physical: i32| f64::from(physical) / scale;
    Layout {
        x,
        y,
        width: width.max(1) as u32,
        height: (end - y).max(1) as u32,
        ring: (
            css(left - x),
            css(top - y),
            css(right - left),
            css(bottom - top),
        ),
        note_above,
    }
}

/// L'écran qui porte le centre de l'élément, à défaut le principal.
fn screen_of(app: &AppHandle, target: ScreenRect) -> Option<Screen> {
    let to_screen = |m: &tauri::Monitor| Screen {
        area: ScreenRect {
            left: m.position().x,
            top: m.position().y,
            right: m.position().x + m.size().width as i32,
            bottom: m.position().y + m.size().height as i32,
        },
        scale: m.scale_factor(),
    };
    let (x, y) = target.center();
    app.available_monitors()
        .ok()?
        .iter()
        .map(to_screen)
        .find(|s| x >= s.area.left && x < s.area.right && y >= s.area.top && y < s.area.bottom)
        .or_else(|| app.primary_monitor().ok()?.as_ref().map(to_screen))
}

/// Affiche l'anneau, à la place du précédent s'il est encore là.
pub fn show(app: &AppHandle, target: ScreenRect, note: &str) -> Result<(), String> {
    let refused = |e: tauri::Error| format!("Anneau impossible à afficher ({e}).");
    let screen = screen_of(app, target).ok_or("Aucun écran trouvé pour afficher l'anneau.")?;
    let place = layout(target, screen);
    clear(app);

    let (x, y, width, height) = place.ring;
    let data = json!({
        "note": note,
        "noteAbove": place.note_above,
        "ring": { "x": x, "y": y, "width": width, "height": height },
    });
    let label = format!("{LABEL_PREFIX}{}", NEXT.fetch_add(1, Ordering::Relaxed));
    let window = WebviewWindowBuilder::new(app, &label, WebviewUrl::App("index.html".into()))
        .title("CatDesk — repère")
        .initialization_script(format!("window.__CATDESK_RING__ = {data};"))
        .inner_size(1.0, 1.0)
        .decorations(false)
        .transparent(true)
        .shadow(false)
        .resizable(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .content_protected(true)
        .focused(false)
        .focusable(false)
        .visible(true)
        .build()
        .map_err(refused)?;
    // Les clics traversent l'anneau, sinon il gênerait ce qu'il montre. Sans
    // cela, mieux vaut ne rien afficher.
    let placed = window
        .set_ignore_cursor_events(true)
        // Physique, et la position d'abord : changer d'écran change l'échelle,
        // ce qui retaillerait une fenêtre déjà dimensionnée.
        .and_then(|()| window.set_position(PhysicalPosition::new(place.x, place.y)))
        .and_then(|()| window.set_size(PhysicalSize::new(place.width, place.height)))
        .and_then(|()| window.set_position(PhysicalPosition::new(place.x, place.y)));
    if let Err(e) = placed {
        let _ = window.destroy();
        return Err(refused(e));
    }

    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(VISIBLE_FOR).await;
        // Déjà remplacée par une autre demande : `destroy` ne fait rien.
        let _ = window.destroy();
    });
    Ok(())
}

/// Retire les anneaux affichés.
fn clear(app: &AppHandle) {
    for (label, window) in app.webview_windows() {
        if label.starts_with(LABEL_PREFIX) {
            let _ = window.destroy();
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const fn rect(left: i32, top: i32, right: i32, bottom: i32) -> ScreenRect {
        ScreenRect {
            left,
            top,
            right,
            bottom,
        }
    }

    /// Anneau rendu à l'écran, en pixels physiques.
    fn on_screen(l: &Layout, scale: f64) -> ScreenRect {
        let (x, y, w, h) = l.ring;
        let px = |v: f64| (v * scale).round() as i32;
        rect(l.x + px(x), l.y + px(y), l.x + px(x + w), l.y + px(y + h))
    }

    #[test]
    fn l_anneau_entoure_l_element_a_toutes_les_echelles() {
        for scale in [1.0, 1.25, 1.5, 2.0] {
            let screen = Screen {
                area: rect(0, 0, 2560, 1440),
                scale,
            };
            let l = layout(rect(600, 400, 700, 430), screen);
            let pad = (PADDING * scale).round() as i32;
            assert_eq!(
                on_screen(&l, scale),
                rect(600 - pad, 400 - pad, 700 + pad, 430 + pad),
                "échelle {scale}"
            );
            assert!(!l.note_above);
            assert_eq!(l.width, (MIN_WIDTH * scale).round() as u32);
        }
    }

    #[test]
    fn la_phrase_passe_au_dessus_en_bas_de_l_ecran() {
        let screen = Screen {
            area: rect(0, 0, 1920, 1080),
            scale: 1.0,
        };
        let l = layout(rect(10, 1040, 50, 1076), screen);
        assert!(l.note_above);
        assert!(l.y + l.height as i32 <= 1080);
        assert_eq!(l.x, 0); // collé au bord, jamais dehors
        assert_eq!(on_screen(&l, 1.0).left, 2);
    }

    #[test]
    fn second_ecran_a_gauche_et_element_plus_grand_que_l_ecran() {
        // Second écran à gauche du principal : coordonnées négatives, 150 %.
        let screen = Screen {
            area: rect(-2880, 0, 0, 1620),
            scale: 1.5,
        };
        let l = layout(rect(-60, 100, -10, 140), screen);
        assert!(l.x >= -2880 && l.x + l.width as i32 <= 0);
        assert_eq!(on_screen(&l, 1.5), rect(-72, 88, 0, 152));

        let l = layout(rect(-4000, -50, 500, 3000), screen);
        assert_eq!(
            (l.x, l.y, l.width, l.height),
            (-2880, 0, 2880, 1620),
            "l'anneau suit le bord de l'écran"
        );
    }
}
