import { NextIntlClientProvider } from "next-intl";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { WORKSPACE_COMMANDS } from "@/lib/commands";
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

  it("only lists openable files and uses the same symbols as their workspace actions", () => {
    openPage();
    const [file] = useFileStore.getState().files;
    useFileStore.setState({
      files: [
        file,
        { ...file, id: "folder", name: "Drafts", isFolder: true },
        { ...file, id: "pdf", name: "Estimate", documentType: "pdf" },
      ],
    });
    render(withIntl(<CommandPalette open onClose={vi.fn()} />));
    expect(screen.queryByRole("option", { name: "Drafts" })).not.toBeInTheDocument();
    const glyph = (name: RegExp) =>
      screen.getByRole("option", { name }).querySelector("svg")?.dataset.glyph;
    expect(glyph(/Daily Note/i)).toBe("CalendarDays");
    expect(glyph(/View references/i)).toBe("References");
    expect(glyph(/Estimate/)).toBe("PdfGlyph");
  });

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
      fireEvent.compositionStart(input);
      fireEvent.keyDown(input, { key: "ArrowDown" });
      fireEvent.keyDown(input, { key: "Escape" });
      fireEvent.keyDown(input, { key: "Enter" });
      expect(close).not.toHaveBeenCalled();
      expect(show).not.toHaveBeenCalled();
      fireEvent.compositionEnd(input);
      fireEvent.keyDown(input, { key: "Enter" });
      expect(show).toHaveBeenCalledWith("plan");
      expect(close).toHaveBeenCalledOnce();
    } finally {
      off();
    }
  });

  it.each(["Close", "Daily Note"])(
    "activates %s after Tab without creating a Page",
    async (target) => {
      openPage();
      const user = userEvent.setup();
      const close = vi.fn();
      const create = vi
        .spyOn(
          WORKSPACE_COMMANDS.find((cmd) => cmd.id === "new-page")!,
          "run"
        )
        .mockImplementation(() => {});
      const daily = vi
        .spyOn(
          WORKSPACE_COMMANDS.find((cmd) => cmd.id === "daily-note")!,
          "run"
        )
        .mockImplementation(() => {});
      try {
        render(withIntl(<CommandPalette open onClose={close} />));
        const first = screen.getByRole("option", { name: /New Page/ });
        expect(first).toHaveAttribute("aria-selected", "true");
        await user.tab();
        expect(screen.getByRole("button", { name: "Close" })).toHaveFocus();
        if (target === "Daily Note") {
          await user.tab();
          await user.tab();
          const option = screen.getByRole("option", { name: /Daily Note/ });
          expect(option).toHaveFocus();
          expect(option).toHaveAttribute("aria-selected", "true");
          // Moving the pointer must not redirect Enter away from the focused button.
          fireEvent.mouseMove(first, { clientX: 5, clientY: 10 });
        }
        await user.keyboard("{Enter}");
        expect(create).not.toHaveBeenCalled();
        expect(daily).toHaveBeenCalledTimes(target === "Daily Note" ? 1 : 0);
        expect(close).toHaveBeenCalledOnce();
      } finally {
        create.mockRestore();
        daily.mockRestore();
      }
    }
  );

  it("keeps Escape available on a focused button and respects IME composition", async () => {
    const close = vi.fn();
    const user = userEvent.setup();
    render(withIntl(<CommandPalette open onClose={close} />));
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("option", { name: /Daily Note/ })).toHaveAttribute(
      "aria-selected",
      "true"
    );
    await user.tab();
    const button = screen.getByRole("button", { name: "Close" });
    expect(button).toHaveFocus();
    fireEvent.keyDown(button, { key: "Escape", isComposing: true });
    expect(close).not.toHaveBeenCalled();
    await user.keyboard("{Escape}");
    expect(close).toHaveBeenCalledOnce();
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
