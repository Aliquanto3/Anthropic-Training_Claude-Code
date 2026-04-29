import { test, expect, vi, beforeEach, afterEach } from "vitest";
import { act, renderHook, waitFor, cleanup } from "@testing-library/react";

const pushMock = vi.fn();
const signInActionMock = vi.fn();
const signUpActionMock = vi.fn();
const getAnonWorkDataMock = vi.fn();
const clearAnonWorkMock = vi.fn();
const getProjectsMock = vi.fn();
const createProjectMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock }),
}));

vi.mock("@/actions", () => ({
  signIn: (...args: unknown[]) => signInActionMock(...args),
  signUp: (...args: unknown[]) => signUpActionMock(...args),
}));

vi.mock("@/lib/anon-work-tracker", () => ({
  getAnonWorkData: (...args: unknown[]) => getAnonWorkDataMock(...args),
  clearAnonWork: (...args: unknown[]) => clearAnonWorkMock(...args),
}));

vi.mock("@/actions/get-projects", () => ({
  getProjects: (...args: unknown[]) => getProjectsMock(...args),
}));

vi.mock("@/actions/create-project", () => ({
  createProject: (...args: unknown[]) => createProjectMock(...args),
}));

import { useAuth } from "@/hooks/use-auth";

beforeEach(() => {
  pushMock.mockReset();
  signInActionMock.mockReset();
  signUpActionMock.mockReset();
  getAnonWorkDataMock.mockReset();
  clearAnonWorkMock.mockReset();
  getProjectsMock.mockReset();
  createProjectMock.mockReset();
});

afterEach(() => {
  cleanup();
});

test("returns signIn, signUp, and isLoading from the hook", () => {
  const { result } = renderHook(() => useAuth());

  expect(typeof result.current.signIn).toBe("function");
  expect(typeof result.current.signUp).toBe("function");
  expect(result.current.isLoading).toBe(false);
});

test("signIn returns the action result and toggles isLoading around the call", async () => {
  let resolveSignIn: (value: { success: boolean }) => void = () => {};
  signInActionMock.mockReturnValue(
    new Promise<{ success: boolean }>((resolve) => {
      resolveSignIn = resolve;
    })
  );
  getAnonWorkDataMock.mockReturnValue(null);
  getProjectsMock.mockResolvedValue([{ id: "proj-1" }]);

  const { result } = renderHook(() => useAuth());

  let signInPromise!: Promise<{ success: boolean; error?: string }>;
  act(() => {
    signInPromise = result.current.signIn("alice@example.com", "secretpw1");
  });

  await waitFor(() => expect(result.current.isLoading).toBe(true));

  await act(async () => {
    resolveSignIn({ success: false });
    await signInPromise;
  });

  await expect(signInPromise).resolves.toEqual({ success: false });
  expect(signInActionMock).toHaveBeenCalledWith("alice@example.com", "secretpw1");
  expect(result.current.isLoading).toBe(false);
});

test("signIn does not navigate or touch projects when the action fails", async () => {
  signInActionMock.mockResolvedValue({ success: false, error: "bad creds" });

  const { result } = renderHook(() => useAuth());

  let response: { success: boolean; error?: string } | undefined;
  await act(async () => {
    response = await result.current.signIn("a@b.com", "password1");
  });

  expect(response).toEqual({ success: false, error: "bad creds" });
  expect(getAnonWorkDataMock).not.toHaveBeenCalled();
  expect(getProjectsMock).not.toHaveBeenCalled();
  expect(createProjectMock).not.toHaveBeenCalled();
  expect(pushMock).not.toHaveBeenCalled();
});

test("signIn promotes anonymous work into a new project and navigates to it", async () => {
  signInActionMock.mockResolvedValue({ success: true });
  const anonMessages = [{ role: "user", content: "hi" }];
  const anonFsData = { "/App.jsx": "export default () => null" };
  getAnonWorkDataMock.mockReturnValue({
    messages: anonMessages,
    fileSystemData: anonFsData,
  });
  createProjectMock.mockResolvedValue({ id: "proj-from-anon" });

  const { result } = renderHook(() => useAuth());

  await act(async () => {
    await result.current.signIn("alice@example.com", "secretpw1");
  });

  expect(createProjectMock).toHaveBeenCalledTimes(1);
  const createArg = createProjectMock.mock.calls[0][0];
  expect(createArg.messages).toBe(anonMessages);
  expect(createArg.data).toBe(anonFsData);
  expect(typeof createArg.name).toBe("string");
  expect(createArg.name).toMatch(/^Design from /);

  expect(clearAnonWorkMock).toHaveBeenCalledTimes(1);
  expect(getProjectsMock).not.toHaveBeenCalled();
  expect(pushMock).toHaveBeenCalledWith("/proj-from-anon");
});

test("signIn ignores anon work when messages are empty and falls back to existing projects", async () => {
  signInActionMock.mockResolvedValue({ success: true });
  getAnonWorkDataMock.mockReturnValue({ messages: [], fileSystemData: {} });
  getProjectsMock.mockResolvedValue([
    { id: "newest" },
    { id: "older" },
  ]);

  const { result } = renderHook(() => useAuth());

  await act(async () => {
    await result.current.signIn("alice@example.com", "secretpw1");
  });

  expect(createProjectMock).not.toHaveBeenCalled();
  expect(clearAnonWorkMock).not.toHaveBeenCalled();
  expect(getProjectsMock).toHaveBeenCalledTimes(1);
  expect(pushMock).toHaveBeenCalledWith("/newest");
});

