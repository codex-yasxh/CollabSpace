import { describe, it, expect, beforeEach, vi } from "vitest";
import request from "supertest";
import type { User } from "../../users/userRepository.js";

const usersById = new Map<string, User>();
const usersByEmail = new Map<string, User>();
let seq = 1;

vi.mock("../../users/userRepository.js", () => ({
  createUser: vi.fn(async (input: { name: string; email: string; password_hash: string }): Promise<User> => {
    const id = `00000000-0000-4000-8000-${String(seq++).padStart(12, "0")}`;
    const user: User = {
      id,
      name: input.name.trim(),
      email: input.email.trim(),
      password_hash: input.password_hash,
      created_at: new Date(),
    };
    usersById.set(id, user);
    usersByEmail.set(user.email.toLowerCase(), user);
    return user;
  }),
  findByEmail: vi.fn(async (email: string): Promise<User | null> => {
    return usersByEmail.get(email.trim().toLowerCase()) ?? null;
  }),
  findById: vi.fn(async (id: string): Promise<User | null> => {
    return usersById.get(id) ?? null;
  }),
}));

import { createApp } from "../../../app.js";
import { AUTH_COOKIE_NAME } from "../authService.js";

const app = createApp();

function extractSessionCookie(headers: Record<string, unknown>): string | undefined {
  const raw = headers["set-cookie"];
  const cookies = Array.isArray(raw) ? raw : typeof raw === "string" ? [raw] : [];
  return cookies.find((c) => c.startsWith(`${AUTH_COOKIE_NAME}=`));
}

describe("Auth pipeline unit verification (register, login, guest, me, logout)", () => {
  beforeEach(() => {
    usersById.clear();
    usersByEmail.clear();
    seq = 1;
  });

  it("enforces register, login, /me, and logout with real httpOnly JWT cookies", async () => {
    // 1. Unauthenticated /me fails with 401
    await request(app).get("/api/auth/me").expect(401);

    // 2. Register creates user and sets httpOnly cookie
    const regRes = await request(app)
      .post("/api/auth/register")
      .send({ name: "Alice", email: "alice@example.com", password: "Password123!" })
      .expect(201);

    expect(regRes.body.user.name).toBe("Alice");
    expect(regRes.body.user.password_hash).toBeUndefined();
    const regCookie = extractSessionCookie(regRes.headers);
    expect(regCookie).toBeDefined();
    expect(regCookie).toContain("HttpOnly");

    // 3. Wrong password is rejected with 401
    await request(app)
      .post("/api/auth/login")
      .send({ email: "alice@example.com", password: "wrong-password" })
      .expect(401);

    // 4. Correct login sets valid cookie and passes /me
    const loginRes = await request(app)
      .post("/api/auth/login")
      .send({ email: "alice@example.com", password: "Password123!" })
      .expect(200);

    const loginCookie = extractSessionCookie(loginRes.headers)!.split(";")[0]!;
    const meRes = await request(app).get("/api/auth/me").set("Cookie", [loginCookie]).expect(200);
    expect(meRes.body.user.email).toBe("alice@example.com");

    // 5. Logout clears cookie
    const logoutRes = await request(app).post("/api/auth/logout").set("Cookie", [loginCookie]).expect(200);
    expect(logoutRes.body).toEqual({ ok: true });
    expect(extractSessionCookie(logoutRes.headers)).toContain(`${AUTH_COOKIE_NAME}=;`);
  });

  it("issues a real user session cookie for guest login without bypassing auth", async () => {
    // Empty name rejected
    await request(app).post("/api/auth/guest").send({ name: "   " }).expect(400);

    const guestRes = await request(app)
      .post("/api/auth/guest")
      .send({ name: "Rohan" })
      .expect(201);

    expect(guestRes.body.user.name).toBe("Rohan");
    expect(guestRes.body.user.email).toMatch(/^guest-.*@guest\.collabspace\.local$/);
    expect(guestRes.body.user.password_hash).toBeUndefined();

    const guestCookieHeader = extractSessionCookie(guestRes.headers);
    expect(guestCookieHeader).toBeDefined();
    expect(guestCookieHeader).toContain("HttpOnly");

    const guestCookie = guestCookieHeader!.split(";")[0]!;
    const meRes = await request(app).get("/api/auth/me").set("Cookie", [guestCookie]).expect(200);
    expect(meRes.body.user.name).toBe("Rohan");

    // Tampered cookie is still rejected with 401
    await request(app)
      .get("/api/auth/me")
      .set("Cookie", [`${AUTH_COOKIE_NAME}=tampered.jwt.value`])
      .expect(401);
  });
});
