import { formatLastMamContactMetric } from "../src/backend/handlers/metrics.ts";
import { CONTACT_STATUSES } from "../src/shared/public-state.ts";

describe("Prometheus contact metric", () => {
  test.each(CONTACT_STATUSES)(
    "reports %s as the sole active result",
    (status) => {
      const body = formatLastMamContactMetric(status);
      const lines = body.trimEnd().split("\n");

      expect(body.endsWith("\n")).toBe(true);
      expect(lines.slice(0, 2)).toEqual([
        "# HELP mousehole_last_mam_contact Result of the most recent MAM contact (1 if selected, else 0).",
        "# TYPE mousehole_last_mam_contact gauge",
      ]);
      expect(lines.slice(2)).toEqual(
        CONTACT_STATUSES.map(
          (result) =>
            `mousehole_last_mam_contact{result="${result}"} ${Number(result === status)}`,
        ),
      );
    },
  );
});
