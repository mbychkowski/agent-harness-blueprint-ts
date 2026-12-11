import type { ReactNode } from "react";

import type { HealthApiClient } from "../../api/client.ts";
import { HealthPanelView } from "./internal/HealthPanel.tsx";

interface HealthPanelProps {
  readonly client: HealthApiClient;
}

export const HealthPanel: (props: HealthPanelProps) => ReactNode =
  HealthPanelView;
