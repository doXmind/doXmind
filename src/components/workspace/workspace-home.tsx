"use client";

import { useState } from "react";
import { LaunchChoice, ResumePage } from "@/components/welcome/launch-actions";
import { compactPath, workspaceLabel } from "@/components/welcome/compact-path";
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

export function WorkspaceHome() {
  const t = useTranslations("workspaceHome");
  const locale = useLocale();
  const rootPath = useFileStore((s) => s.rootPath);
  const createFile = useFileStore((s) => s.createFile);
  const nextUntitledName = useFileStore((s) => s.nextUntitledName);
  const { name: label, parent } = workspaceLabel(rootPath || t("eyebrowFallback"));
  const scanning = useFileStore((s) => s.isLoading && !s.isSynced);
  const [creating, setCreating] = useState(false);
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

  const [latest, ...others] = recent;
  const resume = async (page: (typeof recent)[number]) => {
    if (await navigateToEditorFile(page.id)) {
      usePageSessionStore.getState().requestReveal(page.id, page.line, page.column);
    }
  };

  const create = async (daily: boolean) => {
    setCreating(true);
    try {
      if (daily) await openTodayDailyNote();
      else await navigateToEditorFile(await createFile(nextUntitledName(), "", null));
    } catch (error) {
      log.error(daily ? "Failed to open Daily Note" : "Failed to create workspace document", error);
      const { title, description } = getErrorMessage(error);
      notify.error(title, { description });
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className={styles.surface} lang={locale} aria-busy={scanning || creating}>
      <div className={styles.content}>
        <header title={rootPath ?? undefined}>
          <h1 className={styles.heading}>
            <bdi>{label}</bdi>
          </h1>
          {parent && (
            <div className={styles.directory}>
              <FolderOpen className="h-4 w-4 shrink-0" />
              <span className="truncate text-left" dir="rtl">
                <bdi dir="ltr">{compactPath(parent)}</bdi>
              </span>
            </div>
          )}
        </header>
        {scanning ? (
          <p role="status" className={styles.intro}>
            {t("loading")}
          </p>
        ) : latest ? (
          <>
            <ResumePage
              path={latest.path}
              line={latest.line}
              disabled={creating}
              onClick={() => resume(latest)}
            />
            {others.length > 0 && (
              <section className={styles.recents} aria-label={t("recent")}>
                <h2>{t("recent")}</h2>
                <ol>
                  {others.map((page) => (
                    <li key={page.path}>
                      <button
                        type="button"
                        title={page.path}
                        disabled={creating}
                        aria-label={page.path + " " + t("line", { line: page.line })}
                        onClick={() => resume(page)}
                        className={styles.item}
                      >
                        <FileText className="h-[18px] w-[18px] shrink-0" />
                        <bdi className={styles.name}>{page.title}</bdi>
                        {page.path.includes("/") && (
                          <span className={styles.path} dir="rtl">
                            <bdi dir="ltr">{page.path.slice(0, page.path.lastIndexOf("/"))}</bdi>
                          </span>
                        )}
                        <span className="ml-auto shrink-0 tabular-nums text-muted-foreground">
                          {t("line", { line: page.line })}
                        </span>
                        <ArrowRight className={styles.arrow} />
                      </button>
                    </li>
                  ))}
                </ol>
              </section>
            )}
            <section className={styles.actions}>
              <h2 className="sr-only">{t("quickActions")}</h2>
              <button
                type="button"
                onClick={() => create(false)}
                disabled={creating}
                className={styles.action}
              >
                <FilePlus className="h-4 w-4" />
                {t("newDocument")}
              </button>
              <button
                type="button"
                onClick={() => create(true)}
                disabled={creating}
                className={styles.action}
              >
                <CalendarDays className="h-4 w-4" />
                {t("dailyNote")}
              </button>
            </section>
          </>
        ) : (
          <section className={styles.choices} aria-label={t("quickActions")}>
            <LaunchChoice
              kind="write"
              label={t("newDocument")}
              detail={t("workspaceNote")}
              onClick={() => create(false)}
              disabled={creating}
            />
            <LaunchChoice
              kind="daily"
              label={t("dailyNote")}
              detail={t("dailyNoteDetail")}
              onClick={() => create(true)}
              disabled={creating}
            />
          </section>
        )}
      </div>
    </div>
  );
}
