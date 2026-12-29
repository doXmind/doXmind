import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useLayoutEffect } from "react";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PageReferences } from "@/components/editor/page-references";
import en from "@/messages/en.json";
import { useFileStore, type FileItem } from "@/stores/file-store";
import { usePageSessionStore } from "@/stores/page-session-store";

const { scan, read, navigate } = vi.hoisted(() => ({
  scan: vi.fn(),
  read: vi.fn(),
  navigate: vi.fn(),
}));
vi.mock("@/lib/knowledge-index", () => ({ findPageReferences: scan }));
vi.mock("@/lib/storage", () => ({ createStorageAdapter: () => ({ read }) }));
vi.mock("@/lib/editor-navigation", () => ({ navigateToEditorFile: navigate }));

const source = { id: "a", storageHandle: { mode: "disk", id: "a", relPath: "A.md" } } as FileItem;
const other = {
  id: "c",
  storageHandle: { mode: "disk", id: "c", relPath: "Notes/Plan.md" },
} as FileItem;
const first = { id: "a", path: "A.md", revision: "r1", line: 3, column: 0, excerpt: "[[B]]" };
const several = [
  first,
  { ...first, line: 5, column: 3, excerpt: "方案 [[B]]" },
  { ...first, id: "c", path: "Notes/Plan.md", line: 8, column: 7, excerpt: "🧭 新方案 [[B]]" },
];
async function show() {
  const close = vi.fn();
  render(
    <NextIntlClientProvider locale="en" messages={en} timeZone="UTC">
      <PageReferences root="/notes" pageId="b" onClose={close} />
    </NextIntlClientProvider>
  );
  await screen.findByText("[[B]]");
  return close;
}

