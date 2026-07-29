import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type PointerEvent,
} from "react";
import type { Editor } from "@tiptap/react";
import { useEditorState } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import {
  Bold,
  Check,
  Code2,
  Italic,
  Link2,
  Strikethrough,
  X,
} from "lucide-react";

interface SelectionMenuProps {
  editor: Editor;
}

interface FormatButtonProps {
  label: string;
  active: boolean;
  disabled: boolean;
  icon: typeof Bold;
  onRun: () => void;
}

function FormatButton({
  label,
  active,
  disabled,
  icon: Icon,
  onRun,
}: FormatButtonProps) {
  return (
    <button
      type="button"
      className="notes-editor__format-button"
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onPointerDown={(event) => {
        event.preventDefault();
      }}
      onClick={onRun}
    >
      <Icon size={16} strokeWidth={1.9} aria-hidden="true" />
    </button>
  );
}

function readLinkHref(editor: Editor): string {
  const href: unknown = editor.getAttributes("link")["href"];
  return typeof href === "string" ? href : "";
}

export function SelectionMenu({ editor }: SelectionMenuProps) {
  const [linkFormOpen, setLinkFormOpen] = useState(false);
  const [href, setHref] = useState("");
  const linkInputRef = useRef<HTMLInputElement>(null);
  const formatState = useEditorState({
    editor,
    selector: ({ editor: currentEditor }) => ({
      bold: currentEditor.isActive("bold"),
      italic: currentEditor.isActive("italic"),
      strike: currentEditor.isActive("strike"),
      code: currentEditor.isActive("code"),
      link: currentEditor.isActive("link"),
      canBold: currentEditor.can().chain().toggleBold().run(),
      canItalic: currentEditor.can().chain().toggleItalic().run(),
      canStrike: currentEditor.can().chain().toggleStrike().run(),
      canCode: currentEditor.can().chain().toggleCode().run(),
    }),
  });

  useEffect(() => {
    if (linkFormOpen) {
      linkInputRef.current?.focus();
      linkInputRef.current?.select();
    }
  }, [linkFormOpen]);

  function preserveSelection(event: PointerEvent<HTMLButtonElement>) {
    event.preventDefault();
  }

  function openLinkForm() {
    setHref(readLinkHref(editor));
    setLinkFormOpen(true);
  }

  function applyLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextHref = href.trim();

    if (nextHref.length === 0) {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
    } else {
      editor
        .chain()
        .focus()
        .extendMarkRange("link")
        .setLink({ href: nextHref })
        .run();
    }

    setLinkFormOpen(false);
  }

  return (
    <BubbleMenu
      editor={editor}
      className="notes-editor__selection-menu"
      appendTo={() => document.body}
      options={{
        strategy: "fixed",
        placement: "top",
        offset: 8,
        flip: true,
        shift: { padding: 8 },
      }}
      shouldShow={({ editor: currentEditor, from, to }) =>
        currentEditor.isEditable &&
        from !== to &&
        !currentEditor.isActive("codeBlock")
      }
    >
      {linkFormOpen ? (
        <form className="notes-editor__link-form" onSubmit={applyLink}>
          <input
            ref={linkInputRef}
            className="notes-editor__link-input"
            aria-label="Link URL"
            inputMode="url"
            value={href}
            onChange={(event) => {
              setHref(event.target.value);
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault();
                setLinkFormOpen(false);
                editor.commands.focus();
              }
            }}
          />
          <button
            type="submit"
            className="notes-editor__format-button"
            aria-label="Apply link"
          >
            <Check size={16} strokeWidth={1.9} aria-hidden="true" />
          </button>
          {formatState.link ? (
            <button
              type="button"
              className="notes-editor__format-button"
              aria-label="Remove link"
              onPointerDown={preserveSelection}
              onClick={() => {
                editor
                  .chain()
                  .focus()
                  .extendMarkRange("link")
                  .unsetLink()
                  .run();
                setLinkFormOpen(false);
              }}
            >
              <X size={16} strokeWidth={1.9} aria-hidden="true" />
            </button>
          ) : null}
        </form>
      ) : (
        <div role="toolbar" aria-label="Text formatting">
          <FormatButton
            label="Bold"
            active={formatState.bold}
            disabled={!formatState.canBold}
            icon={Bold}
            onRun={() => {
              editor.chain().focus().toggleBold().run();
            }}
          />
          <FormatButton
            label="Italic"
            active={formatState.italic}
            disabled={!formatState.canItalic}
            icon={Italic}
            onRun={() => {
              editor.chain().focus().toggleItalic().run();
            }}
          />
          <FormatButton
            label="Strikethrough"
            active={formatState.strike}
            disabled={!formatState.canStrike}
            icon={Strikethrough}
            onRun={() => {
              editor.chain().focus().toggleStrike().run();
            }}
          />
          <FormatButton
            label="Inline code"
            active={formatState.code}
            disabled={!formatState.canCode}
            icon={Code2}
            onRun={() => {
              editor.chain().focus().toggleCode().run();
            }}
          />
          <button
            type="button"
            className="notes-editor__format-button"
            aria-label={formatState.link ? "Edit link" : "Add link"}
            aria-pressed={formatState.link}
            onPointerDown={preserveSelection}
            onClick={openLinkForm}
          >
            <Link2 size={16} strokeWidth={1.9} aria-hidden="true" />
          </button>
        </div>
      )}
    </BubbleMenu>
  );
}
