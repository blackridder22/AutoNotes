import type { JSONContent, NoteDocument } from "../../src/domain";

export function paragraphDocument(text: string): JSONContent {
  const paragraph: JSONContent = text
    ? {
        type: "paragraph",
        content: [{ type: "text", text }],
      }
    : {
        type: "paragraph",
      };

  return {
    type: "doc",
    content: [paragraph],
  };
}

export function saveInput(note: NoteDocument, text: string) {
  return {
    id: note.id,
    baseVersion: note.version,
    title: note.title,
    content: paragraphDocument(text),
    plainTextPreview: text,
    wordCount: text ? text.trim().split(/\s+/u).length : 0,
  };
}
