"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { defaultMarkdownCopyName } from "@/lib/markdown-source-copy";
import { isNativeDialogAvailable, pickNativeSaveLocation } from "@/lib/native-dialog";
import { invokeDesktop } from "@/lib/native-shell";

interface PageConflictProps {
  name: string;
  draft: string;
  disk: string;
  blocked: boolean;
  reload: () => void;
  keep: () => void;
}

/** Trim only common edges, so separate edits and all intervening lines remain visible. */
function BodyComparison({ draft, disk }: Pick<PageConflictProps, "draft" | "disk">) {
  const t = useTranslations("editor.conflict");
  const left = draft.split(/\r\n?|\n/);
  const right = disk.split(/\r\n?|\n/);
  let start = 0;
  while (start < left.length && left[start] === right[start]) start++;
  let endLeft = left.length;
  let endRight = right.length;
  while (endLeft > start && endRight > start && left[endLeft - 1] === right[endRight - 1]) {
    endLeft--;
    endRight--;
  }
  if (start === left.length && start === right.length) {
    return <p className="mt-2 text-xs">{t("lineEndings")}</p>;
  }
  const column = (label: string, lines: string[]) => (
    <div className="min-w-0">
      <p className="mb-1 text-xs font-semibold">{label}</p>
      <pre className="max-h-36 select-text overflow-auto whitespace-pre-wrap break-words rounded border bg-background p-2 text-xs">
        {lines.length ? lines.map((line) => line || "↵").join("\n") : t("empty")}
      </pre>
    </div>
  );
  return (
    <>
      <p className="mt-2 text-xs">{t("line", { line: start + 1 })}</p>
      <div className="mt-1 grid grid-cols-2 gap-2">
        {column(t("local"), left.slice(start, endLeft))}
        {column(t("disk"), right.slice(start, endRight))}
      </div>
    </>
  );
}

export function PageConflictBanner({
  name,
  draft,
  disk,
  blocked,
  reload,
  keep,
}: PageConflictProps) {
  const t = useTranslations("editor.conflict");
  const [compare, setCompare] = useState(false);
  const [copying, setCopying] = useState(false);
  const [message, setMessage] = useState("");
  const button =
    "rounded border bg-background px-2 py-1 text-xs hover:bg-muted disabled:opacity-50";

  const saveCopy = async () => {
    setCopying(true);
    setMessage("");
    try {
      const path = await pickNativeSaveLocation(t("copyHint"), defaultMarkdownCopyName(name), [
        { name: "Markdown", extensions: ["md", "markdown"] },
      ]);
      if (!path) return;
      const slash = Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\"));
      const filename = path.slice(slash + 1);
      if (slash < 0 || !/\.(md|markdown)$/i.test(filename)) {
        setMessage(t("failed"));
        return;
      }
      // Never flush the conflicted Page. doc_create refuses an occupied destination.
      await invokeDesktop("doc_create", {
        root: path.slice(0, slash + 1),
        payload: { path: filename, markdown: draft, draftCopy: true },
      });
      setMessage(t("saved", { name: filename }));
    } catch {
      setMessage(t("failed"));
    } finally {
      setCopying(false);
    }
  };

  return (
    <div
      role="alert"
      data-native-editor-chrome
      data-native-editor-overlay
      className="sticky top-12 z-30 max-h-[60vh] overflow-auto border-b border-amber-500/40 bg-background text-sm"
    >
      <div className="bg-amber-500/10 px-4 py-2">
        <p>{blocked ? t("blocked") : t("paused")}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <button
            type="button"
            className={button}
            aria-expanded={compare}
            onClick={() => setCompare(!compare)}
          >
            {compare ? t("hide") : t("compare")}
          </button>
          {isNativeDialogAvailable() && (
            <button
              type="button"
              className={button}
              title={t("copyHint")}
              disabled={copying}
              onClick={saveCopy}
            >
              {t("copy")}
            </button>
          )}
          <button
            type="button"
            className={button}
            title={t("reloadHint")}
            disabled={copying}
            onClick={reload}
          >
            {t("reload")}
          </button>
          <button
            type="button"
            className={button}
            title={t("keepHint")}
            disabled={copying}
            onClick={keep}
          >
            {t("keep")}
          </button>
        </div>
        {message && <p className="mt-2 break-words text-xs">{message}</p>}
        {compare && <BodyComparison draft={draft} disk={disk} />}
      </div>
    </div>
  );
}
