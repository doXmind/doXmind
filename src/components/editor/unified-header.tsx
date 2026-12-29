"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import {
  Check,
  Copy,
  Download,
  Keyboard,
  Loader2,
  MoreHorizontal,
  Palette,
  PanelLeft,
  References,
  Save,
  FindPage,
  X,
} from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { ThemePickerPanel } from "@/components/shared/shared-theme-toggle";
import { cn, formatShortcut, isMacPlatform } from "@/lib/utils";
import { formatBinding, referencePageId, viewReferencesCommand } from "@/lib/commands";
import { bindingFor, useHotkeysStore } from "@/stores/hotkeys-store";
import { useTranslations } from "next-intl";
import { notify } from "@/lib/notifications";
import { useLayoutStore } from "@/stores/layout-store";
import { useFileStore } from "@/stores/file-store";
import { useEditorStore } from "@/stores/editor-store";
import { pendingEditorIds, useEditorRefStore } from "@/stores/editor-ref-store";
import { Modal, ModalHeader, ModalFooter } from "@/components/ui/modal";
import { useDesktopShell } from "@/hooks/use-desktop-shell";
import { getDisplayName, isMarkdownFile } from "@/lib/document-types";
import { exportMarkdownAsPdf } from "@/lib/markdown-pdf-export";
import { copyPageMarkdownSource } from "@/lib/markdown-source-copy";
import { navigateToEditorFile } from "@/lib/editor-navigation";
import { DocumentGlyph } from "@/components/icons/document-glyphs";

const TAB_DRAG_TYPE = "application/x-doxmind-tab";

