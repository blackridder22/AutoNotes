import type { JSONContent, NoteDocument } from "../../domain/types";
import {
  getFrontmatterRaw,
  readFrontmatterTitle,
} from "../../editor/frontmatter";
import {
  parseMarkdownDocument,
  serializeMarkdownDocument,
} from "../../editor/markdownCodec";

export {
  normalizeMarkdownSource,
  parseMarkdownDocument,
  serializeMarkdownDocument,
} from "../../editor/markdownCodec";

export type ImportFileKind = "markdown" | "text";

export interface ImportedNoteDraft {
  title: string;
  content: JSONContent;
  sourceName: string;
  kind: ImportFileKind;
}

export interface ImportFileError {
  fileName: string;
  message: string;
}

export interface ImportFilesResult {
  imported: ImportedNoteDraft[];
  skipped: string[];
  errors: ImportFileError[];
}

interface TextFileLike {
  readonly name: string;
  text(): Promise<string>;
}

function getNodeText(node: JSONContent): string {
  if (typeof node.text === "string") {
    return node.text;
  }

  return (node.content ?? []).map(getNodeText).join("");
}

function isLevelOneHeading(node: JSONContent | undefined): node is JSONContent {
  if (node?.type !== "heading") {
    return false;
  }

  const attributes: unknown = node.attrs;
  return (
    typeof attributes === "object" &&
    attributes !== null &&
    "level" in attributes &&
    attributes.level === 1
  );
}

function emptyDocument(): JSONContent {
  return {
    type: "doc",
    content: [{ type: "paragraph" }],
  };
}

function normalizeDocument(content: JSONContent): JSONContent {
  if (content.type !== "doc") {
    return {
      type: "doc",
      content: [content],
    };
  }

  if (!content.content?.length) {
    return emptyDocument();
  }

  return content;
}

export function titleFromFileName(fileName: string): string {
  const withoutExtension = fileName
    .trim()
    .replace(/\.(?:md|markdown|txt)$/iu, "");
  const normalized = withoutExtension.trim();
  return normalized || "Untitled";
}

export function parseMarkdownNote(
  markdown: string,
  fileName: string,
): ImportedNoteDraft {
  const parsed = normalizeDocument(parseMarkdownDocument(markdown));
  const parsedContent = parsed.content ?? [];
  const frontmatterRaw = getFrontmatterRaw(parsedContent[0]);
  const titleNodeIndex = frontmatterRaw === null ? 0 : 1;
  const titleNode = parsedContent[titleNodeIndex];
  const hasInitialTitleHeading = isLevelOneHeading(titleNode);
  const headingTitle = hasInitialTitleHeading
    ? getNodeText(titleNode).trim()
    : "";
  const frontmatterTitle =
    frontmatterRaw === null ? "" : readFrontmatterTitle(frontmatterRaw);

  const remainingContent = hasInitialTitleHeading
    ? parsedContent.filter((_, index) => index !== titleNodeIndex)
    : parsedContent;
  const content = hasInitialTitleHeading
    ? normalizeDocument({
        type: "doc",
        ...(remainingContent.length ? { content: remainingContent } : {}),
      })
    : parsed;

  return {
    title: headingTitle || frontmatterTitle || titleFromFileName(fileName),
    content,
    sourceName: fileName,
    kind: "markdown",
  };
}

export function textToDocument(text: string): JSONContent {
  const lines = text.split(/\r\n|\r|\n/u);
  const inlineContent: JSONContent[] = [];

  lines.forEach((line, index) => {
    if (line.length > 0) {
      inlineContent.push({
        type: "text",
        text: line,
      });
    }

    if (index < lines.length - 1) {
      inlineContent.push({ type: "hardBreak" });
    }
  });

  return {
    type: "doc",
    content: [
      inlineContent.length
        ? {
            type: "paragraph",
            content: inlineContent,
          }
        : { type: "paragraph" },
    ],
  };
}

export function parseTextNote(
  text: string,
  fileName: string,
): ImportedNoteDraft {
  const normalizedText = text.replace(/^\uFEFF+/u, "");
  return {
    title: titleFromFileName(fileName),
    content: textToDocument(normalizedText),
    sourceName: fileName,
    kind: "text",
  };
}

export async function importTextFile(
  file: TextFileLike,
): Promise<ImportedNoteDraft | null> {
  const extension = file.name.split(".").pop()?.toLowerCase();
  if (extension !== "md" && extension !== "markdown" && extension !== "txt") {
    return null;
  }

  const contents = await file.text();
  return extension === "txt"
    ? parseTextNote(contents, file.name)
    : parseMarkdownNote(contents, file.name);
}

export async function importTextFiles(
  files: Iterable<TextFileLike>,
): Promise<ImportFilesResult> {
  const imported: ImportedNoteDraft[] = [];
  const skipped: string[] = [];
  const errors: ImportFileError[] = [];

  for (const file of files) {
    try {
      const result = await importTextFile(file);
      if (result) {
        imported.push(result);
      } else {
        skipped.push(file.name);
      }
    } catch (error) {
      errors.push({
        fileName: file.name,
        message:
          error instanceof Error ? error.message : "Unable to read file.",
      });
    }
  }

  return {
    imported,
    skipped,
    errors,
  };
}

export function documentToMarkdown(content: JSONContent): string {
  return serializeMarkdownDocument(normalizeDocument(content)).trimEnd();
}

export function noteToMarkdown(
  note: Pick<NoteDocument, "title" | "content">,
): string {
  const title = note.title.trim() || "Untitled";
  const titleNode: JSONContent = {
    type: "heading",
    attrs: { level: 1 },
    content: [
      {
        type: "text",
        text: title,
      },
    ],
  };

  const documentWithTitle: JSONContent = {
    type: "doc",
    content: (() => {
      const nodes = normalizeDocument(note.content).content ?? [];
      return getFrontmatterRaw(nodes[0]) === null
        ? [titleNode, ...nodes]
        : [nodes[0]!, titleNode, ...nodes.slice(1)];
    })(),
  };

  return `${serializeMarkdownDocument(documentWithTitle).trimEnd()}\n`;
}
