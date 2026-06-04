import { describe, expect, it } from "vitest";
import { loadConfig } from "./config.js";

describe("loadConfig", () => {
  it("only enables the local API bearer token when explicitly requested", () => {
    expect(loadConfig({ PORT: "4000", BACKEND_API_TOKEN: "secret" }).apiAuthToken).toBeUndefined();
    expect(
      loadConfig({
        PORT: "4000",
        BACKEND_API_TOKEN: "secret",
        ENABLE_LOCAL_API_AUTH: "true",
      }).apiAuthToken,
    ).toBe("secret");
  });
});
