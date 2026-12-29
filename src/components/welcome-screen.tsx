"use client";

import { useMemo, useRef } from "react";
import { useTranslations } from "next-intl";
import { notify } from "@/lib/notifications";
import { TRANSIENT_ID_PREFIX, useFileStore } from "@/stores/file-store";
import { usePageSessionStore } from "@/stores/page-session-store";
import { useRecentPages } from "@/stores/recent-pages";
import { getErrorMessage } from "@/lib/utils";
import { storeLogger } from "@/lib/logger";
import { useDesktopShell } from "@/hooks/use-desktop-shell";
import { pickNativeFolder, resolveDroppedFiles } from "@/lib/native-dialog";
import { navigateToEditorFile } from "@/lib/editor-navigation";
import { switchWorkspace } from "@/lib/workspace-switch";
import { documentTypeFromName, isMarkdownFile } from "@/lib/document-types";
import { StratigraphyWelcome } from "@/components/welcome/stratigraphy";
import type {
  WelcomeRecentFile,
  WelcomeRecentWorkspace,
  WelcomeVariantProps,
} from "@/components/welcome/types";

const log = storeLogger.child("Welcome");

const RECENT_FILE_LIMIT = 12;
const RECENT_WORKSPACE_LIMIT = 8;

function workspaceLabel(absolutePath: string): { name: string; parent: string } {
  const normalized = absolutePath.replaceAll("\\", "/").replace(/\/+$/, "");
  const parts = normalized.split("/").filter(Boolean);
  const name = parts.pop() ?? normalized;
  const parent = parts.length ? `/${parts.join("/")}` : "/";
  return { name, parent };
}

