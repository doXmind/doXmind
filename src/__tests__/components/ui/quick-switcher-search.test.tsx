import * as React from "react";
import { NextIntlClientProvider } from "next-intl";
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { QuickSwitcher } from "@/components/ui/quick-switcher";
import en from "@/messages/en.json";
import { useEditorRefStore } from "@/stores/editor-ref-store";
import { useEditorStore } from "@/stores/editor-store";
import { useFileStore } from "@/stores/file-store";
import { useLayoutStore } from "@/stores/layout-store";
import { useRecentPages } from "@/stores/recent-pages";
import { usePageSessionStore } from "@/stores/page-session-store";

const navigateToEditorFile = vi.fn((id: string | null) =>
  useFileStore.getState().requestCurrentFile(id)
);
const createPageForContext = vi.fn((_context: unknown, _name?: string) =>
  Promise.resolve("new-id")
);

vi.mock("@/lib/editor-navigation", () => ({
  navigateToEditorFile: (id: string | null) => navigateToEditorFile(id),
}));
vi.mock("@/lib/new-page", () => ({
  createPageForContext: (context: unknown, name?: string) => createPageForContext(context, name),
}));

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
});

const withIntl = (node: React.ReactNode) => (
  <NextIntlClientProvider locale="en" messages={en} timeZone="UTC">
    {node}
  </NextIntlClientProvider>
);

function page(id: string, name: string, relPath: string, updatedAt: string) {
  return {
    id,
    name,
    isFolder: false,
    updatedAt,
    storageHandle: { mode: "disk", id, kind: "document", path: relPath, relPath },
  };
}

