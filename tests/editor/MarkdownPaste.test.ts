import TaskItem from "@tiptap/extension-task-item";
import TaskList from "@tiptap/extension-task-list";
import StarterKit from "@tiptap/starter-kit";
import { Editor } from "@tiptap/react";

import {
  FrontmatterWithNodeView,
  looksLikeMarkdown,
  MarkdownPaste,
} from "../../src/editor/extensions";
import { autoNotesMarkdown } from "../../src/editor/markdownCodec";
import { autoNotesTableKit } from "../../src/editor/tableKit";

function clipboardEvent(plainText: string, html = ""): ClipboardEvent {
  const event = new Event("paste", {
    bubbles: true,
    cancelable: true,
  }) as ClipboardEvent;

  Object.defineProperty(event, "clipboardData", {
    configurable: true,
    value: {
      getData: (type: string) => {
        if (type === "text/plain") return plainText;
        if (type === "text/html") return html;
        return "";
      },
      types: html ? ["text/plain", "text/html"] : ["text/plain"],
    },
  });

  return event;
}

function createMarkdownEditor(): Editor {
  const element = document.createElement("div");
  document.body.append(element);
  const editor = new Editor({
    element,
    extensions: [
      StarterKit,
      TaskList,
      TaskItem.configure({ nested: true }),
      autoNotesTableKit,
      FrontmatterWithNodeView,
      autoNotesMarkdown,
      MarkdownPaste,
    ],
    content: { type: "doc", content: [{ type: "paragraph" }] },
  });
  editor.on("destroy", () => {
    element.remove();
  });
  return editor;
}

function runPasteHandler(editor: Editor, event: ClipboardEvent): boolean {
  return (
    editor.view.someProp("handlePaste", (handler) =>
      handler(editor.view, event, editor.state.selection.content()),
    ) ?? false
  );
}

describe("Markdown paste", () => {
  it("detects Markdown conservatively", () => {
    expect(looksLikeMarkdown("# Heading\n\n- Item")).toBe(true);
    expect(looksLikeMarkdown("Name | Status\n--- | ---\nA | Ready")).toBe(true);
    expect(looksLikeMarkdown("A normal Apple Notes paragraph.")).toBe(false);
    expect(looksLikeMarkdown("2 * 3 is ordinary text")).toBe(false);
  });

  it("parses normalized plain Markdown even when Apple Notes also supplies HTML", () => {
    const editor = createMarkdownEditor();

    try {
      const handled = runPasteHandler(
        editor,
        clipboardEvent(
          "\uFEFF#\u00A0Apple title\r\n\r\n-\u00A0one\u2028-\u00A0two",
          "<h1>Apple title</h1><ul><li>one</li><li>two</li></ul>",
        ),
      );

      expect(handled).toBe(true);
      const content = editor.getJSON().content ?? [];
      expect(content[0]).toMatchObject({
        type: "heading",
        attrs: { level: 1 },
      });
      expect(content[1]?.type).toBe("bulletList");
    } finally {
      editor.destroy();
    }
  });

  it("returns false for ordinary rich text so native HTML paste can continue", () => {
    const editor = createMarkdownEditor();

    try {
      const before = editor.getJSON();
      const handled = runPasteHandler(
        editor,
        clipboardEvent(
          "Apple Notes formatted text",
          "<p>Apple Notes <strong>formatted</strong> text</p>",
        ),
      );

      expect(handled).toBe(false);
      expect(editor.getJSON()).toEqual(before);
    } finally {
      editor.destroy();
    }
  });

  it("inserts frontmatter and GFM tables without flattening either", () => {
    const editor = createMarkdownEditor();

    try {
      const handled = runPasteHandler(
        editor,
        clipboardEvent(
          [
            "---",
            'title: "Pasted properties"',
            "tags:",
            '- "rawdata"',
            "---",
            "",
            "| Key | Value |",
            "| --- | --- |",
            "| status | ready |",
          ].join("\n"),
        ),
      );
      const content = editor.getJSON().content ?? [];

      expect(handled).toBe(true);
      expect(content[0]).toEqual({
        type: "frontmatter",
        attrs: { raw: 'title: "Pasted properties"\ntags:\n- "rawdata"' },
      });
      expect(content[1]?.type).toBe("table");
    } finally {
      editor.destroy();
    }
  });
});
