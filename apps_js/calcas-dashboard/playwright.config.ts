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
// Ports surchargeables (ex. serveur de démo déjà sur 8000/5173).
const BACKEND_PORT = process.env.E2E_BACKEND_PORT ?? "8000";
const FRONTEND_PORT = process.env.E2E_FRONTEND_PORT ?? "5173";
const API_BASE = `http://127.0.0.1:${BACKEND_PORT}`;
process.env.E2E_API_URL = API_BASE;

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
        baseURL: `http://127.0.0.1:${FRONTEND_PORT}`,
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
            url: `${API_BASE}/accounts/login/`,
            reuseExistingServer: false,
            timeout: 120_000,
            env: {
                PYTHON: PYTHON,
                E2E_BACKEND_PORT: BACKEND_PORT,
                E2E_FRONTEND_PORT: FRONTEND_PORT,
            },
        },
        {
            command: `npm run dev -- --port ${FRONTEND_PORT} --strictPort --host 127.0.0.1`,
            url: `http://127.0.0.1:${FRONTEND_PORT}/`,
            reuseExistingServer: false,
            timeout: 120_000,
            env: {
                E2E_API_URL: API_BASE,
            },
        },
    ],
});