describe("Quick switcher search", () => {
  afterEach(() => {
    useEditorStore.setState({ isDirty: false });
    useEditorRefStore.setState({ requestSave: null });
  });

  beforeEach(() => {
    navigateToEditorFile.mockReset();
    createPageForContext.mockClear();
    useLayoutStore.setState({ isQuickSwitcherOpen: true });
    useRecentPages.getState().clear();
    usePageSessionStore.getState().clearReveal();
    useFileStore.setState({
      openTarget: "folder",
      rootPath: "/notes",
      currentFileId: "a",
      files: [
        page("a", "Alpha", "Alpha.md", "2026-03-03T00:00:00.000Z"),
        page("b", "Roadmap", "Projects/Roadmap.md", "2026-03-02T00:00:00.000Z"),
        page("c", "Roadmap", "Personal/Roadmap.md", "2026-03-01T00:00:00.000Z"),
      ] as never,
    });
  });

  it("focuses its input on the first commit, so typing never reaches the Page behind it", () => {
    render(withIntl(<QuickSwitcher />));

    expect(screen.getByLabelText("Find or create a Page…")).toHaveFocus();
  });

  it("recognizes a CSV by its on-disk path when the label has no extension", () => {
    useFileStore.setState({
      files: [{ ...page("data", "Costs", "Costs.csv", ""), documentType: "excel" }] as never,
    });
    render(withIntl(<QuickSwitcher />));
    expect(screen.getByRole("option", { name: /Costs/ }).querySelector("svg")).toHaveAttribute(
      "data-glyph",
      "CsvGlyph"
    );
  });

  it("narrows as the user types and disambiguates repeated names by folder", async () => {
    const user = userEvent.setup();
    render(withIntl(<QuickSwitcher />));

    await user.type(screen.getByLabelText("Find or create a Page…"), "roadmap");

    const options = screen.getAllByRole("option");
    expect(options).toHaveLength(2);
    // Both are called Roadmap, so both show where they live. Alpha is gone.
    expect(options[0].textContent).toContain("Projects");
    expect(options[1].textContent).toContain("Personal");
  });

  it("shows no folder when the name is already unambiguous", async () => {
    const user = userEvent.setup();
    render(withIntl(<QuickSwitcher />));

    await user.type(screen.getByLabelText("Find or create a Page…"), "alpha");

    // An always-on path turns the list into a wall of directories, so a unique name shows none.
    const row = screen.getAllByRole("option")[0].textContent ?? "";
    expect(row).toContain("Alpha");
    expect(row).not.toContain("Projects");
    expect(row).not.toContain("Personal");
  });

  it("offers to create the Page the user was looking for, and opens it", async () => {
    const user = userEvent.setup();
    render(withIntl(<QuickSwitcher />));

    await user.type(screen.getByLabelText("Find or create a Page…"), "Brand new");
    const create = screen.getByRole("option", { name: /Create/ });
    expect(create).toBeTruthy();

    await user.keyboard("{Enter}");

    expect(createPageForContext).toHaveBeenCalledWith(expect.anything(), "Brand new");
    expect(useLayoutStore.getState().isQuickSwitcherOpen).toBe(false);
  });

  it("does not offer to create when the query already found something", async () => {
    const user = userEvent.setup();
    render(withIntl(<QuickSwitcher />));

    await user.type(screen.getByLabelText("Find or create a Page…"), "alpha");

    expect(screen.queryByRole("option", { name: /Create/ })).toBeNull();
  });

  it("preselects the previous Page with no query, so ⌘O ↵ toggles between two Pages", async () => {
    const user = userEvent.setup();
    render(withIntl(<QuickSwitcher />));

    await user.keyboard("{Enter}");

    // "a" is current and sorts first; the selection starts on the one after it.
    expect(navigateToEditorFile).toHaveBeenCalledWith("b");
  });

  it("switches A → B → A by actual visits and restores each caret after navigation", async () => {
    const { remember } = useRecentPages.getState();
    remember("/notes", "Personal/Roadmap.md", 7, 3);
    remember("/notes", "Alpha.md", 2, 0);
    remember("/notes", "Deleted.md", 1);
    remember("/other", "Projects/Roadmap.md", 42);
    const user = userEvent.setup();
    render(withIntl(<QuickSwitcher />));
    expect(screen.queryByText(/Deleted/)).toBeNull();
    expect(screen.getByRole("option", { selected: true })).toHaveTextContent("Personal/Roadmap.md");
    expect(screen.getByRole("option", { selected: true })).toHaveTextContent("Line 7");
    await user.keyboard("{Enter}");
    expect(navigateToEditorFile).toHaveBeenCalledWith("c");
    expect(usePageSessionStore.getState().revealRequest).toMatchObject({
      pageId: "c",
      line: 7,
      column: 3,
    });
    act(() => {
      remember("/notes", "Personal/Roadmap.md");
      useLayoutStore.setState({ isQuickSwitcherOpen: true });
    });
    await user.keyboard("{Enter}");
    expect(navigateToEditorFile).toHaveBeenLastCalledWith("a");
    expect(usePageSessionStore.getState().revealRequest).toMatchObject({
      pageId: "a",
      line: 2,
      column: 0,
    });
  });

  it("selects the first live recent Page from workspace home and preserves keyboard choice on a rescan", async () => {
    const user = userEvent.setup();
    useFileStore.setState({ currentFileId: null });
    useRecentPages.getState().remember("/notes", "Personal/Roadmap.md");
    render(withIntl(<QuickSwitcher />));
    expect(screen.getByRole("option", { selected: true })).toHaveTextContent("Personal");
    await user.keyboard("{Shift>}{Tab}{/Shift}");
    expect(screen.getByRole("option", { selected: true })).toHaveTextContent("Projects");
    act(() => useFileStore.setState((s) => ({ files: s.files.slice(1) })));
    await user.keyboard("{Enter}");
    expect(navigateToEditorFile).toHaveBeenCalledWith("b");
  });

  it("never requests a caret move when the save guard refuses the switch", async () => {
    const user = userEvent.setup();
    useRecentPages.getState().remember("/notes", "Personal/Roadmap.md", 10);
    const requestSave = vi.fn(async () => false);
    useEditorStore.setState({ isDirty: true });
    useEditorRefStore.setState({ requestSave });
    render(withIntl(<QuickSwitcher />));
    await user.keyboard("{Enter}");
    expect(navigateToEditorFile).toHaveBeenCalledExactlyOnceWith("c");
    expect(requestSave).toHaveBeenCalledTimes(1);
    expect(usePageSessionStore.getState().revealRequest).toBeNull();
    expect(useFileStore.getState().currentFileId).toBe("a");
  });

  it("cancels a pending switch when the user reselects the active Page while saving", async () => {
    let resolveSave!: (ok: boolean) => void;
    useEditorStore.setState({ isDirty: true });
    useEditorRefStore.setState({
      requestSave: () => new Promise<boolean>((resolve) => (resolveSave = resolve)),
    });
    const user = userEvent.setup();
    useRecentPages.getState().remember("/notes", "Alpha.md", 4);
    render(withIntl(<QuickSwitcher />));
    await user.keyboard("{Enter}");
    act(() => useLayoutStore.setState({ isQuickSwitcherOpen: true }));
    await user.keyboard("{ArrowUp}{Enter}");
    await act(async () => resolveSave(true));
    expect(useFileStore.getState().currentFileId).toBe("a");
    expect(usePageSessionStore.getState().revealRequest).toBeNull();
  });

  it("leaves candidate selection, confirmation and Escape to the IME", async () => {
    render(withIntl(<QuickSwitcher />));
    const input = screen.getByLabelText("Find or create a Page…");
    fireEvent.compositionStart(input);
    fireEvent.keyDown(input, { key: "Enter", isComposing: true });
    expect(navigateToEditorFile).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: "新页面" } });
    fireEvent.keyDown(input, { key: "Escape", isComposing: true });
    fireEvent.compositionEnd(input);
    fireEvent.keyDown(input, { key: "Enter", keyCode: 229 });
    expect(createPageForContext).not.toHaveBeenCalled();
    expect(input).toHaveFocus();
    await userEvent.setup().keyboard("{Enter}");
    expect(createPageForContext).toHaveBeenCalledExactlyOnceWith(expect.anything(), "新页面");
  });

  it("restores the previous field and selection on dismissal, without an entrance animation", async () => {
    const user = userEvent.setup();
    useLayoutStore.setState({ isQuickSwitcherOpen: false });
    render(
      withIntl(
        <>
          <textarea defaultValue="Draft" />
          <QuickSwitcher />
        </>
      )
    );
    const editor = screen.getByDisplayValue("Draft") as HTMLTextAreaElement;
    editor.focus();
    editor.setSelectionRange(1, 3);
    act(() => useLayoutStore.setState({ isQuickSwitcherOpen: true }));
    expect(screen.getByRole("dialog")).not.toHaveClass("animate-in");
    await user.keyboard("{Escape}");
    expect(editor).toHaveFocus();
    expect([editor.selectionStart, editor.selectionEnd]).toEqual([1, 3]);
  });

  it("restores a semantic editor selection when the backdrop is clicked", () => {
    useLayoutStore.setState({ isQuickSwitcherOpen: false });
    render(
      withIntl(
        <>
          <div contentEditable suppressContentEditableWarning>
            Formatted
          </div>
          <QuickSwitcher />
        </>
      )
    );
    const editor = screen.getByText("Formatted");
    editor.focus();
    const selection = document.getSelection()!;
    selection.setBaseAndExtent(editor.firstChild!, 1, editor.firstChild!, 5);
    act(() => useLayoutStore.setState({ isQuickSwitcherOpen: true }));
    selection.removeAllRanges();
    fireEvent.click(screen.getByRole("dialog").parentElement!);
    expect(editor).toHaveFocus();
    expect(selection.toString()).toBe("orma");
  });

  it("uses the active workspace for matching names and ignores foreign caret locations", async () => {
    useRecentPages.getState().remember("/other", "Projects/Roadmap.md", 5, 2);
    const user = userEvent.setup();
    render(withIntl(<QuickSwitcher />));
    await user.type(screen.getByRole("combobox"), "projects/roadmap");
    expect(screen.getByRole("option", { selected: true })).toHaveTextContent("Projects/Roadmap.md");
    await user.keyboard("{Enter}");
    expect(navigateToEditorFile).toHaveBeenCalledWith("b");
    expect(usePageSessionStore.getState().revealRequest).toBeNull();
  });

  it("does not sort the entire workspace by scan time just to show twenty rows", () => {
    const stamp = vi.fn(() => "2026-03-01T00:00:00.000Z");
    useFileStore.setState({
      currentFileId: null,
      files: Array.from({ length: 1000 }, (_, i) => ({
        ...page(String(i), "Plan " + i, "Plan " + i + ".md", ""),
        get updatedAt() {
          return stamp();
        },
      })) as never,
    });
    render(withIntl(<QuickSwitcher />));
    expect(screen.getAllByRole("option")).toHaveLength(20);
    expect(stamp).not.toHaveBeenCalled();
  });

  it("never opens a Page merely because a modifier was released", async () => {
    const user = userEvent.setup();
    render(withIntl(<QuickSwitcher />));

    // The old switcher confirmed on Ctrl/Meta keyup, which made ⌘O unusable as a plain opener:
    // letting go of the key you opened it with immediately navigated away.
    await user.keyboard("{Control>}{/Control}");
    await user.keyboard("{Meta>}{/Meta}");

    expect(navigateToEditorFile).not.toHaveBeenCalled();
    expect(useLayoutStore.getState().isQuickSwitcherOpen).toBe(true);
  });
});
