import { expect, type APIRequestContext, type Page } from "@playwright/test";

/** Jours d'ouverture de la campagne (hors import) — dates dédiées aux tests. */
export const DATE_MANUEL = "2026-12-21"; // lundi
export const DATE_BINOME = "2026-12-22"; // mardi
export const DATE_LESSIVE = "2026-12-25"; // vendredi

export const MENAGE_USER = { username: "menage_e2e", password: "e2e-menage-2026" };
export const PARENT_USER = { username: "parent_e2e", password: "e2e-parent-2026" };

/** Base API (surchargée par playwright.config.ts si les ports par défaut sont pris). */
export const API_BASE = process.env.E2E_API_URL ?? "http://127.0.0.1:8000";

const REPO_ROOT = new URL("../../../", import.meta.url).pathname;

export const ODS_PATH =
    process.env.E2E_ODS_PATH ?? `${REPO_ROOT}tests/fixtures/jours-26-27.ods`;

export interface SlotApi {
    id: number;
    date: string;
    status: string;
    slot_type: { code: string };
    assignments: { id: number; family: { id: number; name: string } }[];
}

/** Connexion via l'écran de login de l'app React. */
export async function login(page: Page, user: { username: string; password: string }) {
    await page.goto("/");
    await page.getByLabel("Identifiant").fill(user.username);
    await page.getByLabel("Mot de passe").fill(user.password);
    await page.getByRole("button", { name: "Se connecter" }).click();
    // On attend la session établie (bandeau « Déconnexion »), pas seulement la
    // disparition du formulaire : sinon la requête API part avant le login.
    await expect(page.getByRole("button", { name: "Déconnexion" })).toBeVisible({
        timeout: 20_000,
    });
}

/** Barre de filtres (elle contient les sélecteurs Campagne / Type / État / Famille). */
export function filterBar(page: Page) {
    return page
        .locator("div.MuiPaper-root")
        .filter({ has: page.getByText("Campagne", { exact: true }) })
        .first();
}

/** Grille mensuelle du calendrier (celle qui contient les en-têtes Lun..Dim). */
export function calendarGrid(page: Page) {
    return page.locator("div.MuiPaper-root").filter({ hasText: "Lun" }).first();
}

/** Cellule d'un jour dans la grille. */
export function dayCell(page: Page, day: number) {
    return page
        .locator(".MuiTypography-caption")
        .filter({ hasText: new RegExp(`^${day}$`) })
        .locator("xpath=..");
}

/** Chips (créneaux) d'un jour donné. */
export function dayChips(page: Page, day: number) {
    return dayCell(page, day).locator(".MuiChip-root");
}

/** Nombre total de chips affichés dans la grille. */
export function gridChipCount(page: Page) {
    return calendarGrid(page).locator(".MuiChip-root").count();
}

/** Panneau latéral « Détail du créneau ». */
export function detailDrawer(page: Page) {
    return page.locator(".MuiDrawer-paper").filter({ hasText: "Détail du créneau" });
}

/** Récupère le CSRF token du cookie (nécessaire aux appels API en POST). */
export async function csrfToken(page: Page): Promise<string> {
    const cookies = await page.context().cookies();
    return cookies.find((c) => c.name === "csrftoken")?.value ?? "";
}

/** Appel API authentifié via le contexte navigateur (partage la session). */
export async function apiGet(page: Page, url: string) {
    const res = await page.request.get(url);
    return { status: res.status(), body: (await res.json()) as unknown };
}

export async function apiPost(page: Page, url: string, data: unknown) {
    const res = await page.request.post(url, {
        data: data as Record<string, unknown>,
        headers: { "X-CSRFToken": await csrfToken(page) },
    });
    return { status: res.status(), body: (await res.json()) as unknown };
}

export async function apiDelete(page: Page, url: string) {
    const res = await page.request.delete(url, {
        headers: { "X-CSRFToken": await csrfToken(page) },
    });
    return res.status();
}

/** Créneaux d'un mois (vérité API). */
export async function apiSlotsOfMonth(page: Page, month: string): Promise<SlotApi[]> {
    const { status, body } = await apiGet(page, `/api/cleaning/slots/?month=${month}`);
    expect(status).toBe(200);
    return body as SlotApi[];
}

/** Connexion API directe (fixture `request`, sans navigateur). */
export async function apiLogin(
    request: APIRequestContext,
    user: { username: string; password: string },
) {
    const res = await request.post(`${API_BASE}/api/login/`, {
        data: { username: user.username, password: user.password },
    });
    expect(res.status()).toBe(200);
}

/** Sélectionne une option d'un Select MUI. */
export async function selectOption(page: Page, label: string, option: string) {
    await page.getByLabel(label, { exact: true }).click();
    await page.getByRole("option", { name: option, exact: true }).click();
}

/** Choisit une famille dans l'Autocomplete du panneau de détail. */
export async function pickFamily(page: Page, familyName: string) {
    const drawer = detailDrawer(page);
    const input = drawer.getByLabel("Famille");
    await input.click();
    await input.fill(familyName);
    await page.getByRole("option", { name: familyName, exact: true }).click();
    await drawer.getByRole("button", { name: "Affecter" }).click();
}

/** Ouvre le panneau de détail d'un créneau (clic sur le chip du jour). */
export async function openSlot(page: Page, day: number, chipIndex = 0) {
    await dayChips(page, day).nth(chipIndex).click();
    await expect(detailDrawer(page)).toBeVisible();
}

/** Crée un créneau via le dialogue « Nouveau créneau » de l'app. */
export async function createSlotViaUi(
    page: Page,
    date: string,
    type: "Ménage" | "Lessive" = "Ménage",
) {
    await page.getByRole("button", { name: "Nouveau créneau" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Date").fill(date);
    if (type === "Lessive") {
        await dialog.getByRole("combobox", { name: "Type" }).click();
        await page.getByRole("option", { name: "Lessive", exact: true }).click();
    }
    await dialog.getByRole("button", { name: "Créer" }).click();
    await expect(page.getByText("Créneau créé.").first()).toBeVisible();
}
