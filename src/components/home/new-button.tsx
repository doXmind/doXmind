"use client";

import { memo } from "react";
import { FolderPlus, LayoutTemplate, Plus } from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { useTranslations } from "next-intl";
import { MarkdownGlyph } from "@/components/icons/document-glyphs";

interface NewButtonProps {
  /** Create the only first-class workspace content: a Markdown-backed Page. */
  onCreateFile: () => void;
  onCreateFolder: () => void;
  onOpenTemplatePicker: () => void;
  disableFolder?: boolean;
  hideFolder?: boolean;
}

export const NewButton = memo(function NewButton({
  onCreateFile,
  onCreateFolder,
  onOpenTemplatePicker,
  disableFolder,
  hideFolder,
}: NewButtonProps) {
  const t = useTranslations("sidebar");
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="sidebar-action-button h-7 w-7 rounded-lg aria-expanded:bg-[var(--sidebar-hover)] aria-expanded:text-foreground"
          title={t("newDocument")}
          aria-label={t("newDocument")}
        >
          <Plus className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56">
        <DropdownMenuItem onClick={onCreateFile}>
          <MarkdownGlyph className="mr-2 h-4 w-4" />
          {t("newDocument")}
        </DropdownMenuItem>
        {!hideFolder && (
          <DropdownMenuItem onClick={onCreateFolder} disabled={disableFolder}>
            <FolderPlus className="mr-2 h-4 w-4" />
            {t("newFolder")}
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={onOpenTemplatePicker}>
          <LayoutTemplate className="mr-2 h-4 w-4" />
          {t("fromTemplate")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
});
