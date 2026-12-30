import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { MamResponse } from "#frontend/components/mam-response.tsx";
import type { PublicState } from "#shared/public-state.ts";

describe("MamResponse timestamps", () => {
  test.each([
    [
      "2026-11-04T12:09:17.461+01:00[UTC]",
      "2026-11-04T11:14:17.461+00:00[UTC]",
    ],
    [
      "2026-11-04T11:09:17.461+00:00[UTC]",
      "2026-11-04T12:14:17.461+01:00[UTC]",
    ],
    [
      "2026-11-04T12:09:17.461-08:00[America/Vancouver]",
      "2026-11-04T12:14:17.461-08:00[America/Vancouver]",
    ],
  ])(
    "renders the countdown despite timezone rule differences: %s",
    (at, nextContactAt) => {
      vi.spyOn(Date, "now").mockReturnValue(
        Date.parse(at.replace(/\[.*\]$/, "")),
      );
      const state: PublicState = {
        hasCookie: true,
        nextContactAt,
        lastMamContact: {
          at,
          reached: true,
          ip: "192.0.2.1",
          asn: 64_500,
          as: "TestAS",
          ipUpdate: {
            success: false,
            msg: "Invalid session - IP mismatch",
            httpStatus: 403,
          },
        },
      };

      const html = renderToStaticMarkup(
        createElement(MamResponse, {
          state,
          ipHistoryOpen: false,
          onIpHistoryOpenChange: vi.fn(),
        }),
      );

      expect(html).toContain("192.0.2.1");
      expect(html).toContain("Invalid session - IP mismatch");
      expect(html).toContain("Next update");
      expect(html).toContain("05:00");
    },
  );

  test("shows recent IP/AS observations after a change", () => {
    const html = renderToStaticMarkup(
      createElement(MamResponse, {
        state: {
          hasCookie: true,
          history: [
            {
              at: "2025-01-01T00:00:00+00:00[UTC]",
              ip: "192.0.2.1",
              asn: 64_495,
              as: "OldAS",
            },
            {
              at: "2025-01-02T00:00:00+00:00[UTC]",
              ip: "203.0.113.7",
              asn: 64_496,
              as: "NewAS",
            },
          ],
        },
        ipHistoryOpen: false,
        onIpHistoryOpenChange: vi.fn(),
      }),
    );

    expect(html).toContain("IP/AS History");
    expect(html).toContain("203.0.113.7");
    expect(html).toContain("192.0.2.1");
    expect(html.indexOf("203.0.113.7")).toBeLessThan(html.indexOf("192.0.2.1"));
    expect(html).toContain("Times show when Mousehole observed each address.");
  });
});

describe("MamResponse help", () => {
  test.each([
    { httpStatus: 200, hasCookie: true, showHelp: false, showSecurity: false },
    { httpStatus: 403, hasCookie: true, showHelp: true, showSecurity: true },
    { httpStatus: 429, hasCookie: true, showHelp: true, showSecurity: false },
    { httpStatus: 500, hasCookie: true, showHelp: true, showSecurity: false },
    { httpStatus: 403, hasCookie: false, showHelp: false, showSecurity: false },
  ])(
    "sets help for $httpStatus with cookie=$hasCookie",
    ({ httpStatus, hasCookie, showHelp, showSecurity }) => {
      const state: PublicState = {
        hasCookie,
        lastMamContact: {
          at: "2025-01-01T00:00:00+00:00[UTC]",
          reached: true,
          ip: "192.0.2.1",
          asn: 64_495,
          as: "TestAS",
          ipUpdate: {
            success: httpStatus === 200,
            msg: "MAM response",
            httpStatus,
          },
        },
      };
      const html = renderToStaticMarkup(
        createElement(MamResponse, {
          state,
          ipHistoryOpen: false,
          onIpHistoryOpenChange: vi.fn(),
        }),
      );

      expect(html.includes("Need help? Check the")).toBe(showHelp);
      expect(html.includes("docs/mam-errors.md")).toBe(showHelp);
      expect(html.includes("preferences/index.php?view=security")).toBe(
        showSecurity,
      );
      if (!hasCookie) expect(html).toContain("No cookie set");
    },
  );
});

describe("MamResponse copy IP button", () => {
  const state: PublicState = {
    hasCookie: true,
    lastMamContact: {
      at: "2025-01-01T00:00:00+00:00[UTC]",
      reached: true,
      ip: "192.0.2.1",
      asn: 64_495,
      as: "TestAS",
    },
  };

  function renderWithHostIP() {
    return renderToStaticMarkup(
      createElement(MamResponse, {
        state,
        ipHistoryOpen: false,
        onIpHistoryOpenChange: vi.fn(),
      }),
    );
  }

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test("shows the copy button when clipboard support is available", () => {
    vi.stubGlobal("isSecureContext", true);
    vi.stubGlobal("navigator", { clipboard: { writeText: vi.fn() } });

    const html = renderWithHostIP();

    expect(html).toContain('aria-label="Copy IP address"');
  });

  test("hides the copy button when the clipboard API is unavailable", () => {
    vi.stubGlobal("isSecureContext", true);
    vi.stubGlobal("navigator", {});

    const html = renderWithHostIP();

    expect(html).toContain("192.0.2.1");
    expect(html).not.toContain("Copy IP address");
  });

  test("hides the copy button in an insecure context", () => {
    vi.stubGlobal("isSecureContext", false);
    vi.stubGlobal("navigator", { clipboard: { writeText: vi.fn() } });

    const html = renderWithHostIP();

    expect(html).toContain("192.0.2.1");
    expect(html).not.toContain("Copy IP address");
  });
});
