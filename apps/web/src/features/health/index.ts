import type { ReactNode } from "react";

import type { HealthPanelComponent, HealthPanelProps } from "./contract.ts";
import healthPanelImpl from "./internal/index.ts";

const impl: HealthPanelComponent = healthPanelImpl;

export const HealthPanel: (props: HealthPanelProps) => ReactNode = impl;
