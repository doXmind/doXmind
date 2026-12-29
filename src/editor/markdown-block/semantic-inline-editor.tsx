"use client";

import { InlineImageChip } from "@/editor/markdown-block/inline-image-chip";
import { formatShortcut } from "@/lib/utils";
import {
  type ClipboardEvent,
  type CompositionEvent,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  applyVisibleTextPatch,
  type MarkdownInlinePatchResult,
  type MarkdownInlineProjection,
  type MarkdownInlineSegment,
  projectMarkdownInline,
} from "@/editor/markdown-block/markdown-inline-projection";

export interface SemanticInlineSelection {
  readonly anchor: number;
  readonly head: number;
}

export interface SemanticInlineEditorProps {
  readonly source: string;
  /** Accessible name. A table cell is one of these too, and is not "the Markdown block". */
  readonly label?: string;
  readonly id?: string;
  readonly describedBy?: string;
  readonly className?: string;
  readonly selection?: SemanticInlineSelection;
  /** Shown through CSS when the Block has no text. Never part of the source. */
  readonly placeholder?: string;
  readonly autoFocus?: boolean;
  /**
   * The find bar's current match, in editor offsets.
   *
   * An explicit range rather than "highlight the selection": the selection is consumed as soon as
   * it is applied, so a highlight derived from it disappeared the instant it appeared.
   */
  readonly searchHighlight?: { anchor: number; head: number };
  /**
   * The slash command panel this surface drives, when it has one. The panel never takes focus —
   * the caret has to stay where the command will be written — so without these the panel is
   * inaudible: a screen reader announces neither that it opened nor which command the arrows are
   * moving over, because nothing on the focused element points at it. Omitted by the surfaces that
   * have no such panel (table cells, container Blocks), which must not claim one.
   */
  readonly slashListboxId?: string;
  readonly slashMenuOpen?: boolean;
  readonly slashActiveOptionId?: string;
  readonly onSourceChange: (source: string, selection: SemanticInlineSelection) => void;
  readonly onSelectionChange?: (selection: SemanticInlineSelection, event?: Event) => void;
  readonly onKeyDown?: (
    event: KeyboardEvent<HTMLDivElement>,
    selection: SemanticInlineSelection
  ) => void;
  readonly onPasteText?: (
    text: string,
    selection: SemanticInlineSelection,
    event: ClipboardEvent<HTMLDivElement>
  ) => boolean | void;
  readonly onPasteFiles?: (
    files: readonly File[],
    selection: SemanticInlineSelection,
    event: ClipboardEvent<HTMLDivElement>
  ) => boolean | void;
  readonly onCompositionStart?: (event: CompositionEvent<HTMLDivElement>) => void;
  readonly onCompositionEnd?: (event: CompositionEvent<HTMLDivElement>) => void;
}

/**
 * A controlled, source-backed inline Markdown editor.
 *
 * The DOM is only an editing projection. Every accepted mutation is translated
 * back into Markdown source before it leaves this component.
 */
