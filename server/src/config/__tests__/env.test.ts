import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

describe("Environment platform origin resolution", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.resetModules();
    process.env = {
      ...originalEnv,
      NODE_ENV: "production",
      DATABASE_URL: "postgresql://user:pass@localhost:5432/db",
      JWT_SECRET: "super_secret_jwt_key_collabspace_dev_at_least_32_characters",
    };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it("automatically includes Railway and Render platform origins in ALLOWED_ORIGINS", async () => {
    process.env.RAILWAY_PUBLIC_DOMAIN = "collabspace-demo.up.railway.app";
    process.env.RENDER_EXTERNAL_URL = "https://collabspace-ab12.onrender.com/";

    const { env } = await import("../env.js");
    expect(env.ALLOWED_ORIGINS).toContain("https://collabspace-demo.up.railway.app");
    expect(env.ALLOWED_ORIGINS).toContain("https://collabspace-ab12.onrender.com");
  });
});
