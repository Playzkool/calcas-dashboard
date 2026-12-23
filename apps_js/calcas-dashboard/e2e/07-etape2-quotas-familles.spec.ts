import { expect, test, type Page } from "@playwright/test";
import { API_BASE, MENAGE_USER, PARENT_USER, apiGet, apiLogin, login } from "./helpers";

/**
 * Étape 2 du module Ménage (F3 + F4 + F5) : tableau de bord, familles et
 * avancement, détail d'une famille (override de quota), quotas globaux.
 *
 * Spec stateful : elle s'exécute après 01→06 et remet systématiquement les
 * quotas modifiés dans leur état par défaut (8 / 4, aucun override).
 */

interface FamilyApi {
    id: number;
    name: string;
    is_single_parent: boolean;
    parents: string[];
    pupils: string[];
    quota_menage: number;
    quota_lessive: number;
    quota_menage_override: number | null;
    quota_lessive_override: number | null;
    progress: {
        menage: { realise: number; planifie: number; attendu: number; status: string };
        lessive: { realise: number; planifie: number; attendu: number; status: string };
    };
}

interface DashboardApi {
    campaign: { id: number; name: string } | null;
    kpis: {
        total_slots: number;
        assigned_slots: number;
        unassigned_slots: number;
        active_families: number;
    };
    progress: {
        menage: { total: number; assigned: number; unassigned: number };
        lessive: { total: number; assigned: number; unassigned: number };
    };
    alerts: {
        unassigned_next_two_weeks: { menage: number; lessive: number };
        unassigned_slots: { id: number; date: string }[];
    };
}

interface SettingsApi {
    quota_menage: number;
    quota_lessive: number;
}

const visibleSidebar = (page: Page) => page.locator(".MuiDrawer-paper").filter({ visible: true });

async function nav(page: Page, label: string) {
    await visibleSidebar(page).getByText(label, { exact: true }).click();
}

function parentLabel(family: FamilyApi): string {
    return family.parents.length > 0 ? family.parents.join(", ") : family.name;
}

function expectedOrder(families: FamilyApi[], sortKey: "parents" | "menage" | "lessive"): string[] {
    const list = [...families];
    if (sortKey === "parents") {
        list.sort((a, b) =>
            parentLabel(a).localeCompare(parentLabel(b), "fr", { sensitivity: "base" }),
        );
    } else {
        const ratio = (f: FamilyApi) => {
            const p = f.progress[sortKey];
            if (p.attendu <= 0) return 1;
            return (p.realise + p.planifie) / p.attendu;
        };
        list.sort((a, b) => {
            const diff = ratio(a) - ratio(b);
            if (Math.abs(diff) > 1e-9) return diff;
            return parentLabel(a).localeCompare(parentLabel(b), "fr", { sensitivity: "base" });
        });
    }
    return list.map((f) => f.name);
}

function rowForFamily(page: Page, family: FamilyApi) {
    return page
        .locator("tbody tr")
        .filter({ hasText: family.parents[0] ?? family.name })
        .first();
}

/**
 * Déclenche le clic DOM directement sur un bouton déjà visible.
 * Le contrôle d'actionnabilité « stable » de Playwright s'est montré
 * intermittent sur l'écran Détail (timeouts de 15 s sans changement visuel).
 */
async function domClick(locator: ReturnType<Page["locator"]>) {
    await expect(locator).toBeVisible();
    await locator.evaluate((el) => (el as HTMLElement).click());
}

async function rowParentCells(page: Page): Promise<string[]> {
    const rows = page.locator("tbody tr");
    const count = await rows.count();
    const cells: string[] = [];
    for (let i = 0; i < count; i += 1) {
        cells.push(await rows.nth(i).locator("td").first().innerText());
    }
    return cells;
}

