import { NextIntlClientProvider } from "next-intl";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import en from "@/messages/en.json";
import zh from "@/messages/zh.json";
import { WelcomeScreen } from "@/components/welcome-screen";
import { StratigraphyWelcome } from "@/components/welcome/stratigraphy";
import { useFileStore } from "@/stores/file-store";
import { useRecentPages } from "@/stores/recent-pages";
import { usePageSessionStore } from "@/stores/page-session-store";
import { notify } from "@/lib/notifications";

vi.mock("@/lib/notifications", () => ({
  notify: {
    error: vi.fn(),
    promise: vi.fn(),
    startProgress: vi.fn(),
    resolveProgress: vi.fn(),
    failProgress: vi.fn(),
  },
}));

vi.mock("@/lib/native-dialog", () => ({
  pickNativeFolder: vi.fn(),
}));

function renderWithIntl(ui: React.ReactElement) {
  return render(
    <NextIntlClientProvider locale="en" messages={en} timeZone="UTC">
      {ui}
    </NextIntlClientProvider>
  );
}

describe("StratigraphyWelcome", () => {
  it("covers first-run actions and routes New through the supplied handler", async () => {
    const user = userEvent.setup();
    const onOpenFolder = vi.fn();
    const onStartWriting = vi.fn();
    const onCreateNew = vi.fn();

    renderWithIntl(
      <StratigraphyWelcome
        recentFiles={[]}
        recentWorkspaces={[]}
        isDesktopShell={false}
        hasWorkspace={false}
        onOpenFolder={onOpenFolder}
        onCreateNew={onCreateNew}
        onStartWriting={onStartWriting}
        onOpenRecentFile={vi.fn()}
        onOpenRecentWorkspace={vi.fn()}
        onDropFiles={vi.fn()}
      />
    );

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("doXmind");
    const [mark, wordmark] = screen.getByRole("banner").querySelectorAll("svg");
    expect(mark).toHaveAttribute("width", "36");
    expect(wordmark).toHaveAttribute("viewBox", "0 0 500 100");
    expect(wordmark.querySelector("text, image")).toBeNull();
    expect(screen.queryByRole("img", { name: "doXmind" })).toBeNull();
    expect(screen.getByRole("button", { name: /new/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /open folder/i })).toBeInTheDocument();
    expect(screen.queryByText("01")).not.toBeInTheDocument();
    expect(screen.queryByText("02")).not.toBeInTheDocument();
    expect(screen.queryByText("03")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /pick up tomorrow/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "New page" }));
    await user.click(screen.getByRole("button", { name: "Open Folder" }));

    expect(onOpenFolder).toHaveBeenCalledOnce();
    expect(onStartWriting).not.toHaveBeenCalled();
    expect(onCreateNew).toHaveBeenCalledOnce();
  });

  it("shows recent folders before files and opens the selected file", async () => {
    const user = userEvent.setup();
    const onOpenRecentFile = vi.fn();
    const onOpenRecentWorkspace = vi.fn();

    renderWithIntl(
      <StratigraphyWelcome
        recentFiles={[
          {
            absolutePath: "/tmp/work/Project.md",
            workspacePath: "/tmp/work",
            name: "Project.md",
            documentType: "markdown",
            lastOpened: "",
            editCount: 0,
            wordCount: 0,
            preview: "/tmp/work",
          },
          {
            absolutePath: "/tmp/work/Proof.pdf",
            workspacePath: "/tmp/work",
            name: "Proof.pdf",
            documentType: "pdf",
            lastOpened: "",
            editCount: 0,
            wordCount: 0,
            preview: "",
          },
        ]}
        recentWorkspaces={[{ path: "/tmp/notes", name: "notes", parent: "/tmp" }]}
        isDesktopShell={false}
        hasWorkspace={false}
        onOpenFolder={vi.fn()}
        onCreateNew={vi.fn()}
        onStartWriting={vi.fn()}
        onOpenRecentFile={onOpenRecentFile}
        onOpenRecentWorkspace={onOpenRecentWorkspace}
        onDropFiles={vi.fn()}
      />
    );

    expect(screen.getByRole("heading", { level: 1 })).toHaveAccessibleName("doXmind home");
    const mark = document.querySelector('svg[viewBox="0 0 312 365"]');
    expect(mark).toHaveAttribute("width", "32");
    expect(mark).toHaveAttribute("height", "32");
    expect(document.querySelector('svg[viewBox="0 0 500 100"]')).toBeNull();
    expect(screen.queryByRole("button", { name: /Continue writing/ })).toBeNull();
    expect(screen.getByText("Recent")).toBeInTheDocument();
    expect(screen.getByText("Quick actions")).toBeInTheDocument();
    expect(screen.queryByText("Last opened")).toBeNull();
    expect(screen.queryByText("01")).not.toBeInTheDocument();
    // VSCode-style precedence: recent folders render first, then standalone
    // files — both are shown in the same Recent panel.
    const folderButton = screen.getByRole("button", { name: /notes/i });
    const fileButton = screen.getByRole("button", { name: /Project\.md/i });
    expect(folderButton).toBeInTheDocument();
    expect(fileButton).toBeInTheDocument();
    expect(fileButton).toHaveAttribute("title", "/tmp/work/Project.md");
    expect(folderButton.querySelector("svg")).toHaveAttribute("data-glyph", "Folder");
    expect(fileButton.querySelector("svg")).toHaveAttribute("data-glyph", "FileText");
    expect(screen.getByTitle("/tmp/work/Proof.pdf").querySelector("svg")).toHaveAttribute(
      "data-glyph",
      "PdfGlyph"
    );
    // The folder layer precedes the file layer in the DOM.
    expect(
      folderButton.compareDocumentPosition(fileButton) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();

    await user.click(fileButton);

    expect(onOpenRecentFile).toHaveBeenCalledWith(
      expect.objectContaining({ absolutePath: "/tmp/work/Project.md" })
    );
    expect(onOpenRecentWorkspace).not.toHaveBeenCalled();
  });

  it("localizes known file times and word counts in Chinese without repeating the directory", () => {
    const now = new Date("2026-01-01T12:00:00Z");
    render(
      <NextIntlClientProvider locale="zh" messages={zh} timeZone="UTC" now={now}>
        <StratigraphyWelcome
          recentFiles={[
            {
              absolutePath: "/工作/计划.md",
              workspacePath: "/工作",
              name: "计划.md",
              documentType: "markdown",
              lastOpened: "2026-01-01T11:55:00Z",
              editCount: 0,
              wordCount: 318,
              preview: "/工作",
            },
          ]}
          recentWorkspaces={[]}
          isDesktopShell
          hasWorkspace={false}
          onOpenFolder={vi.fn()}
          onCreateNew={vi.fn()}
          onStartWriting={vi.fn()}
          onOpenRecentFile={vi.fn()}
          onOpenRecentWorkspace={vi.fn()}
          onDropFiles={vi.fn()}
        />
      </NextIntlClientProvider>
    );
    expect(screen.getByText("/工作")).toBeVisible();
    expect(screen.getByRole("button", { name: /计划\.md/ })).toHaveTextContent(/5\s*分钟前/);
    expect(screen.getByRole("button", { name: /计划\.md/ })).toHaveTextContent(/318\s*字/);
  });

  it("shows recent workspaces when there are no recent files", async () => {
    const user = userEvent.setup();
    const onOpenRecentWorkspace = vi.fn();

    renderWithIntl(
      <StratigraphyWelcome
        recentFiles={[]}
        recentWorkspaces={[{ path: "/tmp/notes", name: "notes", parent: "/tmp" }]}
        isDesktopShell={false}
        hasWorkspace={false}
        onOpenFolder={vi.fn()}
        onCreateNew={vi.fn()}
        onStartWriting={vi.fn()}
        onOpenRecentFile={vi.fn()}
        onOpenRecentWorkspace={onOpenRecentWorkspace}
        onDropFiles={vi.fn()}
      />
    );

    await user.click(screen.getByRole("button", { name: /notes/i }));

    expect(onOpenRecentWorkspace).toHaveBeenCalledWith("/tmp/notes");
  });

  it("distinguishes identical resume targets by their workspace when tabbing", async () => {
    const user = userEvent.setup();
    const onOpenRecentWorkspace = vi.fn();
    renderWithIntl(
      <StratigraphyWelcome
        recentFiles={[]}
        recentWorkspaces={["Research", "Archive"].map((parent) => ({
          path: `/${parent}/Study`,
          name: "Study",
          parent: `/${parent}`,
          lastPage: { path: "Drafts/Plan.md", line: 7 },
        }))}
        isDesktopShell
        hasWorkspace={false}
        onOpenFolder={vi.fn()}
        onCreateNew={vi.fn()}
        onStartWriting={vi.fn()}
        onOpenRecentFile={vi.fn()}
        onOpenRecentWorkspace={onOpenRecentWorkspace}
        onDropFiles={vi.fn()}
      />
    );
    const [first, second] = screen.getAllByRole("button", { name: /Continue writing.*Line 7/ });
    expect(first).toHaveAccessibleDescription(/Study.*Research/);
    expect(second).toHaveAccessibleDescription(/Study.*Archive/);
    await user.tab();
    expect(first).toHaveFocus();
    expect(first).toHaveTextContent("Plan");
    await user.tab();
    expect(screen.getByTitle("/Research/Study")).toHaveFocus();
    await user.tab({ shift: true });
    expect(first).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(onOpenRecentWorkspace).toHaveBeenCalledWith("/Research/Study", "Drafts/Plan.md");
  });

  it("enables New inside a mounted workspace", async () => {
    const user = userEvent.setup();
    const onCreateNew = vi.fn();

    renderWithIntl(
      <StratigraphyWelcome
        recentFiles={[]}
        recentWorkspaces={[{ path: "/tmp/older", name: "older", parent: "/tmp" }]}
        isDesktopShell={false}
        hasWorkspace={true}
        onOpenFolder={vi.fn()}
        onCreateNew={onCreateNew}
        onStartWriting={vi.fn()}
        onOpenRecentFile={vi.fn()}
        onOpenRecentWorkspace={vi.fn()}
        onDropFiles={vi.fn()}
      />
    );

    await user.click(screen.getByRole("button", { name: "New page" }));

    expect(onCreateNew).toHaveBeenCalledOnce();
  });
});