export function SemanticInlineEditor({
  source,
  label = "Markdown block",
  id,
  describedBy,
  className,
  selection,
  placeholder,
  autoFocus = false,
  searchHighlight,
  slashListboxId,
  slashMenuOpen = false,
  slashActiveOptionId,
  onSourceChange,
  onSelectionChange,
  onKeyDown,
  onPasteText,
  onPasteFiles,
  onCompositionStart,
  onCompositionEnd,
}: SemanticInlineEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLSpanElement>(null);
  const composingRef = useRef(false);
  const restoringSelectionRef = useRef(false);
  const pendingSelectionRef = useRef<SemanticInlineSelection | null>(null);
  const insertionStart = useRef<SemanticInlineSelection | null>(null);
  const [restoreRevision, setRestoreRevision] = useState(0);
  const projection = useMemo(() => projectMarkdownInline(source), [source]);
  const sourceSelection = useMemo(() => {
    if (!searchHighlight) return null;
    return {
      from: Math.min(searchHighlight.anchor, searchHighlight.head),
      to: Math.max(searchHighlight.anchor, searchHighlight.head),
    };
  }, [searchHighlight]);
  const visualSelection = useMemo(() => {
    if (!sourceSelection || sourceSelection.from === sourceSelection.to) return null;
    return projection.sourceRangeToVisible(sourceSelection);
  }, [projection, sourceSelection]);

  const currentSourceSelection = useCallback(() => {
    const editor = editorRef.current;
    if (!editor) return selection ?? { anchor: 0, head: 0 };
    return (
      readSourceSelection(editor, projection) ??
      selection ?? {
        anchor: source.length,
        head: source.length,
      }
    );
  }, [projection, selection, source.length]);

  const restoreControlledDom = useCallback(
    (sourceSelection?: SemanticInlineSelection) => {
      pendingSelectionRef.current = sourceSelection ?? selection ?? null;
      setRestoreRevision((revision) => revision + 1);
    },
    [selection]
  );

  const commitVisibleText = useCallback(
    (
      visibleText: string,
      visibleSelection: SemanticInlineSelection,
      sourceSelectionHint?: SemanticInlineSelection
    ): boolean => {
      const patch = applyVisibleTextPatch(
        source,
        projection.visibleText,
        visibleText,
        visibleSelection
      );
      const result = preferMarkedInsertion(
        source,
        projection,
        visibleText,
        visibleSelection,
        sourceSelectionHint,
        patch
      );
      if (!result.applied || !preservesAtomicImages(source, result.source, projection)) {
        restoreControlledDom(currentSourceSelection());
        return false;
      }

      const nextSelection = result.selection ?? {
        anchor: result.source.length,
        head: result.source.length,
      };
      pendingSelectionRef.current = nextSelection;
      onSourceChange(result.source, nextSelection);
      return true;
    },
    [currentSourceSelection, onSourceChange, projection, restoreControlledDom, source]
  );

  /**
   * Put the host's children back to the one node React rendered into it.
   *
   * The browser edits this element directly, and two of its own normalisations move nodes React
   * owns. Typing into a surface that holds no text at all leaves the caret on the host, so the
   * character arrives as a child of the host *beside* the controlled span — which then survives the
   * rerender, so the text is on screen twice and every following keystroke commits the whole
   * accumulated prefix again. Deleting the last character is worse: the browser takes the empty
   * inline chain away with it and drops in its own `<br>`, so React's next `removeChild` is handed a
   * node that is no longer its child and throws, which takes the whole Page down behind the error
   * boundary with the deletion already committed.
   *
   * Restoring the child list here — the last moment this component controls before the commit that
   * triggers the rerender — means React always finds the tree it left behind. A host the browser has
   * not restructured is left exactly as it is, so the ordinary typing path is untouched and a
   * just-typed character still inside the controlled span is never disturbed.
   */
  const repairHostChildren = useCallback(() => {
    const editor = editorRef.current;
    const content = contentRef.current;
    if (!editor || !content) return;
    if (editor.childNodes.length === 1 && editor.firstChild === content) return;
    editor.replaceChildren(content);
  }, []);

  // Chromium can insert into the preceding <strong> even when the caret was
  // on the plain-text side. Capture the original side before the DOM changes.
  useLayoutEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    const beforeInput = (event: InputEvent) => {
      if (!composingRef.current) {
        insertionStart.current = event.inputType === "insertText" ? currentSourceSelection() : null;
      }
    };
    editor.addEventListener("beforeinput", beforeInput);
    return () => editor.removeEventListener("beforeinput", beforeInput);
  }, [currentSourceSelection]);

  const commitCurrentDom = useCallback(() => {
    const editor = editorRef.current;
    if (!editor) return false;
    const sourceSelectionHint = insertionStart.current ?? currentSourceSelection();
    insertionStart.current = null;
    const visibleText = readHostVisibleText(editor);
    const visibleSelection = readVisibleSelection(editor) ?? {
      anchor: visibleText.length,
      head: visibleText.length,
    };
    repairHostChildren();
    return commitVisibleText(visibleText, visibleSelection, sourceSelectionHint);
  }, [commitVisibleText, currentSourceSelection, repairHostChildren]);

  useLayoutEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    // `setBaseAndExtent` during an IME composition closes the candidate window and drops the
    // in-flight text, so the caret restore waits for the composition to settle.
    if (composingRef.current) return;

    // Focus without the browser's own scroll, then ask for the smallest one that works.
    //
    // `focus()` scrolls with Blink's `ScrollAlignment::CenterIfNeeded`, which is bimodal: a surface
    // still partly on screen is not moved at all, and one entirely off screen is recentred on the
    // scroll port's midline — 434px on the 868px port a 1440x900 window gives. So a walk down a
    // Page moves by one row a press right up to the moment the next surface falls below the fold,
    // and that press moves half a screen instead. Measured arrowing down a 40-row table: 0 for the
    // first seventeen presses, then 420, then 0 for nine more, then 410, with the cell landing at
    // top 462 — the midline — and one cell left off screen entirely. With the pair below, 41px a
    // press for all thirty and no cell off screen.
    //
    // The row asks for the same `nearest` when a Block activates (markdown-block-row.tsx), but that
    // only fires on activation. Moving the caret *within* a Block that is already active — cell to
    // cell in a table, a toggle's summary down into its body — remounts this editor without
    // changing the row, so this is the only thing that can bring the new surface into view. Called
    // optionally because jsdom implements no scrolling at all, and the surface still has to take
    // focus under test.
    if (autoFocus && document.activeElement !== editor) {
      editor.focus({ preventScroll: true });
      editor.scrollIntoView?.({ block: "nearest" });
    }

    const nextSelection = pendingSelectionRef.current ?? selection;
    if (!nextSelection || (document.activeElement !== editor && !autoFocus)) {
      return;
    }

    pendingSelectionRef.current = null;
    restoringSelectionRef.current = true;
    restoreSourceSelection(editor, projection, nextSelection);
    restoringSelectionRef.current = false;
  }, [autoFocus, projection, restoreRevision, selection, source]);

  useLayoutEffect(() => {
    const editor = editorRef.current;
    if (!editor || !onSelectionChange) return;

    const handleSelectionChange = (event: Event) => {
      if (restoringSelectionRef.current || composingRef.current) return;
      const nextSelection = readSourceSelection(editor, projection);
      if (nextSelection) onSelectionChange(nextSelection, event);
    };

    document.addEventListener("selectionchange", handleSelectionChange);
    return () => {
      document.removeEventListener("selectionchange", handleSelectionChange);
    };
  }, [onSelectionChange, projection]);

  const handlePaste = (event: ClipboardEvent<HTMLDivElement>) => {
    const sourceSelection = currentSourceSelection();
    const files = Array.from(event.clipboardData.files);
    if (files.length > 0 && onPasteFiles) {
      event.preventDefault();
      onPasteFiles(files, sourceSelection, event);
      return;
    }

    const text = event.clipboardData.getData("text/plain");
    if (onPasteText?.(text, sourceSelection, event) === true) {
      event.preventDefault();
      return;
    }

    event.preventDefault();
    const visibleAnchor = projection.sourceOffsetToVisible(
      sourceSelection.anchor,
      sourceSelection.anchor <= sourceSelection.head ? "forward" : "backward"
    );
    const visibleHead = projection.sourceOffsetToVisible(
      sourceSelection.head,
      sourceSelection.head < sourceSelection.anchor ? "forward" : "backward"
    );
    const from = Math.min(visibleAnchor, visibleHead);
    const to = Math.max(visibleAnchor, visibleHead);
    const visibleText = `${projection.visibleText.slice(
      0,
      from
    )}${text}${projection.visibleText.slice(to)}`;
    const caret = from + text.length;
    commitVisibleText(visibleText, { anchor: caret, head: caret }, sourceSelection);
  };

  return (
    <div
      ref={editorRef}
      id={id}
      role="textbox"
      aria-label={label}
      aria-describedby={describedBy}
      aria-multiline="true"
      aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown Meta+D Control+D Meta+Shift+Backspace Control+Shift+Backspace"
      // Deliberately no `role="combobox"` and no `aria-expanded`: this surface is a real
      // multi-line textbox whose editing behaviour is the point, and the role does not support it.
      aria-haspopup={slashListboxId ? "listbox" : undefined}
      aria-controls={slashMenuOpen ? slashListboxId : undefined}
      aria-activedescendant={slashMenuOpen ? slashActiveOptionId : undefined}
      data-native-block-editor
      data-native-semantic-editor
      data-placeholder={placeholder}
      className={className}
      contentEditable
      suppressContentEditableWarning
      spellCheck
      onBeforeInput={(event) => {
        const nativeEvent = event.nativeEvent as InputEvent;
        if (
          nativeEvent.inputType === "insertFromPaste" ||
          nativeEvent.inputType === "insertFromDrop"
        ) {
          event.preventDefault();
        }
      }}
      onInput={() => {
        if (!composingRef.current) commitCurrentDom();
      }}
      onKeyDown={(event) => {
        onKeyDown?.(event, currentSourceSelection());
      }}
      onKeyUp={(event) => {
        if (restoringSelectionRef.current || composingRef.current) return;
        const nextSelection = readSourceSelection(event.currentTarget, projection);
        if (nextSelection) onSelectionChange?.(nextSelection, event.nativeEvent);
      }}
      onMouseUp={(event: MouseEvent<HTMLDivElement>) => {
        if (restoringSelectionRef.current || composingRef.current) return;
        const nextSelection = readSourceSelection(event.currentTarget, projection);
        if (nextSelection) onSelectionChange?.(nextSelection, event.nativeEvent);
      }}
      onPaste={handlePaste}
      onCompositionStart={(event) => {
        insertionStart.current = currentSourceSelection();
        composingRef.current = true;
        onCompositionStart?.(event);
      }}
      onCompositionEnd={(event) => {
        composingRef.current = false;
        onCompositionEnd?.(event);
        commitCurrentDom();
      }}
    >
      <span
        key={`${source}\u0000${restoreRevision}`}
        ref={contentRef}
        data-semantic-inline-content=""
      >
        {projection.segments.map((segment) => (
          <SemanticSegment
            key={`${segment.sourceFrom}:${segment.sourceTo}:${segment.kind}`}
            segment={segment}
            sourceSelection={sourceSelection}
            visualSelection={visualSelection}
          />
        ))}
      </span>
    </div>
  );
}

