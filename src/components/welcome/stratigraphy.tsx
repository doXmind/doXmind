"use client";

import { useId, useMemo, useRef, useState } from "react";
import { useFormatter, useLocale, useNow, useTranslations } from "next-intl";
import { ArrowRight, FilePlus, FileText, Folder, FolderOpen } from "@/components/icons";
import { DocumentGlyph } from "@/components/icons/document-glyphs";
import { Logo, LogoMark } from "@/components/ui/logo";
import { LaunchChoice, ResumePage } from "./launch-actions";
import { compactPath } from "./compact-path";
import styles from "./launch.module.css";
import type { WelcomeRecentFile, WelcomeVariantProps } from "@/components/welcome/types";

const LAYER_LIMIT = 6;

interface RecentEntry {
  key: string;
  title: string;
  subtitle: string;
  preview: string;
  opened?: number;
  words?: number;
  file?: WelcomeRecentFile;
  onActivate: () => void;
  resume?: { path: string; line: number; onActivate: () => void };
}

type Actions = Pick<WelcomeVariantProps, "onCreateNew" | "onOpenFolder">;

function FirstRunState({
  onCreateNew,
  onOpenFolder,
  isDesktopShell,
}: Actions & Pick<WelcomeVariantProps, "isDesktopShell">) {
  const t = useTranslations("welcome");
  return (
    <>
      <header className="flex flex-col items-center text-center">
        <Logo animated={false} decorative />
        <h1 className="sr-only">{t("firstRunTag")}</h1>
        <p className={styles.intro}>{t("firstRunLocalNote")}</p>
      </header>
      <div className={styles.choices}>
        <LaunchChoice
          kind="write"
          label={t("firstRunNewTitle")}
          detail={t("firstRunNewBody")}
          onClick={onCreateNew}
        />
        <LaunchChoice
          kind="folder"
          label={t("firstRunOpenFolderTitle")}
          detail={t("firstRunOpenFolderBody")}
          onClick={onOpenFolder}
        />
      </div>
      {isDesktopShell && <p className={styles.hint}>{t("dropToOpen")}</p>}
    </>
  );
}

function RecentState({ entries, onCreateNew, onOpenFolder }: Actions & { entries: RecentEntry[] }) {
  const t = useTranslations("welcome");
  const format = useFormatter();
  const now = useNow();
  const listId = useId();
  const [latest] = entries;
  return (
    <>
      <LogoMark size={32} />
      <h1 className="sr-only">{t("recentTag")}</h1>
      {latest.resume && (
        <ResumePage
          path={latest.resume.path}
          line={latest.resume.line}
          workspace={latest.title}
          describedBy={listId + 0}
          onClick={latest.resume.onActivate}
        />
      )}
      <section className={styles.recents}>
        <h2>{t("recentSectionTitle")}</h2>
        <ol>
          {entries.map((entry, index) => {
            // The first folder already has its own full-width resume target above.
            const resume = index > 0 ? entry.resume : undefined;
            return (
              <li key={entry.key}>
                <div className={resume ? styles.pair : undefined}>
                  <button
                    type="button"
                    id={listId + index}
                    onClick={entry.onActivate}
                    title={entry.key}
                    className={styles.item}
                  >
                    {entry.file ? (
                      <DocumentGlyph file={entry.file} className="h-[18px] w-[18px] shrink-0" />
                    ) : (
                      <Folder className="h-[18px] w-[18px] shrink-0" />
                    )}
                    <bdi className={styles.name}>{entry.title}</bdi>
                    <span className={styles.path} dir="rtl">
                      <bdi dir="ltr">{compactPath(entry.subtitle)}</bdi>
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
                      <FileText className="h-[18px] w-[18px] shrink-0" />
                      <span className="truncate text-left" dir="rtl">
                        <bdi dir="ltr">{resume.path}</bdi>
                      </span>
                      <span className="ml-auto shrink-0 tabular-nums text-muted-foreground">
                        {t("resumeLine", { line: resume.line })}
                      </span>
                      <ArrowRight className={styles.arrow} />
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
      <section className={styles.actions}>
        <h2 className="sr-only">{t("quickActions")}</h2>
        <button type="button" onClick={onCreateNew} className={styles.action}>
          <FilePlus className="h-4 w-4" />
          {t("actionNew")}
        </button>
        <button type="button" onClick={onOpenFolder} className={styles.action}>
          <FolderOpen className="h-4 w-4" />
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
      file,
      onActivate: () => onOpenRecentFile(file),
    }));
    return [...folderEntries, ...fileEntries].slice(0, LAYER_LIMIT);
  }, [recentFiles, recentWorkspaces, onOpenRecentFile, onOpenRecentWorkspace]);

  const isFirstRun = recentEntries.length === 0;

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
            <FirstRunState
              isDesktopShell={props.isDesktopShell}
              onCreateNew={onCreateNew}
              onOpenFolder={onOpenFolder}
            />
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
