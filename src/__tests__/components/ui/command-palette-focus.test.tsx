import { NextIntlClientProvider } from "next-intl";
import { fireEvent, render, screen } from "@testing-library/react";
import { eventBus } from "@/lib/events";
import { useEditorKeyboardShortcuts } from "@/hooks/use-editor-keyboard-shortcuts";
import { useHotkeysStore } from "@/stores/hotkeys-store";
import type { FileItem } from "@/types";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { CommandPalette } from "@/components/ui/command-palette";
import { useFileStore } from "@/stores/file-store";
import en from "@/messages/en.json";

/**
 * The palette must take focus on the commit that renders it.
 *
 * It used to render `null` on its first commit — a `mounted` state flag flipped
 * in an effect, the usual client-only guard for `createPortal` — and schedule
 * its auto-focus in a `requestAnimationFrame`. So the focus callback and the
 * re-render that actually put the input in the DOM were two independent pieces
 * of work racing each other, and the callback ran once with no retry: lose the
 * race and focus was dropped for good. The dialog then sat open with the caret
 * still in the Page behind it and the user's typing went into their Markdown.
 *
 * Nothing caught it because the palette used to mount through `next/dynamic`,
 * whose Suspense fallback made React hold the first open for 300ms
 * (FALLBACK_THROTTLE_MS); a commit landing after 300ms of an idle main thread
 * always won. Opening promptly dropped it to 3 first-opens in 10 that focused.
 *
 * Asserting on focus straight after `render` is what makes this a real guard:
 * `act` flushes effects but not animation frames, so the deferred version fails
 * here and only the version that focuses during its own effect passes.
 */

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
});

const withIntl = (node: React.ReactNode) => (
  <NextIntlClientProvider locale="en" messages={en} timeZone="UTC">
    {node}
  </NextIntlClientProvider>
);

describe("Command palette focus", () => {
  beforeEach(() => {
    useFileStore.setState({ files: [], rootPath: null, currentFileId: null, openTarget: "none" });
    useHotkeysStore.getState().resetAll();
  });

  it("focuses its search input on the commit that renders it", () => {
    render(withIntl(<CommandPalette open onClose={vi.fn()} />));

    expect(screen.getByLabelText("Search commands")).toHaveFocus();
    expect(screen.queryByText("View references")).not.toBeInTheDocument();
  });

  function openPage() {
    const file = {
      id: "plan",
      name: "Plan.md",
      documentType: "markdown",
      storageHandle: { mode: "disk", id: "plan", relPath: "Plan.md" },
    } as FileItem;
    useFileStore.setState({
      files: [file],
      currentFileId: file.id,
      rootPath: "/work",
      openTarget: "folder",
    });
  }

  it("restores the moving end of a backward rich text selection on dismissal", () => {
    const editor = document.createElement("div");
    editor.setAttribute("contenteditable", "true");
    editor.innerHTML = "<strong>中文🙂继续</strong>";
    document.body.appendChild(editor);
    try {
      editor.focus();
      const node = editor.firstChild!.firstChild!;
      const selection = window.getSelection()!;
      selection.setBaseAndExtent(node, 6, node, 4);
      const { unmount } = render(withIntl(<CommandPalette open onClose={vi.fn()} />));
      selection.removeAllRanges();
      unmount();
      expect(editor).toHaveFocus();
      expect(selection.toString()).toBe("继续");
      expect(selection.focusOffset).toBe(4);
    } finally {
      editor.remove();
    }
  });

  it("keeps keyboard selection when filtering moves an option under a stationary pointer", () => {
    openPage();
    render(withIntl(<CommandPalette open onClose={vi.fn()} />));
    const input = screen.getByLabelText("Search commands");
    fireEvent.change(input, { target: { value: "backlinks" } });
    const search = screen.getByRole("option", { name: /Search all Pages/ });
    fireEvent.mouseEnter(search);
    expect(search).toHaveAttribute("aria-selected", "false");
    fireEvent.mouseMove(search, { clientX: 100, clientY: 50 });
    expect(search).toHaveAttribute("aria-selected", "true");
  });

  it("runs the matching command on Enter, only after composition finishes", () => {
    openPage();
    const show = vi.fn();
    const off = eventBus.on("page:references", show);
    const close = vi.fn();
    try {
      render(withIntl(<CommandPalette open onClose={close} />));
      const input = screen.getByLabelText("Search commands");
      fireEvent.change(input, { target: { value: "backlinks" } });
      fireEvent.keyDown(input, { key: "Enter", isComposing: true });
      expect(close).not.toHaveBeenCalled();
      fireEvent.keyDown(input, { key: "Enter" });
      expect(show).toHaveBeenCalledWith("plan");
      expect(close).toHaveBeenCalledOnce();
    } finally {
      off();
    }
  });

  it("honours IME, the current Page, modal focus and shortcut overrides", () => {
    function Shortcuts() {
      useEditorKeyboardShortcuts();
      return (
        <div role="dialog" aria-modal="true">
          <input />
        </div>
      );
    }
    const show = vi.fn();
    const off = eventBus.on("page:references", show);
    const chord = { key: "L", code: "KeyL", metaKey: true, shiftKey: true };
    try {
      render(<Shortcuts />);
      fireEvent.keyDown(window, chord);
      openPage();
      fireEvent.keyDown(window, { ...chord, isComposing: true });
      fireEvent.keyDown(window, { ...chord, keyCode: 229 });
      fireEvent.keyDown(screen.getByRole("textbox"), chord);
      expect(show).not.toHaveBeenCalled();
      fireEvent.keyDown(window, chord);
      useHotkeysStore.getState().setBinding("view-references", null);
      fireEvent.keyDown(window, chord);
      expect(show).toHaveBeenCalledExactlyOnceWith("plan");
    } finally {
      off();
      useHotkeysStore.getState().resetAll();
    }
  });
});
