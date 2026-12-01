import type { AppContext } from "#backend/context.ts";
import { CONTACT_STATUSES, type ContactStatus } from "#shared/public-state.ts";

import { handleGetHealth } from "./health.ts";

export function formatLastMamContactMetric(status: ContactStatus): string {
  const name = "mousehole_last_mam_contact";
  return [
    `# HELP ${name} Result of the most recent MAM contact (1 if selected, else 0).`,
    `# TYPE ${name} gauge`,
    ...CONTACT_STATUSES.map(
      (result) => `${name}{result="${result}"} ${Number(result === status)}`,
    ),
    "",
  ].join("\n");
}

export async function handleGetMetrics(ctx: AppContext): Promise<string> {
  const { lastMamContactResult } = await handleGetHealth(ctx);
  return formatLastMamContactMetric(lastMamContactResult);
}
