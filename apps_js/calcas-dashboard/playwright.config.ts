import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";

/**
 * Validation end-to-end du module Ménage (étape 1).
 *
 * - backend Djangoisolé (`project.e2e_settings`, base SQLite jetable hors dépôt) ;
 * - frontend Vite en mode dev (proxy /api -> 127.0.0.1:8000).
 *
 * La base e2e est (re)créée par `tools/e2e_backend.sh` avant le démarrage du
 * serveur Django : la base `db.sqlite3` du dépôt n'est jamais touchée.
 */
const REPO_ROOT = new URL("../../", import.meta.url).pathname;
const ODS_PATH =
    process.env.E2E_ODS_PATH ?? `${REPO_ROOT}tests/fixtures/jours-26-27.ods`;
const LOCAL_PYTHON = "/home/hermes/.venvs/calcas-dashboard/bin/python";
const PYTHON =
    process.env.E2E_PYTHON ?? (existsSync(LOCAL_PYTHON) ? LOCAL_PYTHON : "python3");

export default defineConfig({
    testDir: "./e2e",
    testMatch: /.*\.spec\.ts/,
    // Séquence : les fichiers sont numérotés, l'import doit passer en premier.
    fullyParallel: false,
    workers: 1,
    timeout: 90_000,
    expect: { timeout: 15_000 },
    reporter: [
        ["list"],
        ["html", { outputFolder: "playwright-report", open: "never" }],
    ],
    outputDir: "test-results",
    use: {
        baseURL: "http://127.0.0.1:5173",
        trace: "retain-on-failure",
        screenshot: "only-on-failure",
        video: "off",
        actionTimeout: 15_000,
    },
    projects: [
        {
            name: "chromium",
            use: { ...devices["Desktop Chrome"] },
        },
    ],
    metadata: {
        odsPath: ODS_PATH,
        repoRoot: REPO_ROOT,
        python: PYTHON,
    },
    webServer: [
        {
            command: "sh tools/e2e_backend.sh",
            cwd: REPO_ROOT,
            url: "http://127.0.0.1:8000/accounts/login/",
            reuseExistingServer: false,
            timeout: 120_000,
            env: {
                PYTHON: PYTHON,
            },
        },
        {
            command: "npm run dev -- --port 5173 --strictPort --host 127.0.0.1",
            url: "http://127.0.0.1:5173/",
            reuseExistingServer: false,
            timeout: 120_000,
        },
    ],
});
