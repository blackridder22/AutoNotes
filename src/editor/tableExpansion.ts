import type { Editor } from "@tiptap/react";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import {
  addColumn,
  addRow,
  removeColumn,
  removeRow,
  TableMap,
  type TableRect,
} from "@tiptap/pm/tables";

export type TableExpansionAxis = "row" | "column";

export const MAX_TABLE_EXPANSION_PER_GESTURE = 20;

export interface TableEdgeResizeLimits {
  columns: number;
  rows: number;
}

function isTableNode(
  node: ProseMirrorNode | null | undefined,
): node is ProseMirrorNode {
  return node?.type.name === "table" || node?.type.spec.tableRole === "table";
}

function getTableRect(table: ProseMirrorNode, tablePos: number): TableRect {
  const map = TableMap.get(table);

  return {
    bottom: map.height,
    left: 0,
    map,
    right: map.width,
    table,
    tableStart: tablePos + 1,
    top: 0,
  };
}

function isSimpleCell(cell: ProseMirrorNode) {
  return cell.attrs.colspan === 1 && cell.attrs.rowspan === 1;
}

export function isEmptyTableCell(cell: ProseMirrorNode) {
  const onlyChild = cell.firstChild;
  return (
    cell.childCount === 1 &&
    onlyChild?.type.name === "paragraph" &&
    onlyChild.content.size === 0
  );
}

export function isTableStructurallyEmpty(table: ProseMirrorNode) {
  if (!isTableNode(table)) return false;

  let hasCell = false;
  let isEmpty = true;

  table.descendants((node) => {
    if (node.type.name !== "tableCell" && node.type.name !== "tableHeader") {
      return isEmpty;
    }

    hasCell = true;
    if (!isEmptyTableCell(node)) {
      isEmpty = false;
    }

    return false;
  });

  return hasCell && isEmpty;
}

function getTrailingEmptyRowCount(table: ProseMirrorNode) {
  let removableRows = 0;

  for (let rowIndex = table.childCount - 1; rowIndex > 0; rowIndex -= 1) {
    const row = table.child(rowIndex);
    let rowIsEmpty = true;

    row.forEach((cell) => {
      if (!isSimpleCell(cell) || !isEmptyTableCell(cell)) rowIsEmpty = false;
    });

    if (!rowIsEmpty) break;
    removableRows += 1;
  }

  return removableRows;
}

function getTrailingEmptyColumnCount(table: ProseMirrorNode) {
  const firstRow = table.firstChild;
  if (!firstRow) return 0;

  let removableColumns = 0;

  for (
    let columnIndex = firstRow.childCount - 1;
    columnIndex > 0;
    columnIndex -= 1
  ) {
    let columnIsEmpty = true;

    table.forEach((row) => {
      const cell = row.maybeChild(columnIndex);
      if (!cell || !isSimpleCell(cell) || !isEmptyTableCell(cell)) {
        columnIsEmpty = false;
      }
    });

    if (!columnIsEmpty) break;
    removableColumns += 1;
  }

  return removableColumns;
}

export function getSelectedTablePosition(editor: Editor): number | null {
  const { $from } = editor.state.selection;

  for (let depth = $from.depth; depth > 0; depth -= 1) {
    if (isTableNode($from.node(depth))) {
      return $from.before(depth);
    }
  }

  return null;
}

export function getTableEdgeResizeLimits(
  editor: Editor,
  tablePos: number,
): TableEdgeResizeLimits {
  const table = editor.state.doc.nodeAt(tablePos);
  if (!isTableNode(table)) return { columns: 0, rows: 0 };

  return {
    columns: getTrailingEmptyColumnCount(table),
    rows: getTrailingEmptyRowCount(table),
  };
}

/**
 * Resizes rows or columns at the outer table edge in one transaction.
 *
 * A drag therefore produces one editor update, one autosave snapshot, and one
 * undo step regardless of how many cells are changed. Negative deltas remove
 * only trailing dimensions whose cells are structurally empty.
 */
export function resizeTableAtEdge(
  editor: Editor,
  tablePos: number,
  axis: TableExpansionAxis,
  requestedDelta: number,
): boolean {
  const delta = Math.sign(requestedDelta);
  const requestedCount = Math.abs(Math.floor(requestedDelta));
  const resizeLimits = getTableEdgeResizeLimits(editor, tablePos);
  const maximumRemoval =
    axis === "row" ? resizeLimits.rows : resizeLimits.columns;
  const count = Math.min(
    MAX_TABLE_EXPANSION_PER_GESTURE,
    delta < 0 ? maximumRemoval : requestedCount,
  );

  if (
    delta === 0 ||
    count === 0 ||
    !isTableNode(editor.state.doc.nodeAt(tablePos))
  ) {
    return false;
  }

  const originalTable = editor.state.doc.nodeAt(tablePos);
  if (!isTableNode(originalTable)) return false;

  const transaction = editor.state.tr;
  const originalRect = getTableRect(originalTable, tablePos);
  for (let index = 0; index < count; index += 1) {
    if (axis === "row" && delta > 0) {
      addRow(transaction, originalRect, originalRect.map.height);
    } else if (axis === "column" && delta > 0) {
      addColumn(transaction, originalRect, originalRect.map.width);
    } else {
      const currentTable = transaction.doc.nodeAt(tablePos);
      if (!isTableNode(currentTable)) return false;

      const currentRect = getTableRect(currentTable, tablePos);
      if (axis === "row") {
        removeRow(transaction, currentRect, currentRect.map.height - 1);
      } else {
        removeColumn(transaction, currentRect, currentRect.map.width - 1);
      }
    }
  }

  if (!transaction.docChanged) return false;

  editor.view.dispatch(transaction.scrollIntoView());
  return true;
}

export function expandTableAtEdge(
  editor: Editor,
  tablePos: number,
  axis: TableExpansionAxis,
  count: number,
) {
  return resizeTableAtEdge(editor, tablePos, axis, Math.max(0, count));
}
