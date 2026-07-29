import type { JSONContent } from "@tiptap/react";

export interface EditorDocumentSnapshot {
  document: JSONContent;
  plainText: string;
  wordCount: number;
}

export interface NotesEditorHandle {
  getSnapshot: () => EditorDocumentSnapshot;
  focus: (position?: "start" | "end") => void;
}

export interface NotesEditorProps {
  documentKey: string;
  document: JSONContent;
  onDocumentChange: (change: EditorDocumentSnapshot) => void;
  onReady?: (handle: NotesEditorHandle | null) => void;
  editable?: boolean;
  autoFocus?: boolean;
  ariaLabel?: string;
  className?: string;
}
