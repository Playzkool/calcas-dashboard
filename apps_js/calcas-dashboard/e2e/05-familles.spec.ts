import { expect, test } from "@playwright/test";
import { MENAGE_USER, apiGet, filterBar, login } from "./helpers";

/**
 * Scénario (g) : création automatique des familles.
 * - l'élève à 2 représentants légaux → une famille de 2 membres ;
 * - l'élève à 1 représentant légal → famille monoparentale (déduite).
 * Le nom de la famille = nom de famille du premier enfant.
 */
test.describe("Familles créées automatiquement", () => {
    test("les familles des élèves à 2 et à 1 parent existent avec le bon nom", async ({
        page,
    }) => {
        await login(page, MENAGE_USER);

        const familles = (await apiGet(page, "/api/cleaning/families/")).body as {
            id: number;
            name: string;
            is_single_parent: boolean;
            members: { id: number; firstname: string; lastname: string }[];
        }[];
        expect(Array.isArray(familles)).toBe(true);

        const dupont = familles.find((f) => f.name === "Dupont");
        expect(dupont, "famille de l'élève à 2 parents").toBeDefined();
        expect(dupont!.members.length).toBe(2);
        expect(dupont!.is_single_parent).toBe(false);

        const martin = familles.find((f) => f.name === "Martin");
        expect(martin, "famille de l'élève à 1 parent").toBeDefined();
        expect(martin!.members.length).toBe(1);
        expect(martin!.is_single_parent).toBe(true);

        // Les familles sont proposées dans le sélecteur « Famille ».
        await filterBar(page).getByRole("combobox", { name: "Famille" }).click();
        await expect(page.getByRole("option", { name: "Dupont", exact: true })).toBeVisible();
        await expect(page.getByRole("option", { name: "Martin", exact: true })).toBeVisible();
        await expect(page.getByRole("option", { name: "Bernard", exact: true })).toBeVisible();
    });
});
