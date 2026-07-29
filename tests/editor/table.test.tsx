import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";

import { TableControls } from "../../src/editor/TableControls";
import { SLASH_COMMANDS } from "../../src/editor/slashCommands";
import { autoNotesTableKit } from "../../src/editor/tableKit";

interface TestJsonNode {
  type?: string;
  content?: TestJsonNode[];
}

function createTableEditor() {
  return new Editor({
    extensions: [StarterKit, autoNotesTableKit],
    content: {
      type: "doc",
      content: [
        {
          type: "table",
          content: Array.from({ length: 3 }, (_, rowIndex) => ({
            type: "tableRow",
            content: Array.from({ length: 3 }, () => ({
              type: rowIndex === 0 ? "tableHeader" : "tableCell",
              content: [{ type: "paragraph" }],
            })),
          })),
        },
      ],
    },
  });
}

function getTable(editor: Editor) {
  const document = editor.getJSON() as unknown as TestJsonNode;
  return document.content?.find((node) => node.type === "table");
}

describe("AutoNotes tables", () => {
  it("configures a resizable table with a practical minimum column width", () => {
    expect(autoNotesTableKit.options.table).toMatchObject({
      resizable: true,
      cellMinWidth: 72,
      lastColumnResizable: true,
    });
  });

  it("inserts a 3 by 3 table with a header row from the slash command", () => {
    const editor = new Editor({
      extensions: [StarterKit, autoNotesTableKit],
    });
    const tableCommand = SLASH_COMMANDS.find(
      (command) => command.id === "table",
    );

    expect(tableCommand).toBeDefined();
    tableCommand?.run(editor, { from: 1, to: 1 });

    const table = getTable(editor);
    expect(table?.content).toHaveLength(3);
    expect(table?.content?.[0]?.content).toHaveLength(3);
    expect(table?.content?.[0]?.content?.[0]?.type).toBe("tableHeader");

    editor.destroy();
  });

  it("offers keyboard-accessible row, column, and table actions in a table", async () => {
    const editor = createTableEditor();
    const user = userEvent.setup();

    render(<TableControls editor={editor} />);

    expect(
      screen.getByRole("group", { name: "Table actions" }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Add row" }));
    expect(getTable(editor)?.content).toHaveLength(4);

    await user.click(screen.getByRole("button", { name: "Add column" }));
    expect(getTable(editor)?.content?.[0]?.content).toHaveLength(4);

    await user.click(screen.getByRole("button", { name: "Delete row" }));
    expect(getTable(editor)?.content).toHaveLength(3);

    await user.click(screen.getByRole("button", { name: "Delete column" }));
    expect(getTable(editor)?.content?.[0]?.content).toHaveLength(3);

    await user.click(screen.getByRole("button", { name: "Delete table" }));
    expect(getTable(editor)).toBeUndefined();

    editor.destroy();
  });

  it("keeps table actions out of the toolbar outside a table", () => {
    const editor = new Editor({
      extensions: [StarterKit, autoNotesTableKit],
      content: "<p>Plain text</p>",
    });

    render(<TableControls editor={editor} />);

    expect(
      screen.queryByRole("group", { name: "Table actions" }),
    ).not.toBeInTheDocument();

    editor.destroy();
  });
});
