import { NextIntlClientProvider } from "next-intl";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { WorkspaceHome } from "@/components/workspace/workspace-home";
import { useFileStore, type FileItem } from "@/stores/file-store";
import { useRecentPages } from "@/stores/recent-pages";
import { usePageSessionStore } from "@/stores/page-session-store";
import en from "@/messages/en.json";

const navigate = vi.hoisted(() => vi.fn());
vi.mock("@/lib/editor-navigation", () => ({ navigateToEditorFile: navigate }));

const plan: FileItem = {
  id: "plan",
  name: "Plan",
  content: "",
  isFolder: false,
  parentId: null,
  position: 0,
  isFavorite: false,
  createdAt: "",
  updatedAt: "",
  wordCount: 0,
  preview: "",
  documentType: "markdown",
  storageHandle: {
    mode: "disk",
    id: "plan",
    kind: "document",
    relPath: "notes/Plan.md",
    path: "notes/Plan.md",
  },
};

const showHome = () =>
  render(
    <NextIntlClientProvider locale="en" messages={en} timeZone="UTC">
      <WorkspaceHome />
    </NextIntlClientProvider>
  );

describe("WorkspaceHome", () => {
  beforeEach(() => {
    navigate.mockReset();
    usePageSessionStore.getState().clearReveal();
    useRecentPages.getState().clear();
    useFileStore.setState({ files: [plan], rootPath: "/projects", openTarget: "folder" });
  });

  it("shows only existing Pages in this root and requests the last active line after navigation", async () => {
    const { remember } = useRecentPages.getState();
    remember("/projects", "notes/Plan.md", 17, 6);
    remember("/other", "notes/Plan.md", 5);
    remember("/projects", "missing.md", 7);
    navigate.mockResolvedValue(true);
    showHome();
    expect(screen.queryByText("missing.md")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Plan.md.*Line 17/ }));
    await waitFor(() =>
      expect(usePageSessionStore.getState().revealRequest).toMatchObject({
        pageId: "plan",
        line: 17,
        column: 6,
      })
    );
    expect(navigate).toHaveBeenCalledWith("plan");
  });

  it("does not leave a stale reveal when navigation fails", async () => {
    useRecentPages.getState().remember("/projects", "notes/Plan.md", 17);
    navigate.mockResolvedValue(false);
    showHome();
    fireEvent.click(screen.getByRole("button", { name: /Plan.md/ }));
    await waitFor(() => expect(navigate).toHaveBeenCalled());
    expect(usePageSessionStore.getState().revealRequest).toBeNull();
  });

  it("keeps the path and line distinct for same-name Pages in keyboard order", async () => {
    const user = userEvent.setup();
    const path = "archive/releases/Plan.md";
    const archived = {
      ...plan,
      id: "archived",
      storageHandle: { ...plan.storageHandle!, id: "archived", path, relPath: path },
    };
    useFileStore.setState({ files: [plan, archived] });
    useRecentPages.getState().remember("/projects", path, 42);
    useRecentPages.getState().remember("/projects", "notes/Plan.md", 17);
    navigate.mockResolvedValue(true);
    showHome();
    await user.tab();
    expect(screen.getByRole("button", { name: /notes\/Plan.md.*Line 17/ })).toHaveFocus();
    await user.tab();
    const next = screen.getByRole("button", { name: /archive\/releases\/Plan.md.*Line 42/ });
    expect(next).toHaveFocus();
    expect(next).toHaveAttribute("title", path);
    await user.keyboard("{Enter}");
    expect(navigate).toHaveBeenCalledWith("archived");
    expect(usePageSessionStore.getState().revealRequest).toMatchObject({
      pageId: "archived",
      line: 42,
    });
  });

  it("does not surface a missing Page or a replacement attachment", () => {
    useFileStore.setState({ files: [{ ...plan, documentType: "pdf" }] });
    useRecentPages.getState().remember("/projects", "notes/Plan.md", 17);
    showHome();
    expect(screen.getByRole("heading", { name: "This folder is ready." })).toBeVisible();
    expect(screen.queryByRole("button", { name: /Plan.md/ })).toBeNull();
  });
});
