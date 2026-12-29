import { defineConfig } from "vitest/config";
export default defineConfig({
  resolve: { alias: { "@onesash/shared": new URL("../shared/src/index.ts", import.meta.url).pathname } },
  test: {
    fileParallelism: false, testTimeout: 20_000, hookTimeout: 60_000, globalSetup: "tests/setup.ts",
    env: { NODE_ENV: "test", DATABASE_URL: process.env.TEST_DATABASE_URL ?? "postgresql://onesash:onesash@localhost:5432/onesash_test", APP_ORIGIN: "http://localhost:5173", RESEARCH_USE_PROXY: "false", GOOGLE_PLACES_API_KEY: "", BRAVE_SEARCH_API_KEY: "", REDDIT_CLIENT_ID: "", REDDIT_CLIENT_SECRET: "", PAGESPEED_API_KEY: "", APOLLO_API_KEY: "test-apollo", HUNTER_API_KEY: "test-hunter" },
  },
});
