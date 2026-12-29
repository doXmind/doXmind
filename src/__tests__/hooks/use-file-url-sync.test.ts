import { act, renderHook } from "@testing-library/react";
import { expect, it } from "vitest";
import { useFileUrlSync } from "@/hooks/use-file-url-sync";
import { useFileStore } from "@/stores/file-store";
import { usePageSessionStore } from "@/stores/page-session-store";
import { useRecentPages } from "@/stores/recent-pages";

it("restores the current folder's caret on history navigation", async () => {
  const previous = useFileStore.getState();
  const path = window.location.pathname;
  window.history.replaceState(null, "", "/editor");
  const page = {
    id: "plan",
    name: "Plan.md",
    content: "Hello",
    isFolder: false,
    isFavorite: false,
    parentId: null,
    position: 0,
    createdAt: "",
    updatedAt: "",
    wordCount: 1,
    preview: "",
    storageHandle: { mode: "disk", id: "plan", kind: "document", relPath: "Plan.md" },
  } as const;
  useFileStore.setState({
    openTarget: "folder",
    rootPath: "/work",
    files: [page],
    isLoading: false,
    isSynced: true,
    currentFileId: null,
  });
  useRecentPages.getState().remember("/work", page.name, 1, 4);
  useRecentPages.getState().remember("/other", page.name, 1, 2);
  const { unmount } = renderHook(() => useFileUrlSync(null));
  try {
    await act(async () => {
      window.history.replaceState(null, "", "/editor/plan");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(usePageSessionStore.getState().revealRequest).toMatchObject({
      pageId: page.id,
      line: 1,
      column: 4,
    });
  } finally {
    unmount();
    usePageSessionStore.getState().clearReveal();
    useRecentPages.getState().clear();
    useFileStore.setState(previous);
    window.history.replaceState(null, "", path);
  }
});
