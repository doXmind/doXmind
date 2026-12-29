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
vi.mock("@/lib/knowledge-index", async (original) => ({
  ...(await original<typeof import("@/lib/knowledge-index")>()),
  findPageReferences: scan,
}));
vi.mock("@/lib/storage", () => ({ createStorageAdapter: () => ({ read }) }));
vi.mock("@/lib/editor-navigation", () => ({ navigateToEditorFile: navigate }));

const source = { id: "a", storageHandle: { mode: "disk", id: "a", relPath: "A.md" } } as FileItem;
const other = {
  id: "c",
  storageHandle: { mode: "disk", id: "c", relPath: "Notes/Plan.md" },
} as FileItem;
const author = { id: "b", storageHandle: { mode: "disk", id: "b", relPath: "B.md" } } as FileItem;
const first = {
  id: "a",
  path: "A.md",
  revision: "r1",
  line: 3,
  column: 0,
  excerpt: "[[B]]",
  sourceTarget: "/A",
  targetPath: "B.md",
  wikiTarget: "B",
};
const several = [
  first,
  { ...first, line: 5, column: 3, excerpt: "方案 [[B]]" },
  {
    ...first,
    id: "c",
    path: "Notes/Plan.md",
    sourceTarget: "Notes/Plan",
    line: 8,
    column: 7,
    excerpt: "🧭 新方案 [[B]]",
  },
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
    useFileStore.setState({
      rootPath: "/notes",
      currentFileId: "b",
      files: [source, other, author],
    });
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
    // The dialog no longer needs an inline transform to cancel an opening animation.
    for (const surface of [dialog, dialog.previousElementSibling]) {
      expect(surface).toBeVisible();
      expect(surface).not.toHaveClass("pointer-surface");
    }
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

  it("copies the full current line, including whitespace and links, then returns to the original caret", async () => {
    const user = userEvent.setup();
    const write = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
    const original =
      "  **" + "原文".repeat(80) + "** [[B]] [附件](./A.md) " + "余".repeat(150) + "  ";
    scan.mockResolvedValue([{ ...first, column: original.indexOf("[[B]]") }]);
    read.mockResolvedValue({
      revision: "r1",
      markdown: "# 标题\r\n\r\n" + original + "\r\n下一行",
    });
    const editor = document.createElement("textarea");
    editor.value = "继续写作";
    document.body.append(editor);
    editor.focus();
    editor.setSelectionRange(2, 2);
    try {
      const close = await show();
      await user.click(screen.getByRole("button", { name: "Copy with source" }));
      expect(await screen.findByText("Copied with source")).toBeInTheDocument();
      expect(write).toHaveBeenCalledExactlyOnceWith(original + "\n\n[[/A]]");
      expect(read).toHaveBeenCalledExactlyOnceWith(source.storageHandle);
      expect(navigate).not.toHaveBeenCalled();
      expect(close).not.toHaveBeenCalled();
      await user.keyboard("{Escape}");
      expect(editor).toHaveFocus();
      expect(editor.value).toBe("继续写作");
      expect(editor.selectionStart).toBe(2);
    } finally {
      editor.remove();
    }
  });

  it("copies the selected reference on Mod+Enter and leaves Enter for navigation", async () => {
    userEvent.setup();
    const write = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
    const line = "🧭 新方案 [[B]]";
    scan.mockResolvedValue(several);
    read.mockResolvedValue({ revision: "r1", markdown: "\r".repeat(7) + line });
    const close = await show();
    const filter = screen.getByRole("combobox");
    fireEvent.change(filter, { target: { value: "方案" } });
    fireEvent.keyDown(filter, { key: "ArrowDown" });
    fireEvent.keyDown(filter, { key: "Enter", metaKey: true, isComposing: true });
    expect(read).not.toHaveBeenCalled();
    fireEvent.keyDown(filter, { key: "Enter", metaKey: true });
    await waitFor(() => expect(write).toHaveBeenCalledExactlyOnceWith(line + "\n\n[[Notes/Plan]]"));
    expect(close).not.toHaveBeenCalled();
    expect(read).toHaveBeenCalledExactlyOnceWith(other.storageHandle);
    expect(filter).toHaveFocus();
    expect(navigate).not.toHaveBeenCalled();
    fireEvent.keyDown(filter, { key: "Enter" });
    await waitFor(() => expect(navigate).toHaveBeenCalledExactlyOnceWith("c"));
    expect(scan).toHaveBeenCalledOnce();
  });

  it("filters by section and nearby text, previewing only the active result without copying context", async () => {
    const user = userEvent.setup();
    const write = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
    scan.mockResolvedValue([
      { ...first, section: "立项", previousLine: "8 月 12 日" },
      { ...several[1], section: "回访", nextLine: "理由是用户反馈" },
    ]);
    read.mockResolvedValue({
      revision: "r1",
      markdown: "## 立项\n8 月 12 日\n[[B]]\n## 回访\n方案 [[B]]\n理由是用户反馈",
    });
    await show();
    const filter = screen.getByRole("combobox");
    expect(screen.getByText("8 月 12 日")).toBeVisible();
    expect(screen.queryByText("理由是用户反馈")).not.toBeInTheDocument();
    await user.keyboard("{ArrowDown}");
    expect(screen.queryByText("8 月 12 日")).not.toBeInTheDocument();
    expect(screen.getByText("理由是用户反馈")).toBeVisible();
    fireEvent.change(filter, { target: { value: "回访" } });
    expect(screen.getByRole("option")).toHaveTextContent("回访");
    fireEvent.change(filter, { target: { value: "用户反馈" } });
    expect(screen.getByRole("option")).toHaveTextContent("Copies line 5 only");
    expect(read).not.toHaveBeenCalled();
    await user.keyboard("{Control>}{Enter}{/Control}");
    expect(write).toHaveBeenCalledExactlyOnceWith("方案 [[B]]\n\n[[/A]]");
    expect(filter).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(usePageSessionStore.getState().revealRequest).toMatchObject({
      pageId: "a",
      line: 5,
      column: 3,
    });
    expect(scan).toHaveBeenCalledOnce();
  });

  it.each(["{Enter}", "{Meta>}{Enter}{/Meta}"])(
    "rejects %s if a new sibling now shadows the referenced Page",
    async (keys) => {
      const user = userEvent.setup();
      const write = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
      scan.mockResolvedValue([
        { ...first, id: "c", path: "Notes/Plan.md", sourceTarget: "Notes/Plan" },
      ]);
      read.mockResolvedValue({ revision: "r1", markdown: "\n\n[[B]]" });
      const close = await show();
      const sibling = { id: "s", storageHandle: { relPath: "Notes/B.md" } } as FileItem;
      useFileStore.setState({ files: [source, other, author, sibling] });
      await user.keyboard(keys);
      expect(await screen.findByRole("alert")).toHaveTextContent(/Reopen View references/);
      expect(write).not.toHaveBeenCalled();
      expect(navigate).not.toHaveBeenCalled();
      expect(close).not.toHaveBeenCalled();
    }
  );

  it("copies only the line if a new same-stem Page makes the return link ambiguous", async () => {
    const user = userEvent.setup();
    const write = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
    read.mockResolvedValue({ revision: "r1", markdown: "\n\n[[B]]" });
    await show();
    const alias = { id: "x", storageHandle: { relPath: "A.markdown" } } as FileItem;
    useFileStore.setState({ files: [source, author, alias] });
    await user.keyboard("{Control>}{Enter}{/Control}");
    expect(await screen.findByText(/Copied the line only/)).toBeInTheDocument();
    expect(write).toHaveBeenCalledExactlyOnceWith("[[B]]");
    expect(navigate).not.toHaveBeenCalled();
  });

  it("omits a target that Markdown renders as formatting and restores the rich text selection", async () => {
    const user = userEvent.setup();
    const write = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
    const path = "**A**.md";
    scan.mockResolvedValue([{ ...first, path, sourceTarget: "**A**" }]);
    useFileStore.setState({
      files: [author, { ...source, storageHandle: { ...source.storageHandle!, relPath: path } }],
    });
    read.mockResolvedValue({ revision: "r1", markdown: "\n\n[[B]]" });
    const editor = document.createElement("div");
    editor.setAttribute("contenteditable", "true");
    editor.textContent = "继续写作";
    document.body.append(editor);
    editor.focus();
    const text = editor.firstChild!;
    const selection = document.getSelection()!;
    selection.setBaseAndExtent(text, 3, text, 1);
    try {
      await show();
      selection.removeAllRanges();
      await user.keyboard("{Meta>}{Enter}{/Meta}");
      expect(await screen.findByText(/Copied the line only/)).toBeInTheDocument();
      expect(write).toHaveBeenCalledExactlyOnceWith("[[B]]");
      await user.keyboard("{Escape}");
      expect(editor).toHaveFocus();
      expect([selection.anchorOffset, selection.focusOffset]).toEqual([3, 1]);
    } finally {
      editor.remove();
    }
  });

  it.each(["stale", "clipboard"])(
    "reports a %s error without navigating or changing Pages",
    async (reason) => {
      const user = userEvent.setup();
      const write = vi
        .spyOn(navigator.clipboard, "writeText")
        .mockRejectedValue(new Error("denied"));
      read.mockResolvedValue({ revision: reason === "stale" ? "r2" : "r1", markdown: "\n\n[[B]]" });
      const close = await show();
      await user.keyboard("{Meta>}{Enter}{/Meta}");
      expect(await screen.findByRole("alert")).toHaveTextContent(
        reason === "stale" ? /Reopen View references/ : /Could not copy/
      );
      expect(write).toHaveBeenCalledTimes(reason === "stale" ? 0 : 1);
      expect(close).not.toHaveBeenCalled();
      expect(navigate).not.toHaveBeenCalled();
    }
  );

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
      expectedRevision: "r1",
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

  it.each([false, true])("drops a pending read after dismissal (copy = %s)", async (metaKey) => {
    userEvent.setup();
    const write = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
    scan.mockResolvedValue(several);
    let finish!: (value: { revision: string }) => void;
    read.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      })
    );
    const close = await show();
    const filter = screen.getByRole("combobox");
    fireEvent.keyDown(filter, { key: "Enter", metaKey });
    fireEvent.keyDown(filter, { key: "Enter", metaKey, repeat: true });
    expect(read).toHaveBeenCalledOnce();
    fireEvent.keyDown(filter, { key: "Escape" });
    expect(close).toHaveBeenCalledOnce();
    cleanup();
    await act(async () => finish({ revision: "r1" }));
    expect(write).not.toHaveBeenCalled();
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
