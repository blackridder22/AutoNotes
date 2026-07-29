import { readdir, readFile } from "node:fs/promises";
import { extname, join } from "node:path";

async function listCssFiles(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map(async (entry) => {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) return listCssFiles(path);
      return extname(entry.name) === ".css" ? [path] : [];
    }),
  );
  return nested.flat();
}

describe("no-hover interaction contract", () => {
  it("contains no hover selectors in application CSS", async () => {
    const cssFiles = await listCssFiles(join(process.cwd(), "src"));
    const violations: string[] = [];

    for (const file of cssFiles) {
      const css = await readFile(file, "utf8");
      if (css.includes(":hover")) violations.push(file);
    }

    expect(violations).toEqual([]);
  });

  it("keeps control focus visible while the title and writing canvas stay ring-free", async () => {
    const css = await readFile(
      join(process.cwd(), "src", "styles", "global.css"),
      "utf8",
    );

    expect(css).toContain("button:focus-visible");
    expect(css).toMatch(
      /\.note-title:focus-visible,\s*\.editor-view \.notes-editor__prosemirror:focus-visible\s*\{\s*outline: none;/u,
    );
    expect(css).toMatch(
      /\.editor-view \.notes-editor\s*\{\s*--notes-editor-surface: var\(--bg\);\s*background: var\(--bg\);/u,
    );
    expect(css).toMatch(
      /body\[data-surface="popup"\]\s*\{\s*width: 420px;\s*height: 600px;/u,
    );

    const editorCss = await readFile(
      join(process.cwd(), "src/editor/NotesEditor.css"),
      "utf8",
    );
    expect(editorCss).toContain("li[data-checked]");
    expect(editorCss).not.toContain('li[data-type="taskItem"]');
    expect(editorCss).toMatch(
      /input:checked\s*\+\s*span\s*\{[\s\S]*border-color: var\(--notes-editor-accent\);/u,
    );
    expect(editorCss).toMatch(
      /\.notes-editor__prosemirror strong\s*\{\s*color: var\(--notes-editor-accent\);\s*font-weight: 700;/u,
    );
    expect(editorCss).toMatch(
      /li\[data-checked\][\s\S]*>\s*div\s*>\s*p:first-child\s*\{\s*margin-top: 0;/u,
    );
    expect(editorCss).toMatch(
      /\.tableWrapper \+ p:last-child\s*\{\s*min-height: 1\.6em;/u,
    );
    expect(editorCss).toMatch(
      /\.notes-editor__selection-menu\s*\{[\s\S]*z-index: 100;/u,
    );

    const selectionMenu = await readFile(
      join(process.cwd(), "src/editor/SelectionMenu.tsx"),
      "utf8",
    );
    expect(selectionMenu).toContain("appendTo={() => document.body}");
    expect(selectionMenu).toContain('strategy: "fixed"');
  });
});
