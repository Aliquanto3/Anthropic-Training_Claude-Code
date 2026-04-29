// @vitest-environment node
import {
  vi,
  test,
  expect,
  beforeAll,
  beforeEach,
  afterEach,
} from "vitest";
import { jwtVerify } from "jose";

vi.mock("server-only", () => ({}));

const cookieStoreMock = {
  set: vi.fn(),
  get: vi.fn(),
  delete: vi.fn(),
};

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => cookieStoreMock),
}));

const TEST_SECRET = "test-secret-key-for-auth-tests";
const SECRET_BYTES = new TextEncoder().encode(TEST_SECRET);

let createSession: typeof import("../auth").createSession;

beforeAll(async () => {
  // Must be set before auth.ts is imported, since JWT_SECRET is captured at module load.
  process.env.JWT_SECRET = TEST_SECRET;
  ({ createSession } = await import("../auth"));
});

beforeEach(() => {
  cookieStoreMock.set.mockClear();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

function getSetCookieCall() {
  expect(cookieStoreMock.set).toHaveBeenCalledTimes(1);
  const [name, value, options] = cookieStoreMock.set.mock.calls[0] as [
    string,
    string,
    Record<string, unknown>,
  ];
  return { name, value, options };
}

test("createSession stores a cookie named 'auth-token'", async () => {
  await createSession("user-1", "alice@example.com");

  const { name, value } = getSetCookieCall();
  expect(name).toBe("auth-token");
  expect(typeof value).toBe("string");
  // JWT shape: header.payload.signature
  expect(value.split(".")).toHaveLength(3);
});

test("createSession signs a JWT containing the userId and email", async () => {
  await createSession("user-42", "bob@example.com");

  const { value: token } = getSetCookieCall();
  const { payload } = await jwtVerify(token, SECRET_BYTES);
  expect(payload.userId).toBe("user-42");
  expect(payload.email).toBe("bob@example.com");
});

test("createSession also stores expiresAt inside the JWT payload (SessionPayload shape)", async () => {
  await createSession("user-1", "alice@example.com");

  const { value: token } = getSetCookieCall();
  const { payload } = await jwtVerify(token, SECRET_BYTES);
  // Date is JSON-serialized into the JWT, so it round-trips as an ISO string.
  expect(typeof payload.expiresAt).toBe("string");
  expect(Number.isNaN(Date.parse(payload.expiresAt as string))).toBe(false);
});

test("createSession's JWT has issued-at and exactly 7-day expiry claims", async () => {
  const before = Math.floor(Date.now() / 1000);
  await createSession("user-1", "alice@example.com");
  const after = Math.floor(Date.now() / 1000);

  const { value: token } = getSetCookieCall();
  const { payload } = await jwtVerify(token, SECRET_BYTES);

  expect(typeof payload.iat).toBe("number");
  expect(typeof payload.exp).toBe("number");
  const iat = payload.iat as number;
  const exp = payload.exp as number;
  expect(iat).toBeGreaterThanOrEqual(before);
  expect(iat).toBeLessThanOrEqual(after);
  expect(exp - iat).toBe(7 * 24 * 60 * 60);
});

test("createSession sets cookie with httpOnly, sameSite=lax and path='/'", async () => {
  await createSession("user-1", "alice@example.com");

  const { options } = getSetCookieCall();
  expect(options.httpOnly).toBe(true);
  expect(options.sameSite).toBe("lax");
  expect(options.path).toBe("/");
});

test("createSession's cookie expires roughly 7 days from now", async () => {
  const before = Date.now();
  await createSession("user-1", "alice@example.com");

  const { options } = getSetCookieCall();
  const expires = options.expires;
  expect(expires).toBeInstanceOf(Date);

  const diffMs = (expires as Date).getTime() - before;
  const sevenDays = 7 * 24 * 60 * 60 * 1000;
  // 5s tolerance for test scheduling jitter.
  expect(diffMs).toBeGreaterThanOrEqual(sevenDays - 5000);
  expect(diffMs).toBeLessThanOrEqual(sevenDays + 5000);
});

test("createSession sets secure=false when NODE_ENV is not 'production'", async () => {
  vi.stubEnv("NODE_ENV", "development");
  await createSession("user-1", "alice@example.com");

  const { options } = getSetCookieCall();
  expect(options.secure).toBe(false);
});

test("createSession sets secure=true when NODE_ENV is 'production'", async () => {
  vi.stubEnv("NODE_ENV", "production");
  await createSession("user-1", "alice@example.com");

  const { options } = getSetCookieCall();
  expect(options.secure).toBe(true);
});

test("createSession produces a token that fails verification under a different secret", async () => {
  await createSession("user-1", "alice@example.com");

  const { value: token } = getSetCookieCall();
  const wrongSecret = new TextEncoder().encode("a-completely-different-secret");
  await expect(jwtVerify(token, wrongSecret)).rejects.toThrow();
});
