import { expect, test } from "@playwright/test";
import { MENAGE_USER, ODS_PATH, apiGet, login } from "./helpers";

/**
 * Scénario (b) : import du vrai fichier jours-26-27.ods.
 * 140 dates → 140 créneaux ménage + 71 créneaux lessive = 211.
 * Le ré-import doit être idempotent (0 créé, rien supprimé).
 */
test.describe("Import du fichier .ods", () => {
    test("importe 140 ménage + 71 lessive, puis 0 au ré-import", async ({ page }) => {
        await login(page, MENAGE_USER);

        const importer = async () => {
            const chooser = page.waitForEvent("filechooser");
            await page.getByRole("button", { name: "Importer un .ods" }).click();
            await (await chooser).setFiles(ODS_PATH);
        };

        // ── Premier import ────────────────────────────────────────────────────
        await importer();

        const rapport = page.getByText(/Import terminé/).first();
        await expect(rapport).toBeVisible();
        await expect(rapport).toContainText("140 ménage(s)");
        await expect(rapport).toContainText("71 lessive(s)");
        await expect(rapport).toContainText("campagne 2026-2027");

        // Comptage réel via l'API (source de vérité).
        const apres = await apiGet(page, "/api/cleaning/slots/");
        expect(apres.status).toBe(200);
        const slots = apres.body as {
            id: number;
            date: string;
            slot_type: { code: string };
        }[];
        expect(slots.length).toBe(211);
        expect(slots.filter((s) => s.slot_type.code === "menage").length).toBe(140);
        expect(slots.filter((s) => s.slot_type.code === "lessive").length).toBe(71);

        // Le rapport disparaît (Snackbar auto-hide) avant le ré-import.
        await expect(page.getByText(/Import terminé/).first()).toBeHidden({
            timeout: 20_000,
        });

        // ── Ré-import : idempotence ──────────────────────────────────────────
        await importer();
        const rapport2 = page.getByText(/Import terminé/).first();
        await expect(rapport2).toBeVisible();
        await expect(rapport2).toContainText("0 ménage(s)");
        await expect(rapport2).toContainText("0 lessive(s)");
        await expect(rapport2).toContainText("211 ignoré(s)");

        // Rien n'a été supprimé.
        const final = await apiGet(page, "/api/cleaning/slots/");
        expect((final.body as unknown[]).length).toBe(211);
    });
});
