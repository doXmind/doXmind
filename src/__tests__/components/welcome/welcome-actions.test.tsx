import { NextIntlClientProvider } from "next-intl";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WelcomeScreen } from "@/components/welcome-screen";
import type { DroppedPath } from "@/lib/native-dialog";
import en from "@/messages/en.json";
import { useFileStore } from "@/stores/file-store";

describe("Welcome file choices", () => {
  beforeEach(() => {
    useFileStore.getState().closeOpened();
    useFileStore.setState({
      recents: [
        { kind: "folder", path: "/work/Study" },
        { kind: "file", path: "/notes/First.md" },
        { kind: "file", path: "/notes/Second.md" },
      ],
    });
    window.history.replaceState({}, "", "/editor");
  });
  afterEach(() => vi.unstubAllGlobals());

  function showWelcome() {
    const first = Promise.withResolvers<{ markdown: string }>();
    const second = Promise.withResolvers<{ markdown: string }>();
    const dropped = Promise.withResolvers<DroppedPath>();
    const read = vi.fn((path: string) => (path === "First.md" ? first : second).promise);
    vi.stubGlobal("__DOXMIND_DESKTOP__", {
      platform: "macos",
      listen: vi.fn(() => vi.fn()),
      getPathForFile: (file: File) => `/notes/${file.name}`,
      invoke: async (command: string, args: { path: string; root: string }) => {
        if (command === "doc_read") return { ...(await read(args.path)), meta: {} };
        if (command === "resolve_dropped_path") return dropped.promise;
        if (command === "workspace_scan") return { root: args.root, documents: [] };
      },
    });
    const { unmount } = render(
      <NextIntlClientProvider locale="en" messages={en} timeZone="UTC">
        <WelcomeScreen />
      </NextIntlClientProvider>
    );
    return { first, second, read, dropped, unmount };
  }

  function drop(name: string) {
    fireEvent.drop(screen.getByRole("heading", { level: 1 }), {
      dataTransfer: { types: ["Files"], files: [new File([], name)] },
    });
  }

  it("reads the same recent file only once while opening it", async () => {
    const { first, read } = showWelcome();
    const row = screen.getByTitle("/notes/First.md");
    fireEvent.click(row);
    fireEvent.click(row);
    await act(async () => first.resolve({ markdown: "First" }));
    expect(read).toHaveBeenCalledOnce();
    expect(useFileStore.getState().openFilePath).toBe("/notes/First.md");
  });

  it("keeps a newer draft active when a slow recent file finishes reading", async () => {
    const { first } = showWelcome();
    fireEvent.click(screen.getByTitle("/notes/First.md"));
    fireEvent.click(screen.getByRole("button", { name: "New page" }));
    const draft = useFileStore.getState().currentFileId;
    expect(draft).toMatch(/^transient-/);
    act(() => useFileStore.getState().setTransientMarkdown("Keep writing"));
    await act(async () => first.resolve({ markdown: "First" }));
    expect(useFileStore.getState()).toMatchObject({
      currentFileId: draft,
      openFilePath: null,
      transientFile: { content: "Keep writing" },
    });
  });

  it("opens the most recently chosen file even when the earlier read finishes first", async () => {
    const { first, second } = showWelcome();
    fireEvent.click(screen.getByTitle("/notes/First.md"));
    fireEvent.click(screen.getByTitle("/notes/Second.md"));
    await act(async () => first.resolve({ markdown: "First" }));
    await act(async () => second.resolve({ markdown: "Second" }));
    expect(useFileStore.getState().openFilePath).toBe("/notes/Second.md");
  });

  it("abandons a pending read after leaving the welcome screen", async () => {
    const { first, unmount } = showWelcome();
    fireEvent.click(screen.getByTitle("/notes/First.md"));
    unmount();
    await act(async () => first.resolve({ markdown: "First" }));
    expect(useFileStore.getState().openFilePath).toBeNull();
  });

  it("does not replace a new draft after resolving a dropped folder", async () => {
    const { dropped } = showWelcome();
    drop("Archive");
    fireEvent.click(screen.getByRole("button", { name: "New page" }));
    await act(async () => dropped.resolve({ path: "/notes/Archive", isDirectory: true }));
    expect(useFileStore.getState().currentFileId).toMatch(/^transient-/);
  });

  it("does not replace a new draft after reading a dropped file", async () => {
    const { dropped, read, first } = showWelcome();
    drop("First.md");
    await act(async () => dropped.resolve({ path: "/notes/First.md", isDirectory: false }));
    expect(read).toHaveBeenCalledWith("First.md");
    fireEvent.click(screen.getByRole("button", { name: "New page" }));
    await act(async () => first.resolve({ markdown: "First" }));
    expect(useFileStore.getState().currentFileId).toMatch(/^transient-/);
  });

  it("cancels a drop when a recent workspace is chosen", async () => {
    const { dropped } = showWelcome();
    drop("Archive");
    fireEvent.click(screen.getByTitle("/work/Study"));
    await act(async () => dropped.resolve({ path: "/notes/Archive", isDirectory: true }));
    expect(useFileStore.getState().rootPath).toBe("/work/Study");
  });

  it("cancels a file read when opening the folder picker", async () => {
    const { first } = showWelcome();
    fireEvent.click(screen.getByTitle("/notes/First.md"));
    fireEvent.click(screen.getByRole("button", { name: "Open Folder" }));
    await act(async () => first.resolve({ markdown: "First" }));
    expect(useFileStore.getState().openFilePath).toBeNull();
  });
});