test("signIn redirects to the user's most recent project when there is no anon work", async () => {
  signInActionMock.mockResolvedValue({ success: true });
  getAnonWorkDataMock.mockReturnValue(null);
  getProjectsMock.mockResolvedValue([
    { id: "most-recent" },
    { id: "older" },
  ]);

  const { result } = renderHook(() => useAuth());

  await act(async () => {
    await result.current.signIn("alice@example.com", "secretpw1");
  });

  expect(getProjectsMock).toHaveBeenCalledTimes(1);
  expect(createProjectMock).not.toHaveBeenCalled();
  expect(pushMock).toHaveBeenCalledWith("/most-recent");
});

test("signIn creates a fresh project when the user has none and no anon work", async () => {
  signInActionMock.mockResolvedValue({ success: true });
  getAnonWorkDataMock.mockReturnValue(null);
  getProjectsMock.mockResolvedValue([]);
  createProjectMock.mockResolvedValue({ id: "brand-new" });

  const randomSpy = vi.spyOn(Math, "random").mockReturnValue(0.42);

  const { result } = renderHook(() => useAuth());

  await act(async () => {
    await result.current.signIn("alice@example.com", "secretpw1");
  });

  expect(createProjectMock).toHaveBeenCalledTimes(1);
  const createArg = createProjectMock.mock.calls[0][0];
  expect(createArg.messages).toEqual([]);
  expect(createArg.data).toEqual({});
  expect(createArg.name).toBe(`New Design #${~~(0.42 * 100000)}`);
  expect(pushMock).toHaveBeenCalledWith("/brand-new");

  randomSpy.mockRestore();
});

test("signIn resets isLoading even if signInAction throws", async () => {
  signInActionMock.mockRejectedValue(new Error("network down"));

  const { result } = renderHook(() => useAuth());

  await act(async () => {
    await expect(
      result.current.signIn("alice@example.com", "secretpw1")
    ).rejects.toThrow("network down");
  });

  expect(result.current.isLoading).toBe(false);
  expect(pushMock).not.toHaveBeenCalled();
});

test("signIn resets isLoading even if a downstream call throws", async () => {
  signInActionMock.mockResolvedValue({ success: true });
  getAnonWorkDataMock.mockReturnValue(null);
  getProjectsMock.mockRejectedValue(new Error("db unreachable"));

  const { result } = renderHook(() => useAuth());

  await act(async () => {
    await expect(
      result.current.signIn("alice@example.com", "secretpw1")
    ).rejects.toThrow("db unreachable");
  });

  expect(result.current.isLoading).toBe(false);
  expect(pushMock).not.toHaveBeenCalled();
});

test("signUp returns the action result and forwards credentials", async () => {
  signUpActionMock.mockResolvedValue({ success: false, error: "taken" });

  const { result } = renderHook(() => useAuth());

  let response: { success: boolean; error?: string } | undefined;
  await act(async () => {
    response = await result.current.signUp("new@example.com", "longpassword");
  });

  expect(response).toEqual({ success: false, error: "taken" });
  expect(signUpActionMock).toHaveBeenCalledWith("new@example.com", "longpassword");
  expect(pushMock).not.toHaveBeenCalled();
  expect(result.current.isLoading).toBe(false);
});

test("signUp runs the post-signin handoff on success (anon work path)", async () => {
  signUpActionMock.mockResolvedValue({ success: true });
  const anonMessages = [{ role: "user", content: "scaffold" }];
  const anonFsData = { "/App.jsx": "export default () => null" };
  getAnonWorkDataMock.mockReturnValue({
    messages: anonMessages,
    fileSystemData: anonFsData,
  });
  createProjectMock.mockResolvedValue({ id: "after-signup" });

  const { result } = renderHook(() => useAuth());

  await act(async () => {
    await result.current.signUp("new@example.com", "longpassword");
  });

  expect(createProjectMock).toHaveBeenCalledTimes(1);
  expect(clearAnonWorkMock).toHaveBeenCalledTimes(1);
  expect(pushMock).toHaveBeenCalledWith("/after-signup");
});

test("signUp resets isLoading when the action throws", async () => {
  signUpActionMock.mockRejectedValue(new Error("boom"));

  const { result } = renderHook(() => useAuth());

  await act(async () => {
    await expect(
      result.current.signUp("new@example.com", "longpassword")
    ).rejects.toThrow("boom");
  });

  expect(result.current.isLoading).toBe(false);
});

test("isLoading is true while signUp is in flight and clears after it resolves", async () => {
  let resolveSignUp: (value: { success: boolean }) => void = () => {};
  signUpActionMock.mockReturnValue(
    new Promise<{ success: boolean }>((resolve) => {
      resolveSignUp = resolve;
    })
  );

  const { result } = renderHook(() => useAuth());

  let signUpPromise!: Promise<{ success: boolean; error?: string }>;
  act(() => {
    signUpPromise = result.current.signUp("new@example.com", "longpassword");
  });

  await waitFor(() => expect(result.current.isLoading).toBe(true));

  await act(async () => {
    resolveSignUp({ success: false });
    await signUpPromise;
  });

  expect(result.current.isLoading).toBe(false);
});
