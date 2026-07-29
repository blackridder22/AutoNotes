import type { JSONContent } from "@tiptap/react";

import type { EditorDocumentSnapshot } from "./types";

interface EditorSnapshotSource {
  getJSON: () => JSONContent;
  getText: (options?: { blockSeparator?: string }) => string;
}

export const EMPTY_EDITOR_DOCUMENT: JSONContent = {
  type: "doc",
  content: [{ type: "paragraph" }],
};

export function createEmptyEditorDocument(): JSONContent {
  return {
    type: "doc",
    content: [{ type: "paragraph" }],
  };
}

export function createEditorDocumentSnapshot(
  editor: EditorSnapshotSource,
): EditorDocumentSnapshot {
  const plainText = editor.getText({ blockSeparator: "\n" });
  const normalizedText = plainText.trim();

  return {
    document: editor.getJSON(),
    plainText,
    wordCount:
      normalizedText.length === 0 ? 0 : normalizedText.split(/\s+/u).length,
  };
}

export function serializeEditorDocument(document: JSONContent): string {
  return JSON.stringify(document);
}
