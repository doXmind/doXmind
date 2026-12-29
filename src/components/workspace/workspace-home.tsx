"use client";

import { ArrowRight, CalendarDays, FilePlus, FileText, FolderOpen } from "@/components/icons";
import styles from "@/components/welcome/launch.module.css";
import { useLocale, useTranslations } from "next-intl";
import { navigateToEditorFile } from "@/lib/editor-navigation";
import { getErrorMessage } from "@/lib/utils";
import { storeLogger } from "@/lib/logger";
import { useFileStore } from "@/stores/file-store";
import { notify } from "@/lib/notifications";
import { openTodayDailyNote } from "@/lib/daily-notes";
import { isMarkdownFile, getDisplayName } from "@/lib/document-types";
import { useRecentPages } from "@/stores/recent-pages";
import { usePageSessionStore } from "@/stores/page-session-store";

const log = storeLogger.child("WorkspaceHome");

function workspaceLabel(root: string | null): string {
  if (!root) return "";
  const normalized = root.replaceAll("\\", "/").replace(/\/+$/, "");
  return normalized.split("/").filter(Boolean).pop() ?? normalized;
}

export function WorkspaceHome() {
  const t = useTranslations("workspaceHome");
  const locale = useLocale();
  const rootPath = useFileStore((s) => s.rootPath);
  const createFile = useFileStore((s) => s.createFile);
  const nextUntitledName = useFileStore((s) => s.nextUntitledName);
  const label = workspaceLabel(rootPath);
  const files = useFileStore((s) => s.files);
  const history = useRecentPages((s) => s.pages);
  // Stored paths are only hints. Never open an arbitrary path or recreate a missing file.
  const recent = history
    .filter((page) => page.root === rootPath)
    .flatMap((page) => {
      const file = files.find((f) => f.storageHandle?.relPath === page.path);
      return file && !file.isFolder && !file.isAsset && isMarkdownFile(file)
        ? [{ ...page, id: file.id, title: getDisplayName(file.name) }]
        : [];
    })
    .slice(0, 4);

  const handleCreateNew = async () => {
    try {
      const newId = await createFile(nextUntitledName(), "", null);
      navigateToEditorFile(newId);
    } catch (error) {
      log.error("Failed to create workspace document", error);
      const { title, description } = getErrorMessage(error);
      notify.error(title, { description });
    }
  };

  const handleOpenDailyNote = async () => {
    try {
      await openTodayDailyNote();
    } catch (error) {
      log.error("Failed to open Daily Note", error);
      const { title, description } = getErrorMessage(error);
      notify.error(title, { description });
    }
  };

  return (
    <div className={styles.surface} lang={locale}>
      <div className={styles.content}>
        <div className="flex min-w-0 items-center gap-2" title={rootPath ?? undefined}>
          <FolderOpen className="h-[18px] w-[18px] shrink-0" aria-hidden />
          <bdi className="text-ui-md max-w-[50%] shrink-0 truncate font-semibold">
            {label ? t("eyebrow", { name: label }) : t("eyebrowFallback")}
          </bdi>
          <span
            className="ml-1 min-w-0 truncate border-l border-border pl-3 text-left text-muted-foreground"
            dir="rtl"
          >
            <bdi dir="ltr">{rootPath ?? t("workspacePathFallback")}</bdi>
          </span>
        </div>
        <h1 className={styles.heading}>{recent.length ? t("resume") : t("heading")}</h1>
        {recent.length ? (
          <section className="mt-8" aria-label={t("recent")}>
            <h2 className="mb-2 text-sm font-medium text-muted-foreground">{t("recent")}</h2>
            <ol className="divide-y divide-border border-y border-border">
              {recent.map((page, index) => (
                <li key={page.path} className="py-1">
                  <button
                    type="button"
                    title={page.path}
                    onClick={async () => {
                      if (await navigateToEditorFile(page.id))
                        usePageSessionStore
                          .getState()
                          .requestReveal(page.id, page.line, page.column);
                    }}
                    className={styles.item}
                  >
                    <FileText className="h-[18px] w-[18px] shrink-0" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <bdi
                        className={
                          index === 0
                            ? "block truncate text-lg font-semibold"
                            : "text-ui-md block truncate font-medium"
                        }
                      >
                        {page.title}
                      </bdi>
                      <bdi className="mt-0.5 block truncate text-muted-foreground">{page.path}</bdi>
                    </span>
                    <span className="shrink-0 tabular-nums text-muted-foreground">
                      {t("line", { line: page.line })}
                    </span>
                    <ArrowRight className={styles.arrow + " h-4 w-4 shrink-0"} aria-hidden />
                  </button>
                </li>
              ))}
            </ol>
          </section>
        ) : (
          <p className="text-ui-md mt-3 leading-relaxed text-muted-foreground">{t("body")}</p>
        )}

        <section className="mt-7 flex flex-wrap gap-2">
          <h2 className="sr-only">{t("quickActions")}</h2>
          <button
            type="button"
            onClick={handleCreateNew}
            className={styles.action + " " + styles.primary}
          >
            <FilePlus className="h-4 w-4" aria-hidden />
            {t("newDocument")}
          </button>
          <button
            type="button"
            onClick={() => void handleOpenDailyNote()}
            className={styles.action + " border border-border"}
          >
            <CalendarDays className="h-4 w-4" aria-hidden />
            {t("dailyNote")}
          </button>
        </section>
        {!recent.length && (
          <p className="mt-7 border-t border-border pt-4 leading-relaxed text-muted-foreground">
            {t("workspaceNote")}
          </p>
        )}
      </div>
    </div>
  );
}