function SemanticSegment({
  segment,
  sourceSelection,
  visualSelection,
}: {
  segment: MarkdownInlineSegment;
  sourceSelection: { from: number; to: number } | null;
  visualSelection: { from: number; to: number } | null;
}) {
  if (segment.kind === "image") {
    const selected =
      sourceSelection !== null &&
      sourceSelection.from < segment.sourceTo &&
      sourceSelection.to > segment.sourceFrom;
    return (
      <InlineImageChip
        role="img"
        data-markdown-inline-segment=""
        data-markdown-inline-image={segment.imageTarget}
        data-source-from={segment.sourceFrom}
        data-source-to={segment.sourceTo}
        data-visible-from={segment.visibleFrom}
        data-visible-to={segment.visibleTo}
        data-native-search-selection={selected ? "" : undefined}
        contentEditable={false}
        selected={selected}
        alt={segment.imageAlt ?? ""}
        target={segment.imageTarget}
      >
        <span className="sr-only">{"\uFFFC"}</span>
      </InlineImageChip>
    );
  }

  const selectedFrom = visualSelection
    ? Math.max(segment.visibleFrom, visualSelection.from)
    : segment.visibleTo;
  const selectedTo = visualSelection
    ? Math.min(segment.visibleTo, visualSelection.to)
    : segment.visibleFrom;
  const localFrom = Math.max(0, selectedFrom - segment.visibleFrom);
  const localTo = Math.min(segment.text.length, selectedTo - segment.visibleFrom);
  let content: ReactNode =
    localFrom < localTo ? (
      <>
        {segment.text.slice(0, localFrom)}
        <mark data-native-search-selection="" className="rounded-sm bg-primary/20 text-inherit">
          {segment.text.slice(localFrom, localTo)}
        </mark>
        {segment.text.slice(localTo)}
      </>
    ) : (
      segment.text
    );
  if (segment.marks.code) content = <code>{content}</code>;
  if (segment.marks.bold) content = <strong>{content}</strong>;
  if (segment.marks.italic) content = <em>{content}</em>;
  if (segment.marks.strike) content = <del>{content}</del>;
  if (segment.marks.highlight) {
    content = <mark className="rounded-[2px] bg-primary/25 text-inherit">{content}</mark>;
  }
  if (segment.marks.comment) {
    // Visible while the Block is being edited, so it can be read and removed, and dimmed so it
    // is obviously not part of the document. The rendered view drops it entirely.
    content = <span className="italic text-muted-foreground/70">{content}</span>;
  }
  if (segment.marks.link) {
    content = (
      <a
        href={segment.linkTarget}
        data-markdown-inline-link={segment.linkTarget}
        className="text-primary underline decoration-primary/40 underline-offset-2"
        onClick={(event) => event.preventDefault()}
      >
        {content}
      </a>
    );
  }
  if (segment.marks.wiki) {
    content = (
      <span
        data-markdown-inline-wiki={segment.wikiTarget}
        title={segment.wikiTarget + " · " + formatShortcut("Ctrl+Enter")}
        // Underlined, matching the preview. Without it a wiki link lost the underline the instant the
        // paragraph took a caret, and since `text-primary` resolves to the same near-black as body
        // text here, the underline is the entire affordance — the link simply stopped looking like
        // one. An ordinary Markdown link in the same sentence keeps its underline throughout, so the
        // two link kinds disagreed within one line.
        className="rounded-sm bg-primary/10 px-0.5 text-primary underline decoration-primary/30 underline-offset-2"
      >
        {content}
      </span>
    );
  }
  return (
    <span
      data-markdown-inline-segment=""
      data-source-from={segment.sourceFrom}
      data-source-to={segment.sourceTo}
      data-visible-from={segment.visibleFrom}
      data-visible-to={segment.visibleTo}
    >
      {content}
    </span>
  );
}

