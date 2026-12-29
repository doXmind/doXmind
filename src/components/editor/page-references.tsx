"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Modal, ModalHeader } from "@/components/ui/modal";
import { findPageReferences, type PageReference } from "@/lib/knowledge-index";
import { navigateToEditorFile } from "@/lib/editor-navigation";
import { createStorageAdapter } from "@/lib/storage";
import { useFileStore } from "@/stores/file-store";
import { usePageSessionStore } from "@/stores/page-session-store";

export function PageReferences({
  root,
  pageId,
  onClose,
}: {
  root: string;
  pageId: string;
  onClose: () => void;
}) {
  const t = useTranslations("editor");
  const [results, setResults] = useState<PageReference[] | "failed" | null>(null);
  const [status, setStatus] = useState<"checking" | "stale" | null>(null);
  useEffect(() => {
    let cancelled = false;
    setResults(null);
    setStatus(null);
    void findPageReferences(createStorageAdapter({ disk: { root } }), pageId).then(
      (rows) => {
        if (!cancelled) setResults(rows);
      },
      () => {
        if (!cancelled) setResults("failed");
      }
    );
    return () => {
      cancelled = true;
    };
  }, [root, pageId]);

  return (
    <Modal open onClose={onClose} className="max-w-xl">
      <ModalHeader onClose={onClose}>{t("referenceTitle")}</ModalHeader>
      {status === "stale" && (
        <p role="alert" className="mb-2 text-sm text-destructive">
          {t("referenceStale")}
        </p>
      )}
      {!results || results === "failed" || !results.length ? (
        <p role="status" className="text-sm text-muted-foreground">
          {t(
            results === "failed"
              ? "referencesFailed"
              : results
                ? "noReferences"
                : "scanningReferences"
          )}
        </p>
      ) : (
        <div className="max-h-[58vh] divide-y divide-border overflow-auto">
          {results.map(({ id, path, revision, line, excerpt }) => (
            <button
              key={id + ":" + line}
              type="button"
              disabled={status === "checking"}
              onClick={async ({ currentTarget }) => {
                // Re-read only this source. The modal can outlive a rename or an external edit.
                setStatus("checking");
                const source = useFileStore.getState().getFile(id)?.storageHandle;
                const latest =
                  source?.relPath === path && revision
                    ? await createStorageAdapter({ disk: { root } })
                        .read(source)
                        .catch(() => null)
                    : null;
                if (!currentTarget.isConnected) return;
                const state = useFileStore.getState();
                if (
                  state.rootPath !== root ||
                  state.currentFileId !== pageId ||
                  state.getFile(id)?.storageHandle?.relPath !== path ||
                  !latest ||
                  latest.revision !== revision
                ) {
                  setStatus("stale");
                  return;
                }
                onClose();
                if (await navigateToEditorFile(id))
                  usePageSessionStore.getState().requestReveal(id, line);
              }}
              className="block w-full rounded-md px-3 py-3 text-left hover:bg-muted focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
            >
              <span className="block break-all text-xs font-medium text-muted-foreground">
                {path} · {line}
              </span>
              <span className="mt-1 block break-words text-sm">{excerpt}</span>
            </button>
          ))}
        </div>
      )}
    </Modal>
  );
}
