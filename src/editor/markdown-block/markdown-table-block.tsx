"use client";

import { GripHorizontal, GripVertical } from "@/components/icons";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";

import { projectMarkdownInline } from "@/editor/markdown-block/markdown-inline-projection";
import { SemanticInlineEditor } from "@/editor/markdown-block/semantic-inline-editor";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  markdownTableCellSourceOffset,
  markdownTableCellText,
  markdownTableClearColumn,
  markdownTableClearRow,
  markdownTableDeleteColumn,
  markdownTableDeleteRow,
  markdownTableDuplicateColumn,
  markdownTableDuplicateRow,
  markdownTableInsertColumn,
  markdownTableInsertRow,
  markdownTablePressedCell,
  markdownTableSetColumnAlignment,
  type MarkdownTableAlignment,
  type MarkdownTableCell,
  type MarkdownTableGeometry,
} from "@/editor/markdown-block/markdown-table";

export interface MarkdownTableBlockProps {
  readonly blockId: string;
  readonly source: string;
  readonly geometry: MarkdownTableGeometry;
  /** True only for the Block that is being edited; a nested or printed table is read-only. */
  readonly editable: boolean;
  /**
   * Which way a vertical crossing entered the Block, when one is what activated it.
   *
   * A grid has no linear caret, so the offset the crossing also carries is meaningless here and the
   * direction is all that can be acted on. See the activation effect.
   */
  readonly entry?: -1 | 1;
  readonly onChange?: (blockId: string, nextSource: string) => void;
  /**
   * Keys the grid does not own, handed back to the Block.
   *
   * A cell editor that swallowed everything would cut the table off from every Block-level shortcut
   * the rest of the editor has — Escape to select the Block, undo, the Block menu — and leave the
   * only table in a Page unreachable by keyboard once the caret was inside it.
   */
  readonly onCellKeyDown?: (event: KeyboardEvent<HTMLElement>) => void;
  readonly renderCell: (text: string) => ReactNode;
}

export interface TableCellAddress {
  readonly row: number;
  readonly column: number;
}

/** The active cell, plus where its caret should land when the editor mounts. */
interface ActiveCell extends TableCellAddress {
  /** Offsets refer to the cell's payload source. */
  readonly caret: "start" | "end" | { anchor: number; head: number } | null;
}

/**
 * Offset of a point within an element's rendered text, skipping decoration.
 *
 * A press has to land the caret on the character under it, in a cell as much as in a paragraph.
 * Without this the caret went to the start of whichever cell was pressed, so clicking the end of a
 * word put you before the first letter of it.
 */
function visibleOffsetAtPoint(element: HTMLElement, x: number, y: number): number | null {
  const host = document as Document & {
    caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
    caretRangeFromPoint?: (x: number, y: number) => Range | null;
  };
  const position = host.caretPositionFromPoint?.(x, y);
  const range = position ? null : host.caretRangeFromPoint?.(x, y);
  const node = position ? position.offsetNode : (range?.startContainer ?? null);
  const offset = position ? position.offset : (range?.startOffset ?? 0);
  if (!node || node.nodeType !== Node.TEXT_NODE || !element.contains(node)) return null;
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT, {
    acceptNode: (candidate) =>
      candidate.parentElement?.closest('[aria-hidden="true"]')
        ? NodeFilter.FILTER_REJECT
        : NodeFilter.FILTER_ACCEPT,
  });
  let total = 0;
  for (let current = walker.nextNode(); current; current = walker.nextNode()) {
    if (current === node) return total + offset;
    total += (current.nodeValue ?? "").length;
  }
  return null;
}

/**
 * A pipe table rendered as a grid in both states, with one cell editable at a time.
 *
 * The whole point is that this component sits at the same position in the row's tree whether or not
 * the Block is active, so React keeps one instance and the `<table>` is never unmounted. Activation
 * used to replace the grid with a single textarea holding the raw pipe source: the row lost 23px,
 * every border disappeared, and the alignment row wrapped across two lines. None of those can recur
 * as separate bugs once the element they belonged to stops being torn down.
 *
 * A cell is addressed by row and column, never by offset. Offsets shift for every later cell as soon
 * as one grows by a character, so an offset-addressed "active cell" would drift onto its neighbour
 * mid-word; the geometry is re-derived from the source on each render and the address stays valid.
 */
