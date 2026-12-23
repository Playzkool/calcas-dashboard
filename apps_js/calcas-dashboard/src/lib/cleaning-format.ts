import type { CleaningProgress, CleaningProgressStatus } from "../types";

// Palette équipe Ménage (maquettes 01 / 04 / 07).
export const COLOR_MENAGE = "#1976d2";
export const COLOR_LESSIVE = "#00838f";
export const COLOR_REALISE = "#2e7d32";
export const COLOR_WARN = "#d97706";
export const COLOR_ERROR = "#d32f2f";

/** Nombre affiché à la française : virgule décimale, sans zéro inutile (3,5 / 8). */
export function formatNumberFr(value: number): string {
    if (!Number.isFinite(value)) return "0";
    const rounded = Math.round(value * 100) / 100;
    return String(rounded).replace(".", ",");
}

/** "2026-12-21" -> "21/12/2026". */
export function formatDateFr(iso: string): string {
    const parts = iso.split("-");
    if (parts.length !== 3) return iso;
    const [year, month, day] = parts;
    return `${day}/${month}/${year}`;
}

export const PROGRESS_STATUS_LABELS: Record<CleaningProgressStatus, string> = {
    termine: "Terminés",
    planifie: "Planifiés",
    non_planifie: "Créneaux non planifiés",
};

export const PROGRESS_STATUS_STYLES: Record<
    CleaningProgressStatus,
    { bg: string; color: string }
> = {
    termine: { bg: COLOR_REALISE, color: "#ffffff" },
    planifie: { bg: "#e8f5e9", color: "#2e7d32" },
    non_planifie: { bg: "#fff3e0", color: "#b45309" },
};

/**
 * Couleur de la barre « planifiés » :
 * - vert quand tout est couvert (réalisé + planifié >= attendu),
 * - orange à mi-chemin (>= 50 % couvert),
 * - rouge en dessous de 50 %.
 */
export function plannedBarColor(progress: CleaningProgress): string {
    if (progress.attendu <= 0) return COLOR_REALISE;
    const covered = (progress.realise + progress.planifie) / progress.attendu;
    if (covered >= 1) return COLOR_REALISE;
    if (covered >= 0.5) return COLOR_WARN;
    return COLOR_ERROR;
}
