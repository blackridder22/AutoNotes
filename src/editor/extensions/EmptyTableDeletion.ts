import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { Selection } from "@tiptap/pm/state";
import { Extension, type Editor } from "@tiptap/react";

import { isTableStructurallyEmpty } from "../tableExpansion";

interface LocatedTable {
  node: ProseMirrorNode;
  pos: number;
}

type DeleteDirection = "backward" | "forward";

function tableAroundSelection(editor: Editor): LocatedTable | null {
  const { $from } = editor.state.selection;

  for (let depth = $from.depth; depth > 0; depth -= 1) {
    const node = $from.node(depth);
    if (node.type.name === "table" || node.type.spec.tableRole === "table") {
      return {
        node,
        pos: $from.before(depth),
      };
    }
  }

  return null;
}

function adjacentTable(
  editor: Editor,
  direction: DeleteDirection,
): LocatedTable | null {
  const { $from } = editor.state.selection;
  const paragraph = $from.parent;

  if (
    $from.depth !== 1 ||
    paragraph.type.name !== "paragraph" ||
    paragraph.content.size !== 0
  ) {
    return null;
  }

  if (direction === "backward" && $from.parentOffset === 0) {
    const boundary = $from.before(1);
    const node = editor.state.doc.resolve(boundary).nodeBefore;

    if (node?.type.name === "table" || node?.type.spec.tableRole === "table") {
      return {
        node,
        pos: boundary - node.nodeSize,
      };
    }
  }

  if (
    direction === "forward" &&
    $from.parentOffset === paragraph.content.size
  ) {
    const boundary = $from.after(1);
    const node = editor.state.doc.resolve(boundary).nodeAfter;

    if (node?.type.name === "table" || node?.type.spec.tableRole === "table") {
      return {
        node,
        pos: boundary,
      };
    }
  }

  return null;
}

function removeTable(editor: Editor, table: LocatedTable) {
  const transaction = editor.state.tr.delete(
    table.pos,
    table.pos + table.node.nodeSize,
  );
  const selectionPosition = Math.min(table.pos, transaction.doc.content.size);

  transaction.setSelection(
    Selection.near(transaction.doc.resolve(selectionPosition)),
  );
  editor.view.dispatch(transaction.scrollIntoView());
}

function handleEmptyTableDeletion(editor: Editor, direction: DeleteDirection) {
  if (!editor.state.selection.empty) return false;

  const selectedTable = tableAroundSelection(editor);
  if (selectedTable) {
    if (!isTableStructurallyEmpty(selectedTable.node)) return false;

    removeTable(editor, selectedTable);
    return true;
  }

  const table = adjacentTable(editor, direction);
  if (!table) return false;

  if (isTableStructurallyEmpty(table.node)) {
    removeTable(editor, table);
  }

  // Protect a non-empty adjacent table from the default join/delete behavior.
  // Its explicit Delete table action remains available in the toolbar.
  return true;
}

export const EmptyTableDeletion = Extension.create({
  name: "autoNotesEmptyTableDeletion",
  priority: 1_000,

  addKeyboardShortcuts() {
    return {
      Backspace: () => handleEmptyTableDeletion(this.editor, "backward"),
      Delete: () => handleEmptyTableDeletion(this.editor, "forward"),
    };
  },
});
