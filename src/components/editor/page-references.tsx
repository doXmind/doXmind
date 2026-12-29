"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { useTranslations } from "next-intl";
import { Search } from "lucide-react";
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
  const sidebar = useTranslations("sidebar");
  const opener = useRef<HTMLElement | null>(null);
  const composing = useRef(false);
  const listId = useId();
  const [results, setResults] = useState<PageReference[] | "failed" | null>(null);
  const [status, setStatus] = useState<"checking" | "stale" | null>(null);
  const [filter, setFilter] = useState<string | null>(null);
  const [active, setActive] = useState(0);

  // Capture focus after the command palette hands it back, before the modal focuses its header.
  const focusFilter = useCallback((field: HTMLInputElement | null) => {
    if (!field || field === document.activeElement) return;
    if (document.activeElement instanceof HTMLElement) opener.current = document.activeElement;
    field.focus({ preventScroll: true });
  }, []);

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

  const matches = useMemo(() => {
    if (!Array.isArray(results)) return [];
    const query = filter?.trim().normalize().toLowerCase();
    if (!query) return results;
    return results.filter(({ path, excerpt }) =>
      [path, excerpt].some((text) => text.normalize().toLowerCase().includes(query))
    );
  }, [results, filter]);
  const checking = status === "checking";
  const activeId = matches[active] ? listId + "-" + active : undefined;
  useLayoutEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView?.({ block: "nearest" });
  }, [activeId, filter, status]);

  const dismiss = useCallback(() => {
    onClose();
    opener.current?.focus({ preventScroll: true });
  }, [onClose]);

  const openReference = async (row: PageReference, control: HTMLElement) => {
    if (checking) return;
    const { id, path, revision, line, column } = row;
    // Re-read only this source. The modal can outlive a rename or an external edit.
    setStatus("checking");
    const source = useFileStore.getState().getFile(id)?.storageHandle;
    const latest =
      source?.relPath === path && revision
        ? await createStorageAdapter({ disk: { root } })
            .read(source)
            .catch(() => null)
        : null;
    if (!control.isConnected) return;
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
      usePageSessionStore.getState().requestReveal(id, line, column);
  };

  const handleKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (composing.current || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) {
      event.stopPropagation();
      return;
    }
    // Only the dialog's own dismissal and focus trap should receive keys from the filter.
    if (event.key === "Escape" || (event.key === "Tab" && !event.metaKey && !event.ctrlKey)) return;
    event.stopPropagation();
    if (checking || !matches.length) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setStatus(null);
      setActive((index) => (index + step + matches.length) % matches.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      void openReference(matches[active], event.currentTarget);
    }
  };

  const summary = ({ path, line, excerpt }: PageReference) => (
    <>
      <span className="flex items-baseline justify-between gap-2 text-xs font-medium text-muted-foreground">
        <span className="min-w-0 break-all">{path}</span>
        <span className="shrink-0 tabular-nums">{sidebar("linkBodyLine", { line })}</span>
      </span>
      <span className="mt-1 block break-words text-sm">{excerpt}</span>
    </>
  );

  return (
    <Modal
      open
      onClose={dismiss}
      animateOnMount={false}
      className="flex max-h-[90vh] max-w-xl flex-col overflow-auto"
    >
      <ModalHeader onClose={dismiss}>{t("referenceTitle")}</ModalHeader>
      {status === "stale" && (
        <p role="alert" className="mb-2 text-sm text-destructive">
          {t("referenceStale")}
        </p>
      )}
      {Array.isArray(results) && results.length === 1 && filter === null ? (
        <button
          autoFocus
          type="button"
          aria-disabled={checking}
          onClick={(event) => void openReference(results[0], event.currentTarget)}
          className="block w-full rounded-md px-3 py-3 text-left hover:bg-muted focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        >
          {summary(results[0])}
        </button>
      ) : (
        <>
          <div className="mb-2 flex items-center gap-2 rounded-md border border-border px-3 focus-within:ring-2 focus-within:ring-ring">
            <Search aria-hidden className="h-4 w-4 text-muted-foreground" />
            <input
              ref={focusFilter}
              role="combobox"
              aria-label={t("referenceFilter")}
              placeholder={t("referenceFilter")}
              aria-controls={listId}
              aria-keyshortcuts="ArrowUp ArrowDown Enter Escape"
              aria-expanded={matches.length > 0}
              aria-autocomplete="list"
              aria-activedescendant={activeId}
              autoComplete="off"
              className="h-9 min-w-0 flex-1 bg-transparent text-sm outline-none"
              value={filter ?? ""}
              readOnly={checking}
              onCompositionStart={() => {
                composing.current = true;
                setFilter((value) => value ?? "");
              }}
              onCompositionEnd={() => {
                composing.current = false;
              }}
              onKeyDown={handleKey}
              onChange={(event) => {
                setFilter(event.currentTarget.value);
                setActive(0);
                setStatus(null);
              }}
            />
            {Array.isArray(results) && results.length > 0 && (
              <span role="status" className="text-xs tabular-nums text-muted-foreground">
                {t("referenceCount", { count: matches.length })}
              </span>
            )}
          </div>
          {!matches.length && (
            <p role="status" className="px-3 py-3 text-sm text-muted-foreground">
              {t(
                !results
                  ? "scanningReferences"
                  : results === "failed"
                    ? "referencesFailed"
                    : !results.length
                      ? "noReferences"
                      : "referenceNoMatches"
              )}
            </p>
          )}
          <div
            id={listId}
            role="listbox"
            aria-label={t("referenceTitle")}
            aria-busy={!results || checking}
            hidden={!matches.length}
            className="max-h-[50vh] min-h-0 space-y-1 overflow-auto"
          >
            {matches.map((row, index) => (
              <div
                key={row.id + ":" + row.line}
                id={listId + "-" + index}
                role="option"
                aria-selected={active === index}
                onMouseDown={(event) => event.preventDefault()}
                onClick={(event) => {
                  if (checking) return;
                  setActive(index);
                  void openReference(row, event.currentTarget);
                }}
                className="cursor-pointer rounded-md px-3 py-2 hover:bg-muted aria-selected:bg-accent aria-selected:ring-1 aria-selected:ring-inset aria-selected:ring-ring/60"
              >
                {summary(row)}
              </div>
            ))}
          </div>
        </>
      )}
    </Modal>
  );
}
