import type {
  CreateHealthModule,
  HealthModule,
  HealthModuleDependencies,
} from "./contract.ts";
import createHealthModuleImpl from "./internal/index.ts";

export {
  DEFAULT_PROBE_TIMEOUT_MS,
  type HealthProbe,
} from "./contract.ts";

const factory: CreateHealthModule = createHealthModuleImpl;

export function createHealthModule(
  deps: HealthModuleDependencies,
): HealthModule {
  return factory(deps);
}