export function WelcomeScreen() {
  const tSidebar = useTranslations("sidebar");
  const t = useTranslations("welcome");
  const { isDesktop: isDesktopShell } = useDesktopShell();

  const recentsRaw = useFileStore((s) => s.recents);
  const recentPages = useRecentPages((s) => s.pages);
  const openingRecent = useRef(false);
  const openTarget = useFileStore((s) => s.openTarget);
  const rootPath = useFileStore((s) => s.rootPath);
  const openFilePath = useFileStore((s) => s.openFilePath);
  const openFolder = useFileStore((s) => s.openFolder);
  const openFile = useFileStore((s) => s.openFile);
  const createFile = useFileStore((s) => s.createFile);
  const nextUntitledName = useFileStore((s) => s.nextUntitledName);
  const createTransientFile = useFileStore((s) => s.createTransientFile);

  // With a mounted folder, New creates a real Markdown file in that workspace.
  // Without one, it starts an untitled buffer and asks for a save location on
  // first persist, matching the first-run "Start writing" path.
  const hasWorkspace = openTarget === "folder" && rootPath !== null;

  const recentWorkspaces = useMemo<WelcomeRecentWorkspace[]>(() => {
    const skip = openTarget === "folder" ? rootPath : null;
    return recentsRaw
      .filter((entry) => entry.kind === "folder" && entry.path !== skip)
      .slice(0, RECENT_WORKSPACE_LIMIT)
      .map((entry) => {
        const { name, parent } = workspaceLabel(entry.path);
        const page = recentPages.find((item) => item.root === entry.path);
        const lastPage =
          page &&
          page.line > 0 &&
          documentTypeFromName(page.path) === "markdown" &&
          !/^(?:[a-z]:|\/)|\\|(?:^|\/)\.\.?(?:\/|$)/i.test(page.path)
            ? page
            : undefined;
        return { path: entry.path, name, parent, lastPage };
      });
  }, [recentsRaw, openTarget, rootPath, recentPages]);

  const recentFiles = useMemo<WelcomeRecentFile[]>(() => {
    // Only standalone files belong here — a file that lives inside a recent
    // workspace is represented by that workspace folder (VSCode-style), so we
    // drop it. This also sweeps out documents that older builds recorded as
    // file recents before workspace docs stopped being tracked individually.
    const workspaceDirs = recentsRaw
      .filter((entry) => entry.kind === "folder")
      .map((entry) => entry.path.replace(/\/+$/, ""));
    const isInsideWorkspace = (filePath: string) =>
      workspaceDirs.some((dir) => filePath === dir || filePath.startsWith(`${dir}/`));
    return recentsRaw
      .filter(
        (entry) =>
          entry.kind === "file" && entry.path !== openFilePath && !isInsideWorkspace(entry.path)
      )
      .slice(0, RECENT_FILE_LIMIT)
      .flatMap((entry) => {
        const { name, parent } = workspaceLabel(entry.path);
        const documentType = documentTypeFromName(name);
        if (!documentType) return [];
        return [
          {
            absolutePath: entry.path,
            workspacePath: parent,
            name,
            documentType,
            lastOpened: "",
            editCount: 0,
            wordCount: 0,
            preview: parent,
          },
        ];
      });
  }, [recentsRaw, openFilePath]);

  const handleOpenFolder = async () => {
    if (!isDesktopShell) {
      notify.error(tSidebar("openWorkspaceRequiresDesktop"));
      return;
    }
    try {
      const selected = await pickNativeFolder(tSidebar("openFolder"));
      if (!selected) return;
      await openFolder(selected);
    } catch (error) {
      log.error("Failed to open folder", error);
      const { title, description } = getErrorMessage(error);
      notify.error(title, { description });
    }
  };

  const handleCreateNew = async () => {
    const name = nextUntitledName();
    if (!hasWorkspace) {
      handleStartWriting();
      return;
    }
    try {
      const newId = await createFile(name, "", null);
      navigateToEditorFile(newId);
    } catch (error) {
      log.error("Failed to create new Page", error);
      const { title, description } = getErrorMessage(error);
      notify.error(title, { description });
    }
  };

  // VSCode-style: spin up an in-memory untitled buffer and route to it.
  // The editor will prompt for a save location on the first persist via
  // pickNativeSaveLocation. Available regardless of hasWorkspace — that's
  // the whole point of the transient buffer pathway.
  const handleStartWriting = () => {
    try {
      const name = nextUntitledName();
      const id = createTransientFile(name);
      navigateToEditorFile(id);
    } catch (error) {
      log.error("Failed to start untitled buffer", error);
      const { title, description } = getErrorMessage(error);
      notify.error(title, { description });
    }
  };

  const resumeWorkspacePage = async (root: string, path: string) => {
    const page = useRecentPages.getState().pages.find((p) => p.root === root && p.path === path);
    if (!page || !(await switchWorkspace({ kind: "folder", path: root }))) return;

    // This component unmounts when the folder opens. Respect later choices and Clear Recents.
    const atHome = () => {
      const state = useFileStore.getState();
      return state.openTarget === "folder" && state.rootPath === root && !state.currentFileId;
    };
    const canResume = () => atHome() && useRecentPages.getState().pages.includes(page);
    if (!canResume()) return;
    const state = useFileStore.getState();
    const file = state.files.find((item) => item.storageHandle?.relPath === path);
    if (
      !file ||
      file.isFolder ||
      file.isAsset ||
      !isMarkdownFile(file) ||
      file.id.startsWith(TRANSIENT_ID_PREFIX) ||
      state.getFile(file.id) !== file
    ) {
      notify.error(t("resumeUnavailable"));
      return;
    }

    // A cold open normally selects before reading. Read first so an unreadable Page
    // leaves the workspace usable. Navigation then rechecks the disk before switching.
    try {
      await state.loadFileContent(file.id, { throwOnError: true });
    } catch {
      if (canResume()) notify.error(t("resumeUnavailable"));
      return;
    }
    if (!canResume()) return;
    const loaded = useFileStore.getState();
    if (
      !loaded.loadedContentIds.has(file.id) ||
      loaded.getFile(file.id)?.storageHandle?.relPath !== path
    ) {
      notify.error(t("resumeUnavailable"));
      return;
    }
    // Re-selecting home invalidates the in-flight navigation if history is cleared
    // during its final disk check, before mounting an editor can recreate that history.
    const stop = useRecentPages.subscribe(({ pages }) => {
      if (!pages.length && atHome()) void state.requestCurrentFile(null);
    });
    try {
      if (!(await navigateToEditorFile(file.id))) {
        if (canResume()) notify.error(t("resumeUnavailable"));
        return;
      }
      const current = useFileStore.getState();
      if (
        current.rootPath === root &&
        current.currentFileId === file.id &&
        current.getFile(file.id)?.storageHandle?.relPath === path
      ) {
        usePageSessionStore.getState().requestReveal(file.id, page.line, page.column);
      }
    } finally {
      stop();
    }
  };

  const handleOpenRecentWorkspace = async (path: string, resumePath?: string) => {
    if (openingRecent.current) return;
    openingRecent.current = true;
    try {
      if (resumePath) await resumeWorkspacePage(path, resumePath);
      else await openFolder(path);
    } catch (error) {
      // Expected when a recent points at a deleted/moved folder — it's already
      // pruned from recents. Warn (not error) so the dev overlay stays quiet.
      log.warn("Failed to open recent workspace (removed from recents)", { path });
      const { title, description } = getErrorMessage(error);
      notify.error(title, { description });
    } finally {
      openingRecent.current = false;
    }
  };

  // Drag-and-drop onto the welcome screen: a dropped folder mounts as a
  // workspace, a dropped file opens standalone. Folders win when both are
  // dropped (the workspace represents the files inside it).
  const handleDropFiles = async (files: File[]) => {
    if (!isDesktopShell) {
      notify.error(tSidebar("openWorkspaceRequiresDesktop"));
      return;
    }
    try {
      const resolved = await resolveDroppedFiles(files);
      const folder = resolved.find((entry) => entry.isDirectory);
      if (folder) {
        await openFolder(folder.path);
        return;
      }
      const file = resolved.find((entry) => !entry.isDirectory);
      if (file) await openFile(file.path);
    } catch (error) {
      log.error("Failed to open dropped item", error);
      const { title, description } = getErrorMessage(error);
      notify.error(title, { description });
    }
  };

  const handleOpenRecentFile = async (file: WelcomeRecentFile) => {
    try {
      await openFile(file.absolutePath);
    } catch (error) {
      // Expected when a recent points at a deleted/moved file — openFile already
      // dropped it from recents. Warn (not error) so the dev overlay stays quiet.
      log.warn("Failed to open recent file (removed from recents)", {
        path: file.absolutePath,
      });
      const { title, description } = getErrorMessage(error);
      notify.error(title, { description });
    }
  };

  const variantProps: WelcomeVariantProps = {
    recentFiles,
    recentWorkspaces,
    isDesktopShell,
    hasWorkspace,
    onOpenFolder: handleOpenFolder,
    onCreateNew: handleCreateNew,
    onStartWriting: handleStartWriting,
    onOpenRecentFile: handleOpenRecentFile,
    onOpenRecentWorkspace: handleOpenRecentWorkspace,
    onDropFiles: handleDropFiles,
  };

  return <StratigraphyWelcome {...variantProps} />;
}
