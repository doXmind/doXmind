import { NextIntlClientProvider } from "next-intl";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { WorkspaceSwitcher } from "@/components/sidebar/workspace-switcher";
import { useEditorRefStore } from "@/stores/editor-ref-store";
import { useLayoutStore } from "@/stores/layout-store";
import { useEditorStore } from "@/stores/editor-store";
import { useFileStore } from "@/stores/file-store";
import en from "@/messages/en.json";

function renderSwitcher() {
  return render(
    <NextIntlClientProvider locale="en" messages={en} timeZone="UTC">
      <WorkspaceSwitcher label="Notes" />
    </NextIntlClientProvider>
  );
}

describe("WorkspaceSwitcher close folder", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    useLayoutStore.setState({ autosaveEnabled: true });
    useEditorRefStore.setState(useEditorRefStore.getInitialState());
    useEditorStore.setState(useEditorStore.getInitialState());
  });

  beforeEach(() => {
    useLayoutStore.setState({ autosaveEnabled: false });
    useFileStore.setState({
      openTarget: "folder",
      rootPath: "/workspace",
      recents: [{ kind: "folder", path: "/other" }],
      openFilePath: null,
      currentFileId: "page-1",
      openTabIds: ["page-1"],
      files: [
        {
          id: "page-1",
          name: "Draft.md",
          content: "draft",
          isFolder: false,
          parentId: null,
          position: 0,
          isFavorite: false,
          createdAt: "2026-01-01T00:00:00Z",
          updatedAt: "2026-01-01T00:00:00Z",
          wordCount: 1,
          preview: "draft",
          documentType: "markdown",
        },
      ],
    });
    useEditorStore.setState({ isDirty: true });
    useEditorRefStore.setState({
      requestSave: vi.fn().mockResolvedValue(false),
      discardPendingChanges: vi.fn(),
    });
  });

  it("offers to save on a same-window recent and lets Cancel leave the draft intact", async () => {
    const user = userEvent.setup();
    const open = vi.spyOn(useFileStore.getState(), "openFolder").mockResolvedValue(undefined);
    renderSwitcher();
    await user.click(screen.getByRole("button", { name: "Switch workspace" }));
    await user.click(screen.getByText("other"));
    expect(screen.getByRole("dialog")).toHaveTextContent("Draft.md");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(open).not.toHaveBeenCalled();
    expect(useEditorRefStore.getState().requestSave).not.toHaveBeenCalled();
    expect(useEditorRefStore.getState().discardPendingChanges).not.toHaveBeenCalled();
    expect(useEditorStore.getState().isDirty).toBe(true);
  });

  it("only opens the recent after a successful save", async () => {
    const user = userEvent.setup();
    const open = vi.spyOn(useFileStore.getState(), "openFolder").mockResolvedValue(undefined);
    const requestSave = vi.fn(async () => {
      useEditorStore.setState({ isDirty: false });
      return true;
    });
    useEditorRefStore.setState({ requestSave });
    renderSwitcher();
    await user.click(screen.getByRole("button", { name: "Switch workspace" }));
    await user.click(screen.getByText("other"));
    expect(open).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(requestSave).toHaveBeenCalledOnce();
    expect(open).toHaveBeenCalledWith("/other");
  });

  it("checks the other pane even when the active pane reports clean", async () => {
    const user = userEvent.setup();
    const open = vi.spyOn(useFileStore.getState(), "openFolder").mockResolvedValue(undefined);
    const save = vi.fn().mockResolvedValue(false);
    useEditorStore.setState({ isDirty: false });
    useEditorRefStore.getState().registerEditor("other", {
      fileId: "page-1",
      hasPendingChanges: () => true,
      requestSave: save,
      discardPendingChanges: vi.fn(),
      requestUndo: vi.fn(),
      requestRedo: vi.fn(),
      requestFoldAll: vi.fn(),
    });
    renderSwitcher();
    await user.click(screen.getByRole("button", { name: "Switch workspace" }));
    await user.click(screen.getByText("other"));
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(save).toHaveBeenCalledOnce();
    expect(open).not.toHaveBeenCalled();
  });

  it("keeps the workspace open when closing is cancelled or saving is declined", async () => {
    const user = userEvent.setup();
    renderSwitcher();
    await user.click(screen.getByRole("button", { name: "Switch workspace" }));
    await user.click(screen.getByRole("menuitem", { name: "Close Folder" }));

    expect(screen.getByRole("dialog")).toHaveTextContent("Draft.md");
    expect(useFileStore.getState().openTarget).toBe("folder");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(useFileStore.getState().openTarget).toBe("folder");
    expect(useEditorRefStore.getState().requestSave).toHaveBeenCalledOnce();
  });

  it("discards only after the user chooses Don't Save", async () => {
    const user = userEvent.setup();
    renderSwitcher();
    await user.click(screen.getByRole("button", { name: "Switch workspace" }));
    await user.click(screen.getByRole("menuitem", { name: "Close Folder" }));
    await user.click(screen.getByRole("button", { name: "Don't Save" }));

    expect(useEditorRefStore.getState().discardPendingChanges).toHaveBeenCalledOnce();
    expect(useFileStore.getState().openTarget).toBe("none");
  });
});
