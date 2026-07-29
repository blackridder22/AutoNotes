import {
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type NodeViewProps,
} from "@tiptap/react";
import {
  CalendarDays,
  Link2,
  ListTree,
  Tags,
  Type,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { useMemo } from "react";

import {
  parseFrontmatterProperties,
  type FrontmatterProperty,
} from "../frontmatter";
import { Frontmatter } from "./Frontmatter";
import "./FrontmatterNodeView.css";

function propertyIcon(key: string): LucideIcon {
  const normalizedKey = key.toLowerCase();

  if (normalizedKey === "title") return Type;
  if (normalizedKey === "author" || normalizedKey === "authors") {
    return UserRound;
  }
  if (normalizedKey === "tag" || normalizedKey === "tags") return Tags;
  if (
    normalizedKey.includes("date") ||
    normalizedKey === "created" ||
    normalizedKey === "published" ||
    normalizedKey === "updated"
  ) {
    return CalendarDays;
  }
  if (
    normalizedKey.includes("url") ||
    normalizedKey === "source" ||
    normalizedKey === "link"
  ) {
    return Link2;
  }

  return ListTree;
}

function isWebUrl(value: string): boolean {
  return /^https?:\/\/\S+$/iu.test(value);
}

function PropertyValue({ property }: { property: FrontmatterProperty }) {
  const normalizedKey = property.key.toLowerCase();
  const usePills =
    normalizedKey === "tag" ||
    normalizedKey === "tags" ||
    normalizedKey === "author" ||
    normalizedKey === "authors";

  if (isWebUrl(property.value)) {
    return (
      <a
        className="frontmatter-node__link"
        href={property.value}
        rel="noreferrer"
        target="_blank"
      >
        {property.value}
        <Link2 aria-hidden="true" size={13} strokeWidth={1.8} />
      </a>
    );
  }

  if (usePills && property.values.length > 0) {
    return (
      <span className="frontmatter-node__pills">
        {property.values.map((value, index) => (
          <span
            key={`${value}-${index}`}
            className="frontmatter-node__pill"
            data-property-kind={normalizedKey}
          >
            {value}
          </span>
        ))}
      </span>
    );
  }

  return <span>{property.value || "—"}</span>;
}

function FrontmatterNodeView({ node, updateAttributes }: NodeViewProps) {
  const raw = typeof node.attrs.raw === "string" ? node.attrs.raw : "";
  const properties = useMemo(() => parseFrontmatterProperties(raw), [raw]);
  const textareaRows = Math.min(14, Math.max(4, raw.split("\n").length + 1));

  return (
    <NodeViewWrapper
      className="frontmatter-node"
      contentEditable={false}
      data-frontmatter-node=""
    >
      <p className="frontmatter-node__heading">Properties</p>
      {properties.length > 0 ? (
        <dl className="frontmatter-node__properties">
          {properties.map((property, index) => {
            const PropertyIcon = propertyIcon(property.key);

            return (
              <div
                key={`${property.key}-${index}`}
                className="frontmatter-node__property"
              >
                <dt>
                  <PropertyIcon
                    aria-hidden="true"
                    size={14}
                    strokeWidth={1.8}
                  />
                  <span>{property.key}</span>
                </dt>
                <dd>
                  <PropertyValue property={property} />
                </dd>
              </div>
            );
          })}
        </dl>
      ) : (
        <p className="frontmatter-node__empty">No properties yet.</p>
      )}
      <details className="frontmatter-node__raw">
        <summary>Edit raw YAML</summary>
        <label>
          <span className="sr-only">Raw YAML frontmatter</span>
          <textarea
            aria-label="Raw YAML frontmatter"
            className="frontmatter-node__textarea"
            rows={textareaRows}
            spellCheck={false}
            value={raw}
            onChange={(event) => {
              updateAttributes({ raw: event.currentTarget.value });
            }}
          />
        </label>
      </details>
    </NodeViewWrapper>
  );
}

export const FrontmatterWithNodeView = Frontmatter.extend({
  addNodeView() {
    return ReactNodeViewRenderer(FrontmatterNodeView);
  },
});
