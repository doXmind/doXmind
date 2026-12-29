"use client";

import { useId, useMemo, useRef, useState } from "react";
import { useFormatter, useLocale, useNow, useTranslations } from "next-intl";
import { ArrowRight, ArrowUpRight, FilePlus, FileText, FolderOpen } from "@/components/icons";
import { Logo } from "@/components/ui/logo";
import styles from "./launch.module.css";
import type { WelcomeVariantProps } from "@/components/welcome/types";

const LAYER_LIMIT = 6;

interface RecentEntry {
  key: string;
  title: string;
  subtitle: string;
  preview: string;
  opened?: number;
  words?: number;
  isDocument: boolean;
  onActivate: () => void;
  resume?: { path: string; line: number; onActivate: () => void };
}

/**
 * Compact an absolute path for display: abbreviate the home directory to `~`
 * and middle-ellipsize deep paths so the meaningful tail (the segments nearest
 * the file) stays visible instead of being clipped by CSS `truncate`. The full
 * path remains available via the row's `title` tooltip.
 */
export function compactPath(rawPath: string): string {
  const normalized = rawPath.replaceAll("\\", "/").replace(/\/+$/, "");
  if (!normalized) return rawPath;
  const home = normalized
    .replace(/^\/Users\/[^/]+(?=\/|$)/, "~")
    .replace(/^[A-Za-z]:\/Users\/[^/]+(?=\/|$)/, "~")
    .replace(/^\/home\/[^/]+(?=\/|$)/, "~");
  const hasRoot = home.startsWith("/");
  const parts = home.split("/").filter(Boolean);
  if (parts.length <= 5) return home || "/";
  const compact = [...parts.slice(0, 2), "…", ...parts.slice(-2)].join("/");
  return hasRoot ? `/${compact}` : compact;
}

type Actions = Pick<WelcomeVariantProps, "onCreateNew" | "onOpenFolder">;

function FirstRunState({ onCreateNew, onOpenFolder }: Actions) {
  const t = useTranslations("welcome");
  const actions = [
    {
      title: t("firstRunNewTitle"),
      body: t("firstRunNewBody"),
      icon: FilePlus,
      onClick: onCreateNew,
    },
    {
      title: t("firstRunOpenFolderTitle"),
      body: t("firstRunOpenFolderBody"),
      icon: FolderOpen,
      onClick: onOpenFolder,
    },
  ];

  return (
    <>
      <Logo animated={false} />
      <span className="sr-only">{t("firstRunTag")}</span>
      <h1 className={styles.heading}>{t("firstRunHeading")}</h1>
      <div className="mt-9 divide-y divide-border border-y border-border">
        {actions.map(({ title, body, icon: Icon, onClick }) => (
          <div key={title} className="py-1.5">
            <button type="button" onClick={onClick} aria-label={title} className={styles.item}>
              <Icon className="mr-1 h-5 w-5 shrink-0" aria-hidden />
              <span className="flex-1">
                <span className="block text-lg font-semibold">{title}</span>
                <span className="mt-1 block leading-relaxed text-muted-foreground">{body}</span>
              </span>
              <ArrowRight className={styles.arrow + " h-4 w-4 shrink-0"} aria-hidden />
            </button>
          </div>
        ))}
      </div>
      <p className="mt-6 leading-relaxed text-muted-foreground">{t("firstRunLocalNote")}</p>
    </>
  );
}

function RecentState({ entries, onCreateNew, onOpenFolder }: Actions & { entries: RecentEntry[] }) {
  const t = useTranslations("welcome");
  const format = useFormatter();
  const now = useNow();
  const listId = useId();
  const canResume = entries.some((entry) => entry.resume);
  return (
    <>
      <div className="flex items-center gap-4">
        <Logo size="sm" animated={false} />
        <span className="border-l border-border pl-4 text-muted-foreground">{t("recentTag")}</span>
      </div>
      <h1 className={styles.heading}>{t("recentHeading")}</h1>
      <p className="text-ui-md mt-2 leading-relaxed text-muted-foreground">{t("recentBody")}</p>

      <section className="mt-9">
        <div className={styles.pair + " mb-2 text-sm font-medium text-muted-foreground"}>
          <h2>{t("recentSectionTitle")}</h2>
          {canResume && (
            <span aria-hidden className={styles.resumeHeading}>
              {t("continueWriting")}
            </span>
          )}
        </div>
        <ol className="divide-y divide-border border-y border-border">
          {entries.map((entry, index) => {
            const Icon = entry.isDocument ? FileText : FolderOpen;
            const { resume } = entry;
            return (
              <li key={entry.key} className="py-1">
                <div className={resume ? styles.pair : undefined}>
                  <button
                    type="button"
                    id={listId + index}
                    onClick={entry.onActivate}
                    title={entry.key}
                    className={styles.item}
                  >
                    <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <bdi className="block truncate text-lg font-semibold">{entry.title}</bdi>
                      <span
                        className="mt-0.5 block truncate text-left text-muted-foreground"
                        dir="rtl"
                      >
                        <bdi dir="ltr">{compactPath(entry.subtitle)}</bdi>
                      </span>
                    </span>
                    {!!entry.words && (
                      <span className="shrink-0 text-sm tabular-nums text-muted-foreground">
                        {format.number(entry.words)}
                        {t("stratigraphyWordsSuffix")}
                      </span>
                    )}
                    {entry.opened !== undefined && Number.isFinite(entry.opened) && (
                      <span className="shrink-0 text-sm text-muted-foreground">
                        <span className="sr-only">{t("lastOpened")} </span>
                        {format.relativeTime(entry.opened, now)}
                      </span>
                    )}
                    <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                  </button>
                  {resume && (
                    <button
                      type="button"
                      onClick={resume.onActivate}
                      aria-label={[
                        t("continueWriting"),
                        resume.path,
                        t("resumeLine", { line: resume.line }),
                      ].join(" ")}
                      aria-describedby={listId + index}
                      title={resume.path}
                      className={styles.item}
                    >
                      <FileText className="h-[18px] w-[18px] shrink-0" aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className={styles.resumeLabel + " text-sm text-muted-foreground"}>
                          {t("continueWriting")}
                        </span>
                        <span
                          className="text-ui-md block truncate text-left font-semibold"
                          dir="rtl"
                        >
                          <bdi dir="ltr">{resume.path}</bdi>
                        </span>
                        <span className="mt-0.5 block tabular-nums text-muted-foreground">
                          {t("resumeLine", { line: resume.line })}
                        </span>
                      </span>
                      <ArrowRight className={styles.arrow + " h-4 w-4 shrink-0"} aria-hidden />
                    </button>
                  )}
                </div>
                {index === 0 && entry.preview && entry.preview !== entry.subtitle && (
                  <p className="break-words pb-3 pl-10 text-muted-foreground">{entry.preview}</p>
                )}
              </li>
            );
          })}
        </ol>
      </section>
      <section className="mt-7 flex flex-wrap gap-2">
        <h2 className="sr-only">{t("quickActions")}</h2>
        <button
          type="button"
          onClick={onCreateNew}
          className={styles.action + " " + styles.primary}
        >
          <FilePlus className="h-4 w-4" aria-hidden />
          {t("actionNew")}
        </button>
        <button
          type="button"
          onClick={onOpenFolder}
          className={styles.action + " border border-border"}
        >
          <FolderOpen className="h-4 w-4" aria-hidden />
          {t("actionOpenFolder")}
        </button>
      </section>
    </>
  );
}

