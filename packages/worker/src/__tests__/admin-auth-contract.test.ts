import { describe, it, expect } from "vitest";
import { admin } from "../routes/admin";
import {
  createAuthContractEnv,
  createExecutionContext,
} from "./test-helpers/auth-contract";

describe("admin auth contract", () => {
  it("returns 401 when auth token is missing", async () => {
    const env = createAuthContractEnv({
      cfAccessTeamDomain: "team.example.com",
      cfAccessAud: "aud_1",
    });

    const response = await admin.fetch(
      new Request("http://localhost/tenants", { method: "GET" }),
      env,
      createExecutionContext(),
    );

    expect(response.status).toBe(401);
    expect(response.headers.get("Content-Type")).toContain("application/json");
    await expect(response.json()).resolves.toEqual({
      error: "Missing authentication token",
    });
  });

  it("returns 500 when CF Access is not configured", async () => {
    const env = createAuthContractEnv({
      cfAccessTeamDomain: "",
      cfAccessAud: "",
    });

    const response = await admin.fetch(
      new Request("http://localhost/tenants", {
        method: "GET",
        headers: {
          Authorization: "Bearer token.with.parts",
        },
      }),
      env,
      createExecutionContext(),
    );

    expect(response.status).toBe(500);
    expect(response.headers.get("Content-Type")).toContain("application/json");
    await expect(response.json()).resolves.toEqual({
      error: "Authentication not configured",
    });
  });

  it("returns 401 when token is malformed", async () => {
    const env = createAuthContractEnv({
      cfAccessTeamDomain: "team.example.com",
      cfAccessAud: "aud_1",
    });

    const response = await admin.fetch(
      new Request("http://localhost/tenants", {
        method: "GET",
        headers: {
          Authorization: "Bearer malformed.token",
        },
      }),
      env,
      createExecutionContext(),
    );

    expect(response.status).toBe(401);
    expect(response.headers.get("Content-Type")).toContain("application/json");
    await expect(response.json()).resolves.toEqual({
      error: "Invalid or expired token",
    });
  });
});