function readSourceSelection(
  editor: HTMLElement,
  projection: MarkdownInlineProjection
): SemanticInlineSelection | null {
  const visibleSelection = readVisibleSelection(editor);
  const domSelection = editor.ownerDocument.defaultView?.getSelection();
  if (!visibleSelection || !domSelection?.anchorNode || !domSelection.focusNode) {
    return null;
  }
  const forward = visibleSelection.anchor <= visibleSelection.head;
  return {
    anchor: sourceOffsetForPoint(
      editor,
      domSelection.anchorNode,
      domSelection.anchorOffset,
      projection,
      forward ? "forward" : "backward"
    ),
    head: sourceOffsetForPoint(
      editor,
      domSelection.focusNode,
      domSelection.focusOffset,
      projection,
      forward ? "backward" : "forward"
    ),
  };
}

function sourceOffsetForPoint(
  editor: HTMLElement,
  node: Node,
  offset: number,
  projection: MarkdownInlineProjection,
  affinity: "backward" | "forward"
): number {
  const visibleOffset = visibleOffsetForPoint(editor, node, offset);
  const element = node instanceof Element ? node : node.parentElement;
  const segment = element?.closest<HTMLElement>("[data-markdown-inline-segment]");
  if (segment && editor.contains(segment)) {
    const visibleFrom = numericDataAttribute(segment, "visibleFrom");
    const visibleTo = numericDataAttribute(segment, "visibleTo");
    const sourceFrom = numericDataAttribute(segment, "sourceFrom");
    const sourceTo = numericDataAttribute(segment, "sourceTo");
    if (visibleFrom !== null && visibleTo !== null && sourceFrom !== null && sourceTo !== null) {
      if (visibleOffset <= visibleFrom) return sourceFrom;
      if (visibleOffset >= visibleTo) return sourceTo;
    }
  }
  return projection.visibleOffsetToSource(visibleOffset, affinity);
}

