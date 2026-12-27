import { devtools } from "@tanstack/devtools-vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import babel from "@rolldown/plugin-babel";
import tailwindcss from "@tailwindcss/vite";
import viteReact, { reactCompilerPreset } from "@vitejs/plugin-react";
import { defineConfig, lazyPlugins } from "vite-plus";
import { apiServer } from "../server/dev-plugin";

export default defineConfig({
    server: {
        // As the built server: /mcp has no login, so this computer only, on the port that AI apps are set up with.
        host: "127.0.0.1",
        port: 3000,
        strictPort: true,
        // The browser gets the web app's own files. The workspace and the server's source are only reachable by its API.
        fs: { allow: [".", "../../node_modules"] },
    },
    plugins: lazyPlugins(() => [
        devtools(),
        // Before React, so that it sees the route files first.
        tanstackRouter({ target: "react", autoCodeSplitting: true }),
        tailwindcss(),
        viteReact(),
        babel({ presets: [reactCompilerPreset()] }),
        apiServer(),
    ]),
});
