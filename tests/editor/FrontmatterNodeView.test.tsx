import StarterKit from "@tiptap/starter-kit";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { EditorContent, useEditor, type JSONContent } from "@tiptap/react";
import { vi } from "vitest";

import { FrontmatterWithNodeView } from "../../src/editor/extensions";

interface HarnessProps {
  onUpdate: (document: JSONContent) => void;
}

function FrontmatterHarness({ onUpdate }: HarnessProps) {
  const editor = useEditor({
    immediatelyRender: true,
    extensions: [StarterKit, FrontmatterWithNodeView],
    content: {
      type: "doc",
      content: [
        {
          type: "frontmatter",
          attrs: { raw: 'title: "Original"\ntags:\n- "rawdata"' },
        },
        { type: "paragraph" },
      ],
    },
    onUpdate: ({ editor: currentEditor }) => {
      onUpdate(currentEditor.getJSON());
    },
  });

  return <EditorContent editor={editor} />;
}

describe("Frontmatter node view", () => {
  it("shows property rows and keeps the opaque raw YAML editable", async () => {
    const onUpdate = vi.fn();
    render(<FrontmatterHarness onUpdate={onUpdate} />);

    expect(await screen.findByText("Properties")).toBeInTheDocument();
    expect(screen.getByText("Original")).toBeInTheDocument();
    expect(screen.getByText("rawdata")).toBeInTheDocument();

    fireEvent.change(
      screen.getByRole("textbox", { name: "Raw YAML frontmatter" }),
      {
        target: { value: 'title: "Changed"' },
      },
    );

    await waitFor(() => {
      const lastDocument = onUpdate.mock.lastCall?.[0] as
        JSONContent | undefined;
      expect(lastDocument?.content?.[0]?.attrs).toEqual({
        raw: 'title: "Changed"',
      });
    });
  });
});