export function MarkdownTableBlock({
  blockId,
  source,
  geometry,
  editable,
  entry,
  onChange,
  onCellKeyDown,
  renderCell,
}: MarkdownTableBlockProps) {
  const [active, setActive] = useState<ActiveCell | null>(null);
  // The cell a press landed on, recorded before the Block is active.
  //
  // A press activates the Block, but `editable` is still false while it is being handled, so a
  // handler guarded on it records nothing and activation falls back to the first cell: clicking any
  // cell of an unfocused table put the caret in the header. A ref rather than state, because it must
  // survive the render that activation triggers without causing one of its own.
  /**
   * The row and column under the pointer, and the axis whose menu is open.
   *
   * Revealing every handle at once whenever the pointer was anywhere in the table put a dot on every
   * row and every column simultaneously, which is nothing like the reference product: there, the
   * handle belongs to the one row or column you are on, and pressing it outlines that row or column.
   */
  const [hovered, setHovered] = useState<{ row: number; column: number } | null>(null);
  const [openAxis, setOpenAxis] = useState<{ axis: "row" | "column"; index: number } | null>(null);
  const pendingCellRef = useRef<ActiveCell | null>(null);

  // A Block that is active must always own an editing surface: the runtime, the tests and the
  // caret-restore machinery all look for one. Landing on the first cell is the equivalent of a
  // paragraph taking a caret when it is activated with no click position.
  useLayoutEffect(() => {
    if (!editable) {
      setActive(null);
      return;
    }
    if (active !== null) return;
    const pending = pendingCellRef.current;
    pendingCellRef.current = null;
    // An ArrowUp out of the Block below enters at the bottom of the grid, the mirror of the first
    // cell an ArrowDown from above lands on. Landing on the header whichever way the caret arrived
    // is what made the whole grid unreachable from underneath: one press stepped over every body row
    // into row 0, and no further ArrowUp could get back down to them.
    if (entry === -1) {
      setActive({ row: Math.max(geometry.rowCount - 1, 0), column: 0, caret: "end" });
      return;
    }
    setActive(entry === 1 || !pending ? { row: 0, column: 0, caret: null } : pending);
  }, [editable, active, entry, geometry.rowCount]);

  // An address outside the drawn grid is indistinguishable from having no editing surface: the row
  // still reports itself active while nothing holds focus. The effect above cannot catch it, because
  // it returns early whenever there is already an address. Clamped on every render instead, so no
  // route to a stale address — a Tab, a deleted column, a re-parse that narrows the table — can leave
  // the Block without the one editor the contract requires it to have.
  useEffect(() => {
    if (!editable || active === null) return;
    const row = Math.min(active.row, Math.max(geometry.rowCount - 1, 0));
    const column = Math.min(active.column, Math.max(geometry.alignments.length - 1, 0));
    if (row === active.row && column === active.column) return;
    setActive({ row, column, caret: active.caret });
  }, [editable, active, geometry.rowCount, geometry.alignments.length]);

  // The caret directive is one-shot. It is a prop, so leaving it set re-applied it on every render —
  // and a render happens on every keystroke, which pinned the caret to the position the press landed
  // on and made typing come out backwards: "xyz" reached the file as "zyx".
  useEffect(() => {
    if (active === null || active.caret === null) return;
    setActive({ row: active.row, column: active.column, caret: null });
  }, [active]);

  // Focus follows the active cell without any help here: moving cells mounts a different editor at a
  // different position in the tree, and it takes focus itself. The caret it should land on is passed
  // as a selection rather than set imperatively afterwards, so there is no frame where the cell is
  // focused with the caret still at the wrong end.

  const cellAt = (row: number, column: number): MarkdownTableCell | undefined =>
    geometry.cells.find((candidate) => candidate.row === row && candidate.column === column);

  const commit = (next: string | null) => {
    if (next === null || next === source) return;
    onChange?.(blockId, next);
  };

  /**
   * Replace one cell's text, leaving the padding either side of it exactly as the user aligned it.
   */
  const commitCell = (cell: MarkdownTableCell, text: string) => {
    commit(source.slice(0, cell.from) + text + source.slice(cell.to));
  };

  // Apply the same inline and escaped-pipe mapping to both ends of a selection.
  const offsetAt = (cell: MarkdownTableCell, element: HTMLElement, event: PointerEvent) => {
    const visible = visibleOffsetAtPoint(element, event.clientX, event.clientY);
    if (visible === null) return null;
    const text = source.slice(cell.from, cell.to);
    const rendered = markdownTableCellText(text);
    return markdownTableCellSourceOffset(
      text,
      projectMarkdownInline(rendered).visibleOffsetToSource(
        Math.min(visible, rendered.length),
        "forward"
      )
    );
  };

  const pressCell = (
    event: PointerEvent,
    element: HTMLElement,
    address: TableCellAddress,
    cell: MarkdownTableCell | undefined
  ) => {
    // A row with fewer cells than the header still has a `<td>` drawn for every column. The press
    // is answered with the last cell that row really has, so the caret stays in the row that was
    // pressed instead of falling back to the header.
    const pressed = cell ?? markdownTablePressedCell(geometry, address);
    if (!pressed) return;
    // A press already inside an editing surface belongs to that surface: it is how the caret is
    // placed and how a drag-selection starts, and taking it over here would break both.
    if ((event.target as HTMLElement | null)?.closest("[data-native-block-editor]")) return;
    // A `<td>` cannot hold focus, so the browser's default action walks up to the row's `tabindex`
    // and focuses *that* — after this handler has already moved the editor to the pressed cell. The
    // editor would mount, focus itself, and then lose focus to the row in the same gesture, leaving
    // a Block that looks focused with every keystroke going to the document. Placing the caret is
    // this handler's job, so the default focus is not wanted.
    event.preventDefault();
    // Nothing was pressed inside the cell that answered, so the end of its text is where the caret
    // belongs — the press was past the end of the row.
    const at = cell ? offsetAt(cell, element, event) : null;
    const target: ActiveCell = {
      row: pressed.row,
      column: pressed.column,
      caret: at !== null ? { anchor: at, head: at } : cell ? null : "end",
    };
    if (editable) setActive(target);
    else pendingCellRef.current = target;
  };

  const moveTo = (row: number, column: number, caret: "start" | "end") => {
    if (!cellAt(row, column)) return false;
    setActive({ row, column, caret });
    return true;
  };

  /** The next or previous cell in reading order, wrapping across row boundaries. */
  const step = (from: TableCellAddress, direction: -1 | 1): boolean => {
    // Only cells the grid draws. A ragged row — more pipes than the delimiter declares columns, which
    // the parser keeps rather than discarding the user's text — leaves extra cells in `geometry` that
    // no `<tr>` renders, because both map over `alignments`. Tab used to walk into one: the address
    // moved, no editor mounted at it, and focus fell to `<body>` with the row still marked active, so
    // every keystroke after that went nowhere until the table was clicked again.
    const ordered = geometry.cells
      .filter((candidate) => candidate.column < geometry.alignments.length)
      .sort((a, b) => a.row - b.row || a.column - b.column);
    const index = ordered.findIndex(
      (candidate) => candidate.row === from.row && candidate.column === from.column
    );
    const next = ordered[index + direction];
    if (!next) return false;
    return moveTo(next.row, next.column, direction === 1 ? "end" : "end");
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>, address: TableCellAddress) => {
    if (event.key === "Tab") {
      event.preventDefault();
      // Tab out of the last cell appends a row, the way a spreadsheet does, rather than escaping the
      // Block and leaving the user to find the gutter menu.
      if (!step(address, event.shiftKey ? -1 : 1) && !event.shiftKey) {
        const next = markdownTableInsertRow(source, geometry, geometry.rowCount - 1, "below");
        if (next) {
          setActive({ row: geometry.rowCount, column: 0, caret: "end" });
          commit(next);
        }
      }
      return;
    }
    if (event.key === "Enter" && !event.shiftKey) {
      // A pipe row is one line, so a newline cannot go in a cell. Down-one-cell is what a grid does
      // with Enter, and it is the only reading of the key that does not corrupt the table.
      event.preventDefault();
      if (!moveTo(address.row + 1, address.column, "end")) {
        const next = markdownTableInsertRow(source, geometry, geometry.rowCount - 1, "below");
        if (next) {
          setActive({ row: geometry.rowCount, column: address.column, caret: "end" });
          commit(next);
        }
      }
      return;
    }
    // Bare arrows only. A modifier turns these into something else entirely — Cmd+Up is
    // start-of-field, Alt+Up moves the Block — and treating them as cell navigation moved the caret
    // a row up instead, so pressing Cmd+Up in a body cell landed in the header.
    const plainArrow = !event.metaKey && !event.ctrlKey && !event.altKey && !event.shiftKey;
    if (plainArrow && event.key === "ArrowDown" && moveTo(address.row + 1, address.column, "end")) {
      event.preventDefault();
      return;
    }
    if (plainArrow && event.key === "ArrowUp" && moveTo(address.row - 1, address.column, "end")) {
      event.preventDefault();
      return;
    }
    // Everything the grid does not own belongs to the Block.
    onCellKeyDown?.(event);
  };

  /** A ring on every cell of the row or column whose menu is open, drawn with no layout cost. */
  const axisOutline = (row: number, column: number) => {
    if (!openAxis) return "";
    const inAxis = openAxis.axis === "row" ? openAxis.index === row : openAxis.index === column;
    return inAxis ? "ring-2 ring-inset ring-primary/70" : "";
  };

  const handleVisible = (axis: "row" | "column", index: number) => {
    if (openAxis && openAxis.axis === axis && openAxis.index === index) return true;
    if (!hovered) return false;
    return axis === "row" ? hovered.row === index : hovered.column === index;
  };

  /**
   * How a column's cells are to be aligned, as a signal a stylesheet can act on.
   *
   * The utility class on its own does not decide it: `.markdown-page th, .markdown-page td` in
   * editor.css sets `text-align` through an element selector, which outranks a lone class, so a
   * column the delimiter row centres was still drawn left-aligned inside the grid while the preview
   * and the export honoured it. The attribute is written on every cell, header cells included, so
   * the rule that reads it never has to guess which column a `<th>` belongs to.
   */
  const alignment = (column: number): "left" | "center" | "right" => {
    const declared = geometry.alignments[column];
    if (declared === "center") return "center";
    if (declared === "right") return "right";
    return "left";
  };

  const alignmentClass = (column: number) => {
    const value = alignment(column);
    if (value === "center") return "text-center";
    if (value === "right") return "text-right";
    return "text-left";
  };

  const renderBody = (cell: MarkdownTableCell | undefined, address: TableCellAddress) => {
    if (!cell) return null;
    const isActive = editable && active?.row === address.row && active?.column === address.column;
    if (!isActive) return renderCell(markdownTableCellText(source.slice(cell.from, cell.to)));
    return (
      <SemanticInlineEditor
        label="Table cell"
        // The cell's text, without the padding that surrounds it in the source. Holding the padding
        // instead made it visible the instant a cell was clicked: the line gained a leading space and
        // shifted almost six pixels sideways, which is the first thing anyone notices.
        //
        // The reason the padding was there was to keep a typed trailing space from disappearing. That
        // was the wrong trade: a pipe table cannot express trailing whitespace at all — `| a  |` and
        // `| a |` are the same cell to every reader of the format — so there is nothing to preserve,
        // and paying for it with a visible jump on every click was never worth it.
        source={source.slice(cell.from, cell.to)}
        selection={cellSelection(active?.caret ?? null, cell)}
        autoFocus
        className="native-block-editor-surface block w-full whitespace-pre-wrap break-words bg-transparent outline-none"
        onSourceChange={(next) => commitCell(cell, sanitiseCellPayload(next))}
        onKeyDown={(event) => handleKeyDown(event, address)}
        onPasteText={(text, selection) => {
          // A pipe row is one line, so pasted newlines are flattened here rather than left to break
          // the row apart, and a pasted pipe is escaped so it cannot invent a column.
          //
          // Returning `true` is not optional. Without it the editor treats the paste as unhandled and
          // runs its own insert as well, so one ⌘V produced two commits and two undo steps — the
          // first of which appended to the end of the cell regardless of where the caret was, so the
          // undo in between showed a string that had never been on screen.
          const current = source.slice(cell.from, cell.to);
          const from = Math.min(selection.anchor, selection.head);
          const to = Math.max(selection.anchor, selection.head);
          commitCell(cell, sanitiseCellPayload(current.slice(0, from) + text + current.slice(to)));
          return true;
        }}
      />
    );
  };

  const bodyRows = Array.from(
    { length: Math.max(geometry.rowCount - 1, 0) },
    (_, index) => index + 1
  );

  /**
   * The handle for one row, the header included.
   *
   * The header used to be the one row without one — three handles for four rows, while every column
   * got one — so hovering down the left edge of a table the affordance simply vanished at the top,
   * which read as the header being un-hoverable rather than as a deliberate restriction. The two
   * operations a header cannot answer are shown disabled rather than left out, because the source
   * layer already refuses both and says why: there is no way to write a row above the header line,
   * and a table whose first line is the delimiter stops parsing as a table at all.
   */
  const rowHandle = (row: number) => (
    <TableAxisMenu
      enabled={editable}
      axis="row"
      label={`Row ${row + 1} actions`}
      visible={handleVisible("row", row)}
      onOpenChange={(open) => setOpenAxis(open ? { axis: "row", index: row } : null)}
      canInsertBefore={row > 0}
      canDelete={row > 0}
      onInsertBefore={() => commit(markdownTableInsertRow(source, geometry, row, "above"))}
      onInsertAfter={() => commit(markdownTableInsertRow(source, geometry, row, "below"))}
      onDuplicate={() => commit(markdownTableDuplicateRow(source, geometry, row))}
      onClear={() => commit(markdownTableClearRow(source, geometry, row))}
      onDelete={() => commit(markdownTableDeleteRow(source, geometry, row))}
    />
  );

  return (
    // The scroll box bleeds 6px into the left margin and pays it straight back as padding, so the
    // table itself starts on the content rail like every other Block while the row handles — which
    // straddle the table's left border line and so reach 4.5px outside it — stay inside the box that
    // clips. Reserving the room as plain `pl-3` instead put the table 12px right of every paragraph
    // on the Page, which is the one step in an otherwise dead-straight left edge. `pt-3` is left
    // alone: `--controls-lead` for a table in editor.css is measured against it.
    <div className="-ml-1.5 min-h-9 overflow-x-auto py-1 pl-1.5 pt-3">
      <table
        aria-label="Markdown table"
        // No type size of its own: `.markdown-page th, td` sizes every cell at 1rem through an
        // element selector, so a `text-sm` here applied to nothing today and would have silently
        // shrunk anything added to the table that is not a cell.
        className="w-full border-collapse text-left"
        onPointerUp={(event) => {
          // Capture a drag within one preview cell before the row activates on click.
          const pending = pendingCellRef.current;
          if (!pending?.caret || typeof pending.caret !== "object") return;
          const cell = cellAt(pending.row, pending.column);
          const element = (event.target as Element).closest<HTMLElement>("[data-table-cell]");
          if (!cell || element?.dataset.tableCell !== String(cell.from)) return;
          const head = offsetAt(cell, element, event.nativeEvent);
          if (head !== null) pending.caret.head = head;
        }}
        onPointerLeave={() => setHovered(null)}
      >
        <thead>
          <tr>
            {geometry.alignments.map((_, column) => {
              const cell = cellAt(0, column);
              return (
                <th
                  key={`header-${column}`}
                  // Without it a screen reader has a header row it cannot attach to anything: the
                  // cells below announce as an unlabelled grid of text. It costs no text in the
                  // cell, which is the one thing this component cannot add — the caret mapping
                  // counts every character inside a cell.
                  scope="col"
                  data-table-cell={cell ? `${cell.from}` : undefined}
                  data-align={alignment(column)}
                  className={`relative border border-border bg-muted/50 px-2 py-1.5 font-medium ${alignmentClass(column)} ${axisOutline(0, column)}`}
                  onPointerEnter={() => setHovered({ row: 0, column })}
                  onPointerDown={(event) =>
                    pressCell(event.nativeEvent, event.currentTarget, { row: 0, column }, cell)
                  }
                >
                  <TableAxisMenu
                    enabled={editable}
                    axis="column"
                    label={`Column ${column + 1} actions`}
                    visible={handleVisible("column", column)}
                    onOpenChange={(open) =>
                      setOpenAxis(open ? { axis: "column", index: column } : null)
                    }
                    canDelete={geometry.columnCount > 1}
                    alignment={geometry.alignments[column] ?? null}
                    onSetAlignment={(next) =>
                      commit(markdownTableSetColumnAlignment(source, geometry, column, next))
                    }
                    onInsertBefore={() =>
                      commit(markdownTableInsertColumn(source, geometry, column, "left"))
                    }
                    onInsertAfter={() =>
                      commit(markdownTableInsertColumn(source, geometry, column, "right"))
                    }
                    onDuplicate={() =>
                      commit(markdownTableDuplicateColumn(source, geometry, column))
                    }
                    onClear={() => commit(markdownTableClearColumn(source, geometry, column))}
                    onDelete={() => commit(markdownTableDeleteColumn(source, geometry, column))}
                  />
                  {column === 0 ? rowHandle(0) : null}
                  <span className="block">{renderBody(cell, { row: 0, column })}</span>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {bodyRows.map((row) => (
            <tr key={`row-${row}`}>
              {geometry.alignments.map((_, column) => {
                const cell = cellAt(row, column);
                return (
                  <td
                    key={`cell-${row}-${column}`}
                    data-table-cell={cell ? `${cell.from}` : undefined}
                    data-align={alignment(column)}
                    className={`relative border border-border px-2 py-1.5 ${alignmentClass(column)} ${axisOutline(row, column)}`}
                    onPointerEnter={() => setHovered({ row, column })}
                    onPointerDown={(event) =>
                      pressCell(event.nativeEvent, event.currentTarget, { row, column }, cell)
                    }
                  >
                    {column === 0 ? rowHandle(row) : null}
                    <span className="block">{renderBody(cell, { row, column })}</span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * The two characters a pipe-table cell cannot hold literally.
 *
 * An unescaped `|` would end the cell and add a column to that row alone, and a newline would end
 * the row: both turn one keystroke into a structural change nobody asked for. Escaping and flattening
 * keeps what the user typed visible in the cell where they typed it.
 */
/** Where the caret goes when a cell's editor mounts, in the payload's own source offsets. */
function cellSelection(
  caret: ActiveCell["caret"],
  cell: MarkdownTableCell
): { anchor: number; head: number } | undefined {
  const length = cell.to - cell.from;
  if (caret === "end") return { anchor: length, head: length };
  if (caret === "start") return { anchor: 0, head: 0 };
  return caret ?? undefined;
}

function sanitiseCellPayload(value: string): string {
  // Each pipe is judged on its own. The previous pattern matched the character *before* a pipe and so
  // consumed it, which meant a run escaped only every other one: `a || b` came back `a \\|| b`, and
  // that surviving pipe ended the cell and gave the row a column the delimiter never declared.
  return value.replace(/\r\n|\n|\r/g, " ").replace(/(?<!\\)\|/g, "\\|");
}

/**
 * Half of the 1px border `border-collapse` paints straddling a cell's own edge.
 *
 * A handle is positioned against the cell's padding box, because that is the containing block for an
 * absolute child of the cell, and the padding box starts half a border inside the cell's rect.
 * Backing that out puts the handle's centre on the border *line* — the table's top edge for a column
 * handle, its left edge for a row handle — which is where both already straddled and where they
 * should stay.
 */
const CELL_BORDER_HALF = 0.5;

/**
 * The handle and menu for one row or column, centred on the row or column it controls.
 *
 * It lives inside the cell's own padding rather than in a reserved gutter: the grid scrolls
 * horizontally, so anything positioned outside it would be clipped, and reserving space would shift
 * the table relative to the body text around it.
 *
 * The one rule is that the handle's centre sits on the cell's border box: mid-column on the table's
 * top border for a column handle, mid-row on the table's left border for a row handle. That has to be
 * expressed on a wrapper this component owns, because the handle cannot be positioned against the
 * cell itself — `DropdownMenu` puts a `relative inline-block` div of its own around the trigger, and
 * an absolutely positioned trigger resolves against *that*. The div is empty when its only child is
 * out of flow, so it collapses to zero width at whatever static position the cell's `text-align`
 * happened to put it: a column handle landed on the left edge of a left-aligned column, the right
 * edge of a right-aligned one and the middle of a centred one — 66px to 338px from the column it
 * names — and a row handle sat on the first line's baseline, 6px below its row's centre. The
 * positioning therefore belongs outside that div, and the trigger inside it is left in flow.
 */
function TableAxisMenu({
  enabled,
  visible,
  onOpenChange,
  axis,
  label,
  canDelete,
  alignment,
  onSetAlignment,
  canInsertBefore = true,
  onInsertBefore,
  onInsertAfter,
  onDuplicate,
  onClear,
  onDelete,
}: {
  /**
   * Whether the handle can be used. It is always *mounted*: rendering it only while the Block is
   * active changed the gutter row's height on activation, which is the grow-on-focus this component
   * exists to prevent. The same tree in both states is the only way to be sure.
   */
  enabled: boolean;
  /** Whether this row's or column's handle is the one the pointer is on. */
  visible: boolean;
  onOpenChange: (open: boolean) => void;
  axis: "row" | "column";
  label: string;
  canDelete: boolean;
  /**
   * Only a column has an alignment. Passing nothing leaves the group out entirely rather than showing
   * a disabled one on a row, where the idea does not apply.
   */
  alignment?: MarkdownTableAlignment;
  onSetAlignment?: (next: MarkdownTableAlignment) => void;
  /** A pipe table's first line is its header, so nothing can go above it. */
  canInsertBefore?: boolean;
  onInsertBefore: () => void;
  onInsertAfter: () => void;
  onDuplicate: () => void;
  onClear: () => void;
  onDelete: () => void;
}) {
  /** A tick column, reserved on every item, so one menu shows one column of labels. */
  const tick = (checked: boolean) =>
    onSetAlignment ? (
      <span className="w-4 shrink-0 text-muted-foreground" aria-hidden="true">
        {checked ? "✓" : ""}
      </span>
    ) : null;

  return (
    <span
      // Not cell content, though it is a `span` directly inside a cell.
      //
      // `.markdown-page th > span` in editor.css gives a cell's content `min-height: 1lh` so an
      // empty row keeps a line of height, and it matched this wrapper too: measured in the packaged
      // app at the Page's 28px line-height, the wrapper was 28px tall and `translate(-50%, -50%)`
      // therefore centred *that* on the cell's border rather than the 9px pill. The column pill
      // drew at y 128.5-137.5 against a header cell whose top edge is 142.5 — the whole pill 5px
      // clear of the table, with a strip under it belonging to neither. Travelling up to it, the
      // pointer crossed that strip, left the `<table>`, and `onPointerLeave` cleared `hovered`: the
      // pill went `opacity: 0; pointer-events: none` before the pointer arrived. Only a jump landing
      // straight on it ever connected, which is why the report is that it vanishes on the way rather
      // than that it never works. The attribute is what the stylesheet excludes on.
      data-axis-anchor
      className="pointer-events-none absolute flex"
      // Inline rather than utility classes, and measured rather than derived. The offsets have to be
      // exact for the pill to sit on the table's own border line instead of over the cell's first
      // characters, and a class assembled at runtime can silently fail to generate and drop it back
      // into the text — which is the whole complaint. `translate(-50%, -50%)` centres the wrapper on
      // the point rather than hanging it off one corner, so the pill tracks its row or column at any
      // width.
      style={
        axis === "row"
          ? { top: "50%", left: -CELL_BORDER_HALF, transform: "translate(-50%, -50%)" }
          : { left: "50%", top: -CELL_BORDER_HALF, transform: "translate(-50%, -50%)" }
      }
    >
      <DropdownMenu onOpenChange={onOpenChange}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={label}
            title={label}
            disabled={!enabled}
            tabIndex={enabled ? 0 : -1}
            data-axis-handle
            // Hidden rather than shown-but-inert while the Block is inactive. Every other affordance
            // in the editor is live the moment it is visible, and a pill that appeared under the
            // pointer and then answered a press with nothing at all — no menu, no selection, not even
            // focus — read as the app being broken rather than as the Block being unfocused.
            // `editor-control` is the editor's one table of interaction states (editor.css): hover
            // and pressed tints at 20ms and the app's focus ring, which this handle answered a
            // pointer with none of — idle, hover and pressed measured byte-identical on every paint
            // property, so the only feedback a press gave was the menu opening.
            //
            // `pointer-events` follows visibility, which is the contract the gutter's own rule
            // states. All seven handles were `pointer-events: auto` at `opacity: 0`, so
            // `elementFromPoint` over any cell in the header row or the first column returned an
            // invisible handle rather than the cell: a press there opened a menu for a control the
            // user could not see. Keyboard focus keeps them live, since `focus-visible` shows them.
            className={`editor-control flex items-center justify-center rounded-[3px] text-white focus-visible:pointer-events-auto focus-visible:opacity-100 ${
              visible && enabled
                ? "pointer-events-auto opacity-100"
                : "pointer-events-none opacity-0"
            }`}
            // The blue is the one the Block selection fill uses, which is the reference product's
            // measured accent; `bg-primary` is near-black in this theme and read as a smudge.
            //
            // The opacity on a disabled handle is inline because the class above does not win.
            // `.editor-control:disabled { opacity: .5 }` in editor.css is the editor's one dimming
            // rule for controls that are present but unusable, and at (0,2,0) it outranks
            // `.opacity-0`: measured on the packaged app, all six handles of an *inactive* table
            // computed `opacity: 0.5` with no pointer anywhere near it, so every table on a Page
            // carried a permanent half-strength blue pill on each of its rows and columns. That is
            // the shown-but-inert state this control's whole rule was written to avoid, arrived at
            // through the cascade rather than through the class. Only the `!enabled` arm is forced,
            // because that is the one where the handle can never be reached — `tabIndex` is -1 —
            // so nothing above it, `focus-visible` included, has anything left to reveal.
            style={{
              ...(axis === "row" ? { width: 9, height: 22 } : { width: 22, height: 9 }),
              backgroundColor: "rgb(35, 131, 226)",
              ...(enabled ? null : { opacity: 0 }),
            }}
            onPointerDown={(event) => event.stopPropagation()}
          >
            {/* No text inside: a visually hidden label here would be real text inside the cell, and
                the caret mapping counts it — every press in that column then lands several characters
                off. The accessible name is on the button itself. */}
            {axis === "row" ? (
              <GripVertical className="h-3 w-3" aria-hidden="true" />
            ) : (
              <GripHorizontal className="h-3 w-3" aria-hidden="true" />
            )}
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          aria-label={label}
          className="w-48 rounded-xl border-border/80 bg-popover/95 p-1.5 shadow-xl backdrop-blur-xl"
        >
          <DropdownMenuItem
            className="h-8 rounded-lg px-2.5"
            disabled={!canInsertBefore}
            onClick={onInsertBefore}
          >
            {tick(false)}
            {axis === "row" ? "Insert above" : "Insert left"}
          </DropdownMenuItem>
          <DropdownMenuItem className="h-8 rounded-lg px-2.5" onClick={onInsertAfter}>
            {tick(false)}
            {axis === "row" ? "Insert below" : "Insert right"}
          </DropdownMenuItem>
          {onSetAlignment ? (
            <>
              <DropdownMenuSeparator />
              {/* The grid has always honoured `:--`, `:-:` and `--:`; nothing could write one, so the
                  only way to align a column was to edit the file somewhere else. The current one is
                  ticked rather than hidden, so the menu says what the column already is. The tick's
                  column is reserved on every item above and below, because reserving it only here
                  stepped four labels 16px right of the other five and read as two menus glued
                  together. */}
              {(
                [
                  ["left", "Align left"],
                  ["center", "Align centre"],
                  ["right", "Align right"],
                  [null, "Default alignment"],
                ] as [MarkdownTableAlignment, string][]
              ).map(([value, text]) => (
                <DropdownMenuItem
                  key={text}
                  className="h-8 rounded-lg px-2.5"
                  onClick={() => onSetAlignment(value)}
                >
                  {tick(alignment === value)}
                  {text}
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
            </>
          ) : null}
          <DropdownMenuItem className="h-8 rounded-lg px-2.5" onClick={onDuplicate}>
            {tick(false)}
            Duplicate
          </DropdownMenuItem>
          <DropdownMenuItem className="h-8 rounded-lg px-2.5" onClick={onClear}>
            {tick(false)}
            Clear contents
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            className="h-8 rounded-lg px-2.5"
            disabled={!canDelete}
            onClick={onDelete}
          >
            {tick(false)}
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </span>
  );
}
