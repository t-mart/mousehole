import { formatLastMamContactMetrics } from "../src/backend/handlers/metrics.ts";
import { CONTACT_STATUSES } from "../src/shared/public-state.ts";

describe("Prometheus contact metric", () => {
  test.each(CONTACT_STATUSES)(
    "reports %s as the sole active result",
    (status) => {
      const body = formatLastMamContactMetrics(status);
      const lines = body.trimEnd().split("\n");

      expect(body.endsWith("\n")).toBe(true);
      expect(lines.slice(0, 2)).toEqual([
        "# HELP mousehole_last_mam_contact Result of the most recent MAM contact (1 if selected, else 0).",
        "# TYPE mousehole_last_mam_contact gauge",
      ]);
      expect(lines.slice(2)).toEqual([
        ...CONTACT_STATUSES.map(
          (result) =>
            `mousehole_last_mam_contact{result="${result}"} ${Number(result === status)}`,
        ),
        "# HELP mousehole_last_mam_contact_timestamp_seconds Unix time of the most recent MAM contact.",
        "# TYPE mousehole_last_mam_contact_timestamp_seconds gauge",
      ]);
    },
  );

  test("reports the contact time in Unix seconds", () => {
    const body = formatLastMamContactMetrics("ok", 1_750_512_410.536);

    expect(body).toContain(
      "mousehole_last_mam_contact_timestamp_seconds 1750512410.536\n",
    );
  });
});
