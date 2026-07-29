import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
} from "react";
import Placeholder from "@tiptap/extension-placeholder";
import TaskItem from "@tiptap/extension-task-item";
import TaskList from "@tiptap/extension-task-list";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";

import {
  createEditorDocumentSnapshot,
  serializeEditorDocument,
} from "./document";
import { EditorToolbar } from "./EditorToolbar";
import {
  EmptyTableDeletion,
  FrontmatterWithNodeView,
  MarkdownPaste,
} from "./extensions";
import { autoNotesMarkdown } from "./markdownCodec";
import { SelectionMenu } from "./SelectionMenu";
import { TableEdgeOverlay } from "./TableEdgeOverlay";
import { autoNotesTableKit } from "./tableKit";
import type { NotesEditorHandle, NotesEditorProps } from "./types";
import { useSlashCommandPalette } from "./useSlashCommandPalette";

import "./NotesEditor.css";

function withEditableTrailingParagraph(document: NotesEditorProps["document"]) {
  if (
    document.type !== "doc" ||
    document.content?.at(-1)?.type === "paragraph"
  ) {
    return document;
  }

  return {
    ...document,
    content: [...(document.content ?? []), { type: "paragraph" }],
  };
}

export const NotesEditor = forwardRef<NotesEditorHandle, NotesEditorProps>(
  function NotesEditor(
    {
      documentKey,
      document,
      onDocumentChange,
      onReady,
      editable = true,
      autoFocus = false,
      ariaLabel = "Note content",
      className,
    },
    forwardedRef,
  ) {
    const changeHandlerRef = useRef(onDocumentChange);
    const readyHandlerRef = useRef(onReady);
    const rootRef = useRef<HTMLElement>(null);
    const slashCommandPalette = useSlashCommandPalette();

    changeHandlerRef.current = onDocumentChange;
    readyHandlerRef.current = onReady;

    const editorDocument = useMemo(
      () => withEditableTrailingParagraph(document),
      [document],
    );

    const extensions = useMemo(
      () => [
        StarterKit.configure({
          heading: { levels: [1, 2, 3] },
          link: {
            openOnClick: false,
            enableClickSelection: true,
            defaultProtocol: "https",
            HTMLAttributes: {
              rel: "noopener noreferrer",
              target: "_blank",
            },
          },
          underline: false,
          trailingNode: {
            node: "paragraph",
          },
          dropcursor: false,
        }),
        TaskList,
        TaskItem.configure({ nested: true }),
        autoNotesTableKit,
        EmptyTableDeletion,
        FrontmatterWithNodeView,
        autoNotesMarkdown,
        MarkdownPaste,
        Placeholder.configure({
          placeholder: "Write something… Type / for commands.",
          showOnlyWhenEditable: true,
        }),
        slashCommandPalette.extension,
      ],
      [slashCommandPalette.extension],
    );

    const editor = useEditor(
      {
        immediatelyRender: true,
        shouldRerenderOnTransaction: false,
        content: editorDocument,
        extensions,
        editable,
        autofocus: autoFocus ? "end" : false,
        editorProps: {
          attributes: {
            class: "notes-editor__prosemirror",
            role: "textbox",
            "aria-label": ariaLabel,
            "aria-multiline": "true",
            "aria-readonly": editable ? "false" : "true",
            spellcheck: "true",
          },
        },
        onUpdate: ({ editor: currentEditor }) => {
          changeHandlerRef.current(createEditorDocumentSnapshot(currentEditor));
        },
      },
      [documentKey],
    );

    const handle = useMemo<NotesEditorHandle>(
      () => ({
        getSnapshot: () => createEditorDocumentSnapshot(editor),
        focus: (position = "end") => {
          if (editor.isDestroyed) return;
          editor.commands.focus(position);
        },
      }),
      [editor],
    );

    useImperativeHandle(forwardedRef, () => handle, [handle]);

    useEffect(() => {
      readyHandlerRef.current?.(handle);
      return () => {
        readyHandlerRef.current?.(null);
      };
    }, [handle]);

    useEffect(() => {
      editor.setEditable(editable, false);
    }, [editable, editor]);

    useEffect(() => {
      editor.setOptions({
        editorProps: {
          attributes: {
            class: "notes-editor__prosemirror",
            role: "textbox",
            "aria-label": ariaLabel,
            "aria-multiline": "true",
            "aria-readonly": editable ? "false" : "true",
            spellcheck: "true",
          },
        },
      });
    }, [ariaLabel, editable, editor]);

    const incomingSignature = useMemo(
      () => serializeEditorDocument(editorDocument),
      [editorDocument],
    );
    const observedInputRef = useRef({
      documentKey,
      signature: incomingSignature,
    });

    useEffect(() => {
      const previousInput = observedInputRef.current;
      const inputChanged =
        previousInput.documentKey !== documentKey ||
        previousInput.signature !== incomingSignature;

      observedInputRef.current = {
        documentKey,
        signature: incomingSignature,
      };

      if (!inputChanged) return;

      const editorSignature = serializeEditorDocument(editor.getJSON());
      if (editorSignature !== incomingSignature) {
        editor.commands.setContent(editorDocument, {
          emitUpdate: false,
          errorOnInvalidContent: false,
        });
      }
    }, [documentKey, editor, editorDocument, incomingSignature]);

    const rootClassName = ["notes-editor", className]
      .filter((value): value is string => Boolean(value))
      .join(" ");

    return (
      <section
        ref={rootRef}
        className={rootClassName}
        data-editable={editable ? "true" : "false"}
      >
        {editable ? <EditorToolbar editor={editor} /> : null}
        <EditorContent editor={editor} className="notes-editor__canvas" />
        {editable ? (
          <TableEdgeOverlay containerRef={rootRef} editor={editor} />
        ) : null}
        {editable ? <SelectionMenu editor={editor} /> : null}
        {slashCommandPalette.menu}
      </section>
    );
  },
);