export function StratigraphyWelcome(props: WelcomeVariantProps) {
  const {
    recentFiles,
    recentWorkspaces,
    onCreateNew,
    onOpenFolder,
    onOpenRecentFile,
    onOpenRecentWorkspace,
    onDropFiles,
  } = props;
  const t = useTranslations("welcome");
  const locale = useLocale();

  // OS file/folder drag-and-drop. We only react to "Files" drags (not internal
  // element drags) and preventDefault so Electron doesn't navigate the window
  // to the dropped file. A depth counter keeps the overlay steady while the
  // cursor crosses child elements.
  const [isDragging, setIsDragging] = useState(false);
  const dragDepth = useRef(0);

  const isFileDrag = (e: React.DragEvent) => e.dataTransfer.types.includes("Files");

  const handleDragEnter = (e: React.DragEvent) => {
    if (!isFileDrag(e)) return;
    e.preventDefault();
    dragDepth.current += 1;
    setIsDragging(true);
  };

  const handleDragOver = (e: React.DragEvent) => {
    if (!isFileDrag(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
  };

  const handleDragLeave = (e: React.DragEvent) => {
    if (!isFileDrag(e)) return;
    dragDepth.current -= 1;
    if (dragDepth.current <= 0) {
      dragDepth.current = 0;
      setIsDragging(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    if (!isFileDrag(e)) return;
    e.preventDefault();
    dragDepth.current = 0;
    setIsDragging(false);
    const files = Array.from(e.dataTransfer.files ?? []);
    if (files.length > 0) onDropFiles(files);
  };

  const recentEntries = useMemo<RecentEntry[]>(() => {
    // VSCode-style precedence: recent workspaces (folders) come first, then any
    // standalone files opened on their own. Documents opened inside a workspace
    // aren't recorded individually — the workspace folder represents them.
    const folderEntries: RecentEntry[] = recentWorkspaces.map((workspace) => ({
      key: workspace.path,
      title: workspace.name,
      subtitle: workspace.parent,
      preview: "",
      isDocument: false,
      onActivate: () => onOpenRecentWorkspace(workspace.path),
      resume: workspace.lastPage && {
        ...workspace.lastPage,
        onActivate: () => onOpenRecentWorkspace(workspace.path, workspace.lastPage?.path),
      },
    }));
    const fileEntries: RecentEntry[] = recentFiles.map((file) => ({
      key: file.absolutePath,
      title: file.name,
      subtitle: file.workspacePath,
      preview: file.preview,
      opened: Date.parse(file.lastOpened),
      words: file.wordCount,
      isDocument: true,
      onActivate: () => onOpenRecentFile(file),
    }));
    return [...folderEntries, ...fileEntries].slice(0, LAYER_LIMIT);
  }, [recentFiles, recentWorkspaces, onOpenRecentFile, onOpenRecentWorkspace]);

  // First-run = brand-new user with no document or workspace history at all.
  // The standard list/header chrome doesn't make sense here — there's nothing
  // to label and nothing to show — so swap to a typographic welcome that
  // points at the action bar below.
  const isFirstRun = recentFiles.length === 0 && recentWorkspaces.length === 0;

  return (
    <div
      lang={locale}
      className="relative flex min-h-0 flex-1 flex-col"
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {isDragging ? (
        <div className="pointer-events-none absolute inset-3 z-50 flex items-center justify-center gap-3 rounded-lg border border-dashed border-foreground bg-background/95 text-lg font-medium text-foreground">
          <FolderOpen className="h-5 w-5" aria-hidden />
          {t("dropToOpen")}
        </div>
      ) : null}
      <div className={styles.surface}>
        <div className={styles.content}>
          {isFirstRun ? (
            <FirstRunState onCreateNew={onCreateNew} onOpenFolder={onOpenFolder} />
          ) : (
            <RecentState
              entries={recentEntries}
              onCreateNew={onCreateNew}
              onOpenFolder={onOpenFolder}
            />
          )}
        </div>
      </div>
    </div>
  );
}

export default StratigraphyWelcome;
