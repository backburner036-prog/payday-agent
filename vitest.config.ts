import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    environment: "node",
    coverage: {
      provider: "v8",
      reporter: ["text", "lcov"],
      // Unit tests exercise the agent; the web dashboard (web/) has no
      // unit tests yet, so it is not part of the coverage report.
      include: ["agent/**/*.ts"],
    },
  },
});
