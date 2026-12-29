"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import {
  WORKSPACE_COMMANDS,
  formatBinding,
  referencePageId,
  viewReferencesCommand,
} from "@/lib/commands";
import { bindingFor, useHotkeysStore } from "@/stores/hotkeys-store";
import { createPortal } from "react-dom";
import {
  ArrowRight,
  CalendarDays,
  ChevronsDownUp,
  ChevronsUpDown,
  FilePlus,
  FindPage,
  Focus,
  Keyboard,
  Command,
  Contrast,
  Palette,
  PanelLeft,
  PenLine,
  References,
  Search,
  SwitchPages,
  X,
  type WorkspaceIcon,
} from "@/components/icons";
import { DocumentGlyph } from "@/components/icons/document-glyphs";
import { cn, formatShortcut } from "@/lib/utils";
import { captureKeyboardFocus } from "@/lib/keyboard-focus";
import { MENU_PANEL_CLASS, MENU_ROW_CLASS } from "@/components/ui/dropdown-menu";
import { navigateToEditorFile } from "@/lib/editor-navigation";
import { useFileStore } from "@/stores/file-store";
import { useLayoutStore } from "@/stores/layout-store";
import { searchQuickSwitcherFiles } from "@/lib/quick-switcher-search";

import { useThemeManager } from "@/hooks/use-theme-manager";

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

interface CommandItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  shortcut?: string[];
  category: "file" | "navigation" | "view" | "action" | "searchFiles";
  action: () => void;
  keywords?: string[];
  preview?: string;
  score?: number;
}

const MIN_CONTENT_SEARCH_CHARS = 2;

const commandIcons = new Map<string, WorkspaceIcon>([
  ["new-page", FilePlus],
  ["daily-note", CalendarDays],
  ["command-palette", Command],
  ["quick-switcher", SwitchPages],
  ["view-references", References],
  ["find-in-page", FindPage],
  ["find-and-replace", PenLine],
  ["fold-all", ChevronsDownUp],
  ["unfold-all", ChevronsUpDown],
  ["toggle-sidebar", PanelLeft],
  ["toggle-focus-mode", Focus],
  ["toggle-high-contrast", Contrast],
  ["keyboard-shortcuts", Keyboard],
]);

export function CommandPalette({ open, onClose }: CommandPaletteProps) {
  if (!open) return null;

  return <CommandPaletteContent onClose={onClose} />;
}

