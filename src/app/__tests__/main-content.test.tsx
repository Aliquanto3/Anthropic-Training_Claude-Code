import { test, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { MainContent } from "@/app/main-content";

vi.mock("@/lib/contexts/file-system-context", () => ({
  FileSystemProvider: ({ children }: any) => <>{children}</>,
  useFileSystem: vi.fn(() => ({
    getAllFiles: () => new Map(),
    refreshTrigger: 0,
    fileSystem: { getNode: () => null },
    selectedFile: null,
    setSelectedFile: vi.fn(),
  })),
}));

vi.mock("@/lib/contexts/chat-context", () => ({
  ChatProvider: ({ children }: any) => <>{children}</>,
  useChat: vi.fn(() => ({
    messages: [],
    input: "",
    handleInputChange: vi.fn(),
    handleSubmit: vi.fn(),
    status: "idle",
  })),
}));

vi.mock("@/components/chat/ChatInterface", () => ({
  ChatInterface: () => <div data-testid="chat-interface">Chat</div>,
}));

vi.mock("@/components/editor/FileTree", () => ({
  FileTree: () => <div data-testid="file-tree">FileTree</div>,
}));

vi.mock("@/components/editor/CodeEditor", () => ({
  CodeEditor: () => <div data-testid="code-editor">CodeEditor</div>,
}));

vi.mock("@/components/preview/PreviewFrame", () => ({
  PreviewFrame: () => <div data-testid="preview-frame">Preview</div>,
}));

vi.mock("@/components/HeaderActions", () => ({
  HeaderActions: () => <div data-testid="header-actions">Actions</div>,
}));

vi.mock("@/components/ui/resizable", () => ({
  ResizablePanelGroup: ({ children, className }: any) => (
    <div className={className}>{children}</div>
  ),
  ResizablePanel: ({ children }: any) => <div>{children}</div>,
  ResizableHandle: () => <div />,
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

test("default view shows preview and hides code editor", () => {
  render(<MainContent />);
  const previewContainer = screen.getByTestId("preview-frame").parentElement;
  expect(previewContainer?.className).not.toContain("hidden");
  const codeContainer = screen.getByTestId("code-editor").closest(".absolute");
  expect(codeContainer?.className).toContain("hidden");
});

test("clicking Code tab shows code editor and hides preview", () => {
  render(<MainContent />);
  fireEvent.click(screen.getByRole("tab", { name: "Code" }));
  const codeContainer = screen.getByTestId("code-editor").closest(".absolute");
  expect(codeContainer?.className).not.toContain("hidden");
  const previewContainer = screen.getByTestId("preview-frame").parentElement;
  expect(previewContainer?.className).toContain("hidden");
});

test("clicking Preview tab restores preview and hides code editor", () => {
  render(<MainContent />);
  fireEvent.click(screen.getByRole("tab", { name: "Code" }));
  fireEvent.click(screen.getByRole("tab", { name: "Preview" }));
  const previewContainer = screen.getByTestId("preview-frame").parentElement;
  expect(previewContainer?.className).not.toContain("hidden");
  const codeContainer = screen.getByTestId("code-editor").closest(".absolute");
  expect(codeContainer?.className).toContain("hidden");
});

test("both components are always mounted (no unmount on tab switch)", () => {
  render(<MainContent />);
  // Both should be in the DOM at all times
  expect(screen.getByTestId("preview-frame")).toBeDefined();
  expect(screen.getByTestId("code-editor")).toBeDefined();

  fireEvent.click(screen.getByRole("tab", { name: "Code" }));
  expect(screen.getByTestId("preview-frame")).toBeDefined();
  expect(screen.getByTestId("code-editor")).toBeDefined();

  fireEvent.click(screen.getByRole("tab", { name: "Preview" }));
  expect(screen.getByTestId("preview-frame")).toBeDefined();
  expect(screen.getByTestId("code-editor")).toBeDefined();
});

test("Preview tab is active by default", () => {
  render(<MainContent />);
  expect(screen.getByRole("tab", { name: "Preview" }).getAttribute("data-state")).toBe("active");
  expect(screen.getByRole("tab", { name: "Code" }).getAttribute("data-state")).toBe("inactive");
});

test("Code tab becomes active after clicking it", () => {
  render(<MainContent />);
  fireEvent.click(screen.getByRole("tab", { name: "Code" }));
  expect(screen.getByRole("tab", { name: "Code" }).getAttribute("data-state")).toBe("active");
  expect(screen.getByRole("tab", { name: "Preview" }).getAttribute("data-state")).toBe("inactive");
});
