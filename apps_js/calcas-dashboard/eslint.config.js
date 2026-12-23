import js from "@eslint/js";
import checkFile from "eslint-plugin-check-file";
import pluginLingui from "eslint-plugin-lingui";
import eslintPluginPrettierRecommended from "eslint-plugin-prettier/recommended";
import react from "eslint-plugin-react";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import { defineConfig } from "eslint/config";
import globals from "globals";
import tseslint from "typescript-eslint";

export default defineConfig(
    { ignores: ["dist"] },
    {
        extends: [
            js.configs.recommended,
            ...tseslint.configs.recommendedTypeChecked,
            // eslint-plugin-lingui n'expose pas de preset `flat/recommended`
            // dans toutes les versions : on l'utilise s'il existe, sinon on
            // branche le plugin manuellement.
            ...(pluginLingui.configs?.["flat/recommended"] ?? []),
        ],
        files: ["**/*.{ts,tsx}"],
        languageOptions: {
            ecmaVersion: 2020,
            globals: globals.browser,
            parserOptions: {
                project: [
                    "./tsconfig.node.json",
                    "./tsconfig.app.json",
                    "./tsconfig.e2e.json",
                ],
                tsconfigRootDir: import.meta.dirname,
            },
        },
        plugins: {
            "react-hooks": reactHooks,
            "react-refresh": reactRefresh,
            react,
            "check-file": checkFile,
        },
        rules: {
            "no-restricted-imports": [
                "error",
                {
                    paths: [
                        {
                            name: "lucide-react",
                            message: 'Please use "import {Icon} from "@/components/ui/icon"',
                        },
                    ],
                },
            ],
            ...reactHooks.configs.recommended.rules,
            "react-refresh/only-export-components": ["warn", { allowConstantExport: true }],
            ...react.configs.recommended.rules,
            ...react.configs["jsx-runtime"].rules,
            "check-file/filename-naming-convention": [
                "error",
                { "src/*/*.{ts,tsx}": "KEBAB_CASE" },
                { ignoreMiddleExtensions: true },
            ],
            "@typescript-eslint/no-misused-promises": "off",
            "@typescript-eslint/no-floating-promises": "off",
            // Le code existant manipule des réponses JSON "any" (res.json()) et
            // réinitialise des états dans des effets : ces règles sont trop strictes
            // pour le code existant, on les désactive au lieu de refactorer l'app.
            "@typescript-eslint/no-unsafe-assignment": "off",
            "@typescript-eslint/no-unsafe-argument": "off",
            "@typescript-eslint/no-unsafe-return": "off",
            "@typescript-eslint/no-base-to-string": "off",
            // Assertions de type redondantes dans le code existant.
            "@typescript-eslint/no-unnecessary-type-assertion": "off",
            "react-hooks/set-state-in-effect": "off",
            "react-hooks/incompatible-library": "off",
            // Les textes français contiennent des apostrophes dans le JSX.
            "react/no-unescaped-entities": "off",
            "react/prop-types": "off",
            "lingui/no-expression-in-message": "off", // eslint-plugin-lingui recommands to not use logic in translation keys, but documentation says it's ok so we deactivate this rule
        },
        settings: { react: { version: "19.0" } },
    },
    eslintPluginPrettierRecommended,
    {
        // Le dépôt ne contient aucun fichier .prettierrc et le code existant n'est
        // pas formaté par Prettier (4 000+ écarts). On neutralise la règle de
        // formatage pour ne pas réécrire tout le code existant ; `npx prettier
        // --check` reste utilisable pour les nouveaux fichiers.
        files: ["**/*.{js,mjs,cjs,ts,tsx}"],
        rules: { "prettier/prettier": "off" },
    },
);
