import { defineConfig, lazyPlugins } from "vite-plus";
import { devtools } from "@tanstack/devtools-vite";

import { tanstackStart } from "@tanstack/react-start/plugin/vite";

import viteReact, { reactCompilerPreset } from "@vitejs/plugin-react";
import babel from "@rolldown/plugin-babel";
import tailwindcss from "@tailwindcss/vite";
import { nitro } from "nitro/vite";
import { permissionTerminal } from "./src/packages/mcp/dev-terminal";

const config = defineConfig({
    fmt: {
        useTabs: false,
        tabWidth: 4,
        printWidth: 120,
        ignorePatterns: ["src/routeTree.gen.ts"],
    },
    lint: {
        jsPlugins: [{ name: "vite-plus", specifier: "vite-plus/oxlint-plugin" }],
        rules: { "vite-plus/prefer-vite-plus-imports": "error" },
        options: { typeAware: true, typeCheck: true },
    },
    resolve: { tsconfigPaths: true },
    // Tests need no app plugins, and Nitro would start the server during a test run.
    plugins: lazyPlugins(() =>
        process.env.VITEST
            ? []
            : [
                  devtools(),
                  // Before nitro, so that it is listening when the server code first asks.
                  permissionTerminal(),
                  nitro({ plugins: ["./src/packages/startup.ts"], rollupConfig: { external: [/^@sentry\//] } }),
                  tailwindcss(),
                  tanstackStart(),
                  viteReact(),
                  babel({ presets: [reactCompilerPreset()] }),
              ],
    ),
});

export default config;
