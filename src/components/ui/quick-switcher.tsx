"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { FileText, FilePlus, Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { MENU_PANEL_CLASS, MENU_ROW_CLASS } from "@/components/ui/dropdown-menu";
import { navigateToEditorFile } from "@/lib/editor-navigation";
import { createPageForContext } from "@/lib/new-page";
import {
  duplicateNames,
  orderQuickSwitcherFiles,
  searchQuickSwitcherFiles,
} from "@/lib/quick-switcher-search";
import { notify } from "@/lib/notifications";
import { storeLogger } from "@/lib/logger";
import { useFileStore, type FileItem } from "@/stores/file-store";
import { useRecentPages } from "@/stores/recent-pages";
import { usePageSessionStore } from "@/stores/page-session-store";
import { useLayoutStore } from "@/stores/layout-store";

const MAX_RESULTS = 20;

export function QuickSwitcher() {
  const isQuickSwitcherOpen = useLayoutStore((s) => s.isQuickSwitcherOpen);

  if (!isQuickSwitcherOpen) return null;

  return <QuickSwitcherContent />;
}

function QuickSwitcherContent() {
  const [query, setQuery] = React.useState("");
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const previousFocus = React.useRef<HTMLElement | null>(null);
  const previousSelection = React.useRef<Range | null>(null);
  const composing = React.useRef(false);
  const listId = React.useId();
  const listRef = React.useRef<HTMLDivElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);

  const files = useFileStore((s) => s.files);
  const root = useFileStore((s) => (s.openTarget === "folder" ? s.rootPath : null));
  const history = useRecentPages((s) => s.pages);
  const currentFileId = useFileStore((s) => s.currentFileId);
  const setQuickSwitcherOpen = useLayoutStore((s) => s.setQuickSwitcherOpen);
  const t = useTranslations("quickSwitcher");
  const home = useTranslations("workspaceHome");

  const recent = React.useMemo(() => history.filter((page) => page.root === root), [history, root]);
  const ordered = React.useMemo(
    () =>
      orderQuickSwitcherFiles(
        files,
        currentFileId,
        recent.map((page) => page.path)
      ),
    [files, currentFileId, recent]
  );

  const results = React.useMemo(
    () => searchQuickSwitcherFiles(ordered, query).slice(0, MAX_RESULTS),
    [ordered, query]
  );

  const repeated = React.useMemo(() => duplicateNames(ordered), [ordered]);

  const trimmedQuery = query.trim();
  // Offer creation only when nothing matched: a query that found its Page should not push a
  // Create row in front of the answer the user was looking for.
  const canCreate = trimmedQuery.length > 0 && results.length === 0;
  const rowCount = results.length + (canCreate ? 1 : 0);

  // Keep explicit keyboard selection attached to its file during workspace refreshes.
  const chosen = selectedId === null ? -1 : results.findIndex((file) => file.id === selectedId);
  const skipCurrent = !trimmedQuery && results.length > 1 && results[0].id === currentFileId;
  const selectedIndex = chosen >= 0 ? chosen : skipCurrent ? 1 : 0;

  React.useLayoutEffect(() => {
    const active = document.activeElement;
    if (active instanceof HTMLElement && active !== inputRef.current) {
      previousFocus.current = active;
      const selection = document.getSelection();
      if (active.hasAttribute("contenteditable") && selection?.rangeCount) {
        previousSelection.current = selection.getRangeAt(0).cloneRange();
      }
    }
    inputRef.current?.focus();
  }, []);

  const dismiss = React.useCallback(() => {
    setQuickSwitcherOpen(false);
    const active = previousFocus.current;
    if (!active?.isConnected) return;
    active.focus({ preventScroll: true });
    const range = previousSelection.current;
    if (range && active.contains(range.commonAncestorContainer)) {
      const selection = document.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
    }
  }, [setQuickSwitcherOpen]);

  const openFile = React.useCallback(
    async (file: FileItem) => {
      const current = file.id === currentFileId;
      if (current) dismiss();
      else setQuickSwitcherOpen(false);
      // Reselecting the current Page still cancels any older navigation awaiting a save.
      if (!(await navigateToEditorFile(file.id)) || current) return;
      const location = recent.find((page) => page.path === file.storageHandle?.relPath);
      const state = useFileStore.getState();
      if (location && state.rootPath === root && state.currentFileId === file.id) {
        usePageSessionStore.getState().requestReveal(file.id, location.line, location.column);
      }
    },
    [currentFileId, dismiss, recent, root, setQuickSwitcherOpen]
  );

  const createAndOpen = React.useCallback(
    async (name: string) => {
      setQuickSwitcherOpen(false);
      try {
        const newId = await createPageForContext(useFileStore.getState(), name);
        if (newId) navigateToEditorFile(newId);
      } catch (error) {
        storeLogger.error("Failed to create Page from the quick switcher", error);
        notify.error(t("createFailed"));
      }
    },
    [setQuickSwitcherOpen, t]
  );

  const commit = React.useCallback(
    (index: number) => {
      if (canCreate && index === results.length) {
        void createAndOpen(trimmedQuery);
        return;
      }
      const file = results[index];
      if (file) void openFile(file);
    },
    [canCreate, results, trimmedQuery, createAndOpen, openFile]
  );

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (composing.current || event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      dismiss();
      return;
    }
    if (event.key === "Tab" || event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const backwards = event.key === "ArrowUp" || (event.key === "Tab" && event.shiftKey);
      if (rowCount) {
        const index = (selectedIndex + (backwards ? -1 : 1) + rowCount) % rowCount;
        setSelectedId(results[index]?.id ?? null);
      }
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      commit(selectedIndex);
    }
  };

  React.useEffect(() => {
    listRef.current?.querySelector(`[data-index="${selectedIndex}"]`)?.scrollIntoView({
      block: "nearest",
    });
  }, [selectedIndex, rowCount]);

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-[15vh]" onClick={dismiss}>
      <div className="absolute inset-0 bg-background/60 backdrop-blur-sm" aria-hidden="true" />

      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("quickFileSwitcher")}
        className={cn(
          // Same width and same surface as the command palette: two centred
          // keyboard-opened file lists reading as two different objects (448px
          // / 512px, 12px radius with a border) was the whole complaint.
          "relative z-50 w-full max-w-lg",
          MENU_PANEL_CLASS,
          "p-0",
          "overflow-hidden",
          "mx-4 md:mx-0"
        )}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search row — px-3.5 lands the glyph on a row icon's 14px. */}
        <div className="flex items-center gap-2 border-b border-border px-3.5 py-3">
          <Search className="h-4 w-4 text-muted-foreground" />
          <input
            ref={inputRef}
            value={query}
            role="combobox"
            aria-controls={listId}
            aria-expanded="true"
            aria-activedescendant={rowCount ? `${listId}-${selectedIndex}` : undefined}
            onChange={(event) => {
              setQuery(event.target.value);
              setSelectedId(null);
            }}
            onCompositionStart={() => {
              composing.current = true;
            }}
            onCompositionEnd={() => {
              composing.current = false;
            }}
            onKeyDown={handleKeyDown}
            placeholder={t("searchPlaceholder")}
            aria-label={t("searchPlaceholder")}
            className="flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
        </div>

        <div
          ref={listRef}
          id={listId}
          className="max-h-[320px] overflow-y-auto p-1.5"
          role="listbox"
          aria-label={t("recentFilesLabel")}
        >
          {rowCount === 0 ? (
            <div className="px-2 py-8 text-center text-sm text-muted-foreground">
              {t("noRecentFiles")}
            </div>
          ) : (
            <>
              {results.map((file, index) => {
                const isSelected = index === selectedIndex;
                const location = recent.find((page) => page.path === file.storageHandle?.relPath);
                const path = repeated.has(file.name.toLocaleLowerCase())
                  ? file.storageHandle?.relPath
                  : undefined;
                return (
                  <button
                    key={file.id}
                    id={`${listId}-${index}`}
                    tabIndex={-1}
                    data-index={index}
                    role="option"
                    aria-selected={isSelected}
                    className={cn(
                      // One menu row — 28px on a 6px radius.
                      MENU_ROW_CLASS,
                      "gap-2",
                      isSelected
                        ? "bg-accent text-accent-foreground"
                        : "text-foreground hover:bg-accent"
                    )}
                    onClick={() => void openFile(file)}
                    onMouseMove={() => setSelectedId(file.id)}
                  >
                    <FileText className="h-4 w-4 flex-shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex-1 truncate text-left">{file.name}</span>
                    {/* Only when the name alone is ambiguous — an always-on path turns the list
                        into a wall of directories. */}
                    {path && (
                      <span
                        title={path}
                        className="min-w-0 max-w-[45%] flex-shrink truncate text-xs text-muted-foreground"
                      >
                        {path}
                      </span>
                    )}
                    {file.id === currentFileId && (
                      <span className="text-ui-xs flex-shrink-0 rounded-full bg-primary/10 px-2 py-0.5 font-medium text-primary">
                        {t("current")}
                      </span>
                    )}
                    {location && file.id !== currentFileId && (
                      <span className="flex-shrink-0 text-xs tabular-nums text-muted-foreground">
                        {home("line", { line: location.line })}
                      </span>
                    )}
                  </button>
                );
              })}
              {canCreate && (
                <button
                  id={`${listId}-${results.length}`}
                  tabIndex={-1}
                  data-index={results.length}
                  role="option"
                  aria-selected={selectedIndex === results.length}
                  className={cn(
                    MENU_ROW_CLASS,
                    "gap-2",
                    selectedIndex === results.length
                      ? "bg-accent text-accent-foreground"
                      : "text-foreground hover:bg-accent"
                  )}
                  onClick={() => void createAndOpen(trimmedQuery)}
                >
                  <FilePlus className="h-4 w-4 flex-shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1 truncate text-left">
                    {t("createNote", { name: trimmedQuery })}
                  </span>
                </button>
              )}
            </>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-border bg-muted/30 px-3.5 py-2">
          <span className="text-xs text-muted-foreground">
            <kbd className="text-ui-xs mr-1 inline-flex h-4 items-center rounded border border-border bg-muted px-1 font-medium">
              Tab
            </kbd>
            {t("or")}
            <kbd className="text-ui-xs mx-1 inline-flex h-4 items-center rounded border border-border bg-muted px-1 font-medium">
              ↑↓
            </kbd>
            {t("navigate")}
          </span>
          <span className="text-xs text-muted-foreground">
            <kbd className="text-ui-xs mr-1 inline-flex h-4 items-center rounded border border-border bg-muted px-1 font-medium">
              ↵
            </kbd>
            {t("open")}
          </span>
        </div>
      </div>
    </div>,
    document.body
  );
}
