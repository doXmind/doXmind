"use client";

import { ChevronsDownUp, ChevronsUpDown, Search } from "@/components/icons";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";
import { NewButton } from "@/components/home/new-button";
import { WorkspaceSwitcher } from "@/components/sidebar/workspace-switcher";
import { useFileStore } from "@/stores/file-store";

interface WorkspaceHeaderProps {
  onCreateFile: () => void;
  onCreateFolder: () => void;
  onOpenTemplatePicker: () => void;
  onCollapseAll: () => void;
  onOpenSearch: () => void;
  searching?: boolean;
  canCollapseAll?: boolean;
  /** Drives the label: the same control closes folders and opens them again. */
  foldersExpanded?: boolean;
}

function rootLabel(root: string | null): string {
  if (!root) return "";
  const normalized = root.replaceAll("\\", "/").replace(/\/+$/, "");
  return normalized.split("/").filter(Boolean).pop() ?? normalized;
}

export function WorkspaceHeader({
  onCreateFile,
  onCreateFolder,
  onOpenTemplatePicker,
  onCollapseAll,
  onOpenSearch,
  searching = false,
  canCollapseAll = true,
  foldersExpanded = false,
}: WorkspaceHeaderProps) {
  const t = useTranslations("sidebar");
  const openTarget = useFileStore((s) => s.openTarget);
  const rootPath = useFileStore((s) => s.rootPath);
  const openFilePath = useFileStore((s) => s.openFilePath);
  // In file mode the rail represents one loose file. Showing the parent
  // directory's basename + create buttons would invite the user to spray
  // new files into wherever the loose file happened to live, which is
  // almost never their intent.
  const isFileMode = openTarget === "file";
  const label = isFileMode ? rootLabel(openFilePath) : rootLabel(rootPath);
  const titleAttr = isFileMode ? (openFilePath ?? undefined) : (rootPath ?? undefined);

  return (
    <div className="flex h-11 shrink-0 items-center justify-between gap-1 px-2">
      <WorkspaceSwitcher label={label} titleAttr={titleAttr} />
      {!isFileMode && (
        <div className="flex shrink-0 items-center gap-0.5">
          <NewButton
            onCreateFile={onCreateFile}
            onCreateFolder={onCreateFolder}
            onOpenTemplatePicker={onOpenTemplatePicker}
          />
          <Tooltip content={t("search")} side="bottom">
            <Button
              variant="ghost"
              size="icon"
              onClick={onOpenSearch}
              className="sidebar-action-button h-7 w-7 rounded-lg aria-pressed:bg-[var(--sidebar-active)] aria-pressed:text-foreground"
              aria-label={t("search")}
              aria-pressed={searching}
            >
              <Search className="h-4 w-4" />
            </Button>
          </Tooltip>
          {canCollapseAll && (
            <Tooltip content={t(foldersExpanded ? "collapseAll" : "expandAll")} side="bottom">
              {/* Same Button as NewButton next to it, not a bare <button>. As a
                  bare button `.sidebar-action-button:hover` won and this filled
                  with the opaque --sidebar-hover while its neighbour filled with
                  the ghost variant's rgba(33,33,33,0.06) — two identical 28px
                  buttons in one cluster hovering to two different colours. */}
              <Button
                variant="ghost"
                size="icon"
                onClick={onCollapseAll}
                className="sidebar-action-button h-7 w-7 rounded-lg"
                aria-label={t(foldersExpanded ? "collapseAll" : "expandAll")}
              >
                {foldersExpanded ? (
                  <ChevronsDownUp className="h-4 w-4" />
                ) : (
                  <ChevronsUpDown className="h-4 w-4" />
                )}
              </Button>
            </Tooltip>
          )}
        </div>
      )}
    </div>
  );
}
