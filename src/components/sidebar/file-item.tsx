"use client";

import { MoreHorizontal, Check, X, CheckSquare, Square } from "@/components/icons";
import { DocumentGlyph } from "@/components/icons/document-glyphs";
import { useState, useRef, useEffect, useCallback } from "react";
import { useLocale, useTranslations } from "next-intl";
import { createPortal } from "react-dom";
import { notify } from "@/lib/notifications";
import { cn, getErrorMessage } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tooltip } from "@/components/ui/tooltip";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  MENU_PANEL_CLASS,
} from "@/components/ui/dropdown-menu";
import { useFileStore, type FileItem as FileItemType } from "@/stores/file-store";
import { useEditorStore } from "@/stores/editor-store";
import { storeLogger } from "@/lib/logger";
import { navigateToEditorFile } from "@/lib/editor-navigation";
import { FileActionsMenuItems, getMenuItemCount } from "@/components/sidebar/file-actions-menu";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { getDisplayName, isMarkdownFile, withOriginalExtension } from "@/lib/document-types";
import { openFileExternally, revealFileInFinder } from "@/lib/storage/reveal";
import { exportMarkdownAsPdf } from "@/lib/markdown-pdf-export";
import { copyPageMarkdownSource } from "@/lib/markdown-source-copy";
import { getSidebarTreePaddingLeft } from "./tree-layout";
import { usePageRelocationConfirmation } from "./use-page-relocation-confirmation";
import styles from "./file-item.module.css";

const log = storeLogger.child("FileItem");
const getNameWithoutExtension = getDisplayName;

interface FileItemProps {
  file: FileItemType;
  depth?: number;
}

// Store last clicked file ID for range selection (outside component to persist across renders)
let lastClickedFileId: string | null = null;

