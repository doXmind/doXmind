"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { openSettings } from "@/lib/workspace-switch";
import { Settings } from "@/components/icons";
import { notify } from "@/lib/notifications";
import { useRef, useState } from "react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { FolderTree, type FolderTreeHandle } from "./folder-tree";
import { BulkActionBar } from "./bulk-action-bar";
import { UpdatePill } from "./update-pill";
import { TemplatePicker, getLocalizedFileName, type FileTemplate } from "./template-picker";
import { WorkspaceHeader } from "./workspace-header";
import { SearchSidebar } from "./search-sidebar";
import { PageRelocationPreview } from "./page-relocation-preview";
import { useFileStore } from "@/stores/file-store";
import { useLayoutStore } from "@/stores/layout-store";
import { getErrorMessage } from "@/lib/utils";
import { storeLogger } from "@/lib/logger";
import { navigateToEditorFile } from "@/lib/editor-navigation";
import { preparePageCreation } from "@/lib/new-page";
import { createUntitledPage } from "@/lib/create-untitled-page";
import { useTranslations, useLocale } from "next-intl";

const log = storeLogger.child("FilesSidebar");

export function FilesSidebar() {
  return (
    <PageRelocationPreview>
      <FilesSidebarContent />
    </PageRelocationPreview>
  );
}

function FilesSidebarContent() {
  const t = useTranslations("sidebar");
  const locale = useLocale();
  const router = useRouter();
  const createFile = useFileStore((s) => s.createFile);
  const createFolder = useFileStore((s) => s.createFolder);
  const files = useFileStore((s) => s.files);
  const isLoading = useFileStore((s) => s.isLoading);
  const isSynced = useFileStore((s) => s.isSynced);
  const [isTemplatePickerOpen, setIsTemplatePickerOpen] = useState(false);
  const [foldersExpanded, setFoldersExpanded] = useState(false);
  const sidebarView = useLayoutStore((s) => s.sidebarView);
  const setSidebarView = useLayoutStore((s) => s.setSidebarView);
  const folderTreeRef = useRef<FolderTreeHandle>(null);

  const handleCreateFile = async (parentId: string | null = null) => {
    const currentFiles = useFileStore
      .getState()
      .files.filter((f) => !f.isFolder && f.parentId === parentId);

    let maxNum = 0;
    currentFiles.forEach((file) => {
      const match = file.name.match(/^Untitled-(\d+)\.md$/);
      if (match) {
        const num = parseInt(match[1], 10);
        if (num > maxNum) maxNum = num;
      }
    });

    try {
      if (!(await preparePageCreation())) return;
      const newId = await createUntitledPage(createFile, maxNum + 1, parentId);
      navigateToEditorFile(newId);
    } catch (error) {
      log.error("Failed to create file", error);
      const { title, description } = getErrorMessage(error);
      notify.error(title, { description });
    }
  };

  const handleTemplateSelect = async (template: FileTemplate) => {
    const currentFiles = useFileStore
      .getState()
      .files.filter((f) => !f.isFolder && f.parentId === null);
    const localName = getLocalizedFileName(template.id, template.defaultFileName, locale);

    let counter = 0;
    let name: string;
    do {
      counter++;
      name = counter === 1 ? `${localName}.md` : `${localName} ${counter}.md`;
    } while (currentFiles.some((f) => f.name === name));

    try {
      if (!(await preparePageCreation())) return;
      const markdown = template.getContent(locale);
      const newId = await createFile(name, markdown, null);
      navigateToEditorFile(newId);
    } catch (error) {
      log.error("Failed to create file from template", error);
      const { title, description } = getErrorMessage(error);
      notify.error(title, { description });
      throw error;
    }
  };

  const handleCreateFolder = async (parentId: string | null = null) => {
    const folders = useFileStore.getState().getFolders(parentId);
    const name = `New Folder ${folders.length + 1}`;
    try {
      await createFolder(name, parentId);
    } catch (error) {
      log.error("Failed to create folder", error);
      const { title, description } = getErrorMessage(error);
      notify.error(title, { description });
    }
  };

  return (
    <div className="sidebar-glass flex h-full flex-col pt-11 text-[var(--sidebar-text)]">
      <WorkspaceHeader
        onCreateFile={() => handleCreateFile(null)}
        onCreateFolder={() => handleCreateFolder(null)}
        onOpenTemplatePicker={() => setIsTemplatePickerOpen(true)}
        onCollapseAll={() => folderTreeRef.current?.collapseAll()}
        canCollapseAll={sidebarView === "files" && files.some((file) => file.isFolder)}
        foldersExpanded={foldersExpanded}
        searching={sidebarView === "search"}
        onOpenSearch={() => setSidebarView(sidebarView === "search" ? "files" : "search")}
      />

      {sidebarView === "search" ? (
        <SearchSidebar />
      ) : (
        <ScrollArea className="min-h-0 flex-1">
          {/* min-h-full lets FolderTree's spacer reach the bottom of the
              scroll viewport so right-clicks on empty space below the
              last row still hit the empty-area context menu. */}
          <div className="flex min-h-full flex-col px-1.5 pb-3 pt-1">
            {isLoading && !isSynced ? (
              <FileListSkeleton />
            ) : (
              <FolderTree
                onExpandedChange={setFoldersExpanded}
                ref={folderTreeRef}
                onCreateFile={handleCreateFile}
                onCreateFolder={handleCreateFolder}
              />
            )}
          </div>
        </ScrollArea>
      )}

      <BulkActionBar />

      <UpdatePill />

      {/* `autohide-scrollbar` + `overflow-y-hidden` reserves the same
          scrollbar gutter the tree's ScrollArea reserves (scrollbar-gutter:
          stable applies to any scroll container, including a hidden one), so
          this row's right edge lands on the tree rows' right edge instead of
          11px past it. */}
      <div className="autohide-scrollbar overflow-y-hidden px-1.5 pb-3 pt-2">
        <Link
          href="/settings"
          onNavigate={(event) => {
            event.preventDefault();
            void openSettings(router);
          }}
          className="text-ui-base flex h-8 w-full items-center gap-2 rounded-lg px-2.5 font-medium text-[var(--sidebar-text)] transition-colors hover:bg-[var(--sidebar-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        >
          <Settings className="h-[18px] w-[18px] text-[var(--sidebar-icon)]" />
          {t("settings")}
        </Link>
      </div>

      <TemplatePicker
        open={isTemplatePickerOpen}
        onClose={() => setIsTemplatePickerOpen(false)}
        onSelect={handleTemplateSelect}
      />
    </div>
  );
}

/** Skeleton placeholder shown while file list loads from backend */
function FileListSkeleton() {
  return (
    <div className="space-y-1">
      {[1, 2, 3, 4].map((i) => (
        <div key={i} className="flex items-center gap-2 rounded-lg px-2 py-2">
          <div className="h-4 w-4 animate-pulse rounded bg-muted" />
          <div className="flex flex-1 flex-col gap-1">
            <div
              className="h-3.5 animate-pulse rounded bg-muted"
              style={{ width: `${50 + i * 12}%` }}
            />
            <div className="h-2.5 w-16 animate-pulse rounded bg-muted/60" />
          </div>
        </div>
      ))}
    </div>
  );
}
