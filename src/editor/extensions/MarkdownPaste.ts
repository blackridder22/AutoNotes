import { Extension } from "@tiptap/react";
import { Plugin } from "@tiptap/pm/state";

import {
  markdownManager,
  normalizeMarkdownSource,
  parseMarkdownDocument,
} from "../markdownCodec";
import { splitFrontmatter } from "../frontmatter";

const BLOCK_MARKDOWN_PATTERNS = [
  /^(?: {0,3})#{1,6}[ \t]+\S/mu,
  /^(?: {0,3})(?:[-+*]|\d+[.)])[ \t]+\S/mu,
  /^(?: {0,3})[-+*][ \t]+\[[ xX]\][ \t]+\S/mu,
  /^(?: {0,3})>[ \t]?\S/mu,
  /^(?: {0,3})(?:`{3,}|~{3,})[^\n]*$/mu,
  /^(?: {0,3})(?:-{3,}|\*{3,}|_{3,})[ \t]*$/mu,
  /^.+\n(?: {0,3})(?:=+|-+)[ \t]*$/mu,
];

const INLINE_MARKDOWN_PATTERNS = [
  /\[[^\]\n]+\]\((?:[^()\s]+|\([^)]*\))(?:[ \t]+["'][^"']*["'])?\)/u,
  /(?:\*\*|__)\S(?:[\s\S]*?\S)?(?:\*\*|__)/u,
  /~~\S(?:[\s\S]*?\S)?~~/u,
  /(^|[^\w`])`[^`\n]+`(?!`)/u,
];

function hasMarkdownTable(source: string): boolean {
  const lines = source.split("\n");

  for (let index = 0; index < lines.length - 1; index += 1) {
    const header = lines[index]?.trim() ?? "";
    const delimiter = lines[index + 1]?.trim() ?? "";

    if (
      header.includes("|") &&
      /^\|?[ \t]*:?-{3,}:?[ \t]*(?:\|[ \t]*:?-{3,}:?[ \t]*)+\|?$/u.test(
        delimiter,
      )
    ) {
      return true;
    }
  }

  return false;
}

export function looksLikeMarkdown(source: string): boolean {
  const normalized = normalizeMarkdownSource(source);
  const candidate = normalized.trim();
  if (!candidate) {
    return false;
  }

  if (splitFrontmatter(normalized) || hasMarkdownTable(candidate)) {
    return true;
  }

  return (
    BLOCK_MARKDOWN_PATTERNS.some((pattern) => pattern.test(candidate)) ||
    INLINE_MARKDOWN_PATTERNS.some((pattern) => pattern.test(candidate))
  );
}

export const MarkdownPaste = Extension.create({
  name: "autoNotesMarkdownPaste",

  addProseMirrorPlugins() {
    const editor = this.editor;

    return [
      new Plugin({
        props: {
          handlePaste: (_view, event) => {
            const plainText = event.clipboardData?.getData("text/plain");
            if (!plainText) {
              return false;
            }

            const normalized = normalizeMarkdownSource(plainText);
            if (!looksLikeMarkdown(normalized)) {
              return false;
            }

            try {
              const parsed = parseMarkdownDocument(
                normalized,
                editor.markdown ?? markdownManager,
              );
              return editor.commands.insertContent(parsed);
            } catch {
              return false;
            }
          },
        },
      }),
    ];
  },
});
