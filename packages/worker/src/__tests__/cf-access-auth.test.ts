import { afterEach, describe, expect, it, vi } from "vitest";
import { Hono } from "hono";
import { cfAccessAuth } from "../ingress/middleware/auth";
import type { Env } from "../shared/types";
import {
  createAuthContractEnv,
  createExecutionContext,
} from "./test-helpers/auth-contract";

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function encodeJsonBase64Url(value: unknown): string {
  const json = JSON.stringify(value);
  return toBase64Url(new TextEncoder().encode(json));
}

async function createSignedCfAccessJwt(params: {
  kid: string;
  sub: string;
  email: string;
  aud: string;
  iss?: string;
  expiresInSeconds?: number;
}): Promise<{ token: string; jwk: JsonWebKey }> {
  const keyPair = (await crypto.subtle.generateKey(
    {
      name: "RSASSA-PKCS1-v1_5",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256",
    },
    true,
    ["sign", "verify"],
  )) as CryptoKeyPair;

  const now = Math.floor(Date.now() / 1000);
  const header = {
    alg: "RS256",
    typ: "JWT",
    kid: params.kid,
  };
  const payload = {
    iss: params.iss ?? "https://team.example.com",
    sub: params.sub,
    aud: [params.aud],
    email: params.email,
    iat: now,
    exp: now + (params.expiresInSeconds ?? 300),
  };

  const encodedHeader = encodeJsonBase64Url(header);
  const encodedPayload = encodeJsonBase64Url(payload);
  const signingInput = `${encodedHeader}.${encodedPayload}`;

  const signatureBuffer = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    keyPair.privateKey,
    new TextEncoder().encode(signingInput),
  );
  const signature = toBase64Url(new Uint8Array(signatureBuffer));

  const exportedJwk = (await crypto.subtle.exportKey(
    "jwk",
    keyPair.publicKey,
  )) as unknown as JsonWebKey;
  const jwkWithKid: JsonWebKey & { kid: string } = {
    ...exportedJwk,
    kid: params.kid,
  };

  return {
    token: `${signingInput}.${signature}`,
    jwk: jwkWithKid,
  };
}

describe("cfAccessAuth middleware", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("accepts valid CF Access JWT and attaches admin identity to context", async () => {
    const env = createAuthContractEnv({
      cfAccessTeamDomain: "team.example.com",
      cfAccessAud: "aud_1",
    }) as Env;

    const { token, jwk } = await createSignedCfAccessJwt({
      kid: "kid_valid_1",
      sub: "admin-sub-1",
      email: "admin@concierge.test",
      aud: "aud_1",
    });

    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url === "https://team.example.com/cdn-cgi/access/certs") {
        return new Response(JSON.stringify({ keys: [jwk] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response("Not Found", { status: 404 });
    });

    const app = new Hono<{ Bindings: Env }>();
    app.use("*", cfAccessAuth);
    app.get("/protected", (c) => {
      const adminEmail = c.get("adminEmail" as never) as string;
      const adminSub = c.get("adminSub" as never) as string;
      return c.json({ adminEmail, adminSub });
    });

    const response = await app.fetch(
      new Request("http://localhost/protected", {
        method: "GET",
        headers: {
          "Cf-Access-Jwt-Assertion": token,
        },
      }),
      env,
      createExecutionContext(),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      adminEmail: "admin@concierge.test",
      adminSub: "admin-sub-1",
    });
    expect(fetchMock).toHaveBeenCalledWith("https://team.example.com/cdn-cgi/access/certs");
  });

  it("reuses JWKS cache across consecutive authenticated requests", async () => {
    const env = createAuthContractEnv({
      cfAccessTeamDomain: "team-cache.example.com",
      cfAccessAud: "aud_cache",
    }) as Env;

    const { token, jwk } = await createSignedCfAccessJwt({
      kid: "kid_cache_1",
      sub: "admin-sub-cache",
      email: "cache@concierge.test",
      aud: "aud_cache",
      iss: "https://team-cache.example.com",
    });

    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url === "https://team-cache.example.com/cdn-cgi/access/certs") {
        return new Response(JSON.stringify({ keys: [jwk] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response("Not Found", { status: 404 });
    });

    const app = new Hono<{ Bindings: Env }>();
    app.use("*", cfAccessAuth);
    app.get("/protected", (c) => {
      const adminEmail = c.get("adminEmail" as never) as string;
      return c.json({ adminEmail });
    });

    const first = await app.fetch(
      new Request("http://localhost/protected", {
        method: "GET",
        headers: {
          "Cf-Access-Jwt-Assertion": token,
        },
      }),
      env,
      createExecutionContext(),
    );

    const second = await app.fetch(
      new Request("http://localhost/protected", {
        method: "GET",
        headers: {
          "Cf-Access-Jwt-Assertion": token,
        },
      }),
      env,
      createExecutionContext(),
    );

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
