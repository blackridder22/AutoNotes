import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./tests/setup.ts"],
    include: ["tests/**/*.test.{ts,tsx}"],
    restoreMocks: true,
    // Repository suites share the intentionally fixed `autonotes` database name.
    // Serial files prevent one suite's cleanup from deleting another suite's DB.
    fileParallelism: false,
  },
});
