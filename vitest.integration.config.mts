import { defineConfig } from "vitest/config";

// Integration tests run against an ephemeral per-run Postgres (created from the
// shared local Supabase stack). Gated behind `pnpm test:int` so the default
// `pnpm test` stays Docker-free. See 03/06 in the impl notes.
export default defineConfig({
  resolve: {
    tsconfigPaths: true,
    // `server-only` guards against client bundles; in Node tests it just needs
    // to be a no-op so we can import the server-side data layer directly.
    alias: {
      "server-only": new URL("./tests/noop.ts", import.meta.url).pathname,
      "next/cache": new URL("./tests/next-cache-stub.ts", import.meta.url)
        .pathname,
    },
  },
  test: {
    include: ["tests/integration/**/*.int.test.ts"],
    globalSetup: ["tests/integration/global-setup.ts"],
    testTimeout: 30000,
    hookTimeout: 60000,
    // DB connections are a shared process resource; keep a single worker so the
    // one ephemeral DB isn't contended across parallel forks.
    fileParallelism: false,
  },
});
