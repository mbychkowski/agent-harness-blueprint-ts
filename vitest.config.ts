import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const domainEntry = path.resolve(
  import.meta.dirname,
  "packages/domain/src/index.ts",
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
          setupFiles: ["./src/test-setup.ts"],
        },
      },
      {
        test: {
          name: "scripts",
          root: "./scripts",
          include: ["**/*.test.ts"],
          environment: "node",
        },
      },
    ],
  },
});
