import { expect, test } from "@playwright/test";
import { MENAGE_USER, PARENT_USER, apiLogin, login } from "./helpers";

/**
 * Scénario (h) : sécurité.
 * - un utilisateur hors `menage_team` (représentant légal) est refusé sur
 *   /api/cleaning/* ;
 * - un utilisateur anonyme est refusé ;
 * - un membre de `menage_team` n'a pas accès à /admin/ (pas is_staff).
 */
test.describe("Sécurité du module Ménage", () => {
    test("un représentant légal n'accède pas à l'API Ménage", async ({ request }) => {
        await apiLogin(request, PARENT_USER);

        for (const url of [
            "http://127.0.0.1:8000/api/cleaning/slots/",
            "http://127.0.0.1:8000/api/cleaning/families/",
            "http://127.0.0.1:8000/api/cleaning/campaigns/",
            "http://127.0.0.1:8000/api/cleaning/types/",
        ]) {
            const res = await request.get(url);
            expect(res.status(), `GET ${url}`).toBe(403);
        }

        // Un write est également refusé.
        const post = await request.post("http://127.0.0.1:8000/api/cleaning/assignments/", {
            data: { slot: 1, family: 1 },
        });
        expect(post.status()).toBe(403);
    });

    test("un utilisateur anonyme n'accède pas à l'API Ménage", async ({ request }) => {
        const res = await request.get("http://127.0.0.1:8000/api/cleaning/slots/");
        expect([401, 403]).toContain(res.status());
    });

    test("l'équipe Ménage n'a pas accès à l'admin Django", async ({ page }) => {
        await login(page, MENAGE_USER);
        const res = await page.request.get("http://127.0.0.1:8000/admin/", {
            maxRedirects: 0,
        });
        // Redirection vers la page de login admin (donc pas d'accès).
        expect([301, 302, 403]).toContain(res.status());

        const me = await page.request.get("http://127.0.0.1:8000/api/me/");
        expect(me.status()).toBe(200);
    });
});
