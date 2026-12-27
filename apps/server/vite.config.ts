import { defineConfig } from "vite-plus";

export default defineConfig({
    build: {
        ssr: "src/index.ts",
        outDir: "dist",
        target: "node26",
        rolldownOptions: { output: { entryFileNames: "index.mjs" } },
    },
    // One file with everything in it, except the database library's native part.
    ssr: { noExternal: true, external: ["@libsql/client"] },
});