export function FileItem({ file, depth = 0 }: FileItemProps) {
  const t = useTranslations("sidebar");
  const locale = useLocale();
  // Fine-grained selectors — each FileItem only re-renders when its relevant state changes
  const isActive = useFileStore((s) => s.currentFileId === file.id);
  const deleteFile = useFileStore((s) => s.deleteFile);
  const renameFile = useFileStore((s) => s.renameFile);
  const moveFileToFolder = useFileStore((s) => s.moveFileToFolder);
  const justCreatedFileId = useFileStore((s) => s.justCreatedFileId);
  const clearJustCreatedFileId = useFileStore((s) => s.clearJustCreatedFileId);
  const isSelected = useFileStore((s) => s.selectedFileIds.has(file.id));
  const isSelectionMode = useFileStore((s) => s.selectedFileIds.size > 0);
  const toggleFileSelection = useFileStore((s) => s.toggleFileSelection);
  const selectFileRange = useFileStore((s) => s.selectFileRange);
  const clearSelection = useFileStore((s) => s.clearSelection);
  const loadFileContent = useFileStore((s) => s.loadFileContent);
  const [isRenaming, setIsRenaming] = useState(false);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);
  const [contextMenuFocusIndex, setContextMenuFocusIndex] = useState(-1);
  const [contextMenuReady, setContextMenuReady] = useState(false);
  const contextMenuRef = useRef<HTMLDivElement>(null);
  const [newName, setNewName] = useState(getNameWithoutExtension(file.name));
  const renameSubmitted = useRef(false);
  // OS Trash is the recovery path (per ADR 0005). Confirm is defense-in-depth;
  // older recovery artifacts, when present, travel with the source file.
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  const isCurrentFileDirty = useEditorStore((s) => (isActive ? s.isDirty : false));
  const isAttachment = !isMarkdownFile(file);
  // A listed workspace file with no editor: reveal and open-externally are all it can do.
  const isAsset = !!file.isAsset;
  const confirmPageRelocation = usePageRelocationConfirmation();

  // Close context menu when clicking outside
  useEffect(() => {
    if (!contextMenu) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (contextMenuRef.current && !contextMenuRef.current.contains(e.target as Node)) {
        setContextMenu(null);
        setContextMenuFocusIndex(-1);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const itemCount = getMenuItemCount(!!file.parentId, isAttachment, isAsset);
      const pageActionOffset = file.parentId ? 1 : 0;
      switch (e.key) {
        case "Escape":
          e.preventDefault();
          setContextMenu(null);
          setContextMenuFocusIndex(-1);
          break;
        case "ArrowDown":
          e.preventDefault();
          setContextMenuFocusIndex((prev) => (prev < itemCount - 1 ? prev + 1 : 0));
          break;
        case "ArrowUp":
          e.preventDefault();
          setContextMenuFocusIndex((prev) => (prev > 0 ? prev - 1 : itemCount - 1));
          break;
        case "Enter":
        case " ":
          e.preventDefault();
          if (isAsset) {
            setContextMenu(null);
            setContextMenuFocusIndex(-1);
            const run = contextMenuFocusIndex === 0 ? openFileExternally : revealFileInFinder;
            if (contextMenuFocusIndex === 0 || contextMenuFocusIndex === 1) {
              run(file).catch((error) => {
                log.error("Failed to open workspace file", error);
                const { title, description } = getErrorMessage(error);
                notify.error(title, { description });
              });
            }
          } else if (isAttachment) {
            if (contextMenuFocusIndex === 0) {
              setContextMenu(null);
              setContextMenuFocusIndex(-1);
              openFileExternally(file).catch((error) => {
                log.error("Failed to open file externally", error);
                const { title, description } = getErrorMessage(error);
                notify.error(title, { description });
              });
            } else if (contextMenuFocusIndex === 1) {
              setContextMenu(null);
              setContextMenuFocusIndex(-1);
              setNewName(getNameWithoutExtension(file.name));
              setIsRenaming(true);
            } else if (contextMenuFocusIndex === 2) {
              setContextMenu(null);
              setContextMenuFocusIndex(-1);
              revealFileInFinder(file).catch((error) => {
                log.error("Failed to reveal file in Finder", error);
                const { title, description } = getErrorMessage(error);
                notify.error(title, { description });
              });
            } else if (contextMenuFocusIndex === 3 && file.parentId) {
              setContextMenu(null);
              setContextMenuFocusIndex(-1);
              moveFileToFolder(file.id, null, { confirm: confirmPageRelocation }).catch((error) => {
                log.error("Failed to move file to root", error);
                notify.error(t("failedToMove"));
              });
            } else if (contextMenuFocusIndex === (file.parentId ? 4 : 3)) {
              setContextMenu(null);
              setContextMenuFocusIndex(-1);
              handleDelete();
            }
            break;
          }
          // Execute the action based on focused index
          // Indices: 0=Rename, 1=Reveal, [2=MoveToRoot], 2+offset=Copy Source,
          // 3+offset=Export PDF, 4+offset=Delete.
          if (contextMenuFocusIndex === 0) {
            setContextMenu(null);
            setContextMenuFocusIndex(-1);
            setNewName(getNameWithoutExtension(file.name));
            setIsRenaming(true);
          } else if (contextMenuFocusIndex === 1) {
            setContextMenu(null);
            setContextMenuFocusIndex(-1);
            revealFileInFinder(file).catch((error) => {
              log.error("Failed to reveal file in Finder", error);
              const { title, description } = getErrorMessage(error);
              notify.error(title, { description });
            });
          } else if (contextMenuFocusIndex === 2 && file.parentId) {
            // Move to Root (only when file is in a folder)
            setContextMenu(null);
            setContextMenuFocusIndex(-1);
            moveFileToFolder(file.id, null, { confirm: confirmPageRelocation }).catch((error) => {
              log.error("Failed to move file to root", error);
              notify.error(t("failedToMove"));
            });
          } else if (contextMenuFocusIndex === 2 + pageActionOffset) {
            setContextMenu(null);
            setContextMenuFocusIndex(-1);
            handleCopySource();
          } else if (contextMenuFocusIndex === 3 + pageActionOffset) {
            setContextMenu(null);
            setContextMenuFocusIndex(-1);
            handleExportPdf();
          } else if (contextMenuFocusIndex === 4 + pageActionOffset) {
            setContextMenu(null);
            setContextMenuFocusIndex(-1);
            handleDelete();
          }
          break;
        case "Home":
          e.preventDefault();
          setContextMenuFocusIndex(0);
          break;
        case "End":
          e.preventDefault();
          setContextMenuFocusIndex(itemCount - 1);
          break;
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Page action handlers are stable within this render
  }, [contextMenu, contextMenuFocusIndex]);

  // Handle right-click context menu
  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    // Calculate position with viewport boundary check
    const menuWidth = 180;
    const menuHeight = 260;
    let x = e.clientX;
    let y = e.clientY;

    if (x + menuWidth > window.innerWidth - 10) {
      x = window.innerWidth - menuWidth - 10;
    }
    if (y + menuHeight > window.innerHeight - 10) {
      y = window.innerHeight - menuHeight - 10;
    }

    setContextMenu({ x, y });
    setContextMenuFocusIndex(-1); // Reset focus when opening
    setContextMenuReady(false); // Disable hover effects initially
    // Enable hover effects after a short delay to prevent auto-highlight
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        setContextMenuReady(true);
      });
    });
  }, []);

  const handleClick = (e?: React.MouseEvent) => {
    if (isRenaming) return;

    // Multi-select: Ctrl+click toggles selection, Shift+click selects range
    if ((e?.ctrlKey || e?.metaKey) && !isAsset) {
      toggleFileSelection(file.id);
      lastClickedFileId = file.id;
    } else if (e?.shiftKey && lastClickedFileId && !isAsset) {
      const tree = e.currentTarget.closest("[data-sidebar-tree]");
      if (!tree) return;
      const ids = Array.from(
        tree.querySelectorAll<HTMLElement>("[data-sidebar-page]"),
        (row) => row.dataset.sidebarPage!
      );
      selectFileRange(lastClickedFileId, file.id, ids);
    } else {
      // Normal click: save a dirty Page before switching. The navigation
      // helper updates the store first, then the static-export-safe URL.
      if (isSelectionMode) {
        clearSelection();
      }
      if (isAsset) {
        void handleOpenExternally();
        return;
      }
      void navigateToEditorFile(file.id);
      lastClickedFileId = file.id;
    }
  };

  const handleDoubleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isAsset) return;
    renameSubmitted.current = false;
    setNewName(getNameWithoutExtension(file.name));
    setIsRenaming(true);
  };

  // Auto-enter rename mode for newly created files
  useEffect(() => {
    if (file.id === justCreatedFileId) {
      renameSubmitted.current = false;
      setNewName(getNameWithoutExtension(file.name));
      setIsRenaming(true);
      clearJustCreatedFileId();
    }
  }, [file.id, justCreatedFileId, file.name, clearJustCreatedFileId]);

  const handleRename = async () => {
    if (renameSubmitted.current) return;
    const trimmedName = newName.trim();
    // Bail on empty or unchanged names before any I/O. Compare against the
    // displayed (extension-stripped) name — that's what the input shows.
    if (!trimmedName || trimmedName === getNameWithoutExtension(file.name)) {
      setIsRenaming(false);
      return;
    }
    // The display name has its extension stripped, so recover the real filename
    // from the storage handle. Deriving the extension from the stripped display
    // name would default every type to ".md" and the backend would reject a
    // .pdf/.xlsx rename.
    const currentFilename =
      file.storageHandle?.relPath?.split("/").pop() ||
      file.storageHandle?.path?.split("/").pop() ||
      file.name;
    const fullName = withOriginalExtension(currentFilename, trimmedName);
    // Enter followed by blur is one action, even if the rename resolves before React unmounts the
    // input. Keep this session latched until another rename starts.
    renameSubmitted.current = true;
    try {
      await renameFile(file.id, fullName, { confirm: confirmPageRelocation });
    } catch (error) {
      renameSubmitted.current = false;
      log.error("Failed to rename file", error);
      notify.error(t("failedToRename"));
    }
    setIsRenaming(false);
  };

  const cancelRename = () => {
    renameSubmitted.current = false;
    setNewName(getNameWithoutExtension(file.name));
    setIsRenaming(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
    if (e.key === "Enter") {
      handleRename();
    } else if (e.key === "Escape") {
      cancelRename();
    }
  };

  const handleDelete = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setIsDeleteConfirmOpen(true);
  };

  const handleDeleteConfirmed = async () => {
    try {
      await deleteFile(file.id);
      const nextId = useFileStore.getState().currentFileId;
      navigateToEditorFile(nextId);
    } catch (error) {
      log.error("Failed to delete file", error);
      // Surface the specific backend message — in particular the
      // "document moved to Trash but a legacy artifact move failed" partial-fail
      // signal — instead of the generic "delete failed" string. The user
      // needs to know whether the .md is already in Trash so they don't
      // re-try and double-delete.
      const { title, description } = getErrorMessage(error);
      notify.error(title || t("failedToDelete"), description ? { description } : undefined);
    }
  };

  const handleExportPdf = () => {
    // PDF: navigate to the Page, render and save it locally through Electron,
    // then restore the user's previous navigation. No printer or server.
    void (async () => {
      try {
        const result = await exportMarkdownAsPdf({
          fileId: file.id,
          fileName: file.name,
        });
        if (!result.ok && result.error && result.error !== "cancelled") {
          notify.error(t("failedToExport", { format: "PDF" }));
        }
      } catch (err) {
        log.error("Failed to export PDF", err);
        notify.error(t("failedToExport", { format: "PDF" }));
      }
    })();
  };

  const handleCopySource = () => {
    void copyPageMarkdownSource(file.id, t("copyMarkdownSource")).catch((error) => {
      log.error("Failed to copy Markdown source", error);
      notify.error(t("failedToCopyMarkdownSource"), {
        description: error instanceof Error ? error.message : undefined,
      });
    });
  };

  // Context menu action handlers (close menu, then execute)
  const handleContextMenuRename = () => {
    setContextMenu(null);
    renameSubmitted.current = false;
    setNewName(getNameWithoutExtension(file.name));
    setIsRenaming(true);
  };

  const handleOpenExternally = async () => {
    try {
      await openFileExternally(file);
    } catch (error) {
      log.error("Failed to open file externally", error);
      const { title, description } = getErrorMessage(error);
      notify.error(title, { description });
    }
  };

  const handleContextMenuOpenExternally = () => {
    setContextMenu(null);
    void handleOpenExternally();
  };

  const handleContextMenuRevealInFinder = async () => {
    setContextMenu(null);
    try {
      await revealFileInFinder(file);
    } catch (error) {
      log.error("Failed to reveal file in Finder", error);
      const { title, description } = getErrorMessage(error);
      notify.error(title, { description });
    }
  };

  const handleContextMenuMoveToRoot = async () => {
    setContextMenu(null);
    try {
      await moveFileToFolder(file.id, null, { confirm: confirmPageRelocation });
    } catch (error) {
      log.error("Failed to move file to root", error);
      notify.error(t("failedToMove"));
    }
  };

  const handleContextMenuDelete = () => {
    setContextMenu(null);
    handleDelete();
  };

  const handleContextMenuCopySource = () => {
    setContextMenu(null);
    handleCopySource();
  };

  const handleContextMenuExportPdf = () => {
    setContextMenu(null);
    handleExportPdf();
  };

  // Hover-prefetch: when the cursor settles on a file row for ~100ms (the
  // instant.page-validated click-intent threshold), kick off loadFileContent
  // in the background. By the time the user clicks, the read path has
  // already populated loadedContentIds and the click takes the warm path —
  // no LoadingPlaceholder flashes. loadFileContent dedupes concurrent calls
  // via pendingContentLoads; PDF/Excel branches early-return cheaply and
  // still pre-fill loadedContentIds to skip the first-mount race.
  const HOVER_PREFETCH_MS = 100;
  const hoverPrefetchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancelHoverPrefetch = useCallback(() => {
    if (hoverPrefetchTimerRef.current !== null) {
      clearTimeout(hoverPrefetchTimerRef.current);
      hoverPrefetchTimerRef.current = null;
    }
  }, []);

  const handleMouseEnterPrefetch = useCallback(() => {
    if (isRenaming) return;
    cancelHoverPrefetch();
    const id = file.id;
    hoverPrefetchTimerRef.current = setTimeout(() => {
      hoverPrefetchTimerRef.current = null;
      void loadFileContent(id);
    }, HOVER_PREFETCH_MS);
  }, [cancelHoverPrefetch, file.id, isRenaming, loadFileContent]);

  useEffect(() => cancelHoverPrefetch, [cancelHoverPrefetch]);

  return (
    <div
      // FolderTree owns the drag session for both file and folder rows.
      data-drop-target-id={file.id}
      // An asset drag would reach moveAttachment, which rejects it by design.
      draggable={!isRenaming && !isSelectionMode && !isAsset}
      onClick={handleClick}
      onDoubleClick={handleDoubleClick}
      onContextMenu={handleContextMenu}
      onMouseEnter={handleMouseEnterPrefetch}
      onMouseLeave={cancelHoverPrefetch}
      className={cn(
        "group/file relative flex min-h-8 cursor-pointer select-none items-center gap-2 overflow-hidden rounded-lg pr-2.5 transition-colors duration-100",
        styles.row,
        isSelected
          ? "bg-primary/10 dark:bg-primary/20"
          : isActive
            ? "bg-[var(--sidebar-active)] text-foreground"
            : "text-[var(--sidebar-text)] hover:bg-[var(--sidebar-hover)]"
      )}
      style={{
        paddingLeft: "min(" + getSidebarTreePaddingLeft(depth) + "px, 40%)",
        // The active row is #ffffff on the sidebar's #f6f6f7 glass — 1.08:1,
        // i.e. invisible on its own. The lift the design already authored
        // (--sidebar-active-border / --sidebar-active-shadow, both themed) was
        // defined in globals.css and never referenced anywhere; it is what
        // makes a white chip read on a near-white surface.
        ...(isActive && !isSelected
          ? {
              boxShadow:
                "inset 0 0 0 1px var(--sidebar-active-border), var(--sidebar-active-shadow)",
            }
          : null),
      }}
    >
      {/* Checkbox for multi-select */}
      {(isSelectionMode || isSelected) && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            toggleFileSelection(file.id);
          }}
          className="flex-shrink-0"
          aria-label={isSelected ? t("deselectFile") : t("selectFile")}
        >
          {isSelected ? (
            <CheckSquare className="h-5 w-5 text-primary md:h-4 md:w-4" />
          ) : (
            <Square className="h-5 w-5 text-muted-foreground md:h-4 md:w-4" />
          )}
        </button>
      )}

      {/* No 20x20 wrapper box: folder rows put their 18px glyph straight in the
          row, so wrapping this one centred it 1px right and pushed the label
          2px right of every folder label at the same depth. One glyph, one left
          edge per depth. */}
      <DocumentGlyph
        file={file}
        active={isActive}
        className={cn("h-[18px] w-[18px] shrink-0", !isActive && "text-[var(--sidebar-icon)]")}
      />

      <div className="min-w-0 flex-1">
        {isRenaming ? (
          <div className="flex items-center gap-1">
            <Input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onBlur={handleRename}
              onKeyDown={handleKeyDown}
              onFocus={(e) => e.target.select()}
              onClick={(e) => e.stopPropagation()}
              className="h-8 flex-1 px-2 py-0 text-base md:h-6 md:px-1 md:text-sm"
              autoFocus
            />
            <button
              onMouseDown={(e) => {
                e.preventDefault(); // Prevent blur before click fires
                handleRename();
              }}
              className="flex-shrink-0 rounded p-0.5 hover:bg-accent"
              aria-label={t("confirmRename")}
            >
              <Check className="h-4 w-4 text-primary" />
            </button>
            <button
              onMouseDown={(e) => {
                e.preventDefault(); // Prevent blur before click fires
                cancelRename();
              }}
              className="flex-shrink-0 rounded p-0.5 hover:bg-accent"
              aria-label={t("cancelRename")}
            >
              <X className="h-4 w-4 text-muted-foreground" />
            </button>
          </div>
        ) : (
          // Weight is constant across selection. Going 500 -> 600 on the active
          // row re-measured the text (scrollWidth 294 -> 299 here), so a name
          // that just fit re-truncated the moment you selected it. Notion tints
          // the active row; it does not re-weight it.
          <button
            type="button"
            data-sidebar-entry
            data-sidebar-page={file.id}
            aria-current={isActive ? "page" : undefined}
            title={file.storageHandle?.relPath ?? file.name}
            className="text-ui-base block h-8 w-full min-w-0 truncate text-left font-medium leading-5 focus-visible:outline-none"
          >
            {getNameWithoutExtension(file.name)}
          </button>
        )}
      </div>

      {/* A flex sibling, not an absolutely positioned overlay. The stamp used to
          float over the name's box with only 48px reserved for it, so any file
          30+ days old ("Mar 12, 2024" is 71.8px) printed straight through its
          own truncated name. In flow the name truncates first and the overlap
          is zero for every label getRelativeTimeLabel can emit. */}
      {!isRenaming && (
        <span
          aria-hidden
          className={cn(
            styles.timestamp,
            "text-ui-xs hidden shrink-0 tabular-nums text-[var(--sidebar-muted)] md:block"
          )}
        >
          {getRelativeTimeLabel(file.updatedAt, locale, t)}
        </span>
      )}

      {/* Actions - Always visible on mobile via menu button */}
      <div
        className="flex items-center transition-opacity md:hidden"
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <DropdownMenu>
          <Tooltip content={t("fileOptions")} side="right">
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-10 w-10 md:h-8 md:w-8"
                aria-label={t("fileOptions")}
              >
                <MoreHorizontal className="h-5 w-5 md:h-4 md:w-4" />
              </Button>
            </DropdownMenuTrigger>
          </Tooltip>
          <DropdownMenuContent align="end">
            <FileActionsMenuItems
              isAsset={isAsset}
              variant="dropdown"
              hasParent={!!file.parentId}
              isAttachment={isAttachment}
              onOpenExternally={handleOpenExternally}
              onRename={() => {
                renameSubmitted.current = false;
                setNewName(getNameWithoutExtension(file.name));
                setIsRenaming(true);
              }}
              onRevealInFinder={async () => {
                try {
                  await revealFileInFinder(file);
                } catch (error) {
                  log.error("Failed to reveal file in Finder", error);
                  const { title, description } = getErrorMessage(error);
                  notify.error(title, { description });
                }
              }}
              onMoveToRoot={async () => {
                try {
                  await moveFileToFolder(file.id, null, { confirm: confirmPageRelocation });
                } catch (error) {
                  log.error("Failed to move file to root", error);
                  notify.error(t("failedToMove"));
                }
              }}
              onCopySource={handleCopySource}
              onExportPdf={handleExportPdf}
              onDelete={handleDelete}
            />
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Right-click Context Menu */}
      {contextMenu &&
        createPortal(
          <div
            ref={contextMenuRef}
            role="menu"
            aria-label="File actions"
            onClick={(event) => event.stopPropagation()}
            style={{
              position: "fixed",
              top: contextMenu.y,
              left: contextMenu.x,
            }}
            className={cn(
              "pointer-surface z-50 min-w-[180px] origin-top-left overflow-hidden",
              MENU_PANEL_CLASS
            )}
          >
            <FileActionsMenuItems
              isAsset={isAsset}
              variant="context"
              hasParent={!!file.parentId}
              isAttachment={isAttachment}
              focusIndex={contextMenuFocusIndex}
              onFocusIndex={setContextMenuFocusIndex}
              contextMenuReady={contextMenuReady}
              onOpenExternally={handleContextMenuOpenExternally}
              onRename={handleContextMenuRename}
              onRevealInFinder={handleContextMenuRevealInFinder}
              onMoveToRoot={handleContextMenuMoveToRoot}
              onCopySource={handleContextMenuCopySource}
              onExportPdf={handleContextMenuExportPdf}
              onDelete={handleContextMenuDelete}
            />
          </div>,
          document.body
        )}

      <ConfirmModal
        open={isDeleteConfirmOpen}
        onClose={() => setIsDeleteConfirmOpen(false)}
        onConfirm={handleDeleteConfirmed}
        title={
          isCurrentFileDirty
            ? t("moveToTrashTitleUnsaved", { name: file.name })
            : t("moveToTrashTitleSingle", { name: file.name })
        }
        description={isCurrentFileDirty ? t("moveToTrashDescUnsaved") : t("moveToTrashDescSingle")}
        confirmLabel={t("moveToTrash")}
      />
    </div>
  );
}

function getRelativeTimeLabel(
  date: string,
  locale: string,
  t: ReturnType<typeof useTranslations<"sidebar">>
) {
  const now = new Date();
  const d = new Date(date);
  const diff = Math.max(0, now.getTime() - d.getTime());
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  if (minutes < 1) return t("justNow");
  if (minutes < 60) return t("minutesAgo", { n: minutes });
  if (hours < 24) return t("hoursAgo", { n: hours });
  if (days < 30) return t("daysAgo", { n: days });

  return d.toLocaleDateString(locale, {
    month: "short",
    day: "numeric",
    year: d.getFullYear() !== now.getFullYear() ? "numeric" : undefined,
  });
}