describe("WelcomeScreen store wiring", () => {
  beforeEach(() => {
    useRecentPages.getState().clear();
    usePageSessionStore.getState().clearReveal();
    useFileStore.setState({
      files: [],
      currentFileId: null,
      openTarget: "none",
      rootPath: null,
      openFilePath: null,
      transientFile: null,
      recents: [],
      isSynced: true,
      isLoading: false,
      loadedContentIds: new Set(),
    });
    window.history.replaceState({}, "", "/editor");
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });
  afterEach(() => vi.unstubAllGlobals());

  const project = "/projects/Study";
  const plan = { id: "plan", name: "Plan.md", path: "Drafts/Plan.md" };
  const resume = () =>
    screen.getByRole("button", { name: /Continue writing.*Drafts\/Plan\.md.*Line 7/ });

  function recentProject(documents = [plan], read = async () => ({ markdown: "Draft", meta: {} })) {
    const invoke = vi.fn(async (command: string, { root }: { root?: string }) => {
      if (command === "workspace_scan") return { root, documents };
      if (command === "doc_read") return read();
    });
    vi.stubGlobal("__DOXMIND_DESKTOP__", {
      platform: "macos",
      invoke,
      listen: vi.fn(() => vi.fn()),
      getPathForFile: vi.fn(() => null),
    });
    useFileStore.setState({ recents: [{ kind: "folder", path: project }] });
    const { remember } = useRecentPages.getState();
    remember(project, "Old.md", 1);
    remember(project, plan.path, 7, 4);
    remember("/another", plan.path, 2, 9);
    renderWithIntl(<WelcomeScreen />);
    return invoke;
  }

  it("resumes exactly the displayed workspace Page and caret by keyboard without startup I/O", async () => {
    const user = userEvent.setup();
    const invoke = recentProject([{ ...plan, id: "other", path: "Archive/Plan.md" }, plan]);
    expect(invoke).not.toHaveBeenCalled();
    expect(screen.getAllByRole("button", { name: /Continue writing/ })).toHaveLength(1);
    resume().focus();
    await user.keyboard("{Enter}");
    await waitFor(() =>
      expect(usePageSessionStore.getState().revealRequest).toMatchObject({
        pageId: "plan",
        line: 7,
        column: 4,
      })
    );
    expect(useFileStore.getState()).toMatchObject({
      openTarget: "folder",
      rootPath: project,
      currentFileId: "plan",
    });
    expect(invoke).toHaveBeenCalledWith("doc_read", { root: project, path: plan.path });
    expect(invoke.mock.calls.some(([command]) => /write|create/.test(command))).toBe(false);
  });

  it("keeps opening the workspace itself separate and removes the resume hint on clear", async () => {
    const user = userEvent.setup();
    const invoke = recentProject();
    expect(resume()).toBeVisible();
    act(() => useRecentPages.getState().clear());
    expect(screen.queryByText(plan.path)).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Study/ }));
    expect(useFileStore.getState().rootPath).toBe(project);
    expect(useFileStore.getState().currentFileId).toBeNull();
    expect(invoke.mock.calls.some(([command]) => command === "doc_read")).toBe(false);
  });

  it("stays on workspace home after a rename without guessing a different same-name file", async () => {
    const invoke = recentProject([
      { ...plan, path: "Renamed.md", name: "Renamed.md" },
      { ...plan, id: "other", path: "Archive/Plan.md" },
    ]);
    fireEvent.click(resume());
    await waitFor(() => expect(notify.error).toHaveBeenCalledOnce());
    expect(useFileStore.getState()).toMatchObject({ rootPath: project, currentFileId: null });
    expect(usePageSessionStore.getState().revealRequest).toBeNull();
    expect(invoke.mock.calls.some(([command]) => command === "doc_read")).toBe(false);
  });

  it("keeps the folder usable if the Page disappears between scanning and reading", async () => {
    recentProject([plan], async () => {
      throw new Error("Page removed");
    });
    fireEvent.click(resume());
    await waitFor(() => expect(notify.error).toHaveBeenCalledOnce());
    expect(useFileStore.getState()).toMatchObject({
      rootPath: project,
      currentFileId: null,
      isSynced: true,
    });
    expect(usePageSessionStore.getState().revealRequest).toBeNull();
  });

  it("keeps a failed final refresh at home with a visible explanation", async () => {
    const read = vi
      .fn()
      .mockResolvedValueOnce({ markdown: "Draft", meta: {} })
      .mockRejectedValueOnce(new Error("Removed during refresh"));
    recentProject([plan], read);
    fireEvent.click(resume());
    await waitFor(() => expect(notify.error).toHaveBeenCalledOnce());
    expect(useFileStore.getState()).toMatchObject({ rootPath: project, currentFileId: null });
    expect(usePageSessionStore.getState().revealRequest).toBeNull();
  });

  it("never shows out-of-root paths or non-Markdown history", () => {
    recentProject();
    for (const path of ["/private/Doc.md", "../Other/Doc.md", "C:\\private\\Doc.md", "Sheet.csv"]) {
      act(() => useRecentPages.getState().remember(project, path, 3));
      expect(screen.queryByRole("button", { name: /Continue writing/ })).toBeNull();
    }
  });

  it.each([1, 2])(
    "abandons read %i after Clear Recents without repopulating either history",
    async (which) => {
      const pending = Promise.withResolvers<{ markdown: string; meta: Record<string, never> }>();
      const read = vi.fn(() => pending.promise);
      if (which === 2) read.mockResolvedValueOnce({ markdown: "Draft", meta: {} });
      recentProject([plan], read);
      fireEvent.click(resume());
      await waitFor(() => expect(read).toHaveBeenCalledTimes(which));
      await act(async () => {
        useRecentPages.getState().clear();
        useFileStore.setState({ recents: [] });
        pending.resolve({ markdown: "Draft", meta: {} });
        await pending.promise;
      });
      expect(useFileStore.getState()).toMatchObject({ recents: [], currentFileId: null });
      expect(useRecentPages.getState().pages).toEqual([]);
      expect(usePageSessionStore.getState().revealRequest).toBeNull();
    }
  );

  it("does not override a later choice or repeat a scan while the resume read is pending", async () => {
    const pending = Promise.withResolvers<{ markdown: string; meta: Record<string, never> }>();
    const invoke = recentProject(
      [plan, { ...plan, id: "next", path: "Next.md", name: "Next.md" }],
      () => pending.promise
    );
    const button = resume();
    fireEvent.click(button);
    fireEvent.click(button);
    await waitFor(() =>
      expect(invoke).toHaveBeenCalledWith("doc_read", { root: project, path: plan.path })
    );
    expect(invoke.mock.calls.filter(([command]) => command === "workspace_scan")).toHaveLength(1);
    await act(async () => {
      useFileStore.getState().setCurrentFile("next");
      pending.resolve({ markdown: "Draft", meta: {} });
      await pending.promise;
    });
    expect(useFileStore.getState().currentFileId).toBe("next");
    expect(usePageSessionStore.getState().revealRequest).toBeNull();
  });

  it("starts an untitled transient document from first-run", async () => {
    const user = userEvent.setup();

    renderWithIntl(<WelcomeScreen />);

    await user.click(screen.getByRole("button", { name: "New page" }));

    const state = useFileStore.getState();
    expect(state.transientFile?.name).toBe("Untitled-1.md");
    expect(state.currentFileId).toMatch(/^transient-/);
    expect(window.location.pathname).toMatch(/^\/editor\/transient-/);
  });

  it("does not duplicate the first-run actions in the bottom bar", () => {
    renderWithIntl(<WelcomeScreen />);

    expect(screen.getAllByRole("button", { name: /new/i })).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: /open folder/i })).toHaveLength(1);
  });

  it("blocks browser-only folder opening with the desktop-required notification", async () => {
    const user = userEvent.setup();
    const { notify } = await import("@/lib/notifications");
    const { pickNativeFolder } = await import("@/lib/native-dialog");

    renderWithIntl(<WelcomeScreen />);

    await user.click(screen.getByRole("button", { name: "Open Folder" }));

    await waitFor(() => {
      expect(notify.error).toHaveBeenCalledWith(
        "Opening folders and files requires the desktop app."
      );
    });
    expect(pickNativeFolder).not.toHaveBeenCalled();
  });
});