function readVisibleSelection(editor: HTMLElement): SemanticInlineSelection | null {
  const domSelection = editor.ownerDocument.defaultView?.getSelection();
  if (
    !domSelection?.anchorNode ||
    !domSelection.focusNode ||
    !editor.contains(domSelection.anchorNode) ||
    !editor.contains(domSelection.focusNode)
  ) {
    return null;
  }
  return {
    anchor: visibleOffsetForPoint(editor, domSelection.anchorNode, domSelection.anchorOffset),
    head: visibleOffsetForPoint(editor, domSelection.focusNode, domSelection.focusOffset),
  };
}

function restoreSourceSelection(
  editor: HTMLElement,
  projection: MarkdownInlineProjection,
  sourceSelection: SemanticInlineSelection
) {
  const anchor = projection.sourceOffsetToVisible(
    sourceSelection.anchor,
    sourceSelection.anchor <= sourceSelection.head ? "forward" : "backward"
  );
  const head = projection.sourceOffsetToVisible(
    sourceSelection.head,
    sourceSelection.head < sourceSelection.anchor ? "forward" : "backward"
  );
  // The end of a bold run and the start of the following plain text look identical.
  // Restore the source side as well, or the next character inherits the wrong mark.
  const point = (visible: number, source: number) =>
    pointAtVisibleOffset(
      editor,
      visible,
      projection.segments.some(
        (segment) =>
          segment.kind === "text" &&
          segment.visibleFrom === visible &&
          segment.sourceFrom === source
      )
    );
  const anchorPoint = point(anchor, sourceSelection.anchor);
  const headPoint =
    sourceSelection.head === sourceSelection.anchor
      ? anchorPoint
      : point(head, sourceSelection.head);
  const domSelection = editor.ownerDocument.defaultView?.getSelection();
  if (!anchorPoint || !headPoint || !domSelection) return;

  if (typeof domSelection.setBaseAndExtent === "function") {
    domSelection.setBaseAndExtent(
      anchorPoint.node,
      anchorPoint.offset,
      headPoint.node,
      headPoint.offset
    );
    return;
  }

  const range = editor.ownerDocument.createRange();
  if (anchor <= head) {
    range.setStart(anchorPoint.node, anchorPoint.offset);
    range.setEnd(headPoint.node, headPoint.offset);
  } else {
    range.setStart(headPoint.node, headPoint.offset);
    range.setEnd(anchorPoint.node, anchorPoint.offset);
  }
  domSelection.removeAllRanges();
  domSelection.addRange(range);
}

