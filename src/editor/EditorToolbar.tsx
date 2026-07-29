import { useEffect, useId, useRef, useState, type FocusEvent } from "react";
import type { Editor } from "@tiptap/react";
import { useEditorState } from "@tiptap/react";
import { Plus, Redo2, Undo2 } from "lucide-react";

import { SlashCommandMenu } from "./SlashCommandMenu";
import { SLASH_COMMANDS, type SlashCommandItem } from "./slashCommands";
import { TableControls } from "./TableControls";

interface EditorToolbarProps {
  editor: Editor;
}

export function EditorToolbar({ editor }: EditorToolbarProps) {
  const menuId = useId();
  const commandTriggerRef = useRef<HTMLButtonElement>(null);
  const shouldReturnFocusRef = useRef(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const commandState = useEditorState({
    editor,
    selector: ({ editor: currentEditor }) => ({
      canUndo: currentEditor.can().undo(),
      canRedo: currentEditor.can().redo(),
    }),
  });

  useEffect(() => {
    if (menuOpen || !shouldReturnFocusRef.current) return;
    shouldReturnFocusRef.current = false;
    commandTriggerRef.current?.focus();
  }, [menuOpen]);

  function selectCommand(item: SlashCommandItem) {
    const position = editor.state.selection.from;
    item.run(editor, { from: position, to: position });
    setMenuOpen(false);
  }

  function handleCommandAreaBlur(event: FocusEvent<HTMLDivElement>) {
    const nextTarget = event.relatedTarget;
    if (
      nextTarget instanceof Node &&
      event.currentTarget.contains(nextTarget)
    ) {
      return;
    }

    setMenuOpen(false);
  }

  return (
    <div className="notes-editor__toolbar" role="toolbar" aria-label="Editor">
      <button
        type="button"
        className="notes-editor__icon-button"
        aria-label="Undo"
        disabled={!commandState.canUndo}
        onPointerDown={(event) => {
          event.preventDefault();
        }}
        onClick={() => {
          editor.chain().focus().undo().run();
        }}
      >
        <Undo2 size={17} strokeWidth={1.8} aria-hidden="true" />
      </button>
      <button
        type="button"
        className="notes-editor__icon-button"
        aria-label="Redo"
        disabled={!commandState.canRedo}
        onPointerDown={(event) => {
          event.preventDefault();
        }}
        onClick={() => {
          editor.chain().focus().redo().run();
        }}
      >
        <Redo2 size={17} strokeWidth={1.8} aria-hidden="true" />
      </button>

      <span className="notes-editor__toolbar-separator" aria-hidden="true" />

      <div
        className="notes-editor__command-area"
        onBlur={handleCommandAreaBlur}
      >
        <button
          ref={commandTriggerRef}
          type="button"
          className="notes-editor__block-button"
          aria-haspopup="listbox"
          aria-expanded={menuOpen}
          aria-controls={menuOpen ? menuId : undefined}
          onClick={() => {
            setActiveIndex(0);
            setMenuOpen((open) => !open);
          }}
        >
          <Plus size={16} strokeWidth={1.9} aria-hidden="true" />
          <span>Block</span>
        </button>

        {menuOpen ? (
          <div className="notes-editor__manual-menu">
            <SlashCommandMenu
              id={menuId}
              items={SLASH_COMMANDS}
              activeIndex={activeIndex}
              retainEditorFocus={false}
              onActiveIndexChange={setActiveIndex}
              onSelect={selectCommand}
              onDismiss={() => {
                shouldReturnFocusRef.current = true;
                setMenuOpen(false);
              }}
            />
          </div>
        ) : null}
      </div>

      <TableControls editor={editor} />
    </div>
  );
}