function CommandPaletteContent({ onClose }: { onClose: () => void }) {
  const t = useTranslations("commandPalette");
  const tCommands = useTranslations("commands");
  const openSidebarSearch = useLayoutStore((state) => state.openSidebarSearch);
  const overrides = useHotkeysStore((state) => state.overrides);
  const isMac = typeof navigator !== "undefined" && /Mac/i.test(navigator.platform);
  const [query, setQuery] = React.useState("");
  const [selectedIndex, setSelectedIndex] = React.useState(0);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const composing = React.useRef(false);
  const listRef = React.useRef<HTMLDivElement>(null);

  const files = useFileStore((s) => s.files);
  const canViewReferences = useFileStore((s) => referencePageId(s) !== null);
  const { currentTheme, toggleBaseMode } = useThemeManager();

  // Build commands list
  const commands = React.useMemo<CommandItem[]>(() => {
    // Every registered command, not a hand-kept subset: the palette used to offer five of the
    // roughly forty actions the app could perform, and nothing said which five or why.
    const baseCommands: CommandItem[] = WORKSPACE_COMMANDS.filter(
      (command) => command !== viewReferencesCommand || canViewReferences
    ).map((command) => {
      const binding = bindingFor(command, overrides);
      const Icon = commandIcons.get(command.id) ?? Search;
      return {
        id: command.id,
        label: tCommands(command.labelKey),
        icon: <Icon className="h-4 w-4" />,
        shortcut: binding ? [formatBinding(binding, isMac)] : undefined,
        category: command.category === "editor" ? "action" : command.category,
        action: () => {
          void command.run();
          onClose();
        },
        keywords: command.keywords,
      };
    });

    // The theme toggle stays here rather than in the registry: `toggleBaseMode` comes from
    // `useThemeManager`, a hook, and the registry is a plain module of store-reachable actions.
    baseCommands.push({
      id: "toggle-theme",
      label: currentTheme.baseMode === "dark" ? t("switchToLight") : t("switchToDark"),
      icon: <Palette className="h-4 w-4" />,
      category: "view",
      action: () => {
        toggleBaseMode();
        onClose();
      },
      keywords: ["theme", "dark", "light", "mode", "appearance"],
    });

    // Add file navigation commands
    const fileCommands: CommandItem[] = files
      .filter((file) => !file.isAsset && !file.isFolder)
      .map((file) => ({
        id: `file-${file.id}`,
        label: file.name,
        icon: <DocumentGlyph file={file} className="h-4 w-4" />,
        category: "navigation" as const,
        action: () => {
          navigateToEditorFile(file.id);
          onClose();
        },
        keywords: ["open", "go to", file.name.toLowerCase()],
      }));

    return [...baseCommands, ...fileCommands];
  }, [
    t,
    tCommands,
    overrides,
    isMac,
    files,
    canViewReferences,
    onClose,
    currentTheme.baseMode,
    toggleBaseMode,
  ]);

  // Filter commands based on query
  const filteredCommands = React.useMemo(() => {
    if (!query.trim()) return commands;

    const lowerQuery = query.toLowerCase();
    // Files are ranked, not filtered. A plain `includes` puts "Meeting notes 2024" and "Notes" in
    // declaration order for `notes`, and cannot find `Road map` from `rdmp` at all; the quick
    // switcher already had the scorer for this, so the two file lists in the app now agree on what
    // a good match is.
    const rankedFileIds = new Map(
      searchQuickSwitcherFiles(files, query).map((file, index) => [`file-${file.id}`, index])
    );
    return commands
      .filter((cmd) => {
        if (cmd.category === "navigation" && cmd.id.startsWith("file-")) {
          return rankedFileIds.has(cmd.id);
        }
        const matchLabel = cmd.label.toLowerCase().includes(lowerQuery);
        const matchKeywords = cmd.keywords?.some((kw) => kw.toLowerCase().includes(lowerQuery));
        return matchLabel || matchKeywords;
      })
      .sort((a, b) => {
        const rankA = rankedFileIds.get(a.id);
        const rankB = rankedFileIds.get(b.id);
        if (rankA === undefined || rankB === undefined) return 0;
        return rankA - rankB;
      });
  }, [commands, query, files]);

  /**
   * One row that hands the query to the workspace search, rather than ten shallow answers here.
   *
   * This section used to run its own `searchMarkdown` over the whole workspace — the same adapter,
   * the same IPC, the same full read of every Page as the sidebar's search view, differing only in
   * a `limit` of 10 against 50 and in passing no structured criteria. It then threw away the
   * per-line matches the adapter had deliberately kept: one row per Page, opened at the top rather
   * than at the line that matched. The panel it now defers to groups every hit under its Page,
   * marks the matched run, jumps to the line, understands `file:`/`path:`/`-`/OR/regex, and stays
   * open while the reader walks the results. Two scans of the same files to show the worse half of
   * one answer is not a second feature.
   */
  const searchFileCommands = React.useMemo<CommandItem[]>(() => {
    const trimmed = query.trim();
    if (trimmed.length < MIN_CONTENT_SEARCH_CHARS) return [];
    return [
      {
        id: "search-workspace-escalate",
        label: t("searchAllFiles", { query: trimmed }),
        icon: <Search className="h-4 w-4" />,
        category: "searchFiles" as const,
        action: () => {
          openSidebarSearch(trimmed);
          onClose();
        },
        keywords: [],
      },
    ];
  }, [query, t, openSidebarSearch, onClose]);

  // Group filtered commands by category
  const groupedCommands = React.useMemo(() => {
    const groups: Record<string, CommandItem[]> = {};

    // Enter executes the matching command. Workspace search is a fallback.
    for (const cmd of filteredCommands) {
      if (!groups[cmd.category]) {
        groups[cmd.category] = [];
      }
      groups[cmd.category].push(cmd);
    }
    if (searchFileCommands.length) groups["searchFiles"] = searchFileCommands;

    return groups;
  }, [filteredCommands, searchFileCommands]);

  // Flatten for keyboard navigation
  const flattenedCommands = React.useMemo(() => {
    return Object.values(groupedCommands).flat();
  }, [groupedCommands]);

  // Capture the editor selection and take input before the first frame.
  React.useLayoutEffect(() => {
    const restore = captureKeyboardFocus();
    // Only auto-focus on desktop to avoid keyboard popup on mobile
    if (window.innerWidth >= 768) {
      inputRef.current?.focus();
    }
    return restore;
  }, []);

  // Scroll selected item into view
  React.useEffect(() => {
    if (listRef.current && flattenedCommands.length > 0) {
      const selectedItem = listRef.current.querySelector(`[data-index="${selectedIndex}"]`);
      selectedItem?.scrollIntoView({ block: "nearest" });
    }
  }, [selectedIndex, flattenedCommands.length]);

  // Handle keyboard navigation
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (composing.current || e.nativeEvent.isComposing || e.keyCode === 229) return;
    // Tab can move focus to Close or a command. Let that button own Enter,
    // even if a different command is highlighted under the pointer.
    if (e.key !== "Escape" && e.target !== inputRef.current) return;
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        setSelectedIndex((prev) => (prev < flattenedCommands.length - 1 ? prev + 1 : 0));
        break;
      case "ArrowUp":
        e.preventDefault();
        setSelectedIndex((prev) => (prev > 0 ? prev - 1 : flattenedCommands.length - 1));
        break;
      case "Enter":
        e.preventDefault();
        if (flattenedCommands[selectedIndex]) {
          flattenedCommands[selectedIndex].action();
        }
        break;
      case "Escape":
        e.preventDefault();
        onClose();
        break;
    }
  };

  // Handle backdrop click
  const handleBackdropClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) {
      onClose();
    }
  };

  let globalIndex = 0;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[15vh]"
      onClick={handleBackdropClick}
    >
      {/* Backdrop */}
      <div className="workspace-scrim pointer-events-none absolute inset-0" aria-hidden="true" />

      {/* Command palette */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("title")}
        className={cn(
          "relative z-50 w-full max-w-lg",
          // Same surface as every other menu in the app: 10px radius, no
          // border, the hairline-ring shadow. This panel used to be a 12px
          // radius with a 1px border and shadow-2xl, which read as a different
          // kind of object from the menu it is a sibling of.
          MENU_PANEL_CLASS,
          // The menus' 6px lives on this dialog's list instead — the header and
          // footer are full-bleed rows with their own divider.
          "p-0",
          "overflow-hidden",
          // Mobile: add horizontal margin
          "mx-4 md:mx-0"
        )}
        onKeyDown={handleKeyDown}
      >
        {/* Search input. px-3.5 puts the glyph on the same 14px as a row's
            icon (the list's own 6px padding plus the row's 8px). */}
        <div className="flex items-center gap-2 border-b border-border px-3.5 py-3">
          <Search className="h-4 w-4 flex-shrink-0 text-muted-foreground" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onCompositionStart={() => {
              composing.current = true;
            }}
            onCompositionEnd={() => {
              composing.current = false;
            }}
            onBlur={() => {
              composing.current = false;
            }}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder={t("placeholder")}
            className={cn(
              "flex-1 bg-transparent text-base md:text-sm",
              "placeholder:text-muted-foreground",
              "focus:outline-none"
            )}
            aria-label={t("searchLabel")}
          />
          {/* Close button */}
          <button
            type="button"
            onClick={onClose}
            className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors duration-[20ms] ease-in hover:bg-accent hover:text-foreground"
            aria-label={t("close")}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Command list */}
        <div
          ref={listRef}
          className="max-h-[300px] overflow-y-auto p-1.5"
          role="listbox"
          aria-label={t("commandsLabel")}
        >
          {flattenedCommands.length === 0 ? (
            <div className="px-2 py-8 text-center text-sm text-muted-foreground">
              {query.trim() ? t("noResults") : t("empty")}
            </div>
          ) : (
            Object.entries(groupedCommands).map(([category, items]) => (
              <div key={category} className="mb-2 last:mb-0">
                <div className="px-2 py-1.5 text-xs font-semibold text-muted-foreground">
                  {t(`groups.${category === "searchFiles" ? "file" : category}`)}
                </div>
                {items.map((cmd) => {
                  const currentIndex = globalIndex++;
                  const isSelected = currentIndex === selectedIndex;
                  return (
                    <button
                      key={cmd.id}
                      data-index={currentIndex}
                      role="option"
                      aria-selected={isSelected}
                      className={cn(
                        // One menu row: 28px tall on a 6px radius with the
                        // 20ms background. It used to be a full-bleed 33.4px
                        // square-cornered row, and 36px on the two rows that
                        // carried a bordered ⌘ chip.
                        MENU_ROW_CLASS,
                        "gap-2 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                        isSelected
                          ? "bg-accent text-accent-foreground"
                          : "text-foreground hover:bg-accent"
                      )}
                      onClick={() => cmd.action()}
                      onFocus={() => setSelectedIndex(currentIndex)}
                      // Filtering moves options under a stationary pointer. Only a real
                      // pointer move should override the keyboard's first match.
                      onMouseMove={() => setSelectedIndex(currentIndex)}
                    >
                      <span className="flex-shrink-0 text-muted-foreground">{cmd.icon}</span>
                      <div className="min-w-0 flex-1">
                        <span className="block truncate text-left">{cmd.label}</span>
                        {cmd.preview && (
                          <span className="block truncate text-left text-xs text-muted-foreground">
                            {cmd.preview}
                          </span>
                        )}
                      </div>
                      {cmd.score !== undefined && (
                        <span className="flex-shrink-0 text-xs text-muted-foreground">
                          {cmd.score}%
                        </span>
                      )}
                      {cmd.shortcut && (
                        // The same right-aligned plain hint the more-actions
                        // menu uses. Bordered 20px chips were the only reason
                        // two rows in this list measured 36px instead of 28.
                        <span className="flex-shrink-0 text-xs text-muted-foreground">
                          {formatShortcut(cmd.shortcut.join("+"))}
                        </span>
                      )}
                      {isSelected && (
                        <ArrowRight className="h-3 w-3 flex-shrink-0 text-muted-foreground" />
                      )}
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        {/* Footer hint */}
        <div className="flex items-center justify-between border-t border-border bg-muted/30 px-3.5 py-2">
          <span className="text-xs text-muted-foreground">
            <kbd className="text-ui-xs mr-1 inline-flex h-4 items-center rounded border border-border bg-muted px-1 font-medium">
              ↑↓
            </kbd>
            {t("navigate")}
          </span>
          <span className="text-xs text-muted-foreground">
            <kbd className="text-ui-xs mr-1 inline-flex h-4 items-center rounded border border-border bg-muted px-1 font-medium">
              ↵
            </kbd>
            {t("select")}
          </span>
        </div>
      </div>
    </div>,
    document.body
  );
}
