import { makeHealthcheckRequest } from "../src/backend/healthcheck.ts";

describe("Docker healthcheck request", () => {
  test("uses localhost without a proxy secret", () => {
    const request = makeHealthcheckRequest({});

    expect(request.url).toBe("http://localhost:5010/health");
    expect(request.headers.has("Mousehole-Proxy-Secret")).toBe(false);
  });

  test("sends the environment secret to the configured port", () => {
    const request = makeHealthcheckRequest({
      MOUSEHOLE_PORT: "5011",
      MOUSEHOLE_PROXY_SECRET: " secret ",
    });

    expect(request.url).toBe("http://localhost:5011/health");
    expect(request.headers.get("Mousehole-Proxy-Secret")).toBe("secret");
  });

  test("follows the mount prefix", () => {
    for (const value of ["/mousehole", "/mousehole/"]) {
      const request = makeHealthcheckRequest({ MOUSEHOLE_BASE_PATH: value });

      expect(request.url).toBe("http://localhost:5010/mousehole/health");
    }
  });

  test("reads the secret file before the environment value", () => {
    const request = makeHealthcheckRequest(
      {
        MOUSEHOLE_PROXY_SECRET: "environment",
        MOUSEHOLE_PROXY_SECRET_FILE: "/run/secrets/proxy-secret",
      },
      () => "file-secret\n",
    );

    expect(request.headers.get("Mousehole-Proxy-Secret")).toBe("file-secret");
  });
});
