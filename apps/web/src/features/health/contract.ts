import type { ReactNode } from "react";

import type { HealthApiClient } from "../../api/client.ts";

export interface HealthPanelProps {
  readonly client: HealthApiClient;
}

export type HealthPanelComponent = (props: HealthPanelProps) => ReactNode;
