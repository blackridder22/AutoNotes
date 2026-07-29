import TaskItem from "@tiptap/extension-task-item";
import TaskList from "@tiptap/extension-task-list";
import { Markdown, MarkdownManager } from "@tiptap/markdown";
import StarterKit from "@tiptap/starter-kit";

import type { JSONContent } from "../domain/types";
import { autoNotesTableKit } from "./tableKit";
import {
  createFrontmatterNode,
  getFrontmatterRaw,
  normalizeMarkdownSource,
  serializeFrontmatter,
  splitFrontmatter,
} from "./frontmatter";
import { Frontmatter } from "./extensions/Frontmatter";

const MARKDOWN_INDENTATION = {
  style: "space" as const,
  size: 2,
};

const MARKDOWN_EXTENSIONS = [
  StarterKit,
  TaskList,
  TaskItem.configure({ nested: true }),
  autoNotesTableKit,
  Frontmatter,
];

export function createAutoNotesMarkdownManager(): MarkdownManager {
  return new MarkdownManager({
    extensions: MARKDOWN_EXTENSIONS,
    indentation: MARKDOWN_INDENTATION,
  });
}

export const autoNotesMarkdown = Markdown.configure({
  indentation: MARKDOWN_INDENTATION,
});

export const markdownManager = createAutoNotesMarkdownManager();

function documentContent(content: JSONContent): JSONContent[] {
  if (content.type !== "doc") {
    return [content];
  }

  return content.content ?? [];
}

function nonEmptyDocument(content: JSONContent): JSONContent {
  const nodes = documentContent(content);
  return {
    type: "doc",
    content: nodes.length > 0 ? nodes : [{ type: "paragraph" }],
  };
}

export function parseMarkdownDocument(
  markdown: string,
  manager: MarkdownManager = markdownManager,
): JSONContent {
  const normalized = normalizeMarkdownSource(markdown);
  const frontmatter = splitFrontmatter(normalized);
  const body = frontmatter ? frontmatter.body.replace(/^\n+/u, "") : normalized;
  const parsed = nonEmptyDocument(manager.parse(body));

  if (!frontmatter) {
    return parsed;
  }

  return {
    type: "doc",
    content: [
      createFrontmatterNode(frontmatter.raw),
      ...(parsed.content ?? []),
    ],
  };
}

export function serializeMarkdownDocument(
  content: JSONContent,
  manager: MarkdownManager = markdownManager,
): string {
  const nodes = documentContent(content);
  const frontmatterRaw = getFrontmatterRaw(nodes[0]);
  const bodyNodes = frontmatterRaw === null ? nodes : nodes.slice(1);
  const body = manager
    .serialize({
      type: "doc",
      content: bodyNodes.length > 0 ? bodyNodes : [{ type: "paragraph" }],
    })
    .trimEnd();

  if (frontmatterRaw === null) {
    return body;
  }

  const serializedFrontmatter = serializeFrontmatter(frontmatterRaw);
  return body ? `${serializedFrontmatter}\n\n${body}` : serializedFrontmatter;
}

export { normalizeMarkdownSource };
