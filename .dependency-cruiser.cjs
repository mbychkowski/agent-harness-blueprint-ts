/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "no-external-internal-imports",
      comment:
        "Files outside a slice may only import its public index.ts(x) seam, never sibling files or internal/*.",
      severity: "error",
      from: {
        pathNot:
          "^(?:apps/[^/]+/src/(?:modules|features)|packages/domain/src)/[^/]+/",
      },
      to: {
        path: "^(?:apps/[^/]+/src/(?:modules|features)|packages/domain/src)/[^/]+/(?!index\\.tsx?$)|/internal/",
      },
    },
    {
      name: "no-cross-module-internal-imports",
      comment: "A slice cannot import another slice's non-index.ts(x) files.",
      severity: "error",
      from: {
        path: "^((?:apps/[^/]+/src/(?:modules|features)|packages/domain/src)/[^/]+)/",
        pathNot: "\\.test\\.tsx?$",
      },
      to: {
        path: "^(?:apps/[^/]+/src/(?:modules|features)|packages/domain/src)/[^/]+/(?!index\\.tsx?$)",
        pathNot: "^$1/",
      },
    },
    {
      name: "no-test-internal-imports",
      comment:
        "Tests must verify public slice seams (index.ts) and never import non-index slice files or /internal/.",
      severity: "error",
      from: {
        path: "\\.test\\.tsx?$",
      },
      to: {
        path: "^(?:apps/[^/]+/src/(?:modules|features)|packages/domain/src)/[^/]+/(?!index\\.tsx?$)|/internal/",
      },
    },
    {
      name: "no-flat-domain-files",
      comment:
        "Domain logic must live inside a slice directory (packages/domain/src/<name>/index.ts), not flat files.",
      severity: "error",
      from: {},
      to: {
        path: "^packages/domain/src/(?!index\\.ts$)[^/]+\\.ts$",
        pathNot: "\\.test\\.ts$",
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
    exclude: {
      path: "(?:^|/)dist/",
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
