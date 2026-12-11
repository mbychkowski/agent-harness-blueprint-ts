import path from "node:path";

import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const consoleSetupFile = path.resolve(import.meta.dirname, "vitest.setup.ts");
const webGateSetupFile = path.resolve(
  import.meta.dirname,
  "gates/web-test-setup.ts",
);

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
          conditions: ["source", "module", "node", "development|production"],
        },
        ssr: {
          resolve: {
            conditions: ["source", "module", "node", "development|production"],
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
          conditions: ["source", "module", "browser", "development|production"],
        },
        test: {
          name: "web",
          root: "./apps/web",
          include: ["src/**/*.test.{ts,tsx}"],
          environment: "jsdom",
          setupFiles: [consoleSetupFile],
        },
      },
      {
        resolve: {
          conditions: ["source", "module", "node", "development|production"],
        },
        ssr: {
          resolve: {
            conditions: ["source", "module", "node", "development|production"],
          },
        },
        test: {
          name: "gates",
          root: ".",
          include: ["gates/**/*.test.ts"],
          environment: "node",
          setupFiles: [consoleSetupFile],
        },
      },
      {
        plugins: [react()],
        resolve: {
          conditions: ["source", "module", "browser", "development|production"],
        },
        ssr: {
          resolve: {
            conditions: [
              "source",
              "module",
              "browser",
              "development|production",
            ],
          },
        },
        test: {
          name: "gates-web",
          root: ".",
          include: ["gates/**/*.test.tsx"],
          environment: "jsdom",
          setupFiles: [consoleSetupFile, webGateSetupFile],
        },
      },
      {
        test: {
          name: "tools",
          root: ".",
          include: [
            "vitest.setup.test.ts",
            ".agents/skills/wiki-author/scripts/**/*.test.ts",
            "scripts/**/*.test.ts",
          ],
          environment: "node",
          setupFiles: [consoleSetupFile],
        },
      },
    ],
  },
});
