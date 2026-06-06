import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp, parsePort } from "./index.js";

describe("createApp", () => {
  it("serves a health response", async () => {
    const response = await request(createApp()).get("/health");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: "ok" });
  });

  it("serves the Forge remote health endpoint", async () => {
    const response = await request(createApp()).post("/forge");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: "ok" });
  });
});

describe("parsePort", () => {
  it("rejects a non-numeric port with a clear error", () => {
    expect(() => parsePort("abc")).toThrow("PORT must be an integer between 1 and 65535");
  });
});
