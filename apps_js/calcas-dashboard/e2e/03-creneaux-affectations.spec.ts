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
 * d'affectation ménage (solo / binôme / créneau complet / retrait)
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

    test("(d) affectation ménage : solo, binôme, complet, retrait", async ({ page }) => {
        await createSlotViaUi(page, DATE_BINOME, "Ménage");
        await openSlot(page, 22);
        // Le statut dépend de la date (date passée => « Réalisé »).
        const statutAttendu =
            DATE_BINOME < new Date().toISOString().slice(0, 10) ? "Réalisé" : "Affecté";

        // Famille A seule → part 1.
        await pickFamily(page, "Dupont");
        await expect(detailDrawer(page)).toContainText("Dupont");
        await expect(detailDrawer(page)).toContainText("Part : 1");
        await expect(detailDrawer(page)).toContainText(statutAttendu);

        // Ajout de la famille B → binôme 0,5 + 0,5.
        await pickFamily(page, "Martin");
        await expect(detailDrawer(page)).toContainText("Martin");
        await expect(detailDrawer(page).getByText("Part : 0,5")).toHaveCount(2);

        // Le chip de la grille signale le binôme.
        await expect(dayChips(page, 22)).toContainText("(binôme)");

        // Créneau complet : le sélecteur de famille disparaît (plus de 3ᵉ famille possible).
        await expect(
            detailDrawer(page).getByText(
                "Créneau complet : aucune autre famille ne peut être ajoutée.",
            ),
        ).toBeVisible();
        await expect(detailDrawer(page).getByLabel("Famille")).toHaveCount(0);

        // Retrait de la famille B → la famille A restante récupère toute la part (1).
        const ligneMartin = detailDrawer(page)
            .locator(".MuiListItem-root")
            .filter({ hasText: "Martin" });
        await ligneMartin.getByRole("button", { name: "Retirer" }).click();
        await expect(detailDrawer(page)).not.toContainText("Martin");
        await expect(detailDrawer(page)).toContainText("Dupont");
        await expect(detailDrawer(page)).toContainText("Part : 1");
        await expect(detailDrawer(page)).not.toContainText("Part : 0,5");
        // Le sélecteur réapparaît : le créneau est redevenu un solo.
        await expect(detailDrawer(page).getByLabel("Famille")).toBeVisible();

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

        // Lessive déjà affectée : le sélecteur de famille disparaît.
        await expect(
            detailDrawer(page).getByText(
                "Créneau complet : aucune autre famille ne peut être ajoutée.",
            ),
        ).toBeVisible();
        await expect(detailDrawer(page).getByLabel("Famille")).toHaveCount(0);
    });
});
