import type { JSONContent } from "./types";

const BLOCK_SEPARATOR_TYPES = new Set([
  "blockquote",
  "bulletList",
  "codeBlock",
  "heading",
  "horizontalRule",
  "listItem",
  "orderedList",
  "paragraph",
  "taskItem",
  "taskList",
]);

function collectText(node: JSONContent, parts: string[]): void {
  if (typeof node.text === "string") {
    parts.push(node.text);
  }

  if (node.type === "hardBreak") {
    parts.push("\n");
  }

  for (const child of node.content ?? []) {
    collectText(child, parts);
  }

  if (node.type && BLOCK_SEPARATOR_TYPES.has(node.type)) {
    parts.push("\n");
  }
}

export function getPlainText(content: JSONContent): string {
  const parts: string[] = [];
  collectText(content, parts);

  return parts
    .join("")
    .replace(/[^\S\n]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function getWordCount(plainText: string): number {
  const trimmed = plainText.trim();
  return trimmed ? trimmed.split(/\s+/u).length : 0;
}

export function createPlainTextPreview(
  plainText: string,
  maxLength = 240,
): string {
  const singleLine = plainText.replace(/\s+/gu, " ").trim();
  if (singleLine.length <= maxLength) return singleLine;
  return `${singleLine.slice(0, Math.max(0, maxLength - 1)).trimEnd()}…`;
}
