import {
  normalizeMarkdownSource,
  parseFrontmatterProperties,
  readFrontmatterTitle,
  serializeFrontmatter,
  splitFrontmatter,
} from "../../src/editor/frontmatter";

describe("frontmatter helpers", () => {
  it("preserves raw YAML ordering, quotes, comments, and list values", () => {
    const raw = [
      'title: "Comment réfléchir vite"',
      'source: "https://example.com"',
      "author:",
      '- "[[Quentin Despas - The Good Sales]]"',
      "tags:",
      '- "webclippings"',
      '- "rawdata"',
      "# retained comment",
    ].join("\n");

    expect(splitFrontmatter(`---\n${raw}\n---\n\nBody`)).toEqual({
      raw,
      body: "\nBody",
    });
    expect(serializeFrontmatter(raw)).toBe(`---\n${raw}\n---`);
    expect(readFrontmatterTitle(raw)).toBe("Comment réfléchir vite");
    expect(parseFrontmatterProperties(raw)).toEqual([
      {
        key: "title",
        value: "Comment réfléchir vite",
        values: ["Comment réfléchir vite"],
      },
      {
        key: "source",
        value: "https://example.com",
        values: ["https://example.com"],
      },
      {
        key: "author",
        value: "Quentin Despas - The Good Sales",
        values: ["Quentin Despas - The Good Sales"],
      },
      {
        key: "tags",
        value: "webclippings, rawdata",
        values: ["webclippings", "rawdata"],
      },
    ]);
  });

  it("normalizes clipboard line endings and non-breaking spaces", () => {
    expect(
      normalizeMarkdownSource(
        "\uFEFF#\u00A0Title\r\nLine\u2028Next\u2029Last\u202FNarrow",
      ),
    ).toBe("# Title\nLine\nNext\nLast Narrow");
  });

  it("does not treat a later divider as frontmatter", () => {
    expect(splitFrontmatter("Paragraph\n\n---\ntitle: Later\n---")).toBeNull();
  });
});
