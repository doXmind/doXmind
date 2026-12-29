import { render, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { onShellCloseRequestedMock } = vi.hoisted(() => ({
  onShellCloseRequestedMock: vi.fn(),
}));

vi.mock("@/lib/shell/close", () => ({
  onShellCloseRequested: onShellCloseRequestedMock,
}));

const translate = (key: string) => key;
vi.mock("next-intl", () => ({ useTranslations: () => translate }));

import { ShellCloseListener } from "@/components/providers";
import { useEditorRefStore } from "@/stores/editor-ref-store";
import { useEditorStore } from "@/stores/editor-store";
import { notify } from "@/lib/notifications";

const handles = (fileId: string, requestSave: () => Promise<boolean>) => ({
  fileId,
  requestSave,
  requestUndo: vi.fn(),
  requestRedo: vi.fn(),
  hasPendingChanges: () => false,
  requestFoldAll: vi.fn(),
  discardPendingChanges: vi.fn(),
});

/** The callback the shell will run when the window is asked to close. */
async function capturedFlush() {
  await waitFor(() => expect(onShellCloseRequestedMock).toHaveBeenCalled());
  return onShellCloseRequestedMock.mock.calls[0][0] as () => Promise<boolean>;
}

describe("ShellCloseListener", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    onShellCloseRequestedMock.mockResolvedValue(() => {});
    useEditorRefStore.setState({ editors: {}, activeEditorId: null });
  });

  it("explains that the window stayed open when saving took too long", async () => {
    const banner = vi.spyOn(notify, "error").mockReturnValue("test");
    try {
      render(<ShellCloseListener />);
      await capturedFlush();
      onShellCloseRequestedMock.mock.calls[0][2]();
      expect(banner).toHaveBeenCalledWith("closeSaveTimeout");
    } finally {
      banner.mockRestore();
    }
  });

  it("keeps the window open if the editor unmounted during a write", async () => {
    const previous = useEditorStore.getState();
    try {
      useEditorStore.setState({ isSaving: true, isDirty: false });
      render(<ShellCloseListener />);
      const flush = await capturedFlush();
      await expect(flush()).resolves.toBe(false);
      useEditorStore.setState({ isSaving: false });
      await expect(flush()).resolves.toBe(true);
    } finally {
      useEditorStore.setState(previous);
    }
  });

  it("saves every open pane before the window closes, not just the focused one", async () => {
    const activeSave = vi.fn(async () => true);
    const otherSave = vi.fn(async () => true);
    useEditorRefStore.getState().registerEditor("pane-a", handles("a", activeSave));
    useEditorRefStore.getState().registerEditor("pane-b", handles("b", otherSave));

    render(<ShellCloseListener />);
    const flush = await capturedFlush();

    await expect(flush()).resolves.toBe(true);
    // The unfocused pane's edits are on screen and unsaved; closing must not drop them.
    expect(activeSave).toHaveBeenCalledTimes(1);
    expect(otherSave).toHaveBeenCalledTimes(1);
  });

  it("keeps the window open when a pane's save is cancelled", async () => {
    useEditorRefStore.getState().registerEditor(
      "pane-a",
      handles("a", async () => true)
    );
    useEditorRefStore.getState().registerEditor(
      "pane-b",
      handles("b", async () => false)
    );

    render(<ShellCloseListener />);
    const flush = await capturedFlush();

    await expect(flush()).resolves.toBe(false);
  });
});
