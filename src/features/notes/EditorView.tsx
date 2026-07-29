import { EyeOff, ShieldCheck } from "lucide-react";
import { useCallback, useRef } from "react";
import type { JSONContent } from "../../domain";
import {
  NotesEditor,
  type EditorDocumentSnapshot,
  type NotesEditorHandle,
} from "../../editor";

interface EditorViewProps {
  documentKey: string;
  title: string;
  document: JSONContent;
  isPrivateDraft: boolean;
  isIncognito: boolean;
  onTitleChange: (title: string) => void;
  onDocumentChange: (snapshot: EditorDocumentSnapshot) => void;
  onEditorReady: (handle: NotesEditorHandle | null) => void;
}

export function EditorView({
  documentKey,
  title,
  document,
  isPrivateDraft,
  isIncognito,
  onTitleChange,
  onDocumentChange,
  onEditorReady,
}: EditorViewProps) {
  const editorHandleRef = useRef<NotesEditorHandle | null>(null);
  const handleEditorReady = useCallback(
    (handle: NotesEditorHandle | null) => {
      editorHandleRef.current = handle;
      onEditorReady(handle);
    },
    [onEditorReady],
  );

  return (
    <section className="editor-view view-enter" aria-label="Note editor">
      {isPrivateDraft ? (
        <div className="private-banner">
          <EyeOff size={14} />
          Private draft · never written to storage
        </div>
      ) : isIncognito ? (
        <div className="incognito-banner">
          <ShieldCheck size={14} />
          Incognito session · removed when incognito closes
        </div>
      ) : null}

      <input
        className="note-title"
        value={title}
        placeholder="Untitled"
        aria-label="Note title"
        autoComplete="off"
        spellCheck
        onChange={(event) => onTitleChange(event.target.value)}
        onKeyDown={(event) => {
          if (
            event.key !== "Enter" ||
            event.nativeEvent.isComposing ||
            event.nativeEvent.keyCode === 229
          ) {
            return;
          }
          event.preventDefault();
          editorHandleRef.current?.focus("start");
        }}
      />
      <NotesEditor
        key={documentKey}
        documentKey={documentKey}
        document={document}
        ariaLabel="Note content"
        autoFocus={false}
        onDocumentChange={onDocumentChange}
        onReady={handleEditorReady}
      />
    </section>
  );
}
