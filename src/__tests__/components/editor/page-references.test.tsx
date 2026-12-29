import { fireEvent, render, screen, waitFor } from "@testing-library/react";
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
    scan.mockResolvedValue([{ id: "a", path: "A.md", revision: "r1", line: 3, excerpt: "[[B]]" }]);
    read.mockResolvedValue({ revision: "r1" });
    navigate.mockResolvedValue(true);
    useFileStore.setState({ rootPath: "/notes", currentFileId: "b", files: [source] });
    usePageSessionStore.setState({ revealRequest: null });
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
