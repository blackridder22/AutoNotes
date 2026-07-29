import type { JSONContent } from "../domain/types";

export const FRONTMATTER_NODE_NAME = "frontmatter";

export interface FrontmatterParts {
  raw: string;
  body: string;
}

export interface FrontmatterProperty {
  key: string;
  value: string;
  values: string[];
}

const TOP_LEVEL_PROPERTY = /^([A-Za-z_][\w.-]*)[ \t]*:[ \t]*(.*)$/u;
const LIST_ITEM = /^[ \t]*-[ \t]+(.+)$/u;

export function normalizeMarkdownSource(source: string): string {
  return source
    .replace(/^\uFEFF+/u, "")
    .replace(/\r\n?|\u2028|\u2029/gu, "\n")
    .replace(/[\u00A0\u202F]/gu, " ");
}

function splitNormalizedFrontmatter(
  normalizedSource: string,
): FrontmatterParts | null {
  const openingFence = /^---[ \t]*\n/u.exec(normalizedSource);
  if (!openingFence) {
    return null;
  }

  const closingFence = /^---[ \t]*(?:\n|$)/gmu;
  closingFence.lastIndex = openingFence[0].length;
  const closingMatch = closingFence.exec(normalizedSource);

  if (!closingMatch || closingMatch.index < openingFence[0].length) {
    return null;
  }

  const rawWithBoundaryNewline = normalizedSource.slice(
    openingFence[0].length,
    closingMatch.index,
  );
  const raw = rawWithBoundaryNewline.endsWith("\n")
    ? rawWithBoundaryNewline.slice(0, -1)
    : rawWithBoundaryNewline;

  return {
    raw,
    body: normalizedSource.slice(closingFence.lastIndex),
  };
}

export function splitFrontmatter(source: string): FrontmatterParts | null {
  return splitNormalizedFrontmatter(normalizeMarkdownSource(source));
}

export function serializeFrontmatter(raw: string): string {
  return `---\n${raw}${raw.length > 0 ? "\n" : ""}---`;
}

export function createFrontmatterNode(raw: string): JSONContent {
  return {
    type: FRONTMATTER_NODE_NAME,
    attrs: { raw },
  };
}

export function getFrontmatterRaw(
  node: JSONContent | undefined,
): string | null {
  if (node?.type !== FRONTMATTER_NODE_NAME) {
    return null;
  }

  const raw: unknown = node.attrs?.raw;
  return typeof raw === "string" ? raw : "";
}

function stripUnquotedComment(value: string): string {
  const commentIndex = value.search(/[ \t]+#/u);
  return commentIndex < 0 ? value.trim() : value.slice(0, commentIndex).trim();
}

function unwrapObsidianLink(value: string): string {
  return value.startsWith("[[") && value.endsWith("]]")
    ? value.slice(2, -2)
    : value;
}

function displayYamlScalar(source: string): string {
  const value = source.trim();
  if (!value) {
    return "";
  }

  if (value.startsWith('"') && value.endsWith('"')) {
    try {
      const parsed: unknown = JSON.parse(value);
      return typeof parsed === "string" ? unwrapObsidianLink(parsed) : value;
    } catch {
      return unwrapObsidianLink(value.slice(1, -1));
    }
  }

  if (value.startsWith("'") && value.endsWith("'")) {
    return unwrapObsidianLink(value.slice(1, -1).replace(/''/gu, "'"));
  }

  return unwrapObsidianLink(stripUnquotedComment(value));
}

export function parseFrontmatterProperties(raw: string): FrontmatterProperty[] {
  const properties: Array<{ key: string; values: string[] }> = [];
  let currentProperty: { key: string; values: string[] } | null = null;

  for (const line of raw.split("\n")) {
    const propertyMatch = TOP_LEVEL_PROPERTY.exec(line);
    if (propertyMatch) {
      const key = propertyMatch[1];
      if (!key) {
        currentProperty = null;
        continue;
      }

      currentProperty = {
        key,
        values: propertyMatch[2] ? [propertyMatch[2]] : [],
      };
      properties.push(currentProperty);
      continue;
    }

    const listMatch = LIST_ITEM.exec(line);
    const listValue = listMatch?.[1];
    if (currentProperty && listValue) {
      currentProperty.values.push(listValue);
      continue;
    }

    if (line.trim() && !/^[ \t]/u.test(line)) {
      currentProperty = null;
    }
  }

  return properties.map(({ key, values }) => {
    const displayValues = values.map(displayYamlScalar).filter(Boolean);

    return {
      key,
      value: displayValues.join(", "),
      values: displayValues,
    };
  });
}

export function readFrontmatterTitle(raw: string): string {
  const title = parseFrontmatterProperties(raw).find(
    (property) => property.key.toLowerCase() === "title",
  );

  return title?.value.trim() ?? "";
}
