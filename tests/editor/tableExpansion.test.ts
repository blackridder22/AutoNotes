import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { TextSelection } from "@tiptap/pm/state";
import { TableMap } from "@tiptap/pm/tables";
import { Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { vi } from "vitest";

import {
  expandTableAtEdge,
  getSelectedTablePosition,
  getTableEdgeResizeLimits,
  resizeTableAtEdge,
} from "../../src/editor/tableExpansion";
import { autoNotesTableKit } from "../../src/editor/tableKit";

function createTableEditor(
  rows = 3,
  columns = 3,
  filledCells: ReadonlySet<string> = new Set(["0:0"]),
) {
  return new Editor({
    extensions: [StarterKit, autoNotesTableKit],
    content: {
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "Before" }] },
        {
          type: "table",
          content: Array.from({ length: rows }, (_, rowIndex) => ({
            type: "tableRow",
            content: Array.from({ length: columns }, (_, columnIndex) => ({
              type: rowIndex === 0 ? "tableHeader" : "tableCell",
              content: [
                filledCells.has(`${rowIndex}:${columnIndex}`)
                  ? {
                      type: "paragraph",
                      content: [{ type: "text", text: "Value" }],
                    }
                  : { type: "paragraph" },
              ],
            })),
          })),
        },
      ],
    },
  });
}

function getTable(editor: Editor) {
  let result: { node: ProseMirrorNode; pos: number } | undefined;

  editor.state.doc.descendants((node, pos) => {
    if (node.type.name !== "table") return true;
    result = { node, pos };
    return false;
  });

  if (!result) throw new Error("Expected a table");
  return result;
}

function getDimensions(editor: Editor) {
  return TableMap.get(getTable(editor).node);
}

describe("table edge resizing", () => {
  it("adds multiple rows in one update and one undo step", () => {
    const editor = createTableEditor();
    const update = vi.fn();
    editor.on("update", update);

    expect(expandTableAtEdge(editor, getTable(editor).pos, "row", 3)).toBe(
      true,
    );
    expect(getDimensions(editor).height).toBe(6);
    expect(update).toHaveBeenCalledOnce();

    expect(editor.commands.undo()).toBe(true);
    expect(getDimensions(editor).height).toBe(3);

    editor.destroy();
  });

  it("appends columns at the outer edge rather than beside the selection", () => {
    const editor = createTableEditor();
    const { node, pos } = getTable(editor);
    const firstCell = pos + 1 + TableMap.get(node).map[0]! + 2;
    editor.view.dispatch(
      editor.state.tr.setSelection(
        TextSelection.create(editor.state.doc, firstCell),
      ),
    );

    expect(getSelectedTablePosition(editor)).toBe(pos);
    expect(expandTableAtEdge(editor, pos, "column", 2)).toBe(true);
    expect(getDimensions(editor).width).toBe(5);

    editor.destroy();
  });

  it("shrinks only structurally empty trailing rows and columns", () => {
    const editor = createTableEditor();
    const tablePos = getTable(editor).pos;

    expect(getTableEdgeResizeLimits(editor, tablePos)).toEqual({
      columns: 2,
      rows: 2,
    });
    expect(resizeTableAtEdge(editor, tablePos, "row", -20)).toBe(true);
    expect(getDimensions(editor).height).toBe(1);
    expect(resizeTableAtEdge(editor, tablePos, "column", -20)).toBe(true);
    expect(getDimensions(editor).width).toBe(1);

    editor.destroy();
  });

  it("refuses to remove a trailing dimension that contains content", () => {
    const editor = createTableEditor(3, 3, new Set(["0:0", "2:1", "1:2"]));
    const tablePos = getTable(editor).pos;

    expect(getTableEdgeResizeLimits(editor, tablePos)).toEqual({
      columns: 0,
      rows: 0,
    });
    expect(resizeTableAtEdge(editor, tablePos, "row", -1)).toBe(false);
    expect(resizeTableAtEdge(editor, tablePos, "column", -1)).toBe(false);
    expect(getDimensions(editor)).toMatchObject({ height: 3, width: 3 });

    editor.destroy();
  });

  it("ignores a stale table position without changing the document", () => {
    const editor = createTableEditor();
    const update = vi.fn();
    editor.on("update", update);

    expect(expandTableAtEdge(editor, 0, "row", 2)).toBe(false);
    expect(update).not.toHaveBeenCalled();
    expect(getDimensions(editor)).toMatchObject({ height: 3, width: 3 });

    editor.destroy();
  });
});
