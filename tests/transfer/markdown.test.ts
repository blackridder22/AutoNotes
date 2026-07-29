import {
  documentToMarkdown,
  importTextFiles,
  noteToMarkdown,
  parseMarkdownNote,
  parseTextNote,
  titleFromFileName,
} from "../../src/features/transfer/markdown";

describe("Markdown transfer", () => {
  it("uses and removes an initial H1 as the note title", () => {
    const imported = parseMarkdownNote(
      "\uFEFF# My **formatted** note\n\nA useful paragraph.",
      "fallback.md",
    );

    expect(imported.title).toBe("My formatted note");
    expect(documentToMarkdown(imported.content)).toBe("A useful paragraph.");
  });

  it("keeps YAML frontmatter before the extracted H1 without reformatting it", () => {
    const frontmatter = [
      'title: "Fallback title"',
      'source: "https://example.com/watch?v=1"',
      "author:",
      '- "[[Quentin Despas - The Good Sales]]"',
      "tags:",
      '- "webclippings"',
      '- "rawdata"',
      "# keep this comment exactly",
    ].join("\n");
    const imported = parseMarkdownNote(
      `---\n${frontmatter}\n---\n\n# Visible title\n\nBody`,
      "fallback.md",
    );

    expect(imported.title).toBe("Visible title");
    expect(imported.content.content?.[0]).toEqual({
      type: "frontmatter",
      attrs: { raw: frontmatter },
    });
    expect(documentToMarkdown(imported.content)).toBe(
      `---\n${frontmatter}\n---\n\nBody`,
    );
    expect(noteToMarkdown(imported)).toBe(
      `---\n${frontmatter}\n---\n\n# Visible title\n\nBody\n`,
    );
  });

  it("falls back from H1 to YAML title and then to the file name", () => {
    const yamlTitle = parseMarkdownNote(
      '---\ntitle: "Property title"\ncreated: 2026-07-25\n---\n\nBody',
      "filename.md",
    );
    const fileTitle = parseMarkdownNote(
      "---\ncreated: 2026-07-25\n---\n\nBody",
      "filename.md",
    );

    expect(yamlTitle.title).toBe("Property title");
    expect(fileTitle.title).toBe("filename");
  });

  it("normalizes Apple Notes clipboard characters before Markdown parsing", () => {
    const imported = parseMarkdownNote(
      '\uFEFF---\r\ntitle:\u00A0"Apple note"\u2028tags:\u202F\r\n-\u00A0"copied"\r\n---\r\n\r\n## Body\u2029Text',
      "apple.md",
    );

    expect(imported.title).toBe("Apple note");
    expect(imported.content.content?.[0]).toEqual({
      type: "frontmatter",
      attrs: {
        raw: 'title: "Apple note"\ntags: \n- "copied"',
      },
    });
    expect(documentToMarkdown(imported.content)).toContain("## Body\n\nText");
  });

  it("only recognizes YAML fences at the document start", () => {
    const imported = parseMarkdownNote(
      "Opening paragraph\n\n---\ntitle: Not frontmatter\n---",
      "plain.md",
    );

    expect(imported.title).toBe("plain");
    expect(
      imported.content.content?.some((node) => node.type === "frontmatter"),
    ).toBe(false);
  });

  it("uses the file name when the document does not begin with an H1", () => {
    const imported = parseMarkdownNote(
      "## Keep this heading\n\nBody",
      "Project brief.MD",
    );

    expect(imported.title).toBe("Project brief");
    expect(documentToMarkdown(imported.content)).toContain(
      "## Keep this heading",
    );
  });

  it("drops an empty initial H1 and falls back to the file name", () => {
    const imported = parseMarkdownNote("#\n\nBody", "Fallback.md");

    expect(imported.title).toBe("Fallback");
    expect(documentToMarkdown(imported.content)).toBe("Body");
  });

  it("supports Setext H1 titles and keeps task lists", () => {
    const imported = parseMarkdownNote(
      "Tasks\n=====\n\n- [x] Shipped\n- [ ] Review",
      "tasks.md",
    );

    expect(imported.title).toBe("Tasks");
    expect(documentToMarkdown(imported.content)).toContain("- [x] Shipped");
    expect(noteToMarkdown(imported)).toMatch(
      /^# Tasks\n\n- \[x\] Shipped\n- \[ \] Review\n$/u,
    );
  });

  it("round-trips GFM tables with headers and alignment", () => {
    const imported = parseMarkdownNote(
      [
        "# Table note",
        "",
        "| Name | Status |",
        "| :--- | ---: |",
        "| AutoNotes | Ready |",
      ].join("\n"),
      "table.md",
    );
    const serialized = noteToMarkdown(imported);

    expect(imported.content.content?.[0]?.type).toBe("table");
    expect(serialized).toContain("| Name");
    expect(serialized).toContain("| AutoNotes");
    expect(parseMarkdownNote(serialized, "roundtrip.md").content).toEqual(
      imported.content,
    );
  });

  it("round-trips links, inline code, and fenced code blocks", () => {
    const imported = parseMarkdownNote(
      [
        "# Portable blocks",
        "",
        "Read the [Tiptap docs](https://tiptap.dev) and run `pnpm test`.",
        "",
        "```ts",
        "const ready = true;",
        "```",
      ].join("\n"),
      "portable.md",
    );
    const serialized = noteToMarkdown(imported);

    expect(serialized).toContain("[Tiptap docs](https://tiptap.dev)");
    expect(serialized).toContain("`pnpm test`");
    expect(serialized).toContain("```ts\nconst ready = true;\n```");
    expect(parseMarkdownNote(serialized, "roundtrip.md").content).toEqual(
      imported.content,
    );
  });

  it("preserves text-file line boundaries without interpreting Markdown", () => {
    const imported = parseTextNote(
      "Literal *asterisks*\n\nFinal line",
      "raw.txt",
    );
    const paragraph = imported.content.content?.[0];

    expect(imported.title).toBe("raw");
    expect(paragraph?.content).toEqual([
      { type: "text", text: "Literal *asterisks*" },
      { type: "hardBreak" },
      { type: "hardBreak" },
      { type: "text", text: "Final line" },
    ]);
  });

  it("imports supported files independently and reports skips and errors", async () => {
    const result = await importTextFiles([
      {
        name: "one.md",
        text: () => Promise.resolve("# One\n\nBody"),
      },
      {
        name: "ignore.pdf",
        text: () => Promise.resolve("not read"),
      },
      {
        name: "broken.txt",
        text: () => Promise.reject(new Error("Read failed")),
      },
    ]);

    expect(result.imported).toHaveLength(1);
    expect(result.imported[0]?.title).toBe("One");
    expect(result.skipped).toEqual(["ignore.pdf"]);
    expect(result.errors).toEqual([
      { fileName: "broken.txt", message: "Read failed" },
    ]);
  });

  it("normalizes empty and mixed-case file names", () => {
    expect(titleFromFileName("  Plan.MarkDown ")).toBe("Plan");
    expect(titleFromFileName(".md")).toBe("Untitled");
    expect(
      noteToMarkdown({
        title: " ",
        content: { type: "doc", content: [{ type: "paragraph" }] },
      }),
    ).toBe("# Untitled\n");
  });
});
