import type { Editor, Range } from "@tiptap/react";
import {
  CodeSquare,
  Heading1,
  Heading2,
  Heading3,
  List,
  ListChecks,
  ListOrdered,
  ListTree,
  Minus,
  Pilcrow,
  Quote,
  Table2,
  WrapText,
  type LucideIcon,
} from "lucide-react";

export interface SlashCommandItem {
  id: string;
  label: string;
  description: string;
  keywords: readonly string[];
  icon: LucideIcon;
  run: (editor: Editor, range: Range) => void;
}

function replaceSlashRange(
  editor: Editor,
  range: Range,
): ReturnType<Editor["chain"]> {
  return editor.chain().focus().deleteRange(range);
}

export const SLASH_COMMANDS: readonly SlashCommandItem[] = [
  {
    id: "paragraph",
    label: "Text",
    description: "Continue with plain text",
    keywords: ["paragraph", "body"],
    icon: Pilcrow,
    run: (editor, range) => {
      replaceSlashRange(editor, range).setParagraph().run();
    },
  },
  {
    id: "heading-1",
    label: "Heading 1",
    description: "Large section heading",
    keywords: ["h1", "title"],
    icon: Heading1,
    run: (editor, range) => {
      replaceSlashRange(editor, range).setHeading({ level: 1 }).run();
    },
  },
  {
    id: "heading-2",
    label: "Heading 2",
    description: "Medium section heading",
    keywords: ["h2", "subtitle"],
    icon: Heading2,
    run: (editor, range) => {
      replaceSlashRange(editor, range).setHeading({ level: 2 }).run();
    },
  },
  {
    id: "heading-3",
    label: "Heading 3",
    description: "Small section heading",
    keywords: ["h3", "subtitle"],
    icon: Heading3,
    run: (editor, range) => {
      replaceSlashRange(editor, range).setHeading({ level: 3 }).run();
    },
  },
  {
    id: "bullet-list",
    label: "Bullet list",
    description: "Create a simple list",
    keywords: ["unordered", "ul"],
    icon: List,
    run: (editor, range) => {
      replaceSlashRange(editor, range).toggleBulletList().run();
    },
  },
  {
    id: "ordered-list",
    label: "Numbered list",
    description: "Create an ordered list",
    keywords: ["ordered", "ol", "numbers"],
    icon: ListOrdered,
    run: (editor, range) => {
      replaceSlashRange(editor, range).toggleOrderedList().run();
    },
  },
  {
    id: "task-list",
    label: "Task list",
    description: "Track items with checkboxes",
    keywords: ["todo", "checklist", "checkbox"],
    icon: ListChecks,
    run: (editor, range) => {
      replaceSlashRange(editor, range).toggleTaskList().run();
    },
  },
  {
    id: "properties",
    label: "Properties",
    description: "Add editable YAML frontmatter",
    keywords: ["frontmatter", "yaml", "metadata"],
    icon: ListTree,
    run: (editor, range) => {
      const chain = replaceSlashRange(editor, range);
      if (editor.state.doc.firstChild?.type.name === "frontmatter") {
        chain.setNodeSelection(0).run();
        return;
      }
      chain
        .insertContentAt(0, {
          type: "frontmatter",
          attrs: { raw: "" },
        })
        .setNodeSelection(0)
        .run();
    },
  },
  {
    id: "blockquote",
    label: "Quote",
    description: "Emphasize a quotation",
    keywords: ["blockquote", "citation"],
    icon: Quote,
    run: (editor, range) => {
      replaceSlashRange(editor, range).setBlockquote().run();
    },
  },
  {
    id: "code-block",
    label: "Code block",
    description: "Write preformatted code",
    keywords: ["code", "pre", "fence"],
    icon: CodeSquare,
    run: (editor, range) => {
      replaceSlashRange(editor, range).setCodeBlock().run();
    },
  },
  {
    id: "divider",
    label: "Divider",
    description: "Separate sections",
    keywords: ["horizontal rule", "separator", "hr"],
    icon: Minus,
    run: (editor, range) => {
      replaceSlashRange(editor, range).setHorizontalRule().run();
    },
  },
  {
    id: "table",
    label: "Table",
    description: "Insert a 3 by 3 table",
    keywords: ["grid", "rows", "columns"],
    icon: Table2,
    run: (editor, range) => {
      replaceSlashRange(editor, range)
        .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
        .run();
    },
  },
  {
    id: "hard-break",
    label: "Line break",
    description: "Add a break without a new block",
    keywords: ["hard break", "newline"],
    icon: WrapText,
    run: (editor, range) => {
      replaceSlashRange(editor, range).setHardBreak().run();
    },
  },
];

export function filterSlashCommands(query: string): SlashCommandItem[] {
  const normalizedQuery = query.trim().toLowerCase();

  if (normalizedQuery.length === 0) {
    return [...SLASH_COMMANDS];
  }

  return SLASH_COMMANDS.filter((item) => {
    const searchableTerms = [item.label, item.description, ...item.keywords];
    return searchableTerms.some((term) =>
      term.toLowerCase().includes(normalizedQuery),
    );
  });
}
