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
        pathNot: "(\\.test\\.ts$|/reset\\.d\\.ts$)",
      },
    },
    {
      name: "domain-stays-pure",
      comment:
        "packages/domain/src must remain pure TypeScript with zero apps/*, node:*, or npm runtime imports except the allowlisted zod package.",
      severity: "error",
      from: {
        path: "^packages/domain/src/",
        pathNot: "(\\.test\\.ts$|/reset\\.d\\.ts$)",
      },
      to: {
        pathNot: "(^packages/domain/src/|(^|/)node_modules/zod/)",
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
    {
      name: "no-source-to-test-imports",
      comment:
        "Production source files must never import test files, fakes, or test setup.",
      severity: "error",
      from: {
        pathNot: "(\\.test\\.tsx?$|\\.fake\\.ts$|/test-setup\\.ts$)",
      },
      to: {
        path: "(\\.test\\.tsx?$|\\.fake\\.ts$|/test-setup\\.ts$)",
      },
    },
    {
      name: "no-unlisted-dependencies",
      comment: "Do not import phantom packages missing from package.json.",
      severity: "error",
      from: {},
      to: {
        dependencyTypes: ["npm-no-pkg"],
      },
    },
    {
      name: "no-dev-deps-in-source",
      comment:
        "Production source files under src/ must not import devDependencies.",
      severity: "error",
      from: {
        path: "^(?:packages|apps)/[^/]+/src/",
        pathNot: "(\\.test\\.tsx?$|/test-setup\\.ts$|/reset\\.d\\.ts$)",
      },
      to: {
        dependencyTypes: ["npm-dev"],
      },
    },
    {
      name: "no-unreachable-source-files",
      comment:
        "Production source files must be reachable from a declared package/app entrypoint.",
      severity: "error",
      from: {
        path: "^(packages/domain/src/index\\.ts|apps/api/src/server\\.ts|apps/web/src/main\\.tsx)$",
      },
      to: {
        path: "^(?:packages/domain|apps/api|apps/web)/src/",
        pathNot:
          "((?:\\.test\\.tsx?$|\\.d\\.ts$|/test-setup\\.ts$|\\.fake\\.ts$)|^(?:packages/domain/src/index\\.ts|apps/api/src/server\\.ts|apps/web/src/main\\.tsx)$)",
        reachable: false,
      },
    },
  ],
  options: {
    combinedDependencies: true,
    doNotFollow: {
      path: "node_modules",
    },
    exclude: {
      path: "^(?:dist|packages/[^/]+/dist|apps/[^/]+/dist)/",
    },
    tsPreCompilationDeps: true,
    tsConfig: {
      fileName: "tsconfig.json",
    },
    enhancedResolveOptions: {
      exportsFields: ["exports"],
      conditionNames: ["source", "import", "types", "default"],
      mainFields: ["module", "main", "types", "typings"],
    },
  },
};
