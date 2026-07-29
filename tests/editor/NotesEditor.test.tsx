import { act, render, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { createRef } from "react";
import { vi } from "vitest";

import {
  NotesEditor,
  createEmptyEditorDocument,
  type NotesEditorHandle,
} from "../../src/editor";

const emptyRect = new DOMRect(0, 0, 0, 0);
const emptyRectList = Object.assign([emptyRect], {
  item: (index: number) => (index === 0 ? emptyRect : null),
}) as unknown as DOMRectList;

beforeAll(() => {
  Object.defineProperty(document, "elementFromPoint", {
    configurable: true,
    value: () => null,
  });
  Object.defineProperty(Range.prototype, "getBoundingClientRect", {
    configurable: true,
    value: () => emptyRect,
  });
  Object.defineProperty(Range.prototype, "getClientRects", {
    configurable: true,
    value: () => emptyRectList,
  });
});

describe("NotesEditor", () => {
  it("exposes an accessible editor and a synchronous snapshot handle", async () => {
    const onDocumentChange = vi.fn();
    const handleRef = createRef<NotesEditorHandle>();

    render(
      <NotesEditor
        ref={handleRef}
        documentKey="note-1"
        document={createEmptyEditorDocument()}
        onDocumentChange={onDocumentChange}
      />,
    );

    const editor = screen.getByRole("textbox", { name: "Note content" });
    await userEvent.click(editor);
    await userEvent.keyboard("Hello AutoNotes");

    await waitFor(() => {
      expect(onDocumentChange).toHaveBeenCalled();
    });

    expect(handleRef.current?.getSnapshot()).toMatchObject({
      plainText: "Hello AutoNotes",
      wordCount: 2,
    });
  });

  it("applies a changed external document without emitting a local update", () => {
    const onDocumentChange = vi.fn();
    const { rerender } = render(
      <NotesEditor
        documentKey="note-1"
        document={createEmptyEditorDocument()}
        onDocumentChange={onDocumentChange}
      />,
    );

    rerender(
      <NotesEditor
        documentKey="note-1"
        document={{
          type: "doc",
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "Remote document" }],
            },
          ],
        }}
        onDocumentChange={onDocumentChange}
      />,
    );

    expect(
      screen.getByRole("textbox", { name: "Note content" }),
    ).toHaveTextContent("Remote document");
    expect(onDocumentChange).not.toHaveBeenCalled();
  });

  it("opens the click-operated block menu and applies a command", async () => {
    const onDocumentChange = vi.fn();

    render(
      <NotesEditor
        documentKey="note-1"
        document={createEmptyEditorDocument()}
        onDocumentChange={onDocumentChange}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: "Block" }));
    const menu = screen.getByRole("listbox", { name: "Insert a block" });
    expect(menu).toBeInTheDocument();

    await userEvent.click(screen.getByRole("option", { name: /^Heading 1/u }));

    expect(
      screen.getByRole("textbox", { name: "Note content" }).querySelector("h1"),
    ).not.toBeNull();
    expect(onDocumentChange).toHaveBeenCalled();
  });

  it("supports read-only rendering without edit controls", () => {
    render(
      <NotesEditor
        documentKey="preview"
        document={createEmptyEditorDocument()}
        editable={false}
        onDocumentChange={vi.fn()}
      />,
    );

    expect(
      screen.queryByRole("toolbar", { name: "Editor" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("textbox", { name: "Note content" }),
    ).toHaveAttribute("contenteditable", "false");
  });

  it("renders task items with an accessible input and a custom visual control", () => {
    render(
      <NotesEditor
        documentKey="tasks"
        document={{
          type: "doc",
          content: [
            {
              type: "taskList",
              content: [
                {
                  type: "taskItem",
                  attrs: { checked: true },
                  content: [
                    {
                      type: "paragraph",
                      content: [{ type: "text", text: "Smooth checkbox" }],
                    },
                  ],
                },
              ],
            },
          ],
        }}
        onDocumentChange={vi.fn()}
      />,
    );

    const checkbox = screen.getByRole("checkbox", {
      name: "Task item checkbox for Smooth checkbox",
    });
    expect(checkbox).toBeChecked();
    expect(checkbox.nextElementSibling?.tagName).toBe("SPAN");
    expect(checkbox.closest("li")).toHaveAttribute("data-checked", "true");
  });

  it("shows table edge rails and expands the active table from the canvas", async () => {
    const onDocumentChange = vi.fn();
    const handleRef = createRef<NotesEditorHandle>();

    render(
      <NotesEditor
        ref={handleRef}
        documentKey="table"
        document={{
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
        }}
        onDocumentChange={onDocumentChange}
      />,
    );

    const editor = screen.getByRole("textbox", { name: "Note content" });
    const firstCell = editor.querySelector("th");
    expect(firstCell).not.toBeNull();
    await userEvent.click(firstCell!);

    const rowRail = await screen.findByRole("button", {
      name: /resize rows/i,
    });
    expect(
      screen.getByRole("button", { name: /resize columns/i }),
    ).toBeInTheDocument();

    await userEvent.click(rowRail);

    await waitFor(() => {
      const table = handleRef.current
        ?.getSnapshot()
        .document.content?.find((node) => node.type === "table");
      expect(table?.content).toHaveLength(4);
    });
    expect(onDocumentChange).toHaveBeenCalledOnce();
  });

  it("keeps an editable paragraph after a final table", async () => {
    const handleRef = createRef<NotesEditorHandle>();

    render(
      <NotesEditor
        ref={handleRef}
        documentKey="table-with-trailing-text"
        document={createEmptyEditorDocument()}
        onDocumentChange={vi.fn()}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: "Block" }));
    await userEvent.click(screen.getByRole("option", { name: /^Table/u }));

    const editor = screen.getByRole("textbox", { name: "Note content" });
    const trailingParagraph = editor.querySelector(
      ".tableWrapper + p:last-child",
    );
    expect(trailingParagraph).not.toBeNull();

    await act(async () => {
      handleRef.current?.focus("end");
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => resolve());
      });
    });
    await userEvent.keyboard("Text after the table");

    await waitFor(() => {
      const content = handleRef.current?.getSnapshot().document.content;
      expect(content?.at(-1)).toMatchObject({
        type: "paragraph",
        content: [{ type: "text", text: "Text after the table" }],
      });
    });
  });

  it("safely ignores a queued focus call after a document switch", () => {
    let firstHandle: NotesEditorHandle | null = null;
    const { rerender } = render(
      <NotesEditor
        key="note-1"
        documentKey="note-1"
        document={createEmptyEditorDocument()}
        onDocumentChange={vi.fn()}
        onReady={(handle) => {
          if (handle) firstHandle = handle;
        }}
      />,
    );

    expect(firstHandle).not.toBeNull();

    rerender(
      <NotesEditor
        key="private-draft"
        documentKey="private-draft"
        document={createEmptyEditorDocument()}
        onDocumentChange={vi.fn()}
      />,
    );

    expect(() => firstHandle?.focus("start")).not.toThrow();
    expect(
      screen.getByRole("textbox", { name: "Note content" }),
    ).toBeInTheDocument();
  });
});