async function expectRowsOrder(page: Page, labels: string[]) {
    await expect
        .poll(async () => {
            const cells = await rowParentCells(page);
            return cells.map((cell, idx) =>
                idx < labels.length && cell.replace(/\s+/g, " ").includes(labels[idx]),
            );
        })
        .toEqual(labels.map(() => true));
}

test.describe("Étape 2 — Tableau de bord, familles, détail et quotas", () => {
    test("la sidebar menage_team expose les nouveaux écrans de l'étape 2", async ({ page }) => {
        await login(page, MENAGE_USER);

        const sidebar = visibleSidebar(page);
        for (const label of ["Tableau de bord", "Calendrier", "Familles", "Quotas"]) {
            await expect(sidebar.getByText(label, { exact: true })).toBeVisible();
        }
        await expect(sidebar.getByText("Inscriptions", { exact: true })).toHaveCount(0);
    });

    test("tableau de bord : KPI et alertes conformes à l'API", async ({ page }) => {
        await login(page, MENAGE_USER);
        await nav(page, "Tableau de bord");

        await expect(page.getByRole("heading", { name: "Tableau de bord — Ménage" })).toBeVisible();

        const dashRes = await apiGet(page, "/api/cleaning/dashboard/");
        expect(dashRes.status).toBe(200);
        const dash = dashRes.body as DashboardApi;
        expect(dash.campaign?.name).toBe("2026-2027");

        // Les compteurs API sont cohérents entre eux.
        expect(dash.kpis.assigned_slots + dash.kpis.unassigned_slots).toBe(dash.kpis.total_slots);
        expect(dash.progress.menage.total + dash.progress.lessive.total).toBe(dash.kpis.total_slots);
        expect(dash.kpis.active_families).toBe(3);

        // Cartes KPI.
        const card = (label: string) =>
            page.locator(".MuiPaper-root").filter({ hasText: label }).first();

        await expect(card("Créneaux de la campagne")).toContainText(
            String(dash.kpis.total_slots),
        );
        await expect(card("Créneaux de la campagne")).toContainText(
            `${dash.progress.menage.total} ménage · ${dash.progress.lessive.total} lessive`,
        );
        await expect(card("Déjà répartis")).toContainText(String(dash.kpis.assigned_slots));
        await expect(card("Non répartis")).toContainText(String(dash.kpis.unassigned_slots));
        await expect(card("Familles actives")).toContainText(String(dash.kpis.active_families));

        // Progression par type.
        const progression = page
            .locator(".MuiPaper-root")
            .filter({ hasText: "Progression par type de créneau" })
            .first();
        await expect(progression).toContainText(
            `${dash.progress.menage.assigned} / ${dash.progress.menage.total} répartis`,
        );
        await expect(progression).toContainText(
            `${dash.progress.lessive.assigned} / ${dash.progress.lessive.total} répartis`,
        );

        // Alertes 2 prochaines semaines.
        await expect(
            page.getByRole("heading", {
                name: "Créneaux non planifiés dans les 2 prochaines semaines",
            }),
        ).toBeVisible();
        await expect(
            page.getByText(`Ménage : ${dash.alerts.unassigned_next_two_weeks.menage}`, {
                exact: true,
            }),
        ).toBeVisible();
        await expect(
            page.getByText(`Lessive : ${dash.alerts.unassigned_next_two_weeks.lessive}`, {
                exact: true,
            }),
        ).toBeVisible();

        if (
            dash.alerts.unassigned_next_two_weeks.menage === 0 &&
            dash.alerts.unassigned_next_two_weeks.lessive === 0
        ) {
            await expect(
                page.getByText("Aucun créneau non planifié dans les 2 prochaines semaines."),
            ).toBeVisible();
        } else {
            for (const slot of dash.alerts.unassigned_slots.slice(0, 5)) {
                const [y, m, d] = slot.date.split("-");
                await expect(page.getByText(`${d}/${m}/${y}`).first()).toBeVisible();
            }
        }

        // Boutons d'accès rapide (dans le contenu principal).
        const main = page.getByRole("main");
        await expect(main.getByRole("button", { name: "Calendrier" })).toBeVisible();
        await expect(main.getByRole("button", { name: "Familles" })).toBeVisible();
    });

    test("familles : blocs ménage/lessive, tri et bouton Détail", async ({ page }) => {
        await login(page, MENAGE_USER);
        await nav(page, "Familles");

        await expect(
            page.getByRole("heading", { name: "Familles et avancement ménage" }),
        ).toBeVisible();

        const famRes = await apiGet(page, "/api/cleaning/families/");
        expect(famRes.status).toBe(200);
        const families = famRes.body as FamilyApi[];
        expect(families.length).toBe(3);

        // En-têtes de colonnes selon la spec §4.3.
        const headers = page.locator("thead th");
        await expect(headers.filter({ hasText: "Parents" })).toHaveCount(1);
        await expect(headers.filter({ hasText: "Ménage" })).toHaveCount(1);
        await expect(headers.filter({ hasText: "Lessive" })).toHaveCount(1);
        await expect(headers.filter({ hasText: "Actions" })).toHaveCount(1);

        const rows = page.locator("tbody tr");
        await expect(rows).toHaveCount(3);

        // Chaque ligne expose deux blocs d'avancement distincts (labels + compteurs).
        for (const family of families) {
            const row = rowForFamily(page, family);
            await expect(row).toBeVisible();
            await expect(row.getByText("Ménage", { exact: true })).toHaveCount(1);
            await expect(row.getByText("Lessive", { exact: true })).toHaveCount(1);
            for (const type of ["menage", "lessive"] as const) {
                const p = family.progress[type];
                const fmt = (v: number) => String(Math.round(v * 100) / 100).replace(".", ",");
                await expect(row).toContainText(
                    `${fmt(p.realise + p.planifie)} / ${fmt(p.attendu)}`,
                );
                await expect(row).toContainText(
                    `${fmt(p.realise)} réalisés · ${fmt(p.planifie)} planifiés`,
                );
            }
            await expect(row.getByRole("button", { name: "Détail" })).toBeVisible();
        }

        // Mention monoparentale sur la famille Martin (quota ÷ 2).
        const martinRow = rowForFamily(page, families.find((f) => f.name === "Martin")!);
        await expect(martinRow).toContainText("monoparentale (quota ÷ 2)");

        // Tri par défaut : Parents (A→Z), conforme au tri attendu.
        await expectRowsOrder(page, expectedOrder(families, "parents"));

        // Tri par couverture ménage.
        await page.getByRole("button", { name: "Ménage", exact: true }).click();
        await expectRowsOrder(page, expectedOrder(families, "menage"));

        // Tri par couverture lessive.
        await page.getByRole("button", { name: "Lessive", exact: true }).click();
        await expectRowsOrder(page, expectedOrder(families, "lessive"));

        // Retour au tri par parents.
        await page.getByRole("button", { name: "Parents (A→Z)" }).click();
        await expectRowsOrder(page, expectedOrder(families, "parents"));
    });

    test("détail famille : override de quota puis retour au défaut, persistant après rechargement", async ({
        page,
    }) => {
        await login(page, MENAGE_USER);

        const famRes = await apiGet(page, "/api/cleaning/families/");
        const families = famRes.body as FamilyApi[];
        const dupont = families.find((f) => f.name === "Dupont")!;
        expect(dupont).toBeDefined();
        expect(dupont.quota_menage).toBe(8);
        expect(dupont.quota_lessive).toBe(4);

        await nav(page, "Familles");
        await expect(
            page.getByRole("heading", { name: "Familles et avancement ménage" }),
        ).toBeVisible();
        await page
            .locator("tbody tr")
            .filter({ hasText: "Sophie Dupont" })
            .getByRole("button", { name: "Détail" })
            .click();

        await expect(page.getByRole("heading", { name: "Dupont", exact: true })).toBeVisible();
        await expect(page.getByText("Quotas de la famille")).toBeVisible();
        await expect(
            page.getByRole("heading", { name: "Créneaux de la famille" }),
        ).toBeVisible();

        const quotaMenage = page.getByLabel("Quota ménage");
        await expect(page.getByLabel("Quota lessive")).toHaveValue("");
        await expect(quotaMenage).toHaveValue("");
        await expect(page.getByText("Défaut effectif : 8")).toBeVisible();
        await expect(page.getByText("Défaut effectif : 4")).toBeVisible();

        // Override ménage = 6.
        await quotaMenage.fill("6");
        await domClick(page.getByRole("button", { name: "Enregistrer" }));
        await expect(page.getByText("Quotas de la famille enregistrés.")).toBeVisible();

        const afterSave = await apiGet(page, `/api/cleaning/families/${dupont.id}/`);
        expect(afterSave.status).toBe(200);
        const saved = afterSave.body as FamilyApi & { assignments: unknown[] };
        expect(saved.quota_menage_override).toBe(6);
        expect(saved.quota_lessive_override).toBeNull();
        expect(saved.quota_menage).toBe(6);
        expect(saved.progress.menage.attendu).toBe(6);

        // Rechargement complet : l'override doit persister.
        await page.reload();
        await expect(page.getByRole("button", { name: "Déconnexion" })).toBeVisible();
        await nav(page, "Familles");
        await page
            .locator("tbody tr")
            .filter({ hasText: "Sophie Dupont" })
            .getByRole("button", { name: "Détail" })
            .click();
        await expect(page.getByRole("heading", { name: "Dupont", exact: true })).toBeVisible();
        await expect(page.getByLabel("Quota ménage")).toHaveValue("6");
        await expect(page.getByLabel("Quota lessive")).toHaveValue("");
        await expect(page.getByText("Défaut effectif : 6")).toBeVisible();

        // Reset (override null).
        await domClick(page.getByRole("button", { name: "Revenir au quota par défaut" }));
        await expect(page.getByText("Quotas de la famille enregistrés.")).toBeVisible();
        await expect(page.getByLabel("Quota ménage")).toHaveValue("");

        const afterReset = await apiGet(page, `/api/cleaning/families/${dupont.id}/`);
        const reset = afterReset.body as FamilyApi;
        expect(reset.quota_menage_override).toBeNull();
        expect(reset.quota_lessive_override).toBeNull();
        expect(reset.quota_menage).toBe(8);
        expect(reset.progress.menage.attendu).toBe(8);

        // Persistance du reset après rechargement.
        await page.reload();
        await expect(page.getByRole("button", { name: "Déconnexion" })).toBeVisible();
        await nav(page, "Familles");
        await page
            .locator("tbody tr")
            .filter({ hasText: "Sophie Dupont" })
            .getByRole("button", { name: "Détail" })
            .click();
        await expect(page.getByRole("heading", { name: "Dupont", exact: true })).toBeVisible();
        await expect(page.getByLabel("Quota ménage")).toHaveValue("");
        await expect(page.getByLabel("Quota lessive")).toHaveValue("");
        await expect(page.getByText("Défaut effectif : 8")).toBeVisible();
        await expect(page.getByText("Défaut effectif : 4")).toBeVisible();
    });

    test("quotas globaux : sauvegarde, persistance et remise en état", async ({ page }) => {
        await login(page, MENAGE_USER);
        await nav(page, "Quotas");

        await expect(page.getByRole("heading", { name: "Quotas de créneaux" })).toBeVisible();

        const initial = await apiGet(page, "/api/cleaning/settings/");
        expect(initial.status).toBe(200);
        const before = initial.body as SettingsApi;
        expect(before.quota_menage).toBe(8);
        expect(before.quota_lessive).toBe(4);

        const champMenage = page.getByLabel("Quota ménage / an");
        const champLessive = page.getByLabel("Quota lessive / an");
        await expect(champMenage).toHaveValue("8");
        await expect(champLessive).toHaveValue("4");
        await expect(
            page.getByText("Valeur actuelle : 8 créneaux de ménage par an"),
        ).toBeVisible();

        // Modification du quota ménage → 10.
        await champMenage.fill("10");
        await page.getByRole("button", { name: "Enregistrer" }).click();
        await expect(page.getByText("Quotas globaux enregistrés.")).toBeVisible();

        const afterSave = await apiGet(page, "/api/cleaning/settings/");
        expect(afterSave.status).toBe(200);
        expect(afterSave.body as SettingsApi).toEqual({ quota_menage: 10, quota_lessive: 4 });

        // Persistance après rechargement.
        await page.reload();
        await expect(page.getByRole("button", { name: "Déconnexion" })).toBeVisible();
        await nav(page, "Quotas");
        await expect(page.getByRole("heading", { name: "Quotas de créneaux" })).toBeVisible();
        await expect(page.getByLabel("Quota ménage / an")).toHaveValue("10");
        await expect(page.getByLabel("Quota lessive / an")).toHaveValue("4");
        await expect(
            page.getByText("Valeur actuelle : 10 créneaux de ménage par an"),
        ).toBeVisible();

        // Remise en état : quota ménage → 8.
        await page.getByLabel("Quota ménage / an").fill("8");
        await page.getByRole("button", { name: "Enregistrer" }).click();
        await expect(page.getByText("Quotas globaux enregistrés.")).toBeVisible();

        const restored = await apiGet(page, "/api/cleaning/settings/");
        expect(restored.body as SettingsApi).toEqual({ quota_menage: 8, quota_lessive: 4 });

        await page.reload();
        await expect(page.getByRole("button", { name: "Déconnexion" })).toBeVisible();
        await nav(page, "Quotas");
        await expect(page.getByRole("heading", { name: "Quotas de créneaux" })).toBeVisible();
        await expect(page.getByLabel("Quota ménage / an")).toHaveValue("8");
        await expect(
            page.getByText("Valeur actuelle : 8 créneaux de ménage par an"),
        ).toBeVisible();
    });

    test("droits : un représentant légal reçoit 403 sur les endpoints étape 2", async ({
        page,
        request,
    }) => {
        // Récupère l'id d'une famille avec un compte autorisé (contexte page).
        await login(page, MENAGE_USER);
        const famRes = await apiGet(page, "/api/cleaning/families/");
        expect(famRes.status).toBe(200);
        const familyId = (famRes.body as FamilyApi[]).find((f) => f.name === "Dupont")!.id;

        // Contexte API séparé, connecté en représentant légal.
        await apiLogin(request, PARENT_USER);
        for (const url of [
            `${API_BASE}/api/cleaning/dashboard/`,
            `${API_BASE}/api/cleaning/settings/`,
            `${API_BASE}/api/cleaning/families/`,
            `${API_BASE}/api/cleaning/families/${familyId}/`,
        ]) {
            const res = await request.get(url);
            expect(res.status(), `GET ${url}`).toBe(403);
        }
        const patchSettings = await request.patch(
            `${API_BASE}/api/cleaning/settings/`,
            { data: { quota_menage: 12 } },
        );
        expect(patchSettings.status(), "PATCH settings").toBe(403);
        const patchFamily = await request.patch(
            `${API_BASE}/api/cleaning/families/${familyId}/`,
            { data: { quota_menage_override: 3 } },
        );
        expect(patchFamily.status(), "PATCH familles/<id>").toBe(403);

        // Les valeurs n'ont pas été modifiées par les tentatives refusées.
        const settingsAfter = await apiGet(page, "/api/cleaning/settings/");
        expect(settingsAfter.body as SettingsApi).toEqual({ quota_menage: 8, quota_lessive: 4 });
    });
});
