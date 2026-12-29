"use client";

import * as React from "react";
import { ChevronDown, ChevronRight, Search, X } from "@/components/icons";
import { useTranslations } from "next-intl";
import { ScrollArea } from "@/components/ui/scroll-area";
import { createStorageAdapter, searchMarkdown, type MarkdownSearchResults } from "@/lib/storage";
import { hasStructuredCriteria, parseSearchQuery } from "@/lib/search-query";
import { navigateToEditorFile } from "@/lib/editor-navigation";
import { useFileStore } from "@/stores/file-store";
import { useLayoutStore } from "@/stores/layout-store";
import { usePageSessionStore } from "@/stores/page-session-store";
import { cn } from "@/lib/utils";

/** One character matches most of a workspace; the scan is a full read of every Page. */
const MIN_QUERY_CHARS = 2;
const FILE_LIMIT = 50;

export function SearchSidebar() {
  const t = useTranslations("sidebar");
  const tCommon = useTranslations("common");
  const rootPath = useFileStore((s) => s.rootPath);
  const requestReveal = usePageSessionStore((s) => s.requestReveal);

  const [input, setInput] = React.useState({ query: "", submitted: false });
  const { query, submitted } = input;
  const searchRequest = useLayoutStore((s) => s.sidebarSearchRequest);
  const [response, setResponse] = React.useState<MarkdownSearchResults | null>(null);
  const [failed, setFailed] = React.useState(false);
  const [isSearching, setIsSearching] = React.useState(false);
  const trimmed = query.trim();
  const parsed = React.useMemo(() => parseSearchQuery(trimmed), [trimmed]);
  const syntaxError = parsed.error;
  const short = trimmed.length < MIN_QUERY_CHARS && !hasStructuredCriteria(parsed.criteria);
  const [collapsed, setCollapsed] = React.useState<ReadonlySet<string>>(new Set());
  const inputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // Something outside the sidebar asks for a search. Keyed on the token, so the same query
  // requested twice re-runs instead of looking inert.
  React.useEffect(() => {
    if (searchRequest) setInput({ query: searchRequest.query, submitted: true });
  }, [searchRequest]);

  React.useEffect(() => {
    setResponse(null);
    setFailed(false);
    if (!trimmed || syntaxError || !rootPath || (short && !input.submitted)) {
      setIsSearching(false);
      return;
    }
    const controller = new AbortController();
    const { signal } = controller;
    setIsSearching(true);
    const timer = setTimeout(
      async () => {
        try {
          const adapter = createStorageAdapter({ disk: { root: rootPath } });
          const found = await searchMarkdown(adapter, parsed.text, {
            limit: FILE_LIMIT,
            signal,
            criteria: {
              groups: parsed.criteria.groups.map((group) =>
                group.map((term) => ({
                  field: term.field,
                  value: term.value,
                  negated: term.negated,
                  // A compiled RegExp cannot cross the bridge; the far side recompiles it.
                  ...(term.regex
                    ? { regexSource: term.regex.source, regexFlags: term.regex.flags }
                    : {}),
                }))
              ),
            },
          });
          if (!signal.aborted) setResponse(found);
        } catch {
          if (!signal.aborted) setFailed(true);
        } finally {
          if (!signal.aborted) setIsSearching(false);
        }
      },
      input.submitted ? 0 : 250
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [input, parsed, rootPath, short, syntaxError, trimmed]);

  const { results = [], skippedPaths = [], truncated = false } = response ?? {};
  const totalHits = results.reduce(
    (sum, result) => sum + (result.matchCount ?? result.matches?.length ?? 1),
    0
  );
  const showEmpty = response && !results.length && !skippedPaths.length;

  const openHit = (result: MarkdownSearchResults["results"][number], line: number) => {
    const fileId = result.metadata.fileId;
    // The reveal is requested first: navigation may need to save a dirty Page, and the editor
    // consumes the request on whichever commit the new Page's document is live.
    requestReveal(fileId, line);
    void navigateToEditorFile(fileId);
  };

  const toggleGroup = (fileId: string) => {
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(fileId)) next.delete(fileId);
      else next.add(fileId);
      return next;
    });
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="px-2 pb-2 pt-1">
        <div className="flex h-8 items-center gap-2 rounded-lg bg-background px-2 ring-1 ring-inset ring-border focus-within:ring-ring">
          <Search className="h-4 w-4 shrink-0 text-[var(--sidebar-icon)]" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setInput({ query: event.target.value, submitted: false })}
            onKeyDown={(event) => {
              if (
                event.key === "Enter" &&
                !event.nativeEvent.isComposing &&
                event.keyCode !== 229
              ) {
                event.preventDefault();
                setInput({ query, submitted: true });
              }
            }}
            placeholder={t("search")}
            aria-label={t("search")}
            className="text-ui-base min-w-0 flex-1 bg-transparent outline-none placeholder:text-[var(--sidebar-icon)]"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setInput({ query: "", submitted: false });
                inputRef.current?.focus();
              }}
              aria-label={tCommon("clear")}
              className="-mr-1 grid h-6 w-6 shrink-0 place-items-center rounded-md text-[var(--sidebar-icon)] hover:bg-[var(--sidebar-hover)] hover:text-[var(--sidebar-text)] focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        {syntaxError && (
          <p className="text-ui-xs px-1 pt-2 text-destructive">
            {t("searchSyntaxError", { detail: syntaxError })}
          </p>
        )}
        {failed && (
          <p role="alert" className="text-ui-xs px-1 pt-2 text-destructive">
            {t("searchFailed")}
          </p>
        )}
        {trimmed && short && !submitted && !syntaxError && (
          <p className="text-ui-xs px-1 pt-2 text-[var(--sidebar-icon)]">{t("searchSingle")}</p>
        )}
        {skippedPaths.length > 0 && (
          <details className="text-ui-xs px-1 pt-2 text-destructive">
            <summary className="cursor-pointer">
              {t("searchSkipped", { count: skippedPaths.length })}
            </summary>
            <ul className="max-h-24 overflow-y-auto break-all">
              {skippedPaths.map((path) => (
                <li key={path}>{path}</li>
              ))}
            </ul>
          </details>
        )}
        {results.length > 0 && (
          <p className="text-ui-xs px-1 pt-2 text-[var(--sidebar-icon)]">
            {truncated
              ? t("searchTruncated", { pages: results.length })
              : t("searchSummary", { hits: totalHits, pages: results.length })}
          </p>
        )}
      </div>

      <ScrollArea className="min-h-0 flex-1">
        <div className="flex min-h-full flex-col px-1.5 pb-3">
          {isSearching && results.length === 0 && (
            <p className="text-ui-xs px-2 py-6 text-center text-[var(--sidebar-icon)]">
              {tCommon("loading")}
            </p>
          )}
          {showEmpty && (
            <p className="text-ui-xs px-2 py-6 text-center text-[var(--sidebar-icon)]">
              {tCommon("noResults")}
            </p>
          )}
          {results.map((result) => {
            const fileId = result.metadata.fileId;
            const isCollapsed = collapsed.has(fileId);
            const hits = result.matches ?? [
              { line: result.metadata.chunkIndex ?? 1, preview: result.content },
            ];
            const count = result.matchCount ?? hits.length;
            return (
              <div key={fileId} className="pb-0.5">
                <button
                  type="button"
                  onClick={() => toggleGroup(fileId)}
                  aria-expanded={!isCollapsed}
                  className="text-ui-base flex h-8 w-full items-center gap-2 rounded-lg px-2.5 text-left font-medium hover:bg-[var(--sidebar-hover)] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                >
                  {isCollapsed ? (
                    <ChevronRight className="h-[18px] w-[18px] shrink-0 text-[var(--sidebar-icon)]" />
                  ) : (
                    <ChevronDown className="h-[18px] w-[18px] shrink-0 text-[var(--sidebar-icon)]" />
                  )}
                  <span className="min-w-0 flex-1 truncate">{result.metadata.name}</span>
                  <span className="text-ui-xs shrink-0 tabular-nums text-[var(--sidebar-muted)]">
                    {count}
                  </span>
                </button>
                {!isCollapsed && count > hits.length && (
                  <p className="text-ui-xs pl-9 text-[var(--sidebar-muted)]">
                    {t("searchClipped", { shown: hits.length, count })}
                  </p>
                )}
                {!isCollapsed &&
                  hits.map((hit) => (
                    <button
                      key={`${fileId}:${hit.line}`}
                      type="button"
                      onClick={() => openHit(result, hit.line)}
                      className={cn(
                        "text-ui-sm flex min-h-7 w-full items-center rounded-lg py-1 pl-9 pr-2.5 text-left",
                        "text-muted-foreground hover:bg-[var(--sidebar-hover)] hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                      )}
                    >
                      <span className="min-w-0 flex-1 truncate">
                        <HighlightedPreview preview={hit.preview} query={parsed.text} />
                      </span>
                    </button>
                  ))}
              </div>
            );
          })}
        </div>
      </ScrollArea>
    </div>
  );
}

/**
 * The matched run, marked inside its line.
 *
 * `<mark>` is repainted rather than used as-is: the UA default is a fixed yellow that fails
 * contrast against the dark themes' surfaces. `--primary` is defined by every theme, so the
 * highlight follows the theme without adding a token to all eighteen of them.
 */
function HighlightedPreview({ preview, query }: { preview: string; query: string }) {
  const at = query ? preview.toLocaleLowerCase().indexOf(query.toLocaleLowerCase()) : -1;
  if (at < 0) return <>{preview}</>;
  return (
    <>
      {preview.slice(0, at)}
      <mark className="rounded-[2px] bg-primary/25 px-[1px] text-[var(--sidebar-text)]">
        {preview.slice(at, at + query.length)}
      </mark>
      {preview.slice(at + query.length)}
    </>
  );
}
