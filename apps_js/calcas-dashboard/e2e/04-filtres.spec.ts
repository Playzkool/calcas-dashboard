import { expect, test } from "@playwright/test";
import {
    MENAGE_USER,
    apiDelete,
    apiGet,
    apiPost,
    apiSlotsOfMonth,
    filterBar,
    gridChipCount,
    login,
} from "./helpers";

/**
 * Scénario (f) : cohérence des filtres type / état / famille.
 * Les filtres sont appliqués côté React sur les créneaux du mois affiché ;
 * on compare donc le nombre de chips visibles à la vérité API.
 */
const MOIS = "2026-12";

test.describe("Filtres du calendrier", () => {
    test("type, état et famille donnent des résultats cohérents", async ({ page }) => {
        await login(page, MENAGE_USER);

        const slots = await apiSlotsOfMonth(page, MOIS);
        expect(slots.length).toBeGreaterThan(0);

        const menage = slots.filter((s) => s.slot_type.code === "menage");
        const lessive = slots.filter((s) => s.slot_type.code === "lessive");
        const aAffecter = slots.filter((s) => s.status === "a_affecter");
        const affecte = slots.filter((s) => s.status === "affecte");

        const barre = filterBar(page);
        const choisir = async (libelle: string, option: string) => {
            await barre.getByRole("combobox", { name: libelle }).click();
            await page.getByRole("option", { name: option, exact: true }).click();
        };

        // ── Filtre Type = Ménage ─────────────────────────────────────────────
        await choisir("Type", "Ménage");
        await expect.poll(() => gridChipCount(page)).toBe(menage.length);

        // ── Filtre Type = Lessive ────────────────────────────────────────────
        await choisir("Type", "Lessive");
        await expect.poll(() => gridChipCount(page)).toBe(lessive.length);

        // ── Filtre Type = Tous ───────────────────────────────────────────────
        await choisir("Type", "Tous");
        await expect.poll(() => gridChipCount(page)).toBe(slots.length);

        // ── Filtre État = À affecter ─────────────────────────────────────────
        await choisir("État", "À affecter");
        await expect.poll(() => gridChipCount(page)).toBe(aAffecter.length);

        // ── Filtre État = Affecté ────────────────────────────────────────────
        await choisir("État", "Affecté");
        await expect.poll(() => gridChipCount(page)).toBe(affecte.length);

        // ── Filtre État = Tous ───────────────────────────────────────────────
        await choisir("État", "Tous");
        await expect.poll(() => gridChipCount(page)).toBe(slots.length);

        // ── Filtre Famille ───────────────────────────────────────────────────
        // « Bernard » n'est affectée nulle part : on l'affecte via l'API à un
        // seul créneau, on recharge le front, puis on filtre sur cette famille.
        const familles = (await apiGet(page, "/api/cleaning/families/")).body as {
            id: number;
            name: string;
        }[];
        const bernard = familles.find((f) => f.name === "Bernard");
        expect(bernard).toBeDefined();

        const cible = slots.find(
            (s) => s.slot_type.code === "menage" && s.status === "a_affecter",
        );
        expect(cible).toBeDefined();
        const res = await apiPost(page, "/api/cleaning/assignments/", {
            slot: cible!.id,
            family: bernard!.id,
        });
        expect(res.status).toBe(201);

        await page.reload();
        await expect(page.getByRole("button", { name: "Déconnexion" })).toBeVisible();

        await choisir("Famille", "Bernard");

        // Seuls les créneaux affectés à Bernard restent visibles.
        const attendu = (
            await apiSlotsOfMonth(page, MOIS)
        ).filter((s) => s.assignments.some((a) => a.family.name === "Bernard")).length;
        expect(attendu).toBe(1);
        await expect.poll(() => gridChipCount(page)).toBe(attendu);

        // Nettoyage : on rend le créneau à affecter.
        const refreshed = await apiSlotsOfMonth(page, MOIS);
        const slot = refreshed.find((s) => s.id === cible!.id)!;
        expect(slot.assignments.length).toBe(1);
        const del = await apiDelete(
            page,
            `/api/cleaning/assignments/${slot.assignments[0].id}/`,
        );
        expect(del).toBe(204);
    });
});
