import {
  createEditorDocumentSnapshot,
  createEmptyEditorDocument,
} from "../../src/editor";

describe("editor document helpers", () => {
  it("creates a fresh canonical empty document", () => {
    const firstDocument = createEmptyEditorDocument();
    const secondDocument = createEmptyEditorDocument();

    expect(firstDocument).toEqual({
      type: "doc",
      content: [{ type: "paragraph" }],
    });
    expect(secondDocument).toEqual(firstDocument);
    expect(secondDocument).not.toBe(firstDocument);
  });

  it("derives plain text and a whitespace-safe word count", () => {
    const document = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: "one two" }],
        },
      ],
    };

    const snapshot = createEditorDocumentSnapshot({
      getJSON: () => document,
      getText: () => "  one\ntwo\tthree  ",
    });

    expect(snapshot).toEqual({
      document,
      plainText: "  one\ntwo\tthree  ",
      wordCount: 3,
    });
  });

  it("reports zero words for an empty editor", () => {
    const snapshot = createEditorDocumentSnapshot({
      getJSON: createEmptyEditorDocument,
      getText: () => " \n ",
    });

    expect(snapshot.wordCount).toBe(0);
  });
});
