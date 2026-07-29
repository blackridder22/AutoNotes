import { mergeAttributes, Node } from "@tiptap/react";

import { FRONTMATTER_NODE_NAME, serializeFrontmatter } from "../frontmatter";

export const Frontmatter = Node.create({
  name: FRONTMATTER_NODE_NAME,
  group: "block",
  atom: true,
  selectable: true,
  defining: true,

  addAttributes() {
    return {
      raw: {
        default: "",
        parseHTML: (element: HTMLElement) =>
          element.getAttribute("data-raw") ?? element.textContent ?? "",
      },
    };
  },

  parseHTML() {
    return [{ tag: "section[data-autonotes-frontmatter]" }];
  },

  renderHTML({ node, HTMLAttributes }) {
    const raw = typeof node.attrs.raw === "string" ? node.attrs.raw : "";

    return [
      "section",
      mergeAttributes(HTMLAttributes, {
        "data-autonotes-frontmatter": "",
        "data-raw": raw,
      }),
      ["pre", {}, raw],
    ];
  },

  renderMarkdown(node) {
    const raw: unknown = node.attrs?.raw;
    return `${serializeFrontmatter(typeof raw === "string" ? raw : "")}\n\n`;
  },
});
