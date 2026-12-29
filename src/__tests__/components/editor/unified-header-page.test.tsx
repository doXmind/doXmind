import { NextIntlClientProvider } from "next-intl";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { UnifiedHeader } from "@/components/editor/unified-header";
import { eventBus } from "@/lib/events";
import en from "@/messages/en.json";
import { useEditorRefStore } from "@/stores/editor-ref-store";
import { useEditorStore } from "@/stores/editor-store";
import { useFileStore } from "@/stores/file-store";
import type { FileItem } from "@/types";

const copyPageMarkdownSourceMock = vi.hoisted(() => vi.fn().mockResolvedValue(null));

vi.mock("@/lib/markdown-source-copy", () => ({
  copyPageMarkdownSource: copyPageMarkdownSourceMock,
}));

const page: FileItem = {
  id: "page-1",
  name: "Page.md",
  content: "Draft\n",
  isFolder: false,
  parentId: null,
  position: 0,
  isFavorite: false,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  wordCount: 1,
  preview: "Draft",
  documentType: "markdown",
};

function renderHeader() {
  return render(
    <NextIntlClientProvider locale="en" messages={en} timeZone="UTC">
      <UnifiedHeader />
    </NextIntlClientProvider>
  );
}

describe("UnifiedHeader Page safety", () => {
  beforeEach(() => {
    vi.stubGlobal("__DOXMIND_DESKTOP__", {
      platform: "macos",
      invoke: vi.fn(),
      listen: vi.fn(() => vi.fn()),
      getPathForFile: vi.fn(() => null),
    });
    copyPageMarkdownSourceMock.mockClear();
    useFileStore.setState({
      files: [page],
      currentFileId: page.id,
      openTabIds: [page.id],
      openTarget: "folder",
      rootPath: "/workspace",
    });
    useEditorStore.setState({ isDirty: true, isSaving: false });
    useEditorRefStore.setState({ requestSave: null, discardPendingChanges: null });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("opens references from the header without taking focus away from the writing selection", async () => {
    const user = userEvent.setup();
    const listener = vi.fn();
    const off = eventBus.on("page:references", listener);
    const writing = document.createElement("textarea");
    document.body.append(writing);
    try {
      useFileStore.setState({
        files: [
          {
            ...page,
            storageHandle: { mode: "disk", id: page.id, kind: "document", relPath: "Page.md" },
          },
        ],
      });
      renderHeader();
      const button = screen.getByRole("button", { name: "View references" });
      expect(button.querySelector("svg")).toHaveAttribute("data-glyph", "References");
      expect(screen.getByRole("tab", { selected: true }).querySelector("svg")).toHaveAttribute(
        "data-glyph",
        "FileTextSelected"
      );
      expect(button).toHaveAttribute("aria-haspopup", "dialog");
      writing.focus();
      await user.click(button);
      expect(writing).toHaveFocus();
      expect(listener).toHaveBeenCalledExactlyOnceWith(page.id);
    } finally {
      off();
      writing.remove();
    }
  });

  it("omits the reference action when a Page has no workspace path", () => {
    renderHeader();
    expect(screen.queryByRole("button", { name: "View references" })).not.toBeInTheDocument();
  });

  it("routes the header Save action through the mounted editor", async () => {
    const user = userEvent.setup();
    const requestSave = vi.fn().mockResolvedValue(true);
    useEditorRefStore.setState({ requestSave });
    renderHeader();

    await user.click(screen.getByLabelText("More actions"));
    await user.click(screen.getByRole("menuitem", { name: /^Save/ }));

    expect(requestSave).toHaveBeenCalledOnce();
  });

  it("offers an exact Markdown source-copy action in the desktop shell", async () => {
    const user = userEvent.setup();
    renderHeader();

    await user.click(screen.getByLabelText("More actions"));
    await user.click(await screen.findByRole("menuitem", { name: "Copy Markdown Source" }));

    expect(copyPageMarkdownSourceMock).toHaveBeenCalledWith(page.id, "Copy Markdown Source");
  });

  it("cancels pending editor writes before a confirmed discard closes the Page", async () => {
    const user = userEvent.setup();
    const discardPendingChanges = vi.fn(() => {
      expect(useFileStore.getState().currentFileId).toBe(page.id);
    });
    // Registered as a real editor rather than stubbed onto the mirror: the discard is looked
    // up by Page now, so that closing the other pane's tab cannot discard the focused one.
    useEditorRefStore.getState().registerEditor("pane-left", {
      fileId: page.id,
      requestSave: vi.fn(async () => true),
      requestUndo: vi.fn(),
      requestRedo: vi.fn(),
      hasPendingChanges: () => false,
      requestFoldAll: vi.fn(),
      discardPendingChanges,
    });
    renderHeader();

    await user.click(screen.getByLabelText("Close"));
    await user.click(screen.getByRole("button", { name: "Don't Save" }));

    expect(discardPendingChanges).toHaveBeenCalledOnce();
    expect(useFileStore.getState().currentFileId).toBeNull();
  });

  it("reorders tabs from the dragged tab's native drag payload", () => {
    useFileStore.setState({
      files: [page, { ...page, id: "page-2", name: "Second.md" }],
      currentFileId: page.id,
      openTabIds: [page.id, "page-2"],
    });
    useEditorStore.setState({ isDirty: false, isSaving: false });
    renderHeader();

    const tabs = screen.getAllByRole("tab");
    const values = new Map<string, string>();
    const dataTransfer = {
      effectAllowed: "none",
      dropEffect: "none",
      setData: (type: string, value: string) => values.set(type, value),
      getData: (type: string) => values.get(type) ?? "",
    };
    fireEvent.dragStart(tabs[0], { dataTransfer });
    fireEvent.dragOver(tabs[1], { dataTransfer });
    fireEvent.drop(tabs[1], { dataTransfer });

    expect(values.has("text/plain")).toBe(false);
    expect(useFileStore.getState().openTabIds).toEqual(["page-2", page.id]);
  });

  it("moves tab focus before committing a switch and closes the focused control by keyboard", async () => {
    const user = userEvent.setup();
    useFileStore.setState({
      files: [page, { ...page, id: "page-2", name: "Second.md" }],
      openTabIds: [page.id, "page-2"],
      loadedContentIds: new Set(),
    });
    useEditorStore.setState({ isDirty: false, isSaving: false });
    renderHeader();
    const [first, second] = screen.getAllByRole("tab");
    first.focus();
    await user.keyboard("{ArrowLeft}");
    expect(second).toHaveFocus();
    expect(first).toHaveAttribute("aria-selected", "true");
    await user.keyboard("{Home}");
    expect(first).toHaveFocus();
    await user.keyboard("{End}{Enter}");
    expect(second).toHaveAttribute("aria-selected", "true");
    await user.tab();
    expect(screen.getAllByRole("button", { name: "Close" })[1]).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(useFileStore.getState().openTabIds).toEqual([page.id]);
    expect(first).toHaveFocus();
  });

  it("keeps the tab menu inside the window and returns focus on Escape", async () => {
    const user = userEvent.setup();
    renderHeader();
    const tab = screen.getByRole("tab");
    tab.focus();
    fireEvent.contextMenu(tab, { clientX: window.innerWidth - 3, clientY: 20 });
    const menu = await screen.findByRole("menu", { name: "Tab actions" });
    expect(parseFloat(menu.style.left) + 192).toBeLessThan(window.innerWidth);
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("menuitem", { name: "Close" })).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).toBeNull();
    expect(tab).toHaveFocus();
  });
});
