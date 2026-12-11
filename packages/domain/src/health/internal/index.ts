import type { HealthDomainContract } from "../contract.ts";
import { buildHealthReport, parseHealthPayload } from "./health-status.ts";

const impl: HealthDomainContract = {
  parseHealthStatus: parseHealthPayload,
  aggregateHealthReport: buildHealthReport,
};

export default impl;
