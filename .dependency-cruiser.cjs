/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "no-external-internal-imports",
      comment:
        "Files outside a module, feature, or domain slice may only import its public index.ts seam, never internal/*.",
      severity: "error",
      from: {
        pathNot:
          "^(?:apps/[^/]+/src/(?:modules|features)|packages/domain/src)/[^/]+/",
      },
      to: {
        path: "^(?:apps/[^/]+/src/(?:modules|features)|packages/domain/src)/[^/]+/internal/",
      },
    },
    {
      name: "no-cross-module-internal-imports",
      comment:
        "A module, feature, or domain slice cannot import another slice's internal/* implementation.",
      severity: "error",
      from: {
        path: "^((?:apps/[^/]+/src/(?:modules|features)|packages/domain/src)/[^/]+)/",
      },
      to: {
        path: "^(?:apps/[^/]+/src/(?:modules|features)|packages/domain/src)/[^/]+/internal/",
        pathNot: "^$1/internal/",
      },
    },
    {
      name: "no-test-internal-imports",
      comment:
        "Tests must verify public module seams (index.ts) and never import /internal/ directly.",
      severity: "error",
      from: {
        path: "\\.test\\.tsx?$",
      },
      to: {
        path: "/internal/",
      },
    },
    {
      name: "domain-stays-pure",
      comment:
        "packages/domain/src must remain pure TypeScript with zero apps/*, node:*, or npm runtime imports.",
      severity: "error",
      from: {
        path: "^packages/domain/src/",
        pathNot: "\\.test\\.ts$",
      },
      to: {
        pathNot: "^packages/domain/src/",
      },
    },
    {
      name: "no-web-to-api-imports",
      comment:
        "apps/web must stay strictly decoupled from apps/api (including import type). Share types via packages/domain.",
      severity: "error",
      from: {
        path: "^apps/web/",
      },
      to: {
        path: "^apps/api/",
      },
    },
    {
      name: "no-circular-dependencies",
      comment:
        "Circular dependencies are forbidden across all packages and apps.",
      severity: "error",
      from: {},
      to: {
        circular: true,
      },
    },
  ],
  options: {
    combinedDependencies: true,
    doNotFollow: {
      path: "node_modules",
    },
    tsPreCompilationDeps: true,
    tsConfig: {
      fileName: "tsconfig.json",
    },
    enhancedResolveOptions: {
      exportsFields: ["exports"],
      conditionNames: ["@blueprint/source", "import", "types", "default"],
      mainFields: ["module", "main", "types", "typings"],
    },
  },
};
