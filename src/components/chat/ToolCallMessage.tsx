"use client";

import { Loader2 } from "lucide-react";

export interface ToolInvocationLike {
  toolName: string;
  args?: Record<string, unknown>;
  state: string;
  result?: unknown;
}

export interface ToolCallDescription {
  verb: string;
  name?: string;
  newName?: string;
}

const VERBS: Record<string, [present: string, past: string]> = {
  create: ["Creating", "Created"],
  edit: ["Editing", "Edited"],
  read: ["Reading", "Read"],
  undo: ["Undoing edit to", "Undid edit to"],
  rename: ["Renaming", "Renamed"],
  delete: ["Deleting", "Deleted"],
  update: ["Updating", "Updated"],
};

function build(
  key: keyof typeof VERBS,
  isDone: boolean,
  name: string | undefined,
  newName?: string
): ToolCallDescription {
  const verb = isDone ? VERBS[key][1] : VERBS[key][0];
  if (name && newName) return { verb, name, newName };
  if (name) return { verb, name };
  return { verb: `${verb} file` };
}

export function describeToolCall(
  toolInvocation: ToolInvocationLike,
  isDone: boolean
): ToolCallDescription {
  const args = (toolInvocation.args ?? {}) as Record<string, unknown>;
  const command = typeof args.command === "string" ? args.command : undefined;
  const name = baseName(args.path);

  if (toolInvocation.toolName === "str_replace_editor") {
    switch (command) {
      case "create":
        return build("create", isDone, name);
      case "str_replace":
      case "insert":
        return build("edit", isDone, name);
      case "view":
        return build("read", isDone, name);
      case "undo_edit":
        return build("undo", isDone, name);
      default:
        return build("update", isDone, name);
    }
  }

  if (toolInvocation.toolName === "file_manager") {
    const newName = baseName(args.new_path);
    switch (command) {
      case "rename":
        return build("rename", isDone, name, newName);
      case "delete":
        return build("delete", isDone, name);
      default:
        return build("update", isDone, name);
    }
  }

  return { verb: toolInvocation.toolName };
}

export interface ToolCallMessageProps {
  toolInvocation: ToolInvocationLike;
}

export function ToolCallMessage({ toolInvocation }: ToolCallMessageProps) {
  const isDone =
    toolInvocation.state === "result" && toolInvocation.result !== undefined;
  const description = describeToolCall(toolInvocation, isDone);

  return (
    <div
      data-testid="tool-call-message"
      data-state={isDone ? "done" : "pending"}
      className="inline-flex items-center gap-2 mt-2 px-3 py-1.5 bg-neutral-50 rounded-lg text-xs border border-neutral-200"
    >
      {isDone ? (
        <div
          data-testid="tool-call-status-done"
          className="w-2 h-2 rounded-full bg-emerald-500"
        />
      ) : (
        <Loader2
          data-testid="tool-call-status-pending"
          className="w-3 h-3 animate-spin text-blue-600"
        />
      )}
      <span className="text-neutral-700">
        {description.verb}
        {description.name ? (
          <>
            {" "}
            <code className="font-mono text-neutral-900">
              {description.name}
            </code>
          </>
        ) : null}
        {description.newName ? (
          <>
            {" → "}
            <code className="font-mono text-neutral-900">
              {description.newName}
            </code>
          </>
        ) : null}
      </span>
    </div>
  );
}

function baseName(value: unknown): string | undefined {
  if (typeof value !== "string" || value.length === 0) return undefined;
  const trimmed = value.replace(/\/+$/, "");
  if (!trimmed) return undefined;
  const parts = trimmed.split("/").filter(Boolean);
  return parts.length > 0 ? parts[parts.length - 1] : undefined;
}
