import type { CreateHealthModule } from "../contract.ts";
import { evaluateHealth } from "./evaluate-health.ts";

const createHealthModuleImpl: CreateHealthModule = (deps) => {
  const probes = deps.probes ?? [];
  return {
    getHealth: () => evaluateHealth(deps.clock, probes, deps.probeTimeoutMs),
  };
};

export default createHealthModuleImpl;
