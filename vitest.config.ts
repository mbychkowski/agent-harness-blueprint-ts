import path from "node:path";

import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const domainEntry = path.resolve(
  import.meta.dirname,
  "packages/domain/src/index.ts",
);
const consoleSetupFile = path.resolve(import.meta.dirname, "vitest.setup.ts");

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "domain",
          root: "./packages/domain",
          include: ["src/**/*.test.ts"],
          environment: "node",
          setupFiles: [consoleSetupFile],
        },
      },
      {
        resolve: {
          alias: {
            "@blueprint/domain": domainEntry,
          },
        },
        test: {
          name: "api",
          root: "./apps/api",
          include: ["src/**/*.test.ts"],
          environment: "node",
          setupFiles: [consoleSetupFile],
        },
      },
      {
        plugins: [react()],
        resolve: {
          alias: {
            "@blueprint/domain": domainEntry,
          },
        },
        test: {
          name: "web",
          root: "./apps/web",
          include: ["src/**/*.test.{ts,tsx}"],
          environment: "jsdom",
          setupFiles: [consoleSetupFile, "./src/test-setup.ts"],
        },
      },
      {
        test: {
          name: "tools",
          root: ".",
          include: [
            "vitest.setup.test.ts",
            ".agents/skills/wiki-author/scripts/**/*.test.ts",
          ],
          environment: "node",
          setupFiles: [consoleSetupFile],
        },
      },
    ],
  },
});
