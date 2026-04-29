import { test, expect, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import {
  ToolCallMessage,
  describeToolCall,
  type ToolInvocationLike,
} from "../ToolCallMessage";

afterEach(() => {
  cleanup();
});

function makeInvocation(
  overrides: Partial<ToolInvocationLike> = {}
): ToolInvocationLike {
  return {
    toolName: "str_replace_editor",
    args: {},
    state: "call",
    ...overrides,
  };
}

// ---- describeToolCall (pure helper) ----

test("describeToolCall: str_replace_editor create → 'Creating <name>' while pending", () => {
  const desc = describeToolCall(
    makeInvocation({ args: { command: "create", path: "/App.jsx" } }),
    false
  );
  expect(desc).toEqual({ verb: "Creating", name: "App.jsx" });
});

test("describeToolCall: str_replace_editor create → 'Created <name>' when done", () => {
  const desc = describeToolCall(
    makeInvocation({ args: { command: "create", path: "/App.jsx" } }),
    true
  );
  expect(desc).toEqual({ verb: "Created", name: "App.jsx" });
});

test("describeToolCall: str_replace_editor str_replace → 'Editing <name>'", () => {
  const desc = describeToolCall(
    makeInvocation({
      args: { command: "str_replace", path: "/components/Card.tsx" },
    }),
    false
  );
  expect(desc).toEqual({ verb: "Editing", name: "Card.tsx" });
});

test("describeToolCall: str_replace_editor insert is treated as an edit", () => {
  const desc = describeToolCall(
    makeInvocation({
      args: { command: "insert", path: "/App.jsx" },
    }),
    true
  );
  expect(desc).toEqual({ verb: "Edited", name: "App.jsx" });
});

test("describeToolCall: str_replace_editor view → 'Reading <name>'", () => {
  const desc = describeToolCall(
    makeInvocation({ args: { command: "view", path: "/index.tsx" } }),
    false
  );
  expect(desc).toEqual({ verb: "Reading", name: "index.tsx" });
});

test("describeToolCall: str_replace_editor undo_edit → 'Undoing edit to <name>'", () => {
  const desc = describeToolCall(
    makeInvocation({
      args: { command: "undo_edit", path: "/App.jsx" },
    }),
    false
  );
  expect(desc).toEqual({ verb: "Undoing edit to", name: "App.jsx" });
});

test("describeToolCall: file_manager rename includes both old and new name", () => {
  const desc = describeToolCall(
    makeInvocation({
      toolName: "file_manager",
      args: {
        command: "rename",
        path: "/components/Old.tsx",
        new_path: "/components/New.tsx",
      },
    }),
    true
  );
  expect(desc).toEqual({
    verb: "Renamed",
    name: "Old.tsx",
    newName: "New.tsx",
  });
});

test("describeToolCall: file_manager delete → 'Deleting <name>'", () => {
  const desc = describeToolCall(
    makeInvocation({
      toolName: "file_manager",
      args: { command: "delete", path: "/components/Card.tsx" },
    }),
    false
  );
  expect(desc).toEqual({ verb: "Deleting", name: "Card.tsx" });
});

test("describeToolCall: falls back to 'Creating file' when path is missing", () => {
  const desc = describeToolCall(
    makeInvocation({ args: { command: "create" } }),
    false
  );
  expect(desc).toEqual({ verb: "Creating file" });
});

test("describeToolCall: unknown tool name falls back to the raw tool name", () => {
  const desc = describeToolCall(
    makeInvocation({ toolName: "some_other_tool", args: {} }),
    false
  );
  expect(desc).toEqual({ verb: "some_other_tool" });
});

test("describeToolCall: nested paths show only the basename", () => {
  const desc = describeToolCall(
    makeInvocation({
      args: { command: "create", path: "/src/components/forms/Input.tsx" },
    }),
    false
  );
  expect(desc.name).toBe("Input.tsx");
});

test("describeToolCall: trailing slashes are trimmed before extracting basename", () => {
  const desc = describeToolCall(
    makeInvocation({
      toolName: "file_manager",
      args: { command: "delete", path: "/src/components/" },
    }),
    false
  );
  expect(desc.name).toBe("components");
});

// ---- ToolCallMessage component ----

test("ToolCallMessage shows pending spinner and present-tense verb while in flight", () => {
  render(
    <ToolCallMessage
      toolInvocation={makeInvocation({
        args: { command: "create", path: "/App.jsx" },
        state: "call",
      })}
    />
  );

  expect(screen.getByTestId("tool-call-message").getAttribute("data-state")).toBe(
    "pending"
  );
  expect(screen.getByTestId("tool-call-status-pending")).toBeDefined();
  expect(screen.queryByTestId("tool-call-status-done")).toBeNull();
  expect(screen.getByText(/Creating/)).toBeDefined();
  expect(screen.getByText("App.jsx")).toBeDefined();
});

test("ToolCallMessage shows done indicator and past-tense verb when result has arrived", () => {
  render(
    <ToolCallMessage
      toolInvocation={makeInvocation({
        args: { command: "create", path: "/App.jsx" },
        state: "result",
        result: "Success",
      })}
    />
  );

  expect(screen.getByTestId("tool-call-message").getAttribute("data-state")).toBe(
    "done"
  );
  expect(screen.getByTestId("tool-call-status-done")).toBeDefined();
  expect(screen.queryByTestId("tool-call-status-pending")).toBeNull();
  expect(screen.getByText(/Created/)).toBeDefined();
  expect(screen.getByText("App.jsx")).toBeDefined();
});

test("ToolCallMessage stays pending if state is 'result' but no result value yet", () => {
  render(
    <ToolCallMessage
      toolInvocation={makeInvocation({
        args: { command: "create", path: "/App.jsx" },
        state: "result",
      })}
    />
  );

  expect(screen.getByTestId("tool-call-message").getAttribute("data-state")).toBe(
    "pending"
  );
});

test("ToolCallMessage renders rename with both old and new file names", () => {
  render(
    <ToolCallMessage
      toolInvocation={makeInvocation({
        toolName: "file_manager",
        args: {
          command: "rename",
          path: "/components/Old.tsx",
          new_path: "/components/New.tsx",
        },
        state: "result",
        result: { success: true },
      })}
    />
  );

  expect(screen.getByText(/Renamed/)).toBeDefined();
  expect(screen.getByText("Old.tsx")).toBeDefined();
  expect(screen.getByText("New.tsx")).toBeDefined();
  expect(screen.getByText(/→/)).toBeDefined();
});

test("ToolCallMessage no longer surfaces the raw tool name for known tools", () => {
  render(
    <ToolCallMessage
      toolInvocation={makeInvocation({
        args: { command: "create", path: "/App.jsx" },
        state: "result",
        result: "Success",
      })}
    />
  );

  expect(screen.queryByText("str_replace_editor")).toBeNull();
});
