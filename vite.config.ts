import { defineConfig } from "vite-plus";

// Format, lint and tests for every package. Each app has its own vite.config.ts for running and building.
export default defineConfig({
    fmt: {
        useTabs: false,
        tabWidth: 4,
        printWidth: 120,
        ignorePatterns: ["**/routeTree.gen.ts", "**/drizzle/**"],
    },
    lint: {
        jsPlugins: [{ name: "vite-plus", specifier: "vite-plus/oxlint-plugin" }],
        rules: { "vite-plus/prefer-vite-plus-imports": "error" },
        options: { typeAware: true, typeCheck: true },
    },
});