/**
 * The text the host shows, discounting the placeholder the browser keeps its own line box with.
 *
 * A contenteditable emptied to nothing is given a `<br>` by the browser so the caret still has
 * somewhere to sit. It is not content, and reading it as the newline every other `<br>` stands for
 * committed a character into a region the user had just cleared. Only a `<br>` that is the host's
 * sole child qualifies: anything the user typed leaves text beside it.
 */
function readHostVisibleText(editor: HTMLElement): string {
  if (editor.childNodes.length === 1 && editor.firstChild instanceof HTMLBRElement) return "";
  return readVisibleText(editor);
}

function readVisibleText(root: Node): string {
  if (isInlineImage(root)) return "\uFFFC";
  if (root.nodeType === Node.TEXT_NODE) return root.nodeValue ?? "";
  if (root instanceof HTMLBRElement) return "\n";
  return Array.from(root.childNodes)
    .map((child) => readVisibleText(child))
    .join("");
}

function visibleLength(node: Node): number {
  return readVisibleText(node).length;
}

function visibleOffsetForPoint(root: HTMLElement, target: Node, targetOffset: number): number {
  let result = 0;
  let resolved = false;

  const visit = (node: Node) => {
    if (resolved) return;
    if (node === target) {
      if (node.nodeType === Node.TEXT_NODE) {
        result += Math.min(Math.max(targetOffset, 0), node.nodeValue?.length ?? 0);
      } else if (isInlineImage(node)) {
        result += targetOffset > 0 ? 1 : 0;
      } else {
        const children = Array.from(node.childNodes);
        const boundedOffset = Math.min(Math.max(targetOffset, 0), children.length);
        for (let index = 0; index < boundedOffset; index += 1) {
          result += visibleLength(children[index]);
        }
      }
      resolved = true;
      return;
    }
    if (isInlineImage(node)) {
      result += 1;
      return;
    }
    if (node.nodeType === Node.TEXT_NODE) {
      result += node.nodeValue?.length ?? 0;
      return;
    }
    if (node instanceof HTMLBRElement) {
      result += 1;
      return;
    }
    for (const child of Array.from(node.childNodes)) visit(child);
  };

  visit(root);
  return result;
}

function pointAtVisibleOffset(
  root: HTMLElement,
  requestedOffset: number,
  preferNext: boolean
): { node: Node; offset: number } | null {
  const targetOffset = Math.min(Math.max(requestedOffset, 0), visibleLength(root));
  let consumed = 0;
  let result: { node: Node; offset: number } | null = null;

  const visit = (node: Node) => {
    if (result) return;
    if (isInlineImage(node)) {
      const parent = node.parentNode;
      if (!parent) return;
      const index = Array.prototype.indexOf.call(parent.childNodes, node);
      if (targetOffset <= consumed) result = { node: parent, offset: index };
      else if (targetOffset <= consumed + 1) {
        result = { node: parent, offset: index + 1 };
      }
      consumed += 1;
      return;
    }
    if (node.nodeType === Node.TEXT_NODE) {
      const length = node.nodeValue?.length ?? 0;
      if (targetOffset < consumed + length || (!preferNext && targetOffset === consumed + length)) {
        result = {
          node,
          offset: Math.min(Math.max(targetOffset - consumed, 0), length),
        };
      }
      consumed += length;
      return;
    }
    if (node instanceof HTMLBRElement) {
      const parent = node.parentNode;
      if (!parent) return;
      const index = Array.prototype.indexOf.call(parent.childNodes, node);
      result =
        targetOffset <= consumed
          ? { node: parent, offset: index }
          : { node: parent, offset: index + 1 };
      consumed += 1;
      return;
    }
    for (const child of Array.from(node.childNodes)) visit(child);
  };

  visit(root);
  if (result) return result;
  return { node: root, offset: root.childNodes.length };
}

