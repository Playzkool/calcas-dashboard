import { expect, test } from "@playwright/test";
import {
    DATE_BINOME,
    DATE_LESSIVE,
    DATE_MANUEL,
    MENAGE_USER,
    createSlotViaUi,
    dayChips,
    detailDrawer,
    login,
    openSlot,
    pickFamily,
} from "./helpers";

/**
 * Scénarios (c), (d), (e) : création manuelle d'un créneau, règles
 * d'affectation ménage (solo / binôme / refus d'une 3ᵉ famille / retrait)
 * et règles lessive (une seule famille).
 */
test.describe("Créneaux et affectations", () => {
    test.beforeEach(async ({ page }) => {
        await login(page, MENAGE_USER);
    });

    test("(c) création manuelle d'un créneau puis suppression", async ({ page }) => {
        await createSlotViaUi(page, DATE_MANUEL, "Ménage");

        // Le créneau est visible dans la grille du mois.
        await expect(dayChips(page, 21)).toHaveCount(1);

        // Ouverture du panneau de détail.
        await openSlot(page, 21);
        await expect(detailDrawer(page)).toContainText("21/12/2026");
        await expect(detailDrawer(page)).toContainText("Ménage");
        await expect(detailDrawer(page)).toContainText("À affecter");

        // Suppression avec confirmation.
        await detailDrawer(page).getByRole("button", { name: "Supprimer le créneau" }).click();
        const dialog = page.getByRole("dialog");
        await expect(dialog).toContainText("Supprimer le créneau ?");
        await dialog.getByRole("button", { name: "Supprimer", exact: true }).click();
        await expect(page.getByText("Créneau supprimé.")).toBeVisible();

        await expect(dayChips(page, 21)).toHaveCount(0);
    });

    test("(d) affectation ménage : solo, binôme, refus, retrait", async ({ page }) => {
        await createSlotViaUi(page, DATE_BINOME, "Ménage");
        await openSlot(page, 22);

        // Famille A seule → part 1.
        await pickFamily(page, "Dupont");
        await expect(detailDrawer(page)).toContainText("Dupont");
        await expect(detailDrawer(page)).toContainText("Part : 1");
        await expect(detailDrawer(page)).toContainText("Affecté");

        // Ajout de la famille B → binôme 0,5 + 0,5.
        await pickFamily(page, "Martin");
        await expect(detailDrawer(page)).toContainText("Martin");
        await expect(detailDrawer(page).getByText("Part : 0,5")).toHaveCount(2);

        // Le chip de la grille signale le binôme.
        await expect(dayChips(page, 22)).toContainText("(binôme)");

        // Tentative d'une 3ᵉ famille → refus (créneau complet).
        await pickFamily(page, "Bernard");
        await expect(page.getByText("Créneau déjà complet (binôme)")).toBeVisible();

        // Retrait de la famille B → la famille A reste à 0,5 (pas de retour à 1).
        const ligneMartin = detailDrawer(page)
            .locator(".MuiListItem-root")
            .filter({ hasText: "Martin" });
        await ligneMartin.getByRole("button", { name: "Retirer" }).click();
        await expect(detailDrawer(page)).not.toContainText("Martin");
        await expect(detailDrawer(page)).toContainText("Dupont");
        await expect(detailDrawer(page)).toContainText("Part : 0,5");
        await expect(detailDrawer(page)).not.toContainText("Part : 1");

        // Désaffectation de la famille A → le créneau redevient « À affecter ».
        const ligneDupont = detailDrawer(page)
            .locator(".MuiListItem-root")
            .filter({ hasText: "Dupont" });
        await ligneDupont.getByRole("button", { name: "Retirer" }).click();
        await expect(detailDrawer(page)).toContainText("Aucune famille affectée pour le moment.");
        await expect(detailDrawer(page)).toContainText("À affecter");
    });

    test("(e) lessive : une seule famille acceptée", async ({ page }) => {
        await createSlotViaUi(page, DATE_LESSIVE, "Lessive");
        await openSlot(page, 25);
        await expect(detailDrawer(page)).toContainText("Lessive");

        await pickFamily(page, "Dupont");
        await expect(detailDrawer(page)).toContainText("Dupont");
        await expect(detailDrawer(page)).toContainText("Part : 1");

        // Une 2ᵉ famille est refusée sur un créneau lessive.
        await pickFamily(page, "Bernard");
        await expect(page.getByText("Lessive déjà affectée")).toBeVisible();
    });
});
