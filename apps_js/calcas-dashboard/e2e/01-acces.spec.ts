import { expect, test } from "@playwright/test";
import { MENAGE_USER, apiGet, login } from "./helpers";

/**
 * Scénario (a) : l'équipe Ménage arrive bien sur l'écran Calendrier et n'a
 * pas accès aux écrans d'inscription.
 */
test.describe("Accès de l'équipe Ménage", () => {
    test("la connexion menage_e2e mène à l'écran Calendrier", async ({ page }) => {
        await login(page, MENAGE_USER);

        await expect(
            page.getByRole("heading", { name: "Calendrier des créneaux de ménage" }),
        ).toBeVisible();
        // Apostrophe typographique dans le texte de l'app.
        await expect(page.getByText(/Planning de l/)).toBeVisible();

        // Item de sidebar 'Calendrier' visible (sidebar permanente).
        await expect(
            page.getByText("Calendrier", { exact: true }).filter({ visible: true }),
        ).toBeVisible();

        // Aucun accès aux menus inscriptions.
        await expect(page.getByText("Inscription", { exact: true })).toHaveCount(0);
        await expect(page.getByText("Inscriptions", { exact: true })).toHaveCount(0);
        await expect(page.getByText("Représentants légaux", { exact: true })).toHaveCount(0);

        // Le rôle serveur est bien « menage_team ».
        const me = await apiGet(page, "/api/me/");
        expect(me.status).toBe(200);
        expect((me.body as { role: string }).role).toBe("menage_team");
    });
});