function isInlineImage(node: Node): node is HTMLElement {
  return node instanceof HTMLElement && node.hasAttribute("data-markdown-inline-image");
}

function preservesAtomicImages(
  previousSource: string,
  nextSource: string,
  previousProjection: MarkdownInlineProjection
): boolean {
  const previousImages = previousProjection.segments
    .filter((segment) => segment.kind === "image")
    .map((segment) => previousSource.slice(segment.sourceFrom, segment.sourceTo));
  const nextProjection = projectMarkdownInline(nextSource);
  const nextImages = nextProjection.segments
    .filter((segment) => segment.kind === "image")
    .map((segment) => nextSource.slice(segment.sourceFrom, segment.sourceTo));
  return (
    previousImages.length === nextImages.length &&
    previousImages.every((image, index) => image === nextImages[index])
  );
}

function preferMarkedInsertion(
  source: string,
  projection: MarkdownInlineProjection,
  newVisible: string,
  visibleSelection: SemanticInlineSelection,
  sourceSelectionHint: SemanticInlineSelection | undefined,
  patch: MarkdownInlinePatchResult
): MarkdownInlinePatchResult {
  if (
    !patch.applied ||
    !sourceSelectionHint ||
    sourceSelectionHint.anchor !== sourceSelectionHint.head
  ) {
    return patch;
  }

  const difference = minimalVisibleDifference(projection.visibleText, newVisible);
  if (difference.oldFrom !== difference.oldTo || difference.newFrom === difference.newTo) {
    return patch;
  }

  const defaultSourceOffset = projection.visibleOffsetToSource(difference.oldFrom, "forward");
  const preferredSourceOffset = sourceSelectionHint.anchor;
  if (
    preferredSourceOffset >= defaultSourceOffset ||
    preferredSourceOffset < 0 ||
    preferredSourceOffset > source.length
  ) {
    return patch;
  }

  const insertedSourceLength = patch.source.length - source.length;
  if (insertedSourceLength <= 0) return patch;
  if (
    patch.source.slice(0, defaultSourceOffset) !== source.slice(0, defaultSourceOffset) ||
    patch.source.slice(defaultSourceOffset + insertedSourceLength) !==
      source.slice(defaultSourceOffset)
  ) {
    return patch;
  }

  const insertedSource = patch.source.slice(
    defaultSourceOffset,
    defaultSourceOffset + insertedSourceLength
  );
  const candidate = `${source.slice(
    0,
    preferredSourceOffset
  )}${insertedSource}${source.slice(preferredSourceOffset)}`;
  if (projectMarkdownInline(candidate).visibleText !== newVisible) return patch;

  const selection =
    visibleSelection.anchor === difference.newTo && visibleSelection.head === difference.newTo
      ? {
          anchor: preferredSourceOffset + insertedSource.length,
          head: preferredSourceOffset + insertedSource.length,
        }
      : patch.selection;
  return {
    source: candidate,
    ...(selection ? { selection } : {}),
    applied: true,
  };
}

function minimalVisibleDifference(
  previous: string,
  next: string
): {
  oldFrom: number;
  oldTo: number;
  newFrom: number;
  newTo: number;
} {
  let prefix = 0;
  const commonLength = Math.min(previous.length, next.length);
  while (prefix < commonLength && previous[prefix] === next[prefix]) {
    prefix += 1;
  }

  let suffix = 0;
  while (
    suffix < previous.length - prefix &&
    suffix < next.length - prefix &&
    previous[previous.length - suffix - 1] === next[next.length - suffix - 1]
  ) {
    suffix += 1;
  }
  return {
    oldFrom: prefix,
    oldTo: previous.length - suffix,
    newFrom: prefix,
    newTo: next.length - suffix,
  };
}

function numericDataAttribute(
  element: HTMLElement,
  key: "sourceFrom" | "sourceTo" | "visibleFrom" | "visibleTo"
): number | null {
  const value = element.dataset[key];
  if (value === undefined) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}
