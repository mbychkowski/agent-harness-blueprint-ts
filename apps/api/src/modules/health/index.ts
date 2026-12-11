import type {
  CreateHealthModule,
  HealthModule,
  HealthModuleDependencies,
} from "./contract.ts";
import createHealthModuleImpl from "./internal/index.ts";

export type { HealthProbe } from "./contract.ts";

const factory: CreateHealthModule = createHealthModuleImpl;

export function createHealthModule(
  deps: HealthModuleDependencies,
): HealthModule {
  return factory(deps);
}
