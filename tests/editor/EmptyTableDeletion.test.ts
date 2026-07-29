import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { NodeSelection, TextSelection } from "@tiptap/pm/state";
import { Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { vi } from "vitest";

import { EmptyTableDeletion } from "../../src/editor/extensions";
import { autoNotesTableKit } from "../../src/editor/tableKit";

function tableNode(text?: string) {
  return {
    type: "table",
    content: Array.from({ length: 2 }, (_, rowIndex) => ({
      type: "tableRow",
      content: Array.from({ length: 2 }, (_, columnIndex) => ({
        type: rowIndex === 0 ? "tableHeader" : "tableCell",
        content: [
          rowIndex === 0 && columnIndex === 0 && text
            ? {
                type: "paragraph",
                content: [{ type: "text", text }],
              }
            : { type: "paragraph" },
        ],
      })),
    })),
  };
}

function createEditor(content: object[]) {
  return new Editor({
    extensions: [StarterKit, autoNotesTableKit, EmptyTableDeletion],
    content: {
      type: "doc",
      content,
    },
  });
}

function findTable(
  editor: Editor,
): { node: ProseMirrorNode; pos: number } | null {
  let result: { node: ProseMirrorNode; pos: number } | null = null;

  editor.state.doc.descendants((node, pos) => {
    if (node.type.name !== "table") return true;
    result = { node, pos };
    return false;
  });

  return result;
}

function setSelectionInTrailingParagraph(editor: Editor) {
  const table = findTable(editor);
  if (!table) throw new Error("Expected a table");

  editor.view.dispatch(
    editor.state.tr.setSelection(
      TextSelection.create(
        editor.state.doc,
        table.pos + table.node.nodeSize + 1,
      ),
    ),
  );
}

describe("empty table keyboard deletion", () => {
  it("removes a fully empty table with Backspace from its trailing paragraph", () => {
    const editor = createEditor([tableNode(), { type: "paragraph" }]);
    const update = vi.fn();
    editor.on("update", update);
    setSelectionInTrailingParagraph(editor);

    expect(editor.commands.keyboardShortcut("Backspace")).toBe(true);
    expect(findTable(editor)).toBeNull();
    expect(editor.getJSON().content).toEqual([{ type: "paragraph" }]);
    expect(update).toHaveBeenCalledOnce();

    editor.destroy();
  });

  it("protects a table containing content from Backspace at its boundary", () => {
    const editor = createEditor([tableNode("Keep me"), { type: "paragraph" }]);
    const update = vi.fn();
    editor.on("update", update);
    setSelectionInTrailingParagraph(editor);

    expect(editor.commands.keyboardShortcut("Backspace")).toBe(true);
    expect(findTable(editor)).not.toBeNull();
    expect(editor.getText()).toContain("Keep me");
    expect(update).not.toHaveBeenCalled();

    editor.destroy();
  });

  it("removes a fully empty table when Backspace is pressed inside a cell", () => {
    const editor = createEditor([tableNode(), { type: "paragraph" }]);
    const table = findTable(editor);
    if (!table) throw new Error("Expected a table");
    editor.view.dispatch(
      editor.state.tr.setSelection(
        TextSelection.create(editor.state.doc, table.pos + 3),
      ),
    );

    expect(editor.commands.keyboardShortcut("Backspace")).toBe(true);
    expect(findTable(editor)).toBeNull();
    expect(editor.getJSON().content).toEqual([{ type: "paragraph" }]);

    editor.destroy();
  });

  it("removes a fully empty table with forward Delete from the paragraph before it", () => {
    const editor = createEditor([
      { type: "paragraph" },
      tableNode(),
      { type: "paragraph" },
    ]);
    editor.view.dispatch(
      editor.state.tr.setSelection(TextSelection.create(editor.state.doc, 1)),
    );

    expect(editor.commands.keyboardShortcut("Delete")).toBe(true);
    expect(findTable(editor)).toBeNull();
    expect(editor.getJSON().content).toEqual([
      { type: "paragraph" },
      { type: "paragraph" },
    ]);

    editor.destroy();
  });

  it("does not intercept a selected table, preserving normal selection deletion", () => {
    const editor = createEditor([tableNode(), { type: "paragraph" }]);
    const table = findTable(editor);
    if (!table) throw new Error("Expected a table");
    editor.view.dispatch(
      editor.state.tr.setSelection(
        NodeSelection.create(editor.state.doc, table.pos),
      ),
    );

    expect(editor.commands.keyboardShortcut("Backspace")).toBe(true);
    expect(findTable(editor)).toBeNull();

    editor.destroy();
  });
});
