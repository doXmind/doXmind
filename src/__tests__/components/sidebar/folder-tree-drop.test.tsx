import { NextIntlClientProvider } from "next-intl";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FolderTree } from "@/components/sidebar/folder-tree";
import { UnifiedHeader } from "@/components/editor/unified-header";
import { useFileStore, type FileItem } from "@/stores/file-store";
import en from "@/messages/en.json";

const initial = useFileStore.getState();
afterEach(() => {
  cleanup();
  useFileStore.setState(initial);
});

function showTree() {
  const move = vi.fn();
  const importFile = vi.fn();
  const page: FileItem = {
    id: "page",
    name: "Plan.md",
    content: "",
    documentType: "markdown",
    parentId: null,
    isFolder: false,
    position: 0,
    isFavorite: false,
    createdAt: "",
    updatedAt: "",
    wordCount: 0,
    preview: "",
  };
  useFileStore.setState({
    files: [
      page,
      { ...page, id: "folder", name: "Notes", isFolder: true },
      { ...page, id: "nested", name: "Draft.md", parentId: "folder" },
    ],
    openTarget: "folder",
    rootPath: "/workspace",
    currentFileId: page.id,
    openTabIds: [page.id],
    moveFileToFolder: move,
    importExternalFile: importFile,
    selectedFileIds: new Set(),
  });
  render(
    <NextIntlClientProvider locale="en" messages={en} timeZone="UTC">
      <UnifiedHeader />
      <FolderTree onCreateFile={vi.fn()} onCreateFolder={vi.fn()} />
    </NextIntlClientProvider>
  );
  const folder = screen.getByRole("button", { name: "Notes" });
  fireEvent.click(folder);
  const plan = screen.getByRole("button", { name: "Plan" });
  const draft = screen.getByRole("button", { name: "Draft" });
  const data = new Map<string, string>();
  const dataTransfer = {
    setData: (key: string, value: string) => data.set(key, value),
    getData: (key: string) => data.get(key) ?? "",
    get types() {
      return [...data.keys()];
    },
    dropEffect: "none",
    items: [],
    files: [],
  };
  const drop = (target: HTMLElement) => {
    fireEvent.dragOver(target, { dataTransfer });
    fireEvent.drop(target, { dataTransfer });
  };
  return { move, importFile, plan, draft, folder, dataTransfer, drop };
}

it("selects the visible range across expanded folders but ignores a collapsed anchor", () => {
  const { draft, folder, plan } = showTree();
  fireEvent.click(draft, { metaKey: true });
  fireEvent.click(plan, { shiftKey: true });
  expect(useFileStore.getState().selectedFileIds).toEqual(new Set(["nested", "page"]));
  fireEvent.click(plan, { metaKey: true });
  fireEvent.click(draft, { metaKey: true });
  fireEvent.click(folder);
  fireEvent.click(plan, { shiftKey: true });
  expect(useFileStore.getState().selectedFileIds.size).toBe(0);
});

describe("workspace drop targets", () => {
  it("never moves a file when a tab lands on the folder tree", () => {
    const { move, folder, dataTransfer, drop } = showTree();
    fireEvent.dragStart(screen.getByRole("tab"), { dataTransfer });
    drop(folder);
    expect(move).not.toHaveBeenCalled();
    expect(dataTransfer.dropEffect).toBe("none");
  });

  it("ignores unrelated text even if it matches a local file id", () => {
    const { move, folder, dataTransfer, drop } = showTree();
    dataTransfer.setData("text/plain", "page");
    drop(folder);
    expect(move).not.toHaveBeenCalled();
  });

  it("rejects stale drag data after the source drag has ended", () => {
    const { move, plan, folder, dataTransfer, drop } = showTree();
    const row = plan.closest("[draggable=true]")!;
    fireEvent.dragStart(row, { dataTransfer });
    fireEvent.dragEnd(row, { dataTransfer });
    drop(folder);
    expect(move).not.toHaveBeenCalled();
  });

  it("imports an OS file dropped on a nested Page into the same folder", async () => {
    const { move, importFile, draft } = showTree();
    const dataTransfer = {
      items: [{ kind: "file" }],
      files: [{ name: "New.md", arrayBuffer: async () => new ArrayBuffer(1) }],
      dropEffect: "none",
    };
    fireEvent.dragOver(draft, { dataTransfer });
    expect(dataTransfer.dropEffect).toBe("copy");
    fireEvent.drop(draft, { dataTransfer });
    await waitFor(() =>
      expect(importFile).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ name: "New.md", parentId: "folder", mode: "create" })
      )
    );
    expect(move).not.toHaveBeenCalled();
  });

  it("resolves a file row to its parent and leaves the root spacer usable", () => {
    const { move, plan, draft, dataTransfer, drop } = showTree();
    fireEvent.dragStart(plan.closest("[draggable=true]")!, { dataTransfer });
    drop(draft);
    expect(move).toHaveBeenCalledExactlyOnceWith(
      "page",
      "folder",
      expect.objectContaining({ confirm: expect.any(Function) })
    );
    fireEvent.dragStart(draft.closest("[draggable=true]")!, { dataTransfer });
    drop(screen.getByTestId("folder-tree-drop-root"));
    expect(move).toHaveBeenLastCalledWith("nested", null, expect.anything());
  });

  it("rejects dropping a folder onto one of its own files", () => {
    const { move, folder, draft, dataTransfer, drop } = showTree();
    fireEvent.dragStart(folder, { dataTransfer });
    drop(draft);
    expect(dataTransfer.dropEffect).toBe("none");
    expect(move).not.toHaveBeenCalled();
  });
});