describe("saved Page references", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    scan.mockResolvedValue([first]);
    read.mockResolvedValue({ revision: "r1" });
    navigate.mockResolvedValue(true);
    useFileStore.setState({ rootPath: "/notes", currentFileId: "b", files: [source, other] });
    usePageSessionStore.setState({ revealRequest: null });
  });
  it("shows the dialog and backdrop at full opacity on the first commit", () => {
    scan.mockReturnValue(new Promise(() => {}));
    render(
      <NextIntlClientProvider locale="en" messages={en} timeZone="UTC">
        <PageReferences root="/notes" pageId="b" onClose={vi.fn()} />
      </NextIntlClientProvider>
    );
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveStyle({ opacity: "1", transform: "none" });
    expect(dialog.previousElementSibling).toHaveStyle({ opacity: "1" });
  });

  it("takes the very next character on mount and keeps it while scanning", async () => {
    let finish!: (rows: typeof several) => void;
    scan.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      })
    );
    const close = vi.fn();
    const editor = document.createElement("textarea");
    document.body.append(editor);
    editor.value = "原文";
    editor.focus();
    editor.setSelectionRange(1, 1);
    let firstFocus: Element | null = null;
    function OpenReferences() {
      useLayoutEffect(() => {
        firstFocus = document.activeElement;
      }, []);
      return <PageReferences root="/notes" pageId="b" onClose={close} />;
    }
    try {
      render(
        <NextIntlClientProvider locale="en" messages={en} timeZone="UTC">
          <OpenReferences />
        </NextIntlClientProvider>
      );
      expect(firstFocus).not.toBe(editor);
      const filter = screen.getByRole("combobox");
      expect(firstFocus).toBe(filter);
      expect(filter).toHaveFocus();
      await userEvent.setup().keyboard("策");
      expect(filter).toHaveValue("策");
      expect(editor.value).toBe("原文");
      await act(async () => finish([...several, { ...first, line: 9, excerpt: "决策 [[B]]" }]));
      expect(screen.getByRole("combobox")).toBe(filter);
      expect(filter).toHaveFocus();
      expect(filter).toHaveValue("策");
      expect(screen.getByRole("option")).toHaveTextContent("决策");
      fireEvent.keyDown(filter, { key: "Escape" });
      expect(close).toHaveBeenCalledOnce();
      expect(editor).toHaveFocus();
      expect(editor.selectionStart).toBe(1);
    } finally {
      editor.remove();
    }
  });

  it("focuses a lone reference directly without showing a filter", async () => {
    const user = userEvent.setup();
    await show();
    const result = screen.getByRole("button", { name: /A.md.*Body line 3/ });
    await waitFor(() => expect(result).toHaveFocus());
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
    await user.keyboard("{Enter}");
    expect(navigate).toHaveBeenCalledExactlyOnceWith("a");
  });

  it("filters local paths and excerpts, then reveals the selected link by keyboard", async () => {
    scan.mockResolvedValue(several);
    const close = await show();
    const filter = screen.getByRole("combobox", { name: "Filter by file name or context" });
    await waitFor(() => expect(filter).toHaveFocus());
    fireEvent.change(filter, { target: { value: " pLAN.md " } });
    expect(screen.getAllByRole("option")).toHaveLength(1);
    expect(screen.getByRole("option")).toHaveTextContent("Notes/Plan.md");
    fireEvent.change(filter, { target: { value: "方案" } });
    const options = screen.getAllByRole("option");
    expect(options).toHaveLength(2);
    expect(filter).toHaveAttribute("aria-activedescendant", options[0].id);
    fireEvent.keyDown(filter, { key: "ArrowDown" });
    expect(options[1]).toHaveAttribute("aria-selected", "true");
    fireEvent.keyDown(filter, { key: "ArrowUp" });
    expect(options[0]).toHaveAttribute("aria-selected", "true");
    fireEvent.keyDown(filter, { key: "ArrowDown" });
    expect(filter).toHaveAttribute("aria-activedescendant", options[1].id);
    expect(filter).toHaveFocus();
    expect(read).not.toHaveBeenCalled();
    fireEvent.keyDown(filter, { key: "Enter" });
    await waitFor(() => expect(close).toHaveBeenCalledOnce());
    expect(scan).toHaveBeenCalledOnce();
    expect(read).toHaveBeenCalledExactlyOnceWith(other.storageHandle);
    expect(navigate).toHaveBeenCalledExactlyOnceWith("c");
    expect(usePageSessionStore.getState().revealRequest).toMatchObject({
      pageId: "c",
      line: 8,
      column: 7,
    });
  });

  it("leaves IME keys alone and Escape returns focus without leaking shortcuts to the editor", async () => {
    const opener = document.createElement("textarea");
    opener.value = "继续编辑这段中文。";
    document.body.append(opener);
    opener.focus();
    opener.setSelectionRange(2, 4);
    const globalShortcut = vi.fn();
    try {
      scan.mockResolvedValue(several);
      const close = await show();
      const filter = screen.getByRole("combobox");
      await waitFor(() => expect(filter).toHaveFocus());
      const user = userEvent.setup();
      await user.tab();
      expect(screen.getByRole("button", { name: "Close dialog" })).toHaveFocus();
      await user.tab({ shift: true });
      expect(filter).toHaveFocus();
      window.addEventListener("keydown", globalShortcut);
      fireEvent.keyDown(filter, { key: "f", metaKey: true });
      fireEvent.compositionStart(filter);
      fireEvent.keyDown(filter, { key: "Enter" });
      fireEvent.keyDown(filter, { key: "Escape" });
      fireEvent.compositionEnd(filter);
      expect(fireEvent.keyDown(filter, { key: "Enter", isComposing: true })).toBe(true);
      fireEvent.keyDown(filter, { key: "Enter", keyCode: 229 });
      fireEvent.keyDown(filter, { key: "Escape", isComposing: true });
      expect(close).not.toHaveBeenCalled();
      expect(globalShortcut).not.toHaveBeenCalled();
      expect(read).not.toHaveBeenCalled();
      fireEvent.keyDown(filter, { key: "Escape" });
      expect(close).toHaveBeenCalledOnce();
      expect(opener).toHaveFocus();
      expect([opener.selectionStart, opener.selectionEnd]).toEqual([2, 4]);
    } finally {
      window.removeEventListener("keydown", globalShortcut);
      opener.remove();
    }
  });

  it("never opens a hidden result and rechecks keyboard selections after filtering", async () => {
    scan.mockResolvedValue(several);
    read.mockResolvedValue({ revision: "changed" });
    const close = await show();
    const filter = screen.getByRole("combobox");
    fireEvent.keyDown(filter, { key: "ArrowDown" });
    fireEvent.change(filter, { target: { value: "missing" } });
    expect(screen.getByText("No matching references.")).toBeInTheDocument();
    expect(filter).not.toHaveAttribute("aria-activedescendant");
    fireEvent.keyDown(filter, { key: "Enter" });
    expect(read).not.toHaveBeenCalled();
    fireEvent.change(filter, { target: { value: "新方案" } });
    fireEvent.keyDown(filter, { key: "Enter" });
    expect(await screen.findByRole("alert")).toHaveTextContent(/Reopen View references/);
    expect(read).toHaveBeenCalledExactlyOnceWith(other.storageHandle);
    expect(close).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
  });

  it("drops a pending read when the user dismisses the dialog", async () => {
    scan.mockResolvedValue(several);
    let finish!: (value: { revision: string }) => void;
    read.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      })
    );
    const close = await show();
    const filter = screen.getByRole("combobox");
    fireEvent.keyDown(filter, { key: "Enter" });
    fireEvent.keyDown(filter, { key: "Enter", repeat: true });
    expect(read).toHaveBeenCalledOnce();
    fireEvent.keyDown(filter, { key: "Escape" });
    expect(close).toHaveBeenCalledOnce();
    cleanup();
    await act(async () => finish({ revision: "r1" }));
    expect(navigate).not.toHaveBeenCalled();
    expect(usePageSessionStore.getState().revealRequest).toBeNull();
  });

  it("rechecks just the source before opening its saved line", async () => {
    const close = await show();
    fireEvent.click(screen.getByText("[[B]]"));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("a"));
    expect(close).toHaveBeenCalledOnce();
    expect(read).toHaveBeenCalledExactlyOnceWith(source.storageHandle);
    expect(scan).toHaveBeenCalledOnce();
    expect(usePageSessionStore.getState().revealRequest).toMatchObject({ pageId: "a", line: 3 });
  });
  it.each(["revision", "path", "read failure"])("refuses a stale line on %s", async (reason) => {
    const close = await show();
    if (reason === "revision") read.mockResolvedValue({ revision: "r2" });
    if (reason === "read failure") read.mockRejectedValue(new Error("gone"));
    if (reason === "path")
      useFileStore.setState({
        files: [{ ...source, storageHandle: { ...source.storageHandle!, relPath: "Moved.md" } }],
      });
    fireEvent.click(screen.getByText("[[B]]"));
    expect(await screen.findByText(/Reopen View references/)).toBeInTheDocument();
    expect(close).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
    expect(scan).toHaveBeenCalledOnce();
    expect(usePageSessionStore.getState().revealRequest).toBeNull();
  });
});
