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
import { Check, Copy, Search, X } from "@/components/icons";
import { Lexer } from "marked";
import { Modal, ModalHeader } from "@/components/ui/modal";
import { resolveWikiLinkTarget } from "@/editor/markdown-block/wiki-link";
import { writeClipboardText } from "@/lib/clipboard";
import { findPageReferences, type PageReference } from "@/lib/knowledge-index";
import { navigateToEditorFile } from "@/lib/editor-navigation";
import { captureKeyboardFocus } from "@/lib/keyboard-focus";
import { createStorageAdapter } from "@/lib/storage";
import { isMacPlatform } from "@/lib/utils";
import { useFileStore } from "@/stores/file-store";
import { usePageSessionStore } from "@/stores/page-session-store";

export function PageReferences({
  root,
  pageId,
  initialFilter,
  onClose,
}: {
  root: string;
  pageId: string;
  initialFilter?: string;
  onClose: () => void;
}) {
  const t = useTranslations("editor");
  const sidebar = useTranslations("sidebar");
  const restoreFocus = useRef<(() => void) | null>(null);
  const composing = useRef(false);
  const listId = useId();
  const [results, setResults] = useState<PageReference[] | "failed" | null>(null);
  const [status, setStatus] = useState<
    "checking" | "stale" | "copied" | "lineOnly" | "copyFailed" | null
  >(null);
  const [filter, setFilter] = useState<string | null>(initialFilter ?? null);
  const filterInput = useRef<HTMLInputElement | null>(null);
  const [active, setActive] = useState(0);

  // Capture focus after the command palette hands it back, before the modal focuses its header.
  const focusFilter = useCallback((field: HTMLInputElement | null) => {
    filterInput.current = field;
    if (!field || field === document.activeElement) return;
    restoreFocus.current = captureKeyboardFocus();
    field.focus({ preventScroll: true });
    if (field.value) field.select();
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
    return results.filter(({ path, section, excerpt, previousLine, nextLine }) =>
      [path, section, excerpt, previousLine, nextLine].some((text) =>
        text?.normalize().toLowerCase().includes(query)
      )
    );
  }, [results, filter]);
  const checking = status === "checking";
  const selected = matches[active];
  const activeId = matches[active] ? listId + "-" + active : undefined;
  useLayoutEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView?.({ block: "nearest" });
  }, [activeId, filter, status]);

  const dismiss = useCallback(() => {
    onClose();
    restoreFocus.current?.();
  }, [onClose]);

  const activateReference = async (
    row: PageReference,
    control: HTMLElement,
    action: "open" | "copy" = "open"
  ) => {
    if (checking || composing.current) return;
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
      state.getFile(pageId)?.storageHandle?.relPath !== row.targetPath ||
      !latest ||
      latest.revision !== revision ||
      (row.wikiTarget && resolveWikiLinkTarget(state.files, id, row.wikiTarget)?.id !== pageId)
    ) {
      setStatus("stale");
      return;
    }
    if (action === "copy") {
      // The display excerpt is clipped and trimmed. Preserve the actual Markdown line, including
      // indentation, trailing spaces and any relative links authored inside it.
      const original = latest.markdown.split(/\r\n?|\n/, line)[line - 1];
      if (original?.[column] !== "[") {
        setStatus("stale");
        return;
      }
      const target = row.sourceTarget;
      const link = "[[" + target + "]]";
      // The workspace can change after the scan. Verify both the live resolver and the preview
      // grammar: e.g. a file name containing emphasis markers can split a link into several tokens.
      const destination = target ? resolveWikiLinkTarget(state.files, pageId, target) : null;
      const tokens = Lexer.lexInline(link);
      const linked =
        destination?.id === id &&
        destination.storageHandle?.relPath === path &&
        tokens.length === 1 &&
        tokens[0].type === "text" &&
        tokens[0].text === link;
      try {
        await writeClipboardText(linked ? original + "\n\n" + link : original);
        setStatus(linked ? "copied" : "lineOnly");
      } catch {
        setStatus("copyFailed");
      }
      return;
    }
    onClose();
    if (await navigateToEditorFile(id))
      usePageSessionStore.getState().requestReveal(id, line, column, latest.revision ?? undefined);
  };

  const handleKey = (event: KeyboardEvent<HTMLInputElement | HTMLButtonElement>) => {
    if (composing.current || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) {
      event.stopPropagation();
      return;
    }
    // Only the dialog's own dismissal and focus trap should receive keys from the filter.
    if (event.key === "Escape" || (event.key === "Tab" && !event.metaKey && !event.ctrlKey)) return;
    event.stopPropagation();
    if (checking || !selected) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setStatus(null);
      setActive((index) => (index + step + matches.length) % matches.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (!event.repeat)
        void activateReference(
          selected,
          event.currentTarget,
          event.metaKey || event.ctrlKey ? "copy" : "open"
        );
    }
  };

  const summary = (row: PageReference) => {
    const { path, section, line, excerpt, previousLine, nextLine } = row;
    const preview = row === selected && (previousLine || nextLine);
    return (
      <>
        <span className="flex items-baseline justify-between gap-2 text-xs font-medium text-muted-foreground">
          <span className="flex min-w-0 gap-1">
            <span className="truncate" title={path}>
              {path}
            </span>
            {section && (
              <>
                <span aria-hidden>›</span>
                <span className="truncate" title={section}>
                  {section}
                </span>
              </>
            )}
          </span>
          <span className="shrink-0 tabular-nums">{sidebar("linkBodyLine", { line })}</span>
        </span>
        {preview && previousLine && (
          <span className="mt-1 block break-words text-xs text-muted-foreground">
            {previousLine}
          </span>
        )}
        <span className="mt-1 block break-words text-sm">{excerpt}</span>
        {preview && nextLine && (
          <span className="mt-1 block break-words text-xs text-muted-foreground">{nextLine}</span>
        )}
        {preview && (
          <span className="mt-1 block text-xs text-muted-foreground">
            {t("referenceCopyScope", { line })}
          </span>
        )}
      </>
    );
  };

  return (
    <Modal
      open
      onClose={dismiss}
      animateOnMount={false}
      editorOverlay
      className="flex max-h-[82vh] max-w-xl flex-col overflow-auto p-5"
    >
      <ModalHeader onClose={dismiss}>
        <span
          className={selected ? "block pr-44 text-base tracking-tight" : "text-base tracking-tight"}
        >
          {t("referenceTitle")}
        </span>
      </ModalHeader>
      {selected && (
        <button
          type="button"
          className="absolute right-[60px] top-5 flex h-8 items-center gap-1.5 rounded-md px-2 text-xs font-medium hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={t("referenceCopy")}
          aria-keyshortcuts="Meta+Enter Control+Enter"
          aria-disabled={checking}
          title={t("referenceCopyHint")}
          onMouseDown={(event) => event.preventDefault()}
          onClick={(event) => void activateReference(selected, event.currentTarget, "copy")}
        >
          {status === "copied" ? (
            <Check aria-hidden className="h-3.5 w-3.5" />
          ) : (
            <Copy aria-hidden className="h-3.5 w-3.5" />
          )}
          <span aria-live="polite">
            {t(status === "copied" ? "referenceCopied" : "referenceCopy")}
          </span>
          <kbd aria-hidden className="font-sans text-muted-foreground">
            {isMacPlatform() ? "⌘↵" : "Ctrl+↵"}
          </kbd>
        </button>
      )}
      {status === "lineOnly" && (
        <p role="status" className="mb-2 text-sm text-muted-foreground">
          {t("referenceLineOnly")}
        </p>
      )}
      {(status === "stale" || status === "copyFailed") && (
        <p role="alert" className="mb-2 text-sm text-destructive">
          {t(status === "stale" ? "referenceStale" : "referenceCopyFailed")}
        </p>
      )}
      {Array.isArray(results) && results.length === 1 && filter === null ? (
        <button
          autoFocus
          type="button"
          aria-disabled={checking}
          onKeyDown={handleKey}
          onClick={(event) => void activateReference(results[0], event.currentTarget)}
          className="block w-full rounded-md px-3 py-3 text-left hover:bg-muted focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        >
          {summary(results[0])}
        </button>
      ) : (
        <>
          <div className="mb-3 flex items-center gap-2 rounded-[9px] bg-muted/60 px-3 ring-1 ring-inset ring-foreground/10 focus-within:ring-foreground/45">
            <Search aria-hidden className="h-4 w-4 text-muted-foreground" />
            <input
              ref={focusFilter}
              role="combobox"
              aria-label={t("referenceFilter")}
              placeholder={t("referenceFilterHint")}
              aria-controls={listId}
              aria-keyshortcuts="ArrowUp ArrowDown Enter Escape"
              aria-expanded={matches.length > 0}
              aria-autocomplete="list"
              aria-activedescendant={activeId}
              autoComplete="off"
              className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none"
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
            {filter && (
              <button
                type="button"
                disabled={checking}
                aria-label={t("clearReferenceFilter")}
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  setFilter("");
                  setActive(0);
                  setStatus(null);
                  filterInput.current?.focus({ preventScroll: true });
                }}
              >
                <X aria-hidden className="h-3.5 w-3.5" />
              </button>
            )}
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
                  void activateReference(row, event.currentTarget);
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