export function UnifiedHeader() {
  const isFilesSidebarOpen = useLayoutStore((s) => s.isFilesSidebarOpen);
  const toggleFilesSidebar = useLayoutStore((s) => s.toggleFilesSidebar);
  const toggleSearchBar = useLayoutStore((s) => s.toggleSearchBar);
  const setKeyboardShortcutsOpen = useLayoutStore((s) => s.setKeyboardShortcutsOpen);
  const autosaveEnabled = useLayoutStore((s) => s.autosaveEnabled);
  const toggleAutosave = useLayoutStore((s) => s.toggleAutosave);
  const currentFile = useFileStore((s) =>
    s.currentFileId ? s.files.find((file) => file.id === s.currentFileId) : undefined
  );
  const currentFileId = useFileStore((s) => s.currentFileId);
  const files = useFileStore((s) => s.files);
  const openTabIds = useFileStore((s) => s.openTabIds);
  const reorderTab = useFileStore((s) => s.reorderTab);
  const closeOtherTabs = useFileStore((s) => s.closeOtherTabs);
  const closeAllTabs = useFileStore((s) => s.closeAllTabs);
  const openTarget = useFileStore((s) => s.openTarget);
  const referenceBinding = useHotkeysStore((s) => bindingFor(viewReferencesCommand, s.overrides));
  const canViewReferences = useFileStore(referencePageId) !== null;
  const closeTab = useFileStore((s) => s.closeTab);
  // Hide the sidebar toggle on the welcome screen — there's nothing to show.
  const hasOpenTarget = openTarget !== "none";
  const hasSidebar = hasOpenTarget && isFilesSidebarOpen;
  const currentFileName = currentFile?.name;
  const isDirty = useEditorStore((s) => s.isDirty);
  const isSaving = useEditorStore((s) => s.isSaving);
  const [closeRequestId, setCloseRequestId] = useState<string | null>(null);
  const tSettings = useTranslations("settings");
  const t = useTranslations("editor");

  // Only show a title when an actual document is loaded — on the
  // welcome screen there's no file to title, so showing "Untitled"
  // would just be noise.
  const isCurrentPage = currentFile ? isMarkdownFile(currentFile) : false;
  const title = currentFileName ? getDisplayName(currentFileName) : "";
  const closeRequestFile = closeRequestId
    ? files.find((file) => file.id === closeRequestId)
    : undefined;
  const closeRequestTitle = closeRequestFile ? getDisplayName(closeRequestFile.name) : title;
  const saveLabel = isSaving ? t("saving") : isDirty ? t("unsavedChanges") : t("saved");
  const tabFiles = useMemo(() => {
    const byId = new Map(files.filter((file) => !file.isFolder).map((file) => [file.id, file]));
    return openTabIds.flatMap((id) => {
      const file = byId.get(id);
      return file ? [file] : [];
    });
  }, [files, openTabIds]);

  // In the Electron macOS build the native title bar uses hiddenInset, so the
  // real traffic-light buttons float over
  // the top-left of the WebView. Reserve ~78px of left padding for them and
  // make the header itself a drag region so the window can still be moved.
  const { isDesktop, platform } = useDesktopShell();
  const isMacElectron = isDesktop && platform === "macos";

  const handleExportPdf = async () => {
    const { currentFileId, files } = useFileStore.getState();
    const currentFile = currentFileId ? files.find((file) => file.id === currentFileId) : undefined;
    if (!currentFile) return;

    // Electron renders the Page's live semantic block DOM to PDF locally and
    // writes it only after the user chooses a destination. No printer or server.
    const result = await exportMarkdownAsPdf({
      fileId: currentFile.id,
      fileName: currentFile.name,
    });
    if (result.ok) {
      return;
    }
    if (result.error && result.error !== "cancelled") notify.error(result.error);
  };

  const handleCopyMarkdownSource = async () => {
    const fileId = useFileStore.getState().currentFileId;
    if (!fileId) return;
    try {
      await copyPageMarkdownSource(fileId, t("copyMarkdownSource"));
    } catch (error) {
      notify.error(t("failedToCopyMarkdownSource"), {
        description: error instanceof Error ? error.message : undefined,
      });
    }
  };

  const handleFind = () => {
    toggleSearchBar();
  };

  const handleSaveNow = () => {
    const requestSave = useEditorRefStore.getState().requestSave;
    if (!requestSave) return;
    void requestSave().catch(() => notify.error("Could not save Page"));
  };

  const tabStrip = useRef<HTMLDivElement>(null);
  const restoreTabFocus = useRef(false);

  // Perform the actual close. A never-saved buffer or a loose single file has
  // no workspace to fall back to, so closing returns to the welcome screen;
  // inside an open folder we close only that tab and keep the workspace open.
  const performClose = (fileId?: string | null) => {
    const store = useFileStore.getState();
    const targetId = fileId ?? store.currentFileId;
    if (!targetId) return;
    const wasActive = store.currentFileId === targetId;
    restoreTabFocus.current = !!tabStrip.current?.contains(document.activeElement);

    if (store.transientFile?.id === targetId) {
      store.discardTransient();
    } else if (store.openTarget === "file") {
      store.closeOpened();
    } else {
      closeTab(targetId);
    }

    if (wasActive) {
      navigateToEditorFile(useFileStore.getState().currentFileId, { replace: true });
    }
  };

  const [tabMenu, setTabMenu] = useState<{ fileId: string; x: number; y: number } | null>(null);
  const [draggingTabId, setDraggingTabId] = useState<string | null>(null);

  useLayoutEffect(() => {
    // Reveal the whole tab, including its sibling Close button.
    const tab = tabStrip.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (restoreTabFocus.current && document.activeElement === document.body) {
      tab?.focus({ preventScroll: true });
    }
    restoreTabFocus.current = false;
    tab?.parentElement?.scrollIntoView?.({
      inline: "nearest",
      block: "nearest",
    });
  }, [currentFileId, openTabIds, hasSidebar]);

  useEffect(() => {
    if (!tabMenu) return;
    const close = () => setTabMenu(null);
    window.addEventListener("resize", close);
    return () => window.removeEventListener("resize", close);
  }, [tabMenu]);

  const handleActivateTab = (fileId: string) => {
    if (fileId === currentFileId) return;
    navigateToEditorFile(fileId);
  };

  const handleCloseTab = (fileId: string) => {
    const file = useFileStore.getState().files.find((candidate) => candidate.id === fileId);
    if (
      file &&
      isMarkdownFile(file) &&
      (pendingEditorIds().includes(fileId) ||
        (fileId === currentFileId && useEditorStore.getState().isDirty))
    ) {
      setCloseRequestId(fileId);
      return;
    }
    performClose(fileId);
  };

  const handleCloseDocument = () => {
    const store = useFileStore.getState();
    const activeId = store.currentFileId;
    if (!activeId) return;
    const activeFile = store.files.find((file) => file.id === activeId);
    if (
      activeFile &&
      isMarkdownFile(activeFile) &&
      (pendingEditorIds().includes(activeId) || useEditorStore.getState().isDirty)
    ) {
      setCloseRequestId(activeId);
      return;
    }
    performClose(activeId);
  };

  const handleSaveAndClose = async () => {
    const targetId = closeRequestId;
    if (!targetId) return;
    // By Page, not by pane: the tab being closed may be the other pane's, and the mirrored
    // handle would save the Page the user is looking at instead.
    const requestSaveFor = useEditorRefStore.getState().requestSaveFor;
    let saved = false;
    try {
      saved = await requestSaveFor(targetId);
    } catch {
      notify.error("Could not save Page");
      return;
    }
    // Save cancelled (e.g. the location picker was dismissed) — keep the
    // document open so nothing is lost.
    if (!saved) return;
    setCloseRequestId(null);
    performClose(targetId);
  };

  const handleDiscardAndClose = () => {
    const targetId = closeRequestId;
    if (!targetId) return;
    useEditorRefStore.getState().discardPendingChangesFor(targetId);
    setCloseRequestId(null);
    performClose(targetId);
  };

  return (
    <>
      <header
        data-window-drag-region
        data-sidebar-open={hasSidebar ? "" : undefined}
        className="desktop-chrome-header relative z-20 grid h-11 shrink-0 items-center text-foreground"
        style={{
          // Reserve exactly the width of the sidebar underneath the title bar.
          gridTemplateColumns: "var(--files-sidebar-width, 0px) minmax(0, 1fr)",
        }}
      >
        <div
          className={cn(
            "desktop-chrome-left-controls absolute left-0 top-0 z-10 flex h-full min-w-0 items-center gap-0.5",
            !isMacElectron && "pl-3"
          )}
        >
          {isMacElectron && (
            <>
              {/* Two drag strips that physically avoid the macOS traffic-light
                  cluster (12px dots centred at y=22 with the header's own
                  buttons, so y=16..28). These siblings restore window-drag
                  for the empty space around the buttons without ever sitting
                  on top of the close/min/max controls. */}
              <span
                data-window-drag-region
                aria-hidden
                className="pointer-events-auto absolute inset-x-0 top-0 h-4"
              />
              <span
                data-window-drag-region
                aria-hidden
                className="pointer-events-auto absolute inset-x-0 bottom-0 top-10"
              />
            </>
          )}
          {hasOpenTarget && (
            <>
              <Tooltip content={isFilesSidebarOpen ? t("hideFiles") : t("showFiles")} side="bottom">
                <Button
                  variant="ghost"
                  size="icon"
                  // No top offset: `trafficLightPosition` (electron/main.js) is
                  // already set from the assumption that these buttons sit on
                  // the header's own centre line. Nudging them down 5px put
                  // every control in the bar 5px below that centre instead.
                  className="desktop-header-button relative z-10 h-8 w-8 rounded-lg"
                  onClick={toggleFilesSidebar}
                  aria-expanded={isFilesSidebarOpen}
                  aria-label={isFilesSidebarOpen ? t("hideFiles") : t("showFiles")}
                >
                  <PanelLeft className="h-4 w-4" />
                </Button>
              </Tooltip>
            </>
          )}
        </div>

        <div
          className={cn(
            "relative col-start-2 h-full min-w-0",
            hasSidebar && "desktop-chrome-content-panel"
          )}
        >
          {/* Reserve the actual action width, including translated labels and larger UI text.
              Only the tabs scroll. Unoccupied space remains available for dragging the window. */}
          <div
            className={cn(
              "absolute inset-y-0 right-4 flex min-w-0 items-center gap-2",
              hasSidebar ? "left-3" : isMacElectron ? "left-28" : "left-12"
            )}
          >
            {tabFiles.length > 0 && (
              <div
                ref={tabStrip}
                className="flex h-full min-w-0 items-center gap-1 overflow-x-auto overflow-y-hidden [scrollbar-width:none]"
                role="tablist"
                data-no-drag
              >
                {tabFiles.map((file, index) => {
                  const isActive = file.id === currentFileId;
                  const isPage = isMarkdownFile(file);
                  const displayName = getDisplayName(file.name);
                  return (
                    <div
                      key={file.id}
                      className={cn(
                        "group flex h-8 min-w-[min(112px,100%)] max-w-[min(208px,100%)] shrink-0 items-center rounded-lg pr-1 transition-colors",
                        isActive
                          ? "bg-foreground/[0.065] text-foreground dark:bg-foreground/10"
                          : "text-muted-foreground hover:bg-foreground/[0.04] hover:text-foreground"
                      )}
                      data-no-drag
                      // Dragging within the bar reorders. Dropped anywhere else the drag is
                      // simply abandoned.
                      draggable
                      onDragStart={(event) => {
                        event.dataTransfer.effectAllowed = "move";
                        event.dataTransfer.setData(TAB_DRAG_TYPE, file.id);
                        setDraggingTabId(file.id);
                      }}
                      onDragEnd={() => setDraggingTabId(null)}
                      onDragOver={(event) => {
                        if (!draggingTabId || draggingTabId === file.id) return;
                        event.preventDefault();
                        event.dataTransfer.dropEffect = "move";
                      }}
                      onDrop={(event) => {
                        const draggedId = event.dataTransfer.getData(TAB_DRAG_TYPE);
                        if (!draggedId || draggedId !== draggingTabId || draggedId === file.id)
                          return;
                        event.preventDefault();
                        reorderTab(
                          draggedId,
                          tabFiles.findIndex((t) => t.id === file.id)
                        );
                        setDraggingTabId(null);
                      }}
                      onContextMenu={(event) => {
                        event.preventDefault();
                        setTabMenu({
                          fileId: file.id,
                          x: Math.max(8, Math.min(event.clientX, window.innerWidth - 200)),
                          y: event.clientY,
                        });
                      }}
                    >
                      <button
                        type="button"
                        role="tab"
                        tabIndex={isActive || (!currentFileId && index === 0) ? 0 : -1}
                        aria-selected={isActive}
                        title={file.storageHandle?.relPath ?? file.name}
                        className="text-ui-base flex h-full min-w-0 flex-1 items-center gap-2 rounded-md pl-2.5 pr-1.5 text-left font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                        onClick={() => handleActivateTab(file.id)}
                        onKeyDown={(event) => {
                          if (event.altKey || event.metaKey || event.ctrlKey || tabMenu) return;
                          const tabs =
                            tabStrip.current?.querySelectorAll<HTMLElement>('[role="tab"]');
                          if (!tabs?.length) return;
                          const last = tabs.length - 1;
                          let next: number;
                          switch (event.key) {
                            case "ArrowLeft":
                              next = index === 0 ? last : index - 1;
                              break;
                            case "ArrowRight":
                              next = index === last ? 0 : index + 1;
                              break;
                            case "Home":
                              next = 0;
                              break;
                            case "End":
                              next = last;
                              break;
                            default:
                              return;
                          }
                          event.preventDefault();
                          tabs[next].focus();
                        }}
                      >
                        <DocumentGlyph
                          file={file}
                          active={isActive}
                          className={cn(
                            "h-4 w-4 shrink-0",
                            !isActive && "text-[var(--sidebar-icon)]"
                          )}
                        />
                        <span className="min-w-0 flex-1 truncate">{displayName}</span>
                        {isActive && isPage && isSaving ? (
                          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-muted-foreground" />
                        ) : isActive && isPage && isDirty ? (
                          <span className="h-2 w-2 shrink-0 rounded-full bg-amber-500" />
                        ) : null}
                      </button>
                      <button
                        type="button"
                        tabIndex={isActive ? 0 : -1}
                        onClick={() => handleCloseTab(file.id)}
                        aria-label={t("closeDocument")}
                        title={t("closeDocument") + " · " + displayName}
                        className={cn(
                          "flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/10 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                          !isActive &&
                            "opacity-0 group-focus-within:opacity-100 group-hover:opacity-100"
                        )}
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            <DropdownMenu
              open={!!tabMenu}
              onOpenChange={(open) => {
                if (!open) setTabMenu(null);
              }}
              anchorPoint={tabMenu}
            >
              <DropdownMenuContent aria-label={t("tabActions")} className="w-48">
                <DropdownMenuItem onClick={() => tabMenu && handleCloseTab(tabMenu.fileId)}>
                  {t("closeTab")}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => tabMenu && void closeOtherTabs(tabMenu.fileId)}>
                  {t("closeOtherTabs")}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => void closeAllTabs()}>
                  {t("closeAllTabs")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            {title && tabFiles.length === 0 && (
              <div
                className="flex h-8 min-w-0 max-w-[420px] items-center gap-2 rounded-lg bg-foreground/[0.065] pl-2.5 pr-1 dark:bg-foreground/10"
                aria-label={title}
              >
                <span className="text-ui-base min-w-0 truncate font-semibold text-foreground">
                  {title}
                </span>
                {currentFileName && (
                  <button
                    type="button"
                    onClick={handleCloseDocument}
                    aria-label={t("closeDocument")}
                    title={t("closeDocument")}
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-foreground/10 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            )}

            <div className="ml-auto flex shrink-0 items-center gap-1">
              {canViewReferences && (
                <Tooltip
                  content={[
                    t("viewReferences"),
                    referenceBinding && formatBinding(referenceBinding, isMacPlatform()),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  side="bottom"
                >
                  <Button
                    data-native-editor-overlay
                    variant="ghost"
                    size="sm"
                    className="desktop-header-button text-ui-sm h-8 w-8 gap-2 rounded-lg px-0 transition-colors md:w-auto md:px-2.5"
                    aria-label={t("viewReferences")}
                    aria-haspopup="dialog"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => viewReferencesCommand.run()}
                  >
                    <References aria-hidden className="h-4 w-4" />
                    <span className="hidden md:inline">{t("referencesLabel")}</span>
                  </Button>
                </Tooltip>
              )}
              {currentFileName && isCurrentPage && (
                <DropdownMenu>
                  <Tooltip content={t("moreTooltip")} side="bottom">
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="desktop-header-button relative h-8 w-8 rounded-lg"
                        aria-label={t("moreActions")}
                      >
                        <MoreHorizontal className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                  </Tooltip>
                  <DropdownMenuContent align="end" className="w-56">
                    {/* Save state lives in the bottom status bar for Markdown;
                        mirrored here because PDF/Excel have no status bar. */}
                    <div className="text-ui-xs flex items-center gap-1.5 px-2 py-1.5 text-muted-foreground">
                      {isSaving ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : isDirty ? (
                        <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                      ) : (
                        <Check className="h-4 w-4 text-green-600 dark:text-green-500" />
                      )}
                      <span>{saveLabel}</span>
                    </div>

                    <DropdownMenuSeparator />

                    <DropdownMenuItem onClick={handleSaveNow}>
                      <Save className="mr-2 h-4 w-4" />
                      {t("save")}
                      <span className="ml-auto text-xs text-muted-foreground">
                        {formatShortcut("Ctrl+S")}
                      </span>
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => toggleAutosave()}>
                      <Check
                        className={cn(
                          "mr-2 h-4 w-4",
                          autosaveEnabled ? "opacity-100" : "opacity-0"
                        )}
                      />
                      {t("autosave")}
                    </DropdownMenuItem>

                    <DropdownMenuSeparator />

                    {isDesktop && (
                      <DropdownMenuItem onClick={() => void handleCopyMarkdownSource()}>
                        <Copy className="mr-2 h-4 w-4" />
                        {t("copyMarkdownSource")}
                      </DropdownMenuItem>
                    )}

                    <DropdownMenuItem onClick={() => void handleExportPdf()}>
                      <Download className="mr-2 h-4 w-4" />
                      {t("exportAsPDF")}
                    </DropdownMenuItem>

                    <DropdownMenuItem onClick={handleFind}>
                      <FindPage className="mr-2 h-4 w-4" />
                      {t("find")}
                      <span className="ml-auto text-xs text-muted-foreground">
                        {formatShortcut("Ctrl+F")}
                      </span>
                    </DropdownMenuItem>
                    {canViewReferences && (
                      <DropdownMenuItem onClick={() => viewReferencesCommand.run()}>
                        <References className="mr-2 h-4 w-4" />
                        <span>{t("viewReferences")}</span>
                        {referenceBinding && (
                          <span aria-hidden className="ml-auto text-xs text-muted-foreground">
                            {formatBinding(referenceBinding, isMacPlatform())}
                          </span>
                        )}
                      </DropdownMenuItem>
                    )}

                    <DropdownMenuSeparator />

                    <DropdownMenuSub>
                      <DropdownMenuSubTrigger>
                        <Palette className="mr-2 h-4 w-4" />
                        {tSettings("appearance")}
                      </DropdownMenuSubTrigger>
                      <DropdownMenuSubContent
                        aria-label={tSettings("appearance")}
                        className="w-[280px] p-3"
                      >
                        <ThemePickerPanel />
                      </DropdownMenuSubContent>
                    </DropdownMenuSub>

                    <DropdownMenuItem onClick={() => setKeyboardShortcutsOpen(true)}>
                      <Keyboard className="mr-2 h-4 w-4" />
                      {t("keyboardShortcuts")}
                      <span className="ml-auto text-xs text-muted-foreground">
                        {formatShortcut("Ctrl+?")}
                      </span>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          </div>
        </div>
      </header>

      <Modal open={!!closeRequestId} onClose={() => setCloseRequestId(null)}>
        <ModalHeader onClose={() => setCloseRequestId(null)}>{t("closeUnsavedTitle")}</ModalHeader>
        <p className="text-sm text-muted-foreground">
          {t("closeUnsavedBody", { name: closeRequestTitle })}
        </p>
        <ModalFooter>
          <Button variant="ghost" onClick={() => setCloseRequestId(null)}>
            {t("cancel")}
          </Button>
          <Button variant="outline" onClick={handleDiscardAndClose}>
            {t("dontSave")}
          </Button>
          <Button onClick={handleSaveAndClose}>{t("save")}</Button>
        </ModalFooter>
      </Modal>
    </>
  );
}
